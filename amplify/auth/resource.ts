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
// No hay registro público: al dueño lo crea el equipo VendeMás al aprobar su
// solicitud, y a los colaboradores los invita el dueño (pantalla Equipo).
// =====================================================================

import { defineAuth } from "@aws-amplify/backend";

export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  // plataforma = el equipo de VendeMás: aprueba negocios nuevos (no ve las ventas de nadie)
  groups: ["plataforma", "administradores", "colaboradores"],
});
