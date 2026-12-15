# Guion del video · VendeMás (versión final)

> ⚠️ **Reglas del hackathon (clase 8 y reglamento):** máximo **5 minutos** o descalifican · **un solo
> video por equipo** · puede ser **solo voz** · sin información sensible (ni tokens, ni contraseñas, ni correos).
> Debe mostrar **4 cosas**: los **objetivos**, los **componentes principales**, la **demo funcionando** y
> **cómo usamos AWS**. Meta: **4:40** (margen de 20 s).

**Reglas de este guion**
- Cada escena dice qué requisito del video cubre (columna "Requisito").
- **Solo cifras que se ven en pantalla** el día que se graba (léelas, no las memorices).
- Grabar en el computador a **1440 px** y el celular en la escena 2. Ritmo de lectura: tranquilo (~140 palabras por minuto).
- **No mostrar:** el token del bot, contraseñas, correos completos ni la consola con datos de la cuenta. Oculta la barra de direcciones si muestra tu correo.

---

## Estructura (4:40)

| Tiempo | Escena | Qué se ve | Requisito del video | Criterio |
|---|---|---|---|---|
| 0:00 – 0:25 | 1. Problema y objetivo | Portada pública | **Objetivos** | Impacto |
| 0:25 – 1:25 | 2. Un negocio real, de cero a vender | Registro con contraseña + código al correo → entra solo como dueño → Cargar datos → **Caja con turnos** en el celular → cierre con arqueo | **Demo** | Funcional + impacto |
| 1:25 – 2:00 | 3. Las acciones del día | Tienda de demo: tiquete y Acciones (copiar mensaje, marcar hecha) | **Demo** | Innovación |
| 2:00 – 2:45 | 4. La IA que atiende | Simulador del asistente → bot de Telegram → analizar una captura de chat | **Demo** | Innovación |
| 2:45 – 3:20 | 5. Los componentes | Tres roles con su cuenta · consola del Admin (Uso de la plataforma) · Conectar mi caja · PQR | **Componentes principales** | Funcional |
| 3:20 – 4:25 | 6. Hecho sobre AWS | Diagrama · tablero "VendeMas" de CloudWatch · presupuesto | **Cómo usamos AWS** | Uso de AWS (35 %) |
| 4:25 – 4:40 | 7. Cierre | Portada, URL y equipo | Objetivos | Impacto |

---

## Texto para leer

### 1. Problema y objetivo (0:00 – 0:25)
*(Portada pública.)*
> "Una tienda de barrio vende en el local y por WhatsApp, pero sus datos quedan regados entre la caja, el Excel
> y el celular. **Nuestro objetivo** con VendeMás es convertir esas ventas en lo que el dueño tiene que hacer hoy
> para vender más, y atender a sus clientes al instante. Sirve de la tienda de barrio a la cadena."

### 2. Un negocio real, de cero a vender (0:25 – 1:25)
*(Portada → "Crear mi negocio": nombre, correo propio, contraseña, celular, ciudad y dirección → escribir el código de 6 dígitos que llega al correo → entra directo a su negocio.)*
> "Un negocio se registra solo: crea su contraseña, Amazon Cognito le manda un código al correo para comprobar
> que es suyo y, si deja celular, ciudad y dirección, entra de una vez como dueño. Si algo no cuadra, el equipo
> VendeMás lo revisa."
*(Ya adentro como dueño → Cargar datos → Productos → soltar el Excel → Guardar.)*
> "Trae sus productos desde Excel: revisamos cada fila antes de guardar."
*(Celular, como empleado: Caja → Abrir caja con la base → vender 2 productos por Nequi → Salida "Pago a proveedor" → Cerrar caja.)*
> "Y en el día a día el empleado abre la caja, vende con el medio de pago, anota los gastos y al cerrar
> VendeMás le dice si la caja cuadró. El inventario baja solo."

### 3. Las acciones del día (1:25 – 2:00)
*(Entrar → Ver demo (jurado) → "Dueño del negocio" → tienda de demo, marcada "Modo demo".)*
> "Con unas semanas de ventas, VendeMás responde: ¿qué hago hoy para vender más? Esta tienda de demo tiene
> [leer la cifra] en juego hoy: productos que se van a agotar, clientes que dejaron de venir, plata quieta."
*(Acciones: copiar un mensaje → marcar hecha.)*
> "Cada acción trae su mensaje de WhatsApp escrito por la IA: lo copio, lo envío y la marco como hecha."

### 4. La IA que atiende (2:00 – 2:45)
*(Asistente → Simulador: "¿Tienen aceite de 3 litros?" → "Me llegó el pedido incompleto".)*
> "El asistente responde solo lo básico con los datos reales del negocio; un reclamo se lo pasa a una persona,
> y si alguien intenta engañarlo con un precio falso, el servidor lo detecta."
*(Telegram en el celular: "¿A qué hora abren?" y "/pedido 2 Arroz 1 kg".)*
> "Lo mismo funciona en Telegram: el cliente pregunta, consulta el inventario o deja su pedido."
*(ADN → Analizar chat → subir una captura de un chat.)*
> "Y si le subo una captura de un chat, Amazon Rekognition lee el texto y la IA me dice por qué no se vendió y qué responder."

### 5. Los componentes (2:45 – 3:20)
*(Mostrar 3 segundos cada uno: los 3 botones de "Ver demo (jurado)" · menú del empleado (Caja, Inventario, Pedidos) · Admin VendeMás → Uso de la plataforma · Conectar mi caja · PQR.)*
> "Los componentes principales: tres roles, cada uno con su cuenta en Amazon Cognito y controlado por el
> servidor. El empleado ve solo lo que necesita para vender. El Admin VendeMás controla la plataforma: aprueba
> empresas, ve qué servicios usa cada una sin ver sus datos privados y responde las PQR. Y Conectar mi caja
> enlaza otra caja con una llave segura."

### 6. Hecho sobre AWS (3:20 – 4:25)
*(Diagrama `docs/arquitectura.png`.)*
> "Todo corre sin servidores en AWS y está escrito como código con Amplify. Amplify Hosting publica la página;
> Cognito maneja el acceso; API Gateway y quince funciones Lambda hacen la lógica; S3, Glue y Athena guardan y
> consultan las ventas, separadas por negocio; DynamoDB es la memoria de la caja, las PQR y la caché;
> Bedrock escribe y analiza, y Rekognition lee las capturas."
*(Consola de AWS → CloudWatch → Paneles → "VendeMas". Luego, 3 segundos, Billing → Budgets.)*
> "Cada madrugada EventBridge deja listas las acciones de cada negocio. Este tablero de CloudWatch muestra uso,
> errores y velocidad, dieciocho alarmas nos avisan por correo con SNS, y un presupuesto de cinco dólares
> controla el costo: pagamos solo lo que se usa. Y casi 200 pruebas automáticas corren contra AWS."

### 7. Cierre (4:25 – 4:40)
> "VendeMás: de tus ventas a lo que tienes que hacer hoy. Somos SinPromst."
*(En pantalla: la URL de la demo, el repositorio y los nombres del equipo.)*

---

## Lista antes de grabar

- [ ] `npm run limpiar-demo` (deja la demo como nueva). **No** correr las pruebas después.
- [ ] Tener a mano un **correo propio nuevo** para la escena 2 (por ejemplo tu Gmail con `+video` antes de la `@`, que nunca se haya usado) y el Gmail abierto para copiar el código.
- [ ] El bot de Telegram conectado con el **token nuevo** (el viejo quedó expuesto) y *Mi negocio* con horario, para que responda "¿A qué hora abren?".
- [ ] Una captura de chat lista para la escena 4 (sirve `scripts/fixtures/captura-chat.png`, que es inventada).
- [ ] Abrir la demo **una vez** antes de grabar: así todo carga rápido.
- [ ] Ventana a 1440 px, zoom al 100 %, sin pestañas ni notificaciones a la vista.
- [ ] Ensayar con cronómetro: si pasa de **4:45**, recortar la escena 5 a la mitad.

## Herramientas para grabar (gratis)

| Herramienta | Para qué |
|---|---|
| **Win + G** (Xbox Game Bar, viene con Windows) | Grabar la pantalla con voz |
| **Clipchamp** (viene con Windows 11) | Cortar, unir partes y poner textos |
| **OBS Studio** | Grabar pantalla y cámara a la vez |

## Al terminar
Subirlo a YouTube como **"No listado"**, revisar que dure **menos de 5:00**, y poner el enlace en el
`README.md` y en el formulario de entrega del lunes 14.
