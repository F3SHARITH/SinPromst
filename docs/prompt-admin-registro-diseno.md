# Prompt · Registro inmediato, consola del Admin VendeMás y diseño cálido de tienda

## Rol
Actúa como **líder de producto y de ingeniería senior** (AWS serverless, React y diseño de interfaces)
y como **jurado del Hackathon AWS desde Cero**: revisa la lógica por rol como lo haría un jurado,
corrige lo que no cuadre y deja una interfaz original, cómoda y animada con propósito. Todo se prueba
contra AWS y se puede explicar en la sustentación.

## Decisiones de la dueña del producto
1. **Registro con entrada inmediata:** el negocio escribe sus datos y su **contraseña**; Cognito le
   manda un **código de 6 dígitos**; lo escribe en la misma pantalla y **entra de una vez** a su negocio.
2. **El Admin VendeMás controla la plataforma** con 4 módulos: **Panel de control**, **Solicitudes**
   (aprobación manual), **Negocios** (suspender y reactivar) y **PQR** (bandeja con avisos). No ve
   ningún módulo de negocio.
3. **Diseño "cálido de tienda":** inspirado en la tienda de barrio (tiquete, sello, números de caja),
   verde y naranja más vivos, micro-animaciones al vender y al cerrar caja. Nada de look genérico de IA.

## Reglas
- La seguridad vive en la API (rol y negocio desde el token), mínimo privilegio en IAM, cero secretos.
- Cero datos quemados fuera de la tienda demo marcada "Demo".
- Respetar los contratos con Harold y Angel (`docs/prompt-mejoras-v2.md`, sección 3).
- Diseño: skills **design-taste**, **impeccable-ui** y **emil-design-eng**; estados completos, 44 px
  táctiles, contraste AA, `prefers-reduced-motion`, animaciones de 150–300 ms que comunican algo.

## Encargo
### A. Registro inmediato (lo principal)
1. Cognito con registro propio (`SignUp` + `ConfirmSignUp`): el correo queda verificado por el código.
2. `POST /negocio/registrar` (con sesión, sin negocio): revisa los requisitos (correo verificado,
   celular colombiano, ciudad y dirección, términos aceptados). **Si cumple:** crea el negocio, lo une
   como dueño (grupo `administradores`) y guarda la aceptación de términos. **Si no:** queda como
   solicitud pendiente con el motivo, y la persona ve "tu negocio está en revisión".
3. Frontend: formulario "Crea tu negocio" → código → entra a `/app` con su rol ya cargado.
4. La aprobación manual del Admin sirve también para estas personas (ya tienen cuenta: solo se les
   crea el negocio).

### B. Consola del Admin VendeMás
5. **Panel de control:** negocios activos y suspendidos, registros de la semana (automáticos y
   manuales), solicitudes pendientes, PQR por atender y vencidas, **estado de las alarmas de AWS**
   (CloudWatch) y **gasto del mes contra el presupuesto** (AWS Budgets).
6. **Solicitudes:** módulo propio con el motivo de cada pendiente, aprobar o rechazar, e historial.
7. **Negocios:** ciudad, personas, origen (automático o manual), fecha y **suspender/reactivar**
   (un negocio suspendido no puede usar la API; su gente ve un aviso claro).
8. **PQR:** la bandeja actual con contador en el menú y aviso por correo.
9. El Admin entra directo a su Panel y su menú solo tiene estos 4 módulos.

### C. Diseño cálido de tienda
10. Tokens nuevos (paleta más viva, fondo con calidez de papel, sombras suaves), botones con
    respuesta al tocar, menú lateral con carácter, tarjetas sin look de plantilla.
11. Micro-animaciones con propósito: el tiquete se "imprime" al vender, el **sello** "CUADRÓ /
    SOBRÓ / FALTÓ" al cerrar la caja, números que cuentan, entrada suave de pantallas.
12. Revisar en 1440 px y 375 px: Portada/registro, Entrar, Inicio, Caja, Panel del Admin.

## Aceptación
- [ ] Un negocio nuevo se registra, escribe el código y entra a su Inicio sin intervención del Admin.
- [ ] El Admin VendeMás solo ve sus 4 módulos y entra a su Panel; suspender bloquea al negocio.
- [ ] Pruebas automáticas en verde contra AWS (incluidas las nuevas) y build sin errores.
- [ ] Revisión visual en computador y celular, sin errores en consola.
- [ ] Commit claro y PR a `main`.
