// =====================================================================
// cuenta · Todo lo de "mi cuenta" y "mi negocio" que no es de ventas
// ---------------------------------------------------------------------
//   GET    /yo                quién soy: rol, negocio y si ya aceptó los términos
//   POST   /terminos/aceptar  guarda la aceptación (versión y fecha) · Ley 1581 de 2012
//   GET    /negocio/estado    la guía de primer uso: qué pasos ya cumplió el negocio
//   DELETE /negocio/datos     "Borrar mis datos" (derecho de supresión, solo administrador)
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, DeleteCommand, GetCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";
import { Miembro, negocioDelUsuario, negocioSuspendido, nombreDelNegocio, olvidarMiembro, rolDelUsuario, subDelUsuario, esAdminDemo } from "../compartido/negocio";
import { borrarArchivosDelNegocio, leerTabla, resumenVentas } from "../compartido/archivos-negocio";
import { borrarCajaDelNegocio } from "../caja/turnos";
// La versión vigente de los términos vive en compartido/terminos.ts (una sola fuente para toda la API).
// Si cambia el texto de los términos, se sube esa versión y todos deben aceptarlos de nuevo.
import { VERSION_TERMINOS } from "../compartido/terminos";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const DIAS_PARA_ACCIONES = 14; // con 2 semanas de ventas ya salen patrones confiables

// ---------- GET /yo ----------
async function yo(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const rol = rolDelUsuario(evento);
  const sub = subDelUsuario(evento);
  const miembro = await negocioDelUsuario(evento);

  // La aceptación de términos se guarda por usuario (también para el equipo VendeMás)
  const fila = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_MIEMBROS, Key: { sub } }))).Item;
  // Las cuentas demo (dueño, empleado y Admin del jurado) son compartidas: aceptan por visita
  const cuentaDemo = Boolean(miembro?.esDemo) || esAdminDemo(evento);
  const aceptada = cuentaDemo ? false : fila?.acepto_terminos_version === VERSION_TERMINOS;

  return responder(200, {
    rol,
    negocio_id: miembro?.negocioId ?? null,
    negocio_nombre: miembro ? await nombreDelNegocio(miembro.negocioId) : null,
    es_demo: cuentaDemo,
    // Tiene negocio pero el Admin VendeMás lo suspendió (la pantalla muestra el aviso)
    negocio_suspendido: !miembro && Boolean(fila?.negocio_id) && (await negocioSuspendido(String(fila?.negocio_id))),
    terminos: { version_vigente: VERSION_TERMINOS, aceptada },
  });
}

// ---------- POST /terminos/aceptar ----------
async function aceptarTerminos(evento: APIGatewayProxyEventV2WithJWTAuthorizer) {
  const datos = leerCuerpoJson(evento);
  if (datos.version !== VERSION_TERMINOS) return responderError(400, "Esa no es la versión vigente de los términos");
  const miembro = await negocioDelUsuario(evento);
  // Las cuentas demo son compartidas: la aceptación vale solo para esa visita (no se guarda)
  if (miembro?.esDemo || esAdminDemo(evento)) return responder(200, { aceptada: true, modo_demo: true });

  const sub = subDelUsuario(evento);
  const fecha = new Date().toISOString();
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_MIEMBROS,
    Key: { sub },
    UpdateExpression: "SET acepto_terminos_version = :version, acepto_terminos_en = :fecha",
    ExpressionAttributeValues: { ":version": VERSION_TERMINOS, ":fecha": fecha },
  }));
  olvidarMiembro(sub);
  registrar("info", "terminos_aceptados", { version: VERSION_TERMINOS });
  return responder(200, { aceptada: true, version: VERSION_TERMINOS, fecha });
}

// ---------- GET /negocio/estado ----------
async function estado(miembro: Miembro) {
  // 1. Todo al mismo tiempo: datos del negocio, productos, clientes, ventas y equipo
  const [config, productos, clientes, ventas, equipo] = await Promise.all([
    dynamo.send(new GetCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: `${miembro.negocioId}#negocio` } })),
    leerTabla("productos", miembro.negocioId),
    leerTabla("clientes", miembro.negocioId),
    resumenVentas(miembro.negocioId),
    miembro.esDemo ? Promise.resolve({ Count: 1 }) : dynamo.send(new QueryCommand({
      TableName: process.env.TABLA_MIEMBROS,
      IndexName: "porNegocio",
      KeyConditionExpression: "negocio_id = :negocio",
      FilterExpression: "rol = :rol",
      ExpressionAttributeValues: { ":negocio": miembro.negocioId, ":rol": "colaborador" },
    })),
  ]);

  // 2. Los 5 pasos de la guía de primer uso
  const pasos = [
    { id: "negocio", titulo: "Completa los datos de tu negocio", hecho: miembro.esDemo || Boolean(config.Item), ruta: "/app/negocio" },
    { id: "productos", titulo: "Carga tus productos", hecho: productos.length > 0, cantidad: productos.length, ruta: "/app/cargar-datos?tipo=productos" },
    { id: "clientes", titulo: "Carga tus clientes", hecho: clientes.length > 0, cantidad: clientes.length, ruta: "/app/cargar-datos?tipo=clientes" },
    { id: "ventas", titulo: "Registra o carga tus ventas", hecho: ventas.ventas > 0, cantidad: ventas.ventas, ruta: "/app/caja" },
    { id: "equipo", titulo: "Invita a tu colaborador", hecho: (equipo.Count ?? 0) > 0, ruta: "/app/equipo" },
  ];
  return responder(200, {
    pasos,
    completos: pasos.filter((p) => p.hecho).length,
    dias_con_ventas: ventas.dias,
    dias_necesarios: DIAS_PARA_ACCIONES,
    listo_para_acciones: ventas.dias >= DIAS_PARA_ACCIONES,
  });
}

// Borra de una tabla de DynamoDB las filas cuya clave empieza por el negocio
async function borrarPorPrefijo(tabla: string | undefined, campo: string, prefijo: string): Promise<number> {
  const resultado = await dynamo.send(new ScanCommand({
    TableName: tabla,
    FilterExpression: "begins_with(#campo, :prefijo)",
    ExpressionAttributeNames: { "#campo": campo },
    ExpressionAttributeValues: { ":prefijo": prefijo },
  }));
  for (const item of resultado.Items ?? []) {
    await dynamo.send(new DeleteCommand({ TableName: tabla, Key: { [campo]: item[campo] } }));
  }
  return resultado.Items?.length ?? 0;
}

// ---------- DELETE /negocio/datos ----------
async function borrarMisDatos(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
  if (miembro.esDemo) return responderError(403, "Los datos de la demo no se pueden borrar");

  // Doble confirmación: hay que escribir el nombre exacto del negocio
  const nombre = await nombreDelNegocio(miembro.negocioId);
  const confirmacion = String(leerCuerpoJson(evento).confirmacion ?? "").trim();
  if (confirmacion.toLowerCase() !== nombre.toLowerCase()) return responderError(400, `Escribe exactamente "${nombre}" para confirmar`);

  // 1. Archivos en S3 (ventas, productos, clientes, chats)  2. Datos del negocio y cachés en DynamoDB
  const archivos = await borrarArchivosDelNegocio(miembro.negocioId);
  await dynamo.send(new DeleteCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: `${miembro.negocioId}#negocio` } }));
  const caches = await borrarPorPrefijo(process.env.TABLA_CACHE, "clave", `${miembro.negocioId}#`);
  const marcas = await borrarPorPrefijo(process.env.TABLA_HECHAS, "id", `${miembro.negocioId}#`);
  const caja = await borrarCajaDelNegocio(miembro.negocioId); // 3. turnos y movimientos de caja
  // 4. La llave de "Conectar mi caja" (deja de servir)
  const integracion = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: `${miembro.negocioId}#integracion` } }))).Item;
  if (integracion?.huella) await dynamo.send(new DeleteCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: `llave#${integracion.huella}` } }));
  await dynamo.send(new DeleteCommand({ TableName: process.env.TABLA_CONFIG, Key: { clave: `${miembro.negocioId}#integracion` } }));
  registrar("info", "datos_borrados", { negocio: miembro.negocioId, archivos, caches, marcas, caja });
  return responder(200, { borrado: true, archivos, registros: caches + marcas + caja });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    if (evento.routeKey === "GET /yo") return await yo(evento);
    if (evento.routeKey === "POST /terminos/aceptar") return await aceptarTerminos(evento);

    // Las demás rutas son de un negocio
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");
    if (evento.routeKey === "GET /negocio/estado") return await estado(miembro);
    if (evento.routeKey === "DELETE /negocio/datos") return await borrarMisDatos(evento, miembro);
    return responderError(404, "Ruta no encontrada");
  } catch (error) {
    if (error instanceof SyntaxError || (error as Error).message === "no es un objeto") return responderError(400, "El cuerpo debe ser JSON");
    registrar("error", "cuenta_fallo", { ruta: evento.routeKey, mensaje: (error as Error).message });
    return responderError(502, "No pudimos completar la operación. Intenta de nuevo.");
  }
};
