# Spec 06 — Edición de órdenes de servicio y entregas
**Estado:** Verificada · **Depende de:** specs 04 y 05, specs 08 y 09 del backend (sin cambios en el backend)

## Objetivo
Permitir que el vendedor corrija una orden de servicio o una entrega ya guardada. El botón «Editar» del panel del vendedor abre el **mismo formulario** del alta con los datos cargados de la API, y al guardar se envía `PUT`. El folio y la fecha de creación no cambian; los importes son los que recalcula el servidor.

## Historias de usuario
- Como vendedor quiero corregir la fecha, los conceptos, el pago o el cliente de una orden ya guardada sin cancelarla y capturarla otra vez (eso gastaría otro folio).
- Como vendedor quiero cambiar los técnicos de una orden desde la misma edición.
- Como vendedor quiero corregir una entrega (productos, tipo, dirección, pago) y reimprimir su formato con los importes nuevos.
- Como vendedor quiero corregir el nombre, la empresa o el correo del cliente sabiendo a cuántos folios afecta, y corregir una dirección sin alterar los folios anteriores.

## Análisis: front ↔ API
| Tema | Front hoy | API | Decisión |
|---|---|---|---|
| Dónde se edita | No existe; se quitó «Editar» en la spec 05 | `PUT /ordenes-servicio/{id}` y `PUT /entregas/{id}` con el mismo cuerpo del alta | Mismo formulario en `/seller/form/:id` y `/seller/delivery/:id` (decisión del usuario, 2026-12-10) |
| Folio y fecha de creación | Los pone el servidor | No cambian con `PUT` | Se muestran bloqueados |
| Totales | Estimado y luego los del servidor | Se recalculan en la BD (orden) o en la API (entrega) | Igual que el alta |
| Técnicos | Diálogo del panel | El `PUT` de la orden no los toca; `PUT /{id}/tecnicos` los reemplaza y avisa por correo a los asignados | Editables en el formulario; solo si cambian se llama `PUT /tecnicos` después del `PUT` de la orden (decisión del usuario) |
| Responsable / vendedor | Cualquier empleado con sucursal | Al editar debe ser el mismo o uno de la **sucursal del folio** (prefijo) | La lista se limita a esos empleados |
| Fecha de instalación / entrega | Alta: ≥ hoy | Orden: sin límite al editar. Entrega: ≥ fecha de creación | Se puede conservar la fecha que tenía aunque ya pasó; una fecha nueva debe ser ≥ hoy (decisión del usuario) |
| Cliente y dirección | Búsqueda por teléfono, alta en línea | `idCliente` e `idDireccion` activos y del cliente | Se precargan el teléfono, el cliente y la dirección; se pueden cambiar igual que en el alta |
| Filas | Formulario con filas vacías | El `PUT` reemplaza las listas completas (una lista omitida borra sus filas) | Se cargan todas las filas guardadas y se envían todas |
| Datos del cliente | Solo se capturan si el cliente es nuevo | `PUT /clientes/{id}` reemplaza nombre, empresa, teléfono y correo (un opcional omitido queda nulo) | «Corregir datos» del cliente elegido: nombre, empresa y correo. El teléfono no se edita (es la llave de búsqueda) |
| Dirección existente | Solo se elige o se agrega | Los folios la referencian por id: editarla (`PUT`) cambiaría también los folios anteriores | «Editar dirección» deja cambiar los campos ya llenos y lo guarda como una dirección **nueva** (`POST`) que usa este folio; la anterior queda igual y activa, así los folios anteriores no cambian (decisión del usuario) |
| Historial de cambios | No existe | No existe en la API ni en la BD | Fuera de esta spec: spec 16 del backend y spec 07 del front (decisión del usuario) |
| Correos | El alta los dispara | El `PUT` no manda correos; `PUT /tecnicos` sí | Se avisa en el toast cuando se notificó a técnicos |

## Requisitos funcionales

### Panel del vendedor
- **RF-06-01:** Cada fila de órdenes y de entregas tiene «Editar», que navega a `/seller/form/:idOrden` o `/seller/delivery/:idEntrega`.

### Cargar el folio
- **RF-06-02:** Con `:id`, el formulario pide `GET /ordenes-servicio/{id}` o `GET /entregas/{id}` junto con los catálogos y el cliente (`GET /clientes/{id}`), y llena todos los campos y filas. El título dice «Editar orden TX-0000» o «Editar entrega TX-0000».
- **RF-06-03:** Si el folio no existe o está cancelado (404), se avisa y se ofrece volver al panel. Si falla la carga, se ofrece «Reintentar».
- **RF-06-04:** El teléfono, el cliente y la dirección aparecen elegidos, con las demás direcciones del cliente disponibles. Cambiar el teléfono funciona como en el alta.
- **RF-06-05:** En la orden, los técnicos guardados aparecen marcados.
- **RF-06-06:** La edición de entregas no lee ni escribe los «últimos valores» que el alta recuerda en `localStorage`.

### Corregir cliente y dirección
- **RF-06-10:** Con un cliente elegido (en el alta o en la edición), «Corregir datos» habilita nombre, empresa y correo con sus valores actuales y avisa cuántos folios activos lo usan (órdenes y entregas, de `GET /ordenes-servicio` y `GET /entregas`), por ejemplo «Se actualizará en 3 folios». Al guardar se envía `PUT /clientes/{id}` con el mismo teléfono, antes del folio.
- **RF-06-11:** Con una dirección elegida, «Editar dirección» muestra sus campos ya llenos para cambiar solo lo necesario, con la nota «Los folios anteriores conservan la dirección que tenían». Al guardar, si algo cambió se crea con `POST /clientes/{id}/direcciones` y este folio la usa; si nada cambió, el folio sigue con la misma dirección y no se crea otra.
- **RF-06-12:** «Cancelar corrección» regresa a los valores guardados. Reintentar no repite el `PUT` del cliente ni crea otra dirección.

### Guardar
- **RF-06-07:** Al guardar: cliente y dirección nuevos o corregidos si hacen falta → `PUT` del folio → en la orden, `PUT /{id}/tecnicos` solo si la lista de técnicos cambió.
  - Reintentar no duplica cliente ni dirección.
  - Si solo falla la asignación de técnicos, la orden queda actualizada y se avisa que se asignen desde el panel.
- **RF-06-08:** Tras guardar se muestran los importes del servidor, el formulario queda en solo lectura y aparecen «Imprimir» (PDF con los datos nuevos) y «Volver al panel» en lugar de «Capturar otro».
- **RF-06-09:** «Salir» sin guardar no cambia nada.

## Reglas de negocio
- **RN-06-01:** Como en el alta, el front no envía ni recalcula folio, fecha de creación, subtotal, IVA, total, saldo ni el total de cada fila.
- **RN-06-02:** Fecha: vale la fecha guardada o una ≥ hoy. En la entrega, además, ≥ su fecha de creación (siempre se cumple si es ≥ hoy).
- **RN-06-03:** Responsable de la orden y vendedor de la entrega: el guardado o un empleado activo cuya sucursal tenga el prefijo del folio.
- **RN-06-04:** Las demás validaciones son las del alta (RN-04 y RN-05).
- **RN-06-05:** Corregir los datos del cliente cambia lo que muestran todos sus folios, también los ya impresos; por eso siempre se muestra el número de folios afectados antes de guardar. El teléfono no cambia. Las direcciones nunca se editan: una corrección es una dirección nueva y la anterior sigue activa.
- **RN-06-06:** La consola no registra teléfonos, correos ni importes del cliente.

## Contrato de la API
Rutas bajo `/api/v1/gestik`. Además de las de las specs 04 y 05:

| Método | Ruta | Uso | Rol | OK | Errores |
|---|---|---|---|---|---|
| GET | `/ordenes-servicio/{id}` | `OrdenServicioDTO` | todos | 200 | 404 |
| PUT | `/ordenes-servicio/{id}` | mismo cuerpo que el alta | Vendedor y Administrador | 200 | 400 · 404 |
| GET | `/entregas/{id}` | `EntregaDTO` | todos | 200 | 404 |
| PUT | `/entregas/{id}` | mismo cuerpo que el alta | Vendedor y Administrador | 200 | 400 · 404 |
| PUT | `/clientes/{id}` | `{nombre, empresa, telefono, correo}` | Vendedor y Administrador | 200 | 400 · 404 |
| GET | `/sucursales` | prefijo del folio para filtrar responsables | todos | 200 | 401 |

## Criterios de aceptación
- **CA-06-01:** «Editar» de una orden abre el formulario con todos sus datos (cliente, dirección, conceptos, IVA, pago, técnicos) iguales a `GET /ordenes-servicio/{id}`.
- **CA-06-02:** Cambiar fecha, una pantalla, un material y el anticipo, y guardar: `GET` refleja los cambios, el folio y la fecha de creación siguen iguales y el total coincide con el estimado.
- **CA-06-03:** Cambiar los técnicos al editar los actualiza (`PUT /tecnicos`); guardar sin cambiarlos no hace esa llamada.
- **CA-06-04:** «Editar» de una entrega abre sus datos; cambiar el tipo (domicilio ↔ sucursal), un producto y el descuento se guarda y `GET /entregas/{id}` coincide, con el mismo folio.
- **CA-06-05:** Una fecha anterior a hoy distinta de la guardada se rechaza; la fecha guardada, aunque ya pasó, se acepta.
- **CA-06-06:** La lista de responsables (o vendedores) solo trae empleados de la sucursal del folio.
- **CA-06-07:** «Imprimir» tras editar muestra el PDF con los datos nuevos; un folio cancelado o inexistente en la URL muestra el aviso.
- **CA-06-08:** «Corregir datos» cambia el nombre y el correo del cliente: `GET /clientes/{id}` los refleja, el teléfono sigue igual, y antes de guardar se ve cuántos folios lo usan.
- **CA-06-09:** «Editar dirección» de un folio, cambiando solo la calle y el C.P., crea una dirección nueva con la calle y el C.P. corregidos y el folio la usa; otro folio que tenía la dirección anterior la sigue mostrando igual, y la anterior sigue disponible para elegir. Abrir «Editar dirección» y guardar sin cambios no crea ninguna.
- **CA-06-10:** `pnpm build` y `pnpm test` pasan, con pruebas de la carga, del `PUT`, de técnicos solo si cambian, de la regla de fechas y del orden de las correcciones.

## Fuera de alcance
Editar desde el panel del instalador; historial de cambios (spec 16 del backend y spec 07 del front); deshacer una cancelación; cambiar el teléfono del cliente; editar o dar de baja direcciones existentes; conservar en el folio una copia del nombre y correo del cliente (requiere backend); métricas (spec 08); cambios en el backend.

## Supuestos y preguntas abiertas
- **S1 — Mismo formulario** (decisión del usuario, 2026-12-10).
- **S2 — Técnicos editables solo si cambian** (decisión del usuario, 2026-12-10).
- **S3 — Fechas: conservar o ≥ hoy** (decisión del usuario, 2026-12-10).
- **S4 — Edición a medias:** como en el alta, si falla el `PUT` después de crear un cliente o dirección nuevos, estos quedan en la BD.
- **S5 — Verificación en la BD real:** se crean folios `ZZ-prueba-…` para editarlos y se dan de baja al terminar.
- **S6 — Correcciones** (decisión del usuario, 2026-12-10). Cliente: se corrige en su registro, con aviso de folios afectados (activos; los cancelados no se cuentan). Dirección: «Editar dirección» con los campos llenos; se guarda como dirección nueva solo si cambió algo, y la anterior queda activa. El historial (spec 07) registrará quién cambió qué, pero no evita que un cambio al cliente se vea en sus folios.
- **S7 — Historial aparte** (decisión del usuario, 2026-12-10).
