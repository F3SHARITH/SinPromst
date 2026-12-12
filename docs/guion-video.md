# Guion del video · VendeMás (tarea T10)

> ⚠️ **Regla del hackathon:** máximo **5 minutos** o descalifican, y **un solo video por equipo**.
> Meta: **4:30**, para tener margen. Puede ser solo voz (no hace falta mostrar la cara).

**Consejos de la Clase 8 que aplica este guion**
- El problema se cuenta **en pocas frases**: que la **app funcionando** sea la que lo explique.
- **No se explica código** línea por línea: los jurados revisan el repositorio.
- **No ser modestos**: contar con seguridad lo que logramos.
- Mejor **voz real** que voz de IA.

---

## Estructura (4:30)

| Tiempo | Parte | Qué se ve en pantalla |
|---|---|---|
| 0:00 – 0:30 | 1. El problema | Foto o dibujo de una tienda + la cifra "2 de cada 10 pymes" |
| 0:30 – 0:45 | 2. La solución en una frase | Logo de VendeMás y la pregunta |
| 0:45 – 2:45 | 3. Demo en vivo | La app en el celular (o en el navegador en modo celular) |
| 2:45 – 3:40 | 4. Cómo funciona por dentro | El diagrama `docs/arquitectura.png` |
| 3:40 – 4:10 | 5. Seguridad y costos | Lista corta en pantalla |
| 4:10 – 4:30 | 6. Cierre e impacto | Logo, URL de la demo y nombres del equipo |

---

## Texto para leer

### 1. El problema (0:00 – 0:30)
> "Doña Carmen tiene una tienda de barrio. Vende en el local y por WhatsApp, y trabaja catorce
> horas al día. Sus datos tienen las respuestas para vender más: están en la caja, en el cuaderno
> y en el celular. Pero nadie tiene tiempo de mirarlos. En Colombia, solo dos de cada diez pymes
> usan sus datos para decidir."

### 2. La solución (0:30 – 0:45)
> "Por eso creamos **VendeMás**: un copiloto que junta las ventas, los clientes y los chats de la
> tienda para responder una sola pregunta: **¿qué hago hoy para vender más?**"

### 3. Demo en vivo (0:45 – 2:45)
**Pantalla "Tus 5 acciones de hoy" (0:45 – 1:45)**
> "Cada mañana, Doña Carmen abre VendeMás y ve sus cinco acciones del día, ordenadas por la plata
> que hay en juego. Hoy puede recuperar hasta cuatrocientos doce mil pesos."

- Señala la tarjeta de la **gaseosa**: *"Los sábados vende el doble de gaseosa y solo le quedan doce."*
- Señala **Laura**: *"Diez clientes fieles dejaron de venir y nadie lo había notado."*
- Toca **"Copiar mensaje"** ⭐ y pégalo en WhatsApp:
  > "Con un toque, la inteligencia artificial le escribe el mensaje, y está listo para enviar."
- Toca **"Marcar como hecha"**:
  > "Cuando la hace, la marca. Eso queda guardado, aunque cierre la app."

**Pantalla "El ADN de tus ventas" (1:45 – 2:15)**
> "Al analizar doscientos chats, VendeMás descubrió que cuando la tienda responde en menos de
> cinco minutos, vende tres veces más; y que la razón número uno para perder una venta es el
> costo del domicilio."

**Pantalla "Analiza un chat" (2:15 – 2:45)** ⭐
- Pega un chat donde la tienda tardó dos horas en responder y toca **"Analizar"**.
> "Y si pierde una venta, puede pegar el chat. La IA le explica por qué la perdió y cómo
> responder la próxima vez."

### 4. Cómo funciona por dentro (2:45 – 3:40)
Muestra el diagrama y recórrelo de izquierda a derecha:
> "Todo corre en AWS y sin servidores que administrar. La app se publica con **Amplify**. Los datos
> viven en **S3** y los consultamos con **Athena** usando SQL. Las rutas de la API pasan por
> **API Gateway** a funciones **Lambda**. **Bedrock** escribe los mensajes y analiza los chats.
> Lo que la tienda marca como hecho se guarda en **DynamoDB**, y **CloudWatch** nos avisa por
> correo, con **SNS**, si algo falla. Y todo el backend está escrito como código: con un cambio en
> GitHub, Amplify vuelve a crear todo igual."

### 5. Seguridad y costos (3:40 – 4:10)
> "Cuidamos la seguridad: cada función tiene solo los permisos que necesita, la IA nunca escribe
> consultas a la base de datos, los datos son privados y la API tiene un límite de peticiones.
> Y cuesta centavos: se paga solo por lo que se usa."

### 6. Cierre (4:10 – 4:30)
> "VendeMás convierte los datos que la tienda ya tiene en acciones concretas cada mañana.
> Así Doña Carmen deja de perder clientes y empieza a vender más. Somos el equipo **SinPromst**:
> Sharith, Harold y Kevin. ¡Gracias!"

---

## Checklist antes de grabar
- [ ] La app está publicada y abre desde la **URL pública**
- [ ] Probar el recorrido completo una vez **antes** de grabar
- [ ] Tener listo el chat de ejemplo para pegar (botón "Usar chat de ejemplo")
- [ ] Navegador en **modo celular** (F12 → Ctrl + Shift + M) o grabar el celular real
- [ ] Cerrar pestañas y notificaciones que no deben salir en el video
- [ ] Micrófono probado, en un lugar sin ruido

## Herramientas para grabar (gratis)
| Herramienta | Para qué |
|---|---|
| **Win + G** (Xbox Game Bar, viene con Windows) | Grabar la pantalla con voz |
| **Clipchamp** (viene con Windows 11) | Cortar, unir partes y poner textos |
| **OBS Studio** | Si quieren grabar pantalla y cámara a la vez |

## Al terminar
- [ ] Duración **4:59 o menos** (revisarlo en el reproductor)
- [ ] Subir a YouTube como **"No listado"** (o a Google Drive con acceso por enlace)
- [ ] Copiar el enlace en el README y en el formulario de entrega
