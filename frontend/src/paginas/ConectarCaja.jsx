// =====================================================================
// ConectarCaja.jsx · Conectar VendeMás con la caja que el negocio YA usa (solo el dueño)
// ---------------------------------------------------------------------
// Dos caminos:
//   1. POR ARCHIVO (sirve con cualquier caja): exportar las ventas en Excel o CSV
//      y subirlas en "Cargar datos".
//   2. AUTOMÁTICO (si su caja o su programador puede enviar datos): una LLAVE
//      secreta y una dirección a donde su caja manda cada venta sola.
//      La llave se muestra UNA vez: en AWS solo queda su huella (SHA-256).
// El servidor: amplify/functions/integracion/handler.ts
// =====================================================================

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconCopy, IconFileSpreadsheet, IconKey, IconPlugConnected } from '@tabler/icons-react'
import { borrarLlaveIntegracion, crearLlaveIntegracion, obtenerIntegracion } from '../api'
import { useAviso } from '../diseno/Avisos'
import './caja.css'

// Ejemplo de lo que envía la caja externa (lo ve el programador)
const ejemplo = (url) => `curl -X POST ${url} \\
  -H "content-type: application/json" \\
  -H "x-api-key: TU_LLAVE" \\
  -d '{ "ventas": [ { "venta_id": "V1001", "fecha": "2026-12-13", "producto_id": "P001",
        "cantidad": 2, "precio_unitario": 2800, "canal": "local", "medio_pago": "efectivo" } ] }'`

export default function ConectarCaja() {
  const avisar = useAviso()
  const [estado, setEstado] = useState(null)
  const [llave, setLlave] = useState('') // solo justo después de crearla
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { obtenerIntegracion().then(setEstado).catch((e) => setError(e.message)) }, [])

  async function crear() {
    if (estado?.activa && !window.confirm('Se creará una llave nueva y la anterior dejará de servir. ¿Seguir?')) return
    setOcupado(true)
    setError('')
    try {
      const respuesta = await crearLlaveIntegracion()
      if (respuesta.modo_demo) return avisar(respuesta.aviso)
      setLlave(respuesta.llave)
      setEstado((e) => ({ ...e, activa: true, creada: respuesta.creada, termina_en: respuesta.llave.slice(-4) }))
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  async function desconectar() {
    if (!window.confirm('Tu caja dejará de enviar ventas a VendeMás. ¿Desconectar?')) return
    setOcupado(true)
    try {
      await borrarLlaveIntegracion()
      setLlave('')
      setEstado((e) => ({ ...e, activa: false }))
      avisar('Caja desconectada')
    } catch (e) {
      setError(e.message)
    } finally {
      setOcupado(false)
    }
  }

  async function copiar(texto) {
    await navigator.clipboard.writeText(texto)
    avisar('Copiado')
  }

  return (
    <>
      <h1 className="pagina__titulo">Conectar mi caja</h1>
      <p className="pagina__bajada">¿Ya usas otra caja o programa de ventas? Trae sus ventas a VendeMás para ver tus acciones del día.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <div className="conectar">
        {/* 1. Por archivo */}
        <section className="tarjeta conectar__opcion entrada">
          <IconFileSpreadsheet size={32} stroke={1.5} aria-hidden="true" />
          <h2>Opción 1 · Subir el archivo de tu caja</h2>
          <p>Sirve con <strong>cualquier</strong> caja. En tu programa busca "Exportar ventas" (Excel o CSV), ajusta las columnas a la plantilla y súbelo.</p>
          <ol>
            <li>Exporta las ventas del día o de la semana.</li>
            <li>Descarga la plantilla de ventas y copia tus datos en esas columnas.</li>
            <li>Súbela: revisamos cada fila antes de guardar.</li>
          </ol>
          <Link className="boton" to="/app/cargar-datos?tipo=ventas">Subir ventas</Link>
        </section>

        {/* 2. Automático con llave */}
        <section className="tarjeta conectar__opcion entrada">
          <IconPlugConnected size={32} stroke={1.5} aria-hidden="true" />
          <h2>Opción 2 · Conexión automática</h2>
          <p>Si tu caja (o quien te la instaló) puede enviar datos a internet, cada venta llega sola a VendeMás con una <strong>llave secreta</strong>.</p>

          {!estado ? <div className="esqueleto" style={{ height: 80, borderRadius: 8 }} /> : (
            <>
              <p className={`conectar__estado${estado.activa ? ' activa' : ''}`}>
                {estado.activa
                  ? `Conectada · llave terminada en ${estado.termina_en ?? '····'} · ${estado.ventas_recibidas ?? 0} ventas recibidas`
                  : 'Sin conectar'}
              </p>

              {llave && (
                <div className="conectar__llave" role="status">
                  <strong><IconKey size={16} stroke={1.75} aria-hidden="true" /> Tu llave (cópiala ahora: no la volverás a ver)</strong>
                  <code>{llave}</code>
                  <button className="boton" type="button" onClick={() => copiar(llave)}><IconCopy size={16} stroke={1.75} aria-hidden="true" /> Copiar llave</button>
                </div>
              )}

              <div className="subir-botones" style={{ marginTop: 0 }}>
                <button className="boton boton--principal" type="button" disabled={ocupado} onClick={crear}>
                  {estado.activa ? 'Cambiar la llave' : 'Crear llave'}
                </button>
                {estado.activa && <button className="boton boton--fantasma" type="button" disabled={ocupado} onClick={desconectar}>Desconectar</button>}
              </div>

              <details className="conectar__tecnico">
                <summary>Para quien instala tu caja (datos técnicos)</summary>
                <p>Enviar cada venta con <code>POST</code> a esta dirección, con el encabezado <code>x-api-key</code>.
                  Las ventas pasan por las mismas reglas de la plantilla (el producto debe existir). Máximo 500 por envío.</p>
                <code className="conectar__url">{estado.url}</code>
                <pre>{ejemplo(estado.url)}</pre>
                <button className="boton boton--fantasma" type="button" onClick={() => copiar(ejemplo(estado.url))}>
                  <IconCopy size={16} stroke={1.75} aria-hidden="true" /> Copiar ejemplo
                </button>
              </details>
            </>
          )}
        </section>
      </div>
    </>
  )
}
