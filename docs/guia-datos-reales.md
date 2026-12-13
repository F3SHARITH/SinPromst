# Guía · Usar VendeMás con datos reales

Esta guía es para probar VendeMás como lo usaría un negocio de verdad: **empieza vacío** y todo lo que ve
sale de **sus propios datos**. La tienda de demo ("Tienda Doña Carmen (demo)") sigue existiendo, aparte y marcada "Demo".

## 1. Los 3 roles

| Rol | Quién es | Qué puede hacer | Qué NO puede hacer |
|---|---|---|---|
| **Equipo VendeMás** (`plataforma`) | Nosotras/os, el equipo SinPromst | Ver las solicitudes de "Solicitar acceso" y **aprobar** o rechazar negocios | Ver las ventas, productos o clientes de cualquier negocio |
| **Administrador** | El dueño del negocio | Todo lo de **su** negocio: Inicio, Caja, Acciones, Asistente, Clientes, ADN, **Productos**, **Cargar datos**, **Mi negocio**, **Equipo** (invitar y retirar colaboradores), **Borrar mis datos** | Ver datos de otros negocios |
| **Colaborador** | El empleado | **Vender en la Caja**, ver y marcar las Acciones, usar el Asistente, ver Clientes | Ver el costo de los productos y el reporte de ventas en plata, cargar archivos, cambiar precios, cambiar el negocio o el equipo |

Todos inician sesión con correo y contraseña (Amazon Cognito). El negocio de cada persona lo decide el servidor,
no el navegador: así nadie puede ver los datos de otro negocio cambiando algo en la página.

## 2. Cómo entra un negocio nuevo

1. El dueño llena **Solicitar acceso** en el inicio público y acepta los términos.
2. El **equipo VendeMás** entra, abre **Negocios** y toca **Aprobar**.
3. Al dueño le llega un correo de AWS con una **clave temporal**.
4. Entra en `/entrar` con su correo y esa clave → la app le pide **crear su contraseña**.
5. Acepta los **términos y la política de datos** (una sola vez; queda guardada la versión y la fecha).
6. En el **Inicio** ve la guía de primeros pasos (0 de 5).

> Para probar rápido sin esperar solicitudes, el script `npm run negocio-prueba` crea un negocio vacío con sus usuarios (ver punto 6).

## 3. Primeros pasos con datos reales (en este orden)

| Paso | Dónde | Qué hacer |
|---|---|---|
| 1 | **Mi negocio** | Nombre, horario, domicilio y formas de pago. Sin esto, el asistente no responde solo: pasa todo a una persona. |
| 2 | **Cargar datos → Productos** | Sube `docs/ejemplos-reales/1-productos.csv` (o la plantilla de Excel de la pantalla) con tus productos reales. |
| 3 | **Cargar datos → Clientes** | Sube `docs/ejemplos-reales/2-clientes.csv` con tus clientes. El celular es opcional y solo con autorización del cliente. |
| 4 | **Caja** | Registra las ventas del día: toca productos, elige el cliente y el canal, y "Registrar venta". El inventario baja solo. |
| 5 | **Cargar datos → Ventas** | Si tienes ventas pasadas (de tu caja o un cuaderno), súbelas con `docs/ejemplos-reales/3-ventas.csv`. |
| 6 | **Equipo** | Invita a tu colaborador con su correo: le llega su clave temporal. |

**¿Cuándo salen las acciones?** Las 5 acciones salen de patrones en las ventas (productos que se agotan, clientes que
dejan de venir, productos quietos, venta cruzada, mejores clientes). Con unas **2 semanas de ventas** empiezan a aparecer.
Antes de eso, la pantalla lo dice con honestidad: no se inventa nada.

## 4. Las columnas de cada archivo

**Productos** (`1-productos.csv`): `producto_id, nombre, categoria, costo, precio, inventario_actual`
- `producto_id`: tu código (letras, números, `-` o `_`), por ejemplo `P001` o el código de barras.
- `costo` y `precio`: en pesos, sin puntos (`2800`, no `2.800`). El costo no puede ser mayor que el precio.
- Si un código ya existe, se **actualiza** (sirve para cambiar precios o existencias en bloque).

**Clientes** (`2-clientes.csv`): `cliente_id, nombre, barrio, fecha_registro, telefono`
- `telefono`: celular de 10 dígitos que empiece por 3, o vacío. Con celular, el botón "Escribir" de Clientes abre el chat directo.

**Ventas** (`3-ventas.csv`): `venta_id, fecha, dia_semana, cliente_id, producto_id, cantidad, precio_unitario, total, canal`
- Una fila por producto vendido. `fecha` en formato `AAAA-MM-DD` (las fechas de Excel también sirven).
- `dia_semana` y `total` pueden ir vacíos: se calculan solos.
- `cliente_id` vacío = cliente ocasional. `canal`: `local`, `whatsapp` o `domicilio`.
- Cada venta debe ser de un producto que ya cargaste. Las ventas se **suman** a las que ya tienes.

Si una fila tiene un error, la pantalla dice **en qué fila y qué corregir**, y solo se guardan las filas buenas.

## 5. Guion de prueba (10 minutos, para grabar o mostrar al jurado)

1. Entra como **administrador del negocio real** (correo `+admin`). Acepta los términos. Ves el Inicio con la guía en **0 de 5**.
2. **Mi negocio**: llena los datos y guarda → la guía pasa a 1 de 5.
3. **Cargar datos → Productos**: sube `1-productos.csv` → "Revisar" → "Guardar 10 productos válidos".
4. **Cargar datos → Clientes**: sube `2-clientes.csv` → guardar.
5. **Productos**: verás los 10, con "Jabón de loza" resaltado (quedan 4).
6. Sal y entra como **colaborador** (correo `+colab`). Fíjate que el menú es más corto y no ve costos.
7. **Caja**: vende 2 arroces y 1 leche al "Cliente 1", canal "En el local" → sale el recibo con el total.
8. Vuelve como administrador: en **Productos** el arroz bajó de 40 a 38.
9. **Asistente → Simulador**: pregunta "¿Hacen domicilio?" → responde con lo que escribiste en Mi negocio.
10. **Cargar datos → Ventas**: sube `3-ventas.csv`. En el **Inicio**, la gráfica de 30 días muestra tus ventas reales.

## 6. Crear el negocio de prueba y sus usuarios (lo hace el equipo)

```powershell
npm run negocio-prueba -- --nombre "Mi Tienda Real" --admin tu+admin@gmail.com --colaborador tu+colab@gmail.com --plataforma tu+vendemas@gmail.com
```

- Gmail entrega `tu+admin@gmail.com` y `tu+colab@gmail.com` en **tu mismo buzón**: así manejas los tres usuarios sin crear correos nuevos.
- A cada correo le llega un mensaje de AWS con su **clave temporal**. La contraseña definitiva la creas tú al primer ingreso.
- Los correos **no se guardan en el repositorio**.

## 7. Pruebas automáticas

| Comando | Qué prueba |
|---|---|
| `npm run unitarias` | El filtro que separa los datos de cada negocio en Athena (sin AWS) |
| `npm run probar` | Toda la API con las cuentas de la demo (roles, Caja, términos, asistente…) |
| `npm run probar-real` | Un negocio REAL de punta a punta: entra vacío, no ve nada de la demo, carga datos, vende, revisa reportes y borra todo. Al final elimina el negocio y los usuarios de prueba |

## 8. Privacidad (Ley 1581 de 2012)

- `/terminos` y `/privacidad` son públicas y están enlazadas en el inicio, el login y el formulario.
- Nadie usa la app sin aceptarlas; se guarda la versión y la fecha.
- **Mi negocio → Borrar mis datos** borra todo lo del negocio (hay que escribir su nombre exacto para confirmar).
- El texto es de referencia para un proyecto académico: antes de un lanzamiento comercial debe revisarlo un abogado.
