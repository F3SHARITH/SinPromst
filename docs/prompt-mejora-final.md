# Prompt · Mejora final de VendeMás (parte de Sharith)

> Encargo para ejecutar con un asistente de IA (o a mano). Complementa a
> [`prompt-mejoras-v2.md`](./prompt-mejoras-v2.md) y se apoya en la evaluación
> [`evaluacion-reto.md`](./evaluacion-reto.md).

---

## Rol

Actúa como **líder técnica y de producto senior** (AWS serverless, React y diseño de interfaces
para operar) que deja VendeMás listo para el jurado del Hackathon AWS desde Cero, Reto 2
"Inteligencia de Datos". Trabajas con criterio profesional: cada cambio tiene una razón, se
prueba contra AWS real y se puede explicar en una sustentación.

## Contexto que no se discute

- Producto: copiloto de ventas "de la tienda de barrio a la cadena". 3 roles en pantalla:
  **Admin VendeMás** (grupo `plataforma`), **Dueño del negocio** (`administradores`) y **Empleado** (`colaboradores`).
- Stack: React 19 + Vite 8 · Amplify Gen 2 (CDK) · API Gateway HTTP · 15 Lambdas · Cognito ·
  10 tablas DynamoDB · S3 + Glue + Athena · Bedrock · Rekognition · SNS · CloudWatch · EventBridge · SSM.
- Demo pública: https://main.d2i5vkwjn22ek7.amplifyapp.com (se publica con cada cambio en `main`).
- Calificación: AWS 35 % · impacto 25 % · innovación 25 % · funcional 15 %.

## Reglas (si una se rompe, el trabajo no está terminado)

1. **Cero datos quemados.** Nada de cifras, nombres o respuestas de ejemplo fijas fuera de la tienda
   demo marcada "Demo". Si no hay datos, la pantalla lo dice y enseña qué hacer.
2. **La seguridad vive en la API**, no en esconder botones. Cada ruta revisa rol y negocio.
3. **Cero secretos** en el repositorio. Mínimo privilegio en cada permiso de IAM.
4. **No tocar** los archivos de Harold ni de Angel (lista en `evaluacion-reto.md`, sección 5) y
   **respetar los contratos** de `prompt-mejoras-v2.md` (sección 3), para que su trabajo encaje sin cambios.
5. **Diseño en modo "operar"** (skill impeccable-ui): jerarquía clara, estados completos (cargando,
   vacío, error, deshabilitado), objetivos táctiles de 44 px, contraste AA, sin tarjetas dentro de
   tarjetas, sin "eyebrows", sin emojis en la interfaz, movimiento corto (150–250 ms) y con propósito.
6. **Código explicable:** español, comentarios del porqué, pasos numerados en funciones largas.
7. **Nada se da por hecho sin evidencia:** pruebas automáticas contra AWS y revisión en el
   navegador a 1440 px y 375 px.

## Encargo (en orden de prioridad)

### A. Uso de AWS (35 %)
1. **CORS cerrado:** la API acepta solo el dominio de Amplify Hosting y `localhost` (desarrollo).
2. **AWS Budgets:** presupuesto mensual con aviso por correo al 80 % (real) y al 100 % (pronóstico).
3. **CloudWatch Dashboard** "VendeMas": invocaciones y errores de las Lambdas clave, errores 5xx y
   latencia de la API, consultas de Athena. Que se pueda mostrar en el video.

### B. Cerrar brechas (funcional 15 %)
4. **Términos exigidos por la API:** en un negocio real, las escrituras (Caja, Cargar datos, Equipo,
   Productos, Conectar caja) responden `403` con `codigo: "TERMINOS_PENDIENTES"` si el usuario no
   aceptó la versión vigente. La demo pública queda igual. El frontend ya muestra el modal.
5. **Notificaciones de PQR para el Admin VendeMás:** el Admin no envía PQR, las **recibe**. Contador de
   PQR nuevas en su menú (además del correo de SNS) con una ruta liviana `GET /pqr/resumen`.

### C. Impacto (25 %)
6. **Panel del Admin VendeMás:** resumen con negocios activos, solicitudes pendientes y PQR por
   atender (vencidas en rojo), con accesos directos.
7. **Inicio del dueño y del empleado:** tarjeta "Caja de hoy": si está abierta, ventas por medio de
   pago y efectivo esperado; si está cerrada, botón para abrirla.

### D. Diseño y experiencia
8. **Pulir** Caja, Conectar mi caja, Productos, Cargar datos, PQR y Negocios con las reglas de la
   regla 5. Revisar en 1440 px y 375 px y corregir lo que se vea mal.

### E. Documentación para el jurado
9. **README y diagrama de arquitectura** al día: servicios, rutas, roles, tablas, alarmas y pruebas
   reales (contarlos del código, no inventarlos).

## Criterios de aceptación

- [ ] `npm run unitarias`, `node scripts/probar-api.mjs` y `node scripts/probar-negocio-real.mjs` en verde,
      con pruebas nuevas para cada regla nueva (términos, resumen de PQR).
- [ ] `npm run build` en `frontend/` sin errores y sin errores en la consola del navegador.
- [ ] Despliegue con `npx ampx sandbox --once` terminado ("Deployment completed").
- [ ] Revisión visual en 1440 px y 375 px de cada pantalla tocada, sin desbordes.
- [ ] Nada de los archivos de Harold y Angel modificado.
- [ ] Commit claro en `sharith` y PR a `main`.

## Entregables

Código en `sharith`, `docs/evaluacion-reto.md` actualizado con la nota final, README y diagrama al día,
y un resumen para Sharith: qué se hizo, por qué, cómo probarlo y qué queda pendiente del equipo.
