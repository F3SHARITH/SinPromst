// =====================================================================
// AnalizarChat.jsx · Envía texto o capturas de una conversación
// =====================================================================

import { useEffect, useRef, useState } from 'react'
import { IconBulb, IconCopy, IconMessageSearch, IconSparkles } from '@tabler/icons-react'
import { analizarChat, usaDatosDeEjemplo } from '../api'
import chatEjemplo from '../datos/analizar-chat.json'
import { useAviso } from '../diseno/Avisos'

const MAXIMO_TEXTO = 60_000
const MAXIMO_CAPTURAS = 4
const BYTES_POR_MB = 1024 * 1024
const MAXIMO_BYTES = 3 * BYTES_POR_MB
const FORMATOS_CAPTURA = ['image/png', 'image/jpeg']
const MODOS = [
  ['texto', 'Pegar el chat'],
  ['archivo', 'Subir chat exportado (.txt)'],
  ['imagenes', 'Subir capturas'],
]
const NOMBRE_OBJECION = {
  precio: 'Precio', domicilio: 'Domicilio', tiempo_de_respuesta: 'Tiempo de respuesta',
  no_hay_producto: 'No había el producto', otra: 'Otra', ninguna: 'Ninguna',
}
const VEREDICTOS = {
  realizada: { nombre: 'Venta realizada', clase: 'veredicto--venta' },
  perdida: { nombre: 'Venta perdida', clase: 'veredicto--perdida' },
  sin_confirmar: { nombre: 'Venta sin confirmar', clase: 'veredicto--pendiente' },
}

function leerArchivo(archivo, comoImagen = false) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader()
    lector.onload = () => resolver(lector.result)
    lector.onerror = lector.onabort = () => rechazar(new Error('No pudimos leer el archivo. Intenta elegirlo de nuevo.'))
    if (comoImagen) lector.readAsDataURL(archivo)
    else lector.readAsText(archivo)
  })
}

// Conserva la misma parte del chat que analiza la API cuando un historial es muy largo.
function limpiarExportacion(texto) {
  return texto.split(/\r?\n/).filter((linea) => {
    const normalizada = linea.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
    return !normalizada.includes('los mensajes y las llamadas estan cifrados de extremo a extremo')
      && normalizada !== '<multimedia omitido>'
  }).join('\n').trim()
}

function tipoCaptura(archivo) {
  if (archivo.type) return archivo.type
  if (/\.png$/i.test(archivo.name)) return 'image/png'
  if (/\.jpe?g$/i.test(archivo.name)) return 'image/jpeg'
  return ''
}

export default function AnalizarChat() {
  const avisar = useAviso()
  const [modo, setModo] = useState('texto')
  const [texto, setTexto] = useState('')
  const [chatExportado, setChatExportado] = useState(null)
  const [capturas, setCapturas] = useState([])
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const [analizando, setAnalizando] = useState(false)
  const vistas = useRef(new Set())
  const sinApi = usaDatosDeEjemplo()
  const ocupado = leyendo || analizando
  const contenido = modo === 'archivo' ? chatExportado?.texto ?? '' : texto
  const bytesCapturas = capturas.reduce((total, { archivo }) => total + archivo.size, 0)
  const veredicto = VEREDICTOS[resultado?.estado_venta] ?? VEREDICTOS[resultado?.se_vendio ? 'realizada' : 'sin_confirmar']

  useEffect(() => {
    const urls = vistas.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  function limpiarResultado() {
    setResultado(null)
    setError('')
  }

  async function elegirChat(evento) {
    const [archivo] = evento.target.files
    evento.target.value = ''
    if (!archivo) return
    if (!/\.txt$/i.test(archivo.name)) return setError('Elige un chat de WhatsApp exportado como archivo .txt.')

    limpiarResultado()
    setLeyendo(true)
    try {
      const limpio = limpiarExportacion(await leerArchivo(archivo))
      if (!limpio) throw new Error('El archivo no contiene una conversación para analizar.')
      setChatExportado({ nombre: archivo.name, texto: limpio.slice(0, MAXIMO_TEXTO), recortado: limpio.length > MAXIMO_TEXTO })
    } catch (e) {
      setError(e.message)
    } finally {
      setLeyendo(false)
    }
  }

  function agregarCapturas(archivos) {
    if (!archivos.length) return
    const adjuntos = archivos.map((archivo) => ({ archivo, tipo: tipoCaptura(archivo) }))
    if (adjuntos.some(({ tipo }) => !FORMATOS_CAPTURA.includes(tipo))) return setError('Las capturas deben ser PNG o JPG.')
    if (adjuntos.some(({ archivo }) => archivo.size === 0)) return setError('Una de las capturas está vacía.')
    if (capturas.length + adjuntos.length > MAXIMO_CAPTURAS) return setError('Puedes adjuntar máximo 4 capturas.')
    if (bytesCapturas + archivos.reduce((total, archivo) => total + archivo.size, 0) > MAXIMO_BYTES) {
      return setError('Las capturas no pueden superar 3 MB en total.')
    }

    const nuevas = adjuntos.map((adjunto) => {
      const url = URL.createObjectURL(adjunto.archivo)
      vistas.current.add(url)
      return { ...adjunto, url }
    })
    setCapturas((actuales) => [...actuales, ...nuevas])
    limpiarResultado()
  }

  function pegarCapturas(evento) {
    if (ocupado || !evento.clipboardData) return
    const { files, items } = evento.clipboardData
    const archivos = files.length ? Array.from(files) : Array.from(items).map((item) => item.getAsFile()).filter(Boolean)
    if (!archivos.length) return
    evento.preventDefault()
    agregarCapturas(archivos)
  }

  function quitarCaptura(url) {
    URL.revokeObjectURL(url)
    vistas.current.delete(url)
    setCapturas((actuales) => actuales.filter((captura) => captura.url !== url))
    limpiarResultado()
  }

  async function analizar(evento) {
    evento.preventDefault()
    if (ocupado || sinApi) return
    if (modo === 'imagenes') {
      if (!capturas.length) return setError('Adjunta al menos una captura para analizar.')
    } else {
      if (!contenido.trim()) return setError(modo === 'archivo' ? 'Sube un archivo .txt con una conversación.' : 'Pega un chat para analizar.')
      if (contenido.length > MAXIMO_TEXTO) return setError('El chat es muy largo. El máximo es de 60.000 caracteres.')
    }

    limpiarResultado()
    setAnalizando(true)
    try {
      const entrada = modo === 'imagenes'
        ? { imagenes: await Promise.all(capturas.map(async ({ archivo, tipo }) => {
          const dataUrl = await leerArchivo(archivo, true)
          return { tipo, base64: dataUrl.split(',', 2)[1] }
        })) }
        : { texto: contenido }
      setResultado(await analizarChat(entrada))
    } catch (e) {
      setError(e instanceof TypeError ? 'No pudimos analizar el chat. Intenta de nuevo.' : e.message)
    } finally {
      setAnalizando(false)
    }
  }

  async function copiarRespuesta() {
    try {
      await navigator.clipboard.writeText(resultado.respuesta_sugerida)
      avisar('Respuesta copiada. Pégala en WhatsApp.')
    } catch {
      avisar('No se pudo copiar. Selecciónala y cópiala a mano.')
    }
  }

  return (
    <section className="analizar" aria-labelledby="titulo-analizar">
      <h2 id="titulo-analizar" className="analizar__titulo"><IconMessageSearch size={24} stroke={1.75} aria-hidden="true" /> Analiza un chat</h2>
      <p className="pagina__bajada">Pega una conversación, sube el chat exportado de WhatsApp o adjunta capturas para saber qué responder.</p>
      {sinApi && <p className="aviso aviso--info">Conecta VendeMás a la API para analizar el chat.</p>}

      <div className="analizar__grilla">
        {/* Columna 1: el formulario */}
        <form className="tarjeta analizar__formulario" onSubmit={analizar} noValidate>
          <div className="analizar__botones" role="group" aria-label="Cómo ingresar el chat">
            {MODOS.map(([id, etiqueta]) => (
              <button key={id} className={`boton${modo === id ? ' boton--principal' : ''}`} type="button"
                aria-pressed={modo === id} disabled={ocupado} onClick={() => { setModo(id); limpiarResultado() }}>
                {etiqueta}
              </button>
            ))}
          </div>

          {modo === 'archivo' && (
            <div className="campo">
              <label htmlFor="chat-exportado">Archivo de WhatsApp (.txt)</label>
              <input id="chat-exportado" type="file" accept=".txt,text/plain" disabled={ocupado} onChange={elegirChat} />
              {leyendo && <span className="campo__ayuda" role="status">Leyendo el archivo…</span>}
              {chatExportado && <span className="campo__ayuda">Archivo cargado · {chatExportado.nombre}</span>}
              {chatExportado?.recortado && <p className="aviso aviso--info">El archivo supera el límite. Se analizarán hasta los primeros 60.000 caracteres.</p>}
            </div>
          )}

          {(modo === 'texto' || (modo === 'archivo' && chatExportado)) && (
            <div className="campo">
              <label htmlFor="chat">{modo === 'archivo' ? 'Texto del archivo' : 'Conversación de WhatsApp'}</label>
              <textarea id="chat" rows={modo === 'archivo' ? 6 : 9} value={contenido} disabled={ocupado} placeholder="Cliente: Hola, ¿tienen arroz?"
                aria-describedby={error ? 'contador-caracteres error-analizar-chat' : 'contador-caracteres'} aria-invalid={Boolean(error)}
                onChange={(e) => {
                  const valor = e.target.value
                  if (modo === 'archivo') setChatExportado((actual) => ({ ...actual, texto: valor }))
                  else setTexto(valor)
                  limpiarResultado()
                }} />
              <span id="contador-caracteres" className={`analizar__contador${contenido.length > MAXIMO_TEXTO ? ' excedido' : ''}`}>
                {contenido.length.toLocaleString('es-CO')} / 60.000
              </span>
            </div>
          )}

          {modo === 'imagenes' && (
            <>
              <div className="campo" tabIndex={0} role="group" aria-label="Zona para pegar capturas" aria-describedby="ayuda-capturas"
                onPaste={pegarCapturas} style={{ border: '1px dashed var(--borde-fuerte)', borderRadius: 12, padding: 12 }}>
                <label htmlFor="capturas-chat">Seleccionar capturas</label>
                <input id="capturas-chat" type="file" multiple accept="image/png,image/jpeg,.png,.jpg,.jpeg" disabled={ocupado}
                  onChange={(e) => { const archivos = Array.from(e.target.files); e.target.value = ''; agregarCapturas(archivos) }} />
                <span id="ayuda-capturas" className="campo__ayuda">Puedes pegar imágenes aquí con Ctrl + V. Hasta 4 capturas PNG o JPG y 3 MB en total.</span>
                <span className="campo__ayuda">{capturas.length} de 4 capturas · {(bytesCapturas / BYTES_POR_MB).toLocaleString('es-CO', { maximumFractionDigits: 2 })} MB</span>
              </div>
              {capturas.length > 0 && (
                <ul aria-label="Capturas adjuntas" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, listStyle: 'none', padding: 0, margin: 0 }}>
                  {capturas.map(({ url, archivo }, i) => (
                    <li key={url} style={{ display: 'grid', gap: 6, minWidth: 0 }}>
                      <img src={url} alt={`Vista previa de la captura ${i + 1}`} style={{ width: '100%', height: 100, objectFit: 'contain', borderRadius: 8, background: 'var(--fondo)' }} />
                      <span className="campo__ayuda" style={{ overflowWrap: 'anywhere' }}>{archivo.name || `Captura ${i + 1}`}</span>
                      <button className="boton" type="button" disabled={ocupado} aria-label={`Quitar captura ${i + 1}`} onClick={() => quitarCaptura(url)}>Quitar</button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {error && <span className="campo__error" id="error-analizar-chat" role="alert">{error}</span>}
          <div className="analizar__botones">
            {modo === 'texto' && (
              <button className="boton" type="button" disabled={ocupado}
                onClick={() => { setTexto(chatEjemplo.peticion.texto); limpiarResultado() }}>
                Usar chat de ejemplo
              </button>
            )}
            <button className="boton boton--principal" type="submit" disabled={ocupado || sinApi}>
              <IconSparkles size={18} stroke={1.75} aria-hidden="true" /> {analizando ? 'Analizando…' : 'Analizar chat'}
            </button>
          </div>
        </form>

        {/* Columna 2: el resultado (o su espacio) */}
        <div className="analizar__resultado" aria-live="polite">
          {!resultado && !analizando && (
            <div className="tarjeta vacio">
              <IconMessageSearch size={32} stroke={1.5} aria-hidden="true" />
              <p>El resultado aparecerá aquí.</p>
            </div>
          )}
          {analizando && (
            <div className="tarjeta" role="status" aria-label="Analizando chat" style={{ display: 'grid', gap: 12 }}>
              <div className="esqueleto" style={{ height: 28, width: '50%' }} />
              <div className="esqueleto" style={{ height: 60 }} />
              <div className="esqueleto" style={{ height: 90 }} />
            </div>
          )}
          {resultado && (
            <article className="tarjeta resultado escalonado">
              <span className={`veredicto ${veredicto.clase}`}>
                {veredicto.nombre}
              </span>
              {resultado.fuente === 'imagenes' && <span className="campo__ayuda">Análisis de las capturas adjuntas</span>}
              <p className="resultado__motivo">{resultado.motivo}</p>
              <p className="resultado__objecion">Objeción: <strong>{NOMBRE_OBJECION[resultado.objecion] ?? resultado.objecion}</strong></p>
              <div className="accion__mensaje">
                <p>{resultado.respuesta_sugerida}</p>
              </div>
              <button className="boton" type="button" onClick={copiarRespuesta}>
                <IconCopy size={18} stroke={1.75} aria-hidden="true" /> Copiar respuesta
              </button>
              <p className="resultado__consejo"><IconBulb size={18} stroke={1.75} aria-hidden="true" /> {resultado.consejo}</p>
            </article>
          )}
        </div>
      </div>
    </section>
  )
}
