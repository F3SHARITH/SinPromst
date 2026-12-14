// =====================================================================
// Pqr.jsx · "Ayuda y PQR" dentro de la app (dueño y empleado)
// ---------------------------------------------------------------------
// 1. Formulario para reportar un problema, una queja o una idea
// 2. "Mis PQR": las que envié, con su estado y la respuesta del equipo VendeMás
// =====================================================================

import { useEffect, useState } from 'react'
import { obtenerMisPqr } from '../../api'
import FormularioPqr, { MODULOS_PQR, TIPOS_PQR } from './FormularioPqr'
import { ESTADOS_PQR, fechaCorta } from './estados'
import './pqr.css'

export function TarjetaPqr({ pqr }) {
  const estado = ESTADOS_PQR[pqr.estado] ?? ESTADOS_PQR.recibida
  return (
    <article className="pqr-tarjeta">
      <header>
        <strong>{pqr.radicado}</strong>
        <span className={`pqr-estado ${estado.clase}`}>{estado.etiqueta}</span>
      </header>
      <p className="campo__ayuda">
        {TIPOS_PQR.find((t) => t.valor === pqr.tipo)?.etiqueta.split(' (')[0]} · {MODULOS_PQR.find((m) => m.valor === pqr.modulo)?.etiqueta} ·
        enviada el {fechaCorta(pqr.creada)}{pqr.estado !== 'resuelta' && ` · respuesta a más tardar el ${fechaCorta(pqr.fecha_limite)}`}
      </p>
      <p className="pqr-tarjeta__texto">{pqr.descripcion}</p>
      {pqr.respuesta && <div className="pqr-respuesta"><strong>Respuesta del equipo VendeMás</strong><p>{pqr.respuesta}</p></div>}
    </article>
  )
}

export default function Pqr() {
  const [mias, setMias] = useState(null)
  const [error, setError] = useState('')
  const cargar = () => obtenerMisPqr().then((d) => setMias(d.pqr)).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [])

  return (
    <>
      <h1 className="pagina__titulo">Ayuda y PQR</h1>
      <p className="pagina__bajada">¿Algo no funciona, te molestó algo o tienes una idea? Cuéntanos: te respondemos en máximo 15 días hábiles.</p>
      <div className="pqr-columnas">
        <section className="tarjeta entrada" aria-label="Enviar una PQR">
          <FormularioPqr alEnviar={cargar} />
        </section>
        <section aria-label="Mis PQR">
          <h2 className="pqr-subtitulo">Mis PQR</h2>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}
          {!mias && !error && <div className="esqueleto" style={{ height: 120, borderRadius: 12 }} />}
          {mias && !mias.length && <p className="campo__ayuda">Aún no has enviado ninguna PQR.</p>}
          <div className="pqr-lista">{(mias ?? []).map((p) => <TarjetaPqr key={p.radicado} pqr={p} />)}</div>
        </section>
      </div>
    </>
  )
}
