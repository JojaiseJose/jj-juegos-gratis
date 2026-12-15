// JJ Juegos Gratis - lector del código de autorización de Epic (JJSoftware).
// SOLO se inyecta en la pestaña de autorización que la propia extensión
// abrió al pulsar «Conectar Epic» (marcada por tabId en el background, que
// además valida que el mensaje venga de esa pestaña). Lee el
// authorizationCode que Epic muestra tras autorizar y se lo pasa al
// background para intercambiarlo por token. Nunca lee contraseñas: si
// Epic pide iniciar sesión, lo hace el usuario en la página oficial.
(() => {
  if (window.__jjEpicAuth) return;
  window.__jjEpicAuth = true;
  let sent = false;
  function findCode() {
    try {
      const q = new URLSearchParams(location.search);
      const fromUrl = q.get('authorizationCode') || q.get('code');
      if (fromUrl && fromUrl.length >= 16) return fromUrl;
    } catch (_) {}
    const text = document.body ? document.body.innerText : '';
    const m = text.match(/"authorizationCode"\s*:\s*"([^"]+)"/) ||
              text.match(/authorizationCode["'\s:=]+([A-Za-z0-9._-]{16,})/);
    return m ? m[1] : null;
  }
  const deadline = Date.now() + 5 * 60 * 1000; // 5 min para autorizar
  const timer = setInterval(() => {
    if (sent || Date.now() > deadline) { clearInterval(timer); return; }
    const code = findCode();
    if (!code) return;
    sent = true;
    clearInterval(timer);
    try {
      chrome.runtime.sendMessage({ type: 'epicAuthCode', code });
    } catch (_) {}
  }, 700);
})();
