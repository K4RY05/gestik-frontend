# Tareas — Spec 06 Edición de folios
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 `ClienteDireccion`: `precargar()` y corrección del cliente (con aviso de folios afectados) y «Editar dirección» (se guarda como nueva solo si cambió), en los dos formularios (RF-06-04, 10…12; RN-06-05) → `feat(clientes): corregir datos del cliente y la dirección con aviso [spec-06]`
- [ ] T02 Panel «Editar», rutas con `:id` y edición de la orden: carga, responsables de la sucursal, fecha, `PUT` y técnicos solo si cambian, solo lectura y PDF (RF-06-01…03, 05, 07…09; RN-06-01…04) → `feat(ordenes): editar órdenes de servicio guardadas [spec-06]`
- [ ] T03 Edición de la entrega: carga, vendedor de la sucursal, fecha, `PUT` sin tocar `localStorage`, solo lectura y PDF (RF-06-02, 03, 06…09) → `feat(entregas): editar entregas guardadas [spec-06]`
- [ ] T04 Verificar CA-06-01…10 en el navegador contra la API, registrar el resultado y dar de baja los datos de prueba
