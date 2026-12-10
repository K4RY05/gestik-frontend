# Spec 03 — Personal: empleados, usuarios y roles
**Estado:** En implementación · **Depende de:** spec 01, specs 07 y 11 del backend y **specs 14 y 15 del backend** (reactivar empleados y rol en el empleado; disponibilidad del usuario)

## Objetivo
Que la pantalla "Usuarios y Trabajadores" lea y escriba en la API. Hoy muestra datos fijos y lo que se guarda se pierde al recargar. Se conserva el formulario único: por dentro llama a `/empleados` y `/usuarios` en el orden necesario.

## Historias de usuario
- Como administrador quiero registrar a un trabajador con su acceso en un solo formulario.
- Como administrador quiero corregir sus datos, su rol o su contraseña.
- Como administrador quiero desactivar a un trabajador (pierde el acceso) y reactivarlo después con el mismo acceso.

## Requisitos funcionales
- RF-03-01: Al abrirse, la pantalla DEBE cargar de la API empleados activos e inactivos, roles y sucursales, e indicar que está cargando. Si algo falla, lo dice y permite reintentar.
- RF-03-02: Cada fila muestra usuario y rol con los campos del propio empleado (`nombreUsuario`, `nombreRol`, spec 14 del backend). Los inactivos muestran el rol que tenían, para poder reactivarlos. Un empleado sin usuario muestra "Sin acceso".
- RF-03-03: **Alta** (formulario: nombre, correo opcional, sucursal, rol, usuario, contraseña), en este orden:
  1. `GET /usuarios/disponible?nombreUsuario=` (spec 15 del backend). Si no está disponible, se avisa junto al campo y **no se escribe nada** en la BD.
  2. `POST /usuarios`.
  3. `POST /empleados` con el `idUsuario` nuevo.

  Si falla el paso 2 no queda nada creado. Si falla el paso 3, se da de baja al usuario del paso 2 (`DELETE /usuarios/{id}`) para no dejar un acceso suelto; ningún empleado aparece en la tabla. *(Cambio del 2026-12-09: antes se creaba primero el empleado y, si el usuario fallaba, quedaba un empleado inactivo sin acceso que se podía reactivar.)*
- RF-03-04: **Edición**: si el nombre de usuario cambió, primero se consulta su disponibilidad (paso 1 del alta). Luego `PUT /usuarios/{idUsuario}` (sin `password` si se dejó en blanco) y `PUT /empleados/{id}` con su mismo `idUsuario`. Si el empleado no tiene usuario, se consulta, se crea (`POST /usuarios`) y se liga en el `PUT`.
- RF-03-05: **Desactivar**: `DELETE /empleados/{id}`; la API da de baja también su usuario. **Activar**: `PATCH /empleados/{id}/reactivar`; la API restaura también su usuario. Un inactivo no se edita.
- RF-03-06: El estatus funciona como en productos (spec 02): columna Activo/Inactivo, filtro por estado y botón "Activar/Desactivar" en la tabla. No hay botón "Eliminar" (es la misma baja lógica que "Desactivar") ni campo de estatus en el formulario.
- RF-03-07: Después de cada escritura, el listado se vuelve a pedir a la API.
- RF-03-08: Se conservan la búsqueda, los filtros (sucursal, rol, estado), la paginación y las tarjetas de totales, sobre los datos de la API.

## Reglas de negocio
- RN-03-01: Validación en el formulario, igual a la de la API: nombre obligatorio, máx. 75; correo con formato, máx. 120; usuario de 3 a 50 caracteres, solo letras sin acento, números, `.`, `_`, `-`; contraseña de mínimo 8 caracteres (obligatoria al crear, opcional al editar), no solo espacios. El límite de 72 bytes lo valida la API.
- RN-03-02: Los rechazos del servidor (409 usuario repetido, 400) se muestran en lenguaje claro y el formulario queda abierto.
- RN-03-03: El administrador no puede desactivarse a sí mismo (el botón queda deshabilitado en su fila), porque perdería el acceso a mitad de la sesión.
- RN-03-04: La contraseña no se registra en consola ni se guarda fuera del formulario; al cerrarlo se borra.

## Contrato de la API
Rutas bajo `/api/v1/gestik`. Todas son de administrador.

| Método | Ruta | Entrada | Respuesta OK | Errores |
|---|---|---|---|---|
| GET | `/empleados` | — | 200 `[{idEmpleado, nombre, correo, idSucursal, nombreSucursal, idUsuario, nombreUsuario, idRol, nombreRol}]` | 401 |
| GET | `/empleados/inactivos` | — | 200 lista de empleado | 401 · 403 |
| POST | `/empleados` | `{nombre, correo?, idSucursal, idUsuario?}` | 201 | 400 · 409 |
| PUT | `/empleados/{id}` | igual que `POST` | 200 | 400 · 404 · 409 |
| DELETE | `/empleados/{id}` | — | 204 | 400 · 404 |
| PATCH | `/empleados/{id}/reactivar` | — | 200 | 400 (sucursal inactiva) · 403 · 404 |
| POST | `/usuarios` | `{nombreUsuario, password, idRol}` | 201 | 400 · 409 |
| PUT | `/usuarios/{id}` | `{nombreUsuario, password?, idRol}` | 200 | 400 · 404 · 409 |
| GET | `/usuarios/disponible?nombreUsuario=` | — | 200 `{disponible}` | 400 · 403 |
| DELETE | `/usuarios/{id}` | — (solo si falla el alta del empleado) | 204 | 404 |
| GET | `/roles` | — | 200 `[{idRol, nombreRol}]` | 401 · 403 |
| GET | `/sucursales` | — | 200 `[{idSucursal, nombre, prefijoFolio, folioUltimo}]` | 401 |

## Criterios de aceptación
- CA-03-01: La tabla muestra los mismos empleados que `GET /empleados` más `GET /empleados/inactivos`, con usuario, rol (también el anterior de los inactivos), sucursal y estatus correctos.
- CA-03-02: Los filtros de sucursal y rol ofrecen las sucursales y roles de la API.
- CA-03-03: Un trabajador nuevo sigue en la lista al recargar y puede iniciar sesión con su usuario y contraseña, en la pantalla de su rol.
- CA-03-04: Un usuario repetido (activo o dado de baja) muestra el aviso, el formulario queda abierto y **no se crea nada**: la tabla y `GET /empleados/inactivos` siguen igual.
- CA-03-05: Editar nombre, correo, sucursal, rol y usuario se refleja al recargar; con la contraseña en blanco se sigue entrando con la anterior y con una nueva solo con la nueva.
- CA-03-06: "Desactivar" deja al trabajador Inactivo y ya no puede iniciar sesión; "Activar" lo regresa y vuelve a entrar con su contraseña. Ambos persisten al recargar.
- CA-03-07: En la fila del administrador con sesión abierta, "Desactivar" está deshabilitado.
- CA-03-08: Un usuario con acento o una contraseña de 7 caracteres no se envían.
- CA-03-09: Si la carga falla, la pantalla lo dice y "Reintentar" la recupera.

## Fuera de alcance
CRUD de roles y sucursales (solo se leen); usuarios sin empleado; reactivar usuarios sueltos; cambio de contraseña por el propio usuario.

## Supuestos y preguntas abiertas
- S1: Requiere la spec 14 del backend desplegada en Render (el proxy apunta allá). Hasta entonces, "Activar" responde 404/405.
- S2: La verificación escribe en la base real con trabajadores `ZZ-prueba-…` / `zz-prueba-…`, que quedan desactivados al terminar.
- S3: Los datos fijos actuales (sucursales "Central" y "Norte", roles y los 4 empleados) se eliminan: todo viene de la API. En el alcance de las specs 01 y 02 no quedan datos de prueba (revisado el 2026-12-09); los de métricas, vendedor e instalador se quitan en las specs 04 a 06.
- S4: Queda un caso raro de alta a medias: el usuario se crea pero el `POST /empleados` falla (p. ej. la sucursal se dio de baja en ese momento). El usuario se da de baja y su nombre queda reservado; no aparece en la tabla. Garantizar "todo o nada" del todo requeriría un endpoint del backend que cree ambos en una sola transacción.
- S5: Los empleados sin acceso que dejó la versión anterior durante las pruebas siguen en la BD como inactivos; la API no tiene borrado físico.
