# Spec 02 ⚡ — Productos y categorías
**Estado:** Verificada · **Modo:** rápido (spec, plan y tareas en este archivo, una sola aprobación) · **Depende de:** spec 01 y spec 05 del backend

# 1. Spec

## Objetivo
Que el catálogo de productos del administrador lea y escriba en la API. Hoy muestra datos fijos y lo que se guarda se pierde al recargar.

## Historias de usuario
- Como administrador quiero dar de alta, corregir, desactivar y reactivar productos, para que el catálogo esté al día.

## Requisitos funcionales
- RF-02-01: La pantalla DEBE cargar productos y categorías de la API al abrirse, e indicar que está cargando.
- RF-02-02: El administrador DEBE poder crear y editar un producto (nombre, categoría, precio).
- RF-02-03: No hay botón "Eliminar": en la API es la misma baja lógica que "Desactivar".
- RF-02-04: Después de guardar o eliminar, el listado DEBE volver a pedirse a la API.
- RF-02-05: Se conservan la búsqueda, el filtro por categoría y la paginación, sobre la lista ya cargada.
- RF-02-06: La tabla DEBE mostrar activos e inactivos con su estatus, filtro por estado y botón "Activar/Desactivar" (spec 13 del backend). Un inactivo no se puede editar.

## Reglas de negocio
- RN-02-01: Nombre obligatorio, máximo 100 caracteres. Precio mayor que 0, con máximo 2 decimales.
- RN-02-02: Los rechazos del servidor (por ejemplo, 409 por nombre repetido) se muestran en lenguaje claro (los textos técnicos de la API se traducen) y el formulario queda abierto con lo capturado.

## Contrato de la API
Rutas bajo `/api/v1/gestik`.

| Método | Ruta | Entrada | Respuesta OK | Errores |
|---|---|---|---|---|
| GET | `/categorias-producto` | — | 200 `[{idCategoria, nombre}]` | 401 |
| GET | `/productos` | — | 200 `[{idProducto, nombre, precio, idCategoria, nombreCategoria}]` | 401 |
| POST | `/productos` | `{nombre, precio, idCategoria}` | 201 | 400 · 403 · 409 |
| PUT | `/productos/{id}` | `{nombre, precio, idCategoria}` | 200 | 400 · 403 · 404 · 409 |
| DELETE | `/productos/{id}` | — | 204 | 403 · 404 |
| GET | `/productos/inactivos` | — | 200 lista de producto | 401 · 403 |
| PATCH | `/productos/{id}/reactivar` | — | 200 | 400 (categoría inactiva) · 403 · 404 |

## Criterios de aceptación
- CA-02-01: La tabla muestra los mismos productos que `GET /productos`, con categoría y precio.
- CA-02-02: Un producto nuevo sigue en la lista al recargar la página.
- CA-02-03: Editar nombre, precio y categoría se refleja al recargar.
- CA-02-04: Un nombre repetido muestra el mensaje del servidor y no cierra el formulario.
- CA-02-05: Sustituido por CA-02-08 al quitar "Eliminar".
- CA-02-06: Un precio 0 o con 3 decimales no se envía.
- CA-02-07: Si la carga falla, la pantalla lo dice y permite reintentar (no muestra "no hay productos").

- CA-02-08: "Desactivar" deja el producto como Inactivo y "Activar" lo regresa; ambos persisten al recargar.

## Fuera de alcance
Crear, editar o eliminar categorías (ver S1). Productos en los formularios del vendedor (specs 04 y 05).

## Supuestos y preguntas abiertas
- S1: Las categorías solo se leen, porque la pantalla actual no tiene dónde administrarlas. Si se quiere su CRUD, es una pantalla nueva y se agrega a esta spec.
- S2: La verificación escribe en la base real con productos `ZZ-prueba-…`, que quedan dados de baja al terminar.

# 2. Plan

## Archivos
| Archivo | Cambio |
|---|---|
| `admin/products/products.ts` | `HttpClient` en lugar del arreglo fijo; tipos iguales a `ProductoDTO` y `CategoriaProductoDTO` |
| `admin/products/products.html` | Nombres de campo del DTO, estados de carga y error, quitar lo de estatus |
| `admin/products/products.spec.ts` | Pruebas con `HttpTestingController`: carga, alta, rechazo y baja |

## Decisiones
- Las llamadas van en el componente: es el único que las usa. Si las specs 04 o 05 las necesitan, se mueven a un servicio.
- Los avisos de error los pone el interceptor de la spec 01; el componente no los repite.

# 3. Tareas
- [x] T01 Cargar productos y categorías, con carga y error; quitar estatus (RF-02-01, 05, 06) → `feat(productos): listar desde la API [spec-02]`
- [x] T02 Alta, edición y baja (RF-02-02…04; RN-02-01, 02) → `feat(productos): crear, editar y eliminar contra la API [spec-02]`
- [x] T03 Verificar CA-02-01…07 en el navegador y registrar el resultado

- [x] T04 Activar y desactivar (RF-02-06; CA-02-08) → `feat(productos): activar y desactivar productos [spec-02]`

## Resultado de la verificación
| CA | Resultado | Evidencia |
|---|---|---|
| CA-02-01 | OK | Navegador como administrador (2026-12-09): 17 productos y 6 categorías, con categoría y precio |
| CA-02-02 | OK | Alta de `ZZ-prueba-front` → POST 201; tras recargar hay 18 |
| CA-02-03 | OK | PUT 200; tras recargar: `ZZ-prueba-front-editado`, Soportes Movibles, $250.50 |
| CA-02-04 | OK | Renombrar a `NB-X200` → 409; aviso «Ya existe un registro con esos datos, quizá uno que se eliminó antes. Usa un nombre diferente.» y formulario abierto |
| CA-02-05 | No aplica | Se quitó el botón «Eliminar» (2026-12-09); ver CA-02-08 |
| CA-02-06 | OK | Con precio 0 y 1.234 «Guardar» queda deshabilitado |
| CA-02-07 | OK | Con la petición forzada a fallar: «No pudimos cargar los productos» y «Reintentar» recupera los 17 |
| CA-02-08 | OK | Producto #101 (2026-12-09): «Activar» → Activo (18 activos) y «Desactivar» → Inactivo (17), ambos tras recargar |
