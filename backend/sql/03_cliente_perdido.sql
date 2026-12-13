-- Clientes con al menos tres dias distintos de compra que llevan mas del
-- doble de su intervalo promedio entre visitas sin volver.
-- "hoy" lo agrega athena-negocio.mjs: la fecha real (o la ultima venta, en la demo).
WITH visitas AS (
    SELECT DISTINCT cliente_id, CAST(fecha AS DATE) AS fecha_visita
    FROM ventas
    WHERE cliente_id <> ''   -- las ventas a "cliente ocasional" no tienen cliente
),
intervalos AS (
    SELECT
        cliente_id,
        fecha_visita,
        date_diff(
            'day',
            LAG(fecha_visita) OVER (PARTITION BY cliente_id ORDER BY fecha_visita),
            fecha_visita
        ) AS dias_entre_visitas
    FROM visitas
),
frecuencia AS (
    SELECT cliente_id, AVG(dias_entre_visitas) AS dias_promedio_entre_visitas,
           COUNT(dias_entre_visitas) AS intervalos_observados,
           MAX(fecha_visita) AS ultima_visita
    FROM intervalos
    GROUP BY cliente_id
)
SELECT
    c.cliente_id,
    c.nombre,
    c.telefono,
    f.ultima_visita,
    CAST(ROUND(f.dias_promedio_entre_visitas) AS INTEGER) AS dias_promedio_entre_visitas,
    date_diff('day', f.ultima_visita, h.fecha_hoy) AS dias_sin_volver,
    CAST(ROUND(f.dias_promedio_entre_visitas * 2) AS INTEGER) AS umbral_dias_sin_volver
FROM frecuencia f
JOIN clientes c ON c.cliente_id = f.cliente_id
CROSS JOIN hoy h
WHERE f.intervalos_observados >= 2
  AND date_diff('day', f.ultima_visita, h.fecha_hoy) > 2 * f.dias_promedio_entre_visitas
ORDER BY dias_sin_volver DESC
LIMIT 10;
