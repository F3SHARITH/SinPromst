import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ejecutarConsulta } from "./athena.mjs";
import { preguntarIA } from "./bedrock.mjs";

const REGION = process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-2";
const NEGOCIO = process.env.BUSINESS_NAME || "Tienda Doña Carmen";
const SQL_DIR = process.env.SQL_DIR || fileURLToPath(new URL("../../sql/", import.meta.url));
const CORS_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
};

const CONSULTAS = [
  { tipo: "producto_se_agota", archivo: "01_producto_se_agota.sql", icono: "📦", boton: "Copiar pedido al proveedor" },
  { tipo: "producto_quieto", archivo: "02_producto_quieto.sql", icono: "🔴", boton: "Copiar promoción" },
  { tipo: "cliente_perdido", archivo: "03_cliente_perdido.sql", icono: "🔁", boton: "Copiar mensaje para cliente" },
  { tipo: "venta_cruzada", archivo: "04_venta_cruzada.sql", icono: "➕", boton: "Copiar mensaje" },
  { tipo: "mejores_clientes", archivo: "05_mejores_clientes.sql", icono: "🎁", boton: "Copiar invitación" },
];

const num = (valor) => {
  const resultado = Number(valor);
  return Number.isFinite(resultado) ? resultado : 0;
};

const pesos = (valor) => `$${Math.round(num(valor)).toLocaleString("es-CO")}`;

async function leerConsulta(archivo) {
  return readFile(path.join(SQL_DIR, archivo), "utf8");
}

function contenidoBase(tipo, filas, plata) {
  const fila = filas[0] || {};
  switch (tipo) {
    case "producto_se_agota":
      return {
        titulo: `Revisa el inventario de ${fila.nombre || "este producto"}`,
        detalle: `La demanda estimada para ${fila.dia_pico || "el día pico"} es de ${num(fila.unidades_promedio_dia_pico).toLocaleString("es-CO")} unidades y quedan ${num(fila.inventario_actual)}.`,
        mensaje: `Hola, quisiera confirmar disponibilidad de ${num(fila.unidades_faltantes_estimadas)} unidades de ${fila.nombre || "este producto"}. ¿Me cuentas cómo hacer el pedido?`,
      };
    case "producto_quieto":
      return {
        titulo: `${pesos(plata)} quietos en ${fila.nombre || "inventario"}`,
        detalle: `Hay ${num(fila.inventario_actual)} unidades y lleva ${num(fila.dias_sin_vender)} días sin venderse.`,
        mensaje: `Hola, tenemos ${fila.nombre || "este producto"} disponible en la tienda. ¿Te gustaría que te contemos más?`,
      };
    case "cliente_perdido":
      return {
        titulo: `${filas.length} clientes frecuentes dejaron de venir`,
        detalle: `Llevan más del doble de su intervalo habitual sin volver. El promedio de compra era cada ${Math.round(num(fila.dias_promedio_entre_visitas))} días.`,
        mensaje: "¡Hola! Hace rato no te vemos por la tienda. Tenemos tus productos de siempre; ¿te guardamos algo?",
      };
    case "venta_cruzada":
      return {
        titulo: `${filas.length} clientes compran pan sin queso`,
        detalle: `Han comprado pan, pero todavía no queso campesino. La oportunidad estimada es de ${pesos(plata)}.`,
        mensaje: "¡Hola! Hoy tenemos pan tajado y queso campesino. ¿Te gustaría agregar queso a tu pedido?",
      };
    case "mejores_clientes":
      return {
        titulo: `Invita a tus mejores clientes a probar ${fila.producto_nuevo || "el producto nuevo"}`,
        detalle: `${filas.length} de tus clientes que más gastan aún no han probado ${fila.producto_nuevo || "el producto nuevo"}.`,
        mensaje: `¡Hola! Llegó ${fila.producto_nuevo || "un producto nuevo"} a la tienda. ¿Te gustaría probarlo en tu próxima compra?`,
      };
    default:
      return { titulo: "Nueva oportunidad para tu tienda", detalle: "Revisa este hallazgo de tus ventas.", mensaje: "¡Hola! Tenemos novedades en la tienda. ¿Te gustaría conocerlas?" };
  }
}

function contextoParaIA(tipo, filas, plata) {
  // Evita enviar nombres de clientes al modelo; solo se comparten métricas agregadas.
  const fila = filas[0] || {};
  if (tipo === "cliente_perdido") {
    return {
      cantidad_clientes: filas.length,
      dias_promedio_entre_visitas: Math.round(num(fila.dias_promedio_entre_visitas)),
      dias_sin_volver: num(fila.dias_sin_volver),
    };
  }
  if (tipo === "venta_cruzada") {
    return { cantidad_clientes: filas.length, dias_con_pan_promedio: Math.round(filas.reduce((s, f) => s + num(f.dias_con_pan), 0) / filas.length), plata_en_juego: plata };
  }
  if (tipo === "mejores_clientes") {
    return { cantidad_clientes: filas.length, producto_nuevo: fila.producto_nuevo, precio_producto_nuevo: num(fila.precio_producto_nuevo), plata_en_juego: plata };
  }
  return { ...fila, plata_en_juego: plata };
}

function leerJson(texto) {
  const limpio = texto.replace(/```(?:json)?/gi, "").trim();
  const inicio = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");
  if (inicio < 0 || fin <= inicio) return null;
  try {
    const valor = JSON.parse(limpio.slice(inicio, fin + 1));
    if (!["titulo", "detalle", "mensaje"].every((campo) => typeof valor[campo] === "string" && valor[campo].trim())) return null;
    return {
      titulo: valor.titulo.trim().slice(0, 60).trimEnd(),
      detalle: valor.detalle.trim(),
      mensaje: valor.mensaje.trim(),
    };
  } catch {
    return null;
  }
}

async function redactarTarjeta(tipo, filas, plata) {
  const respaldo = contenidoBase(tipo, filas, plata);
  try {
    const contenido = await preguntarIA([
      {
        role: "system",
        content: "Eres el asistente de una tienda de barrio en Colombia. Redactas en español colombiano natural, amable y claro. Usa solo los datos recibidos, no inventes descuentos, precios, cantidades ni nombres. Devuelve únicamente un objeto JSON válido con las claves titulo, detalle y mensaje. El título debe tener máximo 60 caracteres.",
      },
      {
        role: "user",
        content: JSON.stringify({ tipo, hallazgo: contextoParaIA(tipo, filas, plata) }),
      },
    ]);
    return leerJson(contenido) || respaldo;
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "bedrock_fallo", tipo, codigo: error?.$metadata?.httpStatusCode || "sin_respuesta" }));
    return respaldo;
  }
}

function resumirFilas(consulta, filas) {
  if (!filas.length) return null;
  const plata = filas.reduce((total, fila) => total + num(fila.plata_en_juego), 0);
  return { ...consulta, filas, plata, ...contenidoBase(consulta.tipo, filas, plata) };
}

export async function construirRespuesta({ resultados, fecha, negocio = NEGOCIO, redactar = redactarTarjeta }) {
  const hallazgos = CONSULTAS
    .map((consulta) => resumirFilas(consulta, resultados[consulta.tipo] || []))
    .filter(Boolean);

  const acciones = await Promise.all(hallazgos.map(async (hallazgo) => ({
    tipo: hallazgo.tipo,
    icono: hallazgo.icono,
    plata_en_juego: hallazgo.plata,
    boton: { texto: hallazgo.boton, accion: "copiar_mensaje" },
    ...await redactar(hallazgo.tipo, hallazgo.filas, hallazgo.plata),
  })));

  acciones.sort((a, b) => b.plata_en_juego - a.plata_en_juego);
  acciones.forEach((accion, indice) => {
    accion.id = `a${indice + 1}`;
    accion.prioridad = indice + 1;
    accion.hecha = false;
  });
  const total = acciones.reduce((suma, accion) => suma + accion.plata_en_juego, 0);
  return {
    negocio,
    fecha,
    resumen: acciones.length
      ? `Hoy puedes recuperar hasta ${pesos(total)} con ${acciones.length} acciones.`
      : "Hoy no encontramos acciones pendientes en tus datos.",
    total_plata_en_juego: total,
    acciones,
  };
}

export function createHandler({ ejecutar = ejecutarConsulta, redactar = redactarTarjeta } = {}) {
  return async function handler() {
    const inicio = Date.now();
    console.log(JSON.stringify({ nivel: "info", evento: "acciones_inicio" }));
    try {
      const fechaRows = await ejecutar("SELECT MAX(CAST(fecha AS DATE)) AS fecha_hoy FROM ventas");
      const fecha = fechaRows[0]?.fecha_hoy;
      if (!fecha) throw new Error("No hay fechas disponibles en la tabla ventas.");

      const resultados = {};
      for (const consulta of CONSULTAS) {
        resultados[consulta.tipo] = await ejecutar(await leerConsulta(consulta.archivo));
      }

      const body = await construirRespuesta({ resultados, fecha, redactar });
      console.log(JSON.stringify({ nivel: "info", evento: "acciones_generadas", cantidad: body.acciones.length, ms: Date.now() - inicio }));
      return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(body) };
    } catch (error) {
      console.error(JSON.stringify({ nivel: "error", evento: "acciones_fallo", codigo: error?.$metadata?.httpStatusCode || "athena_o_datos", ms: Date.now() - inicio }));
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: "No fue posible consultar los datos de ventas. Intenta de nuevo más tarde." }),
      };
    }
  };
}

export const handler = createHandler();
