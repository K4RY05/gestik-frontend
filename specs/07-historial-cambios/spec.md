# Spec 07 — Historial de cambios de cada folio
**Estado:** Verificada · **Depende de:** specs 05 y 06, spec 16 del backend (sin cambios en el backend)

## Objetivo
Mostrar quién cambió qué y cuándo en cada orden de servicio y cada entrega. Un botón «Historial» en las filas del panel del vendedor y del panel del técnico abre un diálogo con las entradas que devuelve la API, de la más reciente a la más antigua. El front solo muestra: no recalcula ni reinterpreta nada.

## Historias de usuario
- Como vendedor quiero ver quién editó una orden o una entrega, cuándo y qué valores cambiaron, para aclarar dudas con el cliente o con un compañero.
- Como técnico quiero ver si cambiaron la fecha, la dirección o los técnicos de una orden que tengo asignada.

## Análisis: front ↔ API
| Tema | Front hoy | API | Decisión |
|---|---|---|---|
| Dónde se consulta | No existe | `GET /ordenes-servicio/{id}/historial` y `GET /entregas/{id}/historial` para Administrador, Vendedor y Técnico | Botón «Historial» en el panel del vendedor (órdenes y entregas) y en el del técnico (sus órdenes) (decisión del usuario, 2026-12-10) |
| Cómo se muestra | — | `HistorialDTO[]`, más reciente primero | Diálogo modal, como «Técnicos» y «Comprobantes» (decisión del usuario) |
| Formulario de edición | — | — | No muestra historial (decisión del usuario) |
| Fecha | `fechaClara` para fechas `AAAA-MM-DD` | `LocalDateTime` sin zona, ya en hora de México | Se muestra la fecha y la hora tal cual, sin `new Date()` (que la tomaría como hora local o UTC según el formato) |
| Valores | — | Texto legible; listas con un renglón por elemento separado por `\n`; `null` = vacío | Se muestran tal cual, con saltos de línea; `null` como «—» |
| Folios anteriores al 2026-12-10 | — | Sin entradas (`[]`) | «Este folio no tiene cambios registrados» |

## Requisitos funcionales
- **RF-07-01:** Cada fila de órdenes y de entregas del panel del vendedor, y cada orden del panel del técnico, tiene «Historial» (con `aria-label` «Ver el historial del folio TX-0000»).
- **RF-07-02:** «Historial» abre un diálogo modal titulado «Historial del folio TX-0000» y pide el historial del folio; mientras llega, se indica «Cargando…».
- **RF-07-03:** Cada entrada muestra la fecha y hora, la acción (`Creación`, `Edición`, `Técnicos`, `Cliente`, `Dirección`), el usuario y, si lo hay, el nombre del empleado.
- **RF-07-04:** Si la entrada trae cambios, se muestran en una tabla Campo / Antes / Después. Los valores con varios renglones se ven en renglones; los nulos, como «—». `Creación` no tiene tabla.
- **RF-07-05:** Sin entradas, el diálogo dice «Este folio no tiene cambios registrados. Los cambios se registran desde el 10 de diciembre de 2026».
- **RF-07-06:** Si el folio ya no existe o se canceló (404), el diálogo lo avisa; ante otro error, ofrece «Reintentar».
- **RF-07-07:** El diálogo se cierra con «Cerrar» o con Escape y devuelve el foco al botón que lo abrió, como los diálogos existentes.

## Reglas de negocio
- **RN-07-01:** El historial es de solo lectura: el front no lo modifica, no lo ordena de otra forma ni recalcula valores.
- **RN-07-02:** La fecha se muestra en la hora que da la API (México), sin conversión de zona.
- **RN-07-03:** La consola no registra el contenido del historial (puede traer teléfonos, correos o importes del cliente).

## Contrato de la API
Rutas bajo `/api/v1/gestik` (spec 16 del backend).

| Método | Ruta | Uso | Rol | OK | Errores |
|---|---|---|---|---|---|
| GET | `/ordenes-servicio/{id}/historial` | `HistorialDTO[]` | Administrador, Vendedor, Técnico | 200 (`[]` sin entradas) | 401 · 403 · 404 |
| GET | `/entregas/{id}/historial` | `HistorialDTO[]` | Administrador, Vendedor, Técnico | 200 (`[]` sin entradas) | 401 · 403 · 404 |

- `HistorialDTO { idHistorial, fecha, accion, nombreUsuario, nombreEmpleado | null, cambios: CambioDTO[] }`
- `CambioDTO { campo, antes | null, despues | null }`

## Criterios de aceptación
- **CA-07-01:** En el panel del vendedor, «Historial» de una orden editada muestra sus entradas en el mismo orden y con los mismos datos que `GET /ordenes-servicio/{id}/historial`.
- **CA-07-02:** Lo mismo para una entrega con `GET /entregas/{id}/historial`.
- **CA-07-03:** Una edición que cambia una lista (pantallas o productos) muestra cada elemento en su renglón, y un valor vacío se ve como «—».
- **CA-07-04:** La hora mostrada coincide con la de la API (sin 6 h de diferencia).
- **CA-07-05:** Un folio anterior al 2026-12-10 muestra el aviso de «sin cambios registrados».
- **CA-07-06:** En el panel del técnico, «Historial» de una orden asignada muestra lo mismo que la API, incluida la entrada `Técnicos`.
- **CA-07-07:** El diálogo se cierra con Escape y el foco regresa al botón.
- **CA-07-08:** `pnpm build` y `pnpm test` pasan, con pruebas de la carga, la lista vacía, el 404, los renglones y los nulos.

## Fuera de alcance
Historial en el formulario de edición; filtrar o buscar entradas; historial de clientes, direcciones, productos o personal; exportar o imprimir el historial; cambios en el backend.

## Supuestos y preguntas abiertas
- **S1 — Paneles del vendedor y del técnico, en diálogo, no en el formulario** (decisión del usuario, 2026-12-10).
- **S2 — Verificación en la BD real:** se crea un folio `ZZ-prueba-8`, se edita para generar entradas y se da de baja al terminar; sus entradas de historial se quedan en la tabla (la API no las borra).
