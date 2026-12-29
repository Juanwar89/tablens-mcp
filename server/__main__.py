"""CLI entrypoint running both the loopback bridge HTTP server and MCP stdio server."""

from __future__ import annotations

import argparse
import os
import secrets
import sys

from . import __version__
from .bridge_http import TabLensBridgeServer
from .mcp_server import TabLensMcpRouter, serve_stdio
from .redactor import load_custom_policy
from .store import TabLensStore


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="tablens-mcp",
        description="Opt-in Chrome MV3 + Python MCP stdio bridge with automatic secret redaction.",
    )
    parser.add_argument(
        "--host",
        default=os.environ.get("TABLENS_HOST", "127.0.0.1"),
        help="Loopback bind host (default: 127.0.0.1 or TABLENS_HOST).",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("TABLENS_PORT", "38471")),
        help="Loopback bridge HTTP port (default: 38471 or TABLENS_PORT).",
    )
    parser.add_argument(
        "--token",
        default=os.environ.get("TABLENS_TOKEN", ""),
        help="Pairing secret for X-TabLens-Token (default: TABLENS_TOKEN or ephemeral random).",
    )
    parser.add_argument(
        "--policy-file",
        default=os.environ.get("TABLENS_POLICY_FILE", ""),
        help="Optional JSON file with custom organization redaction regex rules (TABLENS_POLICY_FILE).",
    )
    parser.add_argument(
        "--audit-log",
        default=os.environ.get("TABLENS_AUDIT_LOG", ""),
        help="Optional append-only JSONL compliance audit log path (TABLENS_AUDIT_LOG).",
    )
    parser.add_argument(
        "--version",
        action="version",
        version=f"tablens-mcp {__version__}",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    host = args.host
    port = args.port
    explicit_token = args.token.strip()
    token = explicit_token or secrets.token_urlsafe(32)

    if args.policy_file.strip():
        loaded_rules = load_custom_policy(args.policy_file.strip())
        sys.stderr.write(f"[tablens-mcp] Loaded {loaded_rules} custom policy rules from {args.policy_file.strip()}\n")

    store = TabLensStore(audit_log_path=args.audit_log.strip() or None)
    try:
        bridge = TabLensBridgeServer(store=store, host=host, port=port, token=token)
    except OSError as exc:
        sys.stderr.write(
            f"[tablens-mcp] Failed to bind http://{host}:{port} ({exc}). "
            "If another session is already running, set TABLENS_PORT=0 (ephemeral port) or a distinct port.\n"
        )
        sys.stderr.flush()
        return 1
    bridge.start_background()

    sys.stderr.write(f"[tablens-mcp] Loopback bridge listening on http://{host}:{bridge.actual_port}\n")
    if not explicit_token:
        sys.stderr.write(f"[tablens-mcp] Ephemeral pairing token: {token}\n")
    sys.stderr.flush()

    router = TabLensMcpRouter(store=store, bridge_port=bridge.actual_port)
    try:
        serve_stdio(sys.stdin, sys.stdout, router)
    except KeyboardInterrupt:
        pass
    finally:
        bridge.stop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
