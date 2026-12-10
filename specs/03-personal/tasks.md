# Tareas — Spec 03 Personal
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Listar desde la API: empleados activos e inactivos, roles y sucursales; carga, error y reintento; filtros y tarjetas con datos reales; quitar datos fijos y el botón Eliminar (RF-03-01, 02, 06, 08) → `feat(personal): listar el personal desde la API [spec-03]`
- [x] T02 Alta y edición con el formulario único, correo y validaciones; compensación si falla el usuario (RF-03-03, 04, 07; RN-03-01, 02, 04) → `feat(personal): registrar y editar trabajadores contra la API [spec-03]`
- [x] T03 Activar y desactivar; el administrador no se desactiva a sí mismo (RF-03-05; RN-03-03) → `feat(personal): activar y desactivar trabajadores [spec-03]`
- [x] T05 Alta "todo o nada": consultar disponibilidad antes de escribir, crear usuario y luego empleado, compensar con la baja del usuario (RF-03-03, 04 modificados; requiere la spec 15 del backend desplegada) → `fix(personal): no crear nada si el usuario no está disponible [spec-03]`
- [x] T04 Verificar CA-03-01…09 en el navegador contra la API y registrar el resultado

## Resultado de la verificación
Verificado por el equipo el 2026-12-09 en `localhost:4200` contra la API en Render (specs 14 y 15 del backend desplegadas).

| CA | Resultado | Evidencia |
|---|---|---|
| CA-03-01 | OK | Navegador: empleados activos e inactivos de la API, con usuario, rol (el anterior en los inactivos), sucursal y estatus |
| CA-03-02 | OK | Navegador: filtros con las sucursales y roles de la API |
| CA-03-03 | OK | Navegador: alta de un trabajador de prueba; sigue al recargar y entra con su usuario |
| CA-03-04 | OK | Navegador, tras T05: usuario repetido (activo y dado de baja) → aviso, formulario abierto y nada creado. Con la versión de T02 quedaba un empleado inactivo sin acceso; se corrigió con T05 y la spec 15 del backend |
| CA-03-05 | OK | Navegador: correo y rol editados; con contraseña en blanco sigue entrando con la anterior |
| CA-03-06 | OK | Navegador: Desactivar → Inactivo y sin acceso; Activar → entra con su contraseña de antes |
| CA-03-07 | OK | Navegador: «Desactivar» deshabilitado en la fila propia |
| CA-03-08 | OK | Navegador: `josé` y contraseña de 7 caracteres no dejan guardar; también en `users.spec.ts` |
| CA-03-09 | OK (prueba automática) | `users.spec.ts`: con la carga fallida muestra «No pudimos cargar al personal» y «Reintentar» la recupera; no se forzó la falla en el navegador |

El único empleado sin acceso que dejó la prueba de T02 lo borró el equipo directamente en la BD (borrado físico) el 2026-12-09 (spec S5).
