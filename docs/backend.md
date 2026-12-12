+# Backend de VendeMás

VendeMás ayuda a una tienda de barrio a responder la pregunta: **¿qué puedo hacer hoy para vender más?** El backend revisa las ventas, encuentra oportunidades y prepara tarjetas con acciones y mensajes que la tienda puede copiar a WhatsApp.

## Las cinco consultas de ventas

Las consultas leen las tablas de prueba registradas en Athena, en la base de datos `vendemas`. Cada consulta busca una oportunidad distinta:

1. **Producto por agotarse:** detecta productos cuya demanda aumenta en ciertos días y cuyo inventario podría no alcanzar.
2. **Producto quieto:** encuentra productos que llevan al menos tres semanas sin venderse y calcula el costo de las unidades que siguen en inventario.
3. **Cliente que podría dejar de venir:** busca clientes que solían volver con frecuencia, pero llevan más del doble de su intervalo habitual sin comprar.
4. **Venta cruzada:** identifica clientes que compran pan, pero no queso campesino, para sugerir ofrecerles ese producto.
5. **Mejores clientes y producto nuevo:** encuentra a los clientes que más gastan y todavía no han comprado el producto nuevo.

Los datos de demostración terminan en una fecha fija. Por eso el backend toma como “hoy” la última fecha presente en las ventas, en vez de usar la fecha real del computador.

## Las funciones Lambda

### `acciones-de-hoy` (H2 y H3)

Esta función ejecuta las cinco consultas, convierte los resultados en tarjetas para la aplicación y calcula el dinero asociado a cada oportunidad cuando los datos lo permiten. La respuesta sigue el contrato de `GET /acciones`.

Bedrock redacta el título, la explicación y un mensaje amable para WhatsApp a partir del hallazgo. El modelo principal es `openai.gpt-oss-120b`, porque es el modelo probado y disponible para esta cuenta. Claude y Nova tienen cuota cero en la cuenta y no pueden atender estas solicitudes. Si el modelo principal falla, se intenta `google.gemma-3-27b-it`; si la respuesta no tiene el formato esperado, se usa un texto de respaldo.

### `analizar-chat` (H4)

Esta función recibe el texto de una conversación de WhatsApp y pide a Bedrock que explique si se concretó la venta, cuál fue el motivo, qué objeción apareció y qué respuesta podría enviar la tienda. También ofrece un consejo breve.

Rechaza chats vacíos o de más de 5.000 caracteres antes de llamar a Bedrock. Si la IA no entrega una respuesta válida, la función devuelve un análisis de respaldo para conservar el formato esperado.

## Por qué la IA no escribe SQL

Las cinco consultas son archivos SQL fijos, revisados y controlados por el equipo. La aplicación ejecuta esas consultas conocidas para encontrar patrones concretos en las ventas. La IA solo ayuda a explicar los hallazgos y redactar mensajes; no crea ni cambia consultas. Así se limita lo que el modelo puede pedirle a la base de datos y se reduce el riesgo de consultar información de forma inesperada.

## Registros de actividad

Las funciones escriben eventos JSON de inicio, resultado y error, con datos como el tipo de evento, la cantidad de resultados y el tiempo transcurrido. No deben incluir nombres, contraseñas, credenciales ni el texto completo de los chats.

Al ejecutar las funciones localmente, esos eventos aparecen en la terminal. En AWS Lambda se envían a CloudWatch Logs si el rol de ejecución tiene permiso para escribir logs. Ver los eventos en la terminal no confirma que el despliegue ni la revisión en CloudWatch se hayan realizado.

## Resumen

| Pieza | Para qué sirve |
| --- | --- |
| Consultas SQL en `backend/sql/` | Encuentran las cinco oportunidades en las ventas. |
| Lambda `acciones-de-hoy` | Ejecuta las consultas y arma las tarjetas de la aplicación. |
| Bedrock | Redacta explicaciones y mensajes usando los hallazgos recibidos. |
| Lambda `analizar-chat` | Analiza una conversación y propone cómo responder. |
| CloudWatch Logs | Permite consultar los eventos que producen las Lambdas desplegadas. |
