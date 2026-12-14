# Prompt · Cada rol con su correo y contraseña, y un Admin VendeMás con datos para el jurado

## Rol
Actúa como desarrolladora full-stack de VendeMás (React + Amplify Gen 2) y como jurado del
Hackathon AWS desde Cero. El jurado debe poder entrar a **los 3 roles** y ver cada ventana con
sus módulos y con datos, sin poner en riesgo a los negocios reales.

## Qué se pide
1. **Tres cuentas, una por rol, cada una con su correo y su contraseña** (Cognito):
   | Rol | Correo | Ventana |
   |---|---|---|
   | Dueño del negocio | `demo-admin@vendemas.example` | Tienda Doña Carmen (demo): todos los módulos del negocio |
   | Empleado | `demo-colaborador@vendemas.example` | Caja, Inventario, Clientes sin montos, Asistente |
   | Admin VendeMás | `demo-vendemas@vendemas.example` | Panel de control, Solicitudes, Negocios, PQR |
2. **Login:** un botón por rol en "Ver demo (jurado)", con su correo visible. La contraseña vive
   cifrada en AWS SSM y la usa la Lambda `demo-entrar`: nunca llega a la página.
3. **Contraseñas para el jurado:** `npm run usuarios-demo` las crea y las escribe en
   `ACCESOS-JURADO.local.md`, que **no se sube** (el repositorio es público). Se pegan en el
   formulario de entrega. El README muestra solo los correos.
4. **Admin VendeMás con datos de ejemplo ("quemados", marcados "(demo)")**: negocios activos y
   suspendidos, registros automáticos y manuales, solicitudes por revisar con su motivo y PQR
   nuevas. `npm run limpiar-demo` los deja como nuevos antes de grabar.
5. **Admin real, pero seguro:** la cuenta del jurado es un Admin de verdad (grupo `plataforma`,
   misma API y misma consola), pero como su acceso es público:
   - ve todo, con los datos de contacto de los negocios y PQR reales **ocultos**;
   - solo puede aprobar, rechazar, suspender o responder **datos de ejemplo** (403 en los reales).
   La cuenta Admin del equipo (+vendemas) sigue con control total.
6. Aprobar una solicitud de ejemplo crea un negocio de ejemplo **sin** crear usuarios en Cognito
   ni enviar correos.

## Reglas
- Ninguna contraseña en el código, en el README ni en git.
- La protección vive en la API, no solo en la pantalla.
- No cambiar el comportamiento de los negocios reales ni del Admin del equipo.

## Aceptación
- [ ] Los 3 botones entran cada uno a su ventana, con su menú y con datos.
- [ ] Pruebas: el Admin del jurado ve el Panel con datos, suspende y reactiva un negocio de ejemplo,
      y recibe 403 al tocar un negocio real; los datos de contacto reales llegan ocultos.
- [ ] tsc, unitarias, pruebas de API y de punta a punta en verde.
- [ ] README con la tabla de roles y correos; `ACCESOS-JURADO.local.md` ignorado por git.
