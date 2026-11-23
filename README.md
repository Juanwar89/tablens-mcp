# TabLens MCP

**Opt-in, zero-bypass Browser Context Bridge for AI Coding Agents (Antigravity, Claude Code, Cursor, VS Code).**  
Share live viewport screenshots, cleaned semantic DOM, and console/network errors from the specific Chrome tab you choose — with **automatic linear-time secret redaction** and **human-in-the-loop Approve / Reject controls** before any DOM action executes.

---

## Architecture

```text
[Chrome Tab (Opt-In Only)]
   └─ MV3 Extension (`activeTab`, `scripting`, `storage` — no `<all_urls>`, no `cookies`)
        ├─ One-click "Share Tab Now" / "Stop Sharing"
        ├─ Client-side redaction (masks passwords, JWTs, API keys, Bearer, Luhn cards)
        └─ Human Approval Queue ("Approve & Run" / "Reject" buttons)
              │  http://127.0.0.1:38471 + X-TabLens-Token + Strict Extension CORS
              ▼
[Python 3 Stdlib MCP Server + Loopback Bridge (`server/`)]
   ├─ Zero third-party pip dependencies
   ├─ Server-side defense-in-depth redactor + URL query scrubber + audit counters
   └─ JSON-RPC 2.0 MCP stdio (`tools/list`, multimodal PNG `get_tab_screenshot`, etc.)
              │
[Optional Native C++20 Engine (`native/redactor.cpp`)]
   └─ O(N) backtracking-free secret scanner + built-in throughput benchmark
```

---

## Security & Privacy Model (Zero Bypass)

- **Zero credential harvesting:** Does **not** request `cookies`, `history`, `tabs`, or `<all_urls>`. Cannot read non-shared tabs or Chrome's encrypted cookie jar.
- **Defense-in-depth secret redaction (Client + Server):** Automatically masks JWTs, GitHub PATs (`ghp_`/`github_pat_`), AWS keys (`AKIA`/`ASIA`), Google keys (`AIza`), Stripe/OpenAI style `sk-` keys, `Bearer` tokens, `Authorization:`/`Cookie:`/`Set-Cookie:` headers, sensitive URL query params, password fields, and Luhn-valid payment cards.
- **Human-in-the-loop gate:** Agents cannot silently click or type on your page. Calling `request_tab_action` only queues `pending_approval` until you explicitly click **Approve & Run** inside the Chrome extension popup, and automated `fill` is refused for password/card/token selectors.
- **Loopback origin lock:** Binds strictly to `127.0.0.1`, requires a constant-time verified `X-TabLens-Token`, and rejects browser web origins (`403 Forbidden`) with CORS restricted exclusively to `chrome-extension://` and `moz-extension://`.

---

## Quick Setup

### 1. Load the Chrome MV3 Extension
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `tablens-mcp/extension/`.

### 2. Connect to Antigravity (or Claude Code / Cursor)
Add [examples/antigravity_mcp_config.json](examples/antigravity_mcp_config.json) into `~/.gemini/config/mcp_config.json`, replacing `PYTHONPATH` with your local path and `TABLENS_TOKEN` with your own random secret:

```json
{
  "mcpServers": {
    "tablens": {
      "command": "python",
      "args": ["-m", "server"],
      "env": {
        "PYTHONPATH": "c:/Users/juanc/Downloads/IA/tablens-mcp",
        "TABLENS_HOST": "127.0.0.1",
        "TABLENS_PORT": "38471",
        "TABLENS_TOKEN": "replace-with-a-long-random-secret-token"
      }
    }
  }
}
```

Then open the **TabLens MCP** Chrome popup, enter port `38471` and that same `TABLENS_TOKEN`, click **Save & Test**, and click **Share Tab Now** on any tab you want your AI agent to inspect.

---

## Exposed MCP Tools

| Tool | Purpose |
| :--- | :--- |
| `check_bridge_status` | Bridge port, count of shared tabs, and pending action count |
| `list_shared_tabs` | List tabs currently opted-in by the user |
| `get_tab_dom` | Redacted semantic headings, controls with safe CSS selectors, and text excerpt |
| `get_tab_console_errors` | Captured console errors/warnings with scrubbed secrets |
| `get_tab_screenshot` | Direct MCP multimodal `image/png` block of the shared viewport |
| `request_tab_action` | Queue `click`, `fill`, `scroll`, or `focus` into `pending_approval` |
| `get_action_status` | Check `pending_approval`, `approved`, `rejected`, or `failed` result |
| `get_redaction_audit` | Cumulative count of automatically scrubbed secrets by category |

---

## Native C++20 Redactor & Benchmark (`native/redactor.cpp`)

Compile with zero warnings:

```bash
clang++ -std=c++20 -O2 -Wall -Wextra -Werror native/redactor.cpp -o native/tablens_redactor
./native/tablens_redactor --self-test
./native/tablens_redactor --benchmark 10
```

## Run Full Test Suite

```bash
python -m unittest discover -s tests -v
```

---

## License & Support

- MIT License ([LICENSE](LICENSE))
- Built by [Juanwar89](https://github.com/Juanwar89) — if TabLens MCP saves you time, support the project on [Ko-fi](https://ko-fi.com/juanwar89).
