// JJ Juegos Gratis - clic automático de reclamo (JJSoftware, propio).
// SOLO actúa en pestañas que la propia extensión abrió para reclamar: el
// background lo inyecta únicamente en esas pestañas (marcadas por tabId) y
// además este script pide confirmación al background antes de tocar nada.
// Un solo clic por página; si hay captcha/verificación se detiene y avisa.
(() => {
  if (window.__jjClaimClick) return;
  window.__jjClaimClick = true;

  const BUTTONS = [
    /download or claim/i, /get it for free/i, /obtener gratis/i,
    /agregar a la biblioteca/i, /add to (my )?library/i,
    /realizar pedido/i, /place (your )?order/i,
    /confirmar pedido/i, /confirm order/i,
    /add to account/i, /añadir a la cuenta/i, /agregar a la cuenta/i,
    /claim( now| game| offer)?/i, /reclamar( ahora| juego| oferta)?/i,
    /obtener( gratis| juego)?/i, /get( it| game)? free/i,
    /canjear/i, /redeem/i
  ];
  const SUCCESS = /en tu biblioteca|added to your (library|account)|gracias por tu (compra|pedido)|thank(s| you) for your (order|purchase)|pedido (confirmado|completado)|order (confirmed|complete)|ya es tuyo|reclamado|claimed/i;
  const CAPTCHA = 'iframe[src*="hcaptcha"], iframe[src*="recaptcha"], .h-captcha, .g-recaptcha, [class*="captcha" i]';
  // Estado de ya poseído en la página (producto/checkout): botón o aviso
  // de biblioteca. Ojo: «Agrégalo a tu biblioteca» (checkout $0 de Epic)
  // NO es posesión y no debe coincidir.
  const OWNED_BTN = /^(en la biblioteca|en tu biblioteca|in library|in your library|already owned|already in your library|ya lo tienes|owned|jugar ahora|play now)$/i;
  const OWNED_BODY = /ya (lo tienes|está en tu biblioteca|es tuyo)|you already own|already in your library|already owned/i;
  // Toast de error de la tienda al reclamar (Epic: «Se produjo un error
  // al intentar procesar tu solicitud»): probable ya poseído. Se reporta
  // como error para marcar «no reintentar» permanente y cerrar la pestaña.
  const ERROR_TOAST = /se produjo un error al intentar procesar tu solicitud|error al (procesar|completar) tu (solicitud|pedido)|error (while )?processing your (request|order)|unable to process (your )?(request|order)|something went wrong|no se pudo procesar tu (solicitud|pedido)/i;
  function findError() {
    const body = document.body ? document.body.innerText : '';
    return ERROR_TOAST.test(body);
  }

  function report(status, detail) {
    try {
      chrome.runtime.sendMessage({ type: 'jjClaimResult', status, detail: detail || '', url: location.href });
    } catch (_) {}
  }
  function hasCaptcha() {
    if (document.querySelector(CAPTCHA)) return true;
    return /verifica que eres humano|verify you are human|completa el captcha|complete the captcha/i
      .test(document.body ? document.body.innerText : '');
  }
  function normText(el) {
    return ((el.innerText || el.textContent || el.value ||
      el.getAttribute('aria-label') || el.getAttribute('title') || '') + '')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function findButton() {
    // Incluye <a> sin clase btn (p. ej. el «ADD TO LIBRARY» azul de
    // IndieGala), <button>, inputs y div/span con role=button o clase
    // tipo button/btn. Texto normalizado, case-insensitive.
    const els = document.querySelectorAll(
      'button, a, input[type="submit"], input[type="button"], [role="button"], ' +
      '[class*="button" i], [class*="btn" i], div[onclick], span[onclick]');
    let best = null;
    for (const re of BUTTONS) {
      for (const el of els) {
        const text = normText(el);
        if (!text || text.length > 60 || !re.test(text)) continue;
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
        const r = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (r.width === 0 || r.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
        // Preferir el elemento más pequeño que coincide (el botón, no su contenedor).
        if (!best || r.width * r.height < best.area) best = { el, area: r.width * r.height };
      }
      if (best) return best.el;
    }
    return null;
  }
  function findOwned() {
    const els = document.querySelectorAll(
      'button, a, [role="button"], [class*="button" i], [class*="btn" i]');
    for (const el of els) {
      const text = normText(el);
      if (!text || text.length > 40 || !OWNED_BTN.test(text)) continue;
      const r = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.visibility === 'hidden' || style.display === 'none') continue;
      return el; // visible aunque esté deshabilitado por posesión
    }
    const body = document.body ? document.body.innerText : '';
    return OWNED_BODY.test(body) ? document.body : null;
  }
  function realClick(el) {
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
      try { el.dispatchEvent(new MouseEvent(type, opts)); } catch (_) {}
    }
    el.click(); // UN solo clic
  }
  // Seguridad: en páginas de compra/pedido solo se clica si el total es $0
  // o el botón es de biblioteca/reclamo (nunca pagar un importe).
  function looksFree(btn) {
    const text = (btn.innerText || btn.value || '');
    if (/biblioteca|library|claim|reclamar|cuenta|account|gratis|free/i.test(text)) return true;
    const body = document.body ? document.body.innerText : '';
    return /(USD|US\$|\$|€)\s?0[.,]00|total[:\s]*(USD|US\$|\$|€)?\s?0[.,]00|gratis/i.test(body);
  }

  async function run() {
    // Confirmación del background: ¿esta pestaña la abrió la extensión
    // para reclamar y el clic automático está activado?
    let auth = null;
    try { auth = await chrome.runtime.sendMessage({ type: 'jjShouldClick' }); } catch (_) {}
    if (!auth || !auth.ok) return;

    const startUrl = location.href;
    let clicked = false;
    const deadline = Date.now() + 20000;
    const timer = setInterval(() => {
      if (hasCaptcha()) {
        clearInterval(timer);
        report('captcha', auth.title || '');
        return;
      }
      if (findError()) {
        clearInterval(timer);
        report('error', auth.title || '');
        return;
      }
      // Ya en biblioteca: reportar para registrar/descartar y cerrar la
      // pestaña, sin clicar nada.
      if (findOwned()) {
        clearInterval(timer);
        report('owned', auth.title || '');
        return;
      }
      const btn = findButton();
      if (btn && !clicked) {
        if (!looksFree(btn)) { clearInterval(timer); report('notfree', auth.title || ''); return; }
        clicked = true;
        clearInterval(timer);
        const btnText = normText(btn);
        realClick(btn);
        watchResult(startUrl, auth, btn, btnText);
        return;
      }
      if (Date.now() > deadline) {
        clearInterval(timer);
        report('notfound', auth.title || '');
      }
    }, 500);
  }

  function watchResult(startUrl, auth, btn, btnText) {
    const deadline = Date.now() + 20000;
    const timer = setInterval(() => {
      if (findError()) {
        clearInterval(timer);
        report('error', auth.title || '');
        return;
      }
      const body = document.body ? document.body.innerText : '';
      const btnGone = !document.contains(btn) || normText(btn) !== btnText ||
        /en tu biblioteca|in your library|already|ya lo tienes|descargar|download/i.test(normText(btn));
      if (SUCCESS.test(body) || btnGone || /\/library|\/account\/orders|thank|success|confirm/i.test(location.href)) {
        clearInterval(timer);
        report('success', auth.title || '');
        return;
      }
      if (findOwned()) {
        clearInterval(timer);
        report('owned', auth.title || '');
        return;
      }
      if (hasCaptcha()) {
        clearInterval(timer);
        report('captcha', auth.title || '');
        return;
      }
      if (Date.now() > deadline) {
        clearInterval(timer);
        // Clic hecho pero sin confirmación visible: se avisa tal cual y la
        // pestaña queda abierta para que el usuario lo compruebe.
        report(location.href !== startUrl ? 'success' : 'clicked', auth.title || '');
      }
    }, 600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else run();
})();
