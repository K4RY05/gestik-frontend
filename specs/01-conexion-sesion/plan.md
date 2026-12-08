# Plan 01 — Conexión y sesión

## Archivos a crear / modificar
| Archivo | Cambio |
|---|---|
| `proxy.conf.json` (nuevo), `angular.json` | Proxy de `/api` en `ng serve` |
| `netlify.toml` (nuevo) | Build, reenvío de `/api/*` y respaldo a `index.html` |
| `src/app/auth/sesion.ts` (nuevo) | Servicio `Sesion`, interceptor y guard |
| `src/app/app.config.ts` | `provideHttpClient(withInterceptors(...))` |
| `src/app/app.routes.ts` | Activar el guard con los nombres de rol de la API |
| `auth/login/login.ts` y `.html` | Login real; quitar los `console.log` |
| `shared/navbar/navbar.ts` | Usuario real y cierre de sesión |
| `pnpm-workspace.yaml` | Sustituir los textos de relleno de `allowBuilds` |
| `app.spec.ts` | Quitar la prueba del título que ya no existe |

## Modelo
`UsuarioSesion { idUsuario, nombreUsuario, idRol, nombreRol }`, igual que `UsuarioDTO`.

## Lógica
- **Entrar:** arma `Basic` (UTF-8, para acentos), llama a `/auth/me`; si responde 200 guarda cabecera y usuario en `sessionStorage` y navega según el rol. Un rol sin pantalla muestra un aviso y no guarda la sesión.
- **Interceptor:** agrega `Authorization` solo a URLs que empiezan con `/api/`. Con sesión abierta, un 401 la cierra y lleva a `/login`; los demás errores muestran un aviso con `ToastService`.
- **Mensajes:** `mensaje` de `ErrorResponse`; estatus 0, 502, 503 o 504 → "El servidor está arrancando. Espera un minuto y vuelve a intentar."
- **Guard:** sin sesión → `/login`; con un rol que no está en `data.roles` → su pantalla de inicio.
- **Navbar:** lee `Sesion` directamente (las 7 pantallas la usan sin atributos); se quitan `@Input usuario` y `onLogout`, que nadie usa.

## Decisiones técnicas
- Un solo guard para sesión y rol (alternativa: dos, sin beneficio).
- Un solo archivo `sesion.ts`; sin librerías nuevas.
- `sucursal` en la barra queda como está: `/auth/me` no la devuelve.
- `allowBuilds`: `true` para `esbuild`, `lmdb`, `msgpackr-extract` y `@parcel/watcher` (compilan binarios del build); `false` para `core-js` (solo imprime un anuncio).

## Riesgos
- El reenvío de Netlify puede vencer mientras Render despierta (S3).
- Ocultar rutas no protege datos: la autorización real es la del backend.
- La barra de métricas, formularios y listados sigue con datos de ejemplo hasta las specs 02 a 06.

## Verificación
| CA | Cómo |
|---|---|
| 01, 02, 04, 05, 06 | `pnpm start` en el navegador, con un usuario de cada rol |
| 03 | Abrir `/admin/users` sin sesión; prueba del guard |
| 07, 09 | Prueba con respuesta 504 simulada y bloqueo de doble envío |
| 08 | En la URL de Netlify, después de publicar (acción del equipo) |
