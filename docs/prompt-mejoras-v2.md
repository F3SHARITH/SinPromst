# Prompt maestro · VendeMás v2 (cierre del hackathon)

> Cómo usarlo: este documento es el encargo completo. Cada persona copia **su sección** (y las
> secciones 0 a 3, que son de todos) en su asistente de IA o la sigue a mano. Las tareas paso a
> paso están en [`tareas-harold.md`](./tareas-harold.md) y [`tareas-angel.md`](./tareas-angel.md).

---

## 0. Rol y contexto

Actúa como un **equipo senior de producto (desarrollo full-stack en AWS, diseño de interfaz y
datos)** que termina **VendeMás**, un copiloto de ventas para negocios "de la tienda de barrio a
la cadena", para el **Hackathon AWS desde Cero (Código Facilito × AWS), Reto 2 "Inteligencia de Datos"**.

- **Entrega:** lunes 14 de diciembre de 2026, 11:59 p. m. hora de México (= 12:59 a. m. del martes en Colombia).
  **Congelamos código el lunes a las 2:00 p. m. (Colombia)**; después, solo video y entrega.
- **Cómo nos califican:** uso de AWS 35 % · impacto 25 % · innovación 25 % · que funcione 15 %.
- **Stack:** React 19 + Vite 8 (`frontend/`) · Amplify Gen 2 con CDK (`amplify/`) · API Gateway HTTP ·
  Lambda (Node 22) · Cognito · DynamoDB · S3 + Glue + Athena · Bedrock · SNS · CloudWatch · SSM · Amplify Hosting.
- **Demo pública:** https://main.d2i5vkwjn22ek7.amplifyapp.com (se publica sola con cada cambio en `main`).

## 1. Reglas que NO se negocian (requisitos del reto y del equipo)

1. **Todo corre en AWS.** Los servicios nuevos deben ser de AWS (por ejemplo **Amazon Rekognition**). Bloqueados en la cuenta del hackathon: Textract, QuickSight, Transcribe, Comprehend y Translate.
   Telegram es solo un canal de mensajería; la lógica y los datos viven en AWS.
2. **Cero secretos en el código** (tokens, claves, correos personales). Los secretos van en **SSM**
   (`SecureString`) o en variables de despliegue. El repositorio es público.
3. **Cero datos inventados.** Un negocio real empieza vacío y ve solo lo suyo. Los datos de ejemplo
   existen **solo** en la tienda demo y están marcados "Demo". Nada de respuestas de ejemplo fijas.
4. **Cada negocio, sus datos:** toda consulta se filtra por el `negocio_id` del usuario (lo da el token,
   nunca el navegador). Un negocio jamás ve datos de otro.
5. **La seguridad real está en la API**, no en esconder botones: cada ruta revisa el rol.
6. **La demo pública no cambia los datos de nadie** (modo demo: responde, pero no guarda).
7. **El jurado debe poder entrar** sin cuenta: un enlace discreto "Ver demo (jurado)".
8. **Código fácil de explicar en la sustentación:** español, comentarios del porqué, pasos numerados.
9. **No romper lo que ya funciona:** antes de entregar, deben pasar las pruebas
   `npm run unitarias`, `node scripts/probar-api.mjs` y `node scripts/probar-negocio-real.mjs`.
10. **Git:** cada quien en su rama (`sharith`, `harold`, `feature_angel`), PR a `main`.
    **Solo Sharith** cambia `amplify/backend.ts`, `frontend/src/App.jsx` y `frontend/src/diseno/menu.js`
    (si necesitas algo ahí, pídeselo). Nadie despliega el backend: lo hace Sharith.

## 2. Los 3 roles (nombres para la interfaz)

Por dentro siguen siendo los grupos de Cognito `plataforma`, `administradores` y `colaboradores`
(no se renombran: se romperían los usuarios). En pantalla se llaman así:

| En pantalla | Grupo de Cognito | Qué ve y qué puede hacer |
|---|---|---|
| **Admin VendeMás** | `plataforma` | Los negocios que se registran (aprobar o rechazar), cuántos negocios activos hay y la salud de la plataforma. **No ve ventas de nadie.** |
| **Dueño del negocio** | `administradores` | Todo lo de SU negocio, incluido lo privado: costos, márgenes, ventas en plata, turnos de caja con diferencias, ADN, equipo, conexión con su caja y con Telegram. |
| **Empleado** | `colaboradores` | Lo del día a día, sin cifras privadas: Caja (vender, abrir y cerrar turno, gastos del día), **Inventario** (qué falta y qué está por agotarse, sin costos), Clientes (quién no vuelve, quién compra más), Acciones de hoy, Asistente y pedidos de Telegram. |

## 3. Contratos entre personas (para trabajar en paralelo sin esperarse)

Si un contrato no alcanza, **no lo cambies tú solo**: avisa en el grupo y se actualiza aquí.

### 3.1 `GET /productos` (Sharith) — campos nuevos
Cada producto trae, además de lo actual: `tipo` (`producto` | `servicio`), `codigo_barras`, `marca`,
`presentacion`, `unidad_medida`, `stock_minimo` (número; por defecto 5), `iva_porcentaje`,
`proveedor`, `fecha_vencimiento` (`AAAA-MM-DD` o `""`), `ubicacion`, `descripcion`.
El empleado **no** recibe `costo` ni `proveedor`. Un servicio no maneja existencias (`inventario_actual` = `null`).

### 3.2 `GET /clientes` (Harold) — categorías nuevas
Se agregan dos listas a la respuesta actual (`perdidos`, `mejores` siguen igual):
```json
{
  "frecuentes": [{ "cliente_id": "C01", "nombre": "Ana", "telefono": "3001234567", "visitas_90d": 14, "ultima_visita": "2026-12-12", "total_90d": 182000 }],
  "grandes":    [{ "cliente_id": "C07", "nombre": "Luis", "telefono": "", "compra_mayor": 95000, "ticket_promedio": 61000, "total_90d": 427000 }]
}
```
- **Frecuentes:** los que más días distintos compraron en los últimos 90 días (mínimo 4), máx. 20.
- **Grandes compradores:** los de mayor compra promedio por visita (mínimo 2 visitas), máx. 20.
- El empleado recibe las listas **sin** `total_90d`, `compra_mayor` ni `ticket_promedio` (plata privada).

### 3.3 Asistente y Telegram (Harold → Angel)
- `GET /negocio` agrega `telegram_bot` (`"@nombre_bot"` o `null`) para **todos** los roles: así el botón
  **"Probar asistente"** abre `https://t.me/<bot>`.
- `GET /negocio` y `PUT /negocio` agregan `direccion`, `como_llegar`, `temas_prohibidos` (lista de textos:
  lo que el agente NUNCA responde y pasa a una persona) y `respuestas_personalizadas`
  (lista `{ pregunta, respuesta }`, máx. 20). Los de antes (`horario`, `domicilio`, `pagos`, `preguntas_frecuentes`) siguen.
- En Telegram, cualquier mensaje que no sea `/pedido` ni un producto pasa por el **mismo agente** del
  simulador: responde lo que sabe con esos datos y lo que no, lo pasa a una persona.

### 3.4 `POST /analizar-chat` (Harold → Angel)
Acepta **uno** de estos dos:
```json
{ "texto": "chat pegado o el .txt exportado de WhatsApp (máx. 60.000 caracteres)" }
{ "imagenes": [{ "tipo": "image/png", "base64": "..." }] }
```
- Máximo 4 imágenes, PNG o JPG, máximo 3 MB en total. Las imágenes se leen con **Amazon Rekognition** (DetectText)
  y el texto se analiza con **Bedrock**. La respuesta tiene la **misma forma de siempre** (ver `docs/contrato.md`),
  más `fuente`: `"texto"` | `"imagenes"`.
- **Se elimina la respuesta de ejemplo fija:** si Bedrock falla, responde `502` con un mensaje claro.

### 3.5 Caja con turnos (Sharith)
| Ruta | Quién | Qué hace |
|---|---|---|
| `GET /caja/turno` | 🔒 | Turno abierto (o `null`) con su resumen: `base`, ventas por medio de pago, entradas, salidas, `efectivo_esperado` |
| `POST /caja/turno/abrir` | 🔒 | `{ base }` → abre el turno (uno a la vez por negocio) |
| `POST /caja/movimientos` | 🔒 | `{ tipo: "entrada" \| "salida", categoria, valor, descripcion }`. Categorías de salida: `proveedor`, `gasto`, `salario`*, `retiro`*, `otro`; de entrada: `aporte`, `otro`. *Solo el dueño |
| `POST /caja/turno/cerrar` | 🔒 | `{ contado, nota? }` → cierra y devuelve `diferencia = contado − efectivo_esperado` |
| `GET /caja/turnos` | 👑 | Historial de turnos con su diferencia (lo ve solo el dueño) |
| `POST /caja/venta` | 🔒 | Agrega `medio_pago`: `efectivo` \| `nequi` \| `daviplata` \| `tarjeta` \| `transferencia`. Sin turno abierto → `409` "Abre la caja" |

`efectivo_esperado = base + ventas en efectivo + entradas − salidas`.

### 3.6 Conectar la caja que el negocio ya usa (Sharith)
1. **Por archivo (sirve con cualquier caja):** exportar las ventas a Excel o CSV y subirlas en *Cargar datos*.
2. **Automático, con llave API:** el dueño genera una **llave secreta** (se ve una sola vez; en AWS solo se
   guarda su huella SHA-256). Su caja envía cada venta a:
   `POST /integracion/ventas` con el encabezado `x-api-key: <llave>` y
   `{ "ventas": [{ "venta_id", "fecha", "producto_id", "cantidad", "precio_unitario", "cliente_id?", "canal?", "medio_pago?" }] }`.
   Rutas del dueño: `GET /integracion`, `POST /integracion/llave` (crea o cambia), `DELETE /integracion/llave`.

---

## 4. Lo que se va a construir (por persona)

### 4.1 Sharith (con Claude) — caja, productos, roles e infraestructura
1. **Caja con turnos** (3.5): abrir con base, vender con medio de pago, entradas y salidas, cerrar con arqueo
   y diferencia, historial para el dueño. Datos en una tabla **DynamoDB** nueva.
2. **Conectar mi caja** (3.6): pantalla con las dos opciones, llave API y la ruta `POST /integracion/ventas`.
3. **Plantilla avanzada de productos y servicios** (3.1): columnas nuevas en el archivo, en Glue y en la
   validación de *Cargar datos*; plantilla de Excel con ejemplos y una hoja de "Instrucciones";
   explicar en pantalla para qué sirve el CSV ("si tu caja exporta CSV, súbelo tal cual").
4. **Roles en pantalla** (sección 2) y **rutas nuevas** en `App.jsx` y `menu.js` (incluida la página
   *Inventario* del empleado, que construye Angel).
5. **Infraestructura para los demás:** permiso de **Rekognition** para `analizar-chat`, tamaño de cuerpo,
   tablas, rutas y despliegue del backend. Pruebas nuevas en `probar-api` y `probar-negocio-real`.

### 4.2 Harold — inteligencia (Bedrock, Rekognition, Athena y Telegram)
Ver [`tareas-harold.md`](./tareas-harold.md): análisis de chat real (texto exportado e imágenes),
agente del asistente con datos configurables, Telegram respondiendo con el agente, clientes frecuentes
y grandes compradores en SQL.

### 4.3 Angel — pantallas
Ver [`tareas-angel.md`](./tareas-angel.md): inicio público y login nuevos (con "Ver demo (jurado)"),
*Inventario* del empleado, *Clientes* por categorías, *Asistente* con "Probar asistente" y configuración,
*Analizar chat* con imágenes y archivo exportado.

## 5. Criterios de "terminado" (para todos)
- [ ] Funciona con un **negocio real vacío** y con la **demo**, en **celular (375 px)** y computador.
- [ ] Cada rol ve solo lo suyo (probarlo entrando con cada uno).
- [ ] Estados de carga, vacío y error en español claro (nada de "undefined" ni pantallas en blanco).
- [ ] Sin errores en la consola del navegador. `npm run build` pasa en `frontend/`.
- [ ] Las 3 pruebas del proyecto pasan, y agregaste una prueba por cada ruta o regla nueva.
- [ ] El contrato (`docs/contrato.md`) quedó actualizado con lo que cambiaste.
- [ ] Commit claro en tu rama y PR a `main` antes del **lunes 2:00 p. m.**

## 6. Ideas extra (solo si sobra tiempo, en este orden)
1. **Amazon Rekognition para facturas de proveedor:** subir la foto de la factura y que cargue los productos.
2. **Cierre de caja por correo** al dueño con **SNS** (el resumen del turno y la diferencia).
3. **Alerta de inventario bajo** por SNS cuando un producto baja de su `stock_minimo`.
4. **Panel del Admin VendeMás:** negocios activos, ventas registradas por día (conteo, sin montos) y errores de las Lambdas (CloudWatch).
