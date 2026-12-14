# Prompt · Módulos por rol: Admin con control total, Dueño con su negocio y Empleado con lo justo

## Rol
Actúa como desarrolladora full-stack de VendeMás y como jurado. Cada rol debe ver **solo sus módulos**:
lo del Admin solo en el Admin, lo del negocio solo en el negocio, y el Empleado lo estrictamente necesario.

## 1. Admin VendeMás: control de la plataforma (sin datos privados de las empresas)
| Módulo | Para qué |
|---|---|
| **Panel de control** | Lo que hay por atender, salud (alarmas de CloudWatch) y gasto de AWS |
| **Empresas clientes** | Las empresas que usan VendeMás (suspender/reactivar) y la pestaña **Por aprobar**: las que no cumplieron los requisitos, para decidir a mano si entran |
| **Uso de la plataforma** | Por empresa, **solo conteos**: Caja (turnos y ventas de 7 días, cuántas personas la usan, si está abierta), Acciones hechas (48 h), Asistente (Telegram conectado, preguntas respondidas solo, pedidos) y ADN (última vez calculado). Nunca montos, clientes ni productos |
| **PQR de clientes** | Recibir y responder las PQR de las empresas y visitantes |

Nada de Productos, Cargar datos, Conectar mi caja, Mi negocio, Equipo, Acciones, Clientes ni ADN del negocio.

## 2. Dueño del negocio
Todos los módulos de su negocio (Inicio, Caja, Acciones, Asistente, Clientes, ADN, Productos, Cargar datos,
Conectar mi caja, Mi negocio, Equipo y Ayuda y PQR), con la ayuda de cada pantalla.

## 3. Empleado: estrictamente lo necesario
**Caja, Inventario, Pedidos (los que llegan por Telegram) y Ayuda.** Al entrar va directo a la Caja.

## 4. Agentes
Verificar el asistente (Bedrock) y el análisis de chats con pruebas reales, y escribir el paso a paso para
probar el bot de Telegram (`docs/guia-telegram.md`).

## Reglas
- La seguridad vive en la API: la ruta nueva del Admin responde 403 a los demás roles.
- El Admin del jurado sigue viendo datos de ejemplo y no puede cambiar datos reales.
- Código claro, en español, con los pasos comentados.

## Aceptación
- [ ] Cada rol ve solo sus módulos (menú y rutas) en computador y celular.
- [ ] `GET /plataforma/uso` devuelve solo conteos; empleado y dueño reciben 403.
- [ ] Pruebas en verde y guía de Telegram escrita.
