# Tareas — Spec 03 Personal
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Listar desde la API: empleados activos e inactivos, roles y sucursales; carga, error y reintento; filtros y tarjetas con datos reales; quitar datos fijos y el botón Eliminar (RF-03-01, 02, 06, 08) → `feat(personal): listar el personal desde la API [spec-03]`
- [x] T02 Alta y edición con el formulario único, correo y validaciones; compensación si falla el usuario (RF-03-03, 04, 07; RN-03-01, 02, 04) → `feat(personal): registrar y editar trabajadores contra la API [spec-03]`
- [x] T03 Activar y desactivar; el administrador no se desactiva a sí mismo (RF-03-05; RN-03-03) → `feat(personal): activar y desactivar trabajadores [spec-03]`
- [x] T05 Alta "todo o nada": consultar disponibilidad antes de escribir, crear usuario y luego empleado, compensar con la baja del usuario (RF-03-03, 04 modificados; requiere la spec 15 del backend desplegada) → `fix(personal): no crear nada si el usuario no está disponible [spec-03]`
- [ ] T04 Verificar CA-03-01…09 en el navegador contra la API y registrar el resultado

## Resultado de la verificación
| CA | Resultado | Evidencia |
|---|---|---|
