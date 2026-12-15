// JJ Juegos Gratis - JJSoftware. Implementación original.
// Lista juegos gratis usando APIs públicas y reclama AUTOMÁTICAMENTE con la
// sesión ya iniciada en el navegador (cookies). Nunca pide contraseñas.
// Solo abre pestaña para un clic manual cuando la tienda exige captcha o
// verificación humana (técnicamente imposible de automatizar sin violarla).

const JJ = (() => {
  const DEFAULTS = {
    // Al instalar solo Epic+Steam vienen activos (permisos incluidos);
    // GOG/IndieGala/Prime se activan en el popup y ahí Chrome pide el
    // permiso opcional de esa tienda. Quien actualiza conserva su ajuste.
    epic: true, steam: true, gog: false, indiegala: false, prime: false,
    // Fuentes nuevas v1.4.0: desactivadas hasta que el usuario las active
    // y conceda su permiso opcional.
    fanatical: false, humble: false, ubisoft: false,
    microsoft: false, alienware: false, giveaways: false, discord: false, apps: false, ggdeals: false, fgf: false,
    legacyEmail: '', // solo para canjes de Legacy Games; se guarda local
    autoClaim: true, listOnly: false, steamMinRating: 0,
    showOwned: false, // mostrar ya reclamados en la lista (descartados por defecto)
    allowUnverifiedClaim: false, // respaldo: reclamar aunque no se pueda
    // verificar la biblioteca de la tienda (apagado: sin verificar, no se
    // abre ninguna pestaña de reclamo de esa tienda)
    libraryStatus: {}, // tienda -> {ok,total,message,ts} estado del verificador
    autoClick: true, // clic automático en pestañas abiertas por la extensión
    closeTabAfterClaim: true, // cerrar esa pestaña tras reclamar con éxito
    pendingClaims: {}, // tabId -> {store, gameId, title, ts, clicked}
    claimQueue: [], // reclamos manuales en cola: 1 pestaña activa por tienda
    claimResults: {}, // gameId -> motivo exacto del último intento (sin fallos silenciosos)
    lastAutoClick: '',
    intervalHours: 6, reviewTime: 'any', notify: true,
    claimedCount: 0, claimedIds: [], // ids exactos (compatibilidad)
    claimedKeys: [], // memoria permanente multi-clave: offer id, namespace,
    // slug, título normalizado, appid... (Epic no deja verificar biblioteca
    // sin OAuth, así que esta memoria es el descarte principal ahí)
    attemptedClaims: {}, // gameId -> {keys,url,ts,status,reason}: checkout
    // abierto para reclamar; no se reabre mientras está en proceso ni si ya
    // hay una pestaña de ese juego abierta
    lastCheck: null, lastGames: [],
    searchProgress: null, // {active,current,done,total,startedAt} búsqueda inmediata
    lastSearchSummary: null, // resumen de la última revisión (fuentes, nuevos, saltadas)
    primeCodes: [], // {title, code, store, url, date}
    epicAuth: null, // OAuth Epic {accessToken,refreshToken,accountId,displayName,expiresAt,refreshExpiresAt}
    epicAuthStatus: '', // aviso para el popup (reconecta, error de red...)
    epicAuthPending: null, // {tabId, ts} pestaña de autorización marcada
    storeStatus: {}, // mensajes por tienda (sesión expirada, errores) para el popup
    schemaVersion: 0, // migración v1.4.2: limpia colas/intentos heredados
    noRetryGames: {}, // gameId -> {game,keys,reason,ts}: error de tienda /
    // probable ya poseído; NUNCA se reabre solo (Deshacer en el popup)
    lastDiscard: null, // {store,title,reason,ts} último descarte (diagnóstico)
    lastStoreCheck: {}, // tienda -> {ts,count,error} última búsqueda por pestaña
    epicAuthEnc: null, // token Epic CIFRADO AES-GCM {iv,data}; en claro nunca
    discordSessionKnown: null, // último estado Discord comprobado {in,ts}: solo booleano, nunca el token
    activityLog: [] // registro local: dominios contactados y cuándo (sin datos sensibles)
  };

  async function getSettings() {
    const s = await chrome.storage.local.get(DEFAULTS);
    return { ...DEFAULTS, ...s };
  }
  async function saveSettings(patch) { await chrome.storage.local.set(patch); }

  // ---------- Memoria permanente multi-clave (descarte) ----------
  // Un juego se reconoce por CUALQUIERA de sus claves: si Epic cambia el
  // offer id de una promoción, el slug/título siguen descartándolo, y si
  // cambia el título, el offer id/namespace lo siguen descartando.
  function normalizeTitle(t) {
    return String(t || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }
  function normalizeSlug(v) {
    return String(v || '').toLowerCase().trim()
      .replace(/^https?:\/\/[^/]+/i, '')
      .replace(/^\/+|\/+$/g, '')
      .replace(/\/home$/i, '');
  }
  // Título base sin edición: «Skull and Bones Deluxe Edition» y la edición
  // base comparten clave, así una edición en biblioteca descarta la otra.
  function baseTitle(t) {
    let x = ' ' + normalizeTitle(t) + ' ';
    x = x.replace(/\b(game of the year|collector'?s|directors? cut|complete|definitive|ultimate|deluxe|premium|standard|gold|goty|remastered|anniversary|edition|bundle|pack)\b/g, ' ');
    return x.replace(/\s+/g, ' ').trim();
  }
  function baseSlug(v) {
    return normalizeSlug(v)
      .replace(/-(deluxe|ultimate|gold|complete|definitive|premium|standard|goty|remastered|anniversary)(-(edition|bundle|pack))?$/i, '')
      .replace(/-(edition|bundle|pack)$/i, '');
  }
  function gameKeys(g) {
    if (!g) return [];
    const keys = new Set();
    const store = g.store || String(g.id || '').split(':')[0] || 'juego';
    const add = (kind, v) => { if (v != null && String(v).trim()) keys.add(store + ':' + kind + ':' + String(v).trim().toLowerCase()); };
    if (g.id) { keys.add(String(g.id)); add('id', String(g.id).split(':').slice(1).join(':')); }
    add('offer', g.offerId);
    add('ns', g.namespace);
    add('slug', normalizeSlug(g.slug));
    // Slug derivado de la URL de producto (Epic/GOG/IndieGala) si no vino.
    if (!g.slug && g.url) {
      const m = String(g.url).match(/\/(?:p|game|en\/game)\/([^/?#]+)/i);
      if (m) add('slug', normalizeSlug(m[1]));
    }
    add('appid', g.appid); add('subid', g.subid); add('gogid', g.gogId);
    for (const cid of (g.catalogItemIds || [])) add('catalog', cid);
    const t = normalizeTitle(g.title);
    if (t) keys.add(store + ':title:' + t);
    const bt = baseTitle(g.title);
    if (bt) keys.add(store + ':basetitle:' + bt);
    if (g.slug) add('baseslug', baseSlug(g.slug));
    for (const k of (g.keys || [])) if (k) keys.add(String(k));
    return [...keys];
  }
  function keysIntersect(a, b) {
    const set = new Set(b || []);
    return (a || []).some(k => set.has(k));
  }
  function noRetryEntry(g, st) {
    if (!g || !st) return null;
    const keys = gameKeys(g);
    for (const e of Object.values(st.noRetryGames || {})) {
      if (e.gameId === g.id || keysIntersect(keys, e.keys || [])) return e;
    }
    return null;
  }
  function isNoRetryGame(g, st) { return !!noRetryEntry(g, st); }
  function isClaimedGame(g, st) {
    if (!g || !st) return false;
    if (g.id && (st.claimedIds || []).includes(g.id)) return true;
    if (isNoRetryGame(g, st)) return true;
    const keys = gameKeys(g);
    if (keysIntersect(keys, st.claimedKeys || [])) return true;
    // Memoria antigua sin clave base: derivarla de los títulos guardados
    // para que una edición reclamada descarte las demás ediciones.
    const bt = baseTitle(g.title);
    if (bt) {
      const store = g.store || String(g.id || '').split(':')[0];
      for (const k of st.claimedKeys || []) {
        const m = String(k).match(/^([^:]+):title:(.+)$/);
        if (m && m[1] === store && baseTitle(m[2]) === bt) return true;
      }
    }
    return false;
  }
  function isAttemptedGame(g, st) { return !!attemptedEntry(g, st); }
  function rememberGameIn(st, g) {
    if (!g) return st;
    st.claimedIds = st.claimedIds || [];
    st.claimedKeys = st.claimedKeys || [];
    if (g.id && !st.claimedIds.includes(g.id)) st.claimedIds.push(g.id);
    for (const k of gameKeys(g)) if (!st.claimedKeys.includes(k)) st.claimedKeys.push(k);
    return st;
  }
  function attemptedEntry(g, st) {
    if (!g || !st) return null;
    const keys = gameKeys(g);
    for (const e of Object.values(st.attemptedClaims || {})) {
      if (e.gameId === g.id || keysIntersect(keys, e.keys || [])) return e;
    }
    return null;
  }
  // En proceso = checkout en cola o pestaña de reclamo activa de la extensión.
  function isInProcess(g, st) {
    if (!g || !st) return false;
    const keys = gameKeys(g);
    const match = x => x && (x.gameId === g.id || keysIntersect(keys, x.keys || gameKeys(x.game || {})));
    return (st.claimQueue || []).some(match) ||
      Object.values(st.pendingClaims || {}).some(match);
  }
  async function updateBadge(games) {
    if (!chrome.action) return;
    const pending = (games || []).filter(g => !g.owned).length;
    try {
      await chrome.action.setBadgeText({ text: pending ? String(pending) : '' });
      await chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
    } catch (_) {}
  }
  // Marca un juego como ya en biblioteca para siempre (reclamo confirmado,
  // detección en página o botón «Ya lo tengo» del popup).
  async function markOwned(game, reason) {
    const st = await getSettings();
    rememberGameIn(st, game);
    const keys = gameKeys(game);
    for (const [id, e] of Object.entries(st.attemptedClaims || {})) {
      if (e.gameId === game.id || keysIntersect(keys, e.keys || [])) delete st.attemptedClaims[id];
    }
    for (const g of st.lastGames || []) {
      if (g.id === game.id || keysIntersect(gameKeys(g), keys)) g.owned = true;
    }
    const claimResults = { ...(st.claimResults || {}) };
    const finalReason = reason || ('✅ ' + game.title + ': en la biblioteca, descartado; no se volverá a abrir ni reclamar.');
    if (game.id) claimResults[game.id] = finalReason;
    const noRetryGames = { ...(st.noRetryGames || {}) };
    for (const [id, e] of Object.entries(noRetryGames)) {
      if (e.gameId === game.id || keysIntersect(keys, e.keys || [])) delete noRetryGames[id];
    }
    await saveSettings({
      claimedIds: st.claimedIds, claimedKeys: st.claimedKeys,
      attemptedClaims: st.attemptedClaims, lastGames: st.lastGames, claimResults,
      noRetryGames,
      lastDiscard: { store: game.store, title: game.title, reason: finalReason, ts: Date.now() }
    });
    await updateBadge(st.lastGames);
    return { ok: true, alreadyOwned: true };
  }
  // Deshace el descarte (botón «Deshacer descarte»): vuelve a poder reclamarse.
  async function unmarkOwned(game) {
    const st = await getSettings();
    const keys = new Set(gameKeys(game));
    st.claimedIds = (st.claimedIds || []).filter(id => id !== game.id);
    st.claimedKeys = (st.claimedKeys || []).filter(k => !keys.has(k));
    for (const [id, e] of Object.entries(st.attemptedClaims || {})) {
      if (e.gameId === game.id || keysIntersect([...keys], e.keys || [])) delete st.attemptedClaims[id];
    }
    for (const g of st.lastGames || []) {
      if (g.id === game.id || keysIntersect(gameKeys(g), [...keys])) g.owned = false;
    }
    const claimResults = { ...(st.claimResults || {}) };
    if (game.id) delete claimResults[game.id];
    const noRetryGames = { ...(st.noRetryGames || {}) };
    for (const [id, e] of Object.entries(noRetryGames)) {
      if (e.gameId === game.id || keysIntersect([...keys], e.keys || [])) delete noRetryGames[id];
    }
    await saveSettings({
      claimedIds: st.claimedIds, claimedKeys: st.claimedKeys,
      attemptedClaims: st.attemptedClaims, lastGames: st.lastGames, claimResults,
      noRetryGames
    });
    await updateBadge(st.lastGames);
    return { ok: true };
  }
  // «No reintentar» permanente: la tienda devolvió error al reclamar
  // (probable ya poseído) o el intento viene de una versión anterior.
  // Queda en «Mostrar ya reclamados» con motivo y Deshacer; ninguna
  // revisión automática lo vuelve a abrir.
  async function markNoRetry(game, reason) {
    if (!game || !game.id) return { ok: false };
    const st = await getSettings();
    const keys = gameKeys(game);
    const finalReason = reason || ('⛔ ' + game.title + ': la tienda devolvió un error al reclamar (probable ya en tu biblioteca); no se volverá a abrir solo. Deshaz el descarte en «Mostrar ya reclamados» si quieres reintentarlo.');
    const noRetryGames = { ...(st.noRetryGames || {}) };
    noRetryGames[game.id] = { gameId: game.id, store: game.store, title: game.title,
      game, keys, reason: finalReason, ts: Date.now() };
    const attemptedClaims = { ...(st.attemptedClaims || {}) };
    for (const [id, e] of Object.entries(attemptedClaims)) {
      if (e.gameId === game.id || keysIntersect(keys, e.keys || [])) delete attemptedClaims[id];
    }
    const claimQueue = (st.claimQueue || []).filter(x =>
      !(x.gameId === game.id || keysIntersect(keys, x.keys || gameKeys(x.game || {}))));
    for (const g of st.lastGames || []) {
      if (g.id === game.id || keysIntersect(gameKeys(g), keys)) g.owned = true;
    }
    const claimResults = { ...(st.claimResults || {}), [game.id]: finalReason };
    await saveSettings({ noRetryGames, attemptedClaims, claimQueue,
      lastGames: st.lastGames, claimResults, lastAutoClick: finalReason,
      lastDiscard: { store: game.store, title: game.title, reason: finalReason, ts: Date.now() } });
    await updateBadge(st.lastGames);
    return { ok: true, noRetry: true, alreadyOwned: true, discarded: true };
  }
  // Migración v1.4.2 (una sola vez, al actualizar/recargar): se limpia la
  // cola y las pestañas marcadas heredadas para que ningún reclamo viejo
  // se ejecute, y los intentos anteriores pasan a «no reintentar» (si ya
  // se abrió su checkout, no se reabre solo; Deshacer lo libera).
  async function cleanupLegacyClaims() {
    const st = await getSettings();
    if ((st.schemaVersion || 0) >= 2) return false;
    const noRetryGames = { ...(st.noRetryGames || {}) };
    let lastDiscard = st.lastDiscard || null;
    for (const e of Object.values(st.attemptedClaims || {})) {
      if (!e.gameId || noRetryGames[e.gameId]) continue;
      const game = e.game || { id: e.gameId, store: e.store, title: e.title, keys: e.keys || [] };
      if (isClaimedGame(game, { ...st, noRetryGames })) continue;
      const reason = '⛔ ' + (e.title || 'Juego') + ': ya se intentó reclamar antes de actualizar (probable ya en tu biblioteca); no se volverá a abrir solo. Deshaz el descarte en «Mostrar ya reclamados» si quieres reintentarlo.';
      noRetryGames[e.gameId] = { gameId: e.gameId, store: e.store, title: e.title,
        game, keys: e.keys || gameKeys(game), reason, ts: Date.now() };
      lastDiscard = { store: e.store, title: e.title, reason, ts: Date.now() };
    }
    const claimResults = { ...(st.claimResults || {}) };
    for (const e of Object.values(noRetryGames)) claimResults[e.gameId] = e.reason;
    const lastGames = (st.lastGames || []).map(g =>
      isClaimedGame(g, { ...st, noRetryGames }) ? { ...g, owned: true } : g);
    await saveSettings({ schemaVersion: 2, claimQueue: [], pendingClaims: {},
      attemptedClaims: {}, searchProgress: null, noRetryGames, claimResults,
      lastGames, lastDiscard });
    return true;
  }
  async function registerAttempt(game, url, status, reason) {
    if (!game || !game.id) return;
    const st = await getSettings();
    st.attemptedClaims = st.attemptedClaims || {};
    st.attemptedClaims[game.id] = {
      gameId: game.id, store: game.store, title: game.title,
      keys: gameKeys(game), url: url || game.url || '',
      ts: Date.now(), status: status || 'abierto', reason: reason || ''
    };
    await saveSettings({ attemptedClaims: st.attemptedClaims });
  }
  async function markAttemptFailed(gameOrPending, reason) {
    const game = (gameOrPending && gameOrPending.game) || gameOrPending;
    if (!game) return;
    const g = game.id ? game : { id: gameOrPending.gameId, store: gameOrPending.store, title: gameOrPending.title, keys: gameOrPending.keys };
    if (!g.id) return;
    // Si ya quedó en memoria como reclamado, un fallo tardío no lo resucita.
    const st = await getSettings();
    if (isClaimedGame(g, st)) return;
    await registerAttempt(g, gameOrPending.url, 'fallo', reason || '');
  }
  async function clearAttempt(game) {
    if (!game) return;
    const st = await getSettings();
    const keys = gameKeys(game);
    let changed = false;
    for (const [id, e] of Object.entries(st.attemptedClaims || {})) {
      if (e.gameId === game.id || keysIntersect(keys, e.keys || [])) { delete st.attemptedClaims[id]; changed = true; }
    }
    if (changed) await saveSettings({ attemptedClaims: st.attemptedClaims });
  }
  // Clave de pestaña para no abrir duplicados del mismo checkout/juego.
  function claimUrlKey(url, game) {
    try {
      const u = new URL(url);
      const offers = u.searchParams.get('offers');
      if (offers) return 'purchase:' + offers.toLowerCase();
      const path = u.pathname.replace(/\/+$/, '').toLowerCase();
      if (!path || path === '/home') return null; // páginas genéricas (Prime) no cuentan
      return u.origin.toLowerCase() + path;
    } catch (_) { return null; }
  }
  async function findDuplicateTab(url, game) {
    if (!chrome.tabs || !chrome.tabs.query) return null;
    const key = claimUrlKey(url, game);
    if (!key) return null;
    try {
      const tabs = await chrome.tabs.query({});
      for (const t of tabs || []) {
        if (!t.url) continue;
        if (claimUrlKey(t.url, game) === key) return t;
        // Epic: misma oferta aunque cambie el resto de la URL de compra.
        if (game && game.store === 'epic' && game.offerId &&
            /store\.epicgames\.com\/purchase/i.test(t.url) &&
            t.url.toLowerCase().includes(String(game.offerId).toLowerCase())) return t;
      }
    } catch (_) {}
    return null;
  }

  // Orígenes opcionales por tienda (optional_host_permissions). Epic y
  // Steam van en host_permissions desde la instalación.
  const PERMISSIONS = {
    gog: ['https://gog.com/*', 'https://*.gog.com/*'],
    indiegala: ['https://indiegala.com/*', 'https://*.indiegala.com/*'],
    prime: ['https://gaming.amazon.com/*', 'https://luna.amazon.com/*',
            'https://www.amazon.com/*'],
    // login.microsoftonline.com/account.live.com: account.microsoft.com
    // redirige ahí sin sesión; sin ese host permission Chrome bloquea el
    // fetch por CORS y lo registra en Errores (v1.4.6).
    microsoft: ['https://redeem.microsoft.com/*', 'https://account.microsoft.com/*',
                'https://www.microsoft.com/*', 'https://www.xbox.com/*', 'https://rewards.microsoft.com/*',
                'https://login.live.com/*', 'https://account.live.com/*',
                'https://login.microsoftonline.com/*', 'https://account.xbox.com/*',
                'https://www.gamerpower.com/*'],
    legacy: ['https://www.legacygames.com/*', 'https://legacygames.com/*'],
    // Fuentes v1.4.0: el listado sale del feed público de GamerPower
    // (atribución en README/popup) clasificado por tienda; cada tienda
    // pide además su dominio para sesión/reclamo. Solo al activarla.
    fanatical: ['https://fanatical.com/*', 'https://*.fanatical.com/*', 'https://www.gamerpower.com/*'],
    humble: ['https://humblebundle.com/*', 'https://www.humblebundle.com/*',
             'https://auth.humblebundle.com/*', 'https://*.humblebundle.com/*',
             'https://www.gamerpower.com/*'],
    ubisoft: ['https://www.ubisoft.com/*', 'https://*.ubisoft.com/*', 'https://www.gamerpower.com/*'],
    alienware: ['https://www.alienwarearena.com/*', 'https://*.alienwarearena.com/*', 'https://www.gamerpower.com/*'],
    giveaways: ['https://www.gamerpower.com/*'],
    discord: ['https://discord.com/*', 'https://*.discord.com/*', 'https://support.discord.com/*',
              'https://rewards.microsoft.com/*', 'https://www.gamerpower.com/*'],
    apps: ['https://www.spotify.com/*', 'https://www.youtube.com/*', 'https://www.crunchyroll.com/*',
           'https://www.xbox.com/*', 'https://www.microsoft.com/*', 'https://rewards.microsoft.com/*',
           'https://rewards.bing.com/*', 'https://proton.me/*', 'https://vpn.proton.com/*',
           'https://www.netflix.com/*', 'https://discord.com/*', 'https://store.epicgames.com/*',
           'https://accounts.spotify.com/*', 'https://accounts.google.com/*', 'https://account.proton.me/*',
           'https://www.gamerpower.com/*'],
    ggdeals: ['https://gg.deals/*'],
    fgf: ['https://bsky.app/*', 'https://public.api.bsky.app/*'],
    // OAuth Epic: token/entitlements en *.ol.epicgames.com y biblioteca en
    // library-service. Opcionales: se piden con el clic de «Conectar Epic».
    epicOAuth: ['https://*.ol.epicgames.com/*', 'https://library-service.live.use1a.on.epicgames.com/*']
  };
  async function hasPermission(store) {
    const origins = PERMISSIONS[store];
    if (!origins) return true; // Epic/Steam: permiso incluido
    try { return await chrome.permissions.contains({ origins }); }
    catch (_) { return false; }
  }

  // ---------- Seguridad ----------
  // Cero contraseñas: la extensión nunca pide, lee ni guarda contraseñas;
  // el login es siempre en la página oficial de cada tienda. De las
  // cookies solo se lee la EXISTENCIA (nombre) para el punto verde; su
  // valor nunca se guarda, se muestra ni se envía fuera. Única excepción:
  // el sessionid de Steam se envía solo a store.steampowered.com como
  // token CSRF del reclamo oficial, sin guardarlo ni registrarlo.
  // Red cerrada: todo fetch va a dominios del manifest (safeFetch exige
  // el permiso de la tienda antes de intentarlo); sin código remoto,
  // sin eval, CSP estricta en el manifest.
  const SAFE_DOMAINS = ['epicgames.com', 'steampowered.com', 'steamstatic.com',
    'gog.com', 'indiegala.com', 'indiegalacdn.com', 'amazon.com',
    'fanatical.com', 'humblebundle.com', 'ubisoft.com',
    'microsoft.com', 'microsoftonline.com', 'xbox.com', 'live.com', 'alienwarearena.com',
    'gamerpower.com', 'discord.com', 'gg.deals', 'bsky.app',
    'spotify.com', 'youtube.com', 'google.com', 'crunchyroll.com',
    'proton.me', 'protonvpn.com', 'netflix.com', 'legacygames.com',
    'amd.com', 'opera.com', 'unidays.com', 'activision.com', 'callofduty.com'];
  // Anti-phishing: un enlace de feed solo es «seguro» si es https y su
  // dominio es oficial/conocido. Si imita una tienda desde un dominio
  // raro, se marca ⚠️ y nunca se abre automático.
  function isSafeUrl(url) {
    try {
      const u = new URL(String(url || ''));
      if (u.protocol !== 'https:') return false;
      const h = u.hostname.toLowerCase();
      return SAFE_DOMAINS.some(d => h === d || h.endsWith('.' + d));
    } catch (_) { return false; }
  }
  function markSuspicious(g) {
    if (g && g.url && !isSafeUrl(g.url)) {
      g.suspicious = true;
      g.manualOnly = true;
      g.requires = '⚠️ Enlace a un dominio no oficial (' +
        (() => { try { return new URL(g.url).hostname; } catch (_) { return '?'; } })() +
        '): no inicies sesión ahí. Busca la promo en la página oficial de la tienda. ' +
        (g.requires || '');
    }
    return g;
  }
  // Registro local de actividad: qué dominios se contactaron y cuándo.
  // Solo hostname + hora + conteo; nunca URLs completas ni datos.
  let activityPending = {};
  let activityTimer = null;
  function logActivity(url) {
    try {
      const host = new URL(String(url)).hostname;
      const e = activityPending[host] || { host, ts: Date.now(), count: 0 };
      e.ts = Date.now(); e.count++;
      activityPending[host] = e;
      if (!activityTimer) {
        activityTimer = setTimeout(async () => {
          activityTimer = null;
          const pending = activityPending; activityPending = {};
          try {
            const st = await getSettings();
            const log = [...(st.activityLog || [])];
            for (const p of Object.values(pending)) {
              const prev = log.find(x => x.host === p.host &&
                Date.now() - x.ts < 60 * 60 * 1000);
              if (prev) { prev.ts = p.ts; prev.count = (prev.count || 1) + p.count; }
              else log.unshift(p);
            }
            await saveSettings({ activityLog: log.slice(0, 60) });
          } catch (_) {}
        }, 2000);
      }
    } catch (_) {}
  }
  // Token Epic cifrado en reposo: AES-GCM con clave generada en el
  // dispositivo, NO exportable, guardada en IndexedDB (nunca sale del
  // navegador). En chrome.storage.local solo va el texto cifrado y
  // metadatos sin token (nombre visible, vencimiento). Un volcado simple
  // de storage no expone los tokens en claro.
  function idbKeyStore(mode, fn) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('jj-seguridad', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('keys');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const tx = req.result.transaction('keys', mode);
        const store = tx.objectStore('keys');
        const r = fn(store);
        tx.oncomplete = () => resolve(r && r.result);
        tx.onerror = () => reject(tx.error);
      };
    });
  }
  async function epicCryptoKey(create) {
    let key = null;
    try { key = await idbKeyStore('readonly', s => s.get('epic-aes')); } catch (_) {}
    if (!key && create) {
      key = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await idbKeyStore('readwrite', s => s.put(key, 'epic-aes'));
    }
    return key || null;
  }
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function saveEpicAuth(auth) {
    const key = await epicCryptoKey(true);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key,
      new TextEncoder().encode(JSON.stringify(auth)));
    await saveSettings({
      epicAuthEnc: { iv: b64(iv), data: b64(data) },
      // Metadatos SIN token para el popup (conectado/nombre/vencimiento).
      epicAuth: { connected: true, displayName: auth.displayName || '',
        expiresAt: auth.expiresAt || null, connectedAt: auth.connectedAt || Date.now() },
      epicAuthStatus: ''
    });
  }
  async function loadEpicAuth() {
    const st = await getSettings();
    if (st.epicAuthEnc && st.epicAuthEnc.data) {
      try {
        const key = await epicCryptoKey(false);
        if (!key) return null;
        const plain = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: unb64(st.epicAuthEnc.iv) }, key,
          unb64(st.epicAuthEnc.data));
        return JSON.parse(new TextDecoder().decode(plain));
      } catch (_) { return null; }
    }
    // Migración: token en claro de versiones anteriores -> cifrar y borrar.
    if (st.epicAuth && (st.epicAuth.accessToken || st.epicAuth.refreshToken)) {
      const auth = st.epicAuth;
      try { await saveEpicAuth(auth); } catch (_) {}
      return auth;
    }
    return null;
  }
  async function clearEpicAuth() {
    await saveSettings({ epicAuth: null, epicAuthEnc: null,
      epicAuthStatus: '', epicAuthPending: null });
    try { await idbKeyStore('readwrite', s => s.delete('epic-aes')); } catch (_) {}
  }

  // Abre la página exacta para un clic. Si viene un juego, la pestaña queda
  // MARCADA como abierta por la extensión (registro por tabId en storage):
  // solo en esas pestañas el content script hace clic automático. Nunca en
  // la navegación normal del usuario.
  const STORE_LABEL = { epic: 'Epic Games', steam: 'Steam', gog: 'GOG', indiegala: 'IndieGala', prime: 'Prime Gaming', fanatical: 'Fanatical', humble: 'Humble Bundle', ubisoft: 'Ubisoft Connect', microsoft: 'Microsoft / Xbox', alienware: 'Alienware Arena', giveaways: 'Más giveaways', discord: 'Discord Nitro', apps: 'Apps y códigos', ggdeals: 'GG.deals freebies', fgf: 'FreeGameFindings' };

  async function recordClaimResult(gameId, title, reason) {
    try {
      const st = await getSettings();
      const claimResults = { ...(st.claimResults || {}) };
      if (gameId) claimResults[gameId] = reason;
      await saveSettings({ claimResults, lastAutoClick: reason });
    } catch (_) {}
  }

  // Inyecta claim-click.js en una pestaña marcada, con reintentos: la página
  // puede no haber terminado de cargar o el service worker haberse dormido.
  // Si la inyección es imposible (sin permiso del dominio), se registra el
  // motivo exacto y se avanza la cola dejando la pestaña para clic manual.
  async function injectClaimClick(tabId, attempt) {
    attempt = attempt || 0;
    const st = await getSettings();
    const pending = (st.pendingClaims || {})[tabId];
    if (!pending || !st.autoClick) return;
    if (!(await hasPermission(pending.store))) {
      const reason = '🔑 ' + pending.title + ': falta el permiso de ' +
        (STORE_LABEL[pending.store] || pending.store) +
        ' para el clic automático. Concede el permiso en el popup y pulsa «Reclamar ahora»; la pestaña quedó abierta para un clic manual.';
      const pending2 = { ...(st.pendingClaims || {}) };
      delete pending2[tabId];
      await saveSettings({ pendingClaims: pending2 });
      await recordClaimResult(pending.gameId, pending.title, reason);
      await markAttemptFailed(pending, reason);
      await processClaimQueue();
      return;
    }
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['claim-click.js'] });
    } catch (e) {
      if (attempt < 4) {
        setTimeout(() => injectClaimClick(tabId, attempt + 1).catch(() => {}), 2000 * (attempt + 1));
        return;
      }
      const reason = '🖱️ ' + pending.title + ': no se pudo inyectar el clic automático en ' +
        (STORE_LABEL[pending.store] || pending.store) + ' (falta el permiso de la tienda o Chrome lo bloqueó: ' +
        String(e && e.message || e).slice(0, 120) + '). Concede el permiso en el popup y pulsa «Reclamar ahora»; la pestaña quedó abierta para un clic manual.';
      const st2 = await getSettings();
      const pending2 = { ...(st2.pendingClaims || {}) };
      delete pending2[tabId];
      await saveSettings({ pendingClaims: pending2 });
      await recordClaimResult(pending.gameId, pending.title, reason);
      await markAttemptFailed(pending, reason);
      await processClaimQueue();
    }
  }

  // Cola secuencial: máximo 1 pestaña de reclamo activa por tienda. La
  // siguiente se abre al confirmar/cerrar/timeout de la anterior. Todo el
  // estado vive en storage, así sobrevive a que el service worker se duerma.
  async function processClaimQueue() {
    if (!chrome.tabs) return;
    await cleanupLegacyClaims();
    let st = await getSettings();
    const queue = [...(st.claimQueue || [])];
    if (!queue.length) return;
    const pending = { ...(st.pendingClaims || {}) };
    const busyStores = new Set(Object.values(pending).map(x => x.store));
    const remaining = [];
    let changed = false;
    for (const item of queue) {
      if (busyStores.has(item.store)) { remaining.push(item); continue; }
      if (item.game && isClaimedGame(item.game, st)) {
        await recordClaimResult(item.gameId, item.title,
          '✅ ' + item.title + ': ya está en tu biblioteca o marcado «no reintentar», descartado sin abrir pestaña.');
        changed = true;
        continue;
      }
      // Última puerta antes de abrir: re-verificar la biblioteca AHORA
      // (la cola pudo quedar de antes o la biblioteca haber cambiado).
      // Sin verificación positiva no se abre, salvo respaldo activado.
      if (item.game && !item.game.manualOnly) {
        const verify = await verifyGame(item.game).catch(e => ({ ok: false, message: String(e && e.message || e) }));
        if (verify.owned) {
          await markOwned(item.game);
          changed = true;
          continue;
        }
        if (!verify.ok) {
          await recordClaimResult(item.gameId, item.title, '⚠️ ' + item.title + ': ' + verify.message);
          changed = true;
          continue; // se descarta de la cola: no abrir sin verificar
        }
        st = await getSettings();
      }
      const dupTab = await findDuplicateTab(item.url, item.game);
      if (dupTab) {
        await recordClaimResult(item.gameId, item.title,
          '🖱️ ' + item.title + ': ya hay una pestaña de reclamo abierta para este juego; no se abrió otra. Complétala ahí o pulsa «Ya lo tengo» en su tarjeta si ya lo reclamaste.');
        changed = true;
        continue;
      }
      if (!(await hasPermission(item.store))) {
        await recordClaimResult(item.gameId, item.title,
          '🔑 ' + item.title + ': falta el permiso de ' + (STORE_LABEL[item.store] || item.store) +
          '. Concede el permiso en el popup (botón «Conceder permisos» o desactiva y activa la tienda) y pulsa «Reclamar ahora». No se abrió pestaña.');
        changed = true;
        continue;
      }
      try {
        const tab = await chrome.tabs.create({ url: item.url, active: false });
        if (tab && tab.id != null) {
          pending[tab.id] = { store: item.store, gameId: item.gameId, title: item.title, url: item.url, game: item.game || null, keys: item.keys || gameKeys(item.game || {}), ts: Date.now(), clicked: false };
          busyStores.add(item.store);
          changed = true;
          // Timeout por juego: si en ~55 s no hay confirmación, se registra
          // el motivo y se avanza la cola (la pestaña queda abierta).
          if (chrome.alarms) chrome.alarms.create('jj-claim-timeout-' + tab.id, { delayInMinutes: 1 });
          setTimeout(() => claimTimeout(tab.id).catch(() => {}), 55000);
        } else remaining.push(item);
      } catch (e) {
        await recordClaimResult(item.gameId, item.title,
          '🖱️ ' + item.title + ': no se pudo abrir la pestaña de reclamo (' + String(e && e.message || e).slice(0, 100) + ').');
        changed = true;
      }
    }
    await saveSettings({ claimQueue: remaining, pendingClaims: pending });
    // Inyectar ya (con reintentos) en las pestañas recién abiertas, sin
    // depender solo de tabs.onUpdated: la página puede cargar antes de
    // que la marca quede guardada.
    st = await getSettings();
    for (const tabId of Object.keys(st.pendingClaims || {})) {
      injectClaimClick(Number(tabId), 0).catch(() => {});
    }
    return changed;
  }

  async function claimTimeout(tabId) {
    const st = await getSettings();
    const pending = { ...(st.pendingClaims || {}) };
    const item = pending[tabId];
    if (!item) return;
    if (Date.now() - (item.ts || 0) < 45000) return; // aún dentro del plazo
    delete pending[tabId];
    await saveSettings({ pendingClaims: pending });
    const reason = '🖱️ ' + item.title + ': sin confirmación del clic automático en ' +
      (STORE_LABEL[item.store] || item.store) + ' (botón no encontrado, captcha o la tienda no confirmó). La pestaña quedó abierta para un clic manual; mientras siga abierta no se abrirá otra.';
    await recordClaimResult(item.gameId, item.title, reason);
    await markAttemptFailed(item, reason);
    await processClaimQueue();
  }

  // Abre la página exacta para reclamar. Si viene un juego, entra en la
  // COLA secuencial de su tienda (1 pestaña activa por tienda) y la pestaña
  // queda MARCADA (tabId en storage): solo ahí el content script hace clic
  // automático. Sin permiso de la tienda no se abre nada y se avisa claro.
  async function openManual(url, game) {
    if (game) {
      await cleanupLegacyClaims();
      const st0 = await getSettings();
      // Ya reclamado/en biblioteca según memoria multi-clave: nunca reabrir.
      if (isClaimedGame(game, st0)) {
        await recordClaimResult(game.id, game.title,
          '✅ ' + game.title + ': ya está en tu biblioteca (memoria local), descartado sin abrir pestaña.');
        return { ok: true, manual: false, alreadyOwned: true, discarded: true, url };
      }
      if (!(await hasPermission(game.store))) {
        const message = (STORE_LABEL[game.store] || game.store) +
          ': falta el permiso de la tienda. Concede el permiso en el popup y pulsa «Reclamar ahora»; sin ese permiso no se puede detectar tu sesión ni hacer el clic automático.';
        await recordClaimResult(game.id, game.title, '🔑 ' + game.title + ': ' + message);
        return { ok: false, manual: false, noPermission: true, message, url };
      }
      // Puerta dura: sin verificación positiva de NO poseído no se abre
      // checkout (Epic exige OAuth conectado; el resto, su sesión). Solo
      // el respaldo explícito del usuario lo salta, y queda avisado.
      if (!game.manualOnly && !game._libraryVerified) {
        const verify = await verifyGame(game).catch(e => ({ ok: false, message: String(e && e.message || e) }));
        if (verify.owned) {
          await markOwned(game);
          return { ok: true, manual: false, alreadyOwned: true, discarded: true, url };
        }
        if (!verify.ok) {
          await recordClaimResult(game.id, game.title, '⚠️ ' + game.title + ': ' + verify.message);
          return { ok: false, manual: false, unverified: true, message: verify.message, url };
        }
        if (verify.unverified) {
          await recordClaimResult(game.id, game.title,
            '⚠️ ' + game.title + ': se abre SIN verificar biblioteca porque el respaldo está activado en Ajustes. ' + (verify.message || ''));
        }
      }
      const st = await getSettings();
      const keys = gameKeys(game);
      const match = x => x && (x.gameId === game.id || keysIntersect(keys, x.keys || gameKeys(x.game || {})));
      const already = (st.claimQueue || []).some(match) ||
        Object.values(st.pendingClaims || {}).some(match);
      if (already) return { ok: false, manual: true, queued: true, inProcess: true, url };
      // Ya hay una pestaña de checkout de este juego abierta (aunque el
      // intento anterior haya fallado): no abrir duplicada.
      const dupTab = await findDuplicateTab(url, game);
      if (dupTab) {
        const reason = '🖱️ ' + game.title + ': ya hay una pestaña de reclamo abierta para este juego; no se abrió otra. Complétala ahí o pulsa «Ya lo tengo» en su tarjeta si ya lo reclamaste.';
        await registerAttempt(game, url, 'abierto', reason);
        await recordClaimResult(game.id, game.title, reason);
        return { ok: false, manual: true, queued: false, duplicateTab: true, message: reason, url };
      }
      // Al abrir/encolar el checkout queda registrado el intento: en la
      // siguiente revisión no se reabre mientras está en proceso; solo un
      // fallo con motivo registrado (captcha, sin botón, timeout, pestaña
      // cerrada) permite reintentarlo, y aun así no si la pestaña sigue abierta.
      await registerAttempt(game, url, 'abierto', '');
      const st2 = await getSettings();
      const queue = [...(st2.claimQueue || [])];
      if (!queue.some(match)) {
        queue.push({ store: game.store, gameId: game.id, title: game.title, url, game, keys, ts: Date.now() });
        await saveSettings({ claimQueue: queue });
      }
      await processClaimQueue();
      return { ok: false, manual: true, queued: true, url };
    }
    try { if (chrome.tabs) await chrome.tabs.create({ url, active: false }); } catch (_) {}
    return { ok: false, manual: true, url };
  }

  // ---------- Sesión / errores ----------
  // Si la tienda redirige a su login (sesión no iniciada o expirada), se
  // detecta por la URL final y se convierte en un mensaje claro en español,
  // sin dejar errores CORS/red sin capturar en la consola de la extensión.
  const LOGIN = {
    epic:      { url: 'https://www.epicgames.com/id/login?lang=es-ES&redirectUrl=https%3A%2F%2Fstore.epicgames.com%2F', msg: 'Epic: sesión no iniciada o expirada. Inicia sesión en epicgames.com en este Chrome y vuelve a intentarlo.' },
    steam:     { url: 'https://store.steampowered.com/login/', msg: 'Steam: sesión no iniciada o expirada. Inicia sesión en store.steampowered.com en este Chrome.' },
    gog:       { url: 'https://login.gog.com/auth?return_url=https%3A%2F%2Fwww.gog.com%2F', msg: 'GOG: sesión no iniciada o expirada. Inicia sesión en gog.com en este Chrome.' },
    indiegala: { url: 'https://www.indiegala.com/login', msg: 'IndieGala: sesión no iniciada o expirada. Inicia sesión en indiegala.com en este Chrome.' },
    prime:     { url: 'https://gaming.amazon.com/home', msg: 'Prime Gaming: sesión de Amazon no iniciada o expirada. Inicia sesión en gaming.amazon.com en este Chrome.' },
    microsoft: { url: 'https://account.microsoft.com/', msg: 'Microsoft: sesión no iniciada o expirada. Inicia sesión en redeem.microsoft.com en este Chrome.' },
    legacy:    { url: 'https://www.legacygames.com/redeem', msg: 'Legacy Games: no se pudo canjear solo; se abrió su página de canje.' },
    fanatical: { url: 'https://www.fanatical.com/en/account/login', msg: 'Fanatical: sesión no iniciada o expirada. Inicia sesión en fanatical.com en este Chrome.' },
    humble:    { url: 'https://www.humblebundle.com/login?goto=%2Fhome%2Flibrary', msg: 'Humble Bundle: sesión no iniciada o expirada. Inicia sesión en humblebundle.com en este Chrome.' },
    ubisoft:   { url: 'https://account.ubisoft.com/', msg: 'Ubisoft: sesión no iniciada o expirada. Inicia sesión en ubisoft.com en este Chrome.' },
    alienware: { url: 'https://www.alienwarearena.com/login', msg: 'Alienware Arena: sesión no iniciada o expirada. Inicia sesión en alienwarearena.com en este Chrome.' },
    giveaways: { url: 'https://www.gamerpower.com/giveaways', msg: 'Giveaways: abre la página oficial de la oferta para reclamarla.' },
    discord:   { url: 'https://discord.com/login', msg: 'Discord: sesión no iniciada o expirada. Inicia sesión en discord.com en este Chrome.' },
    apps:      { url: 'https://www.spotify.com/premium/', msg: 'Apps y códigos: cada promo se reclama en su página oficial con tu cuenta.' },
    ggdeals:   { url: 'https://gg.deals/freebies/', msg: 'GG.deals: abre la noticia del freebie para llegar a la página oficial.' },
    fgf:       { url: 'https://bsky.app/profile/freegamefindings.bsky.social', msg: 'FreeGameFindings: abre el aviso para llegar a la página oficial.' }
  };
  const LOGIN_RE = {
    epic: /accounts\.epicgames\.com\/(api\/)?login|epicgames\.com\/id\/login|sessionInvalidated=true/i,
    steam: /login\.steampowered\.com|store\.steampowered\.com\/login/i,
    gog: /login\.gog\.com|auth\.gog\.com/i,
    indiegala: /indiegala\.com\/(login|sign-in)/i,
    prime: /amazon\.com\/ap\/signin/i,
    microsoft: /login\.live\.com|account\.live\.com|login\.microsoftonline\.com/i,
    legacy: /legacygames\.com\/(login|account)/i,
    fanatical: /fanatical\.com\/.*login/i,
    humble: /humblebundle\.com\/login|auth\.humblebundle\.com\/(login|self-service\/login)/i,
    ubisoft: /ubisoft\.com\/.*login|connect\.ubisoft\.com\/login/i,
    alienware: /alienwarearena\.com\/login/i,
    giveaways: /gamerpower\.com\/login/i,
    discord: /discord\.com\/login/i,
    apps: /spotify\.com\/(login|signup)/i,
    ggdeals: /gg\.deals\/(login|sign)/i,
    fgf: /bsky\.app\/(login|signup)/i
  };
  function sessionError(store) {
    const e = new Error(LOGIN[store].msg);
    e.sessionExpired = true; e.store = store;
    return e;
  }
  function noPermissionError(store) {
    const e = new Error((STORE_LABEL[store] || store) + ': falta el permiso de la tienda. ' +
      'Concédelo en el popup (botón «Conceder permisos» o «Entrar») y vuelve a intentarlo.');
    e.noPermission = true; e.store = store;
    return e;
  }
  // Patrones de host incluidos desde la instalación (Epic/Steam).
  const HOST_PATTERNS = {
    epic: ['https://store-site-backend-static-ipv4.ak.epicgames.com/*',
           'https://store.epicgames.com/*', 'https://www.epicgames.com/*',
           'https://accounts.epicgames.com/*', 'https://epicgames.com/*',
           'https://api.epicgames.dev/*'],
    steam: ['https://store.steampowered.com/*', 'https://login.steampowered.com/*',
            'https://steamcommunity.com/*']
  };
  function hostAllowed(store, url) {
    let h;
    try { const u = new URL(String(url)); if (u.protocol !== 'https:') return false; h = u.hostname.toLowerCase(); }
    catch (_) { return false; }
    const patterns = PERMISSIONS[store] || HOST_PATTERNS[store] || [];
    return patterns.some(pat => {
      const host = pat.replace(/^https:\/\//, '').replace(/\/\*$/, '').toLowerCase();
      return host.startsWith('*.') ? h.endsWith(host.slice(1)) : h === host;
    });
  }
  async function safeFetch(store, url, opts) {
    // Sin permiso concedido NO se intenta el fetch: Chrome lo bloquearía
    // por CORS y ensuciaría la página de Errores de la extensión.
    if (!(await hasPermission(store))) throw noPermissionError(store);
    // Tampoco se intenta si el destino no está en los patrones de la
    // tienda (p. ej. un enlace extraído de una página que apunta a otro
    // dominio): se trata como sin permiso, en silencio, sin error CORS.
    if (!hostAllowed(store, url)) throw noPermissionError(store);
    logActivity(url);
    const r = await fetch(url, opts); // los rechazos los captura el llamador
    if (r && r.url && LOGIN_RE[store] && LOGIN_RE[store].test(r.url)) throw sessionError(store);
    if (r && r.status === 401) throw sessionError(store);
    return r;
  }
  async function sessionResult(store) {
    const res = await openManual(LOGIN[store].url);
    return { ...res, sessionExpired: true, message: LOGIN[store].msg };
  }

  // ---------- EPIC ----------
  async function listEpic() {
    const url = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=es-ES&country=VE&allowCountries=VE';
    const r = await safeFetch('epic', url);
    if (!r.ok) throw new Error('Epic ' + r.status);
    const data = await r.json();
    const elements = data?.data?.Catalog?.searchStore?.elements || [];
    const now = Date.now();
    const games = [];
    for (const e of elements) {
      const promos = e.promotions?.promotionalOffers?.[0]?.promotionalOffers || [];
      const active = promos.some(p =>
        new Date(p.startDate).getTime() <= now &&
        new Date(p.endDate).getTime() >= now &&
        p.discountSetting?.discountPercentage === 0);
      if (!active) continue;
      const slug = e.productSlug || e.catalogNs?.mappings?.[0]?.pageSlug || e.urlSlug;
      const img = (e.keyImages || []).find(i => i.type === 'OfferImageWide' || i.type === 'Thumbnail');
      games.push({
        id: 'epic:' + e.id, store: 'epic', title: e.title,
        image: img ? img.url : null,
        url: 'https://store.epicgames.com/es-ES/p/' + (slug || ''),
        description: (e.description || '').slice(0, 140),
        namespace: e.namespace, offerId: e.id, slug: normalizeSlug(slug || ''),
        catalogItemIds: [...new Set([].concat(e.items || [], e.catalogNs?.mappings || [])
          .map(x => x && (x.id || x.catalogItemId)).filter(Boolean).map(String))],
        ends: promos[0]?.endDate || null
      });
    }
    return games;
  }

  async function epicLoggedIn() {
    const c = await chrome.cookies.getAll({ domain: 'epicgames.com' });
    return c.some(x => /EPIC_SESSION|epic_session/i.test(x.name) && x.value);
  }

  // Reclamo automático Epic: flujo de compra $0 con la sesión.
  // 1) Carga la página de compra (establece cookies de checkout).
  // 2) POST de confirmación del pedido con namespace+offerId.
  // Epic suele interponer captcha (hCaptcha) en cuentas/navegadores que no
  // reconoce: en ese caso la confirmación no prospera y se deja la página
  // exacta de compra abierta para un solo clic en «Realizar pedido».
  async function claimEpic(game) {
    const gate = await gateClaim(game); if (gate) return gate;
    const buyUrl = 'https://store.epicgames.com/purchase?offers=1-' +
      encodeURIComponent(game.namespace) + '-' + encodeURIComponent(game.offerId) +
      '&orderId=&purchaseToken=';
    try {
      await safeFetch('epic', buyUrl, { credentials: 'include' });
      const r = await safeFetch('epic', 'https://store.epicgames.com/api/checkout/confirm', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ namespace: game.namespace, offerId: game.offerId })
      });
      const t = await r.text();
      if (/already (own|in your library)|ya (lo tienes|está en tu biblioteca)/i.test(t)) {
        return { ok: true, manual: false, alreadyOwned: true };
      }
      if (/se produjo un error al intentar procesar tu solicitud|error (while )?processing your request|unable to process (your )?(request|order)|something went wrong/i.test(t)) {
        await markNoRetry(game);
        return { ok: true, manual: false, alreadyOwned: true, discarded: true, noRetry: true };
      }
      if (r.ok && /success|orderId|confirmation/i.test(t) && !/captcha/i.test(t)) {
        return { ok: true, manual: false };
      }
    } catch (e) { if (e.sessionExpired) return sessionResult('epic'); }
    return openManual(buyUrl, game);
  }

  // ---------- STEAM ----------
  async function listSteam() {
    const url = 'https://store.steampowered.com/search/results/?query&start=0&count=50&maxprice=free&specials=1&json=1&cc=ve&l=spanish';
    const r = await safeFetch('steam', url, { credentials: 'include' });
    if (!r.ok) throw new Error('Steam ' + r.status);
    const data = await r.json();
    const html = data.results_html || '';
    const games = [];
    const re = /data-ds-appid="(\d+)"[\s\S]*?<span class="title">([^<]+)<\/span>/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const appid = m[1];
      const chunk = html.slice(m.index, m.index + 1600);
      if (!/-100%/.test(chunk)) continue; // solo gratis por tiempo limitado
      const sub = chunk.match(/data-ds-packageid="(\d+)"/);
      // Valoración: % de reseñas positivas en el tooltip de búsqueda.
      const rate = chunk.match(/(\d+)%\s*(?:of|de)\s/i) ||
                   chunk.match(/data-tooltip-html="[^"]*?(\d+)%/i);
      games.push({
        id: 'steam:' + appid, store: 'steam', title: m[2].trim(),
        image: 'https://cdn.cloudflare.steamstatic.com/steam/apps/' + appid + '/capsule_231x87.jpg',
        url: 'https://store.steampowered.com/app/' + appid + '/',
        appid, subid: sub ? sub[1] : null,
        rating: rate ? Number(rate[1]) : null, ends: null
      });
    }
    return games;
  }

  async function steamSession() {
    const c = await chrome.cookies.get({ url: 'https://store.steampowered.com', name: 'sessionid' });
    const login = await chrome.cookies.get({ url: 'https://store.steampowered.com', name: 'steamLoginSecure' });
    return { sessionid: c ? c.value : null, loggedIn: !!login };
  }

  // Reclamo automático Steam: endpoint oficial de licencias gratis con la
  // sesión (addfreelicense + sessionid). Sin captcha en el flujo normal.
  async function claimSteam(game) {
    const gate = await gateClaim(game); if (gate) return gate;
    const { sessionid, loggedIn } = await steamSession();
    if (loggedIn && sessionid && game.subid) {
      try {
        const body = new URLSearchParams({ action: 'add_to_cart', subid: game.subid, sessionid });
        const r = await safeFetch('steam', 'https://store.steampowered.com/checkout/addfreelicense/', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString()
        });
        const t = await r.text();
        if (r.ok && !/"success"\s*:\s*0|error/i.test(t)) return { ok: true, manual: false };
      } catch (e) { if (e.sessionExpired) return sessionResult('steam'); }
    }
    if (!loggedIn) return sessionResult('steam');
    return openManual(game.url, game);
  }

  // ---------- GOG ----------
  async function listGog() {
    const url = 'https://embed.gog.com/games/ajax/filtered?mediaType=game&price=free&sort=popularity&limit=24';
    const r = await safeFetch('gog', url, { credentials: 'include' });
    if (!r.ok) throw new Error('GOG ' + r.status);
    const data = await r.json();
    const products = data.products || [];
    return products
      .filter(p => p.price && p.price.baseAmount && parseFloat(p.price.baseAmount) > 0 &&
                   parseFloat(p.price.finalAmount || '0') === 0)
      .map(p => ({
        id: 'gog:' + p.id, store: 'gog', title: p.title,
        image: p.image ? ('https:' + p.image + '_product_tile_256.webp') : null,
        url: 'https://www.gog.com' + p.url, gogId: p.id,
        slug: normalizeSlug(String(p.url || '').split('/').filter(Boolean).pop() || ''), ends: null
      }));
  }

  async function gogLoggedIn() {
    if (!(await hasPermission('gog'))) return false;
    const c = await chrome.cookies.getAll({ domain: 'gog.com' });
    // Cookies de sesión reales de GOG. Ojo: gog_lc es idioma/región y
    // existe sin sesión, por eso NO cuenta como login.
    return c.some(x => /^(gog_us|sessions_gog_com|gog-al|galaxy-login-s)$/i.test(x.name) && x.value);
  }

  // Reclamo automático GOG, dos vías con la sesión:
  // 1) POST /giveaway/claim (endpoint real de los giveaways de portada;
  //    sin sesión responde 401).
  // 2) Agregar al carrito el juego a $0 y confirmar el pedido gratis.
  // Si ambas fallan, abre la página del juego para un clic.
  async function claimGog(game) {
    const gate = await gateClaim(game); if (gate) return gate;
    try {
      const r = await safeFetch('gog', 'https://www.gog.com/giveaway/claim', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: ''
      });
      if (r.ok) return { ok: true, manual: false };
    } catch (e) { if (e.sessionExpired) return sessionResult('gog'); }
    try {
      const add = await safeFetch('gog', 'https://www.gog.com/cart/add/' + encodeURIComponent(game.gogId), {
        method: 'POST', credentials: 'include'
      });
      if (add.ok) {
        const co = await safeFetch('gog', 'https://www.gog.com/checkout', { credentials: 'include' });
        const html = await co.text();
        const token = html.match(/name="_token"[^>]*value="([^"]+)"/) ||
                      html.match(/"checkoutToken"\s*:\s*"([^"]+)"/);
        if (token) {
          const pay = await safeFetch('gog', 'https://www.gog.com/checkout/pay', {
            method: 'POST', credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ _token: token[1] }).toString()
          });
          if (pay.ok && /success|order|library/i.test(await pay.text())) {
            return { ok: true, manual: false };
          }
        }
      }
    } catch (e) { if (e.sessionExpired) return sessionResult('gog'); }
    return openManual(game.url, game);
  }

  // ---------- INDIEGALA ----------
  // Juegos gratis DRM-free de freebies.indiegala.com (lista pública).
  async function listIndiegala() {
    const r = await safeFetch('indiegala', 'https://freebies.indiegala.com/', { credentials: 'include' });
    if (!r.ok) throw new Error('IndieGala ' + r.status);
    const html = await r.text();
    const games = [];
    const seen = new Set();
    // La portada real va justo después del enlace, en
    // <figure class="product-img"><img data-img-src="https://www.indiegalacdn.com/.../prodmain/....png">
    // (antes se dejaba image:null y el popup mostraba el rectángulo vacío).
    const re = /<a class="fit-click" href="(https:\/\/freebies\.indiegala\.com\/([a-z0-9-]+))" title="Go to ([^"]+?) page"><\/a>[\s\S]{0,300}?data-img-src="([^"]+)"/gi;
    let m;
    while ((m = re.exec(html)) !== null && games.length < 12) {
      if (seen.has(m[2])) continue;
      seen.add(m[2]);
      games.push({
        id: 'indiegala:' + m[2], store: 'indiegala',
        title: m[3].replace(/&amp;/g, '&'),
        image: m[4] ? new URL(m[4].replace(/&amp;/g, '&'), 'https://freebies.indiegala.com/').href : null,
        url: m[1], slug: m[2], ends: null
      });
    }
    return games;
  }

  async function indiegalaLoggedIn() {
    if (!(await hasPermission('indiegala'))) return false;
    const c = await chrome.cookies.getAll({ domain: 'indiegala.com' });
    // La cookie esencial de sesión de IndieGala se llama «session»
    // (política de cookies de indiegala.com); se aceptan variantes auth.
    return c.some(x => /^(session|sessionid|auth|remember|ig_session)$/i.test(x.name) && x.value);
  }

  // Reclamo automático IndieGala: con sesión iniciada, la página del juego
  // expone el enlace real de «ADD TO LIBRARY» (sin sesión es un redirect a
  // login). Se carga la página con cookies, se extrae ese enlace/acción y
  // se ejecuta. Si la página pide captcha o no expone la acción, se abre
  // la página exacta para un clic en ADD TO LIBRARY.
  async function claimIndiegala(game) {
    const gate = await gateClaim(game); if (gate) return gate;
    try {
      const r = await safeFetch('indiegala', game.url, { credentials: 'include' });
      const html = await r.text();
      if (!/captcha|recaptcha|hcaptcha/i.test(html)) {
        const link = html.match(/href="([^"]+)"[^>]*>\s*ADD TO LIBRARY/i) ||
                     html.match(/data-(?:url|action)="([^"]+)"[^>]*>\s*ADD TO LIBRARY/i);
        if (link && link[1] && link[1] !== '#') {
          const target = new URL(link[1].replace(/&amp;/g, '&'), game.url).href;
          const res = await safeFetch('indiegala', target, { method: 'POST', credentials: 'include' });
          if (res.ok && !/login/i.test(res.url)) return { ok: true, manual: false };
        }
        const api = html.match(/["'](\/(?:ajax|api)\/[^"']*(?:library|claim|add)[^"']*)["']/i);
        if (api) {
          const res = await safeFetch('indiegala', new URL(api[1], game.url).href, {
            method: 'POST', credentials: 'include'
          });
          if (res.ok) return { ok: true, manual: false };
        }
      }
    } catch (e) { if (e.sessionExpired) return sessionResult('indiegala'); }
    return openManual(game.url, game);
  }

  // Rueda de la Fortuna: vive en la página de giveaways y exige sesión +
  // interacción (animación/verificación). Se intenta detectar acción AJAX
  // en la página con sesión; si no, abre la página lista para girar.
  async function spinWheel() {
    if (!(await hasPermission('indiegala'))) return { ok: false, noPermission: true, message: noPermissionError('indiegala').message };
    const url = 'https://www.indiegala.com/giveaways';
    try {
      const r = await safeFetch('indiegala', url, { credentials: 'include' });
      const html = await r.text();
      const api = html.match(/["'](\/(?:ajax|api)\/[^"']*wheel[^"']*)["']/i);
      if (api && !/captcha/i.test(html)) {
        const res = await safeFetch('indiegala', new URL(api[1], url).href, {
          method: 'POST', credentials: 'include'
        });
        if (res.ok) return { ok: true, manual: false };
      }
    } catch (e) { if (e.sessionExpired) return sessionResult('indiegala'); }
    return openManual(url);
  }

  // ---------- PRIME GAMING ----------
  const PRIME_HOME = 'https://gaming.amazon.com/home';
  const REDEEM_LINKS = {
    epic: 'https://store.epicgames.com/redeem',
    gog: 'https://www.gog.com/redeem',
    microsoft: 'https://redeem.microsoft.com/',
    legacy: 'https://www.legacygames.com/redeem',
    amazon: 'https://gaming.amazon.com/home',
    steam: 'https://store.steampowered.com/account/registerkey',
    discord: 'https://discord.com/billing/promotions',
    ubisoft: 'https://www.ubisoft.com/es-es/connect'
  };

  async function primeLoggedIn() {
    if (!(await hasPermission('prime'))) return false;
    // Cookies de autenticación de Amazon (at-main/sess-at-main/x-main/
    // sst-main); session-id sola existe también sin iniciar sesión.
    for (const domain of ['amazon.com', 'gaming.amazon.com']) {
      const c = await chrome.cookies.getAll({ domain }).catch(() => []);
      if (c.some(x => /^(at-main|sess-at-main|x-main|sst-main)$/i.test(x.name) && x.value)) return true;
    }
    return false;
  }

  // Lista ofertas Prime desde el JSON embebido de la página de reclamos
  // (requiere sesión Amazon; sin sesión la página redirige a login y la
  // lista vuelve vacía con aviso de sesión en el popup).
  async function listPrime() {
    const r = await safeFetch('prime', PRIME_HOME, { credentials: 'include' });
    if (!r.ok) throw new Error('Prime ' + r.status);
    const html = await r.text();
    const games = [];
    const nextData = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    const haystack = nextData ? nextData[1] : html;
    // Extrae objetos con título + id de oferta del JSON embebido.
    const re = /"(?:offerId|id)"\s*:\s*"([A-Za-z0-9_-]{8,})"[^}]{0,400}?"title"\s*:\s*"([^"]{2,90})"/g;
    let m;
    const seen = new Set();
    while ((m = re.exec(haystack)) !== null && games.length < 30) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      const around = haystack.slice(Math.max(0, m.index - 200), m.index + 1200);
      const imgM = around.match(/"(?:imageUrl|image|coverUrl|thumbnailUrl)"\s*:\s*"(https:[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
      games.push({
        claimed: /"(?:claimed|isClaimed|redeemed|alreadyClaimed)"\s*:\s*true/i.test(around),
        id: 'prime:' + m[1], store: 'prime',
        title: m[2].replace(/\\u0026/g, '&'),
        image: imgM ? imgM[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/') : null,
        url: PRIME_HOME, offerId: m[1], ends: null
      });
    }
    return games;
  }

  // ¿La cuenta tiene Prime? Se busca el marcador en la página con sesión.
  // Devuelve true/false, o null si no se puede determinar.
  async function primeHasPrime() {
    if (!(await hasPermission('prime'))) return null;
    try {
      const r = await safeFetch('prime', PRIME_HOME, { credentials: 'include' });
      const html = await r.text();
      if (/sign[- ]?in|iniciar sesión/i.test(html) && /ap\/signin/.test(r.url)) return null;
      if (/noPrime|notPrime|prime.*required|joinPrime|tryPrime/i.test(html)) return false;
      if (/isPrime|hasPrime|primeMember/i.test(html)) return true;
      return null;
    } catch (_) { return null; }
  }

  // Reclamo automático Prime: mutación GraphQL de gaming.amazon.com con el
  // token CSRF de la página y la sesión. Si Amazon exige verificación o el
  // esquema cambió, abre la página de la oferta para un clic y el código
  // resultante se puede guardar en el popup (pegar + copiar + canjear).
  async function claimPrime(game) {
    const gate = await gateClaim(game); if (gate) return gate;
    try {
      const page = await safeFetch('prime', PRIME_HOME, { credentials: 'include' });
      const html = await page.text();
      const csrf = html.match(/"csrfToken"\s*:\s*"([^"]+)"/) ||
                   html.match(/name="csrf-token"[^>]*content="([^"]+)"/);
      if (csrf) {
        const r = await safeFetch('prime', 'https://gaming.amazon.com/graphql', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'csrf-token': csrf[1] },
          body: JSON.stringify({
            operationName: 'ClaimOffer',
            variables: { offerId: game.offerId },
            query: 'mutation ClaimOffer($offerId: ID!) { claimOffer(offerId: $offerId) { status code } }'
          })
        });
        const data = await r.json().catch(() => null);
        const claim = data?.data?.claimOffer;
        if (r.ok && claim && /success|claimed/i.test(claim.status || '')) {
          return { ok: true, manual: false, code: claim.code || null };
        }
      }
    } catch (e) { if (e.sessionExpired) return sessionResult('prime'); }
    return openManual(PRIME_HOME, game);
  }

  // ---------- Canje de códigos (Prime u otros) ----------
  // Intenta el canje automático con la sesión en la tienda destino; lo que
  // no se puede canjear solo (captcha/verificación) abre la página exacta
  // de canje para terminar a mano. El código queda guardado en el popup.
  async function redeemCode(entry) {
    const dest = entry.store;
    const code = String(entry.code || '').trim();
    if (!code) return { ok: false, manual: false, message: 'Código vacío.' };
    try {
      if (dest === 'epic') {
        await safeFetch('epic', REDEEM_LINKS.epic, { credentials: 'include' });
        const r = await safeFetch('epic', 'https://store.epicgames.com/api/redeem', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code })
        });
        const t = await r.text();
        if (r.ok && /success|redeemed|entitlement/i.test(t) && !/captcha|error/i.test(t)) {
          return { ok: true, manual: false };
        }
        return openManual(REDEEM_LINKS.epic);
      }
      if (dest === 'gog') {
        // GOG acepta el código en la propia URL de canje con sesión.
        const url = 'https://www.gog.com/redeem/' + encodeURIComponent(code);
        const r = await safeFetch('gog', url, { credentials: 'include' });
        const t = await r.text();
        if (r.ok && /success|added to your (account|library)|en tu biblioteca/i.test(t) &&
            !/captcha|invalid|error/i.test(t)) {
          return { ok: true, manual: false };
        }
        return openManual(url);
      }
      if (dest === 'legacy') {
        const s = await getSettings();
        const body = new URLSearchParams({ code });
        if (s.legacyEmail) body.set('email', s.legacyEmail);
        const r = await safeFetch('legacy', REDEEM_LINKS.legacy, {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString()
        });
        const t = await r.text();
        if (r.ok && /success|redeemed|thank/i.test(t) && !/captcha|invalid|error/i.test(t)) {
          return { ok: true, manual: false };
        }
        return openManual(REDEEM_LINKS.legacy);
      }
      if (dest === 'steam') {
        // Steam precarga la clave en su página oficial de activación;
        // el usuario confirma con su sesión (sin automatizar el canje).
        return openManual(REDEEM_LINKS.steam + '?key=' + encodeURIComponent(code));
      }
      if (dest === 'discord') {
        const url = /^https?:\/\//i.test(code) ? code
          : REDEEM_LINKS.discord + '/' + encodeURIComponent(code);
        return openManual(url);
      }
      if (dest === 'ubisoft') return openManual(REDEEM_LINKS.ubisoft);
      if (dest === 'amazon') {
        // Los juegos de Amazon Games ya quedan en la cuenta al reclamarlos
        // en Prime; no hay canje de código aparte.
        return { ok: true, manual: false, message: 'Ya está en tu cuenta de Amazon Games.' };
      }
      // microsoft y destinos desconocidos: su canje exige la sesión de
      // Microsoft con verificación; se abre la página exacta.
      return openManual(REDEEM_LINKS[dest] || REDEEM_LINKS.microsoft);
    } catch (e) {
      if (e.sessionExpired) return sessionResult(dest === 'prime' ? 'prime' : dest);
      return openManual(REDEEM_LINKS[dest] || PRIME_HOME);
    }
  }


  // ---------- Fuentes v1.4.0 (feed público GamerPower) ----------
  // GamerPower publica una API gratuita sin clave (atribución requerida)
  // con los giveaways activos de PC. Se usa SOLO como descubrimiento y se
  // clasifica por tienda; el reclamo va a la página oficial de cada una.
  // GG.deals e IsThereAnyDeal quedan fuera: sus APIs exigen clave/OAuth
  // propia y no hay feed público sin registro (ver README).
  let gpCache = { ts: 0, data: null };
  async function gamerpowerFeed(storeKey) {
    if (gpCache.data && Date.now() - gpCache.ts < 5 * 60 * 1000) return gpCache.data;
    const r = await safeFetch(storeKey, 'https://www.gamerpower.com/api/giveaways?platform=pc');
    if (!r.ok) throw new Error('GamerPower ' + r.status);
    const data = await r.json();
    gpCache = { ts: Date.now(), data: Array.isArray(data) ? data : [] };
    return gpCache.data;
  }
  function gpClassify(it) {
    const text = ((it.title || '') + ' ' + (it.description || '') + ' ' + (it.instructions || '')).toLowerCase();
    const plat = String(it.platforms || '').toLowerCase();
    // Nitro solo si el TÍTULO lo anuncia (la descripción de otros
    // giveaways menciona Nitro de pasada y daba falsos positivos).
    if (/discord|nitro/.test(String(it.title || '').toLowerCase()) &&
        !/game/.test(String(it.type||'').toLowerCase())) return 'discord';
    if (/(game pass|spotify|youtube premium|crunchyroll|netflix|vpn|subscription|premium trial)/.test(text)) return 'apps';
    if (/fanatical/.test(text)) return 'fanatical';
    if (/humble/.test(text)) return 'humble';
    if (/alienware/.test(text)) return 'alienware';
    if (/itch/.test(plat) || /itch/.test(text)) return null; // fuente retirada: no listar
    if (/ubisoft/.test(plat)) return 'ubisoft';
    if (/(microsoft store|xbox)/.test(plat) && /(pc|windows)/.test(plat + ' ' + text)) return 'microsoft';
    // Ya cubiertas por sus tiendas propias: no duplicar en «Más giveaways».
    if (/epic games|steam|gog|indiegala|prime gaming|amazon/.test(plat) ||
        /indiegala/.test(text)) return null;
    return 'giveaways';
  }
  const GP_REQUIRES = {
    fanatical: 'Requiere cuenta Fanatical + newsletter + Steam vinculado con compra previa de $5; la clave Steam caduca en ~7 días: canjéala al recibirla y pégala en Códigos guardados.',
    humble: 'Requiere cuenta Humble; las claves gratis suelen exigir Humble Choice/membresía o newsletter. Si te da clave, guárdala en Códigos guardados.',
    ubisoft: 'Requiere cuenta Ubisoft Connect; el reclamo se completa en su página oficial/launcher.',
    microsoft: 'Requiere cuenta Microsoft/Xbox; algunas promos exigen Game Pass, dispositivo o región. Revisa los requisitos en la página oficial.',
    alienware: 'Requiere cuenta Alienware Arena y ARP/nivel según el giveaway; la clave se guarda en Códigos guardados.',
    giveaways: 'Giveaway de otra tienda oficial detectado por el feed; revisa requisitos en su página antes de reclamar.',
    discord: 'Promo oficial de Nitro detectada por el feed; reclama en la página oficial con tu cuenta Discord.',
    apps: 'Promo de app/suscripción detectada por el feed; revisa requisitos (cuenta nueva/tarjeta) en la página oficial.'
  };
  function gpToGame(it, storeKey) {
    const title = String(it.title || '')
      .replace(/\s*\((Epic Games|Steam|IndieGala|GOG|Stove)\)\s*/i, ' ')
      .replace(/\s*(Steam Key\s*)?Giveaway\s*$/i, '').trim();
    const ends = it.end_date && it.end_date !== 'N/A' ? it.end_date.replace(' ', 'T') : null;
    return markSuspicious({
      id: storeKey + ':gp' + it.id, store: storeKey, title,
      image: it.image || it.thumbnail || null,
      url: it.open_giveaway_url || it.gamerpower_url,
      description: ((it.type && it.type !== 'Game' ? '[' + it.type + '] ' : '') +
        (it.worth && it.worth !== 'N/A' ? 'Valor ' + it.worth + '. ' : '') +
        String(it.description || '')).slice(0, 160),
      slug: String(it.open_giveaway_url || '').split('/').filter(Boolean).pop() || '',
      ends: ends && !isNaN(new Date(ends)) ? new Date(ends).toISOString() : null,
      requires: GP_REQUIRES[storeKey] || '',
      // Las fuentes del feed exigen requisitos (newsletter, ARP, membresía,
      // launcher): se abre su página oficial sin prometer automático.
      manualOnly: true,
      codeStore: /steam/i.test(it.platforms || '') ? 'steam'
        : /epic/i.test(it.platforms || '') ? 'epic'
        : /gog/i.test(it.platforms || '') ? 'gog'
        : /ubisoft/i.test(it.platforms || '') ? 'ubisoft'
        : /(microsoft|xbox)/i.test(it.platforms || '') ? 'microsoft'
        : storeKey === 'discord' ? 'discord' : null,
      instructions: String(it.instructions || '').slice(0, 300)
    });
  }
  async function listFromFeed(storeKey) {
    const feed = await gamerpowerFeed(storeKey);
    return feed.filter(it => it.status === 'Active' && gpClassify(it) === storeKey)
      .slice(0, 20).map(it => gpToGame(it, storeKey));
  }
  // Reclamo manual oficial: abre la página de la promo una sola vez
  // (sin duplicadas, con intento registrado y memoria de descarte).
  async function claimManualPage(game) {
    if (game.suspicious || !isSafeUrl(game.url)) {
      return { ok: false, manual: true, suspicious: true,
        message: '⚠️ Enlace a un dominio no oficial: no se abrió por seguridad. Busca la promo en la página oficial de la tienda y nunca inicies sesión en dominios raros.' };
    }
    const st = await getSettings();
    if (isClaimedGame(game, st)) {
      return { ok: true, manual: false, alreadyOwned: true, discarded: true };
    }
    const dup = await findDuplicateTab(game.url, game);
    if (dup) return { ok: false, manual: true, duplicateTab: true, message: 'Ya hay una pestaña abierta de esta promo; complétala ahí o pulsa «Ya lo tengo» si ya la reclamaste.' };
    await registerAttempt(game, game.url, 'abierto', game.requires || '');
    try { if (chrome.tabs) await chrome.tabs.create({ url: game.url, active: false }); } catch (_) {}
    return { ok: false, manual: true, manualOnly: true, url: game.url,
      message: (game.requires || 'Completa el reclamo en la página oficial.') +
        ' Si te entrega un código, pégalo en «Códigos guardados» del popup para copiarlo/canjearlo.' };
  }
  async function cookieLoggedIn(storeKey, domains, re) {
    if (!(await hasPermission(storeKey))) return false;
    for (const domain of [].concat(domains)) {
      try {
        const c = await chrome.cookies.getAll({ domain });
        if (c.some(x => re.test(x.name) && x.value)) return true;
      } catch (_) {}
    }
    return false;
  }
  // Sonda ligera de cuenta: pide la página de cuenta con la sesión; si la
  // tienda redirige a login o muestra el formulario, no hay sesión; si
  // muestra marcadores de cuenta, sí. Solo con permiso concedido.
  async function probeLoggedIn(storeKey, url, inRe) {
    if (!(await hasPermission(storeKey))) return false;
    try {
      // Primero sin seguir redirects: si la tienda manda a su login en
      // otro dominio (p. ej. account.microsoft.com ->
      // login.microsoftonline.com), seguirlo sin host permission de ese
      // dominio genera el error CORS en la página de Errores. Con
      // redirect:'manual' Chrome devuelve una respuesta opaca y no se
      // registra ningún error.
      let r = await safeFetch(storeKey, url, { credentials: 'include', redirect: 'manual' });
      if (r.type === 'opaqueredirect' || r.status === 0 ||
          (r.status >= 300 && r.status < 400)) {
        // Hubo redirect: puede ser a login (sin sesión) o a la cuenta ya
        // iniciada. Solo se sigue si el conjunto de permisos de la tienda
        // ya incluye sus dominios de login (hasPermission exige TODOS los
        // orígenes, así que un permiso viejo sin el dominio nuevo cae
        // antes en «sin permiso» y nunca llega aquí). El redirect a login
        // lo convierte safeFetch en sessionError y se trata en silencio.
        r = await safeFetch(storeKey, url, { credentials: 'include' });
      }
      if (!r.ok) return false;
      const html = (await r.text()).slice(0, 200000);
      return inRe.test(html);
    } catch (_) { return false; } // redirect a login = sin sesión, sin ruido
  }
  const fanaticalLoggedIn = async () =>
    (await cookieLoggedIn('fanatical', 'fanatical.com', /^(fanatical|auth|session|token)/i)) ||
    probeLoggedIn('fanatical', 'https://www.fanatical.com/en/account',
      /account overview|order history|my account|sign out|log out/i);
  // Humble migró su login (rediseño de nov-2026) a auth.humblebundle.com
  // (Ory/Kratos): la sesión ya no es solo la cookie clásica
  // _simpleauth_sess, sino ory_session_<proyecto> en .humblebundle.com.
  // Antes se exigían la cookie clásica Y una sonda de biblioteca con
  // marcadores («my library», «humble choice»…) que el HTML nuevo no
  // trae en el shell, así que con sesión iniciada salía 🔴. Ahora:
  // existencia de cookie de sesión (clásica u Ory; solo el nombre, el
  // valor nunca se guarda ni se envía) verificada con una sonda de
  // estado que solo mira código HTTP/URL final, sin leer ni guardar
  // datos de la cuenta. csrf_token_* existe sin sesión: no cuenta.
  async function humbleProbe() { // true | false | null (no concluyente)
    // whoami de Ory: 200 con sesión, 401 sin ella (safeFetch convierte
    // el 401 en sessionError). El cuerpo no se lee.
    try {
      const r = await safeFetch('humble', 'https://auth.humblebundle.com/sessions/whoami',
        { credentials: 'include', redirect: 'manual' });
      if (r.ok) { try { if (r.body) await r.body.cancel(); } catch (_) {} return true; }
    } catch (e) { if (e && e.sessionExpired) return false; }
    // Respaldo: la biblioteca; sin sesión redirige a /login o a auth.
    try {
      let r = await safeFetch('humble', 'https://www.humblebundle.com/home/library',
        { credentials: 'include', redirect: 'manual' });
      if (r.type === 'opaqueredirect' || r.status === 0 ||
          (r.status >= 300 && r.status < 400)) {
        r = await safeFetch('humble', 'https://www.humblebundle.com/home/library',
          { credentials: 'include' });
      }
      if (!r.ok) return null;
      if (/\/login|auth\.humblebundle\.com/i.test(r.url || '')) return false;
      const html = (await r.text()).slice(0, 200000);
      if (/log ?out|sign ?out|cerrar sesión|"logged_?in"\s*:\s*true|isLoggedIn/i.test(html)) return true;
      return null; // shell SPA sin marcadores: no concluyente, manda la cookie
    } catch (e) { if (e && e.sessionExpired) return false; return null; }
  }
  const humbleLoggedIn = async () => {
    if (!(await hasPermission('humble'))) return false;
    const cookie = await cookieLoggedIn('humble',
      ['humblebundle.com', 'www.humblebundle.com', 'auth.humblebundle.com'],
      /^(_simpleauth_sess|ory_session_.+|ory_kratos_session)$/i);
    const probe = await humbleProbe();
    if (probe !== null) return probe;
    return cookie;
  };
  const ubisoftLoggedIn = async () =>
    (await cookieLoggedIn('ubisoft', ['ubisoft.com', 'account.ubisoft.com', 'connect.ubisoft.com'],
      /^(secure_session|ubi.*|auth.*|session.*)$/i)) ||
    probeLoggedIn('ubisoft', 'https://account.ubisoft.com/',
      /sign out|log out|cerrar sesión|account information|información de la cuenta/i);
  const microsoftLoggedIn = async () =>
    (await cookieLoggedIn('microsoft', ['microsoft.com', 'live.com', 'xbox.com'],
      /^(WLSSC|RPSSecAuth|MSCC|auth.*|session.*)$/i)) ||
    probeLoggedIn('microsoft', 'https://account.microsoft.com/',
      /sign out|cerrar sesión|my microsoft account|mi cuenta de microsoft/i);
  const alienwareLoggedIn = async () =>
    (await cookieLoggedIn('alienware', 'alienwarearena.com', /^(PHPSESSID|REMEMBERME|remember.*|auth.*|session.*)$/i)) &&
    probeLoggedIn('alienware', 'https://www.alienwarearena.com/account',
      /sign out|log out|my account|control center|arp/i);
  // Discord guarda su sesión en localStorage (token), no en una cookie:
  // __dcfduid/__sdcfduid existen también sin sesión y la API sin
  // Authorization da 401 aunque haya sesión web, así que ni cookies ni
  // sonda fetch sirven. Detección por EXISTENCIA, sin tocar credenciales:
  // si hay una pestaña de discord.com abierta se inyecta una comprobación
  // que devuelve SOLO un booleano (hay sesión sí/no); el token nunca se
  // lee fuera de la página, no se devuelve, no se guarda ni se envía.
  // Respaldo por URL: una pestaña en /channels/ implica sesión (sin ella
  // Discord manda a /login) y una en /login implica sin sesión.
  // Sin pestaña de Discord se usa el último estado comprobado (booleano
  // + fecha, caduca a los 30 días); si nunca se comprobó: «unknown» y el
  // popup ofrece abrir Discord para comprobarlo.
  async function discordSession() { // true | false | null (sin comprobar)
    if (!(await hasPermission('discord'))) return null;
    let tabs = [];
    try {
      tabs = await chrome.tabs.query({ url: ['https://discord.com/*', 'https://*.discord.com/*'] });
    } catch (_) {}
    let sawLogin = false, sawChannels = false;
    for (const t of tabs || []) {
      let u; try { u = new URL(t.url || ''); } catch (_) { continue; }
      if (!/(^|\.)discord\.com$/i.test(u.hostname)) continue;
      if (/^\/(login|register)/i.test(u.pathname)) { sawLogin = true; continue; }
      if (/^\/channels\//i.test(u.pathname)) sawChannels = true;
      if (t.id != null && chrome.scripting) {
        try {
          const [res] = await chrome.scripting.executeScript({
            target: { tabId: t.id },
            // Solo existencia: el valor jamás sale de la página.
            func: () => {
              try {
                const v = window.localStorage.getItem('token');
                return typeof v === 'string' && v.length > 10 && v !== 'null';
              } catch (_) { return null; }
            }
          });
          if (res && res.result === true) {
            await saveSettings({ discordSessionKnown: { in: true, ts: Date.now() } });
            return true;
          }
          if (res && res.result === false && /^\/(app|channels)/i.test(u.pathname)) {
            await saveSettings({ discordSessionKnown: { in: false, ts: Date.now() } });
            return false;
          }
        } catch (_) { /* pestaña descartada/cargando: vale el respaldo URL */ }
      }
    }
    if (sawChannels) {
      await saveSettings({ discordSessionKnown: { in: true, ts: Date.now() } });
      return true;
    }
    if (sawLogin) {
      await saveSettings({ discordSessionKnown: { in: false, ts: Date.now() } });
      return false;
    }
    try {
      const st = await getSettings();
      const k = st.discordSessionKnown;
      if (k && Date.now() - (k.ts || 0) < 30 * 24 * 3600 * 1000) return !!k.in;
    } catch (_) {}
    return null;
  }
  const discordLoggedIn = async () => (await discordSession()) === true;
  // Estado de sesión por fuente para el panel del popup:
  // in 🟢 / out 🔴 / nopermission ⚪ / noaccount ⚪ / unknown ⚪
  const NO_ACCOUNT_SOURCES = ['giveaways', 'ggdeals', 'fgf', 'apps'];
  async function sessionState(key) {
    if (NO_ACCOUNT_SOURCES.includes(key)) return { state: 'noaccount' };
    if (!(await hasPermission(key))) return { state: 'nopermission' };
    if (key === 'discord') {
      const d = await discordSession();
      return { state: d === true ? 'in' : d === false ? 'out' : 'unknown' };
    }
    try {
      return { state: (await STORES[key].loggedIn()) ? 'in' : 'out' };
    } catch (_) { return { state: 'out' }; }
  }

  // ---------- Discord Nitro (solo promos oficiales) ----------
  // Lista curada de promos oficiales vigentes verificadas el 2026-12-14
  // en el Centro de ayuda de Discord; cada una caduca por su fecha y deja
  // de listarse sola. Sin generadores ni códigos filtrados: el código/
  // enlace lo entrega la promo oficial y se guarda en el popup.
  const DISCORD_PROMOS = [
    { id: 'discord:epic-nitro-2026', title: 'Discord Nitro — 1 mes gratis (Epic Games Store)',
      ends: '2027-01-07T16:00:00Z', url: 'https://store.epicgames.com/es-ES/browse?q=Discord&sortBy=relevancy&sortDir=DESC&count=40',
      description: 'Reclama la promo en Epic y Epic te envía por correo el enlace oficial de canje (discord.com/billing/promotions/…).',
      requires: 'Requiere cuenta Epic + Discord sin Nitro ni prueba en los últimos 12 meses; al canjear puede pedir método de pago y renueva de pago si no cancelas.' },
    { id: 'discord:orbs-quests', title: 'Discord Nitro — créditos con Orbs (Quests oficiales)',
      ends: null, url: 'https://discord.com/quest-home',
      description: 'Completa Quests oficiales, gana Orbs y cámbialos en Shop > Orbs Shop por créditos de Nitro. Sin tarjeta y sin renovación de pago.',
      requires: 'Requiere cuenta Discord; los Orbs se ganan jugando/viendo según cada Quest. No se automatiza completar Quests (viola los términos de Discord).' },
    { id: 'discord:microsoft-rewards-nitro', title: 'Discord Nitro — 1 o 3 meses (Microsoft Rewards)',
      ends: '2027-11-03T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/44611433293079-1-o-3-meses-de-Discord-Nitro-para-miembros-de-Microsoft-Rewards',
      description: 'Misión oficial de Microsoft Rewards: buscar en Bing 5 de 7 días + actividad en la app; el código llega por correo.',
      requires: 'Requiere cuenta Microsoft Rewards y Discord sin Nitro en los últimos 12 meses; nivel Oro = 3 meses, Plata/Miembro = 1 mes.' },
    { id: 'discord:amd-nitro', title: 'Discord Nitro — 1 mes (AMD Gaming)',
      ends: '2027-02-03T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/42344057369623-Ofertas-y-promociones-de-Discord-Nitro-Gu%C3%ADa-de-elegibilidad',
      description: 'Promo oficial de socio AMD Gaming listada por Discord; el código se obtiene en la página de la promo de AMD.',
      requires: 'Requiere cuenta AMD Gaming y Discord sin Nitro en los últimos 12 meses.' },
    { id: 'discord:opera-gx-nitro', title: 'Discord Nitro — 1 mes (Opera GX Rewards)',
      ends: '2027-03-01T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/42344057369623-Ofertas-y-promociones-de-Discord-Nitro-Gu%C3%ADa-de-elegibilidad',
      description: 'Promo oficial de socio Opera GX (GX Rewards) listada por Discord.',
      requires: 'Requiere usar Opera GX con GX Rewards y Discord sin Nitro en los últimos 12 meses.' },
    { id: 'discord:unidays-nitro', title: 'Discord Nitro — 1 mes (UNiDAYS estudiantes)',
      ends: '2027-07-09T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/42344057369623-Ofertas-y-promociones-de-Discord-Nitro-Gu%C3%ADa-de-elegibilidad',
      description: 'Promo oficial de socio UNiDAYS para estudiantes verificados, listada por Discord.',
      requires: 'Requiere verificación de estudiante en UNiDAYS y Discord sin Nitro en los últimos 12 meses.' },
    { id: 'discord:youtube-premium-nitro', title: 'Discord Nitro — 3 meses (YouTube Premium)',
      ends: '2027-12-31T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/42344057369623-Ofertas-y-promociones-de-Discord-Nitro-Gu%C3%ADa-de-elegibilidad',
      description: 'Promo oficial de socio YouTube Premium listada por Discord; el enlace de canje llega por la cuenta de YouTube Premium.',
      requires: 'Requiere suscripción de pago a YouTube Premium en país elegible y Discord sin Nitro ni prueba en los últimos 12 meses.' },
    { id: 'discord:cod-mw4-nitro', title: 'Discord Nitro — 1 mes (Call of Duty: Modern Warfare 4)',
      ends: '2026-12-31T23:59:00Z', url: 'https://support.discord.com/hc/es/articles/42344057369623-Ofertas-y-promociones-de-Discord-Nitro-Gu%C3%ADa-de-elegibilidad',
      description: 'Promo oficial de socio Activision listada por Discord; el código/enlace llega por correo de Activision a jugadores elegibles.',
      requires: 'Requiere ser jugador elegible de Call of Duty: Modern Warfare 4 y Discord sin Nitro ni prueba en los últimos 12 meses.' },
    { id: 'discord:xbox-orbs', title: 'Discord — Orbs mensuales con Xbox Game Pass',
      ends: null, url: 'https://support.discord.com/hc/en-us/articles/40387273783831-Taste-of-Nitro-for-Xbox-Game-Pass-Subscribers',
      description: 'Vincula Xbox Game Pass a Discord: 250 Orbs al mes y multiplicador 1.2x en Quests para llegar antes a créditos de Nitro.',
      requires: 'Requiere suscripción Xbox Game Pass activa y cuentas vinculadas.' }
  ];
  // Alcance de búsqueda (decisión del usuario): «Buscar
  // ahora» y las revisiones buscan en TODAS las fuentes agregadas y en
  // los agregadores legítimos (GamerPower, GG.deals, FreeGameFindings)
  // para descubrir promos/giveaways nuevos, enlazando siempre a la
  // página oficial de reclamo. El interruptor de cada fuente solo manda
  // en el reclamo automático/avisos, no en si se busca o se lista.
  const AUTO_STORES = ['epic', 'steam', 'gog', 'indiegala', 'prime',
    'fanatical', 'humble', 'ubisoft', 'microsoft', 'alienware',
    'giveaways', 'discord', 'apps', 'ggdeals', 'fgf'];
  async function listDiscord() {
    const now = Date.now();
    const curated = DISCORD_PROMOS
      .filter(p => !p.ends || new Date(p.ends).getTime() >= now)
      .map(p => ({ ...p, store: 'discord', image: null, manualOnly: true, codeStore: 'discord',
        source: 'Promo oficial Discord/socio' }));
    // Scraping de promos Nitro en fuentes legítimas: feed GamerPower +
    // agregadores GG.deals/FreeGameFindings. Sin permiso del feed quedan
    // las promos semilla/manuales vigentes (la pestaña nunca sale vacía).
    let feed = [];
    try { feed = await listFromFeed('discord'); } catch (_) {}
    // Agregadores legítimos ya usados, filtrando menciones a Nitro; solo
    // si su permiso ya está concedido (sin pedir nada nuevo aquí).
    const extra = [];
    for (const [key, lister, label] of [['ggdeals', () => listGgdeals(), 'GG.deals'],
                                        ['fgf', () => listFgf(), 'FreeGameFindings']]) {
      try {
        if (!(await hasPermission(key))) continue;
        for (const g of await lister()) {
          if (!/nitro/i.test((g.title || '') + ' ' + (g.description || ''))) continue;
          extra.push({ ...g, id: 'discord:' + g.id, store: 'discord', manualOnly: true,
            codeStore: 'discord', source: label,
            requires: 'Mención a Nitro detectada en ' + label + ': abre el aviso y reclama solo en la página oficial de la promo.' });
        }
      } catch (_) {}
    }
    const seen = new Set(curated.map(p => normalizeTitle(p.title)));
    return [...curated, ...[...feed, ...extra].filter(g => {
      const t = normalizeTitle(g.title);
      if (seen.has(t)) return false;
      seen.add(t); return true;
    })];
  }

  // ---------- Apps y códigos (promos oficiales vigentes) ----------
  // Verificadas públicamente el 2026-12-14 en páginas oficiales. Cada
  // promo caduca por su fecha; las pruebas que exigen tarjeta o usuario
  // nuevo lo dicen en la tarjeta. Sin generadores ni códigos filtrados.
  const APP_PROMOS = [
    { id: 'apps:spotify-3-meses', title: 'Spotify Premium — 3 meses por $0',
      ends: '2026-12-31T23:59:00Z', url: 'https://www.spotify.com/ve-es/premium/',
      description: 'Premium Individual 3 meses por USD 0 en Venezuela; después USD 6,49/mes. Cancela cuando quieras.',
      requires: 'Solo si aún no probaste Premium; exige método de pago y renueva de pago si no cancelas.' },
    { id: 'apps:youtube-premium-1-mes', title: 'YouTube Premium — 1 mes de prueba gratis',
      ends: null, url: 'https://www.youtube.com/premium',
      description: 'Prueba oficial de 1 mes (sin anuncios, descargas, segundo plano y YouTube Music Premium).',
      requires: 'Solo usuarios nuevos de Premium; exige método de pago y renueva de pago si no cancelas.' },
    { id: 'apps:crunchyroll-7-dias', title: 'Crunchyroll Premium — 7 días de prueba gratis',
      ends: null, url: 'https://www.crunchyroll.com/es/premium',
      description: 'Prueba oficial de 7 días de Crunchyroll Premium para nuevos suscriptores.',
      requires: 'Solo nuevos suscriptores; exige método de pago (posible retención de verificación) y renueva de pago si no cancelas.' },
    { id: 'apps:gamepass-starter-nitro', title: 'Xbox Game Pass Starter — incluido con Discord Nitro (promo Epic)',
      ends: '2027-01-07T16:00:00Z', url: 'https://store.epicgames.com/es-ES/browse?q=Discord&sortBy=relevancy&sortDir=DESC&count=40',
      description: 'Al reclamar el mes gratis de Nitro en Epic, Nitro incluye Game Pass Starter Edition en mercados compatibles.',
      requires: 'Requiere reclamar Nitro en Epic (sin Nitro en 12 meses) y mercado compatible; revisa elegibilidad en la página oficial.' },
    { id: 'apps:gamepass-1-usd', title: 'Xbox Game Pass — entrada $1 (Essential 1 mes / Premium 14 días)',
      ends: null, url: 'https://www.xbox.com/es-es/xbox-game-pass',
      description: 'No hay Game Pass gratis: la oferta oficial vigente es $1 para nuevos suscriptores en Essential/Premium según región. PC Game Pass y Ultimate sin prueba.',
      requires: 'Requiere pago de $1 y tarjeta; solo nuevos suscriptores y regiones con la oferta; renueva al precio normal si no cancelas.' },
    { id: 'apps:microsoft-rewards', title: 'Microsoft Rewards — puntos por Xbox, tarjetas regalo y Nitro',
      ends: null, url: 'https://rewards.microsoft.com/',
      description: 'Programa oficial gratuito: puntos por Bing/Xbox/Microsoft Store canjeables por saldo Xbox, tarjetas regalo y la misión de Discord Nitro.',
      requires: 'Requiere cuenta Microsoft y mercado compatible; los puntos en tienda no pagan suscripciones directamente.' },
    { id: 'apps:proton-vpn-free', title: 'Proton VPN — plan gratuito oficial',
      ends: null, url: 'https://protonvpn.com/free-vpn',
      description: 'VPN gratuita oficial sin límite de datos ni de tiempo, 1 dispositivo, país asignado al azar.',
      requires: 'Sin tarjeta; requiere cuenta Proton gratuita (o modo invitado en móvil).' },
    { id: 'apps:netflix-sin-promo', title: 'Netflix — sin promo oficial ahora',
      ends: null, url: 'https://www.netflix.com/',
      description: 'Netflix no ofrece prueba gratuita general hoy; solo aparece al registrarse en ciertos países para miembros nuevos elegibles.',
      requires: 'Sin promo oficial ahora: no uses sitios de «códigos gratis» de Netflix, son estafa. Pulsa «Ya lo tengo» para ocultar esta tarjeta.' }
  ];
  async function listApps() {
    const now = Date.now();
    const curated = APP_PROMOS
      .filter(p => !p.ends || new Date(p.ends).getTime() >= now)
      .map(p => ({ ...p, store: 'apps', image: null, manualOnly: true, codeStore: null,
        source: 'Promo oficial' }));
    let feed = [];
    try { feed = await listFromFeed('apps'); } catch (_) {}
    return [...curated, ...feed];
  }

  // ---------- Agregadores RSS legítimos ----------
  // GG.deals publica RSS de freebies; r/FreeGameFindings perdió su RSS
  // (Reddit lo cerró en nov 2026) y publica el mismo aviso en Bluesky,
  // cuyo RSS es público. IsThereAnyDeal queda fuera: API con OAuth/clave.
  function rssField(block, tag) {
    const m = block.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>', 'i'));
    if (!m) return '';
    return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim();
  }
  async function listRss(storeKey, url, requires) {
    const r = await safeFetch(storeKey, url);
    if (!r.ok) throw new Error(STORE_LABEL[storeKey] + ' ' + r.status);
    const xml = await r.text();
    const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/(item|entry)>/gi) || [];
    const out = [];
    for (const b of blocks.slice(0, 20)) {
      const title = rssField(b, 'title');
      let link = rssField(b, 'link');
      if (!link) { const m = b.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
      if (!title || !link) continue;
      const img = b.match(/<media:(?:content|thumbnail)[^>]*url="([^"]+)"/i) ||
                  b.match(/<enclosure[^>]*url="([^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i);
      out.push(markSuspicious({
        id: storeKey + ':' + link.split('/').filter(Boolean).pop(),
        store: storeKey, title: title.slice(0, 140),
        image: img ? img[1] : null, url: link,
        description: rssField(b, 'description').slice(0, 160) ||
                     rssField(b, 'summary').slice(0, 160),
        slug: link.split('/').filter(Boolean).pop() || '',
        ends: null, requires, manualOnly: true, codeStore: null
      }));
    }
    return out;
  }
  const listGgdeals = () => listRss('ggdeals', 'https://gg.deals/us/news/freebies/feed/',
    'Aviso de GG.deals: abre la noticia y desde ahí la página oficial de la tienda para reclamar.');
  // FreeGameFindings via API publica de Bluesky (sin cuenta): cada aviso
  // enlaza al hilo con la pagina oficial de reclamo.
  async function listFgf() {
    const r = await safeFetch('fgf',
      'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=freegamefindings.bsky.social&limit=20');
    if (!r.ok) throw new Error('FreeGameFindings ' + r.status);
    const d = await r.json().catch(() => null);
    const out = [];
    for (const item of (d && d.feed) || []) {
      const rec = item.post && item.post.record;
      if (!rec || !rec.text) continue;
      const title = rec.text.split('\n')[0].trim().slice(0, 140);
      let link = null;
      for (const f of rec.facets || []) {
        for (const feat of f.features || []) {
          if (feat.uri && !/bsky\.app/.test(feat.uri)) link = feat.uri;
        }
      }
      const postId = String(item.post.uri || '').split('/').pop();
      out.push(markSuspicious({
        id: 'fgf:' + postId, store: 'fgf', title,
        image: null,
        url: link || ('https://bsky.app/profile/freegamefindings.bsky.social/post/' + postId),
        description: 'Aviso de r/FreeGameFindings publicado en Bluesky.',
        slug: postId, ends: null, manualOnly: true, codeStore: null,
        requires: 'Abre el aviso/hilo y desde ahí la página oficial de la tienda para reclamar.'
      }));
    }
    return out;
  }

  // ---------- Verificación de biblioteca ----------
  // Antes de reclamar, se verifica con la sesión si el juego ya está en la
  // biblioteca. Devuelve Set de ids de juego (g.id) ya poseídos, o null si
  // la tienda no permite verificarlo (entonces manda la memoria local).
  async function ownedSteam(games) {
    const { loggedIn } = await steamSession();
    if (!loggedIn) return null;
    const r = await safeFetch('steam', 'https://store.steampowered.com/dynamicstore/userdata/', { credentials: 'include' });
    if (!r.ok) return null;
    const d = await r.json().catch(() => null);
    if (!d) return null;
    const apps = new Set((d.rgOwnedApps || []).map(String));
    const pkgs = new Set((d.rgOwnedPackages || []).map(String));
    const out = new Set();
    for (const g of games) {
      if (apps.has(String(g.appid)) || (g.subid && pkgs.has(String(g.subid)))) out.add(g.id);
    }
    return { owned: out, total: apps.size, label: apps.size + ' juegos en tu biblioteca de Steam' };
  }
  async function ownedGog(games) {
    if (!(await gogLoggedIn())) return null;
    // /user/data/games devuelve los ids poseídos con sesión; sin sesión
    // redirige a login (detectado por safeFetch / URL final).
    const r = await safeFetch('gog', 'https://www.gog.com/user/data/games', { credentials: 'include' });
    if (!r.ok || /openlogin|login/i.test(r.url)) return null;
    const d = await r.json().catch(() => null);
    const ids = new Set([].concat(d?.owned || d?.games || d || []).map(x => String(x?.id ?? x)));
    if (!ids.size && !Array.isArray(d) && !d?.owned) return null;
    const out = new Set();
    for (const g of games) if (ids.has(String(g.gogId))) out.add(g.id);
    return { owned: out, total: ids.size, label: ids.size + ' juegos en tu biblioteca de GOG' };
  }
  // ---------- EPIC OAuth (biblioteca real, opcional) ----------
  // Cliente público del launcher de Epic (documentado públicamente, el
  // mismo que usan clientes abiertos como Legendary/Heroic; no es un
  // secreto del usuario). El usuario autoriza una vez en la página
  // oficial de Epic; nunca se pide contraseña. Tokens cifrados AES-GCM
  // en este navegador, solo se envían a dominios de Epic (account/
  // library/entitlement), nunca a logs ni al popup; «Desconectar Epic»
  // borra tokens y clave.
  const EPIC_OAUTH = {
    clientId: '34a02cf8f4414e29b15921876da36f9a',
    clientSecret: 'daafbccc737745039dffe53d94fc76cf',
    tokenUrl: 'https://account-public-service-prod03.ol.epicgames.com/account/api/oauth/token',
    libraryUrl: 'https://library-service.live.use1a.on.epicgames.com/library/api/public/items',
    entitlementsHost: 'https://entitlement-public-service-prod08.ol.epicgames.com'
  };
  function epicAuthUrl() {
    const redirect = 'https://www.epicgames.com/id/api/redirect?clientId=' +
      EPIC_OAUTH.clientId + '&responseType=code';
    return 'https://www.epicgames.com/id/login?redirectUrl=' + encodeURIComponent(redirect);
  }
  async function epicTokenRequest(params) {
    if (!(await hasPermission('epicOAuth'))) throw noPermissionError('epicOAuth');
    // Con host permission concedido, Chrome exime a la extensión del CORS
    // en estos dominios; si Epic lo bloqueara igualmente, el error se
    // registra en epicAuthStatus y se sigue con la memoria local.
    logActivity(EPIC_OAUTH.tokenUrl);
    const r = await fetch(EPIC_OAUTH.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': 'Basic ' + btoa(EPIC_OAUTH.clientId + ':' + EPIC_OAUTH.clientSecret)
      },
      body: new URLSearchParams({ ...params, token_type: 'eg1' }).toString()
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d || !d.access_token) {
      throw new Error('Epic OAuth ' + r.status + (d && d.errorMessage ? ': ' + d.errorMessage : ''));
    }
    const auth = {
      accessToken: d.access_token,
      refreshToken: d.refresh_token || null,
      accountId: d.account_id || null,
      displayName: d.displayName || '',
      expiresAt: d.expires_at ? Date.parse(d.expires_at) : Date.now() + (d.expires_in || 3600) * 1000,
      refreshExpiresAt: d.refresh_expires_at ? Date.parse(d.refresh_expires_at) : null,
      connectedAt: Date.now()
    };
    await saveEpicAuth(auth); // cifrado; en claro nunca se guarda
    return auth;
  }
  async function epicExchangeCode(code) {
    return epicTokenRequest({ grant_type: 'authorization_code', code });
  }
  async function epicDisconnect() {
    await clearEpicAuth(); // borra tokens cifrados y la clave local
    return { ok: true };
  }
  // Access token válido o null; refresca con refresh_token si expiró.
  async function epicAccessToken(forceRefresh) {
    const auth = await loadEpicAuth();
    if (!auth || (!auth.accessToken && !auth.refreshToken)) return null;
    if (!(await hasPermission('epicOAuth'))) {
      await saveSettings({ epicAuthStatus: 'Falta el permiso de los servicios de Epic: pulsa «Conectar Epic» otra vez para concederlo.' });
      return null;
    }
    if (!forceRefresh && auth.accessToken && auth.expiresAt && auth.expiresAt > Date.now() + 60000) return auth;
    if (auth.refreshToken && (!auth.refreshExpiresAt || auth.refreshExpiresAt > Date.now())) {
      try {
        return await epicTokenRequest({ grant_type: 'refresh_token', refresh_token: auth.refreshToken });
      } catch (e) {
        await saveSettings({ epicAuthStatus: 'La conexión con Epic caducó (' + String(e.message || e).slice(0, 100) + '): pulsa «Desconectar Epic» y luego «Conectar Epic» para autorizar otra vez. Mientras tanto se usa la memoria local.' });
        return null;
      }
    }
    await saveSettings({ epicAuthStatus: 'La conexión con Epic caducó: pulsa «Desconectar Epic» y luego «Conectar Epic» para autorizar otra vez. Mientras tanto se usa la memoria local.' });
    return null;
  }
  async function epicBearerJson(url, auth) {
    // El token solo viaja a dominios de Epic (library/entitlement).
    if (!/(^|\.)epicgames\.com$/i.test(new URL(url).hostname)) {
      throw new Error('Destino no Epic bloqueado por seguridad');
    }
    if (!(await hasPermission('epicOAuth'))) throw noPermissionError('epicOAuth');
    logActivity(url);
    const r = await fetch(url, { headers: { 'Authorization': 'bearer ' + auth.accessToken } });
    if (r.status === 401) { const e = new Error('Epic 401'); e.epic401 = true; throw e; }
    if (!r.ok) throw new Error('Epic ' + r.status + ' en ' + new URL(url).hostname);
    return r.json().catch(() => null);
  }
  // Poseídos reales: biblioteca paginada (library-service) + entitlements.
  // Se cruza por namespace + catalogItemId/offer y por sandbox/appName.
  async function ownedEpicOAuth(games) {
    let auth = await epicAccessToken();
    if (!auth) return null;
    const records = [];
    const fetchAll = async (a) => {
      const out = [];
      let cursor = null;
      for (let page = 0; page < 50; page++) {
        const url = EPIC_OAUTH.libraryUrl + '?includeMetadata=true' +
          (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
        const d = await epicBearerJson(url, a);
        if (!d) break;
        out.push(...(d.records || []));
        cursor = d.responseMetadata && d.responseMetadata.nextCursor;
        if (!cursor) break;
      }
      if (a.accountId) {
        try {
          const ents = await epicBearerJson(
            EPIC_OAUTH.entitlementsHost + '/entitlement/api/account/' +
            encodeURIComponent(a.accountId) + '/entitlements?count=5000', a);
          if (Array.isArray(ents)) out.push(...ents);
        } catch (e) { if (e.epic401) throw e; /* biblioteca ya basta */ }
      }
      return out;
    };
    try {
      records.push(...await fetchAll(auth));
    } catch (e) {
      if (e.epic401) {
        // Token rechazado: forzar refresco una vez y reintentar.
        auth = await epicAccessToken(true);
        if (!auth) return null;
        try { records.push(...await fetchAll(auth)); }
        catch (e2) {
          await saveSettings({ epicAuthStatus: 'No se pudo leer tu biblioteca de Epic (' + String(e2.message || e2).slice(0, 100) + '): se usa la memoria local. Si sigue, reconecta Epic.' });
          return null;
        }
      } else {
        await saveSettings({ epicAuthStatus: 'No se pudo leer tu biblioteca de Epic (' + String(e.message || e).slice(0, 100) + '): se usa la memoria local.' });
        return null;
      }
    }
    // Biblioteca leída con éxito aunque esté vacía = verificación
    // positiva de NO poseído (sin esto nunca se podría reclamar).
    const byNsCatalog = new Set();
    const catalogIds = new Set();
    const namespaces = new Set();
    const names = new Set();
    const baseNames = new Set();
    for (const r of records) {
      if (r.active === false || r.status === 'REVOKED') continue;
      const ns = String(r.namespace || r.sandboxId || '').toLowerCase();
      const cid = String(r.catalogItemId || r.catalog_item_id || r.offerId || '').toLowerCase();
      if (ns) namespaces.add(ns);
      if (ns && cid) byNsCatalog.add(ns + ':' + cid);
      if (cid) catalogIds.add(cid);
      const meta = r.metadata || {};
      for (const n of [r.appName, r.sandboxName, r.entitlementName, r.title, r.name,
                       meta.title, meta.name, meta.sandboxName]) {
        if (n) {
          names.add(normalizeSlug(n)); names.add(normalizeTitle(n));
          baseNames.add(baseSlug(n)); baseNames.add(baseTitle(n));
        }
      }
    }
    const out = new Set();
    for (const g of games) {
      const ns = String(g.namespace || '').toLowerCase();
      const cids = [...(g.catalogItemIds || []), g.offerId].filter(Boolean).map(x => String(x).toLowerCase());
      // Cruce amplio: namespace (misma ficha de producto, cualquier
      // edición), catalogItemId/offer, slug y título, exactos y base
      // sin edición (Deluxe vs base se descartan entre sí).
      const hit = (ns && namespaces.has(ns)) ||
        cids.some(cid => (ns && byNsCatalog.has(ns + ':' + cid)) || catalogIds.has(cid)) ||
        (g.slug && (names.has(normalizeSlug(g.slug)) || baseNames.has(baseSlug(g.slug)))) ||
        names.has(normalizeTitle(g.title)) || baseNames.has(baseTitle(g.title));
      if (hit) out.add(g.id);
    }
    return { owned: out, total: records.length, label: records.length + ' registros en tu biblioteca de Epic (OAuth)' };
  }
  async function ownedEpic(games) {
    // SOLO OAuth conectado verifica la biblioteca de Epic. Sin conectar
    // devuelve null y la puerta dura bloquea cualquier checkout (salvo
    // respaldo explícito del usuario, avisado en el popup).
    return ownedEpicOAuth(games).catch(() => null);
  }
  async function ownedIndiegala(games) {
    if (!(await indiegalaLoggedIn())) return null;
    const r = await safeFetch('indiegala', 'https://www.indiegala.com/library', { credentials: 'include' });
    if (!r.ok) return null;
    const html = (await r.text()).toLowerCase();
    const out = new Set();
    for (const g of games) {
      if (g.slug && html.includes(g.slug.toLowerCase())) out.add(g.id);
    }
    return { owned: out, total: null, label: 'biblioteca de IndieGala revisada con tu sesión' };
  }
  async function ownedPrime(games) {
    // El estado «ya reclamado» viene en el propio listado de ofertas
    // (g.claimed detectado en listPrime); sin endpoint de biblioteca aparte.
    const out = new Set(games.filter(g => g.claimed).map(g => g.id));
    return { owned: out, total: games.length, label: games.length + ' ofertas de Prime revisadas, ' + out.size + ' ya reclamadas' };
  }

  // Fuentes sin biblioteca verificable por web: manda la memoria local
  // + botón «Ya lo tengo»; el popup muestra el estado con aviso.
  const ownedUnavailable = async () => null;

  // Motivo claro cuando no se pudo verificar la biblioteca de una tienda.
  async function unverifiedReason(key, err) {
    const label = STORE_LABEL[key] || key;
    if (key === 'epic') {
      const st = await getSettings();
      if (st.epicAuthStatus) return st.epicAuthStatus;
      if (!st.epicAuth) return 'Epic: conecta Epic (OAuth) en Ajustes para verificar tu biblioteca de verdad; sin eso solo manda la memoria local.';
      return 'Epic: no se pudo leer tu biblioteca con OAuth; reconecta Epic en Ajustes.';
    }
    const manualMsg = {
      fanatical: 'Fanatical: no expone biblioteca verificable; se descarta con memoria local y «Ya lo tengo».',
      humble: 'Humble Bundle: no expone biblioteca verificable; se descarta con memoria local y «Ya lo tengo».',
      ubisoft: 'Ubisoft Connect: la biblioteca vive en el launcher; se descarta con memoria local y «Ya lo tengo».',
      microsoft: 'Microsoft/Xbox: no hay biblioteca web verificable de promos; se descarta con memoria local y «Ya lo tengo».',
      alienware: 'Alienware Arena: giveaways por ARP/nivel sin biblioteca; se descarta con memoria local y «Ya lo tengo».',
      giveaways: 'Más giveaways: feed de descubrimiento sin biblioteca; se descarta con memoria local y «Ya lo tengo».',
      discord: 'Discord Nitro: promos oficiales sin biblioteca; una promo reclamada se descarta con memoria local y «Ya lo tengo».',
      apps: 'Apps y códigos: promos oficiales sin biblioteca; una promo reclamada se descarta con memoria local y «Ya lo tengo».',
      ggdeals: 'GG.deals: avisos RSS sin biblioteca; se descarta con memoria local y «Ya lo tengo».',
      fgf: 'FreeGameFindings: avisos RSS sin biblioteca; se descarta con memoria local y «Ya lo tengo».'
    };
    if (manualMsg[key]) return manualMsg[key];
    let logged = false;
    try { logged = await STORES[key].loggedIn(); } catch (_) {}
    if (!logged) return label + ': inicia sesión en la tienda en este Chrome para verificar tu biblioteca.';
    return label + ': no se pudo verificar tu biblioteca' +
      (err ? ' (' + String(err.message || err).slice(0, 100) + ')' : '') +
      '; revisa tu sesión/permisos en el popup.';
  }
  // Puerta dura de reclamo: poseído/no-reintentar -> descartado; sin
  // verificación positiva de NO poseído -> bloqueado (salvo respaldo).
  async function gateClaim(game) {
    if (!game || game.manualOnly) return null;
    await cleanupLegacyClaims();
    const st = await getSettings();
    if (isClaimedGame(game, st)) {
      return { ok: true, manual: false, alreadyOwned: true, discarded: true };
    }
    if (game._libraryVerified) return null;
    const verify = await verifyGame(game).catch(e => ({ ok: false, message: String(e && e.message || e) }));
    if (verify.owned) {
      await markOwned(game);
      return { ok: true, manual: false, alreadyOwned: true, discarded: true };
    }
    if (!verify.ok) {
      await recordClaimResult(game.id, game.title, '⚠️ ' + game.title + ': ' + verify.message);
      return { ok: false, manual: false, unverified: true, message: verify.message };
    }
    if (verify.unverified) {
      await recordClaimResult(game.id, game.title,
        '⚠️ ' + game.title + ': se reclama SIN verificar biblioteca porque el respaldo está activado en Ajustes. ' + (verify.message || ''));
    }
    game._libraryVerified = true;
    return null;
  }
  // Verificación previa obligatoria para UN juego (reclamo manual).
  async function verifyGame(game) {
    await cleanupLegacyClaims();
    const st = await getSettings();
    if (isClaimedGame(game, st)) return { ok: true, owned: true };
    if (game.manualOnly) {
      // Promo manual oficial: no hay reclamo automático que proteger;
      // basta la memoria de descarte para no reabrirla.
      const reason = await unverifiedReason(game.store, null);
      const libraryStatus = { ...(st.libraryStatus || {}) };
      libraryStatus[game.store] = { ok: false, total: null, ts: Date.now(), message: '⚠️ ' + reason };
      await saveSettings({ libraryStatus });
      return { ok: true, owned: false, manualOnly: true, message: reason };
    }
    let verify = null, err = null;
    try { verify = await STORES[game.store].owned([game]); } catch (e) { err = e; }
    const libraryStatus = { ...(st.libraryStatus || {}) };
    if (verify) {
      libraryStatus[game.store] = {
        ok: true, total: verify.total, ts: Date.now(),
        message: '✅ ' + (STORE_LABEL[game.store] || game.store) + ': biblioteca verificada (' + verify.label + ')'
      };
      await saveSettings({ libraryStatus });
      return { ok: true, owned: verify.owned.has(game.id) };
    }
    const reason = await unverifiedReason(game.store, err);
    libraryStatus[game.store] = { ok: false, total: null, ts: Date.now(), message: '⚠️ ' + reason };
    await saveSettings({ libraryStatus });
    if (st.allowUnverifiedClaim) return { ok: true, owned: false, unverified: true,
      message: reason + ' ⚠️ Respaldo activado: se reclamará sin verificar biblioteca.' };
    return { ok: false, owned: false, unverified: true, message: reason +
      ' No se abrió ninguna pestaña: verifica la biblioteca o activa «Reclamar aunque no se pueda verificar biblioteca» en Ajustes.' };
  }

  const STORES = {
    epic:      { label: 'Epic Games', list: listEpic,      claim: claimEpic,      loggedIn: epicLoggedIn, owned: ownedEpic },
    steam:     { label: 'Steam',      list: listSteam,     claim: claimSteam,     loggedIn: async () => (await steamSession()).loggedIn, owned: ownedSteam },
    gog:       { label: 'GOG',        list: listGog,       claim: claimGog,       loggedIn: gogLoggedIn, owned: ownedGog },
    indiegala: { label: 'IndieGala',  list: listIndiegala, claim: claimIndiegala, loggedIn: indiegalaLoggedIn, owned: ownedIndiegala },
    prime:     { label: 'Prime Gaming', list: listPrime,   claim: claimPrime,     loggedIn: primeLoggedIn, owned: ownedPrime },
    fanatical: { label: 'Fanatical', list: () => listFromFeed('fanatical'), claim: claimManualPage, loggedIn: fanaticalLoggedIn, owned: ownedUnavailable },
    humble:    { label: 'Humble Bundle', list: () => listFromFeed('humble'), claim: claimManualPage, loggedIn: humbleLoggedIn, owned: ownedUnavailable },
    ubisoft:   { label: 'Ubisoft Connect', list: () => listFromFeed('ubisoft'), claim: claimManualPage, loggedIn: ubisoftLoggedIn, owned: ownedUnavailable },
    microsoft: { label: 'Microsoft / Xbox', list: () => listFromFeed('microsoft'), claim: claimManualPage, loggedIn: microsoftLoggedIn, owned: ownedUnavailable },
    alienware: { label: 'Alienware Arena', list: () => listFromFeed('alienware'), claim: claimManualPage, loggedIn: alienwareLoggedIn, owned: ownedUnavailable },
    giveaways: { label: 'Más giveaways', list: () => listFromFeed('giveaways'), claim: claimManualPage, loggedIn: async () => true, owned: ownedUnavailable },
    discord:   { label: 'Discord Nitro', list: listDiscord, claim: claimManualPage, loggedIn: discordLoggedIn, owned: ownedUnavailable },
    apps:      { label: 'Apps y códigos', list: listApps, claim: claimManualPage, loggedIn: async () => false, owned: ownedUnavailable },
    ggdeals:   { label: 'GG.deals freebies', list: listGgdeals, claim: claimManualPage, loggedIn: async () => true, owned: ownedUnavailable },
    fgf:       { label: 'FreeGameFindings', list: listFgf, claim: claimManualPage, loggedIn: async () => true, owned: ownedUnavailable }
  };

  // Candado anti-duplicado: una sola revisión a la vez (manual, programada
  // o al abrir). Si ya hay una en curso, se devuelve busy sin repetirla.
  let checkRunning = false;
  async function checkAll(claim) {
    if (checkRunning) {
      const s = await getSettings();
      return { busy: true, games: s.lastGames || [], results: [],
        summary: { busy: true, message: '⏳ Ya hay una búsqueda en curso: espera a que termine.' } };
    }
    checkRunning = true;
    try { return await checkAllInner(claim); }
    finally {
      checkRunning = false;
      try { await saveSettings({ searchProgress: null }); } catch (_) {}
    }
  }

  async function checkAllInner(claim) {
    await cleanupLegacyClaims();
    const s = await getSettings();
    const all = [];
    const results = [];
    const doClaim = claim && s.autoClaim && !s.listOnly;
    const storeStatus = {};
    const sessionStores = new Set(); // una sola pestaña de login por tienda
    // Resumen/progreso para el botón «Buscar ahora» del popup.
    // Alcance final: se busca en TODAS las fuentes agregadas (las 15) y
    // en los agregadores legítimos, sin depender del interruptor. El
    // interruptor solo decide el reclamo automático de esa fuente; sin
    // permiso/sesión la fuente se salta con aviso (Nitro/Apps muestran
    // igual sus promos semilla/manuales vigentes).
    const enabledKeys = Object.keys(STORES);
    const prevKeys = new Set((s.lastGames || []).flatMap(g => gameKeys(g)));
    const summary = { sourcesTotal: enabledKeys.length, sourcesChecked: 0,
      skipped: [], newFound: 0, totalFound: 0, startedAt: Date.now(),
      autoStores: enabledKeys,
      extraStores: [],
      nitroFound: null };
    const lastStoreCheck = { ...(s.lastStoreCheck || {}) };
    let doneSources = 0;
    const reportProgress = async current => {
      try { await saveSettings({ searchProgress: {
        active: true, current: current || '', done: doneSources,
        total: enabledKeys.length, startedAt: summary.startedAt } }); } catch (_) {}
    };
    await reportProgress('');
    for (const key of Object.keys(STORES)) {
      await reportProgress(STORES[key].label);
      // Discord Nitro y Apps sin permiso del feed: igual se listan sus
      // promos semilla/manuales vigentes (la pestaña no sale vacía).
      const seedOnly = (key === 'discord' || key === 'apps') &&
        !(await hasPermission(key));
      if (!seedOnly && !(await hasPermission(key))) {
        summary.skipped.push({ store: key, label: STORES[key].label, reason: 'permiso' });
        doneSources++;
        if (s[key]) storeStatus[key] = STORES[key].label + ': falta el permiso de la tienda. ' +
          'Pulsa «Entrar» en el popup o desactívala y actívala para concederlo; sin ese permiso no se puede detectar tu sesión ni reclamar.';
        results.push({ store: key, status: 'permiso' });
        lastStoreCheck[key] = { ts: Date.now(), count: null, error: 'sin permiso' };
        continue;
      }
      try {
        const games = await STORES[key].list();
        lastStoreCheck[key] = { ts: Date.now(), count: games.length, error: null };
        if (key === 'discord') summary.nitroFound = games.length;
        // Verificación de biblioteca: los ya poseídos se marcan, quedan
        // registrados en memoria (descartados en futuras revisiones), no
        // se reclaman, no cuentan como nuevos ni notifican.
        let verify = null, verifyErr = null;
        try { verify = await STORES[key].owned(games); }
        catch (e) { verifyErr = e; }
        const ownedSet = verify ? verify.owned : null;
        const libraryStatus = { ...(s.libraryStatus || {}) };
        if (verify) {
          libraryStatus[key] = {
            ok: true, total: verify.total, ts: Date.now(),
            message: '✅ ' + STORES[key].label + ': biblioteca verificada (' + verify.label + ')'
          };
        } else {
          libraryStatus[key] = {
            ok: false, total: null, ts: Date.now(),
            message: '⚠️ ' + await unverifiedReason(key, verifyErr)
          };
        }
        s.libraryStatus = libraryStatus;
        // Sin verificación NO se abren pestañas a ciegas de esta tienda,
        // salvo que el usuario activó el respaldo en Ajustes.
        const blockedUnverified = doClaim && !verify && !s.allowUnverifiedClaim && games.some(g => !g.manualOnly);
        if (blockedUnverified) {
          storeStatus[key] = libraryStatus[key].message.replace(/^⚠️ /, '') +
            ' No se abrió ninguna pestaña de reclamo de esta tienda.';
        } else if (doClaim && !verify && s.allowUnverifiedClaim && games.some(g => !g.manualOnly)) {
          storeStatus[key] = libraryStatus[key].message.replace(/^⚠️ /, '') +
            ' ⚠️ Respaldo activado: se reclamará sin verificar biblioteca.';
        }
        for (const g of games) g._libraryVerified = !!verify;
        for (const g of games) {
          g.owned = isClaimedGame(g, s) || !!(ownedSet && ownedSet.has(g.id));
          // Detectado en biblioteca o en memoria: registrar TODAS sus
          // claves para descartarlo en futuras revisiones aunque cambie
          // el offer id. No se reclama, no cuenta como nuevo, no notifica.
          if (g.owned) rememberGameIn(s, g);
        }
        summary.sourcesChecked++;
        summary.totalFound += games.length;
        summary.newFound += games.filter(g => !g.owned &&
          !gameKeys(g).some(k => prevKeys.has(k))).length;
        all.push(...games);
        // Reclamo automático solo en fuentes activadas por el usuario;
        // buscar/listar se hace en todas.
        if (doClaim && s[key]) {
          for (const g of games) {
            if (sessionStores.has(key)) { results.push({ game: g, status: 'sesion' }); continue; }
            if (g.owned || isClaimedGame(g, s)) { results.push({ game: g, status: 'ya' }); continue; }
            if (isInProcess(g, s)) { results.push({ game: g, status: 'enproceso' }); continue; }
            // Ya se abrió su checkout en un intento anterior: la revisión
            // automática NUNCA lo reabre (solo un clic manual en Reclamar
            // o Deshacer descarte lo libera).
            if (isAttemptedGame(g, s)) { results.push({ game: g, status: 'intentado' }); continue; }
            if (g.manualOnly) { results.push({ game: g, status: 'manual-listado' }); continue; }
            if (blockedUnverified) { results.push({ game: g, status: 'sinverificar' }); continue; }
            // Filtro de valoración Steam: omite el reclamo automático,
            // pero el juego sigue listado con aviso.
            if (key === 'steam' && s.steamMinRating > 0 &&
                g.rating !== null && g.rating < s.steamMinRating) {
              g.skipped = 'valoración ' + g.rating + '% < ' + s.steamMinRating + '%';
              results.push({ game: g, status: 'omitido' });
              continue;
            }
            const res = await STORES[key].claim(g);
            if (res.discarded) {
              rememberGameIn(s, g); g.owned = true;
              results.push({ game: g, status: 'ya' });
            } else if (res.ok) {
              rememberGameIn(s, g);
              await clearAttempt(g);
              if (!res.alreadyOwned) s.claimedCount++;
              g.owned = true;
              if (res.code) {
                s.primeCodes.unshift({ title: g.title, code: res.code, store: res.codeStore || g.codeStore || 'prime', url: g.url || PRIME_HOME, date: Date.now() });
              }
              results.push({ game: g, status: 'reclamado' });
            } else if (res.noPermission) {
              storeStatus[key] = res.message;
              results.push({ game: g, status: 'permiso' });
            } else if (res.sessionExpired) {
              sessionStores.add(key);
              storeStatus[key] = res.message || LOGIN[key].msg;
              results.push({ game: g, status: 'sesion' });
            } else {
              results.push({ game: g, status: 'manual' });
            }
          }
        }
      } catch (e) {
        lastStoreCheck[key] = { ts: Date.now(), count: null,
          error: String(e.message || e).slice(0, 160) };
        summary.skipped.push({ store: key, label: STORES[key].label,
          reason: e.noPermission ? 'permiso' : e.sessionExpired ? 'sesion' : 'error',
          message: String(e.message || e).slice(0, 160) });
        if (e.noPermission) {
          storeStatus[key] = e.message;
          results.push({ store: key, status: 'permiso' });
        } else if (e.sessionExpired) {
          sessionStores.add(key);
          storeStatus[key] = e.message;
          results.push({ store: key, status: 'sesion', error: e.message });
        } else {
          storeStatus[key] = STORES[key].label + ': ' + String(e.message || e);
          results.push({ store: key, status: 'error', error: String(e.message || e) });
        }
      }
      doneSources++;
      await reportProgress('');
    }
    summary.claimed = 0; summary.manual = 0; summary.listed = 0;
    s.lastGames = all; s.lastCheck = Date.now();
    // Fusionar memoria registrada durante la revisión (clic automático en
    // otra pestaña, «Ya lo tengo») para no pisarla con la foto inicial.
    try {
      const fresh = await getSettings();
      for (const id of fresh.claimedIds || []) if (!s.claimedIds.includes(id)) s.claimedIds.push(id);
      s.claimedKeys = s.claimedKeys || [];
      for (const k of fresh.claimedKeys || []) if (!s.claimedKeys.includes(k)) s.claimedKeys.push(k);
      s.claimedCount = Math.max(s.claimedCount || 0, fresh.claimedCount || 0);
      s.noRetryGames = { ...(s.noRetryGames || {}), ...(fresh.noRetryGames || {}) };
      if (fresh.lastDiscard) s.lastDiscard = fresh.lastDiscard;
      for (const g of all) if (isClaimedGame(g, s)) g.owned = true;
    } catch (_) {}
    summary.claimed = results.filter(r => r.status === 'reclamado').length;
    summary.manual = results.filter(r => r.status === 'manual').length;
    summary.listed = results.filter(r => r.status === 'manual-listado').length;
    summary.finishedAt = Date.now();
    await saveSettings({
      claimedIds: s.claimedIds, claimedKeys: s.claimedKeys, claimedCount: s.claimedCount,
      lastGames: s.lastGames, lastCheck: s.lastCheck, primeCodes: s.primeCodes, storeStatus,
      libraryStatus: s.libraryStatus || {}, lastSearchSummary: summary, searchProgress: null,
      lastStoreCheck
    });
    const nuevos = results.filter(r => r.status === 'reclamado' || r.status === 'manual');
    const sesionMsgs = Object.entries(storeStatus)
      .filter(([k]) => !(s.libraryStatus && s.libraryStatus[k] && !s.libraryStatus[k].ok &&
        /No se abrió ninguna pestaña/.test(storeStatus[k])))
      .map(([, v]) => v);
    if (s.notify && (nuevos.length || sesionMsgs.length) && chrome.notifications) {
      chrome.notifications.create({
        type: 'basic', iconUrl: 'icons/icon128.png',
        title: 'JJ Juegos Gratis',
        message: [...nuevos.map(r => (r.status === 'reclamado' ? '✅ ' : '🖱️ ') + r.game.title + (r.status === 'manual' ? ' (en cola de reclamo automático)' : '')), ...sesionMsgs.map(m => '🔑 ' + m)].join('\n').slice(0, 250)
      });
    }
    if (chrome.action) {
      const pending = all.filter(g => !g.owned).length;
      chrome.action.setBadgeText({ text: pending ? String(pending) : '' });
      chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
    }
    return { games: all, results, summary };
  }

  // Búsqueda de UNA pestaña/fuente al abrirla en el popup: busca en esa
  // fuente sin depender del interruptor (el interruptor solo manda en
  // reclamo automático/avisos). Discord Nitro y Apps sin permiso del
  // feed devuelven sus promos semilla/manuales vigentes; el resto
  // necesita su permiso, que el popup pide con el clic en la pestaña o
  // en «Activar y buscar». No reclama nada: solo lista y fusiona.
  async function listStore(key) {
    if (!STORES[key]) return { ok: false, error: 'Fuente desconocida: ' + key, games: [] };
    const s = await getSettings();
    const seedOnly = (key === 'discord' || key === 'apps') &&
      !(await hasPermission(key));
    if (!seedOnly && !(await hasPermission(key))) {
      return { ok: false, needsPermission: true, games: [],
        message: 'Falta el permiso de ' + STORES[key].label + ': pulsa «Activar y buscar» y acepta el permiso de Chrome.' };
    }
    try {
      const games = await STORES[key].list();
      for (const g of games) g.owned = isClaimedGame(g, s);
      const lastGames = [...(s.lastGames || []).filter(g => g.store !== key), ...games];
      const lastStoreCheck = { ...(s.lastStoreCheck || {}),
        [key]: { ts: Date.now(), count: games.length, error: null } };
      await saveSettings({ lastGames, lastStoreCheck });
      return { ok: true, games, count: games.length, seedOnly, enabled: !!s[key] };
    } catch (e) {
      const lastStoreCheck = { ...(s.lastStoreCheck || {}),
        [key]: { ts: Date.now(), count: null, error: String(e.message || e).slice(0, 160) } };
      await saveSettings({ lastStoreCheck }).catch(() => {});
      return { ok: false, games: [], needsPermission: !!e.noPermission,
        sessionExpired: !!e.sessionExpired,
        message: String(e.message || e).slice(0, 200) };
    }
  }

  return { DEFAULTS, getSettings, saveSettings, STORES, checkAll, listStore, AUTO_STORES, spinWheel, primeHasPrime, REDEEM_LINKS, PERMISSIONS, hasPermission, redeemCode, processClaimQueue, injectClaimClick, claimTimeout, recordClaimResult, gameKeys, isClaimedGame, rememberGameIn, markOwned, unmarkOwned, markNoRetry, isNoRetryGame, isAttemptedGame, cleanupLegacyClaims, baseTitle, isInProcess, markAttemptFailed, clearAttempt, openManual, normalizeTitle, epicAuthUrl, epicExchangeCode, epicDisconnect, verifyGame, sessionState, LOGIN };
})();

if (typeof module !== 'undefined') module.exports = JJ;
