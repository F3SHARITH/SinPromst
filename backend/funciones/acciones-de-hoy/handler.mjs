// Las consultas SQL vienen empaquetadas en consultas.mjs (lo genera "npm run consultas"),
// porque los archivos .sql no viajan a AWS dentro de la Lambda.
import { CONSULTAS_SQL } from "../../sql/consultas.mjs";
import { ejecutarConsulta } from "./athena.mjs";
import { preguntarIA } from "./bedrock.mjs";

const NEGOCIO = process.env.BUSINESS_NAME || "Tienda Doña Carmen";
const ZONA_HORARIA = process.env.BUSINESS_TIME_ZONE || "America/Bogota";

const CORS_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
};

const CONSULTAS = [
  { tipo: "producto_se_agota", prioridad: 1, archivo: "01_producto_se_agota.sql", icono: "📦", boton: "Copiar pedido al proveedor" },
  { tipo: "producto_quieto", prioridad: 3, archivo: "02_producto_quieto.sql", icono: "🔴", boton: "Copiar mensaje" },
  { tipo: "cliente_perdido", prioridad: 2, archivo: "03_cliente_perdido.sql", icono: "🔁", boton: "Copiar mensaje para cliente" },
  { tipo: "venta_cruzada", prioridad: 4, archivo: "04_venta_cruzada.sql", icono: "➕", boton: "Copiar mensaje" },
  { tipo: "mejores_clientes", prioridad: 5, archivo: "05_mejores_clientes.sql", icono: "🎁", boton: "Copiar invitación" },
];
const ORIENTACION_MENSAJE = {
  producto_se_agota: "El mensaje va dirigido al proveedor y debe pedir reposición del producto. Habla de unidades, no inventes pacas ni fechas de entrega.",
  producto_quieto: "El mensaje va dirigido a un cliente para ofrecerle el producto disponible. No inventes promociones ni rebajas.",
  cliente_perdido: "El mensaje va dirigido a un cliente frecuente que dejó de volver. Invítalo a regresar con amabilidad, sin inventar descuentos ni nombres.",
  venta_cruzada: "El mensaje va dirigido a un cliente que compra con frecuencia el producto base. Invítalo a probar el producto sugerido (usa los nombres recibidos); no inventes precios ni combos.",
  mejores_clientes: "El mensaje invita a los mejores clientes a conocer el producto nuevo. No inventes regalos ni descuentos.",
};

const num = (valor) => {
  const resultado = Number(valor);
  return Number.isFinite(resultado) ? resultado : 0;
};

const pesos = (valor) => `$${Math.round(num(valor)).toLocaleString("es-CO")}`;

function fechaLocal() {
  const partes = new Intl.DateTimeFormat("en", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const parte = (tipo) => partes.find((item) => item.type === tipo)?.value;
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

async function leerConsulta(archivo) {
  const sql = CONSULTAS_SQL[archivo];
  if (!sql) throw new Error(`No existe la consulta ${archivo}. Corre "npm run consultas".`);
  return sql;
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
      {
        const dias = filas.map((cliente) => num(cliente.dias_sin_volver));
        const diasMinimos = Math.min(...dias);
        const diasMaximos = Math.max(...dias);
        const intervaloPromedio = Math.round(
          filas.reduce((total, cliente) => total + num(cliente.dias_promedio_entre_visitas), 0) / filas.length,
        );
      return {
        titulo: `${filas.length} clientes frecuentes dejaron de venir`,
        detalle: `${filas.length} clientes llevan entre ${diasMinimos} y ${diasMaximos} días sin regresar; solían volver cada ${intervaloPromedio} días. Si cada uno regresa una vez, su gasto promedio por visita suma ${pesos(plata)}.`,
        mensaje: "¡Hola! Hace rato no te vemos por la tienda. Tenemos tus productos de siempre; ¿te guardamos algo?",
      };
      }
    case "venta_cruzada": {
      // Los productos los encuentra la consulta 04 (no están escritos a mano)
      const base = fila.producto_base || "su producto de siempre";
      const sugerido = fila.producto_sugerido || "un producto que combina";
      return {
        titulo: `${filas.length} clientes llevan ${base} sin ${sugerido}`,
        detalle: `Estos ${filas.length} clientes compran ${base} seguido, pero nunca han llevado ${sugerido}. Si cada uno agrega una unidad, la venta estimada es de ${pesos(plata)}.`,
        mensaje: `¡Hola! Ya tenemos tu ${base} y también ${sugerido}. ¿Te gustaría agregarlo a tu pedido?`,
      };
    }
    case "mejores_clientes":
      return {
        titulo: `Invita a tus mejores clientes a probar ${fila.producto_nuevo || "el producto nuevo"}`,
        detalle: `${filas.length} clientes que más gastan aún no han probado ${fila.producto_nuevo || "el producto nuevo"}. Si cada uno compra una unidad, la venta estimada es de ${pesos(plata)}.`,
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
    const dias = filas.map((cliente) => num(cliente.dias_sin_volver));
    return {
      cantidad_clientes: filas.length,
      dias_sin_volver_minimo: Math.min(...dias),
      dias_sin_volver_maximo: Math.max(...dias),
      dias_promedio_entre_visitas: Math.round(filas.reduce((total, cliente) => total + num(cliente.dias_promedio_entre_visitas), 0) / filas.length),
      plata_en_juego: plata,
    };
  }
  if (tipo === "venta_cruzada") {
    return { cantidad_clientes: filas.length, producto_base: fila.producto_base, producto_sugerido: fila.producto_sugerido, plata_en_juego: plata };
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
    const titulo = [...valor.titulo.trim()];
    return {
      titulo: titulo.length <= 60 ? titulo.join("") : `${titulo.slice(0, 59).join("").trimEnd()}…`,
      detalle: valor.detalle.trim(),
      mensaje: valor.mensaje.trim(),
    };
  } catch {
    return null;
  }
}

function normalizarTexto(texto) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function limitarTitulo(texto) {
  const caracteres = [...texto.trim()];
  return caracteres.length <= 60 ? caracteres.join("") : `${caracteres.slice(0, 59).join("").trimEnd()}…`;
}

// ¿El texto nombra el producto? (todas sus palabras, sin tildes ni mayúsculas)
function contieneProducto(normalizado, producto) {
  const palabras = normalizarTexto(producto || "").split(" ").filter(Boolean);
  return palabras.length > 0 && palabras.every((palabra) => normalizado.includes(palabra));
}

function tituloRespaldado(tipo, titulo, filas) {
  const normalizado = normalizarTexto(titulo);
  if (/\b(top|stock|ranking|combo|feedback|producto_id)\b/i.test(normalizado)) return false;
  if (tipo === "cliente_perdido") return normalizado.includes(String(filas.length)) && normalizado.includes("clientes") && !/desinteres/.test(normalizado);
  if (tipo === "venta_cruzada") return normalizado.includes(String(filas.length)) && contieneProducto(normalizado, filas[0]?.producto_sugerido);
  if (tipo === "mejores_clientes") {
    return normalizado.includes("mejores")
      && normalizarTexto(filas[0]?.producto_nuevo || "").split(" ").filter(Boolean).every((palabra) => normalizado.includes(palabra));
  }
  if (tipo === "producto_quieto" || tipo === "producto_se_agota") {
    return normalizarTexto(filas[0]?.nombre || "").split(" ").filter(Boolean).every((palabra) => normalizado.includes(palabra));
  }
  return true;
}

function mensajeSinAfirmacionesSubjetivas(tipo, mensaje) {
  const normalizado = normalizarTexto(mensaje);
  if (tipo === "mejores_clientes") {
    return !/\b(segur[oa]s?|te encantara|te va a encantar|te gustara|te va a gustar|creemos que|sabemos que te gusta|cremos[oa]|delicios[oa])\b/i.test(normalizado);
  }
  if (tipo === "venta_cruzada") return !/recien hornead[oa]|reci[eé]n salid[oa]/i.test(normalizado);
  return true;
}

function mensajeListoParaEnviar(tipo, mensaje) {
  const normalizado = normalizarTexto(mensaje);
  if (!/^(¡?hola|buenos dias|buenas tardes|buenas noches)\b/.test(normalizado)) return false;
  if (tipo === "producto_se_agota") {
    return !/te sugerimos|te recomendamos|la tienda deberia|inventario actual/i.test(normalizado);
  }
  if (tipo === "producto_quieto") {
    return !/(\$\s?\d|\b\d+\s+unidades?\b|valor total|inventario|plata en juego|pesos)/i.test(normalizado);
  }
  if (tipo === "cliente_perdido") {
    return !/(\d|\$|%|\bclientes?\b|\bdias?\b|\bpromedio\b|\bfrecuencia\b|\bpesos\b|plata en juego|uno de los|una de las|diez|ocho)/i.test(normalizado);
  }
  if (tipo === "venta_cruzada") {
    return !/(\d|\$|%|\bclientes?\b|\bdias?\b|\bpromedio\b|\bfrecuencia\b|\bpesos\b|plata en juego|uno de los|una de las|diez|ocho)/i.test(normalizado);
  }
  if (tipo === "mejores_clientes") {
    return !/(\d|\$|%|\bclientes?\b|\binteresad[oa]s?\b|\bdestacad[oa]s?\b|\branking\b|\bmonto\b|\btotal\b|\bmejores\b|diez)/i.test(normalizado);
  }
  return true;
}

function detalleRespaldado(tipo, detalle, filas, plata) {
  const normalizado = normalizarTexto(detalle);
  const cifrasEsperadas = new Set([String(filas.length), String(Math.round(plata))]);
  const permitirCifra = (valor) => {
    if (valor !== null && valor !== undefined && Number.isFinite(Number(valor))) {
      cifrasEsperadas.add(String(valor).replace(/\D/g, ""));
    }
  };
  // Los números que hacen parte de un nombre (por ejemplo "Gaseosa 1.5 L") sí se permiten
  for (const nombre of [filas[0]?.nombre, filas[0]?.producto_nuevo, filas[0]?.producto_base, filas[0]?.producto_sugerido]) {
    for (const coincidencia of String(nombre || "").matchAll(/\d+(?:[.,]\d+)?/g)) {
      permitirCifra(coincidencia[0]);
    }
  }
  if (tipo === "producto_se_agota") {
    for (const campo of ["unidades_promedio_dia_pico", "unidades_promedio_otros_dias", "multiplicador_demanda", "inventario_actual", "unidades_faltantes_estimadas"]) permitirCifra(filas[0]?.[campo]);
  }
  if (tipo === "producto_quieto") {
    for (const campo of ["inventario_actual", "dias_sin_vender", "plata_quieta"]) permitirCifra(filas[0]?.[campo]);
  }
  if (tipo === "cliente_perdido") {
    for (const fila of filas) {
      permitirCifra(fila.dias_sin_volver);
      permitirCifra(fila.dias_promedio_entre_visitas);
    }
    permitirCifra(Math.round(filas.reduce((total, fila) => total + num(fila.dias_promedio_entre_visitas), 0) / filas.length));
  }
  if (tipo === "mejores_clientes") permitirCifra(filas[0]?.precio_producto_nuevo);
  const numerosMencionados = [...detalle.matchAll(/\d+(?:[.,\s\u00a0\u202f]\d+)*/g)]
    .map(([valor]) => valor.replace(/\D/g, ""))
    .filter(Boolean);
  if (numerosMencionados.some((valor) => !cifrasEsperadas.has(valor))) return false;

  if (tipo === "cliente_perdido") {
    const dias = filas.map((cliente) => num(cliente.dias_sin_volver));
    const rango = `entre ${Math.min(...dias)} y ${Math.max(...dias)} dias`;
    return normalizado.includes(normalizarTexto(rango));
  }
  if (tipo === "producto_quieto") {
    return !/plata_quieta|plata_en_juego|producto_id|inventario bajo/i.test(normalizado);
  }
  if (tipo === "venta_cruzada") {
    const cifras = (normalizado.match(/\d/g) || []).join("");
    return !/\bcada\b|\bfrecuencia\b|\bpromedio de compra\b|\binteresad|segun la cifra/.test(normalizado)
      && cifras.includes(String(filas.length))
      && cifras.includes(String(Math.round(plata)))
      && contieneProducto(normalizado, filas[0]?.producto_base)
      && contieneProducto(normalizado, filas[0]?.producto_sugerido);
  }
  if (tipo === "mejores_clientes") {
    const cifras = (normalizado.match(/\d/g) || []).join("");
    return !/\binteresad/.test(normalizado)
      && cifras.includes(String(filas.length))
      && normalizado.includes("no han probado")
      && normalizarTexto(filas[0]?.producto_nuevo || "").split(" ").filter(Boolean).every((palabra) => normalizado.includes(palabra));
  }
  return true;
}

async function redactarTarjeta(tipo, filas, plata) {
  const respaldo = contenidoBase(tipo, filas, plata);
  try {
    const contenido = await preguntarIA([
      {
        role: "system",
        content: `Eres el asistente de una tienda de barrio en Colombia. Redactas en español colombiano natural, amable y claro, sin anglicismos. Usa solo los datos recibidos; no inventes descuentos, precios, cantidades, nombres ni hechos. El titulo y el detalle son para quien administra la tienda; el detalle debe explicar el hallazgo con una cifra recibida. El mensaje se copia y envía a una sola persona: no reveles en él conteos de clientes, promedios, dinero estimado, rankings ni datos de otros clientes. ${ORIENTACION_MENSAJE[tipo]} Devuelve únicamente un objeto JSON válido con las claves titulo, detalle y mensaje. El título debe tener máximo 60 caracteres.`,
      },
      {
        role: "user",
        content: JSON.stringify({ tipo, hallazgo: contextoParaIA(tipo, filas, plata) }),
      },
    ]);
    const redactado = leerJson(contenido);
    if (!redactado) return respaldo;
    return {
      ...redactado,
      titulo: tituloRespaldado(tipo, redactado.titulo, filas) ? limitarTitulo(redactado.titulo) : limitarTitulo(respaldo.titulo),
      detalle: detalleRespaldado(tipo, redactado.detalle, filas, plata) ? redactado.detalle : respaldo.detalle,
      mensaje: mensajeListoParaEnviar(tipo, redactado.mensaje) && mensajeSinAfirmacionesSubjetivas(tipo, redactado.mensaje)
        ? redactado.mensaje
        : respaldo.mensaje,
    };
  } catch (error) {
    console.error(JSON.stringify({ nivel: "error", evento: "bedrock_fallo", tipo, codigo: error?.$metadata?.httpStatusCode || "sin_respuesta" }));
    return respaldo;
  }
}

function resumirFilas(consulta, filas) {
  if (!filas.length) return null;
  const plata = filas.reduce((total, fila) => {
    if (consulta.tipo === "producto_quieto") return total + num(fila.plata_quieta);
    if (consulta.tipo === "mejores_clientes") return total + num(fila.plata_en_juego ?? fila.precio_producto_nuevo);
    return total + num(fila.plata_en_juego);
  }, 0);
  return { ...consulta, filas, plata, ...contenidoBase(consulta.tipo, filas, plata) };
}

async function completarValorClientesPerdidos(filas, ejecutar) {
  if (!filas.length) return;
  const ids = [...new Set(filas.map((fila) => fila.cliente_id))]
    .filter((id) => /^[A-Za-z0-9_-]{1,20}$/.test(id || "")); // ids de cualquier negocio (letras, números, - y _)
  if (!ids.length) return;

  // La consulta H1 identifica a los clientes; esta agregación estima una
  // compra recuperable por cliente usando su gasto promedio por visita.
  const idsSql = ids.map((id) => `'${id}'`).join(", ");
  const sql = `
    SELECT cliente_id, AVG(gasto_visita) AS gasto_promedio_por_visita
    FROM (
      SELECT cliente_id, CAST(fecha AS DATE) AS fecha,
             SUM(CAST(total AS BIGINT)) AS gasto_visita
      FROM ventas
      WHERE cliente_id IN (${idsSql})
      GROUP BY cliente_id, CAST(fecha AS DATE)
    ) visitas
    GROUP BY cliente_id`;
  const gastos = await ejecutar(sql);
  const gastoPorCliente = new Map(gastos.map((fila) => [fila.cliente_id, num(fila.gasto_promedio_por_visita)]));

  for (const fila of filas) {
    fila.plata_en_juego = Math.round(gastoPorCliente.get(fila.cliente_id) || 0);
  }
}

export async function construirRespuesta({ resultados, fecha, negocio = NEGOCIO, redactar = redactarTarjeta }) {
  const hallazgos = CONSULTAS
    .map((consulta) => resumirFilas(consulta, resultados[consulta.tipo] || []))
    .filter(Boolean);

  const acciones = await Promise.all(hallazgos.map(async (hallazgo) => ({
    tipo: hallazgo.tipo,
    prioridad: hallazgo.prioridad,
    icono: hallazgo.icono,
    plata_en_juego: hallazgo.plata,
    boton: { texto: hallazgo.boton, accion: "copiar_mensaje" },
    ...await redactar(hallazgo.tipo, hallazgo.filas, hallazgo.plata),
  })));

  acciones.sort((a, b) => a.prioridad - b.prioridad);
  acciones.forEach((accion, indice) => {
    accion.id = `a${indice + 1}`;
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

// ejecutar: la función que corre el SQL. La envoltura de Amplify le pasa una que SOLO ve un negocio.
// negocio:  el nombre del negocio que aparece en la respuesta.
export function createHandler({ ejecutar = ejecutarConsulta, redactar = redactarTarjeta, negocio = NEGOCIO } = {}) {
  return async function handler() {
    const inicio = Date.now();
    console.log(JSON.stringify({ nivel: "info", evento: "acciones_inicio" }));
    try {
      const resultados = {};
    // Las 5 consultas se lanzan AL MISMO TIEMPO (Promise.all) en vez de una por una:
      // así tarda lo que la más lenta y no la suma de todas (API Gateway corta a los 30 s).
      const listas = await Promise.all(
        CONSULTAS.map(async (consulta) => ejecutar(await leerConsulta(consulta.archivo))),
      );
      CONSULTAS.forEach((consulta, indice) => {
        resultados[consulta.tipo] = listas[indice];
      });
      await completarValorClientesPerdidos(resultados.cliente_perdido || [], ejecutar);

      const body = await construirRespuesta({ resultados, fecha: fechaLocal(), negocio, redactar });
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
