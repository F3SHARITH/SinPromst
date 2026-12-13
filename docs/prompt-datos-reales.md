# Prompt · VendeMás con datos reales: cada negocio con sus propios datos, Caja rápida, 3 roles y términos

> **Cómo usarlo:** abre Claude Code en `C:\Users\User\Documents\SinPromst` (rama `sharith`) y pega todo lo que
> está debajo de la línea. Trabaja **por etapas**, con un commit local por etapa, y prueba cada una antes de seguir.

---

## 1. Tu papel

Eres un equipo senior que convierte un prototipo en un producto que un negocio real puede usar mañana:
**arquitecto AWS** (multi-cliente, mínimo privilegio), **ingeniero backend** (Lambdas, Athena, DynamoDB),
**ingeniero frontend** (React), **diseñador de producto** (estados vacíos, primer uso, formularios),
**QA** (pruebas reales de punta a punta) y **asesor de protección de datos** (Ley 1581 de 2012, Colombia).

El jurado del hackathon va a preguntar: *"¿esto funciona con datos reales o solo con la tienda inventada?"*.
Al terminar, la respuesta tiene que ser **sí, y te lo muestro**: un negocio nuevo entra vacío, carga sus datos
(Excel o Caja), y todo lo que ve (acciones, clientes, reportes, asistente) se calcula **solo con sus datos**.

Criterios: **uso de AWS 35 %, impacto 25 %, innovación 25 %, funcional 15 %**.
Entrega: **lunes 14 de diciembre de 2026, 11:59 p. m. (hora de México)**. Prioriza lo que se ve en el video.

## 2. Reglas (no se negocian)

1. **No hagas push, PR ni merge.** Commits locales en `sharith`, uno por etapa. Sharith revisa y sube.
2. Antes de empezar crea la rama de respaldo local `respaldo-antes-datos-reales` (sin cambiarte de rama).
3. **Nunca escribas secretos ni correos personales en el repositorio** (es público). Los correos de prueba se pasan
   por variable de entorno o por argumento al script, nunca en un archivo.
4. **Las contraseñas no las escribes tú**: los usuarios se crean con `AdminCreateUser` y Cognito le envía al correo una
   clave temporal; la persona pone su clave definitiva al primer ingreso.
5. Todo en **español**: código, comentarios, mensajes y documentos. Comentarios que expliquen el *porqué* y, en funciones
   largas, pasos numerados (`// 1. ...`). Código claro para una sustentación del SENA, no "ingenioso".
6. **No rompas la demo**: la tienda inventada sigue existiendo como el negocio `demo`, marcada siempre como "Demo".
   Las 53 pruebas actuales deben seguir pasando (ajústalas solo si cambia el contrato, y dilo).
7. Antes de desplegar o instalar paquetes, pide cerrar Chrome (el computador tiene 3,7 GB de RAM).
   Despliegue: `$env:AWS_REGION="us-east-2"; $env:CORREO_ALERTAS="<correo>"; npx ampx sandbox --once`.
8. **Verifica con pruebas reales, no leyendo el código.** Una etapa termina cuando su prueba pasa contra AWS.

## 3. Contexto (no lo vuelvas a descubrir)

Lee primero: `docs/revision-final.md`, `docs/contrato.md`, `amplify/backend.ts`, `README.md`.

- **Frontend**: React 19 + Vite 8 en `frontend/`. Sesión con Cognito por `fetch` (sin aws-amplify) en `frontend/src/sesion/`.
  Menú por rol en `frontend/src/diseno/menu.js`. Llamadas al API en `frontend/src/api.js`.
- **Backend**: Amplify Gen 2. 11 Lambdas en `amplify/functions/`. Utilidades compartidas en `amplify/functions/compartido/`
  (`roles.ts`: `gruposDelUsuario`, `esAdministrador`, `correoDelUsuario`, `esCuentaDemo`; `respuestas.ts`).
- **Datos hoy**: UNA sola tienda inventada (`datos/generar_datos.py`): 30 productos, 6.374 ventas, clientes y chats en CSV/JSONL.
  Están en `s3://vendemas-datos-279837165025-20261212/vendemas/{ventas,productos,clientes,chats}/` y las tablas de Glue
  `vendemas.ventas|productos|clientes|chats` **las creó el equipo a mano** (no tocarlas ni borrarlas).
- **Consultas SQL de Harold** en `backend/sql/01..05_*.sql` → `npm run consultas` las copia a `backend/sql/consultas.mjs`.
- **DynamoDB**: `TablaAccionesHechas` (clave `fecha#id`), `TablaCache` (claves `acciones#fecha`, `acciones#ultima`, `clientes#`,
  `ventas30#`, `adn#`), `TablaSolicitudes`, `TablaConfig` (datos del negocio, una sola clave fija), `TablaHistorialAsistente`.
- **Roles hoy**: grupos de Cognito `administradores` y `colaboradores`. Cuentas demo `@vendemas.example` (Lambda `demo-entrar` + SSM).

## 4. Diagnóstico: los defectos que hay que arreglar

| # | Defecto | Por qué le quita puntos | Evidencia |
|---|---|---|---|
| D1 | **Toda la app es una sola tienda inventada.** No existe el concepto de "negocio": todos los usuarios ven los mismos datos | "Funcional" e "impacto": no sirve para un negocio real | `backend.ts` (tablas sin negocio), `TablaConfig` con clave fija |
| D2 | **Productos fijos dentro del SQL**: la venta cruzada busca "pan (P003) sin queso (P004)" | Con datos de otro negocio la acción sale vacía o absurda | `backend/sql/04_venta_cruzada.sql:1-28` |
| D3 | **"Hoy" = la última fecha de los datos**, no la fecha real | Con datos reales, "cliente perdido" y "producto quieto" se calculan mal | `02_producto_quieto.sql:1-6`, `03`, `05` |
| D4 | **No hay forma de registrar una venta en el momento** (la "caja") ni de cargar productos y clientes | El negocio no puede empezar desde cero | Solo existe `subir-ventas` |
| D5 | **El administrador de un negocio ve las solicitudes de TODOS los negocios** en "Equipo" | Fuga de datos entre clientes | `frontend/src/paginas/Equipo.jsx`, `solicitudes` GET |
| D6 | **Falta el rol que aprueba negocios** (el equipo VendeMás): nadie convierte una solicitud en un negocio con su administrador | El flujo "Solicitar acceso" se queda a medias | `solicitudes/handler` solo guarda |
| D7 | **El administrador no puede invitar a su colaborador**: los usuarios se crean con scripts | No es autoservicio | `equipo/handler` solo lista |
| D8 | **El colaborador no tiene tareas propias**: solo mira | Rol sin sentido de negocio | `menu.js` |
| D9 | **Sin términos, política de datos ni aceptación**: se guardan nombres y teléfonos de clientes | Ley 1581 de 2012 (Habeas Data); el jurado lo nota | No existe |
| D10 | **Un negocio nuevo vería pantallas vacías o errores** (sin estados vacíos ni guía de primer uso) | Mala primera impresión | Todas las pantallas asumen datos |
| D11 | `NEGOCIO_EJEMPLO` y el respaldo `docs/ejemplos/adn.json` se muestran como si fueran del negocio | Datos inventados mezclados con reales | `asistente/negocio.mjs:20`, `adn/handler.mjs` |

## 5. Decisiones de Sharith (ya tomadas)

1. **Cada negocio, sus datos.** Cada negocio empieza vacío y ve solo lo suyo. La tienda inventada queda como negocio `demo`, marcada "Demo".
2. **Excel + Caja rápida.** Subir Excel/CSV de **ventas, productos y clientes**, más una pantalla **Caja** para registrar ventas a mano.
3. **Colaborador = vende y atiende**: Caja, Acciones (ver y marcar), Asistente, Clientes. No ve reportes de plata, no sube archivos,
   no cambia el negocio ni el equipo.
4. **Usuarios de prueba**: 1 administrador y 1 colaborador de un negocio real nuevo, más 1 usuario del equipo VendeMás (plataforma).
   Los correos se pasan al script por argumento (son alias de Gmail de Sharith); **no se escriben en el repositorio**.
5. **Términos y política de datos**: sí (ver Etapa 5).

## 6. Arquitectura objetivo (explícala así en la sustentación)

```
Usuario ─► Cognito (login) ─► API Gateway (autorizador) ─► Lambda
                                                         │ 1. ¿Quién eres?  sub del token
                                                         │ 2. ¿De qué negocio? TablaMiembros (DynamoDB)
                                                         │ 3. Todo lo que lee o escribe lleva ese negocio_id
                                                         ▼
     S3  vendemas-n/<tabla>/negocio=<id>/...   ◄─ Athena: tablas *_n con la partición "negocio"
     DynamoDB: claves con prefijo  <negocio_id>#...
```

### 6.1 Roles (3)

| Rol | Grupo de Cognito | Quién es | Qué ve y hace |
|---|---|---|---|
| **Equipo VendeMás** | `plataforma` (nuevo) | El equipo SinPromst | Pantalla **Negocios**: ve solicitudes, **aprueba** (crea el negocio y su administrador) o rechaza. No ve los datos de ventas de ningún negocio |
| **Administrador del negocio** | `administradores` | El dueño | Todo lo de su negocio: Inicio con plata, Acciones, Caja, Asistente, ADN, Clientes, **Cargar datos**, **Productos**, Mi negocio, **Equipo** (invita y retira colaboradores) |
| **Colaborador** | `colaboradores` | El empleado | Inicio sin cifras de plata, **Caja**, Acciones (ver y marcar), Asistente, Clientes |

Regla de oro: **el negocio siempre sale del servidor** (TablaMiembros), nunca de algo que mande el navegador.

### 6.2 Datos multi-negocio

- **Nueva tabla `TablaMiembros`** (DynamoDB, CDK): clave `sub` (usuario de Cognito) → `negocio_id`, `rol`, `correo`, `nombre`,
  `acepto_terminos_version`, `acepto_terminos_en`, `creadoEn`. Índice secundario `porNegocio` (clave `negocio_id`) para listar el equipo.
- **Nueva tabla `TablaNegocios`**: `negocio_id` → `nombre`, `ciudad`, `tipo`, `sedes`, `estado` (`activo`/`retirado`), `creadoEn`,
  `aprobadoPor`. El negocio `demo` se crea con un script.
- **`negocio_id`**: texto corto generado en el servidor (`n-` + 8 caracteres aleatorios en minúscula). Valídalo SIEMPRE con
  `/^(demo|n-[a-z0-9]{8})$/` antes de usarlo en una ruta de S3 o en un SQL (evita inyección).
- **Nuevas tablas de Glue creadas con CDK** (`glue.CfnTable` en la base existente `vendemas`): `ventas_n`, `productos_n`,
  `clientes_n`, `chats_n`, con las mismas columnas que las actuales (+ `telefono` opcional en clientes, + `fecha_creacion` en productos),
  **partición `negocio`** y **proyección de particiones tipo `injected`** (`projection.enabled=true`,
  `projection.negocio.type=injected`, `storage.location.template=s3://<bucket>/vendemas-n/<tabla>/negocio=${negocio}/`).
  Con `injected`, Athena **rechaza** cualquier consulta que no diga `WHERE negocio = '...'`: es una barrera de seguridad
  extra entre negocios. Explícalo en un comentario.
- **Copiar los datos de demo** a `vendemas-n/<tabla>/negocio=demo/` con un script (`npm run migrar-demo`), sin borrar los originales.
- **Las consultas de Harold casi no cambian**: una función `consultaDelNegocio(sql, negocioId)` antepone a cada consulta
  `WITH ventas AS (SELECT * FROM ventas_n WHERE negocio = '<id>'), productos AS (...), clientes AS (...), chats AS (...)`
  (si la consulta ya empieza con `WITH`, se une con coma). En Athena el nombre del `WITH` tapa al de la tabla, así cada
  consulta solo ve los datos de ese negocio. Pon una prueba unitaria de esta función.
- **"Hoy"** (D3): en las consultas reemplaza `MAX(fecha)` por un `hoy` inyectado: la fecha real de Bogotá para negocios reales
  y `MAX(fecha)` solo para `demo` (sus datos son de fechas pasadas). Documenta el porqué en el SQL.
- **Venta cruzada genérica** (D2): reescribe `04_venta_cruzada.sql` para que encuentre sola la **pareja de productos** (A, B) que
  más clientes compran juntos, y liste los clientes que compran A con frecuencia y nunca han llevado B. Mínimos: la pareja debe
  tener al menos 3 clientes en común; si no la hay, la acción no se muestra (no se inventa).
- **DynamoDB**: todas las claves llevan el negocio adelante: `"<negocio>#acciones#<fecha>"`, `"<negocio>#<fecha>#<id>"` en hechas,
  `"<negocio>#negocio"` en TablaConfig, el historial del asistente por negocio. EventBridge precalienta **cada negocio activo**
  (recorre `TablaNegocios`, máximo 20 para cuidar costos).

### 6.3 Ingreso de datos

**A. Cargar datos (admin)** — reemplaza "Subir ventas" por **Cargar datos** con 3 pestañas: Ventas · Productos · Clientes.
- Cada pestaña tiene **"Descargar plantilla"** (CSV y XLSX generados en el navegador con SheetJS) con encabezados y 2 filas de ejemplo.
- Mismo flujo que hoy: `validar` (revisa fila por fila, no guarda) → muestra errores por fila → `confirmar` (guarda solo las válidas).
- Validaciones de productos: `producto_id` único, nombre, categoría, `costo ≤ precio`, inventario entero ≥ 0.
  Clientes: `cliente_id` único, nombre, barrio opcional, teléfono opcional (10 dígitos que empiecen por 3, o vacío).
  Ventas: las de hoy + que `producto_id` y `cliente_id` existan en el negocio (o `cliente_id` vacío = cliente ocasional).
- **Productos y clientes reemplazan** el archivo del negocio (`negocio=<id>/productos.csv`); **ventas se agregan** (`subida-<fecha>-<uuid>.csv`).
  Explica esa diferencia en la pantalla: "Productos y clientes se actualizan; las ventas se suman".

**B. Caja rápida (admin y colaborador)** — nueva pantalla **Caja** (`/app/caja`), pensada para celular:
- Buscador de productos (nombre o código) con precio y existencias; botones grandes `+`/`−`; total en vivo.
- Cliente: buscar uno existente, "Cliente ocasional", o **"Nuevo cliente"** (nombre, barrio, teléfono) sin salir de la caja.
- Canal: local / WhatsApp / domicilio. Botón **"Registrar venta"** → confirma con el total y el recibo (puede reutilizar el estilo del tiquete).
- Backend `POST /caja/venta`: valida contra los productos del negocio (precio del servidor, no del navegador), escribe la venta en
  `ventas_n/negocio=<id>/caja-<fecha>-<uuid>.csv`, **descuenta el inventario** (lee y reescribe `productos.csv` del negocio; explica que
  para un hackathon es suficiente y que en producción iría a DynamoDB), invalida la caché de acciones/clientes/reportes de ese negocio.
  Rechaza vender más de lo que hay en existencia (409 con mensaje claro). Límite de peticiones propio en API Gateway.
- `GET /productos` (los del negocio, para la caja y para la pantalla Productos) y `POST /clientes` (cliente nuevo desde la caja).
- **Productos (admin)**: tabla con búsqueda, inventario con color si queda poco, y editar precio/existencias de uno (`PUT /productos/:id`).

### 6.4 Flujo de alta de un negocio (autoservicio)

1. Visitante llena **Solicitar acceso** (ya existe) → ahora con casilla obligatoria "Acepto los términos y la política de datos".
2. **Equipo VendeMás** (rol `plataforma`) abre **Negocios** → ve las solicitudes → **Aprobar**: crea el negocio en `TablaNegocios`,
   crea al dueño en Cognito con `AdminCreateUser` (Cognito le envía la clave temporal al correo), lo agrega a `administradores`
   y escribe su fila en `TablaMiembros`. **Rechazar**: marca la solicitud.
3. El dueño entra, Cognito le pide la clave definitiva (`NEW_PASSWORD_REQUIRED`: **el login del frontend debe manejar ese reto**
   con una pantalla "Crea tu contraseña"), y luego **acepta términos** (si no los ha aceptado o cambió la versión).
4. Ve la **guía de primer uso** (D10) en el Inicio: ① Completa Mi negocio ② Carga tus productos ③ Carga tus clientes
   ④ Registra o carga ventas ⑤ Invita a tu colaborador. Cada paso se marca solo cuando se cumple (se calcula en el servidor:
   `GET /negocio/estado`).
5. En **Equipo**, invita colaboradores (correo + nombre) → mismo `AdminCreateUser` en el grupo `colaboradores` y su negocio.
   Puede **retirar** un colaborador (lo deshabilita en Cognito y lo marca en `TablaMiembros`). Nunca puede retirarse a sí mismo.

## 7. Etapas (en orden; un commit local por etapa)

### Etapa 0 · Respaldo y base (15 min)
Rama de respaldo, lee el contexto, corre `npm run probar` para tener la línea base (53/53). Escribe en `docs/plan-datos-reales.md`
la lista de archivos que vas a tocar por etapa.

### Etapa 1 · Multi-negocio en el backend (la más importante)
- `TablaMiembros`, `TablaNegocios`, tablas Glue `*_n` con proyección `injected`, permisos mínimos (cada Lambda solo lo que usa).
- `compartido/negocio.ts`: `negocioDelUsuario(event)` → `{ negocioId, rol, esDemo }` leyendo `TablaMiembros` por `sub`
  (caché en memoria 5 min); 403 "Tu usuario no pertenece a ningún negocio" si no hay fila. Las cuentas demo → `demo`.
- `compartido/athena`: `consultaDelNegocio(sql, negocioId)` + validación del id.
- Ajusta **todas** las Lambdas que leen o escriben datos: acciones-de-hoy, marcar-hecha, adn, reportes, asistente, subir-ventas, demo-resumen.
- SQL: "hoy" inyectado y venta cruzada genérica (D2, D3). `npm run consultas`.
- `scripts/migrar-demo.mjs` (copia a `vendemas-n/.../negocio=demo/` y crea el negocio y los miembros demo).
- **Prueba de aislamiento obligatoria** en `scripts/probar-api.mjs`: con el usuario del negocio real, `/acciones`, `/clientes` y
  `/reportes/ventas` **no** devuelven ningún dato de la demo (ningún `cliente_id` C001…, ningún producto P001…).

### Etapa 2 · Cargar datos (Excel) y Productos
Pantalla Cargar datos (3 pestañas + plantillas), backend de productos y clientes, pantalla Productos. Estados vacíos claros.

### Etapa 3 · Caja rápida
Pantalla Caja (celular primero), `POST /caja/venta`, `GET /productos`, `POST /clientes`, inventario que baja, 409 sin existencias.
Prueba: registrar una venta sube en 1 las ventas de Athena del negocio y baja en N el inventario.

### Etapa 4 · Roles: plataforma, administrador y colaborador
Grupo `plataforma`, pantalla **Negocios** (aprobar/rechazar), solicitudes **solo** para `plataforma` (D5), Equipo con invitar y retirar (D7),
menú del colaborador según §6.1 (D8), Inicio del colaborador sin cifras de plata, pantalla "Crea tu contraseña" (`NEW_PASSWORD_REQUIRED`).
Pruebas de permisos 401/403 de cada ruta nueva para los 3 roles.

### Etapa 5 · Términos, política de datos y primer uso
- Páginas públicas **`/terminos`** y **`/privacidad`** (enlazadas en el pie del inicio, en Solicitar acceso y en el login), con la
  **versión** y la fecha. Contenido mínimo de la política (Ley 1581 de 2012 y Decreto 1377 de 2013): quién es el responsable,
  qué datos se recogen (del negocio, de sus usuarios y de los clientes del negocio), para qué, que el negocio es responsable de tener
  la autorización de sus propios clientes, derechos del titular (conocer, actualizar, rectificar, suprimir), canal para ejercerlos,
  dónde se guardan (AWS, región us-east-2), cuánto tiempo, y que es un **proyecto académico del hackathon**.
  Escribe un aviso visible: *"Texto de referencia para un proyecto académico; antes de un lanzamiento comercial debe revisarlo un abogado."*
- Términos de uso: uso permitido, que las sugerencias de la IA son recomendaciones y el negocio decide, disponibilidad sin garantía, cuenta personal.
- Aceptación: casilla obligatoria en Solicitar acceso; al primer ingreso (o si cambia la versión) un modal que no se puede saltar;
  `POST /terminos/aceptar` guarda versión y fecha en `TablaMiembros`.
- **Borrar mis datos** (admin, en Mi negocio, con doble confirmación escribiendo el nombre del negocio): borra los archivos
  del negocio en S3 y sus claves en DynamoDB. Es el derecho de supresión de la ley. Prohibido en `demo`.
- Guía de primer uso del Inicio (§6.4 paso 4) y estados vacíos en Acciones, ADN, Clientes y Asistente
  ("Aún no hay suficientes ventas: con 2 semanas de ventas empiezan a salir tus acciones").
  ADN de un negocio real sin chats: estado vacío honesto + "Analiza un chat" sigue funcionando (pegando un chat real).
  Quita `NEGOCIO_EJEMPLO` para negocios reales (D11): si Mi negocio está vacío, el asistente responde
  "Este negocio aún no configura sus datos" y deriva a una persona.

### Etapa 6 · Usuarios de prueba, pruebas y documentos
- `scripts/crear-negocio-prueba.mjs --nombre "<negocio>" --admin <correo> --colaborador <correo> --plataforma <correo>`:
  crea el negocio real vacío, los 3 usuarios con `AdminCreateUser` (Cognito manda la clave temporal) y sus filas en `TablaMiembros`.
  Los correos llegan por argumento; el script **no los guarda** en ningún archivo.
- `npm run probar` ampliado: aislamiento, Caja, carga de productos/clientes, permisos de los 3 roles, términos. Todo en verde.
- Recorrido en el navegador con los 3 roles (escritorio y 390 px), consola sin errores, Lighthouse accesibilidad ≥ 95.
- `docs/guia-datos-reales.md`: cómo un negocio empieza de cero, con **ejemplos listos para copiar**
  (plantillas CSV de productos, clientes y ventas) y un guion de prueba paso a paso.
- Actualiza `README.md`, `docs/contrato.md` (rutas nuevas), `docs/arquitectura.svg/.png`, `docs/guion-video.md`
  (la escena fuerte del video ahora es: *"un negocio nuevo entra vacío, carga su Excel, registra una venta en la Caja y aparecen sus acciones"*).

## 8. Criterios de aceptación (cómo sabemos que quedó bien)

- [ ] Un negocio recién aprobado entra **vacío**: ninguna pantalla muestra datos de la demo.
- [ ] Carga productos, clientes y ventas desde Excel/CSV con errores por fila claros.
- [ ] Registra una venta en la Caja desde el celular; el inventario baja y la venta aparece en Reportes.
- [ ] Con datos suficientes aparecen sus 5 acciones (o las que apliquen), calculadas solo con sus datos.
- [ ] El colaborador puede vender en la Caja y marcar acciones, pero recibe 403 en cargar datos, productos (editar), Mi negocio y Equipo.
- [ ] El administrador **no** ve solicitudes de otros negocios; solo `plataforma` las ve y las aprueba.
- [ ] Nadie entra sin aceptar los términos; existen `/terminos` y `/privacidad`.
- [ ] La demo sigue funcionando y marcada "Demo". `npm run probar` en verde.
- [ ] Nada de correos personales, claves ni llaves en el repositorio (`git grep` lo confirma).

## 9. Cómo reportar al terminar

Un informe corto `docs/informe-datos-reales.md` con: qué cambió por etapa, la tabla de roles final, los resultados de las pruebas
(con la salida real), lo que **no** se alcanzó o no se probó, y los pasos que le quedan a Sharith (push, PR, hosting, video).
