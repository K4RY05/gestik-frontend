# Tareas — Spec 07 Historial de cambios
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Componente compartido `app-historial`: carga, entradas, tabla de cambios con renglones y «—», vacío, 404, «Reintentar», Escape y foco (RF-07-02…07; RN-07-01…03) → `feat(historial): diálogo con el historial de un folio [spec-07]`
- [x] T02 Botón «Historial» en el panel del vendedor (órdenes y entregas) y en el del técnico (RF-07-01) → `feat(paneles): ver el historial de cada folio [spec-07]`
- [x] T03 Verificar CA-07-01…08 en el navegador contra la API, registrar el resultado y dar de baja los datos de prueba

## Verificación (2026-12-10, Chrome contra la API de Render)

Datos de prueba: cliente ZZ-prueba-8 (1001), dirección 901, orden TX-0025 (701) y entrega TX-0024 (701). Ediciones hechas por la API: orden (fecha, observaciones, una pantalla más), técnicos (Luis Ramírez) y entrega (cantidad y costo de envío). Sesiones de vendedor (amartinezh) y técnico (lramirezs).

| CA | Resultado |
|----|-----------|
| CA-07-01 | ✅ «Historial» de TX-0025 en el panel del vendedor: Técnicos, Edición y Creación, en el orden y con los datos de `GET /ordenes-servicio/701/historial`. |
| CA-07-02 | ✅ TX-0024: Edición (costo de envío 150.00 → 0.00, productos 1 → 2 × MK-3260T, total 869.99 → 1391.98) y Creación, igual que `GET /entregas/701/historial`. |
| CA-07-03 | ✅ Las dos pantallas de TX-0025 se ven en renglones (`white-space: pre-line`); observaciones y técnicos vacíos, como «—». |
| CA-07-04 | ✅ La API da `2026-12-10T18:50:…` y el diálogo muestra «10 dic 2026 · 18:50». |
| CA-07-05 | ✅ TX-0005 muestra «Este folio no tiene cambios registrados…». |
| CA-07-06 | ✅ En el panel del técnico (lramirezs), TX-0025 muestra lo mismo, con la entrada «Técnicos» (— → Luis Ramírez). |
| CA-07-07 | ✅ Escape cierra el diálogo y el foco vuelve a «Ver el historial del folio TX-0025» (en los dos paneles). |
| CA-07-08 | ✅ `pnpm build` sin errores y `pnpm test` 95/95 (carga, lista vacía, 404, «Reintentar», renglones, nulos, Escape y foco). El 404 solo se prueba en unitarias: los paneles no listan folios cancelados. |

Bajas lógicas (204): orden 701, entrega 701, dirección 901, cliente 1001. Sus entradas de historial se quedan en la tabla.
