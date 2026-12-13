import { useEffect, useState } from 'react'
import { marcarAccionHecha, obtenerAcciones } from '../api'
import Cargando from '../components/Cargando'
import MensajeError from '../components/MensajeError'
import TarjetaAccion from '../components/TarjetaAccion'
import { formatearPesos } from '../formato'

export default function AccionesHoy() {
  const [datos, setDatos] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [marcandoId, setMarcandoId] = useState(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let activo = true

    obtenerAcciones()
      .then((respuesta) => {
        if (activo) setDatos(respuesta)
      })
      .catch((errorCarga) => {
        if (activo) {
          setError(
            errorCarga instanceof Error
              ? errorCarga.message
              : 'No se pudieron cargar las acciones.',
          )
        }
      })
      .finally(() => {
        if (activo) setCargando(false)
      })

    return () => {
      activo = false
    }
  }, [intento])

  async function marcarHecha(id) {
    setMarcandoId(id)
    setError('')

    try {
      const actualizacion = await marcarAccionHecha(id)
      setDatos((actuales) => ({
        ...actuales,
        acciones: actuales.acciones.map((accion) =>
          accion.id === id ? { ...accion, ...actualizacion } : accion,
        ),
      }))
    } catch (errorGuardado) {
      setError(
        errorGuardado instanceof Error
          ? errorGuardado.message
          : 'No se pudo marcar la acción como hecha.',
      )
    } finally {
      setMarcandoId(null)
    }
  }

  function reintentar() {
    setCargando(true)
    setError('')
    setIntento((actual) => actual + 1)
  }

  if (cargando && !datos) return <Cargando mensaje="Cargando tus acciones..." />

  return (
    <section className="pantalla">
      <div className="pantalla__encabezado">
        <p className="sobretitulo">{datos?.negocio || 'Tu tienda'}</p>
        <h2>Acciones de hoy</h2>
        {datos && (
          <>
            <p className="resumen">{datos.resumen}</p>
            <p className="total-plata">
              {formatearPesos(datos.total_plata_en_juego)}
              <span> en juego hoy</span>
            </p>
          </>
        )}
      </div>
      <MensajeError mensaje={error} />
      {error && !datos && (
        <button
          className="boton boton--principal"
          type="button"
          onClick={reintentar}
        >
          Intentar de nuevo
        </button>
      )}
      {datos && (
        <div className="lista-acciones">
          {[...datos.acciones]
            .sort((a, b) => a.prioridad - b.prioridad)
            .map((accion) => (
              <TarjetaAccion accion={accion} key={accion.id}>
                <button
                  className="boton boton--hecha"
                  type="button"
                  onClick={() => marcarHecha(accion.id)}
                  disabled={accion.hecha || marcandoId === accion.id}
                >
                  {marcandoId === accion.id
                    ? 'Guardando...'
                    : accion.hecha
                      ? 'Hecha ✓'
                      : 'Marcar como hecha'}
                </button>
              </TarjetaAccion>
            ))}
        </div>
      )}
    </section>
  )
}
