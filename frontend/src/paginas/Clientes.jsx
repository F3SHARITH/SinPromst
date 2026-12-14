// =====================================================================
// Clientes.jsx · Quién dejó de venir y quiénes son tus mejores clientes
// ---------------------------------------------------------------------
// Datos de GET /clientes (consultas 03 y 05 de Harold).
// Cada cliente tiene "Escribir por WhatsApp": abre WhatsApp con el
// mensaje ya escrito (wa.me). Tú eliges el contacto y lo envías.
// =====================================================================

import { useEffect, useState } from 'react'
import { IconBrandWhatsapp, IconUsers } from '@tabler/icons-react'
import { obtenerClientes } from '../api'
import { formatearPesos } from '../formato'
import './clientes.css'

const iniciales = (nombre) => nombre.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
// Con celular guardado, el chat se abre directo con ese cliente (+57); sin celular, WhatsApp pide elegir el contacto
const enlaceWhatsapp = (mensaje, telefono) => `https://wa.me/${telefono ? `57${telefono}` : ''}?text=${encodeURIComponent(mensaje)}`

export default function Clientes() {
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  const [pestana, setPestana] = useState('perdidos')

  useEffect(() => {
    obtenerClientes().then(setDatos).catch((e) => setError(e.message))
  }, [])

  const lista = datos ? datos[pestana] : []

  return (
    <>
      <h1 className="pagina__titulo">Clientes</h1>
      <p className="pagina__bajada">A quién escribirle hoy: los que dejaron de venir y los que más te compran.</p>

      <div className="pestanas" role="tablist" aria-label="Grupos de clientes">
        {[['perdidos', 'Dejaron de venir'], ['mejores', 'Mejores clientes']].map(([id, etiqueta]) => (
          <button key={id} type="button" role="tab" aria-selected={pestana === id} className={`pestana${pestana === id ? ' activa' : ''}`} onClick={() => setPestana(id)}>
            {etiqueta}{datos ? ` (${datos[id].length})` : ''}
          </button>
        ))}
      </div>

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {!datos && !error && [1, 2, 3, 4].map((n) => <div key={n} className="esqueleto" style={{ height: 68, marginBottom: 8 }} />)}

      {datos && lista.length === 0 && (
        <section className="tarjeta vacio">
          <IconUsers size={32} stroke={1.5} aria-hidden="true" />
          <h2>{pestana === 'perdidos' ? 'Nadie ha dejado de venir' : 'Aún no hay datos suficientes'}</h2>
          <p>Esta lista se arma con las ventas que tienen cliente. En la Caja, elige el cliente antes de registrar la venta.</p>
        </section>
      )}

      <ul className="clientes escalonado" key={pestana} role="tabpanel">
        {lista.map((cliente) => {
          const nombre = cliente.nombre.split(' ')[0]
          const mensaje = pestana === 'perdidos'
            ? `¡Hola, ${nombre}! Hace rato no te vemos por la tienda. ¿Te guardamos lo de siempre?`
            : `¡Hola, ${nombre}! Llegó ${cliente.productos_nuevos[0]} y pensamos en ti. ¿Te apartamos uno?`
          return (
            <li key={cliente.cliente_id} className="cliente tarjeta">
              <span className={`cliente__avatar${pestana === 'mejores' ? ' cliente__avatar--oro' : ''}`}>{iniciales(cliente.nombre)}</span>
              <div className="cliente__datos">
                <strong>{cliente.nombre}</strong>
                <span>
                  {pestana === 'perdidos'
                    ? `${cliente.dias_sin_volver} días sin venir · antes volvía cada ${cliente.volvia_cada} días`
                    : `Te ha comprado ${formatearPesos(cliente.total_gastado)} · aún no prueba ${cliente.productos_nuevos.join(', ')}`}
                </span>
              </div>
              <a className="boton" href={enlaceWhatsapp(mensaje, cliente.telefono)} target="_blank" rel="noreferrer">
                <IconBrandWhatsapp size={18} stroke={1.75} aria-hidden="true" /> Escribir
              </a>
            </li>
          )
        })}
      </ul>
    </>
  )
}
