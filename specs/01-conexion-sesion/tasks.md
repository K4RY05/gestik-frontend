# Tareas 01 — Conexión y sesión
Rama: `spec/01-conexion-sesion`, desde `master`.

- [x] T00 Rama y commit de las specs → `docs(spec): especificación y plan de conexión y sesión [spec-01]`
- [x] T01 `allowBuilds`, prueba obsoleta de `app.spec.ts`; `pnpm install`, build y test en verde → `chore: dejar el proyecto compilando [spec-01]`
- [x] T02 Proxy de desarrollo (RF-01-01) → `chore(api): proxy de desarrollo hacia el backend [spec-01]`
- [x] T03 `Sesion`, interceptor y guard, con pruebas (RF-01-03, 05, 07; RN-01-01…03) → `feat(sesion): sesión, cabecera Basic y permisos por rol [spec-01]`
- [x] T04 Login real (RF-01-02, 04; CA-01-07, 09) → `feat(login): iniciar sesión contra la API [spec-01]`
- [x] T05 Navbar (RF-01-06) → `feat(navbar): usuario real y cierre de sesión [spec-01]`
- [x] T06 `netlify.toml` (RF-01-08) → `chore(deploy): configuración de Netlify [spec-01]`
- [x] T07 Verificar CA-01-01…09 y registrar el resultado

## Resultado de la verificación
| CA | Resultado | Evidencia |
|---|---|---|
| CA-01-01, 04, 05, 06 | OK | Probado por el equipo en el navegador con un usuario de cada rol (2026-12-08) |
| CA-01-02 | OK | Proxy → 401; el equipo confirmó el aviso en pantalla |
| CA-01-03 | OK (prueba) | `sesion.spec.ts`: sin sesión el guard redirige a `/login` |
| CA-01-07 | OK (prueba) | `login.spec.ts`: un segundo envío se ignora |
| CA-01-08 | OK | https://gestik.netlify.app: despliegue automático desde el repositorio; `/login` carga directo y `/api` llega al backend (2026-12-09) |
| CA-01-09 | OK (prueba) | Un 504 muestra «El servidor está arrancando» |

`pnpm build` termina con avisos de presupuesto CSS y CommonJS; 20 pruebas pasan. Con Render dormido, la primera petición tardó 144 s.
