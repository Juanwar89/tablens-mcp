# TabLens MCP

[![Cloud QA & C++20](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml/badge.svg)](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml)
[![Glama MCP Server](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docs & Live Redaction Demo](https://img.shields.io/badge/Docs-Live%20Demo-0b57d0.svg)](https://juanwar89.github.io/tablens-mcp/)

**Opt-in, zero-bypass Browser Context Bridge for AI Coding Agents (Antigravity, Claude Desktop / Claude Code, Cursor, VS Code, Windsurf).**

Let your AI agent inspect **already-logged-in Chrome tabs** — full-page DOM (`60,000` chars + open Shadow DOM + structured tables), 5-screen stitched screenshots, cross-site `Live Auto-Sync`, multi-tab watch, and console errors — with **linear-time C++20 / Python secret redaction** and **human Approve / Reject controls** before any DOM action runs. Zero cookie harvesting, zero remote debugging ports, zero third-party Python dependencies.

- **Live Docs, Config Generator & Interactive Secret Redaction Demo:** https://juanwar89.github.io/tablens-mcp/
- **Extension Releases (ZIP):** https://github.com/Juanwar89/tablens-mcp/releases

![TabLens MCP Overview](store_assets/screenshot_1_overview_1280x800.png)

---

## What's New in v0.3.1
- **1-Command Install (`uvx` / `pip` / Docker):** Packaged with `pyproject.toml` (`tablens-mcp` CLI entrypoint), zero runtime dependencies, `server.json`, `glama.json`, and a non-root `Dockerfile`.
- **MCP 2025 Tool Annotations:** All 8 tools expose `readOnlyHint`, `destructiveHint`, `idempotentHint`, and `openWorldHint` metadata and negotiate up to protocol `2025-11-25`.
- **Interactive Docs & Redaction Playground:** Live GitHub Pages site at https://juanwar89.github.io/tablens-mcp/ with an interactive client config generator and browser-local secret redactor demo.
- **From v0.3.0:** Clean daylight DevTools popup UI, bespoke browser-tab + optical-lens icon, Multi-Tab Live Watch, and cross-site opt-in `Live Auto-Sync` (`LIVE` badge via `optional_host_permissions`).

---

## Quick Setup (1 Minute)

### 1. Run the MCP Server (Zero-Dependency Python 3.10+)

**Option A — 1-command with `uvx` (recommended):**
```json
{
  "mcpServers": {
    "tablens": {
      "command": "uvx",
      "args": ["--from", "git+https://github.com/Juanwar89/tablens-mcp", "tablens-mcp"],
      "env": {
        "TABLENS_HOST": "127.0.0.1",
        "TABLENS_PORT": "38471",
        "TABLENS_TOKEN": "replace-with-a-long-random-secret-token"
      }
    }
  }
}
```

**Option B — Install CLI via `pip`:**
```bash
pip install git+https://github.com/Juanwar89/tablens-mcp
tablens-mcp --version
```

**Option C — Run directly from a local clone (`python -m server`):**
See [examples/antigravity_mcp_config.json](examples/antigravity_mcp_config.json) or use the [interactive config generator](https://juanwar89.github.io/tablens-mcp/#setup) for Antigravity, Claude Desktop/Code, Cursor, VS Code, and Windsurf.

### 2. Load the Chrome MV3 Extension
1. Download the pre-packaged extension from [Releases](https://github.com/Juanwar89/tablens-mcp/releases/latest) (or clone this repo).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/`.
3. Open the **TabLens MCP** popup, enter port `38471` and your matching `TABLENS_TOKEN`, click **Save & Test**, and click **Share Full Page** or **Enable Live Auto-Sync** on the tab you want your agent to inspect.

---

## Architecture

```text
[Chrome Tab (Opt-In Only)]
   └─ MV3 Extension (`activeTab`, `scripting`, `storage`, `alarms` — no `<all_urls>`, no `cookies`)
        ├─ One-click "Share Full Page" (stitched screenshot + 60k-char DOM + open Shadow DOM + tables)
        ├─ Opt-in "Live Auto-Sync" per origin + Multi-Tab Watch (green LIVE badge, stops on tab close)
        ├─ Client-side redaction (masks passwords, JWTs, API keys, Bearer, Luhn cards)
        └─ Human Approval Queue ("Approve & Run" / "Reject" buttons)
              │  http://127.0.0.1:38471 + X-TabLens-Token + Strict Extension CORS
              ▼
[Python 3 Stdlib MCP Server + Loopback Bridge (`server/`)]
   ├─ Zero third-party pip dependencies (`uvx` / `pip` / `python -m server`)
   ├─ Server-side defense-in-depth redactor + URL query scrubber + audit counters
   └─ JSON-RPC 2.0 MCP stdio (`tools/list` with MCP annotations, multimodal screenshots)
              │
[Optional Native C++20 Engine (`native/redactor.cpp`)]
   └─ O(N) backtracking-free secret scanner + built-in throughput benchmark
```

---

## Security & Privacy Model (Zero Bypass)

![TabLens Secret Redaction and Human Approval](store_assets/screenshot_2_redaction_1280x800.png)

- **Zero credential harvesting:** Does **not** request `cookies`, `history`, `tabs`, or `<all_urls>`. Cannot read non-shared tabs or Chrome's encrypted cookie jar.
- **Defense-in-depth secret redaction (Client + Server):** Automatically masks JWTs, GitHub PATs (`ghp_`/`github_pat_`), AWS keys (`AKIA`/`ASIA`), Google keys (`AIza`), Stripe/OpenAI `sk-` keys, `Bearer` tokens, `Authorization:`/`Cookie:`/`Set-Cookie:` headers, sensitive URL query params/fragments, password fields, and Luhn-valid payment cards.
- **Human-in-the-loop gate:** Agents cannot silently click or type on your page. `request_tab_action` queues `pending_approval` until you click **Approve & Run** inside Chrome, and automated `fill` is blocked on password/card/token selectors.
- **Loopback origin lock:** Binds strictly to `127.0.0.1`, verifies `X-TabLens-Token` in constant time, and rejects web origins (`403 Forbidden`) with CORS restricted exclusively to `chrome-extension://` and `moz-extension://`.

---

## Exposed MCP Tools

| Tool | Annotations | Purpose |
| :--- | :--- | :--- |
| `check_bridge_status` | `readOnlyHint: true` | Bridge port, count of shared tabs, and pending action count |
| `list_shared_tabs` | `readOnlyHint: true` | List tabs currently opted-in by the user |
| `get_tab_dom` | `readOnlyHint: true` | Redacted full-page DOM (`60k` chars), headings, open Shadow DOM, tables & controls |
| `get_tab_console_errors` | `readOnlyHint: true` | Captured console errors/warnings with scrubbed secrets |
| `get_tab_screenshot` | `readOnlyHint: true` | Direct MCP multimodal image block (viewport or 5-screen stitched full page) |
| `request_tab_action` | `destructiveHint: false` (human gate) | Queue `click`, `fill`, `scroll`, or `focus` into `pending_approval` |
| `get_action_status` | `readOnlyHint: true` | Check `pending_approval`, `approved`, `rejected`, or `failed` result |
| `get_redaction_audit` | `readOnlyHint: true` | Cumulative count of automatically scrubbed secrets by category |

---

## Native C++20 Redactor & Test Suite

```bash
clang++ -std=c++20 -O2 -Wall -Wextra -Werror native/redactor.cpp -o native/tablens_redactor
./native/tablens_redactor --self-test
./native/tablens_redactor --benchmark 10

python -m unittest discover -s tests -v
```

---

## Honest Limitations
- Chrome restricts content script injection on `chrome://`, `edge://`, and Chrome Web Store gallery pages.
- Requires running the lightweight local Python bridge (`127.0.0.1`) alongside Chrome (there is no remote cloud server by design).

---

## Try it on Glama

TabLens MCP is indexed on the [Glama MCP Server Directory](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp):

[![TabLens MCP Glama Badge](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp/badge)](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp)

Visit the [TabLens MCP Glama listing](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp) to:
- browse the server's 8 annotated MCP tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

---

## Commercial Support, Pro Features & Custom MCP Bridges
- **Core Open Source (MIT):** Free forever for individual developers.
- **Need a Custom Private MCP Server or Enterprise Redaction Rules?** Request a fixed-scope build connecting internal CRMs, ERPs, compliance audit logs, or legacy browser dashboards to Antigravity / Claude / Cursor at https://juanwar89.github.io/
- **Support Development:** https://ko-fi.com/juanwar89
