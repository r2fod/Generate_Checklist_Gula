// ─── GUION DEL FORMULARIO ──────────────────────────────────────────────────────
// Lo que se le pregunta a la oficina y a qué campo de la app va cada respuesta.
//
// Dos reglas que gobiernan todo esto:
//
//   1. El formulario NO calcula nada. Solo recoge respuestas y las traduce a los
//      mismos campos que rellenarías tú a mano. La checklist la siguen generando
//      buildChecklistBoda / Cumpleanos / Produccion, sin enterarse de que existe
//      este fichero.
//   2. Solo se pregunta lo que ellas pueden saber. Lo que sale del pax o de la fecha
//      (paella, cafetera, camareros, bandejas, verano...) y lo que es decisión de
//      logística (plancha de gas, jarras, aguas pequeñas, personal, tarifas) NO se
//      pregunta: se queda con su valor por defecto y lo ajustas al confirmar el
//      envío. Lo que sí se pregunta aunque no sea "del cliente" es lo que ARRASTRA
//      UNA RECOGIDA (sillas, armario caliente, mobiliario, carpas, generador,
//      flores, minutas): si eso no viaja, la app carga el material y nadie va a
//      buscarlo.
//
// Cada pregunta lleva:
//   id        · clave con la que se guarda la respuesta
//   tipo      · cómo se pinta (ver Formulario.jsx)
//   texto     · la pregunta, con sus palabras
//   nota      · aclaración pequeña debajo, cuando la respuesta tiene consecuencias
//   soloEn    · tipos de evento en los que aplica (vacío = todos)
//   opciones  · para las de elegir
//   noSe      · si admite "No lo sé" (por defecto sí; el id se guarda como null)

import { carpasRecomendadas, carpasPorAlquilar, paxDelDiaGrande, CARPAS_EN_ALMACEN } from "../carpas.js";
import { paellasPorPax, tallaPorPax } from "../paella.js";
import {
  ALQUILERES, PROVEEDORES_VEHICULO, SIN_ALQUILER_VEHICULO, esDecisionVehiculo, proponeSegundoCamion,
} from "../alquileres.js";

// La gente que manda para el material. En un rodaje es el día de más gente (el equipo
// se monta una vez); en el resto, los adultos. Sirve para proponer números, no para
// calcular la checklist: eso lo sigue haciendo la app con sus propios campos.
const paxDeLaGente = (r = {}) =>
  (r.tipo === "produccion" ? paxDelDiaGrande(r.dias) : parseInt(r.adultos, 10) || 0);

export const TIPOS_EVENTO = [
  { valor: "boda", texto: "Boda" },
  { valor: "comunion", texto: "Comunión o bautizo" },
  { valor: "corporativo", texto: "Evento de empresa" },
  { valor: "cumpleanos", texto: "Cumpleaños" },
  { valor: "produccion", texto: "Producción o rodaje" },
];

const CON_BARRA = ["boda", "comunion", "corporativo", "cumpleanos"];
const OPCIONES_VEHICULO = [
  { valor: SIN_ALQUILER_VEHICULO, texto: "No hace falta" },
  ...PROVEEDORES_VEHICULO.map(proveedor => ({ valor: proveedor, texto: `Alquilar con ${proveedor}` })),
];

// Si van platos: ni comiendo de pie todo en bandeja, ni con "no llevamos platos".
// Sin contestar, sí (es lo normal).
const hayPlatos = (r = {}) => r.servicio !== "bandeja"
  && !(Array.isArray(r.distinto) && r.distinto.includes("sinPlatos"));

// Mismo número que TRONAS_EN_ALMACEN en checklist-generadores.js, repetido por lo mismo
// que GASTROS_MINIMO (ver "cuantosGastros"): importar de ahí metería el motor entero en
// el formulario. Si cambia, se cambia en los dos sitios.
const TRONAS_EN_ALMACEN = 3;
// Las barbacoas del almacén, por tipo. Mismo reparto que BARBACOAS en
// checklist-generadores.js (repetido por lo mismo que las tronas).
const BARBACOAS_EN_ALMACEN = { ladrillo: 2, redonda: 3, rectangular: 1 };
const avisoAlmacen = (hay) => (n) => (n > hay
  ? `Tenemos ${hay}: ${n - hay === 1 ? "falta 1" : `faltan ${n - hay}`}, hay que conseguirlas.`
  : "");

// Mismo valor que GASTROS_MINIMO en checklist-generadores.js — ver el porqué de la
// duplicación en la pregunta "cuantosGastros", más abajo.
const GASTROS_MINIMO = 4;

// El orden de aquí abajo es solo el recorrido del formulario — se agrupa por tema
// (el sitio, la barra, la cocina...) para no saltar de un tema a otro y volver más
// tarde. NINGÚN otro fichero depende de este orden: aRespuestasDeLaApp() lee cada
// respuesta por su id, y Formulario.jsx navega el array con preguntas[paso] y
// findIndex(id), nunca con una posición fija. Reordenar aquí es seguro para la
// checklist — lo único que hay que respetar son las dependencias `si:` (una
// pregunta condicional tiene que seguir viniendo DESPUÉS de la que necesita:
// tamanoPaella/cuantasPaellas después de menu, entrantePersonas después de
// entrante, estiloPlatoPostre después de estiloPlato, hielo después de
// congelador, bebidaAparte/cristaleria después de coctel/copas, queDobla después de
// menu, coctelLleva después de coctel). numBarras ya no depende de coctel/copas: se
// pregunta siempre.
//
// El recorrido: quién y cuándo → el sitio → el cóctel → la barra → lo que se come
// (menú, paella, entrante, café) → la cocina → lo presupuestado → lo distinto → mesa
// y vajilla → lo que hay que ir a buscar → lo que hay que imprimir → el cierre.
export const PREGUNTAS = [
  // ── Quién y cuándo ─────────────────────────────────────────────────────────
  {
    id: "tipo", tipo: "opciones", texto: "¿Qué tipo de evento es?",
    opciones: TIPOS_EVENTO, noSe: false,
  },
  {
    id: "nombreYsitio", tipo: "textos", texto: "¿Cómo lo llamamos y dónde es?",
    // Sin nombre, a logística le llega un "Evento sin nombre" y no sabe de qué habla
    noSe: false,
    falta: (r) => (!r.nombre || !r.nombre.trim()) && "Ponle un nombre, aunque sea provisional.",
    campos: [
      { id: "nombre", etiqueta: "Nombre del evento", ejemplo: "Boda de Ana y Luis" },
      { id: "sitio", etiqueta: "Sitio", ejemplo: "Finca La Alquería", sugerencias: "sitiosRecientes" },
    ],
  },
  {
    id: "cuando", tipo: "cuando", texto: "¿Qué día y a qué hora?",
    nota: "La hora de fin la usa logística para cuadrar los horarios del equipo.",
    // Sin día no se pueden calcular las recogidas (flores, minutas, alquileres), que
    // es justo lo que hace que alguien vaya a buscarlas a tiempo
    noSe: false,
    falta: (r) => !r.fecha && "Pon el día del evento: sin él no se pueden preparar las recogidas.",
  },
  {
    id: "gente", tipo: "numeros", texto: "¿Cuánta gente?",
    // El staff (cocina, refuerzo, proveedores que comen) no son invitados, pero están
    // ahí y beben agua y usan vasos: la app los cuenta aparte, con los camareros.
    // Las tronas no se preguntaban: la checklist cargaba una por niño, y un niño de diez
    // años no come en trona. Aquí se dicen las que hacen falta de verdad (los bebés), y
    // sin decirlo no va ninguna. En el almacén hay 3: si piden más, se avisa ya.
    nota: "El staff son los que están trabajando y no van en el número de invitados. Tronas, solo las de los bebés (si no hace falta ninguna, en blanco).",
    campos: [
      { id: "adultos", etiqueta: "Adultos", uno: "adulto", min: 0 },
      { id: "ninos", etiqueta: "Niños", uno: "niño", min: 0 },
      {
        id: "tronas", etiqueta: "Tronas", uno: "trona", min: 0,
        aviso: (n) => (n > TRONAS_EN_ALMACEN
          ? `Tenemos ${TRONAS_EN_ALMACEN}: ${n - TRONAS_EN_ALMACEN === 1 ? "falta 1" : `faltan ${n - TRONAS_EN_ALMACEN}`}, hay que conseguirlas.`
          : ""),
      },
      { id: "staff", etiqueta: "Staff", min: 0 },
    ],
    soloEn: ["boda", "comunion", "corporativo", "cumpleanos"],
  },
  {
    id: "dias", tipo: "dias", texto: "¿Cuántos días y cuánta gente cada día?",
    nota: "El equipo se calcula para el día de más gente y la comida para la suma de todos.",
    soloEn: ["produccion"],
  },


  // ── El sitio y su mobiliario de exterior ──────────────────────────────────
  {
    // Antes se preguntaba si había sombra, que es preguntar por el problema en vez de
    // por lo que hay que cargar. Ahora se pregunta por las carpas y se propone el
    // número que sale de la gente, que se puede cambiar: quien rellena esto no tiene
    // por qué saber la cuenta, pero sí sabe si el sitio pide más o menos. Antes solo
    // se preguntaba en producción (sitio al aire libre por defecto); en el resto es la
    // excepción (finca con nave o interior), pero cuando hace falta es la misma cuenta
    // — paxDeLaGente ya sabe qué pax usar según el tipo (día grande en rodajes, los
    // adultos en el resto), así que no hace falta reinventar nada aquí.
    id: "carpas", tipo: "opciones", texto: "¿Hacen falta carpas?",
    nota: (r) => {
      const pax = paxDeLaGente(r);
      if (!pax) return `Tenemos ${CARPAS_EN_ALMACEN} en el almacén; de las que falten se avisa para alquilarlas.`;
      return `Con ${pax} personas salen ${carpasRecomendadas(pax)} (una cada 12 de pie, más la del buffet y la del camión). Se puede cambiar.`;
    },
    opciones: [
      { valor: "no", texto: "No hacen falta" },
      {
        valor: "si", texto: "Sí",
        conNumero: "¿Cuántas?",
        campoNumero: "numCarpas",
        sugerido: (r) => carpasRecomendadas(paxDeLaGente(r)),
        // Lo que pase de las del almacén hay que alquilarlo, y eso se dice aquí en vez
        // de descubrirlo el día del evento
        avisoNumero: (n) => (carpasPorAlquilar(n) > 0
          ? `Tenemos ${CARPAS_EN_ALMACEN}: hay que alquilar ${carpasPorAlquilar(n)} a Support On Set, con su recogida.`
          : `Caben en el almacén (tenemos ${CARPAS_EN_ALMACEN}), no hay que alquilar ninguna.`),
      },
    ],
  },
  {
    // Mobiliario de exterior nuevo, sin nada que reutilizar y sin fórmula propia por
    // pax (a diferencia de las carpas, aquí no hay un "uno cada X" fiable): la
    // cantidad la pone quien ha visto el sitio, así que sin número se deja en blanco
    // en la checklist en vez de inventar una.
    id: "parabanes", tipo: "opciones", texto: "¿Hacen falta parabanes?",
    opciones: [
      { valor: "no", texto: "No hacen falta" },
      { valor: "si", texto: "Sí", conNumero: "¿Cuántos?", campoNumero: "numParabanes" },
    ],
  },
  {
    id: "generador", tipo: "opciones", texto: "¿Alquilar generador?",
    nota: `Si hace falta, pídelo a ${ALQUILERES.generador.proveedor} (SOS), con su recogida y devolución.`,
    opciones: [{ valor: "si", texto: "Sí" }, { valor: "no", texto: "No hace falta" }],
    soloEn: ["produccion"],
  },
  {
    id: "sillas", tipo: "opciones", texto: "¿Las sillas quién las pone?",
    // Cuántas no se pregunta: salen del pax. A quién se alquilan sí, porque cada
    // proveedor es una recogida distinta y es lo único que la app no puede deducir.
    //
    // En un rodaje TAMBIÉN se pregunta. Antes se daba por supuesto que eran nuestras y
    // ni se preguntaba: el formulario forzaba "Nuestras" al aplicar el envío, así que
    // si en la app habías puesto un alquiler te lo borraba, y con él su recogida.
    nota: "Si las alquilamos, se crea sola su recogida y su devolución.",
    opciones: [
      { valor: "finca", texto: "Las pone el sitio" },
      { valor: "Dealde", texto: "Las alquilamos a Dealde" },
      { valor: "Carvillo", texto: "Las alquilamos a Carvillo" },
      { valor: "Nuestras", texto: "Llevamos las nuestras" },
    ],
    soloEn: [...CON_BARRA, "produccion"],
  },
  {
    id: "tipoMesa", tipo: "opciones", texto: "¿Cómo son las mesas donde come la gente?",
    // Cuántas no se pregunta: salen del pax. De qué tipo sí, porque las redondas no son
    // nuestras y cada alquiler es una recogida — y porque entran más comensales por
    // mesa, así que el número cambia.
    //
    // Las de cocina y las de las barras van aparte y son siempre nuestras rectangulares
    // de 1,80: eso no se pregunta porque no cambia nunca.
    nota: "Las redondas son de alquiler: se crea sola su recogida y su devolución. Las de cocina y barras van aparte, siempre de 1,8m.",
    opciones: [
      { valor: "Rectangular 1,8m", texto: "Las nuestras, rectangulares de 1,8m" },
      { valor: "Redonda 1,5m", texto: "Redondas de 1,5m (alquiler)" },
      { valor: "Redonda 1,8m", texto: "Redondas de 1,8m (alquiler)" },
      { valor: "Redonda 2m", texto: "Redondas de 2m (alquiler)" },
    ],
    soloEn: [...CON_BARRA, "produccion"],
  },

  // ── El cóctel ──────────────────────────────────────────────────────────────
  {
    id: "coctel", tipo: "horas", texto: "¿Hay cóctel o aperitivo? ¿Cuántas horas?",
    soloEn: CON_BARRA,
  },
  {
    // Lo que se sirve en el cóctel y pide su propia pieza. El chupito de cristal estaba
    // dentro de "¿Lleva entrante?", con la comida, y es del cóctel; la cuchara de
    // porcelana de los canapés no se preguntaba en ningún sitio. Cuántos vasos y
    // cucharas salen de la gente: aquí solo se dice qué va. Lo que no está en la lista
    // va en "Añadir más", cada cosa con cuántas van por persona, y llega a la checklist
    // como un item más (ver itemsDelEnvio).
    id: "coctelLleva", tipo: "marcar", texto: "¿Qué se sirve en el cóctel?",
    nota: "Los vasos y las cucharas salen de la gente. Lo que no esté aquí, en «Añadir más».",
    opciones: [
      { valor: "chupito", texto: "Chupitos en vaso de cristal" },
      { valor: "cuchara", texto: "Canapés en cuchara de porcelana", conNumero: "¿Cuántos canapés distintos en cuchara?", campoNumero: "numCucharasPorcelana" },
      {
        valor: "otro", texto: "Añadir más", conLista: true, campoLista: "coctelOtros",
        listaEjemplo: "Ej: vasitos", listaNumero: "¿Cuántos por persona?",
        listaClave: "porPersona", listaSufijo: " por persona",
      },
    ],
    soloEn: CON_BARRA,
    // Sin cóctel no hay nada que servir en él; con "No lo sé" sí se pregunta
    si: (r) => r.coctel !== 0,
  },

  // ── La barra ───────────────────────────────────────────────────────────────
  {
    id: "copas", tipo: "horas", texto: "¿Hay barra libre de copas? ¿Cuántas horas?",
    soloEn: CON_BARRA,
  },
  {
    // Con barra libre (cóctel o copas) la respuesta es obvia: la bebida y la
    // cristalería las pone Gula, así que no hace falta preguntar — se calculan
    // solas. Esto solo tiene sentido SIN barra libre, que es cuando de verdad puede
    // ser que el cliente/la finca traiga su propia bebida.
    id: "bebidaAparte", tipo: "opciones", texto: "¿La bebida la trae el cliente/la finca, o la sirve Gula?",
    nota: "Si la trae el cliente, no se calculan refrescos ni alcohol — el agua del personal no se toca, esa es aparte.",
    opciones: [
      { valor: "no", texto: "La sirve Gula" },
      { valor: "si", texto: "La trae el cliente/la finca" },
    ],
    soloEn: CON_BARRA,
    si: (r) => !(Number(r.coctel) > 0) && !(Number(r.copas) > 0),
  },
  {
    // Independiente de si hay barra libre a propósito: puede que no haya cóctel ni
    // copas y aun así se sirva vino/agua/cava con la comida (cristalería de mesa,
    // no de barra). Pero con barra libre la respuesta es obvia (hace falta sí o sí),
    // así que solo se pregunta cuando NO hay barra — igual que "bebidaAparte".
    id: "cristaleria", tipo: "opciones", texto: "¿Llevamos cristalería?",
    nota: "Sin barra libre puede que aun así se sirva vino o agua con la comida — o que no haga falta ni un vaso.",
    opciones: [
      { valor: "si", texto: "Sí" },
      { valor: "no", texto: "No hace falta" },
    ],
    soloEn: CON_BARRA,
    si: (r) => !(Number(r.coctel) > 0) && !(Number(r.copas) > 0),
  },
  {
    // Con esto se calculan las mesas altas (2 por barra, 4 si son 100 pax o más) en
    // vez de una fórmula fija por pax. Antes solo se preguntaba con barra libre de
    // verdad — pero hay eventos sin barra (el cliente trae su bebida) que igual llevan
    // mesas altas y cristalería (checklist-generadores.js ya lo respeta: sin barra,
    // esto manda igual si se contesta). Por eso ya no lleva `si:`: se pregunta siempre
    // en los tipos con barra, la haya montado o no.
    id: "numBarras", tipo: "opciones", texto: "¿Cuántas barras hacen falta?",
    nota: "2 mesas de 1,8m por barra (<100 pax) o 4 si son 100 pax o más. Se pregunta aunque no haya barra libre: puede que igual llevéis barra y mesas altas.",
    opciones: [
      { valor: 1, texto: "1 barra" },
      { valor: 2, texto: "2 barras" },
      {
        valor: "otras", texto: "Otro número",
        conNumero: "¿Cuántas barras?",
        campoNumero: "numBarrasOtras",
        sugerido: (r) => (paxDeLaGente(r) >= 100 ? 2 : 1),
      },
    ],
    // No CON_BARRA a secas: "Mesa alta" solo lo calcula buildChecklistBoda (boda,
    // comunión y corporativo comparten ese generador) — en cumpleaños contestar esto
    // no movía nada de la checklist.
    soloEn: ["boda", "comunion", "corporativo"],
  },
  {
    // Brindis, barriles y aguas pequeñas iban en "¿Está presupuestado algo de esto?",
    // mezclados con la barbacoa y el jamonero, muchas pantallas después de la barra.
    // Son de la barra: se preguntan con ella. Los envíos de antes los traen en
    // "extras" y respuestasAlDia() los pasa aquí.
    id: "barraLleva", tipo: "marcar", texto: "¿Qué más lleva la barra?",
    nota: "Si no lleva nada de esto, se deja sin marcar.",
    opciones: [
      { valor: "brindis", texto: "Brindis con cava" },
      // Cuántos barriles: hasta ahora se daba por hecho que era uno. Los dos comparten
      // campoNumero (la checklist solo soporta UN tamaño de barril a la vez, ver
      // tamanoBarril en checklist-generadores.js) — "excluye" evita marcar los dos a la
      // vez, que antes perdía en silencio cuál de los dos tamaños era el real.
      { valor: "barril30", texto: "Barril de cerveza de 30L", conNumero: "¿Cuántos?", campoNumero: "numBarriles", excluye: ["barril50"] },
      { valor: "barril50", texto: "Barril de cerveza de 50L", conNumero: "¿Cuántos?", campoNumero: "numBarriles", excluye: ["barril30"] },
      // El interruptor real que enseña la línea "Aguas pequeñas (33cl)" en la checklist
      // (llevaAguasPequenas) no lo preguntaba nadie: en un banquete se quedaba siempre
      // apagado salvo que alguien se acordara de tocarlo a mano en la app. En producción
      // esto no hace falta: las aguas pequeñas van siempre (ver "aguaPequena", abajo).
      { valor: "aguasPequenas", texto: "Aguas pequeñas (botellines individuales)" },
    ],
    soloEn: CON_BARRA,
  },
  {
    // En un rodaje las aguas pequeñas van siempre (son el agua de beber de todo el
    // día): lo que cambia es el envase, y eso lo sabe quien lo ha presupuestado.
    id: "aguaPequena", tipo: "opciones", texto: "Las aguas pequeñas, ¿de qué son?",
    nota: "En un rodaje van siempre; esto es solo el envase.",
    opciones: [
      { valor: "Plástico", texto: "De plástico" },
      { valor: "Cartón", texto: "De cartón" },
    ],
    soloEn: ["produccion"],
  },

  // ── Cómo se come y el menú ─────────────────────────────────────────────────
  {
    // También en producción: buildChecklistProduccion ya sabe ocultar platos/hondos/
    // metálicos con soloBandeja (opts.soloBandeja), pero nadie podía contestarlo desde
    // el formulario — un rodaje se quedaba siempre con lo que ya tuviera la app. Aquí
    // el ratio de camareros no se toca (ver aRespuestasDeLaApp): producción ya tiene
    // el suyo propio (1 cada 20, leerRatios().produccion), y el 25/12 de un banquete
    // sentado no pinta nada en un rodaje.
    id: "servicio", tipo: "opciones", texto: "¿Cómo se come?",
    nota: "Si es todo en bandeja no se cargan platos de ningún tipo, solo bandejas y cubiertos.",
    opciones: [
      { valor: "sentados", texto: "Sentados, con platos" },
      { valor: "bandeja", texto: "De pie, todo en bandeja" },
    ],
    soloEn: [...CON_BARRA, "produccion"],
  },
  {
    id: "menu", tipo: "marcar", texto: "¿Qué lleva el menú?",
    // "Primero + segundo" dobla platos siempre, y cubiertos/cristalería según se
    // conteste en la pregunta de seguimiento "queDobla" (justo debajo). Es para
    // cuando se sirven LOS DOS platos a cada invitado, uno detrás de otro — no para
    // un menú que simplemente deja elegir uno entre dos opciones (eso no dobla nada,
    // cada invitado come un plato).
    nota: "\"Primero + segundo\" es cuando se sirven los DOS a todo el mundo (dos pases seguidos): dobla el plato siempre, y cubiertos/cristalería según se conteste después. Si el menú solo deja elegir uno de los dos, no marques esto.",
    opciones: [
      { valor: "paella", texto: "Paella" },
      // Cuántas sartenes parisiene, que no es lo mismo un frito que tres a la vez: cada
      // una lleva su difusor, su trípode y su bombona, y la app se quedaba siempre en una.
      { valor: "frito", texto: "Algo frito", conNumero: "¿Cuántas sartenes parisiene?", campoNumero: "numFrituras" },
      { valor: "dosPlatos", texto: "Primero + segundo (se sirven los dos)", soloEn: CON_BARRA },
    ],
  },
  {
    // Cubiertos SIEMPRE doblan con "primero + segundo" (premarcado, editable); la
    // cristalería normalmente NO — la misma copa se rellena durante toda la comida,
    // así que sale sin marcar por defecto, pero se puede marcar si hace falta.
    id: "queDobla", tipo: "marcar", texto: "¿Qué se dobla?",
    nota: "Los cubiertos ya vienen marcados (lo normal). La cristalería no suele doblar —se rellena la misma copa—, márcala si hace falta.",
    opciones: [
      { valor: "tenedor", texto: "Tenedor" },
      { valor: "cuchillo", texto: "Cuchillo" },
      { valor: "cuchara", texto: "Cuchara" },
      { valor: "vino", texto: "Copa de vino" },
      { valor: "agua", texto: "Vaso de agua" },
      { valor: "cava", texto: "Copa de cava" },
    ],
    porDefecto: ["tenedor", "cuchillo", "cuchara"],
    soloEn: CON_BARRA,
    si: (r) => Array.isArray(r.menu) && r.menu.includes("dosPlatos"),
  },
  {
    // Justo detrás del menú (y de "qué se dobla"): quien acaba de marcar la paella es
    // quien sabe de qué tamaño y cuántas, y después el entrante y el café cierran lo
    // que se come. Antes iba detrás del café y se preguntaba la paella tres pantallas
    // después de haberla marcado.
    //
    // La talla salía sola del pax (hasta 40 pequeña, hasta 80 mediana, y grande de ahí
    // para arriba) y nunca se preguntaba. Pero el pax no lo sabe todo: con el mismo
    // número de gente cocina puede querer una talla u otra según el arroz y el sitio,
    // y eso lo sabe quien lo ha hablado con el cliente.
    id: "tamanoPaella", tipo: "opciones", texto: "La paella, ¿de qué tamaño?",
    nota: (r) => {
      const pax = paxDeLaGente(r);
      return pax
        ? `Con ${pax} personas saldría ${tallaPorPax(pax)}. Solo hay que tocarlo si cocina quiere otra.`
        : "Si no lo sabes, se pone la que salga según la gente.";
    },
    opciones: [
      { valor: "Auto", texto: "La que salga según la gente" },
      { valor: "Pequeña", texto: "Pequeña" },
      { valor: "Mediana", texto: "Mediana" },
      { valor: "Grande", texto: "Grande" },
    ],
    si: (r) => Array.isArray(r.menu) && r.menu.includes("paella"),
  },
  {
    // Y cuántas. La cuenta de la app es una cada 30 personas, pero hay menús en los que
    // se prefieren dos medianas a una grande (o al revés, y se hacen dos pases con la
    // misma). El número arrastra paletas, difusores, trípodes, paravientos y bombonas,
    // así que decirlo aquí evita cargar de menos.
    id: "cuantasPaellas", tipo: "opciones", texto: "¿Cuántas paellas se hacen?",
    nota: (r) => {
      const pax = paxDeLaGente(r);
      return pax
        ? `Con ${pax} personas salen ${paellasPorPax(pax, r.tipo)} (una cada 30). Cada una lleva su paleta, su trípode y su bombona.`
        : "Cada paella lleva su paleta, su trípode y su bombona.";
    },
    opciones: [
      { valor: "auto", texto: "Las que salgan según la gente" },
      {
        valor: "otras", texto: "Otro número",
        conNumero: "¿Cuántas?",
        campoNumero: "numPaellas",
        sugerido: (r) => paellasPorPax(paxDeLaGente(r), r.tipo) || 1,
      },
    ],
    si: (r) => Array.isArray(r.menu) && r.menu.includes("paella"),
  },

  {
    // Los entrantes NO son excluyentes: hay menús que llevan individual y para
    // compartir a la vez. Antes esta pregunta obligaba a elegir uno y se perdía el
    // otro. Muchas veces tampoco es un entrante para compartir, son dos: por eso
    // lleva su número, y cada uno multiplica sus platos.
    id: "entrante", tipo: "marcar", texto: "¿Lleva entrante?",
    // "Individual" no es un caso raro de "para compartir" (no tiene sentido elegir
    // "compartir" para decir que NO se comparte): es su propio botón, con ratio 1
    // fijo y sin preguntar nada más después — antes había que marcar "compartir" y
    // esperar a la siguiente pantalla para decir "en realidad es individual".
    // El de chupito ya no está aquí: es del cóctel (coctelLleva).
    nota: "Puede llevar los dos a la vez: individual y para compartir entre varios.",
    opciones: [
      { valor: "individual", texto: "Individual (un plato por persona)", conNumero: "¿Cuántos entrantes distintos?" },
      { valor: "compartir", texto: "Para compartir (varias personas por plato)", conNumero: "¿Cuántos entrantes distintos?" },
    ],
    soloEn: CON_BARRA,
  },
  {
    // Solo si hay entrante para compartir: es lo que decide cuántos platos extra se
    // cargan (un plato cada 3 personas no es lo mismo que cada 4).
    id: "entrantePersonas", tipo: "opciones", texto: "El entrante para compartir, ¿cada cuántas personas?",
    // "Individual" no es un caso raro que tocara meter en "Otro número" escribiendo un
    // 1: pasa bastante — el "compartir" era para llevar la cuenta de cuántos entrantes
    // distintos hay, no que tengan que repartirse entre varios comensales.
    opciones: [
      { valor: 1, texto: "Individual (un plato por persona)" },
      { valor: 3, texto: "Un plato cada 3 personas" },
      { valor: 4, texto: "Un plato cada 4 personas" },
      {
        valor: "otras", texto: "Otro número",
        conNumero: "¿Cada cuántas personas?",
        campoNumero: "entrantePersonasOtras",
        sugerido: () => 3,
      },
    ],
    soloEn: CON_BARRA,
    si: (r) => Array.isArray(r.entrante) && r.entrante.includes("compartir"),
  },
  // El café se calculaba SIEMPRE para invitados, sin preguntar: en un evento donde
  // el cliente no lo pide (o ya lleva el suyo) sobraba cafetera, tazas y cápsulas
  // enteras. Aplica a los cinco tipos de evento porque los cinco llevan café — el
  // "no" no lo quita del todo: el equipo siempre tiene su cafetera de mantenimiento
  // aparte (ver aRespuestasDeLaApp/calcCafe), esto solo decide si además se sirve
  // a los invitados.
  {
    id: "cafe", tipo: "opciones", texto: "El café, ¿es para los invitados o solo para el personal?",
    opciones: [
      { valor: "invitados", texto: "Para los invitados" },
      { valor: "personal", texto: "Solo para el personal" },
    ],
  },
  {
    // La cafetera era lo único de la configuración que el formulario no preguntaba: el
    // evento se quedaba con la Nespresso aunque fueran 300 invitados. Todas son
    // nuestras: 4 Nespresso y 1 de bar con cápsulas, y 1 grande con cargas de unos 100
    // cafés de café molido. La nota recomienda con la gente: una Nespresso cada 50 (la
    // checklist lleva las que hagan falta) y, si no llegan las 3 libres (la cuarta va
    // al personal), la grande. Solo si hay café para los invitados: el del personal
    // lleva siempre su propia Nespresso.
    id: "cafetera", tipo: "opciones", texto: "¿Con qué cafetera?",
    nota: (r) => {
      const pax = paxDeLaGente(r);
      const n = Math.ceil(pax / 50);
      const cuales = n <= 1 ? "basta una Nespresso" : n <= 3 ? `irían ${n} Nespresso` : `mejor la grande (${Math.ceil(pax / 100)} cargas)`;
      const cafes = pax ? `Con ${pax} personas salen unos ${Math.round(pax * 2.2)} cafés: ${cuales}. ` : "";
      return `${cafes}Tenemos 4 Nespresso y 1 de bar, con cápsulas, y 1 grande con café molido (cargas de unos 100 cafés). Con cualquiera, el personal lleva su Nespresso aparte.`;
    },
    opciones: [
      { valor: "Nespresso", texto: "Nespresso (una cada 50 personas)" },
      { valor: "Bar", texto: "De bar (portátil, con cápsulas)" },
      { valor: "Grande", texto: "La grande (industrial, café molido)" },
    ],
    si: (r) => r.cafe === "invitados",
  },
  // ── Cocina y equipamiento ──────────────────────────────────────────────────
  {
    // Mismas palabras que los selectores de la app, para que lo que contesten se pueda
    // poner tal cual sin traducir nada por el camino.
    id: "nevera", tipo: "opciones", texto: "¿Qué nevera hace falta?",
    opciones: [
      { valor: "Mediana", texto: "Mediana" },
      { valor: "Grande", texto: "Grande" },
      { valor: "No lleva", texto: "No lleva" },
    ],
  },
  {
    id: "congelador", tipo: "opciones", texto: "¿Y congelador?",
    opciones: [
      { valor: "Mediana", texto: "Mediano" },
      { valor: "Grande", texto: "Grande" },
      { valor: "No lleva", texto: "No lleva" },
    ],
  },
  {
    // Antes el hielo se cargaba siempre, sin preguntar: en un sitio que ya lo da o
    // en un evento que no lo necesita, sobraban kilos, bolsas y taxis enteros. Pero
    // si SÍ se lleva congelador no hace falta ni preguntarlo: no tiene sentido llevar
    // congelador y no querer hielo, así que la pregunta solo sale sin congelador.
    id: "hielo", tipo: "opciones", texto: "¿Llevamos hielo?",
    nota: "Si el sitio ya lo da, o no hace falta, di que no: así no se carga ni un taxi de más.",
    opciones: [
      { valor: "si", texto: "Sí" },
      { valor: "no", texto: "No hace falta" },
    ],
    si: (r) => r.congelador === "No lleva",
  },
  {
    id: "horno", tipo: "opciones", texto: "¿Qué horno hace falta?",
    opciones: [
      { valor: "Pequeño", texto: "Pequeño" },
      { valor: "Grande", texto: "Grande" },
      { valor: "Ambos", texto: "Los dos" },
      { valor: "No lleva", texto: "No lleva" },
    ],
  },
  {
    // Era una casilla entre lo presupuestado ("Barbacoa") que cargaba UNA grande y
    // ya está. Ahora se pregunta aparte, y si la lleva, cuántas de cada una de las que
    // hay: van con su carbón, su leña y sus pastillas de encender.
    id: "barbacoa", tipo: "opciones", texto: "¿Lleva barbacoa?",
    nota: "Si la lleva, van con su carbón, su leña y las pastillas de encender.",
    opciones: [
      { valor: "no", texto: "No lleva" },
      { valor: "si", texto: "Sí" },
    ],
    soloEn: ["boda", "comunion", "corporativo"],
  },
  {
    id: "barbacoasCuantas", tipo: "numeros", texto: "¿Cuántas barbacoas de cada una?",
    nota: "Tenemos 2 grandes de ladrillo, 3 pequeñas redondas y 1 pequeña rectangular (las pequeñas, metálicas).",
    campos: [
      { id: "barbacoasLadrillo", etiqueta: "Grandes de ladrillo", uno: "grande de ladrillo", min: 0, aviso: avisoAlmacen(BARBACOAS_EN_ALMACEN.ladrillo) },
      { id: "barbacoasRedondas", etiqueta: "Pequeñas redondas", uno: "pequeña redonda", min: 0, aviso: avisoAlmacen(BARBACOAS_EN_ALMACEN.redonda) },
      { id: "barbacoasRectangular", etiqueta: "Pequeña rectangular", varios: "pequeñas rectangulares", min: 0, aviso: avisoAlmacen(BARBACOAS_EN_ALMACEN.rectangular) },
    ],
    soloEn: ["boda", "comunion", "corporativo"],
    si: (r) => r.barbacoa === "si",
  },
  {
    // Es alquiler de Dealde, así que no basta con cargarlo: hay que ir a buscarlo y
    // devolverlo. Al marcarlo se crea su recogida sola. En un rodaje no se lleva.
    id: "armarioCaliente", tipo: "opciones", texto: "¿Lleva armario caliente?",
    nota: "Se alquila a Dealde: se crea sola su recogida y su devolución.",
    opciones: [
      { valor: "si", texto: "Sí" },
      { valor: "no", texto: "No lleva" },
    ],
    soloEn: CON_BARRA,
  },
  {
    // En producción ya se cargan solas (automáticas por pax, sin preguntar): son
    // rodajes largos donde el pase siempre se mantiene caliente. En el resto de
    // eventos no se cargaba ninguna, ni se preguntaba: se echaban en falta en el
    // servicio y no había forma de que el formulario avisara.
    id: "mesasCalientes", tipo: "opciones", texto: "¿Lleva mesas calientes?",
    nota: "Para mantener el pase caliente hasta que se sirve. 1 por cada ~40 pax.",
    opciones: [
      { valor: "si", texto: "Sí" },
      { valor: "no", texto: "No lleva" },
    ],
    soloEn: CON_BARRA,
  },
  {
    // Antes se dejaba en blanco para que cocina lo apuntara a mano; ahora sale con un
    // mínimo de serie y aquí se puede subir si el menú lleva más. Cumpleaños no usa
    // gastros (todo va en bandejas) y producción los calcula solo, por chafer.
    //
    // El número (4) se repite a mano en vez de importarse de GASTROS_MINIMO
    // (checklist-generadores.js): ese fichero es el motor de cálculo entero de la
    // checklist, con sus propias dependencias pesadas, y el formulario es una app
    // aparte (otra carpeta, otro manifest de PWA) — importar de ahí aunque sea solo
    // una constante mete el motor entero en el bundle del formulario. Si el mínimo
    // cambia, se cambia en los dos sitios.
    id: "cuantosGastros", tipo: "opciones", texto: "¿Cuántos gastros hacen falta?",
    nota: `Lo de siempre son ${GASTROS_MINIMO}. Se puede subir si el menú lleva más.`,
    opciones: [
      { valor: "auto", texto: `Los de siempre (${GASTROS_MINIMO})` },
      {
        valor: "otros", texto: "Otro número",
        conNumero: "¿Cuántos?",
        campoNumero: "numGastros",
        sugerido: () => GASTROS_MINIMO,
      },
    ],
    soloEn: ["boda", "comunion", "corporativo"],
  },

  // ── Lo que se haya presupuestado ───────────────────────────────────────────
  {
    id: "extras", tipo: "marcar", texto: "¿Está presupuestado algo de esto?",
    // Brindis, barriles y aguas pequeñas ya no van aquí: son de la barra (barraLleva)
    opciones: [
      { valor: "chillout", texto: "Chill out", conNumero: "¿Cuántos?", soloEn: CON_BARRA },
      // Van aquí y no en una pregunta propia: son cosas que se presupuestan, y así no
      // se añade otra pantalla a un formulario que ya tiene quince
      { valor: "jarras", texto: "Jarras de cristal en mesa", soloEn: ["boda", "comunion", "corporativo"] },
      // La barbacoa tiene su propia pregunta (barbacoa / barbacoasCuantas), en la cocina
      // El mobiliario de alquiler tiene su propia pregunta (mobiliarioAlquiler): aquí
      // era solo un sí/no que no dejaba decir qué es ni a quién se le alquila.
      { valor: "palomitera", texto: "Palomitera", soloEn: CON_BARRA },
      { valor: "desayuno", texto: "Desayuno o recena", soloEn: CON_BARRA },
      // Estaba en "¿Qué lleva el menú?", junto a la paella y el frito, pero no es
      // comida del menú: es un servicio que se presupuesta aparte y que carga platos
      // extra de postre — igual que el desayuno, justo aquí arriba (mismo cálculo en
      // checklist-generadores.js: platosPostreExtra suma jamonero + tarta + desayuno).
      { valor: "jamonero", texto: "Jamonero", soloEn: CON_BARRA },
    ],
  },
  {
    // Antes era una casilla suelta dentro de "extras": marcaba sí/no pero no dejaba
    // decir qué mobiliario es, y el proveedor estaba fijo a Event Style en el motor
    // de alquileres (alquileres.js). Con pantalla propia (como flores/minutas) se
    // puede decir qué es, a quién se le alquila si no es Event Style, y adjuntar la
    // hoja del alquiler para tener registro.
    id: "mobiliarioAlquiler", tipo: "opciones", texto: "¿Lleva mobiliario extra de alquiler?",
    nota: "Mesas altas, sofás, barra... Si no dices proveedor, se alquila a Event Style, como siempre.",
    opciones: [
      { valor: "no", texto: "No lleva" },
      {
        valor: "si", texto: "Sí",
        conCampos: [
          { sufijo: "Que", etiqueta: "¿Qué mobiliario?", ejemplo: "Mesas altas, sofás, barra..." },
          { sufijo: "Proveedor", etiqueta: "¿A quién se le alquila? (vacío = Event Style)", ejemplo: "Event Style" },
        ],
        conArchivo: { sufijo: "Archivo", etiqueta: "Sube la hoja del alquiler o hazle una foto" },
      },
    ],
    soloEn: CON_BARRA,
  },
  {
    // Cajón de sastre para alquileres sueltos que no tengan ya su propia pregunta
    // (sillas, armario caliente, mobiliario, carpas...): vajilla especial,
    // decoración, sonido... Mismo patrón que el mobiliario —qué, a quién, y la hoja
    // del alquiler si hace falta tener registro— para no inventar una pregunta nueva
    // por cada cosa suelta que pueda presupuestarse.
    id: "otroAlquiler", tipo: "opciones", texto: "¿Algo más presupuestado como alquiler?",
    nota: "Vajilla especial, decoración, sonido... lo que no tenga ya su propia pregunta arriba.",
    opciones: [
      { valor: "no", texto: "No hay nada más" },
      {
        valor: "si", texto: "Sí",
        conCampos: [
          { sufijo: "Que", etiqueta: "¿Qué es?", ejemplo: "Vajilla especial, altavoces..." },
          { sufijo: "Proveedor", etiqueta: "¿A quién se le alquila?", ejemplo: "Nombre del proveedor" },
        ],
        conArchivo: { sufijo: "Archivo", etiqueta: "Sube la hoja del alquiler o hazle una foto" },
      },
    ],
  },
  {
    // Antes era texto libre a las notas, sin mover ni un número de la checklist:
    // decir "buffet de quesos" no cargaba ninguna mesa. Ahora es marcado múltiple
    // con su número de mesas cada uno (mismo patrón que chillout/barril30/barril50
    // dentro de "extras"), y ese total sí llega a la checklist como Mesas de
    // buffet. "Otro" no lleva descripción propia: para eso está el comentario
    // libre de la propia pregunta (+ ¿algo más que aclarar aquí?). Va aquí, junto
    // a "extras" y no en el cierre: es lo mismo, presupuestado que mueve un número
    // real de la checklist, no una excepción suelta como excepcionesMesa.
    id: "buffets", tipo: "marcar", texto: "¿Lleva buffet(s) aparte del servicio principal?",
    nota: "Cada uno con sus mesas — una por defecto, se puede subir.",
    opciones: [
      { valor: "quesos", texto: "Buffet de quesos", conNumero: "¿Cuántas mesas?" },
      { valor: "dulce", texto: "Mesa dulce / candy bar", conNumero: "¿Cuántas mesas?" },
      { valor: "ibericos", texto: "Ibéricos", conNumero: "¿Cuántas mesas?" },
      { valor: "croquetas", texto: "Croquetas / frito", conNumero: "¿Cuántas mesas?" },
      { valor: "fruta", texto: "Fruta", conNumero: "¿Cuántas mesas?" },
      // Un corner de vermut se bebe aparte del aperitivo: suma su propio vermut (ver
      // llevaCornerVermut en checklist-generadores.js), no solo la mesa
      { valor: "vermut", texto: "Corner de vermut", conNumero: "¿Cuántas mesas?", soloEn: CON_BARRA },
      // Y el de Aperol: su cava, su Aperol y su agua con gas (llevaCornerAperol)
      { valor: "aperol", texto: "Corner de Aperol", conNumero: "¿Cuántas mesas?", soloEn: CON_BARRA },
      // "Otro" no es UN buffet más: son los que no están en la lista (gildas, un
      // photocall de gin-tonics...) y pueden ser varios distintos el mismo evento, cada
      // uno con su propio nombre y sus propias mesas — por eso lleva lista, no número.
      { valor: "otro", texto: "Otro", conLista: true, campoLista: "buffetsOtros" },
    ],
  },
  {
    // Los buffets solo cargaban sus mesas: si se come de ellos en plato, esos platos no
    // estaban en ningún sitio. Van con los de postre (plato pequeño), igual que los del
    // jamonero o la tarta. En un rodaje no se pregunta: ahí el buffet ES el servicio y
    // sus platos ya salen de la gente.
    id: "buffetPlatos", tipo: "opciones", texto: "¿Los buffets llevan platos?",
    nota: "Platos pequeños, de los de postre. Si se coge con la mano o en servilleta, no hacen falta.",
    opciones: [
      { valor: "no", texto: "No hacen falta" },
      {
        valor: "si", texto: "Sí, platos pequeños",
        conNumero: "¿Cuántos por persona?",
        campoNumero: "platosBuffetPorPersona",
        sugerido: () => 1,
      },
    ],
    soloEn: CON_BARRA,
    si: (r) => Array.isArray(r.buffets) && r.buffets.length > 0,
  },

  // ── Lo que se sale de lo normal ────────────────────────────────────────────
  // Platos, platos de postre, cubiertos y bandejas mixtas van SIEMPRE salvo que se diga
  // lo contrario, y la plancha de gas no va salvo que se diga que sí. El formulario no
  // preguntaba por nada de esto, así que un evento creado desde aquí se quedaba con esos
  // valores sin que nadie los hubiera confirmado — y no había forma de decir que esta
  // boda concreta va sin cubiertos, o con bandejas solo de plata.
  //
  // Va en UNA pantalla de casillas y no en cuatro preguntas a propósito: la respuesta es
  // "lo de siempre" en casi todos los eventos, y el formulario ya son más de veinte
  // pantallas para una boda. Cuatro preguntas más cuya respuesta no cambia nunca es la
  // mejor forma de que se empiece a contestar sin leer.
  {
    id: "distinto", tipo: "marcar", texto: "¿Algo distinto de lo normal?",
    nota: "Sin marcar nada va lo de siempre: platos, platos de postre, cubiertos y bandejas de los dos tipos.",
    opciones: [
      { valor: "sinPlatos", texto: "No llevamos platos" },
      { valor: "sinPlatosPostre", texto: "No llevamos platos de postre" },
      { valor: "sinCubiertos", texto: "No llevamos cubiertos" },
      // La plancha solo en banquetes: un rodaje no la lee, y enseñar una casilla que no
      // hace nada es peor que no enseñarla.
      { valor: "planchaGas", texto: "Lleva plancha de gas", conNumero: "¿Cuántas?", campoNumero: "numPlanchasGas", soloEn: CON_BARRA },
      // Las bandejas no son un sí/no sino una elección de tres. Marcando una va esa;
      // sin marcar ninguna —o marcando las dos, que es llevar de los dos tipos— quedan
      // mixtas, que es lo de siempre. Así entra aquí en vez de gastar otra pantalla.
      { valor: "bandejasMadera", texto: "Bandejas solo de madera" },
      { valor: "bandejasPlata", texto: "Bandejas solo de plata" },
    ],
    // En todos los tipos: un rodaje también carga platos, cubiertos y bandejas.
  },

  // ── Mantelería y vajilla ───────────────────────────────────────────────────
  // Cuántos manteles lo calcula la app por las mesas: aquí solo se elige de cuáles.
  {
    id: "manteles", tipo: "opciones", texto: "¿De qué color los manteles?",
    nota: "Cuántos hacen falta lo calcula la app; esto es solo el color.",
    opciones: [
      { valor: "Beige", texto: "Beige" },
      { valor: "Negros", texto: "Negros" },
      {
        valor: "Ambos", texto: "De los dos",
        conNumero: "¿Qué parte en beige? (%)",
        campoNumero: "porcentajeBeige",
        sugerido: () => 50,
        avisoNumero: (n) => `${n}% beige y ${100 - Math.min(100, Math.max(0, n))}% negros, repartiendo el total que salga.`,
      },
    ],
  },
  {
    // En una boda van siempre de tela, así que ahí no se pregunta
    id: "servilletasTela", tipo: "opciones", texto: "¿Servilletas de tela?",
    nota: "Si no, van de papel.",
    opciones: [
      { valor: "si", texto: "Sí, de tela" },
      { valor: "no", texto: "No, de papel" },
    ],
    soloEn: ["comunion", "corporativo", "cumpleanos", "produccion"],
  },
  {
    // Se elige de una lista y no se escribe libre a propósito: el nombre del plato
    // sale tal cual en la checklist y ES la identidad del item, así que "blanco",
    // "blancos" y "el blanco liso" serían tres cosas distintas y cada corrección
    // perdería las marcas de carga.
    // Solo si hay platos: comiendo de pie en bandeja, o con "no llevamos platos", la
    // pregunta no cambiaba nada y era una pantalla de más.
    id: "estiloPlato", tipo: "opciones", texto: "¿Qué plato lleva?",
    opciones: [
      { valor: "Blanco liso", texto: "Blanco liso" },
      { valor: "Relieve blanco", texto: "Relieve blanco" },
      { valor: "Verde", texto: "Verde" },
      { valor: "Metálico", texto: "Metálico" },
      {
        valor: "Otro", texto: "Otro (escribirlo)",
        conCampos: [{ sufijo: "Cual", etiqueta: "¿Cuál?", ejemplo: "Pizarra, madera..." }],
      },
    ],
    soloEn: CON_BARRA,
    si: (r) => hayPlatos(r),
  },
  {
    // Solo si han dicho el plato principal: si no lo saben, tampoco van a saber el de
    // postre, y sería una pantalla de más.
    id: "estiloPlatoPostre", tipo: "opciones", texto: "¿Y el plato de postre?",
    opciones: [
      // Muchas veces el postre va en el MISMO plato que el principal (grande), no en
      // uno pequeño aparte — de ahí esta opción primero, en vez de forzar a repetir a
      // mano el mismo color/estilo que ya se contestó arriba.
      { valor: "Mismo que el principal", texto: "El mismo que el principal (no uno pequeño de postre)" },
      { valor: "Blanco", texto: "Blanco" },
      { valor: "Azul", texto: "Azul" },
      { valor: "Naranja", texto: "Naranja" },
      { valor: "Verde", texto: "Verde" },
      { valor: "Relieve blanco", texto: "Relieve blanco" },
      { valor: "Negro/gris", texto: "Negro o gris" },
      {
        valor: "Otro", texto: "Otro (escribirlo)",
        conCampos: [{ sufijo: "Cual", etiqueta: "¿Cuál?", ejemplo: "Pizarra, madera..." }],
      },
    ],
    soloEn: CON_BARRA,
    // Y el de postre, además, si no se ha dicho que no van platos de postre
    si: (r) => r.estiloPlato !== undefined && r.estiloPlato !== null && hayPlatos(r)
      && !(Array.isArray(r.distinto) && r.distinto.includes("sinPlatosPostre")),
  },
  {
    // La mesa de la tarta y sus platos se cargaban SIEMPRE en boda y comunión, hubiera
    // tarta o no; en un cumpleaños no se cargaba mesa ninguna; y la pala y el cuchillo
    // con los que se corta no se cargaban nunca en ningún sitio. Con esta pregunta la
    // mesa va donde hay tarta y no va donde no la hay. Va aquí, cerrando mantelería y
    // vajilla, y no junto a flores/minutas: a diferencia de esas dos, no genera
    // recogida (no tiene quién/fecha) — es una mesa más que montar, no un encargo que
    // ir a buscar.
    id: "tarta", tipo: "opciones", texto: "¿Lleva tarta?",
    nota: "Si la lleva, se carga su mesa redonda con la pala y el cuchillo.",
    opciones: [
      { valor: "si", texto: "Sí" },
      { valor: "no", texto: "No lleva" },
    ],
    soloEn: ["boda", "comunion", "corporativo", "cumpleanos"],
  },

  // ── Lo que hay que ir a buscar ─────────────────────────────────────────────
  // Flores y minutas no se cargan del almacén: alguien tiene que ir a recogerlas a
  // un sitio y un día concretos. Por eso no son un interruptor más, sino que crean
  // su recogida con su fecha, que es lo que luego avisa.
  {
    id: "flores", tipo: "opciones", texto: "¿Lleva flores?",
    nota: "Se añade a las recogidas con su día, para que no se quede nadie sin ir a por ellas.",
    opciones: [
      { valor: "no", texto: "No lleva" },
      {
        valor: "si", texto: "Sí",
        conCampos: [
          { sufijo: "Quien", etiqueta: "¿A quién se le piden?", ejemplo: "Floristería..." },
          { sufijo: "Fecha", etiqueta: "¿Qué día se recogen?", tipo: "date" },
        ],
      },
    ],
  },
  {
    id: "minutas", tipo: "opciones", texto: "¿Lleva minutas?",
    nota: "Igual que las flores: se añade a las recogidas con su día.",
    opciones: [
      { valor: "no", texto: "No lleva" },
      {
        valor: "si", texto: "Sí",
        conCampos: [
          { sufijo: "Quien", etiqueta: "¿Dónde se imprimen?", ejemplo: "Imprenta..." },
          { sufijo: "Fecha", etiqueta: "¿Qué día se recogen?", tipo: "date" },
        ],
      },
    ],
    // En un rodaje no se ponen minutas
    soloEn: CON_BARRA,
  },

  // ── Lo que hay que imprimir (rodajes) ──────────────────────────────────────
  // En un rodaje el menú se imprime y se ponen etiquetas: si el archivo no viaja con
  // los datos, acaba en un WhatsApp perdido y el día del rodaje no lo encuentra nadie.
  // Va dentro del propio envío, así que la foto se encoge antes de subirse.
  {
    id: "imprimirMenu", tipo: "opciones", texto: "¿Hay que imprimir el menú?",
    opciones: [
      { valor: "no", texto: "No hace falta" },
      {
        valor: "si", texto: "Sí",
        conArchivo: { sufijo: "Archivo", etiqueta: "Sube el menú o hazle una foto" },
      },
    ],
    soloEn: ["produccion"],
  },
  {
    id: "etiquetas", tipo: "opciones", texto: "¿Hay que imprimir etiquetas?",
    nota: "La imagen que va en la máquina de etiquetas.",
    opciones: [
      { valor: "no", texto: "No hace falta" },
      {
        valor: "si", texto: "Sí",
        conArchivo: { sufijo: "Archivo", etiqueta: "Sube la imagen o hazle una foto" },
      },
    ],
    soloEn: ["produccion"],
  },

  // ── Cierre ─────────────────────────────────────────────────────────────────
  {
    // Lo que hay que comprar (hielo, hielo seco, algo del súper) no es material de
    // almacén: alguien tiene que pasar a comprarlo. Va a Compras, que ya tiene su
    // aviso, en vez de perderse en las notas.
    id: "comprar", tipo: "texto-largo", texto: "¿Hay que comprar algo?",
    nota: "Hielo, refrescos concretos, algo del súper... Una cosa por línea.",
    campo: "comprar",
    ejemplo: "20 sacos de hielo\nHielo seco",
  },
  {
    // Las alergias iban dentro del cajón de "algo que tener en cuenta", entre la
    // petición del cliente y con quién hablar al llegar. Ahí se leen en diagonal y se
    // pierden, y son lo único de todo el formulario que puede acabar en un disgusto de
    // verdad. Con pantalla propia se contestan mirándolas.
    id: "alergias", tipo: "texto-largo", texto: "¿Hay alergias o intolerancias?",
    campo: "alergias",
    nota: "Cuántos comensales y de qué, si se sabe. Si no hay ninguna, se deja en blanco y se pasa.",
    ejemplo: "Ej: 2 celíacos, 1 alérgico al marisco en la mesa 4, 1 vegano...",
    noSe: false,
  },
  {
    // "Por mesa" no significa un editor mesa a mesa (dispararía la complejidad para
    // lo que es la excepción, no la norma): casillas con cuántas mesas afecta cada
    // una, que viajan a las notas del evento igual que antes en texto libre — sin
    // tocar el cálculo agregado por pax que ya existe, lo complementa. Antes era
    // "texto-largo" a mano ("cubiertos de pescado en la mesa 4..."), lo que se
    // escribiera ahí no se leía dos veces igual; con casillas se lee siempre igual
    // y con su número, mismo patrón que buffets/extras (marcar + conNumero).
    // "Doble tenedor"/"Doble cuchillo"/"Cristalería aparte" vivían aquí, pero eran
    // una excepción de mesa cuando en realidad el dueño quería el default de TODO el
    // evento — eso ya lo cubre "queDobla" (arriba, en el menú). Esto es solo para una
    // mesa CONCRETA que necesita algo que el resto no — el caso raro de "una mesa
    // suelta con doble cubierto" se resuelve editando la línea a mano en la app.
    id: "excepcionesMesa", tipo: "marcar", texto: "¿Alguna mesa necesita algo distinto de lo normal?",
    nota: "Marca lo que aplique y di en cuántas mesas. Si no hay ninguna excepción, se deja sin marcar.",
    opciones: [
      // En un rodaje no hay niños
      { valor: "menuInfantil", texto: "Menú infantil", conNumero: "Cantidad en mesa", soloEn: CON_BARRA },
      { valor: "otro", texto: "Otro", conNumero: "Cantidad en mesa" },
    ],
  },
  {
    id: "notas", tipo: "texto-largo", texto: "¿Algo más que haya que tener en cuenta?",
    campo: "notas",
    // Aquí acaba todo lo que no tiene pregunta propia. Se dicen ejemplos de verdad
    // porque un campo libre sin ejemplos se queda en blanco: alguna bebida suelta que
    // haya que añadir, o con quién hablar al llegar. Las alergias ya no salen en los
    // ejemplos: tienen su propia pantalla justo antes.
    nota: "Peticiones del cliente, alguna bebida que haya que añadir, con quién hablar en el sitio...",
    noSe: false,
  },
  // Los borradores guardan el número de paso: las preguntas nuevas van al final.
  {
    id: "segundoCamion", tipo: "opciones", texto: "¿Alquilar un segundo camión?",
    nota: "Para bodas de más de 80 invitados, valora si hará falta otro camión.",
    opciones: OPCIONES_VEHICULO,
    soloEn: ["boda"],
    si: r => proponeSegundoCamion("boda", r.adultos, r.ninos),
  },
  {
    id: "furgoAlquiler", tipo: "opciones", texto: "¿Alquilar una furgoneta?",
    nota: "Al elegir proveedor, se prepara la recogida y la devolución.",
    opciones: OPCIONES_VEHICULO,
    soloEn: ["produccion"],
  },
];

// Preguntas que le tocan a un tipo de evento. Algunas dependen de otra respuesta
// (`si`): preguntar por las carpas de alquiler cuando ni siquiera van carpas sería
// una pantalla de más, y este formulario se rellena de pie y con prisa.
export function preguntasDe(tipo, respuestas = null) {
  return PREGUNTAS.filter(p => {
    if (p.soloEn && !p.soloEn.includes(tipo)) return false;
    if (p.si && !(respuestas !== null && p.si(respuestas))) return false;
    // Una pregunta de elegir cuyas opciones no aplican a este tipo de evento sería
    // una pantalla en blanco: si a un rodaje no le toca ninguna de las opciones de
    // "¿está presupuestado algo de esto?", esa pregunta no existe para el rodaje.
    if ((p.tipo === "marcar" || p.tipo === "opciones") && p.id !== "tipo"
        && opcionesDe(p, tipo).length === 0) return false;
    return true;
  });
}

// Opciones de una pregunta de marcar, filtradas por tipo de evento
export function opcionesDe(pregunta, tipo) {
  return (pregunta.opciones || []).filter(o => !o.soloEn || o.soloEn.includes(tipo));
}

export const fmtFechaCorta = (iso) => {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
};

// Una respuesta en palabras. Lo usan las dos puntas: el repaso antes de enviar y la
// bandeja de la app, para que quien revisa el envío lea exactamente lo mismo que vio
// quien lo mandó. Vive aquí, con el guion, y no en una de las dos pantallas.
export function resumirRespuesta(p, r, tipo) {
  const v = r[p.id];
  if (p.tipo === "textos") return p.campos.map(c => r[c.id]).filter(Boolean).join(" · ") || "sin contestar";
  // Con 1, en singular ("1 trona", no "1 tronas"): `uno` y `varios` lo dicen cuando la
  // etiqueta no vale para los dos
  const nombre = (c, n) => (Number(n) === 1 ? c.uno : c.varios) || c.etiqueta.toLowerCase();
  if (p.tipo === "numeros") return p.campos.map(c => r[c.id] ? `${r[c.id]} ${nombre(c, r[c.id])}` : "").filter(Boolean).join(" · ") || "sin contestar";
  if (p.tipo === "cuando") return [fmtFechaCorta(r.fecha), r.horaInicio, r.horaFin && `a ${r.horaFin}`].filter(Boolean).join(" · ") || "sin contestar";
  if (p.tipo === "texto-largo") {
    const txt = r[p.campo || "notas"];
    return txt ? txt.replace(/\n+/g, " · ").slice(0, 70) : "nada";
  }
  if (p.tipo === "dias") {
    const d = (r.dias || []).filter(Boolean);
    return d.length ? `${d.join(" + ")} en ${d.length} días` : "sin contestar";
  }
  if (v === null || v === undefined) return "no lo sé";
  if (p.tipo === "horas") return v === 0 ? "no hay" : `${v}h`;
  if (p.tipo === "marcar") {
    if (!v.length) return "nada";
    // Con su número si lo lleva: "Algo frito (3)" dice lo que hay que cargar, "Algo
    // frito" a secas no, y esto es lo último que se lee antes de darle a enviar.
    return opcionesDe(p, tipo).filter(o => v.includes(o.valor)).flatMap(o => {
      // conLista es varias cosas distintas bajo la misma casilla (los "otro" de un
      // buffet: gildas, un rincón de gin-tonics...), cada una con su propio nombre —
      // por eso sale como varias líneas, no como una sola con un número.
      if (o.conLista) {
        return (Array.isArray(r[o.campoLista]) ? r[o.campoLista] : [])
          .filter(x => (x.nombre || "").trim())
          .map(x => `${x.nombre.trim()} (${x[o.listaClave || "mesas"] || 1}${o.listaSufijo || ""})`);
      }
      const n = o.conNumero ? r[o.campoNumero || `${o.valor}Numero`] : null;
      return [n ? `${o.texto} (${n})` : o.texto];
    }).join(", ");
  }
  const op = (p.id === "tipo" ? TIPOS_EVENTO : opcionesDe(p, tipo)).find(o => o.valor === v);
  if (!op) return String(v);
  // Las opciones que arrastran algo detrás se leen con ello: "Sí · Floristería X ·
  // 10 ago" dice bastante más que un "Sí" a secas.
  const extra = [];
  (op.conCampos || []).forEach(c => {
    const val = r[`${p.id}${c.sufijo}`];
    if (val) extra.push(c.tipo === "date" ? fmtFechaCorta(val) : val);
  });
  if (op.conArchivo) {
    const a = r[`${p.id}${op.conArchivo.sufijo}`];
    extra.push(a && a.datos ? (a.nombre || "archivo adjunto") : "sin archivo");
  }
  // Y las que llevan un número: en el repaso salía "Sí" a secas y no se veía si eran
  // 3 carpas o 11, que es justo lo que hay que repasar antes de mandarlo.
  if (op.conNumero) {
    const n = r[op.campoNumero || `${op.valor}Numero`];
    if (n) extra.push(String(n));
  }
  return extra.length ? `${op.texto} · ${extra.join(" · ")}` : op.texto;
}

// Cómo llamar a un envío en un aviso o en la bandeja: el evento al que ya está
// asociado si lo tiene, si no el nombre que puso quien rellenó el formulario, y si
// tampoco hay eso, un texto genérico — nunca vacío.
export function nombreDelEnvio(e) {
  return e.eventoDestino || (e.respuestas && e.respuestas.nombre) || "evento nuevo";
}

// El texto del aviso de WhatsApp cuando llega un envío nuevo o corregido: qué ha
// cambiado, y un resumen corto de quién/cuándo para reconocerlo sin abrir la bandeja.
export function textoAvisoEnvio(e) {
  const r = e.respuestas || {};
  const trozos = [];
  if (r.fecha) trozos.push(fmtFechaCorta(r.fecha));
  if (r.sitio) trozos.push(r.sitio);
  const gente = [r.adultos && `${r.adultos} adultos`, r.ninos && `${r.ninos} niños`, r.staff && `${r.staff} staff`]
    .filter(Boolean).join(" + ");
  if (gente) trozos.push(gente);
  const cabecera = e.corregido
    ? `Han CAMBIADO los datos de "${nombreDelEnvio(e)}"`
    : `Datos nuevos de "${nombreDelEnvio(e)}"`;
  return `${cabecera}${trozos.length ? `\n${trozos.join(" · ")}` : ""}\nEstá en el formulario, sin aplicar todavía.`;
}

// El envío entero en palabras, para la bandeja: pregunta y respuesta, en el orden en
// que se contestaron, marcando lo que se dejó sin contestar.
export function resumirEnvio(enviadas = {}) {
  const respuestas = respuestasAlDia(enviadas);
  const tipo = respuestas.tipo || "boda";
  return preguntasDe(tipo, respuestas).map(p => ({
    id: p.id,
    pregunta: p.texto,
    respuesta: resumirRespuesta(p, respuestas, tipo),
    sinContestar: respuestas[p.id] === undefined || respuestas[p.id] === null,
  }));
}

// ─── CON QUÉ RESPUESTAS SE EMPIEZA UN EVENTO DE LA LISTA ───────────────────────
// Las suyas (si esta oficina ya le mandó algo, vienen en respuestasPrevias) y su tipo,
// nombre, sitio y fecha. Del borrador, solo si es el MISMO evento (se sigue con él).
// Antes se mezclaba siempre con el borrador de lo último que se rellenó: una producción
// salía con el cóctel, las sillas y la gente de la boda anterior, y esas respuestas se
// mandaban con ella ("ya no hace las preguntas correctas según el tipo", el dueño).
export function respuestasAlElegir(evento, borrador = {}, eventoDelBorrador = null) {
  const base = (evento.eventoDestino ?? evento.nombre) === eventoDelBorrador ? borrador : {};
  return {
    ...base,
    ...respuestasAlDia(evento.respuestasPrevias || {}),
    tipo: evento.tipo, nombre: evento.nombre, sitio: evento.sitio, fecha: evento.fecha,
  };
}

// ─── RESPUESTAS DE ANTES DE LA SECCIÓN DEL CÓCTEL ──────────────────────────────
// El chupito iba dentro de "entrante", y el brindis, los barriles y las aguas
// pequeñas dentro de "extras". Un envío o un borrador de entonces se pasa a las
// preguntas de ahora, para que diga lo mismo que decía y el formulario lo enseñe en
// su sitio. Lo usan aRespuestasDeLaApp y Formulario.jsx al cargar unas respuestas.
const DE_LA_BARRA = ["brindis", "barril30", "barril50", "aguasPequenas"];
export function respuestasAlDia(r = {}) {
  const s = { ...r };
  // Con "entrante" contestado, el chupito (marcado o no) ya estaba dicho: se pasa
  // tal cual, y así aplicar un envío viejo sin chupito lo sigue quitando
  if (Array.isArray(r.entrante) && r.coctelLleva === undefined) {
    s.coctelLleva = r.entrante.includes("chupito") ? ["chupito"] : [];
  }
  if (Array.isArray(r.entrante)) s.entrante = r.entrante.filter(v => v !== "chupito");
  if (Array.isArray(r.extras) && r.barraLleva === undefined) {
    s.barraLleva = r.extras.filter(v => DE_LA_BARRA.includes(v));
  }
  if (Array.isArray(r.extras)) s.extras = r.extras.filter(v => !DE_LA_BARRA.includes(v));
  // La barbacoa también era una casilla de "extras": contestado eso, ya estaba dicha
  if (Array.isArray(r.extras) && r.barbacoa === undefined) s.barbacoa = r.extras.includes("barbacoa") ? "si" : "no";
  if (Array.isArray(s.extras)) s.extras = s.extras.filter(v => v !== "barbacoa");
  return s;
}

// ─── RESPUESTAS → CONFIGURACIÓN DE LA APP ──────────────────────────────────────
// Devuelve SOLO los campos que se han contestado. Lo que quede sin respuesta (o
// contestado con "No lo sé") no aparece, así el evento se queda con el valor por
// defecto de la app y tú lo ajustas al confirmarlo.
export function aRespuestasDeLaApp(respuestas = {}) {
  const r = respuestasAlDia(respuestas);
  const marcado = (id, v) => Array.isArray(r[id]) && r[id].includes(v);
  const puesto = (v) => v !== undefined && v !== null && v !== "";
  const estado = {};
  const pon = (campo, valor) => { if (puesto(valor)) estado[campo] = valor; };

  const tipo = r.tipo || "boda";
  pon("evento", r.tipo);
  pon("nombreEvento", r.nombre);
  pon("ubicacion", r.sitio);
  pon("fechaEvento", r.fecha);
  pon("horaInicio", r.horaInicio);
  // La hora de FIN no es un campo del evento: en la app el horario vive en el equipo de
  // logística, persona a persona, y eso no lo decide la oficina. Viaja en el envío y la
  // bandeja la enseña para cuadrar el equipo al aceptarlo, pero no se escribe sola.
  // Las alergias van las primeras y marcadas dentro de las notas del evento, no en un
  // campo aparte: así salen solas en la hoja, en el Word y en el texto de WhatsApp, que
  // es por donde le llegan a quien está en el sitio. Y van arriba porque una alergia
  // leída después de servir no sirve de nada.
  const alergias = (r.alergias || "").trim();
  // "Excepciones de mesa" y "Buffets" pasaron de texto libre a marcado múltiple (con
  // su número de mesas cada una), pero la línea de notas se ve igual que antes — se
  // reconstruye con resumirRespuesta(), que ya sabe formatear una pregunta "marcar"
  // como "Doble tenedor (2), Cristalería aparte (1)". El detalle de "Otro" (qué es)
  // va aparte, en su comentario libre de pregunta, como cualquier otra aclaración —
  // no hace falta tratarlo distinto aquí.
  const excepcionesMesa = Array.isArray(r.excepcionesMesa) && r.excepcionesMesa.length
    ? resumirRespuesta(PREGUNTAS.find(p => p.id === "excepcionesMesa"), r, tipo)
    : "";
  const buffets = Array.isArray(r.buffets) && r.buffets.length
    ? resumirRespuesta(PREGUNTAS.find(p => p.id === "buffets"), r, tipo)
    : "";
  // Qué es cada alquiler, para quien monta el evento: el proveedor y el sí/no van al
  // estado (abajo, con el resto de lo que se contesta siempre igual); esto es solo
  // la descripción libre, que no tiene otro sitio donde vivir.
  const mobiliarioQue = (r.mobiliarioAlquilerQue || "").trim();
  const otroQue = (r.otroAlquilerQue || "").trim();
  const otroProveedor = (r.otroAlquilerProveedor || "").trim();
  const otras = (r.notas || "").trim();
  // Comentario libre por pregunta (id + "_comentario", puesto desde ComentarioPregunta
  // en Formulario.jsx): cada uno se anexa como una línea propia, con el texto de la
  // pregunta delante para no perder de vista a qué aclara. notasFusionadas (en
  // App.jsx, al aplicar el envío) ya compara línea a línea, así que reenviar el
  // formulario sin cambiar un comentario no lo duplica.
  const comentarios = preguntasDe(tipo, r)
    .map(p => ({ texto: p.texto, valor: (r[`${p.id}_comentario`] || "").trim() }))
    .filter(x => x.valor)
    .map(x => `· ${x.texto} ${x.valor}`);
  const juntas = [
    alergias ? `⚠️ ALERGIAS: ${alergias}` : "",
    excepcionesMesa ? `🍽️ EXCEPCIONES DE MESA: ${excepcionesMesa}` : "",
    buffets ? `🥐 BUFFETS: ${buffets}` : "",
    mobiliarioQue ? `🪑 MOBILIARIO ALQUILADO: ${mobiliarioQue}${(r.mobiliarioAlquilerProveedor || "").trim() ? ` (${r.mobiliarioAlquilerProveedor.trim()})` : ""}` : "",
    otroQue ? `🔑 OTRO ALQUILER: ${otroQue}${otroProveedor ? ` (${otroProveedor})` : ""}` : "",
    otras, ...comentarios,
  ].filter(Boolean).join("\n");
  pon("notasEvento", juntas);

  // Café para invitados por defecto (estadoInicial.cafeParaInvitados ?? true en
  // calcCafe): así ningún evento guardado antes de esta pregunta cambia de cantidad.
  if (puesto(r.cafe)) estado.cafeParaInvitados = r.cafe !== "personal";
  // La cafetera, si hay café para los invitados (la del personal va aparte, siempre)
  if (r.cafe === "invitados" && puesto(r.cafetera)) estado.tipoCafetera = r.cafetera;

  // Carpas: antes solo se preguntaba en producción (siempre al aire libre); ahora se
  // pregunta en todos los tipos, así que sale del bloque de producción y va aquí, con
  // el resto de lo que se contesta siempre igual.
  if (puesto(r.carpas)) {
    estado.llevaCarpas = r.carpas === "si";
    if (r.numCarpas > 0) {
      estado.numCarpas = r.numCarpas;
      // Lo que pasa de lo que hay en almacén se alquila solo, con su recogida: no
      // hace falta preguntarlo aparte, se sabe con el número.
      estado.alquilaCarpas = carpasPorAlquilar(r.numCarpas) > 0;
    }
  }

  // Mobiliario y otros alquileres: el proveedor manda sobre el fijo de siempre
  // (Event Style) cuando se dice uno; la hoja adjunta, si la hay, se junta con las
  // de otros envíos al aplicar (ver App.jsx, que es quien conoce el evento entero y
  // decide cuáles ya estaban).
  const archivosAlquiler = [];
  if (puesto(r.mobiliarioAlquiler)) {
    estado.llevaMobiliarioAlquiler = r.mobiliarioAlquiler === "si";
    if ((r.mobiliarioAlquilerProveedor || "").trim()) estado.proveedorMobiliarioAlquiler = r.mobiliarioAlquilerProveedor.trim();
    if (r.mobiliarioAlquilerArchivo && r.mobiliarioAlquilerArchivo.datos) {
      archivosAlquiler.push({ ...r.mobiliarioAlquilerArchivo, origen: "mobiliarioAlquiler", etiqueta: mobiliarioQue || "Mobiliario extra" });
    }
  }
  if (r.otroAlquilerArchivo && r.otroAlquilerArchivo.datos) {
    archivosAlquiler.push({ ...r.otroAlquilerArchivo, origen: "otroAlquiler", etiqueta: otroQue || "Otro alquiler" });
  }
  if (archivosAlquiler.length) estado.archivosAlquiler = archivosAlquiler;

  // Parabanes: sin fórmula propia, el número (si lo hay) manda tal cual.
  if (puesto(r.parabanes)) {
    estado.llevaParabanes = r.parabanes === "si";
    if (r.numParabanes > 0) estado.numParabanes = r.numParabanes;
  }

  // Buffets: la suma de las mesas de cada uno marcado (1 por defecto si no se puso
  // número, mismo mínimo que ya aplica el propio campo en Formulario.jsx). En los
  // tres tipos de evento, no solo en producción: buildChecklistBoda/Cumpleanos no
  // tenían ninguna línea de mesa de buffet hasta ahora.
  //
  // Array.isArray(r.buffets), NO ".length": si la pantalla se contestó desmarcando
  // todos los buffets, r.buffets llega como [] — un evento que ya tenía mesas de un
  // envío anterior tiene que bajar a 0, no quedarse con el número viejo. Solo si la
  // pantalla NUNCA se contestó (r.buffets === undefined) se deja lo que ya hubiera.
  if (Array.isArray(r.buffets)) {
    if (tipo !== "produccion") {
      estado.llevaCornerVermut = r.buffets.includes("vermut");
      estado.llevaCornerAperol = r.buffets.includes("aperol");
    }
    // "otro" no tiene un solo número: son las mesas de todos los buffets sin lista
    // propia que se hayan añadido (gildas, rincón de gin-tonics...), sumadas.
    estado.numMesasBuffet = r.buffets.length ? r.buffets.reduce((acc, v) => {
      if (v === "otro") {
        const lista = Array.isArray(r.buffetsOtros) ? r.buffetsOtros : [];
        return acc + lista.reduce((s, x) => s + (Number(x.mesas) || 1), 0);
      }
      return acc + (Number(r[`${v}Numero`]) || 1);
    }, 0) : 0;
  }

  if (tipo === "produccion") {
    if (Array.isArray(r.dias) && r.dias.length) estado.diasProduccion = r.dias.map(String);
    if (r.generador === "si" || r.generador === "no") estado.llevaGenerador = r.generador === "si";
    if (esDecisionVehiculo(r.furgoAlquiler)) estado.furgoAlquiler = r.furgoAlquiler;
    if (puesto(r.aguaPequena)) estado.tipoAguaPequena = r.aguaPequena;
    // Las sillas de un rodaje se preguntan igual que en el resto. Antes se forzaban a
    // "Nuestras" sin preguntar, y eso PISABA lo que hubiera en la app: si tenías un
    // alquiler puesto, aplicar el envío te lo borraba junto con su recogida. Sin
    // contestar no se toca nada, como todo lo demás del formulario.
    if (puesto(r.sillas)) estado.origenSillas = r.sillas === "finca" ? "No llevan" : r.sillas;
    if (puesto(r.tipoMesa)) estado.tipoMesa = r.tipoMesa;
    // Solo soloBandeja: el ratio de camareros de "servicio" (25/12, pensado para un
    // banquete) no pinta nada aquí — producción ya tiene el suyo propio, ver
    // buildChecklistProduccion (leerRatios().produccion).
    if (puesto(r.servicio)) estado.soloBandeja = r.servicio === "bandeja";
  } else {
    pon("pax", r.adultos);
    pon("ninos", r.ninos);
    pon("numTronas", r.tronas);
    pon("numStaff", r.staff);
    if (proponeSegundoCamion(tipo, r.adultos, r.ninos) && esDecisionVehiculo(r.segundoCamion)) {
      estado.segundoCamion = r.segundoCamion;
    }
    if (puesto(r.coctel)) { estado.barraCoctel = r.coctel > 0; estado.horasCoctel = r.coctel || 0; }
    if (puesto(r.copas)) { estado.barraCopas = r.copas > 0; estado.horasCopas = r.copas || 0; }
    if (puesto(r.servicio)) {
      estado.soloBandeja = r.servicio === "bandeja";
      // De pie se sirve con muchos menos camareros que un banquete sentado: el sector
      // da 1 cada 25-30 para cóctel de pie y 1 cada 12-15 sentado. Iba a 18, que para
      // 100 personas son seis camareros donde se ponen tres o cuatro.
      estado.paxPorCamarero = r.servicio === "bandeja" ? 25 : 12;
    }
    // Lo del cóctel: el chupito es el interruptor de siempre de la app (llevaEntrante,
    // hoy "Chupitos de cristal"), y las cucharas de porcelana el suyo. Lo de "Añadir más"
    // no es un campo: son items que se suman (itemsDelEnvio).
    if (Array.isArray(r.coctelLleva)) {
      estado.llevaEntrante = marcado("coctelLleva", "chupito");
      estado.llevaCucharasPorcelana = marcado("coctelLleva", "cuchara");
      if (estado.llevaCucharasPorcelana && r.numCucharasPorcelana > 0) estado.numCucharasPorcelana = r.numCucharasPorcelana;
    } else if (r.coctel === 0) {
      // Sin cóctel no hay qué servir en él: ni chupitos ni cucharas
      estado.llevaEntrante = false;
      estado.llevaCucharasPorcelana = false;
    }
    // Los dos entrantes son independientes: un menú puede llevar individual y
    // compartido a la vez
    if (Array.isArray(r.entrante)) {
      const entranteIndividual = marcado("entrante", "individual");
      const entranteCompartir = marcado("entrante", "compartir");
      estado.entranteCompartido = entranteIndividual || entranteCompartir;
      if (estado.entranteCompartido) {
        // El ratio de "individual" es 1 fijo, sin preguntar nada más. El de "compartir"
        // lo pregunta aparte (entrantePersonas). Si se marcan los dos a la vez manda el
        // de "compartir": la checklist solo tiene una línea con un ratio, no dos.
        if (entranteCompartir && puesto(r.entrantePersonas)) {
          estado.personasPorPlatoEntrante = r.entrantePersonas === "otras"
            ? r.entrantePersonasOtras : r.entrantePersonas;
        } else if (entranteIndividual) {
          estado.personasPorPlatoEntrante = 1;
        }
        // Los entrantes distintos de cada tipo se suman: da igual si son individuales
        // o para compartir, todos cargan su propio plato extra.
        const numIndividual = entranteIndividual ? (r.individualNumero > 0 ? r.individualNumero : 1) : 0;
        const numCompartir = entranteCompartir ? (r.compartirNumero > 0 ? r.compartirNumero : 1) : 0;
        if (numIndividual + numCompartir > 0) estado.numEntrantesCompartir = numIndividual + numCompartir;
      }
    }
    // "finca" = no las llevamos nosotros; el resto es literalmente el valor que usa la
    // app (Dealde / Carvillo / Nuestras), y solo los dos primeros crean recogida
    if (puesto(r.armarioCaliente)) estado.llevaArmarioCaliente = r.armarioCaliente === "si";
    if (puesto(r.mesasCalientes)) estado.llevaMesasCalientes = r.mesasCalientes === "si";
    if (puesto(r.cuantosGastros)) {
      estado.numGastros = r.cuantosGastros === "otros" && r.numGastros > 0 ? r.numGastros : 0;
    }
    if (puesto(r.sillas)) estado.origenSillas = r.sillas === "finca" ? "No llevan" : r.sillas;
    if (puesto(r.tipoMesa)) estado.tipoMesa = r.tipoMesa;
    // Lo de la barra (respuestasAlDia ya pasó aquí lo que un envío viejo traía en extras)
    if (Array.isArray(r.barraLleva)) {
      estado.tieneBrindisCava = marcado("barraLleva", "brindis");
      estado.tamanoBarril = marcado("barraLleva", "barril50") ? "50L"
        : marcado("barraLleva", "barril30") ? "30L" : "No lleva";
      if (estado.tamanoBarril !== "No lleva" && r.numBarriles > 0) estado.numBarriles = r.numBarriles;
      // El interruptor real de la checklist (llevaAguasPequenas) no lo preguntaba nadie
      // en un banquete: se quedaba siempre en su valor por defecto (apagado).
      estado.llevaAguasPequenas = marcado("barraLleva", "aguasPequenas");
    }
    if (Array.isArray(r.extras)) {
      estado.hayDesayuno = marcado("extras", "desayuno");
      estado.llevaJarrasCristal = marcado("extras", "jarras");
      // Estaba en "menu" (aRespuestasDeLaApp lo leía de "menu"/"jamonero"), pero no es
      // comida del menú: es un servicio presupuestado, como el desayuno justo arriba.
      estado.llevaJamonero = marcado("extras", "jamonero");
      estado.llevaChillOut = marcado("extras", "chillout");
      if (estado.llevaChillOut && r.chilloutNumero > 0) estado.numChillOut = r.chilloutNumero;
      estado.llevaPalomitera = marcado("extras", "palomitera");
    }
  }

  // Lo que se sale de lo normal. Va fuera del reparto rodaje/banquete porque los platos,
  // los cubiertos y las bandejas los carga también un rodaje.
  //
  // Solo se toca si la pantalla se ha contestado: sin contestar, la app se queda con lo
  // que ya tuviera, igual que el resto del formulario. Marcar la casilla es decir "esto
  // NO va", así que se niega.
  if (Array.isArray(r.distinto)) {
    estado.llevaPlatos = !marcado("distinto", "sinPlatos");
    // Los de postre pueden quitarse aparte, pero si no van los platos tampoco van estos:
    // servir postre en plato cuando no se llevan platos no existe.
    estado.llevaPlatosPostre = estado.llevaPlatos && !marcado("distinto", "sinPlatosPostre");
    estado.llevaCubiertos = !marcado("distinto", "sinCubiertos");
    if (tipo !== "produccion") {
      estado.llevaPlanchaGas = marcado("distinto", "planchaGas");
      if (estado.llevaPlanchaGas && r.numPlanchasGas > 0) estado.numPlanchasGas = r.numPlanchasGas;
    }
    // Una sola marcada manda; ninguna o las dos = de los dos tipos, que es lo normal
    const soloMadera = marcado("distinto", "bandejasMadera");
    const soloPlata = marcado("distinto", "bandejasPlata");
    estado.tipoBandejas = soloMadera && !soloPlata ? "Madera"
      : soloPlata && !soloMadera ? "Plata" : "Mixto";
  }

  // Barbacoa: sí/no, y cuántas de cada si se dice. Sin número va la de siempre (una
  // grande por cada 60 pax, ver checklist-generadores.js); con números, esas.
  if (puesto(r.barbacoa) && tipo !== "produccion") {
    const n = (v) => Math.max(0, parseInt(v, 10) || 0);
    const ladrillo = n(r.barbacoasLadrillo), redondas = n(r.barbacoasRedondas), rectangular = n(r.barbacoasRectangular);
    const dichas = r.barbacoa === "si" && ladrillo + redondas + rectangular > 0;
    estado.tipoBBQ = r.barbacoa !== "si" ? "No lleva" : (dichas && !ladrillo ? "Pequeña" : "Grande");
    estado.barbacoasLadrillo = dichas ? ladrillo : null;
    estado.barbacoasRedondas = dichas ? redondas : null;
    estado.barbacoasRectangular = dichas ? rectangular : null;
  }
  // Platos de los buffets: por persona, con los de postre. "No" es una respuesta (0).
  if (puesto(r.buffetPlatos) && tipo !== "produccion") {
    estado.platosBuffet = r.buffetPlatos === "si" ? (Number(r.platosBuffetPorPersona) > 0 ? Number(r.platosBuffetPorPersona) : 1) : 0;
  }
  if (puesto(r.manteles)) {
    estado.colorManteles = r.manteles;
    if (r.manteles === "Ambos" && r.porcentajeBeige > 0) estado.porcentajeBeige = r.porcentajeBeige;
  }
  if (puesto(r.servilletasTela)) estado.fuerzaTextilTela = r.servilletasTela === "si";
  if (puesto(r.estiloPlato)) {
    // "Otro" viaja con lo que hayan escrito; si lo dejaron vacío no se pisa el de la app
    const suyo = (r.estiloPlatoCual || "").trim();
    if (r.estiloPlato !== "Otro") estado.estiloPlatoPrincipal = r.estiloPlato;
    else if (suyo) estado.estiloPlatoPrincipal = suyo;
  }
  if (puesto(r.estiloPlatoPostre)) {
    const suyo = (r.estiloPlatoPostreCual || "").trim();
    // "Mismo que el principal": la pregunta de arriba (estiloPlato) ya se procesó, así
    // que estado.estiloPlatoPrincipal ya está puesto — se copia tal cual, sin inventar
    // un plato "de postre" que en realidad no existe como pieza aparte.
    if (r.estiloPlatoPostre === "Mismo que el principal") estado.estiloPlatoPostre = estado.estiloPlatoPrincipal;
    else if (r.estiloPlatoPostre !== "Otro") estado.estiloPlatoPostre = r.estiloPlatoPostre;
    else if (suyo) estado.estiloPlatoPostre = suyo;
  }
  if (puesto(r.horno)) estado.tipoHorno = r.horno;
  if (puesto(r.nevera)) estado.tipoNevera = r.nevera;
  if (puesto(r.congelador)) estado.tipoCongelador = r.congelador;
  if (puesto(r.hielo)) estado.llevaHielo = r.hielo === "si";
  if (puesto(r.cristaleria)) estado.llevaCristaleria = r.cristaleria === "si";
  if (puesto(r.bebidaAparte)) estado.llevaBebida = r.bebidaAparte === "no";
  if (puesto(r.numBarras)) {
    estado.numBarras = r.numBarras === "otras" ? r.numBarrasOtras : r.numBarras;
  }
  if (Array.isArray(r.menu)) {
    estado.llevaPaella = marcado("menu", "paella");
    estado.tieneFrituras = marcado("menu", "frito");
    if (estado.tieneFrituras && r.numFrituras > 0) estado.numFrituras = r.numFrituras;
    if (tipo !== "produccion") estado.dobleServicio = marcado("menu", "dosPlatos");
  }
  // Qué dobla en concreto: cubiertos y cristalería por separado, en vez de todo
  // atado al mismo "dobleServicio" de siempre (que sigue mandando solo en el plato).
  if (Array.isArray(r.queDobla)) {
    estado.dobleTenedor = r.queDobla.includes("tenedor");
    estado.dobleCuchillo = r.queDobla.includes("cuchillo");
    estado.dobleCuchara = r.queDobla.includes("cuchara");
    estado.dobleVino = r.queDobla.includes("vino");
    estado.dobleAgua = r.queDobla.includes("agua");
    estado.dobleCava = r.queDobla.includes("cava");
  }
  // Talla y número de paellas. "Auto" y "las que salgan según la gente" son respuestas de
  // verdad: dicen "déjalo como lo calcula la app", y por eso se escriben (Auto y 0) en
  // vez de no tocar nada — si el evento traía una talla puesta a mano y ahora dicen que
  // vale la de siempre, hay que quitarla.
  // Si la lleva, la app carga su mesa redonda, los platos, la pala y el cuchillo.
  if (puesto(r.tarta)) estado.llevaTarta = r.tarta === "si";
  if (puesto(r.tamanoPaella)) estado.tipoPaella = r.tamanoPaella;
  if (puesto(r.cuantasPaellas)) {
    estado.numPaellas = r.cuantasPaellas === "otras" && r.numPaellas > 0 ? r.numPaellas : 0;
  }

  return estado;
}

// ─── LO QUE HAY QUE IR A BUSCAR ────────────────────────────────────────────────
// Flores y minutas no son un interruptor de la app: son un sitio y un día al que
// alguien tiene que ir. Se convierten en recogidas normales (de las escritas a
// mano), así que entran en los avisos y nada las quita sola.
//
// Va aparte de aRespuestasDeLaApp a propósito: eso devuelve campos del evento, y
// esto son líneas que se SUMAN a las recogidas que el evento ya tenga. Si se
// devolvieran juntas, aplicar un envío borraría las recogidas de antes.
export function recogidasDelEnvio(r = {}) {
  const salida = [];
  const mete = (id, etiqueta) => {
    if (r[id] !== "si") return;
    const quien = (r[`${id}Quien`] || "").trim();
    salida.push({
      concepto: quien ? `${etiqueta} (${quien})` : etiqueta,
      fecha: r[`${id}Fecha`] || "",
      hora: "",
    });
  };
  mete("flores", "Flores");
  mete("minutas", "Minutas");
  return salida;
}

// Los archivos que trae un envío (el menú a imprimir, la imagen de las etiquetas),
// listos para enseñarlos o descargarlos desde la bandeja.
export function archivosDelEnvio(r = {}) {
  return [
    { id: "imprimirMenuArchivo", etiqueta: "Menú para imprimir" },
    { id: "etiquetasArchivo", etiqueta: "Imagen de etiquetas" },
    { id: "mobiliarioAlquilerArchivo", etiqueta: "Hoja de alquiler (mobiliario)" },
    { id: "otroAlquilerArchivo", etiqueta: "Hoja de alquiler (otro)" },
  ]
    .map(x => ({ ...x, archivo: r[x.id] }))
    .filter(x => x.archivo && x.archivo.datos);
}

// ─── QUÉ HA CAMBIADO ENTRE DOS VERSIONES DE UN ENVÍO ───────────────────────────
// Cuando la oficina corrige algo, lo que importa no es el envío entero: es qué han
// cambiado. Se compara pregunta a pregunta y se dice en palabras ("Cuánta gente:
// 120 adultos → 140 adultos"), que es lo que se lee de un vistazo en el aviso.
export function cambiosEntreRespuestas(antesEnviadas = {}, ahoraEnviadas = {}) {
  const antes = respuestasAlDia(antesEnviadas), ahora = respuestasAlDia(ahoraEnviadas);
  const tipo = ahora.tipo || antes.tipo || "boda";
  const cambios = [];
  preguntasDe(tipo, ahora).forEach(p => {
    const a = resumirRespuesta(p, antes, tipo);
    const b = resumirRespuesta(p, ahora, tipo);
    if (a !== b) cambios.push({ id: p.id, pregunta: p.texto, antes: a, ahora: b });
  });
  return cambios;
}

// Lo que falta por contestar y no se puede dejar en blanco. Devuelve [{ id, aviso }]
// para poder llevar a esa pregunta desde el repaso en vez de solo decir "falta algo".
export function respuestasQueFaltan(respuestas = {}) {
  const tipo = respuestas.tipo || "boda";
  return preguntasDe(tipo, respuestas)
    .map(p => ({ id: p.id, aviso: p.falta ? p.falta(respuestas) : "" }))
    .filter(x => !!x.aviso);
}

// Las notas del evento, al aplicar un envío: se SUMAN, no se sustituyen — las que ya
// hubiera suelen ser tuyas (a quién llamar, qué recoger) y las del formulario vienen
// del cliente. Perder unas por las otras es justo lo que no puede pasar.
//
// Se compara LÍNEA A LÍNEA, no el bloque entero: la oficina, al corregir el
// formulario, normalmente no borra lo que ya había escrito — lo deja tal cual y añade
// algo detrás. Eso deja "nuevas" con una copia completa de "antes" dentro, más lo
// añadido. Comparando el bloque entero el texto viejo, más corto, nunca puede
// "incluir" al nuevo, más largo con la copia dentro — así que se concatenaba OTRA VEZ:
// viejo, viejo, y lo nuevo. Y como ModalModoCarga.jsx convierte cada línea de las
// notas en un recordatorio con su propio check ("Recordatorios del evento"), ese
// texto duplicado salía como filas duplicadas en Modo carga.
export function notasFusionadas(antes, nuevas) {
  const a = String(antes || "").trim();
  const n = String(nuevas || "").trim();
  if (!a) return n;
  if (!n) return a;
  const lineasAntes = a.split("\n").map(l => l.trim()).filter(Boolean);
  const lineasNuevas = n.split("\n").map(l => l.trim()).filter(Boolean)
    .filter(l => !lineasAntes.some(x => x.toLowerCase() === l.toLowerCase()));
  return lineasNuevas.length ? `${a}\n${lineasNuevas.join("\n")}` : a;
}

// Lo que hay que comprar, en líneas, tal como las guarda la app en Compras. Va aparte
// de aRespuestasDeLaApp por lo mismo que las recogidas: son líneas que se SUMAN a lo
// que el evento ya tuviera, no un campo que lo sustituye.
export function comprasDelEnvio(r = {}) {
  return String(r.comprar || "")
    .split("\n")
    .map(l => l.replace(/^[\s•·*-]+/, "").trim())
    .filter(Boolean)
    .map(concepto => ({ concepto, cantidad: "", comprado: false }));
}

// Lo que se ha añadido a mano en el cóctel ("Añadir más": vasitos, cucharitas de
// madera...), como items de la checklist. Va aparte de aRespuestasDeLaApp por lo
// mismo que las compras: se SUMAN a los que el evento ya tuviera. Cuántos, con la
// gente que se ha dicho y el mismo margen que la app (un 10% más, redondeando
// arriba); sin gente se deja en blanco para ponerlo en la app. La categoría es la de
// las cucharas de porcelana, que cambia de nombre según el generador del evento.
export function itemsDelEnvio(r = {}) {
  if (r.tipo === "produccion" || !(Array.isArray(r.coctelLleva) && r.coctelLleva.includes("otro"))) return [];
  const gente = (parseInt(r.adultos, 10) || 0) + (parseInt(r.ninos, 10) || 0);
  const categoria = r.tipo === "cumpleanos" ? "Vajilla, Cubertería y Cristalería" : "Vajilla";
  return (Array.isArray(r.coctelOtros) ? r.coctelOtros : [])
    .filter(x => (x.nombre || "").trim())
    .map(x => ({
      label: x.nombre.trim(),
      cantidad: gente ? String(Math.ceil((gente * (Number(x.porPersona) || 1) * 11) / 10)) : "",
      categoria,
    }));
}
