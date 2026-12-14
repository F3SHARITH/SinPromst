// =====================================================================
// InicioPublico.jsx · La primera impresión de VendeMás (ruta "/")
// ---------------------------------------------------------------------
// Una idea por pantalla:
//   1. Hero con la escena animada y el dato en vivo
//   2. Cómo funciona (3 pasos)
//   3. El asistente de WhatsApp
//   4. Para quién (banda oscura)
//   5. Hecho sobre AWS
//   6. Solicitar acceso + probar la demo
// El dato del hero sale de GET /demo/resumen; si falla, usa el ejemplo
// y lo dice ("dato de ejemplo").
// =====================================================================

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  IconArrowRight, IconBolt, IconBrandWhatsapp, IconBuildingSkyscraper, IconBuildingStore, IconFileSpreadsheet,
  IconSearch, IconShieldCheck, IconShoppingCart, IconUserCheck,
} from '@tabler/icons-react'
import { obtenerResumenDemo } from '../../api'
import accionesEjemplo from '../../datos/acciones.json'
import { useSesion } from '../../sesion/SesionContexto'
import { useAparecer, useContador } from '../../hooks/animaciones'
import EscenaProducto from './EscenaProducto'
import { pesos } from './iconos'
import './publico.css'

// Sección que aparece al hacer scroll (la clase "visible" activa las animaciones del CSS)
function Seccion({ id, className = '', children }) {
  const [ref, visible] = useAparecer()
  return (
    <section id={id} ref={ref} className={`seccion ${className}${visible ? ' visible' : ''}`}>
      <div className="wrap">{children}</div>
    </section>
  )
}

// Banda de datos: rompe la simetría con UN número gigante. Son las cifras reales de la tienda de demo.
function BandaDatos() {
  const [ref, visible] = useAparecer()
  const ventas = useContador(6374, visible, 1600)
  return (
    <section ref={ref} className={`banda-datos${visible ? ' visible' : ''}`} aria-label="Lo que VendeMás leyó de la tienda de demo">
      <div className="wrap banda-datos__grilla">
        <p className="banda-datos__gigante"><strong>{ventas.toLocaleString('es-CO')}</strong> ventas leídas</p>
        <div className="banda-datos__lado">
          <p><strong>150</strong> clientes</p>
          <p><strong>200</strong> chats de WhatsApp</p>
          <p><strong>30</strong> productos</p>
          <p className="banda-datos__frase">De 90 días de la caja salen 5 acciones para hoy.</p>
        </div>
      </div>
    </section>
  )
}

const SERVICIOS_AWS = [
  { nombre: 'Amazon S3', para: 'guarda tus ventas' },
  { nombre: 'Amazon Athena', para: 'las consulta con SQL' },
  { nombre: 'AWS Lambda', para: 'corre la lógica' },
  { nombre: 'Amazon Bedrock', para: 'escribe los mensajes' },
]
const SERVICIOS_APOYO = [
  ['Amazon Cognito', 'acceso por rol'],
  ['DynamoDB', 'recuerda lo hecho'],
  ['API Gateway', 'limita el abuso'],
  ['CloudWatch', 'avisa si algo falla'],
  ['Amplify', 'publica la app'],
]

const PANTALLA_COMPACTA = '(max-width: 520px)'

function observarPantallaCompacta(actualizar) {
  const consulta = window.matchMedia(PANTALLA_COMPACTA)
  consulta.addEventListener('change', actualizar)
  return () => consulta.removeEventListener('change', actualizar)
}

function leerPantallaCompacta() {
  return typeof window !== 'undefined' && window.matchMedia(PANTALLA_COMPACTA).matches
}

export default function InicioPublico() {
  const { usuario, entrarDemo, salir } = useSesion()
  const navegar = useNavigate()
  const compacta = useSyncExternalStore(observarPantallaCompacta, leerPantallaCompacta, leerPantallaCompacta)
  const [resumen, setResumen] = useState(null)
  const [esEjemplo, setEsEjemplo] = useState(false)
  const [abriendo, setAbriendo] = useState('')
  const [errorDemo, setErrorDemo] = useState(null)

  // 1. Traer el dato en vivo (o usar el ejemplo si no hay API o caché)
  useEffect(() => {
    obtenerResumenDemo()
      .then(setResumen)
      .catch(() => {
        setResumen(accionesEjemplo)
        setEsEjemplo(true)
      })
  }, [])

  const total = useContador(resumen?.total_plata_en_juego ?? 0, Boolean(resumen))
  const datoDemo = (
    <p className="hero__dato" aria-live="polite">
      <strong>{pesos(total)}</strong> en juego hoy en la tienda de demo
      {esEjemplo && <span className="hero__ejemplo"> · dato de ejemplo</span>}
    </p>
  )
  const opcionesSesion = (
    <div className="hero__botones">
      <Link className="boton boton--principal boton--grande" to="/app" viewTransition>
        Ir a mi negocio <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
      </Link>
      <button className="boton boton--grande" type="button" onClick={salir}>Cerrar sesión</button>
    </div>
  )

  async function probar(rol, seccion) {
    setAbriendo(rol)
    setErrorDemo(null)
    try {
      await entrarDemo(rol)
      navegar('/app', { viewTransition: true })
    } catch (error) {
      setErrorDemo({ seccion, mensaje: error.message })
    } finally {
      setAbriendo('')
    }
  }

  return (
    <div className="publico">
      <a className="saltar-contenido" href="#contenido">Saltar al contenido</a>

      <header className="publico__barra">
        <div className="wrap publico__barra-interior">
          <Link className="marca" to="/">Vende<span>Más</span></Link>
          <nav className="publico__enlaces" aria-label="Secciones">
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#asistente">Asistente</a>
            <a href="#para-quien">Para quién</a>
            <a href="#aws">AWS</a>
          </nav>
          <Link className="boton publico__entrar" to={usuario ? '/app' : '/entrar'}>{usuario ? 'Ir a mi negocio' : 'Entrar'}</Link>
        </div>
      </header>

      <main id="contenido">
        {/* 1. HERO */}
        <section className="hero">
          <div className="wrap hero__grilla">
            <div className="hero__texto">
              <h1 className="hero__titulo">
                {compacta
                  ? <>Qué hacer <em>hoy</em> para vender más</>
                  : <>Tu copiloto de ventas: qué hacer <em>hoy</em> para vender más, de la tienda de barrio a la cadena.</>}
              </h1>
              <p className="hero__bajada">
                {compacta
                  ? 'Descubre qué reponer y a qué clientes volver a escribir, con mensajes listos para WhatsApp.'
                  : 'VendeMás lee tus ventas, encuentra dónde estás perdiendo plata y te da las 5 acciones del día, cada una con su mensaje de WhatsApp ya escrito.'}
              </p>
              {!compacta && datoDemo}
              {usuario ? opcionesSesion : (
                <div className="hero__botones">
                  <button className="boton boton--principal boton--grande" type="button" disabled={Boolean(abriendo)} onClick={() => probar('administrador', 'inicio')}>
                    <IconShieldCheck size={18} stroke={1.75} aria-hidden="true" />
                    {abriendo === 'administrador' ? 'Abriendo…' : 'Probar como administrador'}
                  </button>
                  <button className="boton boton--grande" type="button" disabled={Boolean(abriendo)} onClick={() => probar('colaborador', 'inicio')}>
                    <IconUserCheck size={18} stroke={1.75} aria-hidden="true" />
                    {abriendo === 'colaborador' ? 'Abriendo…' : 'Probar como colaborador'}
                  </button>
                </div>
              )}
              {!usuario && errorDemo?.seccion === 'inicio' && <p className="aviso aviso--error" role="alert">{errorDemo.mensaje}</p>}
              {compacta && datoDemo}
              {!usuario && <a className="hero__enlace" href="#solicitar">Quiero VendeMás para mi negocio <IconArrowRight size={16} stroke={1.75} aria-hidden="true" /></a>}
            </div>
            {resumen ? <EscenaProducto acciones={resumen.acciones} /> : <div className="escena escena--cargando esqueleto" />}
          </div>
        </section>

        <BandaDatos />

        {/* 2. CÓMO FUNCIONA */}
        <Seccion id="como-funciona">
          <h2 className="seccion__titulo">De tus ventas a una acción concreta, en tres pasos</h2>
          <ol className="pasos">
            <li className="paso">
              <div className="paso__mockup">
                <span className="chip-archivo"><IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> ventas.xlsx</span>
                <span className="fila-dato" /><span className="fila-dato" /><span className="fila-dato corta" />
              </div>
              <h3>Conecta tu caja o tu Excel</h3>
              <p>Subes el archivo de ventas que ya tienes, sin cambiar tu forma de trabajar.</p>
            </li>
            <li className="paso">
              <div className="paso__mockup">
                <span className="lupa"><IconSearch size={18} stroke={1.75} aria-hidden="true" /></span>
                <span className="fila-dato" /><span className="fila-dato resaltada" /><span className="fila-dato" />
              </div>
              <h3>La IA encuentra la plata escondida</h3>
              <p>Cruza ventas, clientes e inventario: lo que se va a agotar, lo que está quieto y quién dejó de venir.</p>
            </li>
            <li className="paso">
              <div className="paso__mockup paso__mockup--chat">
                <span className="burbuja burbuja--negocio">¡Hola, Laura! Te guardamos tu pan de siempre 🥖</span>
              </div>
              <h3>Actúa hoy por WhatsApp</h3>
              <p>Cada acción trae su mensaje listo: lo copias, lo envías y la marcas como hecha.</p>
            </li>
          </ol>
        </Seccion>

        {/* 3. ASISTENTE */}
        <Seccion id="asistente" className="seccion--asistente">
          <div className="dos-columnas">
            <div>
              <h2 className="seccion__titulo">Un asistente que responde a tus clientes mientras atiendes la caja</h2>
              <p className="seccion__texto">
                Precio, si hay, horario, domicilio: las preguntas de siempre se responden al instante con los datos
                de tu negocio. Si el cliente reclama o pregunta algo que el asistente no sabe, te pasa la conversación
                con un borrador listo.
              </p>
              <p className="dato-destacado">
                <IconBolt size={20} stroke={1.75} aria-hidden="true" />
                En los chats de la tienda de demo, responder en menos de 5 minutos vendió 3 veces más.
              </p>
            </div>
            <div className="chat-demo" aria-label="Ejemplo de conversación con el asistente">
              <div className="chat-demo__barra"><IconBrandWhatsapp size={16} stroke={1.75} aria-hidden="true" /> Asistente de tu negocio</div>
              <div className="chat-demo__cuerpo">
                <p className="burbuja burbuja--cliente">¿Tienen aceite de 3 litros?</p>
                <p className="burbuja burbuja--negocio">¡Sí, tenemos! ¿Te lo apartamos o te lo enviamos?</p>
                <p className="etiqueta-decision etiqueta-decision--sola"><IconBolt size={13} stroke={2} aria-hidden="true" /> Respondió solo</p>
                <p className="burbuja burbuja--cliente">Me llegó el pedido incompleto 😕</p>
                <p className="etiqueta-decision etiqueta-decision--persona"><IconUserCheck size={13} stroke={2} aria-hidden="true" /> Pasó a una persona · borrador listo</p>
              </div>
            </div>
          </div>
        </Seccion>

        {/* 4. PARA QUIÉN */}
        <Seccion id="para-quien" className="seccion--oscura">
          <h2 className="seccion__titulo">Crece contigo, de una caja a muchas sedes</h2>
          <div className="segmentos">
            <article className="segmento">
              <IconShoppingCart size={28} stroke={1.5} aria-hidden="true" />
              <h3>Tienda de barrio</h3>
              <p>Las 5 acciones del día en el celular y el asistente respondiendo por ti.</p>
            </article>
            <article className="segmento">
              <IconBuildingStore size={28} stroke={1.5} aria-hidden="true" />
              <h3>Minimercado</h3>
              <p>Tu equipo con roles: el colaborador ejecuta, tú administras y mides.</p>
            </article>
            <article className="segmento">
              <IconBuildingSkyscraper size={28} stroke={1.5} aria-hidden="true" />
              <h3>Cadena</h3>
              <p>Preparado para varias sedes, con tablas, filtros y la plata en juego de cada una.</p>
            </article>
          </div>
        </Seccion>

        {/* 5. AWS */}
        <Seccion id="aws">
          <h2 className="seccion__titulo">Hecho sobre AWS: pagas solo lo que usas</h2>
          <ol className="flujo-aws">
            {SERVICIOS_AWS.map((servicio) => (
              <li key={servicio.nombre} className="nodo-aws">
                <strong>{servicio.nombre}</strong>
                <span>{servicio.para}</span>
              </li>
            ))}
          </ol>
          <ul className="apoyo-aws">
            {SERVICIOS_APOYO.map(([nombre, para]) => (
              <li key={nombre}><strong>{nombre}</strong> {para}</li>
            ))}
          </ul>
        </Seccion>

        {/* 6. SOLICITAR ACCESO */}
        <Seccion id="solicitar" className="seccion--cierre">
          <div className="dos-columnas">
            {usuario ? (
              <div>
                <h2 className="seccion__titulo">Tu sesión está abierta</h2>
                {opcionesSesion}
              </div>
            ) : (
              <>
                <div className="solicitud__demo">
                  <span className="solicitud__etiqueta"><IconBuildingStore size={16} aria-hidden="true" /> Demo interactiva</span>
                  <h2 className="seccion__titulo">Explora VendeMás en una tienda de prueba</h2>
                  <p className="seccion__texto">Recorre las herramientas como administrador y descubre cómo pueden ayudarte en el día a día.</p>
                  <button className="boton boton--principal boton--grande solicitud__demo-boton" type="button" disabled={Boolean(abriendo)} onClick={() => probar('administrador', 'solicitar')}>
                    {abriendo === 'administrador' ? 'Abriendo…' : 'Probar la demo'} <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
                  </button>
                  <span className="solicitud__nota-demo">Entra con un clic, sin crear una cuenta.</span>
                  {errorDemo?.seccion === 'solicitar' && <p className="aviso aviso--error" role="alert">{errorDemo.mensaje}</p>}
                </div>
                <div className="tarjeta solicitud__acceso">
                  <span className="solicitud__etiqueta"><IconBuildingSkyscraper size={16} aria-hidden="true" /> Para tu negocio</span>
                  <h3 className="solicitud__titulo">Empieza a usar VendeMás en tu negocio</h3>
                  <p className="seccion__texto">Crea tu cuenta y cuéntanos sobre tu negocio. Verificaremos tu correo antes de empezar.</p>
                  <Link className="boton boton--principal solicitud__boton" to="/registro">
                    Crear mi cuenta <IconArrowRight size={18} stroke={1.75} aria-hidden="true" />
                  </Link>
                  <p className="solicitud__ya-cuenta">¿Ya tienes cuenta? <Link to="/entrar">Entra aquí</Link>.</p>
                </div>
              </>
            )}
          </div>
        </Seccion>
      </main>

      <footer className="publico__pie">
        <div className="wrap">
          <div className="publico__pie-grilla">
            <div className="publico__pie-marca">
              <Link className="publico__pie-logo" to="/">Vende<span>Más</span></Link>
              <p>Información clara para tomar mejores decisiones en tu negocio.</p>
            </div>
            <nav className="publico__pie-grupo" aria-label="Explora VendeMás">
              <h2>Explora</h2>
              <Link to="/#como-funciona">Cómo funciona</Link>
              <Link to="/#solicitar">Probar VendeMás</Link>
              <Link to="/entrar">Iniciar sesión</Link>
            </nav>
            <nav className="publico__pie-grupo" aria-label="Información y ayuda">
              <h2>Información</h2>
              <Link to="/terminos">Términos de uso</Link>
              <Link to="/privacidad">Política de datos</Link>
              <Link to="/pqr">Ayuda y PQR</Link>
              <a href="https://github.com/F3SHARITH/SinPromst" target="_blank" rel="noreferrer">Repositorio <span aria-hidden="true">↗</span></a>
            </nav>
          </div>
          <div className="publico__pie-base">
            <span>© {new Date().getFullYear()} VendeMás · Equipo SinPromst</span>
            <span>Proyecto desarrollado para Hackathon AWS desde Cero.</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
