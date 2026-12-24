# Decisiones técnicas y limitaciones conocidas

## Fechas y zona horaria

- La fecha de cierre de subastas y sorteos es un `Instant` (columna `TIMESTAMP WITH TIME ZONE`): se cierra a una hora
  exacta. La de inicio sigue siendo un día (`LocalDate`).
- Al crear una subasta o un sorteo, la fecha de cierre puede llegar como día (`2026-12-01`, cierra al acabar ese día),
  como fecha y hora sin zona (se interpreta en la zona de la aplicación) o como instante con zona (`FechasCierre`).
- Todas las comprobaciones de «hoy» y «ahora» usan el reloj único de `AppClockConfig`, cuya zona se configura con
  `app.timezone` (variable `APP_TIMEZONE`, por defecto `Europe/Madrid`). Así no dependen de la zona del servidor.
- Las marcas de tiempo de pujas y participaciones (`fecha`) son informativas y no intervienen en el cierre.

## Límite de intentos (`LoginRateLimiter`)

- Cuenta los intentos fallidos por usuario e IP en una ventana de 15 minutos (máximo 5) y protege el inicio de
  sesión, el de administración, el cambio de contraseña y de correo, y el borrado de la cuenta.
- Además cuenta los de cada cuenta sumando todas las IP (máximo 50), para un ataque repartido. Es alto a propósito:
  un tope bajo permitiría a cualquiera bloquear el acceso de otra persona fallando a posta. No se aplica a una IP desde
  la que se haya entrado bien en esa cuenta en los últimos 30 días, así que un ataque no deja fuera a su dueño.
- El intento se cuenta antes de comprobar la contraseña, en un solo paso. Contarlo después dejaba pasar un aluvión
  de peticiones simultáneas, porque ninguna había fallado todavía.
- El estado vive **en memoria** del proceso: se reinicia en cada despliegue o reinicio y no se
  comparte entre instancias. Con varias instancias del backend, cada una llevaría su propia cuenta
  y el límite efectivo sería mayor.
- Si se escala a varias instancias habría que moverlo a un almacén compartido (Redis o una tabla
  en PostgreSQL) o a un limitador en el proxy.

## IP del cliente (`IpClienteFilter`)

- Todos los límites dependen de la IP, y `X-Forwarded-For` la escribe en parte el cliente: el proxy añade su valor
  detrás del que llegue. Con `forward-headers-strategy=framework`, Spring tomaba el primero, así que bastaba cambiar
  esa cabecera en cada petición para no agotar nunca un límite.
- Ahora se usa la cabecera que el proxy sobrescribe siempre. En Render, detrás de Cloudflare, es `CF-Connecting-IP` y
  se activa sola (variable `RENDER`, que define la plataforma). En otro proveedor se indica en `CLIENT_IP_HEADER`;
  poner ahí una cabecera que el proxy no sobrescriba reabriría el problema.
- Sin ella se usa la que resuelve Tomcat (`native`), que recorre `X-Forwarded-For` desde el final.
- De una IPv6 se toma el prefijo /64, lo que recibe cada conexión: la dirección completa se puede cambiar a voluntad.

## Rutas canónicas (`RutaCanonicaFilter`)

- Los permisos y los límites comparan el texto de la URL, pero Spring la decodifica y le quita los parámetros `;x=1`
  antes de elegir el controlador. `/recargar-sald%6f` llegaba al controlador sin pasar por su límite.
- Se responde 400 a cualquier ruta con caracteres fuera de letras, números, `.`, `_` y `-`. Una ruta nueva no puede
  llevar texto libre en la URL: va en la consulta o en el cuerpo.

## Tamaño de las peticiones (`LimiteCuerpoFilter`)

- El cuerpo de cualquier petición se limita a 64 kB, salvo en las dos rutas que reciben una imagen (8 MB). Tomcat y
  Spring no limitan los JSON, que se leen enteros en memoria: una sola petición de decenas de megabytes, sin sesión,
  podía dejar sin memoria al servidor.
- El filtro va antes que cualquiera que lea el cuerpo. `FormContentFilter` de Spring, que lee los formularios de `PUT`,
  `PATCH` y `DELETE` antes que los permisos, está desactivado porque la API no los usa.
- Si aun así se agotara la memoria, la máquina virtual termina (`ExitOnOutOfMemoryError`) y la plataforma la reinicia,
  en lugar de seguir a medias.

## Correos (`EnvioCorreo`)

- Se envían en segundo plano con dos hilos y una cola de 200. Antes iban al grupo de hilos común, con una cola sin
  límite.
- Los avisos de subastas tienen un tope de 100 al día para que siempre quede cupo del proveedor para recuperar la
  contraseña y verificar el correo. De una misma subasta se avisa como mucho cada 30 minutos de que han superado la puja.
- Recuperar la contraseña admite tres enlaces por correo cada 30 minutos, lo que duran. Al pasarse no se avisa y los ya
  enviados siguen valiendo: responder 429 o anularlos permitía impedir que otra persona recuperara su cuenta.
- Un enlace de verificación guarda el correo al que se envió y solo vale para ese.

## Cuentas de demostración (`CuentasDemo`)

- Los nombres de `CUENTAS_DEMO` identifican cuentas con contraseña pública. Se puede pujar y crear subastas con ellas,
  pero no cambiar sus datos, su contraseña o su privacidad, ni borrarlas: cualquiera dejaría sin acceso a los demás.
- `POST /api/usuarios/demo` entra en la primera que exista, sin que la web lleve escrita la contraseña.
- Cerrar sesión no invalida el token en el servidor: subir la versión de la cuenta echaría a todos los que la comparten.

## Quién puja y quién gana

- La API no devuelve identificadores de otros pujadores ni del ganador. Con ellos y el perfil público se podía saber
  qué puja cada persona, también si había pedido ser anónima. Se muestra la inicial («j***») o «Anónimo».
- Cada persona consulta lo que ha ganado en `GET /api/usuarios/{id}/ganados`, que solo responde a su dueño.

## Puntos por crear subastas

- Crear una subasta da 50 puntos y cancelarla los quita. Si ya se han gastado no se puede cancelar: crear, gastar y
  cancelar los conseguía sin límite. Además hay un máximo de 10 subastas al día y una duración de entre 1 hora y 90 días.
- Dos cuentas de la misma persona aún pueden pasarse puntos ganándose subastas entre ellas. No hay dinero real, así que
  se acepta; impedirlo exigiría verificar la identidad.

## Límite general de peticiones (`RateLimitFilter`)

- Filtro que cuenta las peticiones a `/api/*` por IP en ventanas fijas. Se ejecuta después de CORS
  y antes del filtro JWT, así que el `429` (con cabecera `Retry-After`) llega legible al navegador.
- Tope general de 300 peticiones por minuto y topes propios más estrictos: registro (5 por hora),
  pujas de subasta y de sorteo (30 por minuto), recarga de saldo (10 por hora) y creación de
  subastas, que sube imágenes (10 por hora). Las rutas que envían correos tienen además un tope diario. Solo el
  preflight `OPTIONS` no cuenta.
- Se ajusta con `RATE_LIMIT_GENERAL_PER_MINUTE` y se desactiva con `RATE_LIMIT_ENABLED=false`.
- Mismas limitaciones que `LoginRateLimiter`: estado en memoria, se reinicia al redesplegar y no se
  comparte entre instancias. Por IP solamente: varios usuarios tras una misma IP comparten cupo.
- Se usó un contador propio para no añadir una dependencia; si se escala a varias instancias, el
  siguiente paso es un almacén compartido o el limitador del proxy.

## Operación: salud e identificador de petición

- `IdPeticionFilter` da a cada petición un identificador que se guarda en el MDC (`idPeticion`), sale
  en cada línea de registro y se devuelve en la cabecera `X-Request-Id`. Si el cliente o el proxy ya
  envían uno de 8 a 64 caracteres (letras, números, `.`, `_`, `-`) se conserva; cualquier otro valor
  se descarta y se genera un UUID, para que no se puedan inyectar saltos de línea en los registros.
- Actuator solo expone `health`, sin detalles (`show-details=never`): sirve a un monitor externo o a
  la comprobación de salud de la plataforma sin filtrar información interna. `GET /actuator/health`
  es la única ruta pública de `/actuator`; el resto cae en el «denegar por defecto» del `JwtFilter`.
- `GET /api/ping` se mantiene: lo usa `keep-alive.yml` y además hace una consulta real a la base. El resultado se
  reutiliza 15 segundos: hay cuatro conexiones y una consulta por petición permitía ocuparlas todas desde fuera.
- El registro `seguridad` anota los accesos (correctos, fallidos y bloqueados), las altas de trabajadores y los límites
  alcanzados, con la IP. De lo que alguien teclea como cuenta solo guarda el inicio de un hash.
- Logs en JSON: el perfil `json` (`SPRING_PROFILES_ACTIVE=json`) activa el formato ECS nativo de Spring
  Boot, sin dependencias nuevas. Cada línea es un JSON con el mensaje, el nivel y el `idPeticion` del MDC,
  que los agregadores (Grafana Loki, Datadog, etc.) indexan sin configurar patrones. Por defecto se
  mantiene el formato de texto, que es más legible en local.
- Pendiente: seguimiento de errores (Sentry) y sustituir `keep-alive.yml` por un monitor externo o un
  plan sin suspensión.

## CSP del frontend (`vercel.json`)

- Se aplica (`Content-Security-Policy`), no solo avisa. Orígenes permitidos: el propio sitio, la API en Render y las
  imágenes de Cloudinary (más `data:` y `blob:` para las vistas previas de imagen).
- Cloudinary está también en `connect-src`: el service worker pide las imágenes con `fetch`, y esas peticiones se
  rigen por esa directiva y no por `img-src`.
- El servidor de las pruebas e2e envía las mismas cabeceras que `vercel.json`, así que un recurso bloqueado las rompe.
- `style-src` mantiene `'unsafe-inline'` porque Angular inserta los estilos de los componentes en
  elementos `<style>`. Quitarlo exige un nonce (`ngCspNonce`) que Vercel no genera con un sitio estático.
- El build de producción inserta un `<script>` en línea (Beasties) que activa el CSS no crítico; con
  `script-src 'self'` solo, en modo estricto quedaría bloqueado y los estilos principales no se aplicarían.
  Se permite por su hash SHA-256 en `script-src` (se mantiene el CSS crítico en línea, que mejora el primer
  pintado). `npm run csp:comprobar` lo verifica tras el build en el CI: falla si el hash deja de coincidir
  con el script real (por ejemplo, al subir Angular) o si aparece un manejador `on…=` en `index.html`.
  Si falla, se copia el hash nuevo que muestra el error a `frontend/vercel.json`.
- `Cross-Origin-Opener-Policy: same-origin` ya se aplica. HSTS lo añade Vercel en su dominio.

## Sesiones y arranque en el frontend

- **La sesión se abre con el perfil ya cargado** (`Autenticacion.abrirSesion`): ninguna vista ve un token sin usuario. Si el perfil falla, no se guarda nada.
- **Se comparte entre pestañas** cuando se marca «Recordarme»: al cerrarla en una, las demás salen de las páginas privadas.
- **Administración**: la cookie no se puede leer desde la web, así que tras recargar se pregunta a `GET /api/admin/sesion`. La API está en otro dominio y Safari o el modo incógnito descartan esa cookie; el acceso lo detecta y explica cómo permitirla. Se evitaría sirviendo la API desde un subdominio propio.
- **Arranque en frío**: Render duerme el servidor. Al abrir la web se llama a `/api/ping`; si tarda más de 3,5 s aparece un aviso que no bloquea la página. Las lecturas se repiten hasta 90 s; las peticiones que modifican datos, nunca.
- **Enlaces del correo**: el token se quita de la barra de direcciones y del historial nada más leerlo.
- **`/.well-known/security.txt` caduca el 2027-12-01**: hay que renovar `Expires` antes de esa fecha.

## Revocación de sesiones de usuario

- Cada cuenta tiene una `token_version` (columna `usuario.token_version`, migración V5). El JWT de usuario
  lleva esa versión en el claim `tv`, y `JwtFilter` la compara en cada petición autenticada con la de la base
  de datos (una consulta por clave primaria). Si no coinciden, o la cuenta ya no existe, responde 401 y el
  frontend cierra la sesión.
- La versión sube al cambiar la contraseña, al restablecerla por correo y al eliminar la cuenta. Al cambiarla
  desde el perfil, la API devuelve un token nuevo para que el dispositivo actual no pierda la sesión; el resto
  quedan cerradas.
- Los tokens emitidos antes de la V5 no llevan `tv` y cuentan como versión 0, igual que todas las cuentas
  existentes: nadie pierde la sesión al desplegar.
- No se acortó la vida del JWT (24 h) porque, sin *refresh token*, obligaría a volver a entrar a mitad de
  una subasta. Con la revocación cubierta, acortarla solo tiene sentido junto a una renovación silenciosa.
- Trabajadores y expertos usan el mismo mecanismo (`trabajador.token_version`, migración V8). La consulta exige además
  que la cuenta conserve el rol del token.

## Biblioteca de JWT

- Se usa Nimbus JOSE+JWT. JJWT 0.13 tiene un fallo sin versión corregida (CVE-2026-142242): al descomprimir un token
  cifrado no limita el tamaño y puede agotar la memoria. No era aprovechable aquí, pero mantenía abierta la alerta.
- `JwtUtil` solo lee tokens firmados, con el algoritmo HMAC que corresponde a la longitud de `JWT_SECRET` (HS256, HS384
  o HS512). No se fía del que declara el token. El formato es el mismo, así que el cambio no cerró ninguna sesión.

## Sesión de administración persistente (Spring Session JDBC)

- La sesión del panel de administración (`HttpSession`, atributo `adminId`) se guarda en PostgreSQL con
  Spring Session JDBC en lugar de en la memoria de Tomcat: sobrevive a reinicios y redespliegues y es válida si
  hay varias instancias de la API. Se mantiene el modelo actual (cookie de sesión, cabecera CSRF en el filtro y
  expiración por inactividad de 30 minutos); solo cambia dónde se almacena.
- Las tablas `spring_session` y `spring_session_attributes` las crea Flyway (V6, esquema oficial de
  `spring-session-jdbc`), con `spring.session.jdbc.initialize-schema=never`. Spring borra las caducadas cada minuto.
- El nombre de la cookie pasa de `JSESSIONID` a `SESSION`: las sesiones abiertas en el momento del despliegue se
  pierden una vez y el administrador tiene que volver a entrar.
- La sesión se contrasta con la cuenta en cada petición: tiene que seguir siendo de administración, no de experto, y no
  haber cambiado de contraseña. Antes bastaba con que la sesión existiera, y un experto podía abrir una y dar de alta
  administradores.
- Se crea al acertar la contraseña, no antes: cada intento fallido dejaba una fila. `POST /api/admin/logout` la borra.
- Solo el panel de administración usa sesiones: el resto de la API es sin estado (JWT), así que la tabla solo
  recibe filas cuando un administrador inicia sesión.

## Cobertura de pruebas del backend (JaCoCo)

- El CI publica en el resumen de la ejecución la cobertura medida (líneas, ramas e instrucciones, y líneas por
  paquete) y sube el informe HTML como artefacto (`cobertura-backend`, 14 días).
- `mvn verify` falla si la cobertura de líneas del conjunto baja de `jacoco.minimo.lineas` (propiedad del
  `pom.xml`, hoy 0,48). Se fijó unos 2,6 puntos por debajo de lo medido el 11-nov-2026 (50,6 %) para no romper
  el CI por pequeñas variaciones. La regla es no bajarlo: cuando la cobertura suba de forma sostenida, se sube el mínimo.
- El número incluye código generado (las implementaciones de MapStruct, hoy al 0 %) y las clases de DTO, así que
  infravalora la cobertura de la lógica. Excluirlos cambiaría la medición y exige fijar de nuevo el mínimo con el
  dato real, por eso no se ha hecho aquí.
- Es un suelo contra regresiones, no una medida de calidad: no dice si las pruebas comprueban lo importante.

## Saldo retenido en las subastas a ciegas

- Cada puja guarda en `puja.importe_retenido` lo que tiene retenido (migración V7). Al devolverse o cobrarse pasa a 0,
  así que no se puede devolver dos veces.
- Antes solo retenía saldo la puja que pasaba a liderar. Como las demás se aceptaban sin mirar el saldo, probando
  importes se podía deducir la puja máxima: con saldo 0, una puja aceptada significaba «no lidera» y un «Saldo
  insuficiente», «lideraría». Ahora toda puja a ciegas exige saldo y lo retiene, y la respuesta es la misma lidere o no.
- El precio de esa regla es que quien no gana tiene su saldo inmovilizado hasta el cierre. Es lo habitual en una
  subasta a sobre cerrado con fianza.
- A igual importe gana la primera puja.

## Avisos por correo de subastas

- Se avisa de dos hechos: «te han superado» (quien lideraba, cuando otra puja pasa a liderar una subasta normal)
  y «has ganado» (al cerrarse una subasta con pujas). Es lo que hace una casa de subastas grande: aviso de servicio
  ligado a una acción propia, no publicidad.
- En las subastas a ciegas no hay aviso de «te han superado»: confirmaría que otra puja es mayor. El de ganador sí,
  porque al cierre el resultado ya es público.
- Solo reciben avisos las cuentas con el correo verificado, nunca las anonimizadas (`@anonimo.invalid`) y solo si
  Brevo está configurado. No se avisa a quien se supera a sí mismo.
- El correo se envía tras confirmar la transacción (`afterCommit`), de modo que una puja rechazada o revertida no
  avisa a nadie. El envío es asíncrono y un fallo del proveedor se registra sin afectar a la puja ni al cierre.
- El nombre del artículo lo escribe un usuario: se escapa antes de ir dentro del HTML del correo.
- No hay ajuste para desactivarlos. Añadirlo exige una columna en `usuario` (migración nueva); queda para otra PR.

## Editar y cancelar la subasta propia

- El creador puede cambiar nombre, descripción y categoría, o retirar la subasta, solo mientras no tenga pujas ni
  haya cerrado. Una vez que alguien ha pujado, lo que se ofrece ya no puede cambiar. No se pueden tocar precio,
  fechas ni tipo.
- La comprobación y el cambio van bajo el mismo bloqueo de fila que las pujas: una puja simultánea no se cuela.
- Cancelar borra la subasta (no hay pujas) y los comentarios de expertos asociados, y devuelve los 50 puntos que
  dio crearla. La imagen se queda en Cloudinary: el servicio no tiene operación de borrado.
- En «Tus subastas» cada tarjeta abierta muestra «Editar» y «Cancelar subasta» (con confirmación). El listado no
  informa de si hay pujas, así que el botón se ofrece siempre y el servidor decide; si responde 409 se explica el
  motivo. Evita una consulta extra por tarjeta; se puede afinar añadiendo un indicador a la respuesta del listado.

## Moderación de subastas

- La administración puede retirar una subasta (`POST /api/admin/subastas/{id}/retirar`, con un motivo obligatorio de
  hasta 500 caracteres). Las cuentas de experto no pueden abrir sesión de administración.
- Se borra, no se oculta: ocultar exige una migración y tocar todas las consultas de listados. El registro de quién
  la retiró y por qué queda en el log del servidor (el motivo va sin saltos de línea, para evitar inyección en el
  registro). Si se quiere conservar el histórico, es una PR aparte con migración.
- A diferencia del creador, la administración puede retirar una subasta con pujas: se devuelve el saldo retenido a
  cada pujador que aún lo tuviera (en una normal, solo a quien lideraba; a ciegas, a todos), se borran pujas y comentarios y se retiran al creador los
  50 puntos de crearla. Si ya tiene ganador no se puede (409): los puntos ya se repartieron y el resultado es definitivo.
- Se avisa por correo al creador (con el motivo, escapado) y a quien recupera saldo (con el importe devuelto), con las
  mismas reglas que los demás avisos: solo cuentas verificadas y tras confirmar la transacción.
- En la administración, «Moderar subastas» busca por nombre (primeros 12 resultados) y pide el motivo antes de confirmar.

## Historial de pujas
- `GET /api/pujas/historial/{subastaId}` es público y devuelve las 20 pujas más altas (importe y fecha), no el identificador del pujador: así el historial no permite enlazar a una persona con sus pujas en otras subastas.
- El pujador se muestra con la inicial y asteriscos («M***»). Quien activó «pujar de forma anónima» aparece como «Anónimo».
- En una subasta a ciegas el historial no se publica hasta que termina el plazo, igual que `/pujas/mayor`; después se muestra con el mismo enmascarado.
- La ficha de las subastas normales lo recarga cada vez que el flujo en directo informa de un precio nuevo.
- La fecha de la puja se guarda como día (sin hora), de modo que el orden entre pujas del mismo día lo da el importe.
