// =====================================================================
// adn · GET /adn · "El ADN de tus ventas", calculado EN VIVO con Athena
// ---------------------------------------------------------------------
// Tres consultas SQL sobre la tabla "chats" (los 200 chats de WhatsApp):
//   h1. ¿Vende más quien responde rápido?   (minutos_primera_respuesta vs compro)
//   h2. ¿Por qué se pierden las ventas?      (objecion de los chats sin compra)
//   h3. ¿Ayuda mandar foto del producto?     (envio_foto vs compro)
// Cada negocio ve SOLO sus chats (tabla chats_n, partición "negocio").
// El resultado se guarda 1 día en la caché (DynamoDB) con la clave "<negocio>#adn#<fecha>".
// Un negocio sin chats recibe "sin_datos": true (nunca datos inventados).
// Solo en la DEMO, si Athena falla, se devuelve el último ADN conocido de
// docs/ejemplos/adn.json (marcado con "desde_respaldo": true).
// La respuesta sigue la sección 3 de docs/contrato.md.
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ejecutarDelNegocio, hoyEnColombia } from "../compartido/athena-negocio.mjs";
import { negocioDelUsuario, negociosActivos } from "../compartido/negocio";
import respaldo from "../../../docs/ejemplos/adn.json";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const json = (codigo, cuerpo) => ({ statusCode: codigo, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(cuerpo) });
const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : null);
const VERSION_METRICAS = 2;

const NOMBRE_OBJECION = {
  domicilio: "Domicilio", precio: "Precio", tiempo_de_respuesta: "Tardamos", no_hay_producto: "No había", otra: "Otra",
};

async function calcularAdn(negocioId) {
  const ejecutarConsulta = ejecutarDelNegocio(negocioId); // solo los chats de ESTE negocio
  // 1. Las tres consultas al mismo tiempo
  const [velocidad, objeciones, fotos] = await Promise.all([
    ejecutarConsulta(`
      SELECT CASE WHEN minutos_primera_respuesta < 5 THEN 1 WHEN minutos_primera_respuesta <= 30 THEN 2 ELSE 3 END AS grupo,
             COUNT(*) AS chats, SUM(CASE WHEN compro THEN 1 ELSE 0 END) AS ventas
      FROM chats GROUP BY 1 ORDER BY 1`),
    ejecutarConsulta(`
      SELECT objecion, COUNT(*) AS chats FROM chats
      WHERE NOT compro AND objecion <> 'ninguna' GROUP BY objecion ORDER BY chats DESC`),
    ejecutarConsulta(`
      SELECT envio_foto, COUNT(*) AS chats, SUM(CASE WHEN compro THEN 1 ELSE 0 END) AS ventas
      FROM chats GROUP BY envio_foto`),
  ]);

  // 2. h1: % de chats que terminan en venta según la rapidez
  const grupo = (n) => velocidad.find((f) => Number(f.grupo) === n) ?? { chats: 0, ventas: 0 };
  const tasas = [1, 2, 3].map((n) => porcentaje(Number(grupo(n).ventas), Number(grupo(n).chats)));
  const [tasaRapida, , tasaLenta] = tasas;
  const compararVelocidad = tasaRapida !== null && tasaLenta !== null;
  const totalChats = velocidad.reduce((suma, f) => suma + Number(f.chats), 0);

  // Sin chats no hay ADN: se dice con honestidad, sin inventar
  if (!totalChats) {
    return {
      chats_analizados: 0,
      sin_datos: true,
      calculado_en_vivo: true,
      resumen: "Aún no hay chats de WhatsApp de tu negocio para analizar.",
      hallazgos: [],
    };
  }

  // 3. h2: por qué se perdieron las ventas
  const perdidas = objeciones.reduce((suma, f) => suma + Number(f.chats), 0);
  const principal = objeciones[0];

  // 4. h3: con foto vs sin foto
  const conFoto = fotos.find((f) => String(f.envio_foto) === "true") ?? { chats: 0, ventas: 0 };
  const sinFoto = fotos.find((f) => String(f.envio_foto) === "false") ?? { chats: 0, ventas: 0 };
  const tasaFoto = porcentaje(Number(conFoto.ventas), Number(conFoto.chats));
  const tasaSinFoto = porcentaje(Number(sinFoto.ventas), Number(sinFoto.chats));

  const compararFotos = tasaFoto !== null && tasaSinFoto !== null;
  const resumen = compararVelocidad
    ? `Terminó en venta el ${tasaRapida} % de los chats con respuesta en menos de 5 minutos y el ${tasaLenta} % de los que tardaron más de 30 minutos.`
    : "Todavía faltan chats en al menos uno de los grupos para comparar las respuestas rápidas y lentas.";
  return {
    chats_analizados: totalChats,
    resumen,
    calculado_en_vivo: true,
    hallazgos: [
      {
        id: "h1",
        icono: "⚡",
        titulo: "Ventas según el tiempo de respuesta",
        detalle: resumen,
        grafica: { tipo: "barras", titulo: "% de chats que terminan en venta", etiquetas: ["Menos de 5 min", "5 a 30 min", "Más de 30 min"], valores: tasas, unidad: "%" },
      },
      {
        id: "h2",
        icono: "🚚",
        titulo: principal ? `${NOMBRE_OBJECION[principal.objecion] ?? principal.objecion}: la objeción n.º 1` : "Sin objeciones registradas",
        detalle: principal
          ? `${porcentaje(Number(principal.chats), perdidas)} de cada 100 ventas perdidas fueron por ${String(NOMBRE_OBJECION[principal.objecion] ?? principal.objecion).toLowerCase()}.`
          : "No hay chats sin venta con una objeción.",
        grafica: {
          tipo: "barras", titulo: "Por qué se perdieron las ventas",
          etiquetas: objeciones.map((f) => NOMBRE_OBJECION[f.objecion] ?? f.objecion),
          valores: objeciones.map((f) => porcentaje(Number(f.chats), perdidas)),
          unidad: "%",
        },
      },
      {
        id: "h3",
        icono: "📸",
        titulo: "Ventas con y sin foto del producto",
        detalle: compararFotos
          ? `Terminó en venta el ${tasaFoto} % de los chats con foto y el ${tasaSinFoto} % de los chats sin foto.`
          : "Todavía faltan chats en al menos uno de los grupos para comparar las conversaciones con y sin foto.",
        grafica: { tipo: "barras", titulo: "% de chats que terminan en venta", etiquetas: ["Con foto", "Sin foto"], valores: [tasaFoto, tasaSinFoto], unidad: "%" },
      },
    ],
  };
}

// Calcula (o lee de la caché) el ADN de un negocio
async function adnDelNegocio(negocioId, forzar) {
  const clave = `${negocioId}#adn#${hoyEnColombia()}`;
  if (!forzar) {
    const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
    if (guardado.Item?.version_metricas === VERSION_METRICAS && guardado.Item.datos) return guardado.Item.datos;
  }
  const datos = await calcularAdn(negocioId);
  await dynamo.send(new PutCommand({
    TableName: process.env.TABLA_CACHE,
    Item: { clave, datos, version_metricas: VERSION_METRICAS, expira: Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60 },
  }));
  console.log(JSON.stringify({ nivel: "info", evento: "adn_calculado", negocio: negocioId, chats: datos.chats_analizados }));
  return datos;
}

export const handler = async (evento = {}) => {
  // 0. EventBridge (cada madrugada): deja listo el ADN de cada negocio activo
  if (evento.precalentar) {
    for (const negocioId of await negociosActivos()) {
      await adnDelNegocio(negocioId, true)
        .catch((error) => console.error(JSON.stringify({ nivel: "error", evento: "precalentar_fallo", negocio: negocioId, mensaje: error.message })));
    }
    return { ok: true };
  }

  // 1. ¿De qué negocio es quien pregunta?
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return json(403, { error: "Tu usuario no pertenece a ningún negocio" });

  try {
    // 2. El ADN de SU negocio (de la caché del día o calculado en vivo con Athena)
    return json(200, await adnDelNegocio(miembro.negocioId, false));
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "adn_fallo", negocio: miembro.negocioId, mensaje: error.message }));
    // 3. Solo la demo tiene un respaldo; un negocio real recibe un error claro (nunca datos ajenos)
    if (miembro.esDemo) return json(200, { ...respaldo, desde_respaldo: true });
    return json(502, { error: "No pudimos calcular el ADN de tus ventas. Intenta de nuevo." });
  }
};
