// =====================================================================
// SubirVentas.jsx · Cargar ventas desde Excel o CSV (solo administrador)
// ---------------------------------------------------------------------
// El archivo NUNCA sale del navegador: aquí se lee y se mandan las filas
// en JSON (igual que en FinanceUp). Pasos para la tienda:
//   1. Arrastrar o elegir el archivo (.xlsx o .csv) → vista previa
//   2. "Revisar" (modo validar): errores fila por fila, no guarda nada
//   3. "Guardar ventas válidas" (modo confirmar): quedan en S3 y Athena las lee
// =====================================================================

import { useState } from 'react'
import { IconCircleCheck, IconDownload, IconFileSpreadsheet, IconListCheck, IconUpload } from '@tabler/icons-react'
import { subirVentas } from '../api'
import { useAviso } from '../diseno/Avisos'
import './subir-ventas.css'

const COLUMNAS = ['venta_id', 'fecha', 'dia_semana', 'cliente_id', 'producto_id', 'cantidad', 'precio_unitario', 'total', 'canal']

// "Precio unitario" -> "precio_unitario"; "Día semana" -> "dia_semana"
const normalizar = (texto) => String(texto).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_')

// Lector de CSV sencillo (los datos de ventas no llevan comas dentro de los campos)
function leerCsv(texto) {
  const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const titulos = lineas[0].split(/[,;]/).map(normalizar)
  return lineas.slice(1).map((linea) => {
    const valores = linea.split(/[,;]/)
    return Object.fromEntries(titulos.map((t, i) => [t, (valores[i] ?? '').trim()]))
  })
}

// Excel: la librería se carga SOLO cuando alguien sube un .xlsx (la app no pesa más por ella)
// Las fechas en Excel son un NÚMERO de días (por ejemplo 46368 = 2026-12-12). Se leen así, sin
// convertirlas a fecha con hora, para que la zona horaria no las corra un día. Luego se escriben AAAA-MM-DD.
async function leerExcel(archivo) {
  const XLSX = await import('xlsx')
  const libro = XLSX.read(await archivo.arrayBuffer(), { cellDates: false })
  const hoja = libro.Sheets[libro.SheetNames[0]]
  const filas = XLSX.utils.sheet_to_json(hoja, { raw: true, defval: '' })
  return filas.map((fila) => Object.fromEntries(Object.entries(fila).map(([k, v]) => {
    const campo = normalizar(k)
    if (campo === 'fecha' && typeof v === 'number') return [campo, XLSX.SSF.format('yyyy-mm-dd', v)]
    return [campo, String(v).trim()]
  })))
}

function descargarPlantilla() {
  const contenido = `${COLUMNAS.join(',')}\nT000001,2026-12-12,sábado,C012,P001,2,4500,9000,local\n`
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(new Blob([`﻿${contenido}`], { type: 'text/csv;charset=utf-8' }))
  enlace.download = 'plantilla-ventas-vendemas.csv'
  enlace.click()
  URL.revokeObjectURL(enlace.href)
}

export default function SubirVentas() {
  const avisar = useAviso()
  const [archivo, setArchivo] = useState(null)
  const [filas, setFilas] = useState([])
  const [revision, setRevision] = useState(null)
  const [estado, setEstado] = useState('') // "" | "leyendo" | "revisando" | "guardando" | "guardado"
  const [error, setError] = useState('')
  const [encima, setEncima] = useState(false)

  // 1. Leer el archivo elegido o arrastrado
  async function elegir(nuevo) {
    if (!nuevo) return
    setError('')
    setRevision(null)
    if (!/\.(csv|xlsx)$/i.test(nuevo.name)) return setError('El archivo debe ser .xlsx o .csv')
    if (nuevo.size > 5 * 1024 * 1024) return setError('El archivo pesa más de 5 MB')
    setEstado('leyendo')
    try {
      const leidas = /\.csv$/i.test(nuevo.name) ? leerCsv(await nuevo.text()) : await leerExcel(nuevo)
      if (!leidas.length) throw new Error('El archivo no tiene ventas')
      const faltan = COLUMNAS.filter((c) => !['dia_semana', 'total'].includes(c) && !(c in leidas[0]))
      if (faltan.length) throw new Error(`Faltan columnas: ${faltan.join(', ')}. Usa la plantilla.`)
      setArchivo(nuevo)
      setFilas(leidas)
    } catch (e) {
      setError(e.message)
      setArchivo(null)
      setFilas([])
    } finally {
      setEstado('')
    }
  }

  // 2 y 3. Revisar o guardar
  async function enviar(modo) {
    setEstado(modo === 'validar' ? 'revisando' : 'guardando')
    setError('')
    try {
      const resultado = await subirVentas(modo, filas)
      setRevision(resultado)
      if (modo === 'confirmar') {
        setEstado('guardado')
        avisar(`${resultado.guardadas.toLocaleString('es-CO')} ventas guardadas`)
        return
      }
    } catch (e) {
      setError(e.message)
    }
    setEstado('')
  }

  function empezarDeNuevo() {
    setArchivo(null)
    setFilas([])
    setRevision(null)
    setEstado('')
  }

  if (estado === 'guardado') {
    return (
      <section className="tarjeta vacio subida-lista entrada">
        <IconCircleCheck size={48} stroke={1.5} aria-hidden="true" />
        <h2>{revision.guardadas.toLocaleString('es-CO')} ventas guardadas</h2>
        <p>{revision.modo_demo
          ? 'Modo demo: se guardaron en S3 en una carpeta aparte, para no cambiar los datos que ven los demás visitantes.'
          : 'Ya están en tus datos. Ve a Acciones y toca "Recalcular" para que la IA las tenga en cuenta.'}</p>
        <button className="boton boton--principal" type="button" onClick={empezarDeNuevo}>Subir otro archivo</button>
      </section>
    )
  }

  return (
    <>
      <div className="acciones-cabeza">
        <div>
          <h1 className="pagina__titulo">Subir ventas</h1>
          <p className="pagina__bajada">Carga el Excel o CSV que sacas de tu caja. Revisamos cada fila antes de guardar.</p>
        </div>
        <button className="boton" type="button" onClick={descargarPlantilla}>
          <IconDownload size={18} stroke={1.75} aria-hidden="true" /> Descargar plantilla
        </button>
      </div>

      {/* 1. Zona para soltar el archivo */}
      <label className={`zona-archivo${encima ? ' encima' : ''}${archivo ? ' con-archivo' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setEncima(true) }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => { e.preventDefault(); setEncima(false); elegir(e.dataTransfer.files[0]) }}>
        <input type="file" accept=".csv,.xlsx" className="sr-only" onChange={(e) => elegir(e.target.files[0])} />
        {archivo ? <IconFileSpreadsheet size={36} stroke={1.5} aria-hidden="true" /> : <IconUpload size={36} stroke={1.5} aria-hidden="true" />}
        <strong>{estado === 'leyendo' ? 'Leyendo el archivo…' : archivo ? archivo.name : 'Arrastra aquí tu archivo o haz clic para elegirlo'}</strong>
        <span>{archivo ? `${filas.length.toLocaleString('es-CO')} ventas encontradas · haz clic para cambiarlo` : 'Excel (.xlsx) o CSV · máximo 5.000 ventas'}</span>
      </label>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {/* Vista previa de las primeras 10 filas */}
      {filas.length > 0 && (
        <section className="tarjeta tabla-contenedor entrada" style={{ marginTop: 16 }}>
          <p className="vista-previa__titulo">Vista previa (primeras 10 de {filas.length.toLocaleString('es-CO')})</p>
          <table className="tabla tabla--compacta">
            <thead><tr><th>#</th>{COLUMNAS.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {filas.slice(0, 10).map((fila, i) => (
                <tr key={i}><td>{i + 1}</td>{COLUMNAS.map((c) => <td key={c}>{fila[c] ?? ''}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* 2. Resultado de la revisión */}
      {revision && (
        <section className="revision entrada">
          <div className="revision__numeros">
            <div className="tarjeta"><span>Recibidas</span><strong>{revision.recibidas.toLocaleString('es-CO')}</strong></div>
            <div className="tarjeta revision--bien"><span>Válidas</span><strong>{revision.validas.toLocaleString('es-CO')}</strong></div>
            <div className={`tarjeta${revision.total_errores ? ' revision--mal' : ''}`}><span>Con errores</span><strong>{revision.total_errores.toLocaleString('es-CO')}</strong></div>
          </div>
          {revision.errores.length > 0 && (
            <div className="tarjeta tabla-contenedor">
              <table className="tabla tabla--compacta">
                <thead><tr><th>Fila</th><th>Qué corregir</th></tr></thead>
                <tbody>{revision.errores.map((e) => <tr key={e.fila}><td>{e.fila}</td><td>{e.error}</td></tr>)}</tbody>
              </table>
              {revision.total_errores > revision.errores.length && <p className="campo__ayuda" style={{ padding: '8px 16px' }}>Se muestran los primeros {revision.errores.length} errores.</p>}
            </div>
          )}
        </section>
      )}

      {filas.length > 0 && (
        <div className="subir-botones">
          <button className="boton" type="button" disabled={Boolean(estado)} onClick={() => enviar('validar')}>
            <IconListCheck size={18} stroke={1.75} aria-hidden="true" /> {estado === 'revisando' ? 'Revisando…' : 'Revisar'}
          </button>
          <button className="boton boton--principal" type="button" disabled={Boolean(estado) || !revision?.validas}
            onClick={() => enviar('confirmar')}>
            <IconUpload size={18} stroke={1.75} aria-hidden="true" />
            {estado === 'guardando' ? 'Guardando…' : revision ? `Guardar ${revision.validas.toLocaleString('es-CO')} ventas válidas` : 'Guardar (primero revisa)'}
          </button>
        </div>
      )}
    </>
  )
}
