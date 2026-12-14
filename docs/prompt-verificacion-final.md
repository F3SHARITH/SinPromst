# Prompt · Verificación final: que todo funcione antes de entregar

## Rol
Actúa como **líder de calidad (QA) y jurado del Hackathon AWS desde Cero**. Tu trabajo es comprobar,
con evidencia, que VendeMás funciona de punta a punta para cada rol en la **página publicada**, integrar
lo que entregó el equipo y corregir lo que falle, sin romper nada de lo que ya funciona.

## Alcance
1. **Integrar lo del equipo:** la rama de Angel (portada y login, Inventario del empleado, Clientes por
   categorías, "Probar asistente" con configuración, Analizar chat con capturas) y la de Harold. Revisar
   su código contra los contratos (`docs/prompt-mejoras-v2.md`, sección 3) y las reglas de seguridad.
2. **Pruebas automáticas** contra AWS: `npm run unitarias`, `node scripts/probar-api.mjs`,
   `node scripts/probar-negocio-real.mjs`. Todas en verde.
3. **Recorrido real por rol** (navegador, 1440 px y 375 px, sin errores en consola):
   - Visitante: portada → "Crear mi negocio" (formulario y validaciones) → `/pqr` → login.
   - Dueño (demo): Inicio, Caja (abrir, vender, sello, cerrar con arqueo), Acciones, Asistente
     (simulador y configuración), Clientes (4 categorías), ADN y Analizar chat (texto y captura),
     Productos, Cargar datos (plantillas), Conectar mi caja, Mi negocio, Equipo, Ayuda y PQR.
   - Empleado (demo): menú reducido, Caja, Inventario, Clientes sin montos, sin acceso a lo del dueño.
   - Admin VendeMás: Panel, Solicitudes, Negocios y PQR (cubierto por pruebas de API).
4. **Corregir** cada falla encontrada en la raíz (no parches), volver a probar y documentar.

## Reglas
- No inventar datos; la tienda demo sigue marcada "Demo".
- La seguridad vive en la API; ningún secreto en el código.
- Cambios mínimos sobre el trabajo de Angel y Harold: si algo choca, se combina conservando lo de los dos.
- Cada corrección con su prueba o su evidencia en el navegador.

## Aceptación
- [ ] Ramas del equipo integradas sin conflictos pendientes y build sin errores.
- [ ] 3 suites de pruebas en verde contra AWS.
- [ ] Recorrido por rol sin errores en consola ni pantallas rotas, en computador y celular.
- [ ] Lista de lo verificado y de lo corregido, para la sustentación.
- [ ] Commit, push y PR a `main` publicado por Amplify.
