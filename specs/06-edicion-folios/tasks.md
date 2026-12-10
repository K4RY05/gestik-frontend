# Tareas — Spec 06 Edición de folios
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 `ClienteDireccion`: `precargar()` y corrección del cliente (con aviso de folios afectados) y «Editar dirección» (se guarda como nueva solo si cambió), en los dos formularios (RF-06-04, 10…12; RN-06-05) → `feat(clientes): corregir datos del cliente y la dirección con aviso [spec-06]`
- [x] T02 Panel «Editar», rutas con `:id` y edición de la orden: carga, responsables de la sucursal, fecha, `PUT` y técnicos solo si cambian, solo lectura y PDF (RF-06-01…03, 05, 07…09; RN-06-01…04) → `feat(ordenes): editar órdenes de servicio guardadas [spec-06]`
- [x] T03 Edición de la entrega: carga, vendedor de la sucursal, fecha, `PUT` sin tocar `localStorage`, solo lectura y PDF (RF-06-02, 03, 06…09) → `feat(entregas): editar entregas guardadas [spec-06]`
- [x] T04 Verificar CA-06-01…10 en el navegador contra la API, registrar el resultado y dar de baja los datos de prueba

## Verificación (2026-12-10, Edge contra la API de Render)

Datos de prueba: cliente ZZ-prueba-5 (701), dirección 501, órdenes TX-0016 (401) y TX-0017 (402), entrega TX-0018 (501); sesión de vendedor (amartinezh).

| CA | Resultado |
|----|-----------|
| CA-06-01 | ✅ «Editar» de TX-0016 abre `/seller/form/401` con folio, fecha, medio, responsable, fecha y hora, cliente, dirección, pantalla, material, soporte, IVA 16 %/16 %, pago, observaciones y técnico (Roberto Hernández) iguales a `GET /ordenes-servicio/401`. |
| CA-06-02 | ✅ Fecha 20→27/12, muro firme 1000→1200, material 1→2 y anticipo 500: un solo `PUT /ordenes-servicio/401`; el `GET` trae los cambios, el folio TX-0016 y la fecha de creación siguen iguales, total 2,155.98 y saldo 1,655.98, igual que el estimado. |
| CA-06-03 | ✅ Sin cambiar técnicos no hubo `PUT /tecnicos`; al agregar a Juan Pérez se envió `PUT /ordenes-servicio/401/tecnicos {"idEmpleados":[3,1]}` y el `GET` trae a los dos. |
| CA-06-04 | ✅ TX-0018: domicilio → sucursal (Sucursal Texcoco), cantidad 2→3 y descuento 50: solo `PUT /entregas/501`; el `GET` coincide (sin dirección, total 637.97 igual que el estimado, mismo folio y fecha) y `delivery.ultimos` no cambió. |
| CA-06-05 | ✅ 01/12/2026 se rechaza con «La fecha no puede ser anterior a hoy.» en la orden y en la entrega; TX-0001 (instalación 08/12) y PL-0002 (entrega 05/12) abren con la fecha válida y «Todo listo para guardar». |
| CA-06-06 | ✅ TX: Juan, Ana, Roberto y José; PL-0001 y PL-0002: María, Luis y Sofía (responsables y vendedores). |
| CA-06-07 | ✅ «Imprimir» tras editar TX-0016 muestra la fecha 27/12, muro 1,200, total 2,155.98, anticipo 500 y el técnico; `/seller/form/301` (cancelada) y `/seller/form/999999`, `/seller/delivery/999999` muestran «No encontramos…» con «Volver al panel» y Guardar deshabilitado. |
| CA-06-08 | ✅ En TX-0017 «Corregir datos» avisó «Se actualizará en 3 folios»; `PUT /clientes/701` con el mismo teléfono y el `GET` trae nombre «ZZ-prueba-5 Corregido» y el correo nuevo. Cambiar el teléfono inicia otra búsqueda y cancela la corrección. |
| CA-06-09 | ✅ TX-0017, calle «Calle Prueba 55» y C.P. 56190: un `POST` crea la dirección 601 (colonia, ciudad y referencias iguales) y la orden la usa; TX-0016 sigue con la 501 y esta sigue activa para elegir. En TX-0016, «Editar dirección» y guardar sin cambios: solo `PUT /ordenes-servicio/401`. |
| CA-06-10 | ✅ `pnpm build` sin errores y `pnpm test` 86/86 (carga, `PUT`, técnicos solo si cambian, regla de fechas y orden de las correcciones). |

Bajas lógicas (204): órdenes 401 y 402, entrega 501, direcciones 501 y 601, cliente 701.
