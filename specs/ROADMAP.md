# ROADMAP — GESTIK Frontend

| ID | Spec | Contenido | Modo | Estado |
|---|---|---|---|---|
| 01 | [conexion-sesion](01-conexion-sesion/spec.md) | Proxy, `HttpClient`, login, guards por rol, errores | Completo | Verificada |
| 02 | [productos](02-productos/spec.md) | Productos y categorías | ⚡ | Verificada |
| 03 | [personal](03-personal/spec.md) | Empleados, usuarios y roles | Completo | Verificada |
| 04 | [entregas](04-entregas/spec.md) | Catálogos, clientes, direcciones y alta del formato de entrega con PDF | Completo | Verificada |
| 05 | [ordenes-servicio](05-ordenes-servicio/spec.md) | Alta de orden con técnicos, panel del vendedor (órdenes y entregas: PDF, técnicos, cancelar) y panel del instalador con comprobante | Completo | Verificada |
| 06 | [edicion-folios](06-edicion-folios/spec.md) | Editar órdenes y entregas guardadas (`PUT`) en el mismo formulario; corregir cliente y dirección con aviso | Completo | Verificada |
| 07 | [historial-cambios](07-historial-cambios/spec.md) | Ver quién cambió qué y cuándo en cada folio (requiere la spec 16 del backend) | Completo | Verificada |
| 08 | [metricas](08-metricas/spec.md) | Dashboard con los datos que sí existen en la API (requiere la spec 17 del backend) | Completo | Verificada |

## Diferencias front ↔ API (resolver en su spec)

| Spec | El front hoy | La API |
|---|---|---|
| 02, 03 | Activar y desactivar registros | Solo baja lógica; los listados traen activos |
| 03 | Empleado y usuario en un solo formulario | Dos recursos: `/empleados` y `/usuarios` |
| 03 | Sucursales "Central" y "Norte" | "Sucursal Texcoco" y "Sucursal Plutarco" |
| 04 | El precio **ya incluye** IVA | El IVA se **suma** al subtotal → se adopta el de la API (2026-12-10) |
| 04, 05 | Cliente y dirección en texto libre | Pide `idCliente` e `idDireccion` existentes |
| 04, 05 | "Falta por pagar", "Llamada", "Tarjeta Credito" | "Anticipo", "Teléfono", "Tarjeta de Credito": cargar catálogos |
| 04, 05 | IVA en porcentaje (16) | Tasa decimal (0.16) |
| 05 | Soportes con descripción libre | `Fijo`, `Inclinable`, `Articulado`, `Pedestal`, `Techo` |
| 05 | El instalador captura un número de ticket | No existe ese campo → comprobante en archivo (spec 10 del backend) |
| 07 | Se pide un historial de cambios | No existe → spec 16 del backend (tabla, registro y `GET …/historial`) |
| 05, 08 | Estatus de orden (pendiente, completada, cancelada) | No existía → spec 17 del backend: `estatus` calculado (Completada = con comprobante) y listados `/canceladas`; las métricas se calculan en el front |
