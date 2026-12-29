"""JSON-RPC 2.0 MCP stdio server exposing TabLens tools without third-party dependencies."""

from __future__ import annotations

import json
from typing import Any, TextIO

from . import __version__
from .store import TabLensStore

SERVER_INSTRUCTIONS = (
    "TabLens MCP connects to your opt-in Chrome MV3 extension over 127.0.0.1. "
    "Start with check_bridge_status or list_shared_tabs. If no tabs are shared yet, "
    "ask the user to open the TabLens extension popup in Chrome and click Full-Page Capture "
    "or Follow Tab Across Sites. Then call get_tab_dom, get_tab_console_errors, or "
    "get_tab_screenshot. Never bypass human approval: use request_tab_action followed by "
    "get_action_status(wait_seconds=20) so the user can Approve or Reject in Chrome."
)

TOOLS_SPEC: list[dict[str, Any]] = [
    {
        "name": "check_bridge_status",
        "description": "Check whether the local TabLens Chrome bridge is running, how many tabs are shared, and how many actions await user approval.",
        "annotations": {
            "title": "Check Local Bridge Status",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "list_shared_tabs",
        "description": "List Chrome tabs that the user explicitly opted in to share with TabLens.",
        "annotations": {
            "title": "List Opt-In Shared Tabs",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
    {
        "name": "get_tab_dom",
        "description": "Return the redacted full-page semantic DOM snapshot (headings, interactive controls, structured tables, open Shadow DOM, visible text) for a shared tab.",
        "annotations": {
            "title": "Read Redacted Tab DOM",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "tab_id": {"type": "string", "description": "Identifier of the shared tab"},
                "max_chars": {"type": "integer", "minimum": 500, "maximum": 100000, "description": "Optional character cap for serialized DOM output"},
            },
            "required": ["tab_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_tab_console_errors",
        "description": "Return captured console errors/warnings and failed network summaries (with secrets scrubbed) for a shared tab.",
        "annotations": {
            "title": "Read Redacted Console Errors",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "tab_id": {"type": "string", "description": "Identifier of the shared tab"},
            },
            "required": ["tab_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_tab_screenshot",
        "description": "Return the latest viewport or stitched full-page screenshot captured from a shared tab as a multimodal image block (note: text redaction applies to DOM/console/network summaries; screenshots capture rendered pixels).",
        "annotations": {
            "title": "Get Tab Screenshot",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "tab_id": {"type": "string", "description": "Identifier of the shared tab"},
            },
            "required": ["tab_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "request_tab_action",
        "description": "Propose a safe DOM interaction (click, fill, scroll, focus) on a shared tab. Never executes automatically; enters pending_approval until the user clicks Approve in the Chrome extension.",
        "annotations": {
            "title": "Queue Human-Approved DOM Action",
            "readOnlyHint": False,
            "destructiveHint": False,
            "idempotentHint": False,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "tab_id": {"type": "string", "description": "Identifier of the shared tab"},
                "action": {"type": "string", "enum": ["click", "fill", "scroll", "focus"]},
                "selector": {"type": "string", "description": "Target CSS selector"},
                "value": {"type": "string", "description": "Text value for fill action (optional)"},
                "reason": {"type": "string", "description": "Clear user-facing explanation of why this action is requested"},
            },
            "required": ["tab_id", "action", "selector", "reason"],
            "additionalProperties": False,
        },
    },
    {
        "name": "get_action_status",
        "description": "Check whether a proposed tab action was approved, rejected, cancelled, failed, or is still pending_approval. Optionally set wait_seconds (up to 30) to await a user decision without manual polling loops.",
        "annotations": {
            "title": "Check Queued Action Status",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "action_id": {"type": "string", "description": "Identifier returned by request_tab_action"},
                "wait_seconds": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 30,
                    "description": "Optional seconds (0-30) to wait for a pending_approval action to be decided",
                },
            },
            "required": ["action_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "cancel_tab_action",
        "description": "Withdraw a queued pending_approval tab action before the user approves it. Idempotent if already cancelled; fails if the user already approved or rejected the action.",
        "annotations": {
            "title": "Cancel Pending Tab Action",
            "readOnlyHint": False,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "action_id": {"type": "string", "description": "Identifier returned by request_tab_action"},
                "reason": {"type": "string", "description": "Optional explanation of why the queued action is being withdrawn"},
            },
            "required": ["action_id"],
            "additionalProperties": False,
        },
    },
    {
        "name": "list_tab_actions",
        "description": "List recent tab actions (pending_approval, approved, rejected, cancelled, failed) ordered newest first, with optional tab_id, status, and limit filters.",
        "annotations": {
            "title": "List Tab Action History",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {
                "tab_id": {"type": "string", "description": "Optional filter by shared tab identifier"},
                "status": {
                    "type": "string",
                    "enum": ["pending_approval", "approved", "rejected", "cancelled", "failed"],
                    "description": "Optional filter by action lifecycle status",
                },
                "limit": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 100,
                    "description": "Maximum number of actions to return (default 20)",
                },
            },
            "additionalProperties": False,
        },
    },
    {
        "name": "get_redaction_audit",
        "description": "Return cumulative counts of secrets (JWTs, API keys, Bearer headers, credit cards, passwords) scrubbed automatically.",
        "annotations": {
            "title": "Read Secret Redaction Audit",
            "readOnlyHint": True,
            "destructiveHint": False,
            "idempotentHint": True,
            "openWorldHint": False,
        },
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
    },
]


class TabLensMcpRouter:
    def __init__(self, store: TabLensStore, bridge_port: int) -> None:
        self.store = store
        self.bridge_port = bridge_port

    def handle_message(self, msg: dict[str, Any]) -> dict[str, Any] | None:
        req_id = msg.get("id")
        method = msg.get("method")
        params = msg.get("params") or {}

        if not isinstance(method, str):
            return self._error(req_id, -32600, "Invalid Request: missing method")

        if method == "notifications/initialized" or method.startswith("notifications/"):
            return None

        if method == "initialize":
            client_proto = str(params.get("protocolVersion") or "2024-11-05")
            proto = (
                client_proto
                if client_proto in ("2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25")
                else "2025-03-26"
            )
            return self._result(
                req_id,
                {
                    "protocolVersion": proto,
                    "capabilities": {"tools": {"listChanged": False}},
                    "serverInfo": {"name": "tablens-mcp", "version": __version__},
                    "instructions": SERVER_INSTRUCTIONS,
                },
            )

        if method == "ping":
            return self._result(req_id, {})

        if method == "tools/list":
            return self._result(req_id, {"tools": TOOLS_SPEC})

        if method == "tools/call":
            tool_name = params.get("name")
            arguments = params.get("arguments") or {}
            if not isinstance(tool_name, str) or not isinstance(arguments, dict):
                return self._error(req_id, -32602, "Invalid params for tools/call")
            return self._result(req_id, self._dispatch_tool(tool_name, arguments))

        if req_id is None:
            return None
        return self._error(req_id, -32601, f"Method not found: {method}")

    def _dispatch_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        if name == "check_bridge_status":
            summary = self.store.status_summary()
            return self._text_result({"listening": True, "host": "127.0.0.1", "port": self.bridge_port, **summary})

        if name == "list_shared_tabs":
            return self._text_result({"tabs": self.store.list_tabs()})

        if name == "get_tab_dom":
            tab_id = str(args.get("tab_id") or "")
            tab = self.store.get_tab(tab_id)
            if tab is None:
                return self._text_result({"error": f"Tab '{tab_id}' is not currently shared."}, is_error=True)
            max_chars = int(args.get("max_chars") or 12000)
            payload = json.dumps({"url": tab["url"], "title": tab["title"], "dom": tab["dom"]}, ensure_ascii=False)
            truncated = len(payload) > max_chars
            if truncated:
                payload = payload[:max_chars] + "... [TRUNCATED]"
            return {"content": [{"type": "text", "text": payload}], "isError": False}

        if name == "get_tab_console_errors":
            tab_id = str(args.get("tab_id") or "")
            tab = self.store.get_tab(tab_id)
            if tab is None:
                return self._text_result({"error": f"Tab '{tab_id}' is not currently shared."}, is_error=True)
            return self._text_result(
                {
                    "tab_id": tab_id,
                    "url": tab["url"],
                    "console_logs": tab["console_logs"],
                    "network_errors": tab["network_errors"],
                }
            )

        if name == "get_tab_screenshot":
            tab_id = str(args.get("tab_id") or "")
            tab = self.store.get_tab(tab_id)
            if tab is None:
                return self._text_result({"error": f"Tab '{tab_id}' is not currently shared."}, is_error=True)
            if not tab["screenshot_b64"]:
                return self._text_result({"error": f"No screenshot attached to tab '{tab_id}'."}, is_error=True)
            return {
                "content": [
                    {
                        "type": "text",
                        "text": json.dumps({"tab_id": tab_id, "url": tab["url"], "title": tab["title"]}, ensure_ascii=False),
                    },
                    {
                        "type": "image",
                        "data": tab["screenshot_b64"],
                        "mimeType": tab["screenshot_mime"],
                    },
                ],
                "isError": False,
            }

        if name == "request_tab_action":
            record, err = self.store.propose_action(
                tab_id=str(args.get("tab_id") or ""),
                action=str(args.get("action") or ""),
                selector=str(args.get("selector") or ""),
                reason=str(args.get("reason") or ""),
                value=str(args.get("value") or ""),
            )
            if err is not None:
                return self._text_result({"error": err}, is_error=True)
            return self._text_result({"queued": True, "action": record})

        if name == "get_action_status":
            action_id = str(args.get("action_id") or "")
            raw_wait = args.get("wait_seconds", 0)
            try:
                wait_seconds = float(raw_wait) if raw_wait is not None else 0.0
            except (TypeError, ValueError):
                return self._text_result({"error": "wait_seconds must be a number between 0 and 30."}, is_error=True)
            if wait_seconds < 0 or wait_seconds > 30:
                return self._text_result({"error": "wait_seconds must be between 0 and 30."}, is_error=True)
            record = self.store.wait_for_action(action_id, wait_seconds=wait_seconds)
            if record is None:
                return self._text_result({"error": f"Unknown action_id '{action_id}'."}, is_error=True)
            return self._text_result({"action": record})

        if name == "cancel_tab_action":
            action_id = str(args.get("action_id") or "")
            reason = str(args.get("reason") or "")
            record, err = self.store.cancel_action(action_id, reason=reason)
            if err is not None:
                return self._text_result({"error": err}, is_error=True)
            return self._text_result({"cancelled": True, "action": record})

        if name == "list_tab_actions":
            raw_limit = args.get("limit", 20)
            try:
                limit = int(raw_limit) if raw_limit is not None else 20
            except (TypeError, ValueError):
                return self._text_result({"error": "limit must be an integer between 1 and 100."}, is_error=True)
            actions, err = self.store.list_actions(
                tab_id=str(args.get("tab_id") or "") or None,
                status=str(args.get("status") or "") or None,
                limit=limit,
            )
            if err is not None:
                return self._text_result({"error": err}, is_error=True)
            return self._text_result({"actions": actions, "count": len(actions or [])})

        if name == "get_redaction_audit":
            return self._text_result({"redaction_audit": self.store.get_redaction_audit()})

        return self._text_result({"error": f"Unknown tool: {name}"}, is_error=True)

    @staticmethod
    def _text_result(payload: dict[str, Any], is_error: bool = False) -> dict[str, Any]:
        return {
            "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False)}],
            "isError": is_error,
        }

    @staticmethod
    def _result(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _error(req_id: Any, code: int, message: str) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


def serve_stdio(stdin: TextIO, stdout: TextIO, router: TabLensMcpRouter) -> None:
    while True:
        raw_line = stdin.readline()
        if not raw_line:
            break
        line = raw_line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            err = TabLensMcpRouter._error(None, -32700, "Parse error")
            stdout.write(json.dumps(err, ensure_ascii=False) + "\n")
            stdout.flush()
            continue

        if not isinstance(msg, dict):
            err = TabLensMcpRouter._error(None, -32600, "Invalid Request: expected JSON object")
            stdout.write(json.dumps(err, ensure_ascii=False) + "\n")
            stdout.flush()
            continue

        reply = router.handle_message(msg)
        if reply is not None:
            stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            stdout.flush()
