(function () {
  "use strict";

  const SENSITIVE_QUERY_KEYS = new Set([
    "token", "key", "apikey", "api_key", "secret", "password", "passwd",
    "auth", "access_token", "refresh_token", "id_token", "session", "sid",
    "sig", "signature", "code"
  ]);

  const SAMPLE_PAYLOAD = [
    "URL: https://dashboard.example.com/auth?code=oauth_demo_98765&tab=analytics#access_token=frag_secret_42",
    "Authorization: Basic dXNlcjpzZWNyZXQ=",
    "Cookie: session_id=demo_cookie_value; theme=light",
    "Header: Bearer tok_demo_secret_1234567890",
    "JWT: eyJhbG" + "ciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMTIzIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c",
    "GitHub PAT: gh" + "p_ExampleToken1234567890AbCdEfGhIj",
    "AWS Key: AKIA" + "1234567890EXAMPL",
    "Google Key: AIz" + "aSyD-ExampleKey_1234567890AbCdEfGhIj",
    "OpenAI Key: sk-pr" + "oj-TestSecretKey1234567890abcd",
    "Test Card (valid Luhn): 4532 0151 1283 0366",
    "Order ID (non-Luhn, kept intact): 4532015112830367"
  ].join("\n");

  const CLIENT_META = {
    antigravity: {
      label: "Antigravity",
      pathHint: "~/.gemini/config/mcp_config.json",
      rootKey: "mcpServers"
    },
    claude: {
      label: "Claude Desktop / Code",
      pathHint: "claude_desktop_config.json or .mcp.json",
      rootKey: "mcpServers"
    },
    cursor: {
      label: "Cursor",
      pathHint: "~/.cursor/mcp.json",
      rootKey: "mcpServers"
    },
    vscode: {
      label: "VS Code",
      pathHint: ".vscode/mcp.json",
      rootKey: "servers"
    },
    windsurf: {
      label: "Windsurf",
      pathHint: "~/.codeium/windsurf/mcp_config.json",
      rootKey: "mcpServers"
    }
  };

  function passesLuhn(raw) {
    const digits = [];
    for (let i = 0; i < raw.length; i += 1) {
      const code = raw.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        digits.push(code - 48);
      }
    }
    if (digits.length < 13 || digits.length > 19) return false;
    if (!digits.some((d) => d !== 0)) return false;
    let sum = 0;
    let dbl = false;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
      let val = dbl ? digits[i] * 2 : digits[i];
      if (val > 9) val -= 9;
      sum += val;
      dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  function scrubUrlString(rawUrl, counts) {
    try {
      const parsed = new URL(rawUrl);
      let changed = false;
      const params = new URLSearchParams(parsed.search);
      const nextParams = new URLSearchParams();
      params.forEach((val, key) => {
        if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
          counts.url_param += 1;
          nextParams.append(key, "[REDACTED:URL_PARAM]");
          changed = true;
        } else {
          nextParams.append(key, val);
        }
      });
      if (changed) {
        parsed.search = nextParams.toString();
      }
      if (parsed.hash && /(access_token|token|id_token|secret)=/i.test(parsed.hash)) {
        counts.url_param += 1;
        parsed.hash = "#[REDACTED:URL_FRAGMENT]";
      }
      return parsed.toString().replace(/%5BREDACTED%3AURL_PARAM%5D/g, "[REDACTED:URL_PARAM]");
    } catch (_err) {
      return rawUrl;
    }
  }

  function redactAll(inputText) {
    const counts = {
      jwt: 0,
      github_token: 0,
      aws_key: 0,
      google_api_key: 0,
      api_key: 0,
      bearer: 0,
      auth_header: 0,
      credit_card: 0,
      url_param: 0
    };

    let current = String(inputText || "");

    current = current.replace(/https?:\/\/[^\s"'<>]+/g, (u) => scrubUrlString(u, counts));

    current = current.replace(/(^|[^A-Za-z0-9_-])(Authorization|Set-Cookie|Cookie):[ \t]*([^\r\n"']+)/gi, (m, pre, hdr, val) => {
      if (val.includes("[REDACTED:")) return m;
      counts.auth_header += 1;
      return pre + hdr + ": [REDACTED:AUTH_HEADER]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_])(Bearer)[ \t]+([A-Za-z0-9_.\-+/=]{8,})/gi, (m, pre, word, val) => {
      if (val.includes("[REDACTED:")) return m;
      counts.bearer += 1;
      return pre + word + " [REDACTED:BEARER]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_.])(eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})(?![A-Za-z0-9_.])/g, (_m, pre) => {
      counts.jwt += 1;
      return pre + "[REDACTED:JWT]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_])((?:github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]{20,})(?![A-Za-z0-9_])/g, (_m, pre) => {
      counts.github_token += 1;
      return pre + "[REDACTED:GITHUB_TOKEN]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_])((?:AKIA|ASIA)[A-Z0-9]{16})(?![A-Za-z0-9_])/g, (_m, pre) => {
      counts.aws_key += 1;
      return pre + "[REDACTED:AWS_KEY]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_-])(AIza[A-Za-z0-9_-]{35})(?![A-Za-z0-9_-])/g, (_m, pre) => {
      counts.google_api_key += 1;
      return pre + "[REDACTED:GOOGLE_API_KEY]";
    });

    current = current.replace(/(^|[^A-Za-z0-9_-])((?:sk-proj-|sk_live_|sk_test_|pk_live_|pk_test_|rk_live_|sk-)[A-Za-z0-9_-]{16,})(?![A-Za-z0-9_-])/g, (_m, pre) => {
      counts.api_key += 1;
      return pre + "[REDACTED:API_KEY]";
    });

    current = current.replace(/(^|[^A-Za-z0-9.])(\d(?:[ -]?\d){12,18})(?![A-Za-z0-9.])/g, (m, pre, cand) => {
      if (passesLuhn(cand)) {
        counts.credit_card += 1;
        return pre + "[REDACTED:CREDIT_CARD]";
      }
      return m;
    });

    return { text: current, counts };
  }

  function randomToken(bytesLen) {
    const arr = new Uint8Array(bytesLen);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i += 1) {
        arr[i] = Math.floor(Math.random() * 256);
      }
    }
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let out = "";
    for (let i = 0; i < arr.length; i += 1) {
      out += alphabet[arr[i] % alphabet.length];
    }
    return out;
  }

  async function copyText(text, statusEl, message) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      if (statusEl) {
        statusEl.textContent = message;
        window.setTimeout(() => {
          if (statusEl.textContent === message) statusEl.textContent = "";
        }, 2500);
      }
    } catch (_err) {
      if (statusEl) statusEl.textContent = "Copy blocked by browser — select text manually.";
    }
  }

  function initConfigGenerator() {
    let activeClient = "antigravity";
    const tabs = Array.from(document.querySelectorAll("[data-client-tab]"));
    const modeSelect = document.getElementById("install-mode");
    const portInput = document.getElementById("cfg-port");
    const tokenInput = document.getElementById("cfg-token");
    const genTokenBtn = document.getElementById("btn-gen-token");
    const copyConfigBtn = document.getElementById("btn-copy-config");
    const copyInstallBtn = document.getElementById("btn-copy-install");
    const outputPre = document.getElementById("config-output");
    const pathHintEl = document.getElementById("config-path-hint");
    const copyStatusEl = document.getElementById("config-copy-status");
    const quickCmdEl = document.getElementById("quick-install-cmd");

    if (!outputPre || !modeSelect || !portInput || !tokenInput) return;

    function buildEntry() {
      const mode = modeSelect.value;
      const port = String(portInput.value || "38471").replace(/[^0-9]/g, "") || "38471";
      const token = tokenInput.value.trim() || "replace-with-a-random-token";

      const env = {
        TABLENS_HOST: "127.0.0.1",
        TABLENS_PORT: port,
        TABLENS_TOKEN: token
      };

      if (mode === "uvx") {
        return {
          command: "uvx",
          args: ["--from", "git+https://github.com/Juanwar89/tablens-mcp", "tablens-mcp"],
          env
        };
      }
      if (mode === "pip") {
        return {
          command: "tablens-mcp",
          args: [],
          env
        };
      }
      return {
        command: "python",
        args: ["-m", "server"],
        env: Object.assign({ PYTHONPATH: "/absolute/path/to/tablens-mcp" }, env)
      };
    }

    function renderConfig() {
      const meta = CLIENT_META[activeClient] || CLIENT_META.antigravity;
      const entry = buildEntry();
      if (activeClient === "vscode") {
        entry.type = "stdio";
      }
      const rootObj = {};
      rootObj[meta.rootKey] = { tablens: entry };
      outputPre.textContent = JSON.stringify(rootObj, null, 2);
      if (pathHintEl) {
        pathHintEl.textContent = meta.label + " config file: " + meta.pathHint;
      }
    }

    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeClient = btn.getAttribute("data-client-tab") || "antigravity";
        tabs.forEach((b) => b.classList.toggle("active", b === btn));
        renderConfig();
      });
    });

    modeSelect.addEventListener("change", renderConfig);
    portInput.addEventListener("input", renderConfig);
    tokenInput.addEventListener("input", renderConfig);

    if (genTokenBtn) {
      genTokenBtn.addEventListener("click", () => {
        tokenInput.value = "tbl_" + randomToken(32);
        renderConfig();
      });
    }

    if (copyConfigBtn) {
      copyConfigBtn.addEventListener("click", () => {
        copyText(outputPre.textContent || "", copyStatusEl, "Config JSON copied to clipboard.");
        showPostValueBar();
      });
    }

    if (copyInstallBtn && quickCmdEl) {
      copyInstallBtn.addEventListener("click", () => {
        copyText(quickCmdEl.textContent || "", copyStatusEl, "Command copied.");
        showPostValueBar();
      });
    }

    renderConfig();
  }

  function showPostValueBar() {
    const bar = document.getElementById("post-value-bar");
    if (bar) bar.classList.remove("is-hidden");
  }

  function initRedactionPlayground() {
    const inputEl = document.getElementById("redact-input");
    const outputEl = document.getElementById("redact-output");
    const auditBar = document.getElementById("redact-audit-bar");
    const impactBanner = document.getElementById("redact-impact-banner");
    const impactPrimary = document.getElementById("redact-impact-primary");
    const impactLifetime = document.getElementById("redact-impact-lifetime");
    const sampleBtn = document.getElementById("btn-load-sample");
    const clearBtn = document.getElementById("btn-clear-sample");

    if (!inputEl || !outputEl || !auditBar) return;

    const STORAGE_KEY = "tablens_demo_scrubbed_lifetime";
    let lifetimeBase = 0;
    try {
      lifetimeBase = parseInt(window.localStorage.getItem(STORAGE_KEY) || "0", 10) || 0;
    } catch (_err) {
      lifetimeBase = 0;
    }
    let lastRecordedTotal = 0;

    const LABELS = [
      ["jwt", "JWT"],
      ["github_token", "GitHub PAT"],
      ["aws_key", "AWS Key"],
      ["google_api_key", "Google Key"],
      ["api_key", "API Key"],
      ["bearer", "Bearer"],
      ["auth_header", "Auth/Cookie Header"],
      ["credit_card", "Luhn Card"],
      ["url_param", "URL Param/Fragment"]
    ];

    function runPlayground() {
      const t0 = window.performance && window.performance.now ? window.performance.now() : Date.now();
      const result = redactAll(inputEl.value);
      const elapsedMs = Math.max(0.05, (window.performance && window.performance.now ? window.performance.now() : Date.now()) - t0);
      outputEl.textContent = result.text;

      while (auditBar.firstChild) {
        auditBar.removeChild(auditBar.firstChild);
      }

      let total = 0;
      LABELS.forEach(([key, label]) => {
        const n = result.counts[key] || 0;
        total += n;
        const chip = document.createElement("span");
        chip.className = n > 0 ? "audit-chip hit" : "audit-chip";
        chip.textContent = label + ": " + n;
        auditBar.appendChild(chip);
      });

      const totalChip = document.createElement("span");
      totalChip.className = total > 0 ? "audit-chip hit" : "audit-chip";
      totalChip.setAttribute("data-redacted-total", String(total));
      totalChip.textContent = "Total scrubbed: " + total;
      auditBar.insertBefore(totalChip, auditBar.firstChild);

      if (total > lastRecordedTotal) {
        lifetimeBase += (total - lastRecordedTotal);
        try {
          window.localStorage.setItem(STORAGE_KEY, String(lifetimeBase));
        } catch (_err) {
          // Ignore storage quota errors in private mode
        }
      }
      lastRecordedTotal = total;

      if (impactBanner && impactPrimary && impactLifetime) {
        if (total > 0) {
          impactBanner.classList.remove("is-neutral");
          impactPrimary.textContent =
            "Blocked " + total + " live credential" + (total === 1 ? "" : "s") +
            " in " + elapsedMs.toFixed(2) + " ms — safe to send to Claude / Cursor / Antigravity.";
        } else {
          impactBanner.classList.add("is-neutral");
          impactPrimary.textContent = "0 credentials detected in current input.";
        }
        impactLifetime.textContent = "Session shield total: " + lifetimeBase + " leaks prevented";
      }
    }

    inputEl.value = SAMPLE_PAYLOAD;
    inputEl.addEventListener("input", () => {
      runPlayground();
      showPostValueBar();
    });

    if (sampleBtn) {
      sampleBtn.addEventListener("click", () => {
        inputEl.value = SAMPLE_PAYLOAD;
        runPlayground();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        inputEl.value = "";
        runPlayground();
      });
    }

    runPlayground();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initConfigGenerator();
    initRedactionPlayground();
  });
})();
