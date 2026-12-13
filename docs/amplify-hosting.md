# T4 · Publicar la página con Amplify Hosting (lo hace Sharith)

**Para qué:** tener la **URL pública** que pide el hackathon, y que cada cambio que entre a `main`
vuelva a publicar la página sola.

**Cómo está armado:** Hosting publica **solo el frontend** (`frontend/`). El backend (API, Lambdas,
Cognito, DynamoDB, Athena, SNS, alarmas) ya está desplegado aparte con `npx ampx sandbox --once`,
y la página se conecta a él con 3 variables de entorno. Así no chocan los nombres del backend
(grupo de Athena `vendemas`, tablas `*_n`) y se conservan los usuarios y datos reales.
Las instrucciones del build están en [`amplify.yml`](../amplify.yml).

## Antes de empezar
1. Los cambios deben estar en `main` (PR de `sharith` → `main` unido).
2. Saca los 3 valores del backend (desde la carpeta del proyecto, con el `amplify_outputs.json` del sandbox):

```powershell
node -p "require('./amplify_outputs.json').custom.api_url"
```
```powershell
node -p "require('./amplify_outputs.json').auth.user_pool_client_id"
```

No son secretos (también viajan dentro del JavaScript de la página), pero no se escriben en el código.

## Pasos en la consola de AWS (unos 10 minutos)
1. Entra a la consola de AWS → busca **Amplify** → revisa arriba a la derecha la región **Ohio (us-east-2)**.
2. **Crear nueva aplicación** (*Create new app*) → **GitHub** → **Siguiente**.
3. Autoriza a AWS Amplify en GitHub (**esta autorización la haces tú**) y dale acceso al repositorio `SinPromst`.
4. Repositorio **F3SHARITH/SinPromst** · rama **main** → **Siguiente**.
5. Amplify detecta `amplify.yml`: **no lo cambies**. Si pregunta por un monorepo, déjalo **sin marcar**.
6. Abre **Configuración avanzada** → **Variables de entorno** → agrega:

| Variable | Valor |
|---|---|
| `VITE_API_URL` | el primer valor de arriba (empieza por `https://` y termina en `amazonaws.com`) |
| `VITE_COGNITO_CLIENT_ID` | el segundo valor de arriba |
| `VITE_COGNITO_REGION` | `us-east-2` |

7. **Siguiente** → **Guardar e implementar** (*Save and deploy*). Tarda unos 3 a 5 minutos.

✅ **Salió bien si** el paso *Build* y el paso *Deploy* quedan en verde y aparece una URL como
`https://main.xxxxxxxx.amplifyapp.com`: **esa es la demo pública**.

## Después de publicar
1. **Regla para las rutas de la app** (sin esto, abrir directo `/app/caja` da error 404):
   consola de Amplify → tu app → **Hosting → Rewrites and redirects → Manage redirects** → agrega:

   | Source address | Target address | Type |
   |---|---|---|
   | `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>` | `/index.html` | `200 (Rewrite)` |

2. Copia la URL en el `README.md` (sección "Demo en línea").
3. Abre la URL en el celular y prueba: inicio público, "Probar como administrador", Caja y "¿Olvidaste tu contraseña?".

## Si algo falla
| Lo que dice el build | Qué hacer |
|---|---|
| `Falta la variable VITE_API_URL…` | No pusiste las variables: **Hosting → Variables de entorno**, agrégalas y dale **Volver a implementar** |
| Error de versión de Node | Revisa que el log muestre `v22…` después de `nvm install 22` |
| `npm ci` falla descargando `xlsx` | Reintenta el build (la librería se baja de `cdn.sheetjs.com`) |
| La página abre pero el login dice "Falta configurar…" | Las variables se agregaron después del build: **Volver a implementar** |
| Pantalla en blanco | Revisa que `baseDirectory` en `amplify.yml` sea `frontend/dist` |
| Abrir `/app/...` directo da 404 | Falta la regla de rutas (paso 1 de "Después de publicar") |
