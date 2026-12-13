# frontend/ · La app que ve el usuario (Kevin)

Aquí va la app **React** de VendeMás (tarea **K1**).

- Mientras el backend no esté listo, la app lee los JSON de ejemplo de [`../docs/ejemplos/`](../docs/ejemplos/).
- El formato de los datos está en [`../docs/contrato.md`](../docs/contrato.md): **no cambiarlo sin avisar al equipo**.
- La URL de la API real irá en una variable `VITE_API_URL` (archivo `.env.local`, que **no** se sube a GitHub).
  Si está vacía, la app usa los datos de ejemplo.

## Ejecutar en desarrollo

```powershell
cd frontend
npm install
npm run dev
```

Para conectar el backend, define `VITE_API_URL` en `.env.local`. Sin esa variable,
las pantallas usan los datos de ejemplo y las acciones se guardan solo en memoria.
