import { Link } from 'react-router'
import { IconArrowLeft, IconBolt, IconCash, IconFileSpreadsheet } from '@tabler/icons-react'
import FormularioSolicitud from './publico/FormularioSolicitud'
import './entrar.css'

export default function Registro() {
  return (
    <div className="entrar registro">
      <section className="entrar__marca" aria-hidden="true">
        <Link className="entrar__logo" to="/">Vende<span>Más</span></Link>
        <div className="entrar__mensaje">
          <p className="entrar__cifra">Tu negocio,</p>
          <p>organizado para vender más cada día.</p>
        </div>
        <ul className="entrar__lista escalonado">
          <li><IconCash size={18} stroke={1.75} /> Registra ventas y conoce tus números</li>
          <li><IconFileSpreadsheet size={18} stroke={1.75} /> Carga los datos de tu negocio</li>
          <li><IconBolt size={18} stroke={1.75} /> Recibe acciones para mejorar</li>
        </ul>
      </section>

      <main className="entrar__panel entrar__panel--registro">
        <Link className="boton entrar__volver" to="/">
          <IconArrowLeft size={18} stroke={1.75} aria-hidden="true" /> Volver al inicio
        </Link>
        <section className="registro__caja entrada">
          <div className="registro__encabezado">
            <h1>Quiero VendeMás para mi negocio</h1>
            <p>Completa tus datos. Te enviaremos un código al correo para verificar tu cuenta.</p>
          </div>
          <div className="tarjeta registro__tarjeta">
            <FormularioSolicitud />
          </div>
        </section>
      </main>
    </div>
  )
}
