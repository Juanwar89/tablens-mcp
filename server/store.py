"""Thread-safe in-memory state store for shared browser tabs, screenshots, and action approval queue."""

from __future__ import annotations

import json
import os
import threading
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from .redactor import CATEGORIES, empty_counts, merge_counts, redact_text

ALLOWED_ACTIONS = frozenset({"click", "fill", "scroll", "focus"})
ALLOWED_DECISIONS = frozenset({"approved", "rejected", "failed"})
ALLOWED_ACTION_STATUSES = frozenset({"pending_approval", "approved", "rejected", "cancelled", "failed"})
MAX_CONSOLE_LOGS = 200
MAX_NETWORK_ERRORS = 100
MAX_SCREENSHOT_B64_LEN = 5_600_000

_SENSITIVE_SELECTOR_HINTS = (
    "password",
    "passwd",
    "card",
    "cc-",
    "cvv",
    "cvc",
    "otp",
    "pin",
    "secret",
    "token",
)


class TabLensStore:
    def __init__(self, audit_log_path: str | Path | None = None) -> None:
        self._lock = threading.RLock()
        self._action_cond = threading.Condition(self._lock)
        self._tabs: dict[str, dict[str, Any]] = {}
        self._actions: dict[str, dict[str, Any]] = {}
        self._redaction_audit: dict[str, int] = empty_counts()
        raw_log = str(audit_log_path or os.environ.get("TABLENS_AUDIT_LOG") or "").strip()
        self._audit_log_path: Path | None = Path(raw_log) if raw_log else None

    def upsert_snapshot(
        self,
        *,
        tab_id: str,
        url: str,
        title: str,
        dom: dict[str, Any] | str,
        console_logs: list[Any],
        network_errors: list[Any],
        screenshot_b64: str,
        screenshot_mime: str,
        redaction_counts: dict[str, int],
    ) -> dict[str, Any]:
        clean_b64 = screenshot_b64 or ""
        if len(clean_b64) > MAX_SCREENSHOT_B64_LEN:
            clean_b64 = ""

        safe_mime = screenshot_mime if screenshot_mime in ("image/png", "image/jpeg", "image/webp") else "image/png"
        now = time.time()

        record = {
            "tab_id": str(tab_id),
            "url": url,
            "title": title,
            "updated_at": now,
            "dom": dom,
            "console_logs": list(console_logs)[-MAX_CONSOLE_LOGS:],
            "network_errors": list(network_errors)[-MAX_NETWORK_ERRORS:],
            "screenshot_b64": clean_b64,
            "screenshot_mime": safe_mime,
            "redactions": {k: int(redaction_counts.get(k, 0)) for k in CATEGORIES},
        }

        with self._lock:
            self._tabs[record["tab_id"]] = record
            merge_counts(self._redaction_audit, redaction_counts)
            if self._audit_log_path is not None:
                try:
                    self._audit_log_path.parent.mkdir(parents=True, exist_ok=True)
                    non_zero = {k: int(v) for k, v in redaction_counts.items() if int(v) > 0}
                    entry = {
                        "timestamp_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                        "event": "snapshot_ingested",
                        "tab_id": record["tab_id"],
                        "origin_host": urlsplit(url).netloc if url else "",
                        "total_scrubbed": sum(non_zero.values()),
                        "categories": non_zero,
                    }
                    with self._audit_log_path.open("a", encoding="utf-8") as fh:
                        fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
                except OSError:
                    pass
            return {
                "tab_id": record["tab_id"],
                "url": record["url"],
                "title": record["title"],
                "updated_at": record["updated_at"],
                "has_screenshot": bool(clean_b64),
                "console_count": len(record["console_logs"]),
                "network_error_count": len(record["network_errors"]),
            }

    def remove_tab(self, tab_id: str) -> bool:
        with self._lock:
            return self._tabs.pop(str(tab_id), None) is not None

    def list_tabs(self) -> list[dict[str, Any]]:
        with self._lock:
            items = []
            for tab in self._tabs.values():
                items.append(
                    {
                        "tab_id": tab["tab_id"],
                        "url": tab["url"],
                        "title": tab["title"],
                        "updated_at": tab["updated_at"],
                        "has_screenshot": bool(tab["screenshot_b64"]),
                        "console_count": len(tab["console_logs"]),
                        "network_error_count": len(tab["network_errors"]),
                    }
                )
            items.sort(key=lambda item: item["updated_at"], reverse=True)
            return items

    def get_tab(self, tab_id: str) -> dict[str, Any] | None:
        with self._lock:
            tab = self._tabs.get(str(tab_id))
            if tab is None:
                return None
            return dict(tab)

    def propose_action(
        self,
        *,
        tab_id: str,
        action: str,
        selector: str,
        reason: str,
        value: str = "",
    ) -> tuple[dict[str, Any] | None, str | None]:
        act = str(action or "").strip().lower()
        if act not in ALLOWED_ACTIONS:
            return None, f"Unsupported action '{action}'. Allowed: {sorted(ALLOWED_ACTIONS)}"

        sel = str(selector or "").strip()
        if not sel or len(sel) > 300:
            return None, "Selector must be non-empty and at most 300 characters."

        why = str(reason or "").strip()
        if not why:
            return None, "Reason for action is required."

        val = "" if value is None else str(value)
        if act == "fill":
            lowered_sel = sel.lower()
            if any(hint in lowered_sel for hint in _SENSITIVE_SELECTOR_HINTS):
                return None, "Refused to propose automated fill into a sensitive/password selector."
            _, val_counts = redact_text(val)
            if sum(val_counts.values()) > 0:
                return None, "Refused to propose fill value containing a detected secret."

        with self._lock:
            if str(tab_id) not in self._tabs:
                return None, f"Tab '{tab_id}' is not currently shared."

            action_id = uuid.uuid4().hex[:12]
            record = {
                "action_id": action_id,
                "tab_id": str(tab_id),
                "action": act,
                "selector": sel,
                "value": val if act == "fill" else "",
                "reason": why[:400],
                "status": "pending_approval",
                "created_at": time.time(),
                "decided_at": None,
                "result_message": "",
            }
            self._actions[action_id] = record
            return dict(record), None

    def get_pending_actions(self) -> list[dict[str, Any]]:
        with self._lock:
            pending = [dict(item) for item in self._actions.values() if item["status"] == "pending_approval"]
            pending.sort(key=lambda item: item["created_at"])
            return pending

    def decide_action(self, action_id: str, decision: str, result_message: str = "") -> dict[str, Any] | None:
        dec = str(decision or "").strip().lower()
        if dec not in ALLOWED_DECISIONS:
            return None
        with self._action_cond:
            record = self._actions.get(str(action_id))
            if record is None or record["status"] != "pending_approval":
                return None
            record["status"] = dec
            record["decided_at"] = time.time()
            record["result_message"] = str(result_message or "")[:500]
            self._action_cond.notify_all()
            return dict(record)

    def cancel_action(self, action_id: str, reason: str = "") -> tuple[dict[str, Any] | None, str | None]:
        with self._action_cond:
            record = self._actions.get(str(action_id))
            if record is None:
                return None, f"Unknown action_id '{action_id}'."
            if record["status"] == "cancelled":
                return dict(record), None
            if record["status"] != "pending_approval":
                return None, f"Action '{action_id}' is already '{record['status']}' and cannot be cancelled."
            record["status"] = "cancelled"
            record["decided_at"] = time.time()
            why = str(reason or "").strip() or "Cancelled by MCP client"
            record["result_message"] = why[:500]
            self._action_cond.notify_all()
            return dict(record), None

    def list_actions(
        self,
        *,
        tab_id: str | None = None,
        status: str | None = None,
        limit: int = 20,
    ) -> tuple[list[dict[str, Any]] | None, str | None]:
        status_clean = str(status or "").strip().lower()
        if status_clean and status_clean not in ALLOWED_ACTION_STATUSES:
            return None, f"Unsupported status '{status}'. Allowed: {sorted(ALLOWED_ACTION_STATUSES)}"
        tab_clean = str(tab_id or "").strip()
        capped_limit = max(1, min(100, int(limit or 20)))
        with self._lock:
            items = []
            for record in self._actions.values():
                if tab_clean and record["tab_id"] != tab_clean:
                    continue
                if status_clean and record["status"] != status_clean:
                    continue
                items.append(dict(record))
            items.sort(key=lambda item: item["created_at"], reverse=True)
            return items[:capped_limit], None

    def get_action(self, action_id: str) -> dict[str, Any] | None:
        with self._lock:
            record = self._actions.get(str(action_id))
            return dict(record) if record is not None else None

    def wait_for_action(self, action_id: str, wait_seconds: float = 0.0) -> dict[str, Any] | None:
        timeout = max(0.0, min(30.0, float(wait_seconds or 0.0)))
        if timeout <= 0.0:
            return self.get_action(action_id)
        deadline = time.monotonic() + timeout
        with self._action_cond:
            record = self._actions.get(str(action_id))
            if record is None:
                return None
            while record["status"] == "pending_approval":
                remaining = deadline - time.monotonic()
                if remaining <= 0.0:
                    break
                self._action_cond.wait(timeout=remaining)
                record = self._actions.get(str(action_id))
                if record is None:
                    return None
            return dict(record)

    def get_redaction_audit(self) -> dict[str, int]:
        with self._lock:
            audit = dict(self._redaction_audit)
            audit["total"] = sum(self._redaction_audit.values())
            return audit

    def status_summary(self) -> dict[str, Any]:
        with self._lock:
            pending_count = sum(1 for a in self._actions.values() if a["status"] == "pending_approval")
            return {
                "tabs": len(self._tabs),
                "pending_actions": pending_count,
                "total_redacted": sum(self._redaction_audit.values()),
            }
