(function () {
  'use strict';

  const ALARM_NAME = 'tablens_live_sync';
  const lastSyncAt = new Map();
  const pendingTimers = new Map();

  async function getConfig() {
    const data = await chrome.storage.local.get(['tablensPort', 'tablensToken', 'tablensLiveTabs']);
    return {
      port: Number(data.tablensPort) || 38471,
      token: String(data.tablensToken || ''),
      liveTabs: Array.isArray(data.tablensLiveTabs) ? data.tablensLiveTabs.map(Number) : []
    };
  }

  async function setLiveTabs(ids) {
    const unique = Array.from(new Set(ids.map(Number).filter(function (n) { return Number.isFinite(n) && n > 0; })));
    await chrome.storage.local.set({ tablensLiveTabs: unique });
    if (unique.length > 0) {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
    } else {
      chrome.alarms.clear(ALARM_NAME).catch(function () {});
    }
    return unique;
  }

  async function updateBadge(tabId, isLive) {
    try {
      await chrome.action.setBadgeText({ tabId: tabId, text: isLive ? 'LIVE' : '' });
      if (isLive) {
        await chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#059669' });
      }
    } catch (_err) {
      // Tab may already be closed
    }
  }

  async function bridgeFetch(cfg, path, options) {
    if (!cfg.token) {
      throw new Error('Missing TABLENS_TOKEN');
    }
    const opts = options || {};
    const headers = Object.assign(
      { 'X-TabLens-Token': cfg.token },
      opts.body ? { 'Content-Type': 'application/json' } : {}
    );
    const resp = await fetch('http://127.0.0.1:' + String(cfg.port) + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const payload = await resp.json().catch(function () { return {}; });
    if (!resp.ok) {
      throw new Error(payload.error || ('HTTP ' + resp.status));
    }
    return payload;
  }

  async function syncTabById(tabId, options) {
    const opts = options || {};
    const cfg = await getConfig();
    if (!cfg.token) {
      return { ok: false, error: 'Missing token' };
    }

    let tab = null;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch (_missing) {
      const next = cfg.liveTabs.filter(function (id) { return id !== tabId; });
      await setLiveTabs(next);
      return { ok: false, error: 'Tab closed' };
    }

    const now = Date.now();
    const prevTs = lastSyncAt.get(tabId) || 0;
    if (!opts.force && now - prevTs < 1400) {
      return { ok: true, skipped: true };
    }
    lastSyncAt.set(tabId, now);

    let snapshot = null;
    let domError = '';
    try {
      const execRes = await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content_snapshot.js']
      });
      snapshot = execRes && execRes[0] ? execRes[0].result : null;
    } catch (err) {
      domError = err && err.message ? String(err.message) : 'DOM scripting restricted';
    }

    if (!snapshot) {
      snapshot = {
        url: tab.url || 'restricted://chrome-protected-tab',
        title: tab.title || 'Chrome Tab',
        dom: {
          restricted: true,
          note: domError || 'DOM snapshot unavailable on this page.'
        },
        console_logs: [],
        client_redacted_count: 0
      };
    }

    let b64 = '';
    if (tab.active && opts.captureShot !== false) {
      try {
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        b64 = dataUrl && dataUrl.indexOf(',') !== -1 ? dataUrl.split(',', 2)[1] : '';
      } catch (_shotErr) {
        // Ignore if window is not focused or restricted
      }
    }

    const resp = await bridgeFetch(cfg, '/api/snapshot', {
      method: 'POST',
      body: {
        tab_id: String(tabId),
        url: snapshot.url,
        title: snapshot.title,
        dom: snapshot.dom,
        console_logs: snapshot.console_logs || [],
        network_errors: [],
        screenshot_b64: b64,
        screenshot_mime: 'image/png'
      }
    });

    const totalRedacted = Number(snapshot.client_redacted_count || 0) + Number(resp.redacted_total || 0);
    return {
      ok: true,
      redactedTotal: totalRedacted,
      hasScreenshot: Boolean(b64),
      domRestricted: Boolean(domError)
    };
  }

  function scheduleDebouncedSync(tabId, delayMs) {
    if (pendingTimers.has(tabId)) {
      clearTimeout(pendingTimers.get(tabId));
    }
    const timerId = setTimeout(function () {
      pendingTimers.delete(tabId);
      syncTabById(tabId, { force: true }).catch(function () {});
    }, delayMs);
    pendingTimers.set(tabId, timerId);
  }

  async function enableLiveTab(tabId) {
    const cfg = await getConfig();
    await setLiveTabs(cfg.liveTabs.concat([tabId]));
    await updateBadge(tabId, true);
    return syncTabById(tabId, { force: true });
  }

  async function disableLiveTab(tabId, purgeBridge) {
    const cfg = await getConfig();
    const next = cfg.liveTabs.filter(function (id) { return id !== tabId; });
    await setLiveTabs(next);
    await updateBadge(tabId, false);
    if (purgeBridge && cfg.token) {
      await bridgeFetch(cfg, '/api/tabs/' + encodeURIComponent(String(tabId)), { method: 'DELETE' }).catch(function () {});
    }
    return { ok: true, liveCount: next.length };
  }

  chrome.tabs.onUpdated.addListener(function (tabId, changeInfo) {
    if (changeInfo.status !== 'complete' && !changeInfo.url) {
      return;
    }
    getConfig().then(function (cfg) {
      if (cfg.liveTabs.indexOf(tabId) !== -1) {
        updateBadge(tabId, true);
        scheduleDebouncedSync(tabId, 900);
      }
    }).catch(function () {});
  });

  chrome.tabs.onActivated.addListener(function (activeInfo) {
    getConfig().then(function (cfg) {
      if (cfg.liveTabs.indexOf(activeInfo.tabId) !== -1) {
        updateBadge(activeInfo.tabId, true);
        scheduleDebouncedSync(activeInfo.tabId, 450);
      }
    }).catch(function () {});
  });

  chrome.tabs.onRemoved.addListener(function (tabId) {
    getConfig().then(function (cfg) {
      if (cfg.liveTabs.indexOf(tabId) !== -1) {
        disableLiveTab(tabId, true).catch(function () {});
      }
    }).catch(function () {});
  });

  chrome.alarms.onAlarm.addListener(function (alarm) {
    if (!alarm || alarm.name !== ALARM_NAME) {
      return;
    }
    getConfig().then(function (cfg) {
      cfg.liveTabs.forEach(function (tid) {
        syncTabById(tid, { force: true }).catch(function () {});
      });
    }).catch(function () {});
  });

  chrome.permissions.onAdded.addListener(function () {
    chrome.storage.local.get(['tablensPendingLiveTab']).then(function (data) {
      const pendingId = Number(data.tablensPendingLiveTab || 0);
      if (pendingId > 0) {
        chrome.storage.local.remove('tablensPendingLiveTab').catch(function () {});
        enableLiveTab(pendingId).catch(function () {});
      }
    }).catch(function () {});
  });

  chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
    if (!msg || !msg.type) {
      return false;
    }
    if (msg.type === 'TL_START_LIVE') {
      enableLiveTab(Number(msg.tabId))
        .then(function (res) { sendResponse(res); })
        .catch(function (err) { sendResponse({ ok: false, error: err && err.message ? err.message : 'Live sync error' }); });
      return true;
    }
    if (msg.type === 'TL_STOP_LIVE') {
      disableLiveTab(Number(msg.tabId), Boolean(msg.purgeBridge))
        .then(function (res) { sendResponse(res); })
        .catch(function (err) { sendResponse({ ok: false, error: err && err.message ? err.message : 'Stop error' }); });
      return true;
    }
    if (msg.type === 'TL_GET_LIVE_STATE') {
      getConfig()
        .then(function (cfg) {
          const tid = Number(msg.tabId);
          sendResponse({
            ok: true,
            isLive: cfg.liveTabs.indexOf(tid) !== -1,
            liveCount: cfg.liveTabs.length
          });
        })
        .catch(function () { sendResponse({ ok: false, isLive: false, liveCount: 0 }); });
      return true;
    }
    return false;
  });
})();
