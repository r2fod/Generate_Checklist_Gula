// ─── PUERTA DE SESIÓN ──────────────────────────────────────────────────────────
// La usan las dos apps que piden cuenta de equipo: la CHECKLIST y el CALENDARIO. El
// formulario no pasa por aquí — entra por código (?enviar=), sin cuenta, porque lo
// rellena gente de fuera del equipo.
//
// Vive aparte de Acceso.jsx a propósito: aquí NO se importa App. Si la importara, el
// calendario se llevaría las 6.600 líneas de la checklist en su bundle solo por
// reutilizar el login. Un valor por defecto que apunte a App tampoco vale: es una
// referencia real y el empaquetador no puede quitarla.
// Decide si se muestra la app o la pantalla de login:
//   · Sin acceso configurado (firebaseConfig = null) → la app funciona como siempre.
//   · Link de un evento (?evento=id o ?c=...) → acceso directo a ese evento SIN login
//     (es el link que se manda al móvil del personal).
//   · Resto de casos → hay que iniciar sesión con el correo/contraseña del equipo.
import { useState, useEffect, Suspense } from "react";
import { accesoActivo, iniciarSesion, cerrarSesion, observarSesion } from "./auth.js";
import { getDb } from "./firestore.js";
import logoGula from "./assets/gula-logo.webp";

function esLinkDeEvento() {
  const p = new URLSearchParams(window.location.search);
  return !!(p.get("evento") || p.get("c"));
}

// El formulario de oficina YA NO SE MONTA AQUÍ: vive en su propia dirección
// (./formulario/) para que se instale como una app aparte. El enlace ?enviar=<código>
// que llega a esta dirección se desvía allí antes de montar React (ver src/main.jsx),
// así que esta puerta solo tiene que decidir entre la checklist y el login.

// Traduce los códigos de error de Firebase a un mensaje claro en español
function mensajeError(codigo) {
  switch (codigo) {
    case "auth/invalid-email":
      return "El correo no tiene un formato válido.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";
    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa tu internet e inténtalo de nuevo.";
    default:
      return "No se pudo iniciar sesión. Inténtalo de nuevo.";
  }
}

function PantallaLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const entrar = async (e) => {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      await iniciarSesion(email.trim(), password);
      // El cambio de sesión lo detecta observarSesion (abajo) y monta la app sola:
      // no hace falta hacer nada más aquí.
    } catch (err) {
      setError(mensajeError(err && err.code));
      setCargando(false);
    }
  };

  return (
    <div className="login-pantalla">
      <div className="login-fondo" aria-hidden="true">
        <span className="login-blob login-blob-1" />
        <span className="login-blob login-blob-2" />
      </div>

      <form className="login-tarjeta" onSubmit={entrar}>
        <div className="login-logo-wrap">
          <img src={logoGula} alt="Gula" className="login-logo" />
        </div>
        <p className="login-sub">Generador de checklist · Acceso del equipo</p>

        <label className="login-campo">
          <span>Correo</span>
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="equipo@gula.com"
            required
          />
        </label>

        <label className="login-campo">
          <span>Contraseña</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </label>

        {error && <div className="login-error">{error}</div>}

        <button className="login-boton" type="submit" disabled={cargando}>
          {cargando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}

// sinLogin lo usa el calendario para sus dos enlaces compartidos (?cal= y ?ver=): esos
// no llevan a un evento suelto sino a la agenda, y quien los recibe no tiene cuenta. Va
// como prop y no metido en esLinkDeEvento a propósito — así la checklist no se abre sin
// login por parámetros que ella no entiende.
export default function PuertaSesion({ Contenido, sinLogin = false }) {
  // omitirLogin se fija una sola vez al arrancar: si es un link de evento o no hay
  // acceso configurado, nunca se pide login.
  const [omitirLogin] = useState(() => !accesoActivo() || sinLogin || esLinkDeEvento());
  const [sesion, setSesion] = useState({ cargando: !omitirLogin, usuario: null });

  // El módulo de Firestore (555 kB) se pide EN PARALELO con Auth y con el trozo de App.
  // Antes solo se pedía cuando App ya estaba montada: tres descargas en fila. Solo trae el
  // código, no abre ninguna conexión; si falla, queda como estaba: quien lo use después recibe el mismo error de siempre.
  useEffect(() => {
    if (!accesoActivo()) return;
    try { getDb()?.catch(() => {}); } catch (e) { /* precargar es un extra */ }
  }, []);

  useEffect(() => {
    if (omitirLogin) return;
    const unsub = observarSesion((usuario) => setSesion({ cargando: false, usuario }));
    return unsub;
  }, [omitirLogin]);

  // El mismo "Cargando…" que ya se usa mientras se resuelve la sesión: si Contenido es
  // perezoso (ver Acceso.jsx), es lo que se ve el instante en que se pide su trozo.
  // Con un Contenido normal (el calendario, hoy) Suspense no hace nada — no hay
  // fallback que mostrar porque no hay nada que esperar.
  const respaldo = (
    <div className="login-pantalla">
      <div className="login-cargando">Cargando…</div>
    </div>
  );

  if (omitirLogin) return <Suspense fallback={respaldo}><Contenido /></Suspense>;

  if (sesion.cargando) return respaldo;

  if (!sesion.usuario) return <PantallaLogin />;

  return <Suspense fallback={respaldo}><Contenido onCerrarSesion={cerrarSesion} /></Suspense>;
}
