// ─── ACCESO DEL EQUIPO (Firebase Authentication) ───────────────────────────────
// Login con correo y contraseña compartidos por el equipo. Protege la app interna
// (crear eventos y ver el archivo completo de eventos guardados). Los links de un
// evento concreto (?evento=id) NO pasan por aquí: dan acceso directo a ese evento
// para poder mandarlos al móvil del personal.
//
// El SDK de auth se carga con import() dinámico SOLO si hay configuración de Firebase.
import { firebaseConfig } from "./firebaseConfig.js";
import { getFirebaseApp } from "./firebase.js";

let authPromise = null;

function getAuth() {
  if (!firebaseConfig) return null;
  if (!authPromise) {
    authPromise = (async () => {
      const app = await getFirebaseApp();
      const sdk = await import("firebase/auth");
      return { auth: sdk.getAuth(app), sdk };
    })();
  }
  return authPromise;
}

// ¿Está configurado el acceso? (síncrono, para decidir si se muestra el login)
export const accesoActivo = () => !!firebaseConfig;

export async function iniciarSesion(email, password) {
  const conexion = await getAuth();
  if (!conexion) throw new Error("Acceso no configurado");
  await conexion.sdk.signInWithEmailAndPassword(conexion.auth, email, password);
}

export async function cerrarSesion() {
  const conexion = await getAuth();
  if (!conexion) return;
  await conexion.sdk.signOut(conexion.auth);
}

// Avisa (cb) con el usuario actual (o null si no hay sesión) al arrancar y en cada
// cambio de sesión. Devuelve una función para cancelar la suscripción.
export function observarSesion(cb) {
  // Solo en la compilación de prueba: una sesión de equipo falsa, sin pasar por Firebase
  if (import.meta.env?.MODE === "prueba" && typeof window !== "undefined" && window.__gulaSesionDePrueba) {
    cb(window.__gulaSesionDePrueba);
    return () => {};
  }
  let unsub = () => {};
  let cancelado = false;
  (async () => {
    const conexion = await getAuth();
    if (!conexion || cancelado) { cb(null); return; }
    unsub = conexion.sdk.onAuthStateChanged(conexion.auth, (usuario) => cb(usuario));
  })();
  return () => { cancelado = true; unsub(); };
}

// El token de la sesión, para que el proxy del asistente pueda comprobar que quien
// pregunta es del equipo. Se pide al SDK cada vez y no se guarda: el propio SDK lo
// refresca solo cuando caduca, y una copia nuestra sería una copia caducada.
export async function tokenDeSesion() {
  const conexion = await getAuth();
  if (!conexion) return "";
  const usuario = conexion.auth.currentUser;
  return usuario ? usuario.getIdToken() : "";
}
