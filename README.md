# JJ Juegos Gratis 🎁

Extensión de Chrome (Manifest V3) que detecta **juegos gratis por tiempo limitado, giveaways, códigos y promociones oficiales** en 15 fuentes y los reclama automáticamente usando la sesión que ya tienes iniciada en tu navegador, verificando antes tu biblioteca para no reclamar dos veces lo que ya tienes.

**Nunca pide ni guarda contraseñas.** Hecha por **JJSoftware**. Implementación original.

![Versión](https://img.shields.io/badge/versi%C3%B3n-1.4.7-purple) ![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue) ![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

## Fuentes

| Fuente | Listado | Reclamo | Verificación de biblioteca |
|---|---|---|---|
| Epic Games Store | API pública de promociones | Automático intentado (compra $0 + clic automático); captcha = un clic manual | OAuth oficial (biblioteca + entitlements) |
| Steam | Ofertas al −100% con % de reseñas | Automático con tu sesión | Real (`dynamicstore/userdata`) |
| GOG | Juegos a $0 / giveaways | Automático intentado | Real (`/user/data/games`) |
| IndieGala | Freebies + Rueda de la Fortuna | Automático intentado (ADD TO LIBRARY) | Real (tu página `/library`) |
| Prime Gaming | Ofertas con tu sesión Amazon | Automático intentado; códigos guardados en el popup | Estado «ya reclamado» del listado |
| Fanatical, Humble Bundle, Ubisoft Connect, Microsoft/Xbox, Alienware Arena, Más giveaways | Feed público de GamerPower | Manual: abre la página oficial con sus requisitos | Memoria local + botón «Ya lo tengo» |
| Discord Nitro | Promos oficiales + feed filtrado | Manual: página oficial | Memoria local |
| Apps y códigos | Promos oficiales (Spotify, YouTube Premium, Crunchyroll, Game Pass, Proton VPN…) | Manual: página oficial | Memoria local |
| GG.deals freebies, FreeGameFindings | RSS público / API pública de Bluesky | Manual: aviso → página oficial | Memoria local |

Datos de giveaways de [GamerPower](https://www.gamerpower.com/) (API pública gratuita). El reclamo siempre va a la página oficial de cada tienda.

## Funciones

- **🔎 Buscar ahora**: revisa las 15 fuentes al momento, con progreso por fuente y resumen. Revisiones automáticas al abrir el navegador, cada hora, 6 h, 12 h o diaria a la hora que elijas.
- **Auto-reclamar** con interruptor, modo **Solo listar**, filtro de valoración de Steam y contador de reclamados.
- **Verificador de biblioteca obligatorio** antes de reclamar o abrir cualquier pestaña: lo ya poseído se descarta, no cuenta como nuevo y no se reabre. Memoria permanente multi-clave y botón **«Ya lo tengo»** / **«Deshacer descarte»**.
- **Clic automático** solo en pestañas que la extensión abrió para reclamar (p. ej. «Agregar a la biblioteca» de Epic en compra $0). Si aparece captcha o verificación humana, se detiene y te deja la pestaña lista para un clic: nunca intenta resolver captchas.
- **Códigos guardados** con Copiar y canje intentado en Epic, Steam, GOG, Microsoft, Legacy Games, Amazon Games, Discord y Ubisoft.
- **Estado de sesión por fuente** (🟢 iniciada · 🔴 sin sesión con botón «Iniciar sesión» · ⚪ sin permiso/sin cuenta) y permisos opcionales por tienda, revocables desde la sección 🛡️ Seguridad del popup.

## Instalación (modo desarrollador)

1. Descarga `JJ-Juegos-Gratis-v1.4.7.zip` desde [Releases](../../releases) (o el zip en la carpeta `releases/` de este repo) y descomprímelo en una carpeta que no vayas a borrar.
2. Abre Chrome y entra a `chrome://extensions`.
3. Activa **Modo de desarrollador** (arriba a la derecha).
4. Pulsa **Cargar sin empaquetar** y selecciona la carpeta descomprimida.
5. Fija la extensión 📌, inicia sesión en cada tienda en el mismo Chrome y pulsa **🔎 Buscar ahora** aceptando los permisos que pida.

**Actualizar:** descomprime la versión nueva encima de la misma carpeta y pulsa **Actualizar (↻)** en `chrome://extensions`. Tus ajustes se conservan.

## Permisos

- Al instalar solo **Epic y Steam** tienen acceso a sitios. El resto de tiendas/fuentes piden su permiso opcional solo cuando las activas o pulsas «Buscar ahora» / «Iniciar sesión», y puedes revocarlo en la sección 🛡️ Seguridad.
- `storage` (ajustes, reclamados, códigos guardados), `alarms` (revisión automática), `cookies` (comprobar que tu sesión existe), `notifications`, `tabs` y `scripting` (clic automático solo en pestañas abiertas por la extensión para reclamar).
- Sin permiso de una tienda, la extensión no hace fetch, no lee cookies ni inyecta nada en esa tienda: se salta con aviso en el popup.

## Seguridad y privacidad

Las extensiones de reclamo son un objetivo típico de robo de cuentas, así que esta está diseñada para que **no se filtren credenciales ni nadie pueda robar sesiones desde ella**:

1. **Cero contraseñas:** nunca pide, lee ni guarda contraseñas; el login es siempre en la página oficial de cada tienda.
2. **Token de Epic cifrado:** si conectas Epic por OAuth para verificar tu biblioteca, el token se guarda cifrado con **AES-GCM** y una clave generada en tu dispositivo, **no exportable**, en IndexedDB. En `chrome.storage.local` solo va texto cifrado y metadatos sin token. Solo se envía a dominios de Epic. «Desconectar Epic» borra tokens y clave.
   - Nota sobre el código: el `clientId`/`clientSecret` de Epic que aparecen en `stores.js` son las **credenciales públicas del launcher oficial de Epic**, documentadas públicamente y usadas por lanzadores alternativos conocidos; no son un secreto personal ni dan acceso a ninguna cuenta sin que el usuario autorice en la página oficial de Epic.
3. **Cookies solo existencia:** para el punto verde solo se comprueba que la cookie de sesión existe (nombre); su valor no se guarda, no se muestra y no se envía fuera. Única excepción: el `sessionid` de Steam se envía solo a `store.steampowered.com` como token CSRF del reclamo oficial, sin guardarlo.
4. **Red cerrada:** lista cerrada de dominios en el manifest; ningún fetch fuera de esa lista. Sin código remoto, sin `eval`, CSP estricta. Los enlaces de feeds agregadores se validan (https + dominio oficial/conocido); un dominio raro que imita una tienda se marca ⚠️ y no se abre.
5. **Permisos mínimos y revocables** por tienda.
6. **Registro local de actividad** (solo hostname, hora y conteo), visible y borrable en el popup.
7. Sin rastreo, sin analítica, sin servidor propio: todo ocurre en tu navegador. **Activa la verificación en dos pasos (2FA)** en Epic, Steam, Discord y tu correo.

Qué guarda en tu navegador: ajustes, juegos reclamados/descartados, códigos que pegues, token de Epic cifrado y el registro local. Qué nunca guarda: contraseñas ni cookies en claro.

## Capturas

Popup de la v1.4.5 con datos de ejemplo (sin datos personales):

| Juegos gratis | Ajustes y sesiones | Seguridad y permisos |
|---|---|---|
| ![Pestaña Juegos gratis](docs/capturas/juegos-gratis.png) | ![Pestaña Ajustes con fuentes y sesiones](docs/capturas/ajustes.png) | ![Sección Seguridad y permisos](docs/capturas/seguridad.png) |

- **Juegos gratis:** tarjetas con portada, tienda, vencimiento y botones Reclamar / «Ya lo tengo»; lo ya poseído sale marcado «✅ En la biblioteca».
- **Ajustes:** las 15 fuentes con su estado de sesión (🟢 iniciada · 🔴 falta, con «Iniciar sesión» · ⚪ sin cuenta/permiso) y secciones plegables.
- **Seguridad y permisos:** permisos revocables por fuente y registro local de dominios contactados.

## Limitaciones honestas

- Si una tienda cambia su página o API, su listado/reclamo puede fallar hasta actualizar la extensión; el popup indica el motivo y cae a abrir la página oficial.
- Epic, IndieGala y Prime pueden exigir captcha/verificación según la cuenta: es protección de la tienda, no un error.
- Prime Gaming requiere Amazon Prime activo. Varias promos de Nitro/apps exigen usuario nuevo, no haber tenido la suscripción en 12 meses o método de pago con renovación: la tarjeta lo dice.
- Discord Nitro y apps solo por **vías oficiales**: sin generadores, códigos filtrados ni automatización de Quests.
- Úsala con tu propia cuenta y respeta los términos de cada tienda.

## Descargo

Proyecto independiente de **JJSoftware**, **sin afiliación** con Epic Games, Valve/Steam, GOG, IndieGala, Amazon, Fanatical, Humble Bundle, Ubisoft, Microsoft/Xbox, Alienware, Discord, Spotify, Google, Crunchyroll, Proton, Netflix, GamerPower, GG.deals ni ninguna otra marca mencionada. Todas las marcas pertenecen a sus respectivos dueños.

## Licencia

[MIT](LICENSE) © 2026 JJSoftware.


## Novedades v1.4.7

- Tarjetas de juegos/promos reparadas: portada y título arriba, descripción y requisitos a ancho completo (antes el texto quedaba aplastado en una columna estrecha, sobre todo en Discord Nitro y Apps), botones en fila al final y «Ver más» en textos largos. Sin portada o si la imagen no carga, se muestra el icono de la fuente (💎 Nitro, 📱 Apps…) en vez de un cuadro vacío.

## Novedades v1.4.6

- Corregido el error CORS de Microsoft (`login.microsoftonline.com`): ese dominio y `account.live.com` entran en el permiso opcional de Microsoft/Xbox, la sonda de sesión ya no sigue redirects a login generando errores en la página de Errores, y ningún fetch sale a un dominio fuera de los patrones de su tienda. Si ya tenías concedido Microsoft, el popup te pedirá concederlo otra vez (permiso nuevo). 15 fuentes.

## Novedades v1.4.5

- Popup reordenado y compacto: sesiones en rejilla de 2 columnas, Ajustes en secciones plegables y filtros deslizable. 15 fuentes.
