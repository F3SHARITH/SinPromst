# Revisión final de VendeMás (13 de diciembre de 2026)

> El informe completo, con los diagramas de flujo, está en [`informe-final.html`](informe-final.html)
> (ábrelo con doble clic; los diagramas necesitan internet la primera vez).

## 1. Semáforo por área

| Área | Estado | En una frase |
|---|---|---|
| A. Funcionalidad | 🟢 | 53 de 53 pruebas; los dos roles recorridos en computador y celular; 2 errores reales encontrados y arreglados (fechas de Excel y marcas por día) |
| B. Diseño anti-IA | 🟡 | Limpio, accesible y con producto real, pero algunas secciones siguen la plantilla de "3 columnas iguales" (ver sección 4) |
| C. Accesibilidad y rendimiento | 🟢 | Accesibilidad 100; escritorio 99; celular simulado 67–73 (depende de la memoria del computador de prueba) |
| D. Seguridad | 🟢 | Roles con Cognito, modo demo, límites por ruta, 6 de 6 intentos de engaño fallidos, 0 secretos en git |
| E. AWS y costos | 🟢 | 14 servicios, caché diaria + EventBridge, 14 alarmas, presupuesto de USD 5 |
| F. Código | 🟢 | Comentado en español con pasos numerados; CSS repetido y archivos sin uso, quitados |
| G. Entrega | 🔴 → 🟡 | Falta publicar la demo (Amplify Hosting) y grabar el video; guion y README ya actualizados |

## 2. Top 10 mejoras aplicadas (orden de impacto)

| # | Prioridad | Mejora | Evidencia |
|---|---|---|---|
| 1 | P0 | Fechas de un Excel real (llegaban `12/11/26` y un día corridas) | `frontend/src/paginas/SubirVentas.jsx` · prueba con celda de fecha real |
| 2 | P0 | Marcas de "hecha" por día (el `a1` de mañana salía hecho) | `amplify/functions/marcar-hecha/handler.ts` · prueba 53/53 |
| 3 | P1 | Modo demo: un visitante no puede cambiar la demo del jurado | `amplify/functions/compartido/roles.ts` · 3 pruebas nuevas |
| 4 | P1 | EventBridge 5:00 a. m.: la primera visita del día ya no espera 10 s | regla `vendemas-precalentar-cada-manana` · invocación manual OK |
| 5 | P1 | Recalcular máximo cada 5 min (antes, sin límite) | 3 llamadas: 9,7 s → 0,4 s → 0,1 s |
| 6 | P1 | Límites por ruta en IA (2/s) + 2 alarmas de uso alto | `amplify/backend.ts` · 14 alarmas en CloudWatch |
| 7 | P1 | ADN calculado en vivo con Athena (era un archivo fijo) | `amplify/functions/adn/handler.mjs` · prueba "calculado en vivo" |
| 8 | P2 | Carga por partes (el inicio no descarga toda la app) | `frontend/src/App.jsx` |
| 9 | P2 | Sesión vencida vuelve al login con aviso; nombre real del negocio | probado con un token dañado a propósito |
| 10 | P2 | Guion de video nuevo (sin cifras sin fuente) y diagrama nuevo | `docs/guion-video.md`, `docs/arquitectura.png` |

## 3. Victorias rápidas que quedan (antes del video)

- ⚡ `npm run limpiar-demo` justo antes de grabar.
- ⚡ Abrir la app una vez antes de grabar (o grabar después de las 5:00 a. m.).
- ⚡ Ensayar el guion con cronómetro (meta 4:30).

## 4. Diseño anti-IA

**Señales encontradas:** las secciones "Cómo funciona" y "Para quién" del inicio son 3 columnas iguales; casi todo es "tarjeta blanca con borde";
los títulos de las acciones suenan a sistema ("Reposición urgente de Gaseosa 1.5 L").

**Lo que ya está bien:** producto real en el hero (no ilustraciones), cifras reales con su fuente, sin degradados ni emojis en la interfaz,
una paleta con intención (verde = dinero, naranja = urgente) y movimiento con propósito.

**3 ideas fuertes (la 1 y la 3 ya se aplicaron; la 2 queda pendiente porque cambia los textos de la IA de Harold):**
1. ✅ El resumen del día como **tiquete de caja registradora** (Inicio de la app).
2. **Microtextos con voz colombiana**: "Hoy se te va a acabar la gaseosa".
3. ✅ **Banda asimétrica** en el inicio público: "6.374 ventas leídas" gigante.

## 5. Guion de video

Ver [`guion-video.md`](guion-video.md): 8 escenas en 4:30, cada una ligada a un criterio de evaluación.

## 6. Lo que NO tocar antes de la entrega

- Las 5 consultas SQL de Harold y su código de Bedrock: funcionan y están probados.
- El login, los roles y el autorizador: 53 pruebas los cubren.
- La paleta y la tipografía: cambiarlas ahora no suma puntos y puede romper el contraste (hoy 100).
