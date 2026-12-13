-- Productos con mas demanda en un dia de la semana que en los demas,
-- y cuyo inventario no cubre ni un dia promedio de ese pico.
-- Ejemplo sembrado: la gaseosa los sabados.
WITH ventas_fecha AS (
    SELECT
        producto_id,
        CAST(fecha AS DATE) AS fecha,
        dia_semana,
        SUM(CAST(cantidad AS INTEGER)) AS unidades
    FROM ventas
    GROUP BY producto_id, CAST(fecha AS DATE), dia_semana
),
rango AS (
    -- Desde la primera venta hasta HOY ("hoy" lo agrega athena-negocio.mjs)
    SELECT MIN(v.fecha) AS desde, MAX(h.fecha_hoy) AS hasta
    FROM ventas_fecha v
    CROSS JOIN hoy h
),
calendario AS (
    SELECT dia
    FROM rango
    CROSS JOIN UNNEST(sequence(desde, hasta, INTERVAL '1' DAY)) AS t(dia)
),
dias_semana AS (
    SELECT DISTINCT dia_semana
    FROM ventas_fecha
),
catalogo AS (
    SELECT producto_id, nombre, CAST(precio AS BIGINT) AS precio,
           CAST(inventario_actual AS INTEGER) AS inventario_actual
    FROM productos
),
demanda_diaria AS (
    SELECT
        p.producto_id,
        p.nombre,
        p.precio,
        p.inventario_actual,
        c.dia,
        d.dia_semana,
        COALESCE(v.unidades, 0) AS unidades
    FROM catalogo p
    CROSS JOIN calendario c
    JOIN dias_semana d
      ON d.dia_semana = CASE day_of_week(c.dia)
          WHEN 1 THEN 'lunes'
          WHEN 2 THEN 'martes'
          WHEN 3 THEN 'miércoles'
          WHEN 4 THEN 'jueves'
          WHEN 5 THEN 'viernes'
          WHEN 6 THEN 'sábado'
          WHEN 7 THEN 'domingo'
      END
    LEFT JOIN ventas_fecha v
      ON v.producto_id = p.producto_id AND v.fecha = c.dia
),
promedios AS (
    SELECT
        producto_id,
        nombre,
        precio,
        inventario_actual,
        dia_semana,
        AVG(unidades) AS unidades_promedio_dia_pico
    FROM demanda_diaria
    GROUP BY producto_id, nombre, precio, inventario_actual, dia_semana
),
comparacion AS (
    SELECT
        pico.producto_id,
        pico.nombre,
        pico.precio,
        pico.inventario_actual,
        pico.dia_semana,
        pico.unidades_promedio_dia_pico,
        AVG(otros.unidades) AS unidades_promedio_otros_dias
    FROM promedios pico
    JOIN demanda_diaria otros
      ON otros.producto_id = pico.producto_id
     AND otros.dia_semana <> pico.dia_semana
    GROUP BY pico.producto_id, pico.nombre, pico.precio,
             pico.inventario_actual, pico.dia_semana,
             pico.unidades_promedio_dia_pico
)
SELECT
    producto_id,
    nombre,
    dia_semana AS dia_pico,
    ROUND(unidades_promedio_dia_pico, 1) AS unidades_promedio_dia_pico,
    ROUND(unidades_promedio_otros_dias, 1) AS unidades_promedio_otros_dias,
    ROUND(unidades_promedio_dia_pico / NULLIF(unidades_promedio_otros_dias, 0), 2)
        AS multiplicador_demanda,
    inventario_actual,
    GREATEST(0, CAST(CEIL(unidades_promedio_dia_pico - inventario_actual) AS INTEGER))
        AS unidades_faltantes_estimadas,
    GREATEST(0, CAST(CEIL(unidades_promedio_dia_pico - inventario_actual) AS BIGINT)) * precio
        AS plata_en_juego
FROM comparacion
WHERE unidades_promedio_dia_pico >= 1.5 * unidades_promedio_otros_dias
  AND inventario_actual < unidades_promedio_dia_pico
ORDER BY plata_en_juego DESC
LIMIT 3;
