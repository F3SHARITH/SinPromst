// =====================================================================
// auth/resource.ts · Login de VendeMás con Amazon Cognito
// ---------------------------------------------------------------------
// Cognito guarda los usuarios y entrega un "token" (un pase firmado) al
// iniciar sesión. API Gateway revisa ese pase en cada petición.
// Tres grupos = tres roles:
//   - plataforma:      el equipo VendeMás; aprueba las solicitudes de negocios nuevos
//   - administradores: el dueño de un negocio; ve todo de SU negocio y lo administra
//   - colaboradores:   el empleado; vende en la Caja y ejecuta las acciones
// A qué negocio pertenece cada usuario lo dice la tabla TablaMiembros.
// REGISTRO PROPIO: un negocio se registra con su correo y su contraseña; Cognito le manda
// un código de 6 dígitos (así comprobamos que el correo es suyo) y entra de una vez.
// Los empleados los sigue invitando el dueño (pantalla Equipo), con clave temporal.
// =====================================================================

import { defineAuth } from "@aws-amplify/backend";

export const auth = defineAuth({
  loginWith: {
    email: {
      // El correo del código, en español y con la marca (lo envía Cognito)
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Tu código para entrar a VendeMás",
      verificationEmailBody: (crearCodigo) =>
        `Hola. Tu código para terminar de crear tu negocio en VendeMás es: ${crearCodigo()}. Si no fuiste tú, ignora este correo.`,
    },
  },
  // plataforma = el equipo de VendeMás: aprueba negocios nuevos (no ve las ventas de nadie)
  groups: ["plataforma", "administradores", "colaboradores"],
});
