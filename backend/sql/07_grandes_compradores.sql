-- Grandes compradores por valor promedio gastado en cada día de compra.
-- Cada cliente debe tener al menos 2 visitas distintas en los últimos 90 días.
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
       MAX(v.total_visita) AS compra_mayor,
       ROUND(AVG(v.total_visita), 0) AS ticket_promedio,
       SUM(v.total_visita) AS total_90d
FROM visitas v
JOIN clientes c ON c.cliente_id = v.cliente_id
GROUP BY v.cliente_id, c.nombre, c.telefono
HAVING COUNT(*) >= 2
ORDER BY ticket_promedio DESC, total_90d DESC, v.cliente_id
LIMIT 20;
