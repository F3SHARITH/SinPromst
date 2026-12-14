// =====================================================================
// PqrPublica.jsx · PQR para visitantes SIN cuenta (ruta pública /pqr)
// ---------------------------------------------------------------------
// 1. Enviar una PQR (con nombre, correo y autorización de datos)
// 2. Consultar una PQR con el radicado y el correo
// =====================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { IconArrowLeft, IconSearch } from '@tabler/icons-react'
import { consultarPqr } from '../../api'
import FormularioPqr from './FormularioPqr'
import { TarjetaPqr } from './Pqr'
import './pqr.css'

export default function PqrPublica() {
  const [radicado, setRadicado] = useState('')
  const [correo, setCorreo] = useState('')
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function consultar(evento) {
    evento.preventDefault()
    setError('')
    setResultado(null)
    if (!radicado.trim() || !correo.trim()) return setError('Escribe el radicado y el correo con que enviaste la PQR.')
    setOcupado(true)
    try {
      setResultado(await consultarPqr(radicado.trim(), correo.trim()))
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <main className="pqr-publica">
      <Link className="boton" to="/"><IconArrowLeft size={18} stroke={1.75} aria-hidden="true" /> Volver al inicio</Link>
      <h1>Peticiones, quejas y reclamos</h1>
      <p className="pagina__bajada">Cuéntanos qué pasó con VendeMás. Te damos un número de radicado y te respondemos en máximo 15 días hábiles.</p>
      <div className="pqr-columnas">
        <section className="tarjeta entrada" aria-label="Enviar una PQR"><FormularioPqr publico /></section>
        <section className="tarjeta entrada" aria-label="Consultar una PQR">
          <h2 className="pqr-subtitulo">Consultar mi PQR</h2>
          <form className="pqr-formulario" onSubmit={consultar} noValidate>
            <div className="campo"><label htmlFor="consulta-radicado">Radicado</label>
              <input id="consulta-radicado" placeholder="PQR-20261213-AB12" value={radicado} onChange={(e) => setRadicado(e.target.value.toUpperCase())} /></div>
            <div className="campo"><label htmlFor="consulta-correo">Correo con que la enviaste</label>
              <input id="consulta-correo" type="email" autoComplete="email" value={correo} onChange={(e) => setCorreo(e.target.value)} /></div>
            {error && <p className="aviso aviso--error" role="alert">{error}</p>}
            <button className="boton" type="submit" disabled={ocupado}><IconSearch size={18} stroke={1.75} aria-hidden="true" /> {ocupado ? 'Buscando…' : 'Consultar'}</button>
          </form>
          {resultado && <div style={{ marginTop: 16 }}><TarjetaPqr pqr={resultado} /></div>}
        </section>
      </div>
    </main>
  )
}
