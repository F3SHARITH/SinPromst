# VendeMás · el copiloto que le dice a tu tienda qué hacer HOY para vender más

> Proyecto del equipo **SinPromst** para el **Hackathon AWS desde Cero** (Código Facilito × AWS)
> · Reto 2: **Inteligencia de Datos**

| | |
|---|---|
| 🌐 **Demo en línea** | _Se agrega cuando Amplify Hosting publique la rama `main`_ |
| 🎬 **Video** | _Se agrega al grabarlo (máximo 5 minutos)_ |
| 🧪 **Datos** | **Todos son de prueba**: ningún nombre, cliente ni chat es real |

---

## 1. El problema

Las tiendas de barrio venden en el local **y por WhatsApp**, y producen datos todos los días:
cada venta en la caja, cada cliente que fía, cada chat con un pedido. Pero esos datos quedan
**regados** entre la caja, el cuaderno y el celular, y nadie tiene tiempo de analizarlos.

El resultado: clientes fieles que dejan de venir sin que nadie lo note, productos que se agotan
justo el día que más se venden, plata quieta en productos que no rotan y chats que terminan
sin venta por responder tarde.

> Solo **2 de cada 10 pymes** en Colombia usan sus datos para tomar decisiones
> ([La Nota Económica](https://lanotaeconomica.com.co/movidas-empresarial/solo-2-de-cada-10-pymes-en-colombia-utiliza-datos-para-tomar-decisiones-estrategicas/)).

## 2. La solución

VendeMás une **tres fuentes de datos** (ventas e inventario, clientes y chats de WhatsApp) para
responder **una sola pregunta de negocio**:

### **"¿Qué hago HOY para vender más y dejar de perder plata?"**

| Pantalla | Qué hace |
|---|---|
| 📋 **Tus 5 acciones de hoy** | Cinco tarjetas con la **plata en juego** y un **mensaje de WhatsApp escrito por la IA**, listo para copiar |
| 🧬 **El ADN de tus ventas** | Lo que revelan los chats: responder rápido vende 3 veces más, el domicilio es la objeción n.º 1… |
| 💬 **Analiza un chat** | Pegas un chat y la IA explica por qué se perdió la venta y cómo responder |

**Las 5 acciones que encuentra** (cada una sale de una consulta SQL sobre los datos):

| | Acción | Ejemplo en los datos de prueba |
|---|---|---|
| 📦 | Producto que se va a agotar | La gaseosa se vende el **doble los sábados** y quedan 12 |
| 🔴 | Plata quieta | Aceite de 3 L: **35 días sin venderse**, $90.000 quietos |
| 🔁 | Clientes que dejaron de venir | **10 clientes** que venían cada 15 días |
| ➕ | Venta cruzada | **8 clientes** llevan pan pero nunca queso |
| 🎁 | Mejores clientes | Los **10 que más compran** no han probado el yogur nuevo |

## 3. Arquitectura

![Arquitectura de VendeMás](docs/arquitectura.png)

```
Navegador (React) ──► Amplify Hosting (URL pública)
        │
        ▼
API Gateway (HTTP API, con límite de peticiones)
        │
        ├── GET  /acciones ─────────► Lambda acciones-de-hoy ──► Athena ──► S3 (datos)
        │                                     │            └──► Bedrock (redacta los mensajes)
        │                                     └──► DynamoDB (acciones ya hechas)
        ├── GET  /adn ──────────────► Lambda adn ──► Athena ──► S3 (chats)
        ├── POST /analizar-chat ────► Lambda analizar-chat ──► Bedrock (analiza el chat)
        └── POST /acciones/{id}/hecha ► Lambda marcar-hecha ──► DynamoDB

CloudWatch (logs + alarmas) ──► SNS ──► correo del equipo
```

**Todo el backend está escrito como código** en [`amplify/backend.ts`](amplify/backend.ts)
(AWS Amplify Gen 2): al unir cambios a `main`, Amplify crea o actualiza cada recurso y publica la página.

### Servicios de AWS y por qué los usamos

| Servicio | Para qué | Por qué este y no otro |
|---|---|---|
| **AWS Amplify (Gen 2)** | Publica la app y despliega el backend desde GitHub | Infraestructura como código y publicación automática |
| **Amazon S3** | Guarda los archivos de datos (privado) | Barato y es la base de Athena |
| **Amazon Athena + AWS Glue** | Consultas SQL directo sobre los archivos de S3 | Sin servidores de base de datos; se paga por consulta |
| **AWS Lambda** | La lógica de cada ruta de la API | Serverless: solo cobra cuando se usa |
| **Amazon API Gateway** | La puerta de entrada HTTPS de la app | Límite de peticiones y CORS sin código extra |
| **Amazon Bedrock** | La IA que redacta mensajes y analiza chats | Modelos administrados, pago por uso |
| **Amazon DynamoDB** | Guarda las acciones que la tienda marcó como hechas | Persistencia simple, pago por petición |
| **Amazon CloudWatch** | Logs ordenados y alarmas de errores | Enterarnos de un fallo antes que el usuario |
| **Amazon SNS** | Envía el correo cuando suena una alarma | Integración directa con CloudWatch |

## 4. Seguridad y costos

**Seguridad**
- **Permisos mínimos**: cada Lambda solo puede hacer lo suyo (por ejemplo, `marcar-hecha` solo escribe en DynamoDB y `acciones-de-hoy` solo lee).
- **La IA no escribe consultas SQL**: las 5 consultas son fijas; la IA solo redacta textos. Así nadie puede engañarla para leer o borrar datos.
- **Bedrock limitado a 2 modelos** concretos en el permiso de IAM.
- **Bucket S3 privado**, cifrado y solo por HTTPS.
- **Sin llaves en el código**: las Lambdas usan su rol de IAM; el correo de alertas se pasa como variable de entorno.
- **Límite de peticiones** en la API (10 por segundo) para que nadie abuse de la demo ni de la IA.
- **Logs sin datos sensibles**: nunca se registran nombres ni textos de chats.

**Costos** (plan Gratis de AWS)
- Lambda, API Gateway, DynamoDB, alarmas y SNS entran en la capa gratuita con este uso.
- Athena cobra por datos leídos: los archivos pesan menos de 1 MB y cada consulta tiene un tope de 100 MB.
- Presupuesto de AWS de **USD 5 al mes** con alertas al 85 % y al 100 %.

## 5. Datos de prueba

Simulan 90 días de la "Tienda Doña Carmen" (13 sep – 11 dic 2026): 30 productos, 150 clientes,
~6.400 líneas de venta y 200 chats. Se generan con un script de semilla fija y tienen
**6 patrones sembrados** que la app debe descubrir. Detalle en [`datos/README.md`](datos/README.md).

```bash
uv run datos/generar_datos.py       # crea los archivos
uv run datos/comprobar_patrones.py  # comprueba los 6 patrones con números
```

## 6. Estructura del repositorio

```
SinPromst/
├── amplify/            # Backend como código (Amplify Gen 2)
│   ├── backend.ts      #   S3, Athena, API, permisos, DynamoDB y alarmas
│   └── functions/      #   Una carpeta por Lambda (resource.ts = configuración, handler.ts = código)
├── amplify.yml         # Cómo Amplify Hosting construye y publica todo
├── frontend/           # App React (Vite)
├── backend/            # Taller de Harold: consultas SQL y lógica antes de integrarla
├── datos/              # Datos de prueba y sus scripts
└── docs/
    ├── contrato.md     # Formato exacto de cada ruta de la API
    ├── ejemplos/       # JSON de ejemplo
    ├── guias/          # Guías del equipo
    └── capturas/       # Capturas de la app
```

## 7. Cómo ejecutarlo

**Requisitos:** Node.js 20+, AWS CLI v2 con `aws login` (región `us-east-2`).

```bash
# 1. Instalar las librerías del backend
npm install

# 2. Desplegar una copia de prueba del backend en tu cuenta de AWS
#    (CORREO_ALERTAS es opcional: recibe los correos de las alarmas)
CORREO_ALERTAS=tu-correo@ejemplo.com npx ampx sandbox --once

# 3. Correr la app apuntando a esa API
cd frontend
npm install
VITE_API_URL=<api_url de amplify_outputs.json> npm run dev
```

Para publicar: conectar el repositorio en **Amplify Hosting** (rama `main`). El archivo
[`amplify.yml`](amplify.yml) despliega el backend y construye `frontend/`.

## 8. Equipo SinPromst

| Integrante | Rol |
|---|---|
| Sharith ([@F3SHARITH](https://github.com/F3SHARITH)) | AWS, datos, integración y entrega |
| Harold ([@F4Harold](https://github.com/F4Harold)) | Backend: consultas SQL, Lambdas y Bedrock |
| Kevin ([@KevinHernandez18](https://github.com/KevinHernandez18)) | Frontend: la app React |

**Cómo trabajamos:** cada tarea es un [issue](https://github.com/F3SHARITH/SinPromst/issues); cada
persona trabaja en su rama (`sharith`, `harold`, `kevin`) y los cambios entran a `main` por Pull Request.
