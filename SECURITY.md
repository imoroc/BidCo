# Security Policy

## Versiones soportadas

| Versión | Soporte |
|---|---|
| `deploy` | Activa |
| `master` | Sin mantenimiento |

## Reportar una vulnerabilidad

No publiques vulnerabilidades explotables en issues públicos. Utiliza la función **Report a vulnerability** de la pestaña Security del repositorio.

Incluye:
- Descripción e impacto potencial.
- Pasos mínimos para reproducir el problema.
- Commit o versión afectados.
- Cualquier mitigación conocida.

## Controles del proyecto

- Dependabot para actualizaciones de dependencias.
- Análisis de código mediante la configuración predeterminada de CodeQL de GitHub.
- Secretos de ejecución suministrados mediante variables de entorno.
- CORS con orígenes permitidos configurables por variable de entorno y cabeceras de seguridad HTTP.
- JWT firmado con una clave externa al repositorio y con longitud mínima, con expiración y emisor verificados; se rechazan los cifrados o comprimidos.
- Revocación de tokens y sesiones al cambiar la contraseña, para usuarios, expertos y administración.
- Content Security Policy aplicada en la web y HSTS en la web y en la API.
- Límite de intentos de inicio de sesión por cuenta e IP, por cuenta y por IP (respuesta 429), con una IP que el cliente no puede falsificar, y mensaje de error único para credenciales incorrectas.
- Tamaño máximo en el cuerpo de todas las peticiones, para que nadie pueda agotar la memoria del servidor.
- Límites en los correos que se envían, por destinatario, por IP y en total.
- Registro de accesos y cambios delicados, sin contraseñas, tokens ni datos personales.
- Pujador y ganador enmascarados: la API no devuelve sus identificadores.
- Rutas no canónicas rechazadas, para que no esquiven permisos ni límites.
- Contraseña actual obligatoria para cambiar el correo o la contraseña y para eliminar la cuenta.
- Sesión de administración con cambio de identificador al autenticarse y protección CSRF mediante cabecera.
- Verificación de propiedad para operaciones sobre perfiles, cuentas de trabajadores y comentarios.
- Administración restringida a cuentas que no sean de experto, comprobadas en cada petición.
- Pujas validadas en el servidor (fecha, precio, saldo y creador) dentro de transacciones con bloqueo de fila.
- Cierre de subastas y sorteos idempotente, solo cuando el plazo ha terminado, y sorteos con `SecureRandom`.
- Subastas a ciegas: el importe máximo no se revela mientras están abiertas.
- Validación de imágenes subidas (tipo, tamaño y firma del archivo).
- DTO público separado para no exponer correo, dirección ni saldo del usuario.
- Swagger/OpenAPI desactivado por defecto y contenedor Docker sin usuario root.
- Contraseñas almacenadas con BCrypt, incluidas las cuentas de ejemplo de `database/schema_postgres.sql`.

## Limitaciones conocidas

- El token JWT se guarda en `localStorage` en el navegador, por lo que un fallo XSS permitiría robarlo. La CSP lo dificulta; una cookie `HttpOnly` reduciría más ese riesgo.
- `style-src` admite estilos en línea, que Angular necesita sin un nonce por respuesta.
- El registro indica si un nombre o un correo ya están en uso. Se limita a 5 altas por hora e IP.
- No hay segundo factor de autenticación, tampoco en la cuenta de administración.
- Las cuentas de demostración tienen la contraseña pública a propósito. No se pueden cambiar ni borrar, pero cualquiera puede pujar y publicar subastas con ellas; la administración puede retirarlas.
- Cerrar sesión borra el token del navegador, pero no lo invalida en el servidor: caduca a las 24 horas o al cambiar la contraseña.
- La cookie del panel de administración es de otro dominio y algunos navegadores la bloquean.
- Los límites viven en memoria: se reinician en cada despliegue y no se comparten entre instancias.
- `database/schema_postgres.sql` es solo para desarrollo y demos: elimina las tablas existentes y crea usuarios de ejemplo con contraseñas de demostración. Las cuentas de trabajo nacen con una aleatoria.

Las garantías anteriores describen los controles implementados en el código y el pipeline; no sustituyen una auditoría de seguridad independiente ni una revisión de la configuración del proveedor de despliegue.
