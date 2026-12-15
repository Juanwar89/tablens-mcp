(function () {
  'use strict';

  const CROSS_SITE_ORIGINS = ['https://*/*', 'http://*/*'];
  const REPO_GIT_URL = 'git+https://github.com/Juanwar89/tablens-mcp';

  const I18N = {
    es: {
      subtitle: 'Opt-in • Redacción Local de Secretos',
      setupBtn: 'Config',
      bridgeConfigTitle: 'Puente MCP Local (127.0.0.1)',
      statusChecking: 'Comprobando...',
      statusConnected: 'Conectado',
      statusNotRunning: 'Puente apagado',
      statusTokenMismatch: 'Token no coincide',
      statusOffline: 'Sin conexión',
      portLabel: 'Puerto',
      tokenLabel: 'Token de enlace',
      showTokenBtn: 'Ver',
      hideTokenBtn: 'Ocultar',
      newTokenBtn: 'Nuevo',
      copyMcpBtn: 'Copiar Config MCP',
      copiedMcpBtn: '¡Copiado!',
      saveConnectBtn: 'Guardar y Probar',
      quickStartTitle: 'Conexión en 15 segundos',
      quickStep1: 'Pulsa "Copiar Config MCP" arriba (tu token local ya está listo).',
      quickStep2: 'Pégalo en la config MCP de tu IA y reiníciala (uvx arranca el puente).',
      quickStep3: 'Pulsa "Guardar y Probar" — cuando salga verde, comparte cualquier pestaña.',
      pathHintMcpServers: 'Pega en claude_desktop_config.json, ~/.cursor/mcp.json o mcp_config.json.',
      pathHintClaudeCli: 'Ejecuta este comando de 1 línea en tu terminal para Claude Code.',
      pathHintVscode: 'Pega en .vscode/mcp.json en tu workspace de VS Code.',
      copiedFeedback: 'Config copiada con tu puerto y token. Pégala en tu cliente IA y reinícialo.',
      copyFailedFeedback: 'No se pudo copiar automáticamente; revisa permisos del portapapeles.',
      tokenGeneratedFeedback: 'Nuevo token generado y guardado. Pulsa "Copiar Config MCP" para actualizar tu cliente IA.',
      shareSectionTitle: 'Compartir con IA (Opt-in)',
      shareNowBtn: 'Captura Completa',
      stopShareBtn: 'Dejar de Compartir',
      liveOffBtn: 'Seguir Pestaña (Entre Sitios)',
      liveOnBtn: 'Siguiendo Pestaña LIVE (Detener)',
      watchAllBtn: 'Mirar Varias Pestañas',
      stopAllBtn: 'Detener Todas',
      liveTabsHeader: 'Pestañas en Vivo (LIVE):',
      noLiveTabs: 'Ninguna pestaña en Modo En Vivo todavía.',
      fullPageShotLabel: 'Imagen cosida de toda la página (hasta 5 pantallas)',
      privacyHint: 'Nunca leemos cookies, contraseñas ni pestañas no elegidas.',
      actionsTitle: 'Acciones Propuestas por IA',
      refreshBtn: 'Actualizar',
      noPendingActions: 'No hay acciones pendientes de aprobación.',
      approveBtn: 'Aprobar y Ejecutar',
      rejectBtn: 'Rechazar',
      capturingFullPage: 'Escaneando página completa y cosiendo capturas...',
      shareSuccess: 'Página completa compartida. Secretos redactados: ',
      shareScreenshotOnly: 'Captura enviada (Chrome restringe leer el DOM en esta página).',
      shareRestrictedPage: 'Aviso enviado al MCP: Chrome bloquea extensiones en Web Store/páginas internas (usa Win+Shift+S en el chat).',
      liveStarted: 'LIVE activo entre sitios: puedes ir a YouTube, Google u otras webs y seguirá sincronizando.',
      liveAllStarted: 'Modo Multi-Pestaña activo: vigilando tus pestañas abiertas en vivo.',
      liveStopped: 'Modo En Vivo detenido para esta pestaña.',
      liveAllStopped: 'Todas las pestañas en vivo detenidas y borradas del puente.',
      livePermissionDenied: 'Permiso rechazado; usa "Captura Completa" manualmente.',
      liveUnsupportedUrl: 'Abre primero una página http:// o https://.',
      stopSuccess: 'Pestaña eliminada de la memoria del puente.',
      tokenRequired: 'Genera o ingresa primero un TABLENS_TOKEN.',
      actionExecuted: 'Acción aprobada y ejecutada: ',
      actionRejected: 'Acción rechazada por el usuario.',
      actionFailed: 'No se pudo ejecutar en la página: ',
      setupGuideLink: 'Guía rápida',
      supportLink: 'Apoyar'
    },
    en: {
      subtitle: 'Opt-in • Local Secret Redaction',
      setupBtn: 'Setup',
      bridgeConfigTitle: 'Local MCP Bridge (127.0.0.1)',
      statusChecking: 'Checking...',
      statusConnected: 'Connected',
      statusNotRunning: 'Bridge not running',
      statusTokenMismatch: 'Token mismatch',
      statusOffline: 'Offline',
      portLabel: 'Port',
      tokenLabel: 'Pairing token',
      showTokenBtn: 'Show',
      hideTokenBtn: 'Hide',
      newTokenBtn: 'New',
      copyMcpBtn: 'Copy MCP Config',
      copiedMcpBtn: 'Copied!',
      saveConnectBtn: 'Save & Test',
      quickStartTitle: '15-Second First Setup',
      quickStep1: 'Click "Copy MCP Config" above (your local token is auto-generated).',
      quickStep2: 'Paste into your AI client MCP config & restart it (uvx launches the bridge).',
      quickStep3: 'Click "Save & Test" — once green, share any tab below.',
      pathHintMcpServers: 'Paste into claude_desktop_config.json, ~/.cursor/mcp.json, or mcp_config.json.',
      pathHintClaudeCli: 'Run this 1-line command in your terminal for Claude Code.',
      pathHintVscode: 'Paste into .vscode/mcp.json in your VS Code workspace.',
      copiedFeedback: 'Config copied with your port & token. Paste into your AI client and restart it.',
      copyFailedFeedback: 'Clipboard write blocked; please copy manually after clicking Show.',
      tokenGeneratedFeedback: 'Fresh token generated & saved. Click "Copy MCP Config" to update your AI client.',
      shareSectionTitle: 'Share with AI (Opt-in)',
      shareNowBtn: 'Full-Page Capture',
      stopShareBtn: 'Stop Sharing',
      liveOffBtn: 'Follow Tab Across Sites',
      liveOnBtn: 'Following Tab LIVE (Stop)',
      watchAllBtn: 'Watch Multiple Tabs',
      stopAllBtn: 'Stop All',
      liveTabsHeader: 'Live Watched Tabs (LIVE):',
      noLiveTabs: 'No tabs in Live Auto-Sync yet.',
      fullPageShotLabel: 'Stitch full-page screenshot (up to 5 screens)',
      privacyHint: 'Never reads cookies, passwords, or non-selected tabs.',
      actionsTitle: 'AI-Proposed Actions',
      refreshBtn: 'Refresh',
      noPendingActions: 'No actions awaiting approval.',
      approveBtn: 'Approve & Run',
      rejectBtn: 'Reject',
      capturingFullPage: 'Scanning full page and stitching screenshots...',
      shareSuccess: 'Full page shared cleanly. Auto-redacted secrets: ',
      shareScreenshotOnly: 'Screenshot shared (Chrome restricts DOM scripting on this page).',
      shareRestrictedPage: 'Notice sent to MCP: Chrome blocks extensions on Web Store/internal pages (paste Win+Shift+S in chat).',
      liveStarted: 'Cross-site LIVE active: stays synced as you navigate to YouTube, Google, or other sites.',
      liveAllStarted: 'Multi-Tab Live Watch ON across your open browser tabs.',
      liveStopped: 'Live Auto-Sync stopped for this tab.',
      liveAllStopped: 'All live tabs stopped and purged from bridge.',
      livePermissionDenied: 'Permission declined; use manual "Full-Page Capture" instead.',
      liveUnsupportedUrl: 'Open an http:// or https:// page first.',
      stopSuccess: 'Tab purged from bridge memory.',
      tokenRequired: 'Please generate or enter your TABLENS_TOKEN first.',
      actionExecuted: 'Action approved and executed: ',
      actionRejected: 'Action rejected by user.',
      actionFailed: 'Execution failed on page: ',
      setupGuideLink: 'Setup Guide',
      supportLink: 'Support'
    }
  };

  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
  }

  function hasChromeRuntime() {
    return typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.sendMessage);
  }

  function hasChromeTabs() {
    return typeof chrome !== 'undefined' && Boolean(chrome.tabs && chrome.tabs.query);
  }

  function detectDefaultLang() {
    try {
      const uiLang = (typeof chrome !== 'undefined' && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function')
        ? chrome.i18n.getUILanguage()
        : (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en');
      return /^es\b/i.test(String(uiLang || '')) ? 'es' : 'en';
    } catch (_err) {
      return 'en';
    }
  }

  function generatePairingToken() {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return 'tl_' + hex;
  }

  function storageGet(keys) {
    if (!hasChromeStorage()) {
      return Promise.resolve({});
    }
    return chrome.storage.local.get(keys);
  }

  function storageSet(obj) {
    if (!hasChromeStorage()) {
      return Promise.resolve();
    }
    return chrome.storage.local.set(obj);
  }

  const state = {
    lang: detectDefaultLang(),
    port: 38471,
    token: '',
    client: 'mcpServers',
    tokenVisible: false,
    connected: false,
    setupOverride: null,
    isLive: false,
    liveTabs: []
  };

  let copyResetTimer = null;

  const els = {
    btnToggleSetup: document.getElementById('btnToggleSetup'),
    btnLang: document.getElementById('btnLang'),
    bridgeBadge: document.getElementById('bridgeBadge'),
    inpPort: document.getElementById('inpPort'),
    inpToken: document.getElementById('inpToken'),
    btnToggleToken: document.getElementById('btnToggleToken'),
    btnGenToken: document.getElementById('btnGenToken'),
    btnCopyMcpConfig: document.getElementById('btnCopyMcpConfig'),
    btnSaveConfig: document.getElementById('btnSaveConfig'),
    quickStartBox: document.getElementById('quickStartBox'),
    selClient: document.getElementById('selClient'),
    setupFeedback: document.getElementById('setupFeedback'),
    btnShareTab: document.getElementById('btnShareTab'),
    btnStopTab: document.getElementById('btnStopTab'),
    btnToggleLive: document.getElementById('btnToggleLive'),
    btnWatchAllTabs: document.getElementById('btnWatchAllTabs'),
    btnStopAllLive: document.getElementById('btnStopAllLive'),
    chkFullPageShot: document.getElementById('chkFullPageShot'),
    liveCountBadge: document.getElementById('liveCountBadge'),
    liveTabsList: document.getElementById('liveTabsList'),
    redactionBadge: document.getElementById('redactionBadge'),
    shareFeedback: document.getElementById('shareFeedback'),
    btnRefreshActions: document.getElementById('btnRefreshActions'),
    actionsQueue: document.getElementById('actionsQueue')
  };

  function tr(key) {
    const dict = I18N[state.lang] || I18N.en;
    return dict[key] || I18N.en[key] || key;
  }

  function clientPathHintKey() {
    if (state.client === 'claude_cli') return 'pathHintClaudeCli';
    if (state.client === 'vscode') return 'pathHintVscode';
    return 'pathHintMcpServers';
  }

  function updateSetupVisibility() {
    if (!els.quickStartBox) return;
    const shouldShow = state.setupOverride === null ? !state.connected : state.setupOverride;
    els.quickStartBox.classList.toggle('is-hidden', !shouldShow);
  }

  function updateTokenVisibilityUI() {
    if (els.inpToken) {
      els.inpToken.type = state.tokenVisible ? 'text' : 'password';
    }
    if (els.btnToggleToken) {
      els.btnToggleToken.textContent = state.tokenVisible ? tr('hideTokenBtn') : tr('showTokenBtn');
    }
  }

  function buildMcpSnippet() {
    const portStr = String(state.port);
    const tokStr = String(state.token);
    if (state.client === 'claude_cli') {
      return (
        'claude mcp add tablens -e TABLENS_HOST=127.0.0.1 -e TABLENS_PORT=' +
        portStr +
        ' -e TABLENS_TOKEN=' +
        tokStr +
        ' -- uvx --from ' +
        REPO_GIT_URL +
        ' tablens-mcp'
      );
    }
    if (state.client === 'vscode') {
      return JSON.stringify(
        {
          servers: {
            tablens: {
              type: 'stdio',
              command: 'uvx',
              args: ['--from', REPO_GIT_URL, 'tablens-mcp'],
              env: {
                TABLENS_HOST: '127.0.0.1',
                TABLENS_PORT: portStr,
                TABLENS_TOKEN: tokStr
              }
            }
          }
        },
        null,
        2
      );
    }
    return JSON.stringify(
      {
        mcpServers: {
          tablens: {
            command: 'uvx',
            args: ['--from', REPO_GIT_URL, 'tablens-mcp'],
            env: {
              TABLENS_HOST: '127.0.0.1',
              TABLENS_PORT: portStr,
              TABLENS_TOKEN: tokStr
            }
          }
        }
      },
      null,
      2
    );
  }

  async function writeClipboardText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    document.body.appendChild(ta);
    ta.select();
    const ok = typeof document.execCommand === 'function' ? document.execCommand('copy') : false;
    document.body.removeChild(ta);
    if (!ok) {
      throw new Error('Clipboard unavailable');
    }
    return true;
  }

  async function copyMcpConfig() {
    state.port = Math.max(1024, Math.min(65535, Number(els.inpPort.value) || 38471));
    let currentTok = String(els.inpToken.value || '').trim();
    if (!currentTok) {
      currentTok = generatePairingToken();
      els.inpToken.value = currentTok;
    }
    state.token = currentTok;
    state.client = els.selClient ? String(els.selClient.value || 'mcpServers') : 'mcpServers';
    await storageSet({
      tablensPort: state.port,
      tablensToken: state.token,
      tablensClient: state.client
    }).catch(function () {});

    const snippet = buildMcpSnippet();
    try {
      await writeClipboardText(snippet);
      if (els.btnCopyMcpConfig) {
        els.btnCopyMcpConfig.classList.add('is-copied');
        els.btnCopyMcpConfig.textContent = tr('copiedMcpBtn');
      }
      if (els.setupFeedback) {
        els.setupFeedback.textContent = tr('copiedFeedback');
      }
      if (copyResetTimer) {
        clearTimeout(copyResetTimer);
      }
      copyResetTimer = setTimeout(function () {
        if (els.btnCopyMcpConfig) {
          els.btnCopyMcpConfig.classList.remove('is-copied');
          els.btnCopyMcpConfig.textContent = tr('copyMcpBtn');
        }
      }, 2200);
    } catch (_err) {
      if (els.setupFeedback) {
        els.setupFeedback.textContent = tr('copyFailedFeedback');
      }
    }
  }

  function updateLiveUI() {
    if (els.btnToggleLive) {
      els.btnToggleLive.classList.toggle('is-active', state.isLive);
      els.btnToggleLive.textContent = state.isLive ? tr('liveOnBtn') : tr('liveOffBtn');
    }
    if (els.liveCountBadge) {
      els.liveCountBadge.textContent = String(state.liveTabs.length);
    }
    if (!els.liveTabsList) return;
    if (state.liveTabs.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'muted-note';
      empty.textContent = tr('noLiveTabs');
      els.liveTabsList.replaceChildren(empty);
      return;
    }
    const rows = [];
    for (let i = 0; i < state.liveTabs.length; i++) {
      const item = state.liveTabs[i];
      const row = document.createElement('div');
      row.className = 'live-tab-row';
      const title = document.createElement('span');
      title.className = 'live-tab-title';
      title.textContent = item.title || ('Tab #' + item.id);
      const btnX = document.createElement('button');
      btnX.type = 'button';
      btnX.className = 'btn-x';
      btnX.textContent = '×';
      btnX.addEventListener('click', function () {
        if (!hasChromeRuntime()) return;
        chrome.runtime.sendMessage({ type: 'TL_STOP_LIVE', tabId: item.id, purgeBridge: true })
          .then(function () { return testConnectionAndRefresh(); })
          .catch(function () {});
      });
      row.appendChild(title);
      row.appendChild(btnX);
      rows.push(row);
    }
    els.liveTabsList.replaceChildren.apply(els.liveTabsList, rows);
  }

  function applyI18n() {
    document.documentElement.lang = state.lang;
    els.btnLang.textContent = state.lang === 'es' ? 'EN' : 'ES';
    const nodes = document.querySelectorAll('[data-i18n]');
    for (let i = 0; i < nodes.length; i++) {
      const k = nodes[i].getAttribute('data-i18n');
      if (k) {
        nodes[i].textContent = tr(k);
      }
    }
    if (els.setupFeedback && !els.btnCopyMcpConfig.classList.contains('is-copied')) {
      els.setupFeedback.textContent = tr(clientPathHintKey());
    }
    updateTokenVisibilityUI();
    updateLiveUI();
  }

  function baseUrl() {
    return 'http://127.0.0.1:' + String(state.port);
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  async function apiFetch(path, options) {
    const opts = options || {};
    const headers = Object.assign(
      { 'X-TabLens-Token': state.token },
      opts.body ? { 'Content-Type': 'application/json' } : {}
    );
    const resp = await fetch(baseUrl() + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const data = await resp.json().catch(function () { return {}; });
    if (!resp.ok) {
      const err = new Error(data.error || ('HTTP ' + resp.status));
      err.httpStatus = resp.status;
      throw err;
    }
    return data;
  }

  async function getActiveTab() {
    if (!hasChromeTabs()) {
      throw new Error('No active browser tab found.');
    }
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) {
      throw new Error('No active browser tab found.');
    }
    return tabs[0];
  }

  function setStatusBadge(mode, extra) {
    els.bridgeBadge.classList.remove('ok', 'warn', 'err');
    if (mode === 'ok') {
      els.bridgeBadge.classList.add('ok');
      els.bridgeBadge.textContent = tr('statusConnected') + (extra ? ' (' + extra + ')' : '');
      return;
    }
    if (mode === 'err') {
      els.bridgeBadge.classList.add('err');
      els.bridgeBadge.textContent = tr('statusTokenMismatch');
      return;
    }
    els.bridgeBadge.classList.add('warn');
    els.bridgeBadge.textContent = mode === 'warn' ? tr('statusNotRunning') : tr('statusOffline');
  }

  async function refreshLiveState() {
    if (!hasChromeTabs() || !hasChromeRuntime()) {
      state.isLive = false;
      state.liveTabs = [];
      updateLiveUI();
      return;
    }
    try {
      const tab = await getActiveTab();
      const res = await chrome.runtime.sendMessage({ type: 'TL_GET_LIVE_STATE', tabId: tab.id });
      state.isLive = Boolean(res && res.isLive);
      state.liveTabs = Array.isArray(res && res.liveTabs) ? res.liveTabs : [];
    } catch (_err) {
      state.isLive = false;
      state.liveTabs = [];
    }
    updateLiveUI();
  }

  async function testConnectionAndRefresh() {
    await refreshLiveState();
    if (!state.token) {
      state.connected = false;
      setStatusBadge('warn');
      updateSetupVisibility();
      renderActions([]);
      return;
    }
    try {
      const health = await apiFetch('/health');
      const wasConnected = state.connected;
      state.connected = true;
      if (!wasConnected) {
        state.setupOverride = null;
      }
      setStatusBadge('ok', String(health.tabs || 0) + ' tabs');
      updateSetupVisibility();
      await refreshPendingActions();
    } catch (err) {
      state.connected = false;
      if (err && (err.httpStatus === 401 || err.httpStatus === 403)) {
        setStatusBadge('err');
      } else {
        setStatusBadge('warn');
      }
      updateSetupVisibility();
      renderActions([]);
    }
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Image load failed')); };
      img.src = dataUrl;
    });
  }

  function measurePageScrollInTab() {
    const docEl = document.documentElement;
    const body = document.body;
    const scrollHeight = Math.max(docEl ? docEl.scrollHeight : 0, body ? body.scrollHeight : 0);
    const viewportHeight = window.innerHeight || (docEl ? docEl.clientHeight : 0) || 800;
    const origY = window.scrollY || 0;
    return {
      scrollHeight: scrollHeight,
      viewportHeight: viewportHeight,
      origY: origY,
      dpr: window.devicePixelRatio || 1
    };
  }

  function scrollWindowToY(y) {
    window.scrollTo(0, y);
    return window.scrollY || 0;
  }

  async function captureFullPageOrViewport(tab, wantFullPage) {
    if (!wantFullPage) {
      const single = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      return {
        b64: single && single.indexOf(',') !== -1 ? single.split(',', 2)[1] : '',
        mime: 'image/png'
      };
    }

    let metrics = null;
    try {
      const mRes = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: measurePageScrollInTab
      });
      metrics = mRes && mRes[0] ? mRes[0].result : null;
    } catch (_err) {
      metrics = null;
    }

    if (!metrics || metrics.scrollHeight <= metrics.viewportHeight + 90) {
      const single = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      return {
        b64: single && single.indexOf(',') !== -1 ? single.split(',', 2)[1] : '',
        mime: 'image/png'
      };
    }

    const maxSlices = 5;
    const step = Math.max(200, metrics.viewportHeight - 40);
    const maxTargetY = Math.max(0, metrics.scrollHeight - metrics.viewportHeight);
    const positions = [];
    for (let y = 0; positions.length < maxSlices; y += step) {
      const clamped = Math.min(y, maxTargetY);
      if (positions.length > 0 && clamped <= positions[positions.length - 1] + 20) {
        break;
      }
      positions.push(clamped);
      if (clamped >= maxTargetY) {
        break;
      }
    }

    const slices = [];
    try {
      for (let i = 0; i < positions.length; i++) {
        const scRes = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: scrollWindowToY,
          args: [positions[i]]
        });
        const actualY = scRes && scRes[0] ? Number(scRes[0].result || 0) : positions[i];
        await wait(i === 0 ? 180 : 560);
        const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
        slices.push({ y: actualY, dataUrl: dataUrl });
      }
    } finally {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrollWindowToY,
        args: [metrics.origY]
      }).catch(function () {});
    }

    if (slices.length <= 1) {
      const one = slices[0] ? slices[0].dataUrl : '';
      return {
        b64: one && one.indexOf(',') !== -1 ? one.split(',', 2)[1] : '',
        mime: 'image/png'
      };
    }

    const imgs = [];
    for (let j = 0; j < slices.length; j++) {
      imgs.push(await loadImageFromDataUrl(slices[j].dataUrl));
    }
    const baseW = imgs[0].width;
    const baseH = imgs[0].height;
    const scaleY = baseH / Math.max(1, metrics.viewportHeight);
    const lastSliceBottom = Math.round((slices[slices.length - 1].y + metrics.viewportHeight) * scaleY);
    const totalH = Math.min(lastSliceBottom, 5200);

    const canvas = document.createElement('canvas');
    canvas.width = baseW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    for (let k = 0; k < imgs.length; k++) {
      const drawY = Math.round(slices[k].y * scaleY);
      if (drawY < totalH) {
        ctx.drawImage(imgs[k], 0, drawY);
      }
    }

    const stitchedUrl = canvas.toDataURL('image/jpeg', 0.85);
    return {
      b64: stitchedUrl.indexOf(',') !== -1 ? stitchedUrl.split(',', 2)[1] : '',
      mime: 'image/jpeg'
    };
  }

  async function shareActiveTab() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    const wantFullPage = Boolean(els.chkFullPageShot && els.chkFullPageShot.checked);
    if (wantFullPage) {
      els.shareFeedback.textContent = tr('capturingFullPage');
    }

    let snapshot = null;
    let domRestrictedReason = '';
    try {
      const execRes = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content_snapshot.js']
      });
      snapshot = execRes && execRes[0] ? execRes[0].result : null;
    } catch (execErr) {
      domRestrictedReason = execErr && execErr.message ? String(execErr.message) : 'DOM scripting restricted by browser.';
    }

    if (!snapshot) {
      snapshot = {
        url: tab.url || 'restricted://chrome-protected-tab',
        title: tab.title || 'Chrome Protected Tab',
        dom: {
          restricted: true,
          note: domRestrictedReason || 'DOM snapshot unavailable on this browser-protected page.'
        },
        console_logs: [],
        client_redacted_count: 0
      };
    }

    let b64 = '';
    let mime = 'image/png';
    let shotRestrictedReason = '';
    try {
      const shot = await captureFullPageOrViewport(tab, wantFullPage && !domRestrictedReason);
      b64 = shot.b64;
      mime = shot.mime;
    } catch (shotErr) {
      shotRestrictedReason = shotErr && shotErr.message ? String(shotErr.message) : 'Screenshot restricted by browser.';
      if (snapshot.dom && typeof snapshot.dom === 'object') {
        snapshot.dom.screenshot_restricted = shotRestrictedReason;
      }
    }

    const resp = await apiFetch('/api/snapshot', {
      method: 'POST',
      body: {
        tab_id: String(tab.id),
        url: snapshot.url,
        title: snapshot.title,
        dom: snapshot.dom,
        console_logs: snapshot.console_logs || [],
        network_errors: [],
        screenshot_b64: b64,
        screenshot_mime: mime
      }
    });

    const totalRedacted = Number(snapshot.client_redacted_count || 0) + Number(resp.redacted_total || 0);
    els.redactionBadge.textContent = String(totalRedacted) + ' redacted';
    if (domRestrictedReason && !b64) {
      els.shareFeedback.textContent = tr('shareRestrictedPage');
    } else if (domRestrictedReason && b64) {
      els.shareFeedback.textContent = tr('shareScreenshotOnly');
    } else {
      els.shareFeedback.textContent = tr('shareSuccess') + String(totalRedacted);
    }
    await testConnectionAndRefresh();
  }

  async function ensureCrossSitePermission(pendingAction) {
    const hasPerm = await chrome.permissions.contains({ origins: CROSS_SITE_ORIGINS });
    if (hasPerm) {
      return true;
    }
    await chrome.storage.local.set({ tablensPendingAction: pendingAction });
    const granted = await chrome.permissions.request({ origins: CROSS_SITE_ORIGINS });
    await chrome.storage.local.remove('tablensPendingAction').catch(function () {});
    return Boolean(granted);
  }

  async function toggleLiveMode() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    if (state.isLive) {
      await chrome.runtime.sendMessage({ type: 'TL_STOP_LIVE', tabId: tab.id, purgeBridge: false });
      els.shareFeedback.textContent = tr('liveStopped');
      await testConnectionAndRefresh();
      return;
    }

    const rawUrl = String(tab.url || '');
    if (!/^https?:\/\//i.test(rawUrl)) {
      els.shareFeedback.textContent = tr('liveUnsupportedUrl');
      return;
    }

    const granted = await ensureCrossSitePermission({ mode: 'single', tabId: tab.id });
    if (!granted) {
      els.shareFeedback.textContent = tr('livePermissionDenied');
      return;
    }

    const res = await chrome.runtime.sendMessage({ type: 'TL_START_LIVE', tabId: tab.id });
    if (res && res.ok) {
      els.shareFeedback.textContent = tr('liveStarted');
      await testConnectionAndRefresh();
    } else {
      els.shareFeedback.textContent = (res && res.error) ? res.error : 'Live sync error';
    }
  }

  async function watchAllOpenTabs() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    const granted = await ensureCrossSitePermission({ mode: 'all', windowId: tab.windowId });
    if (!granted) {
      els.shareFeedback.textContent = tr('livePermissionDenied');
      return;
    }
    const res = await chrome.runtime.sendMessage({ type: 'TL_START_ALL_TABS', windowId: tab.windowId });
    if (res && res.ok) {
      els.shareFeedback.textContent = tr('liveAllStarted');
      await testConnectionAndRefresh();
    } else {
      els.shareFeedback.textContent = (res && res.error) ? res.error : 'Multi-tab error';
    }
  }

  async function stopAllLiveTabs() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    await chrome.runtime.sendMessage({ type: 'TL_STOP_ALL_LIVE', purgeBridge: true });
    els.shareFeedback.textContent = tr('liveAllStopped');
    await testConnectionAndRefresh();
  }

  async function stopSharingActiveTab() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    await chrome.runtime.sendMessage({ type: 'TL_STOP_LIVE', tabId: tab.id, purgeBridge: true }).catch(function () {});
    await apiFetch('/api/tabs/' + encodeURIComponent(String(tab.id)), { method: 'DELETE' }).catch(function () {});
    els.shareFeedback.textContent = tr('stopSuccess');
    await testConnectionAndRefresh();
  }

  function executeSafeDomAction(action, selector, value) {
    const el = document.querySelector(selector);
    if (!el) {
      return { ok: false, message: 'Element not found: ' + selector };
    }
    if (action === 'focus') {
      el.focus();
      return { ok: true, message: 'Focused ' + selector };
    }
    if (action === 'scroll') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return { ok: true, message: 'Scrolled to ' + selector };
    }
    if (action === 'click') {
      el.scrollIntoView({ behavior: 'instant', block: 'center' });
      el.click();
      return { ok: true, message: 'Clicked ' + selector };
    }
    if (action === 'fill') {
      const typeAttr = (el.getAttribute('type') || '').toLowerCase();
      const hint = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('autocomplete') || '')).toLowerCase();
      if (typeAttr === 'password' || /(password|passwd|cc-|cvv|cvc|secret|token)/i.test(hint)) {
        return { ok: false, message: 'Blocked automated fill on sensitive field.' };
      }
      el.focus();
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, message: 'Filled ' + selector };
    }
    return { ok: false, message: 'Unsupported action: ' + action };
  }

  async function decideAction(item, decision) {
    if (decision === 'rejected') {
      await apiFetch('/api/actions/' + encodeURIComponent(item.action_id) + '/decision', {
        method: 'POST',
        body: { decision: 'rejected', result_message: 'Rejected by user in popup.' }
      });
      els.shareFeedback.textContent = tr('actionRejected');
      await refreshPendingActions();
      return;
    }

    const tabIdNum = Number(item.tab_id);
    try {
      const execOut = await chrome.scripting.executeScript({
        target: { tabId: tabIdNum },
        func: executeSafeDomAction,
        args: [item.action, item.selector, item.value || '']
      });
      const res = execOut && execOut[0] ? execOut[0].result : { ok: false, message: 'No result returned' };
      await apiFetch('/api/actions/' + encodeURIComponent(item.action_id) + '/decision', {
        method: 'POST',
        body: {
          decision: res && res.ok ? 'approved' : 'failed',
          result_message: res && res.message ? res.message : ''
        }
      });
      els.shareFeedback.textContent = (res && res.ok ? tr('actionExecuted') : tr('actionFailed')) + (res ? res.message : '');
    } catch (err) {
      await apiFetch('/api/actions/' + encodeURIComponent(item.action_id) + '/decision', {
        method: 'POST',
        body: { decision: 'failed', result_message: err && err.message ? err.message : 'Execution error' }
      }).catch(function () {});
      els.shareFeedback.textContent = tr('actionFailed') + (err && err.message ? err.message : '');
    }
    await refreshPendingActions();
  }

  function renderActions(actions) {
    if (!Array.isArray(actions) || actions.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted-note';
      empty.textContent = tr('noPendingActions');
      els.actionsQueue.replaceChildren(empty);
      return;
    }

    const cards = [];
    for (let i = 0; i < actions.length; i++) {
      const item = actions[i];
      const card = document.createElement('div');
      card.className = 'action-card';

      const meta = document.createElement('div');
      meta.className = 'action-meta';
      meta.textContent = '[' + String(item.action).toUpperCase() + '] ' + String(item.selector) + (item.value ? ' = "' + String(item.value) + '"' : '');

      const reason = document.createElement('p');
      reason.className = 'action-reason';
      reason.textContent = String(item.reason || '');

      const btnRow = document.createElement('div');
      btnRow.className = 'row-actions';

      const btnApprove = document.createElement('button');
      btnApprove.type = 'button';
      btnApprove.className = 'btn btn-approve';
      btnApprove.textContent = tr('approveBtn');
      btnApprove.addEventListener('click', function () {
        decideAction(item, 'approved');
      });

      const btnReject = document.createElement('button');
      btnReject.type = 'button';
      btnReject.className = 'btn btn-danger';
      btnReject.textContent = tr('rejectBtn');
      btnReject.addEventListener('click', function () {
        decideAction(item, 'rejected');
      });

      btnRow.appendChild(btnApprove);
      btnRow.appendChild(btnReject);
      card.appendChild(meta);
      card.appendChild(reason);
      card.appendChild(btnRow);
      cards.push(card);
    }

    els.actionsQueue.replaceChildren.apply(els.actionsQueue, cards);
  }

  async function refreshPendingActions() {
    if (!state.token) {
      renderActions([]);
      return;
    }
    const data = await apiFetch('/api/actions/pending');
    renderActions(data.actions || []);
  }

  async function loadConfig() {
    const saved = await storageGet(['tablensPort', 'tablensToken', 'tablensLang', 'tablensClient']);
    if (saved.tablensPort) {
      state.port = Number(saved.tablensPort) || 38471;
    }
    if (saved.tablensToken && String(saved.tablensToken).trim()) {
      state.token = String(saved.tablensToken).trim();
    } else {
      state.token = generatePairingToken();
      await storageSet({ tablensPort: state.port, tablensToken: state.token }).catch(function () {});
    }
    if (saved.tablensLang === 'en' || saved.tablensLang === 'es') {
      state.lang = saved.tablensLang;
    } else {
      state.lang = detectDefaultLang();
    }
    if (saved.tablensClient === 'mcpServers' || saved.tablensClient === 'claude_cli' || saved.tablensClient === 'vscode') {
      state.client = saved.tablensClient;
    }
    els.inpPort.value = String(state.port);
    els.inpToken.value = state.token;
    els.inpToken.dataset.tokenReady = state.token.indexOf('tl_') === 0 ? 'auto' : 'saved';
    if (els.selClient) {
      els.selClient.value = state.client;
    }
    applyI18n();
    updateSetupVisibility();
    await testConnectionAndRefresh();
  }

  els.btnToggleSetup.addEventListener('click', function () {
    const currentlyVisible = !els.quickStartBox.classList.contains('is-hidden');
    state.setupOverride = !currentlyVisible;
    updateSetupVisibility();
  });

  els.btnLang.addEventListener('click', function () {
    state.lang = state.lang === 'es' ? 'en' : 'es';
    storageSet({ tablensLang: state.lang }).catch(function () {});
    applyI18n();
    testConnectionAndRefresh();
  });

  els.btnToggleToken.addEventListener('click', function () {
    state.tokenVisible = !state.tokenVisible;
    updateTokenVisibilityUI();
  });

  els.btnGenToken.addEventListener('click', function () {
    state.token = generatePairingToken();
    els.inpToken.value = state.token;
    state.tokenVisible = true;
    updateTokenVisibilityUI();
    storageSet({ tablensPort: state.port, tablensToken: state.token }).then(function () {
      if (els.setupFeedback) {
        els.setupFeedback.textContent = tr('tokenGeneratedFeedback');
      }
      return testConnectionAndRefresh();
    }).catch(function () {});
  });

  els.selClient.addEventListener('change', function () {
    state.client = String(els.selClient.value || 'mcpServers');
    storageSet({ tablensClient: state.client }).catch(function () {});
    if (els.setupFeedback) {
      els.setupFeedback.textContent = tr(clientPathHintKey());
    }
  });

  els.btnCopyMcpConfig.addEventListener('click', function () {
    copyMcpConfig().catch(function () {});
  });

  els.btnSaveConfig.addEventListener('click', function () {
    state.port = Math.max(1024, Math.min(65535, Number(els.inpPort.value) || 38471));
    state.token = String(els.inpToken.value || '').trim();
    if (!state.token) {
      state.token = generatePairingToken();
      els.inpToken.value = state.token;
    }
    storageSet({ tablensPort: state.port, tablensToken: state.token }).then(function () {
      return testConnectionAndRefresh();
    }).catch(function () {});
  });

  els.btnShareTab.addEventListener('click', function () {
    shareActiveTab().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Share error';
    });
  });

  els.btnToggleLive.addEventListener('click', function () {
    toggleLiveMode().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Live mode error';
    });
  });

  els.btnWatchAllTabs.addEventListener('click', function () {
    watchAllOpenTabs().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Multi-tab error';
    });
  });

  els.btnStopAllLive.addEventListener('click', function () {
    stopAllLiveTabs().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Stop all error';
    });
  });

  els.btnStopTab.addEventListener('click', function () {
    stopSharingActiveTab().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Stop error';
    });
  });

  els.btnRefreshActions.addEventListener('click', function () {
    refreshPendingActions().catch(function () {});
  });

  loadConfig().catch(function () {});
})();
