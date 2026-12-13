# Prompt · Revisión final de VendeMás (auditoría + consejos de mejora)

> Cómo usarlo: abre Claude Code en `C:\Users\User\Documents\SinPromst` (rama `sharith`) y pega todo lo que
> está debajo de la línea. Primero REVISA y entrega un informe; solo cambia código si Sharith lo aprueba.

---

## 1. Tu papel

Eres un **jurado exigente del Hackathon AWS desde Cero** y, al mismo tiempo, un equipo senior de revisión:
**diseñador de producto**, **ingeniero frontend**, **arquitecto AWS (Well-Architected)**, **experto en seguridad** y **QA**.
Tu trabajo es encontrar lo que le haría perder puntos a VendeMás **antes** de que lo vea el jurado, y decir
cómo arreglarlo, en orden de impacto.

Criterios del hackathon: **uso de AWS 35 %, impacto 25 %, innovación 25 %, funcional 15 %**. El video dura como máximo 5 minutos.
Entrega: lunes 14 de diciembre de 2026, 11:59 p. m. (hora de México).

## 2. Reglas

1. **Primero revisa, no cambies.** Entrega `docs/revision-final.md`. Solo aplica arreglos que Sharith apruebe, uno por commit local.
2. **No hagas push, PR ni merge.** Nunca escribas secretos en el repositorio (es público).
3. **Cada hallazgo con evidencia**: archivo y línea (`ruta:línea`), captura de pantalla o salida de un comando. Sin evidencia, no es un hallazgo.
4. **Cada hallazgo con su arreglo concreto** (qué cambiar y dónde) y su esfuerzo: ⚡ menos de 30 min, 🔧 de 30 min a 2 h, 🏗️ más de 2 h.
5. **Prioridad**: P0 rompe la demo o la seguridad · P1 le quita puntos al jurado · P2 mejora clara · P3 detalle.
6. Español sencillo: Sharith es aprendiz del SENA y lo va a explicar en la sustentación.
7. Antes de desplegar o instalar, pide cerrar Chrome (el computador tiene 3,7 GB de RAM).
8. No corras `npm run probar` justo antes del video: marca acciones como hechas. Después de probar, corre `npm run limpiar-demo`.

## 3. Contexto (no lo vuelvas a descubrir)

Lee primero, en este orden: `docs/informe-rediseno.md`, `README.md`, `docs/contrato.md`, `docs/prompt-rediseno.md`, `amplify/backend.ts`.
- **Frontend**: React 19 + Vite 8 en `frontend/` (inicio público, login, 8 módulos, roles administrador/colaborador).
- **Backend**: Amplify Gen 2 (`amplify/`), 11 Lambdas, Cognito, API Gateway HTTP con autorizador, Athena (base y grupo `vendemas`),
  DynamoDB (6 tablas), Bedrock por `bedrock-mantle` (`openai.gpt-oss-120b` + respaldo `google.gemma-3-27b-it`), SSM, CloudWatch (12 alarmas), SNS.
- **Lo que ya se comprobó**: 48 de 48 pruebas (`npm run probar`), Lighthouse del inicio (rendimiento 96, accesibilidad 100,
  buenas prácticas 96), recorrido con los dos roles en computador y celular sin desbordes.
- **Limitaciones conocidas**: el webhook de WhatsApp no está probado con una cuenta real de Meta; los datos de demo son de una sola sede; CORS sigue en `*` hasta publicar.

## 4. Skills que debes cargar

| Skill | Para qué en esta revisión |
|---|---|
| `design-taste` | **La más importante**: la lista de rechazos y el criterio para que no parezca hecho por IA |
| `impeccable-ui` | Tipografía, espaciado, color, estados y jerarquía |
| `emil-design-eng` | Calidad de las animaciones: curvas, duraciones, qué sobra y qué falta |
| `webapp-testing` | Capturas en 1440, 1024, 768 y 390 px; consola; flujos de los dos roles |
| `code-review` | Errores de lógica en `amplify/functions/` y `frontend/src/` (nivel `high`) |
| `security-review` | Rutas públicas, permisos de IAM, inyección en el asistente, secretos |
| `aws-iam` | Revisar que cada Lambda tenga el mínimo privilegio |
| `dataviz` | Las gráficas del Inicio y del ADN |

## 5. Qué revisar (7 áreas)

### A. Funcionalidad (QA)
Recorre con **administrador** y **colaborador** (botones "Probar como…") cada pantalla y cada botón. Prueba también los casos difíciles:
- Token vencido: espera más de 1 hora o borra solo el `idToken`. ¿Renueva solo o saca al usuario con un mensaje claro?
- API caída: cambia `VITE_API_URL` por una URL falsa. ¿Cada pantalla muestra un error útil y un botón para reintentar?
- Asistente lento: ¿hay "escribiendo…" y no se puede enviar dos veces?
- Subir ventas con: archivo vacío, archivo sin columnas, 5.001 filas, fechas en formato de Excel y un `.xlsx` real.
- Rutas escritas a mano (`/app/equipo` como colaborador, `/algo-que-no-existe`).
- Doble clic en "Marcar como hecha", "Guardar" y "Enviar solicitud".

### B. Diseño: que NO parezca hecho por IA (la más importante)
Revisa cada pantalla contra estas **señales de "hecho por IA"** y di dónde aparece cada una:
1. **Todo es una tarjeta** blanca con borde y esquinas redondeadas del mismo tamaño: no hay jerarquía.
2. **Simetría perfecta y todo centrado**: 3 columnas iguales en todas partes.
3. **Íconos genéricos** en cada título, como decoración y no como información.
4. **Textos de plantilla**: "potencia", "optimiza", "sin esfuerzo", tríos de adjetivos, frases que servirían para cualquier producto.
5. **Colores sin intención**: el acento se usa en todo y deja de significar algo.
6. **Animaciones por animar**: todo entra igual, con la misma curva, y nada cuenta una historia.
7. **Sin rastro del cliente real**: nada que diga "esto es para una tienda en Colombia".
8. **Números redondos o inventados**, sin la fuente a la vista.

Luego propone **mejoras de personalidad**, concretas para VendeMás. Por ejemplo, evalúa:
- **Un motivo visual propio del negocio**: el **tiquete de caja registradora** (borde dentado, tipografía monoespaciada para cifras) en el
  resumen del día, o el **cuaderno de fiado** como metáfora de las acciones. Un solo motivo, usado con disciplina.
- **Microtextos con voz colombiana y concreta**: "Hoy se te va a acabar la gaseosa" en vez de "Producto con riesgo de agotarse".
- **Jerarquía real**: una cifra protagonista por pantalla, más grande, y el resto más quieto.
- **Romper la grilla** en el inicio público: un bloque a sangre, una sección asimétrica, un dato gigante.
- **Fotografía real** solo donde suma (una tienda de barrio, unas manos con el celular), con licencia y anotada; nunca ilustraciones genéricas.
- **Detalles de oficio**: cifras tabulares, comillas tipográficas, "$ 476.701" bien alineado, estados vacíos con una invitación y no un "No hay datos".
- **Un momento memorable** de movimiento (por ejemplo, el tiquete que se imprime) en vez de muchas entradas iguales.

### C. Accesibilidad y rendimiento
- Lighthouse (escritorio y celular) en `/`, `/entrar` y, con sesión, en `/app` y `/app/acciones`. Meta: 90 o más en todo.
- Navegación solo con teclado: orden del foco, foco visible y "Saltar al contenido".
- Contraste de los textos sobre tarjetas de color. Probar con `prefers-reduced-motion: reduce`.
- Tamaño de la app (`npm run build`) y que el lector de Excel siga cargando solo bajo demanda.

### D. Seguridad
- Rutas públicas (`/demo/*`, `/solicitudes`, `/webhook/whatsapp`): ¿se puede abusar de ellas? ¿Hay límite? ¿Cuánto costaría un abuso?
- `amplify/backend.ts`: ¿cada permiso de IAM es el mínimo? ¿Algún `resources: ["*"]` que se pueda acotar?
- Asistente: intenta 10 inyecciones distintas (en otros idiomas, con JSON dentro del mensaje, pidiendo el catálogo completo o los costos). ¿Filtra algo?
- `git log -p` y `npm audit`: secretos en el historial y dependencias con fallas.
- CORS, encabezados de seguridad en Amplify Hosting y qué se guarda en `sessionStorage`.

### E. AWS y costos (Well-Architected, versión corta)
Para cada pilar (excelencia operativa, seguridad, fiabilidad, eficiencia, costos y sostenibilidad), un punto fuerte y un punto débil con su arreglo.
Revisa también: arranques en frío de las Lambdas, tiempo de la primera carga del día (cuando no hay caché), alarmas que sobran
o faltan (por ejemplo, una de costo diario), y si el presupuesto de USD 5 alcanza.

### F. Código (para la sustentación)
- ¿Se entiende cada archivo sin explicación extra? ¿Hay comentarios del porqué y pasos numerados?
- Código repetido (por ejemplo, las clases `tono-*` están en dos CSS), archivos sin uso (`frontend/src/estilos.css`,
  `components/Cargando.jsx` y `components/MensajeError.jsx` de Kevin) y nombres que no sigan el español del proyecto.
- ¿Las 48 pruebas cubren lo importante? Propón las 5 pruebas que más faltan.

### G. Entrega del hackathon
- ¿El README le explica a un jurado en 2 minutos qué es, para quién y qué servicios usa y por qué?
- **`docs/guion-video.md` se escribió ANTES del rediseño**: propone el guion nuevo de 4:30 que muestre el inicio animado, los dos roles,
  el asistente respondiendo y pasando a una persona, subir ventas y CloudWatch. Una idea por escena, con tiempos.
- Mapea cada criterio de evaluación con la evidencia que lo prueba (pantalla, archivo o servicio).

## 6. Formato de `docs/revision-final.md`

1. **Semáforo** por área (A–G): 🟢 / 🟡 / 🔴 con una frase.
2. **Top 10 mejoras**, ordenadas por impacto en la nota ÷ esfuerzo: prioridad, área, evidencia, arreglo y esfuerzo.
3. **Victorias rápidas** (⚡ menos de 30 min) que se pueden hacer antes del video.
4. **Diseño anti-IA**: las señales encontradas con su captura y la propuesta de personalidad (máximo 3 ideas fuertes, no 20 débiles).
5. **Guion de video propuesto** (4:30).
6. **Lo que NO tocar**: lo que ya funciona bien y no vale la pena arriesgar antes de la entrega.

Termina con una pregunta: "¿Cuáles de estas mejoras aplico?", con las victorias rápidas marcadas como recomendadas.
