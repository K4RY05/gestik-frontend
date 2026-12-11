# Plan — Spec 07 Historial de cambios
**Spec:** [spec.md](spec.md) · **Patrón:** el de las specs 05 y 06 (`HttpClient` + `firstValueFrom`, signals, diálogos `modal-backdrop` / `modal-card` de `src/styles`)

## Archivos
| Archivo | Cambio |
|---|---|
| `shared/historial/historial.{ts,html,css,spec.ts}` (nuevo) | Componente `app-historial` con entradas `ruta` (`'ordenes-servicio'` o `'entregas'`), `id` y `folio`, y salida `cerrar`. Al crearse pide `GET /{ruta}/{id}/historial` y muestra cargando, lista vacía, 404, error con «Reintentar» o las entradas con su tabla Campo / Antes / Después. Tipos `Historial` y `Cambio` con los nombres de los DTO. |
| `seller/mainsaller/mainsaller.{ts,html,spec.ts}` | Botón «Historial» en cada fila de órdenes y de entregas; signal `historialDe` que monta el componente. |
| `installer/maininstaler/maininstaler.{ts,html,spec.ts}` | Botón «Historial» en cada orden; mismo signal y componente. |

## Decisiones
- **Un componente compartido** para los dos paneles: el diálogo y su lógica no se duplican. El panel solo decide cuándo montarlo (`@if (historialDe(); as h)`), así cada apertura pide el historial actual y no hay caché que invalidar.
- **Fecha sin zona:** `fechaClara(fecha)` (ya entiende el prefijo `AAAA-MM-DD`) más `fecha.slice(11, 16)` para la hora. Nunca `new Date()` (RN-07-02).
- **Valores:** se pintan tal cual con `white-space: pre-line` (los `\n` de las listas se ven como renglones); `null` → «—».
- **Errores:** el 404 lo maneja el componente con su propio aviso, como hacen los formularios de la spec 06; el resto lo avisa el interceptor y el diálogo ofrece «Reintentar».
- **Accesibilidad:** `role="dialog"`, `aria-modal`, `aria-labelledby`; al abrir, el foco va a «Cerrar»; Escape cierra; al destruirse, el foco vuelve al elemento que estaba activo al abrirlo (el botón «Historial»).
- Sin dependencias nuevas ni cambios en el backend.

## Riesgos
- Entradas largas (una creación con muchas pantallas): el diálogo necesita alto máximo con desplazamiento.
- La verificación necesita un folio con cambios: se crea `ZZ-prueba-8`, se edita y se da de baja; sus entradas de historial se quedan en la tabla.
