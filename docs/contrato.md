# Contrato de datos · VendeMás

Este documento es el **acuerdo** entre el frontend (Kevin) y el backend (Harold):
dice **exactamente** qué pide la app y qué responde la API.
Gracias a él, los dos pueden trabajar al mismo tiempo sin esperarse.

> ⚠️ **Regla del equipo:** si alguien necesita cambiar un campo, primero avisa en el grupo y actualiza este archivo.
> Nunca se cambia "en silencio".

---

## Reglas generales

| Tema | Regla |
|---|---|
| Formato | Todo viaja en **JSON** (`Content-Type: application/json`) |
| Nombres de campos | En español, en minúscula y con guion bajo: `plata_en_juego` |
| Dinero | **Número entero en pesos colombianos (COP)**, sin puntos ni signo: `48000`. La app le da el formato `$48.000` |
| Fechas | Texto en formato ISO: `"2026-12-12"` (día) o `"2026-12-12T08:30:00-05:00"` (día y hora) |
| Datos | Son **de prueba**: ningún nombre ni teléfono es real |
| URL de la API | El frontend la lee de la variable `VITE_API_URL`. Si está vacía, usa los archivos de [`ejemplos/`](./ejemplos/) |
| Login | Las rutas privadas piden el encabezado `authorization: <id_token de Cognito>`. Sin token → `401` |
| Roles | `administradores` y `colaboradores` (grupos de Cognito). Las rutas de administrador responden `403` al colaborador |

### Errores
Cuando algo sale mal, la API responde siempre con este formato:

```json
{ "error": "Mensaje claro para mostrar al usuario" }
```

| Código | Cuándo |
|---|---|
| `400` | La app mandó algo mal (ej.: chat vacío) |
| `401` | No hay sesión o el token venció (lo responde API Gateway) |
| `403` | El rol no tiene permiso (ej.: un colaborador subiendo ventas) |
| `404` | No existe (ej.: una acción con un `id` que no existe) |
| `500` | Falló algo dentro de la API |
| `502` | Falló un servicio de AWS (Athena o Bedrock no respondieron) |

---

## 1. `GET /acciones` · Tus 5 acciones de hoy

**Para qué:** la pantalla principal. Devuelve las 5 acciones más importantes del día, ordenadas por prioridad.
**Quién la hace:** Harold (H2, H3) · **Quién la usa:** Kevin (K2, K3)

**Petición:** no lleva cuerpo.

**Respuesta `200`:**

```json
{
  "negocio": "Tienda Doña Carmen",
  "fecha": "2026-12-12",
  "resumen": "Hoy puedes recuperar hasta $412.000 con 5 acciones.",
  "total_plata_en_juego": 412000,
  "acciones": [
    {
      "id": "a1",
      "tipo": "producto_se_agota",
      "prioridad": 1,
      "icono": "📦",
      "titulo": "La gaseosa se te va a agotar el sábado",
      "detalle": "Los sábados vendes el doble de gaseosa y solo te quedan 12 unidades.",
      "plata_en_juego": 96000,
      "boton": { "texto": "Copiar pedido al proveedor", "accion": "copiar_mensaje" },
      "mensaje": "Hola, buenos días. Para el viernes necesito 2 pacas de gaseosa de 1,5 L. ¡Gracias!",
      "hecha": false
    }
  ]
}
```

**Campos de cada acción:**

| Campo | Tipo | Qué es |
|---|---|---|
| `id` | texto | Identificador único (`"a1"`, `"a2"`…) |
| `tipo` | texto | Uno de los 5 tipos de la tabla de abajo |
| `prioridad` | número | 1 = la más urgente … 5 = la menos urgente |
| `icono` | texto | Un emoji para la tarjeta |
| `titulo` | texto | Frase corta (máx. ~60 caracteres) |
| `detalle` | texto | El porqué, con el dato que lo demuestra |
| `plata_en_juego` | número | Pesos que se ganan (o se dejan de perder) si se hace la acción |
| `boton.texto` | texto | Lo que dice el botón |
| `boton.accion` | texto | Siempre `"copiar_mensaje"` en el MVP |
| `mensaje` | texto | Mensaje listo para pegar en WhatsApp (lo escribe Bedrock) |
| `hecha` | sí/no | `true` si la tienda ya la marcó como hecha |

**Los 5 tipos (uno por consulta SQL de Harold):**

| `tipo` | Icono | Patrón que encuentra |
|---|---|---|
| `producto_se_agota` | 📦 | Producto que se vende mucho un día y se va a acabar (la gaseosa de los sábados) |
| `producto_quieto` | 🔴 | Producto con plata quieta: no se vende hace semanas (el aceite de 3 L) |
| `cliente_perdido` | 🔁 | Clientes frecuentes que dejaron de venir |
| `venta_cruzada` | ➕ | Clientes que llevan un producto pero no su "pareja" (pan sin queso) |
| `mejores_clientes` | 🎁 | Los mejores clientes, para ofrecerles algo nuevo |

Ejemplo completo: [`ejemplos/acciones.json`](./ejemplos/acciones.json)

---

## 2. `POST /acciones/{id}/hecha` · Marcar una acción como hecha

**Para qué:** cuando la tienda toca "Marcar como hecha". Se guarda en **DynamoDB**.
**Quién la hace:** Sharith (T5) · **Quién la usa:** Kevin (K3)

**Petición:** `POST /acciones/a1/hecha`

```json
{ "nota": "Ya le escribí a Laura" }
```

`nota` es opcional.

**Respuesta `200`:**

```json
{ "id": "a1", "hecha": true, "fecha": "2026-12-12T09:15:00-05:00" }
```

En una cuenta de demo la API confirma con `modo_demo: true`. La página recuerda el avance en la pestaña durante la práctica.

---

## 3. `GET /adn` · El ADN de tus ventas

**Para qué:** la pantalla de hallazgos de los chats de WhatsApp, con una gráfica por hallazgo.
**Quién la hace:** Harold · **Quién la usa:** Kevin (K4)

**Petición:** no lleva cuerpo.

**Respuesta `200`:**

```json
{
  "chats_analizados": 200,
  "resumen": "Terminó en venta el 59 % de los chats con respuesta en menos de 5 minutos y el 19 % de los que tardaron más de 30 minutos.",
  "hallazgos": [
    {
      "id": "h1",
      "icono": "⚡",
      "titulo": "Ventas según el tiempo de respuesta",
      "detalle": "Terminó en venta el 59 % de los chats con respuesta en menos de 5 minutos y el 19 % de los que tardaron más de 30 minutos.",
      "grafica": {
        "tipo": "barras",
        "titulo": "% de chats que terminan en venta",
        "etiquetas": ["Menos de 5 min", "5 a 30 min", "Más de 30 min"],
        "valores": [59, 24, 19],
        "unidad": "%"
      }
    }
  ]
}
```

`grafica.tipo` siempre es `"barras"` en el MVP. `etiquetas` y `valores` tienen la misma cantidad de elementos. `null` significa que el grupo no tiene chats. Un `0` indica que hubo chats sin compras confirmadas.

Ejemplo completo: [`ejemplos/adn.json`](./ejemplos/adn.json)

---

## 4. `POST /analizar-chat` · Analiza un chat

**Para qué:** la tienda pega un chat y la IA (Bedrock) identifica si la compra se concretó, se perdió o quedó sin confirmar, y sugiere cómo responder.
**Quién la hace:** Harold (H4) · **Quién la usa:** Kevin (K5)

**Petición:** envía exactamente `texto` o `imagenes` (no ambos).

```json
{ "texto": "Cliente: Hola, ¿tienen arroz?\nTienda: (responde 2 horas después) Sí señora\nCliente: Ya compré en otro lado, gracias" }
```

También acepta el `.txt` exportado de WhatsApp. Limpia las líneas de cifrado y `<Multimedia omitido>`, y analiza hasta 60.000 caracteres. Para capturas:

```json
{ "imagenes": [{ "tipo": "image/png", "base64": "..." }] }
```

| Regla | Si no se cumple |
|---|---|
| `texto` no puede estar vacío, o las imágenes deben contener texto legible | `400` con un mensaje claro |
| Máximo 4 imágenes, tipo `image/png` o `image/jpeg`, 3 MB total | `400` con un mensaje claro |
| El texto exportado se limpia y se recorta a 60.000 caracteres | — |
| Rekognition o Bedrock fallan o Bedrock devuelve datos incompletos | `502` → `{ "error": "No pudimos analizar el chat. Intenta de nuevo." }` |

**Respuesta `200`:**

```json
{
  "estado_venta": "perdida",
  "se_vendio": false,
  "motivo": "La respuesta llegó 2 horas después y el cliente ya había comprado en otro lado.",
  "objecion": "tiempo_de_respuesta",
  "respuesta_sugerida": "¡Hola! Sí tenemos arroz 🍚. Te lo llevamos en 20 minutos, ¿cuántas libras necesitas?",
  "consejo": "Responde pronto y confirma si todavía puedes ayudar al cliente.",
  "fuente": "texto"
}
```

`estado_venta` es `"realizada"`, `"perdida"` o `"sin_confirmar"`. `se_vendio` se conserva por compatibilidad y vale `true` cuando `estado_venta` es `"realizada"`.

`objecion` es uno de: `"precio"`, `"domicilio"`, `"tiempo_de_respuesta"`, `"no_hay_producto"`, `"otra"`, `"ninguna"`. `fuente` es `"texto"` o `"imagenes"`.

Ejemplo completo: [`ejemplos/analizar-chat.json`](./ejemplos/analizar-chat.json)

---

## 5. `POST /subir-ventas` · Cargar datos desde Excel o CSV (ventas, productos y clientes)

**Para qué:** el negocio carga sus datos desde Excel o CSV. La app lee el archivo y manda las filas en JSON.
Desde "cada negocio, sus datos", la petición lleva además `tipo`: `"ventas"` (por defecto), `"productos"` o `"clientes"`.
Las ventas se **suman**; productos y clientes se **actualizan por código**. Todo queda en la carpeta del negocio
(`vendemas-n/<tabla>/negocio=<id>/`). Una venta debe ser de un producto que exista en el negocio; `cliente_id` vacío = cliente ocasional.
Canales: `local`, `whatsapp`, `telegram` o `domicilio`.

**Quién la hace:** Sharith  · **Quién la usa:** Kevin 

**Petición:** un JSON con `modo` ("validar" o "confirmar") y `filas`, que son las ventas con las columnas de `ventas.csv`.
```json
{
  "modo": "validar",
  "filas": [
    { "venta_id": "T000001", "fecha": "2026-12-12", "dia_semana": "sábado", "cliente_id": "C012",
      "producto_id": "P001", "cantidad": 2, "precio_unitario": 4500, "total": 9000, "canal": "local" }
  ]
}
```

`modo` puede ser `"validar"` (solo revisa, no guarda) o `"confirmar"` (guarda las filas válidas).

**Respuesta `200`:**
```json
{
  "modo": "confirmar",
  "recibidas": 3,
  "validas": 2,
  "guardadas": 2,
  "errores": [
    { "fila": 3, "error": "La fecha debe ser AAAA-MM-DD" }
  ]
}
```

`guardadas` solo aparece en modo `"confirmar"`. `fila` empieza en 1.
`errores` trae como máximo 100; `total_errores` dice cuántos hay en total.
Solo **administradores** (`403` al colaborador). La cuenta demo tiene un tope de **500 filas**.
Las filas válidas se guardan como un CSV nuevo `vendemas/ventas/subida-*.csv` en S3: Athena las lee solas.

**Errores `400`:**

| Caso | Mensaje |
|---|---|
| No llegaron filas | `"No llegaron ventas para subir"` |
| Más de 5.000 filas | `"Máximo 5.000 ventas por archivo"` |
| `modo` inválido | `"El modo debe ser validar o confirmar"` |

---

## 6. Rutas del rediseño (login, asistente, reportes)

Todas responden JSON y usan los errores de arriba. 🔓 = pública · 🔒 = con sesión (administrador o colaborador) · 👑 = solo administrador del negocio · 🏢 = solo equipo VendeMás (grupo `plataforma`).

**Cada negocio, sus datos:** toda ruta 🔒 o 👑 averigua el negocio en el servidor (tabla `TablaMiembros`, por el `sub` del token) y solo lee o escribe los datos de ESE negocio. Un usuario sin negocio recibe `403 { "error": "Tu usuario no pertenece a ningún negocio" }`. Las cuentas demo son del negocio `demo` y sus cambios no se guardan (`modo_demo: true`).

| Ruta | Acceso | Qué recibe → qué responde |
|---|---|---|
| `POST /demo/entrar` | 🔓 | `{ "rol": "administrador" \| "colaborador" \| "plataforma" }` → `{ id_token, refresh_token, expira_en }`. La contraseña demo vive en SSM, nunca en el navegador. **plataforma** = Admin VendeMás del jurado: ve toda la consola, pero solo cambia datos de ejemplo (`demo: true`); los contactos reales le llegan como "Oculto en la cuenta demo" y tocar algo real da 403 |
| `GET /demo/resumen` | 🔓 | → `{ negocio, total_plata_en_juego, calculado_en, acciones: [{ id, tipo, titulo, plata_en_juego }] }`. Solo lee la caché (sin mensajes) |
| `POST /solicitudes` | 🔓 | `{ nombre, negocio, tipo, correo, celular, ciudad, direccion, sedes, mensaje?, acepta_terminos: true }` → `201 { recibida, aprobada_automaticamente, mensaje }`. **Aprobación automática** si cumple los requisitos (correo real y propio, celular colombiano, ciudad y dirección): crea el negocio y al dueño le llega su clave temporal. Si no, queda `pendiente` con `motivo_revision`. `200` si ya hay una solicitud abierta con ese correo. `400` con `errores` por campo (también sin términos o si el dominio no recibe correos). Avisa por correo (SNS) al Admin |
| `POST /negocio/registrar` | 🔒 | Cuenta creada con **SignUp + código** (correo verificado), sin negocio: `{ nombre, negocio, tipo, sedes, celular, ciudad, direccion, mensaje?, acepta_terminos: true }` → `201 { estado: "aprobado", negocio_id }` (entra de una vez como dueño al renovar el token) o `201 { estado: "en_revision" }`. `409` si ya tiene negocio |
| `GET /plataforma/resumen` | 🏢 | Panel del Admin → `{ negocios: { activos, suspendidos, nuevos_7_dias, automaticos_7_dias }, solicitudes_pendientes, alarmas: { total, en_alarma }, gasto: { real, pronostico, limite } }` (CloudWatch y AWS Budgets) |
| `POST /plataforma/negocios/{id}/estado` | 🏢 | `{ estado: "activo" \| "suspendido" }` → el negocio. Suspendido: nadie de ese negocio usa la API (403) y `/yo` devuelve `negocio_suspendido: true` |
| `GET /solicitudes` | 🏢 | → `{ solicitudes: [{ id, negocio, nombre, correo, tipo, sedes, estado, recibidaEn }] }` |
| `POST /solicitudes/{id}/aprobar` | 🏢 | → `201 { aprobada, negocio_id }`. Crea el negocio vacío y a su administrador (Cognito le envía la clave temporal). `409` si el correo ya existe |
| `POST /solicitudes/{id}/rechazar` | 🏢 | → `{ rechazada: true }` |
| `GET /plataforma/negocios` | 🏢 | → `{ negocios: [{ negocio_id, nombre, tipo, sedes, estado, creadoEn }] }` |
| `GET /equipo` | 👑 | → `{ personas: [{ sub, correo, nombre, rol, estado }], yo }` (solo las de su negocio) |
| `POST /equipo` | 👑 | `{ nombre, correo }` → `201 { invitado }`. Crea un colaborador de su negocio; le llega la clave temporal |
| `POST /equipo/{sub}/retirar` | 👑 | → `{ retirado }`. Lo deshabilita en Cognito. Solo colaboradores de su negocio; no a sí mismo |
| `GET /yo` | 🔒 🏢 | → `{ rol, negocio_id, negocio_nombre, es_demo, terminos: { version_vigente, aceptada } }` |
| `POST /terminos/aceptar` | 🔒 🏢 | `{ version }` → guarda versión y fecha (Ley 1581). `400` si no es la vigente |
| `GET /negocio/estado` | 🔒 | → `{ pasos: [{ id, titulo, hecho, cantidad?, ruta }], completos, dias_con_ventas, dias_necesarios, listo_para_acciones }` (guía de primer uso) |
| `DELETE /negocio/datos` | 👑 | `{ confirmacion: "<nombre exacto del negocio>" }` → `{ borrado, archivos, registros }`. Borra productos, clientes, ventas, chats, configuración y cachés del negocio. `403` en la demo |
| `GET /productos` | 🔒 | → `{ productos: [{ producto_id, nombre, categoria, precio, inventario_actual, costo? }] }` (`costo` solo para el administrador) |
| `PUT /productos/{id}` | 👑 | `{ precio?, inventario_actual?, activo? }` → `{ producto }`. `activo: false` retira el producto (sale de la Caja y no se vende; sus ventas viejas no cambian), `true` lo reactiva |
| `GET /caja/turno` | 🔒 | → `{ turno: { base, ventas: { efectivo, nequi, daviplata, tarjeta, transferencia }, total_ventas, entradas, salidas, efectivo_esperado } \| null, movimientos }` |
| `POST /caja/turno/abrir` | 🔒 | `{ base }` → `201 { turno }`. `409` si ya hay una caja abierta |
| `POST /caja/movimientos` | 🔒 | `{ tipo: "entrada" \| "salida", categoria, valor, descripcion? }` → `201 { movimiento, turno }`. `salario` y `retiro` solo el dueño (`403`) |
| `POST /caja/turno/cerrar` | 🔒 | `{ contado, nota? }` → `{ turno }` con `diferencia = contado − efectivo_esperado` |
| `GET /caja/turnos` | 👑 | → `{ turnos: [...] }` historial de cierres con su diferencia |
| `GET /integracion` | 👑 | → `{ activa, url, creada, termina_en, ventas_recibidas, ultima_recepcion }` (nunca la llave) |
| `POST /integracion/llave` | 👑 | → `201 { llave }` (se muestra UNA vez; en AWS solo queda su huella SHA-256). Cambiarla invalida la anterior |
| `DELETE /integracion/llave` | 👑 | → `{ activa: false }` |
| `POST /integracion/ventas` | 🔑 | Encabezado `x-api-key` + `{ ventas: [{ venta_id, fecha, producto_id, cantidad, precio_unitario, cliente_id?, canal?, medio_pago? }] }` (máx. 500) → `201 { recibidas, guardadas, errores }`. `401` con una llave falsa o borrada |
| `POST /pqr` | 🔒 | `{ tipo: "peticion" \| "queja" \| "reclamo" \| "sugerencia" \| "falla", modulo, descripcion, captura?: { base64 } }` → `201 { radicado, fecha_limite, estado }` (15 días hábiles). Captura PNG/JPG/WEBP de máx. 2 MB, guardada en S3 `pqr/`. En la demo: `modo_demo`, no se guarda |
| `GET /pqr/mias` | 🔒 | → `{ pqr: [{ radicado, tipo, modulo, descripcion, estado, creada, fecha_limite, respuesta }] }` |
| `POST /pqr/publica` | 🔓 | Visitante: lo mismo + `{ nombre, correo, acepta_terminos: true }` (revisión MX del correo y campo trampa) → `201 { radicado }` |
| `POST /pqr/consulta` | 🔓 | `{ radicado, correo }` → la PQR, o `404` si no coincide (POST: el correo no va en la URL) |
| `GET /pqr` | 🏢 | Admin VendeMás → `{ pqr: [...] }` con `captura_url` (enlace firmado de 15 min) |
| `POST /pqr/{radicado}/estado` | 🏢 | `{ estado: "recibida" \| "en_revision" \| "resuelta", respuesta }` (resuelta exige respuesta) → la PQR |
| `GET /caja/clientes` | 🔒 | → `{ clientes: [{ cliente_id, nombre, barrio, telefono }] }` |
| `POST /caja/clientes` | 🔒 | `{ nombre, barrio?, telefono? }` → `201 { cliente }` |
| `POST /caja/venta` | 🔒 | `{ items: [{ producto_id, cantidad }], cliente_id?, medio_pago?: "efectivo" (por defecto) \| "nequi" \| "daviplata" \| "tarjeta" \| "transferencia", canal: "local" | "whatsapp" | "telegram" | "domicilio" }` → `201 { venta_id, fecha, hora, total, items: [{ ..., quedan }], cliente }`. El precio lo pone el servidor; descuenta el inventario (no en servicios) y suma al turno. `409` si no alcanzan las existencias o si la caja no está abierta |
| `GET /acciones?recalcular=1` | 👑 | Igual que `GET /acciones`, pero ignora la caché del día. Todas las respuestas traen `desde_cache` |
| `POST /asistente/responder` | 🔒 | `{ "mensaje": "..." }` (máx. 500) → `{ respuesta, decision: "respondio_solo" \| "paso_a_persona", intencion, borrador, motivo, ms }` |
| `GET /asistente/estadisticas` | 🔒 | → `{ total, respondidos_solos, porcentaje_solos, ms_promedio, temas: [{ intencion, cantidad }] }` (últimos 7 días) |
| `GET /asistente/telegram` | 👑 | → `{ conectado, bot }` (nunca devuelve el token) |
| `PUT /asistente/telegram` | 👑 | `{ token }` de BotFather → valida el bot, guarda la credencial como `SecureString` en SSM y registra el webhook |
| `DELETE /asistente/telegram` | 👑 | Desregistra el webhook y elimina la credencial de ese negocio |
| `GET /asistente/pedidos` | 🔒 | Administradores y colaboradores de ese negocio → `{ pedidos: [...] }` con los últimos pedidos y su estado (sin exponer el `chat_id` de Telegram) |
| `POST /asistente/pedidos/{id}/estado` | 👑 | `{ estado: "confirmado" | "rechazado" }` → actualiza el pedido y avisa al chat de Telegram |
| `GET /negocio` | 🔒 | → configuración del negocio, `direccion`, `como_llegar`, `temas_prohibidos`, `respuestas_personalizadas` y `telegram_bot` (`@usuario` o `null`, nunca el token). `telegram_bot` se incluye para todos los roles |
| `PUT /negocio` | 👑 | El mismo objeto → lo guardado. `direccion` máx. 200, `como_llegar` máx. 300, hasta 10 temas prohibidos de 100 caracteres y hasta 20 respuestas personalizadas. `400` con errores por campo |
| `GET /clientes` | 🔒 | → `{ perdidos, mejores, frecuentes, grandes }`. `frecuentes`: hasta 20 clientes con al menos 4 días de compra en 90 días; `grandes`: hasta 20 con al menos 2 visitas, ordenados por ticket promedio. El colaborador no recibe `frecuentes.total_90d`, ni en `grandes` `compra_mayor`, `ticket_promedio`, `total_90d` |
| `GET /reportes/ventas` | 👑 | → `{ dias: [{ dia, total, whatsapp }] }` (últimos 30 días hasta hoy; en la demo, hasta su última venta) |
| `GET /webhook/whatsapp` | 🔓 | Verificación de Meta (`hub.verify_token`) → devuelve `hub.challenge`, o `403` |
| `POST /webhook/whatsapp` | 🔓 | Mensajes de WhatsApp Business. Exige la firma `x-hub-signature-256` de Meta, si no → `401`. **No probado con una cuenta real de Meta** |
| `POST /webhook/telegram/{negocio}` | 🔓 | Actualizaciones del bot; valida `X-Telegram-Bot-Api-Secret-Token`, evita procesar dos veces el mismo `update_id`, consulta el inventario fresco del negocio y crea pedidos `pendiente` |

Telegram acepta consultas por nombre de producto y pedidos escritos como `/pedido 2 arroz, 1 leche`. Los pedidos no descuentan existencias ni crean ventas: el administrador los confirma o rechaza en el panel y registra la venta en Caja después de revisar el pedido.

`intencion` del asistente: `saludo`, `precio`, `disponibilidad`, `ubicacion`, `horario`, `domicilio`, `pagos`, `pregunta_frecuente` (las únicas que puede responder solo), `reclamo`, `pedido`, `otra`.

---

## Resumen

| Ruta | Pantalla | Backend | Frontend |
|---|---|---|---|
| `GET /acciones` | Tus 5 acciones de hoy | Harold (+ caché de Sharith) | Kevin (rediseño) |
| `POST /acciones/{id}/hecha` | Botón "Marcar como hecha" | Sharith | Kevin |
| `GET /adn` | El ADN de tus ventas | Harold | Kevin |
| `POST /analizar-chat` | Analiza un chat | Harold | Kevin |
| `POST /subir-ventas` | Cargar datos (ventas, productos y clientes) | Sharith | Rediseño |
| `/productos`, `/caja/*` | Caja y Productos | Datos reales | Datos reales |
| `/yo`, `/terminos/aceptar`, `/negocio/estado`, `/negocio/datos` | Términos, guía de primer uso, Borrar mis datos | Datos reales | Datos reales |
| `/solicitudes/*`, `/plataforma/negocios` | Negocios (equipo VendeMás) | Datos reales | Datos reales |
| `/demo/*`, `/solicitudes`, `/equipo` | Inicio público, login y Equipo | Rediseño | Rediseño |
| `/asistente/*`, `/negocio`, `/webhook/whatsapp` | Asistente de WhatsApp y Mi negocio | Rediseño | Rediseño |
| `/clientes`, `/reportes/ventas` | Clientes e Inicio de la app | Rediseño (consultas de Harold) | Rediseño |
