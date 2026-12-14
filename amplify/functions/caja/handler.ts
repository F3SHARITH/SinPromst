// =====================================================================
// caja · La "caja registradora" de VendeMás (una Lambda, varias rutas)
// ---------------------------------------------------------------------
//   GET  /productos          productos del negocio (para la caja y la pantalla Productos)
//   PUT  /productos/{id}     cambiar precio, existencias o retirarlo/reactivarlo (solo administrador)
//   GET  /caja/clientes      clientes del negocio (para elegir en la caja)
//   POST /caja/clientes      crear un cliente nuevo desde la caja
//   POST /caja/venta         registrar una venta: guarda la venta, DESCUENTA el inventario
//                            y la suma al turno abierto según su medio de pago
//   GET  /caja/turno         el turno abierto (o null) con sus totales y movimientos
//   POST /caja/turno/abrir   abrir la caja con la base
//   POST /caja/movimientos   entradas y salidas de plata (proveedor, gastos, salarios…)
//   POST /caja/turno/cerrar  cerrar con el arqueo (contado vs. esperado)
//   GET  /caja/turnos        historial de turnos con su diferencia (solo el dueño)
// La lógica de los turnos está en turnos.ts.
// Lo usan el administrador y el colaborador (el colaborador no ve el costo).
// RETIRAR un producto: no se borra del archivo (las ventas viejas necesitan su nombre),
// se marca activo = "no". Así sale de la caja y no se puede vender, y se puede reactivar.
// Cada negocio solo toca SUS archivos (compartido/archivos-negocio.ts).
// Nota para la sustentación: el inventario vive en un archivo CSV por negocio
// que se lee y se reescribe en cada venta. Para un hackathon es suficiente;
// con muchas cajas vendiendo al mismo tiempo, iría a DynamoDB.
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { randomUUID } from "node:crypto";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";
import { Miembro, negocioDelUsuario } from "../compartido/negocio";
import { DIAS, Fila, agregarVentas, escribirTabla, esServicio, estaActivo, hoyColombia, leerTabla } from "../compartido/archivos-negocio";
import { olvidarCache } from "../compartido/cache";
import * as turnos from "./turnos";
import { exigirTerminos } from "../compartido/terminos";

const CANALES = ["local", "whatsapp", "telegram", "domicilio"];
const entero = (valor: unknown) => (/^\d+$/.test(String(valor ?? "").trim()) ? Number(String(valor).trim()) : NaN);
const AVISO_DEMO = "Modo demo: la venta se calculó, pero no se guarda para no cambiar los datos que ven todos.";

// Lo que se muestra de un producto (contrato 3.1). El empleado NO ve el costo ni el proveedor.
// Un servicio no tiene existencias: inventario_actual = null.
function productoParaMostrar(p: Fila, verCosto: boolean) {
  return {
    producto_id: p.producto_id,
    nombre: p.nombre,
    tipo: esServicio(p) ? "servicio" : "producto",
    categoria: p.categoria,
    subcategoria: p.subcategoria ?? "",
    marca: p.marca ?? "",
    presentacion: p.presentacion ?? "",
    unidad_medida: p.unidad_medida || "unidad",
    codigo_barras: p.codigo_barras ?? "",
    precio: Number(p.precio),
    iva_porcentaje: Number(p.iva_porcentaje || 0),
    inventario_actual: esServicio(p) ? null : Number(p.inventario_actual),
    stock_minimo: p.stock_minimo ? Number(p.stock_minimo) : 5,
    fecha_vencimiento: p.fecha_vencimiento ?? "",
    ubicacion: p.ubicacion ?? "",
    descripcion: p.descripcion ?? "",
    activo: estaActivo(p),
    ...(verCosto ? { costo: Number(p.costo), proveedor: p.proveedor ?? "" } : {}),
  };
}

// ---------- GET /productos ----------
async function listarProductos(miembro: Miembro, verCosto: boolean) {
  const productos = await leerTabla("productos", miembro.negocioId);
  // El colaborador solo ve los que se pueden vender; el administrador ve todos (también los retirados)
  const visibles = verCosto ? productos : productos.filter(estaActivo);
  const lista = visibles.map((p) => productoParaMostrar(p, verCosto)).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return responder(200, { productos: lista });
}

// ---------- PUT /productos/{id} ----------
async function editarProducto(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
  const id = evento.pathParameters?.id ?? "";
  const datos = leerCuerpoJson(evento);
  const productos = await leerTabla("productos", miembro.negocioId);
  const producto = productos.find((p) => p.producto_id === id);
  if (!producto) return responderError(404, "Ese producto no existe");

  // 1. Solo cambia lo que llega; cada valor se valida
  const nuevo = { ...producto };
  if (datos.precio !== undefined) {
    const precio = entero(datos.precio);
    if (!(precio >= 1 && precio <= 10_000_000)) return responderError(400, "El precio debe ser un número entero en pesos");
    if (precio < Number(producto.costo)) return responderError(400, "El precio no puede ser menor que el costo");
    nuevo.precio = String(precio);
  }
  if (datos.inventario_actual !== undefined && esServicio(producto)) return responderError(400, "Un servicio no tiene existencias");
  if (datos.inventario_actual !== undefined) {
    const inventario = entero(datos.inventario_actual);
    if (!(inventario >= 0 && inventario <= 1_000_000)) return responderError(400, "Las existencias deben ser un número entero (0 o más)");
    nuevo.inventario_actual = String(inventario);
  }
  if (datos.activo !== undefined) {
    if (typeof datos.activo !== "boolean") return responderError(400, "activo debe ser true o false");
    nuevo.activo = datos.activo ? "si" : "no";
  }

  // 2. Guardar (en la demo no se guarda)
  if (!miembro.esDemo) {
    await escribirTabla("productos", miembro.negocioId, productos.map((p) => (p.producto_id === id ? nuevo : p)));
    registrar("info", datos.activo === false ? "producto_retirado" : "producto_editado", { negocio: miembro.negocioId });
  }
  return responder(200, { producto: productoParaMostrar(nuevo, true), ...(miembro.esDemo ? { modo_demo: true, aviso: "Modo demo: el cambio no se guarda." } : {}) });
}

// ---------- GET /caja/clientes ----------
async function listarClientes(miembro: Miembro) {
  const clientes = await leerTabla("clientes", miembro.negocioId);
  const lista = clientes
    .map((c) => ({ cliente_id: c.cliente_id, nombre: c.nombre, barrio: c.barrio, telefono: c.telefono ?? "" }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return responder(200, { clientes: lista });
}

// ---------- POST /caja/clientes ----------
async function crearCliente(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  const datos = leerCuerpoJson(evento);
  const nombre = String(datos.nombre ?? "").trim().slice(0, 80);
  const barrio = String(datos.barrio ?? "").trim().slice(0, 60);
  const telefono = String(datos.telefono ?? "").replace(/[\s()-]/g, "").replace(/^\+?57/, "");
  const errores: Record<string, string> = {};
  if (nombre.length < 2) errores.nombre = "Escribe el nombre del cliente";
  if (telefono && !/^3\d{9}$/.test(telefono)) errores.telefono = "Celular de 10 dígitos que empiece por 3";
  if (Object.keys(errores).length) return responder(400, { error: "Revisa los campos marcados", errores });

  // Código corto y único: "C" + la hora en base 36 (por ejemplo CMJ4K2Q1)
  const cliente: Fila = { cliente_id: `C${Date.now().toString(36).toUpperCase()}`, nombre, barrio, fecha_registro: hoyColombia(), telefono };
  if (!miembro.esDemo) {
    const clientes = await leerTabla("clientes", miembro.negocioId);
    await escribirTabla("clientes", miembro.negocioId, [...clientes, cliente]);
    registrar("info", "cliente_creado", { negocio: miembro.negocioId });
  }
  return responder(201, { cliente, ...(miembro.esDemo ? { modo_demo: true } : {}) });
}

// ---------- POST /caja/venta ----------
async function registrarVenta(evento: APIGatewayProxyEventV2WithJWTAuthorizer, miembro: Miembro) {
  // 1. Leer y validar la petición
  const datos = leerCuerpoJson(evento);
  const items = Array.isArray(datos.items) ? (datos.items as Record<string, unknown>[]) : [];
  if (!items.length) return responderError(400, "Agrega al menos un producto a la venta");
  if (items.length > 30) return responderError(400, "Máximo 30 productos distintos por venta");
  const canal = String(datos.canal ?? "local").toLowerCase();
  if (!CANALES.includes(canal)) return responderError(400, "El canal debe ser local, whatsapp, telegram o domicilio");
  const medioPago = String(datos.medio_pago ?? "efectivo").toLowerCase() as turnos.MedioPago;
  if (!turnos.MEDIOS_PAGO.includes(medioPago)) return responderError(400, `El medio de pago debe ser: ${turnos.MEDIOS_PAGO.join(", ")}`);

  // Sin caja abierta no se vende: así toda la plata queda dentro de un turno
  if (!miembro.esDemo && !(await turnos.turnoAbierto(miembro))) return responderError(409, "Abre la caja primero");

  // 2. Los productos y clientes del negocio (el PRECIO sale de aquí, nunca del navegador)
  const [productos, clientes] = await Promise.all([leerTabla("productos", miembro.negocioId), leerTabla("clientes", miembro.negocioId)]);
  const clienteId = String(datos.cliente_id ?? "").trim();
  const cliente = clientes.find((c) => c.cliente_id === clienteId);
  if (clienteId && !cliente) return responderError(400, "Ese cliente no existe en tu negocio");

  // 3. Revisar cada producto y que alcancen las existencias
  const porId = new Map(productos.map((p) => [p.producto_id, { ...p }]));
  const lineas: { producto: Fila; cantidad: number; precio: number }[] = [];
  for (const item of items) {
    const producto = porId.get(String(item.producto_id ?? ""));
    if (!producto) return responderError(400, "Uno de los productos no existe en tu negocio");
    if (!estaActivo(producto)) return responderError(400, `${producto.nombre} está retirado: no se puede vender`);
    const cantidad = entero(item.cantidad);
    if (!(cantidad >= 1 && cantidad <= 1000)) return responderError(400, "Cada cantidad debe ser un número entero de 1 a 1.000");
    // Un servicio no tiene existencias: no se revisan ni se descuentan
    if (!esServicio(producto)) {
      const quedan = Number(producto.inventario_actual);
      if (cantidad > quedan) return responderError(409, `Solo quedan ${quedan} de ${producto.nombre}`);
      producto.inventario_actual = String(quedan - cantidad); // se descuenta ya (por si viene repetido)
    }
    lineas.push({ producto, cantidad, precio: Number(producto.precio) });
  }

  // 4. Armar las filas de la venta (una por producto, igual que las ventas cargadas por Excel)
  const ahora = new Date();
  const fecha = hoyColombia();
  const diaSemana = DIAS[new Date(`${fecha}T00:00:00Z`).getUTCDay()];
  const ventaId = `K${ahora.getTime().toString(36).toUpperCase()}`;
  const filas: Fila[] = lineas.map((linea, i) => ({
    venta_id: `${ventaId}-${i + 1}`, fecha, dia_semana: diaSemana, cliente_id: clienteId,
    producto_id: linea.producto.producto_id, cantidad: String(linea.cantidad),
    precio_unitario: String(linea.precio), total: String(linea.cantidad * linea.precio), canal, medio_pago: medioPago,
  }));
  const total = filas.reduce((suma, f) => suma + Number(f.total), 0);

  // 5. Guardar la venta, descontar el inventario y olvidar los reportes del día (en la demo no se guarda nada)
  if (!miembro.esDemo) {
    await agregarVentas(miembro.negocioId, `caja-${fecha}-${randomUUID().slice(0, 8)}.csv`, filas);
    await escribirTabla("productos", miembro.negocioId, productos.map((p) => porId.get(p.producto_id) ?? p));
    await turnos.sumarVenta(miembro, medioPago, total);
    await olvidarCache(miembro.negocioId, false);
    registrar("info", "venta_registrada", { negocio: miembro.negocioId, productos: filas.length, canal, medio_pago: medioPago });
  }

  // 6. El recibo
  const hora = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" }).format(ahora);
  return responder(201, {
    venta_id: ventaId, fecha, hora, canal, medio_pago: medioPago, total,
    cliente: cliente ? { cliente_id: cliente.cliente_id, nombre: cliente.nombre } : null,
    items: lineas.map((l) => ({ producto_id: l.producto.producto_id, nombre: l.producto.nombre, cantidad: l.cantidad, precio_unitario: l.precio, total: l.cantidad * l.precio, quedan: esServicio(l.producto) ? null : Number(l.producto.inventario_actual) })),
    ...(miembro.esDemo ? { modo_demo: true, aviso: AVISO_DEMO } : {}),
  });
}

// ---------- GET /caja/turno ----------
async function verTurno(miembro: Miembro) {
  const turno = await turnos.turnoAbierto(miembro);
  if (!turno) return responder(200, { turno: null, movimientos: [] });
  return responder(200, {
    turno: turnos.resumenTurno(turno),
    movimientos: await turnos.movimientosDelTurno(miembro, String(turno.turno_id)),
    ...(miembro.esDemo ? { modo_demo: true, aviso: "Modo demo: la caja aparece abierta con una base de ejemplo y nada se guarda." } : {}),
  });
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  try {
    // 1. ¿De qué negocio es quien vende?
    const miembro = await negocioDelUsuario(evento);
    if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");

    // 1b. Para GUARDAR (todo lo que no es GET) hay que haber aceptado los términos
    if (evento.requestContext.http.method !== "GET") {
      const bloqueo = await exigirTerminos(evento, miembro);
      if (bloqueo) return bloqueo;
    }

    // 2. Cada ruta
    switch (evento.routeKey) {
      case "GET /productos": return await listarProductos(miembro, esAdministrador(evento));
      case "PUT /productos/{id}": return await editarProducto(evento, miembro);
      case "GET /caja/clientes": return await listarClientes(miembro);
      case "POST /caja/clientes": return await crearCliente(evento, miembro);
      case "POST /caja/venta": return await registrarVenta(evento, miembro);
      case "GET /caja/turno": return await verTurno(miembro);
      case "POST /caja/turno/abrir":
        return responder(201, { turno: turnos.resumenTurno(await turnos.abrir(miembro, leerCuerpoJson(evento))), ...(miembro.esDemo ? { modo_demo: true } : {}) });
      case "POST /caja/movimientos":
        return responder(201, { ...await turnos.registrarMovimiento(miembro, esAdministrador(evento), leerCuerpoJson(evento)), ...(miembro.esDemo ? { modo_demo: true } : {}) });
      case "POST /caja/turno/cerrar":
        return responder(200, { turno: await turnos.cerrar(miembro, leerCuerpoJson(evento)), ...(miembro.esDemo ? { modo_demo: true } : {}) });
      case "GET /caja/turnos":
        if (!esAdministrador(evento)) return responderError(403, "Solo el dueño ve el historial de la caja");
        return responder(200, { turnos: await turnos.historial(miembro) });
      default: return responderError(404, "Ruta no encontrada");
    }
  } catch (error) {
    if (error instanceof turnos.ErrorCaja) return responderError(error.codigo, error.message);
    if (error instanceof SyntaxError || (error as Error).message === "no es un objeto") return responderError(400, "El cuerpo debe ser JSON");
    registrar("error", "caja_fallo", { ruta: evento.routeKey, mensaje: (error as Error).message });
    return responderError(502, "No pudimos completar la operación. Intenta de nuevo.");
  }
};
