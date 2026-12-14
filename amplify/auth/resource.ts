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
      },
    },
  },
  // plataforma = el equipo de VendeMás: aprueba negocios nuevos (no ve las ventas de nadie)
  groups: ["plataforma", "administradores", "colaboradores"],
});
