# Spec 01 — Conexión y sesión
**Estado:** Implementada · **Depende de:** API desplegada (specs 02 y 11 del backend)

## Objetivo
Que la app hable con la API y que solo entre el personal con usuario activo, cada quien a las pantallas de su rol.

## Historias de usuario
- Como empleado quiero iniciar sesión con mi usuario para llegar a mi pantalla.
- Como administrador quiero que nadie entre a mis pantallas escribiendo la URL.

## Requisitos funcionales
- RF-01-01: En desarrollo, `/api` DEBE llegar al backend con el proxy de Angular (el backend no tiene CORS).
- RF-01-02: El login DEBE validar las credenciales con `GET /api/v1/gestik/auth/me`.
- RF-01-03: Cada petición a la API DEBE llevar `Authorization: Basic`.
- RF-01-04: Tras entrar: `Administrador` → `/admin/main`, `Vendedor` → `/seller/main`, `Técnico` → `/installer/main`.
- RF-01-05: Las rutas DEBEN protegerse con guards de sesión y de rol.
- RF-01-06: "Cerrar sesión" DEBE borrar las credenciales y volver a `/login`; la barra muestra el usuario real.
- RF-01-07: Los errores DEBEN mostrarse en español con el `mensaje` de `ErrorResponse`.
- RF-01-08: En Netlify, `/api/*` DEBE reenviarse al backend desde el mismo origen (sin CORS) y las rutas de Angular DEBEN funcionar al recargar.

## Reglas de negocio
- RN-01-01: `Administrador` entra a todo; `Vendedor` solo a `/seller`; `Técnico` solo a `/installer`.
- RN-01-02: Un 401 con sesión abierta la cierra. Un 403 solo avisa.
- RN-01-03: La contraseña no se registra en consola ni se guarda en `localStorage`.

## Contrato de la API
| Método | Ruta | Entrada | Respuesta OK | Errores |
|---|---|---|---|---|
| GET | `/api/v1/gestik/auth/me` | `Authorization: Basic` | 200 `{idUsuario, nombreUsuario, idRol, nombreRol}` | 401 |

## Criterios de aceptación
- CA-01-01: Credenciales válidas de cada rol llevan a su pantalla.
- CA-01-02: Credenciales inválidas muestran un mensaje y no navegan.
- CA-01-03: Sin sesión, `/admin/users` redirige a `/login`.
- CA-01-04: Un vendedor que abre `/admin/users` vuelve a su pantalla.
- CA-01-05: Recargar la página conserva la sesión; cerrar la pestaña la termina.
- CA-01-06: La consola no muestra la contraseña.
- CA-01-07: Con el servidor dormido, el botón sigue en "Entrando…" y no admite doble clic.
- CA-01-08: En la URL de Netlify el login funciona y recargar `/seller/main` no da 404.
- CA-01-09: Si el backend estaba dormido y la petición vence, se avisa que está arrancando y se puede reintentar.

## Fuera de alcance
Datos reales en las pantallas (specs 02 a 06), recuperar contraseña, JWT.

## Supuestos y preguntas abiertas
- S1: Las credenciales se guardan en `sessionStorage` (HTTP Basic obliga a reenviarlas). Riesgo: un XSS podría leerlas.
- S2: El proxy apunta a `https://gestik-backend.onrender.com`; se puede cambiar a `localhost:8080`.
- S3: El front se publica en Netlify, cuyo reenvío tiene un límite de espera menor que el arranque en frío de Render (1 a 2 minutos); por eso CA-01-09. Si estorba, la alternativa es CORS en el backend y llamar a Render directo.
- S4: Fecha de entrega y rúbrica por definirse.
- S5: No se usa Sonar en el front.
