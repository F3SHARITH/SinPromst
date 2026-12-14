// =====================================================================
// api.js · Todas las llamadas a la API de VendeMás (Kevin + Sharith)
// ---------------------------------------------------------------------
// Cada petición lleva el token de Cognito en el encabezado "authorization".
// Sin VITE_API_URL, la app usa los JSON de ejemplo (modo sin conexión).
// =====================================================================

import accionesEjemplo from './datos/acciones.json'
import adnEjemplo from './datos/adn.json'
import chatEjemplo from './datos/analizar-chat.json'
import { tokenVigente } from './sesion/cognito'
import { borrarSesion, guardarPracticaDemo, leerPracticaDemo } from './sesion/almacen'

const API = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
const diaEnColombia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' })

export function usaDatosDeEjemplo() {
  return !API
}

// Hace una petición a la API con el token de la sesión y revisa la respuesta
async function pedir(ruta, opciones = {}) {
  const token = await tokenVigente()
  let respuesta
  try {
    respuesta = await fetch(`${API}${ruta}`, {
      ...opciones,
      headers: {
        ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { authorization: token } : {}),
        ...opciones.headers,
      },
    })
  } catch {
    // Sin internet o el servidor no respondió: el navegador solo dice "Failed to fetch" (en inglés)
    throw new Error('No pudimos conectar con VendeMás. Revisa tu internet e intenta de nuevo en un momento.')
  }

  const datos = await respuesta.json().catch(() => ({}))
  if (respuesta.status === 401) {
    // La sesión venció: se borra y se vuelve al login (que explica qué pasó)
    borrarSesion()
    window.location.assign('/entrar?sesion=vencida')
    throw new Error('Tu sesión venció. Vuelve a entrar.')
  }
  // La API exige los términos para guardar: se avisa al Layout para que muestre el aviso otra vez
  if (respuesta.status === 403 && datos.codigo === 'TERMINOS_PENDIENTES') {
    window.dispatchEvent(new CustomEvent('vendemas:terminos-pendientes'))
  }
  if (!respuesta.ok) {
    const mensaje = respuesta.status === 403 ? 'Tu rol no tiene acceso a esta acción.' : 'Algo salió mal, intenta de nuevo.'
    const error = new Error(datos.error || mensaje)
    error.errores = datos.errores ?? {} // errores por campo (formularios)
    error.estado = respuesta.status
    throw error
  }
  return datos
}

const enviarJson = (metodo, datos) => ({ method: metodo, body: JSON.stringify(datos ?? {}) })

// recalcular = true (solo administrador): ignora la caché del día y vuelve a correr Athena + IA
export async function obtenerAcciones(recalcular = false) {
  if (!API) return accionesEjemplo
  const datos = await pedir(recalcular ? '/acciones?recalcular=1' : '/acciones')
  if (!datos.es_demo) return datos
  const marcas = leerPracticaDemo().acciones?.[diaEnColombia.format()] ?? []
  return { ...datos, acciones: datos.acciones.map((accion) => ({ ...accion, hecha: marcas.includes(accion.id) })) }
}

export async function marcarAccionHecha(id, esDemo = false) {
  if (!API) return { id, hecha: true }
  if (esDemo) {
    const dia = diaEnColombia.format()
    const hechas = leerPracticaDemo().acciones?.[dia] ?? []
    guardarPracticaDemo({ acciones: { [dia]: [...new Set([...hechas, id])] } })
    return { id, hecha: true }
  }
  return pedir(`/acciones/${encodeURIComponent(id)}/hecha`, { method: 'POST' })
}

export async function obtenerAdn() {
  if (!API) return adnEjemplo
  return pedir('/adn')
}

// Acepta el texto del chat, o un objeto { texto } o { imagenes: [{ tipo, base64 }] } (contrato 3.4)
export async function analizarChat(entrada) {
  if (!API) return chatEjemplo.respuesta
  const cuerpo = typeof entrada === 'string' ? { texto: entrada } : entrada
  return pedir('/analizar-chat', { method: 'POST', body: JSON.stringify(cuerpo) })
}

// ---------- Rutas públicas (sin login) ----------

// Resumen de la demo para el inicio público. Si falla, el inicio usa el ejemplo.
export async function obtenerResumenDemo() {
  if (!API) throw new Error('Sin API')
  const respuesta = await fetch(`${API}/demo/resumen`)
  if (!respuesta.ok) throw new Error('Sin resumen')
  return respuesta.json()
}

// Formulario "Quiero VendeMás para mi negocio"
// Registro propio: la cuenta recién verificada crea SU negocio (contrato en docs/prompt-admin-registro-diseno.md)
export const registrarNegocio = (datos) => pedir('/negocio/registrar', enviarJson('POST', datos))

// Consola del Admin VendeMás
export const obtenerResumenPlataforma = () => pedir('/plataforma/resumen')
export const obtenerUsoPlataforma = () => pedir('/plataforma/uso')
export const cambiarEstadoNegocio = (id, estado) => pedir(`/plataforma/negocios/${encodeURIComponent(id)}/estado`, enviarJson('POST', { estado }))

export async function enviarSolicitud(datos) {
  if (!API) return { recibida: true }
  const respuesta = await fetch(`${API}/solicitudes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(datos),
  })
  const cuerpo = await respuesta.json().catch(() => ({}))
  if (!respuesta.ok) {
    const error = new Error(cuerpo.error || 'No pudimos enviar tu solicitud.')
    error.errores = cuerpo.errores ?? {}
    throw error
  }
  return cuerpo
}

export async function obtenerSolicitudes() {
  if (!API) return { solicitudes: [] }
  return pedir('/solicitudes')
}

// ---------- Asistente de WhatsApp y datos del negocio ----------
export async function preguntarAlAsistente(mensaje) {
  if (!API) return { decision: 'respondio_solo', intencion: 'saludo', respuesta: '¡Hola! (modo de ejemplo)', ms: 0 }
  return pedir('/asistente/responder', { method: 'POST', body: JSON.stringify({ mensaje }) })
}

export async function obtenerEstadisticasAsistente() {
  if (!API) return { total: 0, porcentaje_solos: null, ms_promedio: null, temas: [] }
  return pedir('/asistente/estadisticas')
}

export const obtenerEstadoTelegram = () => pedir('/asistente/telegram')
export const conectarTelegram = (token) => pedir('/asistente/telegram', enviarJson('PUT', { token }))
export const desconectarTelegram = () => pedir('/asistente/telegram', { method: 'DELETE' })
export const obtenerPedidosTelegram = () => pedir('/asistente/pedidos')
export const actualizarPedidoTelegram = (id, estado) => pedir(`/asistente/pedidos/${encodeURIComponent(id)}/estado`, enviarJson('POST', { estado }))

export async function obtenerNegocio() {
  return pedir('/negocio')
}

export async function guardarNegocio(datos) {
  const token = await tokenVigente()
  const respuesta = await fetch(`${API}/negocio`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', authorization: token },
    body: JSON.stringify(datos),
  })
  const cuerpo = await respuesta.json().catch(() => ({}))
  if (!respuesta.ok) {
    const error = new Error(cuerpo.error || 'No pudimos guardar los cambios.')
    error.errores = cuerpo.errores ?? {}
    throw error
  }
  return cuerpo
}

export const URL_WEBHOOK = API ? `${API}/webhook/whatsapp` : ''

// ---------- Reportes, clientes y subir ventas ----------
export async function obtenerVentas30Dias() {
  if (!API) return { dias: [] }
  return pedir('/reportes/ventas')
}

export async function obtenerClientes() {
  if (!API) return { perdidos: [], mejores: [] }
  return pedir('/clientes')
}

// Cargar datos. modo: "validar" (solo revisa) o "confirmar" (guarda las filas válidas)
// tipo: "ventas" | "productos" | "clientes"
export async function cargarDatos(modo, tipo, filas) {
  return pedir('/subir-ventas', enviarJson('POST', { modo, tipo, filas }))
}

// ---------- Caja y productos ----------
export const obtenerProductos = () => pedir('/productos')
export const editarProducto = (id, datos) => pedir(`/productos/${encodeURIComponent(id)}`, enviarJson('PUT', datos))
export const obtenerClientesCaja = () => pedir('/caja/clientes')
export const crearClienteCaja = (datos) => pedir('/caja/clientes', enviarJson('POST', datos))
// datos = { items: [{ producto_id, cantidad }], cliente_id, canal }
export async function registrarVenta(datos) {
  const venta = await pedir('/caja/venta', enviarJson('POST', datos))
  if (venta.modo_demo) {
    const turno = leerPracticaDemo().turno
    if (turno) {
      const medio = venta.medio_pago
      guardarPracticaDemo({ turno: {
        ...turno,
        ventas: { ...turno.ventas, [medio]: (turno.ventas[medio] ?? 0) + venta.total },
        total_ventas: turno.total_ventas + venta.total,
        cantidad_ventas: turno.cantidad_ventas + 1,
        efectivo_esperado: turno.efectivo_esperado + (medio === 'efectivo' ? venta.total : 0),
      } })
    }
  }
  return venta
}

// ---------- Mi cuenta ----------
export const obtenerYo = () => pedir('/yo')
export const aceptarTerminos = (version) => pedir('/terminos/aceptar', enviarJson('POST', { version }))
export const obtenerEstadoNegocio = () => pedir('/negocio/estado')
export const borrarMisDatos = (confirmacion) => pedir('/negocio/datos', enviarJson('DELETE', { confirmacion }))

// ---------- Equipo del negocio (administrador) ----------
export async function obtenerEquipo() {
  if (!API) return { personas: [] }
  return pedir('/equipo')
}
export const invitarColaborador = (datos) => pedir('/equipo', enviarJson('POST', datos))
export const retirarColaborador = (sub) => pedir(`/equipo/${encodeURIComponent(sub)}/retirar`, enviarJson('POST'))

// ---------- Equipo VendeMás (rol plataforma) ----------
export const aprobarSolicitud = (id) => pedir(`/solicitudes/${encodeURIComponent(id)}/aprobar`, enviarJson('POST'))
export const rechazarSolicitud = (id) => pedir(`/solicitudes/${encodeURIComponent(id)}/rechazar`, enviarJson('POST'))
export const obtenerNegociosPlataforma = () => pedir('/plataforma/negocios')

// ---------- Turnos de caja (docs/prompt-mejoras-v2.md, contrato 3.5) ----------
export async function obtenerTurno() {
  const datos = await pedir('/caja/turno')
  if (!datos.modo_demo) return datos
  const { turno = datos.turno } = leerPracticaDemo()
  guardarPracticaDemo({ turno })
  return { ...datos, turno }
}

export async function abrirTurno(base) {
  const datos = await pedir('/caja/turno/abrir', enviarJson('POST', { base }))
  if (datos.modo_demo) guardarPracticaDemo({ turno: datos.turno })
  return datos
}

// datos = { tipo: "entrada" | "salida", categoria, valor, descripcion }
export async function registrarMovimiento(datos) {
  const respuesta = await pedir('/caja/movimientos', enviarJson('POST', datos))
  if (!respuesta.modo_demo) return respuesta
  const actual = leerPracticaDemo().turno
  const { tipo, valor } = respuesta.movimiento
  const esEntrada = tipo === 'entrada'
  const campo = esEntrada ? 'entradas' : 'salidas'
  const turno = actual ? {
    ...actual,
    [campo]: actual[campo] + valor,
    efectivo_esperado: actual.efectivo_esperado + (esEntrada ? valor : -valor),
  } : respuesta.turno
  guardarPracticaDemo({ turno })
  return { ...respuesta, turno }
}

export async function cerrarTurno(contado, nota) {
  const datos = await pedir('/caja/turno/cerrar', enviarJson('POST', { contado, nota }))
  if (!datos.modo_demo) return datos
  const actual = leerPracticaDemo().turno
  guardarPracticaDemo({ turno: null })
  if (!actual) return datos
  const turno = {
    ...actual,
    estado: 'cerrado',
    cerrado_en: datos.turno.cerrado_en,
    cerrado_por: datos.turno.cerrado_por,
    nota: datos.turno.nota,
    contado: datos.turno.contado,
    diferencia: datos.turno.contado - actual.efectivo_esperado,
  }
  return { ...datos, turno }
}
export const obtenerTurnos = () => pedir('/caja/turnos')

// ---------- Conectar la caja que el negocio ya usa (contrato 3.6) ----------
export const obtenerIntegracion = () => pedir('/integracion')
export const crearLlaveIntegracion = () => pedir('/integracion/llave', enviarJson('POST', {}))
export const borrarLlaveIntegracion = () => pedir('/integracion/llave', { method: 'DELETE' })

// ---------- PQR: peticiones, quejas y reclamos ----------
// datos = { tipo, modulo, descripcion, captura?: { base64 } }
export const enviarPqr = (datos) => pedir('/pqr', enviarJson('POST', datos))
export const obtenerMisPqr = () => pedir('/pqr/mias')
export const obtenerTodasPqr = () => pedir('/pqr')
export const obtenerResumenPqr = () => pedir('/pqr/resumen') // { recibidas, en_revision, vencidas, por_atender }
export const cambiarEstadoPqr = (radicado, estado, respuesta) =>
  pedir(`/pqr/${encodeURIComponent(radicado)}/estado`, enviarJson('POST', { estado, respuesta }))

// Rutas públicas de PQR (visitantes sin cuenta): sin token
async function pedirPublico(ruta, opciones = {}) {
  const respuesta = await fetch(`${API}${ruta}`, { ...opciones, headers: { 'Content-Type': 'application/json' } })
  const cuerpo = await respuesta.json().catch(() => ({}))
  if (!respuesta.ok) {
    const error = new Error(cuerpo.error || 'No pudimos completar la operación.')
    error.errores = cuerpo.errores ?? {}
    error.estado = respuesta.status
    throw error
  }
  return cuerpo
}
export const enviarPqrPublica = (datos) => pedirPublico('/pqr/publica', { method: 'POST', body: JSON.stringify(datos) })
// POST (no GET): el correo va en el cuerpo, nunca en la URL
export const consultarPqr = (radicado, correo) => pedirPublico('/pqr/consulta', { method: 'POST', body: JSON.stringify({ radicado, correo }) })
