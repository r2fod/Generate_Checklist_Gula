// ─── LOS APUNTES DEL CALENDARIO ───────────────────────────────────────────────
// El calendario de pared del equipo, pero dentro de la app. Un apunte es lo mínimo
// que se escribe en una casilla: qué día, qué es y cómo se llama. Nada más.
//
// Son DOS cosas distintas y conviene no mezclarlas:
//
//   · APUNTE   — "13 sep, boda de los Fulanitos". Tres datos. Se apunta en cuanto se
//                cierra la fecha, meses antes, y no necesita nada más.
//   · EVENTO   — la checklist entera con sus cantidades, su logística y su carga.
//
// Un año tiene sesenta apuntes y cuatro o cinco eventos vivos a la vez. Si cada apunte
// naciera como evento completo, el archivo estaría lleno de fichas a medio rellenar y
// no se distinguiría lo que hay que preparar YA de lo que es para dentro de ocho meses.
// Por eso el apunte se convierte en evento solo cuando se acerca (ver aVistaProxima).
//
// Aquí dentro no hay React ni navegador: entra un dato, sale un dato. Se prueba con
// node en milisegundos.

import { saneaAsignados, esHora, enMinutos, enReloj } from "../personal.js";
import { aISO } from "../fecha.js";
import { sinTildes } from "../texto.js";

// Los cinco tipos de evento son los mismos que genera la app. Los otros tres no son
// eventos: son las capas que hacen falta para poder anticipar de verdad, y salen de lo
// que ya apuntáis a mano en la hoja (vacaciones del equipo, recogidas de camión y
// generadores, y días que no se cogen).
// El icono es el mismo vocabulario que ya usa el formulario (FondoIconos.jsx): corazón
// para boda, iglesia para comunión, tarta para cumpleaños... En una casilla de móvil de
// 45px no cabe texto, pero un corazón se reconoce sin leer.
export const TIPOS = {
  boda: { nombre: "Boda", esEvento: true, icono: "Heart" },
  comunion: { nombre: "Comunión", esEvento: true, icono: "Church" },
  corporativo: { nombre: "Corporativo", esEvento: true, icono: "Briefcase" },
  cumpleanos: { nombre: "Cumpleaños", esEvento: true, icono: "Cake" },
  produccion: { nombre: "Producción", esEvento: true, icono: "Clapperboard" },
  vacaciones: { nombre: "Vacaciones", esEvento: false, icono: "Palmtree" },
  recogida: { nombre: "Recogida / devolución", esEvento: false, icono: "Truck" },
  cerrado: { nombre: "Día cerrado", esEvento: false, icono: "Ban" },
  // Lo que hay que hacer ese día y no es un servicio: una prueba de menú, una visita
  // técnica a la finca, una reunión con el cliente. En la hoja de pared son la mitad de
  // lo apuntado y aquí no tenían dónde ir, así que se quedaban fuera del calendario —
  // que es tanto como no tenerlas. No es un evento: no genera checklist ni cuenta para
  // el aviso de "dos eventos el mismo día".
  tarea: { nombre: "Tarea / visita", esEvento: false, icono: "ClipboardList" },
};

export const esTipoEvento = (tipo) => !!(TIPOS[tipo] && TIPOS[tipo].esEvento);

// Cuántos días antes deja de ser "algo apuntado en el calendario" y pasa a ser "algo
// que hay que preparar". Dos semanas es lo que se tarda en cerrar proveedores, mirar
// alquileres y cuadrar gente; a menos de eso ya se va con prisa.
export const DIAS_ANTICIPACION = 14;
// Hasta cuántos días de diferencia dos fechas con el mismo nombre son el mismo evento
// (ver checklistsPorCrear): más allá, es el del año pasado.
const DIAS_MISMO_EVENTO = 30;

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Fechas SIN hora y sin huso: "2026-09-13" es el 13 de septiembre en todas partes.
// Con new Date("2026-09-13") se interpreta en UTC y en España, de madrugada, cae en el
// día anterior — un evento del 13 aparecía el 12 en el calendario.
export function aFecha(iso) {
  if (typeof iso !== "string" || !SOLO_FECHA.test(iso)) return null;
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(a, m - 1, d);
  // Rechaza lo imposible: "2026-02-31" se convertiría solo en el 3 de marzo
  return f.getFullYear() === a && f.getMonth() === m - 1 && f.getDate() === d ? f : null;
}

// Vive en src/fecha.js con el resto de las cuentas de días; se reexporta porque medio
// calendario la importa desde aquí. Con `export … from` a secas el nombre NO queda
// definido en este módulo y las funciones de abajo que lo usan revientan al llamarlas
// (lo cazó la prueba de disponiblesEn): hay que importarlo y reexportarlo.
export { aISO };

// Días entre dos fechas, contando por días de calendario y no por horas: de las 23:00
// del lunes a la 01:00 del martes hay dos horas, pero es "mañana", no "hoy".
export function diasHasta(iso, hoy = new Date()) {
  const f = aFecha(iso);
  if (!f) return null;
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((f - base) / 86400000);
}

// Un apunte válido tiene, como mínimo, fecha y título. Todo lo demás es opcional: la
// gracia de un calendario es poder escribir "boda Marina" en cuanto te dan la fecha,
// sin tener que saber ni el pax ni el sitio.
export function saneaApunte(bruto) {
  if (!bruto || typeof bruto !== "object") return null;
  const fecha = typeof bruto.fecha === "string" ? bruto.fecha.trim() : "";
  const titulo = typeof bruto.titulo === "string" ? bruto.titulo.trim() : "";
  if (!aFecha(fecha) || !titulo) return null;
  const tipo = TIPOS[bruto.tipo] ? bruto.tipo : "boda";
  const limpio = { id: String(bruto.id || "").trim() || idDeApunte(fecha, titulo), fecha, titulo, tipo };
  // Hasta es para lo que dura varios días (unas vacaciones, un rodaje de tres jornadas).
  // Si viene antes que la fecha de inicio se tira: un rango al revés no existe.
  if (typeof bruto.hasta === "string" && aFecha(bruto.hasta) && bruto.hasta >= fecha) limpio.hasta = bruto.hasta;
  // La hora del banquete (o del inicio, en lo que no es banquete). De ella salen los
  // turnos: en los eventos medidos, sala entra 6 horas antes de sentar a la gente, con
  // una constancia asombrosa (6,0 · 6,0 · 6,0 · 6,5). Sin este dato no hay horarios que
  // proponer, y organizar logística se queda en "cuánta gente" sin el "a qué hora".
  if (esHora(bruto.hora)) limpio.hora = bruto.hora.trim();
  if (Number.isFinite(bruto.pax) && bruto.pax > 0) limpio.pax = Math.round(bruto.pax);
  if (typeof bruto.sitio === "string" && bruto.sitio.trim()) limpio.sitio = bruto.sitio.trim();
  if (typeof bruto.notas === "string" && bruto.notas.trim()) limpio.notas = bruto.notas.trim();
  // El nombre del evento de la app que salió de este apunte. Es lo que impide que se
  // vuelva a crear una y otra vez cada vez que se abre el calendario.
  if (typeof bruto.evento === "string" && bruto.evento.trim()) limpio.evento = bruto.evento.trim();
  // Los títulos que tuvo antes de un cambio de nombre (ver recordarTitulosAnteriores). Es la
  // pista que permite a la checklist enlazada saber que el nombre cambió y no que es otra.
  const anteriores = titulosAnterioresDe(bruto.titulosAnteriores);
  if (anteriores.length) limpio.titulosAnteriores = anteriores;
  // Quién va a este evento, con su rol, su horario y lo que se le paga. Es el mismo
  // bloque que la hoja de costes llama "HORARIO PERSONAL EN EVENTO". Solo se guarda si
  // hay alguien: un array vacío en cada uno de los sesenta apuntes es peso muerto.
  const personal = saneaAsignados(bruto.personal);
  if (personal.length) limpio.personal = personal;
  return limpio;
}

// El identificador sale de la fecha y del título, no de un contador ni de un aleatorio.
// Así, si el mismo apunte se importa dos veces —de la hoja y a mano—, es EL MISMO y no
// aparece duplicado en el calendario.
export function idDeApunte(fecha, titulo) {
  return `${fecha}_${tituloLimpio(titulo).slice(0, 40)}`;
}

// El título sin tildes, mayúsculas ni signos: "Peña" y "pena" son el mismo
function tituloLimpio(titulo) {
  return String(titulo)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// El id de un apunte NUEVO. Casi siempre es idDeApunte, pero ese corta el título a 40
// letras, y dos títulos que solo se diferencian después ("... Planta 1" y "... Planta 2")
// daban el mismo id el mismo día: el nuevo sustituía al otro con su personal y su
// checklist. Si el id ya lo tiene un apunte con OTRO título, se le añade -2, -3... El
// mismo título sigue dando el mismo id (es lo que hace que un apunte traído dos veces
// sea uno), y los ids que ya existen no se tocan.
export function idLibre(fecha, titulo, apuntes = []) {
  const base = idDeApunte(fecha, titulo);
  const mio = tituloLimpio(titulo);
  const libre = (id) => { const a = apuntes.find(x => x.id === id); return !a || tituloLimpio(a.titulo) === mio; };
  if (libre(base)) return base;
  let n = 2;
  while (!libre(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// ─── CAMBIAR EL NOMBRE SE CAMBIA EN TODOS ─────────────────────────────────────
// El título de un apunte y el nombre de su checklist son la misma cosa para el equipo, pero
// vivían en dos sitios: renombrar uno dejaba el otro con el nombre viejo, y la app, al ver
// el enlace roto, creaba otra checklist en blanco (un duplicado). La pista que lo evita
// es `titulosAnteriores`: al cambiar el título de un apunte se apunta el viejo. Con eso la
// checklist sabe que su nombre es el de ANTES del cambio y no uno puesto a propósito.
const MAX_TITULOS_ANTERIORES = 5;

function titulosAnterioresDe(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = [];
  for (const t of lista) {
    const limpio = typeof t === "string" ? t.trim() : "";
    if (limpio && !vistos.includes(limpio)) vistos.push(limpio);
  }
  return vistos.slice(-MAX_TITULOS_ANTERIORES);
}

// Al escribir una lista nueva, apunta en cada apunte cuyo título ha cambiado el que tenía.
// Casa con el apunte de antes por id y, si no, por la checklist enlazada (un cambio de
// fecha o de título puede cambiar el id). Devuelve la lista tal cual si nada cambió.
export function recordarTitulosAnteriores(antes, despues) {
  if (!Array.isArray(antes) || !Array.isArray(despues)) return despues;
  const porId = new Map(antes.filter(Boolean).map(a => [a.id, a]));
  // Casar por la checklist enlazada solo sirve cuando el apunte CAMBIÓ de id (fecha o título
  // nuevos): el de antes ya no está y es el único que la nombraba. Si no, un apunte nuevo que
  // comparte checklist con otro heredaría su título como "anterior" y se la llevaría.
  const idsDespues = new Set(despues.filter(Boolean).map(a => a.id));
  const cuantosPorEvento = new Map();
  antes.forEach(a => { if (a && a.evento) cuantosPorEvento.set(a.evento, (cuantosPorEvento.get(a.evento) || 0) + 1); });
  const porEvento = new Map(antes.filter(a => a && a.evento && cuantosPorEvento.get(a.evento) === 1 && !idsDespues.has(a.id)).map(a => [a.evento, a]));
  let hayCambio = false;
  const resultado = despues.map(a => {
    if (!a) return a;
    const previo = porId.get(a.id) || (a.evento ? porEvento.get(a.evento) : null);
    const tituloViejo = previo && typeof previo.titulo === "string" ? previo.titulo.trim() : "";
    const tituloNuevo = typeof a.titulo === "string" ? a.titulo.trim() : "";
    if (!tituloViejo || !tituloNuevo || tituloViejo === tituloNuevo) return a;
    hayCambio = true;
    return { ...a, titulosAnteriores: titulosAnterioresDe([...(previo.titulosAnteriores || []), ...(a.titulosAnteriores || []), tituloViejo]) };
  });
  return hayCambio ? resultado : despues;
}

// Qué checklists hay que renombrar porque su apunte cambió de título: el apunte está
// enlazado (evento), ese nombre estaba entre sus títulos anteriores, ya no es el actual, la
// checklist existe y el nombre nuevo está libre. Si no hay pista, no se toca: un nombre
// distinto puesto a propósito no es un cambio de título. Nunca pisa otra checklist.
export function renombresPendientes(apuntes, archivo = {}) {
  const hay = (k) => Object.prototype.hasOwnProperty.call(archivo, k);
  const ocupados = new Set();
  const origenes = new Set();
  const salida = [];
  for (const a of apuntes || []) {
    if (!a || !a.evento || !a.titulo || a.evento === a.titulo) continue;
    // Dos apuntes con pista sobre la MISMA checklist: solo el primero la renombra, si no se
    // duplicaría con dos nombres
    if (!hay(a.evento) || hay(a.titulo) || ocupados.has(a.titulo) || origenes.has(a.evento)) continue;
    if (!titulosAnterioresDe(a.titulosAnteriores).includes(a.evento)) continue;
    ocupados.add(a.titulo);
    origenes.add(a.evento);
    salida.push({ id: a.id, de: a.evento, a: a.titulo });
  }
  return salida;
}

// El archivo con esas checklists movidas a su nombre nuevo, con todo lo que llevan dentro.
// Pura: devuelve otro objeto y no toca el que recibe.
export function renombrarEnArchivo(archivo, renombres) {
  const siguiente = { ...archivo };
  for (const { de, a } of renombres || []) {
    if (!Object.prototype.hasOwnProperty.call(siguiente, de) || Object.prototype.hasOwnProperty.call(siguiente, a)) continue;
    siguiente[a] = { ...siguiente[de], nombreEvento: a };
    delete siguiente[de];
  }
  return siguiente;
}

// Pone en los apuntes el nombre nuevo de la checklist (el enlace). Y si el apunte aún se
// llamaba como la checklist antes de renombrarla, también su título: así renombrar desde la
// checklist llega al calendario. Si no hay nada que cambiar devuelve la misma lista.
//
// `soloEnlace`: cuando el cambio viene de RENOMBRAR UN APUNTE en el calendario, los demás
// apuntes que comparten esa checklist (la ceremonia y la cena de la misma boda) solo
// actualizan el enlace: su título no era el que se cambió y no se les toca.
export function enlazarRenombre(apuntes, de, a, { soloEnlace = false } = {}) {
  if (!Array.isArray(apuntes) || !de || !a || de === a) return apuntes;
  let hayCambio = false;
  const lista = apuntes.map(x => {
    if (!x || x.evento !== de) return x;
    hayCambio = true;
    return { ...x, evento: a, titulo: !soloEnlace && x.titulo === de ? a : x.titulo };
  });
  return hayCambio ? recordarTitulosAnteriores(apuntes, lista) : apuntes;
}

// El nombre con el que hay que buscar una checklist: si lo que se pide ya no existe pero
// era el título anterior de un apunte cuya checklist sigue ahí, es esa (un envío de la
// oficina que se hizo antes del cambio de nombre no puede crear una checklist nueva con el
// nombre viejo).
//
// `fecha` (la del envío): la pista de un título anterior no caduca, y meses después otro
// evento puede llamarse igual. Si se sabe la fecha, solo se redirige cuando es la del
// mismo evento; si no, se deja que el envío cree el suyo.
export function destinoActual(nombre, archivo = {}, apuntes = [], fecha = "") {
  if (!nombre || Object.prototype.hasOwnProperty.call(archivo, nombre)) return nombre;
  const a = (apuntes || []).find(x => x && x.evento
    && Object.prototype.hasOwnProperty.call(archivo, x.evento)
    && titulosAnterioresDe(x.titulosAnteriores).includes(nombre)
    && (!fecha || x.fecha === fecha || archivo[x.evento]?.fechaEvento === fecha));
  return a ? a.evento : nombre;
}

// Une una lista traída de golpe (la hoja de pared, otro calendario) con la que ya
// había, SIN pisar nada: un id (fecha+título, ver idDeApunte) que ya existiera se
// descarta de los nuevos y gana el que ya estaba. Lo usa "Traer" (Traer.jsx) cuando el
// calendario ya no está vacío — pegar de más nunca puede sustituir un apunte que
// alguien ya haya editado a mano (personal asignado, notas, hora...).
export function mezclaApuntes(existentes, nuevos) {
  const yaEstan = new Set(existentes.map(a => a.id));
  return nuevos.filter(a => !yaEstan.has(a.id));
}

// Descarta lo que no vale y quita repetidos, quedándose con el último de cada id: dos
// dispositivos pueden haber tocado el mismo apunte.
export function saneaLista(lista) {
  if (!Array.isArray(lista)) return [];
  const porId = new Map();
  for (const bruto of lista) {
    const a = saneaApunte(bruto);
    if (a) porId.set(a.id, a);
  }
  return [...porId.values()].sort((x, y) => x.fecha.localeCompare(y.fecha) || x.titulo.localeCompare(y.titulo));
}

// ¿Dicen lo mismo dos listas ya saneadas? Se compara campo a campo y no por referencia:
// cada foto de Firestore trae objetos nuevos aunque no haya cambiado nada, y hay muchas
// —cada escritura propia dispara la suya, dos veces (local y confirmada)—. Sin esto, el
// calendario repintaba la rejilla entera cada vez que alguien tocaba un apunte, y con
// 250 apuntes eso son 35 casillas rehechas para nada.
//
// Van saneadas y ordenadas por saneaLista, así que basta con recorrerlas en paralelo:
// no hace falta ordenar ni indexar otra vez.
export function mismaLista(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x === y) continue;
    if (!x || !y) return false;
    const claves = Object.keys(x);
    if (claves.length !== Object.keys(y).length) return false;
    for (const k of claves) {
      // Los asignados son un objeto dentro del apunte: se compara su contenido, que es
      // corto y de una sola capa. Comparándolo por referencia esto no serviría de nada.
      if (x[k] && y[k] && typeof x[k] === "object") {
        if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) return false;
      } else if (x[k] !== y[k]) return false;
    }
  }
  return true;
}

// Todos los días que ocupa un apunte. Uno normal ocupa uno; unas vacaciones de tres
// semanas ocupan veintiuno, y tienen que pintarse en los veintiuno o no sirven de nada.
function diasDelApunte(apunte) {
  const desde = aFecha(apunte.fecha);
  if (!desde) return [];
  const hasta = apunte.hasta ? aFecha(apunte.hasta) : desde;
  const dias = [];
  // Tope de seguridad: un rango absurdo (por un dedazo en el año) no puede generar
  // cientos de miles de días y dejar la pantalla colgada.
  for (let f = new Date(desde); f <= hasta && dias.length < 400; f.setDate(f.getDate() + 1)) dias.push(aISO(f));
  return dias;
}

// Qué apuntes caen en cada día, listo para pintar el mes. Devuelve un mapa
// "2026-09-13" → [apuntes], con los eventos delante: en una casilla con una boda y unas
// vacaciones, lo que hay que ver primero es la boda.
export function porDia(apuntes) {
  const mapa = {};
  for (const a of apuntes) {
    for (const dia of diasDelApunte(a)) (mapa[dia] ||= []).push(a);
  }
  for (const dia of Object.keys(mapa)) {
    mapa[dia].sort((x, y) => (esTipoEvento(y.tipo) ? 1 : 0) - (esTipoEvento(x.tipo) ? 1 : 0));
  }
  return mapa;
}

// Cuando dos apuntes del mismo día se llaman exactamente igual ("Camión Covey" dos
// veces, dos furgonetas el mismo día...) se ven idénticos en el chip del mes: no hay
// forma de saber que son dos cosas distintas sin abrir el día uno a uno. Aquí se
// numeran SOLO los que de verdad se repiten (comparando el título tal cual); el resto
// no se toca, así un día sin repetidos se ve exactamente igual que siempre.
export function numeraRepetidos(lista) {
  const porTitulo = {};
  for (const a of lista) (porTitulo[a.titulo] ||= []).push(a);
  const numero = {};
  for (const grupo of Object.values(porTitulo)) {
    if (grupo.length > 1) grupo.forEach((a, i) => { numero[a.id] = i + 1; });
  }
  return numero;
}

// Lo que viene: los eventos de los próximos N días, ordenados por lo que queda. Solo
// eventos — las vacaciones y los días cerrados no son cosas que haya que preparar, se
// cruzan aparte para avisar de que falta gente.
// Uno de varios días (`hasta`) sigue aquí mientras dura, con `enCurso` y `faltan` 0: antes
// desaparecía en cuanto pasaba su primer día, con el rodaje todavía en marcha.
export function aVistaProxima(apuntes, { dias = DIAS_ANTICIPACION, hoy = new Date() } = {}) {
  return apuntes
    .filter(a => esTipoEvento(a.tipo))
    .map(a => {
      const empieza = diasHasta(a.fecha, hoy);
      // Nunca antes de empezar: un `hasta` anterior a la fecha (sin sanear) lo escondería
      const acaba = Math.max((a.hasta ? diasHasta(a.hasta, hoy) : null) ?? empieza, empieza ?? 0);
      if (empieza === null || acaba < 0 || empieza > dias) return null;
      return empieza < 0 ? { ...a, faltan: 0, enCurso: true } : { ...a, faltan: empieza };
    })
    .filter(Boolean)
    .sort((x, y) => x.faltan - y.faltan || x.titulo.localeCompare(y.titulo));
}

// Qué apuntes toca convertir en evento de la app. Solo los que se acercan y no lo son
// ya: sin la marca "evento" se volverían a crear en cada apertura del calendario y
// acabarías con veinte copias de la misma boda. Lo que ya ha empezado tampoco: como
// antes, solo lo que está por venir.
export function apuntesPorPromover(apuntes, { dias = DIAS_ANTICIPACION, hoy = new Date() } = {}) {
  return aVistaProxima(apuntes, { dias, hoy }).filter(a => !a.evento && !a.enCurso);
}

// De un apunte a una checklist recién empezada. Es el puente entre las dos apps: aquí
// se decide qué sabe ya el calendario y no hay que volver a teclear.
//
// Devuelve un objeto INCOMPLETO a propósito, y eso es lo importante: la checklist lee
// cada campo con "?? valor por defecto", así que todo lo que no venga aquí arranca como
// en una checklist nueva de cero. Devolver un estado completo obligaría a copiar aquí
// cincuenta valores que ya viven allí, y a mantenerlos sincronizados para siempre.
//
// Lo que NO se hereda, aunque se sepa: la gente asignada. En el calendario es la
// previsión de turnos y coste; en la checklist, "numCamareros" es un número que mueve
// cantidades de material. Colarlo sería cambiar cuánta comida se carga por lo que
// alguien apuntó como horario.
// Qué checklists hay que crear de los eventos que ya se acercan, y cuáles NO.
//
// Pura, sin React ni Firestore, a propósito: aquí vive la única decisión de todo esto
// que puede destrozar trabajo —crear encima de una checklist que ya existe— y esa hay
// que poder probarla en milisegundos y en todos sus casos, no a ojo por el navegador.
//
// Devuelve:
//   nuevas   { nombre: estado }        lo que hay que añadir al archivo
//   enlaces  [{ id, nombre, nueva }]   qué apunte queda pegado a qué evento
export function checklistsPorCrear(apuntes, archivo = {}, opciones = {}) {
  const nuevas = {};
  const enlaces = [];
  const hay = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
  aVistaProxima(apuntes, opciones)
    // Los que no tienen checklist... y también los que la tienen ROTA. Un apunte
    // enlazado con un evento que ya no está en el archivo (lo borraron) es peor que uno
    // sin enlazar: el calendario cree que esa boda está montada, así que no la vuelve a
    // crear nunca; la oficina no la ve en su desplegable del formulario; y el botón
    // "Abrir" lleva a un evento que no existe. Se vuelve a contar como pendiente y con
    // eso se cura sola.
    //
    // Lo que ya pasó no se resucita: aVistaProxima solo deja lo que está por venir, así
    // que borrar la checklist de una boda de hace un mes para hacer limpieza no la trae
    // de vuelta. Lo que ya ha empezado (un rodaje en curso), tampoco.
    .filter(a => !a.enCurso)
    .filter(a => !a.evento || !hay(archivo, a.evento))
    .forEach(a => {
    const estado = estadoDesdeApunte(a);
    if (!estado) return;
    // Sin id no se puede enlazar, y un enlace sin id es peor que ninguno: quien lo
    // aplique buscará el apunte por un id vacío, eso coincide con TODOS los que
    // tampoco lo tengan, y acaba marcando media lista con el nombre equivocado. Pasó
    // en la prueba de arranque: se marcó una boda de dentro de dos meses. Lo normal es
    // que venga puesto (saneaLista lo pone), pero de esto no se avisa: se rompe callado.
    if (!a.id) return;
    // El cliente de todos los años ("Cena de Navidad Empresa X") se llama igual cada
    // vez: si la del archivo es de otra fecha lejana, es la del año pasado, y enlazar con
    // ella abría su checklist con sus checks. Esta va aparte, con el año en el nombre.
    // Unos pocos días de diferencia siguen siendo el mismo evento (uno de dos días, o
    // una fecha que se movió).
    const delArchivo = hay(archivo, estado.nombreEvento) ? archivo[estado.nombreEvento] : null;
    const otraFecha = delArchivo && aFecha(delArchivo.fechaEvento)
      && Math.abs(diasHasta(a.fecha, aFecha(delArchivo.fechaEvento))) > DIAS_MISMO_EVENTO;
    if (otraFecha) estado.nombreEvento = `${estado.nombreEvento} ${a.fecha.slice(0, 4)}`;
    const nombre = estado.nombreEvento;
    // Si ya hay un evento guardado con ese nombre NO se toca. Puede llevar media
    // checklist montada y sus checks hechos, y sobrescribirla con una recién nacida es
    // justo el fallo que no se puede permitir. Se enlaza el apunte con ella y ya.
    // También se mira en "nuevas": dos apuntes que se llamen igual dentro de la misma
    // tanda son un evento, no dos.
    const yaEsta = hay(archivo, nombre) || hay(nuevas, nombre);
    if (!yaEsta) nuevas[nombre] = estado;
    enlaces.push({ id: a.id, nombre, nueva: !yaEsta });
  });
  return { nuevas, enlaces };
}

export function estadoDesdeApunte(apunte) {
  const a = saneaApunte(apunte);
  // Unas vacaciones o una recogida no son un evento: no hay checklist que empezar
  if (!a || !esTipoEvento(a.tipo)) return null;
  // La marca de "esto lo ha creado el calendario y le falta lo suyo". Sin ella, una
  // checklist recién nacida se ve EXACTAMENTE igual que una que alguien ha terminado:
  // mismo aspecto, mismos valores por defecto, y ninguna pista de que el pax que se lee
  // es el de fábrica. Cargar un camión con eso es el fallo caro de todo esto.
  const estado = { evento: a.tipo, nombreEvento: a.titulo, fechaEvento: a.fecha, sinConfigurar: true };
  if (a.hora) estado.horaInicio = a.hora;
  if (a.sitio) estado.ubicacion = a.sitio;
  if (a.pax) estado.pax = a.pax;
  return estado;
}

// Dos eventos el mismo día. No es un error —pasa, y se hacen— pero es justo lo que hay
// que ver con tiempo, porque duplica la gente y el material que hace falta ese día.
export function choques(apuntes) {
  const mapa = porDia(apuntes.filter(a => esTipoEvento(a.tipo)));
  return Object.entries(mapa)
    .filter(([, del]) => del.length > 1)
    .map(([dia, del]) => ({ dia, apuntes: del }))
    .sort((x, y) => x.dia.localeCompare(y.dia));
}

// Quién NO está disponible un día. Cruzar esto con los choques es lo que convierte el
// calendario en algo que evita sustos: "el 10 tienes dos bodas y Fulanita está de
// vacaciones" es un aviso que hoy no da nadie.
export function ausentesEn(apuntes, dia) {
  const mapa = porDia(apuntes.filter(a => a.tipo === "vacaciones"));
  return (mapa[dia] || []).map(a => a.titulo);
}

// ─── LA REJILLA DEL MES ───────────────────────────────────────────────────────
// Las semanas de un mes, de lunes a domingo, con los huecos del principio y del final
// como null. La cuenta va aquí y no en la pantalla porque es donde se cometen los
// errores clásicos —el mes que empieza en domingo, febrero de un bisiesto— y aquí se
// comprueban con node en vez de mirando el calendario a ojo.
export function semanasDelMes(anio, mes) {
  const primero = new Date(anio, mes - 1, 1);
  // getDay() cuenta desde el domingo; aquí la semana empieza en lunes, como el
  // calendario de pared y como se lee en España.
  const hueco = (primero.getDay() + 6) % 7;
  const dias = new Date(anio, mes, 0).getDate();
  const celdas = [...Array(hueco).fill(null), ...Array.from({ length: dias }, (_, i) => aISO(new Date(anio, mes - 1, i + 1)))];
  while (celdas.length % 7) celdas.push(null);
  return Array.from({ length: celdas.length / 7 }, (_, s) => celdas.slice(s * 7, s * 7 + 7));
}

export const NOMBRE_MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const INICIAL_DIA = ["L", "M", "X", "J", "V", "S", "D"];

// ─── EL EQUIPO ────────────────────────────────────────────────────────────────
// Quién puede estar de vacaciones o librar. Sin esta lista no se puede avisar de que
// un día hay dos bodas y falta gente, que es la mitad de la gracia del calendario.
//
// En la hoja de pared cada uno se apunta como le sale: "VACAS FULANITA", "VACAS FULA",
// "LIBRA FULI", "Vacas Fulanita". Los apodos van aquí para que todo eso caiga en la
// misma persona en vez de crear cuatro fantasmas distintos.
// VA VACÍO EN EL CÓDIGO A PROPÓSITO. El repositorio es público, y los nombres de la
// plantilla con sus vacaciones son datos personales de gente real: eso vive en
// Firestore, junto al calendario, y se configura desde la app.
//
// Aquí solo queda la FORMA que tiene que tener:
//   [{ nombre: "Fulanita", apodos: ["fulanita", "fula"] }]
// Los apodos son para que "VACAS FULA" y "Vacas Fulanita" caigan en la misma persona
// en vez de crear dos fantasmas distintos.
export const EQUIPO = [];

const sinAcentos = (s) => sinTildes(String(s));

// Saca la persona de un texto suelto. Se busca por palabras completas y no por trozos:
// con "contiene" a secas, un apodo de dos letras como "fu" cazaba dentro de "Fulgencio"
// y de "Furgoneta", y media hoja se habría convertido en vacaciones de quien tuviera el
// apodo más corto.
//
// Se prueban los apodos de más largo a más corto para que "fulanita" gane a "fu" y no
// dependa del orden en que estén escritos arriba.
export function personaDeTexto(texto, equipo = EQUIPO) {
  const palabras = enPalabras(texto);
  let mejor = null;
  for (const p of equipo) {
    for (const apodo of p.apodos) {
      if (apodo.length > (mejor ? mejor.largo : 0) && contieneSeguidas(palabras, enPalabras(apodo))) {
        mejor = { nombre: p.nombre, largo: apodo.length };
      }
    }
  }
  return mejor ? mejor.nombre : null;
}

const enPalabras = (t) => sinAcentos(t).split(/[^a-z0-9]+/).filter(Boolean);

// ¿Están estas palabras seguidas dentro de aquellas? Un apodo de una palabra es el caso
// de siempre; uno de varias ("ana maria") hace falta porque un nombre compuesto no cabe
// en una sola palabra, y buscándolo palabra a palabra no se encontraba NUNCA: se podía
// configurar a Ana María en el equipo y sus vacaciones no se le asignaban jamás, sin
// que nada avisara de que no funcionaba.
function contieneSeguidas(donde, que) {
  if (!que.length || que.length > donde.length) return false;
  for (let i = 0; i <= donde.length - que.length; i++) {
    if (que.every((w, j) => donde[i + j] === w)) return true;
  }
  return false;
}

// Quién queda para trabajar un día: el equipo menos quien esté de vacaciones. Es lo que
// convierte "el 10 hay dos bodas" en "el 10 hay dos bodas y solo estáis tres".
export function disponiblesEn(apuntes, dia, equipo = EQUIPO) {
  const fuera = new Set(ausentesEn(apuntes, dia).map(t => personaDeTexto(t, equipo) || t));
  return equipo.map(p => p.nombre).filter(n => !fuera.has(n));
}

// Limpia la lista del equipo que llega de la nube. Un nombre basta; los apodos son
// opcionales y sirven para que "VACAS FULA" y "Vacas Fulanita" caigan en la misma
// persona. Si no se ponen, se usa el propio nombre en minúsculas.
export function saneaEquipo(lista) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  const limpio = [];
  for (const p of lista) {
    const nombre = typeof p === "string" ? p.trim() : (p && typeof p.nombre === "string" ? p.nombre.trim() : "");
    if (!nombre || vistos.has(nombre.toLowerCase())) continue;
    vistos.add(nombre.toLowerCase());
    const apodos = Array.isArray(p && p.apodos)
      ? [...new Set(p.apodos.map(a => String(a).trim().toLowerCase()).filter(Boolean))]
      : [];
    // El nombre siempre vale como apodo: si no, "Fulanita" no se reconocería a sí misma
    const suyo = sinTildes(nombre);
    limpio.push({ nombre, apodos: [...new Set([suyo, ...apodos])] });
  }
  return limpio;
}

// ─── LOS TURNOS ───────────────────────────────────────────────────────────────
// A qué hora entra cada uno, a partir de la hora del banquete. Los números salen de
// contar los horarios reales de la hoja de costes por evento:
//
//   Sala      6,0 · 6,0 · 6,0 · 6,5 horas antes del banquete. La constancia es tal que
//             se puede proponer el turno con solo saber la hora de sentar a la gente.
//   Logística más repartido, de entrar a la vez que sala hasta 2,5h antes. Se toma una
//             hora por delante de sala, que es lo que sale de descontar los casos raros
//             (uno marca las 2:00, que o es carga de la noche anterior o es un error).
//
// Se devuelve null cuando no hay hora: es mejor no enseñar turno que enseñar uno
// inventado, porque de esto cuelga a qué hora se levanta la gente.
const HORAS_ANTES_SALA = 6;
const HORAS_ANTES_LOGISTICA = 7;

export function turnosDe(apunte, antesSala = HORAS_ANTES_SALA, antesLogistica = HORAS_ANTES_LOGISTICA) {
  const minutos = enMinutos(apunte && apunte.hora);
  if (minutos === null) return null;
  return {
    banquete: apunte.hora,
    sala: enReloj(minutos - antesSala * 60),
    logistica: enReloj(minutos - antesLogistica * 60),
    // Si el turno cae en el día anterior hay que decirlo: "entrar a las 20:00" con el
    // evento a las 2:00 es la víspera, y quien lo lea tiene que saberlo.
    salaVispera: minutos - antesSala * 60 < 0,
    logisticaVispera: minutos - antesLogistica * 60 < 0,
  };
}
