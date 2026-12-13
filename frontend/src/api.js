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
import { borrarSesion } from './sesion/almacen'

const API = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')

export function usaDatosDeEjemplo() {
  return !API
}

// Hace una petición a la API con el token de la sesión y revisa la respuesta
async function pedir(ruta, opciones = {}) {
  const token = await tokenVigente()
  const respuesta = await fetch(`${API}${ruta}`, {
    ...opciones,
    headers: {
      ...(opciones.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { authorization: token } : {}),
      ...opciones.headers,
    },
  })

  const datos = await respuesta.json().catch(() => ({}))
  if (respuesta.status === 401) {
    // La sesión venció: se borra y se vuelve al login (que explica qué pasó)
    borrarSesion()
    window.location.assign('/entrar?sesion=vencida')
    throw new Error('Tu sesión venció. Vuelve a entrar.')
  }
  if (respuesta.status === 403) throw new Error(datos.error || 'Tu rol no tiene acceso a esta acción.')
  if (!respuesta.ok) throw new Error(datos.error || 'Algo salió mal, intenta de nuevo.')
  return datos
}

// recalcular = true (solo administrador): ignora la caché del día y vuelve a correr Athena + IA
export async function obtenerAcciones(recalcular = false) {
  if (!API) return accionesEjemplo
  return pedir(recalcular ? '/acciones?recalcular=1' : '/acciones')
}

export async function marcarAccionHecha(id) {
  if (!API) return { id, hecha: true }
  return pedir(`/acciones/${encodeURIComponent(id)}/hecha`, { method: 'POST' })
}

export async function obtenerAdn() {
  if (!API) return adnEjemplo
  return pedir('/adn')
}

export async function analizarChat(texto) {
  if (!API) return chatEjemplo.respuesta
  return pedir('/analizar-chat', { method: 'POST', body: JSON.stringify({ texto }) })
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

// modo: "validar" (solo revisa) o "confirmar" (guarda las filas válidas)
export async function subirVentas(modo, filas) {
  return pedir('/subir-ventas', { method: 'POST', body: JSON.stringify({ modo, filas }) })
}

// ---------- Equipo ----------
export async function obtenerEquipo() {
  if (!API) return { personas: [] }
  return pedir('/equipo')
}
