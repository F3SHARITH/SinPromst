export default function Cargando({ mensaje = 'Cargando...' }) {
  return <p className="estado-cargando" role="status">{mensaje}</p>
}
