// =====================================================================
// auth/resource.ts · Login de VendeMás con Amazon Cognito
// ---------------------------------------------------------------------
// Cognito guarda los usuarios y entrega un "token" (un pase firmado) al
// iniciar sesión. API Gateway revisa ese pase en cada petición.
// Dos grupos = dos roles:
//   - administradores: ven todo y pueden cambiar datos del negocio
//   - colaboradores:   ven y ejecutan las acciones, pero no administran
// No hay registro público: los usuarios los crea el administrador
// (para la demo: scripts/crear-usuarios-demo.mjs).
// =====================================================================

import { defineAuth } from "@aws-amplify/backend";

export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ["administradores", "colaboradores"],
});
