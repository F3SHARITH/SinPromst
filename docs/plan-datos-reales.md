# Avance del prompt `docs/prompt-datos-reales.md`

**Estado: etapas 0 a 6 terminadas, desplegadas en la sandbox y probadas.** Nada subido a GitHub.
Respaldo de la versión anterior: rama local `respaldo-antes-datos-reales`.

| Etapa | Qué quedó | Archivos principales |
|---|---|---|
| 0 · Respaldo | Rama de respaldo y lectura del código | — |
| 1 · Multi-negocio | `TablaMiembros`, `TablaNegocios`, tablas Glue `*_n` con proyección inyectada, filtro por negocio en todas las Lambdas, SQL con "hoy" real y venta cruzada genérica, copia de la demo a `vendemas-n/` | `amplify/backend.ts`, `compartido/negocio.ts`, `compartido/athena-negocio.mjs`, `backend/sql/*.sql`, `scripts/migrar-demo.mjs` |
| 2 · Cargar datos y Productos | Productos, clientes y ventas por Excel/CSV con plantillas; pantalla Productos | `subir-ventas/handler.ts`, `compartido/archivos-negocio.ts`, `CargarDatos.jsx`, `Productos.jsx` |
| 3 · Caja | Lambda `caja`, pantalla Caja (celular primero), inventario que baja, 409 sin existencias | `caja/handler.ts`, `Caja.jsx`, `caja.css` |
| 4 · Roles | Grupo `plataforma`, pantalla Negocios (aprobar/rechazar), Equipo (invitar/retirar), menú por rol, "Crea tu contraseña" | `solicitudes/handler.ts`, `equipo/handler.ts`, `compartido/usuarios.ts`, `menu.js`, `Negocios.jsx`, `Entrar.jsx` |
| 5 · Términos y primer uso | `/terminos`, `/privacidad`, modal de aceptación, Borrar mis datos, guía de primer uso, estados vacíos | `cuenta/handler.ts`, `Legal.jsx`, `ModalTerminos.jsx`, `Inicio.jsx`, `MiNegocio.jsx` |
| 6 · Usuarios, pruebas y documentos | Negocio real "Mi Tienda" con 3 usuarios, 112 pruebas, guía con ejemplos, README, contrato, diagrama y guion | `scripts/crear-negocio-prueba.mjs`, `scripts/probar-negocio-real.mjs`, `docs/guia-datos-reales.md`, `docs/ejemplos-reales/` |

Detalle y evaluación contra las reglas del hackathon: `docs/informe-datos-reales.md`.
