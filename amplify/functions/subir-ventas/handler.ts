// =====================================================================
// subir-ventas · POST /subir-ventas   "Cargar datos" (solo administrador)
// ---------------------------------------------------------------------
// La app lee el Excel o CSV del negocio y manda las filas en JSON:
//   { "modo": "validar" | "confirmar", "tipo": "ventas" | "productos" | "clientes", "filas": [...] }
// Esta Lambda revisa cada fila y, si el modo es "confirmar", guarda las
// filas buenas en la carpeta DE ESE NEGOCIO en S3. Athena lee esas
// carpetas, así que los datos nuevos aparecen solos en las consultas.
//   - ventas:    se SUMAN (un archivo nuevo por carga)
//   - productos: se ACTUALIZAN por código (los que existen cambian, los nuevos se agregan)
//   - clientes:  igual que productos
// Pasos: 1. permisos y petición  2. revisar fila por fila
//        3. (confirmar) guardar en S3  4. responder
// =====================================================================

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { responder, responderError, registrar, leerCuerpoJson } from "../compartido/respuestas";
import { esAdministrador } from "../compartido/roles";
import { negocioDelUsuario } from "../compartido/negocio";
import { olvidarCache } from "../compartido/cache";
import { exigirTerminos } from "../compartido/terminos";
import { COLUMNAS, DIAS, Fila, aCsv, agregarVentas, escribirTabla, hoyColombia, leerTabla } from "../compartido/archivos-negocio";

const s3 = new S3Client({});
const LIMITE_FILAS = 5000;
const LIMITE_DEMO = 500; // la cuenta demo pública sube menos, para cuidar los datos de la demo
const TIPOS = ["ventas", "productos", "clientes"] as const;
type Tipo = typeof TIPOS[number];
const CANALES = ["local", "whatsapp", "telegram", "domicilio"];
const ID_VALIDO = /^[A-Za-z0-9_-]{1,20}$/;
const MEDIOS_PAGO = ["efectivo", "nequi", "daviplata", "tarjeta", "transferencia"]; // los mismos de la Caja

type Revision = { limpia?: Fila; error?: string };
type Entrada = Record<string, unknown>;

const entero = (valor: unknown) => (/^\d+$/.test(String(valor ?? "").trim()) ? Number(String(valor).trim()) : NaN);
const leer = (fila: Entrada) => (campo: string) => String(fila[campo] ?? "").trim();

// ---------- 2a. Una fila de VENTAS ----------
export function revisarVenta(fila: Entrada, productos: Set<string>, clientes: Set<string>): Revision {
  const texto = leer(fila);

  const ventaId = texto("venta_id");
  if (!ID_VALIDO.test(ventaId)) return { error: "venta_id debe tener letras o números (máx. 20)" };

  const fecha = texto("fecha");
  const dia = new Date(`${fecha}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(dia.getTime()) || dia.toISOString().slice(0, 10) !== fecha) {
    return { error: "La fecha debe ser AAAA-MM-DD" };
  }
  if (fecha > hoyColombia()) return { error: "La fecha no puede ser futura" };

  // El día de la semana se calcula de la fecha; si viene escrito, debe coincidir
  const diaCalculado = DIAS[dia.getUTCDay()];
  const diaEscrito = texto("dia_semana").toLowerCase();
  if (diaEscrito && diaEscrito !== diaCalculado) return { error: `El ${fecha} fue ${diaCalculado}, no ${diaEscrito}` };

  // El producto debe existir en ESTE negocio; el cliente es opcional (vacío = cliente ocasional)
  const productoId = texto("producto_id");
  if (!productos.has(productoId)) return { error: `El producto "${productoId}" no está en tus productos. Cárgalo primero.` };
  const clienteId = texto("cliente_id");
  if (clienteId && !clientes.has(clienteId)) return { error: `El cliente "${clienteId}" no está en tus clientes (déjalo vacío si fue ocasional)` };

  const cantidad = entero(fila.cantidad);
  if (!(cantidad >= 1 && cantidad <= 1000)) return { error: "La cantidad debe ser un número entero de 1 a 1.000" };
  const precio = entero(fila.precio_unitario);
  if (!(precio >= 1 && precio <= 10_000_000)) return { error: "precio_unitario debe ser un número entero en pesos" };
  const total = texto("total") === "" ? cantidad * precio : entero(fila.total);
  if (total !== cantidad * precio) return { error: `El total debe ser cantidad × precio (${cantidad * precio})` };

  const canal = texto("canal").toLowerCase() || "local";
  if (!CANALES.includes(canal)) return { error: "El canal debe ser local, whatsapp, telegram o domicilio" };
  const medioPago = texto("medio_pago").toLowerCase();
  if (medioPago && !MEDIOS_PAGO.includes(medioPago)) return { error: `medio_pago debe ser: ${MEDIOS_PAGO.join(", ")} (o vacío)` };

  return {
    limpia: {
      venta_id: ventaId, fecha, dia_semana: diaCalculado, cliente_id: clienteId, producto_id: productoId,
      cantidad: String(cantidad), precio_unitario: String(precio), total: String(total), canal, medio_pago: medioPago,
    },
  };
}

// ---------- 2b. Una fila de PRODUCTOS (o SERVICIOS) ----------
// Plantilla avanzada: además de lo básico, datos que un negocio real necesita para
// controlar su inventario (código de barras, mínimo, proveedor, vencimiento, IVA…).
// Solo son obligatorios: producto_id, nombre, costo, precio e inventario_actual (este último no en servicios).
const UNIDADES = ["unidad", "kg", "g", "lb", "l", "ml", "paquete", "caja", "docena", "metro", "hora", "sesion"];
const IVAS = ["0", "5", "19"]; // tarifas de IVA en Colombia
function revisarProducto(fila: Entrada): Revision {
  const texto = leer(fila);
  // 1. Lo básico
  const id = texto("producto_id");
  if (!ID_VALIDO.test(id)) return { error: "producto_id debe tener letras o números (máx. 20), por ejemplo P001" };
  const nombre = texto("nombre").slice(0, 80);
  if (nombre.length < 2) return { error: "Escribe el nombre del producto" };
  const tipo = (texto("tipo").toLowerCase() || "producto").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!["producto", "servicio"].includes(tipo)) return { error: 'tipo debe ser "producto" o "servicio"' };
  const categoria = texto("categoria").slice(0, 40) || "General";
  const costo = entero(fila.costo);
  const precio = entero(fila.precio);
  if (!(precio >= 1 && precio <= 10_000_000)) return { error: "El precio debe ser un número entero en pesos (sin puntos)" };
  if (!(costo >= 0 && costo <= precio)) return { error: "El costo debe ser un número entero y no puede ser mayor que el precio" };

  // 2. Existencias: un servicio no tiene; un producto sí (0 o más)
  let inventario = "";
  if (tipo === "producto") {
    const cantidad = entero(fila.inventario_actual);
    if (!(cantidad >= 0 && cantidad <= 1_000_000)) return { error: "inventario_actual debe ser un número entero (0 o más)" };
    inventario = String(cantidad);
  }
  const minimo = texto("stock_minimo") === "" ? 5 : entero(fila.stock_minimo);
  if (!(minimo >= 0 && minimo <= 1_000_000)) return { error: "stock_minimo debe ser un número entero (0 o más)" };

  // 3. Lo opcional (si viene, se revisa)
  const codigoBarras = texto("codigo_barras").replace(/\s/g, "");
  if (codigoBarras && !/^\d{8,14}$/.test(codigoBarras)) return { error: "codigo_barras debe tener entre 8 y 14 números" };
  const unidad = (texto("unidad_medida").toLowerCase() || (tipo === "servicio" ? "sesion" : "unidad")).replace("sesión", "sesion");
  if (!UNIDADES.includes(unidad)) return { error: `unidad_medida debe ser una de: ${UNIDADES.join(", ")}` };
  const iva = texto("iva_porcentaje").replace("%", "") || "0";
  if (!IVAS.includes(iva)) return { error: "iva_porcentaje debe ser 0, 5 o 19" };
  const vence = texto("fecha_vencimiento");
  if (vence && !/^\d{4}-\d{2}-\d{2}$/.test(vence)) return { error: "fecha_vencimiento debe ser AAAA-MM-DD (por ejemplo 2027-03-31)" };
  const duracion = texto("duracion_minutos");
  if (duracion && !(entero(duracion) >= 1 && entero(duracion) <= 1440)) return { error: "duracion_minutos debe ser un número de 1 a 1440" };

  return {
    limpia: {
      producto_id: id, nombre, categoria, costo: String(costo), precio: String(precio), inventario_actual: inventario,
      activo: "si", // cargar un producto lo deja activo (si estaba retirado, vuelve)
      tipo, codigo_barras: codigoBarras, subcategoria: texto("subcategoria").slice(0, 40), marca: texto("marca").slice(0, 40),
      presentacion: texto("presentacion").slice(0, 40), unidad_medida: unidad, iva_porcentaje: iva, stock_minimo: String(minimo),
      proveedor: texto("proveedor").slice(0, 60), fecha_vencimiento: vence, ubicacion: texto("ubicacion").slice(0, 40),
      duracion_minutos: duracion, descripcion: texto("descripcion").slice(0, 200),
    },
  };
}

// ---------- 2c. Una fila de CLIENTES ----------
export function revisarCliente(fila: Entrada): Revision {
  const texto = leer(fila);
  const id = texto("cliente_id");
  if (!ID_VALIDO.test(id)) return { error: "cliente_id debe tener letras o números (máx. 20), por ejemplo C001" };
  const nombre = texto("nombre").slice(0, 80);
  if (nombre.length < 2) return { error: "Escribe el nombre del cliente" };
  const barrio = texto("barrio").slice(0, 60);
  const telefono = texto("telefono").replace(/[\s()-]/g, "").replace(/^\+?57/, "");
  if (telefono && !/^3\d{9}$/.test(telefono)) return { error: "El teléfono debe ser un celular de 10 dígitos que empiece por 3 (o déjalo vacío)" };
  const fecha = texto("fecha_registro") || hoyColombia();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return { error: "fecha_registro debe ser AAAA-MM-DD (o déjala vacía)" };
  return { limpia: { cliente_id: id, nombre, barrio, fecha_registro: fecha, telefono } };
}

// Une lo que ya había con lo nuevo: el código manda (lo nuevo reemplaza al viejo con el mismo código)
function actualizarPorCodigo(existentes: Fila[], nuevas: Fila[], campoId: string): Fila[] {
  const porId = new Map(existentes.map((fila) => [fila[campoId], fila]));
  for (const fila of nuevas) porId.set(fila[campoId], fila);
  return [...porId.values()];
}

export const handler = async (evento: APIGatewayProxyEventV2WithJWTAuthorizer): Promise<APIGatewayProxyResultV2> => {
  // 1. Solo el administrador carga datos, y siempre a SU negocio
  if (!esAdministrador(evento)) return responderError(403, "Tu rol no tiene acceso a esta acción");
  const miembro = await negocioDelUsuario(evento);
  if (!miembro) return responderError(403, "Tu usuario no pertenece a ningún negocio");

  let datos: Record<string, unknown>;
  try {
    datos = leerCuerpoJson(evento);
  } catch {
    return responderError(400, "El cuerpo debe ser JSON");
  }
  const modo = String(datos.modo ?? "");
  if (!["validar", "confirmar"].includes(modo)) return responderError(400, "El modo debe ser validar o confirmar");
  // Revisar el archivo se puede siempre; GUARDARLO exige haber aceptado los términos
  if (modo === "confirmar") {
    const bloqueo = await exigirTerminos(evento, miembro);
    if (bloqueo) return bloqueo;
  }
  const tipo = String(datos.tipo ?? "ventas") as Tipo; // sin "tipo" = ventas (como antes)
  if (!TIPOS.includes(tipo)) return responderError(400, "El tipo debe ser ventas, productos o clientes");
  const filas = Array.isArray(datos.filas) ? (datos.filas as Entrada[]) : [];
  if (!filas.length) return responderError(400, `No llegaron ${tipo} para cargar`);
  const limite = miembro.esDemo ? LIMITE_DEMO : LIMITE_FILAS;
  if (filas.length > limite) return responderError(400, `Máximo ${limite.toLocaleString("es-CO")} filas por archivo`);

  // 2. Revisar fila por fila (la fila 1 es la primera, sin contar los títulos)
  const [productos, clientes] = await Promise.all([leerTabla("productos", miembro.negocioId), leerTabla("clientes", miembro.negocioId)]);
  const idsProductos = new Set(productos.map((p) => p.producto_id));
  const idsClientes = new Set(clientes.map((c) => c.cliente_id));
  if (tipo === "ventas" && !idsProductos.size) {
    return responderError(400, "Primero carga tus productos: cada venta debe ser de un producto que exista.");
  }

  const validas: Fila[] = [];
  const errores: { fila: number; error: string }[] = [];
  const vistos = new Set<string>();
  filas.forEach((fila, indice) => {
    const revision = tipo === "ventas" ? revisarVenta(fila ?? {}, idsProductos, idsClientes)
      : tipo === "productos" ? revisarProducto(fila ?? {}) : revisarCliente(fila ?? {});
    // Un mismo código no puede venir dos veces en el mismo archivo
    const campoId = tipo === "ventas" ? "venta_id" : tipo === "productos" ? "producto_id" : "cliente_id";
    if (revision.limpia && vistos.has(revision.limpia[campoId])) revision.error = `El código ${revision.limpia[campoId]} está repetido en el archivo`;
    if (revision.limpia && !revision.error) {
      vistos.add(revision.limpia[campoId]);
      validas.push(revision.limpia);
    } else errores.push({ fila: indice + 1, error: revision.error! });
  });

  const respuesta: Record<string, unknown> = {
    modo,
    tipo,
    recibidas: filas.length,
    validas: validas.length,
    errores: errores.slice(0, 100), // como máximo 100 errores, para no mandar una respuesta enorme
    total_errores: errores.length,
  };

  // 3. Confirmar: guardar las filas válidas en la carpeta del negocio
  if (modo === "confirmar") {
    if (validas.length && miembro.esDemo) {
      // Modo demo: se guarda en una carpeta aparte que Athena NO lee, para no cambiar lo que ven todos
      const archivo = `vendemas/demo-subidas/${tipo}-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.csv`;
      await s3.send(new PutObjectCommand({ Bucket: process.env.BUCKET_DATOS, Key: archivo, Body: aCsv(COLUMNAS[tipo], validas), ContentType: "text/csv; charset=utf-8" }));
      respuesta.modo_demo = true;
    } else if (validas.length && tipo === "ventas") {
      await agregarVentas(miembro.negocioId, `subida-${new Date().toISOString().replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}.csv`, validas);
    } else if (validas.length && tipo === "productos") {
      await escribirTabla("productos", miembro.negocioId, actualizarPorCodigo(productos, validas, "producto_id"));
    } else if (validas.length && tipo === "clientes") {
      await escribirTabla("clientes", miembro.negocioId, actualizarPorCodigo(clientes, validas, "cliente_id"));
    }
    // Los datos cambiaron: la caché del día ya no sirve (la próxima visita recalcula)
    if (validas.length && !miembro.esDemo) await olvidarCache(miembro.negocioId, true);
    respuesta.guardadas = validas.length;
    registrar("info", "datos_cargados", { negocio: miembro.negocioId, tipo, filas: validas.length, errores: errores.length });
  }

  // 4. Responder (200 aunque haya errores: los errores son por fila)
  return responder(200, respuesta);
};
