export const sinAcentos = (texto) => String(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export const inventarioDisponible = (producto) => Number(producto.inventario_actual) > 0;

function distanciaEdicion(a, b) {
  const anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      actual[j] = Math.min(actual[j - 1] + 1, anterior[j] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior.splice(0, anterior.length, ...actual);
  }
  return anterior[b.length];
}

export function productosParecidos(texto, productos) {
  const ignorar = new Set(["quiero", "quisiera", "deseo", "deme", "dame", "por", "favor", "hay", "tiene", "tienes", "necesito", "comprar", "pedir", "pedido", "un", "una", "el", "la", "de", "del", "y", "para", "kg", "kilo", "kilos", "g", "gr", "gramo", "gramos", "lb", "libras", "l", "litro", "litros", "ml", "unidad", "unidades", "paquete", "paquetes"]);
  const tokens = (valor) => sinAcentos(valor).replace(/[^a-z0-9. ]/g, " ").replace(/\d+(?:\.\d+)?/g, " ").split(/\s+/).filter((x) => x.length > 1 && !ignorar.has(x));
  const consulta = tokens(String(texto).slice(0, 120));
  if (!consulta.length) return [];
  return productos.filter(inventarioDisponible).map((producto) => {
    const nombre = tokens(producto.nombre);
    if (!nombre.length) return { producto, puntuacion: 0 };
    const similitudes = consulta.map((palabra) => Math.max(...nombre.map((candidata) =>
      1 - distanciaEdicion(palabra, candidata) / Math.max(palabra.length, candidata.length, 1))));
    const mejor = Math.max(...similitudes);
    const promedio = similitudes.reduce((suma, valor) => suma + valor, 0) / similitudes.length;
    const coincidencias = consulta.filter((palabra) => nombre.includes(palabra)).length;
    return { producto, puntuacion: promedio * 0.55 + mejor * 0.3 + coincidencias / consulta.length * 0.15 };
  }).filter((x) => x.puntuacion >= 0.62)
    .sort((a, b) => b.puntuacion - a.puntuacion || String(a.producto.nombre).localeCompare(String(b.producto.nombre), "es"))
    .slice(0, 5).map((x) => x.producto);
}

export function opcionesDeProducto(texto, productos) {
  const consulta = sinAcentos(texto).replace(/[¿?¡!.,]/g, " ").replace(/\s+/g, " ").trim();
  const disponibles = productos.filter(inventarioDisponible);
  const exactos = disponibles.filter((producto) => sinAcentos(producto.nombre) === consulta);
  if (exactos.length) return { producto: exactos[0] };
  const parciales = disponibles.filter((producto) => sinAcentos(producto.nombre).includes(consulta) || consulta.includes(sinAcentos(producto.nombre)));
  if (parciales.length === 1) return { producto: parciales[0] };
  if (parciales.length > 1) return { sugerencias: parciales.slice(0, 5) };
  const agotados = productos.filter((producto) => sinAcentos(producto.nombre) === consulta || sinAcentos(producto.nombre).includes(consulta));
  return { agotado: agotados[0] ?? null, sugerencias: productosParecidos(texto, productos) };
}

export function promptSugerencias(texto, sugerencias) {
  if (!sugerencias.length) return `No encontré “${texto}” en el inventario ni opciones parecidas con existencias. Prueba con otro nombre o escribe /cancelar.`;
  const lista = sugerencias.map((producto, i) => `${i + 1}. ${producto.nombre} · ${Number(producto.inventario_actual)} disponibles · $${Number(producto.precio).toLocaleString("es-CO")}`).join("\n");
  return `No encontré “${texto}” disponible. Estas opciones se parecen y sí hay en la tienda:\n\n${lista}\n\nResponde con el número de la opción que prefieres. Escribe 0 o “ninguna” para omitirla.`;
}

export function agregarAlCarrito(sesion, producto, cantidad) {
  const existente = sesion.carrito.find((item) => item.producto_id === producto.producto_id);
  if (existente) existente.cantidad += cantidad;
  else sesion.carrito.push({ producto_id: producto.producto_id, nombre: producto.nombre, cantidad, precio_unitario: Number(producto.precio) });
  sesion.carrito = sesion.carrito.map((item) => ({ ...item, total: item.cantidad * item.precio_unitario }));
}

export function resumenCarrito(sesion) {
  const total = sesion.carrito.reduce((suma, item) => suma + item.total, 0);
  const lineas = sesion.carrito.map((item) => `${item.cantidad} × ${item.nombre} · $${item.total.toLocaleString("es-CO")}`).join("\n");
  return `Tu pedido hasta ahora:\n${lineas}\nTotal estimado: $${total.toLocaleString("es-CO")}`;
}
