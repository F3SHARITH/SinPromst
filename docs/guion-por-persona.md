# Guion del video por persona (flexible) · VendeMás · máx. 5:00

**Cómo usarlo:** no hay que leerlo palabra por palabra. Cada parte tiene **qué se ve**, **las ideas que no
pueden faltar** y **una frase de ejemplo** por si se quedan en blanco. Díganlo con sus palabras, como si le
explicaran a un amigo. Cada quien graba su parte (voz y pantalla) y Sharith las une.

| Orden | Quién | Tiempo | Tema | Requisito del video |
|---|---|---|---|---|
| 1 | **Sharith** | 0:00 – 0:30 | El problema y el objetivo | Objetivos |
| 2 | **Sharith** | 0:30 – 1:40 | Un negocio de cero a vender (registro + caja) | Demo |
| 3 | **Angel** | 1:40 – 2:15 | Lo que el dueño hace hoy (Acciones e Inventario) | Demo |
| 4 | **Kevin** | 2:15 – 2:45 | El asistente con IA y el análisis de chats | Demo |
| 5 | **Harold** | 2:45 – 3:15 | Ejemplo en vivo: un pedido por Telegram | Demo |
| 6 | **Sharith** | 3:15 – 3:45 | Los tres roles y la consola del Admin | Componentes principales |
| 7 | **Harold** | 3:45 – 4:30 | Cómo usamos AWS | Uso de AWS |
| 8 | **Sharith** | 4:30 – 4:45 | Cierre | Objetivos |

Sharith: ~2:25 · Angel: ~0:35 · Kevin: ~0:30 · Harold: ~1:15

---

## 1. Sharith · El problema y el objetivo (0:00 – 0:30)
**Se ve:** la portada de VendeMás.
**Ideas que no pueden faltar:**
- Las tiendas venden en el local y por WhatsApp, pero los datos quedan regados (caja, Excel, celular).
- El objetivo: que el dueño sepa **qué hacer hoy para vender más** y que sus clientes reciban respuesta al instante.
- Sirve de la tienda de barrio a la cadena.

**Frase de ejemplo:** "Hola, somos SinPromst y esto es VendeMás. Una tienda vende en el local y por WhatsApp,
pero sus datos quedan regados. Nuestro objetivo es convertir esas ventas en lo que el dueño tiene que hacer hoy
para vender más."

## 2. Sharith · Un negocio de cero a vender (0:30 – 1:40)
**Se ve:** Portada → *Crear mi negocio* → código del correo → entra como dueña → **Productos → Cargar desde
Excel** → en el celular: Caja → abrir caja → vender → cerrar caja con el sello "Cuadró".
**Ideas que no pueden faltar:**
- El negocio se registra solo: contraseña + **código al correo** (Cognito) y entra de una vez como dueño.
- Sube sus productos desde Excel y revisamos cada fila.
- El empleado abre la caja, vende, anota gastos y al cerrar sabe si **cuadró**. El inventario baja solo.

**Frase de ejemplo:** "Un negocio se registra en un minuto: crea su contraseña, le llega un código al correo
y entra como dueño. Sube sus productos desde Excel y desde ese momento el empleado vende en la caja; al cerrar,
VendeMás le dice si la caja cuadró."

## 3. Angel · Lo que el dueño hace hoy (1:40 – 2:15)
**Se ve:** Entrar → *Ver demo (jurado)* → **Dueño del negocio** → Inicio (cifra en juego) → Acciones: copiar un
mensaje y marcarla hecha → (como empleado) Inventario: por agotarse.
**Ideas que no pueden faltar:**
- Con unas semanas de ventas, VendeMás le dice al dueño **qué hacer hoy** y cuánta plata hay en juego.
- Cada acción trae su **mensaje de WhatsApp listo**: copiar, enviar y marcar hecha.
- El empleado ve qué productos se están agotando.

**Frase de ejemplo:** "Esta es la tienda de demo. Hoy tiene esta plata en juego: productos por agotarse y
clientes que dejaron de venir. Cada acción ya trae el mensaje de WhatsApp; lo copio, lo envío y la marco hecha."

## 4. Kevin · El asistente con IA y el análisis de chats (2:15 – 2:45)
**Se ve:** Asistente → Simulador: "¿Tienen aceite de 3 litros?" → ADN → *Analizar chat* → subir una captura.
**Ideas que no pueden faltar:**
- El asistente responde con los **datos reales** del negocio (precio, inventario, horario) usando **Amazon Bedrock**.
- Si subo la **captura de un chat**, **Amazon Rekognition** lee el texto y la IA dice por qué no se vendió y qué responder.

**Frase de ejemplo:** "El asistente responde solo, con los datos reales de la tienda. Y si subo la captura de
un chat, Rekognition lee el texto y la IA me dice por qué no se vendió y qué responderle al cliente."

## 5. Harold · Ejemplo en vivo: un pedido por Telegram (2:45 – 3:15)
**Se ve:** el celular con Telegram al lado de VendeMás. En Telegram: `/start` → escribir un producto →
`/pedido 2 Arroz 1 kg` → en VendeMás: **Pedidos** → aparece el pedido → **Confirmar** → en Telegram llega el aviso.
**Ideas que no pueden faltar:**
- El cliente le escribe al **bot del negocio** en Telegram: consulta si hay un producto y deja su pedido.
- El pedido llega a **Pedidos** (con los de WhatsApp), el negocio lo confirma y **el bot le avisa al cliente**.

**Frase de ejemplo:** "Ahora como cliente: le pregunto al bot si hay arroz y le hago un pedido. Aquí le llega
al negocio, lo confirmo… y al cliente le llega el aviso en Telegram."

> Necesita el bot conectado a un negocio con productos (ver `docs/guia-telegram.md`).

## 6. Sharith · Los tres roles y la consola del Admin (3:15 – 3:45)
**Se ve:** los 3 botones de *Ver demo (jurado)* → menú del Empleado (Caja, Inventario, Pedidos) → Admin
VendeMás: Panel de control → **Uso de la plataforma** → Empresas clientes (*Por aprobar*) → PQR de clientes.
**Ideas que no pueden faltar:**
- Tres roles, cada uno con **su correo y contraseña** en Cognito; el servidor controla qué ve cada uno.
- El empleado ve **solo lo necesario** para vender.
- El Admin VendeMás **controla la plataforma**: aprueba empresas, ve qué servicios usa cada una **sin ver sus
  datos privados** y responde las PQR.

**Frase de ejemplo:** "Hay tres roles. El empleado solo ve lo que necesita para vender. Y el Admin VendeMás
controla la plataforma: aprueba empresas, ve qué servicios usa cada una sin ver sus datos privados y responde
las PQR."

## 7. Harold · Cómo usamos AWS (3:45 – 4:30)
**Se ve:** el diagrama `docs/arquitectura.png` → consola de AWS: CloudWatch → panel "VendeMas" → (3 s) Budgets.
**Ideas que no pueden faltar:**
- Todo es **sin servidores** y está escrito **como código** con Amplify.
- Amplify Hosting publica la página · Cognito da el acceso · API Gateway + Lambda hacen la lógica ·
  S3, Glue y Athena guardan y consultan las ventas separadas por negocio · DynamoDB guarda la caja, los pedidos
  y las PQR · Bedrock y Rekognition son la IA.
- EventBridge calcula las acciones cada madrugada · CloudWatch con 18 alarmas y avisos por SNS · un
  presupuesto de 5 dólares controla el costo · casi 200 pruebas automáticas.

**Frase de ejemplo:** "Todo corre sin servidores en AWS y está escrito como código. Amplify publica la página,
Cognito maneja el acceso y Lambda hace la lógica. Las ventas viven en S3 y se consultan con Athena. Bedrock y
Rekognition son la inteligencia. Y este tablero de CloudWatch nos avisa si algo falla, con un presupuesto de
cinco dólares."

## 8. Sharith · Cierre (4:30 – 4:45)
**Se ve:** la portada con la URL y los nombres del equipo.
**Frase de ejemplo:** "VendeMás: de tus ventas a lo que tienes que hacer hoy. Somos SinPromst. ¡Gracias!"

---

## Consejos para grabar cómodos
- Cada quien graba **su parte por separado** (OBS o la grabadora de Windows con `Win + Alt + R`); así nadie depende del otro.
- Si se equivocan, **sigan hablando**: se corta después. Hablen despacio, como explicándole a un amigo.
- Antes de grabar: `npm run limpiar-demo` y abrir la página una vez para que cargue rápido.
- Ventana a pantalla completa, zoom 100 %, sin notificaciones.
- Si el total pasa de **4:50**, se acorta la parte 6 (la de roles).
