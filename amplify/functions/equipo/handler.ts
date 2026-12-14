// =====================================================================
// equipo · Las personas de UN negocio (solo su administrador)
// ---------------------------------------------------------------------
//   GET  /equipo                  quién tiene acceso a mi negocio y su rol
//   POST /equipo                  invitar a un colaborador { correo, nombre }
//   POST /equipo/{sub}/retirar    retirar a un colaborador (ya no puede entrar)
// Cada administrador solo ve y cambia SU equipo (TablaMiembros, índice porNegocio).
// En la demo pública se puede ver, pero no invitar ni retirar.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";
import { Miembro, negocioDelUsuario } from "../compartido/negocio";
import { CORREO_VALIDO, UsuarioYaExiste, crearMiembro, retirarMiembro } from "../compartido/usuarios";
import { dominioRecibeCorreos } from "../compartido/correo";
import { exigirTerminos } from "../compartido/terminos";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const MAXIMO_COLABORADORES = 20;

// Personas del negocio en la demo (no son usuarios reales)
const EQUIPO_DEMO = [
  { sub: "demo-1", correo: "demo-admin@vendemas.example", nombre: "Administrador demo", rol: "administrador", estado: "activo" },
  { sub: "demo-2", correo: "demo-colaborador@vendemas.example", nombre: "Colaborador demo", rol: "colaborador", estado: "activo" },
];

async function personasDelNegocio(negocioId: string) {
  const resultado = await dynamo.send(new QueryCommand({
    TableName: process.env.TABLA_MIEMBROS,
    IndexName: "porNegocio",
    KeyConditionExpression: "negocio_id = :negocio",
    ExpressionAttributeValues: { ":negocio": negocioId },
  }));
  return (resultado.Items ?? []).map((p) => ({
    sub: String(p.sub), correo: String(p.correo ?? ""), nombre: String(p.nombre ?? ""),
    rol: String(p.rol), estado: String(p.estado ?? "activo"), creadoEn: p.creadoEn,
  }));
}

async function invitar(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  const datos = leerCuerpoJson(evento);
  const correo = String(datos.correo ?? "").trim().toLowerCase().slice(0, 120);
  const nombre = String(datos.nombre ?? "").trim().slice(0, 80);
  const errores: Record<string, string> = {};
  if (!CORREO_VALIDO.test(correo)) errores.correo = "Escribe un correo válido";
  if (nombre.length < 2) errores.nombre = "Escribe el nombre de la persona";
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });
  // La clave temporal llega por correo: si el dominio no recibe correos, la persona nunca podría entrar
  if (await dominioRecibeCorreos(correo) === "no_recibe") {
    return responder(400, { error: "Revisa los campos marcados", errores: { correo: `El dominio "${correo.split("@")[1]}" no recibe correos. ¿Lo escribiste bien?` } });
  }
  if (miembro.esDemo) return responder(200, { modo_demo: true, aviso: "Modo demo: en un negocio real, a esta persona le llegaría un correo con su clave temporal." });

  const activos = (await personasDelNegocio(miembro.negocioId)).filter((p) => p.rol === "colaborador" && p.estado === "activo");
  if (activos.length >= MAXIMO_COLABORADORES) return responderError(400, `Máximo ${MAXIMO_COLABORADORES} colaboradores por negocio`);

  try {
    await crearMiembro({ correo, nombre, rol: "colaborador", negocioId: miembro.negocioId, invitadoPor: miembro.sub });
  } catch (error) {
    if (error instanceof UsuarioYaExiste) return responderError(409, "Ya existe un usuario con ese correo");
    throw error;
  }
  registrar("info", "colaborador_invitado", { negocio: miembro.negocioId });
  return responder(201, { invitado: true, aviso: "Le llegará un correo con su clave temporal." });
}

async function retirar(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  const sub = evento.pathParameters?.sub ?? "";
  if (miembro.esDemo) return responder(200, { modo_demo: true, aviso: "Modo demo: no se retira a nadie." });
  if (sub === miembro.sub) return responderError(400, "No puedes retirarte a ti mismo");

  // Solo se puede retirar a un colaborador de MI negocio
  const persona = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_MIEMBROS, Key: { sub } }))).Item;
  if (!persona || persona.negocio_id !== miembro.negocioId) return responderError(404, "Esa persona no está en tu equipo");
  if (persona.rol !== "colaborador") return responderError(400, "Solo se pueden retirar colaboradores");

  await retirarMiembro(sub, String(persona.correo));
  registrar("info", "colaborador_retirado", { negocio: miembro.negocioId });
  return responder(200, { retirado: true });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  // 1. Solo el administrador maneja el equipo, y solo el de SU negocio
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");

  try {
    if (evento.routeKey === "GET /equipo") {
      const personas = miembro.esDemo ? EQUIPO_DEMO : await personasDelNegocio(miembro.negocioId);
      return responder(200, { personas, yo: miembro.sub });
    }
    // Invitar o retirar personas exige haber aceptado los términos
    if (evento.routeKey !== "GET /equipo") {
      const bloqueo = await exigirTerminos(evento, miembro);
      if (bloqueo) return bloqueo;
    }
    if (evento.routeKey === "POST /equipo") return await invitar(evento, miembro);
    if (evento.routeKey === "POST /equipo/{sub}/retirar") return await retirar(evento, miembro);
    return responderError(404, "Ruta no encontrada");
  } catch (error) {
    if (error instanceof SyntaxError || (error as Error).message === "no es un objeto") return responderError(400, "El cuerpo debe ser JSON");
    registrar("error", "equipo_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos completar la operación con tu equipo. Intenta de nuevo.");
  }
};
