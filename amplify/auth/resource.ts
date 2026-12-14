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
      // Confirmación de cuenta con estructura HTML compatible con correo: marca, código y aviso de seguridad.
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Confirma tu correo | VendeMás",
      verificationEmailBody: (crearCodigo) =>
        `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:0;background:#f3f5f2;font-family:Arial,Helvetica,sans-serif;color:#26332c;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f5f2;padding:32px 14px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e1e8e2;border-radius:12px;">
          <tr><td style="padding:26px 30px 18px;border-bottom:1px solid #e8ede9;">
            <div style="font-size:24px;font-weight:700;letter-spacing:-.5px;color:#174c35;">Vende<span style="color:#c56a19;">Más</span></div>
          </td></tr>
          <tr><td style="padding:28px 30px 10px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#26332c;">Verifica tu correo</h1>
            <p style="margin:0;font-size:15px;line-height:1.6;color:#59665e;">Gracias por crear tu cuenta. Ingresa este código para verificar tu correo y continuar con el registro de tu negocio:</p>
          </td></tr>
          <tr><td align="center" style="padding:18px 30px 22px;">
            <div style="padding:18px;background:#f0f6f1;border:1px solid #d7e7da;border-radius:8px;color:#14633f;font-size:30px;font-weight:700;letter-spacing:8px;">${crearCodigo()}</div>
          </td></tr>
          <tr><td style="padding:0 30px 28px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#68756d;">Este código es personal y de un solo uso. No lo compartas con nadie. Si no solicitaste esta cuenta, ignora este mensaje.</p>
          </td></tr>
          <tr><td style="padding:16px 30px;background:#f8faf8;border-top:1px solid #e8ede9;border-radius:0 0 12px 12px;color:#68756d;font-size:12px;line-height:1.5;">
            VendeMás · Información clara para decidir mejor en tu negocio.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
      userInvitation: {
        emailSubject: "Tu acceso a VendeMás está listo",
        emailBody: (_crearUsuario, crearClave) =>
          `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:0;background:#f3f5f2;font-family:Arial,Helvetica,sans-serif;color:#26332c;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f5f2;padding:32px 14px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e1e8e2;border-radius:12px;">
          <tr><td style="padding:26px 30px 18px;border-bottom:1px solid #e8ede9;">
            <div style="font-size:24px;font-weight:700;letter-spacing:-.5px;color:#174c35;">Vende<span style="color:#c56a19;">Más</span></div>
          </td></tr>
          <tr><td style="padding:28px 30px 10px;">
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#26332c;">Te invitaron a un equipo</h1>
            <p style="margin:0;font-size:15px;line-height:1.6;color:#59665e;">Ya puedes ingresar a VendeMás con el correo al que recibiste esta invitación. Usa esta contraseña temporal en tu primer acceso:</p>
          </td></tr>
          <tr><td align="center" style="padding:18px 30px 22px;">
            <div style="padding:18px;background:#f0f6f1;border:1px solid #d7e7da;border-radius:8px;color:#14633f;font-size:20px;font-weight:700;letter-spacing:2px;">${crearClave()}</div>
          </td></tr>
          <tr><td style="padding:0 30px 28px;">
            <p style="margin:0;font-size:13px;line-height:1.6;color:#68756d;">Al entrar, VendeMás te pedirá crear una contraseña propia. No compartas esta clave temporal. Si no esperabas la invitación, contacta a quien administra tu negocio.</p>
          </td></tr>
          <tr><td style="padding:16px 30px;background:#f8faf8;border-top:1px solid #e8ede9;border-radius:0 0 12px 12px;color:#68756d;font-size:12px;line-height:1.5;">
            VendeMás · Información clara para decidir mejor en tu negocio.
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
      },
    },
  },
  // plataforma = el equipo de VendeMás: aprueba negocios nuevos (no ve las ventas de nadie)
  groups: ["plataforma", "administradores", "colaboradores"],
});
