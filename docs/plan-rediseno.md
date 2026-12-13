# Plan del rediseño de VendeMás · Etapa 0

> Sale de `docs/prompt-rediseno.md`. Aquí están los archivos que se tocan, los textos del inicio y las
> decisiones técnicas. Nada de esto está construido todavía.

## 1. Archivos por etapa

| Etapa | Se crea | Se cambia |
|---|---|---|
| **1. Base** | `amplify/auth/resource.ts` (Cognito y grupos) · `amplify/functions/demo-entrar/` · `amplify/functions/compartido/roles.ts` · `frontend/src/estilos/tokens.css` · `frontend/src/sesion/` (login y token) · `frontend/src/diseno/` (layout, menú, barra inferior) · `scripts/crear-usuarios-demo.mjs` | `amplify/backend.ts` (auth, autorizador, CORS, variables `BEDROCK_*`) · `frontend/src/App.jsx` (rutas) · `frontend/src/api.js` (envía el token) · `scripts/probar-api.mjs` (inicia sesión antes de probar) |
| **2. Inicio público** | `frontend/src/paginas/publico/` (6 secciones y la escena animada) · `amplify/functions/demo-resumen/` | — |
| **3. Acciones, ADN y Chat** | `frontend/src/componentes/` (tarjeta, skeleton, toast, check animado) | Las 3 pantallas de Kevin, rediseñadas, con su misma lógica de datos · caché diaria de `/acciones` en la envoltura de `acciones-de-hoy` |
| **4. Asistente** | `backend/funciones/asistente/` (lógica + prompt) · `amplify/functions/asistente/` · `frontend/src/paginas/asistente/` (simulador, respuestas automáticas, cómo usarlo) | `backend.ts` (tabla de historial con TTL y rutas) · `docs/contrato.md` |
| **5. Inicio de la app** | `frontend/src/paginas/Inicio.jsx` (contador, anillo, gráfica) | — |
| **6. Subir ventas** | `frontend/src/paginas/SubirVentas.jsx` | `amplify/functions/subir-ventas/handler.ts` (terminarlo) · `backend.ts` (permiso de escritura solo en `vendemas/ventas/`) |
| **7. Clientes, Negocio, Equipo** | 3 Lambdas y 3 pantallas | `docs/contrato.md` · pruebas |
| **8. Cierre** | `docs/informe-rediseno.md` | `README.md` |

## 2. Textos del inicio (escritos antes de diseñar)

**1 · Hero**
- **Título:** Tu copiloto de ventas: qué hacer hoy para vender más, de la tienda de barrio a la cadena.
- **Texto:** VendeMás lee tus ventas, encuentra dónde estás perdiendo plata y te da las 5 acciones del día,
  cada una con su mensaje de WhatsApp ya escrito. En la tienda de demo hay **$476.701** en juego hoy.
- **Botones:** "Probar como administrador" (principal) · "Probar como colaborador" · enlace "Ver cómo funciona".

**2 · Cómo funciona** — *De tus ventas a una acción concreta, en tres pasos*
1. **Conecta tu caja o tu Excel.** Subes el archivo de ventas que ya tienes, sin cambiar tu forma de trabajar.
2. **La IA encuentra la plata escondida.** Cruza ventas, clientes e inventario: lo que se va a agotar, lo que está
   quieto y quién dejó de venir.
3. **Actúa hoy por WhatsApp.** Cada acción trae su mensaje listo: lo copias, lo envías y la marcas como hecha.

**3 · El asistente** — *Un asistente que responde a tus clientes mientras atiendes la caja*
- Precio, si hay, horario, domicilio: las preguntas de siempre se responden al instante con los datos de tu negocio.
  Si el cliente reclama o pregunta algo que el asistente no sabe, te pasa la conversación con un borrador listo.
- Dato: en los chats de la tienda de demo, **responder en menos de 5 minutos vendió 3 veces más**.

**4 · Para quién** (banda oscura) — *Crece contigo, de una caja a muchas sedes*
- **Tienda de barrio:** las 5 acciones del día en el celular y el asistente respondiendo por ti.
- **Minimercado:** tu equipo con roles: el colaborador ejecuta, tú administras y mides.
- **Cadena:** preparado para varias sedes, con tablas, filtros y la plata en juego de cada una.

**5 · Hecho sobre AWS** — *Pagas solo lo que usas*
S3 guarda tus ventas · Athena las consulta con SQL · Lambda corre la lógica · Bedrock escribe los mensajes ·
Cognito protege el acceso por rol · DynamoDB recuerda lo hecho · API Gateway limita el abuso ·
CloudWatch avisa si algo falla · Amplify publica la app.

**6 · Cierre** — *Mira qué harías hoy en la tienda de demo* · botón "Probar la demo".

## 3. Decisiones técnicas propuestas

| # | Decisión | Por qué |
|---|---|---|
| D1 | **Caché diaria de las acciones:** la primera llamada del día calcula las 5 acciones (5 consultas + 5 llamadas a la IA) y las guarda en DynamoDB; el resto del día se leen de ahí. El administrador tiene un botón "Recalcular" | Hoy cada visita tarda unos 10 s y gasta Athena y Bedrock. Con caché: menos de 1 s y una sola ejecución al día. El inicio público lee el resumen de esa caché (`GET /demo/resumen`) |
| D2 | **"Entrar como demo" sin contraseñas en el navegador:** una Lambda `POST /demo/entrar` con `{ "rol": "administrador" }` inicia sesión en Cognito del lado del servidor y devuelve los tokens. La contraseña vive solo en la variable de entorno de esa Lambda (se pasa al desplegar, como `CORREO_ALERTAS`) | Si las contraseñas fueran en el frontend, cualquiera las vería en el código de la página |
| D3 | **Login sin la librería `aws-amplify` en el frontend:** el formulario llama directo a Cognito (`InitiateAuth` con usuario y contraseña) y guarda el token en `sessionStorage` | Ahorra unos 100 KB de JavaScript y es más fácil de explicar |
| D4 | **`react-router`** para las rutas y la View Transitions API para pasar de pantalla | Estándar, liviano, y las URLs se pueden compartir |
| D5 | **Excel con la librería oficial de SheetJS** (su paquete se descarga de `cdn.sheetjs.com`, no del npm viejo, que tiene fallas de seguridad). CSV con código propio | Lee `.xlsx` en el navegador: el archivo nunca llega al servidor |
| D6 | **El colaborador nunca escribe datos de negocio** (subir ventas, negocio, configuración del asistente): lo revisa la Lambda con el grupo del token | Así el público no puede dañar la demo |

## 4. Riesgos

- **Memoria del computador (3,7 GB):** cada despliegue o instalación necesita Chrome cerrado.
- **Las sandboxes chocan:** si Harold o Kevin despliegan la suya en la misma cuenta, los nombres se repiten.
  Solo una persona despliega a la vez.
- **Tiempo:** si el domingo no alcanza, se recorta desde la etapa 7 hacia atrás.
