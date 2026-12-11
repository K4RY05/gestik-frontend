# Spec 08 — Dashboard de métricas con datos reales
**Estado:** Verificada · **Depende de:** specs 02 a 05, spec 17 del backend (estatus y cancelados)

## Objetivo
El dashboard del administrador (`/admin/main`) hoy se dibuja con datos de ejemplo generados en el navegador. Esta spec lo conecta a la API: los mismos indicadores y gráficas, calculados con los folios reales (órdenes de servicio y entregas). Lo que la API no tiene se quita o se cambia por un dato equivalente que sí existe.

## Historias de usuario
- Como administrador quiero ver cuántos folios e ingresos hubo en un periodo y por sucursal, para saber cómo va el negocio.
- Como administrador quiero ver qué requiere atención (órdenes sin técnico, instalaciones pasadas sin comprobante, saldos por cobrar y cancelaciones) para actuar a tiempo.
- Como administrador quiero saber qué vendedores, técnicos, productos, ciudades, métodos de pago y medios de contacto mueven más folios.

## Análisis: front ↔ API
| Sección del dashboard | Hoy (datos de ejemplo) | API | Decisión |
|---|---|---|---|
| Fuente | `crearDatos()` en el navegador | `GET /ordenes-servicio`, `/entregas`, `/ordenes-servicio/canceladas`, `/entregas/canceladas`, `/sucursales` y `/productos` | Se piden al entrar; si falla alguna, aviso con «Reintentar» |
| Estatus (Pendiente / Completada / Cancelada) | Campo inventado | Campo `estatus` (spec 17 del backend): Completada = tiene comprobante | Se usa tal cual; el front no lo recalcula |
| Periodo | Fecha de creación | `fechaCreacion` (orden) y `fecha` (entrega) | Igual: 7, 30, 90 días o todo |
| Sucursal | Sucursal del vendedor | Prefijo del folio (`TX`, `PL`) ↔ `prefijoFolio` de `/sucursales` | La sucursal es la del prefijo del folio |
| Ingresos y ticket promedio | Suma de `total_final` | `total` de cada folio activo | Suma de `total` de los no cancelados |
| Saldo por cobrar | No existe | `saldo` de cada folio | KPI y alerta nuevos: folios activos con `saldo > 0` |
| Folios sin ticket | `folio_ticket` inventado | Comprobantes (spec 10) | «Instalaciones sin comprobante»: órdenes `Pendiente` con fecha de instalación pasada (decisión del usuario) |
| Órdenes sin técnico | Asignaciones inventadas | `tecnicos` vacío en órdenes pendientes | Igual |
| Vendedores | Empleado del folio | `nombreEmpleado` (orden) y `nombreVendedor` (entrega) | Igual |
| Instaladores | Asignaciones | `tecnicos` de cada orden | «Técnicos con más órdenes» |
| Alcaldías | Campo inventado | Solo hay `direccion` en texto («calle, Col. colonia, ciudad, C.P. …») | «Ciudades con más folios», tomando la ciudad del texto, como el panel del técnico; las entregas en sucursal no cuentan |
| Productos más vendidos / que más ingresan | Detalle inventado | `detalle` de entregas y `materiales` de órdenes (descripción, cantidad, precio) | Por descripción; ingreso = cantidad × precio unitario |
| Ventas por categoría | Categoría del producto | `idProducto` → `nombreCategoria` de `/productos` | Las filas sin producto o con producto dado de baja cuentan como «Otros» |
| Método de pago / medio de contacto | Catálogos inventados | `metodoPago` y `medioContacto` de cada folio | Los nombres que traiga la API |
| Folios cancelados recientes | Inventados | `/…/canceladas` | Tabla con los 6 más recientes (por fecha de creación; la API no guarda la fecha de cancelación) |

## Requisitos funcionales
- **RF-08-01:** Al entrar a `/admin/main` se piden los seis recursos a la vez; mientras llegan se muestra «Cargando métricas…». Si falla alguno, se muestra un aviso con «Reintentar» y no se dibujan datos de ejemplo.
- **RF-08-02:** Filtros de periodo (7, 30, 90 días o todo, por fecha de creación) y de sucursal (las de `/sucursales`, por prefijo del folio). Todo el dashboard se recalcula al cambiarlos.
- **RF-08-03:** Indicadores: folios, ingresos, ticket promedio, saldo por cobrar, cancelados y tasa de cancelación, completados, clientes distintos y unidades vendidas.
- **RF-08-04:** «Requieren atención»: órdenes pendientes sin técnico, instalaciones pasadas sin comprobante, folios con saldo por cobrar y cancelados del periodo.
- **RF-08-05:** Gráficas: servicios y entregas por día o semana; folios por sucursal; estatus (Pendiente / Completada / Cancelada); vendedores, técnicos, ciudades, productos por unidades y por ingreso; ventas por categoría, ingresos por método de pago y folios por medio de contacto.
- **RF-08-06:** Tablas: cancelados recientes e instalaciones sin comprobante (las 6 más recientes de cada una), con folio, fecha, vendedor, sucursal y total.
- **RF-08-07:** Sin folios en el periodo, cada gráfica dice «Sin datos en este periodo» en lugar de quedar vacía.

## Reglas de negocio
- **RN-08-01:** Los cancelados solo cuentan en el estatus, la tasa de cancelación, la alerta y la tabla de cancelados; ingresos, saldos, productos, rankings y categorías usan solo folios no cancelados.
- **RN-08-02:** El front no recalcula importes: usa `total`, `saldo` y los precios que da la API.
- **RN-08-03:** «Hoy» es la fecha local del navegador; las fechas de la API (`AAAA-MM-DD`) se comparan como texto, sin `new Date()` de por medio.
- **RN-08-04:** La consola no registra datos de clientes ni importes.

## Contrato de la API
Rutas bajo `/api/v1/gestik`. Todas `GET`, para `Administrador`.

| Ruta | Uso | Errores |
|---|---|---|
| `/ordenes-servicio` | Órdenes activas con `estatus` | 401 |
| `/entregas` | Entregas activas con `estatus` | 401 |
| `/ordenes-servicio/canceladas` | Órdenes canceladas (spec 17 del backend) | 401 · 403 |
| `/entregas/canceladas` | Entregas canceladas (spec 17 del backend) | 401 · 403 |
| `/sucursales` | Nombre y prefijo de folio | 401 |
| `/productos` | Categoría de cada producto activo | 401 |

## Criterios de aceptación
- **CA-08-01:** Con «Todo» y «Todas», el número de folios, los ingresos y el saldo coinciden con la suma de los listados de la API (los cancelados aparte).
- **CA-08-02:** Al filtrar por sucursal solo cuentan los folios con su prefijo; al cambiar el periodo cambian los totales y la gráfica de tendencia.
- **CA-08-03:** Una orden de prueba sin técnico aparece en «sin técnico»; al subirle un comprobante cuenta como Completada; al cancelarla aparece en cancelados y sale de ingresos.
- **CA-08-04:** Una orden de prueba con fecha de instalación pasada y sin comprobante aparece en «Instalaciones sin comprobante».
- **CA-08-05:** Los rankings de vendedores, técnicos, productos, ciudades, métodos y medios coinciden con los datos de la API.
- **CA-08-06:** Si la API falla, se ve el aviso con «Reintentar» y no hay datos de ejemplo en ningún lado.
- **CA-08-07:** `pnpm build` y `pnpm test` pasan, con pruebas del cálculo de indicadores, filtros, cancelados, ciudad y estado de error.

## Fuera de alcance
Exportar el dashboard; comparar contra el periodo anterior; métricas de productos o personal fuera de los folios; un endpoint de métricas agregadas en la API (se calcula en el front); fecha real de cancelación.

## Supuestos y preguntas abiertas
- **S1 — Cancelados y estatus desde la API** (decisión del usuario, 2026-12-10): requiere la spec 17 del backend, que se implementa y despliega antes de esta.
- **S2 — Completada = tiene comprobante** (decisión del usuario, 2026-12-10).
- **S3 — Instalaciones sin comprobante:** órdenes pendientes con fecha de instalación anterior a hoy (decisión del usuario, 2026-12-10).
- **S4 — Volumen:** el dashboard calcula todo en el navegador con los listados completos; suficiente para el volumen actual (decenas de folios).
- **S5 — Verificación:** se crea un folio `ZZ-prueba-9` para mover los indicadores y se da de baja al terminar; como queda cancelado, sigue contando en los cancelados.
