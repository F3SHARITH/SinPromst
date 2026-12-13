# Informe · VendeMás con datos reales

Fecha: 13 de diciembre de 2026 · Rama `sharith` · Nada subido a GitHub (lo sube Sharith después de revisar).

## 1. Qué cambió (en una frase)

**Antes**, toda la app era una sola tienda inventada. **Ahora**, cada negocio entra **vacío**, carga **sus** datos
(Excel o Caja) y todo lo que ve se calcula **solo con sus datos**. Hay 3 roles y aceptación de términos (Ley 1581).
La tienda inventada sigue como negocio `demo`, marcada "Demo", para que el jurado pruebe sin registrarse.

## 2. Los 11 defectos encontrados y cómo quedaron

| # | Defecto | Arreglo | Comprobado con |
|---|---|---|---|
| D1 | Todos veían la misma tienda inventada | `TablaMiembros` (usuario → negocio) + tablas de Athena `*_n` separadas por negocio con proyección **inyectada** | `probar-real`: negocio nuevo con 0 acciones, 0 productos, sin clientes de la demo |
| D2 | "Pan y queso" escritos dentro del SQL | `04_venta_cruzada.sql` encuentra sola la pareja de productos | Demo: la acción sale con productos encontrados por la consulta |
| D3 | "Hoy" era la última fecha de los datos de prueba | `hoy` inyectado: fecha real para negocios reales, última venta solo en la demo | Reporte de 30 días con la venta de hoy ($21.200) |
| D4 | No había caja ni carga de productos y clientes | Pantalla **Caja** + **Cargar datos** (3 pestañas, plantillas Excel/CSV) + **Productos** | Venta en la Caja: inventario 20 → 18; 409 si no alcanza |
| D5 | El administrador veía las solicitudes de todos los negocios | Solicitudes solo para el rol `plataforma` | `probar`: administrador recibe 403 |
| D6 | Faltaba el rol que aprueba negocios | Rol **Equipo VendeMás** (`plataforma`) + pantalla **Negocios** | `probar-real`: aprobar crea negocio y dueño; no deja aprobar dos veces |
| D7 | El administrador no podía invitar colaboradores | **Equipo**: invitar (Cognito envía clave temporal) y retirar | Equipo muestra solo las personas de su negocio |
| D8 | El colaborador solo miraba | Colaborador **vende en la Caja**, marca acciones, usa el asistente; no ve costos ni reportes en plata | `probar`: Caja 201; precios, reportes y borrar → 403 |
| D9 | Sin términos ni política de datos | `/terminos`, `/privacidad`, casilla en la solicitud, modal al primer ingreso, **Borrar mis datos** | Versión y fecha guardadas; borrar deja el negocio vacío |
| D10 | Un negocio nuevo vería pantallas vacías o errores | Guía de primer uso (5 pasos) y estados vacíos honestos | Guía en el Inicio; Acciones y ADN explican qué falta |
| D11 | Datos de ejemplo mezclados con los reales | `NEGOCIO_EJEMPLO` y el respaldo del ADN solo para la demo; el asistente pasa a persona si el negocio no configuró sus datos | `probar-real`: asistente → paso_a_persona |

Extra encontrados durante el trabajo: el primer ingreso con clave temporal no estaba soportado (ahora hay pantalla
"Crea tu contraseña"); el despliegue fallaba por el orden de las rutas en API Gateway (corregido: el stage espera las
rutas, importante también para el primer despliegue en Amplify Hosting); `limpiar-demo` borraba marcas de todos los
negocios (ahora solo las de la demo); en el celular el botón de cobrar quedaba muy abajo (barra fija con el total).

## 3. Roles

| | Equipo VendeMás | Administrador | Colaborador |
|---|:-:|:-:|:-:|
| Aprobar negocios nuevos | ✅ | — | — |
| Inicio con ventas en plata | — | ✅ | — (atajo a la Caja) |
| Caja (registrar ventas) | — | ✅ | ✅ |
| Acciones (ver y marcar) | — | ✅ | ✅ |
| Asistente y Clientes | — | ✅ | ✅ |
| ADN, Productos (con costo), Cargar datos | — | ✅ | — |
| Mi negocio, Equipo, Borrar mis datos | — | ✅ | — |
| Ver datos de ventas de los negocios | ❌ nunca | solo el suyo | solo el suyo |

## 4. Pruebas (salida real)

| Prueba | Resultado |
|---|---|
| `npm run unitarias` (filtro por negocio y CSV) | **7 de 7** |
| `npm run probar` (API con la demo) | **74 de 74** |
| `npm run probar-real` (negocio real de punta a punta + plataforma) | **31 de 31** |
| Compilación del frontend (`vite build`) | Sin errores |
| Navegador: colaborador (términos, Caja, recibo, celular 375 px sin desbordes), administrador (Inicio, Cargar datos, Productos) | Bien |

`probar-real` crea un negocio temporal con usuarios de prueba, lo prueba todo y **lo borra al final** (se verificó: 0 negocios y 0 miembros sobrantes).

## 5. ¿Cumplimos las reglas del hackathon? (evaluación)

Fuente: reglamento oficial (actualizado el 9 de diciembre) y la clase 8, resumidos en la "Guía hackathon AWS".

| Regla | Estado | Comentario |
|---|---|---|
| Desarrollado **durante** el hackathon (11 al 14 dic) | ✅ | El repositorio y todos los commits son del 11 de diciembre en adelante |
| **Usar servicios de AWS** | ✅ | 13 servicios: Amplify, Cognito, API Gateway, Lambda (13), S3, Athena, Glue, DynamoDB (7 tablas), Bedrock, EventBridge, CloudWatch, SNS, SSM |
| Proyecto original, sin contenido ofensivo ni derechos de autor ajenos | ✅ | Diseño y código propios; íconos Tabler (MIT) y fuentes libres |
| **IA permitida** | ✅ | Se usa Bedrock (dentro de AWS); la IA no escribe SQL ni inventa precios |
| Sin información sensible en código ni video | ✅ | Sin llaves ni contraseñas en el repositorio; correos personales solo por argumento o variable de entorno |
| Repositorio **público** con README | ⏳ | Falta el push y unir a `main` (lo hace Sharith) |
| **Demo en línea** que funcione | ⏳ **crítico** | Falta Amplify Hosting (`docs/amplify-hosting.md`). Sin URL pública se pierde en "funcional" |
| Video de **máximo 5 min** (si no, descalifican) | ⏳ | Guion nuevo de 4:35 en `docs/guion-video.md` |
| Un solo video y una sola entrega por equipo | ⏳ | Entregar antes de las 10 p. m. hora Colombia del lunes |

**Nada de lo que hacemos está prohibido.** Puntos a cuidar:
- **Datos de prueba**: están permitidos y la demo los marca como "Demo". Con el negocio real vacío se demuestra que sirve con datos reales.
- **Bedrock por `bedrock-mantle`** (gpt-oss-120b y gemma): es Bedrock de AWS, cuenta como uso de AWS. Claude y Nova no se usan porque la cuenta tiene cuota 0.
- **WhatsApp de Meta**: es un servicio externo; está "listo pero sin probar con cuenta real". Decirlo así en el video.
- **SheetJS desde su CDN** y **Google Fonts**: librerías de terceros permitidas.
- **Servicios bloqueados en la cuenta** (QuickSight, Transcribe, Textract, Comprehend, Translate): no se usan, así que no afectan.

**¿Falta alguna herramienta de AWS?** Para el 35 % de "uso de AWS" ya hay más servicios que la mayoría de proyectos,
y cada uno con un propósito. Lo que más suma ahora no es agregar servicios, sino **publicar la demo** (Amplify Hosting) y
**mostrar AWS en el video** (Athena con tablas por negocio, CloudWatch con las alarmas, EventBridge, Cognito con los 3 grupos).
Si sobra tiempo, dos agregados pequeños y de bajo riesgo: activar **CloudTrail** (registro de quién hizo qué, visto en la clase 2)
y mostrar el **presupuesto de AWS Budgets** que ya existe (USD 5 con alertas). No recomiendo meter servicios nuevos el último día.

## 6. Lo que no se alcanzó o no se probó

- La aceptación de términos se exige en la interfaz; la API todavía no bloquea a quien no los aceptó.
- Las acciones de un negocio real necesitan unas 2 semanas de ventas para aparecer (por diseño: no se inventan).
- El inventario vive en un CSV por negocio (lectura y escritura en cada venta). Para un hackathon es suficiente; con muchas cajas a la vez iría a DynamoDB.
- Varias sedes: se guarda el número de sedes, pero los reportes suman todas.
- El ADN de un negocio real necesita chats (llegan cuando se conecte WhatsApp Business).
- El correo de la clave temporal es el de Cognito por defecto (sale de `no-reply@verificationemail.com`; puede llegar a Spam).

## 7. Lo que le queda a Sharith

1. Revisar el commit local y hacer `git push origin sharith` → PR → unir a `main`.
2. Publicar con **Amplify Hosting** (`docs/amplify-hosting.md`): borrar la sandbox antes, regla de rutas, `npm run usuarios-demo`, `npm run migrar-demo` y crear el negocio real en ese ambiente (`npm run negocio-prueba ... --entorno main`).
3. Cambiar CORS a la URL pública.
4. Entrar con los usuarios `+admin`, `+colab` y `+vendemas` (clave temporal del correo → crear contraseña → aceptar términos).
5. Grabar el video con el guion nuevo y entregar.
