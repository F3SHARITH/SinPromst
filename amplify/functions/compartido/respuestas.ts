// =====================================================================
// respuestas.ts · Ayudas comunes para todas las Lambdas
// ---------------------------------------------------------------------
// Así todas responden igual, como dice docs/contrato.md:
//   - éxito  -> el JSON pedido
//   - error  -> { "error": "mensaje claro" } con su código (400, 404, 500, 502)
// Los encabezados CORS los pone API Gateway (configurados en backend.ts).
// =====================================================================

import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";

// Lee el cuerpo de la petición como JSON.
//   - Sin cuerpo o cuerpo vacío ("") -> {} (así los campos opcionales funcionan)
//   - Si API Gateway lo manda en base64 (pasa con algunos tipos de contenido), primero lo decodifica
//   - Si no es JSON válido -> lanza un error (cada Lambda responde 400)
export function leerCuerpoJson(evento: APIGatewayProxyEventV2): Record<string, unknown> {
  if (!evento.body) return {};
  const texto = evento.isBase64Encoded ? Buffer.from(evento.body, "base64").toString("utf8") : evento.body;
  if (!texto.trim()) return {};
  const datos = JSON.parse(texto);
  // Solo aceptamos un objeto { ... }; un número o una lista no sirven
  if (typeof datos !== "object" || datos === null || Array.isArray(datos)) throw new Error("no es un objeto");
  return datos;
}

export function responder(codigo: number, cuerpo: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode: codigo,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(cuerpo),
  };
}

export function responderError(codigo: number, mensaje: string): APIGatewayProxyResultV2 {
  return responder(codigo, { error: mensaje });
}

// Log en una sola línea JSON (Clase 8): nivel + evento + datos útiles.
// Nunca se deben enviar aquí nombres, contraseñas, tokens ni textos de chats.
export function registrar(nivel: "info" | "warn" | "error", evento: string, datos: Record<string, unknown> = {}) {
  const linea = JSON.stringify({ nivel, evento, ...datos });
  if (nivel === "error") console.error(linea);
  else console.log(linea);
}
