// =====================================================================
// subir-ventas · POST /subir-ventas   (solo administrador · contrato sección 5)
// ---------------------------------------------------------------------
// La app lee el Excel o CSV de la tienda y manda las filas en JSON.
// Esta Lambda revisa cada fila y, si el modo es "confirmar", guarda
// las filas buenas como un archivo CSV en S3 (carpeta vendemas/ventas/).
// Athena lee esa carpeta, así que las ventas nuevas aparecen solas.
// Pasos: 1. leer y validar la petición  2. revisar fila por fila
//        3. (confirmar) armar el CSV y guardarlo en S3  4. responder
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador, esCuentaDemo } from "../compartido/roles";

const s3 = new S3Client({});
const LIMITE_FILAS = 5000;
const LIMITE_DEMO = 500; // la cuenta demo pública sube menos, para cuidar los datos de la demo

// Columnas en el MISMO orden que datos/ventas.csv (Athena las lee por posición)
const COLUMNAS = ["venta_id", "fecha", "dia_semana", "cliente_id", "producto_id",
  "cantidad", "precio_unitario", "total", "canal"];
// Domingo primero, porque así cuenta getUTCDay() (0 = domingo)
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const CANALES = ["local", "whatsapp"];

type Fila = Record<string, string | number>;

const entero = (valor: unknown) => (/^\d+$/.test(String(valor ?? "").trim()) ? Number(String(valor).trim()) : NaN);

// 2. Revisa una fila. Devuelve la fila limpia (lista para el CSV) o el error en español.
function revisarFila(fila: Record<string, unknown>): { limpia?: Fila; error?: string } {
  const texto = (campo: string) => String(fila[campo] ?? "").trim();

  const ventaId = texto("venta_id");
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(ventaId)) return { error: "venta_id debe tener letras o números (máx. 20)" };

  const fecha = texto("fecha");
  const dia = new Date(`${fecha}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== fecha) {
    return { error: "La fecha debe ser AAAA-MM-DD" };
  }
  if (dia.getTime() > Date.now() + 24 * 60 * 60 * 1000) return { error: "La fecha no puede ser futura" };

  // El día de la semana se calcula de la fecha; si viene escrito, debe coincidir
  const diaCalculado = DIAS[dia.getUTCDay()];
  const diaEscrito = texto("dia_semana").toLowerCase();
  if (diaEscrito && diaEscrito !== diaCalculado) return { error: `El ${fecha} fue ${diaCalculado}, no ${diaEscrito}` };

  const clienteId = texto("cliente_id").toUpperCase();
  if (!/^C\d{3,6}$/.test(clienteId)) return { error: "cliente_id debe ser como C012" };
  const productoId = texto("producto_id").toUpperCase();
  if (!/^P\d{3}$/.test(productoId)) return { error: "producto_id debe ser como P001" };

  const cantidad = entero(fila.cantidad);
  if (!(cantidad >= 1 && cantidad <= 1000)) return { error: "La cantidad debe ser un número entero de 1 a 1.000" };
  const precio = entero(fila.precio_unitario);
  if (!(precio >= 1 && precio <= 10_000_000)) return { error: "precio_unitario debe ser un número entero en pesos" };
  const total = texto("total") === "" ? cantidad * precio : entero(fila.total);
  if (total !== cantidad * precio) return { error: `El total debe ser cantidad × precio (${cantidad * precio})` };

  const canal = texto("canal").toLowerCase();
  if (!CANALES.includes(canal)) return { error: "El canal debe ser local o whatsapp" };

  return {
    limpia: {
      venta_id: ventaId, fecha, dia_semana: diaCalculado, cliente_id: clienteId, producto_id: productoId,
      cantidad, precio_unitario: precio, total, canal,
    },
  };
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  // 1. Solo el administrador sube ventas
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");

  let datos: Record<string, unknown>;
  try {
    datos = leerCuerpoJson(evento);
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }
  const modo = String(datos.modo ?? "");
  if (!["validar", "confirmar"].includes(modo)) return responderError(400, "El modo debe ser validar o confirmar");
  const filas = Array.isArray(datos.filas) ? (datos.filas as Record<string, unknown>[]) : [];
  if (!filas.length) return responderError(400, "No llegaron ventas para subir");
  const demo = esCuentaDemo(evento);
  const limite = demo ? LIMITE_DEMO : LIMITE_FILAS;
  if (filas.length > limite) return responderError(400, `Máximo ${limite.toLocaleString("es-CO")} ventas por archivo`);

  // 2. Revisar fila por fila (la fila 1 es la primera venta, sin contar los títulos)
  const validas: Fila[] = [];
  const errores: { fila: number; error: string }[] = [];
  filas.forEach((fila, indice) => {
    const { limpia, error } = revisarFila(fila ?? {});
    if (limpia) validas.push(limpia);
    else errores.push({ fila: indice + 1, error: error! });
  });

  const respuesta: Record<string, unknown> = {
    modo,
    recibidas: filas.length,
    validas: validas.length,
    errores: errores.slice(0, 100), // como máximo 100 errores, para no mandar una respuesta enorme
    total_errores: errores.length,
  };

  // 3. Confirmar: guardar las filas válidas como un CSV nuevo en la carpeta de la tabla ventas
  if (modo === "confirmar") {
    if (validas.length) {
      const lineas = [COLUMNAS.join(","), ...validas.map((fila) => COLUMNAS.map((c) => fila[c]).join(","))];
      // Modo demo: se guarda en una carpeta aparte que Athena NO lee, para no cambiar los datos que ven todos
      const carpeta = demo ? "vendemas/demo-subidas" : "vendemas/ventas";
      const archivo = `${carpeta}/subida-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.csv`;
      await s3.send(new PutObjectCommand({
        Bucket: process.env.BUCKET_DATOS,
        Key: archivo,
        Body: `${lineas.join("\n")}\n`,
        ContentType: "text/csv; charset=utf-8",
      }));
      registrar("info", "ventas_subidas", { filas: validas.length, errores: errores.length });
    }
    respuesta.guardadas = validas.length;
    if (demo) respuesta.modo_demo = true;
  }

  // 4. Responder (200 aunque haya errores: los errores son por fila)
  return responder(200, respuesta);
};
