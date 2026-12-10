# TabLens MCP

[![Cloud QA & C++20](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml/badge.svg)](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml)

**Opt-in, zero-bypass Browser Context Bridge for AI Coding Agents (Antigravity, Claude Desktop / Claude Code, Cursor, Windsurf, VS Code).**

Let your AI agent inspect **already-logged-in Chrome tabs** — full-page DOM (`60,000` chars + open Shadow DOM + structured tables), stitched full-page screenshots, live `Auto-Sync` mode, and console errors — with **linear-time C++20 secret redaction** and **human Approve / Reject controls** before any DOM action runs. Zero cookie harvesting, zero remote debugging ports.

---

## What's New in v0.2.0
- **Full-Page Deep DOM & Tables:** Reads up to `60,000` redacted characters, traverses open Shadow DOM roots and same-origin iframes, and extracts structured `<table>` / `[role="grid"]` data even below the fold.
- **Stitched Full-Page Screenshots:** Automatically scrolls up to 5 viewports, stitches them into one image, and restores your exact scroll position.
- **Opt-In Live Auto-Sync (`LIVE` badge):** Request permission for a single origin once (`optional_host_permissions`), and TabLens automatically re-syncs on navigation, reload, tab switch, or every 30s until you click Stop or close the tab.

---

## Architecture

```text
[Chrome Tab (Opt-In Only)]
   └─ MV3 Extension (`activeTab`, `scripting`, `storage`, `alarms` — no `<all_urls>`, no `cookies`)
        ├─ One-click "Share Full Page" (stitched screenshot + 60k-char DOM + tables)
        ├─ Opt-in "Live Auto-Sync" per origin (green LIVE badge, stops on tab close)
        ├─ Client-side redaction (masks passwords, JWTs, API keys, Bearer, Luhn cards)
        └─ Human Approval Queue ("Approve & Run" / "Reject" buttons)
              │  http://127.0.0.1:38471 + X-TabLens-Token + Strict Extension CORS
              ▼
[Python 3 Stdlib MCP Server + Loopback Bridge (`server/`)]
   ├─ Zero third-party pip dependencies
   ├─ Server-side defense-in-depth redactor + URL query scrubber + audit counters
   └─ JSON-RPC 2.0 MCP stdio (`tools/list`, multimodal PNG/JPEG `get_tab_screenshot`, etc.)
              │
[Optional Native C++20 Engine (`native/redactor.cpp`)]
   └─ O(N) backtracking-free secret scanner + built-in throughput benchmark
```

---

## Security & Privacy Model (Zero Bypass)

- **Zero credential harvesting:** Does **not** request `cookies`, `history`, `tabs`, or `<all_urls>`. Cannot read non-shared tabs or Chrome's encrypted cookie jar.
- **Defense-in-depth secret redaction (Client + Server):** Automatically masks JWTs, GitHub PATs (`ghp_`/`github_pat_`), AWS keys (`AKIA`/`ASIA`), Google keys (`AIza`), Stripe/OpenAI `sk-` keys, `Bearer` tokens, `Authorization:`/`Cookie:`/`Set-Cookie:` headers, sensitive URL query params, password fields, and Luhn-valid payment cards.
- **Human-in-the-loop gate:** Agents cannot silently click or type on your page. `request_tab_action` queues `pending_approval` until you click **Approve & Run** inside Chrome, and automated `fill` is blocked on password/card/token selectors.
- **Loopback origin lock:** Binds strictly to `127.0.0.1`, verifies `X-TabLens-Token` in constant time, and rejects web origins (`403 Forbidden`) with CORS restricted exclusively to `chrome-extension://` and `moz-extension://`.

---

## Quick Setup (2 Minutes)

### 1. Load the Chrome MV3 Extension
1. Download the pre-packaged extension from [Releases](https://github.com/Juanwar89/tablens-mcp/releases) or clone this repo.
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/`.

### 2. Connect to Antigravity, Claude Desktop, or Cursor
Add [examples/antigravity_mcp_config.json](examples/antigravity_mcp_config.json) to your MCP client config (`~/.gemini/config/mcp_config.json`, `claude_desktop_config.json`, or Cursor MCP settings), replacing `PYTHONPATH` and `TABLENS_TOKEN`:

```json
{
  "mcpServers": {
    "tablens": {
      "command": "python",
      "args": ["-m", "server"],
      "env": {
        "PYTHONPATH": "/absolute/path/to/tablens-mcp",
        "TABLENS_HOST": "127.0.0.1",
        "TABLENS_PORT": "38471",
        "TABLENS_TOKEN": "replace-with-a-long-random-secret-token"
      }
    }
  }
}
```

Open the **TabLens MCP** popup in Chrome, enter port `38471` and the same `TABLENS_TOKEN`, click **Save & Test**, and click **Share Full Page** or **Enable Live Auto-Sync** on the tab you want your AI agent to inspect.

---

## Exposed MCP Tools

| Tool | Purpose |
| :--- | :--- |
| `check_bridge_status` | Bridge port, count of shared tabs, and pending action count |
| `list_shared_tabs` | List tabs currently opted-in by the user |
| `get_tab_dom` | Redacted full-page DOM (`60k` chars), headings, structured tables, controls & metrics |
| `get_tab_console_errors` | Captured console errors/warnings with scrubbed secrets |
| `get_tab_screenshot` | Direct MCP multimodal image block (viewport or stitched full page) |
| `request_tab_action` | Queue `click`, `fill`, `scroll`, or `focus` into `pending_approval` |
| `get_action_status` | Check `pending_approval`, `approved`, `rejected`, or `failed` result |
| `get_redaction_audit` | Cumulative count of automatically scrubbed secrets by category |

---

## Native C++20 Redactor & Test Suite

```bash
clang++ -std=c++20 -O2 -Wall -Wextra -Werror native/redactor.cpp -o native/tablens_redactor
./native/tablens_redactor --self-test
./native/tablens_redactor --benchmark 10

python -m unittest discover -s tests -v
```

---

## Commercial Support, Pro Features & Custom MCP Bridges
- **Core Open Source (MIT):** Free forever for individual developers.
- **Need a Custom Private MCP Server or Enterprise Redaction Rules?** If your team wants a custom MCP bridge connecting internal CRMs, ERPs, compliance audit logs, or legacy browser dashboards to Antigravity / Claude / Cursor, request a fixed-scope build at https://juanwar89.github.io/
- **Support Development / Early Pro Access:** https://ko-fi.com/juanwar89
