# Tareas — Spec 04 Entregas
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Catálogos desde la API (sucursales, empleados con sucursal, medios de contacto, métodos y estatus de pago, productos); controles por id; vendedor preseleccionado por sesión; carga, error y reintento; quitar los datos fijos (RF-04-01, 02; sugerencias de RF-04-05) → `feat(entregas): cargar catálogos desde la API [spec-04]`
- [x] T02 IVA sumado a la tasa 0.16 con redondeo half-up, totales marcados como estimados y validación de descuento ≤ subtotal, con pruebas de `calcularTotales` (RF-04-06; RN-04-01, 04) → `feat(entregas): calcular el IVA como la API [spec-04]`
- [x] T03 Cliente por teléfono (coincidencias, «Es otro cliente», correo) y dirección (elegir o nueva) (RF-04-03, 04; RN-04-03) → `feat(entregas): buscar o capturar cliente y dirección [spec-04]`
- [x] T04 Guardar: cliente → dirección → entrega sin duplicar al reintentar; `idProducto` por fila; importes del servidor; solo lectura y «Capturar otro» (RF-04-05, 07, 08, 10; RN-04-02, 05) → `feat(entregas): guardar el formato de entrega en la API [spec-04]`
- [x] T05 PDF con la entrega guardada: «Imprimir» solo después de guardar y etiqueta «IVA (16 %)» (RF-04-09) → `feat(entregas): imprimir el PDF con el folio real [spec-04]`
- [x] T07 Corregir lo encontrado al verificar: estimado negativo con descuento mayor al subtotal (y anticipo marcado en rojo por eso), botones deshabilitados que se veían activos, aviso de «cliente nuevo» que seguía tras guardar → `fix(entregas): estimado sin negativos y botones deshabilitados visibles [spec-04]`
- [x] T06 Verificar CA-04-01…10 en el navegador contra la API, registrar el resultado y dar de baja los datos de prueba (S4)

## Resultado de la verificación
Verificado el 2026-12-10 en `localhost:4200` contra la API en Render: el usuario recorrió la lista completa en el navegador («funcionó todo perfectamente») y después Claude repitió un envío y revisó la BD a través de la API con el usuario vendedor `amartinezh`.

| CA | Resultado | Evidencia |
|---|---|---|
| CA-04-01 | OK | Navegador: sucursales («Sucursal Texcoco»… y las 3 que agregó el administrador), medios (Mostrador, WhatsApp, Teléfono, Facebook, Correo), métodos («Tarjeta de Credito», Cheque…), estatus (Pagado, Anticipo, Sin pagar); vendedor Ana Martínez y Sucursal Texcoco preseleccionados |
| CA-04-02 | OK | Usuario: Carlos Ramírez Soto con sus direcciones; `GET /entregas` → TX-0009, Domicilio, dirección 1, 1 × NB-X200, IVA 32.00, total 231.99 |
| CA-04-03 | OK | Usuario: ZZ-prueba-1 creado con dirección y entrega TX-0010; Claude: ZZ-prueba-2 → TX-0012; `GET /clientes?telefono=` → un solo cliente con una dirección en ambos casos |
| CA-04-04 | OK | `GET /entregas` → TX-0011 (Sucursal): `idDireccion` nulo, `sucursalEntrega` «Sucursal Texcoco» |
| CA-04-05 | OK | TX-0012: (801.09 − 1.09 + 99.99) × 0.16 = 143.9984 → IVA 144.00, total 1043.99, saldo 743.99, iguales al estimado; folio TX por la sucursal de Ana. Las 7 entregas activas recalculadas desde su detalle coinciden con la API |
| CA-04-06 | OK (prueba automática) | `delivery.spec.ts`: tras un 400 en `POST /entregas`, el reintento solo envía la entrega con los ids ya creados. En la BD no hay teléfonos duplicados |
| CA-04-07 | OK | Navegador: descuento 900 > subtotal → campo en rojo y faltante; con T07 el estimado queda en 0 en lugar de negativo |
| CA-04-08 | OK | Usuario: PDF con folio real e «IVA (16 %)»; navegador: «Imprimir» deshabilitado antes de guardar (con T07 se ve apagado) |
| CA-04-09 | OK (prueba automática) | `delivery.spec.ts`: carga fallida → «No pudimos cargar los catálogos» y «Reintentar» la recupera |
| CA-04-10 | OK | `pnpm build` y `pnpm test` (55 pruebas) |

Observaciones de la BD: el contador de Texcoco va en 11; TX-0007 y TX-0008 no aparecen en entregas ni órdenes activas (registros dados de baja o intentos rechazados por la BD). La clienta «Karina Pozos Cabrera» (id 301) existe sin dirección ni entrega, posible alta a medias (S3).
