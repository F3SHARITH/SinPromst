// =====================================================================
// cognito.js · Iniciar sesión con Amazon Cognito
// ---------------------------------------------------------------------
// Hablamos directo con la API de Cognito con fetch (sin la librería
// aws-amplify), así la app pesa menos y el código se entiende mejor.
//   - entrarConClave: el formulario de login (correo + contraseña)
//   - entrarComoDemo:  los botones "Probar como…" (los atiende nuestra Lambda)
//   - renovar:         pide un token nuevo cuando el actual vence (cada hora)
//   - registrarCuenta / confirmarCuenta / reenviarCodigo: un negocio crea su cuenta solo
//     (correo + contraseña); Cognito manda un código al correo y con él la cuenta queda lista
//   - renovarSesion: pide un token nuevo YA (por ejemplo, justo después de crear el negocio,
//     para que el token traiga el rol de dueño)
//   - pedirCodigoClave / cambiarClaveConCodigo: "¿Olvidaste tu contraseña?"
//     (Cognito manda un código al correo y con él se crea una clave nueva)
// =====================================================================

import { borrarSesion, datosDelToken, guardarSesion, leerSesion } from './almacen'

const REGION = import.meta.env.VITE_COGNITO_REGION || 'us-east-2'
const CLIENTE = import.meta.env.VITE_COGNITO_CLIENT_ID
const API = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
const URL_COGNITO = `https://cognito-idp.${REGION}.amazonaws.com/`

// Llama a una operación de Cognito (así funciona su API pública).
// "mensajes" permite cambiar el texto de un error según la pantalla
// (por ejemplo, un código vencido no significa lo mismo en el login que al recuperar la clave).
async function llamarCognito(operacion, cuerpo, mensajes = {}) {
  const respuesta = await fetch(URL_COGNITO, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${operacion}`,
    },
    body: JSON.stringify(cuerpo),
  })
  const datos = await respuesta.json()
  if (!respuesta.ok) {
    for (const [tipo, texto] of Object.entries(mensajes)) {
      if (datos.__type?.includes(tipo)) throw new Error(texto)
    }
    if (datos.__type?.includes('LimitExceededException') || datos.__type?.includes('TooManyRequestsException')) {
      throw new Error('Hiciste muchos intentos seguidos. Espera unos minutos y vuelve a probar.')
    }
    // Mensajes claros en español para los errores más comunes
    if (datos.__type?.includes('NotAuthorizedException')) throw new Error('Correo o contraseña incorrectos.')
    if (datos.__type?.includes('UserNotFoundException')) throw new Error('Correo o contraseña incorrectos.')
    if (datos.__type?.includes('InvalidPasswordException')) {
      throw new Error('La contraseña debe tener mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.')
    }
    if (datos.__type?.includes('CodeMismatchException') || datos.__type?.includes('ExpiredCodeException')) {
      throw new Error('El paso de seguridad venció. Vuelve a entrar con tu clave temporal.')
    }
    throw new Error('No pudimos iniciar sesión. Intenta de nuevo.')
  }
  return datos
}

// Guarda los tokens y devuelve los datos del usuario
function abrirSesion({ id_token, refresh_token }) {
  const usuario = datosDelToken(id_token)
  if (!usuario) throw new Error('La sesión no es válida.')
  guardarSesion({ idToken: id_token, refreshToken: refresh_token, ...usuario })
  return usuario
}

export async function entrarConClave(correo, clave) {
  if (!CLIENTE) throw new Error('Falta configurar VITE_COGNITO_CLIENT_ID.')
  const datos = await llamarCognito('InitiateAuth', {
    AuthFlow: 'USER_PASSWORD_AUTH',
    ClientId: CLIENTE,
    AuthParameters: { USERNAME: correo.trim(), PASSWORD: clave },
  })
  // Primer ingreso con la clave temporal: Cognito pide crear una contraseña propia
  if (datos.ChallengeName === 'NEW_PASSWORD_REQUIRED') {
    return { reto: 'NUEVA_CLAVE', correo: correo.trim(), session: datos.Session }
  }
  const tokens = datos.AuthenticationResult
  if (!tokens) throw new Error('Tu cuenta necesita un paso extra. Pídele ayuda al administrador.')
  return abrirSesion({ id_token: tokens.IdToken, refresh_token: tokens.RefreshToken })
}

// Segundo paso del primer ingreso: la persona escribe SU contraseña (la temporal deja de servir)
export async function crearClaveNueva(correo, session, nuevaClave) {
  const datos = await llamarCognito('RespondToAuthChallenge', {
    ChallengeName: 'NEW_PASSWORD_REQUIRED',
    ClientId: CLIENTE,
    Session: session,
    ChallengeResponses: { USERNAME: correo, NEW_PASSWORD: nuevaClave },
  })
  const tokens = datos.AuthenticationResult
  if (!tokens) throw new Error('No pudimos guardar tu contraseña. Vuelve a entrar con la clave temporal.')
  return abrirSesion({ id_token: tokens.IdToken, refresh_token: tokens.RefreshToken })
}

// ¿Olvidaste tu contraseña? Paso 1: Cognito manda un código de 6 dígitos al correo.
// Si el correo no está registrado, Cognito responde igual (no revela quién tiene cuenta).
export async function pedirCodigoClave(correo) {
  if (!CLIENTE) throw new Error('Falta configurar VITE_COGNITO_CLIENT_ID.')
  await llamarCognito('ForgotPassword', { ClientId: CLIENTE, Username: correo.trim() }, {
    // Quien aún no ha entrado nunca tiene la clave temporal: esa es la que sirve
    NotAuthorizedException: 'Aún no has entrado por primera vez: usa la clave temporal que te llegó al correo.',
    InvalidParameterException: 'Esta cuenta no tiene un correo verificado. Pídele ayuda al administrador.',
  })
}

// ¿Olvidaste tu contraseña? Paso 2: con el código del correo se guarda la clave nueva
export async function cambiarClaveConCodigo(correo, codigo, nuevaClave) {
  await llamarCognito('ConfirmForgotPassword', {
    ClientId: CLIENTE,
    Username: correo.trim(),
    ConfirmationCode: codigo.trim(),
    Password: nuevaClave,
  }, {
    CodeMismatchException: 'El código no coincide. Revisa el último correo que te llegó.',
    ExpiredCodeException: 'El código venció. Pide uno nuevo.',
  })
}

// ---------- Registro propio de un negocio ----------
// 1. Crear la cuenta. Si el correo ya existe pero nunca se confirmó, se reenvía el código.
//    Devuelve "codigo" (hay que escribir el código) o lanza un error claro.
export async function registrarCuenta(correo, clave, nombre) {
  if (!CLIENTE) throw new Error('Falta configurar VITE_COGNITO_CLIENT_ID.')
  try {
    await llamarCognito('SignUp', {
      ClientId: CLIENTE,
      Username: correo.trim().toLowerCase(),
      Password: clave,
      UserAttributes: [{ Name: 'email', Value: correo.trim().toLowerCase() }, { Name: 'name', Value: nombre.trim() }],
    }, { UsernameExistsException: 'CORREO_EXISTE' })
    return 'codigo'
  } catch (error) {
    if (error.message !== 'CORREO_EXISTE') throw error
    // ¿Se registró antes y no terminó? Le mandamos otro código. Si ya está confirmada, debe entrar.
    try {
      await reenviarCodigo(correo)
      return 'codigo'
    } catch {
      throw new Error('Ya existe una cuenta con este correo. Entra con tu contraseña o usa "¿Olvidaste tu contraseña?".')
    }
  }
}

// 2. Confirmar con el código de 6 dígitos que llegó al correo
export async function confirmarCuenta(correo, codigo) {
  await llamarCognito('ConfirmSignUp', {
    ClientId: CLIENTE, Username: correo.trim().toLowerCase(), ConfirmationCode: codigo.trim(),
  }, {
    CodeMismatchException: 'El código no coincide. Revisa el último correo que te llegó.',
    ExpiredCodeException: 'El código venció. Pide uno nuevo.',
  })
}

// Pedir otro código (llega al mismo correo)
export async function reenviarCodigo(correo) {
  await llamarCognito('ResendConfirmationCode', { ClientId: CLIENTE, Username: correo.trim().toLowerCase() })
}

// Renueva el token AHORA (aunque no haya vencido): así trae el rol recién asignado
export async function renovarSesion() {
  const sesion = leerSesion()
  if (!sesion) throw new Error('No hay sesión.')
  const datos = await llamarCognito('InitiateAuth', {
    AuthFlow: 'REFRESH_TOKEN_AUTH', ClientId: CLIENTE, AuthParameters: { REFRESH_TOKEN: sesion.refreshToken },
  })
  return abrirSesion({ id_token: datos.AuthenticationResult.IdToken, refresh_token: sesion.refreshToken })
}

export async function entrarComoDemo(rol) {
  if (!API) throw new Error('Falta configurar VITE_API_URL.')
  const respuesta = await fetch(`${API}/demo/entrar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rol }),
  })
  const datos = await respuesta.json()
  if (!respuesta.ok) throw new Error(datos.error || 'No pudimos abrir la demo.')
  return abrirSesion(datos)
}

// Devuelve un token vigente: si al actual le queda menos de 1 minuto, lo renueva
export async function tokenVigente() {
  const sesion = leerSesion()
  if (!sesion) return ''
  if (sesion.venceEn - Date.now() > 60_000) return sesion.idToken

  try {
    const datos = await llamarCognito('InitiateAuth', {
      AuthFlow: 'REFRESH_TOKEN_AUTH',
      ClientId: CLIENTE,
      AuthParameters: { REFRESH_TOKEN: sesion.refreshToken },
    })
    const usuario = abrirSesion({
      id_token: datos.AuthenticationResult.IdToken,
      refresh_token: sesion.refreshToken, // Cognito no manda uno nuevo: se conserva el anterior
    })
    return usuario ? leerSesion().idToken : ''
  } catch {
    borrarSesion()
    return ''
  }
}

export function salir() {
  borrarSesion()
}
