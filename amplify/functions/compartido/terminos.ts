// =====================================================================
// compartido/terminos.ts · Los términos y la política de datos se exigen EN LA API
// ---------------------------------------------------------------------
// La pantalla ya muestra un aviso que no deja seguir sin aceptar, pero la
// seguridad no puede depender de la pantalla: alguien podría llamar a la API
// directo. Por eso las rutas que GUARDAN datos de un negocio real preguntan
// aquí y responden 403 con codigo "TERMINOS_PENDIENTES" si falta aceptarlos.
// La demo pública no se bloquea (no guarda nada de nadie).
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { Miembro, negocioDelUsuario, olvidarMiembro } from "./negocio";
import { responder } from "./respuestas";

// La versión vigente (si cambian los términos, se sube esta fecha y todos vuelven a aceptar)
export const VERSION_TERMINOS = "2026-12-13";

// Devuelve la respuesta 403 si faltan los términos, o null si puede seguir
export async function exigirTerminos(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro): Promise<APIGatewayProxyResultV2 | null> {
  if (miembro.esDemo || miembro.aceptoTerminosVersion === VERSION_TERMINOS) return null;
  // El dato puede venir de la memoria de 5 minutos: si acaba de aceptar, se vuelve a leer
  olvidarMiembro(miembro.sub);
  const actualizado = await negocioDelUsuario(evento);
  if (actualizado?.aceptoTerminosVersion === VERSION_TERMINOS) return null;
  return responder(403, {
    error: "Antes de guardar datos, acepta los términos de uso y la política de datos.",
    codigo: "TERMINOS_PENDIENTES",
  });
}
