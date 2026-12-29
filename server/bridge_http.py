"""Authenticated loopback HTTP bridge for Chrome MV3 extension <-> TabLens MCP communication."""

from __future__ import annotations

import hmac
import json
import os
import secrets
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import unquote

from . import __version__
from .redactor import CATEGORIES, empty_counts, merge_counts, redact_payload, redact_url
from .store import TabLensStore

MAX_BODY_BYTES = 8 * 1024 * 1024


def _is_allowed_extension_origin(origin: str) -> bool:
    return origin.startswith("chrome-extension://") or origin.startswith("moz-extension://")


class _LoopbackHTTPServer(ThreadingHTTPServer):
    """Prevent Windows SO_REUSEADDR port hijacking while keeping POSIX TIME_WAIT reuse."""

    allow_reuse_address = os.name != "nt"

    def server_bind(self) -> None:
        if os.name == "nt" and hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


class TabLensBridgeServer:
    def __init__(self, store: TabLensStore, host: str = "127.0.0.1", port: int = 38471, token: str | None = None) -> None:
        self.store = store
        self.host = host
        self.token = token or secrets.token_urlsafe(32)
        self._httpd = self._build_httpd(host, int(port))
        self.actual_port: int = int(self._httpd.server_address[1])
        self._thread: threading.Thread | None = None

    def _build_httpd(self, host: str, port: int) -> ThreadingHTTPServer:
        bridge = self

        class BridgeHandler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                return

            def _origin_allowed_or_403(self) -> str | None:
                origin = self.headers.get("Origin", "").strip()
                if not origin:
                    return None
                if _is_allowed_extension_origin(origin):
                    return origin
                self._send_json(403, {"error": "forbidden_origin"})
                return "__DENIED__"

            def _send_json(self, status: int, payload: dict[str, Any], cors_origin: str | None = None) -> None:
                raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.send_response(status)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-store")
                if cors_origin and cors_origin != "__DENIED__":
                    self.send_header("Access-Control-Allow-Origin", cors_origin)
                    self.send_header("Vary", "Origin")
                    self.send_header("Access-Control-Allow-Headers", "Content-Type, X-TabLens-Token")
                    self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
                self.end_headers()
                self.wfile.write(raw)

            def _require_token(self, cors_origin: str | None) -> bool:
                supplied = self.headers.get("X-TabLens-Token", "")
                if not supplied or not hmac.compare_digest(supplied, bridge.token):
                    self._send_json(401, {"error": "unauthorized"}, cors_origin)
                    return False
                return True

            def _read_json_body(self, cors_origin: str | None) -> dict[str, Any] | None:
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    self._send_json(400, {"error": "invalid_content_length"}, cors_origin)
                    return None
                if content_length <= 0 or content_length > MAX_BODY_BYTES:
                    self._send_json(413 if content_length > MAX_BODY_BYTES else 400, {"error": "invalid_body_size"}, cors_origin)
                    return None
                raw = self.rfile.read(content_length)
                try:
                    data = json.loads(raw.decode("utf-8"))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._send_json(400, {"error": "invalid_json"}, cors_origin)
                    return None
                if not isinstance(data, dict):
                    self._send_json(400, {"error": "json_object_required"}, cors_origin)
                    return None
                return data

            def do_OPTIONS(self) -> None:  # noqa: N802
                origin = self.headers.get("Origin", "").strip()
                if origin and not _is_allowed_extension_origin(origin):
                    self._send_json(403, {"error": "forbidden_origin"})
                    return
                self.send_response(204)
                if origin:
                    self.send_header("Access-Control-Allow-Origin", origin)
                    self.send_header("Vary", "Origin")
                    self.send_header("Access-Control-Allow-Headers", "Content-Type, X-TabLens-Token")
                    self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
                self.end_headers()

            def do_GET(self) -> None:  # noqa: N802
                cors_origin = self._origin_allowed_or_403()
                if cors_origin == "__DENIED__":
                    return
                if not self._require_token(cors_origin):
                    return

                path = self.path.split("?", 1)[0]
                if path == "/health":
                    summary = bridge.store.status_summary()
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "version": __version__,
                            "port": bridge.actual_port,
                            **summary,
                        },
                        cors_origin,
                    )
                    return

                if path == "/api/actions/pending":
                    self._send_json(200, {"ok": True, "actions": bridge.store.get_pending_actions()}, cors_origin)
                    return

                self._send_json(404, {"error": "not_found"}, cors_origin)

            def do_POST(self) -> None:  # noqa: N802
                cors_origin = self._origin_allowed_or_403()
                if cors_origin == "__DENIED__":
                    return
                if not self._require_token(cors_origin):
                    return

                path = self.path.split("?", 1)[0]
                if path == "/api/snapshot":
                    body = self._read_json_body(cors_origin)
                    if body is None:
                        return
                    tab_id = str(body.get("tab_id") or "").strip()
                    if not tab_id:
                        self._send_json(400, {"error": "missing_tab_id"}, cors_origin)
                        return

                    counts = empty_counts()
                    clean_url, url_counts = redact_url(str(body.get("url") or ""))
                    merge_counts(counts, url_counts)

                    clean_meta, meta_counts = redact_payload(
                        {
                            "title": str(body.get("title") or ""),
                            "dom": body.get("dom") if body.get("dom") is not None else {},
                            "console_logs": body.get("console_logs") if isinstance(body.get("console_logs"), list) else [],
                            "network_errors": body.get("network_errors") if isinstance(body.get("network_errors"), list) else [],
                        }
                    )
                    merge_counts(counts, meta_counts)

                    screenshot_b64 = str(body.get("screenshot_b64") or "")
                    screenshot_mime = str(body.get("screenshot_mime") or "image/png")

                    stored = bridge.store.upsert_snapshot(
                        tab_id=tab_id,
                        url=clean_url,
                        title=clean_meta["title"],
                        dom=clean_meta["dom"],
                        console_logs=clean_meta["console_logs"],
                        network_errors=clean_meta["network_errors"],
                        screenshot_b64=screenshot_b64,
                        screenshot_mime=screenshot_mime,
                        redaction_counts=counts,
                    )
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "tab": stored,
                            "redacted": {k: counts[k] for k in CATEGORIES if counts[k] > 0},
                            "redacted_total": sum(counts.values()),
                        },
                        cors_origin,
                    )
                    return

                if path.startswith("/api/actions/") and path.endswith("/decision"):
                    parts = path.split("/")
                    if len(parts) != 5:
                        self._send_json(400, {"error": "invalid_action_path"}, cors_origin)
                        return
                    action_id = unquote(parts[3])
                    body = self._read_json_body(cors_origin)
                    if body is None:
                        return
                    updated = bridge.store.decide_action(
                        action_id,
                        str(body.get("decision") or ""),
                        str(body.get("result_message") or ""),
                    )
                    if updated is None:
                        self._send_json(400, {"error": "invalid_action_or_decision"}, cors_origin)
                        return
                    self._send_json(200, {"ok": True, "action": updated}, cors_origin)
                    return

                self._send_json(404, {"error": "not_found"}, cors_origin)

            def do_DELETE(self) -> None:  # noqa: N802
                cors_origin = self._origin_allowed_or_403()
                if cors_origin == "__DENIED__":
                    return
                if not self._require_token(cors_origin):
                    return

                path = self.path.split("?", 1)[0]
                if path.startswith("/api/tabs/"):
                    tab_id = unquote(path[len("/api/tabs/") :])
                    removed = bridge.store.remove_tab(tab_id)
                    self._send_json(200, {"ok": True, "removed": removed}, cors_origin)
                    return

                self._send_json(404, {"error": "not_found"}, cors_origin)

        return _LoopbackHTTPServer((host, port), BridgeHandler)

    def start_background(self) -> None:
        if self._thread is not None:
            return
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._httpd.shutdown()
        self._httpd.server_close()
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None
