# Tareas — Spec 08 Métricas
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Modelo `Folio`, carga de los seis recursos y cálculos del dashboard sobre datos reales, sin datos de ejemplo (RF-08-01…03; RN-08-01…04) → `feat(metricas): calcular el dashboard con los folios de la API [spec-08]`
- [x] T02 Plantilla: cargando y error con «Reintentar», alertas y tablas nuevas (sin comprobante, saldo, cancelados), textos y vacíos (RF-08-04…07) → mismo commit que T01: la plantilla usaba los nombres viejos y no compilaba por separado
- [x] T03 Verificar CA-08-01…07 en el navegador contra la API de Render (incluido el 200 de `/canceladas` para el administrador, pendiente de la spec 17 del backend), registrar el resultado y dar de baja los datos de prueba

## Verificación (2026-12-10, Chrome contra la API de Render)

Sesión de administrador. Datos de prueba: cliente ZZ-prueba-10 (1201), dirección 1101, orden TX-0028 (901).

| CA | Resultado |
|----|-----------|
| CA-08-01 | ✅ Con «Todo» y «Todas»: 29 folios, ingresos $16,526, saldo $6,544 en 6 folios, 19 cancelados y 2 completados, igual que la suma de `GET /ordenes-servicio`, `/entregas` y los dos `/canceladas` (200 para el administrador en Render). |
| CA-08-02 | ✅ Plutarco: solo PL-0001 y PL-0002 ($6,240). 7 días: 20 folios y $2,668, tendencia por día (7 puntos); 30 días: 30 puntos; «Todo»: por semana. |
| CA-08-03 | ✅ TX-0028 sin técnico suma 1 a «Sin técnico»; con un comprobante pasa a Completada (3) y sale de las alertas; al cancelarla, cancelados 19 → 20 e ingresos vuelven a $16,526. |
| CA-08-04 | ✅ TX-0028 con instalación de ayer y sin comprobante aparece en «Sin comprobante» y en la tabla «Instalaciones sin comprobante». |
| CA-08-05 | ✅ Vendedores (Ana Martínez 7, María López 2, Roberto Hernández 1), técnicos (Juan Pérez 3, Luis Ramírez 2, Sofía Flores 1) y métodos de pago coinciden con lo calculado de la API. |
| CA-08-06 | ✅ Con un recurso fallando solo se ve «No se pudieron cargar las métricas.» y «Reintentar» (sin conteos ni gráficas; se corrigió el subtítulo que mostraba el conteo anterior); «Reintentar» vuelve a cargar todo. |
| CA-08-07 | ✅ `pnpm build` sin errores y `pnpm test` 101/101 (modelo `aFolios`, indicadores con cancelados aparte, filtros y error). |

Bajas lógicas (204): orden 901 (queda en cancelados), dirección 1101 y cliente 1201. El comprobante 501 de TX-0028 no se pudo borrar después de cancelar la orden (404); queda ligado a un folio cancelado.
