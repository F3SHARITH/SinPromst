# VendeMás · el copiloto que le dice a tu tienda qué hacer HOY para vender más

> Proyecto del equipo **SinPromst** para el **Hackathon AWS desde Cero** (Código Facilito × AWS)
> · Reto 2: **Inteligencia de Datos**

| | |
|---|---|
| 🌐 **Demo en línea** | **https://main.d2i5vkwjn22ek7.amplifyapp.com** · en "Entrar" abre **Ver demo (jurado)**: un botón por rol, sin escribir contraseña (ver [Cuentas del jurado](#cuentas-del-jurado)) |
| 🎬 **Video** | _Se agrega al grabarlo (máximo 5 minutos)_ |
| 🧪 **Datos** | **Cada negocio, sus datos**: un negocio nuevo entra vacío y carga los suyos (Excel o Caja). La tienda de demo es de prueba y está marcada "Demo" |

---


## Cuentas del jurado

Cada rol tiene **su propio correo y su contraseña** (cuentas de Cognito). En la página de **Entrar → Ver demo (jurado)** hay un botón por rol que entra sin escribir nada: la contraseña está cifrada en AWS SSM y la usa la Lambda `demo-entrar`, nunca llega al navegador. Las contraseñas para escribirlas a mano van en el formulario de entrega (no en este repositorio, que es público).

| Rol | Correo | Qué ve |
|---|---|---|
| **Dueño del negocio** | `demo-admin@vendemas.example` | Tienda Doña Carmen (demo): Inicio, Caja, Acciones, Asistente, Clientes, ADN, Productos, Cargar datos, Conectar mi caja, Mi negocio, Equipo y PQR |
| **Empleado** | `demo-colaborador@vendemas.example` | Caja, Inventario, Clientes (sin montos), Acciones, Asistente y PQR |
| **Admin VendeMás** | `demo-vendemas@vendemas.example` | Consola de la plataforma: **Panel de control** (negocios, alarmas de CloudWatch y gasto de AWS Budgets), **Solicitudes**, **Negocios** (suspender/reactivar) y **PQR** |

**Datos de ejemplo del Admin:** negocios, solicitudes y PQR inventados, marcados "(demo)", que `npm run limpiar-demo` deja como nuevos. La cuenta Admin del jurado es un Admin real (grupo `plataforma`), pero como su acceso es público **la API solo le deja cambiar datos de ejemplo** y le oculta los datos de contacto de los negocios y PQR reales (403 si intenta tocarlos). El Admin del equipo conserva el control total.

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

Sirve para cualquier negocio: **de la tienda de barrio a la cadena con varias sedes**. Cada negocio ve **solo sus datos**
y hay tres roles: **Admin VendeMás** (aprueba negocios y atiende las PQR), **Dueño del negocio** (todo lo suyo, también lo privado)
y **Empleado** (vende, atiende y revisa inventario, sin cifras privadas).
Pruébalo sin registrarte con los botones "Probar como…" del inicio, o crea un negocio real vacío ([guía](docs/guia-datos-reales.md)).

| Módulo | Qué hace |
|---|---|
| 🏠 **Inicio** | Tablero del día: plata en juego, avance de acciones hechas, el asistente y las ventas de 30 días |
| 📋 **Tus 5 acciones de hoy** | Cinco tarjetas con la **plata en juego** y un **mensaje de WhatsApp escrito por la IA**, listo para copiar |
| 💬 **Asistente de WhatsApp** | Responde **al instante** las preguntas básicas (precio, si hay, horario, domicilio, pagos) con los datos reales del negocio; lo demás lo **pasa a una persona** con un borrador |
| 🧬 **El ADN de tus ventas** | Calculado **en vivo con Athena** sobre los chats: responder rápido vende 3 veces más, el domicilio es la objeción n.º 1… y **Analiza un chat** con IA |
| 👥 **Clientes** | Quién dejó de venir y los mejores clientes, con botón para escribirles por WhatsApp |
| 💵 **Caja con turnos** | Abrir con la base, vender con medio de pago (efectivo, Nequi, Daviplata, tarjeta, transferencia), registrar entradas y salidas y **cerrar con arqueo** (¿cuadró, sobró o faltó?). El precio lo pone el servidor y el **inventario se descuenta solo** |
| 🔌 **Conectar mi caja** (dueño) | Para quien ya usa otra caja: subir su archivo exportado, o **conexión automática con llave API** (en AWS solo se guarda su huella SHA-256) |
| 📦 **Productos** (admin) | Inventario con búsqueda, existencias bajas resaltadas y edición de precio y unidades |
| 📤 **Cargar datos** (dueño) | Productos **y servicios** (plantilla avanzada de 19 columnas con hoja de instrucciones), clientes y ventas desde **Excel o CSV**: revisa cada fila y guarda solo las válidas |
| 🏪 **Mi negocio · Equipo** (admin) | Datos del negocio (los usa el asistente), **invitar y retirar colaboradores** y **Borrar mis datos** |
| 🏢 **Negocios** (Admin VendeMás) | Resumen del día y aprobación de negocios nuevos: crea el negocio vacío y a su dueño en Cognito |
| 🆘 **Ayuda y PQR** | Peticiones, quejas y reclamos con **radicado** y plazo de 15 días hábiles (Ley 1755 de 2015), captura opcional; los visitantes también pueden enviar y consultar en `/pqr`. El Admin las recibe por correo y con un aviso en su menú |
| ⚖️ **Términos y privacidad** | Aceptación obligatoria (Ley 1581 de 2012), versión y fecha guardadas, derecho a borrar los datos |

**Las 5 acciones que encuentra** (cada una sale de una consulta SQL sobre los datos):

| | Acción | Ejemplo en los datos de prueba |
|---|---|---|
| 📦 | Producto que se va a agotar | La gaseosa se vende el **doble los sábados** y quedan 12 |
| 🔴 | Plata quieta | Aceite de 3 L: **35 días sin venderse**, $90.000 quietos |
| 🔁 | Clientes que dejaron de venir | **10 clientes** que venían cada 15 días |
| ➕ | Venta cruzada | La consulta encuentra **sola** la pareja de productos que más se compra junta y a quién ofrecerle el segundo (sin productos escritos a mano) |
| 🎁 | Mejores clientes | Los **10 que más compran** no han probado el yogur nuevo |

## 3. Arquitectura

![Arquitectura de VendeMás](docs/arquitectura.png)

```
Navegador (React + Vite) ──► Amplify Hosting (URL pública)
        │  login ──► Amazon Cognito (grupos: plataforma / administradores / colaboradores)
        ▼
API Gateway (HTTP API · autorizador de Cognito · límite de peticiones)
        │   cada Lambda averigua el NEGOCIO del usuario en DynamoDB (TablaMiembros)
        │   y Athena solo ve las tablas *_n de ese negocio (partición "negocio")
        │
        ├── GET  /acciones ─────────► Lambda acciones-de-hoy ──► caché del día (DynamoDB)
        │                                     │  (1 vez al día) ─► Athena ──► S3 (ventas)
        │                                     │                └► Bedrock (redacta los mensajes)
        │                                     └──► DynamoDB (acciones ya hechas)
        ├── POST /asistente/responder ► Lambda asistente ──► Bedrock + productos (Athena) + negocio (DynamoDB)
        │                                     └── controles fijos: nada de precios inventados
        ├── POST /subir-ventas ──────► Lambda subir-ventas ──► S3 vendemas-n/<tabla>/negocio=<id>/ (Cargar datos)
        ├── /productos, /caja/* ─────► Lambda caja ──► S3 del negocio (venta + inventario) + DynamoDB (turnos de caja)
        ├── /integracion/* ──────────► Lambda integracion ──► llave API (huella en DynamoDB) ──► S3 del negocio
        ├── /pqr/* ──────────────────► Lambda pqr ──► DynamoDB (radicados) + S3 privado (capturas) + SNS (aviso)
        ├── /yo, /terminos, /negocio/estado, /negocio/datos ► Lambda cuenta (términos, guía, borrar mis datos)
        ├── /equipo, /solicitudes/*/aprobar ► Lambdas equipo y solicitudes ──► Cognito (crear y retirar usuarios)
        ├── GET  /clientes, /reportes ► Lambda reportes ──► Athena (consultas de Harold) + caché
        ├── GET  /adn · POST /analizar-chat ► Lambdas de Harold ──► Athena / Rekognition (capturas) / Bedrock
        └── POST /demo/entrar ───────► Lambda demo-entrar ──► SSM (clave cifrada) ──► Cognito

Telegram ──► /webhook/telegram/{negocio} (clave secreta por negocio) ──► Lambda asistente ──► pedidos (DynamoDB)
WhatsApp Business (Meta) ──► /webhook/whatsapp ──► Lambda asistente   (listo, sin probar con cuenta real)
EventBridge (5:00 a. m.) ──► prepara acciones, ADN y reportes del día de CADA negocio activo
CloudWatch (logs + 18 alarmas: errores de las 15 Lambdas, 5xx y uso alto de la IA + tablero "VendeMas") ──► SNS ──► correo
AWS Budgets (USD 5 al mes, aviso al 85 % y al 100 % pronosticado) ──► correo del equipo
```

**Todo el backend está escrito como código** en [`amplify/backend.ts`](amplify/backend.ts)
(AWS Amplify Gen 2): al unir cambios a `main`, Amplify crea o actualiza cada recurso y publica la página.

### Servicios de AWS y por qué los usamos

| Servicio | Para qué | Por qué este y no otro |
|---|---|---|
| **AWS Amplify (Gen 2)** | Publica la app y despliega el backend desde GitHub | Infraestructura como código y publicación automática |
| **Amazon S3** | Guarda los archivos de datos (privado) | Barato y es la base de Athena |
| **Amazon Athena + AWS Glue** | Consultas SQL directo sobre los archivos de S3, con tablas **separadas por negocio** (proyección de particiones "inyectada") | Sin servidores de base de datos; se paga por consulta; Athena rechaza consultas sin negocio |
| **AWS Lambda** | La lógica de cada ruta de la API | Serverless: solo cobra cuando se usa |
| **Amazon API Gateway** | La puerta de entrada HTTPS de la app | Límite de peticiones y CORS sin código extra |
| **Amazon Bedrock** | La IA que redacta mensajes, responde a clientes y analiza chats | Modelos administrados, pago por uso |
| **Amazon Rekognition** | Lee el texto de las capturas de chat que se suben para analizar (DetectText) | Visión administrada, vista en la clase 7: sin entrenar modelos ni guardar las imágenes. (Textract está bloqueado en la cuenta del hackathon) |
| **Amazon Cognito** | Login, 3 roles (plataforma, administrador, colaborador), invitaciones con clave temporal | Usuarios administrados; gratis hasta 10.000 al mes |
| **Amazon DynamoDB** | 10 tablas: miembros y negocios, acciones hechas, caché del día, datos del negocio, historial del asistente, solicitudes, **turnos de caja**, **PQR** y pedidos de Telegram | Pago por petición; el TTL borra solo lo viejo; recuperación a 35 días en caja y PQR |
| **AWS Systems Manager (SSM)** | Guarda cifradas las claves de las cuentas demo y el token del bot de Telegram de cada negocio | Nunca hay secretos en el código ni en el navegador |
| **Amazon EventBridge** | Cada madrugada prepara las acciones, el ADN y los reportes del día | El primer visitante no espera los ~10 s de Athena + IA |
| **Amazon CloudWatch** | Logs ordenados, 18 alarmas y el tablero "VendeMas" (uso, errores y latencia) | Enterarnos de un fallo antes que el usuario y verlo todo en una pantalla |
| **AWS Budgets** | Presupuesto mensual con aviso por correo | Control de costos definido como código |
| **Amazon SNS** | Envía el correo cuando suena una alarma y cuando llega una solicitud de un negocio nuevo | Integración directa con CloudWatch y Lambda, sin servidor de correo propio |

## 4. Seguridad y costos

**Seguridad**
- **Permisos mínimos**: cada Lambda solo puede hacer lo suyo (por ejemplo, `marcar-hecha` solo escribe en DynamoDB y `acciones-de-hoy` solo lee).
- **La IA no escribe consultas SQL**: las 5 consultas son fijas; la IA solo redacta textos. Así nadie puede engañarla para leer o borrar datos.
- **Bedrock limitado a 2 modelos** concretos en el permiso de IAM.
- **Login con roles (Cognito)**: sin token la API responde 401 sin despertar ninguna Lambda; el colaborador recibe 403 en lo que es de administrador. Sin registro público.
- **El asistente no inventa**: solo responde solo lo básico y, si su respuesta trae una cifra que no está en los datos del negocio, la pasa a una persona. El mensaje del cliente se trata como información, nunca como órdenes.
- **Cada negocio, sus datos**: el negocio de cada usuario lo decide el servidor (TablaMiembros), nunca el navegador. Las tablas de Athena exigen `negocio = '...'` en cada consulta y el id se valida antes de usarlo (sin inyección de SQL). Probado de punta a punta con `npm run probar-real`.
- **Cargar datos revisa cada fila** (fecha y día de la semana, total = cantidad × precio, que el producto exista en el negocio…) y las Lambdas de carga y Caja pueden leer y escribir, pero **no borrar**. Solo "Borrar mis datos" (con doble confirmación) puede borrar, y solo la carpeta del negocio.
- **La Caja pone el precio desde el servidor** y no deja vender más de lo que hay.
- **Términos y política de datos** (Ley 1581 de 2012): aceptación obligatoria con versión y fecha, **exigida también por la API** (un negocio real no puede guardar datos sin aceptarlos); derecho a borrar los datos.
- **CORS cerrado**: el navegador solo puede llamar a la API desde la página pública y desde el computador de desarrollo.
- **Llave API de "Conectar mi caja"**: se muestra una vez y en AWS solo queda su huella SHA-256; se puede cambiar o desconectar.
- **PQR**: las capturas van a una carpeta privada de S3 (se revisan sus bytes: solo PNG, JPG o WEBP) y el Admin las ve con un enlace de 15 minutos; la consulta pública pide radicado **y** correo y no pone el correo en la URL.
- **El webhook de WhatsApp exige la firma de Meta**; sin ella responde 401.
- **Modo demo**: las cuentas de "Probar como…" pueden usar todo, pero no cambian los datos que ven los demás visitantes (los datos del negocio no se guardan y las ventas subidas van a una carpeta aparte).
- **Límites por ruta** en lo que usa la IA (2 peticiones por segundo) y **alarmas de uso alto**: un abuso no se convierte en una factura sorpresa.
- **Bucket S3 privado**, cifrado y solo por HTTPS.
- **Sin llaves en el código**: las Lambdas usan su rol de IAM; el correo de alertas se pasa como variable de entorno.
- **Límite de peticiones** en la API (10 por segundo) para que nadie abuse de la demo ni de la IA.
- **Logs sin datos sensibles**: nunca se registran nombres ni textos de chats.

**Costos** (plan Gratis de AWS)
- Lambda, API Gateway, DynamoDB, Cognito, alarmas y SNS entran en la capa gratuita con este uso.
- **Caché diaria**: las acciones, los clientes y los reportes se calculan una vez al día (Athena + IA) y no en cada visita: la app responde en menos de 3 s.
- Athena cobra por datos leídos: los archivos pesan menos de 1 MB y cada consulta tiene un tope de 100 MB.
- Presupuesto de AWS de **USD 5 al mes** con alertas al 85 % y al 100 % (definido como código en `amplify/backend.ts`).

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
│   ├── backend.ts      #   Cognito, Athena, API, permisos, DynamoDB y alarmas
│   ├── auth/           #   Login con Cognito y los 2 roles
│   └── functions/      #   Una carpeta por Lambda (resource.ts = configuración, handler = código)
├── amplify.yml         # Cómo Amplify Hosting construye y publica todo
├── frontend/           # App React (Vite): inicio público, login y los módulos
├── backend/            # Harold: consultas SQL (sql/) y lógica de acciones, Athena y Bedrock (funciones/)
├── scripts/            # Pruebas de la API, cuentas demo, limpiar la demo y empaquetar las consultas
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

# 3. Crear las 3 cuentas demo, una por rol (claves al azar, cifradas en SSM y copiadas
#    en ACCESOS-JURADO.local.md, que está en .gitignore y NO se sube)
#    y copiar la tienda de demo a su carpeta por negocio
npm run usuarios-demo
npm run migrar-demo
#    (opcional) un negocio real vacío con sus usuarios: ver docs/guia-datos-reales.md
#    npm run negocio-prueba -- --nombre "Mi Tienda" --admin correo --colaborador correo --plataforma correo

# 4. Probar: unitarias (10), API con la demo (80) y un negocio REAL de punta a punta (37)
npm run unitarias
npm run probar
npm run probar-real   # crea un negocio temporal, lo prueba todo y lo borra al final
npm run limpiar-demo   # deja la demo como nueva y siembra los datos de ejemplo del Admin

# 5. Correr la app: crea frontend/.env.local con VITE_API_URL, VITE_COGNITO_CLIENT_ID
#    y VITE_COGNITO_REGION (salen de amplify_outputs.json)
cd frontend
npm install
npm run dev
```

Para publicar: conectar el repositorio en **Amplify Hosting** (rama `main`). El archivo
[`amplify.yml`](amplify.yml) despliega el backend y construye `frontend/`.

## 8. Equipo SinPromst

| Integrante | Rol |
|---|---|
| Sharith ([@F3SHARITH](https://github.com/F3SHARITH)) | AWS, datos, integración y entrega |
| Harold ([@F4Harold](https://github.com/F4Harold)) | Backend: consultas SQL, Lambdas y Bedrock |
| Kevin ([@KevinHernandez18](https://github.com/KevinHernandez18)) | Frontend: la app React (primera versión de las pantallas) |

**Cómo trabajamos:** cada tarea es un [issue](https://github.com/F3SHARITH/SinPromst/issues); cada
persona trabaja en su rama (`sharith`, `harold`, `kevin`) y los cambios entran a `main` por Pull Request.
