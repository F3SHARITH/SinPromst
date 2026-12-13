import { useEffect, useState } from 'react'
import { obtenerAdn } from '../api'
import Cargando from '../components/Cargando'
import GraficaBarras from '../components/GraficaBarras'
import MensajeError from '../components/MensajeError'

export default function Adn() {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true

    obtenerAdn()
      .then((respuesta) => {
        if (activo) setDatos(respuesta)
      })
      .catch((errorCarga) => {
        if (activo) {
          setError(
            errorCarga instanceof Error
              ? errorCarga.message
              : 'No se pudieron cargar los hallazgos.',
          )
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [])

  if (cargando) return <Cargando mensaje="Cargando el ADN de tus ventas..." />

  return (
    <section className="pantalla">
      <div className="pantalla__encabezado">
        <p className="sobretitulo">Lo que dicen tus chats</p>
        <h2>El ADN de tus ventas</h2>
        {datos && (
          <>
            <p className="resumen">{datos.resumen}</p>
            <p className="contador-chats">
              Basado en <strong>{datos.chats_analizados}</strong> chats analizados
            </p>
          </>
        )}
      </div>
      <MensajeError mensaje={error} />
      {datos && (
        <div className="lista-hallazgos">
          {datos.hallazgos.map((hallazgo) => (
            <article className="tarjeta-hallazgo" key={hallazgo.id}>
              <span className="tarjeta-hallazgo__icono" aria-hidden="true">
                {hallazgo.icono}
              </span>
              <h3>{hallazgo.titulo}</h3>
              <p>{hallazgo.detalle}</p>
              <GraficaBarras grafica={hallazgo.grafica} />
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
