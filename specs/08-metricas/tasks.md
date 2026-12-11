# Tareas — Spec 08 Métricas
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Modelo `Folio`, carga de los seis recursos y cálculos del dashboard sobre datos reales, sin datos de ejemplo (RF-08-01…03; RN-08-01…04) → `feat(metricas): calcular el dashboard con los folios de la API [spec-08]`
- [x] T02 Plantilla: cargando y error con «Reintentar», alertas y tablas nuevas (sin comprobante, saldo, cancelados), textos y vacíos (RF-08-04…07) → mismo commit que T01: la plantilla usaba los nombres viejos y no compilaba por separado
- [ ] T03 Verificar CA-08-01…07 en el navegador contra la API de Render (incluido el 200 de `/canceladas` para el administrador, pendiente de la spec 17 del backend), registrar el resultado y dar de baja los datos de prueba
