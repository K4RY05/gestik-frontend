# Tareas — Spec 05 Órdenes de servicio y paneles
Una tarea a la vez: código → `pnpm build` y `pnpm test` → commit → `[x]`.

- [x] T01 Extraer cliente y dirección de `delivery.ts` a `seller/cliente-direccion.ts`, sin cambiar el comportamiento (las pruebas de entregas pasan igual) → `refactor(entregas): extraer cliente y dirección para reutilizarlos [spec-05]`
- [x] T02 Registro de servicio: catálogos de la API, responsable preseleccionado, cliente y dirección, materiales con `idProducto`, IVA como tasa con el estimado del trigger y técnicos opcionales (RF-05-01…06; RN-05-02, 03) → `feat(ordenes): conectar el registro de servicio a los catálogos [spec-05]`
- [ ] T03 Guardar la orden y asignar técnicos sin duplicar; solo lectura; PDF con los datos del servidor mediante `ordenAPdf` (RF-05-07, 08; RN-05-01, 06) → `feat(ordenes): guardar la orden de servicio en la API [spec-05]`
- [ ] T04 Panel del vendedor: pestañas de órdenes y entregas, tarjetas, saludo y «Ver PDF» (con `entregaAPdf`) (RF-05-09…11 y la parte de PDF de RF-05-12) → `feat(vendedor): listar órdenes y entregas desde la API [spec-05]`
- [ ] T05 Panel del vendedor: diálogo de técnicos y cancelar con confirmación (RF-05-12; RN-05-04) → `feat(vendedor): asignar técnicos y cancelar folios [spec-05]`
- [ ] T06 Panel del instalador: sus órdenes, estado por fecha, hoja, y comprobantes (listar, subir y abrir) (RF-05-13…16; RN-05-05) → `feat(instalador): órdenes asignadas y comprobantes [spec-05]`
- [ ] T07 Verificar CA-05-01…10 en el navegador contra la API y registrar el resultado
