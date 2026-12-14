# Guía · Probar el bot de Telegram de VendeMás (paso a paso)

El bot de Telegram es el **agente de pedidos** de cada negocio: el cliente le escribe, el bot consulta el
inventario real del negocio y deja el pedido **pendiente**; el dueño o el empleado lo confirman en VendeMás.

> La cuenta **demo** no puede conectar bots (es pública). Usa **tu negocio real** (por ejemplo el que
> creaste al registrarte). El bot necesita **productos** cargados para responder.

## 1. Instalar Telegram (5 minutos)
1. En el celular: instala **Telegram** desde Play Store o App Store. En el computador también sirve
   **Telegram Desktop** (telegram.org/apps) o **web.telegram.org**.
2. Ábrelo, escribe tu número de celular y el código que te llega por SMS.
3. Ponle un nombre a tu perfil. Listo.

## 2. Crear el bot con BotFather (3 minutos)
1. En el buscador de Telegram escribe **@BotFather** (tiene una insignia azul de verificado) y ábrelo.
2. Toca **Iniciar** o escribe `/start`.
3. Escribe `/newbot`.
4. Te pide el **nombre** del bot: por ejemplo `Tienda Nose Pedidos`.
5. Te pide el **usuario** del bot: debe terminar en `bot`, por ejemplo `tiendanose_pedidos_bot`.
6. BotFather responde con un **token** (una línea larga con números, dos puntos y letras).
   **Ese token es una llave: no lo publiques ni lo mandes por chat.** Cópialo.

## 3. Preparar el negocio en VendeMás
1. Entra a VendeMás con la cuenta **Dueño** de tu negocio real.
2. Ve a **Cargar datos**, descarga la **plantilla de productos**, llena 3 o 4 productos con su
   existencia (por ejemplo `Arroz 1 kg`, `Leche 1 L`) y súbela. (O créalos en **Productos**.)

## 4. Conectar el bot
1. Ve a **Asistente → pestaña "Telegram y pedidos"**.
2. En **Token del bot de Telegram** pega el token de BotFather (tú misma, desde el portapapeles).
3. Toca **Conectar bot**. Debe decir **Conectado con @tu_bot**.
   - Detrás: VendeMás guarda el token cifrado en **AWS SSM** y le dice a Telegram que envíe los mensajes
     a nuestra **API Gateway** (webhook) → **Lambda** del asistente.

## 5. Probar como si fueras un cliente
1. En Telegram busca tu bot (`@tiendanose_pedidos_bot`) y toca **Iniciar**.
   Debe responder: *"¡Hola! Consulta inventario escribiendo el nombre del producto…"*
2. Escribe el nombre de un producto, por ejemplo `Arroz` → responde si hay y cuántos quedan.
3. Haz un pedido con el nombre **exacto** del producto:
   `/pedido 2 Arroz 1 kg, 1 Leche 1 L`
   → responde que el pedido quedó **pendiente de confirmación**.

## 6. Atender el pedido en VendeMás
- **Dueño:** Asistente → **Telegram y pedidos** → *Pedidos recibidos* → **Confirmar** o **Rechazar**.
- **Empleado:** menú **Pedidos** → la misma lista.
- Al confirmar o rechazar, el bot **le avisa al cliente** en Telegram.
- Después de confirmar, registra la venta en **Caja** (así se descuenta el inventario).

## 7. Si algo falla
| Qué pasa | Qué hacer |
|---|---|
| "Telegram no reconoció el token" | Copia el token completo otra vez desde BotFather (`/mybots` → tu bot → *API Token*) |
| El bot no responde | En VendeMás toca **Desconectar** y vuelve a **Conectar bot**. Revisa que el negocio no esté suspendido |
| "No encontré ese producto" | Escribe el nombre **exacto** como aparece en Productos |
| Se filtró el token | En BotFather: `/mybots` → tu bot → *API Token* → **Revoke**, y conecta el token nuevo |

## Para el video
Graba la pantalla del celular con Telegram al lado de VendeMás: el cliente pide → el pedido aparece en
**Pedidos** → se confirma → el bot le avisa al cliente. Eso muestra el agente funcionando con AWS
(API Gateway + Lambda + DynamoDB + SSM).
