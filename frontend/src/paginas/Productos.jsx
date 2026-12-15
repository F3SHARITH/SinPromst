// =====================================================================
// Productos.jsx · El inventario del negocio (solo administrador)
// ---------------------------------------------------------------------
// 1. Lista con búsqueda; las existencias bajas (5 o menos) se resaltan
// 2. "Editar": cambiar precio o existencias de un producto (PUT /productos/{id})
// 3. "Retirar": el producto sale de la Caja y no se puede vender, pero NO se borra:
//    sus ventas viejas siguen mostrando su nombre. Se puede "Reactivar" cuando quieras.
// 4. Para cargar muchos de una vez: botón "Cargar desde Excel" en esta pantalla
// Cada venta de la Caja descuenta las existencias sola.
// =====================================================================

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { IconArchive, IconArrowBackUp, IconFileSpreadsheet, IconPackage, IconPencil, IconSearch } from '@tabler/icons-react'
import { editarProducto, obtenerProductos } from '../api'
import { useAviso } from '../diseno/Avisos'
import { formatearPesos } from '../formato'
import '../estilos/tabla.css'
import './caja.css'

const sinTildes = (texto) => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Productos() {
  const avisar = useAviso()
  const [productos, setProductos] = useState(null)
  const [buscar, setBuscar] = useState('')
  const [editando, setEditando] = useState(null) // { producto_id, precio, inventario_actual }
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    obtenerProductos().then((d) => setProductos(d.productos)).catch((e) => setError(e.message))
  }, [])

  // Activos (se venden) y retirados (guardados aparte, se pueden reactivar)
  const activos = useMemo(() => (productos ?? []).filter((p) => p.activo !== false), [productos])
  const retirados = useMemo(() => (productos ?? []).filter((p) => p.activo === false), [productos])
  const visibles = useMemo(() => {
    const texto = sinTildes(buscar.trim())
    return activos.filter((p) => !texto || sinTildes(`${p.nombre} ${p.producto_id} ${p.categoria}`).includes(texto))
  }, [activos, buscar])
  // "Pocos" = en o por debajo de su mínimo (stock_minimo); los servicios no cuentan
  const conExistencias = activos.filter((p) => p.tipo !== 'servicio')
  const pocos = conExistencias.filter((p) => p.inventario_actual <= (p.stock_minimo ?? 5)).length
  const valorInventario = conExistencias.reduce((suma, p) => suma + (p.costo ?? 0) * p.inventario_actual, 0)

  // Retirar o reactivar un producto (PUT /productos/{id} con activo: false / true)
  async function cambiarActivo(producto, activo) {
    if (!activo && !window.confirm(`¿Retirar "${producto.nombre}"? Ya no aparecerá en la Caja. Sus ventas pasadas no se borran y puedes reactivarlo después.`)) return
    try {
      const { producto: cambiado, aviso } = await editarProducto(producto.producto_id, { activo })
      setProductos((lista) => lista.map((p) => (p.producto_id === cambiado.producto_id ? cambiado : p)))
      avisar(aviso ?? (activo ? `${cambiado.nombre} volvió a la Caja` : `${cambiado.nombre} retirado`))
    } catch (e) {
      avisar(e.message)
    }
  }

  async function guardar(evento) {
    evento.preventDefault()
    setGuardando(true)
    try {
      const { producto, aviso } = await editarProducto(editando.producto_id, {
        precio: Number(editando.precio),
        ...(editando.inventario_actual === null ? {} : { inventario_actual: Number(editando.inventario_actual) }),
      })
      setProductos((lista) => lista.map((p) => (p.producto_id === producto.producto_id ? producto : p)))
      setEditando(null)
      avisar(aviso ?? `${producto.nombre} actualizado`)
    } catch (e) {
      avisar(e.message)
    } finally {
      setGuardando(false)
    }
  }

  if (productos && !productos.length) {
    return (
      <section className="tarjeta vacio entrada">
        <IconPackage size={40} stroke={1.5} aria-hidden="true" />
        <h2>Aún no tienes productos</h2>
        <p>Carga tu lista con código, nombre, costo, precio y existencias. Hay una plantilla de Excel lista.</p>
        <Link className="boton boton--principal" to="/app/cargar-datos?tipo=productos">Cargar productos</Link>
      </section>
    )
  }

  return (
    <>
      <div className="productos-cabeza">
        <div>
          <h1 className="pagina__titulo">Productos</h1>
          <p className="pagina__bajada">
            {productos ? `${activos.length} productos · ${formatearPesos(valorInventario)} en inventario (a costo)` : 'Tu inventario'}
            {pocos > 0 && <> · <strong style={{ color: 'var(--naranja-texto)' }}>{pocos} en su mínimo o menos</strong></>}
          </p>
        </div>
        <Link className="boton" to="/app/cargar-datos?tipo=productos">
          <IconFileSpreadsheet size={18} stroke={1.75} aria-hidden="true" /> Cargar desde Excel
        </Link>
      </div>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <label className="caja-buscar">
        <IconSearch size={18} stroke={1.75} aria-hidden="true" />
        <span className="sr-only">Buscar producto</span>
        <input type="search" placeholder="Buscar por nombre, código o categoría" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
      </label>

      {!productos && !error && <div className="esqueleto" style={{ height: 300, borderRadius: 12 }} />}
      {productos && (
        <section className="tarjeta tabla-contenedor entrada" aria-label="Lista de productos" tabIndex={0}>
          <table className="tabla">
            <thead>
              <tr><th>Código</th><th>Producto</th><th>Categoría</th><th>Costo</th><th>Precio</th><th>Existencias</th><th><span className="sr-only">Editar o retirar</span></th></tr>
            </thead>
            <tbody>
              {visibles.map((p) => (editando?.producto_id === p.producto_id ? (
                <tr key={p.producto_id}>
                  <td>{p.producto_id}</td>
                  <td>{p.nombre}</td>
                  <td>{p.categoria}</td>
                  <td>{formatearPesos(p.costo ?? 0)}</td>
                  <td>
                    <label className="sr-only" htmlFor="ed-precio">Precio</label>
                    <input id="ed-precio" type="number" min="1" style={{ width: 110 }} value={editando.precio}
                      onChange={(e) => setEditando({ ...editando, precio: e.target.value })} />
                  </td>
                  <td>
                    <label className="sr-only" htmlFor="ed-inventario">Existencias</label>
                    {editando.inventario_actual === null ? 'Servicio' : (
                      <input id="ed-inventario" type="number" min="0" style={{ width: 90 }} value={editando.inventario_actual}
                        onChange={(e) => setEditando({ ...editando, inventario_actual: e.target.value })} />
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="boton boton--principal" type="button" disabled={guardando} onClick={guardar}>{guardando ? '…' : 'Guardar'}</button>{' '}
                    <button className="boton boton--fantasma" type="button" onClick={() => setEditando(null)}>Cancelar</button>
                  </td>
                </tr>
              ) : (
                <tr key={p.producto_id}>
                  <td>{p.producto_id}</td>
                  <td>{p.nombre}</td>
                  <td>{p.categoria}</td>
                  <td>{formatearPesos(p.costo ?? 0)}</td>
                  <td>{formatearPesos(p.precio)}</td>
                  <td>{p.tipo === 'servicio' ? <span className="campo__ayuda">Servicio</span> : (
                    <span className={p.inventario_actual <= (p.stock_minimo ?? 5) ? 'tono-naranja' : ''} style={{ fontWeight: p.inventario_actual <= (p.stock_minimo ?? 5) ? 600 : 400 }}>{p.inventario_actual}</span>
                  )}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="boton-icono" type="button" aria-label={`Editar ${p.nombre}`} title="Editar"
                      onClick={() => setEditando({ producto_id: p.producto_id, precio: p.precio, inventario_actual: p.inventario_actual })}>
                      <IconPencil size={16} stroke={1.75} />
                    </button>{' '}
                    <button className="boton-icono" type="button" aria-label={`Retirar ${p.nombre}`} title="Retirar"
                      onClick={() => cambiarActivo(p, false)}>
                      <IconArchive size={16} stroke={1.75} />
                    </button>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
          {!visibles.length && <p className="campo__ayuda" style={{ padding: 16 }}>
            {buscar ? `Ningún producto coincide con "${buscar}".` : 'Todos tus productos están retirados.'}
          </p>}
        </section>
      )}

      {/* Los retirados quedan guardados aparte: no se venden, pero se pueden reactivar */}
      {retirados.length > 0 && (
        <details className="tarjeta productos-retirados">
          <summary>Productos retirados ({retirados.length})</summary>
          <ul>
            {retirados.map((p) => (
              <li key={p.producto_id}>
                <span><strong>{p.nombre}</strong> <span className="campo__ayuda">· {p.producto_id} · {formatearPesos(p.precio)}</span></span>
                <button className="boton" type="button" onClick={() => cambiarActivo(p, true)}>
                  <IconArrowBackUp size={16} stroke={1.75} aria-hidden="true" /> Reactivar
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}
