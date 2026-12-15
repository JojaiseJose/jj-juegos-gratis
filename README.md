# JJ Juegos Gratis 🎁 — JJSoftware (v1.4.9)

Extensión de Chrome (Manifest V3) que detecta los **juegos gratis por tiempo limitado** en **Epic Games Store, Steam, GOG, IndieGala y Prime Gaming** y los **reclama automáticamente** usando la sesión que ya tienes iniciada en tu navegador. **Nunca pide ni guarda contraseñas.**

## Instalación (modo desarrollador)

1. Descomprime `JJ-Juegos-Gratis.zip` en una carpeta (por ejemplo `Documentos\JJ-Juegos-Gratis`). No borres esa carpeta después: Chrome la usa desde ahí.
2. Abre Chrome y entra a `chrome://extensions`.
3. Activa **Modo de desarrollador** (arriba a la derecha).
4. Pulsa **Cargar sin empaquetar** y selecciona la carpeta descomprimida.
   - Si ya tenías una versión anterior: descomprime encima de la misma carpeta y pulsa **Actualizar** (↻) en la tarjeta de la extensión en `chrome://extensions`. **Al actualizar a v1.2.0:** los permisos de GOG, IndieGala y Prime pasan a ser **opcionales por tienda** (al instalar solo Epic y Steam tienen acceso). Tus ajustes se conservan; si alguna tienda activada quedó sin permiso, el popup muestra el botón **«Conceder permisos de las tiendas activadas»** — púlsalo y acepta. Luego **inicia sesión en cada tienda en el mismo Chrome**: si falta sesión, el popup avisa por tienda con enlace **Entrar** que abre su login.
5. Fija la extensión con el icono de la pieza de rompecabezas 📌. El número morado indica cuántos juegos gratis hay ahora.

## Inicia sesión en cada tienda (una sola vez)

La extensión usa tus cookies del navegador; solo necesitas estar conectado en cada tienda:

- **Epic:** https://store.epicgames.com
- **Steam:** https://store.steampowered.com
- **GOG:** https://www.gog.com
- **IndieGala:** https://www.indiegala.com
- **Prime Gaming:** https://gaming.amazon.com (requiere suscripción **Amazon Prime** activa; el popup avisa si tu cuenta parece no tenerla)

En el popup, el punto verde junto a cada tienda confirma que la sesión está activa.

## Funciones

- **Dos pestañas:** **Ajustes** y **Juegos gratis** (con contador de juegos detectados).
- **Avisos por tienda sin sesión** con enlace **Entrar** que abre el login de esa tienda, y punto verde cuando la sesión está activa.
- **Auto-reclamar** en todas las tiendas (interruptor para apagarlo) + botones **🔎 Buscar ahora** (búsqueda inmediata en todas las fuentes activadas, con progreso por fuente y resumen de fuentes revisadas/nuevos/saltadas; respeta Auto-reclamar y «Solo listar», y no duplica si ya hay una revisión en curso) y **Reclamar ahora**, con texto «Revisado a las HH:MM · N juegos nuevos».
- **Modo «Solo listar juegos»:** lista los juegos sin reclamar nada; reclamas tú desde la lista.
- **Revisión automática:** al abrir el navegador, cada hora, cada 6 h, cada 12 h o una vez al día, y para la diaria puedes elegir la hora en el selector **«a las»** (Cualquier hora u hora concreta), con notificación.
- **Juegos gratis filtrable por tienda** (Todos / Epic / Prime / Steam / GOG / IndieGala): tarjetas con imagen, nombre, tienda, descripción corta cuando la tienda la da, «Gratis hasta el <fecha>» cuando hay fecha, y estado **«En la biblioteca»** si ya lo reclamaste.
- **Filtro de valoración Steam:** omite el reclamo automático de juegos por debajo del % de reseñas positivas que elijas (siguen listados con aviso de omitido).
- **Rueda de la Fortuna de IndieGala:** botón para girarla.
- **Códigos Prime con canje automático:** los códigos obtenidos se guardan en el popup; eliges la tienda destino (Epic/GOG/Microsoft/Legacy/Amazon Games) y **Canjear** intenta el canje solo con tu sesión. Lo que no se pueda canjear solo queda guardado con **Copiar** y se abre la página exacta de canje. También puedes pegar un código manualmente. Para Legacy Games hay un campo opcional de correo: se guarda solo en tu navegador y solo se envía a Legacy al canjear ahí.
- **Aviso si tu Amazon no tiene Prime** activo.
- **Contador de reclamados 🎁** en el encabezado y memoria anti-duplicados: nada se reclama dos veces.

## Qué reclama sola y qué abre para un clic (honesto)

El reclamo automático se intenta **siempre primero** con tu sesión. Solo se abre una pestaña para un clic manual cuando la tienda exige captcha o verificación humana, que no se puede (ni se debe) saltar automáticamente.

| Tienda | Lista automática | Reclamo |
|---|---|---|
| **Steam** | Sí, ofertas al −100% con % de reseñas | **Automático** con tu sesión (`addfreelicense`). Si Steam lo rechaza, abre la página del juego. |
| **Epic Games** | Sí, API pública de promociones | Intenta el flujo de compra $0 completo con tu sesión; **Epic suele exigir captcha**, y en ese caso deja la página exacta de compra abierta para un clic en «Realizar pedido» (gratis, $0). |
| **GOG** | Sí, juegos rebajados a $0 | **Automático**: primero `POST /giveaway/claim` (endpoint real de giveaways de GOG) y, si no aplica, agrega el juego a $0 al carrito y confirma el pedido. Si GOG pide verificación, abre la página del juego. |
| **IndieGala** | Sí, juegos gratis de freebies.indiegala.com | **Automático**: con tu sesión, ejecuta la acción «ADD TO LIBRARY» de la página del juego. Si pide captcha o no expone la acción, abre la página exacta para un clic. La **Rueda de la Fortuna** se intenta girar vía su acción AJAX; si exige interacción, abre la página de giveaways lista para girar. |
| **Prime Gaming** | Sí, ofertas desde tu sesión de Amazon | **Automático**: mutación de reclamo de gaming.amazon.com con tu sesión; si da código, queda guardado en el popup. Si Amazon exige verificación o cambió su esquema, abre la página de ofertas para un clic y pegas el código en el popup para guardarlo/canjearlo. Requiere Prime activo. |
| **Canje de códigos** | — | **Automático intentado** en Epic y GOG (endpoint/URL de canje con tu sesión) y Legacy Games (formulario de canje, con tu correo opcional si lo guardaste). **Microsoft** exige su sesión con verificación: se abre su página exacta de canje. **Amazon Games**: el juego ya queda en tu cuenta al reclamarlo en Prime, sin canje aparte. Si la tienda pone captcha o rechaza el código, queda guardado en el popup con Copiar y la página de canje abierta. |

## Permisos y privacidad

- `storage`: tus ajustes, contador y códigos guardados, solo en tu navegador.
- `alarms`: la revisión automática.
- `cookies`: saber si tienes sesión en cada tienda y leer el `sessionid` de Steam. No se envían a ningún servidor nuestro (no hay servidor).
- `notifications`, `tabs`: avisarte y abrir la página exacta de reclamo cuando la tienda exige un clic.
- Acceso a sitios **por tienda, solo cuando la activas**:
  - **Al instalar, solo Epic y Steam:** `epicgames.com` y sus subdominios `store`, `www`, `accounts` y `api` (tienda, compra y login; sin `accounts` el redirect a login daba error CORS) y `store.steampowered.com` + `login.steampowered.com` + `steamcommunity.com` (Steam).
  - **Opcional al activar GOG o pulsar «Entrar»:** `gog.com` y todos sus subdominios (`www`, `embed`, `login`, `auth`…), necesarios para detectar tu sesión (cookies `gog_us`/`sessions_gog_com`).
  - **Opcional al activar IndieGala o pulsar «Entrar»:** `indiegala.com` y todos sus subdominios (`www`, `freebies`…), necesarios para detectar tu sesión (cookie `session`), los juegos y la rueda.
  - **Opcional al activar Prime:** `gaming.amazon.com`, `luna.amazon.com`, `www.amazon.com` (ofertas, reclamo y detección de Prime).
  - **Opcional al canjear un código:** `redeem.microsoft.com` + `account.microsoft.com` (Microsoft) o `legacygames.com` (Legacy), pedidos con el clic en «Canjear».
  - Si rechazas el permiso de una tienda, esa tienda no se activa y la extensión no accede a ella.
- Sin rastreo, sin analítica, sin contraseñas. El correo de Legacy (opcional) se guarda solo en tu navegador y solo se envía a Legacy Games al canjear. Los enlaces de canje solo se abren cuando pulsas «Canjear».

## Limitaciones

- Si una tienda cambia su página o API, la lista o el reclamo de esa tienda puede fallar hasta actualizar la extensión (el popup lo indica y cae a abrir la página).
- Epic, IndieGala y Prime pueden exigir captcha/verificación según la cuenta y el navegador: es una protección de la tienda, no un error. En ese caso queda la página exacta lista para un clic.
- Prime Gaming requiere Amazon Prime; sin Prime no hay ofertas que reclamar.
- Solo detecta juegos **gratis por tiempo limitado** (rebajados a $0 / giveaways), no free-to-play permanentes (salvo los freebies de IndieGala, que son su catálogo gratuito DRM-free).
- Úsala con tu propia cuenta y respeta los términos de cada tienda.

---
Hecho por **JJSoftware**. Implementación original; no afiliada a Epic Games, Valve, GOG, IndieGala ni Amazon.


## Novedades v1.2.1 — arreglo de inicio de sesión GOG e IndieGala

- El enlace **«Entrar»** ahora pide **primero** el permiso de la tienda y después abre el login. Sin ese permiso, Chrome no dejaba leer las cookies de sesión de GOG/IndieGala y el aviso «sin sesión» nunca desaparecía aunque hubieras iniciado sesión.
- Permisos de GOG e IndieGala ampliados a todos sus subdominios (`*.gog.com`, `*.indiegala.com`), incluidos los de login.
- Detección de sesión corregida: GOG usa sus cookies de sesión reales (`gog_us`, `sessions_gog_com`…; antes se miraba `gog_lc`, que es idioma/región y existe sin sesión) e IndieGala su cookie `session`.
- El popup re-chequea las sesiones al volver el foco, sin tener que reabrirlo.
- **Al actualizar:** descomprime encima, pulsa **Actualizar (↻)** en `chrome://extensions`, abre el popup y pulsa **«Entrar»** en GOG e IndieGala: acepta el permiso que pide Chrome, inicia sesión en la pestaña que se abre y vuelve al popup; el aviso debe desaparecer y el punto ponerse verde.


## Novedades v1.3.0 — verificación de biblioteca, descarte y clic automático

- **Verificación de biblioteca antes de reclamar:** en cada revisión se comprueba con tu sesión si el juego ya está en tu cuenta. Los ya reclamados se marcan **«✅ En la biblioteca»**, **no se vuelven a reclamar, no cuentan como nuevos, no notifican** y quedan **descartados por defecto** en la lista (interruptor **«Mostrar ya reclamados»**, apagado por defecto). El contador de «Juegos gratis» y el número morado cuentan solo los pendientes. Todo juego reclamado por la extensión o detectado en biblioteca queda en memoria permanente y se descarta en revisiones futuras aunque la tienda lo siga listando gratis.
  - **Steam:** verificación real con tu sesión (`dynamicstore/userdata`: apps/paquetes poseídos).
  - **GOG:** verificación real con tu sesión (`/user/data/games`: ids poseídos).
  - **IndieGala:** verificación real con tu sesión (tu página de biblioteca `/library`).
  - **Prime Gaming:** el estado «ya reclamado» viene en el propio listado de ofertas de tu sesión.
  - **Epic:** solo el OAuth conectado verifica la biblioteca (biblioteca + entitlements, cruce por namespace/catalogItemId/slug/título y edición base). Sin conectar, no se abre ningún checkout de Epic salvo respaldo explícito avisado.
- **Clic automático al reclamar** (interruptor en Ajustes, activado por defecto): cuando una tienda exige abrir su página (p. ej. Epic con el botón azul **«Agregar a la biblioteca»** en la compra $0), la extensión hace **ese clic sola**, pero **solo en la pestaña que ella misma abrió para reclamar** (marcada internamente por pestaña), nunca en tu navegación normal. Espera a que el botón exista y esté habilitado, hace **un solo clic**, y solo si el total parece $0 o el botón es de biblioteca/reclamo (nunca paga un importe). Aplica en Epic (Agregar a la biblioteca / Realizar pedido), GOG (claim/confirmar pedido $0), IndieGala (ADD TO LIBRARY), Prime (Claim/Obtener) y Steam si cae a página.
  - **Si aparece captcha o verificación humana, se detiene**: no intenta resolverlo, te deja la pestaña abierta y te avisa en el popup/notificación para que lo completes tú.
  - Si no encuentra el botón en 20 s, avisa y la pestaña queda lista para un clic manual.
  - Al detectar éxito marca el juego reclamado, suma al contador y **cierra la pestaña** si el ajuste **«Cerrar pestaña tras reclamar»** está activado (por defecto sí, solo en pestañas abiertas por la extensión).
  - Permiso nuevo: `scripting`, usado solo para inyectar el clic en esas pestañas marcadas; el acceso a cada tienda sigue siendo el permiso opcional de siempre.
- **Al actualizar a v1.3.0:** descomprime encima, pulsa **Actualizar (↻)** en `chrome://extensions` y acepta el permiso nuevo si Chrome lo pide. No hay permisos de tienda nuevos.

## Novedades v1.3.1 — clic automático IndieGala y portadas

- **Cola secuencial de reclamo:** máximo **1 pestaña de reclamo activa por tienda**; los demás juegos esperan en cola (antes se abrían todas a la vez y el clic automático no llegaba). La siguiente se abre al confirmar, cerrar o vencer el timeout (~55 s) de la anterior, con el motivo exacto registrado en la tarjeta del popup si algo falla (sin permiso, botón no encontrado, captcha, sin confirmar).
- **Inyección con reintentos** del clic automático y detección del botón por texto normalizado en cualquier elemento clicable (incluido el «ADD TO LIBRARY» azul de IndieGala), con eventos de ratón reales y confirmación por cambio del botón/mensaje de éxito.
- **Sin permiso de la tienda no se abren pestañas** que no se pueden clicar: se avisa en el popup para conceder el permiso y pulsar «Reclamar ahora».
- **Portadas:** IndieGala ahora extrae la portada real (`data-img-src` de indiegalacdn.com; antes iba vacía). Si una portada falta o falla, se muestra un placeholder 🎁 propio, sin icono de imagen rota.
- **Al actualizar a v1.3.1:** recarga la extensión (↻ en `chrome://extensions`), concede el permiso de IndieGala si el popup lo pide y pulsa **«Reclamar ahora»**.


## v1.3.2 — errores de permisos/CORS corregidos
- Sin el permiso opcional de una tienda ya no se hace fetch, no se leen
  cookies ni se inyecta el clic automático en esa tienda: se salta con
  aviso en el popup (antes Prime consultaba gaming.amazon.com sin permiso
  y Chrome lo bloqueaba por CORS en la página de Errores).
- Las peticiones de permiso van capturadas: si Chrome las rechaza (p. ej.
  archivos actualizados sin recargar la extensión, manifest viejo cargado),
  el popup avisa que recargues en chrome://extensions (↻) en vez de dejar
  un error sin capturar. El botón «Conceder permisos» pide todos los
  orígenes en una sola petición con tu clic.
- Al actualizar: recarga la extensión (↻), pulsa «Borrar todo» en la
  página de Errores para limpiar los viejos y concede los permisos de las
  tiendas activadas si el popup lo pide.

## Novedades v1.3.3 — no reabrir lo ya reclamado, verificador en todas las tiendas y OAuth Epic

- **Memoria permanente multi-clave:** cada juego reclamado o detectado en biblioteca se guarda por todas sus claves (offer id, namespace, slug, título normalizado, appid…). Aunque la tienda cambie el offer id de la promoción, el juego se reconoce, queda «✅ En la biblioteca» y **no se vuelve a abrir su checkout ni a reclamar**, no cuenta como nuevo y no notifica. Al abrir un checkout para reclamar queda registrado el intento: no se reabre mientras está en proceso ni si ya hay una pestaña de ese juego abierta (sin duplicadas); solo un fallo con motivo registrado (captcha, sin botón, timeout, pestaña cerrada) permite reintentarlo. Si la página muestra que ya lo tienes («En la biblioteca», «Ya lo tienes»…), se registra, se descarta y la pestaña se cierra sola.
- **Botón «Ya lo tengo»** en cada tarjeta: si reclamaste un juego a mano fuera de la extensión, márcalo una vez y queda descartado para siempre. En «Mostrar ya reclamados» tienes **«Deshacer descarte»** por si te equivocaste.
- **Verificador de biblioteca obligatorio en todas las tiendas**, antes de reclamar o abrir cualquier pestaña:

  | Tienda | Método de verificación | Si no puede verificar |
  |---|---|---|
  | Epic | OAuth (biblioteca + entitlements con tu autorización) + memoria local de respaldo | Sin conectar Epic o si la lectura falla: **no se abre pestaña**; el popup pide conectar Epic |
  | Steam | `dynamicstore/userdata` con tu sesión (apps/paquetes poseídos) | Sin sesión/error: **no se abre pestaña**; el popup pide iniciar sesión |
  | GOG | `/user/data/games` con tu sesión (ids poseídos) | Sin sesión/permiso/error: **no se abre pestaña**; el popup indica qué falta |
  | IndieGala | Tu página `/library` con tu sesión | Sin sesión/permiso/error: **no se abre pestaña**; el popup indica qué falta |
  | Prime Gaming | Estado «ya reclamado» del listado de ofertas con tu sesión | Sin sesión/Prime/error: **no se abre pestaña**; el popup indica qué falta |

  El popup muestra el estado del verificador por tienda (✅ biblioteca verificada con el nº de juegos, o ⚠️ sin verificar con el motivo). Solo si activas el ajuste **«Reclamar aunque no se pueda verificar biblioteca»** (apagado por defecto) se procede usando solo la memoria local.
- **Conectar Epic (verificar biblioteca)** — opcional, sin contraseña:
  1. En el popup pulsa **«Conectar Epic (verificar biblioteca)»** y acepta el permiso de los servicios de Epic (`*.ol.epicgames.com` y `library-service…on.epicgames.com`, pedidos solo con ese clic).
  2. Se abre la página **oficial de autorización de Epic** en una pestaña marcada; con tu sesión ya iniciada, autoriza/continúa. Epic muestra un código (`authorizationCode`) y la extensión lo lee sola en esa pestaña y lo intercambia por un token.
  3. El token se guarda **solo en tu navegador** (`chrome.storage.local`) y se usa solo para **leer tu biblioteca** y descartar lo que ya tienes. Se refresca solo cuando expira; si caduca del todo, el popup pide reconectar y mientras tanto no se abren pestañas de Epic (salvo el respaldo activado).
  4. **«Desconectar Epic»** borra los tokens. Si no conectas Epic, todo sigue como antes salvo la regla nueva: sin verificar, no se abre el checkout de Epic automáticamente.
- **Al actualizar a v1.3.3:** recarga la extensión (↻ en `chrome://extensions`). Para el juego de Epic que ya reclamaste a mano: pulsa **«Ya lo tengo»** en su tarjeta una vez, o conecta Epic y la verificación lo descartará sola; o pulsa «Reclamar ahora» tras conectar para que quede registrado.


## Novedades v1.4.0 — más páginas de juegos gratis, códigos, Discord Nitro y Apps

Fuentes nuevas (todas desactivadas hasta activarlas en Ajustes y conceder su permiso opcional; filtro propio en «Juegos gratis»):

| Fuente | Listado | Reclamo | Biblioteca |
|---|---|---|---|
| Fanatical | Feed GamerPower | Manual: abre página oficial (cuenta + newsletter + Steam vinculado con compra previa de $5; clave Steam caduca ~7 días) | Memoria local + «Ya lo tengo» ⚠️ |
| Humble Bundle | Feed GamerPower | Manual (claves gratis suelen exigir Choice/membresía o newsletter) | Memoria local ⚠️ |
| Ubisoft Connect | Feed GamerPower | Manual (cuenta Ubisoft/launcher) | Memoria local ⚠️ |
| Microsoft / Xbox | Feed GamerPower | Manual (cuenta Microsoft; puede exigir Game Pass/dispositivo/región) | Memoria local ⚠️ |
| Alienware Arena | Feed GamerPower | Manual (cuenta + ARP/nivel según giveaway) | Memoria local ⚠️ |
| Más giveaways | Feed GamerPower (juegos/DLC/betas/códigos de otras tiendas) | Manual: página oficial | Memoria local ⚠️ |
| GG.deals freebies | RSS público de GG.deals | Manual: noticia → página oficial | Memoria local ⚠️ |
| FreeGameFindings | API pública de Bluesky (r/FreeGameFindings perdió su RSS cuando Reddit lo cerró en nov 2026) | Manual: aviso/hilo → página oficial | Memoria local ⚠️ |
| Discord Nitro | Promos oficiales curadas + feed | Manual: página oficial (Epic 1 mes hasta 2027-01-07, Quests/Orbs, Microsoft Rewards, AMD, Opera GX, UNiDAYS, Orbs con Game Pass) | Memoria local ⚠️ |
| Apps y códigos | Promos oficiales curadas + feed | Manual: página oficial (Spotify 3 meses $0 VE hasta 2026-12-31, YouTube Premium 1 mes, Crunchyroll 7 días, Game Pass Starter con Nitro/$1, Microsoft Rewards, Proton VPN gratis, Netflix sin promo oficial ahora) | Memoria local ⚠️ |

- Las promos manuales **no se abren solas** en la revisión automática: quedan listadas con sus requisitos («requiere…») y se abren con «Abrir página oficial». Una vez reclamada, pulsa «Ya lo tengo» para descartarla y no reabrirla.
- **Códigos**: cualquier código obtenido (Prime, Fanatical, Alienware, Discord…) se pega en «Códigos guardados» con Copiar y Canjear en su tienda destino: Epic, Steam (página oficial de activación con la clave precargada), GOG, Microsoft, Legacy, Amazon Games, Discord (enlace/código de promoción) o Ubisoft.
- **Discord Nitro solo por vías oficiales**: sin generadores, códigos filtrados ni automatización de Quests (viola los términos de Discord). Si no hay promo vigente, la lista lo dice en vez de inventar códigos. Varias promos exigen no haber tenido Nitro en 12 meses y pueden pedir método de pago con renovación si no cancelas: la tarjeta lo dice.
- **Apps**: las pruebas que exigen tarjeta o usuario nuevo lo dicen en la tarjeta. Netflix no tiene prueba gratuita general hoy: se marca «sin promo oficial ahora».
- **Descartadas**: IsThereAnyDeal (API con OAuth/clave propia, sin feed público sin registro) y el RSS directo de Reddit (cerrado en nov 2026). GG.deals sí entró por su RSS público de freebies; su API de precios exige clave y no se usa.
- **Atribución**: datos de giveaways de [GamerPower](https://www.gamerpower.com/) (API pública gratuita); el reclamo siempre va a la página oficial de cada tienda.
- Al actualizar: recarga la extensión (↻ en `chrome://extensions`), activa las fuentes nuevas en Ajustes, concede su permiso e inicia sesión donde haga falta (Fanatical, Humble, Ubisoft, Microsoft, Alienware, Discord).

## Novedades v1.4.1 — botón «Buscar ahora»

- Botón **🔎 Buscar ahora** en Ajustes y en Juegos gratis: revisa de inmediato todas las fuentes activadas sin esperar el horario, actualiza lista/contador/«Revisado a las…» y reclama lo nuevo si Auto-reclamar está activo (con verificador de biblioteca y sin duplicados); con «Solo listar» solo lista.
- Durante la búsqueda el botón se deshabilita con «Buscando… fuente (x/y)»; al terminar, resumen breve. Fuente sin permiso o sin sesión se salta con aviso, sin errores en consola. Si ya hay una revisión en curso no se duplica.
- **Al actualizar a v1.4.1:** recarga la extensión (↻ en `chrome://extensions`); no hay permisos nuevos.

## Novedades v1.4.2 — no reabrir Epic poseído + inicio de sesión en todas las páginas

- **Epic nunca se abre sin verificar:** sin conectar Epic (OAuth) no se abre ningún checkout de Epic y el popup avisa «conecta Epic para verificar». Solo el respaldo «Reclamar aunque no se pueda verificar biblioteca» (apagado por defecto; si lo tenías activado se respeta y el popup lo avisa) lo salta. Igual puerta en todas las tiendas: sin verificación positiva de NO poseído no se abre pestaña.
- **Error de tienda = «no reintentar»:** si Epic (u otra tienda) muestra «Se produjo un error al intentar procesar tu solicitud» al reclamar, el juego queda marcado permanente «no reintentar» (probable ya en tu biblioteca), la pestaña se cierra y ninguna revisión lo reabre. Queda en «Mostrar ya reclamados» con el motivo y **Deshacer descarte** por si quieres reintentarlo. Un checkout ya intentado tampoco se reabre solo en revisiones automáticas.
- **Cruce de ediciones:** la biblioteca de Epic se cruza por namespace, catalogItemId/offer, slug y título, exactos y sin edición: tener la edición base descarta la Deluxe gratis y viceversa.
- **Limpieza al actualizar:** la cola de reclamos y las pestañas marcadas de versiones anteriores se limpian una vez; los intentos anteriores pasan a «no reintentar» para que ningún reclamo heredado se ejecute.
- **Diagnóstico Epic en el popup:** conectado/no, registros en biblioteca, último descarte y motivo, y aviso si el respaldo está activado.
- **Inicio de sesión en todas las páginas:** cada fuente activada muestra su estado 🟢 sesión iniciada · 🔴 sin sesión con botón **«Iniciar sesión»** · ⚪ sin permiso/sin cuenta. El botón pide primero el permiso opcional de esa tienda con ese clic y luego abre su login oficial con retorno a la tienda; al volver al popup (foco/visibilidad) re-chequea sin reabrirlo. Nunca se pide contraseña en la extensión.
- **Cómo detecta sesión cada fuente** (solo con permiso concedido): Epic cookie de sesión web + OAuth de biblioteca aparte; Steam `steamLoginSecure`; GOG cookies de sesión; IndieGala cookie `session`; Prime/Amazon cookies de autenticación `at-main`/`sess-at-main`/`x-main`/`sst-main` (no `session-id`, que existe sin sesión); Fanatical cookie de sesión o sonda de su página de cuenta; Humble cookie de sesión clásica `_simpleauth_sess` u Ory `ory_session_*` (login nuevo en `auth.humblebundle.com`) + sonda de estado sin leer datos de la cuenta; Ubisoft cookie de sesión o sonda de `account.ubisoft.com`; Microsoft/Xbox cookies de autenticación o sonda de `account.microsoft.com`; Alienware Arena cookie de sesión + sonda de cuenta; Discord por existencia de sesión en una pestaña abierta de discord.com (devuelve solo sí/no; el token nunca sale de la página ni se guarda) con respaldo por URL `/channels/` vs `/login` y último estado comprobado; sin pestaña, botón «Abrir Discord» para comprobar. GG.deals, FreeGameFindings, Más giveaways y Apps ⚪ sin cuenta única; Apps trae botones de login oficiales de Spotify, YouTube/Google, Crunchyroll, Proton, Netflix, Microsoft Rewards y Discord.
- **URLs de login oficiales** (verificadas públicamente el 2026-12-14; Epic/Crunchyroll/Netflix bloquean el lector público y Fanatical devolvió 404 al lector, pero son las rutas oficiales documentadas por cada tienda): Epic `epicgames.com/id/login` con retorno a la tienda, Steam `store.steampowered.com/login`, GOG `login.gog.com/auth` con retorno, IndieGala `indiegala.com/login`, Prime `gaming.amazon.com/home`, Fanatical `fanatical.com/en/account/login` (documentada en su soporte), Humble `humblebundle.com/login` con retorno a biblioteca, Ubisoft `account.ubisoft.com`, Microsoft/Xbox `account.microsoft.com`, Alienware Arena `alienwarearena.com/login`, Discord `discord.com/login`, Spotify `accounts.spotify.com/login`, Google/YouTube `accounts.google.com/ServiceLogin`, Crunchyroll `crunchyroll.com/login`, Proton `account.proton.me/login`, Netflix `netflix.com/login`.
- **Al actualizar a v1.4.2:** recarga la extensión (↻ en `chrome://extensions`), cierra la pestaña de Epic que quedó abierta, conecta Epic si no lo has hecho y concede el permiso de cada fuente que actives para que su punto se ponga verde al iniciar sesión.

## Novedades v1.4.9

- **Humble Bundle ahora detecta tu sesión:** Humble migró su login a `auth.humblebundle.com` (Ory) y la cookie de sesión pasó a ser `ory_session_*`; la extensión solo buscaba la clásica `_simpleauth_sess` y además exigía marcadores en la página de biblioteca que el sitio nuevo no trae, así que salía 🔴 aunque estuvieras dentro. Ahora se reconoce cualquiera de las dos cookies (solo existencia, el valor nunca se guarda ni se envía) y se verifica con una sonda de estado que solo mira el código de respuesta, sin leer datos de tu cuenta. Entran `humblebundle.com` y `auth.humblebundle.com` en el permiso opcional de Humble: si ya lo tenías concedido, el popup te pedirá concederlo otra vez con «Entrar».

## Novedades v1.4.8

- **Discord ahora detecta tu sesión:** antes salía ⚪ «no detectable» siempre (Discord guarda su sesión en el navegador, no en una cookie, y sus cookies existen también sin sesión). Ahora, si tienes una pestaña de discord.com abierta, se comprueba solo si hay sesión (sí/no) sin leer ni guardar tu token, con respaldo por la URL (`/channels/` = con sesión, `/login` = sin sesión) y memoria del último estado comprobado. Si no hay pestaña de Discord, el botón dice **«Abrir Discord»**: ábrelo, entra si hace falta y al volver al popup el punto se pone verde. Sin permisos nuevos (usa el de Discord ya concedido).

## Novedades v1.4.7

- Tarjetas de juegos/promos reparadas: portada y título arriba, descripción y requisitos a ancho completo (antes el texto quedaba aplastado en una columna estrecha, sobre todo en Discord Nitro y Apps), botones en fila al final y «Ver más» en textos largos. Sin portada o si la imagen no carga, se muestra el icono de la fuente (💎 Nitro, 📱 Apps…) en vez de un cuadro vacío.

## Novedades v1.4.6

- Corregido el error CORS de Microsoft (`login.microsoftonline.com`): ese dominio y `account.live.com` entran en el permiso opcional de Microsoft/Xbox, la sonda de sesión ya no sigue redirects a login generando errores en la página de Errores, y ningún fetch sale a un dominio fuera de los patrones de su tienda. Si ya tenías concedido Microsoft, el popup te pedirá concederlo otra vez (permiso nuevo). 15 fuentes.

## Novedades v1.4.5

- Popup reordenado y compacto: sesiones en rejilla de 2 columnas (con sesión en una línea de chips verdes, sin sesión con botón «Entrar» pequeño), Ajustes en secciones plegables (Fuentes, Sesiones, Reclamo y horario, Códigos, Seguridad), filtros de juegos en fila deslizable y ancho más cómodo (400 px). Mismas funciones, 15 fuentes.

## Novedades v1.4.4

- Se retiró una fuente de la lista: ahora son 15 fuentes, sin su interruptor, pestaña ni permisos.

## Novedades v1.4.3 — buscar en todas las páginas + pestaña Nitro con promos

- **Causa de la pestaña Nitro vacía:** la fuente Discord Nitro venía desactivada por defecto y la revisión solo guardaba juegos de fuentes activadas, así que el filtro no tenía nada que mostrar («Sin juegos gratis pendientes aquí»).
- **Buscar en todas las páginas:** «🔎 Buscar ahora» y las revisiones programadas buscan en las 15 fuentes agregadas (Epic, Steam, GOG, IndieGala, Prime, Fanatical, Humble, Ubisoft, Microsoft/Xbox, Alienware, Más giveaways, Discord Nitro, Apps y códigos, GG.deals, FreeGameFindings) y en los agregadores legítimos (feed público de GamerPower, RSS de GG.deals, FreeGameFindings vía Bluesky) para descubrir promos/giveaways nuevos, enlazando siempre a la página oficial de reclamo. Sin generadores ni sitios dudosos.
- **El interruptor ya no esconde pestañas:** buscar/listar se hace en todas; el interruptor de cada fuente solo manda en el reclamo automático y los avisos. Al abrir cualquier filtro se busca en esa fuente; si está desactivada, un aviso lo dice con botón «Activar y buscar». Sin permiso/sesión la fuente se salta con aviso y botón para conceder permiso/iniciar sesión; Discord Nitro y Apps muestran igual sus promos semilla/manuales vigentes sin permiso del feed.
- **«Buscar ahora» pide los permisos que falten** en una sola petición combinada con ese clic; si la rechazas, busca en lo ya permitido y el resto se salta con aviso en el resumen (que ahora incluye cuántas promos Nitro encontró).
- **Discord Nitro con scraping legítimo:** promos oficiales semilla (Epic 1 mes hasta 2027-01-07, Quests/Orbs, Microsoft Rewards, AMD, Opera GX, UNiDAYS, YouTube Premium 3 meses, Call of Duty: Modern Warfare 4 hasta 2026-12-31, Orbs con Game Pass) + feed GamerPower filtrado por Nitro + menciones a Nitro en GG.deals/FreeGameFindings. Cada tarjeta: qué da, vencimiento, requisitos, fuente, botón a la página oficial y «Ya lo tengo» con memoria para no reabrir.
- **Ninguna pestaña vacía genérica:** si una fuente no tiene nada vigente, el filtro lo dice con la hora de revisión; si falló la búsqueda, muestra el motivo exacto.
- **Al actualizar:** recarga la extensión (↻ en `chrome://extensions`), pulsa «🔎 Buscar ahora» y acepta la petición combinada de permisos para que busque en todas las páginas; inicia sesión donde el aviso lo indique.

## Seguridad (v1.4.4)

Capas aplicadas tras auditar el código, pensando en que las extensiones de reclamo son un objetivo típico de robo de cuentas:

1. **Cero contraseñas:** la extensión nunca pide, lee ni guarda contraseñas; el login es siempre en la página oficial de cada tienda. Verificado en código: no hay campos ni lecturas de contraseña.
2. **Token Epic cifrado:** el token OAuth se guarda cifrado con **AES-GCM** y una clave generada en tu dispositivo, **no exportable**, en IndexedDB. En `chrome.storage.local` solo va el texto cifrado y metadatos sin token (nombre visible/vencimiento); un volcado simple no lo expone en claro. Solo se envía a dominios de Epic (account/library/entitlement), nunca a logs ni al popup. **Desconectar Epic** borra tokens y clave. Tokens en claro de versiones anteriores se migran a cifrado automáticamente.
3. **Cookies solo existencia:** para el punto verde solo se comprueba que la cookie de sesión existe (nombre); su valor no se guarda, no se muestra y no se envía fuera. Única excepción: el `sessionid` de Steam se envía solo a `store.steampowered.com` como token CSRF del reclamo oficial, sin guardarlo ni registrarlo.
4. **Red cerrada:** lista cerrada de dominios en el manifest; ningún fetch fuera de esa lista (cada fetch exige antes el permiso de la tienda). Sin código remoto, sin `eval`, **CSP estricta** (`script-src 'self'; object-src 'self'; base-uri 'self'`). Los feeds agregadores son solo lectura y sus enlaces se validan: https + dominio oficial/conocido; si un feed trae un enlace a un dominio raro que imita una tienda, se marca ⚠️ y no se abre automático ni con el botón.
5. **Permisos mínimos y revocables:** todo opcional por tienda (al instalar solo Epic/Steam); en la sección **🛡️ Seguridad** del popup puedes quitar el permiso de cada fuente (`permissions.remove`).
6. **Registro local de actividad:** qué dominios contactó y cuándo (solo hostname, hora y conteo; sin URLs completas ni datos), visible en el popup y borrable con un botón.
7. **Aviso honesto:** guarda en tu navegador ajustes, reclamados/descartados, códigos que pegues, token Epic cifrado y el registro; nunca contraseñas ni cookies en claro. **Activa la verificación en dos pasos (2FA)** en Epic, Steam, Discord y tu correo, y nunca inicies sesión en enlaces que te lleguen por mensaje: entra tú a la tienda oficial.
