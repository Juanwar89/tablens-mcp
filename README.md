# TabLens MCP
<!-- mcp-name: io.github.Juanwar89/tablens-mcp -->

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-juanwar89-tablens-mcp-c1f88c43/badge.svg)](https://www.tensorblock.co/mcp/servers/github-juanwar89-tablens-mcp-c1f88c43)

[![Cloud QA & C++20](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml/badge.svg)](https://github.com/Juanwar89/tablens-mcp/actions/workflows/cloud_workers.yml)
[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install%20Extension-0b57d0.svg)](https://chromewebstore.google.com/detail/lkonogpbkgjkbegiddmboffofhihhbgc)
[![Glama MCP Server](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Docs & Live Redaction Demo](https://img.shields.io/badge/Docs-Live%20Demo-0b57d0.svg)](https://juanwar89.github.io/tablens-mcp/)

**Stop handing your entire Chrome cookie jar (`--remote-debugging-port`) or live `.env` / API keys to AI coding agents — and stop burning 13,000+ tokens re-logging into headless browsers.**

**TabLens MCP** lets Claude Code, Claude Desktop, Cursor, Antigravity, VS Code, and Windsurf inspect **the Chrome tab you already have logged in** — extracting clean full-page DOM + tables (`~96.7%` fewer tokens than raw HTML), scrubbing credentials locally at **`287 MB/s`** (C++20 linear-time engine) **before text leaves your machine**, and gating every click/fill behind a human **Approve / Reject** button inside Chrome.

- **1-Click Chrome Extension (Chrome Web Store):** https://chromewebstore.google.com/detail/lkonogpbkgjkbegiddmboffofhihhbgc
- **Interactive Playground & 1-Click Config Generator:** https://juanwar89.github.io/tablens-mcp/
- **Client Setup Guide (Claude Desktop, Claude Code, Cursor, VS Code, Windsurf):** https://juanwar89.github.io/tablens-mcp/connect-claude-cursor-logged-in-chrome-mcp.html
- **Offline ZIP / Source Releases (`v0.3.4`):** https://github.com/Juanwar89/tablens-mcp/releases/latest

![TabLens MCP Live Secret Redaction & Human Action Gate](store_assets/demo_redaction_live.gif)

---

## Why Developers Switch to TabLens MCP (Measured Benchmark)

Benchmarked on a 54.2 KB authenticated SaaS billing dashboard containing 25 invoice rows and 4 live credentials (`sk-proj-`, `AKIA`, `ghp_`, `Bearer`), plus a 20 MB synthetic stress corpus on `clang++ -O2 -std=c++20`:

| Capability | Chrome `--remote-debugging-port` (CDP) | Headless Playwright MCP | **TabLens MCP** |
| :--- | :--- | :--- | :--- |
| **Existing 2FA / SSO session** | Reuses session, **exposes entire profile** | Must re-login & pass 2FA again | **Uses your open tab (strictly opt-in)** |
| **Cookie jar & history access** | Full access to all open tabs & cookies | Isolated profile | **Zero (`no cookies`, `no <all_urls>`, `no history`)** |
| **Context cost (54 KB SaaS tab)** | ~13,546 tokens (raw HTML/SVG bloat) | ~6,000–13,500 tokens | **~444 tokens (`-96.7%` semantic DOM + tables)** |
| **API keys, JWTs & Luhn cards** | Sent raw to cloud LLM | Sent raw to cloud LLM | **Scrubbed locally before LLM (`287 MB/s` C++20)** |
| **Clicks & form fills** | Silent execution | Silent execution | **Human `Approve & Run` / `Reject` queue in Chrome** |

---

## Quick Setup (60 Seconds)

### 1. Run the MCP Server (Zero Third-Party Python Dependencies)

**Option A — 1-command with `uvx` (recommended):**
```json
{
  "mcpServers": {
    "tablens": {
      "command": "uvx",
      "args": ["--from", "git+https://github.com/Juanwar89/tablens-mcp", "tablens-mcp"],
      "env": {
        "TABLENS_HOST": "127.0.0.1",
        "TABLENS_PORT": "${TABLENS_PORT:-38471}",
        "TABLENS_TOKEN": "${TABLENS_TOKEN}"
      }
    }
  }
}
```

**Option B — Claude Code CLI (1-line setup):**
```bash
claude mcp add tablens -e TABLENS_HOST=127.0.0.1 -e TABLENS_PORT=38471 -e TABLENS_TOKEN="$TABLENS_TOKEN" -- uvx --from git+https://github.com/Juanwar89/tablens-mcp tablens-mcp
```

**Option C — VS Code (`.vscode/mcp.json`):**
```json
{
  "servers": {
    "tablens": {
      "type": "stdio",
      "command": "uvx",
      "args": ["--from", "git+https://github.com/Juanwar89/tablens-mcp", "tablens-mcp"],
      "env": {
        "TABLENS_HOST": "127.0.0.1",
        "TABLENS_PORT": "${TABLENS_PORT:-38471}",
        "TABLENS_TOKEN": "${TABLENS_TOKEN}"
      }
    }
  }
}
```

**Option D — Install CLI via `pip` or local clone (`python -m server`):**
```bash
pip install git+https://github.com/Juanwar89/tablens-mcp
tablens-mcp --version
```
See [examples/antigravity_mcp_config.json](examples/antigravity_mcp_config.json) or generate ready-to-paste JSON for Antigravity, Claude, Cursor, VS Code, or Windsurf at https://juanwar89.github.io/tablens-mcp/#setup.

### 2. Pair the Chrome MV3 Extension (15-Second Auto-Token Setup)
1. **Recommended (1-click):** Install **[TabLens MCP Bridge from the Chrome Web Store](https://chromewebstore.google.com/detail/lkonogpbkgjkbegiddmboffofhihhbgc)**.
   - *Offline / Developer Mode alternative:* Download `tablens-mcp-v0.3.4.zip` from [Releases](https://github.com/Juanwar89/tablens-mcp/releases/latest) (or use `extension/` from this repo), open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `extension/`.
2. Open the **TabLens MCP** popup — it auto-generates a local `tl_...` pairing token on first launch. Pick your AI client (Claude / Cursor / Antigravity / Claude Code CLI / VS Code), click **Copy MCP Config**, paste into your client config and restart it, then click **Save & Test** → **Full-Page Capture** or **Follow Tab Across Sites** (`LIVE` badge).

### Troubleshooting Quick Fixes
| Symptom | Fix |
| :--- | :--- |
| **`Bridge not running` in popup** | Restart your AI IDE/desktop app after pasting the MCP JSON so the client launches the stdio bridge on `127.0.0.1:38471`. |
| **`Token mismatch`** | Copy the exact `tl_...` token from the Chrome popup into `TABLENS_TOKEN` (or use **Copy MCP Config** inside the popup). |
| **`spawn uvx ENOENT` on macOS/Windows GUI apps** | Use the absolute path to `uvx` (e.g. `~/.local/bin/uvx`) or install via `pip` and set `"command": "tablens-mcp"`. |
| **`0 shared tabs` in agent response** | Click **Full-Page Capture** or **Follow Tab Across Sites** on a standard `http://` or `https://` tab (`chrome://` and Web Store pages are restricted by Chrome). |
| **`get_tab_screenshot` warning** | Text redaction scrubs DOM text, console output, and network errors — screenshots capture rendered viewport pixels and are **not** OCR-redacted. |
| **Running 2+ concurrent IDE sessions** | Each stdio MCP process binds its own loopback port. Set a distinct `TABLENS_PORT` (or `TABLENS_PORT=0` for an ephemeral OS port) and match it in the extension popup. |

---

## Security & Privacy Architecture (Zero Bypass)

![TabLens Secret Redaction and Human Approval](store_assets/screenshot_2_redaction_1280x800.png)

- **Zero credential harvesting:** Requests only `activeTab`, `scripting`, `storage`, `alarms`. Cannot read non-shared tabs or Chrome's encrypted cookie jar.
- **Defense-in-depth redaction (Extension + Python + C++20):** Masks JWTs, GitHub PATs (`ghp_`/`github_pat_`), AWS keys (`AKIA`/`ASIA`), Google keys (`AIza`), Stripe/OpenAI `sk-` keys, `Bearer` tokens, `Authorization:`/`Cookie:`/`Set-Cookie:` headers, sensitive URL query params/fragments, password fields, and Luhn-valid payment cards.
- **Human-in-the-loop gate:** `request_tab_action` never auto-clicks. Every action enters `pending_approval` inside Chrome, and automated `fill` is hard-blocked on password/card/token selectors.
- **Loopback origin lock:** Binds strictly to `127.0.0.1`, verifies `X-TabLens-Token` in constant time, and rejects web page origins (`403 Forbidden`) with CORS locked exclusively to `chrome-extension://` and `moz-extension://`.

---

## Exposed MCP Tools (MCP 2025 Annotated)

| Tool | Annotations | Purpose |
| :--- | :--- | :--- |
| `check_bridge_status` | `readOnlyHint: true` | Bridge port, count of shared tabs, and pending action count |
| `list_shared_tabs` | `readOnlyHint: true` | List tabs currently opted-in by the user |
| `get_tab_dom` | `readOnlyHint: true` | Redacted full-page DOM (`60k` chars), headings, open Shadow DOM, tables & controls |
| `get_tab_console_errors` | `readOnlyHint: true` | Captured console errors/warnings with scrubbed secrets |
| `get_tab_screenshot` | `readOnlyHint: true` | Direct MCP multimodal image block (viewport or 5-screen stitched full page; pixels are not OCR-redacted) |
| `request_tab_action` | `destructiveHint: false` (human gate) | Queue `click`, `fill`, `scroll`, or `focus` into `pending_approval` |
| `get_action_status` | `readOnlyHint: true` | Check `pending_approval`, `approved`, `rejected`, `cancelled`, or `failed` (supports `wait_seconds` long-poll up to 30s) |
| `cancel_tab_action` | `idempotentHint: true` | Withdraw a `pending_approval` action before the user approves it |
| `list_tab_actions` | `readOnlyHint: true` | Inspect recent action history filtered by `tab_id`, `status`, and `limit` |
| `get_redaction_audit` | `readOnlyHint: true` | Cumulative count of automatically scrubbed secrets by category |

---

## Reproduce the C++20 Benchmark & Test Suite Locally

```bash
clang++ -std=c++20 -O2 -Wall -Wextra -Werror native/redactor.cpp -o native/tablens_redactor
./native/tablens_redactor --self-test
./native/tablens_redactor --benchmark 20

python -m unittest discover -s tests -v
```

---

## Honest Limitations
- Chrome restricts content script injection on `chrome://`, `edge://`, and Chrome Web Store gallery pages.
- Local secret redaction scrubs **DOM text, console logs, and failed network summaries**; screenshots capture rendered pixels and are **not** OCR-redacted.
- Requires running the lightweight local Python bridge (`127.0.0.1`) alongside Chrome (no cloud relay by design); concurrent IDE sessions need distinct `TABLENS_PORT` values (or `TABLENS_PORT=0`).

---

## Try it on Glama

TabLens MCP is indexed on the [Glama MCP Server Directory](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp):

[![TabLens MCP Glama Badge](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp/badge)](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp)

Visit the [TabLens MCP Glama listing](https://glama.ai/mcp/servers/Juanwar89/tablens-mcp) to:
- browse the server's 10 annotated MCP tools and check its quality score
- test the server online using [MCP Inspector](https://glama.ai/mcp/inspector)

---

## Editions & Custom Enterprise MCP Builds

| Tier | Price | What You Get |
| :--- | :--- | :--- |
| **Individual Open Source** | **Free (MIT)** | Full Chrome MV3 extension, 10 MCP tools, Live Auto-Sync, Multi-Tab Watch, Python & C++20 redactor. |
| **Team Policy Pack (Early License)** | **$19 one-time** | Custom organization regex rulepack (`INTERNAL_ID`, custom auth headers), JSONL compliance audit export & priority rule support → [Unlock Instant ZIP ($19)](https://ko-fi.com/s/5e84bf0a22) |
| **Custom Private MCP Bridge (72h)** | **$250 fixed scope** | Done-for-you private MCP server + MV3 extension tailored to your internal CRM, ERP, or SOC2/HIPAA portal with E2E tests → [Request Fixed-Scope Build](https://juanwar89.github.io/#contact) |
