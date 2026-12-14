-- Clientes con compras en al menos 4 días distintos de los últimos 90 días.
-- "hoy" la agrega consultaDelNegocio; las visitas se cuentan por día, no por producto.
WITH ventas_90d AS (
    SELECT v.cliente_id, CAST(v.fecha AS DATE) AS fecha,
           CAST(v.total AS BIGINT) AS total
    FROM ventas v
    CROSS JOIN hoy h
    WHERE v.cliente_id <> ''
      AND CAST(v.fecha AS DATE) >= DATE_ADD('day', -89, h.fecha_hoy)
      AND CAST(v.fecha AS DATE) <= h.fecha_hoy
),
visitas AS (
    SELECT cliente_id, fecha, SUM(total) AS total_visita
    FROM ventas_90d
    GROUP BY cliente_id, fecha
)
SELECT v.cliente_id,
       c.nombre,
       c.telefono,
       COUNT(*) AS visitas_90d,
       MAX(v.fecha) AS ultima_visita,
       SUM(v.total_visita) AS total_90d
FROM visitas v
JOIN clientes c ON c.cliente_id = v.cliente_id
GROUP BY v.cliente_id, c.nombre, c.telefono
HAVING COUNT(*) >= 4
ORDER BY visitas_90d DESC, total_90d DESC, v.cliente_id
LIMIT 20;
