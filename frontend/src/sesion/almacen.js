// =====================================================================
// almacen.js · Dónde vive la sesión (los tokens de Cognito)
// ---------------------------------------------------------------------
// Se guarda en sessionStorage: dura mientras la pestaña esté abierta y
// se borra al cerrarla (más seguro que localStorage en un computador
// compartido, como el de una tienda).
// Lo usan api.js (para mandar el token) y SesionContexto (para el menú).
// =====================================================================

const CLAVE = "vendemas_sesion";
const CLAVE_DEMO = "vendemas_practica_demo";

export function leerSesion() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE)) ?? null;
  } catch {
    return null;
  }
}

export function guardarSesion(sesion) {
  sessionStorage.setItem(CLAVE, JSON.stringify(sesion));
}

export function borrarSesion() {
  sessionStorage.removeItem(CLAVE);
  sessionStorage.removeItem(CLAVE_DEMO);
}

export function leerPracticaDemo() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_DEMO)) ?? {};
  } catch {
    return {};
  }
}

export function guardarPracticaDemo(cambios) {
  sessionStorage.setItem(CLAVE_DEMO, JSON.stringify({ ...leerPracticaDemo(), ...cambios }));
}

// Lee los datos que trae el token (correo y grupos) sin verificarlo:
// la verificación de verdad la hace API Gateway en cada petición.
export function datosDelToken(idToken) {
  try {
    const parte = idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const texto = decodeURIComponent(
      atob(parte).split("").map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`).join(""),
    );
    const datos = JSON.parse(texto);
    const grupos = datos["cognito:groups"] ?? [];
    return {
      correo: datos.email ?? "",
      grupos,
      // plataforma = equipo VendeMás; si alguien tuviera varios grupos, gana el de más permisos
      // Sin grupo = cuenta recién creada que aún no tiene negocio: NO es empleado (rol null)
      rol: grupos.includes("plataforma") ? "plataforma" : grupos.includes("administradores") ? "administrador"
        : grupos.includes("colaboradores") ? "colaborador" : null,
      venceEn: (datos.exp ?? 0) * 1000, // milisegundos
    };
  } catch {
    return null;
  }
}
