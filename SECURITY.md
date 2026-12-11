# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `0.3.x` | Yes |
| `< 0.3.0` | No |

## Security Boundaries
- **Strictly Opt-In Chrome MV3:** Requests only `activeTab`, `scripting`, `storage`, and `alarms` (plus per-origin `optional_host_permissions` only when the user explicitly clicks Enable Live Auto-Sync). Never requests `cookies`, `history`, `tabs`, `webRequest`, or `<all_urls>`.
- **Loopback Origin Lock:** The local Python bridge binds strictly to `127.0.0.1`, verifies `X-TabLens-Token` using `hmac.compare_digest` in constant time, and rejects web origins (`403 Forbidden`) with CORS restricted exclusively to `chrome-extension://` and `moz-extension://`.
- **Human-in-the-Loop DOM Actions:** `request_tab_action` never executes automatically; actions enter `pending_approval` inside Chrome and automated `fill` is hard-blocked on password/card/token selectors.

## Reporting a Vulnerability
If you discover a redaction bypass, origin-check flaw, or permission boundary issue, please open a private security advisory at https://github.com/Juanwar89/tablens-mcp/security/advisories/new (do **not** paste real production credentials in public issues).
