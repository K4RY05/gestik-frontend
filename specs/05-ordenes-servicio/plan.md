# Plan — Spec 05 Órdenes de servicio y paneles
**Spec:** [spec.md](spec.md) · **Patrón:** el de `seller/delivery` (spec 04): `HttpClient` y `firstValueFrom` en el componente, signals para lo que llega de la API

## Archivos
| Archivo | Cambio |
|---|---|
| `seller/cliente-direccion.ts` (nuevo) | Lo que hoy vive en `delivery.ts` para el cliente y la dirección, movido a una clase `ClienteDireccion(form, http, requiereDireccion)`. Incluye la búsqueda por teléfono, las coincidencias, las direcciones, `clienteNuevo`, `direccionNueva`, `clienteElegido` y `asegurar()`, que crea lo que falte sin duplicar y devuelve `{idCliente, idDireccion}`. Así la usan la entrega y la orden sin copiar el código. |
| `seller/delivery/delivery.{ts,html}` | Usa `ClienteDireccion`. Mismo comportamiento: sus pruebas no cambian. |
| `seller/formsaller/formsaller.{ts,html,spec.ts}` | Catálogos de la API, responsable preseleccionado, cliente y dirección, materiales con `idProducto`, IVA como tasa, estimado del trigger, técnicos opcionales, guardado según RF-05-07, solo lectura y PDF con los datos del servidor. |
| `shared/pdf-templates/form-seller-pdf/orden-pdf.ts` (nuevo) | `ordenAPdf(orden, cliente, direccion)` convierte la orden de la API a la forma que ya pinta el PDF. Lo usan el formulario, el panel del vendedor y el del instalador. |
| `shared/pdf-templates/form-seller-pdf/form-seller-pdf.{ts,html}` | Totales de `datos.totales` (los del servidor). Instaladores de `datos.tecnicos` (nombres). |
| `shared/pdf-templates/delivery-pdf/entrega-pdf.ts` (nuevo) | `entregaAPdf(entrega, cliente, direccion)` para reimprimir una entrega desde el panel. |
| `seller/mainsaller/mainsaller.{ts,html,spec.ts}` | Pestañas de órdenes y entregas, tarjetas, «Ver PDF», diálogo de técnicos y confirmación de cancelar. Se quitan los datos fijos, «Editar» y el formulario de ticket. |
| `installer/maininstaler/maininstaler.{ts,html,spec.ts}` | Órdenes del técnico, estado por fecha, comprobantes (listar, subir y abrir) y hoja en modo vista. Se quitan los datos fijos y el ticket. |
| `shared/ui/status.ts` | Tonos para los nuevos estados si hace falta («Sin técnico», «Hoy», «Sin comprobante»…). |

## Decisiones
- **Estimado de la orden:** `iva = r2(servicio × tasaS) + r2(material × tasaM)` y `total = subtotal + iva`, como el trigger. Con tasas 0.16 o 0 no hay empates en los centavos. Tras guardar mandan los importes de la respuesta.
- **Guardado sin duplicar:** `ClienteDireccion` recuerda lo que ya creó, y el formulario recuerda la orden creada (`ordenCreada`). Si falla `PUT /tecnicos`, el reintento solo repite esa llamada; si el usuario prefiere seguir, la orden ya está guardada y se ve en solo lectura con el aviso.
- **Técnicos en el formulario:** se eligen con chips de casillas sobre `GET /empleados`, sin repetir. Se quita el `FormArray` de selects obligatorios.
- **Hora:** se conservan las opciones de 09:30 a 18:00 cada 30 minutos y se envía `HH:mm`. La API devuelve `HH:mm:ss`; el PDF ya toma solo horas y minutos.
- **Panel del vendedor:** carga `ordenes-servicio`, `entregas` y `empleados` con `Promise.all`. «Ver PDF» pide el cliente y la dirección del folio en ese momento. Para cancelar, un diálogo de confirmación propio (sin `confirm()` del navegador, que bloquea la automatización y no sigue el estilo).
- **Panel del instalador:** el empleado se busca por `idUsuario` en `GET /empleados`. Los archivos de cada orden se piden en paralelo. Para abrir un comprobante se descarga con `HttpClient` (`responseType: 'blob'`, para que lleve la cabecera de sesión) y se abre con `URL.createObjectURL` en una pestaña nueva.
- **Estados derivados:** «Hoy», «Próxima» y «Pasada» comparan `fechaInstalacion` con la fecha local en formato `AAAA-MM-DD`.
- **Diálogos:** el mismo patrón de modal que ya tienen los paneles (`modal-overlay` / `modal-content`), con foco inicial y cierre con Escape.
- Sin dependencias nuevas.

## Riesgos
- Mover la lógica de cliente y dirección toca código ya verificado de la spec 04. Lo cubren sus pruebas, que deben seguir pasando sin cambios.
- Los correos de la API al crear la orden y asignar técnicos van a direcciones `@example.com`. Para comprobar que llegan se usa un cliente o empleado de prueba con titojx4@gmail.com.
