# SinPromst · VendeMás

> 🚧 Proyecto en construcción para el **Hackathon AWS desde Cero** (Código Facilito × AWS), Reto 2: **Inteligencia de Datos**.
> El README completo se escribe en la tarea **T9**.

**VendeMás** es un copiloto para tiendas de barrio que venden en el local y por WhatsApp.
Une sus ventas, sus clientes y sus chats para responder una sola pregunta:
**"¿Qué hago HOY para vender más y dejar de perder plata?"**

## Equipo
| Integrante | Rol |
|---|---|
| Sharith ([@F3SHARITH](https://github.com/F3SHARITH)) | AWS, datos, integración y entrega |
| Harold ([@F4Harold](https://github.com/F4Harold)) | Backend: consultas SQL, Lambdas y Bedrock |
| Kevin ([@KevinHernandez18](https://github.com/KevinHernandez18)) | Frontend: la app React |

## Estructura del repositorio
```
SinPromst/
├── frontend/          # App React (Kevin)
├── backend/
│   ├── sql/           # Las 5 consultas de Athena (Harold)
│   └── funciones/     # Las Lambdas (Harold)
├── datos/             # Datos de prueba simulados (Sharith)
└── docs/
    ├── contrato.md    # 👈 El acuerdo de datos entre frontend y backend. LEER PRIMERO
    ├── ejemplos/      # JSON de ejemplo para trabajar sin esperar al backend
    └── capturas/      # Capturas para el README y el video
```

## Cómo trabajamos
1. Cada tarea es un **issue** en la pestaña [Issues](https://github.com/F3SHARITH/SinPromst/issues), con su responsable y su "✅ Lista cuando".
2. Cada persona trabaja en **su rama** (`sharith`, `harold`, `kevin`) y los cambios entran a `main` por **Pull Request**.
3. Cambios **pequeños y seguido**: es más fácil revisar y volver atrás.
4. **Nunca** se suben `.env`, llaves, contraseñas ni datos personales reales.

## Servicios de AWS
Amplify · Amazon S3 · Amazon Athena · AWS Lambda · Amazon Bedrock · Amazon DynamoDB · Amazon CloudWatch · Amazon SNS

*Todos los datos del proyecto son de prueba: ningún nombre ni teléfono es real.*
