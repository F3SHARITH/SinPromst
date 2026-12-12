# Informe de trabajo · Tareas de Sharith (12 dic 2026, madrugada)

> Todo quedó **solo en tu computador**. **No subí nada a GitHub**: ni commits, ni push, ni Pull Requests.
> Al final están los comandos para que revises y subas tú.

## 1. Resumen rápido

| Tarea | Estado | Dónde |
|---|---|---|
| **T3** · S3 + tablas de Athena | ✅ Desplegado y probado (sección 3) | `amplify/backend.ts` (bloque 1. DATOS) |
| **T4** · Amplify Hosting | 📝 Guía lista: la conexión con GitHub la haces tú | `docs/amplify-hosting.md` |
| **T5** · DynamoDB + ruta "marcar como hecha" | ✅ Desplegado y probado (sección 3) | `amplify/backend.ts` + `amplify/functions/marcar-hecha/` |
| **T6** · Unir el trabajo de Harold y Kevin | ⏳ Esperando: aún no han subido ramas a GitHub | — |
| **T7** · Alarmas + correo SNS | ✅ Desplegado y probado (sección 3) | `amplify/backend.ts` (bloque 4. ALARMAS) |
| **T8** · Diagrama de arquitectura | ✅ Listo | `docs/arquitectura.png` (fuente: `docs/arquitectura.svg`) |
| **T9** · README completo | ✅ Listo (faltan la URL de la demo y el enlace del video) | `README.md` |
| **T10** · Guion del video | ✅ Listo (4:30, con tiempos y texto para leer) | `docs/guion-video.md` |
| **T11** · Prueba final y formulario | ⏳ Es para el lunes | — |

## 2. Qué se hizo y por qué

### Backend como código con Amplify Gen 2
- `amplify/backend.ts` describe **todo** el backend. Está dividido en 5 bloques comentados:
  1. **DATOS**: bucket S3 privado que **sube solo** los archivos de `datos/`, base `vendemas` con 4 tablas en Athena/Glue, grupo de Athena con **tope de 100 MB por consulta** y tabla DynamoDB.
  2. **PERMISOS**: cada Lambda solo puede hacer lo suyo (mínimo privilegio).
  3. **API**: API Gateway (HTTP API) con las 4 rutas del contrato y **límite de 10 peticiones por segundo**.
  4. **ALARMAS**: 5 alarmas de CloudWatch (una por Lambda + errores 5xx de la API) → SNS → correo.
  5. **SALIDAS**: URL de la API y nombres de los recursos (en `amplify_outputs.json`, que no se sube).
- 4 Lambdas en `amplify/functions/`. Cada una tiene `resource.ts` (configuración) y `handler.ts` (código):
  - `acciones-de-hoy` y `adn`: **versión inicial** con los datos de ejemplo. Harold reemplaza esa parte con sus consultas (H2, H3).
  - `analizar-chat`: ya **valida la entrada** como dice el contrato; Harold agrega la IA (H4).
  - `marcar-hecha`: **completa**, guarda en DynamoDB (T5).
- `amplify.yml`: le dice a Amplify Hosting cómo desplegar el backend y construir la app de Kevin.
- Elegí **Amplify Gen 2** y no Gen 3 por **seguridad**: con Gen 3, Athena, DynamoDB y las alarmas
  exigirían darle a la app permisos muy amplios (modo "full" con `PowerUserAccess`).

### Problemas que encontré y cómo los resolví
| Problema | Causa | Solución |
|---|---|---|
| La instalación de librerías falló varias veces | El computador tiene 3,7 GB de RAM y se quedaba sin memoria | Instalación limpia, con menos descargas a la vez |
| `node_modules` quedó dañado (*Invalid Version*) | Instalaciones que se cortaron a la mitad | Borrar `node_modules` y reinstalar desde cero |
| TypeScript no encontraba `process` | TypeScript 7 ya no carga solos los tipos de Node.js | `"types": ["node"]` en `amplify/tsconfig.json` |
| La cuenta no podía desplegar | Faltaba el **bootstrap de CDK** en us-east-2 | `npx aws-cdk bootstrap` (se hace una sola vez) ✅ |

## 3. Despliegue de prueba (sandbox) y pruebas
**Estado: ✅ desplegado y probado (12 dic, 4:09 p. m.).**

### Qué quedó en AWS (región us-east-2)
| Recurso | Nombre / dato |
|---|---|
| API (API Gateway) | `https://8tv83nrbwc.execute-api.us-east-2.amazonaws.com` (también en `amplify_outputs.json`) |
| 4 Lambdas | `acciones-de-hoy`, `adn`, `analizar-chat`, `marcar-hecha` |
| Grupo de trabajo de Athena | `vendemas` (tope de 100 MB por consulta) |
| Tabla DynamoDB | `...TablaAccionesHechas...` (quedó vacía después de las pruebas) |
| 5 alarmas de CloudWatch + tema SNS | `vendemas-*-errores` → correo de Sharith (va en la variable CORREO_ALERTAS, nunca en el código) |
| Bucket y 4 tablas de Athena | **Los creó el equipo a mano** (base `vendemas`, bucket `vendemas-datos-279837165025-20261212`) |

### Pruebas que pasaron
- **API: 12 de 12** (`npm run probar`): las 4 rutas responden 200, los errores 400 y 404 salen
  como dice el contrato, y "marcar como hecha" se guarda en DynamoDB y se ve en `GET /acciones`.
- **Athena** con el grupo `vendemas`: ventas = 6.374 · clientes = 150 · productos = 30 · chats = 200 ✅
- **Alarmas**: las 5 existen. Dicen `OK` o `INSUFFICIENT_DATA` (= "todavía no hay datos"), que es lo normal.

### Cambio importante: se usan las tablas que creó el equipo
El primer despliegue que llegó a AWS chocó porque **un compañero ya había creado a mano la base `vendemas`**
(con sus 4 tablas y su bucket) a las 3:33 p. m. Sharith decidió **trabajar sobre eso**. Entonces:
- `backend.ts` ya **no crea** el bucket ni las tablas: los **usa** (`s3.Bucket.fromBucketName`).
- Sí crea el grupo de trabajo `vendemas`, DynamoDB, la API y las alarmas.
- Las consultas SQL del compañero (5, en el grupo `primary`) **funcionan** (estado SUCCEEDED).
- Ojo: si se cambian los datos de `datos/`, hay que **subirlos a mano** al bucket:
  `aws s3 cp datos/ventas.csv s3://vendemas-datos-279837165025-20261212/vendemas/ventas/`

### Problemas del camino (y cómo se resolvieron)
| Problema | Solución |
|---|---|
| Librerías instaladas a medias (poca RAM) | Reparar solo los paquetes dañados y rehacer `package-lock.json` |
| El computador sin memoria | Cerrar programas y volver a intentar |
| La sesión de AWS venció | Sharith hizo `aws login` |
| La base `vendemas` ya existía | Usar la del compañero en vez de crear otra |

### Corrección
Antes dije que los CSV con finales de línea de Windows (CRLF) se leerían mal en Athena. **Lo probé y no es así**:
Athena los lee bien. El archivo `.gitattributes` se deja igual, para que los datos sean idénticos en todos los computadores.

### Pendiente
- Sharith: confirmar el correo **"AWS Notification - Subscription Confirmation"** (clic en *Confirm subscription*).
- La prueba real del permiso de Bedrock se hace cuando Harold conecte la IA.
- Antes de conectar Amplify Hosting (T4) hay que borrar la sandbox: `npx ampx sandbox delete --yes`.

## 4. Archivos nuevos o cambiados (sin subir)
Salida de `git status` (nada está en commit):

| Archivo | Qué es |
|---|---|
| `README.md` (cambiado) | README completo para los jurados (T9) |
| `.gitignore` (cambiado) | se agregó `.npm/` (caché que usa `amplify.yml` al construir) |
| `amplify/` (nuevo) | backend como código: `backend.ts`, `tsconfig.json` y las 4 Lambdas |
| `amplify.yml` (nuevo) | instrucciones de construcción para Amplify Hosting |
| `package.json` y `package-lock.json` (nuevos) | librerías del backend (sí se suben: Amplify las necesita) |
| `docs/amplify-hosting.md` | guía paso a paso de T4 |
| `docs/arquitectura.svg` y `.png` | diagrama (T8) |
| `docs/guion-video.md` | guion del video (T10) |
| `docs/prompt-trabajo-sharith.md` | el prompt con el que se hizo este trabajo |
| `docs/informe-trabajo.md` | este informe |
| `.gitattributes` (nuevo) | los datos se guardan con finales de línea LF en todos los computadores |
| `scripts/probar-api.mjs` (nuevo) | prueba las 4 rutas: `npm run probar` |

**No se suben** (ya están en `.gitignore`): `node_modules/`, `.amplify/`, `amplify_outputs.json`.

### Comandos para que tú revises y subas (cuando quieras)
```powershell
cd C:\Users\User\Documents\SinPromst
git status
git diff README.md
git add .
git commit -m "feat: backend VendeMas con Amplify Gen 2, README, diagrama y guion"
git push origin sharith
```
Después abres el Pull Request de `sharith` → `main` en GitHub y lo revisas antes de unirlo.

## 5. Para Harold y Kevin
- **Harold:** tus 5 consultas en la base **`vendemas`** funcionan. En las Lambdas usa el grupo de trabajo
  **`vendemas`** (no `primary`): ya guarda las respuestas en tu carpeta `athena-results/` y tiene el tope de 100 MB.
  La Lambda lo recibe en la variable de entorno `ATHENA_GRUPO`.
  Sus Lambdas finales van en `amplify/functions/acciones-de-hoy/handler.ts`, `adn/handler.ts` y
  `analizar-chat/handler.ts` (cada uno marca con un comentario dónde va su parte).
- **Kevin:** la URL de la API llega a la app en la variable `VITE_API_URL` (la pone `amplify.yml`).
  Mientras tanto puede probar con la URL de la sandbox (sección 3).
