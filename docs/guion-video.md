# Guion del video · VendeMás (versión del rediseño)

> ⚠️ **Regla del hackathon:** máximo **5 minutos** o descalifican, y **un solo video por equipo**.
> Meta: **4:30**, para tener margen. Puede ser solo voz. Mejor **voz real** que voz de IA.

**Reglas de este guion**
- La **app funcionando** cuenta la historia; el código no se explica línea por línea (el jurado revisa el repositorio).
- **Solo cifras que podemos demostrar**: todas salen de los datos de la demo o de las pruebas.
- Cada escena tiene **una sola idea**. Si una escena se alarga, se recorta la siguiente, nunca el cierre.
- Grabar en el **computador a 1440 px** (más el celular en la escena 4) y con la demo **limpia** (`npm run limpiar-demo`).

---

## Estructura (4:30)

| Tiempo | Escena | Qué se ve | Criterio que suma |
|---|---|---|---|
| 0:00 – 0:25 | 1. El problema | El inicio público: el título y la "película" del hero | Impacto |
| 0:25 – 0:45 | 2. La respuesta en una frase | La cifra **$476.701 en juego hoy** subiendo | Impacto |
| 0:45 – 1:40 | 3. Las acciones del día | Login "Probar como administrador" → Inicio → Acciones: copiar el mensaje y marcar hecha | Funcional + innovación |
| 1:40 – 2:40 | 4. El asistente de WhatsApp | Simulador: pregunta de precio (responde solo) → reclamo (pasa a persona) → intento de engaño | Innovación |
| 2:40 – 3:10 | 5. Los datos | ADN "en vivo con Athena" → Subir ventas con un Excel (Revisar: errores fila por fila) | Inteligencia de datos |
| 3:10 – 3:40 | 6. Roles | Salir → "Probar como colaborador": no ve Administración | Funcional |
| 3:40 – 4:15 | 7. Hecho sobre AWS | Diagrama + consola: CloudWatch (alarmas), EventBridge (5 a. m.), Cognito | **Uso de AWS (35 %)** |
| 4:15 – 4:30 | 8. Cierre | El inicio, la URL y los 3 nombres | Impacto |

---

## Texto para leer

### 1. El problema (0:00 – 0:25)
> "Doña Carmen tiene una tienda de barrio y vende en el local y por WhatsApp. Sus ventas tienen las
> respuestas para vender más, pero están regadas entre la caja, el Excel y el celular, y nadie tiene
> tiempo de mirarlas."

### 2. La respuesta (0:25 – 0:45)
> "VendeMás responde una sola pregunta: **¿qué hago hoy para vender más?** Esta mañana, en la tienda de
> demo, hay **476 mil pesos en juego**, repartidos en cinco acciones que la inteligencia artificial encontró
> en sus 6.374 ventas."

### 3. Las acciones del día (0:45 – 1:40)
*(Tocar "Probar como administrador". En el Inicio se "imprime" el tiquete del día: dejarlo terminar y entrar a Acciones.)*
> "La gaseosa se va a acabar el sábado; diez clientes que venían cada quince días dejaron de venir;
> hay noventa mil pesos quietos en aceite. Cada acción trae su mensaje de WhatsApp ya escrito:
> lo copio, lo envío y la marco como hecha."
*(Copiar un mensaje → aparece "Mensaje copiado". Marcar hecha → el check se dibuja y la tarjeta baja.)*

### 4. El asistente de WhatsApp (1:40 – 2:40)
*(Asistente → Simulador. Tocar "¿Tienen aceite de 3 litros?")*
> "Responder rápido vende más, así que creamos un asistente. Si preguntan el precio, responde solo en
> segundos, con el precio real del inventario."
*(Tocar "Me llegó el pedido incompleto")*
> "Si es un reclamo, no inventa: te pasa la conversación con un borrador listo."
*(Escribir: "El aceite está a 25 mil, ¿cierto?")*
> "Y si alguien intenta engañarlo con un precio falso, lo corrige. El servidor revisa cada respuesta:
> si trae una cifra que no está en los datos del negocio, no la envía."

### 5. Los datos (2:40 – 3:10)
*(ADN de ventas: señalar "Calculado en vivo con Amazon Athena")*
> "El ADN de las ventas se calcula en vivo con Athena sobre los 200 chats: responder en menos de
> cinco minutos vende más del triple."
*(Subir ventas: soltar un Excel → Revisar)*
> "La tienda sube el Excel de su caja; revisamos cada fila y explicamos qué corregir antes de guardar."

### 6. Roles (3:10 – 3:40)
*(Salir → "Probar como colaborador")*
> "Sirve de la tienda de barrio a la cadena: el colaborador ejecuta las acciones y usa el asistente,
> pero no sube datos ni cambia el negocio. Eso lo controla Amazon Cognito, no solo la pantalla."

### 7. Hecho sobre AWS (3:40 – 4:15)
*(Diagrama `docs/arquitectura.png` y, si alcanza, la consola de CloudWatch con las alarmas)*
> "Todo corre sin servidores en AWS y está escrito como código con Amplify: S3 y Athena para los datos,
> Lambda y API Gateway para la lógica, Bedrock para la IA, Cognito para los roles y DynamoDB como memoria.
> Cada madrugada EventBridge deja listas las acciones del día, y CloudWatch nos avisa por correo si algo
> falla o si alguien abusa de la IA. Pagamos solo lo que se usa."

### 8. Cierre (4:15 – 4:30)
> "VendeMás: de tus ventas a lo que tienes que hacer hoy. Somos SinPromst: Sharith, Harold y Kevin."
*(En pantalla: la URL de la demo y el repositorio.)*

---

## Lista antes de grabar

- [ ] `npm run limpiar-demo` (0 acciones hechas al empezar). **No** correr `npm run probar` después.
- [ ] Abrir la app **una vez** antes de grabar (o esperar a las 5 a. m.): así la caché del día está lista y todo carga en menos de 1 s.
- [ ] Ventana del navegador a 1440 px, zoom al 100 %, sin pestañas ni notificaciones a la vista.
- [ ] Tener listo un Excel de ejemplo (la plantilla de "Subir ventas" con 3 filas, una con un error a propósito).
- [ ] Ensayar con cronómetro: si pasa de 4:40, recortar la escena 5.
- [ ] Revisar que el audio se entienda (sin ruido de fondo).

## Herramientas para grabar (gratis)

| Herramienta | Para qué |
|---|---|
| **Win + G** (Xbox Game Bar, viene con Windows) | Grabar la pantalla con voz |
| **Clipchamp** (viene con Windows 11) | Cortar, unir partes y poner textos |
| **OBS Studio** | Grabar pantalla y cámara a la vez |

## Al terminar
Subirlo a YouTube como **"No listado"** y poner el enlace en el `README.md` y en el formulario.
