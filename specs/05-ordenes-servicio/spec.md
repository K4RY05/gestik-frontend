# Spec 05 — Órdenes de servicio, panel del vendedor y panel del instalador
**Estado:** Verificada · **Depende de:** spec 04 y specs 04-11 del backend (sin cambios en el backend)

## Objetivo
Conectar a la API las tres pantallas que faltan del vendedor y del instalador:
- el **Registro de servicio** (`/seller/form`) guarda la orden y asigna técnicos;
- el **panel del vendedor** (`/seller/main`) lista órdenes y entregas, abre su PDF, asigna técnicos y cancela;
- el **panel del instalador** (`/installer/main`) muestra las órdenes asignadas al técnico, su PDF, y le deja subir el comprobante.

Hoy las tres usan datos fijos y no guardan nada. La edición de órdenes y entregas ya guardadas va en la spec 06.

## Historias de usuario
- Como vendedor quiero registrar una orden de instalación con el cliente, sus conceptos y los técnicos, y obtener el folio y el total oficiales.
- Como vendedor quiero ver mis órdenes y entregas, saber cuáles no tienen técnico, asignarlos, reimprimir el PDF y cancelar un folio.
- Como técnico quiero ver solo mis instalaciones, abrir la hoja de servicio y subir la foto o PDF del ticket al terminar.

## Análisis: diferencias front ↔ API ↔ BD
| Tema | Front hoy | API / BD | Decisión |
|---|---|---|---|
| IVA | 16 % o sin IVA por sección; los soportes sin IVA | Igual: `iva = ROUND(servicio × ivaServicioTasa, 2) + ROUND(material × ivaMaterialTasa, 2)`; soportes sin IVA (trigger `recalcular_orden_servicio`); tasas decimales | Se conserva. Se envía 0.16 o 0. El estimado redondea cada sección por separado, como el trigger |
| Totales y folio | Los calcula el front; folio "(New)" | Los pone la BD; folio con la sucursal del **empleado responsable**, contador compartido con las entregas | Estimado hasta guardar; luego mandan los del servidor |
| Cliente y dirección | Texto libre | `idCliente` + `idDireccion` del cliente (siempre hay dirección) | Igual que la spec 04: búsqueda por teléfono, alta en línea y correo |
| Responsable | 3 empleados fijos | Empleado activo con sucursal | `GET /empleados` con sucursal; se preselecciona el usuario en sesión |
| Instaladores | Al menos 1, obligatorio, en el mismo formulario | Aparte: `PUT /{id}/tecnicos`, opcional; cualquier empleado activo (S2 del backend) | Opcionales. Al guardar se asignan después de crear la orden |
| Catálogos | Medios, estatus («Falta por pagar»), formas de pago y disponibilidad fijos | `/medios-contacto`, `/estatus-pago` («Anticipo»), `/metodos-pago`, `/disponibilidades` | Desde la API, por id |
| Materiales | 5 sugerencias de texto | `idProducto` opcional y precio libre | Sugerencias de `GET /productos` con `idProducto`, como en la spec 04 |
| Soportes | Select con Fijo, Inclinable, Articulado, Pedestal, Techo | Mismo dominio (CHECK en la BD) | Sin cambio |
| Precio de material o soporte | Debe ser > 0 | ≥ 0 | Se acepta 0 (p. ej. material de cortesía) |
| Listado del vendedor | 2 folios fijos, estado "No Asignado"; «Editar» y «Ver detalles» sin función | `GET /ordenes-servicio`, `GET /entregas`; no existe estatus de orden | Estado derivado: «Sin técnico» o «Asignada», más el estatus de pago |
| Instalador | Folios fijos; captura de **número de ticket** | No hay campo de ticket. El técnico solo puede leer y subir archivos (`POST /ordenes-servicio/{id}/archivos`) | Comprobante en archivo (JPEG, PNG o PDF de hasta 5 MB); estado «Con comprobante» o «Sin comprobante» |
| Datos del PDF | Del formulario | `OrdenServicioDTO` trae la dirección como un solo texto y no trae el teléfono | Para el PDF de un folio guardado se piden también `GET /clientes/{id}` y `GET /clientes/{id}/direcciones/{idDireccion}` |

## Requisitos funcionales
### Registro de servicio (`/seller/form`)
- **RF-05-01:** Al abrirse carga empleados, medios de contacto, estatus y métodos de pago, disponibilidades y productos, con carga, error y «Reintentar». Sin datos fijos de catálogo.
- **RF-05-02:** El responsable se elige entre empleados con sucursal y se preselecciona el del usuario en sesión.
- **RF-05-03:** Cliente y dirección como en RF-04-03 y RF-04-04, con la dirección siempre obligatoria.
- **RF-05-04:** Las pantallas (tamaño + 4 importes), los materiales (sugerencias con `idProducto`) y los soportes se capturan como hoy. IVA de servicio y de material: «16 %» (0.16) o «Sin IVA» (0).
- **RF-05-05:** Los totales se muestran como **estimados** con la fórmula del trigger, hasta guardar.
- **RF-05-06:** Técnicos (opcional): se eligen uno o varios entre todos los empleados activos, sin repetir.
- **RF-05-07:** Guardar, en este orden: `POST /clientes` si el cliente es nuevo → `POST /clientes/{id}/direcciones` si la dirección es nueva → `POST /ordenes-servicio` → `PUT /ordenes-servicio/{id}/tecnicos` si se eligieron técnicos.
  - Reintentar no duplica cliente, dirección ni orden.
  - Si solo falla la asignación de técnicos, la orden queda guardada y se avisa que se asignen desde el panel.
- **RF-05-08:** Tras guardar se muestran folio, fecha e importes del servidor, el formulario queda en solo lectura y aparecen «Imprimir» (PDF con el folio real) y «Capturar otro».

### Panel del vendedor (`/seller/main`)
- **RF-05-09:** Dos pestañas: «Órdenes de servicio» (`GET /ordenes-servicio`) y «Entregas» (`GET /entregas`), con carga, error y «Reintentar», y la paginación actual de 10 por página. Lo más reciente va primero.
- **RF-05-10:** Las tarjetas muestran el número de órdenes activas, de órdenes sin técnico y de entregas activas. El saludo usa el nombre del usuario en sesión.
- **RF-05-11:** Columnas de las órdenes: folio, cliente, fecha y hora de instalación, técnicos (o «Sin técnico»), estatus de pago y total. Columnas de las entregas: folio, cliente, tipo, fecha de entrega, estatus de pago y total.
- **RF-05-12:** Acciones:
  - «Ver PDF» abre el PDF de la orden o de la entrega con los datos de la API.
  - «Técnicos» (solo órdenes) abre un diálogo con los empleados activos marcados según la orden y guarda con `PUT /{id}/tecnicos`.
  - «Cancelar» pide confirmación indicando el folio y hace `DELETE`.

  Tras escribir se vuelve a pedir la lista. Se quitan «Editar» y el formulario de ticket del panel del vendedor; la edición llega en la spec 06.

### Panel del instalador (`/installer/main`)
- **RF-05-13:** Un técnico ve las órdenes cuyo `tecnicos` incluye a su empleado (el de `GET /empleados` con su `idUsuario`). El administrador ve todas. Si el usuario no tiene empleado, se dice así.
- **RF-05-14:** Columnas: folio, colonia y ciudad (del texto de la dirección), fecha y hora, estado por fecha («Hoy», «Próxima» o «Pasada») y comprobante («Con comprobante» o «Sin comprobante», según `GET /ordenes-servicio/{id}/archivos`). Las tarjetas cuentan las órdenes asignadas y las que no tienen comprobante.
- **RF-05-15:** «Ver hoja» abre el PDF de la orden en modo vista, igual que hoy.
- **RF-05-16:** «Subir comprobante» abre un diálogo para elegir un archivo JPEG, PNG o PDF de hasta 5 MB y lo envía con `POST /ordenes-servicio/{id}/archivos` (`archivo` e `idEmpleado` del técnico). Los comprobantes ya subidos se listan con su fecha y se pueden abrir (`GET /archivos/{id}`).

## Reglas de negocio
- **RN-05-01:** El front no envía ni recalcula folio, fecha de creación, subtotal, IVA, total, saldo ni el total de cada fila. Lo guardado es siempre lo que devolvió el servidor.
- **RN-05-02:** Las validaciones repiten las de la API: fecha de instalación ≥ hoy; hora `HH:mm`; anticipo ≤ total estimado; filas completas (tamaño con al menos un importe; descripción, cantidad ≥ 1 y precio ≥ 0); al menos un concepto con importe. Esta última es más estricta que la API (S4 del backend) y se conserva la regla actual del front.
- **RN-05-03:** El estatus de pago se propone según el anticipo con los nombres de la API, como en RN-04-04.
- **RN-05-04:** Cancelar es la baja lógica de la API: el folio sale de los listados y no se reutiliza. Se confirma siempre antes.
- **RN-05-05:** El comprobante se valida en el front (tipo y ≤ 5 MB) antes de enviarse. Un 409 (el mismo archivo ya está en la orden) o un 413 se muestran en lenguaje claro.
- **RN-05-06:** La consola no registra teléfonos, correos ni contenido de archivos.

## Contrato de la API
Rutas bajo `/api/v1/gestik`. Además de los catálogos y clientes de la spec 04:

| Método | Ruta | Uso | Rol | OK | Errores |
|---|---|---|---|---|---|
| GET | `/disponibilidades` | `[{idDisponibilidad, nombre}]` | todos | 200 | 401 |
| GET | `/ordenes-servicio` | `OrdenServicioDTO[]` | todos | 200 | 401 |
| POST | `/ordenes-servicio` | `{fechaInstalacion, horaInstalacion, observaciones, ivaServicioTasa, ivaMaterialTasa, anticipo, idCliente, idDireccion, idMedioContacto, idEmpleado, idEstatusPago, idMetodo, idDisponibilidad, pantallas[], materiales[], soportes[]}` | Vendedor y Administrador | 201 | 400 · 409 |
| PUT | `/ordenes-servicio/{id}/tecnicos` | `{idEmpleados: number[]}` | Vendedor y Administrador | 200 | 400 · 404 |
| DELETE | `/ordenes-servicio/{id}` y `/entregas/{id}` | — | Vendedor y Administrador | 204 | 404 |
| GET | `/clientes/{id}` y `/clientes/{id}/direcciones/{idDireccion}` | datos del PDF | todos | 200 | 404 |
| GET | `/ordenes-servicio/{id}/archivos` | `[{idArchivo, nombreOriginal, tipoMime, tamanoBytes, fechaSubida, …}]` | todos | 200 | 404 |
| POST | `/ordenes-servicio/{id}/archivos` | multipart `archivo`, `idEmpleado` | todos | 201 | 400 · 404 · 409 · 413 |
| GET | `/archivos/{id}` | bytes del archivo | todos | 200 | 404 |

## Criterios de aceptación
- **CA-05-01:** Los catálogos del registro de servicio vienen de la API y el responsable en sesión aparece preseleccionado.
- **CA-05-02:** Una orden para un cliente existente, con pantalla, material del catálogo, soporte y 2 técnicos, se guarda. `GET /ordenes-servicio/{id}` coincide con lo capturado, los técnicos incluidos, y el total coincide con el estimado.
- **CA-05-03:** Una orden para un cliente nuevo crea cliente, dirección y orden sin duplicados, también al reintentar tras un error.
- **CA-05-04:** El estimado coincide con la BD en un caso con IVA en servicio y material y soportes sin IVA.
- **CA-05-05:** En el panel del vendedor, las pestañas muestran las mismas órdenes y entregas que la API, con los conteos de las tarjetas correctos.
- **CA-05-06:** «Técnicos» asigna y quita técnicos y el cambio se ve al recargar. Una orden sin técnicos dice «Sin técnico».
- **CA-05-07:** «Cancelar» pide confirmación, y el folio cancelado desaparece del listado y de `GET /ordenes-servicio` (o de `/entregas`).
- **CA-05-08:** «Ver PDF» de una orden y de una entrega muestra folio, teléfono, dirección completa e importes del servidor.
- **CA-05-09:** Un técnico ve solo sus órdenes, abre la hoja y sube un JPEG. El folio pasa a «Con comprobante», el comprobante se puede abrir, y un archivo `.txt` o uno de más de 5 MB se rechazan antes de enviarse.
- **CA-05-10:** `pnpm build` y `pnpm test` pasan, con pruebas del estimado, del orden de las peticiones al guardar, del filtrado del instalador y de las acciones del panel.

## Fuera de alcance
Editar órdenes y entregas guardadas (spec 06); borrar comprobantes (el técnico no tiene permiso); comprobantes de entregas; buscador y filtros en los paneles; estatus de orden propio (no existe en la API); métricas (spec 07); cambios en el backend.

## Supuestos y preguntas abiertas
- **S1 — Comprobante en lugar de ticket** (decisión del usuario, 2026-12-10).
- **S2 — Estado derivado** (decisión del usuario, 2026-12-10). «Pasada» no significa realizada: la API no lo registra.
- **S3 — Alta a medias:** como en la spec 04, si falla un paso después de crear al cliente o la dirección, estos quedan en la BD. Si falla la asignación de técnicos, la orden queda sin técnicos y se asignan desde el panel.
- **S4 — Correos:** crear la orden y asignar técnicos disparan correos de la API (RF-08-08 y RF-08-09 del backend). Los empleados del script tienen correos `@example.com`.
- **S5 — Verificación en la BD real:** cada orden de prueba consume un folio. Los datos de prueba usan `ZZ-prueba-…` y, al terminar, el usuario decide si se dan de baja.
- **S6 — Rendimiento:** el panel del instalador hace una petición de archivos por orden asignada. Con pocas órdenes por técnico es suficiente; si crece, conviene un dato en la API.
