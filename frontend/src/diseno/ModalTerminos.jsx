// =====================================================================
// ModalTerminos.jsx · Aceptar los términos y la política de datos
// ---------------------------------------------------------------------
// Aparece al primer ingreso (o cuando cambia la versión de los términos)
// y NO se puede cerrar sin aceptar: así cada usuario autoriza el
// tratamiento de datos (Ley 1581 de 2012). Se guarda versión y fecha.
// =====================================================================

import { useState } from 'react'
import { Link } from 'react-router'
import { IconShieldCheck } from '@tabler/icons-react'
import { aceptarTerminos } from '../api'
import { useSesion } from '../sesion/SesionContexto'

export default function ModalTerminos() {
  const { perfil, actualizarPerfil, marcarTerminosDemo, salir } = useSesion()
  const [marcado, setMarcado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const version = perfil.terminos.version_vigente

  async function aceptar() {
    setOcupado(true)
    setError('')
    try {
      await aceptarTerminos(version)
      if (perfil.es_demo) marcarTerminosDemo(version)
      actualizarPerfil({ ...perfil, terminos: { ...perfil.terminos, aceptada: true } })
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="modal-fondo" role="dialog" aria-modal="true" aria-labelledby="titulo-terminos">
      <div className="modal entrada">
        <IconShieldCheck size={32} stroke={1.5} aria-hidden="true" className="modal__icono" />
        <h2 id="titulo-terminos">Antes de empezar</h2>
        <p>
          VendeMás guarda los datos de tu negocio (productos, ventas y clientes) para calcular tus acciones del día.
          Los datos de cada negocio solo los ve ese negocio.
        </p>
        <ul className="modal__lista">
          <li>Tú decides qué hacer: la IA solo sugiere.</li>
          <li>Puedes pedir que borremos tus datos cuando quieras (en Mi negocio).</li>
          <li>Si cargas datos de tus clientes, debes tener su autorización.</li>
        </ul>
        <label className="casilla">
          <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
          <span>
            Leí y acepto los <Link to="/terminos" target="_blank">términos de uso</Link> y
            la <Link to="/privacidad" target="_blank">política de tratamiento de datos</Link> (versión {version}).
          </span>
        </label>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <div className="modal__botones">
          <button className="boton boton--fantasma" type="button" onClick={salir}>Salir</button>
          <button className="boton boton--principal" type="button" disabled={!marcado || ocupado} onClick={aceptar}>
            {ocupado ? 'Guardando…' : 'Aceptar y continuar'}
          </button>
        </div>
      </div>
    </div>
  )
}
