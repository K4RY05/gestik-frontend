# Plan — Spec 04 Entregas
**Spec:** [spec.md](spec.md) · **Patrón:** el de `admin/products` y `admin/users` (specs 02 y 03): `HttpClient` y `firstValueFrom` en el componente

## Archivos
| Archivo | Cambio |
|---|---|
| `seller/delivery/delivery.ts` | Catálogos con los tipos de los DTO (`Sucursal`, `Empleado`, `MedioContacto`, `MetodoPago`, `EstatusPago`, `Producto`, `Cliente`, `Direccion`, `Entrega`), cargados con `Promise.all`. Los controles guardan **ids** en lugar de nombres. Cliente y dirección elegidos o nuevos. `calcularTotales` con el IVA sumado y redondeo *half-up*. `armarEntrega()` arma el cuerpo de `POST /entregas`. `guardar()` sigue la secuencia de RF-04-07 y guarda la `Entrega` de la respuesta. |
| `seller/delivery/delivery.html` | Chips y combos desde la API; estados de carga y error con «Reintentar»; bloque de cliente (coincidencias, «Es otro cliente», correo); bloque de dirección (elegir o «Nueva dirección»); IVA «16 % (se suma)»; totales con la marca «estimado» hasta guardar; formulario en solo lectura tras guardar; «Imprimir» deshabilitado hasta guardar. |
| `seller/delivery/delivery.css` | Solo lo necesario para la lista de coincidencias y el aviso de estimado, con las clases que ya existen. |
| `seller/delivery/delivery.spec.ts` | `HttpTestingController`: carga y error de catálogos, vendedor preseleccionado, búsqueda por teléfono, secuencia de guardado (cliente nuevo → dirección → entrega), reintento sin duplicar al cliente, cuerpo enviado, importes del servidor en pantalla. Pruebas puras de `calcularTotales` (redondeo, descuento, envío en sucursal). |
| `shared/pdf-templates/delivery-pdf/delivery-pdf.{ts,html}` | Solo la etiqueta del IVA («IVA (16 %)») y el comentario de `tasaIva`. Se conserva la forma de `datos`: la arma el componente de entrega a partir de la respuesta. |

## Decisiones
- **Ids en el formulario:** `sucursalSalida`, `vendedor`, `medioVenta`, `formaPago`, `disponibilidad` y `sucursalEntrega` guardan el id numérico. Los nombres se buscan en los catálogos solo para mostrarlos.
- **Cliente:** un `signal` con `clienteElegido: Cliente | null` y otro con las coincidencias. La búsqueda se dispara al tener el teléfono 10 dígitos válidos; si se cambia el teléfono, se suelta la elección. Los controles nombre, empresa y correo se deshabilitan mientras hay un cliente elegido y se habilitan con «Es otro cliente».
- **Dirección:** el control `idDireccion` vale un número (existente), `'nueva'` o vacío. Los campos de dirección nueva solo son obligatorios con `'nueva'` y un tipo con domicilio. Un cliente nuevo siempre lleva dirección nueva.
- **Sin duplicar al reintentar:** al crear el cliente o la dirección, su id queda en `clienteElegido` o en `idDireccion`. El siguiente intento parte de ahí (RF-04-07).
- **Totales:** `calcularTotales` deja de recortar el descuento y se agrega un validador `descuentoMayor`. IVA: `redondear((subtotal − descuento + envío) × 0.16)` con `Math.round(x*100)/100`. Con 0.16 no hay empates en los centavos (16·k nunca termina en 50), así que coincide con el `HALF_UP` de la API. Después de guardar, `totales` se llena con los importes de la respuesta.
- **Productos:** cada fila agrega `idProducto`. `alEscribirProducto` lo pone si la descripción coincide exactamente (sin distinguir mayúsculas) con un producto, y si no lo deja en `null`. El precio solo se llena si estaba vacío, como hoy.
- **Estatus ↔ anticipo:** se conserva la lógica actual, pero se busca por nombre en el catálogo («Pagado», «Anticipo», «Sin pagar») para obtener el id. Si un nombre no existe, no se propone nada (RN-04-04).
- **PDF:** `pdfDatos` se arma con la `Entrega` de la respuesta (folio, fecha, importes, detalle) más los datos del cliente y de la dirección que se ven en pantalla (`EntregaDTO.direccion` es un solo texto). Se pasan al PDF los nombres de sucursal y vendedor con la misma forma de hoy (`empleados: {id, nombre}`, `sucursales: {nombre}`).
- **Errores:** los avisos los pone el interceptor de la spec 01, así que el componente no los repite y solo apaga «Guardando…».
- Sin dependencias nuevas.

## Riesgos
- El formulario ya es grande (655 líneas). Se cambia en sitio, sin partirlo en subcomponentes, para no mover la estructura existente.
- La verificación escribe en la BD de Render y gasta folios (spec S4).
