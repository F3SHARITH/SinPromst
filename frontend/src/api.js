import accionesEjemplo from './datos/acciones.json'
import adnEjemplo from './datos/adn.json'
import chatEjemplo from './datos/analizar-chat.json'

const API = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')

export function usaDatosDeEjemplo() {
  return !API
}

async function revisar(respuesta) {
  const datos = await respuesta.json()

  if (!respuesta.ok) {
    throw new Error(datos.error || 'Algo salió mal, intenta de nuevo.')
  }

  return datos
}

export async function obtenerAcciones() {
  if (!API) return accionesEjemplo
  return revisar(await fetch(`${API}/acciones`))
}

export async function marcarAccionHecha(id) {
  if (!API) return { id, hecha: true }

  return revisar(
    await fetch(`${API}/acciones/${encodeURIComponent(id)}/hecha`, {
      method: 'POST',
    }),
  )
}

export async function obtenerAdn() {
  if (!API) return adnEjemplo
  return revisar(await fetch(`${API}/adn`))
}

export async function analizarChat(texto) {
  if (!API) return chatEjemplo.respuesta

  return revisar(
    await fetch(`${API}/analizar-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto }),
    }),
  )
}
