# Evaluación de VendeMás contra el Reto 2 "Inteligencia de Datos"

> Fecha: 13 de diciembre de 2026, noche. Evaluación honesta para decidir qué mejorar antes del
> congelamiento de código (lunes 14, 2:00 p. m. Colombia).

## 1. ¿La idea cumple el reto?

**Sí.** El reto pide convertir datos en decisiones con AWS. VendeMás toma los datos reales de
cada negocio (ventas de la Caja propia o de su caja de siempre, productos, clientes y chats) y los
convierte en **5 acciones del día con la plata en juego**, un asistente que responde a clientes y
análisis de conversaciones. Todo corre en AWS y cada negocio ve solo lo suyo.

| Requisito del reto | Estado | Evidencia |
|---|---|---|
| Construido durante el hackathon | ✅ | Historial de commits desde el 11 de diciembre |
| Usa servicios de AWS de forma central | ✅ | 17 servicios (sección 3) |
| Inteligencia sobre datos | ✅ | Athena + Glue (consultas por negocio), Bedrock (asistente y análisis), Rekognition (capturas) |
| Demo funcional en línea | ✅ | https://main.d2i5vkwjn22ek7.amplifyapp.com (Amplify Hosting, se publica con cada cambio en `main`) |
| Repositorio público sin secretos | ✅ | Tokens en SSM `SecureString`; correo solo como variable de despliegue |
| Video de máximo 5 minutos | ⏳ | Guion en `docs/guion-video.md` (hay que grabarlo el lunes) |
| Originalidad | ✅ | Idea y código propios; IA usada como herramienta, permitido |

## 2. Calificación por criterio (antes de la mejora final)

| Criterio | Peso | Nota (1–5) | Por qué | Qué la sube |
|---|---|---|---|---|
| Uso de AWS | 35 % | 4,5 | 17 servicios bien conectados, mínimo privilegio, alarmas | Presupuesto (AWS Budgets) y tablero de CloudWatch visibles en el video; CORS cerrado al dominio real |
| Impacto | 25 % | 4 | Resuelve un problema real de tiendas de barrio: qué hacer hoy para vender más | Caja con turnos y conexión con la caja de siempre (hecho); mostrarlo con un negocio real en el video |
| Innovación | 25 % | 4 | Acciones con plata en juego + asistente que no inventa + Telegram + OCR | Que el bot responda con el agente (Harold) y analizar capturas (hecho por Harold) |
| Funcional | 15 % | 4 | 151 pruebas automáticas pasaban contra AWS | Cerrar brechas: términos exigidos por la API, notificaciones de PQR al Admin |

**Promedio ponderado estimado: 4,2 / 5.** Meta después de la mejora: 4,6.

## 3. Servicios de AWS en uso

Amplify Hosting · Amplify Gen 2 (CDK/CloudFormation) · Cognito · API Gateway (HTTP API) · Lambda
(15 funciones) · DynamoDB (10 tablas) · S3 · Glue Data Catalog · Athena · Bedrock · Rekognition · SNS ·
CloudWatch (logs y alarmas) · EventBridge · Systems Manager Parameter Store · IAM.
Se agregan en esta mejora: **AWS Budgets** (alerta de costo) y **CloudWatch Dashboard**.

## 4. Brechas encontradas (y qué se hace)

| # | Brecha | Riesgo | Arreglo | Dueño |
|---|---|---|---|---|
| 1 | CORS de la API abierto a cualquier sitio (`*`) | Medio | Solo el dominio de Amplify y `localhost` | Sharith |
| 2 | Los términos se exigen solo en pantalla | Medio (legal) | La API rechaza escrituras de un negocio real sin términos aceptados | Sharith |
| 3 | El Admin VendeMás no se entera de una PQR nueva dentro de la app | Bajo | Contador de PQR nuevas en el menú (además del correo) | Sharith |
| 4 | El panel del Admin solo lista negocios | Bajo | Resumen: negocios activos, solicitudes y PQR pendientes | Sharith |
| 5 | El Inicio del dueño no dice si la caja está abierta | Bajo | Tarjeta "Caja de hoy" con ventas por medio de pago | Sharith |
| 6 | README y diagrama no muestran Caja, PQR, la lectura de capturas ni la integración | Medio (jurado) | Actualizarlos | Sharith |
| 7 | Sin control de costos visible | Bajo | Presupuesto mensual con aviso por correo | Sharith |
| 8 | Inicio público y login todavía con entrada libre | Medio | "Ver demo (jurado)" discreto | **Angel** (tarea 1) |
| 9 | Inventario del empleado vacío | Medio | Construir la página | **Angel** (tarea 2) |
| 10 | Telegram responde con el agente / analizar chat real | — | Hecho, falta desplegar | **Harold** (unido, pendiente de desplegar) |

## 5. Lo que NO se toca en esta mejora (para no chocar con el equipo)

- **Angel:** `paginas/publico/*`, `Entrar.jsx`, `Inventario.jsx`, `Clientes.jsx`, `paginas/asistente/*`,
  `AnalizarChat.jsx`, `AccionesHoy.jsx`, `Adn.jsx` y sus componentes.
- **Harold:** `functions/analizar-chat`, `functions/asistente`, `functions/reportes`, `backend/sql`.
- Los contratos de `docs/prompt-mejoras-v2.md` (sección 3) se respetan: lo que ellos entreguen encaja sin cambios.

## 6. Resultado después de la mejora final (13 de diciembre, 8:30 p. m.)

| Criterio | Antes | Después | Qué cambió |
|---|---|---|---|
| Uso de AWS (35 %) | 4,5 | 4,8 | AWS Budgets y tablero "VendeMas" en CloudWatch (como código), CORS cerrado al dominio real, Rekognition para leer capturas (Textract está bloqueado en la cuenta) |
| Impacto (25 %) | 4 | 4,5 | Caja con turnos y arqueo, conexión con la caja de siempre, "Caja de hoy" en el Inicio, PQR con radicado |
| Innovación (25 %) | 4 | 4,4 | Bot de Telegram con el agente, análisis de capturas con OCR, llave API con huella SHA-256 |
| Funcional (15 %) | 4 | 4,7 | 172 pruebas automáticas contra AWS (11 unitarias, 95 de API, 66 de punta a punta); términos exigidos por la API |

**Promedio ponderado estimado: 4,6 / 5.** Lo que falta para cerrar: las tareas de Angel
(portada con "Ver demo (jurado)" e Inventario), probar el bot con el token real y grabar el video.
