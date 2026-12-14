// =====================================================================
// negocio.ts · ¿De qué negocio es quien hace la petición?
// ---------------------------------------------------------------------
// VendeMás atiende a MUCHOS negocios. Cada uno ve SOLO sus datos.
// Regla de oro: el negocio SIEMPRE se averigua en el servidor (aquí),
// nunca se confía en algo que mande el navegador.
//
//   1. API Gateway ya revisó el token de Cognito.
//   2. Del token sacamos el "sub" (el id único del usuario).
//   3. En la tabla TablaMiembros buscamos: sub -> negocio_id.
//   4. Las cuentas de la demo pública siempre son del negocio "demo".
//
// El rol (administrador, colaborador, plataforma) sale de los grupos
// de Cognito, que van firmados dentro del token.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { esCuentaDemo, gruposDelUsuario, GRUPO_ADMIN, GRUPO_COLABORADOR } from "./roles";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const GRUPO_PLATAFORMA = "plataforma";
export const NEGOCIO_DEMO = "demo";

// Formato de los id de negocio: "demo" o "n-" + 8 letras/números en minúscula.
// Se valida SIEMPRE antes de usarlo en una ruta de S3 o en un SQL (evita inyección).
export const ID_NEGOCIO_VALIDO = /^(demo|n-[a-z0-9]{8})$/;

export type Rol = "plataforma" | "administrador" | "colaborador";

export type Miembro = {
  sub: string;
  negocioId: string;
  rol: Rol;
  esDemo: boolean;
  correo: string;
  aceptoTerminosVersion?: string;
};

// Rol según los grupos de Cognito (si alguien tuviera varios, gana el de más permisos)
export function rolDelUsuario(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Rol | null {
  const grupos = gruposDelUsuario(evento);
  if (grupos.includes(GRUPO_PLATAFORMA)) return "plataforma";
  if (grupos.includes(GRUPO_ADMIN)) return "administrador";
  if (grupos.includes(GRUPO_COLABORADOR)) return "colaborador";
  return null;
}

export function esPlataforma(evento: APIGatewayProxyEventV2WithJWTAuthorizer): boolean {
  return rolDelUsuario(evento) === "plataforma";
}

// Admin VendeMás de DEMOSTRACIÓN: la cuenta del jurado (demo-vendemas@vendemas.example).
// Es un Admin real (grupo "plataforma"), pero su acceso es público (botón en el login), así que
// ve todo con los datos de contacto reales ocultos y solo cambia datos de ejemplo (demo: true).
// Nadie más puede tener un correo @vendemas.example: ese dominio no recibe el código de registro.
export const DOMINIO_DEMO = "@vendemas.example";
export const TEXTO_OCULTO = "Oculto en la cuenta demo";
export function esAdminDemo(evento: APIGatewayProxyEventV2WithJWTAuthorizer): boolean {
  const correo = String(evento.requestContext?.authorizer?.jwt?.claims?.email ?? "").toLowerCase();
  return esPlataforma(evento) && correo.endsWith(DOMINIO_DEMO);
}

export function subDelUsuario(evento: APIGatewayProxyEventV2WithJWTAuthorizer): string {
  return String(evento.requestContext?.authorizer?.jwt?.claims?.sub ?? "");
}

// Memoria de 5 minutos: una Lambda "caliente" no vuelve a leer DynamoDB en cada petición
const memoria = new Map<string, { miembro: Miembro | null; leidoEn: number }>();
const CINCO_MINUTOS = 5 * 60 * 1000;

// Devuelve el miembro (negocio + rol) o null si el usuario no pertenece a ningún negocio.
export async function negocioDelUsuario(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<Miembro | null> {
  const sub = subDelUsuario(evento);
  const rol = rolDelUsuario(evento);
  const correo = String(evento.requestContext?.authorizer?.jwt?.claims?.email ?? "");
  if (!sub || !rol || rol === "plataforma") return null; // el equipo VendeMás no es de ningún negocio

  // 1. Cuentas de la demo pública: negocio "demo" (no necesitan fila en la tabla)
  if (esCuentaDemo(evento)) return { sub, negocioId: NEGOCIO_DEMO, rol, esDemo: true, correo };

  // 2. ¿Ya lo leímos hace poco?
  const guardado = memoria.get(sub);
  if (guardado && Date.now() - guardado.leidoEn < CINCO_MINUTOS) {
    return guardado.miembro && (await negocioSuspendido(guardado.miembro.negocioId)) ? null : guardado.miembro;
  }

  // 3. Buscar en TablaMiembros
  const respuesta = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_MIEMBROS, Key: { sub } }));
  const fila = respuesta.Item;
  const valido = fila && fila.estado !== "retirado" && ID_NEGOCIO_VALIDO.test(String(fila.negocio_id));
  const miembro: Miembro | null = valido
    ? { sub, negocioId: String(fila.negocio_id), rol, esDemo: false, correo, aceptoTerminosVersion: fila.acepto_terminos_version }
    : null;
  memoria.set(sub, { miembro, leidoEn: Date.now() });
  // 4. Si el Admin VendeMás suspendió el negocio, nadie de él puede usar la API
  return miembro && (await negocioSuspendido(miembro.negocioId)) ? null : miembro;
}

// ¿El negocio está suspendido? Se consulta en CADA petición (sin memoria) para que suspender
// aplique de inmediato. Es una lectura de una sola fila: rápida y barata.
export async function negocioSuspendido(negocioId: string): Promise<boolean> {
  const respuesta = await dynamo.send(new GetCommand({
    TableName: process.env.TABLA_NEGOCIOS, Key: { negocio_id: negocioId }, ProjectionExpression: "estado",
  }));
  return respuesta.Item?.estado === "suspendido";
}

// Olvida lo guardado en memoria (por ejemplo, después de aceptar los términos)
export function olvidarMiembro(sub: string) {
  memoria.delete(sub);
}

// ---------- Negocios (TablaNegocios) ----------

const NOMBRE_DEMO = "Tienda Doña Carmen (demo)";

// Nombre del negocio para mostrar (acciones, menú, asistente)
export async function nombreDelNegocio(negocioId: string): Promise<string> {
  if (negocioId === NEGOCIO_DEMO) return NOMBRE_DEMO;
  const respuesta = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_NEGOCIOS, Key: { negocio_id: negocioId } }));
  return String(respuesta.Item?.nombre ?? "Mi negocio");
}

// Los negocios que EventBridge precalienta cada madrugada: la demo + los activos (máximo 20, cuida costos)
export async function negociosActivos(): Promise<string[]> {
  const respuesta = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_NEGOCIOS, Limit: 100 }));
  const activos = (respuesta.Items ?? [])
    .filter((negocio) => negocio.estado === "activo" && ID_NEGOCIO_VALIDO.test(String(negocio.negocio_id)))
    .map((negocio) => String(negocio.negocio_id));
  return [NEGOCIO_DEMO, ...activos].slice(0, 20);
}
