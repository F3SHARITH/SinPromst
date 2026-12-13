// =====================================================================
// adn · GET /adn · "El ADN de tus ventas", calculado EN VIVO con Athena
// ---------------------------------------------------------------------
// Tres consultas SQL sobre la tabla "chats" (los 200 chats de WhatsApp):
//   h1. ¿Vende más quien responde rápido?   (minutos_primera_respuesta vs compro)
//   h2. ¿Por qué se pierden las ventas?      (objecion de los chats sin compra)
//   h3. ¿Ayuda mandar foto del producto?     (envio_foto vs compro)
// El resultado se guarda 1 día en la caché (DynamoDB). Si Athena falla,
// se devuelve el último ADN guardado en docs/ejemplos/adn.json (marcado
// con "desde_respaldo": true) para que la pantalla nunca se rompa.
// La respuesta sigue la sección 3 de docs/contrato.md.
// =====================================================================

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ejecutarConsulta } from "../../../backend/funciones/acciones-de-hoy/athena.mjs";
import respaldo from "../../../docs/ejemplos/adn.json";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const json = (codigo, cuerpo) => ({ statusCode: codigo, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(cuerpo) });
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
const porcentaje = (parte, total) => (total ? Math.round((parte / total) * 100) : 0);

const NOMBRE_OBJECION = {
  domicilio: "Domicilio", precio: "Precio", tiempo_de_respuesta: "Tardamos", no_hay_producto: "No había", otra: "Otra",
};

async function calcularAdn() {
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
  const veces = tasas[2] ? Math.round((tasas[0] / tasas[2]) * 10) / 10 : 0;
  const totalChats = velocidad.reduce((suma, f) => suma + Number(f.chats), 0);

  // 3. h2: por qué se perdieron las ventas
  const perdidas = objeciones.reduce((suma, f) => suma + Number(f.chats), 0);
  const principal = objeciones[0];

  // 4. h3: con foto vs sin foto
  const conFoto = fotos.find((f) => String(f.envio_foto) === "true") ?? { chats: 0, ventas: 0 };
  const sinFoto = fotos.find((f) => String(f.envio_foto) === "false") ?? { chats: 0, ventas: 0 };
  const tasaFoto = porcentaje(Number(conFoto.ventas), Number(conFoto.chats));
  const tasaSinFoto = porcentaje(Number(sinFoto.ventas), Number(sinFoto.chats));

  const vecesTexto = veces.toLocaleString("es-CO");
  return {
    chats_analizados: totalChats,
    resumen: `Cuando respondes rápido, vendes ${vecesTexto} veces más.`,
    calculado_en_vivo: true,
    hallazgos: [
      {
        id: "h1",
        icono: "⚡",
        titulo: `Responder rápido vende ${vecesTexto} veces más`,
        detalle: `Si respondes en menos de 5 minutos, ${tasas[0]} de cada 100 chats terminan en venta. Si tardas más de 30 minutos, solo ${tasas[2]}.`,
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
        titulo: "Mandar foto del producto ayuda a cerrar",
        detalle: `Con foto, ${tasaFoto} de cada 100 chats terminan en venta; sin foto, ${tasaSinFoto}.`,
        grafica: { tipo: "barras", titulo: "% de chats que terminan en venta", etiquetas: ["Con foto", "Sin foto"], valores: [tasaFoto, tasaSinFoto], unidad: "%" },
      },
    ],
  };
}

export const handler = async (evento = {}) => {
  const clave = `adn#${hoy()}`;
  try {
    // 1. ¿Ya está calculado hoy? (precalentar = true lo fuerza desde EventBridge)
    if (!evento.precalentar) {
      const guardado = await dynamo.send(new GetCommand({ TableName: process.env.TABLA_CACHE, Key: { clave } }));
      if (guardado.Item?.datos) return json(200, guardado.Item.datos);
    }
    // 2. Calcular con Athena y guardar 2 días (TTL)
    const datos = await calcularAdn();
    await dynamo.send(new PutCommand({
      TableName: process.env.TABLA_CACHE,
      Item: { clave, datos, expira: Math.floor(Date.now() / 1000) + 2 * 24 * 60 * 60 },
    }));
    console.log(JSON.stringify({ nivel: "info", evento: "adn_calculado", chats: datos.chats_analizados }));
    return json(200, datos);
  } catch (error) {
    // 3. Si algo falla, el último ADN conocido (la pantalla no se rompe)
    console.error(JSON.stringify({ nivel: "error", evento: "adn_fallo", mensaje: error.message }));
    return json(200, { ...respaldo, desde_respaldo: true });
  }
};
