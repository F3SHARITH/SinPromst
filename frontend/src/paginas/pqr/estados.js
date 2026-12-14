// Nombres y colores de los estados de una PQR (los usan las 3 pantallas)
export const ESTADOS_PQR = {
  recibida: { etiqueta: 'Recibida', clase: 'pqr-estado--recibida' },
  en_revision: { etiqueta: 'En revisión', clase: 'pqr-estado--revision' },
  resuelta: { etiqueta: 'Resuelta', clase: 'pqr-estado--resuelta' },
}
export const fechaCorta = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
