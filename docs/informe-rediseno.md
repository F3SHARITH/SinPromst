# Informe del rediseño de VendeMás (12 y 13 de diciembre de 2026)

> Después de este informe se hizo una revisión completa: ver `docs/revision-final.md` y `docs/informe-final.html`.
> Todo quedó en la rama **`sharith`**, en commits locales. **No se subió nada a GitHub**:
> Sharith revisa y sube (los comandos están al final).

## 1. Resumen en una tabla

| Etapa | Qué se hizo | Commit |
|---|---|---|
| 0. Plan | Prompt (`docs/prompt-rediseno.md`) y plan (`docs/plan-rediseno.md`) | `5754dc2` |
| 1. Base | Login con **Cognito**, roles administrador/colaborador, API protegida, menú por rol, cuentas demo | `ec91d10` |
| 2. Inicio público | Página animada con el dato en vivo, **caché diaria** de acciones y formulario "Quiero VendeMás" | `b9b1538` |
| 3. Pantallas de Kevin | Acciones, ADN y Analiza un chat rediseñados (tabla, filtros, check animado, avisos) | `fd4d0e6` |
| 4. Asistente | **Asistente de WhatsApp** con IA, controles anti-invento, simulador, configuración, guía y webhook | `75791f3` |
| 5–7. Módulos | Tablero de inicio, **Subir ventas**, Clientes y Mi negocio | `db037f4` |
| 8. Cierre | Contrato, README, limpieza de la demo, accesibilidad, este informe | (este commit) |

## 2. Cómo se comprobó que funciona

| Prueba | Resultado |
|---|---|
| `npm run probar`: 48 pruebas de la API contra AWS (login, roles, 401/403, caché, asistente con IA real, intento de engaño, subir ventas, webhook) | **48 de 48** ✅ |
| Subir 1 venta real y contarla en Athena (6.374 → 6.375) y luego borrar el archivo de prueba | ✅ |
| Recorrido en el navegador con los dos roles, en computador y celular (375 px), sin nada que se salga de la pantalla | ✅ |
| Lighthouse del inicio público (escritorio) | **Rendimiento 96 · Accesibilidad 100 · Buenas prácticas 96** |
| Peso de la app | **106 KB** comprimida (el lector de Excel, 160 KB, solo se descarga al subir un `.xlsx`) |
| `npx tsc --noEmit -p amplify` y `npm run build` | Sin errores ✅ |

## 3. Qué hay de nuevo en AWS y cuánto cuesta

| Servicio | Para qué | Costo con este uso |
|---|---|---|
| **Amazon Cognito** | Login, 2 grupos (roles), sin registro público | Gratis (hasta 10.000 usuarios al mes) |
| **API Gateway: autorizador** | Revisa el token antes de despertar una Lambda (sin token = 401 gratis) | Incluido |
| **SSM Parameter Store** | Claves de las cuentas demo, cifradas | Gratis (parámetros estándar) |
| **DynamoDB: 4 tablas nuevas** | Caché del día, datos del negocio, historial del asistente (TTL 7 días), solicitudes (TTL 60 días) | Centavos (pago por uso) |
| **7 Lambdas nuevas** | demo-entrar, demo-resumen, equipo, solicitudes, asistente, subir-ventas, reportes | Capa gratuita |
| **CloudWatch** | 12 alarmas (una por Lambda + errores 5xx de la API) | Capa gratuita (10 alarmas) + ~USD 0,10/mes cada alarma extra |

La **caché diaria** es el mayor ahorro: Athena y Bedrock corren una vez al día y no en cada visita.

## 4. Decisiones y por qué

- **Login sin la librería `aws-amplify`** en el frontend: el formulario habla directo con Cognito. La app pesa menos y el código se explica mejor.
- **"Probar como…" sin contraseñas en el navegador**: una Lambda lee la clave cifrada de SSM e inicia sesión del lado del servidor.
- **El asistente no confía ciegamente en la IA**: el servidor revisa cada respuesta. Si no es una pregunta básica, o trae una cifra que no está en los datos del negocio, la pasa a una persona. El mensaje del cliente se trata como información, nunca como órdenes.
- **Subir ventas**: el Excel se lee en el navegador (como en FinanceUp). La Lambda revisa cada fila y **solo puede crear** archivos `subida-*`; no puede leer ni borrar los datos originales. La cuenta demo tiene un tope de 500 filas.
- **"Solicitar acceso" en vez de registro**: un registro real necesitaría separar los datos de cada negocio (multi-negocio), y eso no alcanzaba para el lunes. Así nadie de afuera puede dañar la demo.
- **Animaciones solo con CSS** (sin librerías) y respetando "reducir movimiento" del sistema.

## 5. Lo que hay que decir con honestidad

- **WhatsApp real**: el webhook está programado y protegido con la firma de Meta, pero **no se probó con una cuenta real** (Meta tarda días en aprobar un número). En el video se muestra el **simulador**.
- **Varias sedes**: la app está lista para mostrarlas, pero los datos de demo son de **una sola sede**.
- **Datos de demo**: todo es de prueba (Tienda Doña Carmen, 90 días, 6.374 ventas).
- Las **estadísticas del asistente** (por ejemplo "69 %") salen de mensajes reales hechos en el simulador y en las pruebas; se borran solas a los 7 días.

## 6. Antes de grabar el video

```powershell
cd C:\Users\User\Documents\SinPromst
$env:AWS_REGION = "us-east-2"
npm run limpiar-demo     # borra las acciones marcadas y las solicitudes de prueba
```
No corras `npm run probar` después de limpiar: las pruebas vuelven a marcar acciones como hechas.

## 7. Pendientes

| Pendiente | Quién |
|---|---|
| Subir la rama y abrir el Pull Request a `main` | Sharith |
| Publicar la demo con Amplify Hosting (`docs/amplify-hosting.md`): borrar la sandbox, conectar, agregar la regla de rutas (rewrite) y correr `npm run usuarios-demo` en ese ambiente | Sharith |
| Cambiar `allowOrigins: ["*"]` por la URL de Amplify en `backend.ts` | Después de publicar |
| Decidir si se borran 3 archivos viejos de Kevin que ya no se usan: `frontend/src/estilos.css`, `components/Cargando.jsx` y `components/MensajeError.jsx` | Sharith / Kevin |
| Grabar el video (máx. 5 min) y llenar el formulario | Equipo |

## 8. Comandos para subir (cuando Sharith haya revisado)

```powershell
cd C:\Users\User\Documents\SinPromst
git status
git log --oneline -10
git push origin sharith
```
Después: en GitHub, Pull Request de `sharith` → `main`, revisar y unir.
