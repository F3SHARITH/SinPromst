# Cómo funciona el backend de VendeMás

El backend revisa las ventas para encontrar oportunidades concretas para la tienda. Después organiza esos hallazgos para que la app los muestre como tarjetas.

## Las cinco consultas de ventas

Las consultas leen las tablas de Athena. Cada una busca un patrón distinto:

1. **Producto por agotarse:** encuentra productos que venden mucho más en un día de la semana y cuyo inventario puede no alcanzar.
2. **Producto quieto:** encuentra productos con inventario que llevan al menos tres semanas sin venderse y calcula cuánto dinero está detenido allí.
3. **Cliente que podría haberse perdido:** busca clientes frecuentes que llevan más del doble de su intervalo habitual sin volver.
4. **Venta cruzada:** encuentra clientes que compran pan, pero todavía no queso campesino.
5. **Mejores clientes:** identifica a quienes más gastan y aún no han comprado un producto nuevo.

Las consultas son fijas y revisadas por el equipo. La IA no crea ni cambia SQL; así la aplicación solo consulta los datos que el backend definió.

Para las fechas, el backend usa la última fecha disponible en las ventas de prueba como “hoy”. Así los cálculos no dependen del día en que alguien ejecute la aplicación.

## Las funciones

### `acciones-de-hoy`

Ejecuta las cinco consultas, reúne sus resultados y los convierte en tarjetas para la pantalla principal. Cada tarjeta incluye el hallazgo, la estimación de dinero disponible cuando la consulta la proporciona, una prioridad y un mensaje que se puede copiar a WhatsApp.

Amazon Bedrock redacta los títulos, los detalles y los mensajes en español cercano. El modelo principal es `openai.gpt-oss-120b`; la guía del proyecto indica que Claude y Nova no tienen cuota disponible en esta cuenta. Si el modelo principal falla, el backend intenta `google.gemma-3-27b-it`. Si Bedrock no devuelve JSON válido, se usa un texto de respaldo para que la respuesta de la API siga funcionando.

### `analizar-chat`

Recibe un chat pegado por la tienda y pide a Bedrock que indique si se concretó la venta, cuál fue el motivo y qué respuesta podría enviar la tienda. También recomienda un consejo breve.

El texto debe tener entre 1 y 5.000 caracteres. La función rechaza entradas vacías o demasiado largas antes de llamar a Bedrock.

## Registros de actividad

Las funciones escriben una línea JSON al iniciar y al terminar cada petición, con el resultado y el tiempo transcurrido. Si ocurre un error, registran un evento de error. No guardan el contenido completo de los chats ni credenciales.
