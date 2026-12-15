// JJ Juegos Gratis - service worker (JJSoftware)
importScripts('stores.js');

async function schedule() {
  const s = await JJ.getSettings();
  await chrome.alarms.clear('jj-check');
  if (s.intervalHours > 0) {
    const period = Math.max(30, s.intervalHours * 60);
    let delay = 1;
    // Revisión diaria a una hora concreta elegida por el usuario.
    if (s.intervalHours >= 24 && s.reviewTime !== 'any' && s.reviewTime != null) {
      const now = new Date();
      const next = new Date(now);
      next.setHours(Number(s.reviewTime), 0, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      delay = Math.max(1, Math.round((next - now) / 60000));
    }
    chrome.alarms.create('jj-check', { delayInMinutes: delay, periodInMinutes: period });
  }
}

chrome.runtime.onInstalled.addListener(async () => { await JJ.cleanupLegacyClaims().catch(() => {}); await schedule(); JJ.checkAll(true).catch(() => {}); });
chrome.runtime.onStartup.addListener(async () => { await JJ.cleanupLegacyClaims().catch(() => {}); await schedule(); JJ.checkAll(true).catch(() => {}); });
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'jj-check') JJ.checkAll(true).catch(() => {});
  else if (a.name.startsWith('jj-claim-timeout-')) {
    JJ.claimTimeout(Number(a.name.slice('jj-claim-timeout-'.length))).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    if (msg.type === 'check') {
      try { sendResponse(await JJ.checkAll(msg.claim)); }
      catch (e) { sendResponse({ error: String(e && e.message || e).slice(0, 160), games: [], results: [] }); }
    }
    else if (msg.type === 'listStore') {
      // Al abrir una pestaña/filtro: listar lo vigente de esa fuente sin
      // depender del interruptor (Nitro/Apps sin activar = solo semilla).
      try { sendResponse(await JJ.listStore(msg.store)); }
      catch (e) { sendResponse({ ok: false, games: [], message: String(e && e.message || e).slice(0, 160) }); }
    }
    else if (msg.type === 'schedule') { await schedule(); sendResponse({ ok: true }); }
    else if (msg.type === 'sessions') {
      const out = {};
      for (const k of Object.keys(JJ.STORES)) {
        // Estado por fuente: in/out/nopermission/noaccount/unknown.
        // Sin permiso no se leen cookies ni se hace fetch (evita CORS).
        try { out[k] = await JJ.sessionState(k); }
        catch (_) { out[k] = { state: 'out' }; }
      }
      try {
        const s = await JJ.getSettings();
        out.epicOAuth = !!(s.epicAuth && (s.epicAuth.connected || s.epicAuth.accessToken || s.epicAuth.refreshToken));
      } catch (_) { out.epicOAuth = false; }
      try { out.primeHasPrime = (await JJ.hasPermission('prime')) ? await JJ.primeHasPrime() : null; }
      catch (_) { out.primeHasPrime = null; }
      sendResponse(out);
    } else if (msg.type === 'epicConnect') {
      // Abre la autorización oficial de Epic en una pestaña MARCADA; el
      // lector epic-auth.js solo se inyecta ahí. Sin contraseña: el
      // usuario autoriza con su sesión y Epic muestra el código.
      if (!(await JJ.hasPermission('epicOAuth'))) {
        sendResponse({ ok: false, noPermission: true, message: 'Falta el permiso de los servicios de Epic: acéptalo en el popup al pulsar «Conectar Epic».' });
        return;
      }
      try {
        const tab = await chrome.tabs.create({ url: JJ.epicAuthUrl(), active: true });
        await JJ.saveSettings({
          epicAuthPending: { tabId: tab.id, ts: Date.now() },
          epicAuthStatus: 'Esperando tu autorización en la pestaña de Epic…'
        });
        injectEpicAuth(tab.id, 0).catch(() => {});
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false, message: String(e && e.message || e).slice(0, 120) });
      }
    } else if (msg.type === 'epicDisconnect') {
      sendResponse(await JJ.epicDisconnect());
    } else if (msg.type === 'markOwned') {
      // Botón «Ya lo tengo»: descarte permanente con todas sus claves.
      sendResponse(await JJ.markOwned(msg.game));
    } else if (msg.type === 'unmarkOwned') {
      sendResponse(await JJ.unmarkOwned(msg.game));
    } else if (msg.type === 'claimOne') {
      const g = msg.game;
      const st0 = await JJ.getSettings();
      if (JJ.isNoRetryGame(g, st0)) {
        sendResponse({ ok: true, alreadyOwned: true, discarded: true, noRetry: true,
          message: '⛔ ' + g.title + ' está marcado «no reintentar» (la tienda devolvió error, probable ya en tu biblioteca). Deshaz el descarte en «Mostrar ya reclamados» si quieres reintentarlo.' });
        return;
      }
      if (JJ.isClaimedGame(g, st0)) {
        await JJ.markOwned(g);
        sendResponse({ ok: true, alreadyOwned: true, discarded: true, message: '✅ ' + g.title + ' ya está en tu biblioteca: descartado, no se abrirá otra vez.' });
        return;
      }
      if (JJ.isInProcess(g, st0)) {
        sendResponse({ ok: false, queued: true, inProcess: true, message: '🖱️ ' + g.title + ' ya está en proceso de reclamo (una pestaña por tienda).' });
        return;
      }
      if (!(await JJ.hasPermission(g.store))) {
        sendResponse({ ok: false, noPermission: true, message: 'Falta el permiso de la tienda: concédelo en el popup y vuelve a intentarlo.' });
        return;
      }
      // Verificador obligatorio también en reclamo manual: sin verificar
      // la biblioteca no se reclama ni se abre pestaña (salvo respaldo).
      const verify = await JJ.verifyGame(g);
      if (verify.owned) {
        await JJ.markOwned(g);
        sendResponse({ ok: true, alreadyOwned: true, discarded: true, message: '✅ ' + g.title + ' ya está en tu biblioteca: descartado, no se abrirá otra vez.' });
        return;
      }
      if (!verify.ok) {
        sendResponse({ ok: false, unverified: true, message: verify.message });
        return;
      }
      const res = await JJ.STORES[g.store].claim(g);
      if (res.ok) {
        const s = await JJ.getSettings();
        const wasClaimed = JJ.isClaimedGame(g, s);
        JJ.rememberGameIn(s, g);
        if (!wasClaimed && !res.alreadyOwned) s.claimedCount++;
        await JJ.clearAttempt(g);
        if (res.code) {
          s.primeCodes.unshift({ title: g.title, code: res.code, store: res.codeStore || g.codeStore || 'prime', url: g.url, date: Date.now() });
        }
        await JJ.saveSettings({
          claimedIds: s.claimedIds, claimedKeys: s.claimedKeys,
          claimedCount: s.claimedCount, primeCodes: s.primeCodes
        });
      }
      sendResponse(res);
    } else if (msg.type === 'redeemCode') {
      const entry = msg.entry || {};
      if (entry.store && entry.store !== 'amazon' && !(await JJ.hasPermission(entry.store))) {
        sendResponse({ ok: false, noPermission: true, message: 'Falta el permiso de la tienda destino: concédelo en el popup y vuelve a intentarlo.' });
        return;
      }
      const res = await JJ.redeemCode(entry);
      if (res.ok) {
        const s = await JJ.getSettings();
        const saved = s.primeCodes.find(c => c.code === entry.code && c.date === entry.date);
        if (saved && !saved.redeemed) {
          saved.redeemed = true; saved.store = entry.store;
          s.claimedCount++;
          await JJ.saveSettings({ primeCodes: s.primeCodes, claimedCount: s.claimedCount });
        }
      }
      sendResponse(res);
    } else if (msg.type === 'spinWheel') {
      sendResponse(await JJ.spinWheel());
    } else if (msg.type === 'saveCode') {
      const s = await JJ.getSettings();
      s.primeCodes.unshift({
        title: msg.title || 'Código Prime', code: msg.code,
        store: msg.store || 'prime', url: msg.url || '', date: Date.now()
      });
      await JJ.saveSettings({ primeCodes: s.primeCodes });
      sendResponse({ ok: true });
    }
  })();
  return true;
});

// ---------- Clic automático en pestañas abiertas por la extensión ----------
// Solo se inyecta claim-click.js en pestañas marcadas en pendingClaims
// (abiertas por openManual para reclamar), nunca en navegación normal.
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete' && !info.url) return;
  try {
    const s = await JJ.getSettings();
    if (!s.autoClick) return;
    if (!s.pendingClaims || !s.pendingClaims[tabId]) return;
    // Inyección con reintentos y registro de motivo si falla (sin silencio).
    await JJ.injectClaimClick(tabId, 0);
  } catch (_) {}
});
chrome.tabs.onRemoved.addListener(async tabId => {
  try {
    const s = await JJ.getSettings();
    if (s.pendingClaims && s.pendingClaims[tabId]) {
      const pending = s.pendingClaims[tabId];
      delete s.pendingClaims[tabId];
      await JJ.saveSettings({ pendingClaims: s.pendingClaims });
      // Pestaña cerrada sin confirmación: fallo con motivo registrado;
      // solo así puede reintentarse en una revisión posterior.
      await JJ.markAttemptFailed(pending,
        '🖱️ ' + pending.title + ': la pestaña de reclamo se cerró sin confirmación. Si ya lo reclamaste a mano, pulsa «Ya lo tengo» en su tarjeta para descartarlo para siempre.');
      await JJ.processClaimQueue(); // siguiente de la cola de esa tienda
    }
  } catch (_) {}
});

async function handleClaimMessage(msg, sender, sendResponse) {
  const tabId = sender.tab && sender.tab.id;
  const s = await JJ.getSettings();
  const pending = (s.pendingClaims || {})[tabId];
  if (msg.type === 'jjShouldClick') {
    sendResponse(pending && s.autoClick
      ? { ok: true, store: pending.store, gameId: pending.gameId, title: pending.title }
      : { ok: false });
    return;
  }
  if (msg.type !== 'jjClaimResult' || !pending) { sendResponse({ ok: false }); return; }
  const title = pending.title || msg.detail || 'Juego';
  const game = pending.game || { id: pending.gameId, store: pending.store, title, keys: pending.keys || [] };
  let message = '';
  if (msg.status === 'success' || msg.status === 'owned') {
    // Registrar TODAS las claves (offer id, namespace, slug, título):
    // nunca se volverá a abrir este juego aunque cambie el offer id.
    const wasClaimed = JJ.isClaimedGame(game, s);
    JJ.rememberGameIn(s, game);
    if (msg.status === 'success' && !wasClaimed) s.claimedCount++;
    for (const g of s.lastGames || []) {
      if (g.id === pending.gameId || JJ.gameKeys(g).some(k => JJ.gameKeys(game).includes(k))) g.owned = true;
    }
    message = msg.status === 'owned'
      ? '✅ ' + title + ': la tienda ya lo muestra en tu biblioteca; registrado y descartado, no se abrirá otra vez.'
      : '✅ Reclamado con clic automático: ' + title;
  } else if (msg.status === 'error') {
    message = '⛔ ' + title + ': la tienda devolvió un error al reclamar (probable ya en tu biblioteca); marcado «no reintentar», no se volverá a abrir solo. Deshaz el descarte en «Mostrar ya reclamados» si quieres reintentarlo.';
  } else if (msg.status === 'captcha') {
    message = '🖱️ ' + title + ': la tienda pide captcha/verificación. La pestaña quedó abierta para que lo completes tú; no se intenta resolver el captcha.';
  } else if (msg.status === 'notfound') {
    message = '🖱️ ' + title + ': no se encontró el botón de reclamo en la página abierta; quedó lista para un clic manual.';
  } else if (msg.status === 'notfree') {
    message = '⚠️ ' + title + ': el total no parecía $0, no se hizo clic por seguridad. Revisa la pestaña abierta.';
  } else if (msg.status === 'clicked') {
    message = '🖱️ ' + title + ': clic hecho, sin confirmación visible de la tienda. Comprueba la pestaña abierta; si ya está en tu biblioteca, la próxima revisión lo descartará.';
  } else {
    message = '🖱️ ' + title + ': ' + (msg.detail || 'sin confirmar') + '. La pestaña quedó abierta para un clic manual.';
  }
  delete s.pendingClaims[tabId];
  const claimResults = { ...(s.claimResults || {}), [pending.gameId]: message };
  await JJ.saveSettings({
    pendingClaims: s.pendingClaims, claimedIds: s.claimedIds, claimedKeys: s.claimedKeys,
    claimedCount: s.claimedCount, lastGames: s.lastGames, lastAutoClick: message, claimResults
  });
  if (msg.status === 'error') await JJ.markNoRetry(game, message);
  else if (msg.status === 'success' || msg.status === 'owned') await JJ.clearAttempt(game);
  else await JJ.markAttemptFailed(pending, message); // la revisión automática no lo reabre; solo Reclamar manual
  if (msg.status !== 'owned' && s.notify && chrome.notifications) {
    chrome.notifications.create({
      type: 'basic', iconUrl: 'icons/icon128.png',
      title: 'JJ Juegos Gratis', message: message.slice(0, 250)
    });
  }
  if ((msg.status === 'success' && s.closeTabAfterClaim) || msg.status === 'owned' || msg.status === 'error') {
    try { await chrome.tabs.remove(tabId); } catch (_) {}
  }
  await JJ.processClaimQueue(); // siguiente juego en cola de esa tienda
  sendResponse({ ok: true });
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'jjShouldClick' || msg.type === 'jjClaimResult') {
    handleClaimMessage(msg, sender, sendResponse).catch(() => sendResponse({ ok: false }));
    return true;
  }
});

// ---------- OAuth Epic: pestaña de autorización marcada ----------
async function injectEpicAuth(tabId, attempt) {
  const s = await JJ.getSettings();
  if (!s.epicAuthPending || s.epicAuthPending.tabId !== tabId) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['epic-auth.js'] });
  } catch (e) {
    if ((attempt || 0) < 4) {
      setTimeout(() => injectEpicAuth(tabId, (attempt || 0) + 1).catch(() => {}), 2000 * ((attempt || 0) + 1));
    }
  }
}
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (info.status !== 'complete' && !info.url) return;
  try {
    const s = await JJ.getSettings();
    if (s.epicAuthPending && s.epicAuthPending.tabId === tabId) {
      await injectEpicAuth(tabId, 0);
    }
  } catch (_) {}
});
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== 'epicAuthCode') return;
  (async () => {
    const tabId = sender.tab && sender.tab.id;
    const s = await JJ.getSettings();
    // Solo se acepta el código de la pestaña marcada por «Conectar Epic».
    if (!s.epicAuthPending || s.epicAuthPending.tabId !== tabId || !msg.code) {
      sendResponse({ ok: false });
      return;
    }
    try {
      const auth = await JJ.epicExchangeCode(String(msg.code));
      await JJ.saveSettings({ epicAuthPending: null, epicAuthStatus: '' });
      if (s.notify && chrome.notifications) {
        chrome.notifications.create({
          type: 'basic', iconUrl: 'icons/icon128.png', title: 'JJ Juegos Gratis',
          message: '✅ Epic conectado' + (auth.displayName ? ' como ' + auth.displayName : '') +
            ': verificando tu biblioteca para descartar lo que ya tienes.'
        });
      }
      try { await chrome.tabs.remove(tabId); } catch (_) {}
      // Verificar biblioteca ya (sin reclamar): marca y descarta poseídos.
      JJ.checkAll(false).catch(() => {});
      sendResponse({ ok: true });
    } catch (e) {
      await JJ.saveSettings({
        epicAuthPending: null,
        epicAuthStatus: 'No se pudo conectar con Epic (' + String(e && e.message || e).slice(0, 120) +
          '). Pulsa «Conectar Epic» otra vez; mientras tanto se usa la memoria local.'
      });
      sendResponse({ ok: false });
    }
  })().catch(() => sendResponse({ ok: false }));
  return true;
});
