(function () {
  'use strict';

  const SENSITIVE_QUERY_KEYS = new Set([
    'token',
    'key',
    'apikey',
    'api_key',
    'secret',
    'password',
    'passwd',
    'auth',
    'access_token',
    'refresh_token',
    'id_token',
    'session',
    'sid',
    'sig',
    'signature',
    'code'
  ]);

  if (!globalThis.__tablensLogs) {
    globalThis.__tablensLogs = [];
    const pushLog = function (level, msg) {
      if (globalThis.__tablensLogs.length >= 80) {
        globalThis.__tablensLogs.shift();
      }
      globalThis.__tablensLogs.push({
        level: level,
        message: String(msg || '').slice(0, 600),
        ts: Date.now()
      });
    };

    const origError = console.error;
    const origWarn = console.warn;
    console.error = function () {
      pushLog('error', Array.prototype.slice.call(arguments).map(String).join(' '));
      return origError.apply(console, arguments);
    };
    console.warn = function () {
      pushLog('warn', Array.prototype.slice.call(arguments).map(String).join(' '));
      return origWarn.apply(console, arguments);
    };
    globalThis.addEventListener('error', function (ev) {
      pushLog('window_error', (ev && ev.message ? ev.message : 'Script error'));
    });
    globalThis.addEventListener('unhandledrejection', function (ev) {
      pushLog('unhandled_rejection', (ev && ev.reason ? String(ev.reason) : 'Unhandled promise rejection'));
    });
  }

  function passesLuhn(raw) {
    const digits = String(raw || '').replace(/\D/g, '');
    if (digits.length < 13 || digits.length > 19) {
      return false;
    }
    if (!/[1-9]/.test(digits)) {
      return false;
    }
    let sum = 0;
    let dbl = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = Number(digits[i]);
      if (dbl) {
        d *= 2;
        if (d > 9) {
          d -= 9;
        }
      }
      sum += d;
      dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  function redactClientText(text) {
    let redactedCount = 0;
    let out = String(text || '');

    const replacers = [
      [/(?<![A-Za-z0-9_-])(Authorization|Set-Cookie|Cookie):[ \t]*([^\r\n"']+)/gi, function (_m, hdr) {
        redactedCount += 1;
        return hdr + ': [REDACTED:AUTH_HEADER]';
      }],
      [/(?<![A-Za-z0-9_])(Bearer)[ \t]+([A-Za-z0-9_.\-+/=]{8,})/gi, function (_m, b) {
        redactedCount += 1;
        return b + ' [REDACTED:BEARER]';
      }],
      [/(?<![A-Za-z0-9_.])eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?![A-Za-z0-9_.])/g, function () {
        redactedCount += 1;
        return '[REDACTED:JWT]';
      }],
      [/(?<![A-Za-z0-9_])(?:github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)[A-Za-z0-9_]{20,}(?![A-Za-z0-9_])/g, function () {
        redactedCount += 1;
        return '[REDACTED:GITHUB_TOKEN]';
      }],
      [/(?<![A-Za-z0-9_])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Za-z0-9_])/g, function () {
        redactedCount += 1;
        return '[REDACTED:AWS_KEY]';
      }],
      [/(?<![A-Za-z0-9_-])AIza[A-Za-z0-9_-]{35}(?![A-Za-z0-9_-])/g, function () {
        redactedCount += 1;
        return '[REDACTED:GOOGLE_API_KEY]';
      }],
      [/(?<![A-Za-z0-9_-])(?:sk-proj-|sk_live_|sk_test_|pk_live_|pk_test_|rk_live_|sk-)[A-Za-z0-9_-]{16,}(?![A-Za-z0-9_-])/g, function () {
        redactedCount += 1;
        return '[REDACTED:API_KEY]';
      }],
      [/(?<![A-Za-z0-9.])(\d(?:[ -]?\d){12,18})(?![A-Za-z0-9.])/g, function (match) {
        if (passesLuhn(match)) {
          redactedCount += 1;
          return '[REDACTED:CREDIT_CARD]';
        }
        return match;
      }]
    ];

    for (let i = 0; i < replacers.length; i++) {
      out = out.replace(replacers[i][0], replacers[i][1]);
    }
    return { text: out, count: redactedCount };
  }

  function sanitizePageUrl(href) {
    try {
      const parsed = new URL(href);
      parsed.searchParams.forEach(function (_v, key) {
        if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
          parsed.searchParams.set(key, 'REDACTED');
        }
      });
      if (parsed.hash && /(access_token|id_token|token|secret)=/i.test(parsed.hash)) {
        parsed.hash = '#REDACTED';
      }
      return redactClientText(parsed.toString()).text;
    } catch (_err) {
      return redactClientText(href).text;
    }
  }

  function isSensitiveField(el) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase();
    const hint = (
      (el.name || '') + ' ' +
      (el.id || '') + ' ' +
      (el.getAttribute('aria-label') || '') + ' ' +
      (el.getAttribute('placeholder') || '')
    ).toLowerCase();
    if (type === 'password') {
      return true;
    }
    if (ac.indexOf('cc-') !== -1 || ac === 'current-password' || ac === 'new-password' || ac === 'one-time-code') {
      return true;
    }
    return /(password|passwd|secret|token|cvv|cvc|card.?num|credit.?card|\botp\b|\bpin\b)/i.test(hint);
  }

  function buildSafeSelector(el) {
    if (el.id && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(el.id)) {
      return '#' + el.id;
    }
    const testId = el.getAttribute('data-testid');
    if (testId && /^[A-Za-z0-9_.-]+$/.test(testId)) {
      return '[data-testid="' + testId + '"]';
    }
    const tag = el.tagName.toLowerCase();
    const name = el.getAttribute('name');
    if (name && /^[A-Za-z0-9_.-]+$/.test(name)) {
      return tag + '[name="' + name + '"]';
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 4) {
      const curTag = cur.tagName.toLowerCase();
      let nth = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) {
          nth += 1;
        }
        sib = sib.previousElementSibling;
      }
      parts.unshift(curTag + ':nth-of-type(' + nth + ')');
      if (cur.id && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(cur.id)) {
        parts[0] = '#' + cur.id;
        break;
      }
      cur = cur.parentElement;
      depth += 1;
    }
    return parts.join(' > ');
  }

  let totalClientRedactions = 0;
  function scrub(val) {
    const res = redactClientText(val);
    totalClientRedactions += res.count;
    return res.text;
  }

  // Deep query helper that traverses both light DOM and open Shadow DOM roots
  function queryAllDeep(root, selector, maxCount) {
    const found = [];
    const stack = [root];
    const seen = new Set();
    while (stack.length > 0 && found.length < maxCount) {
      const cur = stack.pop();
      if (!cur || seen.has(cur)) continue;
      seen.add(cur);
      try {
        const matches = cur.querySelectorAll(selector);
        for (let i = 0; i < matches.length && found.length < maxCount; i++) {
          found.push(matches[i]);
        }
        const all = cur.querySelectorAll('*');
        for (let j = 0; j < all.length; j++) {
          if (all[j].shadowRoot) {
            stack.push(all[j].shadowRoot);
          }
        }
      } catch (_err) {
        // Ignore cross-origin / inaccessible roots
      }
    }
    return found;
  }

  // Extract full text across light DOM + open Shadow DOM (beyond current viewport)
  function collectDeepFullText(root, maxChars) {
    const chunks = [];
    let totalLen = 0;

    function pushText(raw) {
      const cleaned = String(raw || '').replace(/\n{3,}/g, '\n\n').trim();
      if (!cleaned) return;
      chunks.push(cleaned);
      totalLen += cleaned.length + 1;
    }

    if (root && root.body) {
      pushText(root.body.innerText || root.body.textContent || '');
    }

    // Collect open shadow-root text that innerText skips in some Web Components
    const shadowHosts = [];
    try {
      const allNodes = document.querySelectorAll('*');
      for (let i = 0; i < allNodes.length && shadowHosts.length < 120; i++) {
        if (allNodes[i].shadowRoot) {
          shadowHosts.push(allNodes[i].shadowRoot);
        }
      }
    } catch (_err) {
      // Ignore
    }
    for (let s = 0; s < shadowHosts.length && totalLen < maxChars * 1.2; s++) {
      const txt = (shadowHosts[s].textContent || '').replace(/\s{2,}/g, ' ').trim();
      if (txt && chunks[0] && chunks[0].indexOf(txt.slice(0, 60)) === -1) {
        pushText(txt);
      }
    }

    // Also inspect same-origin iframes (e.g., embedded dashboards)
    try {
      const frames = document.querySelectorAll('iframe');
      for (let f = 0; f < Math.min(6, frames.length) && totalLen < maxChars * 1.2; f++) {
        try {
          const fDoc = frames[f].contentDocument;
          if (fDoc && fDoc.body) {
            pushText(fDoc.body.innerText || '');
          }
        } catch (_crossOrigin) {
          // Skip cross-origin iframe
        }
      }
    } catch (_err) {
      // Ignore
    }

    const joined = chunks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
    return {
      fullLength: joined.length,
      excerpt: joined.slice(0, maxChars),
      truncated: joined.length > maxChars
    };
  }

  // Extract structured tables (including off-screen tables below the fold)
  function collectTables(maxTables, maxRowsPerTable) {
    const tables = [];
    const tableEls = queryAllDeep(document, 'table, [role="table"], [role="grid"]', maxTables);
    for (let i = 0; i < tableEls.length; i++) {
      const t = tableEls[i];
      const rows = [];
      const trNodes = t.querySelectorAll('tr, [role="row"]');
      for (let r = 0; r < Math.min(maxRowsPerTable, trNodes.length); r++) {
        const cellNodes = trNodes[r].querySelectorAll('th, td, [role="columnheader"], [role="rowheader"], [role="cell"], [role="gridcell"]');
        const cells = [];
        for (let c = 0; c < Math.min(20, cellNodes.length); c++) {
          const val = scrub((cellNodes[c].textContent || '').replace(/\s+/g, ' ').trim().slice(0, 140));
          cells.push(val);
        }
        if (cells.some(function (v) { return v.length > 0; })) {
          rows.push(cells);
        }
      }
      if (rows.length > 0) {
        tables.push({
          caption: scrub((t.getAttribute('aria-label') || '').slice(0, 120)),
          rows: rows
        });
      }
    }
    return tables;
  }

  const headings = [];
  const hNodes = queryAllDeep(document, 'h1, h2, h3, h4, [role="heading"]', 80);
  for (let i = 0; i < hNodes.length; i++) {
    const txt = scrub((hNodes[i].textContent || '').replace(/\s+/g, ' ').trim());
    if (txt) {
      headings.push({ tag: hNodes[i].tagName.toLowerCase(), text: txt.slice(0, 180) });
    }
  }

  const interactive = [];
  const ctrlNodes = queryAllDeep(document, 'a, button, input, select, textarea', 260);
  for (let i = 0; i < ctrlNodes.length && interactive.length < 140; i++) {
    const el = ctrlNodes[i];
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      continue;
    }
    const tag = el.tagName.toLowerCase();
    const entry = {
      tag: tag,
      type: (el.getAttribute('type') || '').toLowerCase(),
      selector: buildSafeSelector(el),
      label: scrub((el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 120))
    };
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (isSensitiveField(el)) {
        entry.value_preview = '[REDACTED:PASSWORD_FIELD]';
        totalClientRedactions += 1;
      } else {
        entry.value_preview = scrub(String(el.value || '').slice(0, 120));
      }
    }
    interactive.push(entry);
  }

  const MAX_TEXT_CHARS = 60000;
  const textInfo = collectDeepFullText(document, MAX_TEXT_CHARS);
  const cleanedText = scrub(textInfo.excerpt);
  const extractedTables = collectTables(20, 60);

  const docEl = document.documentElement;
  const scrollHeight = Math.max(
    docEl ? docEl.scrollHeight : 0,
    document.body ? document.body.scrollHeight : 0
  );
  const viewportHeight = window.innerHeight || (docEl ? docEl.clientHeight : 0);

  const cleanLogs = (globalThis.__tablensLogs || []).map(function (entry) {
    return {
      level: entry.level,
      message: scrub(entry.message),
      ts: entry.ts
    };
  });

  return {
    url: sanitizePageUrl(location.href),
    title: scrub(document.title || ''),
    dom: {
      page_metrics: {
        scroll_height: scrollHeight,
        viewport_height: viewportHeight,
        scroll_y: Math.round(window.scrollY || 0),
        full_text_chars: textInfo.fullLength,
        captured_text_chars: cleanedText.length,
        truncated: textInfo.truncated,
        tables_count: extractedTables.length
      },
      headings: headings,
      tables: extractedTables,
      interactive: interactive,
      text_excerpt: cleanedText
    },
    console_logs: cleanLogs,
    client_redacted_count: totalClientRedactions
  };
})();
