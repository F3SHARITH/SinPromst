# T4 · Conectar el repositorio con Amplify Hosting (lo hace Sharith)

**Para qué:** que cada cambio que entre a `main` publique **solo** la app y el backend,
y tener la **URL pública** que pide el hackathon.

## Antes de empezar (requisitos)
1. En `main` ya deben estar: la carpeta `amplify/`, `amplify.yml`, `package.json`,
   `package-lock.json` y la app de Kevin en `frontend/` (con su `package.json`).
   Si falta la app de Kevin, el paso del frontend falla (el backend sí se despliega).
2. **Borra la copia de prueba (sandbox)** antes del primer despliegue en Hosting, porque usan
   los mismos nombres (base de datos `vendemas` y grupo de Athena `vendemas`):

```powershell
npx ampx sandbox delete --yes
```

## Pasos en la consola de AWS (unos 10 minutos)
1. Entra a la consola de AWS → busca **Amplify** → verifica arriba a la derecha la región **Ohio (us-east-2)**.
2. Clic en **"Crear nueva aplicación"** (*Create new app*).
3. Elige **GitHub** → **Siguiente** → autoriza a AWS Amplify en GitHub (**esta autorización la haces tú**).
4. Repositorio: **F3SHARITH/SinPromst** · Rama: **main** → **Siguiente**.
5. Amplify detecta el archivo `amplify.yml`: **no lo cambies**.
6. En **Rol de servicio**: elige **"Crear y usar un rol de servicio nuevo"**.
7. Abre **Configuración avanzada** → **Variables de entorno** → agrega:

| Variable | Valor |
|---|---|
| `CORREO_ALERTAS` | tu correo (ahí llegan las alarmas) |

8. **Siguiente** → **Guardar e implementar** (*Save and deploy*).
9. Espera unos 10 a 15 minutos. Los pasos son: *Provision → Build → Deploy*.

✅ **Salió bien si:**
- Los tres pasos quedan en verde.
- Aparece una URL como `https://main.xxxxxxxx.amplifyapp.com`: **esa es la demo pública**.
- Te llega un correo de AWS: **"AWS Notification - Subscription Confirmation"**. Ábrelo y haz
  clic en **"Confirm subscription"** (si no lo confirmas, las alarmas no te llegan).

## Después de publicar
0. **Regla para las rutas de la app** (sin esto, abrir directo `/app/acciones` da error 404):
   en la consola de Amplify → tu app → **Hosting → Rewrites and redirects → Manage redirects**, agrega:
   | Source address | Target address | Type |
   |---|---|---|
   | `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>` | `/index.html` | `200 (Rewrite)` |
   Y crea las cuentas demo en ese ambiente: `npm run usuarios-demo` (con el `amplify_outputs.json` de producción).
1. Copia la URL en el `README.md` (sección "Demo en línea").
2. En `amplify/backend.ts`, cambia `allowOrigins: ["*"]` por la URL pública (más seguro).
3. Abre la URL en el celular y prueba las 3 pantallas.

## Si algo falla
| Error en la consola | Qué hacer |
|---|---|
| Falla el paso **Build** en `frontend` | Falta la app de Kevin en `frontend/` o `npm run build` falla: pruébalo en tu computador |
| `AccessDenied` en el backend | Revisa que el rol de servicio tenga la política `AmplifyBackendDeployFullAccess` |
| Error de que ya existe `vendemas` | No borraste la sandbox: ejecuta `npx ampx sandbox delete --yes` y vuelve a desplegar |
| Pantalla en blanco | Revisa que `baseDirectory` en `amplify.yml` sea `frontend/dist` |
