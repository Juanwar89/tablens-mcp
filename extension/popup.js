(function () {
  'use strict';

  const I18N = {
    es: {
      subtitle: 'Opt-in • Redacción Local de Secretos',
      bridgeConfigTitle: 'Puente MCP Local (127.0.0.1)',
      statusChecking: 'Comprobando...',
      statusConnected: 'Conectado',
      statusOffline: 'Sin conexión / Token inválido',
      portLabel: 'Puerto',
      tokenLabel: 'Token de enlace',
      saveConnectBtn: 'Guardar y Probar',
      shareSectionTitle: 'Pestaña Activa (Solo con tu clic)',
      shareNowBtn: 'Compartir Pestaña Ahora',
      stopShareBtn: 'Dejar de Compartir',
      privacyHint: 'Nunca leemos cookies, contraseñas ni otras pestañas.',
      actionsTitle: 'Acciones Propuestas por IA',
      refreshBtn: 'Actualizar',
      noPendingActions: 'No hay acciones pendientes de aprobación.',
      approveBtn: 'Aprobar y Ejecutar',
      rejectBtn: 'Rechazar',
      shareSuccess: 'Pestaña compartida. Secretos redactados automáticamente: ',
      stopSuccess: 'Pestaña eliminada de la memoria del puente.',
      tokenRequired: 'Ingresa primero el TABLENS_TOKEN.',
      actionExecuted: 'Acción aprobada y ejecutada: ',
      actionRejected: 'Acción rechazada por el usuario.',
      actionFailed: 'No se pudo ejecutar en la página: ',
      supportLink: 'Apoyar'
    },
    en: {
      subtitle: 'Opt-in • Local Secret Redaction',
      bridgeConfigTitle: 'Local MCP Bridge (127.0.0.1)',
      statusChecking: 'Checking...',
      statusConnected: 'Connected',
      statusOffline: 'Offline / Invalid token',
      portLabel: 'Port',
      tokenLabel: 'Pairing token',
      saveConnectBtn: 'Save & Test',
      shareSectionTitle: 'Active Tab (Opt-in Only)',
      shareNowBtn: 'Share Tab Now',
      stopShareBtn: 'Stop Sharing',
      privacyHint: 'Never reads cookies, passwords, or non-shared tabs.',
      actionsTitle: 'AI-Proposed Actions',
      refreshBtn: 'Refresh',
      noPendingActions: 'No actions awaiting approval.',
      approveBtn: 'Approve & Run',
      rejectBtn: 'Reject',
      shareSuccess: 'Tab shared cleanly. Auto-redacted secrets: ',
      stopSuccess: 'Tab purged from bridge memory.',
      tokenRequired: 'Please enter your TABLENS_TOKEN first.',
      actionExecuted: 'Action approved and executed: ',
      actionRejected: 'Action rejected by user.',
      actionFailed: 'Execution failed on page: ',
      supportLink: 'Support'
    }
  };

  const state = {
    lang: 'es',
    port: 38471,
    token: ''
  };

  const els = {
    btnLang: document.getElementById('btnLang'),
    bridgeBadge: document.getElementById('bridgeBadge'),
    inpPort: document.getElementById('inpPort'),
    inpToken: document.getElementById('inpToken'),
    btnSaveConfig: document.getElementById('btnSaveConfig'),
    btnShareTab: document.getElementById('btnShareTab'),
    btnStopTab: document.getElementById('btnStopTab'),
    redactionBadge: document.getElementById('redactionBadge'),
    shareFeedback: document.getElementById('shareFeedback'),
    btnRefreshActions: document.getElementById('btnRefreshActions'),
    actionsQueue: document.getElementById('actionsQueue')
  };

  function tr(key) {
    const dict = I18N[state.lang] || I18N.es;
    return dict[key] || I18N.es[key] || key;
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
  }

  function baseUrl() {
    return 'http://127.0.0.1:' + String(state.port);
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
      throw new Error(data.error || ('HTTP ' + resp.status));
    }
    return data;
  }

  async function getActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tabs || tabs.length === 0) {
      throw new Error('No active browser tab found.');
    }
    return tabs[0];
  }

  function setStatusBadge(ok, extra) {
    els.bridgeBadge.classList.toggle('ok', ok);
    els.bridgeBadge.classList.toggle('err', !ok);
    els.bridgeBadge.textContent = ok
      ? (tr('statusConnected') + (extra ? ' (' + extra + ')' : ''))
      : tr('statusOffline');
  }

  async function testConnectionAndRefresh() {
    if (!state.token) {
      setStatusBadge(false);
      renderActions([]);
      return;
    }
    try {
      const health = await apiFetch('/health');
      setStatusBadge(true, String(health.tabs || 0) + ' tabs');
      await refreshPendingActions();
    } catch (_err) {
      setStatusBadge(false);
    }
  }

  async function shareActiveTab() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    const execRes = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content_snapshot.js']
    });
    const snapshot = execRes && execRes[0] ? execRes[0].result : null;
    if (!snapshot) {
      throw new Error('Could not collect DOM snapshot on this page.');
    }

    const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'png' });
    const b64 = dataUrl && dataUrl.indexOf(',') !== -1 ? dataUrl.split(',', 2)[1] : '';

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
        screenshot_mime: 'image/png'
      }
    });

    const totalRedacted = Number(snapshot.client_redacted_count || 0) + Number(resp.redacted_total || 0);
    els.redactionBadge.textContent = String(totalRedacted) + ' redacted';
    els.shareFeedback.textContent = tr('shareSuccess') + String(totalRedacted);
    await testConnectionAndRefresh();
  }

  async function stopSharingActiveTab() {
    if (!state.token) {
      els.shareFeedback.textContent = tr('tokenRequired');
      return;
    }
    const tab = await getActiveTab();
    await apiFetch('/api/tabs/' + encodeURIComponent(String(tab.id)), { method: 'DELETE' });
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
    const saved = await chrome.storage.local.get(['tablensPort', 'tablensToken', 'tablensLang']);
    if (saved.tablensPort) {
      state.port = Number(saved.tablensPort) || 38471;
    }
    if (saved.tablensToken) {
      state.token = String(saved.tablensToken);
    }
    if (saved.tablensLang === 'en' || saved.tablensLang === 'es') {
      state.lang = saved.tablensLang;
    }
    els.inpPort.value = String(state.port);
    els.inpToken.value = state.token;
    applyI18n();
    await testConnectionAndRefresh();
  }

  els.btnLang.addEventListener('click', function () {
    state.lang = state.lang === 'es' ? 'en' : 'es';
    chrome.storage.local.set({ tablensLang: state.lang }).catch(function () {});
    applyI18n();
    testConnectionAndRefresh();
  });

  els.btnSaveConfig.addEventListener('click', function () {
    state.port = Math.max(1024, Math.min(65535, Number(els.inpPort.value) || 38471));
    state.token = String(els.inpToken.value || '').trim();
    chrome.storage.local.set({ tablensPort: state.port, tablensToken: state.token }).then(function () {
      return testConnectionAndRefresh();
    }).catch(function () {});
  });

  els.btnShareTab.addEventListener('click', function () {
    shareActiveTab().catch(function (err) {
      els.shareFeedback.textContent = err && err.message ? err.message : 'Share error';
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
