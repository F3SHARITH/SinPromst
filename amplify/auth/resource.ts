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

// ---------- Diseño de los correos que envía Cognito ----------
// Cognito permite HTML en el cuerpo del correo. Los programas de correo (Gmail, Outlook)
// solo respetan estilos "en línea" y tablas, por eso se arma así y no con CSS moderno.
// Colores de la marca: verde tienda, naranja cálido y papel crema (iguales a la app).
const PAGINA = "https://main.d2i5vkwjn22ek7.amplifyapp.com";
const fuente = "font-family:Arial,Helvetica,sans-serif;";

export function plantillaCorreo(datos: { aviso: string; titulo: string; parrafos: string[]; destacado: string; nota: string; boton?: string; destacadoTexto?: boolean }): string {
  const parrafos = datos.parrafos
    .map((texto) => `<p style="${fuente}margin:0 0 14px;font-size:16px;line-height:24px;color:#24211b;">${texto}</p>`)
    .join("");
  const boton = datos.boton
    ? `<tr><td align="center" style="padding:6px 32px 26px;"><a href="${PAGINA}/entrar" style="${fuente}display:inline-block;background:#10804c;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:14px 28px;border-radius:10px;">${datos.boton}</a></td></tr>`
    : "";
  return [
    `<div style="display:none;max-height:0;overflow:hidden;">${datos.aviso}</div>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1e7;padding:24px 12px;"><tr><td align="center">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fffdf8;border:1px solid #e8e0cf;border-radius:14px;overflow:hidden;">`,
    // 1. Franja oscura con la marca (como el menú de la app)
    `<tr><td style="background:#10291c;padding:18px 32px;${fuente}font-size:22px;font-weight:bold;color:#ffffff;">Vende<span style="color:#f6a54a;">Más</span></td></tr>`,
    // 2. Título y texto
    `<tr><td style="padding:28px 32px 4px;"><h1 style="${fuente}margin:0 0 16px;font-size:22px;line-height:28px;color:#0b5a36;">${datos.titulo}</h1>${parrafos}</td></tr>`,
    // 3. Lo importante, grande y fácil de copiar (el código o los datos de ingreso)
    `<tr><td align="center" style="padding:4px 32px 24px;"><div style="background:#fdebd3;border:1px dashed #e07a1a;border-radius:12px;padding:18px 20px;${fuente}${datos.destacadoTexto ? "font-size:20px;letter-spacing:1px;" : "font-size:30px;letter-spacing:6px;"}font-weight:bold;color:#24211b;word-break:break-all;">${datos.destacado}</div></td></tr>`,
    boton,
    // 4. Nota de seguridad y pie
    `<tr><td style="padding:0 32px 24px;${fuente}font-size:13px;line-height:20px;color:#5c574c;">${datos.nota}</td></tr>`,
    `<tr><td style="background:#efe6d3;padding:14px 32px;${fuente}font-size:12px;line-height:18px;color:#5c574c;">VendeMás · ventas más claras para tu negocio · <a href="${PAGINA}" style="color:#0b5a36;">${PAGINA.replace("https://", "")}</a></td></tr>`,
    `</table></td></tr></table>`,
  ].join("");
}

export const auth = defineAuth({
  loginWith: {
    email: {
<<<<<<< HEAD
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
=======
      // El correo del código (registro y "¿Olvidaste tu contraseña?"), en español y con la marca
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Tu código de VendeMás",
      verificationEmailBody: (crearCodigo) => plantillaCorreo({
        aviso: "Escribe este código en VendeMás para continuar.",
        titulo: "Tu código de verificación",
        parrafos: [
          "Hola. Escribe este código en la página de VendeMás para comprobar que este correo es tuyo.",
          "Sirve para <b>terminar de crear tu negocio</b> o para <b>crear una contraseña nueva</b>.",
        ],
        destacado: crearCodigo(),
        nota: "El código vence pronto. Si no pediste nada en VendeMás, ignora este correo: nadie puede entrar sin tu contraseña.",
      }),
      // El correo de invitación (empleados que invita el dueño y negocios aprobados por el Admin)
      userInvitation: {
        emailSubject: "Te invitaron a VendeMás",
        emailBody: (usuario, codigo) => plantillaCorreo({
          aviso: "Ya tienes cuenta en VendeMás. Entra con tu clave temporal.",
          titulo: "¡Bienvenido a VendeMás!",
          parrafos: [
            "Ya tienes una cuenta en VendeMás. Entra con tu correo y esta <b>clave temporal</b>:",
            `Tu usuario: <b>${usuario()}</b>`,
          ],
          destacado: codigo(),
          destacadoTexto: true, // una clave se copia mejor sin espacios entre letras
          boton: "Entrar a VendeMás",
          nota: "Al entrar por primera vez te pediremos crear tu propia contraseña. La clave temporal vence en 7 días.",
        }),
>>>>>>> e0a1c7ccc5eac65de931f409719283155d007d41
      },
    },
  },
  // plataforma = el equipo de VendeMás: aprueba negocios nuevos (no ve las ventas de nadie)
  groups: ["plataforma", "administradores", "colaboradores"],
});
