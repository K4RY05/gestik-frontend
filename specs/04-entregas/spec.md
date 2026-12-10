# Spec 04 — Entregas: catálogos, cliente, dirección y formato de entrega
**Estado:** Implementada · **Depende de:** spec 01 y specs 04, 05, 06, 07, 09 y 11 del backend (sin cambios en el backend)

## Objetivo
Que el "Formato de entrega" del vendedor (`/seller/delivery`) guarde en la API. Hoy usa catálogos fijos, cliente y dirección en texto libre y un IVA "incluido" que no coincide con el de la API, y lo que se guarda solo va a la consola. Al terminar, la entrega queda en la BD con folio real y el PDF se imprime con los datos que devolvió el servidor.

## Historias de usuario
- Como vendedor quiero buscar al cliente por teléfono y reutilizar sus datos y direcciones, para no capturarlos otra vez.
- Como vendedor quiero dar de alta un cliente o una dirección nuevos sin salir del formato.
- Como vendedor quiero ver el IVA y el total antes de guardar, y obtener al guardar el folio y los importes oficiales.
- Como vendedor quiero imprimir el PDF con el folio real.

## Análisis: diferencias front ↔ API ↔ BD
| Tema | Front hoy | API / BD | Decisión |
|---|---|---|---|
| IVA | Incluido en el precio, se desglosa (`TASA_IVA = 16`) | Se **suma**: `iva = round_half_up((subtotal − descuento + costoEnvio) × tasaIva, 2)`; `tasa_iva NUMERIC(5,4)` = 0.16 | Se adopta el de la API (decisión del usuario, 2026-12-10). Se envía `tasaIva: 0.16` |
| Totales | Los calcula el front | `subtotal`, `saldo`, `importe` → BD (trigger y columnas generadas); `iva`, `total` → API | El front muestra un **estimado** con la misma fórmula; tras guardar muestra los de la respuesta |
| Folio | "(New)" fijo | Trigger `siguiente_folio(id_vendedor)`: prefijo de la sucursal **del vendedor**, contador compartido con las órdenes de servicio | "(Nuevo)" hasta guardar; luego el de la respuesta |
| Cliente | Nombre, empresa y teléfono en texto | `idCliente` existente; `GET /clientes?telefono=`; `POST /clientes` (con `correo` opcional, destino del correo de la entrega) | Búsqueda por teléfono y alta en línea; se agrega el campo correo |
| Dirección | Texto libre | `idDireccion` activo **del mismo cliente** (lo valida la API y el trigger `validar_direccion_cliente`) | Elegir una de `GET /clientes/{id}/direcciones` o crearla con `POST` |
| Sucursales | "Texcoco", "Plutarco" fijas, por nombre | `GET /sucursales` → `idSucursal`, `nombre` ("Sucursal Texcoco", "Sucursal Plutarco"); sin dirección ni teléfono | Desde la API, por id |
| Vendedor | 3 empleados fijos | Empleado activo **con sucursal** (si no, 400) | `GET /empleados` filtrado a los que tienen sucursal; se preselecciona el del usuario en sesión (`idUsuario`) |
| Medio de venta | WhatsApp, Facebook, Llamada | `GET /medios-contacto`: Mostrador, WhatsApp, Teléfono, Facebook | Desde la API |
| Forma de pago | …, "Tarjeta Credito" | `GET /metodos-pago`: Efectivo, Transferencia, Tarjeta Debito, Tarjeta de Credito | Desde la API |
| Estatus de pago | Pagado, "Falta por pagar", Sin pagar | `GET /estatus-pago`: Pagado, **Anticipo**, Sin pagar; la API no exige coherencia con el anticipo | Desde la API; el ajuste automático anticipo ↔ estatus se conserva con esos nombres |
| Productos | 5 sugerencias sin precio | `GET /productos` (`idProducto`, `nombre`, `precio`); el detalle acepta `idProducto` nulo y precio libre | Sugerencias de la API; al elegir uno se llenan `idProducto` y precio; se puede escribir libre |
| Descuento | Se recorta al subtotal sin avisar | Mayor que el subtotal → 400 | Se valida y se avisa |
| Envío | 0 si es en sucursal | Se acepta en cualquier tipo | Se conserva: oculto y 0 en sucursal |
| Permisos | — | El vendedor puede leer todo (GET) y escribir en `/clientes/**` y `/entregas/**` | Sin cambios en el backend |

## Requisitos funcionales
- **RF-04-01:** Al abrirse, la pantalla DEBE cargar en paralelo sucursales, empleados, medios de contacto, métodos de pago, estatus de pago y productos, e indicar que está cargando. Si algo falla, lo dice y permite reintentar. No queda ningún dato fijo de catálogo en el componente.
- **RF-04-02:** **Vendedor y sucursal de salida:** el vendedor se elige entre los empleados que tienen sucursal y se preselecciona el que corresponde al usuario en sesión. Si no hay ninguno, se usa el último recordado (`localStorage`, ahora por id). La sucursal de salida se elige de la API; si no hay una recordada, se propone la del vendedor.
- **RF-04-03:** **Cliente:** al completar 10 dígitos en el teléfono se consulta `GET /clientes?telefono=`.
  - Con coincidencias, se listan (nombre y empresa) para elegir una. El cliente elegido se muestra en solo lectura con la opción "Es otro cliente" para capturar uno nuevo con ese teléfono.
  - Sin coincidencias, se capturan nombre (obligatorio, máx. 150), empresa (opcional, máx. 100) y correo (opcional, formato, máx. 120). El cliente se crea con `POST /clientes` al guardar.
- **RF-04-04:** **Dirección** (tipos Domicilio y Envío): con un cliente existente se cargan sus direcciones (`GET /clientes/{id}/direcciones`) para elegir una o "Nueva dirección". Una dirección nueva pide calle y número (máx. 150), colonia y ciudad (máx. 75), C.P. de 5 dígitos y referencias (opcional, máx. 250), y se crea con `POST /clientes/{id}/direcciones` al guardar.
- **RF-04-05:** **Productos:** las sugerencias vienen de `GET /productos`. Al elegir uno se llenan su precio y su `idProducto`. Si la descripción se escribe a mano o deja de coincidir, `idProducto` queda nulo. La fila conserva cantidad (≥ 1), descripción (máx. 150) y precio (≥ 0).
- **RF-04-06:** **Totales estimados:** mientras se captura se muestran subtotal, descuento, envío, IVA (16 %, sumado), total, anticipo y saldo con la fórmula de RN-09-05 del backend y redondeo *half-up* a 2 decimales, marcados como estimados hasta guardar.
- **RF-04-07:** **Guardar**, en este orden y sin repetir pasos ya hechos:
  1. Si el cliente es nuevo, `POST /clientes`.
  2. Si la dirección es nueva, `POST /clientes/{idCliente}/direcciones`.
  3. `POST /entregas` con `{tipoEntrega, fechaEntrega, observaciones, descuento, costoEnvio, tasaIva: 0.16, anticipo, idCliente, idVendedor, idMedioContacto, idSucursalSalida, idSucursalEntrega | null, idDireccion | null, idMetodo, idEstatusPago, detalle: [{idProducto | null, descripcion, cantidad, precioUnitario}]}`.

  Si falla un paso, se muestra el mensaje y el formulario queda como estaba. Los ids ya creados se conservan, así que reintentar no duplica al cliente ni la dirección.
- **RF-04-08:** Tras el 201, la pantalla muestra el folio, la fecha y los importes de la respuesta (`subtotal`, `iva`, `total`, `saldo`), no los estimados. El formulario queda en solo lectura con "Imprimir" y "Capturar otro".
- **RF-04-09:** **PDF:** "Imprimir" solo se habilita después de guardar. Usa la entrega devuelta por la API (folio, nombres de catálogos, dirección e importes) y cambia "I.V.A. incluido" por "IVA (16 %)".
- **RF-04-10:** "Capturar otro" limpia el formulario y conserva vendedor y sucursal de salida. Se conservan las ayudas actuales: avance, lista de faltantes, Enter para avanzar, atajos Hoy y Mañana, fila libre y "Pagó todo".

## Reglas de negocio
- **RN-04-01:** Las validaciones del formulario repiten las de la API (specs 06 y 09 del backend), para que un 400 sea la excepción: tipo y su destino (sucursal de entrega o dirección), fecha de entrega ≥ hoy, al menos un producto, descuento ≤ subtotal y anticipo ≤ total estimado. Los mensajes de la API se muestran en lenguaje claro (`mensajeError`).
- **RN-04-02:** El front no envía ni recalcula folio, fecha, subtotal, IVA, total, saldo ni importe. Lo guardado es siempre lo que devolvió el servidor.
- **RN-04-03:** No se modifican clientes ni direcciones existentes desde esta pantalla: solo se eligen o se crean.
- **RN-04-04:** El estatus de pago se propone según el anticipo (Sin pagar = 0; Anticipo = entre 0 y el total; Pagado = el total) y se puede cambiar. Si un nombre no está en el catálogo de la API, no se propone nada y se sigue pudiendo guardar.
- **RN-04-05:** En la consola no se registran el teléfono ni el correo del cliente.

## Contrato de la API
Rutas bajo `/api/v1/gestik`. Rol Vendedor o Administrador.

| Método | Ruta | Uso | OK | Errores |
|---|---|---|---|---|
| GET | `/sucursales` | `[{idSucursal, nombre, prefijoFolio, folioUltimo}]` | 200 | 401 |
| GET | `/empleados` | `[{idEmpleado, nombre, idSucursal, nombreSucursal, idUsuario, …}]` | 200 | 401 |
| GET | `/medios-contacto` | `[{idMedioContacto, nombre}]` | 200 | 401 |
| GET | `/metodos-pago` | `[{idMetodo, tipo}]` | 200 | 401 |
| GET | `/estatus-pago` | `[{idEstatusPago, nombre}]` | 200 | 401 |
| GET | `/productos` | `[{idProducto, nombre, precio, …}]` | 200 | 401 |
| GET | `/clientes?telefono=` | `[{idCliente, nombre, empresa, telefono, correo}]` | 200 | 400 |
| POST | `/clientes` | `{nombre, empresa?, telefono, correo?}` | 201 `MensajeResponse` | 400 |
| GET | `/clientes/{id}/direcciones` | `[{idDireccion, direccion, colonia, ciudad, cp, referencias, idCliente}]` | 200 | 404 |
| POST | `/clientes/{id}/direcciones` | `{direccion, colonia, ciudad, cp, referencias?}` | 201 `MensajeResponse` | 400 · 404 |
| POST | `/entregas` | ver RF-04-07 | 201 `MensajeResponse` con `EntregaDTO` | 400 · 409 |

## Criterios de aceptación
- **CA-04-01:** Los chips y combos muestran exactamente los catálogos de la API ("Sucursal Texcoco", "Teléfono", "Tarjeta de Credito", "Anticipo"…) y el vendedor en sesión aparece preseleccionado.
- **CA-04-02:** Con el teléfono 5512345678 aparece Carlos Ramírez Soto con sus 2 direcciones. Una entrega a Domicilio con la dirección 1 se guarda y `GET /entregas/{id}` coincide con lo capturado.
- **CA-04-03:** Con un teléfono que no existe se crean cliente, dirección y entrega. Al buscar de nuevo ese teléfono, aparecen el cliente y la dirección.
- **CA-04-04:** Una entrega tipo Sucursal se guarda sin dirección y con `idSucursalEntrega`.
- **CA-04-05:** El estimado coincide con lo que devuelve la API, incluido un caso con redondeo (p. ej. 1 × NB-X200 a 199.99 → IVA 31.9984 → 32.00, total 231.99). El folio lleva el prefijo de la sucursal del vendedor.
- **CA-04-06:** Si `POST /entregas` falla (p. ej. un error de red simulado después de crear el cliente), al reintentar no se crea un segundo cliente.
- **CA-04-07:** Descuento mayor que el subtotal, anticipo mayor que el total, fecha pasada, sin productos o tipo sin destino no se envían, y la lista de faltantes los señala.
- **CA-04-08:** "Imprimir" está deshabilitado antes de guardar. Después, el PDF muestra el folio real, "IVA (16 %)" y los importes del servidor.
- **CA-04-09:** Si la carga de catálogos falla, la pantalla lo dice y "Reintentar" la recupera.
- **CA-04-10:** `pnpm build` y `pnpm test` pasan, con pruebas del cálculo estimado (redondeo) y del armado del cuerpo de `POST /entregas`.

## Fuera de alcance
Listar, editar (`PUT`) y cancelar (`DELETE`) entregas, que pasan a la spec 05 con los listados del vendedor; editar clientes o direcciones existentes; adjuntar comprobantes (`/entregas/{id}/archivos`); cambiar la tasa de IVA desde la pantalla; dirección y teléfono de las sucursales (la API no los tiene); cambios en el backend.

## Supuestos y preguntas abiertas
- **S1 — IVA:** el precio del catálogo es sin IVA y el IVA se suma (decisión del usuario, 2026-12-10). El PDF y la pantalla lo dicen así.
- **S2 — Vendedor:** cualquier empleado activo con sucursal puede ser el vendedor, como en la API. No se filtra por rol.
- **S3 — Alta a medias:** si se crean el cliente o la dirección y luego falla la entrega, quedan en la BD. Son datos válidos y reutilizables, y no se borran.
- **S4 — Verificación en la BD real:** cada entrega de prueba consume un folio del contador compartido de su sucursal, y ese folio no se reutiliza. Los clientes de prueba se llaman `ZZ-prueba-…`. Al terminar, las entregas se dan de baja con `DELETE /entregas/{id}` y los clientes con `DELETE /clientes/{id}`.
- **S5 — Correo:** al crear la entrega, la API envía el correo al cliente si tiene correo (RF-09-07 del backend). En la verificación se usan correos `@example.com` o ninguno.
