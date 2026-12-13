// =====================================================================
// caja/turnos.ts · El "turno de caja": abrir, mover plata y cerrar con arqueo
// ---------------------------------------------------------------------
// Así funciona una caja de verdad:
//   1. ABRIR: alguien abre la caja con la BASE (el efectivo con que empieza).
//   2. Durante el turno: cada venta suma a su medio de pago (efectivo, Nequi…),
//      y se anotan ENTRADAS (aportes) y SALIDAS (proveedor, gastos, salarios, retiros).
//   3. CERRAR: se cuenta el efectivo y se compara con lo que DEBERÍA haber:
//        efectivo_esperado = base + ventas en efectivo + entradas − salidas
//        diferencia        = contado − efectivo_esperado   (0 = cuadró)
// Solo puede haber UN turno abierto por negocio.
//
// Tabla DynamoDB "TablaCaja" (partición = negocio, orden = clave):
//   turno#abierto          → cuál es el turno abierto ahora (si no existe, la caja está cerrada)
//   turno#<fecha>#<id>     → el turno con sus totales
//   mov#<turnoId>#<hora>   → cada entrada o salida, con quién la hizo
// Los totales se SUMAN en DynamoDB (operación atómica): si dos cajeros
// registran al mismo tiempo, no se pierde ningún peso.
// =====================================================================

import { randomUUID } from "node:crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type { Miembro } from "../compartido/negocio";

const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLA = () => process.env.TABLA_CAJA;

export const MEDIOS_PAGO = ["efectivo", "nequi", "daviplata", "tarjeta", "transferencia"] as const;
export type MedioPago = typeof MEDIOS_PAGO[number];
export const CATEGORIAS = {
  entrada: ["aporte", "otro"],
  salida: ["proveedor", "gasto", "salario", "retiro", "otro"],
} as const;
export const SOLO_DUENO = ["salario", "retiro"]; // el empleado no paga salarios ni saca plata del negocio
const MAXIMO = 100_000_000; // tope de cualquier valor en pesos (evita errores de dedo enormes)

export class ErrorCaja extends Error {
  constructor(public codigo: number, mensaje: string) { super(mensaje); }
}

// Un valor en pesos: entero, de 0 al tope
export function pesos(valor: unknown, campo: string, minimo = 0): number {
  const numero = /^\d+$/.test(String(valor ?? "").trim()) ? Number(String(valor).trim()) : NaN;
  if (!(numero >= minimo && numero <= MAXIMO)) throw new ErrorCaja(400, `${campo} debe ser un número entero en pesos (sin puntos)`);
  return numero;
}

// Lo que se muestra de un turno: totales y cuánto efectivo debería haber
export function resumenTurno(turno: Record<string, unknown>) {
  const n = (campo: string) => Number(turno[campo] ?? 0);
  const ventas = Object.fromEntries(MEDIOS_PAGO.map((medio) => [medio, n(`ventas_${medio}`)]));
  const totalVentas = MEDIOS_PAGO.reduce((suma, medio) => suma + ventas[medio], 0);
  const esperado = n("base") + ventas.efectivo + n("entradas") - n("salidas");
  return {
    turno_id: turno.turno_id,
    estado: turno.estado,
    abierto_en: turno.abierto_en,
    abierto_por: turno.abierto_por,
    base: n("base"),
    ventas,
    total_ventas: totalVentas,
    cantidad_ventas: n("cantidad_ventas"),
    entradas: n("entradas"),
    salidas: n("salidas"),
    efectivo_esperado: esperado,
    ...(turno.estado === "cerrado"
      ? { cerrado_en: turno.cerrado_en, cerrado_por: turno.cerrado_por, contado: n("contado"), diferencia: n("contado") - esperado, nota: turno.nota ?? "" }
      : {}),
  };
}

// Turno de mentiras para la demo pública (nada se guarda)
function turnoDemo() {
  return {
    turno_id: "demo", estado: "abierto", abierto_en: new Date().toISOString(), abierto_por: "demo",
    base: 100000, ventas_efectivo: 0, entradas: 0, salidas: 0, cantidad_ventas: 0,
  };
}

// ---------- Leer el turno abierto (o null) ----------
export async function turnoAbierto(miembro: Miembro): Promise<Record<string, unknown> | null> {
  if (miembro.esDemo) return turnoDemo();
  const puntero = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: "turno#abierto" } }))).Item;
  if (!puntero) return null;
  const turno = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: puntero.turno_clave } }))).Item;
  return turno ?? null;
}

// ---------- Abrir ----------
export async function abrir(miembro: Miembro, datos: Record<string, unknown>) {
  const base = pesos(datos.base, "La base");
  const ahora = new Date().toISOString();
  const turnoId = randomUUID().slice(0, 8);
  const turno: Record<string, unknown> = {
    negocio: miembro.negocioId, clave: `turno#${ahora}#${turnoId}`, turno_id: turnoId, estado: "abierto",
    abierto_en: ahora, abierto_por: miembro.correo, base, entradas: 0, salidas: 0, cantidad_ventas: 0,
    ...Object.fromEntries(MEDIOS_PAGO.map((medio) => [`ventas_${medio}`, 0])),
  };
  if (miembro.esDemo) return { ...turno, ...turnoDemo(), base };

  // Las dos filas se escriben JUNTAS (transacción): o se abren las dos o ninguna.
  // La condición impide abrir un segundo turno si ya hay uno abierto.
  try {
    await dynamo.send(new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: TABLA(), Item: { negocio: miembro.negocioId, clave: "turno#abierto", turno_clave: turno.clave }, ConditionExpression: "attribute_not_exists(clave)" } },
        { Put: { TableName: TABLA(), Item: turno } },
      ],
    }));
  } catch (error) {
    if ((error as Error).name === "TransactionCanceledException") throw new ErrorCaja(409, "Ya hay una caja abierta. Ciérrala antes de abrir otra.");
    throw error;
  }
  return turno;
}

// ---------- Sumar una venta al turno abierto ----------
// Lo llama POST /caja/venta. Devuelve false si no hay turno abierto.
export async function sumarVenta(miembro: Miembro, medio: MedioPago, total: number): Promise<boolean> {
  if (miembro.esDemo) return true;
  const turno = await turnoAbierto(miembro);
  if (!turno) return false;
  await dynamo.send(new UpdateCommand({
    TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: turno.clave },
    UpdateExpression: "SET #medio = #medio + :total, cantidad_ventas = cantidad_ventas + :uno",
    ConditionExpression: "estado = :abierto",
    ExpressionAttributeNames: { "#medio": `ventas_${medio}` },
    ExpressionAttributeValues: { ":total": total, ":uno": 1, ":abierto": "abierto" },
  }));
  return true;
}

// ---------- Entradas y salidas ----------
export async function registrarMovimiento(miembro: Miembro, esDueno: boolean, datos: Record<string, unknown>) {
  // 1. Validar
  const tipo = String(datos.tipo ?? "") as keyof typeof CATEGORIAS;
  if (!(tipo in CATEGORIAS)) throw new ErrorCaja(400, "El tipo debe ser entrada o salida");
  const categoria = String(datos.categoria ?? "otro");
  if (!(CATEGORIAS[tipo] as readonly string[]).includes(categoria)) throw new ErrorCaja(400, `Categoría no válida para una ${tipo}`);
  if (SOLO_DUENO.includes(categoria) && !esDueno) throw new ErrorCaja(403, "Solo el dueño registra salarios y retiros");
  const valor = pesos(datos.valor, "El valor", 1);
  const descripcion = String(datos.descripcion ?? "").trim().slice(0, 120);
  if (categoria === "otro" && descripcion.length < 3) throw new ErrorCaja(400, "Explica en la descripción de qué es");

  // 2. Debe haber un turno abierto
  const turno = await turnoAbierto(miembro);
  if (!turno) throw new ErrorCaja(409, "Abre la caja primero");
  const ahora = new Date().toISOString();
  const movimiento = { tipo, categoria, valor, descripcion, por: miembro.correo, fecha: ahora };
  if (miembro.esDemo) return { movimiento, turno: resumenTurno({ ...turno, [tipo === "entrada" ? "entradas" : "salidas"]: valor }) };

  // 3. Guardar el movimiento y sumar al total del turno, juntos
  const totalCampo = tipo === "entrada" ? "entradas" : "salidas";
  await dynamo.send(new TransactWriteCommand({
    TransactItems: [
      { Put: { TableName: TABLA(), Item: { negocio: miembro.negocioId, clave: `mov#${turno.turno_id}#${ahora}#${randomUUID().slice(0, 4)}`, turno_id: turno.turno_id, ...movimiento } } },
      { Update: {
        TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: turno.clave },
        UpdateExpression: `SET ${totalCampo} = ${totalCampo} + :valor`, ConditionExpression: "estado = :abierto",
        ExpressionAttributeValues: { ":valor": valor, ":abierto": "abierto" },
      } },
    ],
  }));
  return { movimiento, turno: resumenTurno({ ...turno, [totalCampo]: Number(turno[totalCampo]) + valor }) };
}

// ---------- Cerrar (arqueo) ----------
export async function cerrar(miembro: Miembro, datos: Record<string, unknown>) {
  const contado = pesos(datos.contado, "El efectivo contado");
  const nota = String(datos.nota ?? "").trim().slice(0, 200);
  const turno = await turnoAbierto(miembro);
  if (!turno) throw new ErrorCaja(409, "No hay una caja abierta");
  const cerrado = { ...turno, estado: "cerrado", cerrado_en: new Date().toISOString(), cerrado_por: miembro.correo, contado, nota };
  if (miembro.esDemo) return resumenTurno(cerrado);

  await dynamo.send(new TransactWriteCommand({
    TransactItems: [
      { Update: {
        TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: turno.clave },
        UpdateExpression: "SET estado = :cerrado, cerrado_en = :en, cerrado_por = :por, contado = :contado, nota = :nota",
        ConditionExpression: "estado = :abierto",
        ExpressionAttributeValues: { ":cerrado": "cerrado", ":en": cerrado.cerrado_en, ":por": miembro.correo, ":contado": contado, ":nota": nota, ":abierto": "abierto" },
      } },
      { Delete: { TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: "turno#abierto" } } },
    ],
  }));
  // Leer de nuevo: entre leer y cerrar pudo entrar otra venta
  const final = (await dynamo.send(new GetCommand({ TableName: TABLA(), Key: { negocio: miembro.negocioId, clave: turno.clave } }))).Item ?? cerrado;
  return resumenTurno(final);
}

// ---------- Movimientos del turno abierto (para la lista en pantalla) ----------
export async function movimientosDelTurno(miembro: Miembro, turnoId: string) {
  if (miembro.esDemo) return [];
  const resultado = await dynamo.send(new QueryCommand({
    TableName: TABLA(),
    KeyConditionExpression: "negocio = :n AND begins_with(clave, :p)",
    ExpressionAttributeValues: { ":n": miembro.negocioId, ":p": `mov#${turnoId}#` },
    ScanIndexForward: false, Limit: 50,
  }));
  return (resultado.Items ?? []).map(({ tipo, categoria, valor, descripcion, por, fecha }) => ({ tipo, categoria, valor, descripcion, por, fecha }));
}

// ---------- Historial de turnos (solo el dueño) ----------
export async function historial(miembro: Miembro) {
  if (miembro.esDemo) return [];
  const resultado = await dynamo.send(new QueryCommand({
    TableName: TABLA(),
    KeyConditionExpression: "negocio = :n AND begins_with(clave, :p)",
    ExpressionAttributeValues: { ":n": miembro.negocioId, ":p": "turno#2" }, // "turno#2026…": excluye "turno#abierto"
    ScanIndexForward: false, Limit: 30,
  }));
  return (resultado.Items ?? []).map(resumenTurno);
}

// ---------- Borrar todo lo de caja de un negocio ("Borrar mis datos") ----------
export async function borrarCajaDelNegocio(negocioId: string) {
  let borradas = 0;
  let desde: Record<string, unknown> | undefined;
  do {
    const pagina = await dynamo.send(new QueryCommand({
      TableName: TABLA(), KeyConditionExpression: "negocio = :n",
      ExpressionAttributeValues: { ":n": negocioId }, ProjectionExpression: "negocio, clave", ExclusiveStartKey: desde,
    }));
    for (const fila of pagina.Items ?? []) {
      await dynamo.send(new DeleteCommand({ TableName: TABLA(), Key: { negocio: fila.negocio, clave: fila.clave } }));
      borradas++;
    }
    desde = pagina.LastEvaluatedKey;
  } while (desde);
  return borradas;
}
