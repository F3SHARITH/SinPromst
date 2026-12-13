// =====================================================================
// Legal.jsx · Términos de uso y Política de tratamiento de datos (públicas)
// ---------------------------------------------------------------------
// Basadas en la Ley 1581 de 2012 y el Decreto 1377 de 2013 (Colombia).
// Son un TEXTO DE REFERENCIA para un proyecto académico: antes de un
// lanzamiento comercial debe revisarlo un abogado (se dice en la página).
// Si cambia el texto, se cambia VERSION y todos deben aceptarlo de nuevo
// (la misma versión está en amplify/functions/cuenta/handler.ts).
// =====================================================================

import { Link } from 'react-router'
import { IconArrowLeft } from '@tabler/icons-react'

export const VERSION = '2026-12-13'

function Marco({ titulo, children }) {
  return (
    <main className="legal entrada">
      <Link className="legal__volver" to="/"><IconArrowLeft size={18} stroke={1.75} aria-hidden="true" /> Volver al inicio</Link>
      <h1>{titulo}</h1>
      <p className="campo__ayuda">Versión {VERSION} · VendeMás, proyecto del equipo SinPromst para el Hackathon AWS desde Cero (Código Facilito × AWS).</p>
      <p className="aviso aviso--info">
        Texto de referencia para un proyecto académico. Antes de un lanzamiento comercial debe revisarlo un abogado.
      </p>
      {children}
      <p className="campo__ayuda" style={{ marginTop: 40 }}>
        <Link to="/terminos">Términos de uso</Link> · <Link to="/privacidad">Política de tratamiento de datos</Link>
      </p>
    </main>
  )
}

export function Terminos() {
  return (
    <Marco titulo="Términos de uso">
      <h2>1. Qué es VendeMás</h2>
      <p>Una aplicación web que analiza los datos de venta de un negocio (productos, clientes, ventas y chats) y sugiere acciones para vender más. Funciona sobre servicios de Amazon Web Services (AWS).</p>
      <h2>2. Cuentas y roles</h2>
      <ul>
        <li>No hay registro público: un negocio pide acceso y el equipo VendeMás lo aprueba.</li>
        <li>El administrador del negocio invita a sus colaboradores y es responsable de quién tiene acceso.</li>
        <li>Cada cuenta es personal. No compartas tu contraseña.</li>
      </ul>
      <h2>3. Uso permitido</h2>
      <ul>
        <li>Usar VendeMás solo para la gestión del propio negocio.</li>
        <li>No cargar datos de terceros sin su autorización, ni contenido ilegal u ofensivo.</li>
        <li>No intentar acceder a los datos de otros negocios ni saltarse los límites de la aplicación.</li>
      </ul>
      <h2>4. La inteligencia artificial sugiere; el negocio decide</h2>
      <p>Las acciones, mensajes y respuestas del asistente son recomendaciones generadas con datos del negocio y modelos de IA (Amazon Bedrock). Pueden contener errores: el negocio revisa y decide antes de enviar un mensaje o cambiar un precio.</p>
      <h2>5. Disponibilidad</h2>
      <p>Es un proyecto académico de hackathon: se ofrece "tal cual", sin garantía de disponibilidad, y puede cambiar o apagarse.</p>
      <h2>6. Tus datos son tuyos</h2>
      <p>Los datos que cargas siguen siendo del negocio. Puedes borrarlos cuando quieras desde Mi negocio → Borrar mis datos. El tratamiento se explica en la <Link to="/privacidad">Política de tratamiento de datos</Link>.</p>
    </Marco>
  )
}

export function Privacidad() {
  return (
    <Marco titulo="Política de tratamiento de datos personales">
      <h2>1. Responsable</h2>
      <p>Equipo SinPromst, responsable del proyecto VendeMás. Contacto para ejercer tus derechos: el canal indicado en el repositorio público del proyecto en GitHub (F3SHARITH/SinPromst).</p>
      <h2>2. Qué datos tratamos</h2>
      <ul>
        <li><strong>De los usuarios:</strong> nombre, correo, rol y la fecha en que aceptaron estos términos.</li>
        <li><strong>Del negocio:</strong> nombre, tipo, horario, domicilio, formas de pago, productos, precios, existencias y ventas.</li>
        <li><strong>De los clientes del negocio:</strong> nombre, barrio, celular (opcional) y sus compras, si el negocio los carga.</li>
        <li><strong>Del formulario "Solicitar acceso":</strong> nombre, correo y datos del negocio.</li>
      </ul>
      <h2>3. Para qué</h2>
      <ul>
        <li>Calcular las acciones del día, los reportes y el ADN de ventas del negocio.</li>
        <li>Responder preguntas básicas de los clientes con el asistente.</li>
        <li>Crear y administrar las cuentas de acceso.</li>
      </ul>
      <p>No vendemos ni compartimos datos con terceros. A la IA no se le envían nombres de clientes: solo cifras agregadas.</p>
      <h2>4. Responsabilidad del negocio sobre sus clientes</h2>
      <p>El negocio que carga datos de sus clientes actúa como responsable de esos datos y debe contar con la autorización previa de cada cliente (por ejemplo, para guardar su celular y escribirle por WhatsApp).</p>
      <h2>5. Dónde y cuánto tiempo</h2>
      <ul>
        <li>En AWS, región us-east-2 (Ohio, Estados Unidos), con acceso cifrado y separado por negocio.</li>
        <li>Las solicitudes de acceso se borran solas a los 60 días; el historial del asistente, a los 7 días.</li>
        <li>Los datos del negocio se guardan mientras use VendeMás o hasta que pida borrarlos.</li>
      </ul>
      <h2>6. Tus derechos (Ley 1581 de 2012)</h2>
      <p>Como titular puedes conocer, actualizar, rectificar y suprimir tus datos, revocar la autorización y presentar quejas ante la Superintendencia de Industria y Comercio. El administrador de un negocio puede borrar todos sus datos desde <strong>Mi negocio → Borrar mis datos</strong>.</p>
      <h2>7. Seguridad</h2>
      <p>Inicio de sesión con Amazon Cognito, permisos mínimos por función (IAM), datos separados por negocio y sin contraseñas ni llaves en el código.</p>
    </Marco>
  )
}
