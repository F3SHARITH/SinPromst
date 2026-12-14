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
  const consulta = sinAcentos(texto).replace(/[¿?¡!.,]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (consulta.length < 2) return [];
  const tokensConsulta = new Set(consulta.split(" ").filter((x) => x.length > 1));
  return productos.filter(inventarioDisponible).map((producto) => {
    const nombre = sinAcentos(producto.nombre).replace(/\s+/g, " ").trim();
    const tokensNombre = new Set(nombre.split(" ").filter((x) => x.length > 1));
    const comunes = [...tokensConsulta].filter((x) => tokensNombre.has(x)).length;
    const union = new Set([...tokensConsulta, ...tokensNombre]).size || 1;
    const palabras = comunes / union;
    const consultaCompacta = consulta.replace(/\s/g, "");
    const nombreCompacto = nombre.replace(/\s/g, "");
    const caracteres = 1 - distanciaEdicion(consultaCompacta, nombreCompacto)
      / Math.max(consultaCompacta.length, nombreCompacto.length, 1);
    return { producto, puntuacion: palabras * 0.58 + caracteres * 0.42 };
  }).filter((x) => x.puntuacion >= 0.30)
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
