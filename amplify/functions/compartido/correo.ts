// =====================================================================
// compartido/correo.ts · ¿Ese correo puede recibir mensajes?
// ---------------------------------------------------------------------
// Para saber si "ana@gmial.com" es un error de escritura, se le pregunta
// al DNS (la "guía telefónica" de internet) por el registro MX del dominio.
// El registro MX dice QUÉ servidor recibe los correos de ese dominio:
//   - gmail.com tiene MX        → el dominio sí recibe correos
//   - gmial.com no tiene MX     → nadie recibiría el correo: se rechaza
//   - el DNS no responde a tiempo → no se bloquea a la persona (se deja pasar)
// Esto NO prueba que el buzón exista (eso solo lo hace un código por correo),
// pero sí atrapa la mayoría de errores de escritura en el dominio.
// Los dominios ".example" están reservados para pruebas (RFC 2606): nadie
// puede registrarlos, así que los usamos en las pruebas automáticas.
// =====================================================================

import { resolveMx } from "node:dns/promises";

export type ResultadoDominio = "recibe" | "no_recibe" | "desconocido";

const ESPERA_MAXIMA_MS = 3000;

// true si el correo es de un dominio reservado para pruebas (no llega a nadie)
export const esCorreoDePrueba = (correo: string) => correo.toLowerCase().endsWith(".example");

export async function dominioRecibeCorreos(correo: string): Promise<ResultadoDominio> {
  if (esCorreoDePrueba(correo)) return "recibe";
  const dominio = correo.split("@")[1]?.toLowerCase() ?? "";
  if (!dominio) return "no_recibe";

  // 1. Preguntar al DNS, pero sin esperar más de 3 segundos
  const tiempoAgotado = new Promise<"tiempo">((resolver) => setTimeout(() => resolver("tiempo"), ESPERA_MAXIMA_MS));
  try {
    const respuesta = await Promise.race([resolveMx(dominio), tiempoAgotado]);
    if (respuesta === "tiempo") return "desconocido";
    // 2. Un MX vacío (o ".") significa "este dominio NO recibe correos" (RFC 7505)
    return respuesta.some((mx) => mx.exchange && mx.exchange !== ".") ? "recibe" : "no_recibe";
  } catch (error) {
    // 3. ENOTFOUND = el dominio no existe; ENODATA = existe pero no tiene MX
    const codigo = (error as { code?: string }).code;
    if (codigo === "ENOTFOUND" || codigo === "ENODATA") return "no_recibe";
    return "desconocido"; // otro problema del DNS: mejor no bloquear a la persona
  }
}
