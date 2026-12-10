# Plan — Spec 06 Edición de folios
**Spec:** [spec.md](spec.md) · **Patrón:** el de las specs 04 y 05 (`HttpClient` + `firstValueFrom` en el componente, signals para lo que llega de la API, `ClienteDireccion` compartida)

## Archivos
| Archivo | Cambio |
|---|---|
| `seller/cliente-direccion.ts` | `precargar(telefono, idCliente, idDireccion)` para la edición: deja elegidos el cliente y la dirección sin disparar la búsqueda ni limpiar campos. Correcciones: `corregirCliente()` (habilita nombre, empresa y correo; cuenta los folios activos del cliente con `GET /ordenes-servicio` y `GET /entregas`, una vez por formulario; `asegurar()` envía `PUT /clientes/{id}` antes del folio y recuerda lo aplicado) y `editarDireccion()` (campos llenos con la elegida; `asegurar()` la crea con el `POST` que ya existe solo si algún campo difiere de la original, si no devuelve el id original). Cada una con su «cancelar». |
| `seller/delivery/delivery.{html,css}` y `seller/formsaller/formsaller.{html,css}` | Botones «Corregir datos» (con «Se actualizará en N folios») y «Editar dirección» (con la nota de que los folios anteriores conservan la suya). |
| `app.routes.ts` | `seller/form/:id` y `seller/delivery/:id` (mismo componente). |
| `seller/formsaller/formsaller.{ts,html,spec.ts}` | Modo edición si hay `:id`: carga la orden, `GET /sucursales` y el cliente; llena cabecera, filas (exactamente las guardadas), IVA y técnicos; responsables limitados a la sucursal del folio; validador de fecha «la guardada o ≥ hoy»; guardar con `PUT` y `PUT /tecnicos` solo si la lista cambió; título y botones de edición («Volver al panel»); 404 con aviso. |
| `seller/delivery/delivery.{ts,html,spec.ts}` | Lo mismo para la entrega: tipo y destino, productos, descuento, envío, pago y vendedor de la sucursal del folio; sin tocar los «últimos valores» de `localStorage`. |
| `seller/mainsaller/mainsaller.{ts,html,spec.ts}` | «Editar» en cada fila de órdenes y entregas. |
| `shared/ui/mensajes.ts` | Mensaje para el error de fecha de edición si hace falta. |

## Decisiones
- **Un componente, dos modos:** `ActivatedRoute.snapshot.paramMap.get('id')` decide. En edición, `guardar()` cambia `POST` por `PUT` y `mostrarGuardada()` es la misma. Nada se duplica: el armado del cuerpo (`armarOrden` / `armarEntrega`) ya sirve para ambos.
- **Precarga sin efectos:** al llenar el formulario se usa `emitEvent: false` y `precargar()` fija `telefonoBuscado`, de modo que las suscripciones (búsqueda por teléfono, cambio de cliente) no borren lo cargado. Las coincidencias y direcciones se piden con `GET /clientes?telefono=` y `GET /clientes/{id}/direcciones`.
- **Filas:** se crean tantas filas como trae la API (mínimo una) y se llenan con sus valores; el `PUT` envía todas las filas completas.
- **Fecha:** un validador con la fecha original: vale si es igual a la original o ≥ hoy. El `min` del input se quita en edición para poder ver la fecha pasada.
- **Responsable / vendedor:** la lista filtra empleados cuya sucursal tiene el prefijo del folio (`folio.slice(0, 2)`), más el guardado aunque no cumpla.
- **Técnicos:** se compara el conjunto inicial con el final (sin importar el orden); si son iguales no se llama `PUT /tecnicos`.
- **Corregir cliente:** se guardan los valores originales; «Cancelar corrección» los repone. El `PUT /clientes/{id}` envía el mismo teléfono y la empresa y el correo vacíos como `null`, antes del `POST`/`PUT` del folio, así el folio y el PDF ya salen corregidos. El conteo (órdenes y entregas activas con ese `idCliente`) se pide al abrir la corrección, no al cargar el formulario.
- **Editar dirección:** no hay `PUT` de direcciones. Los campos se llenan con la elegida y se guarda la original para comparar (texto recortado); solo si difiere se hace el `POST`. «Cancelar» vuelve a la dirección elegida. Así los folios anteriores nunca cambian.
- Sin dependencias nuevas ni cambios en el backend.

## Riesgos
- `ClienteDireccion` ya está verificada en entregas y órdenes; las pruebas de las specs 04 y 05 deben seguir pasando.
- Corregir el cliente cambia lo que muestran sus folios ya impresos; por eso el aviso es obligatorio (CA-06-08). Corregir una dirección deja dos direcciones parecidas en el cliente; se aceptó así (S6).
- Cada folio de prueba consume un número. Se usan datos `ZZ-prueba-…` y se dan de baja al terminar.
