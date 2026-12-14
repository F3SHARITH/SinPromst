// =====================================================================
// solicitudes · Negocios que quieren usar VendeMás
// ---------------------------------------------------------------------
//   POST /solicitudes                 (pública)    guarda una solicitud del formulario del inicio
//   GET  /solicitudes                 (plataforma) lista las solicitudes recibidas
//   POST /solicitudes/{id}/aprobar    (plataforma) crea el negocio y a su administrador
//   POST /solicitudes/{id}/rechazar   (plataforma) la marca como rechazada
//   GET  /plataforma/negocios         (plataforma) los negocios que ya usan VendeMás
//   POST /plataforma/negocios/{id}/estado (plataforma) suspender o reactivar un negocio
//   GET  /plataforma/resumen          (plataforma) Panel de control: negocios, registros,
//                                     alarmas de CloudWatch y gasto del mes (AWS Budgets)
//   POST /negocio/registrar           (cuenta recién creada con SignUp + código) crea SU negocio
//                                     al instante si cumple los requisitos, o lo deja en revisión
// "plataforma" = el equipo de VendeMás. Un administrador de un negocio NO ve
// las solicitudes de otros negocios (eso sería una fuga de datos).
// El equipo VendeMás tampoco ve las ventas de ningún negocio: solo los da de alta.
// Defensas contra abuso del POST público:
//   - valida cada campo y su tamaño, y exige aceptar los términos
//   - "sitio_web" es un campo trampa invisible: si viene lleno, era un robot
//   - API Gateway la limita a 1 petición por segundo
//   - cada solicitud se borra sola a los 60 días (TTL)
//   - el servidor revisa que el dominio del correo SÍ reciba correos (registro MX)
// APROBACIÓN AUTOMÁTICA: si la solicitud cumple los REQUISITOS, el negocio se crea solo y al
// dueño le llega su clave temporal de inmediato. Requisitos:
//   1. Correo real y propio: el dominio recibe correos, no es de prueba (.example) y no hay
//      otra cuenta con ese correo. (La clave temporal llega a ESE correo: si no es suyo, no entra.)
//   2. Celular colombiano: 10 dígitos que empiezan por 3.
//   3. Ciudad y dirección del negocio.
// Si algo no se puede confirmar, la solicitud queda PENDIENTE para revisión manual del Admin,
// con la lista de lo que falló. Una misma persona no puede dejar varias solicitudes abiertas.
// Al llegar una solicitud nueva, el equipo VendeMás recibe un correo de aviso
// (tema SNS "TemaSolicitudes"). Si el aviso falla, la solicitud igual se guarda.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { randomBytes, randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { PublishCommand, SNSClient } from "@aws-sdk/client-sns";
import { AdminAddUserToGroupCommand, CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { CloudWatchClient, DescribeAlarmsCommand } from "@aws-sdk/client-cloudwatch";
import { BudgetsClient, DescribeBudgetsCommand } from "@aws-sdk/client-budgets";
import { DescribeParametersCommand, SSMClient } from "@aws-sdk/client-ssm";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdminDemo, esPlataforma, subDelUsuario, TEXTO_OCULTO } from "../compartido/negocio";
import { CORREO_VALIDO, UsuarioYaExiste, crearMiembro } from "../compartido/usuarios";
import { dominioRecibeCorreos, esCorreoDePrueba } from "../compartido/correo";
import { VERSION_TERMINOS } from "../compartido/terminos"; // una sola fuente para toda la API

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sns = new SNSClient({});
const cognito = new CognitoIdentityProviderClient({});
const cloudwatch = new CloudWatchClient({});
const presupuestos = new BudgetsClient({ region: "us-east-1" }); // AWS Budgets se consulta en us-east-1
const TIPOS = ["tienda", "minimercado", "cadena", "otro"];
const NOMBRE_TIPO: Record<string, string> = { tienda: "Tienda de barrio", minimercado: "Minimercado", cadena: "Cadena", otro: "Otro" };
const SESENTA_DIAS = 60 * 24 * 60 * 60;

// Recorta y limpia un texto; devuelve "" si no viene
const texto = (valor: unknown, maximo: number) => String(valor ?? "").trim().slice(0, maximo);

// 1. Revisar los datos del formulario. Devuelve los errores por campo.
function validar(datos: Record<string, unknown>) {
  const solicitud = {
    nombre: texto(datos.nombre, 80),
    negocio: texto(datos.negocio, 100),
    tipo: texto(datos.tipo, 20),
    correo: texto(datos.correo, 120).toLowerCase(),
    sedes: Number(datos.sedes ?? 1),
    mensaje: texto(datos.mensaje, 500),
    // Celular: se quitan espacios, guiones y el +57 (queda 3XXXXXXXXX)
    celular: String(datos.celular ?? "").replace(/[\s()-]/g, "").replace(/^\+?57/, "").slice(0, 15),
    ciudad: texto(datos.ciudad, 60),
    direccion: texto(datos.direccion, 120),
  };
  const errores: Record<string, string> = {};
  if (solicitud.nombre.length < 2) errores.nombre = "Escribe tu nombre";
  if (solicitud.negocio.length < 2) errores.negocio = "Escribe el nombre de tu negocio";
  if (!TIPOS.includes(solicitud.tipo)) errores.tipo = "Elige el tipo de negocio";
  if (!CORREO_VALIDO.test(solicitud.correo)) errores.correo = "Escribe un correo válido";
  if (!Number.isInteger(solicitud.sedes) || solicitud.sedes < 1 || solicitud.sedes > 500) errores.sedes = "Las sedes van de 1 a 500";
  if (!/^3\d{9}$/.test(solicitud.celular)) errores.celular = "Celular de 10 dígitos que empiece por 3";
  if (solicitud.ciudad.length < 3) errores.ciudad = "Escribe la ciudad o municipio del negocio";
  if (solicitud.direccion.length < 5) errores.direccion = "Escribe la dirección del negocio";
  if (datos.acepta_terminos !== true) errores.acepta_terminos = "Debes aceptar los términos y la política de datos";
  return { solicitud, errores };
}

async function crear(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  let datos: Record<string, unknown>;
  try {
    datos = leerCuerpoJson(evento);
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }

  // Campo trampa: una persona no lo ve, un robot lo llena. Se responde "ok" sin guardar nada.
  if (texto(datos.sitio_web, 200)) return responder(201, { recibida: true });

  const { solicitud, errores } = validar(datos);
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });

  // 2. ¿El dominio del correo recibe correos? (atrapa errores como "gmial.com")
  const dominio = await dominioRecibeCorreos(solicitud.correo);
  if (dominio === "no_recibe") {
    return responder(400, {
      error: "Revisa los campos marcados",
      errores: { correo: `El dominio "${solicitud.correo.split("@")[1]}" no recibe correos. ¿Lo escribiste bien?` },
    });
  }

  // 3. ¿Ya hay una solicitud de este correo? Una sola abierta por persona.
  //    El mensaje no dice si el correo tiene cuenta (así nadie averigua correos ajenos).
  const anteriores = await solicitudesDelCorreo(solicitud.correo);
  if (anteriores.some((a) => a.estado === "pendiente")) {
    return responder(200, { recibida: true, aprobada_automaticamente: false, mensaje: "Ya tenemos una solicitud con este correo y la estamos revisando." });
  }
  if (anteriores.some((a) => a.estado === "aprobada")) {
    return responder(200, { recibida: true, aprobada_automaticamente: false, mensaje: "Si este correo ya tiene cuenta, entra con él o usa \"¿Olvidaste tu contraseña?\"." });
  }

  // 4. Los requisitos (celular, ciudad y dirección ya se validaron arriba)
  const requisitos = [
    { requisito: "correo_real", cumple: dominio === "recibe" && !esCorreoDePrueba(solicitud.correo),
      detalle: esCorreoDePrueba(solicitud.correo) ? "Correo de prueba (.example)" : dominio === "recibe" ? "El dominio recibe correos" : "No se pudo confirmar el dominio a tiempo" },
    { requisito: "celular", cumple: true, detalle: "Celular colombiano válido" },
    { requisito: "ubicacion", cumple: true, detalle: `${solicitud.ciudad} · ${solicitud.direccion}` },
  ];

  // 5. Guardar la solicitud (se borra sola a los 60 días), con la versión de términos que aceptó
  const item: Record<string, unknown> = {
    id: randomUUID(), ...solicitud, estado: "pendiente", requisitos,
    acepto_terminos_version: VERSION_TERMINOS, recibidaEn: new Date().toISOString(),
    expira: Math.floor(Date.now() / 1000) + SESENTA_DIAS,
  };
  await dynamo.send(new PutCommand({ TableName: process.env.TABLA_SOLICITUDES, Item: item }));
  registrar("info", "solicitud_recibida", { tipo: solicitud.tipo, sedes: solicitud.sedes }); // sin datos personales

  // 6. ¿Cumple todo? Se aprueba sola. Si algo falla al crearla, queda para revisión manual.
  let aprobada = false;
  if (requisitos.every((r) => r.cumple)) {
    try {
      await aprobarGuardada(item, "automatico");
      aprobada = true;
    } catch (error) {
      const motivo = error instanceof UsuarioYaExiste ? "Ya existe una cuenta con ese correo" : "Falló la aprobación automática";
      registrar(error instanceof UsuarioYaExiste ? "info" : "error", "aprobacion_automatica_no", { motivo });
      await dynamo.send(new UpdateCommand({
        TableName: process.env.TABLA_SOLICITUDES, Key: { id: item.id },
        UpdateExpression: "SET motivo_revision = :m", ExpressionAttributeValues: { ":m": motivo },
      }));
      item.motivo_revision = motivo;
    }
  } else {
    item.motivo_revision = requisitos.filter((r) => !r.cumple).map((r) => r.detalle).join(" · ");
    await dynamo.send(new UpdateCommand({
      TableName: process.env.TABLA_SOLICITUDES, Key: { id: item.id },
      UpdateExpression: "SET motivo_revision = :m", ExpressionAttributeValues: { ":m": item.motivo_revision },
    }));
  }

  // 7. Avisar al equipo VendeMás por correo (las solicitudes de prueba ".example" no avisan)
  if (!esCorreoDePrueba(solicitud.correo)) await avisarSolicitudNueva(solicitud, aprobada, String(item.motivo_revision ?? ""));
  return responder(201, {
    recibida: true, aprobada_automaticamente: aprobada,
    mensaje: aprobada
      ? `¡Listo! Tu negocio ya está creado. Revisa ${solicitud.correo}: te enviamos tu clave temporal para entrar.`
      : "Recibimos tu solicitud. El equipo VendeMás la revisará y te escribirá al correo.",
  });
}

// Las solicitudes anteriores de un correo (para no dejar varias abiertas)
async function solicitudesDelCorreo(correo: string) {
  const filas: Record<string, unknown>[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await dynamo.send(new ScanCommand({
      TableName: process.env.TABLA_SOLICITUDES, ExclusiveStartKey: desde,
      FilterExpression: "correo = :c", ExpressionAttributeValues: { ":c": correo }, ProjectionExpression: "estado",
    }));
    filas.push(...(pagina.Items ?? []));
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return filas;
}

// Manda el correo de aviso por SNS. Si falla, NO se pierde la solicitud: queda en la tabla
// y se ve en la pantalla "Negocios" de la plataforma; solo se anota el error en los logs.
// Dirección pública de la app, para los enlaces de los avisos por correo
const PAGINA_VENDEMAS = "https://main.d2i5vkwjn22ek7.amplifyapp.com";

async function avisarSolicitudNueva(solicitud: ReturnType<typeof validar>["solicitud"], aprobada: boolean, motivo: string) {
  if (!process.env.TEMA_SOLICITUDES) return;
  // SNS solo envía texto plano: se ordena en bloques con títulos para leerlo de un vistazo
  const raya = "────────────────────────────";
  const lineas = [
    "VENDEMÁS · Consola del Admin",
    raya,
    aprobada ? "✅ NEGOCIO NUEVO: entró solo (cumplió los requisitos)" : "🟠 SOLICITUD POR REVISAR: no entró sola",
    raya,
    "",
    "EL NEGOCIO",
    `  Nombre:     ${solicitud.negocio}`,
    `  Tipo:       ${NOMBRE_TIPO[solicitud.tipo] ?? solicitud.tipo} · ${solicitud.sedes} sede(s)`,
    `  Ubicación:  ${solicitud.ciudad || "(sin ciudad)"} · ${solicitud.direccion || "(sin dirección)"}`,
    "",
    "QUIÉN LO REGISTRA",
    `  ${solicitud.nombre}`,
    `  ${solicitud.correo} · ${solicitud.celular || "(sin celular)"}`,
  ];
  if (!aprobada && motivo) lineas.push("", "POR QUÉ NO ENTRÓ SOLA", `  ${motivo}`);
  if (solicitud.mensaje) lineas.push("", "SU MENSAJE", `  "${solicitud.mensaje}"`);
  lineas.push("", raya, aprobada
    ? "No tienes que hacer nada. Si parece falso, suspéndelo en Negocios:"
    : "Apruébala o recházala en Solicitudes:");
  lineas.push(`${PAGINA_VENDEMAS}/app/${aprobada ? "negocios" : "admin/solicitudes"}`);
  try {
    await sns.send(new PublishCommand({
      TopicArn: process.env.TEMA_SOLICITUDES,
      // El asunto de SNS: sin saltos de línea y de máximo 100 letras
      Subject: `VendeMás: ${aprobada ? "negocio nuevo aprobado" : "solicitud por revisar"} · ${solicitud.negocio}`.replace(/\s+/g, " ").slice(0, 99),
      Message: lineas.join("\n"),
    }));
  } catch (error) {
    registrar("error", "aviso_solicitud_fallo", { motivo: (error as Error).name });
  }
}

// La cuenta demo del jurado no ve los datos de contacto de las personas reales
function ocultarContacto<T extends Record<string, unknown>>(fila: T, campos: string[]): T {
  const copia: Record<string, unknown> = { ...fila };
  for (const campo of campos) if (copia[campo]) copia[campo] = TEXTO_OCULTO;
  return copia as T;
}
const NO_ES_DEMO = (fila: Record<string, unknown>) => fila.demo !== true;
const SOLO_DEMO = "La cuenta demo solo puede cambiar datos de ejemplo. Los negocios reales los atiende el equipo VendeMás.";

async function listar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const resultado = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_SOLICITUDES, Limit: 200 }));
  const demo = esAdminDemo(evento);
  const lista = (resultado.Items ?? [])
    .map(({ expira, ...resto }) => ({ estado: "pendiente", ...resto } as Record<string, unknown>))
    .map((s) => (demo && NO_ES_DEMO(s) ? ocultarContacto(s, ["nombre", "correo", "celular", "direccion", "mensaje"]) : s))
    .sort((a, b) => String(b.recibidaEn).localeCompare(String(a.recibidaEn)));
  return responder(200, { solicitudes: lista });
}

// Un id de negocio nuevo: "n-" + 8 letras/números en minúscula (por ejemplo n-k3x9p2qa)
function nuevoIdNegocio(): string {
  const letras = "abcdefghijklmnopqrstuvwxyz0123456789";
  return `n-${[...randomBytes(8)].map((b) => letras[b % letras.length]).join("")}`;
}

async function aprobar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  // 1. La solicitud debe existir y estar pendiente
  const id = evento.pathParameters?.id ?? "";
  const solicitud = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_SOLICITUDES, Key: { id } }))).Item;
  if (!solicitud) return responderError(404, "Esa solicitud no existe");
  if (solicitud.estado && solicitud.estado !== "pendiente") return responderError(409, "Esa solicitud ya fue revisada");
  if (esAdminDemo(evento) && NO_ES_DEMO(solicitud)) return responderError(403, SOLO_DEMO);

  // 2. Crear el negocio y a su dueño (la misma función de la aprobación automática)
  try {
    const negocioId = await aprobarGuardada(solicitud, subDelUsuario(evento));
    const aviso = solicitud.demo
      ? "Negocio de ejemplo creado: no se crean cuentas ni se envían correos."
      : "Al dueño le llegará un correo con su clave temporal.";
    return responder(201, { aprobada: true, negocio_id: negocioId, aviso });
  } catch (error) {
    if (error instanceof UsuarioYaExiste) return responderError(409, "Ya existe un usuario con ese correo");
    throw error;
  }
}

// Crea el negocio y a su dueño a partir de una solicitud guardada. La usan la aprobación
// automática (aprobadoPor = "automatico") y la manual del Admin (aprobadoPor = su sub).
// Lanza UsuarioYaExiste si ya hay una cuenta con ese correo.
async function aprobarGuardada(solicitud: Record<string, unknown>, aprobadoPor: string): Promise<string> {
  // 1. El dueño unido al negocio nuevo:
  //    - si se registró solo (ya tiene cuenta y verificó su correo), se le da el rol y el negocio;
  //    - si llegó por la solicitud sin cuenta, se crea en Cognito y le llega su clave temporal.
  const negocioId = solicitud.demo ? `demo-${nuevoIdNegocio()}` : nuevoIdNegocio();
  if (solicitud.demo) {
    // Solicitud de ejemplo: solo se crea el negocio de ejemplo (ninguna cuenta, ningún correo)
  } else if (solicitud.autor_sub) {
    await unirComoDueno({
      sub: String(solicitud.autor_sub), usuario: String(solicitud.autor_usuario), correo: String(solicitud.correo),
      nombre: String(solicitud.nombre), negocioId, invitadoPor: aprobadoPor,
    });
  } else {
    await crearMiembro({ correo: String(solicitud.correo), nombre: String(solicitud.nombre), rol: "administrador", negocioId, invitadoPor: aprobadoPor });
  }

  // 2. El negocio (empieza VACÍO: sin productos, clientes ni ventas)
  const fecha = new Date().toISOString();
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_NEGOCIOS,
    Item: {
      negocio_id: negocioId, nombre: solicitud.negocio, tipo: solicitud.tipo, sedes: solicitud.sedes, estado: "activo",
      ciudad: solicitud.ciudad ?? "", direccion: solicitud.direccion ?? "", celular: solicitud.celular ?? "",
      creadoEn: fecha, aprobadoPor, origen: aprobadoPor === "automatico" ? "automatico" : "manual",
      ...(solicitud.demo ? { demo: true, personas_demo: 1 } : {}),
    },
  }));

  // 3. Marcar la solicitud (la condición evita aprobar dos veces la misma)
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Key: { id: solicitud.id },
    UpdateExpression: "SET estado = :estado, negocio_id = :negocio, revisadaEn = :fecha, aprobada_por = :por",
    ConditionExpression: "estado = :pendiente",
    ExpressionAttributeValues: { ":estado": "aprobada", ":negocio": negocioId, ":fecha": fecha, ":por": aprobadoPor === "automatico" ? "automatico" : "admin", ":pendiente": "pendiente" },
  }));
  registrar("info", "negocio_aprobado", { negocio: negocioId, tipo: solicitud.tipo, forma: aprobadoPor === "automatico" ? "automatica" : "manual" });
  return negocioId;
}

async function rechazar(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const id = evento.pathParameters?.id ?? "";
  const solicitud = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_SOLICITUDES, Key: { id } }))).Item;
  if (!solicitud) return responderError(404, "Esa solicitud no existe");
  if (esAdminDemo(evento) && NO_ES_DEMO(solicitud)) return responderError(403, SOLO_DEMO);
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_SOLICITUDES,
    Key: { id },
    UpdateExpression: "SET estado = :estado, revisadaEn = :fecha",
    ExpressionAttributeValues: { ":estado": "rechazada", ":fecha": new Date().toISOString() },
  }));
  return responder(200, { rechazada: true });
}

async function negocios(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const demo = esAdminDemo(evento);
  const resultado = await dynamo.send(new ScanCommand({ TableName: process.env.TABLA_NEGOCIOS, Limit: 200 }));
  const lista = (resultado.Items ?? []).sort((a, b) => String(b.creadoEn).localeCompare(String(a.creadoEn)));
  // Cuántas personas tiene cada negocio (índice "porNegocio" de TablaMiembros: solo cuenta)
  const conPersonas = await Promise.all(lista.map(async (n) => {
    // Los negocios de ejemplo no tienen cuentas reales: traen cuántas personas "tendrían"
    if (n.demo === true) return { ...n, personas: Number(n.personas_demo ?? 1) };
    const r = await dynamo.send(new QueryCommand({
      TableName: process.env.TABLA_MIEMBROS, IndexName: "porNegocio", Select: "COUNT",
      KeyConditionExpression: "negocio_id = :n", ExpressionAttributeValues: { ":n": n.negocio_id },
    })).catch(() => ({ Count: 0 }));
    const conContacto = demo ? ocultarContacto(n, ["celular", "direccion"]) : n;
    return { ...conContacto, personas: r.Count ?? 0 };
  }));
  return responder(200, { negocios: conPersonas });
}

// Une a una persona QUE YA TIENE CUENTA como dueña de un negocio: rol (grupo de Cognito) + fila en
// TablaMiembros (con la aceptación de términos que hizo al registrarse).
async function unirComoDueno(datos: { sub: string; usuario: string; correo: string; nombre: string; negocioId: string; invitadoPor: string }) {
  await cognito.send(new AdminAddUserToGroupCommand({ UserPoolId: process.env.USER_POOL_ID, Username: datos.usuario, GroupName: "administradores" }));
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_MIEMBROS,
    Item: {
      sub: datos.sub, negocio_id: datos.negocioId, rol: "administrador", correo: datos.correo, nombre: datos.nombre,
      estado: "activo", creadoEn: new Date().toISOString(), invitadoPor: datos.invitadoPor,
      acepto_terminos_version: VERSION_TERMINOS, acepto_terminos_en: new Date().toISOString(),
    },
  }));
}

// ---------- POST /negocio/registrar ----------
// La persona ya creó su cuenta (SignUp) y escribió el código del correo (ConfirmSignUp): por eso
// su correo está VERIFICADO (lo dice el token). Aquí se revisan los demás requisitos y, si cumple,
// el negocio se crea en este mismo momento: al refrescar su sesión ya entra como dueña.
async function registrarNegocio(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const claims = evento.requestContext?.authorizer?.jwt?.claims ?? {};
  const sub = subDelUsuario(evento);
  const usuario = String(claims["cognito:username"] ?? "");
  const correo = String(claims.email ?? "").toLowerCase();
  const verificado = String(claims.email_verified) === "true";

  // 1. ¿Ya pertenece a un negocio o ya tiene una solicitud abierta?
  const miembro = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_MIEMBROS, Key: { sub } }))).Item;
  if (miembro?.negocio_id) return responder(409, { error: "Tu cuenta ya tiene un negocio. Entra normalmente.", estado: "ya_tiene_negocio" });
  const anteriores = await solicitudesDelCorreo(correo);
  if (anteriores.some((a) => a.estado === "pendiente")) {
    return responder(200, { estado: "en_revision", mensaje: "Tu negocio está en revisión. Te escribiremos al correo." });
  }

  // 2. Validar los datos del negocio (el correo es el de la cuenta, no el que escriba el navegador)
  let datos: Record<string, unknown>;
  try { datos = leerCuerpoJson(evento); } catch { return responderError(400, "El cuerpo debe ser JSON"); }
  const { solicitud, errores } = validar({ ...datos, correo });
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });

  // 3. Requisitos: correo verificado con el código, celular colombiano, ciudad y dirección
  const requisitos = [
    { requisito: "correo_real", cumple: verificado, detalle: verificado ? "Correo verificado con código" : "El correo no está verificado" },
    { requisito: "celular", cumple: true, detalle: "Celular colombiano válido" },
    { requisito: "ubicacion", cumple: true, detalle: `${solicitud.ciudad} · ${solicitud.direccion}` },
  ];
  const item: Record<string, unknown> = {
    id: randomUUID(), ...solicitud, estado: "pendiente", requisitos, origen: "registro",
    autor_sub: sub, autor_usuario: usuario, acepto_terminos_version: VERSION_TERMINOS,
    recibidaEn: new Date().toISOString(), expira: Math.floor(Date.now() / 1000) + SESENTA_DIAS,
  };
  await dynamo.send(new PutCommand({ TableName: process.env.TABLA_SOLICITUDES, Item: item }));

  // 4. ¿Cumple? El negocio se crea YA. Si no, queda para el Admin con el motivo.
  if (requisitos.every((x) => x.cumple)) {
    const negocioId = await aprobarGuardada(item, "automatico");
    registrar("info", "negocio_registrado", { negocio: negocioId, tipo: solicitud.tipo });
    if (!esCorreoDePrueba(correo)) await avisarSolicitudNueva(solicitud, true, "");
    return responder(201, { estado: "aprobado", negocio_id: negocioId, mensaje: "¡Listo! Tu negocio ya está creado." });
  }
  const motivo = requisitos.filter((x) => !x.cumple).map((x) => x.detalle).join(" · ");
  await dynamo.send(new UpdateCommand({
    TableName: process.env.TABLA_SOLICITUDES, Key: { id: item.id },
    UpdateExpression: "SET motivo_revision = :m", ExpressionAttributeValues: { ":m": motivo },
  }));
  if (!esCorreoDePrueba(correo)) await avisarSolicitudNueva(solicitud, false, motivo);
  return responder(201, { estado: "en_revision", mensaje: "Recibimos tu negocio. El equipo VendeMás lo revisará y te escribirá al correo." });
}

// ---------- POST /plataforma/negocios/{id}/estado ----------
// Suspender: nadie de ese negocio puede usar la API (lo revisa compartido/negocio.ts).
async function cambiarEstadoNegocio(evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> {
  const negocioId = String(evento.pathParameters?.id ?? "");
  const estado = String(leerCuerpoJson(evento).estado ?? "");
  if (!["activo", "suspendido"].includes(estado)) return responderError(400, "El estado debe ser activo o suspendido");
  if (esAdminDemo(evento)) {
    const negocio = (await dynamo.send(new GetCommand({ TableName: process.env.TABLA_NEGOCIOS, Key: { negocio_id: negocioId } }))).Item;
    if (!negocio) return responderError(404, "Ese negocio no existe");
    if (NO_ES_DEMO(negocio)) return responderError(403, SOLO_DEMO);
  }
  try {
    const r = await dynamo.send(new UpdateCommand({
      TableName: process.env.TABLA_NEGOCIOS, Key: { negocio_id: negocioId },
      UpdateExpression: "SET estado = :e, estadoCambiadoEn = :f", ConditionExpression: "attribute_exists(negocio_id)",
      ExpressionAttributeValues: { ":e": estado, ":f": new Date().toISOString() }, ReturnValues: "ALL_NEW",
    }));
    registrar("info", "negocio_estado", { negocio: negocioId, estado });
    return responder(200, r.Attributes);
  } catch (error) {
    if ((error as Error).name === "ConditionalCheckFailedException") return responderError(404, "Ese negocio no existe");
    throw error;
  }
}

// ---------- GET /plataforma/uso (Uso de la plataforma, Admin VendeMás) ----------
// Para llevar el CONTROL de qué servicios usa cada empresa. Solo cuenta actividad:
// nunca devuelve montos, clientes, productos ni quién vendió (las personas se cuentan, no se nombran).
const ssm = new SSMClient({});
const SIETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

// Lee una tabla completa (por páginas). Son tablas pequeñas: la de un hackathon cabe de sobra.
async function leerTodo(tabla: string | undefined, opciones: Record<string, unknown> = {}) {
  const filas: Record<string, unknown>[] = [];
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await dynamo.send(new ScanCommand({ TableName: tabla, ExclusiveStartKey: desde, ...opciones }));
    filas.push(...(pagina.Items ?? []));
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return filas;
}

// Qué negocios conectaron su bot de Telegram (solo el NOMBRE del parámetro, nunca el token)
async function negociosConTelegram(): Promise<Set<string>> {
  const ids = new Set<string>();
  let siguiente: string | undefined;
  do {
    const r = await ssm.send(new DescribeParametersCommand({
      ParameterFilters: [{ Key: "Path", Option: "OneLevel", Values: ["/vendemas/telegram"] }], NextToken: siguiente,
    }));
    for (const p of r.Parameters ?? []) ids.add(String(p.Name).split("/").pop() ?? "");
    siguiente = r.NextToken;
  } while (siguiente);
  return ids;
}

async function usoPlataforma(): Promise<APIGatewayProxyResultV2> {
  const desde = new Date(Date.now() - SIETE_DIAS_MS).toISOString();
  // 1. Leer todo al mismo tiempo (solo los campos que se cuentan)
  const [negocios, turnos, hechas, historial, pedidos, telegram] = await Promise.all([
    leerTodo(process.env.TABLA_NEGOCIOS),
    leerTodo(process.env.TABLA_CAJA, { FilterExpression: "begins_with(clave, :t)", ExpressionAttributeValues: { ":t": "turno#" } }),
    leerTodo(process.env.TABLA_HECHAS, { ProjectionExpression: "id" }),
    leerTodo(process.env.TABLA_HISTORIAL, { ProjectionExpression: "negocio, fecha, decision" }),
    leerTodo(process.env.TABLA_PEDIDOS_TELEGRAM, { FilterExpression: "begins_with(orden, :p)", ExpressionAttributeValues: { ":p": "pedido#" } }),
    negociosConTelegram().catch(() => new Set<string>()),
  ]);

  // 2. Contar por negocio
  const empresas = await Promise.all(negocios.map(async (n) => {
    const id = String(n.negocio_id);
    const base = { negocio_id: id, nombre: n.nombre, estado: n.estado ?? "activo", ciudad: n.ciudad ?? "", demo: n.demo === true };
    // Las empresas de ejemplo traen su uso inventado (no tienen actividad real)
    if (n.demo === true && n.uso_demo) return { ...base, ...(n.uso_demo as Record<string, unknown>) };

    const susTurnos = turnos.filter((t) => t.negocio === id);
    const turnos7 = susTurnos.filter((t) => String(t.abierto_en) >= desde);
    const preguntas7 = historial.filter((h) => h.negocio === id && String(h.fecha) >= desde);
    const ultimoAdn = (await dynamo.send(new GetCommand({
      TableName: process.env.TABLA_CACHE, Key: { clave: `${id}#acciones#ultima` }, ProjectionExpression: "calculadoEn",
    })).catch(() => ({ Item: undefined }))).Item?.calculadoEn ?? null;
    return {
      ...base,
      caja: {
        turnos_7d: turnos7.length,
        ventas_7d: turnos7.reduce((suma, t) => suma + Number(t.cantidad_ventas ?? 0), 0), // cuántas ventas, no cuánto dinero
        personas: new Set(susTurnos.map((t) => t.abierto_por)).size, // se cuentan, no se nombran
        abierta: susTurnos.some((t) => t.estado === "abierto"),
        ultima: susTurnos.map((t) => String(t.abierto_en)).sort().pop() ?? null,
      },
      acciones_48h: hechas.filter((h) => String(h.id).startsWith(`${id}#`)).length,
      asistente: {
        telegram: telegram.has(id),
        preguntas_7d: preguntas7.length,
        respondidas_solo_7d: preguntas7.filter((h) => h.decision === "respondio_solo").length,
        pedidos_7d: pedidos.filter((p) => p.negocio === id && String(p.fecha) >= desde).length,
      },
      adn_calculado_en: ultimoAdn,
    };
  }));

  // 3. Totales para la cabecera del módulo
  type Empresa = { caja?: { turnos_7d?: number; ventas_7d?: number }; acciones_48h?: number; asistente?: { telegram?: boolean; preguntas_7d?: number }; adn_calculado_en?: string | null };
  const lista = empresas as Empresa[];
  return responder(200, {
    totales: {
      empresas: lista.length,
      con_caja: lista.filter((e) => (e.caja?.turnos_7d ?? 0) > 0).length,
      ventas_7d: lista.reduce((suma, e) => suma + (e.caja?.ventas_7d ?? 0), 0),
      con_telegram: lista.filter((e) => e.asistente?.telegram).length,
      con_asistente: lista.filter((e) => (e.asistente?.preguntas_7d ?? 0) > 0).length,
      acciones_48h: lista.reduce((suma, e) => suma + (e.acciones_48h ?? 0), 0),
      con_adn: lista.filter((e) => e.adn_calculado_en).length,
    },
    empresas: empresas.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es")),
  });
}

// ---------- GET /plataforma/resumen (Panel de control del Admin VendeMás) ----------
async function resumenPlataforma(): Promise<APIGatewayProxyResultV2> {
  const hace7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const [negocios, solicitudes, alarmas, gasto] = await Promise.all([
    dynamo.send(new ScanCommand({ TableName: process.env.TABLA_NEGOCIOS, ProjectionExpression: "estado, creadoEn, origen" })).then((r) => r.Items ?? []),
    dynamo.send(new ScanCommand({ TableName: process.env.TABLA_SOLICITUDES, ProjectionExpression: "estado" })).then((r) => r.Items ?? []),
    // Las alarmas de VendeMás en CloudWatch (si falla, el panel igual carga)
    cloudwatch.send(new DescribeAlarmsCommand({ AlarmNamePrefix: "vendemas-", MaxRecords: 100 }))
      .then((r) => r.MetricAlarms ?? []).catch(() => null),
    // Gasto del mes contra el presupuesto (AWS Budgets)
    presupuestos.send(new DescribeBudgetsCommand({ AccountId: process.env.CUENTA_AWS }))
      .then((r) => r.Budgets?.[0] ?? null).catch(() => null),
  ]);
  return responder(200, {
    negocios: {
      activos: negocios.filter((n) => n.estado === "activo").length,
      suspendidos: negocios.filter((n) => n.estado === "suspendido").length,
      nuevos_7_dias: negocios.filter((n) => String(n.creadoEn) >= hace7).length,
      automaticos_7_dias: negocios.filter((n) => String(n.creadoEn) >= hace7 && n.origen === "automatico").length,
    },
    solicitudes_pendientes: solicitudes.filter((x) => x.estado === "pendiente").length,
    alarmas: alarmas && {
      total: alarmas.length,
      en_alarma: alarmas.filter((a) => a.StateValue === "ALARM").map((a) => a.AlarmName),
    },
    gasto: gasto && {
      real: Number(gasto.CalculatedSpend?.ActualSpend?.Amount ?? 0),
      pronostico: Number(gasto.CalculatedSpend?.ForecastedSpend?.Amount ?? 0),
      limite: Number(gasto.BudgetLimit?.Amount ?? 0),
      moneda: gasto.BudgetLimit?.Unit ?? "USD",
    },
  });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    if (evento.routeKey === "POST /solicitudes") return await crear(evento);
    if (evento.routeKey === "POST /negocio/registrar") return await registrarNegocio(evento); // cualquier cuenta con sesión
    // Todo lo demás es SOLO del equipo VendeMás
    if (!esPlataforma(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
    switch (evento.routeKey) {
      case "GET /solicitudes": return await listar(evento);
      case "POST /solicitudes/{id}/aprobar": return await aprobar(evento);
      case "POST /solicitudes/{id}/rechazar": return await rechazar(evento);
      case "GET /plataforma/negocios": return await negocios(evento);
      case "POST /plataforma/negocios/{id}/estado": return await cambiarEstadoNegocio(evento);
      case "GET /plataforma/resumen": return await resumenPlataforma();
      case "GET /plataforma/uso": return await usoPlataforma();
      default: return responderError(404, "Ruta no encontrada");
    }
  } catch (error) {
    registrar("error", "solicitudes_fallo", { mensaje: (error as Error).name });
    return responderError(502, "No pudimos procesar la solicitud. Intenta de nuevo.");
  }
};
