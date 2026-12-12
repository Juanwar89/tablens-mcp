# Changelog

All notable changes to **TabLens MCP** are documented in this file.

## [0.3.3] - 2026-12-12
### Added
- **Complete action lifecycle MCP tools (10 annotated tools total):**
  - `cancel_tab_action` — idempotently withdraw a `pending_approval` action before the user approves it (refuses to overwrite already-approved/rejected actions).
  - `list_tab_actions` — inspect recent action history ordered newest-first with optional `tab_id`, `status`, and `limit` filters.
  - `get_action_status(wait_seconds=...)` — condition-variable long-polling (`0–30s`) so agents can await human approval without manual polling loops.
- **High-intent client setup guide** (`docs/connect-claude-cursor-logged-in-chrome-mcp.html`) and explicit AI-search `robots.txt` allowlist (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `ClaudeBot`, `Google-Extended`).

## [0.3.2] - 2026-12-11
### Added
- **Chrome Web Store 1-click install** published (`lkonogpbkgjkbegiddmboffofhihhbgc`), wired into README, interactive docs site, and `llms.txt`.
- Synchronized package metadata (`pyproject.toml`, `server.json`, `server.__version__`) to `0.3.2`.
- Enterprise `TABLENS_POLICY_FILE` custom organization regex rules and `TABLENS_AUDIT_LOG` append-only JSONL compliance audit logging (`--policy-file`, `--audit-log`).
- 5-stage animated secret-redaction & token-reduction demonstration (`store_assets/demo_redaction_live.gif`) and reproducible benchmark tear-down (`docs/browser-mcp-security-benchmark.html`).
- Persistent leak-shield counter in the browser-local interactive playground.
- `SECURITY.md` and `CHANGELOG.md` governance documentation.

## [0.3.1] - 2026-12-10
### Added
- PEP 621 `pyproject.toml` zero-dependency packaging (`uvx` / `pip` `tablens-mcp` CLI), non-root `Dockerfile`, `glama.json`, and `server.json`.
- MCP 2025 tool `annotations` (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) across all 8 tools and protocol negotiation up to `2025-11-25`.
- Live GitHub Pages documentation site (`https://juanwar89.github.io/tablens-mcp/`) with 5-client MCP config generator and local redaction playground.

## [0.3.0] - 2026-12-10
### Added
- Full-page 60,000-char semantic DOM traversal including open Shadow DOM and structured `<table>` / `[role="grid"]` extraction.
- Up to 5-screen stitched full-page screenshots with scroll restoration.
- Opt-in cross-site `Live Auto-Sync` (`LIVE` badge) and Multi-Tab Live Watch.
- Daylight DevTools popup redesign and bespoke browser-tab + optical-lens icon (`16/48/128`).
