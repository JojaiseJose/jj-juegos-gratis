// JJ Juegos Gratis - popup (JJSoftware, diseño propio)
const $ = id => document.getElementById(id);
const STORE_KEYS = ['epic','steam','gog','indiegala','prime','fanatical','humble','ubisoft','microsoft','alienware','giveaways','discord','apps','ggdeals','fgf'];
const NO_ACCOUNT_SOURCES = ['giveaways','ggdeals','fgf','apps']; // ⚪ sin cuenta única
const STORE_LABEL = { epic: 'Epic Games', steam: 'Steam', gog: 'GOG', indiegala: 'IndieGala', prime: 'Prime Gaming', fanatical: 'Fanatical', humble: 'Humble Bundle', ubisoft: 'Ubisoft Connect', microsoft: 'Microsoft / Xbox', alienware: 'Alienware Arena', giveaways: 'Más giveaways', discord: 'Discord Nitro', apps: 'Apps y códigos', ggdeals: 'GG.deals freebies', fgf: 'FreeGameFindings' };
const LOGIN_URL = {
  epic: 'https://www.epicgames.com/id/login?lang=es-ES&redirectUrl=https%3A%2F%2Fstore.epicgames.com%2F',
  steam: 'https://store.steampowered.com/login/',
  gog: 'https://login.gog.com/auth?return_url=https%3A%2F%2Fwww.gog.com%2F',
  indiegala: 'https://www.indiegala.com/login',
  prime: 'https://gaming.amazon.com/home',
  fanatical: 'https://www.fanatical.com/en/account/login',
  humble: 'https://www.humblebundle.com/login?goto=%2Fhome%2Flibrary',
  ubisoft: 'https://account.ubisoft.com/',
  microsoft: 'https://account.microsoft.com/',
  alienware: 'https://www.alienwarearena.com/login',
  giveaways: 'https://www.gamerpower.com/giveaways',
  discord: 'https://discord.com/app',
  apps: 'https://www.spotify.com/premium/',
  ggdeals: 'https://gg.deals/freebies/',
  fgf: 'https://bsky.app/profile/freegamefindings.bsky.social'
};
// Logins oficiales de Apps/códigos (cada promo usa su cuenta).
const APP_LOGINS = [
  ['Spotify', 'https://accounts.spotify.com/login?continue=https%3A%2F%2Fwww.spotify.com%2Fpremium%2F'],
  ['YouTube/Google', 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2Fpremium'],
  ['Crunchyroll', 'https://www.crunchyroll.com/login'],
  ['Proton', 'https://account.proton.me/login'],
  ['Netflix', 'https://www.netflix.com/login'],
  ['Microsoft Rewards', 'https://rewards.microsoft.com/'],
  ['Discord', 'https://discord.com/login']
];
// Permisos opcionales: se piden solo al activar la tienda (o al canjear).
const PERMISSIONS = {
  gog: ['https://gog.com/*', 'https://*.gog.com/*'],
  indiegala: ['https://indiegala.com/*', 'https://*.indiegala.com/*'],
  prime: ['https://gaming.amazon.com/*', 'https://luna.amazon.com/*', 'https://www.amazon.com/*'],
  microsoft: ['https://redeem.microsoft.com/*', 'https://account.microsoft.com/*', 'https://www.microsoft.com/*', 'https://www.xbox.com/*', 'https://rewards.microsoft.com/*', 'https://login.live.com/*', 'https://account.live.com/*', 'https://login.microsoftonline.com/*', 'https://account.xbox.com/*', 'https://www.gamerpower.com/*'],
  fanatical: ['https://fanatical.com/*', 'https://*.fanatical.com/*', 'https://www.gamerpower.com/*'],
  humble: ['https://humblebundle.com/*', 'https://www.humblebundle.com/*', 'https://auth.humblebundle.com/*', 'https://*.humblebundle.com/*', 'https://www.gamerpower.com/*'],
  ubisoft: ['https://www.ubisoft.com/*', 'https://*.ubisoft.com/*', 'https://www.gamerpower.com/*'],
  alienware: ['https://www.alienwarearena.com/*', 'https://*.alienwarearena.com/*', 'https://www.gamerpower.com/*'],
  giveaways: ['https://www.gamerpower.com/*'],
  discord: ['https://discord.com/*', 'https://*.discord.com/*', 'https://support.discord.com/*', 'https://rewards.microsoft.com/*', 'https://www.gamerpower.com/*'],
  apps: ['https://www.spotify.com/*', 'https://www.youtube.com/*', 'https://www.crunchyroll.com/*', 'https://www.xbox.com/*', 'https://www.microsoft.com/*', 'https://rewards.microsoft.com/*', 'https://rewards.bing.com/*', 'https://proton.me/*', 'https://vpn.proton.com/*', 'https://www.netflix.com/*', 'https://discord.com/*', 'https://store.epicgames.com/*', 'https://accounts.spotify.com/*', 'https://accounts.google.com/*', 'https://account.proton.me/*', 'https://www.gamerpower.com/*'],
  ggdeals: ['https://gg.deals/*'],
  fgf: ['https://bsky.app/*', 'https://public.api.bsky.app/*'],
  legacy: ['https://www.legacygames.com/*', 'https://legacygames.com/*'],
  // OAuth Epic (verificar biblioteca): se pide solo con el clic de Conectar.
  epicOAuth: ['https://*.ol.epicgames.com/*', 'https://library-service.live.use1a.on.epicgames.com/*']
};
// Icono de la fuente cuando la promo no trae portada (o no carga).
const STORE_ICON = { epic: '🎮', steam: '🎮', gog: '🎮', indiegala: '🎁', prime: '👑', fanatical: '🔥', humble: '📦', ubisoft: '🌀', microsoft: '🎮', alienware: '👽', giveaways: '🎁', discord: '💎', apps: '📱', ggdeals: '🏷️', fgf: '🆓' };
const DEST_LABEL = { epic: 'Epic', steam: 'Steam', gog: 'GOG', microsoft: 'Microsoft', legacy: 'Legacy', amazon: 'Amazon Games', prime: 'Prime', discord: 'Discord', ubisoft: 'Ubisoft' };
const DEST_KEYS = ['epic','steam','gog','microsoft','legacy','amazon','discord','ubisoft'];
let currentTab = 'all';
let cache = { games: [], claimedIds: [], codes: [] };
let settings = {};

// Memoria multi-clave (misma lógica que stores.js): un juego ya reclamado
// se reconoce por offer id, namespace, slug o título normalizado.
function normalizeTitle(t) {
  return String(t || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
function normalizeSlug(v) {
  return String(v || '').toLowerCase().trim()
    .replace(/^https?:\/\/[^/]+/i, '').replace(/^\/+|\/+$/g, '').replace(/\/home$/i, '');
}
function gameKeys(g) {
  if (!g) return [];
  const keys = new Set();
  const store = g.store || String(g.id || '').split(':')[0] || 'juego';
  const add = (kind, v) => { if (v != null && String(v).trim()) keys.add(store + ':' + kind + ':' + String(v).trim().toLowerCase()); };
  if (g.id) { keys.add(String(g.id)); add('id', String(g.id).split(':').slice(1).join(':')); }
  add('offer', g.offerId); add('ns', g.namespace); add('slug', normalizeSlug(g.slug));
  if (!g.slug && g.url) {
    const m = String(g.url).match(/\/(?:p|game|en\/game)\/([^/?#]+)/i);
    if (m) add('slug', normalizeSlug(m[1]));
  }
  add('appid', g.appid); add('subid', g.subid); add('gogid', g.gogId);
  for (const cid of (g.catalogItemIds || [])) add('catalog', cid);
  const t = normalizeTitle(g.title);
  if (t) keys.add(store + ':title:' + t);
  const bt = t.replace(/\b(game of the year|collector'?s|directors? cut|complete|definitive|ultimate|deluxe|premium|standard|gold|goty|remastered|anniversary|edition|bundle|pack)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (bt) keys.add(store + ':basetitle:' + bt);
  for (const k of (g.keys || [])) if (k) keys.add(String(k));
  return [...keys];
}
function isOwnedGame(g) {
  if (!g) return false;
  if (g.owned) return true;
  if (cache.claimedIds.includes(g.id)) return true;
  const keys = gameKeys(g);
  const set = new Set(cache.claimedKeys || []);
  if (keys.some(k => set.has(k))) return true;
  // «No reintentar» (error de tienda / intento anterior): descartado igual.
  return Object.values(cache.noRetryGames || {}).some(e =>
    e.gameId === g.id || (e.keys || []).some(k => keys.includes(k)));
}

// Selector «a las»: cualquier hora o una hora concreta (revisión diaria).
(function fillReviewTime() {
  const sel = $('reviewTime');
  sel.innerHTML = '<option value="any">Cualquier hora</option>' +
    Array.from({ length: 24 }, (_, h) =>
      `<option value="${h}">${String(h).padStart(2, '0')}:00</option>`).join('');
})();

async function ensurePermission(store) {
  const origins = PERMISSIONS[store];
  if (!origins) return true;
  try {
    if (await chrome.permissions.contains({ origins })) return true;
    return await chrome.permissions.request({ origins });
  } catch (e) {
    // P. ej. patrones nuevos pedidos contra un manifest viejo aún cargado
    // (archivos actualizados sin recargar la extensión): nada de promesas
    // sin capturar en la página de Errores; se avisa qué hacer.
    $('status').textContent = '⚠️ Chrome rechazó el permiso de ' + (STORE_LABEL[store] || DEST_LABEL[store] || store) +
      ' (' + String(e && e.message || e).slice(0, 100) + '). Recarga la extensión en chrome://extensions (↻) y vuelve a intentarlo.';
    return false;
  }
}

async function loadSettings() {
  const s = await chrome.storage.local.get({
    epic: true, steam: true, gog: false, indiegala: false, prime: false, fanatical: false, humble: false, ubisoft: false, microsoft: false, alienware: false, giveaways: false, discord: false, apps: false, ggdeals: false, fgf: false,
    autoClaim: true, listOnly: false, steamMinRating: 0, legacyEmail: '', showOwned: false, autoClick: true, closeTabAfterClaim: true, lastAutoClick: '',
    intervalHours: 6, reviewTime: 'any', claimedCount: 0, claimedIds: [], claimedKeys: [],
    lastGames: [], lastCheck: null, primeCodes: [], storeStatus: {}, claimResults: {}, searchProgress: null, lastSearchSummary: null,
    epicAuth: null, epicAuthStatus: '', allowUnverifiedClaim: false, libraryStatus: {},
    noRetryGames: {}, lastDiscard: null, lastStoreCheck: {}, activityLog: []
  });
  settings = s;
  for (const k of [...STORE_KEYS, 'autoClaim', 'listOnly', 'showOwned', 'autoClick', 'closeTabAfterClaim', 'allowUnverifiedClaim']) {
    $(k).checked = s[k];
  }
  $('interval').value = String(s.intervalHours);
  $('reviewTime').value = String(s.reviewTime);
  $('steamMinRating').value = String(s.steamMinRating);
  $('legacyEmail').value = s.legacyEmail || '';
  $('count').textContent = s.claimedCount + ' 🎁';
  cache = { games: (s.lastGames || []).filter(g => STORE_KEYS.includes(g.store)), claimedIds: s.claimedIds || [], claimedKeys: s.claimedKeys || [], codes: s.primeCodes || [], claimResults: s.claimResults || {}, noRetryGames: s.noRetryGames || {}, lastStoreCheck: s.lastStoreCheck || {} };
  renderEpicAuth(s);
  renderLibraryStatus(s);
  renderSecurity(s);
  const pendingGames = cache.games.filter(g => !isOwnedGame(g)).length;
  $('gamesCount').textContent = pendingGames ? pendingGames : '';
  renderGames(); renderCodes();
  const nuevos = cache.games.filter(g => !isOwnedGame(g)).length;
  $('lastCheck').textContent = s.lastCheck
    ? 'Revisado a las ' + new Date(s.lastCheck).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) +
      ' · ' + nuevos + (nuevos === 1 ? ' juego nuevo' : ' juegos nuevos')
    : 'Aún sin revisar: pulsa «🔎 Buscar ahora».';
  const msgs = Object.values(s.storeStatus || {});
  if (msgs.length) $('status').textContent = '🔑 ' + msgs.join(' ');
  else if (s.lastAutoClick) $('status').textContent = s.lastAutoClick;
  // Tiendas activadas sin permiso (p. ej. tras actualizar): botón para conceder.
  const missing = [];
  for (const k of STORE_KEYS.filter(k => PERMISSIONS[k])) {
    let has = false;
    try { has = await chrome.permissions.contains({ origins: PERMISSIONS[k] }); } catch (_) { has = false; }
    if (s[k] && !has) missing.push(k);
  }
  $('grantPerms').hidden = !missing.length;
  $('grantPerms').dataset.stores = missing.join(',');
  return s;
}

function fmtEnds(ends) {
  if (!ends) return '';
  const d = new Date(ends);
  if (isNaN(d)) return '';
  return 'Gratis hasta el ' + d.toLocaleDateString('es', { day: 'numeric', month: 'long' });
}

// Búsqueda por pestaña: al abrir un filtro se busca en esa fuente sin
// depender del interruptor. Nitro/Apps muestran sus promos semilla sin
// permiso; el resto pide su permiso con el clic en la pestaña.
const storeListAttempted = new Set();
let storeListing = false;
async function ensureStoreListed(store, force) {
  if (!store || store === 'all' || storeListing) return;
  const have = cache.games.some(g => g.store === store);
  if (have && !force) return;
  if (storeListAttempted.has(store) && !force) return;
  storeListAttempted.add(store);
  storeListing = true;
  try {
    // Con permiso ya concedido (o semilla Nitro/Apps) se lista directo;
    // sin permiso se pide con este gesto del usuario.
    const origins = PERMISSIONS[store];
    let has = !origins;
    if (origins) { try { has = await chrome.permissions.contains({ origins }); } catch (_) {} }
    if (!has && store !== 'discord' && store !== 'apps') {
      has = await ensurePermission(store);
      if (!has) { renderGames(); return; }
    }
    $('searchStatus').textContent = '🔎 Buscando en ' + STORE_LABEL[store] + '…';
    const res = await chrome.runtime.sendMessage({ type: 'listStore', store });
    if (res && res.ok) {
      cache.games = [...cache.games.filter(g => g.store !== store), ...(res.games || [])];
      cache.lastStoreCheck = { ...(cache.lastStoreCheck || {}),
        [store]: { ts: Date.now(), count: res.count, error: null } };
      $('searchStatus').textContent = '🔎 ' + STORE_LABEL[store] + ': ' + res.count +
        (store === 'discord' ? ' promos de Nitro vigentes' : ' ofertas vigentes') +
        (res.seedOnly ? ' (promos oficiales; concede el permiso para buscar también en feeds)' : '') + '.';
    } else {
      cache.lastStoreCheck = { ...(cache.lastStoreCheck || {}),
        [store]: { ts: Date.now(), count: null, error: (res && res.message) || 'sin respuesta' } };
      $('searchStatus').textContent = '⚠️ ' + STORE_LABEL[store] + ': ' +
        ((res && res.message) || 'no se pudo buscar ahora.');
    }
  } catch (e) {
    $('searchStatus').textContent = '⚠️ ' + STORE_LABEL[store] + ': ' +
      String(e && e.message || e).slice(0, 140);
  } finally {
    storeListing = false;
    renderGames();
  }
}
async function activateAndSearch(store) {
  if (!(await ensurePermission(store))) {
    $('status').textContent = 'Sin permiso para ' + STORE_LABEL[store] + ': fuente no activada.';
    return;
  }
  await chrome.storage.local.set({ [store]: true });
  settings[store] = true;
  if ($(store)) $(store).checked = true;
  storeListAttempted.delete(store);
  await ensureStoreListed(store, true);
  refreshSessions();
}

function renderGames() {
  const ul = $('games');
  ul.innerHTML = '';
  const games = cache.games.filter(g => (currentTab === 'all' || g.store === currentTab) &&
    (settings.showOwned || !isOwnedGame(g)));
  // Aviso si la fuente está desactivada: se busca y se lista igual; el
  // interruptor solo manda en reclamo automático y avisos.
  if (currentTab !== 'all' && !settings[currentTab]) {
    const li = document.createElement('li');
    li.className = 'empty';
    const span = document.createElement('span');
    span.textContent = 'ℹ️ ' + STORE_LABEL[currentTab] + ' está desactivada en Ajustes: ' +
      'igual se busca y se muestra lo vigente aquí; actívala para reclamo automático y avisos. ';
    const b = document.createElement('button');
    b.textContent = 'Activar y buscar';
    b.onclick = () => activateAndSearch(currentTab);
    li.append(span, b);
    ul.appendChild(li);
  }
  if (!games.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    const chk = currentTab !== 'all' ? (cache.lastStoreCheck || {})[currentTab] : null;
    const when = chk && chk.ts
      ? ' (revisado a las ' + new Date(chk.ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) + ')'
      : '';
    li.textContent = currentTab === 'all'
      ? 'Sin juegos gratis pendientes: pulsa «🔎 Buscar ahora» para revisar todas las fuentes.'
      : chk && chk.error
        ? '⚠️ ' + STORE_LABEL[currentTab] + ': no se pudo buscar' + when + ' — ' + chk.error
        : chk
          ? STORE_LABEL[currentTab] + ': sin ofertas vigentes ahora' + when +
            '. Si ya reclamaste todo, activa «Mostrar ya reclamados» para verlo.'
          : STORE_LABEL[currentTab] + ': buscando lo vigente…';
    ul.appendChild(li);
    return;
  }
  for (const g of games) {
    const owned = isOwnedGame(g);
    const li = document.createElement('li');
    li.className = 'card';
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer'; // algunos CDN bloquean hotlink con referer
    // Sin portada o si falla la carga: placeholder propio JJSoftware,
    // nunca el icono de imagen rota.
    let cover = img;
    const placeholder = () => {
      const ph = document.createElement('div');
      ph.className = 'cover-ph cover-' + (g.store || 'juego');
      ph.textContent = STORE_ICON[g.store] || '🎁';
      ph.title = STORE_LABEL[g.store] || 'JJ Juegos Gratis';
      cover.replaceWith(ph);
      cover = ph;
    };
    img.onerror = placeholder;
    // Imagen que "carga" pero viene vacía (1x1/rota sin error): placeholder.
    img.onload = () => { if (!img.naturalWidth || img.naturalWidth < 8) placeholder(); };
    if (g.image && /^https?:\/\//i.test(g.image)) img.src = g.image; else placeholder();
    const head = document.createElement('div'); head.className = 'cardHead';
    const div = document.createElement('div'); div.className = 't';
    div.innerHTML = '<div class="s"></div><div class="n"></div>';
    div.querySelector('.s').textContent = STORE_LABEL[g.store] || g.store;
    div.querySelector('.n').textContent = g.title;
    head.append(cover, div);
    const body = document.createElement('div'); body.className = 'cardBody';
    body.innerHTML = '<div class="d"></div><div class="x"></div>';
    body.querySelector('.d').textContent = g.description || '';
    body.querySelector('.x').textContent = [
      owned ? '✅ En la biblioteca' : '',
      fmtEnds(g.ends),
      g.rating != null ? '👍 ' + g.rating + '% reseñas positivas' : '',
      g.skipped ? 'omitido: ' + g.skipped : '',
      g.source ? 'Fuente: ' + g.source : '',
      (!owned && g.requires) ? g.requires : '',
      (cache.claimResults && cache.claimResults[g.id]) ? cache.claimResults[g.id] : ''
    ].filter(Boolean).join(' · ');
    if (!body.querySelector('.d').textContent) body.querySelector('.d').remove();
    if (!body.querySelector('.x').textContent) body.querySelector('.x').remove();
    const bodyText = body.textContent.length;
    let moreBtn = null;
    if (bodyText > 220) {
      body.classList.add('clamped');
      moreBtn = document.createElement('button');
      moreBtn.className = 'moreBtn';
      moreBtn.textContent = 'Ver más ▾';
      moreBtn.onclick = () => {
        const open = body.classList.toggle('clamped') === false;
        moreBtn.textContent = open ? 'Ver menos ▴' : 'Ver más ▾';
      };
    }
    const btn = document.createElement('button');
    btn.textContent = g.suspicious ? '⚠️ Enlace no oficial' : owned ? 'Abrir' : g.manualOnly ? 'Abrir página oficial' : 'Reclamar';
    btn.onclick = async () => {
      if (g.suspicious) { $('status').textContent = '⚠️ Enlace a un dominio no oficial: no se abrió por seguridad. Busca la promo en la página oficial de la tienda y nunca inicies sesión en dominios raros.'; return; }
      if (owned) { chrome.tabs.create({ url: g.url }); return; }
      if (!(await ensurePermission(g.store))) {
        $('status').textContent = 'Sin permiso para ' + STORE_LABEL[g.store] +
          ': acepta el permiso de Chrome para reclamar y detectar tu sesión.';
        return;
      }
      btn.disabled = true; btn.textContent = '…';
      const res = await chrome.runtime.sendMessage({ type: 'claimOne', game: g });
      $('status').textContent = res.discarded
        ? (res.message || '✅ ' + g.title + ' ya está en tu biblioteca: descartado.')
        : res.inProcess
          ? (res.message || '🖱️ ' + g.title + ' ya está en proceso de reclamo.')
          : res.unverified
            ? '⚠️ ' + (res.message || 'No se pudo verificar tu biblioteca de ' + STORE_LABEL[g.store] + '; no se abrió ninguna pestaña.')
          : res.ok
        ? '✅ Reclamado automáticamente: ' + g.title + (res.code ? ' · código guardado en Ajustes 🔑' : '')
        : res.sessionExpired
          ? '🔑 ' + (res.message || 'Sesión no iniciada o expirada en ' + STORE_LABEL[g.store] + '.')
          : res.noPermission
            ? '🔑 ' + (res.message || 'Falta el permiso de ' + STORE_LABEL[g.store] + '.')
            : res.queued
              ? '🖱️ ' + g.title + ' entró en la cola de reclamo automático de ' + STORE_LABEL[g.store] + ' (una pestaña por tienda, clic automático al abrir).'
              : res.manualOnly
                ? '🖱️ ' + (res.message || 'Se abrió la página oficial de ' + g.title + '.')
                : '🖱️ La tienda pidió verificación: se abrió la página exacta de ' + g.title + ' para un clic.';
      loadSettings();
    };
    // «Ya lo tengo»: descarte permanente si lo reclamaste a mano fuera de
    // la extensión. En ya reclamados, «Deshacer descarte» por si te equivocaste.
    const ownBtn = document.createElement('button');
    ownBtn.className = 'ownBtn';
    ownBtn.textContent = owned ? 'Deshacer descarte' : 'Ya lo tengo';
    ownBtn.title = owned
      ? 'Vuelve a permitir reclamar este juego'
      : 'Marcar como ya en tu biblioteca y no volver a abrirlo ni reclamarlo';
    ownBtn.onclick = async () => {
      ownBtn.disabled = true;
      const res = await chrome.runtime.sendMessage({ type: owned ? 'unmarkOwned' : 'markOwned', game: g });
      $('status').textContent = res && res.ok
        ? (owned
          ? '↩️ Descarte deshecho: ' + g.title + ' vuelve a poder reclamarse.'
          : '✅ ' + g.title + ' marcado como ya en tu biblioteca: no se volverá a abrir ni reclamar.')
        : 'No se pudo guardar el descarte de ' + g.title + '.';
      loadSettings();
    };
    const actions = document.createElement('div');
    actions.className = 'actions';
    btn.className = 'claimBtn';
    actions.append(btn, ownBtn);
    li.append(head);
    if (body.childElementCount) li.append(body);
    if (moreBtn) li.append(moreBtn);
    li.append(actions);
    ul.appendChild(li);
  }
}

function renderCodes() {
  const ul = $('codes');
  ul.innerHTML = '';
  if (!cache.codes.length) {
    ul.innerHTML = '<li class="empty">Sin códigos guardados. Los de Prime aparecerán aquí al reclamarlos, o pega uno abajo.</li>';
    return;
  }
  for (const c of cache.codes) {
    const li = document.createElement('li');
    const div = document.createElement('div'); div.className = 't';
    div.innerHTML = '<div class="n"></div><div class="x"><code></code></div>';
    div.querySelector('.n').textContent = c.title + (c.redeemed ? ' ✅ canjeado' : '');
    div.querySelector('code').textContent = c.code;
    const dest = document.createElement('select');
    for (const k of DEST_KEYS) {
      const o = document.createElement('option');
      o.value = k; o.textContent = DEST_LABEL[k];
      dest.appendChild(o);
    }
    dest.value = DEST_KEYS.includes(c.store) ? c.store : 'epic';
    const copy = document.createElement('button');
    copy.textContent = 'Copiar';
    copy.onclick = async () => {
      await navigator.clipboard.writeText(c.code);
      $('status').textContent = '📋 Código copiado: ' + c.title;
    };
    const redeem = document.createElement('button');
    redeem.textContent = 'Canjear';
    redeem.onclick = async () => {
      // Permiso de la tienda destino, pedido con este clic si falta.
      if (!(await ensurePermission(dest.value))) {
        $('status').textContent = 'Sin permiso para ' + DEST_LABEL[dest.value] + ': código no canjeado, sigue guardado aquí.';
        return;
      }
      redeem.disabled = true; redeem.textContent = '…';
      const res = await chrome.runtime.sendMessage({
        type: 'redeemCode', entry: { ...c, store: dest.value }
      });
      $('status').textContent = res.ok
        ? '✅ Canjeado en ' + DEST_LABEL[dest.value] + ': ' + c.title + (res.message ? ' ' + res.message : '')
        : res.sessionExpired
          ? '🔑 ' + (res.message || 'Sesión no iniciada en ' + DEST_LABEL[dest.value] + '.')
          : '🖱️ No se pudo canjear solo: se abrió la página de canje de ' + DEST_LABEL[dest.value] + '; el código sigue guardado aquí para copiarlo.';
      loadSettings();
    };
    li.append(div, dest, copy, redeem);
    ul.appendChild(li);
  }
}

function renderLibraryStatus(s) {
  const box = $('libraryStatus');
  box.innerHTML = '';
  for (const k of STORE_KEYS.filter(k => settings[k])) {
    const st = (s.libraryStatus || {})[k];
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = st ? st.message
      : '⚠️ ' + STORE_LABEL[k] + ': biblioteca sin verificar todavía (pulsa «Reclamar ahora»).';
    box.appendChild(p);
  }
}
// Sección Seguridad: permisos revocables por fuente + registro local de
// dominios contactados (solo hostname/hora/conteo, sin datos sensibles).
async function renderSecurity(s) {
  const box = $('permList');
  if (!box) return;
  box.innerHTML = '';
  for (const k of STORE_KEYS.filter(k => PERMISSIONS[k])) {
    let has = false;
    try { has = await chrome.permissions.contains({ origins: PERMISSIONS[k] }); } catch (_) {}
    const row = document.createElement('p');
    row.className = 'permCell';
    const span = document.createElement('span');
    span.className = 'nm'; span.title = STORE_LABEL[k] + ': ' + (has ? 'permiso concedido' : 'sin permiso');
    span.textContent = (has ? '🔓 ' : '🔒 ') + SHORT_LABEL[k];
    row.appendChild(span);
    if (has) {
      const b = document.createElement('button');
      b.className = 'loginBtn';
      b.textContent = 'Quitar'; b.title = 'Quitar permiso de ' + STORE_LABEL[k];
      b.onclick = async () => {
        try {
          const removed = await chrome.permissions.remove({ origins: PERMISSIONS[k] });
          $('status').textContent = removed
            ? '🔒 Permiso de ' + STORE_LABEL[k] + ' retirado. Se pedirá otra vez solo si buscas/reclamas ahí.'
            : 'Chrome no retiró el permiso de ' + STORE_LABEL[k] + ' (puede compartir dominios con otra fuente).';
        } catch (e) {
          $('status').textContent = 'No se pudo quitar el permiso de ' + STORE_LABEL[k] + ': ' +
            String(e && e.message || e).slice(0, 100);
        }
        loadSettings(); refreshSessions();
      };
      row.appendChild(b);
    }
    box.appendChild(row);
  }
  const ul = $('activityLog');
  ul.innerHTML = '';
  const log = s.activityLog || [];
  if (!log.length) {
    ul.innerHTML = '<li class="empty">Aún sin actividad registrada.</li>';
  } else {
    for (const e of log.slice(0, 8)) {
      const li = document.createElement('li');
      li.className = 'hint';
      li.textContent = e.host + ' · ' +
        new Date(e.ts).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) +
        (e.count > 1 ? ' · ' + e.count + ' contactos' : '');
      ul.appendChild(li);
    }
  }
}
$('clearActivity').onclick = async () => {
  await chrome.storage.local.set({ activityLog: [] });
  $('status').textContent = '🛡️ Registro local de actividad borrado.';
  loadSettings();
};

function renderEpicAuth(s) {
  const connected = !!(s.epicAuth && (s.epicAuth.connected || s.epicAuth.accessToken || s.epicAuth.refreshToken));
  $('epicConnect').hidden = connected;
  $('epicDisconnect').hidden = !connected;
  const lib = (s.libraryStatus || {}).epic;
  const parts = [connected
    ? '✅ Epic conectado' + (s.epicAuth.displayName ? ' como ' + s.epicAuth.displayName : '') +
      ': la biblioteca se verifica de verdad antes de reclamar.'
    : '⚠️ Epic sin conectar: no se abrirá ningún checkout de Epic. Conecta Epic para verificar tu biblioteca.'];
  if (lib) parts.push(lib.message);
  if (s.allowUnverifiedClaim) parts.push('⚠️ Respaldo activado: se reclamará sin verificar biblioteca.');
  if (s.lastDiscard) parts.push('Último descarte: ' + s.lastDiscard.title + ' — ' + s.lastDiscard.reason);
  if (s.epicAuthStatus) parts.push(s.epicAuthStatus);
  $('epicAuthStatus').textContent = parts.join(' ');
}
$('epicConnect').onclick = async () => {
  // Permiso de los servicios OAuth/biblioteca de Epic, con este clic.
  if (!(await ensurePermission('epicOAuth'))) {
    $('status').textContent = 'Sin permiso para los servicios de Epic: conexión no iniciada.';
    return;
  }
  $('status').textContent = 'Abriendo la autorización oficial de Epic: autoriza en esa pestaña y la extensión leerá el código sola (sin contraseña).';
  const res = await chrome.runtime.sendMessage({ type: 'epicConnect' });
  if (!res || !res.ok) $('status').textContent = 'No se pudo abrir la autorización de Epic: ' + ((res && res.message) || 'inténtalo otra vez.');
};
$('epicDisconnect').onclick = async () => {
  await chrome.runtime.sendMessage({ type: 'epicDisconnect' });
  $('status').textContent = 'Epic desconectado: tokens borrados de este navegador.';
  loadSettings();
};

async function openLogin(storeKey, url, label) {
  // Permiso primero con este clic: sin él Chrome no deja leer las cookies
  // de sesión y el punto nunca se pondría verde.
  if (!(await ensurePermission(storeKey))) {
    $('status').textContent = 'Sin permiso para ' + label +
      ': acepta el permiso de Chrome para que la extensión pueda detectar tu sesión.';
    return;
  }
  chrome.tabs.create({ url });
  $('status').textContent = 'Inicia sesión en ' + label +
    ' en la página oficial que se abrió (la extensión nunca pide tu contraseña) y vuelve a este popup: el punto se pondrá verde solo.';
}
const SHORT_LABEL = { epic: 'Epic', steam: 'Steam', gog: 'GOG', indiegala: 'IndieGala', prime: 'Prime', fanatical: 'Fanatical', humble: 'Humble', ubisoft: 'Ubisoft', microsoft: 'Microsoft', alienware: 'Alienware', giveaways: 'Giveaways', discord: 'Discord', apps: 'Apps', ggdeals: 'GG.deals', fgf: 'FreeGameFindings' };
async function refreshSessions() {
  try {
    const s = await chrome.runtime.sendMessage({ type: 'sessions' });
    const notices = $('sessionNotices');
    notices.innerHTML = '';
    const stateOf = k => {
      const v = s[k];
      if (v && typeof v === 'object') return v.state;
      return v ? 'in' : 'out';
    };
    for (const k of STORE_KEYS) {
      const state = stateOf(k);
      if ($('dot-' + k)) {
        $('dot-' + k).className = 'dot ' + (state === 'in' ? 'on' : state === 'out' ? 'off' : 'neutral');
        $('dot-' + k).title = { in: '🟢 Sesión iniciada', out: '🔴 Sin sesión',
          nopermission: '⚪ Sin permiso', noaccount: '⚪ Sin cuenta',
          unknown: '⚪ Abre Discord para comprobar tu sesión' }[state] || state;
      }
    }
    const active = STORE_KEYS.filter(k => settings[k]);
    const chip = (label, dotCls) => {
      const c = document.createElement('span'); c.className = 'chip';
      const d = document.createElement('span'); d.className = 'dot ' + dotCls;
      c.append(d, document.createTextNode(label));
      return c;
    };
    // Con sesión: una sola línea de chips verdes.
    const inList = active.filter(k => stateOf(k) === 'in');
    if (s.epicOAuth && settings.epic) inList.push('epicOAuth');
    if (inList.length) {
      const line = document.createElement('div'); line.className = 'sessionLine';
      const t = document.createElement('span'); t.textContent = 'Con sesión:';
      line.appendChild(t);
      for (const k of inList) line.appendChild(chip(k === 'epicOAuth' ? 'Epic biblioteca' : SHORT_LABEL[k], 'on'));
      notices.appendChild(line);
    }
    // Sin cuenta: una línea neutra.
    const noAcc = active.filter(k => stateOf(k) === 'noaccount' && k !== 'apps');
    if (noAcc.length) {
      const line = document.createElement('div'); line.className = 'sessionLine';
      const t = document.createElement('span'); t.textContent = 'Sin cuenta:';
      line.appendChild(t);
      for (const k of noAcc) line.appendChild(chip(SHORT_LABEL[k], 'neutral'));
      notices.appendChild(line);
    }
    // Sin sesión / sin permiso: rejilla compacta 2 columnas con «Entrar».
    const need = active.filter(k => ['out', 'nopermission', 'unknown'].includes(stateOf(k)));
    const cells = [];
    for (const k of need) {
      const state = stateOf(k);
      cells.push({ key: k, label: SHORT_LABEL[k],
        dot: state === 'out' ? 'off' : 'neutral',
        title: STORE_LABEL[k] + ': ' + (state === 'out' ? 'sin sesión en este navegador'
          : state === 'nopermission' ? 'sin permiso para detectar tu sesión'
          : 'abre Discord para comprobar tu sesión'),
        btn: state === 'nopermission' ? 'Permiso + Entrar'
          : (k === 'discord' && state === 'unknown') ? 'Abrir Discord' : 'Entrar',
        onclick: () => openLogin(k, LOGIN_URL[k], STORE_LABEL[k]) });
    }
    if (settings.epic && !s.epicOAuth) {
      cells.push({ key: 'epicOAuth', label: 'Epic biblioteca', dot: 'off',
        title: 'Epic biblioteca (OAuth): sin conectar; no se abrirá ningún checkout de Epic',
        btn: 'Conectar', onclick: () => $('epicConnect').click() });
    }
    if (cells.length) {
      const grid = document.createElement('div'); grid.className = 'sessionGrid';
      for (const c of cells) {
        const cell = document.createElement('div'); cell.className = 'sessionCell'; cell.title = c.title;
        const d = document.createElement('span'); d.className = 'dot ' + c.dot;
        const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = c.label;
        const b = document.createElement('button'); b.className = 'loginBtn'; b.textContent = c.btn;
        b.onclick = c.onclick;
        cell.append(d, nm, b);
        grid.appendChild(cell);
      }
      notices.appendChild(grid);
    }
    // Apps: logins oficiales como chips pequeños.
    if (settings.apps) {
      const wrap = document.createElement('div'); wrap.className = 'appLogins';
      const t = document.createElement('span'); t.className = 'hint'; t.textContent = 'Apps:';
      wrap.appendChild(t);
      for (const [appLabel, appUrl] of APP_LOGINS) {
        const b = document.createElement('button');
        b.className = 'loginBtn'; b.textContent = appLabel;
        b.title = 'Iniciar sesión en ' + appLabel;
        b.onclick = () => openLogin('apps', appUrl, appLabel);
        wrap.appendChild(b);
      }
      notices.appendChild(wrap);
    }
    if (!active.length) {
      const p = document.createElement('p'); p.className = 'hint';
      p.textContent = 'Sin fuentes activadas: actívalas en «Fuentes».';
      notices.appendChild(p);
    }
    $('primeWarn').hidden = !(settings.prime && stateOf('prime') === 'in' && s.primeHasPrime === false);
  } catch (_) { /* service worker despertando */ }
}

// Pestañas principales Ajustes / Juegos gratis
document.querySelectorAll('#mainTabs button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('#mainTabs button').forEach(x => x.classList.toggle('active', x === b));
    $('view-settings').hidden = b.dataset.view !== 'settings';
    $('view-games').hidden = b.dataset.view !== 'games';
  };
});
// Filtros por tienda dentro de Juegos gratis: al abrir una pestaña se
// busca en esa fuente (sin depender del interruptor de activación).
document.querySelectorAll('#tabs button').forEach(b => {
  b.onclick = () => {
    currentTab = b.dataset.tab;
    document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('active', x === b));
    renderGames();
    ensureStoreListed(currentTab);
  };
});

// Interruptores de tienda: al activar GOG/IndieGala/Prime se pide su permiso.
for (const k of STORE_KEYS) {
  $(k).addEventListener('change', async e => {
    if (e.target.checked && !(await ensurePermission(k))) {
      e.target.checked = false;
      $('status').textContent = 'Sin permiso para ' + STORE_LABEL[k] + ': tienda no activada.';
      return;
    }
    await chrome.storage.local.set({ [k]: e.target.checked });
    settings[k] = e.target.checked;
    refreshSessions();
  });
}
for (const k of ['autoClaim', 'listOnly', 'autoClick', 'closeTabAfterClaim', 'allowUnverifiedClaim']) {
  $(k).addEventListener('change', async e => {
    await chrome.storage.local.set({ [k]: e.target.checked });
  });
}
$('showOwned').addEventListener('change', async e => {
  settings.showOwned = e.target.checked;
  await chrome.storage.local.set({ showOwned: e.target.checked });
  renderGames();
});
$('grantPerms').onclick = async () => {
  const stores = ($('grantPerms').dataset.stores || '').split(',').filter(Boolean);
  // UNA sola petición combinada con el clic (Chrome exige gesto del
  // usuario; peticiones encadenadas tras await pueden perderlo).
  const origins = [...new Set(stores.flatMap(k => PERMISSIONS[k] || []))];
  if (origins.length) {
    try {
      const granted = await chrome.permissions.request({ origins });
      $('status').textContent = granted
        ? '✅ Permisos concedidos: ' + stores.map(k => STORE_LABEL[k]).join(', ') + '.'
        : 'Sin permisos: acepta el permiso de Chrome para detectar tu sesión y reclamar.';
    } catch (e) {
      $('status').textContent = '⚠️ Chrome rechazó los permisos (' + String(e && e.message || e).slice(0, 100) +
        '). Recarga la extensión en chrome://extensions (↻) y vuelve a intentarlo.';
    }
  }
  await loadSettings(); refreshSessions();
};
$('interval').addEventListener('change', async e => {
  await chrome.storage.local.set({ intervalHours: Number(e.target.value) });
  chrome.runtime.sendMessage({ type: 'schedule' });
});
$('reviewTime').addEventListener('change', async e => {
  await chrome.storage.local.set({ reviewTime: e.target.value });
  chrome.runtime.sendMessage({ type: 'schedule' });
});
$('steamMinRating').addEventListener('change', async e => {
  await chrome.storage.local.set({ steamMinRating: Number(e.target.value) });
});
$('legacyEmail').addEventListener('change', async e => {
  await chrome.storage.local.set({ legacyEmail: e.target.value.trim() });
});

// «🔎 Buscar ahora»: búsqueda inmediata en todas las fuentes activadas.
// checkAll respeta Auto-reclamar / Solo listar y el verificador de
// biblioteca; el candado del background evita búsquedas simultáneas.
let searching = false;
function setSearchUi(progress) {
  const label = progress && progress.active
    ? '🔎 Buscando…' + (progress.current ? ' ' + progress.current : '') +
      ' (' + (progress.done || 0) + '/' + (progress.total || 0) + ')'
    : '🔎 Buscar ahora';
  for (const id of ['searchNow', 'searchNowGames']) {
    $(id).disabled = searching || !!(progress && progress.active);
    $(id).textContent = label;
  }
  $('claimNow').disabled = searching || !!(progress && progress.active);
  if (progress && progress.active) {
    $('status').textContent = label + ' — revisando fuentes activadas…';
    $('searchStatus').textContent = label;
  }
}
async function pollSearchProgress() {
  while (searching) {
    try {
      const { searchProgress } = await chrome.storage.local.get({ searchProgress: null });
      if (searchProgress) setSearchUi(searchProgress);
    } catch (_) {}
    await new Promise(r => setTimeout(r, 500));
  }
}
function searchSummaryText(res) {
  const sum = (res && res.summary) || {};
  if (sum.busy) return sum.message || '⏳ Ya hay una búsqueda en curso.';
  const skipped = (sum.skipped || []).map(x =>
    x.label + ' (' + ({ permiso: 'sin permiso', sesion: 'sin sesión', error: 'error' }[x.reason] || x.reason) + ')');
  return '🔎 ' + (sum.sourcesChecked || 0) + '/' + (sum.sourcesTotal || 0) + ' fuentes revisadas · ' +
    (sum.newFound || 0) + ' nuevos · ' + ((res.games || []).length) + ' gratis ahora' +
    (sum.claimed ? ' · ' + sum.claimed + ' reclamados auto' : '') +
    (sum.manual ? ' · ' + sum.manual + ' abiertos para clic' : '') +
    (sum.listed ? ' · ' + sum.listed + ' promos manuales listadas' : '') +
    (sum.nitroFound != null ? ' · ' + sum.nitroFound + ' promos Nitro' : '') +
    (skipped.length ? ' · saltadas: ' + skipped.join(', ') : '');
}
async function searchNow() {
  if (searching) { $('status').textContent = '⏳ Ya hay una búsqueda en curso: espera a que termine.'; return; }
  // Buscar en TODAS las páginas/fuentes: una sola petición combinada de
  // los permisos opcionales que falten, con este clic. Si el usuario la
  // rechaza, se busca igual en lo permitido y el resto se salta con aviso.
  try {
    const origins = [...new Set(STORE_KEYS.flatMap(k => PERMISSIONS[k] || []))];
    const has = await chrome.permissions.contains({ origins });
    if (!has) await chrome.permissions.request({ origins });
  } catch (_) { /* se busca con lo ya concedido */ }
  storeListAttempted.clear();
  searching = true;
  setSearchUi({ active: true, current: '', done: 0, total: 0 });
  const poll = pollSearchProgress();
  try {
    const res = await chrome.runtime.sendMessage({ type: 'check', claim: true });
    if (!res) throw new Error('sin respuesta de la extensión; recárgala en chrome://extensions (↻)');
    if (res.error) throw new Error(res.error);
    $('status').textContent = searchSummaryText(res);
    $('searchStatus').textContent = searchSummaryText(res);
  } catch (e) {
    $('status').textContent = '⚠️ Búsqueda interrumpida: ' + String(e && e.message || e).slice(0, 140);
    $('searchStatus').textContent = $('status').textContent;
  } finally {
    searching = false;
    await poll.catch(() => {});
    setSearchUi(null);
  }
  await loadSettings(); refreshSessions();
  // loadSettings puede pisar el resumen con avisos de sesión: restaurarlo
  // si la búsqueda dejó uno guardado.
  try {
    const { lastSearchSummary } = await chrome.storage.local.get({ lastSearchSummary: null });
    if (lastSearchSummary && lastSearchSummary.finishedAt &&
        Date.now() - lastSearchSummary.finishedAt < 60000) {
      const txt = searchSummaryText({ summary: lastSearchSummary, games: cache.games });
      $('searchStatus').textContent = txt;
      if (!$('status').textContent.startsWith('🔑')) $('status').textContent = txt;
    }
  } catch (_) {}
}
$('searchNow').onclick = searchNow;
$('searchNowGames').onclick = searchNow;
$('claimNow').onclick = searchNow;

$('wheel').onclick = async () => {
  if (!(await ensurePermission('indiegala'))) {
    $('status').textContent = 'Sin permiso para IndieGala: rueda no girada.';
    return;
  }
  $('status').textContent = 'Girando la rueda de IndieGala…';
  const res = await chrome.runtime.sendMessage({ type: 'spinWheel' });
  $('status').textContent = res.ok
    ? '🎡 Rueda girada automáticamente.'
    : res.sessionExpired
      ? '🔑 ' + (res.message || 'IndieGala: sesión no iniciada o expirada.')
      : '🎡 Se abrió la página de giveaways de IndieGala: gira la rueda ahí con un clic.';
};

$('saveCode').onclick = async () => {
  const code = $('codeValue').value.trim();
  if (!code) { $('status').textContent = 'Pega un código primero.'; return; }
  await chrome.runtime.sendMessage({
    type: 'saveCode', title: $('codeTitle').value.trim() || 'Código Prime',
    code, store: $('codeStore').value
  });
  $('codeTitle').value = ''; $('codeValue').value = '';
  $('status').textContent = '🔑 Código guardado.';
  loadSettings();
};

loadSettings().then(async () => {
  refreshSessions();
  try {
    const { searchProgress } = await chrome.storage.local.get({ searchProgress: null });
    if (searchProgress && searchProgress.active &&
        Date.now() - (searchProgress.startedAt || 0) < 10 * 60 * 1000) {
      searching = true;
      setSearchUi(searchProgress);
      while (searching) {
        await new Promise(r => setTimeout(r, 700));
        const cur = await chrome.storage.local.get({ searchProgress: null });
        if (!cur.searchProgress || !cur.searchProgress.active) searching = false;
        else setSearchUi(cur.searchProgress);
      }
      setSearchUi(null);
      await loadSettings(); refreshSessions();
    }
  } catch (_) { searching = false; setSearchUi(null); }
});
// Al volver del login (foco/visibilidad), re-chequear sesiones sin reabrir.
window.addEventListener('focus', refreshSessions);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshSessions();
});
