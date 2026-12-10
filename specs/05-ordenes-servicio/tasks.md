# Tareas — Spec 05 Órdenes de servicio y paneles
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Extraer cliente y dirección de `delivery.ts` a `seller/cliente-direccion.ts`, sin cambiar el comportamiento (las pruebas de entregas pasan igual) → `refactor(entregas): extraer cliente y dirección para reutilizarlos [spec-05]`
- [x] T02 Registro de servicio: catálogos de la API, responsable preseleccionado, cliente y dirección, materiales con `idProducto`, IVA como tasa con el estimado del trigger y técnicos opcionales (RF-05-01…06; RN-05-02, 03) → `feat(ordenes): conectar el registro de servicio a los catálogos [spec-05]`
- [x] T03 Guardar la orden y asignar técnicos sin duplicar; solo lectura; PDF con los datos del servidor mediante `ordenAPdf` (RF-05-07, 08; RN-05-01, 06) → `feat(ordenes): guardar la orden de servicio en la API [spec-05]`
- [x] T04 Panel del vendedor: pestañas de órdenes y entregas, tarjetas, saludo y «Ver PDF» (con `entregaAPdf`) (RF-05-09…11 y la parte de PDF de RF-05-12) → `feat(vendedor): listar órdenes y entregas desde la API [spec-05]`
- [x] T05 Panel del vendedor: diálogo de técnicos y cancelar con confirmación (RF-05-12; RN-05-04) → `feat(vendedor): asignar técnicos y cancelar folios [spec-05]`
- [x] T06 Panel del instalador: sus órdenes, estado por fecha, hoja, y comprobantes (listar, subir y abrir) (RF-05-13…16; RN-05-05) → `feat(instalador): órdenes asignadas y comprobantes [spec-05]`
- [x] T07 Verificar CA-05-01…10 en el navegador contra la API y registrar el resultado

## Verificación (2026-12-10, Edge contra la API de Render)

| Criterio | Resultado |
|---|---|
| CA-05-01 | ✅ Medios, estatus, métodos, disponibilidades, 17 productos y 7 empleados vienen de la API; «Ana Martínez» (amartinezh) preseleccionada y «Sin pagar» propuesto. |
| CA-05-02 | ✅ TX-0013 (ZZ-prueba-1): pantalla 49-55, material NB-X200 (`idProducto` 1, precio de lista), soporte Fijo y técnicos Roberto Hernández y Luis Ramírez. `GET /ordenes-servicio/301` coincide con lo capturado. |
| CA-05-03 | ✅ TX-0014: cliente nuevo ZZ-prueba-3 (correo de prueba real) con 1 cliente y 1 dirección. Reintento: con la primera `POST /ordenes-servicio` cortada se crearon cliente 602 y su dirección; el segundo intento solo envió `POST /ordenes-servicio` → TX-0015, sin duplicados. |
| CA-05-04 | ✅ Estimado de TX-0013: IVA 192.00 + 32.00 = 224.00, total 2,074.02; la BD devolvió lo mismo (soporte 450 sin IVA). |
| CA-05-05 | ✅ Tarjetas 7 órdenes / 2 sin técnico / 8 entregas = API; lo más reciente primero; saludo con el usuario en sesión. |
| CA-05-06 | ✅ TX-0014: se asignó Sofía Flores (la tarjeta bajó a 1), al reabrir aparecía marcada; al quitarla volvió a «Sin técnico». |
| CA-05-07 | ✅ «Cancelar» TX-0015: el diálogo nombra el folio; «No, conservarlo» no borra; al confirmar desaparece de la lista y de `GET /ordenes-servicio`. |
| CA-05-08 | ✅ «Ver PDF» de TX-0013 (teléfono, Guadalajara 12, Roma Nte., C.P. 06700, técnicos, IVA por sección y total 2,074.02) y de la entrega TX-0009 (teléfono, Av. Hidalgo 120, Centro, 56100, total 231.99). |
| CA-05-09 | ✅ lramirezs (Luis Ramírez) ve solo TX-0005, PL-0001 y TX-0013. «Ver hoja» de TX-0013 en modo vista (teléfono y total 2,074.02). `notas.txt` y un JPEG de 5 MB + 1 byte se rechazan sin enviar nada. Un JPEG de 2 KB se subió (1 POST, a nombre de Luis Ramírez), TX-0013 pasó a «Con comprobante» (tarjeta 2 → 1) y se abrió en otra pestaña. Ajuste: el selector se vacía tras subir. |
| CA-05-10 | ✅ `pnpm build` y `pnpm test` (73 pruebas) pasan. |

Datos de prueba que quedan: TX-0013 (ZZ-prueba-1), TX-0014 (cliente ZZ-prueba-3, 5599990003), cliente ZZ-prueba-4 (5599990004) y TX-0015 dada de baja; comprobante ZZ-prueba-comprobante.jpg en TX-0013.
