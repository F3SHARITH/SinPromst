import { useEffect, useState } from 'react'
import { IconBrandWhatsapp, IconUsers } from '@tabler/icons-react'
import { obtenerClientes } from '../api'
import { useSesion } from '../sesion/SesionContexto'
import { formatearPesos } from '../formato'
import './clientes.css'

const PESTANAS = [
  { id: 'perdidos', titulo: 'No vuelven', vacio: 'Nadie ha dejado de venir' },
  { id: 'frecuentes', titulo: 'Los que más vienen', vacio: 'Aún no hay clientes frecuentes', nueva: true },
  { id: 'grandes', titulo: 'Compras grandes', vacio: 'Aún no hay clientes en esta categoría', nueva: true },
  { id: 'mejores', titulo: 'Mejores', vacio: 'Aún no hay datos suficientes' },
]
const fechaCorta = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: 'UTC' })
const iniciales = (nombre) => nombre.trim().split(/\s+/).map((parte) => parte[0]).join('').slice(0, 2).toUpperCase()

function detallesCliente(cliente, pestana, verMontos) {
  const monto = (etiqueta, valor) => verMontos && Number.isFinite(valor) && `${etiqueta} ${formatearPesos(valor)}`

  switch (pestana) {
    case 'perdidos':
      return [
        Number.isFinite(cliente.dias_sin_volver) && `${cliente.dias_sin_volver} días sin venir`,
        Number.isFinite(cliente.volvia_cada) && `antes volvía cada ${cliente.volvia_cada} días`,
      ]
    case 'frecuentes': {
      const visita = new Date(`${cliente.ultima_visita}T00:00:00Z`)
      return [
        Number.isFinite(cliente.visitas_90d) && `${cliente.visitas_90d} visitas en 90 días`,
        Number.isFinite(visita.getTime()) && `Última visita el ${fechaCorta.format(visita)}`,
        monto('Total en 90 días', cliente.total_90d),
      ]
    }
    case 'grandes':
      return [
        monto('Compra más grande', cliente.compra_mayor),
        monto('Promedio por visita', cliente.ticket_promedio),
        monto('Total en 90 días', cliente.total_90d),
      ]
    case 'mejores':
      return [
        monto('Te ha comprado', cliente.total_gastado),
        cliente.productos_nuevos?.length > 0 && `Aún no prueba ${cliente.productos_nuevos.join(', ')}`,
      ]
  }
}

function enlaceWhatsapp(cliente, pestana) {
  const telefono = String(cliente.telefono ?? '').replace(/[\s()-]/g, '')
  const celular = telefono.match(/^(?:\+?57)?(3\d{9})$/)?.[1]
  if (!celular) return null

  const nombre = cliente.nombre.trim().split(/\s+/)[0]
  const producto = cliente.productos_nuevos?.[0]
  let mensaje = `¡Hola, ${nombre}! ¿Te podemos ayudar con tu próxima compra?`
  if (pestana === 'perdidos') mensaje = `¡Hola, ${nombre}! Hace rato no te vemos por la tienda. ¿Te guardamos lo de siempre?`
  if (pestana === 'mejores' && producto) mensaje = `¡Hola, ${nombre}! Llegó ${producto} y pensamos en ti. ¿Te apartamos uno?`
  return `https://wa.me/57${celular}?text=${encodeURIComponent(mensaje)}`
}

export default function Clientes() {
  const { esAdministrador } = useSesion()
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [pestana, setPestana] = useState('perdidos')

  useEffect(() => {
    let activo = true
    obtenerClientes()
      .then((respuesta) => { if (activo) setDatos(respuesta) })
      .catch((e) => { if (activo) setError(e?.estado ? e.message : 'No pudimos cargar los clientes. Intenta de nuevo.') })
    return () => { activo = false }
  }, [intento])

  const seleccion = PESTANAS.findIndex(({ id }) => id === pestana)
  const categoria = PESTANAS[seleccion]
  const lista = Array.isArray(datos?.[pestana]) ? datos[pestana] : []
  const pronto = datos && categoria.nueva && !Array.isArray(datos[pestana])

  function cambiarPestana(evento) {
    const total = PESTANAS.length
    const destinos = { ArrowRight: (seleccion + 1) % total, ArrowLeft: (seleccion + total - 1) % total, Home: 0, End: total - 1 }
    const siguiente = destinos[evento.key]
    if (!Number.isInteger(siguiente)) return
    evento.preventDefault()
    setPestana(PESTANAS[siguiente].id)
    evento.currentTarget.querySelectorAll('[role="tab"]')[siguiente]?.focus()
  }

  return (
    <>
      <h1 className="pagina__titulo">Clientes</h1>
      <p className="pagina__bajada">Consulta quién dejó de venir, quién viene seguido y quiénes hacen las compras más grandes.</p>

      <div className="pestanas clientes-pestanas" role="tablist" aria-label="Categorías de clientes" onKeyDown={cambiarPestana}>
        {PESTANAS.map(({ id, titulo }) => (
          <button key={id} id={`clientes-pestana-${id}`} type="button" role="tab" aria-selected={pestana === id}
            aria-controls="clientes-panel" tabIndex={pestana === id ? 0 : -1} onClick={() => setPestana(id)}>
            {titulo}{Array.isArray(datos?.[id]) ? ` (${datos[id].length})` : ''}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="clientes-panel" aria-labelledby={`clientes-pestana-${pestana}`} tabIndex={0}>
        {!datos && !error && <p className="tarjeta" role="status">Cargando clientes…</p>}

        {error && (
          <div className="tarjeta">
            <p className="aviso aviso--error" role="alert">{error}</p>
            <button className="boton" type="button" onClick={() => { setError(''); setIntento((n) => n + 1) }}>
              Reintentar carga
            </button>
          </div>
        )}

        {datos && lista.length === 0 && (
          <section className="tarjeta vacio">
            <IconUsers size={32} stroke={1.5} aria-hidden="true" />
            <h2>{pronto ? 'Pronto' : categoria.vacio}</h2>
            {pronto ? <p>Esta categoría todavía no está disponible.</p> : (
              <p>Estas listas se calculan con las ventas registradas a nombre de un cliente.</p>
            )}
          </section>
        )}

        {lista.length > 0 && (
          <ul className="clientes escalonado" key={pestana}>
            {lista.map((cliente) => {
              const detalles = detallesCliente(cliente, pestana, esAdministrador).filter(Boolean).join(' · ')
              const whatsapp = enlaceWhatsapp(cliente, pestana)
              return (
                <li key={cliente.cliente_id} className="cliente tarjeta">
                  <span className={`cliente__avatar${pestana === 'mejores' ? ' cliente__avatar--oro' : ''}`} aria-hidden="true">
                    {iniciales(cliente.nombre)}
                  </span>
                  <div className="cliente__datos">
                    <strong>{cliente.nombre}</strong>
                    {detalles && <span>{detalles}</span>}
                  </div>
                  {whatsapp && (
                    <a className="boton" href={whatsapp} target="_blank" rel="noreferrer" aria-label={`Escribir por WhatsApp a ${cliente.nombre}`}>
                      <IconBrandWhatsapp size={18} stroke={1.75} aria-hidden="true" /> Escribir por WhatsApp
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}
