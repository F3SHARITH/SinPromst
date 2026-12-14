# Tareas de Harold · Inteligencia (Bedrock, Rekognition, Athena y Telegram)

> **Corrección (13 de diciembre, noche):** Textract está **bloqueado** en la cuenta del hackathon
> (política de la organización). Sharith cambió la lectura de capturas a **Amazon Rekognition
> (DetectText)** en `analizar-chat/handler.ts`. Haz `git pull origin main` antes de seguir.

**Entrega:** PR de la rama `harold` a `main` **antes del lunes 14 a las 2:00 p. m. (Colombia)**.
Lee primero las secciones 0 a 3 de [`prompt-mejoras-v2.md`](./prompt-mejoras-v2.md): ahí están
las reglas y los **contratos** que Angel usa para hacer las pantallas mientras tú haces el backend.

**Tus archivos** (solo tú los tocas):
`amplify/functions/analizar-chat/*` · `amplify/functions/asistente/*` (menos lo de Telegram que ya
corrigió Sharith: no lo borres) · `amplify/functions/reportes/*` · `backend/sql/*`.
**No toques** `amplify/backend.ts`, `package.json` ni nada de `frontend/`: si necesitas algo ahí,
escríbele a Sharith. Ella ya agregó el permiso de Rekognition y la librería `@aws-sdk/client-rekognition`.

---

## Paso 0 · Ponte al día (10 min)
```powershell
git checkout harold
```
```powershell
git pull origin main
```
```powershell
npm install
```
```powershell
npm run unitarias
```
✅ Listo si las pruebas dicen `fail 0`. Si hay un conflicto al hacer `pull`, avísale a Sharith antes de seguir.

## Tarea 1 · Analizar chat DE VERDAD (prioridad alta, ~3 h)
Hoy `analizar-chat/handler.ts` devuelve **una respuesta de ejemplo fija** (paso 3). El jurado lo
notaría: hay que quitarla.

1. Acepta `texto` **o** `imagenes`, como dice el contrato **3.4**. Valida:
   - máximo 4 imágenes, solo `image/png` o `image/jpeg`, máximo 3 MB en total (si no, `400` claro);
   - si llega el `.txt` exportado de WhatsApp, quita las líneas de sistema
     ("Los mensajes y las llamadas están cifrados…", "<Multimedia omitido>") y corta en 60.000 caracteres.
2. **Imágenes → texto con Amazon Rekognition** (`DetectTextCommand` de `@aws-sdk/client-rekognition`,
   mandando los bytes de cada imagen). Une las líneas (`BlockType === "LINE"`) en orden.
3. **Texto → análisis con Bedrock**, reutilizando cómo ya llama `asistente/agente.mjs` al modelo
   (`BEDROCK_MODEL` y `BEDROCK_FALLBACK_MODEL`). Pide **JSON** con la misma forma de la respuesta de
   ejemplo (`docs/ejemplos/analizar-chat.json`) y **valida** que venga completa antes de devolverla.
4. Agrega `fuente: "texto" | "imagenes"` a la respuesta. Si Rekognition o Bedrock fallan → `502`
   "No pudimos analizar el chat. Intenta de nuevo." (**nunca** el ejemplo fijo).
5. Sube `timeoutSeconds` a 60 y `memoryMB` a 512 en `analizar-chat/resource.ts`.

✅ Listo si: pegar un chat real da un análisis distinto cada vez, una captura de WhatsApp también
funciona, y `docs/contrato.md` está actualizado.

## Tarea 2 · Agente configurable (prioridad alta, ~2 h)
Archivos: `asistente/negocio.mjs` y `asistente/agente.mjs`.

1. En `validarNegocio` agrega (contrato **3.3**): `direccion` (máx. 200), `como_llegar` (máx. 300),
   `temas_prohibidos` (lista, máx. 10, cada uno máx. 100) y `respuestas_personalizadas`
   (lista `{ pregunta, respuesta }`, máx. 20). Ninguno es obligatorio.
2. En el agente: usa esos datos para responder **ubicación, cómo llegar, horario, pagos y domicilio**
   al instante. Si el mensaje toca un **tema prohibido**, la decisión es `paso_a_persona`.
3. `GET /negocio` devuelve `telegram_bot` (`"@usuario"` del bot conectado o `null`) **a todos los roles**
   (lee `bot.username` del parámetro de SSM; **nunca** el token).

✅ Listo si: en el Simulador, "¿dónde están ubicados?" responde con la dirección guardada, y un tema
prohibido pasa a una persona.

## Tarea 3 · Telegram responde con el agente (prioridad media, ~1 h)
En `procesarTelegram` (`asistente/handler.mjs`): si el mensaje **no** es `/start`, `/ayuda` ni
`/pedido`, y **no** coincide con un producto, llama a `responderMensaje(texto, negocioId, …)` (el mismo
agente del Simulador) y manda su respuesta. Si la decisión es `paso_a_persona`, contesta
"Te comunico con una persona de la tienda" y guárdalo en el historial del asistente.

✅ Listo si: al bot le preguntas el horario y responde con el horario guardado en *Mi negocio*.

## Tarea 4 · Clientes frecuentes y grandes compradores (prioridad media, ~2 h)
1. Crea `backend/sql/06_clientes_frecuentes.sql` y `backend/sql/07_grandes_compradores.sql`
   con las reglas del contrato **3.2** (últimos 90 días hasta `hoy`, `cliente_id <> ''`, máx. 20).
   Usa las tablas `ventas` y `clientes` **sin** filtrar por negocio: el filtro lo pone `consultaDelNegocio` solo.
2. Regenera el archivo de consultas:
```powershell
npm run consultas
```
3. En `reportes/handler.mjs`, en `GET /clientes`, agrega `frecuentes` y `grandes`. Si el usuario **no**
   es administrador, quita `total_90d`, `compra_mayor` y `ticket_promedio`.

✅ Listo si: con la demo salen las dos listas y el empleado no ve montos.

## Tarea 5 · Pruebas y entrega (~1 h)
1. En `scripts/probar-api.mjs` agrega pruebas: analizar chat con texto (200 y `fuente: "texto"`),
   con una imagen de más de 3 MB (`400`), `GET /clientes` trae `frecuentes` y `grandes`, y el
   empleado no ve `total_90d`.
2. Corre todo (Sharith despliega el backend cuando se lo pidas):
```powershell
npm run unitarias
```
```powershell
node scripts/probar-api.mjs
```
3. Commit, push y PR:
```powershell
git add -A
```
```powershell
git commit -m "feat(ia): analizar chat real con Rekognition y Bedrock, agente configurable, Telegram con agente y clientes por categorías"
```
```powershell
git push origin harold
```
Luego abre el PR de `harold` → `main` en GitHub y avísale a Sharith para desplegar.

## Mensaje para enviarle (cópialo en WhatsApp)
> Harold 💪 te quedan 5 tareas para mañana a las 2 p. m. (todas en `docs/tareas-harold.md` del repo, rama main):
> 1) Analizar chat REAL con Rekognition + Bedrock (hoy devuelve un ejemplo fijo, el jurado lo notaría) — prioridad alta
> 2) Agente configurable: dirección, cómo llegar, temas prohibidos y respuestas personalizadas — prioridad alta
> 3) Telegram que responda con el agente (horario, pagos, etc.)
> 4) Clientes frecuentes y grandes compradores (SQL 06 y 07)
> 5) Pruebas y PR a main
> No toques backend.ts, package.json ni frontend: si necesitas algo, me escribes. Los contratos con Angel están en `docs/prompt-mejoras-v2.md` sección 3.
