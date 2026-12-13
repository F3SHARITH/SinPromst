// Proximamente.jsx · Lugar reservado para un módulo que llega en una etapa siguiente del rediseño
import { IconHourglass } from '@tabler/icons-react'

export default function Proximamente({ titulo, descripcion }) {
  return (
    <>
      <h1 className="pagina__titulo">{titulo}</h1>
      <section className="tarjeta vacio">
        <IconHourglass size={36} stroke={1.5} aria-hidden="true" />
        <h2>Estamos terminando este módulo</h2>
        <p>{descripcion}</p>
      </section>
    </>
  )
}
