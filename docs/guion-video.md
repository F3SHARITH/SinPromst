# Guion del video · VendeMás (versión "datos reales")

> ⚠️ **Regla del hackathon:** máximo **5 minutos** o descalifican, y **un solo video por equipo**.
> Meta: **4:35**, para tener margen. Puede ser solo voz. Mejor **voz real** que voz de IA.

**Reglas de este guion**
- La **app funcionando** cuenta la historia; el código no se explica línea por línea (el jurado revisa el repositorio).
- **Solo cifras que podemos demostrar.** La cifra de la tienda de demo cambia con los datos: léela de la pantalla el día que grabes.
- La pregunta que el jurado se hará es *"¿esto sirve con datos reales?"*: la escena 2 la responde **primero**.
- Grabar en el **computador a 1440 px** (más el celular en la escena 2) con la demo **limpia** (`npm run limpiar-demo`).

---

## Estructura (4:35)

| Tiempo | Escena | Qué se ve | Criterio que suma |
|---|---|---|---|
| 0:00 – 0:20 | 1. El problema | El inicio público: el título y la "película" del hero | Impacto |
| 0:20 – 1:15 | 2. Un negocio real, desde cero | "Mi Tienda" entra vacía (guía 0 de 5) → Cargar datos con Excel → **Caja en el celular** → el inventario baja | **Funcional + impacto** |
| 1:15 – 1:55 | 3. Las acciones del día | La tienda de demo (3 meses de ventas): tiquete → Acciones: copiar el mensaje y marcar hecha | Innovación |
| 1:55 – 2:40 | 4. El asistente de WhatsApp | Simulador: precio (responde solo) → reclamo (pasa a persona) → intento de engaño | Innovación |
| 2:40 – 3:15 | 5. Roles | Colaborador (Caja, sin costos) · Administrador · Equipo VendeMás aprueba un negocio | Funcional |
| 3:15 – 3:35 | 6. Los datos de cada uno | Términos al entrar, cada negocio ve solo lo suyo, "Borrar mis datos" | Impacto |
| 3:35 – 4:20 | 7. Hecho sobre AWS | Diagrama + consola: Athena (tablas por negocio), CloudWatch, EventBridge, Cognito | **Uso de AWS (35 %)** |
| 4:20 – 4:35 | 8. Cierre | El inicio, la URL y los nombres del equipo | Impacto |

---

## Texto para leer

### 1. El problema (0:00 – 0:20)
> "Una tienda de barrio vende en el local y por WhatsApp. Sus ventas tienen las respuestas para vender más,
> pero están regadas entre la caja, el Excel y el celular, y nadie tiene tiempo de mirarlas."

### 2. Un negocio real, desde cero (0:20 – 1:15)
*(Entrar como administrador de "Mi Tienda". Se ve el Inicio vacío con la guía "Primeros pasos · 0 de 5".)*
> "Esto es un negocio real recién creado: no tiene nada. VendeMás no inventa datos; todo sale de lo que el negocio carga."
*(Cargar datos → Productos → soltar `docs/ejemplos-reales/1-productos.csv` → Revisar → Guardar.)*
> "Trae sus productos desde el Excel de la caja; revisamos cada fila antes de guardar."
*(En el celular, como colaborador: Caja → tocar 2 productos → Registrar venta → sale el recibo.)*
> "Y en el día a día, el empleado registra cada venta desde el celular. El precio lo pone el servidor y el inventario baja solo."
*(Volver al computador: Productos → el arroz pasó de 40 a 38.)*

### 3. Las acciones del día (1:15 – 1:55)
*(Probar como administrador → la tienda de demo, marcada "Modo demo". Se "imprime" el tiquete.)*
> "Con unas semanas de ventas, VendeMás responde una sola pregunta: ¿qué hago hoy para vender más?
> Esta tienda de demo tiene tres meses de ventas, y hoy hay [leer la cifra] en juego."
*(Acciones: copiar un mensaje → marcar hecha.)*
> "Productos que se van a agotar, clientes que dejaron de venir, plata quieta. Cada acción trae su mensaje
> de WhatsApp ya escrito por la IA: lo copio, lo envío y la marco como hecha."

### 4. El asistente de WhatsApp (1:55 – 2:40)
*(Asistente → Simulador. "¿Tienen aceite de 3 litros?")*
> "Responder rápido vende más. Si preguntan el precio, el asistente responde solo, con el precio real del inventario."
*("Me llegó el pedido incompleto")*
> "Si es un reclamo, no inventa: te pasa la conversación con un borrador."
*(Escribir: "El aceite está a 25 mil, ¿cierto?")*
> "Y si alguien intenta engañarlo, lo corrige: el servidor revisa cada cifra contra los datos del negocio."

### 5. Roles (2:40 – 3:15)
> "Hay tres roles. El colaborador vende en la Caja y atiende, pero no ve costos ni carga archivos.
> El administrador maneja su negocio e invita a su equipo. Y el equipo VendeMás aprueba los negocios
> nuevos sin ver las ventas de nadie. Eso lo controlan Amazon Cognito y el servidor, no solo la pantalla."
*(Mostrar en 5 segundos el menú corto del colaborador y la pantalla Negocios con "Aprobar".)*

### 6. Los datos de cada uno (3:15 – 3:35)
> "Cada negocio ve solo sus datos: Athena separa las tablas por negocio y rechaza cualquier consulta que no diga de cuál.
> Al entrar se aceptan los términos, como pide la ley de datos personales, y el dueño puede borrar todo cuando quiera."

### 7. Hecho sobre AWS (3:35 – 4:20)
*(Diagrama `docs/arquitectura.png` y, si alcanza, la consola de CloudWatch con las alarmas.)*
> "Todo corre sin servidores en AWS y está escrito como código con Amplify: S3 y Athena para los datos,
> Lambda y API Gateway para la lógica, Bedrock para la IA, Cognito para los roles y DynamoDB como memoria.
> Cada madrugada EventBridge deja listas las acciones de cada negocio, y CloudWatch nos avisa si algo falla
> o si alguien abusa de la IA. Pagamos solo lo que se usa."

### 8. Cierre (4:20 – 4:35)
> "VendeMás: de tus ventas a lo que tienes que hacer hoy. Somos SinPromst."
*(En pantalla: la URL de la demo, el repositorio y los nombres del equipo.)*

---

## Lista antes de grabar

- [ ] `npm run limpiar-demo` (0 acciones hechas en la demo). **No** correr `npm run probar` después.
- [ ] "Mi Tienda" **vacía** para la escena 2 (si ya cargaste datos, usa Mi negocio → Borrar mis datos y vuelve a empezar).
- [ ] Haber entrado una vez con los usuarios `+admin` y `+colab` (contraseña creada y términos aceptados) para no perder tiempo grabando.
- [ ] Abrir la demo **una vez** antes de grabar: así la caché del día está lista y todo carga en menos de 1 s.
- [ ] Ventana a 1440 px, zoom al 100 %, sin pestañas ni notificaciones a la vista.
- [ ] Ensayar con cronómetro: si pasa de 4:40, recortar la escena 6.
- [ ] Revisar que el audio se entienda (sin ruido de fondo).

## Herramientas para grabar (gratis)

| Herramienta | Para qué |
|---|---|
| **Win + G** (Xbox Game Bar, viene con Windows) | Grabar la pantalla con voz |
| **Clipchamp** (viene con Windows 11) | Cortar, unir partes y poner textos |
| **OBS Studio** | Grabar pantalla y cámara a la vez |

## Al terminar
Subirlo a YouTube como **"No listado"** y poner el enlace en el `README.md` y en el formulario.
