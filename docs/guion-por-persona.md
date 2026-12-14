# Guion del video por persona (equitativo y flexible) · VendeMás · 4:40

**Cada persona tiene 1:10 (70 segundos).** No hay que leerlo palabra por palabra: cada parte tiene **qué se
ve**, **las ideas que no pueden faltar** y **una frase de ejemplo** por si se quedan en blanco. Díganlo con
sus palabras, como si le explicaran a un amigo. Cada quien graba su parte (voz y pantalla) y Sharith las une.

| Quién | Tiempo | Sus temas | Requisito del video |
|---|---|---|---|
| **Sharith** | 0:00 – 1:00 y 4:30 – 4:40 | El problema · un negocio de cero a vender · cierre | Objetivos + Demo |
| **Angel** | 1:00 – 2:10 | Lo que el dueño hace hoy · los tres roles | Demo + Componentes |
| **Kevin** | 2:10 – 3:20 | La IA que atiende · la consola del Admin | Demo + Componentes |
| **Harold** | 3:20 – 4:30 | Un pedido por Telegram en vivo · cómo usamos AWS | Demo + Uso de AWS |

---

## Sharith (1:10)

### 1. El problema y el objetivo (0:00 – 0:20)
**Se ve:** la portada de VendeMás.
**Ideas:** las tiendas venden en el local y por WhatsApp, pero los datos quedan regados · el objetivo es que
el dueño sepa **qué hacer hoy para vender más**.
> "Hola, somos SinPromst y esto es VendeMás. Una tienda vende en el local y por WhatsApp, pero sus datos
> quedan regados. Nuestro objetivo es convertir esas ventas en lo que el dueño tiene que hacer hoy para vender más."

### 2. Un negocio de cero a vender (0:20 – 1:00)
**Se ve:** *Crear mi negocio* → código del correo → entra como dueña → **Productos → Cargar desde Excel** →
Caja: abrir → vender → cerrar con el sello "Cuadró".
**Ideas:** se registra solo con contraseña + **código al correo** y entra de una vez · sube sus productos
desde Excel · la caja le dice si **cuadró** y el inventario baja solo.
> "Un negocio se registra en un minuto: crea su contraseña, le llega un código al correo y entra como dueño.
> Sube sus productos desde Excel y vende en la caja; al cerrar, VendeMás le dice si la caja cuadró."

### 8. Cierre (4:30 – 4:40)
**Se ve:** la portada con la URL y los nombres del equipo.
> "VendeMás: de tus ventas a lo que tienes que hacer hoy. Somos SinPromst. ¡Gracias!"

---

## Angel (1:10)

### 3. Lo que el dueño hace hoy (1:00 – 1:35)
**Se ve:** Entrar → *Ver demo (jurado)* → **Dueño del negocio** → Inicio (plata en juego) → Acciones: copiar un
mensaje y marcarla hecha.
**Ideas:** con unas semanas de ventas, VendeMás dice **qué hacer hoy** y cuánta plata hay en juego · cada
acción trae su **mensaje de WhatsApp listo**.
> "Esta es la tienda de demo. Hoy tiene esta plata en juego: productos por agotarse y clientes que dejaron de
> venir. Cada acción ya trae el mensaje de WhatsApp; lo copio, lo envío y la marco hecha."

### 4. Los tres roles (1:35 – 2:10)
**Se ve:** los 3 botones de *Ver demo (jurado)* → entrar como **Empleado** → su menú (Caja, Inventario,
Pedidos) → Inventario: productos por agotarse.
**Ideas:** tres roles, cada uno con **su correo y contraseña** en Cognito · el servidor decide qué ve cada uno ·
el empleado ve **solo lo necesario** para vender.
> "Hay tres roles, cada uno con su cuenta. El dueño ve todo su negocio; el empleado solo lo que necesita para
> vender: la caja, el inventario y los pedidos. Y eso no lo decide la pantalla, lo controla el servidor."

---

## Kevin (1:10)

### 5. La IA que atiende (2:10 – 2:45)
**Se ve:** Asistente → Simulador: "¿Tienen aceite de 3 litros?" → ADN → *Analizar chat* → subir una captura.
**Ideas:** el asistente responde con los **datos reales** del negocio usando **Amazon Bedrock** · con la
**captura de un chat**, **Amazon Rekognition** lee el texto y la IA dice por qué no se vendió.
> "El asistente responde solo, con los datos reales de la tienda. Y si subo la captura de un chat,
> Rekognition lee el texto y la IA me dice por qué no se vendió y qué responderle al cliente."

### 6. La consola del Admin VendeMás (2:45 – 3:20)
**Se ve:** *Ver demo (jurado)* → **Admin VendeMás** → Panel de control → **Uso de la plataforma** → Empresas
clientes (*Por aprobar*) → PQR de clientes.
**Ideas:** el Admin **controla la plataforma** · aprueba las empresas que no cumplieron los requisitos · ve qué
servicios usa cada empresa **sin ver sus datos privados** · revisa alarmas y gasto de AWS · responde las PQR.
> "Y nosotros, como Admin VendeMás, controlamos la plataforma: aprobamos empresas, vemos qué servicios usa
> cada una sin ver sus datos privados, revisamos la salud y el gasto de AWS y respondemos las PQR."

---

## Harold (1:10)

### 7a. Un pedido por Telegram, en vivo (3:20 – 3:50)
**Se ve:** el celular con Telegram al lado de VendeMás → `/start` → escribir un producto →
`/pedido 2 Arroz 1 kg` → en VendeMás: **Pedidos** → **Confirmar** → en Telegram llega el aviso.
**Ideas:** el cliente le escribe al **bot del negocio**: consulta y deja su pedido · llega a **Pedidos** (junto
con los de WhatsApp) · al confirmar, **el bot le avisa al cliente**.
> "Ahora como cliente: le pregunto al bot si hay arroz y le hago un pedido. Aquí le llega al negocio, lo
> confirmo… y al cliente le llega el aviso en Telegram."

### 7b. Cómo usamos AWS (3:50 – 4:30)
**Se ve:** el diagrama `docs/arquitectura.png` → consola de AWS: CloudWatch → panel "VendeMas" → (3 s) Budgets.
**Ideas:** todo es **sin servidores** y **como código** con Amplify · Hosting, Cognito, API Gateway + Lambda,
S3 + Glue + Athena, DynamoDB, Bedrock y Rekognition · EventBridge cada madrugada · CloudWatch con 18 alarmas y
SNS · presupuesto de 5 dólares · casi 200 pruebas automáticas.
> "Todo corre sin servidores en AWS y está escrito como código. Amplify publica la página, Cognito maneja el
> acceso y Lambda hace la lógica. Las ventas viven en S3 y se consultan con Athena; Bedrock y Rekognition son la
> inteligencia. Y CloudWatch nos avisa si algo falla, con un presupuesto de cinco dólares."

---

## Consejos para grabar cómodos
- Cada quien graba **su parte por separado** (OBS o la grabadora de Windows con `Win + Alt + R`).
- Si se equivocan, **sigan hablando**: se corta después. Hablen despacio, como explicándole a un amigo.
- Antes de grabar: `npm run limpiar-demo` y abrir la página una vez para que cargue rápido.
- Harold necesita el bot conectado a un negocio con productos (`docs/guia-telegram.md`).
- Ventana a pantalla completa, zoom 100 %, sin notificaciones. Cada parte, máximo **1:10**.
