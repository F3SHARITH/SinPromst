// =====================================================================
// CargarDatos.jsx · Cargar productos, clientes y ventas desde Excel o CSV
// (solo administrador). Reemplaza a "Subir ventas".
// ---------------------------------------------------------------------
// El archivo NUNCA sale del navegador: aquí se lee y se mandan las filas
// en JSON. Pasos:
//   1. Elegir qué cargar (pestaña) y descargar la plantilla si hace falta
//   2. Arrastrar o elegir el archivo (.xlsx o .csv) → vista previa
//   3. "Revisar" (modo validar): errores fila por fila, no guarda nada
//   4. "Guardar" (modo confirmar): quedan en S3, en la carpeta del negocio
// Orden recomendado para un negocio nuevo: productos → clientes → ventas
// (cada venta debe ser de un producto que ya exista).
// =====================================================================

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { IconCircleCheck, IconDownload, IconFileSpreadsheet, IconListCheck, IconUpload } from '@tabler/icons-react'
import { cargarDatos } from '../api'
import { useAviso } from '../diseno/Avisos'
import '../estilos/tabla.css'
import './subir-ventas.css'

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())

// Qué columnas lleva cada tipo, cuáles son obligatorias y 2 filas de ejemplo para la plantilla
const TIPOS = {
  productos: {
    titulo: 'Productos',
    explicacion: 'Tu lista de productos y servicios: costo, precio, existencias y los datos para controlar tu inventario (mínimo, proveedor, vencimiento…). Si un código ya existe, se actualiza. La hoja "Instrucciones" del Excel explica cada columna.',
    columnas: [
      'producto_id', 'nombre', 'tipo', 'categoria', 'subcategoria', 'marca', 'presentacion', 'unidad_medida',
      'codigo_barras', 'costo', 'precio', 'iva_porcentaje', 'inventario_actual', 'stock_minimo',
      'proveedor', 'fecha_vencimiento', 'ubicacion', 'duracion_minutos', 'descripcion',
    ],
    obligatorias: ['producto_id', 'nombre', 'costo', 'precio', 'inventario_actual'],
    ejemplo: [
      { producto_id: 'P001', nombre: 'Arroz 500 g', tipo: 'producto', categoria: 'Despensa', subcategoria: 'Granos', marca: 'Marca de ejemplo', presentacion: 'Bolsa 500 g', unidad_medida: 'unidad', codigo_barras: '7700000000017', costo: 2100, precio: 2800, iva_porcentaje: 0, inventario_actual: 40, stock_minimo: 10, proveedor: 'Distribuidora de ejemplo', fecha_vencimiento: '2027-06-30', ubicacion: 'Estante 2', duracion_minutos: '', descripcion: '' },
      { producto_id: 'P002', nombre: 'Gaseosa 1.5 L', tipo: 'producto', categoria: 'Bebidas', subcategoria: 'Gaseosas', marca: 'Marca de ejemplo', presentacion: 'Botella 1.5 L', unidad_medida: 'unidad', codigo_barras: '7700000000024', costo: 3000, precio: 4500, iva_porcentaje: 19, inventario_actual: 24, stock_minimo: 6, proveedor: 'Distribuidora de ejemplo', fecha_vencimiento: '', ubicacion: 'Nevera', duracion_minutos: '', descripcion: '' },
      { producto_id: 'S001', nombre: 'Domicilio en el barrio', tipo: 'servicio', categoria: 'Servicios', subcategoria: '', marca: '', presentacion: '', unidad_medida: 'sesion', codigo_barras: '', costo: 0, precio: 2000, iva_porcentaje: 0, inventario_actual: '', stock_minimo: '', proveedor: '', fecha_vencimiento: '', ubicacion: '', duracion_minutos: 20, descripcion: 'Entrega a menos de 10 cuadras' },
    ],
    // Hoja "Instrucciones" de la plantilla de Excel: qué es cada columna y qué valores acepta
    ayuda: [
      ['producto_id', 'Sí', 'Tu código interno, único. Letras, números, - o _ (máx. 20).', 'P001'],
      ['nombre', 'Sí', 'Como lo buscas en la caja. Incluye la presentación si ayuda.', 'Arroz 500 g'],
      ['tipo', 'No', '"producto" (se cuenta en inventario) o "servicio" (no tiene existencias). Vacío = producto.', 'producto'],
      ['categoria / subcategoria', 'No', 'Para agrupar en reportes.', 'Despensa / Granos'],
      ['marca', 'No', 'La marca del producto.', ''],
      ['presentacion', 'No', 'Empaque y tamaño.', 'Bolsa 500 g'],
      ['unidad_medida', 'No', 'unidad, kg, g, lb, l, ml, paquete, caja, docena, metro, hora o sesion.', 'unidad'],
      ['codigo_barras', 'No', 'El código EAN del empaque: 8 a 14 números.', '7700000000017'],
      ['costo', 'Sí', 'Lo que te cuesta a ti, en pesos y sin puntos.', '2100'],
      ['precio', 'Sí', 'Precio de venta al público, en pesos y sin puntos. No puede ser menor que el costo.', '2800'],
      ['iva_porcentaje', 'No', 'Tarifa de IVA: 0, 5 o 19.', '19'],
      ['inventario_actual', 'Sí (productos)', 'Cuántas unidades tienes hoy. En un servicio déjalo vacío.', '40'],
      ['stock_minimo', 'No', 'Desde cuántas unidades te avisamos que se está acabando. Vacío = 5.', '10'],
      ['proveedor', 'No', 'A quién se lo compras (solo lo ve el dueño).', ''],
      ['fecha_vencimiento', 'No', 'AAAA-MM-DD, para productos que se vencen.', '2027-06-30'],
      ['ubicacion', 'No', 'Dónde está en el local o la bodega.', 'Estante 2'],
      ['duracion_minutos', 'No', 'Solo servicios: cuánto dura.', '20'],
      ['descripcion', 'No', 'Detalles para el equipo y el asistente (máx. 200 letras).', ''],
    ],
  },
  clientes: {
    titulo: 'Clientes',
    explicacion: 'Las personas que te compran seguido. El celular es opcional: guárdalo solo si el cliente te autorizó a escribirle.',
    columnas: ['cliente_id', 'nombre', 'barrio', 'fecha_registro', 'telefono'],
    obligatorias: ['cliente_id', 'nombre'],
    ejemplo: [
      { cliente_id: 'C001', nombre: 'Cliente de ejemplo 1', barrio: 'Centro', fecha_registro: hoy, telefono: '' },
      { cliente_id: 'C002', nombre: 'Cliente de ejemplo 2', barrio: 'La Esperanza', fecha_registro: '', telefono: '' },
    ],
  },
  ventas: {
    titulo: 'Ventas',
    explicacion: 'Lo que sacas de tu caja. Cada fila es un producto vendido. Deja cliente_id vacío si fue un cliente ocasional. Las ventas se SUMAN a las que ya tienes.',
    columnas: ['venta_id', 'fecha', 'dia_semana', 'cliente_id', 'producto_id', 'cantidad', 'precio_unitario', 'total', 'canal', 'medio_pago'],
    obligatorias: ['venta_id', 'fecha', 'producto_id', 'cantidad', 'precio_unitario'],
    ejemplo: [
      { venta_id: 'V0001', fecha: hoy, dia_semana: '', cliente_id: 'C001', producto_id: 'P001', cantidad: 2, precio_unitario: 2800, total: 5600, canal: 'local', medio_pago: 'efectivo' },
      { venta_id: 'V0002', fecha: hoy, dia_semana: '', cliente_id: '', producto_id: 'P002', cantidad: 1, precio_unitario: 4500, total: 4500, canal: 'whatsapp', medio_pago: 'nequi' },
    ],
  },
}

// "Precio unitario" -> "precio_unitario"; "Día semana" -> "dia_semana"
const normalizar = (texto) => String(texto).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '_')

// Lector de CSV que respeta comillas (un nombre puede llevar comas: "Queso, 250 g")
function leerCsv(texto) {
  const limpio = texto.replace(/^﻿/, '')
  const separador = (limpio.split(/\r?\n/)[0].match(/;/g) ?? []).length > (limpio.split(/\r?\n/)[0].match(/,/g) ?? []).length ? ';' : ','
  const filas = []
  let fila = []
  let valor = ''
  let enComillas = false
  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i]
    if (enComillas) {
      if (c === '"' && limpio[i + 1] === '"') { valor += '"'; i++ } else if (c === '"') enComillas = false
      else valor += c
    } else if (c === '"') enComillas = true
    else if (c === separador) { fila.push(valor); valor = '' } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i++
      fila.push(valor); valor = ''
      if (fila.some((v) => v.trim())) filas.push(fila)
      fila = []
    } else valor += c
  }
  fila.push(valor)
  if (fila.some((v) => v.trim())) filas.push(fila)
  const [titulos = [], ...resto] = filas
  const campos = titulos.map(normalizar)
  return resto.map((valores) => Object.fromEntries(campos.map((t, i) => [t, (valores[i] ?? '').trim()])))
}

// Excel: la librería se carga SOLO cuando alguien sube un .xlsx (la app no pesa más por ella).
// Las fechas en Excel son un NÚMERO de días: se escriben AAAA-MM-DD sin pasar por la zona horaria.
async function leerExcel(archivo) {
  const XLSX = await import('xlsx')
  const libro = XLSX.read(await archivo.arrayBuffer(), { cellDates: false })
  const hoja = libro.Sheets[libro.SheetNames[0]]
  const filas = XLSX.utils.sheet_to_json(hoja, { raw: true, defval: '' })
  return filas.map((fila) => Object.fromEntries(Object.entries(fila).map(([k, v]) => {
    const campo = normalizar(k)
    if (['fecha', 'fecha_registro'].includes(campo) && typeof v === 'number') return [campo, XLSX.SSF.format('yyyy-mm-dd', v)]
    return [campo, String(v).trim()]
  })))
}

// Plantillas: en CSV (abre en cualquier programa) y en Excel
function descargar(nombre, blob) {
  const enlace = document.createElement('a')
  enlace.href = URL.createObjectURL(blob)
  enlace.download = nombre
  enlace.click()
  URL.revokeObjectURL(enlace.href)
}
function plantillaCsv(tipo) {
  const { columnas, ejemplo } = TIPOS[tipo]
  const celda = (v) => (/[",;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
  const texto = [columnas.join(','), ...ejemplo.map((f) => columnas.map((c) => celda(f[c] ?? '')).join(','))].join('\n')
  descargar(`plantilla-${tipo}-vendemas.csv`, new Blob([`﻿${texto}\n`], { type: 'text/csv;charset=utf-8' }))
}
async function plantillaExcel(tipo) {
  const XLSX = await import('xlsx')
  const hoja = XLSX.utils.json_to_sheet(TIPOS[tipo].ejemplo, { header: TIPOS[tipo].columnas })
  const libro = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(libro, hoja, TIPOS[tipo].titulo) // la PRIMERA hoja es la que se lee al subir
  // Segunda hoja (solo de ayuda): qué es cada columna. Al subir el archivo se ignora.
  if (TIPOS[tipo].ayuda) {
    const instrucciones = XLSX.utils.aoa_to_sheet([['Columna', '¿Obligatoria?', 'Qué escribir', 'Ejemplo'], ...TIPOS[tipo].ayuda])
    instrucciones['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 80 }, { wch: 18 }]
    XLSX.utils.book_append_sheet(libro, instrucciones, 'Instrucciones')
  }
  XLSX.writeFile(libro, `plantilla-${tipo}-vendemas.xlsx`)
}

export default function CargarDatos() {
  const avisar = useAviso()
  const [parametros, setParametros] = useSearchParams()
  const tipo = TIPOS[parametros.get('tipo')] ? parametros.get('tipo') : 'productos'
  const { titulo, explicacion, columnas, obligatorias } = TIPOS[tipo]
  const [archivo, setArchivo] = useState(null)
  const [filas, setFilas] = useState([])
  const [revision, setRevision] = useState(null)
  const [estado, setEstado] = useState('') // "" | "leyendo" | "revisando" | "guardando" | "guardado"
  const [error, setError] = useState('')
  const [encima, setEncima] = useState(false)
  const ocupado = Boolean(estado && estado !== 'guardado')

  function empezarDeNuevo() {
    setArchivo(null)
    setFilas([])
    setRevision(null)
    setEstado('')
    setError('')
  }

  function cambiarTipo(nuevo) {
    empezarDeNuevo()
    setParametros({ tipo: nuevo }, { replace: true })
  }

  // 2. Leer el archivo elegido o arrastrado
  async function elegir(nuevo) {
    if (!nuevo || ocupado) return
    empezarDeNuevo()
    if (!/\.(csv|xlsx)$/i.test(nuevo.name)) return setError('El archivo debe ser .xlsx o .csv')
    if (nuevo.size > 5 * 1024 * 1024) return setError('El archivo pesa más de 5 MB')
    setEstado('leyendo')
    try {
      const leidas = /\.csv$/i.test(nuevo.name) ? leerCsv(await nuevo.text()) : await leerExcel(nuevo)
      if (!leidas.length) throw new Error('El archivo no tiene filas')
      const faltan = obligatorias.filter((c) => !(c in leidas[0]))
      if (faltan.length) throw new Error(`Faltan columnas: ${faltan.join(', ')}. Descarga la plantilla de ${titulo.toLowerCase()}.`)
      setArchivo(nuevo)
      setFilas(leidas)
    } catch (e) {
      setError(e.message)
    } finally {
      setEstado('')
    }
  }

  // 3 y 4. Revisar o guardar
  async function enviar(modo) {
    setEstado(modo === 'validar' ? 'revisando' : 'guardando')
    setError('')
    try {
      const resultado = await cargarDatos(modo, tipo, filas)
      setRevision(resultado)
      if (modo === 'confirmar') {
        setEstado('guardado')
        avisar(`${resultado.guardadas.toLocaleString('es-CO')} ${titulo.toLowerCase()} guardados`)
        return
      }
    } catch (e) {
      setError(e.message)
    }
    setEstado('')
  }

  const siguiente = { productos: 'clientes', clientes: 'ventas', ventas: null }[tipo]

  return (
    <>
      <div className="acciones-cabeza">
        <div>
          <h1 className="pagina__titulo">Cargar datos</h1>
          <p className="pagina__bajada">Trae tus datos desde Excel o CSV. Revisamos cada fila antes de guardar.</p>
        </div>
      </div>

      {/* 1. Qué se carga */}
      <div className="pestanas" role="tablist" aria-label="Qué quieres cargar">
        {Object.entries(TIPOS).map(([clave, t], i) => (
          <button key={clave} type="button" role="tab" aria-selected={tipo === clave} disabled={ocupado} onClick={() => cambiarTipo(clave)}>
            {i + 1}. {t.titulo}
          </button>
        ))}
      </div>

      {estado === 'guardado' ? (
        <section className="tarjeta vacio subida-lista entrada">
          <IconCircleCheck size={48} stroke={1.5} aria-hidden="true" />
          <h2>{revision.guardadas.toLocaleString('es-CO')} {titulo.toLowerCase()} guardados</h2>
          <p>{revision.modo_demo
            ? 'Modo demo: se guardaron en una carpeta aparte, para no cambiar los datos que ven los demás visitantes.'
            : tipo === 'ventas'
              ? 'Ya están en tus datos. Tus acciones y reportes se recalculan en la próxima visita.'
              : 'Ya están en tus datos.'}</p>
          <div className="subir-botones">
            <button className="boton" type="button" onClick={empezarDeNuevo}>Cargar otro archivo</button>
            {siguiente
              ? <button className="boton boton--principal" type="button" onClick={() => cambiarTipo(siguiente)}>Seguir con {TIPOS[siguiente].titulo.toLowerCase()}</button>
              : <Link className="boton boton--principal" to="/app/acciones">Ver mis acciones</Link>}
          </div>
        </section>
      ) : (
        <>
          <section className="tarjeta" style={{ marginBottom: 16 }}>
            <p style={{ margin: '0 0 12px' }}>{explicacion}</p>
            <p className="campo__ayuda" style={{ margin: '0 0 12px' }}>
              Columnas: {columnas.map((c) => (obligatorias.includes(c) ? <strong key={c}>{c} </strong> : <span key={c}>{c} </span>))}
              (en negrilla, las obligatorias)
            </p>
            <div className="subir-botones" style={{ marginTop: 0 }}>
              <button className="boton" type="button" onClick={() => plantillaExcel(tipo)}>
                <IconDownload size={18} stroke={1.75} aria-hidden="true" /> Plantilla Excel
              </button>
              <button className="boton boton--fantasma" type="button" onClick={() => plantillaCsv(tipo)}>
                <IconDownload size={18} stroke={1.75} aria-hidden="true" /> Plantilla CSV
              </button>
            </div>
            <p className="campo__ayuda" style={{ margin: '10px 0 0' }}>
              ¿Cuál uso? Si llenas los datos a mano, usa la de <strong>Excel</strong>. El <strong>CSV</strong> es el mismo
              contenido en texto simple: úsalo si tu programa de caja o de contabilidad exporta las ventas en CSV
              (súbelo tal cual, con estas mismas columnas).
            </p>
          </section>

          {/* 2. Zona para soltar el archivo */}
          <label className={`zona-archivo${encima ? ' encima' : ''}${archivo ? ' con-archivo' : ''}`}
            onDragOver={(e) => { e.preventDefault(); if (!ocupado) setEncima(true) }}
            onDragLeave={() => setEncima(false)}
            onDrop={(e) => { e.preventDefault(); setEncima(false); elegir(e.dataTransfer.files[0]) }}>
            <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={ocupado} onChange={(e) => {
              const nuevo = e.target.files[0]
              e.target.value = ''
              elegir(nuevo)
            }} />
            {archivo ? <IconFileSpreadsheet size={36} stroke={1.5} aria-hidden="true" /> : <IconUpload size={36} stroke={1.5} aria-hidden="true" />}
            <strong>{estado === 'leyendo' ? 'Leyendo el archivo…' : archivo ? archivo.name : `Arrastra aquí tu archivo de ${titulo.toLowerCase()} o haz clic para elegirlo`}</strong>
            <span>{archivo ? `${filas.length.toLocaleString('es-CO')} filas encontradas · haz clic para cambiarlo` : 'Excel (.xlsx) o CSV · máximo 5.000 filas'}</span>
          </label>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}

          {/* Vista previa de las primeras 10 filas */}
          {filas.length > 0 && (
            <section className="tarjeta tabla-contenedor entrada" aria-labelledby="vista-previa-archivo" tabIndex={0} style={{ marginTop: 16 }}>
              <p className="vista-previa__titulo" id="vista-previa-archivo">Vista previa (primeras 10 de {filas.length.toLocaleString('es-CO')})</p>
              <table className="tabla tabla--compacta">
                <thead><tr><th>#</th>{columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {filas.slice(0, 10).map((fila, i) => (
                    <tr key={i}><td>{i + 1}</td>{columnas.map((c) => <td key={c}>{fila[c] ?? ''}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {/* 3. Resultado de la revisión */}
          {revision && (
            <section className="revision entrada">
              <div className="revision__numeros">
                <div className="tarjeta"><span>Recibidas</span><strong>{revision.recibidas.toLocaleString('es-CO')}</strong></div>
                <div className="tarjeta revision--bien"><span>Válidas</span><strong>{revision.validas.toLocaleString('es-CO')}</strong></div>
                <div className={`tarjeta${revision.total_errores ? ' revision--mal' : ''}`}><span>Con errores</span><strong>{revision.total_errores.toLocaleString('es-CO')}</strong></div>
              </div>
              {revision.errores.length > 0 && (
                <section className="tarjeta tabla-contenedor" aria-label="Errores por fila" tabIndex={0}>
                  <table className="tabla tabla--compacta">
                    <thead><tr><th>Fila</th><th>Qué corregir</th></tr></thead>
                    <tbody>{revision.errores.map((e) => <tr key={e.fila}><td>{e.fila}</td><td>{e.error}</td></tr>)}</tbody>
                  </table>
                  {revision.total_errores > revision.errores.length && <p className="campo__ayuda" style={{ padding: '8px 16px' }}>Se muestran los primeros {revision.errores.length} errores.</p>}
                </section>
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
                {estado === 'guardando' ? 'Guardando…' : revision ? `Guardar ${revision.validas.toLocaleString('es-CO')} ${titulo.toLowerCase()} válidos` : 'Guardar (primero revisa)'}
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}
