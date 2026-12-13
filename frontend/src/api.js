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
  if (respuesta.status === 401) throw new Error('Tu sesión venció. Vuelve a entrar.')
  if (respuesta.status === 403) throw new Error(datos.error || 'Tu rol no tiene acceso a esta acción.')
  if (!respuesta.ok) throw new Error(datos.error || 'Algo salió mal, intenta de nuevo.')
  return datos
}

export async function obtenerAcciones() {
  if (!API) return accionesEjemplo
  return pedir('/acciones')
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

export async function obtenerEquipo() {
  if (!API) return { personas: [] }
  return pedir('/equipo')
}
