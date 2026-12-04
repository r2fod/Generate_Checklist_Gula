// ─── FORMULARIO DE OFICINA ─────────────────────────────────────────────────────
// Lo que ve quien manda los datos de un evento desde su móvil. Una pregunta por
// pantalla, botones grandes y "No lo sé" en casi todas: una respuesta en blanco es
// información buena (dice a quién hay que llamar), y una inventada es veneno.
//
// Esta pantalla NO entra en la app: se abre con ?enviar=<código> y desde aquí no hay
// forma de llegar a la checklist, ni a la configuración, ni a los eventos.
import { useState, useEffect, useMemo, useRef, useCallback, Fragment } from "react";
import { preguntasDe, opcionesDe, TIPOS_EVENTO, resumirRespuesta, respuestasQueFaltan, respuestasAlDia, respuestasAlElegir, fmtFechaCorta as fmtFecha } from "./preguntas.js";
import { leerProximos, suscribirProximos, enviarFormulario, corregirEnvio, noSePuedeCorregir, limpiarAvisos } from "./envios.js";
import logoGula from "../assets/gula-logo.webp";
import FondoIconos, { iconoDePregunta, iconoDeOpcion, gestoDeIcono } from "./FondoIconos.jsx";
import CampoArchivo from "./CampoArchivo.jsx";
import { leerMios, apuntarEnvio, olvidarEnvio, buscarEnvioPorNombre } from "./mios.js";
import { queAvisoToca, yaEsApp, estaSilenciado, silenciar } from "./instalar.js";
import { leerJSON, guardarJSON, borrar } from "../almacen.js";

const HORAS = [1, 2, 3, 4, 5, 6, 7, 8];

// Dónde NO tiene sentido el comentario libre: elegir el tipo de evento, escribir el
// nombre/sitio (ya son texto libre, un comentario ahí sería una tercera caja
// redundante) y la fecha/hora (un día es un día, no hay nada que aclarar). Se queda
// en el resto —cantidades, opciones, marcados— donde de verdad puede aportar una
// excepción o un porqué.
const SIN_COMENTARIO = new Set(["texto-largo", "textos", "cuando"]);

// La hora, con dos desplegables en vez del <input type="time">. El selector de reloj
// de Android es un diálogo del sistema: con la letra grande se recorta el botón de
// "Establecer" y no hay CSS que lo arregle, porque no es nuestro. Dos <select> los
// dibuja el sistema como una lista y nunca se salen.
const DOS = (n) => String(n).padStart(2, "0");
const HORAS_DIA = Array.from({ length: 24 }, (_, i) => DOS(i));
const MINUTOS = Array.from({ length: 12 }, (_, i) => DOS(i * 5));

function CampoHora({ etiqueta, valor, onCambio }) {
  const [h, m] = (valor || "").split(":");
  const poner = (hh, mm) => onCambio(hh && mm ? `${hh}:${mm}` : "");
  return (
    <label className="form-campo">
      <span>{etiqueta}</span>
      <div className="form-hora-campos">
        <select className="form-input" value={h || ""} onChange={e => poner(e.target.value, m || "00")}>
          <option value="">--</option>
          {HORAS_DIA.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
        <span className="form-hora-sep">:</span>
        <select className="form-input" value={m || ""} onChange={e => poner(h || "00", e.target.value)}>
          <option value="">--</option>
          {MINUTOS.map(x => <option key={x} value={x}>{x}</option>)}
        </select>
      </div>
    </label>
  );
}

// El logo, para que quien rellena esto sepa de quién es el formulario. Entra con un
// gesto corto la primera vez y luego se queda quieto: es una marca, no un anuncio.
function LogoGula({ grande = false, pequeno = false }) {
  return (
    <div className={`form-logo ${grande ? "es-grande" : ""} ${pequeno ? "es-pequeno" : ""}`}>
      {/* El logo es un PNG negro sobre transparente, así que para darle color no vale
          un filtro: se usa el propio dibujo como MÁSCARA y por debajo corre un degradado
          que se mueve. La máscara va en línea porque la ruta del archivo la resuelve el
          empaquetador al importarlo, y desde el CSS no se puede nombrar. */}
      <span
        className="form-logo-color"
        role="img"
        aria-label="Gula"
        style={{ WebkitMaskImage: `url(${logoGula})`, maskImage: `url(${logoGula})` }}
      />
    </div>
  );
}

// Una lista con scroll propio que dice por qué lado quedan cosas: pone hay-mas-arriba /
// hay-mas-abajo según dónde esté, y el CSS desvanece ese borde. Sin la pista, si el
// corte caía justo entre dos tarjetas, la lista parecía terminada y no lo estaba.
function ListaQueDesliza({ className, children }) {
  const ref = useRef(null);
  const [bordes, setBordes] = useState({ arriba: false, abajo: false });
  const mirar = useCallback(() => {
    const l = ref.current;
    if (!l) return;
    const arriba = l.scrollTop > 1, abajo = l.scrollTop + l.clientHeight < l.scrollHeight - 1;
    setBordes(b => (b.arriba === arriba && b.abajo === abajo ? b : { arriba, abajo }));
  }, []);
  // Tras cada pintada (han llegado eventos, se ha buscado) y cada vez que cambia de alto
  useEffect(() => { mirar(); });
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mirar);
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [mirar]);
  return (
    <div ref={ref} onScroll={mirar}
      className={`${className}${bordes.arriba ? " hay-mas-arriba" : ""}${bordes.abajo ? " hay-mas-abajo" : ""}`}>
      {children}
    </div>
  );
}

// La casita de "volver al inicio". Va dibujada aquí y no como texto porque en una
// pantalla de preguntas la palabra "Inicio" compite con el título y con "Siguiente";
// un icono se reconoce sin leerlo. El tejado y la puerta se mueven un poco al pasar
// por encima o al pulsar — lo justo para que se vea que es un botón, sin que dé saltos
// mientras alguien rellena el formulario.
function IconoInicio() {
  return (
    <svg className="icono-inicio" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
         fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path className="icono-inicio-tejado" d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path className="icono-inicio-puerta" d="M9.5 21v-5.5h5V21" />
    </svg>
  );
}

// El bloc con el visto de "ir al resumen": son quince pantallas y hasta ahora solo se
// llegaba al repaso contestando todas seguidas. Con esto se salta desde cualquier
// pregunta sin perder lo ya contestado (el repaso ya sabe pintar "sin contestar" lo
// que falte, igual que con "No lo sé").
function IconoResumen() {
  return (
    <svg className="icono-resumen" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
         fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 3.5h6a1 1 0 0 1 1 1V6H8V4.5a1 1 0 0 1 1-1Z" />
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path className="icono-resumen-visto" d="m8.5 13 2.3 2.3L15.5 11" />
    </svg>
  );
}

// Comentario libre por pregunta: colapsado si no hay nada escrito, para no llenar
// las quince pantallas de cajas de texto que casi nadie va a usar. Si ya había algo
// —se ha vuelto atrás, o se está corrigiendo un envío— sale abierto de una: si no,
// parecería que lo escrito se ha perdido. El padre lo remonta al cambiar de pregunta
// (misma key que el resto de ".form-campos"), así que "abierto" arranca de cero en
// cada una sin tener que reiniciarlo a mano.
function ComentarioPregunta({ valor, onChange }) {
  const [abierto, setAbierto] = useState(!!valor);
  if (!abierto) {
    return (
      <button type="button" className="form-comentario-abrir" onClick={() => setAbierto(true)}>
        + ¿Algo más que aclarar aquí?
      </button>
    );
  }
  return (
    <label className="form-comentario">
      ¿Algo más que aclarar aquí?
      <textarea
        className="form-input form-textarea form-comentario-textarea"
        rows={2}
        value={valor}
        onChange={e => onChange(e.target.value)}
        autoFocus
      />
    </label>
  );
}

// "hace 10 min", "ayer": para saber de un vistazo si eso que mandaste es de hoy
function fmtCuando(ms) {
  if (!ms) return "hace un rato";
  const min = Math.floor((Date.now() - ms) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

export default function Formulario({ codigo }) {
  const clave = `gula_formulario_${codigo}`;
  const [guardado] = useState(() => {
    return leerJSON(clave, {}) || {};
  });
  const [proximos, setProximos] = useState(null); // null = cargando
  // A quién avisar por WhatsApp al terminar de mandar (lo configura logística)
  const [avisos, setAvisos] = useState([]);
  // Los que se pintan en la confirmación. Se congelan al enviar porque justo después
  // se limpia el borrador, y si el botón dependiera del estado vivo cambiaría solo.
  const [avisosParaBoton, setAvisosParaBoton] = useState([]);
  const [codigoMalo, setCodigoMalo] = useState(false);
  const [eventoDestino, setEventoDestino] = useState(guardado.eventoDestino ?? null); // null = sin elegir
  // respuestasAlDia: un borrador de antes de la sección del cóctel, con el chupito y el
  // brindis en su pregunta de ahora (ver preguntas.js)
  const [respuestas, setRespuestas] = useState(() => respuestasAlDia(guardado.respuestas ?? {}));
  const [paso, setPaso] = useState(guardado.paso ?? -1);
  const [busca, setBusca] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");
  // Si al corregir resulta que logística ya lo había revisado, se dice: se ha
  // mandado como envío nuevo y hay dos, y eso hay que saberlo.
  const [yaRevisado, setYaRevisado] = useState(false);
  // Id del envío que se acaba de mandar. Mientras logística no lo revise se puede
  // corregir (cambian los pax, se cae la barra...) en vez de mandar otro y que les
  // lleguen dos versiones del mismo evento sin saber cuál vale.
  const [envioId, setEnvioId] = useState(guardado.envioId ?? "");
  // Lo que ya se ha mandado desde este móvil, para poder volver y cambiarlo
  const [mios, setMios] = useState(() => leerMios());
  // Lo mandado vive en su propia pantalla: en la primera estorbaba y encima
  // crecía con cada envío hasta empujar lo que de verdad hay que hacer.
  const [verMios, setVerMios] = useState(false);
  // Lo que falta por contestar en la pregunta actual, cuando intentan pasar de largo
  const [aviso, setAviso] = useState("");
  // Lo último que borró un "No lo sé", para poder deshacerlo sin volver a escribirlo.
  // Lleva en qué pantalla se ofrece (`en`): la de después, que es donde se queda.
  const [deshacer, setDeshacer] = useState(null);
  // Fotos o archivos que se están preparando todavía: mientras haya alguno no se manda
  const [archivosEnCurso, setArchivosEnCurso] = useState(0);
  // La barra de progreso no retrocede: al aparecer una pregunta condicional (las
  // carpas de un rodaje) la lista crece y, sin esto, la barra daba un salto atrás
  const [avance, setAvance] = useState(0);
  // Instalar el formulario en la pantalla de inicio: así no hay que buscar el enlace
  // en el WhatsApp cada vez. En Android y en el ordenador el navegador nos deja
  // pedirlo; en iPhone no hay forma de pedirlo desde la web y hay que explicarlo.
  const [avisoInstalar, setAvisoInstalar] = useState(null); // null | "puede" | "iphone" | "enSafari"
  const [pedirInstalar, setPedirInstalar] = useState(null); // el evento del navegador
  const [enlaceCopiado, setEnlaceCopiado] = useState(false);

  useEffect(() => {
    if (estaSilenciado(window.localStorage)) return;
    // Ya instalado y abierto como app: no se dice nada
    if (yaEsApp(window)) return;
    const alPoder = (e) => { e.preventDefault(); setPedirInstalar(e); setAvisoInstalar("puede"); };
    window.addEventListener("beforeinstallprompt", alPoder);
    setAvisoInstalar(queAvisoToca({
      ua: navigator.userAgent,
      puntosTactiles: navigator.maxTouchPoints || 0,
    }));
    return () => window.removeEventListener("beforeinstallprompt", alPoder);
  }, []);

  const noInstalar = () => {
    silenciar(window.localStorage);
    setAvisoInstalar(null);
  };
  // En el navegador de WhatsApp no hay "Añadir a pantalla de inicio" ni, muchas veces,
  // forma fácil de encontrar "Abrir en Safari". Copiar el enlace y pegarlo en Safari
  // siempre funciona, así que se da hecho. La copia va DENTRO del toque: detrás de un
  // await el navegador la rechaza por no venir de un gesto.
  const copiarParaSafari = () => {
    const url = window.location.href;
    try {
      navigator.clipboard.writeText(url).then(
        () => setEnlaceCopiado(true),
        () => setEnlaceCopiado(false),
      );
    } catch (e) {
      setEnlaceCopiado(false);
    }
  };
  const instalar = async () => {
    if (!pedirInstalar) return;
    pedirInstalar.prompt();
    try { await pedirInstalar.userChoice; } catch (e) { /* da igual lo que elijan */ }
    setPedirInstalar(null);
    setAvisoInstalar(null);
  };
  const bloqueInstalar = !avisoInstalar ? null : (
    <div className="form-instalar">
      <div className="form-instalar-texto">
        <strong>Ténlo a mano</strong>
        {avisoInstalar === "enSafari" && (
          <>
            {/* Este es el caso de siempre: el enlace llega por WhatsApp y se abre en SU
                navegador, donde "Añadir a pantalla de inicio" no existe. Decir "dale a
                Compartir" aquí es mandar a buscar una opción que no está. */}
            <span>Has abierto esto dentro de otra app, y desde aquí el iPhone no deja guardarlo. Ábrelo en Safari y ya podrás:</span>
            <ol className="form-instalar-pasos">
              <li>Copia el enlace con el botón de abajo.</li>
              <li>Pégalo en Safari.</li>
              <li>Dale a Compartir y luego a "Añadir a pantalla de inicio".</li>
            </ol>
          </>
        )}
        {avisoInstalar === "iphone" && (
          <>
            <span>En el iPhone se guarda a mano, en tres toques:</span>
            <ol className="form-instalar-pasos">
              {/* Vale tanto Safari como Chrome o Firefox del iPhone: los tres saben
                  hacerlo. Por eso no se nombra ninguno — decir "Safari" mandaba a
                  buscar en el sitio equivocado a quien usa Chrome. */}
              <li>Dale a Compartir (el cuadrado con la flecha hacia arriba).</li>
              <li>Baja y busca "Añadir a pantalla de inicio".</li>
              <li>Dale a Añadir: queda como una app más.</li>
            </ol>
          </>
        )}
        {avisoInstalar === "puede" && (
          <span>Instálalo y se queda como una app, sin buscar el enlace cada vez.</span>
        )}
      </div>
      <div className="form-instalar-acciones">
        {avisoInstalar === "puede" && <button className="form-btn-principal" onClick={instalar}>Instalar</button>}
        {avisoInstalar === "enSafari" && (
          <button className="form-btn-principal" onClick={copiarParaSafari}>
            {enlaceCopiado ? "✓ Copiado, ábrelo en Safari" : "Copiar enlace"}
          </button>
        )}
        <button className="form-btn-atras" onClick={noInstalar}>Ahora no</button>
      </div>
    </div>
  );

  useEffect(() => {
    leerProximos(codigo).then(r => {
      // Un código que no existe cierra el formulario: si no, cualquiera que probara un
      // ?enviar= inventado podría mandar cosas al buzón. Sin conexión no se cierra —
      // eso no dice nada del código y sería dejar tirada a quien tiene mala cobertura.
      if (!r.ok && r.motivo === "no-existe") { setCodigoMalo(true); setProximos([]); return; }
      setProximos(r.ok ? r.eventos : []);
      setAvisos(r.ok && Array.isArray(r.avisos) ? r.avisos : []);
    });
    // Y a partir de ahí, en vivo: un evento creado en la app aparece aquí solo, sin
    // recargar. La lectura de arriba se queda porque es la que distingue un código
    // que no vale (hay que cerrar) de una mala cobertura (se sigue rellenando); la
    // escucha no puede distinguirlos, así que no cierra nada por su cuenta.
    return suscribirProximos(codigo, ({ eventos, avisos: av }) => {
      setProximos(eventos);
      setAvisos(av);
    });
  }, [codigo]);

  const nombreActual = eventoDestino
    ? proximos?.find(e => (e.eventoDestino ?? e.nombre) === eventoDestino)?.nombre
    : null;
  useEffect(() => {
    if (nombreActual) setRespuestas(r => r.nombre === nombreActual ? r : { ...r, nombre: nombreActual });
  }, [nombreActual]);

  // Antes aquí se cambiaba el manifiesto en caliente, porque el formulario compartía
  // dirección con la checklist. No servía de nada: los dos manifiestos tenían el mismo
  // ámbito, y para el navegador dos manifiestos con el mismo ámbito son la MISMA app —
  // por eso el formulario se abría dentro de la checklist ya instalada. Ahora el
  // formulario vive en su propia carpeta, con su manifiesto en ella (ver
  // formulario/index.html), y se instala solo.

  // Se guarda según escriben: si cierran el navegador a media pregunta, vuelven donde
  // lo dejaron. Es un formulario que se rellena de pie y con prisa.
  useEffect(() => {
    // Al confirmar una corrección cambia el ID. Guardar entonces recrearía el borrador borrado.
    if (enviado) return;
    // Sin sitio o en privado no se guarda y se sigue igual: solo se pierde el borrador.
    guardarJSON(clave, { respuestas, paso, eventoDestino, envioId });
  }, [clave, respuestas, paso, eventoDestino, envioId, enviado]);

  const tipo = respuestas.tipo || "boda";
  // Hay preguntas que dependen de otra respuesta (las carpas de alquiler solo si no hay
  // sombra), así que la lista se recalcula con lo contestado hasta ahora. La condicional
  // va justo detrás de la que la dispara, así que el paso siguiente cae en ella sola.
  // El tipo se pregunta SIEMPRE, también en un evento que ya existe: ahí sale marcado el
  // que tiene y basta con pasar, pero se puede cambiar. Antes se saltaba y no había
  // forma de corregir una checklist que el calendario había creado con otro tipo ("ya
  // no se puede poner el tipo de evento, ¿y si se quiere cambiar?", el dueño).
  const preguntas = useMemo(() => preguntasDe(tipo, respuestas), [tipo, respuestas]);

  // Los sitios de los próximos eventos, para ofrecerlos al escribir el sitio
  const sitiosConocidos = useMemo(
    () => [...new Set((proximos || []).map(e => (e.sitio || "").trim()).filter(Boolean))],
    [proximos]);

  // La barra solo avanza. Y al cambiar de pantalla el foco va al título, que si no
  // con teclado o lector te quedas donde estabas.
  const tituloRef = useRef(null);
  useEffect(() => {
    if (paso < 0) { setAvance(0); return; }
    const total = Math.max(1, preguntas.length);
    setAvance(a => Math.max(a, Math.round((Math.min(paso, total) / total) * 100)));
    setAviso("");
    // El "Deshacer" se queda solo en la pantalla a la que llevó el "No lo sé". Antes se
    // borraba aquí también al llegar a ella, y no se veía nunca.
    setDeshacer(d => (d && d.en === paso ? d : null));
    if (tituloRef.current) { try { tituloRef.current.focus({ preventScroll: true }); } catch (e) { /* da igual */ } }
  }, [paso, preguntas.length]);

  // Lo que se manda por WhatsApp al terminar: qué evento y si es nuevo o un cambio
  const mensajeAviso = () => {
    const nombre = respuestas.nombre || eventoDestino || "un evento";
    const cuando = respuestas.fecha ? ` (${fmtFecha(respuestas.fecha)})` : "";
    return envioId
      ? `He cambiado los datos de "${nombre}"${cuando} en el formulario.`
      : `He mandado los datos de "${nombre}"${cuando} por el formulario.`;
  };

  const abrirParaCambiar = (m) => {
    setRespuestas(respuestasAlDia(m.respuestas || {}));
    setEventoDestino(m.eventoDestino || "");
    setEnvioId(m.id);
    setVerMios(false);
    // Directo al repaso: se viene a cambiar una cosa, no a contestarlo todo otra vez
    setPaso(999);
  };

  const pon = (campo, valor) => setRespuestas(r => ({ ...r, [campo]: valor }));
  const siguiente = () => setPaso(p => Math.min(p + 1, preguntas.length));
  // Desde el repaso, "Atrás" vuelve a la última pregunta. Se acota porque al abrir
  // un envío para cambiarlo se salta directo al repaso con un paso muy alto.
  const atras = () => setPaso(p => Math.min(p, preguntas.length) - 1);
  // En la primera pregunta "Atrás" no salía, y eso dejaba encerrada a la que estaba
  // contestando: una vez elegido el evento no había forma de volver a la lista de
  // eventos ni de mirar lo que ya se había mandado sin cerrar la aplicación entera.
  // Ahora vuelve por donde se vino: al buzón de "lo que has mandado" si se estaba
  // cambiando un envío, y a la lista de eventos en cualquier otro caso.
  const salirDeLasPreguntas = () => {
    if (envioId) { setVerMios(true); return; }
    setPaso(-1);
  };

  // "Inicio" desde cualquier pregunta: son quince pantallas y volver a la lista de
  // eventos (o a lo que ya se ha mandado) obligaba a darle a Atrás una vez por
  // pantalla. NO se borra nada: las respuestas se quedan y en el inicio sale un botón
  // para seguir por donde se iba, que si no volver sería empezar de cero.
  const [pasoGuardado, setPasoGuardado] = useState(null);
  const irAlInicio = () => {
    setPasoGuardado(paso);
    setPaso(-1);
  };
  const seguirDondeIba = () => {
    setPaso(pasoGuardado ?? 0);
    setPasoGuardado(null);
  };

  if (codigoMalo) {
    return (
      <div className="form-pantalla form-fin">
        <LogoGula />
        <h1>Este enlace ya no vale</h1>
        <p>Pídele a logística el enlace nuevo.</p>
      </div>
    );
  }

  // ── Pantalla final ─────────────────────────────────────────────────────────
  if (enviado) {
    return (
      <div className="form-pantalla form-fin">
        <FondoIconos pregunta="fin" />
        <LogoGula />
        <div className="form-fin-tic">✓</div>
        <h1>Enviado</h1>
        {yaRevisado
          ? <p>Logística ya había revisado el anterior, así que esto ha ido como un envío aparte. Avísales del cambio.</p>
          : <p>Ya le ha llegado a logística. Si algo no cuadra, te llamarán.</p>}
        {/* Avisar es lo primero que se ofrece: es el paso que hace que logística se
            entere aunque tenga la app cerrada, y aquí ya se ha enviado, así que
            abrir WhatsApp no puede hacer que se pierda nada. */}
        {avisosParaBoton.length > 0 && (
          <div className="form-avisar">
            {avisosParaBoton.map((a, i) => (
              <a
                className="form-btn-principal form-btn-whatsapp"
                key={i}
                href={`https://wa.me/${a.tel}?text=${encodeURIComponent(mensajeAviso())}`}
                target="_blank"
                rel="noreferrer"
              >
                Avisar{a.nombre ? ` a ${a.nombre.split(/[ ·]/)[0]}` : ""} por WhatsApp
              </a>
            ))}
          </div>
        )}
        {/* Cambian los pax, se cae la barra libre... se corrige lo mandado y a
            logística le llega la versión buena, no dos envíos del mismo evento. */}
        <button className="form-btn-principal" onClick={() => {
          const ultimo = leerMios()[0];
          if (ultimo) { setRespuestas(respuestasAlDia(ultimo.respuestas || {})); setEventoDestino(ultimo.eventoDestino || ""); setEnvioId(ultimo.id); }
          setEnviado(false);
          setPaso(999); // al repaso: se cambia lo que sea y se manda
        }}>
          Cambiar algo de lo que he mandado
        </button>
        <button className="form-btn-atras" onClick={() => {
          borrar(clave);
          setRespuestas({}); setPaso(-1); setEventoDestino(null); setEnviado(false); setEnvioId("");
        }}>Mandar otro evento</button>
      </div>
    );
  }

  // ── Lo que ya se ha mandado desde este móvil ───────────────────────────────
  if (verMios) {
    return (
      <div className="form-pantalla">
        <FondoIconos pregunta="repaso" />
        <LogoGula />
        <h1 className="form-titulo">Lo que has mandado</h1>
        {mios.length === 0
          ? <p className="form-nota">Todavía no has mandado nada desde este móvil.</p>
          : <p className="form-nota">Toca uno para cambiar lo que haga falta y volver a mandarlo.</p>}
        <div className="form-lista-eventos">
          {mios.map(m => (
            <div className="form-mio-fila" key={m.id}>
              <button className="form-evento form-mio" onClick={() => abrirParaCambiar(m)}>
                <span className="form-evento-nombre">{m.nombre}</span>
                <span className="form-evento-datos">
                  {m.fecha ? `${fmtFecha(m.fecha)} · ` : ""}mandado {fmtCuando(m.enviado)}
                </span>
              </button>
              <button
                className="form-mio-quitar"
                title="Quitar de esta lista"
                aria-label="Quitar de esta lista"
                onClick={() => { olvidarEnvio(m.id); setMios(leerMios()); }}
              >✕</button>
            </div>
          ))}
        </div>
        {mios.length > 0 && (
          <p className="form-nota">
            Quitarlo de aquí solo lo saca de esta lista: logística sigue teniendo lo que
            mandaste. Si te has equivocado, díselo.
          </p>
        )}
        <div className="form-acciones">
          <button className="form-btn-atras" onClick={() => setVerMios(false)}>Atrás</button>
          <button className="form-btn-principal" onClick={() => {
            setRespuestas({}); setEventoDestino(null); setEnvioId(""); setVerMios(false); setPaso(-1);
          }}>Mandar uno nuevo</button>
        </div>
      </div>
    );
  }

  // ── Elegir a qué evento van los datos ──────────────────────────────────────
  if (paso === -1) {
    // Los que de verdad hace falta rellenar (el calendario los creó en blanco) van
    // primero; los que ya tienen datos de verdad, al final — así no se elige uno ya
    // configurado por error solo porque estaba más arriba. Dentro de cada grupo se
    // respeta el orden por fecha que ya trae la lista.
    const lista = (proximos || [])
      .filter(e => !busca.trim() || `${e.nombre} ${e.sitio}`.toLowerCase().includes(busca.trim().toLowerCase()))
      .slice()
      .sort((a, b) => (a.configurado === b.configurado ? 0 : a.configurado ? 1 : -1));
    // Dónde empieza el bloque de "ya configurados", para meter un separador ahí en
    // vez de dejar los dos grupos pegados sin ningún corte visual. Si no hay mezcla
    // (todos configurados, o ninguno) no hay nada que separar.
    const primerConfiguradoIdx = lista.findIndex(e => e.configurado);
    const IconoElegir = iconoDePregunta("elegir");
    return (
      <div className="form-pantalla es-elegir">
        <FondoIconos pregunta="elegir" />
        <LogoGula grande />
        <h1 className="form-titulo">
          <span className={`form-titulo-gesto ${gestoDeIcono(IconoElegir)}`}><IconoElegir className="form-titulo-icono" aria-hidden="true" size={22} strokeWidth={1.75} /></span>
          ¿De qué evento son los datos?
        </h1>
        {/* Si se ha venido al inicio a media pregunta, lo primero es poder volver:
            las respuestas siguen ahí y sin esto habría que recorrerlas otra vez. */}
        {pasoGuardado !== null && (
          <button className="form-btn-principal form-btn-seguir" onClick={seguirDondeIba}>
            ↩ Seguir con {respuestas.nombre || eventoDestino || "lo que estabas rellenando"}
          </button>
        )}
        {proximos === null && <p className="form-nota">Cargando los próximos eventos...</p>}
        {proximos !== null && proximos.length === 0 && (
          <p className="form-nota">No hay eventos próximos guardados. Sigue y lo creamos nuevo.</p>
        )}
        <ListaQueDesliza className="form-lista-eventos">
          {lista.map((e, i) => {
            // El mismo icono que ya distingue el tipo en la pregunta "tipo": boda,
            // comunión, empresa... así se reconoce de un vistazo sin leer el nombre.
            const IconoEvento = iconoDeOpcion("tipo", { valor: e.tipo });
            // Ya se le mandó algo desde este móvil: se distingue de un vistazo, sin
            // tener que abrirlo. No lo saca de la lista —puede hacer falta mandarle
            // una corrección o un dato más—, solo dice que ya tiene algo enviado.
            const destino = e.eventoDestino ?? e.nombre;
            const enviado = buscarEnvioPorNombre(mios, destino, e.fecha);
            // Separador entre "por configurar" y "ya configurados": solo si hay
            // mezcla de los dos (primerConfiguradoIdx > 0, y no -1).
            const esInicioDeConfigurados = i === primerConfiguradoIdx && primerConfiguradoIdx > 0;
            return (
              <Fragment key={destino}>
                {esInicioDeConfigurados && (
                  <div className="form-separador-eventos" role="separator">Ya configurados</div>
                )}
                <button
                className={`form-evento form-evento-con-icono${enviado ? " es-enviado" : ""}${e.configurado ? " es-configurado" : ""}`}
                // El color de su tipo, el mismo que en la checklist (index.css, data-tipo)
                data-tipo={e.tipo || undefined}
                onClick={() => {
                  // Si ya se aplicó un envío de esta oficina antes, sus respuestas
                  // (filtradas, ver respuestasParaOficina) vienen puestas: así un
                  // evento "Ya configurado" se rellena solo en vez de preguntarlo
                  // todo de cero otra vez. Lo del borrador, solo si es este mismo
                  // evento (respuestasAlElegir): el de otro no se arrastra.
                  setRespuestas(r => respuestasAlElegir(e, r, eventoDestino));
                  if (destino !== eventoDestino) setEnvioId("");
                  setEventoDestino(destino);
                  setPasoGuardado(null);
                  setPaso(0);
                }}
              >
                <IconoEvento className="form-evento-icono" aria-hidden="true" size={18} strokeWidth={1.75} />
                <span className="form-evento-texto">
                  <span className="form-evento-nombre">{e.nombre}</span>
                  <span className="form-evento-datos">{fmtFecha(e.fecha)}{e.sitio ? ` · ${e.sitio}` : ""}</span>
                  {/* Ya tiene datos de verdad, no lo creó el calendario en blanco: lleva
                      el mismo verde y check que "ya te mandé algo" (abajo), para que se
                      vea igual desde cualquier móvil, no solo el que lo mandó. Si además
                      hay respuestas guardadas de un envío anterior, se avisa de que
                      vienen puestas: si no, "Ya configurado" sonaba a "no hace falta
                      tocar nada" y luego, al entrar, preguntaba todo de cero igualmente. */}
                  {e.configurado && (
                    <span
                      className="form-evento-configurado"
                      title={e.respuestasPrevias
                        ? "Este evento ya tiene datos en la app: las respuestas de la última vez vienen puestas, solo hay que revisarlas"
                        : "Este evento ya tiene datos en la app, puestos a mano: el formulario no tiene respuestas de antes, así que las vuelve a preguntar todas"}
                    >
                      {e.respuestasPrevias ? "Ya configurado · se rellena solo" : "Ya configurado"}
                    </span>
                  )}
                </span>
                {(enviado || e.configurado) && (
                  <span
                    className="form-evento-check"
                    title={enviado ? `Ya mandaste datos ${fmtCuando(enviado.enviado)}` : "Ya está configurado en la app"}
                    aria-hidden="true"
                  >✓</span>
                )}
                </button>
              </Fragment>
            );
          })}
        </ListaQueDesliza>
        {(proximos || []).length > 4 && (
          <input
            className="form-input"
            type="text"
            placeholder="¿No está? Busca por nombre"
            value={busca}
            onChange={e => setBusca(e.target.value)}
          />
        )}
        {/* Nuevo es nuevo: sin las respuestas ni el tipo del borrador de antes (salía
            marcado el de la boda anterior y preguntaba lo de una boda). Para seguir
            con el borrador está "Seguir con…", arriba. */}
        <button className="form-btn-principal" onClick={() => { setRespuestas({}); setEnvioId(""); setEventoDestino(""); setPasoGuardado(null); setPaso(0); }}>
          + Es un evento nuevo
        </button>
        {mios.length > 0 && (
          <button className="form-btn-secundario" onClick={() => setVerMios(true)}>
            Ver lo que he mandado ({mios.length})
          </button>
        )}
        {bloqueInstalar}
      </div>
    );
  }

  // ── Repaso antes de enviar ─────────────────────────────────────────────────
  if (paso >= preguntas.length) {
    const falta = respuestasQueFaltan(respuestas);
    const sinContestar = (pr) => respuestas[pr.id] === undefined || respuestas[pr.id] === null;
    const yaMandado = buscarEnvioPorNombre(mios, eventoDestino || respuestas.nombre, respuestas.fecha);
    const enviar = async () => {
      setEnviando(true); setError("");
      try {
        let id = envioId;
        let eraCambio = !!envioId;
        if (envioId) {
          // Corregir el que ya mandaron. Si logística ya lo ha revisado, la nube lo
          // rechaza: entonces se manda uno nuevo, que es lo honesto. Cualquier otro
          // fallo (la red) sale como error y se reintenta el mismo, sin duplicar.
          try {
            await corregirEnvio(envioId, respuestas, eventoDestino || "");
          } catch (e) {
            if (!noSePuedeCorregir(e)) throw e;
            id = await enviarFormulario(codigo, respuestas, eventoDestino || "");
            eraCambio = false;
          }
        } else {
          id = await enviarFormulario(codigo, respuestas, eventoDestino || "");
        }
        apuntarEnvio({ id, respuestas, eventoDestino: eventoDestino || "" });
        setMios(leerMios());
        setYaRevisado(envioId && !eraCambio);
        setEnviado(true);
        // El borrador de trabajo se limpia: si no, la próxima vez que abran el
        // formulario se encuentran el evento anterior a medio poner, que es incómodo
        // y acaba mandándose otra vez sin querer. Lo mandado no se pierde: queda en
        // "Lo que has mandado", y desde ahí se abre para cambiarlo.
        setAvisosParaBoton(limpiarAvisos(avisos));
        setEnvioId("");
        borrar(clave);
      } catch (e) {
        setError("No se ha podido enviar. Mira la conexión y vuelve a darle.");
      } finally { setEnviando(false); }
    };
    return (
      <div className="form-pantalla">
        <FondoIconos pregunta="repaso" />
        <div className="form-cabecera">
          <LogoGula />
          <button className="form-btn-cabecera form-btn-inicio" onClick={irAlInicio} title="Volver al inicio" aria-label="Volver al inicio">
            <IconoInicio />
          </button>
        </div>
        <h1 className="form-titulo">¿Está todo bien?</h1>
        {eventoDestino
          ? <p className="form-nota">Son datos para <strong>{nombreActual || respuestas.nombre || eventoDestino}</strong>.</p>
          : <p className="form-nota">Se creará un evento nuevo.</p>}
        {envioId && <p className="form-nota">Esto cambia lo que ya mandaste, no manda otro aparte.</p>}

        {/* Mandar dos veces el mismo evento deja a logística adivinando cuál vale.
            Si ya hay uno de este evento y no se está cambiando ese, se avisa y se
            ofrece ir a él. */}
        {!envioId && yaMandado && (
          <div className="form-repetido">
            <span>
              Ya mandaste datos de <strong>{yaMandado.nombre}</strong> {fmtCuando(yaMandado.enviado)}.
              Si es lo mismo, mejor cambiar aquel que mandar otro.
            </span>
            <button className="form-btn-secundario" onClick={() => abrirParaCambiar(yaMandado)}>
              Cambiar el de antes
            </button>
          </div>
        )}

        {falta.length > 0 && (
          <p className="form-error" role="alert">
            Falta algo por poner: {falta.map(f => f.aviso).join(" ")}
          </p>
        )}
        <div className="form-repaso">
          {preguntas.map((p, i) => (
            <button
              className={`form-repaso-fila ${sinContestar(p) ? "es-sin-contestar" : ""}`}
              key={p.id}
              onClick={() => setPaso(i)}
            >
              <span className="form-repaso-preg">{p.texto}</span>
              <span className="form-repaso-resp">{resumirRespuesta(p, respuestas, tipo)}</span>
            </button>
          ))}
        </div>
        {error && <p className="form-error">{error}</p>}
        <div className="form-acciones">
          <button className="form-btn-atras" onClick={atras} disabled={enviando}>Atrás</button>
          <button
            className="form-btn-principal"
            onClick={() => {
              // Si falta lo obligatorio, se lleva a esa pregunta en vez de dar un error
              if (falta.length) {
                const i = preguntas.findIndex(x => x.id === falta[0].id);
                if (i !== -1) setPaso(i);
                return;
              }
              enviar();
            }}
            disabled={enviando || archivosEnCurso > 0}
          >
            {enviando ? "Enviando..." : archivosEnCurso > 0 ? "Preparando el archivo..." : falta.length ? "Falta algo" : envioId ? "Mandar el cambio" : "Enviar"}
          </button>
        </div>
      </div>
    );
  }

  // ── Una pregunta ───────────────────────────────────────────────────────────
  const p = preguntas[paso];
  const IconoTitulo = iconoDePregunta(p.id);
  // "No lo sé" borra lo que hubiera puesto (es una respuesta, no un a medias), pero
  // si había algo escrito se ofrece deshacerlo: se pulsa sin querer más de lo que
  // parece, y volver a escribir 120 adultos molesta.
  const noSe = () => {
    const habia = respuestas[p.id];
    const campos = (p.campos || []).map(c => [c.id, respuestas[c.id]]).filter(([, v]) => v !== undefined && v !== "");
    if ((habia !== undefined && habia !== null && habia !== "") || campos.length) {
      setDeshacer({ id: p.id, texto: p.texto, valor: habia, campos, en: paso + 1 });
    }
    campos.forEach(([id]) => pon(id, ""));
    pon(p.id, null);
    setAviso("");
    siguiente();
  };
  // Pasar de pantalla, comprobando antes lo que no se puede dejar en blanco
  const intentarSiguiente = () => {
    const falta = p.falta ? p.falta(respuestas) : "";
    if (falta) { setAviso(falta); return; }
    setAviso("");
    if (p.tipo === "marcar" && respuestas[p.id] === undefined) pon(p.id, p.porDefecto || []);
    siguiente();
  };

  return (
    <div className="form-pantalla">
      <FondoIconos pregunta={p.id} />
      <div className="form-cabecera">
        <LogoGula pequeno />
        <div className="form-cabecera-acciones">
          {/* Ir al resumen sin contestar el resto: para cuando ya se sabe lo que falta
              o se quiere revisar algo puesto antes sin avanzar pregunta a pregunta. */}
          <button className="form-btn-cabecera form-btn-resumen" onClick={() => setPaso(999)} title="Ir al resumen" aria-label="Ir al resumen">
            <IconoResumen />
          </button>
          {/* Volver al inicio de un toque. Son quince pantallas: sin esto, para mirar la
              lista de eventos o lo que ya se había mandado había que darle a Atrás una
              vez por pregunta. No borra nada — lo contestado sigue ahí y en el inicio
              sale un botón para seguir por donde se iba. */}
          <button className="form-btn-cabecera form-btn-inicio" onClick={irAlInicio} title="Volver al inicio" aria-label="Volver al inicio">
            <IconoInicio />
          </button>
        </div>
      </div>
      <div className="form-progreso"><div style={{ width: `${avance}%` }} /></div>
      {/* De qué evento se está hablando. Son quince pantallas seguidas y sin esto es
          fácil acabar mandando los datos de una boda al evento de otra. */}
      {(respuestas.nombre || eventoDestino) && (
        <div className="form-contexto">
          <strong>{respuestas.nombre || eventoDestino}</strong>
          {respuestas.fecha ? ` · ${fmtFecha(respuestas.fecha)}` : ""}
          {envioId ? " · cambiando lo mandado" : ""}
        </div>
      )}
      {/* La clave por pregunta hace que cada pantalla entre con su animación en vez
          de cambiar el texto de golpe: se nota que has pasado de pregunta. */}
      <div className="form-entra" key={p.id}>
        <h1 className="form-titulo" tabIndex={-1} ref={tituloRef}>
          {/* El icono entra y luego hace su gesto (la llama parpadea, la copa brinda...):
              la entrada va en el icono y el gesto en su envoltorio, para no pisarse */}
          <span className={`form-titulo-gesto ${gestoDeIcono(IconoTitulo)}`}><IconoTitulo className="form-titulo-icono" aria-hidden="true" size={22} strokeWidth={1.75} /></span>
          {p.texto}
        </h1>
        {p.nota && <p className="form-nota">{typeof p.nota === "function" ? p.nota(respuestas) : p.nota}</p>}
      </div>
      {aviso && <p className="form-error" role="alert">{aviso}</p>}
      {deshacer && deshacer.en === paso && (
        <p className="form-deshacer">
          Se ha quitado lo que habías puesto en «{deshacer.texto}».
          <button onClick={() => {
            pon(deshacer.id, deshacer.valor);
            deshacer.campos.forEach(([id, v]) => pon(id, v));
            setDeshacer(null);
          }}>Deshacer</button>
        </p>
      )}

      <div className="form-campos form-entra form-entra-tarde" key={`campos-${p.id}`}>
        {p.tipo === "opciones" && (p.id === "tipo" ? TIPOS_EVENTO : opcionesDe(p, tipo)).map((o, i) => {
          const elegida = respuestas[p.id] === o.valor;
          // Las opciones que arrastran algo detrás (cuántos entrantes, a quién se le
          // piden las flores, el archivo del menú) no pasan solas de pantalla: hay que
          // dejar contestarlo antes.
          const arrastraAlgo = !!(o.conNumero || o.conCampos || o.conArchivo);
          const IconoOpcion = iconoDeOpcion(p.id, o);
          return (
            <div key={o.valor}>
              <button
                className={`form-opcion ${elegida ? "es-elegida" : ""}`}
                data-tipo={p.id === "tipo" ? o.valor : undefined}
                onClick={() => {
                  pon(p.id, o.valor);
                  // Al elegir la opción se guarda ya el número propuesto: si no, lo que
                  // se ve en pantalla y lo que viaja en el envío serían cosas distintas
                  // en cuanto no lo tocaran.
                  if (o.conNumero && typeof o.sugerido === "function") {
                    const campo = o.campoNumero || `${o.valor}Numero`;
                    if (respuestas[campo] === undefined) pon(campo, o.sugerido(respuestas));
                  }
                  // Un instante para ver el gesto del icono elegido antes de pasar
                  if (!arrastraAlgo) setTimeout(siguiente, 240);
                }}
              >
                <span className={`form-opcion-gesto ${gestoDeIcono(IconoOpcion)}`}><IconoOpcion className="form-opcion-icono" aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                {o.texto}
              </button>
              {elegida && o.conNumero && (() => {
                // El campo se puede llamar como quiera la pregunta (numCarpas); si no,
                // se apaña con el valor de la opción, como se ha hecho siempre.
                const campo = o.campoNumero || `${o.valor}Numero`;
                const sugerido = typeof o.sugerido === "function" ? o.sugerido(respuestas) : 1;
                const valor = respuestas[campo] ?? sugerido;
                return (
                  <>
                    <div className="form-subcampo">
                      <span>{o.conNumero}</span>
                      <input
                        type="number" min="1" className="form-input form-input-corto"
                        value={valor}
                        onChange={e => {
                          // Vacío es un paso de paso, no un valor: forzar aquí mismo un
                          // mínimo de 1 hacía que borrar el "1" para escribir "15" saltara
                          // sola de vuelta a "1" antes de dejar teclear el resto.
                          const v = e.target.value;
                          if (v === "") { pon(campo, ""); return; }
                          const n = parseInt(v, 10);
                          if (!Number.isNaN(n)) pon(campo, Math.max(1, n));
                        }}
                        onBlur={() => { if (respuestas[campo] === "") pon(campo, sugerido); }}
                      />
                    </div>
                    {o.avisoNumero && <p className="form-nota form-nota-aviso">{o.avisoNumero(valor)}</p>}
                  </>
                );
              })()}
              {elegida && o.conCampos && o.conCampos.map(c => (
                <label className="form-campo form-subcampo-largo" key={c.sufijo}>
                  <span>{c.etiqueta}</span>
                  <input
                    type={c.tipo || "text"}
                    className="form-input"
                    placeholder={c.ejemplo}
                    value={respuestas[`${p.id}${c.sufijo}`] ?? ""}
                    onChange={e => pon(`${p.id}${c.sufijo}`, e.target.value)}
                  />
                </label>
              ))}
              {elegida && o.conArchivo && (
                <CampoArchivo
                  etiqueta={o.conArchivo.etiqueta}
                  archivo={respuestas[`${p.id}${o.conArchivo.sufijo}`]}
                  onCambio={(a) => pon(`${p.id}${o.conArchivo.sufijo}`, a)}
                  onCargando={(si) => setArchivosEnCurso(n => Math.max(0, n + (si ? 1 : -1)))}
                />
              )}
            </div>
          );
        })}

        {p.tipo === "marcar" && opcionesDe(p, tipo).map((o) => {
          // porDefecto: para preguntas donde lo normal es que casi todo venga
          // marcado (ej. "qué dobla" con primero+segundo) — se muestra premarcado
          // hasta que se toque algo, en vez de partir siempre de una lista vacía.
          const marcadas = respuestas[p.id] !== undefined ? respuestas[p.id] : (p.porDefecto || []);
          const puesta = marcadas.includes(o.valor);
          const IconoOpcion = iconoDeOpcion(p.id, o);
          return (
            <div key={o.valor}>
              <button
                className={`form-opcion ${puesta ? "es-elegida" : ""}`}
                onClick={() => {
                  const activar = !puesta;
                  // excluye: opciones que no tiene sentido llevar a la vez (barril de 30L
                  // Y de 50L comparten el mismo campoNumero -son un único "cuántos
                  // barriles"-, así que marcar los dos a la vez perdía en silencio cuál
                  // de los dos tamaños era el de verdad).
                  const sinExcluidas = o.excluye ? marcadas.filter(v => !o.excluye.includes(v)) : marcadas;
                  pon(p.id, activar ? [...sinExcluidas, o.valor] : marcadas.filter(v => v !== o.valor));
                  // Al marcar por primera vez una de lista, se ofrece ya una fila para
                  // rellenar: una lista vacía recién abierta no invita a tocar nada.
                  if (activar && o.conLista && !(respuestas[o.campoLista] || []).length) {
                    pon(o.campoLista, [{ nombre: "", [o.listaClave || "mesas"]: 1 }]);
                  }
                }}
              >
                <span className={`form-opcion-gesto ${gestoDeIcono(IconoOpcion)}`}><IconoOpcion className="form-opcion-icono" aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                {o.texto}
              </button>
              {/* El número se guarda donde diga la pregunta (campoNumero), como en las de
                  elegir. Antes esta rama lo escribía siempre en "<valor>Numero" y se
                  saltaba el campoNumero: los barriles decían guardarse en numBarriles,
                  se guardaban en barril30Numero, y el número que escribían se perdía —
                  llegaba "barril de 30L" pero la app cargaba uno. */}
              {puesta && o.conNumero && (() => {
                const campo = o.campoNumero || `${o.valor}Numero`;
                return (
                  <div className="form-subcampo">
                    <span>{o.conNumero}</span>
                    <input
                      type="number" min="1" className="form-input form-input-corto"
                      value={respuestas[campo] ?? ""}
                      onChange={e => {
                        // Mismo arreglo que en las de elegir: vacío es un paso de paso
                        // mientras se escribe, no un valor que haya que corregir ya.
                        const v = e.target.value;
                        if (v === "") { pon(campo, ""); return; }
                        const n = parseInt(v, 10);
                        if (!Number.isNaN(n)) pon(campo, Math.max(1, n));
                      }}
                      onBlur={() => { if (respuestas[campo] === "") pon(campo, 1); }}
                    />
                  </div>
                );
              })()}
              {/* conLista: varias cosas distintas bajo la misma casilla ("otro" buffet
                  puede ser gildas Y un rincón de gin-tonics, cada uno con sus mesas),
                  no un número único como el resto de opciones. Cada lista dice qué
                  es su número (mesas en los buffets, por persona en el cóctel). */}
              {puesta && o.conLista && (() => {
                const campo = o.campoLista;
                const clave = o.listaClave || "mesas";
                const lista = respuestas[campo] || [];
                const cambiarFila = (i, clave, valor) =>
                  pon(campo, lista.map((f, j) => (j === i ? { ...f, [clave]: valor } : f)));
                return (
                  <div className="form-lista-otro">
                    {o.listaNumero && <span className="form-lista-otro-nota">Qué es y {o.listaNumero.replace(/[¿?]/g, "").toLowerCase()}</span>}
                    {lista.map((fila, i) => (
                      <div className="form-lista-otro-fila" key={i}>
                        <input
                          type="text" className="form-input" placeholder={o.listaEjemplo || "¿Qué es? (ej: gildas)"}
                          value={fila.nombre || ""}
                          onChange={e => cambiarFila(i, "nombre", e.target.value)}
                        />
                        <input
                          type="number" min="1" className="form-input form-input-corto" aria-label={o.listaNumero || "¿Cuántas mesas?"}
                          value={fila[clave] ?? ""}
                          onChange={e => {
                            const v = e.target.value;
                            if (v === "") { cambiarFila(i, clave, ""); return; }
                            const n = parseInt(v, 10);
                            if (!Number.isNaN(n)) cambiarFila(i, clave, Math.max(1, n));
                          }}
                          onBlur={() => { if (fila[clave] === "") cambiarFila(i, clave, 1); }}
                        />
                        <button
                          type="button" className="form-lista-otro-quitar"
                          aria-label={`Quitar ${fila.nombre || "esta fila"}`}
                          onClick={() => pon(campo, lista.filter((_, j) => j !== i))}
                        >✕</button>
                      </div>
                    ))}
                    <button
                      type="button" className="form-comentario-abrir"
                      onClick={() => pon(campo, [...lista, { nombre: "", [clave]: 1 }])}
                    >+ Añadir otro</button>
                  </div>
                );
              })()}
            </div>
          );
        })}

        {p.tipo === "textos" && p.campos.map(c => (
          <label className="form-campo" key={c.id}>
            <span>{c.etiqueta}</span>
            <input
              type="text" className="form-input" placeholder={c.ejemplo}
              // Los sitios donde ya se ha trabajado se ofrecen escritos como están en la
              // app: "Mas de León" y "mas de leon" son el mismo sitio para una persona,
              // pero dos distintos en una lista, y luego no cuadra nada.
              list={c.sugerencias === "sitiosRecientes" ? "form-sitios" : undefined}
              value={respuestas[c.id] ?? ""}
              onChange={e => pon(c.id, e.target.value)}
              // El nombre de un evento que ya existe no se cambia desde aquí: la app lo
              // busca por ese nombre y lo tecleado se descartaba sin decir nada (el sitio
              // sí se aplica, y por eso parecía que el nombre también).
              readOnly={c.id === "nombre" && !!eventoDestino}
            />
            {c.id === "nombre" && eventoDestino && (
              <span className="form-nota form-nota-campo">Es el nombre que tiene en el calendario. Para cambiarlo, díselo a logística.</span>
            )}
          </label>
        ))}
        {p.tipo === "textos" && sitiosConocidos.length > 0 && (
          <datalist id="form-sitios">
            {sitiosConocidos.map(s => <option value={s} key={s} />)}
          </datalist>
        )}

        {p.tipo === "numeros" && p.campos.map(c => (
          <label className="form-campo" key={c.id}>
            <span>{c.etiqueta}</span>
            <input
              type="number" min={c.min ?? 0} className="form-input"
              value={respuestas[c.id] ?? ""}
              onChange={e => pon(c.id, Math.max(0, parseInt(e.target.value, 10) || 0))}
            />
            {/* Lo que el número dice nada más escribirlo (las tronas que faltan) */}
            {c.aviso && c.aviso(Number(respuestas[c.id]) || 0) && (
              <span className="form-nota form-nota-falta">{c.aviso(Number(respuestas[c.id]) || 0)}</span>
            )}
          </label>
        ))}

        {p.tipo === "cuando" && (
          <>
            <label className="form-campo"><span>Día</span>
              <input type="date" className="form-input" value={respuestas.fecha ?? ""} onChange={e => pon("fecha", e.target.value)} />
            </label>
            <CampoHora etiqueta="Empieza" valor={respuestas.horaInicio} onCambio={v => pon("horaInicio", v)} />
            <CampoHora etiqueta="Termina" valor={respuestas.horaFin} onCambio={v => pon("horaFin", v)} />
          </>
        )}

        {p.tipo === "horas" && (
          <>
            <button
              className={`form-opcion ${respuestas[p.id] === 0 ? "es-elegida" : ""}`}
              onClick={() => { pon(p.id, 0); setTimeout(siguiente, 120); }}
            >No hay</button>
            <div className="form-horas">
              {HORAS.map(h => (
                <button
                  key={h}
                  className={`form-hora ${respuestas[p.id] === h ? "es-elegida" : ""}`}
                  onClick={() => pon(p.id, h)}
                >{h}h</button>
              ))}
            </div>
          </>
        )}

        {p.tipo === "dias" && (
          <>
            <label className="form-campo"><span>¿Cuántos días?</span>
              <input
                type="number" min="1" max="7" className="form-input form-input-corto"
                value={(respuestas.dias || []).length || ""}
                onChange={e => {
                  const n = Math.min(7, Math.max(0, parseInt(e.target.value, 10) || 0));
                  pon("dias", Array.from({ length: n }, (_, i) => (respuestas.dias || [])[i] ?? ""));
                }}
              />
            </label>
            {(respuestas.dias || []).map((d, i) => (
              <label className="form-campo" key={i}><span>Día {i + 1}: ¿cuánta gente?</span>
                <input
                  type="number" min="0" className="form-input form-input-corto" value={d}
                  onChange={e => pon("dias", (respuestas.dias || []).map((x, j) => j === i ? e.target.value : x))}
                />
              </label>
            ))}
          </>
        )}

        {p.tipo === "texto-largo" && (
          <textarea
            className="form-input form-textarea" rows={4}
            placeholder={p.ejemplo || "Peticiones del cliente, contacto en el sitio..."}
            value={respuestas[p.campo || "notas"] ?? ""}
            onChange={e => pon(p.campo || "notas", e.target.value)}
          />
        )}

        {/* Ni en las de texto libre (sería una caja redundante), ni al elegir el tipo
            de evento (id "tipo": es la primera pregunta, pura clasificación, nada que
            aclarar todavía) ni en la fecha/hora. */}
        {!SIN_COMENTARIO.has(p.tipo) && p.id !== "tipo" && (
          <ComentarioPregunta
            valor={respuestas[`${p.id}_comentario`] || ""}
            onChange={v => pon(`${p.id}_comentario`, v)}
          />
        )}
      </div>

      <div className="form-acciones">
        <button className="form-btn-atras" onClick={paso > 0 ? atras : salirDeLasPreguntas}>Atrás</button>
        {p.noSe !== false && <button className="form-btn-nose" onClick={noSe}>No lo sé</button>}
        {/* En las de marcar, pasar sin marcar nada significa "no lleva nada de esto",
            que es una respuesta de verdad. "No lo sé" está justo al lado para cuando
            no lo saben: si los dos botones hicieran lo mismo, no habría forma de
            distinguir un menú sin paella de un menú que nadie ha mirado. */}
        <button className="form-btn-principal" onClick={intentarSiguiente}>
          {paso === preguntas.length - 1 ? "Repasar" : "Siguiente"}
        </button>
      </div>
    </div>
  );
}

// Cómo se resume cada respuesta en la pantalla de repaso
