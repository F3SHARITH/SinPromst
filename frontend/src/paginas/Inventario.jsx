import { useEffect, useState } from 'react'
import { IconSearch } from '@tabler/icons-react'
import { obtenerProductos } from '../api'
import './caja.css'

const numero = new Intl.NumberFormat('es-CO')
const textoDeBusqueda = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const estiloLista = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 255px), 1fr))',
  gap: 12,
  listStyle: 'none',
  padding: 0,
  margin: 0,
}

function datosDeInventario({ producto_id, nombre, presentacion, codigo_barras, inventario_actual, stock_minimo, ubicacion }) {
  const minimo = stock_minimo ?? 5
  let estado = 'disponibles'
  if (inventario_actual === 0) estado = 'agotados'
  if (inventario_actual > 0 && inventario_actual <= minimo) estado = 'por-agotarse'

  return { codigo: producto_id, nombre, presentacion, codigoBarras: codigo_barras, existencias: inventario_actual, minimo, ubicacion, estado }
}

function ProductoInventario({ producto }) {
  const agotado = producto.estado === 'agotados'
  const porAgotarse = producto.estado === 'por-agotarse'

  return (
    <li className="tarjeta" style={{ overflowWrap: 'anywhere' }}>
      <h3>{producto.nombre}</h3>
      <p className="campo__ayuda" style={{ margin: '4px 0 0' }}>
        {[producto.presentacion, producto.codigo].filter(Boolean).join(' · ')}
      </p>
      <dl style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', margin: '12px 0 0' }}>
        <div>
          <dt className="campo__ayuda">Existencias</dt>
          <dd style={{ margin: 0 }}>
            <strong className={agotado ? 'tono-rojo' : undefined}>
              {Number.isFinite(producto.existencias) ? numero.format(producto.existencias) : 'Sin registrar'}
            </strong>
          </dd>
        </div>
        <div>
          <dt className="campo__ayuda">Mínimo</dt>
          <dd style={{ margin: 0 }}><strong>{numero.format(producto.minimo)}</strong></dd>
        </div>
        {producto.ubicacion && (
          <div>
            <dt className="campo__ayuda">Ubicación</dt>
            <dd style={{ margin: 0 }}>{producto.ubicacion}</dd>
          </div>
        )}
      </dl>
      {agotado && <p className="campo__ayuda tono-rojo" style={{ margin: '8px 0 0' }}>Agotado</p>}
      {porAgotarse && <p className="campo__ayuda" style={{ color: 'var(--naranja-700)', margin: '8px 0 0' }}>Por agotarse</p>}
    </li>
  )
}

export default function Inventario() {
  const [productos, setProductos] = useState(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todo')

  useEffect(() => {
    let activo = true
    obtenerProductos()
      .then(({ productos: lista }) => {
        if (!activo) return
        if (!Array.isArray(lista)) throw new Error('No recibimos la lista de productos.')
        const inventario = lista.filter((p) => p.tipo !== 'servicio' && p.activo !== false).map(datosDeInventario)
        setProductos(inventario)
      })
      .catch((e) => {
        if (activo) setError(e?.estado ? e.message : 'No pudimos cargar el inventario. Intenta de nuevo.')
      })
    return () => { activo = false }
  }, [intento])

  const consulta = textoDeBusqueda(busqueda.trim())
  const resultados = (productos ?? []).filter(({ nombre, codigo, codigoBarras }) =>
    [nombre, codigo, codigoBarras].some((campo) => textoDeBusqueda(campo).includes(consulta)),
  )
  const agotados = resultados.filter((p) => p.estado === 'agotados')
  const porAgotarse = resultados.filter((p) => p.estado === 'por-agotarse')
  const disponibles = resultados.filter((p) => p.estado === 'disponibles')
  const grupos = [
    { id: 'agotados', titulo: 'Agotados', productos: agotados, vacio: 'No hay productos agotados' },
    { id: 'por-agotarse', titulo: 'Por agotarse', productos: porAgotarse, vacio: 'No hay productos por agotarse' },
    { id: 'todo', titulo: 'Todo el inventario', productos: [...agotados, ...porAgotarse, ...disponibles] },
  ]
  const grupo = grupos.find(({ id }) => id === filtro)

  return (
    <>
      <h1 className="pagina__titulo">Inventario</h1>
      <p className="pagina__bajada">Consulta las existencias y qué productos necesitan reposición.</p>

      {!productos && !error && <p className="tarjeta" role="status">Cargando inventario…</p>}

      {error && (
        <div className="tarjeta">
          <p className="aviso aviso--error" role="alert">{error}</p>
          <button className="boton" type="button" onClick={() => { setError(''); setIntento((n) => n + 1) }}>
            Reintentar carga
          </button>
        </div>
      )}

      {productos?.length === 0 && (
        <section className="tarjeta vacio">
          <h2>Aún no hay productos en el inventario</h2>
        </section>
      )}

      {productos?.length > 0 && (
        <>
          <label className="caja-buscar">
            <IconSearch size={18} stroke={1.75} aria-hidden="true" />
            <span className="sr-only">Buscar por nombre, código o código de barras</span>
            <input type="search" placeholder="Nombre, código o código de barras" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </label>

          <div role="group" aria-label="Grupos de inventario" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
            {grupos.map(({ id, titulo, productos: lista }) => (
              <button key={id} className={`boton${filtro === id ? ' boton--principal' : ''}`} type="button"
                aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
                {titulo} ({lista.length})
              </button>
            ))}
          </div>

          <section aria-label={grupo.titulo}>
            {grupo.productos.length > 0 ? (
              <ul style={estiloLista}>
                {grupo.productos.map((producto) => <ProductoInventario key={producto.codigo} producto={producto} />)}
              </ul>
            ) : (
              <div className="tarjeta vacio" role="status">
                <h2>{consulta ? 'No encontramos productos con esa búsqueda' : grupo.vacio}</h2>
              </div>
            )}
          </section>
        </>
      )}
    </>
  )
}
