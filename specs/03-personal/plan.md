# Plan — Spec 03 Personal
**Spec:** [spec.md](spec.md) · **Patrón:** el de `admin/products` (spec 02)

## Archivos
| Archivo | Cambio |
|---|---|
| `admin/users/users.ts` | `HttpClient` en lugar de los arreglos fijos. Tipos con los nombres de los DTO: `Empleado` (`EmpleadoDTO` + `activo`, que sale de en cuál lista viene, como en productos), `Rol`, `Sucursal`. Un objeto aparte para el formulario (`FormularioPersonal`: nombre, correo, idSucursal, idRol, nombreUsuario, password). Alta, edición y Activar/Desactivar según RF-03-03…05. |
| `admin/users/users.html` | Campos del DTO; columna de rol con `nombreRol`; filtros con sucursales y roles de la API; estados de carga y error con «Reintentar»; campo Correo; sin campo Estatus, sin botón ni modal de Eliminar; «Desactivar» deshabilitado en la fila propia. |
| `admin/users/users.spec.ts` | Pruebas con `HttpTestingController`: carga y error, orden de llamadas del alta, compensación si falla el usuario, edición sin contraseña, activar/desactivar, validaciones y fila propia. |

## Decisiones
- Las llamadas van en el componente, como en productos: es el único que las usa.
- Los avisos de error los pone el interceptor de la spec 01; el componente no los repite. El de la compensación (`DELETE` del empleado) tampoco se muestra aparte: el usuario ya vio el error que importa.
- La fila propia se detecta comparando `idUsuario` con `Sesion.usuario().idUsuario`.
- Validación de RN-03-01 en un getter (`datosValidos`), igual que `precioValido` en productos. El patrón del usuario es el de la API: `^[A-Za-z0-9._-]{3,50}$`.
- Al cerrar el formulario se borra la contraseña (RN-03-04): se reemplaza el objeto completo.

## Riesgos
- Si Render no tiene la spec 14, `GET /empleados/inactivos` responde 401/404 y la pantalla mostrará el error de carga. Se verifica el despliegue antes de probar.
