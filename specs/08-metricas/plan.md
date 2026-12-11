# Plan — Spec 08 Métricas
**Spec:** [spec.md](spec.md) · **Patrón:** el de las specs 05 a 07 (`HttpClient` + `firstValueFrom`, signals y `computed`). La forma del dashboard (`admin/metrics`) se conserva: plantillas `donaTpl` y `barrasTpl`, rejilla y estilos.

## Archivos
| Archivo | Cambio |
|---|---|
| `admin/metrics/folios.ts` (nuevo) | Modelo único `Folio` (orden o entrega) y la función pura `aFolios(ordenes, entregas, sucursales)` que lo arma: tipo, id, folio, fecha de creación, fecha del trabajo, sucursal (por prefijo), vendedor, cliente, ciudad, total, saldo, estatus, método, medio, técnicos y líneas (`detalle` o `materiales`: descripción, idProducto, cantidad, precio). Sin `new Date()`. |
| `admin/metrics/folios.spec.ts` (nuevo) | Pruebas de `aFolios` (sucursal por prefijo, ciudad, líneas, cancelados). |
| `admin/metrics/metrics.ts` | Se borran `crearDatos()` y los tipos de ejemplo. `cargar()` pide los seis recursos con `Promise.all`; signals `cargando` y `error`. Los `computed` existentes se reescriben sobre `Folio[]`: filtros, KPIs (con saldo por cobrar), alertas (sin técnico, sin comprobante, saldo, cancelados), tendencia, sucursales, estatus, rankings, donas y tablas. |
| `admin/metrics/metrics.html` | Estados «Cargando métricas…» y error con «Reintentar». Textos: «Sin ticket» → «Sin comprobante», «Sin instalador» → «Sin técnico», «Instaladores» → «Técnicos», «Alcaldías» → «Ciudades»; KPI y alerta «Saldo por cobrar»; tabla «Instalaciones sin comprobante». Donas sin datos → «Sin datos en este periodo». |
| `admin/metrics/metrics.spec.ts` | Pruebas del componente con `HttpTestingController`: carga, KPIs con cancelados aparte, filtros de periodo y sucursal, alertas y error. |
| `shared/pdf-templates/.../orden-pdf.ts` y `entrega-pdf.ts` | Campo opcional `estatus?: string` en `OrdenServicio` y `EntregaApi` (lo trae la API desde la spec 17). |

## Decisiones
- **Un solo modelo** para órdenes y entregas: los `computed` dejan de distinguir tipos salvo en la tendencia y en «sin técnico» y «sin comprobante», que solo aplican a órdenes.
- **Sucursal** = la de `/sucursales` cuyo `prefijoFolio` coincide con el folio (`TX-0001` → `TX`); sin coincidencia, «Sin sucursal».
- **Ciudad** = la que saca `coloniaYCiudad` del texto de la dirección (se reutiliza la expresión del panel del técnico, movida a `folios.ts` para no depender del componente). Entregas sin dirección no cuentan.
- **Categoría** = `nombreCategoria` del producto por `idProducto`; sin producto o dado de baja, «Otros».
- **Hoy** = `fechaISO()` local (texto `AAAA-MM-DD`), como ya hacen `hoyISO` y el panel del técnico.
- **Colores** del estatus: los mismos tonos que ya usa la dona (verde, ámbar, rojo) y las etiquetas `.ui-status`.
- Sin dependencias nuevas ni cambios en el backend (la spec 17 ya está en Render).

## Riesgos
- El dashboard calcula todo en el navegador con los listados completos (S4 de la spec).
- La verificación mueve datos compartidos con Render: se crea `ZZ-prueba-10`, se cancela al final y queda en los cancelados.
