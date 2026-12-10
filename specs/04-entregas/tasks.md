# Tareas — Spec 04 Entregas
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Catálogos desde la API (sucursales, empleados con sucursal, medios de contacto, métodos y estatus de pago, productos); controles por id; vendedor preseleccionado por sesión; carga, error y reintento; quitar los datos fijos (RF-04-01, 02; sugerencias de RF-04-05) → `feat(entregas): cargar catálogos desde la API [spec-04]`
- [x] T02 IVA sumado a la tasa 0.16 con redondeo half-up, totales marcados como estimados y validación de descuento ≤ subtotal, con pruebas de `calcularTotales` (RF-04-06; RN-04-01, 04) → `feat(entregas): calcular el IVA como la API [spec-04]`
- [x] T03 Cliente por teléfono (coincidencias, «Es otro cliente», correo) y dirección (elegir o nueva) (RF-04-03, 04; RN-04-03) → `feat(entregas): buscar o capturar cliente y dirección [spec-04]`
- [x] T04 Guardar: cliente → dirección → entrega sin duplicar al reintentar; `idProducto` por fila; importes del servidor; solo lectura y «Capturar otro» (RF-04-05, 07, 08, 10; RN-04-02, 05) → `feat(entregas): guardar el formato de entrega en la API [spec-04]`
- [x] T05 PDF con la entrega guardada: «Imprimir» solo después de guardar y etiqueta «IVA (16 %)» (RF-04-09) → `feat(entregas): imprimir el PDF con el folio real [spec-04]`
- [ ] T06 Verificar CA-04-01…10 en el navegador contra la API, registrar el resultado y dar de baja los datos de prueba (S4)
