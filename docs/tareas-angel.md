# Tareas de Angel · Pantallas (inicio, login, inventario, clientes y asistente)

**Entrega:** PR de la rama `feature_angel` a `main` **antes del lunes 14 a las 2:00 p. m. (Colombia)**.
Lee primero las secciones 0 a 3 de [`prompt-mejoras-v2.md`](./prompt-mejoras-v2.md): ahí están
las reglas, los **3 roles** y los **contratos** de la API (lo que te devuelve cada ruta).

**Tus archivos** (solo tú los tocas):
`frontend/src/paginas/publico/*` · `frontend/src/paginas/Entrar.jsx` y `entrar.css` ·
`frontend/src/paginas/Inventario.jsx` (Sharith ya lo deja creado y conectado al menú) ·
`frontend/src/paginas/Clientes.jsx` y `clientes.css` · `frontend/src/paginas/asistente/*` ·
`frontend/src/paginas/AnalizarChat.jsx`.
**No toques** `App.jsx`, `diseno/menu.js`, `api.js`, ni nada de `amplify/`: si necesitas una ruta o
una función de la API, escríbele a Sharith (ella ya dejó listas las que necesitas).

**Reglas de diseño** (las mismas de todo el proyecto): español simple, botones "verbo + cosa"
("Probar asistente"), sin emojis en la interfaz, que funcione en celular de 375 px, estados de
cargando / vacío / error, y ningún dato inventado.

---

## Paso 0 · Ponte al día (10 min)
```powershell
git checkout feature_angel
```
```powershell
git pull origin main
```
```powershell
cd frontend; npm install; npm run dev
```
Abre http://localhost:5173. ✅ Listo si la página carga y puedes entrar con la demo.

## Tarea 1 · Inicio público y login sin "entrada libre" (prioridad alta, ~2 h)
Archivos: `publico/InicioPublico.jsx` y `Entrar.jsx`.
1. El **botón principal** de la portada y del login dice **"Quiero vender más en mi negocio"** y lleva al
   formulario de solicitud (`/#solicitar`).
2. Debajo, **discreto** (enlace de texto, no botón grande): **"Entrar"** → formulario de correo y contraseña.
   **Nadie entra sin correo y contraseña**, salvo el jurado (punto 4).
3. En el login, dos pestañas pequeñas encima del formulario: **"Dueño del negocio"** y **"Empleado"**.
   Las dos usan el mismo formulario (Cognito sabe el rol); solo cambia el texto de ayuda.
   Mantén lo que ya funciona: "Volver al inicio", el ojo de la contraseña y "¿Olvidaste tu contraseña?".
4. **"Ver demo (jurado)"**: un enlace pequeño al final del login que despliega dos botones
   ("Demo como dueño" y "Demo como empleado") que llaman a `entrarDemo('administrador')` y
   `entrarDemo('colaborador')`, igual que los botones de hoy. **No lo quites**: sin esto el jurado no puede probar.

✅ Listo si: en la portada no hay ningún botón grande para entrar sin cuenta, y el jurado entra con "Ver demo (jurado)".

## Tarea 2 · Inventario del empleado (prioridad alta, ~1,5 h)
Archivo: `paginas/Inventario.jsx` (ya existe vacío y está en el menú del **empleado**).
Usa `obtenerProductos()` de `api.js` (contrato **3.1**: el empleado no recibe costos).
1. Tres grupos: **Agotados** (`inventario_actual` = 0), **Por agotarse** (≤ `stock_minimo`) y **Todo el inventario**.
2. Buscador por nombre, código o código de barras. Ignora los servicios (`tipo === "servicio"`) y los
   retirados (`activo === false`).
3. Cada producto muestra: nombre, presentación, existencias, mínimo y ubicación (si tiene).

✅ Listo si: un empleado ve qué falta sin ver ningún costo.

## Tarea 3 · Clientes por categorías (prioridad media, ~1,5 h)
Archivo: `paginas/Clientes.jsx`. Contrato **3.2** (lo hace Harold; mientras llega, si la respuesta no
trae `frecuentes` o `grandes`, muestra "Pronto" en esa pestaña, sin inventar datos).
1. Pestañas: **No vuelven** (lo de hoy, `perdidos`) · **Los que más vienen** (`frecuentes`) ·
   **Compras grandes** (`grandes`) · **Mejores** (lo de hoy, `mejores`).
2. Cada tarjeta con el botón de WhatsApp que ya existe (`wa.me/57<telefono>`), si tiene teléfono.
3. Los montos solo se muestran si vienen en la respuesta (el empleado no los recibe).

## Tarea 4 · Asistente: "Probar asistente" y configuración (prioridad media, ~2 h)
Archivos: `asistente/Asistente.jsx` y `asistente/RespuestasAutomaticas.jsx`. Contrato **3.3**.
1. Arriba, un botón **"Probar asistente"** que abre `https://t.me/<telegram_bot sin @>` en otra pestaña
   (`telegram_bot` viene en `GET /negocio`). Si no hay bot conectado: el dueño ve "Conecta tu bot en la
   pestaña Telegram" y el empleado ve "Pídele al dueño que conecte el bot".
2. En **Respuestas automáticas**, organiza en secciones con los campos nuevos:
   **Dónde estamos** (dirección, cómo llegar) · **Horario** · **Pagos** · **Domicilios** ·
   **Preguntas repetidas** (pregunta + respuesta, botón "Agregar pregunta", máx. 20) ·
   **Lo que el asistente NO responde** (lista de temas; se pasan a una persona).
   Guarda con `guardarNegocio()` y muestra los errores por campo que devuelva la API.

## Tarea 5 · Analizar chat con imágenes y chat exportado (prioridad media, ~1,5 h)
Archivo: `paginas/AnalizarChat.jsx`. Contrato **3.4**. La función `analizarChat()` de `api.js` ya
acepta `{ texto }` o `{ imagenes }`.
1. Tres formas de entrada: **Pegar el chat** (lo de hoy) · **Subir el chat exportado de WhatsApp (.txt)**
   (leerlo con `FileReader` como texto) · **Subir capturas** (PNG o JPG, máx. 4 y 3 MB en total;
   convertir a base64 con `FileReader.readAsDataURL` y quitar el prefijo `data:...;base64,`).
2. También se pueden **pegar imágenes con Ctrl + V** en la zona de capturas (evento `paste`).
3. Muestra miniaturas, un botón para quitar cada imagen y el error claro si pasa del límite.

## Tarea 6 · Revisión y entrega (~1 h)
1. Revisa todo en celular (375 px) y computador, con la demo de dueño y la de empleado.
2. Que el build pase:
```powershell
npm run build
```
3. Commit, push y PR:
```powershell
git add -A
```
```powershell
git commit -m "feat(ui): portada y login sin entrada libre, inventario del empleado, clientes por categorías, probar asistente y analizar chat con imágenes"
```
```powershell
git push origin feature_angel
```
Abre el PR de `feature_angel` → `main` en GitHub y avísale a Sharith.

## Mensaje para enviarle (cópialo en WhatsApp)
> Angel 🙌 te quedan 6 tareas para mañana a las 2 p. m. (todas en `docs/tareas-angel.md` del repo, rama main):
> 1) Portada y login: botón grande "Quiero vender más en mi negocio", "Entrar" discreto con correo y clave, y "Ver demo (jurado)" — prioridad alta
> 2) Página Inventario del empleado (agotados, por agotarse, todo) — prioridad alta
> 3) Clientes por categorías (no vuelven, los que más vienen, compras grandes, mejores)
> 4) Asistente: botón "Probar asistente" que abre Telegram + configuración por secciones
> 5) Analizar chat con capturas (Ctrl+V) y el .txt exportado de WhatsApp
> 6) Revisar en celular, build y PR a main
> No toques App.jsx, menu.js, api.js ni amplify/: si necesitas algo, me escribes. Los contratos con Harold están en `docs/prompt-mejoras-v2.md` sección 3.
