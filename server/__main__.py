"""CLI entrypoint running both the loopback bridge HTTP server and MCP stdio server."""

from __future__ import annotations

import os
import secrets
import sys

from .bridge_http import TabLensBridgeServer
from .mcp_server import TabLensMcpRouter, serve_stdio
from .store import TabLensStore


def main() -> int:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    host = os.environ.get("TABLENS_HOST", "127.0.0.1")
    port = int(os.environ.get("TABLENS_PORT", "38471"))
    env_token = os.environ.get("TABLENS_TOKEN")
    token = env_token or secrets.token_urlsafe(32)

    store = TabLensStore()
    bridge = TabLensBridgeServer(store=store, host=host, port=port, token=token)
    bridge.start_background()

    sys.stderr.write(f"[tablens-mcp] Loopback bridge listening on http://{host}:{bridge.actual_port}\n")
    if not env_token:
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
