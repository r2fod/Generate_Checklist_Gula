import React, { useState, useMemo, useEffect, useCallback } from "react";

import {
  Heart, Church, Cake, Briefcase, Clapperboard,
  Truck, Package, Users, Boxes,
  Save, RefreshCw, Link2, FileText, Printer, MessageCircle, ClipboardCopy, ClipboardCheck,
  ListPlus, FolderOpen, CalendarDays, CalendarClock, Clock, X, Check,
  ChevronUp, ChevronDown, Tag, Pencil, Undo2, RotateCcw,
  AlertTriangle, ArrowRight, Bell, Copy, Search, SlidersHorizontal,
  Moon, Sun, Download, Upload, Eye,
  MapPin, ExternalLink,
} from "lucide-react";
import { cambioDelEventoAbierto } from "./sincronizacion-eventos.js";
import { hoyISO, aISO, enDiasISO } from "./fecha.js";
import { apunta as apuntaEnDiario } from "./diario.js";
import { sinTildes } from "./texto.js";
import BuscarMaterial, { SinMateriales } from "./components/BuscarMaterial.jsx";
import { useBuscarMaterial } from "./components/useBuscarMaterial.js";
import { leerTexto, leerJSON, guardarTexto, guardarJSON, borrar as borrarDelAlmacen } from "./almacen.js";
import { carpasRecomendadas, carpasPorAlquilar, CARPAS_EN_ALMACEN } from "./carpas.js";
import { colorPorDefecto } from "./manteles.js";
import { calcPaella } from "./paella.js";
import {
  DIAS_ANTES_RECOGIDA, DIAS_DESPUES_DEVOLUCION,
  sumaDias, conceptoAlquiler, conceptoVehiculo, decisionGenerador, proponeSegundoCamion,
  PROVEEDORES_VEHICULO, SIN_ALQUILER_VEHICULO, recogidasConAlquileres, sincronizaRecogidaAlquiler,
} from "./alquileres.js";
import {
  nubeActiva, nuevoIdEvento, guardarEventoNube, borrarEventoNube, suscribirEventoNube,
  cargarIndiceEventosNube,
  sincronizarArchivoNube, cargarArchivoNube, cargarEventoArchivoNube, suscribirArchivoNube, crearColaArchivo,
  leerConfigFormulario, guardarConfigFormulario,
  resolverCalendario, cargarCalendarioNube, guardarCalendarioNube, suscribirCalendarioNube,
  cargarPreciosNube, guardarPreciosNube, suscribirPreciosNube,
  cargarBebidaNube, guardarBebidaNube, suscribirBebidaNube,
  cargarHieloNube, guardarHieloNube, suscribirHieloNube,
  cargarComidaNube, guardarComidaNube, suscribirComidaNube,
  cargarEstrategiaNube, guardarEstrategiaNube, suscribirEstrategiaNube,
  cargarMemoriaNube, guardarMemoriaNube, suscribirMemoriaNube,
  cargarObjetivosNube, guardarObjetivosNube, suscribirObjetivosNube,
  cargarTareasNube, guardarTareasNube, suscribirTareasNube,
  cargarRatiosNube, guardarRatiosNube, suscribirRatiosNube,
  cargarCristaleriaNube, guardarCristaleriaNube, suscribirCristaleriaNube,
  enFila,
} from "./nube.js";
import { leerRatios, ponRatios, ratiosCambiados } from "./personal.js";
import { ponFactoresCristaleria, factoresCristaleriaCambiados } from "./cristaleria.js";
import { aRespuestasDeLaApp, recogidasDelEnvio, comprasDelEnvio, itemsDelEnvio, cambiosEntreRespuestas, nombreDelEnvio, textoAvisoEnvio, notasFusionadas } from "./formulario/preguntas.js";
import { nuevoCodigo, publicarProximos, borrarProximos, leerEnvios, borrarEnvio, marcarRevisado, repartirEnvios, suscribirEnvios, limpiarAvisos, sinApunteEnElCalendario } from "./formulario/envios.js";
// Las tres pantallas gordas llegan por import() perezoso. Modo carga son 723 líneas que
// solo ve quien carga un camión; la bandeja de la oficina y "añadir varios items" se
// abren de higos a brevas. Estaban las tres dentro del trozo que se descarga al abrir la
// app, que es el que hay que esperar mirando la pantalla.
const traerModoCarga = () => import("./components/ModalModoCarga.jsx");
const ModalModoCarga = React.lazy(traerModoCarga);
const ModalFormularioOficina = React.lazy(() => import("./components/ModalFormularioOficina.jsx"));
const ModalAgregarItems = React.lazy(() => import("./components/ModalAgregarItems.jsx"));
import ModalRecalcular from "./components/ModalRecalcular.jsx";
import Dialogo from "./components/Dialogo.jsx";
import SelectConOtro from "./components/SelectConOtro.jsx";
import SegmentedControl from "./components/SegmentedControl.jsx";
import ListaColapsable from "./components/ListaColapsable.jsx";
import ModalVistaPrevia from "./components/ModalVistaPrevia.jsx";
import FilaItem from "./components/FilaItem.jsx";
import logoGula from "./assets/gula-logo.webp";
import { sanearEstado, cambiosDeCantidad } from "./estado.js";
import {
  EVENTOS, fmtCantidadCompleta,
  CATEGORIA_MANUAL, quitarItemsSinCantidad,
  horasLogistica, importeLogistica, fmtLogistica, totalLogistica,
  fmtRecogidas, fmtCompras, sugerirCategoria, generarHTMLWord, envaseSegunCantidad,
  unidadPorDefecto, bateaSizeDe, cajaSizeDe,
} from "./checklist-format.js";
import { IconoCategoria, estiloCategoria, IconoBloque, TituloBloque, IconoExtra } from "./components/Iconos.jsx";
import CargandoPanel from "./components/CargandoPanel.jsx";
import CampoNumero from "./components/CampoNumero.jsx";
import useSuscripcionDiferida from "./asistente/suscripcionDiferida.js";
import { alSobrarTiempo } from "./precarga.js";
import { estimarTiemposCarga, sumarMinutosHora } from "./tiempos-carga.js";
import { leerPrecios, guardarPrecios, fusionarPreciosNube } from "./precios.js";
import { TIPOS_MESA, TIPO_MESA_POR_DEFECTO } from "./mesas.js";
import { buildChecklist, enlaceMapa, GASTROS_MINIMO, TRONAS_EN_ALMACEN, BARBACOAS } from "./checklist-generadores.js";
import { HORA_OSCURO, HORA_CLARO, leerPreferenciaTema, temaSegunPreferencia } from "./tema.js";
import { calcularCalibracion, calibracionBebida, calibracionHielo, calibracionComida,
  calibracionPersonal, huecosDeCatalogo } from "./calibracion.js";
import { ponFactores, leerFactores, factoresCambiados, conFactor } from "./bebida.js";
import { ponFactoresHielo, leerFactoresHielo, factoresHieloCambiados, conFactorHielo } from "./calculos.js";
import { ponFactoresComida, leerFactoresComida, factoresComidaCambiados, conFactorComida } from "./comida.js";
import { saneaEstrategia } from "./asistente/estrategia.js";
import { oportunidadesNegocio } from "./asistente/revision.js";
import { aplicarEnAjustes } from "./asistente/escrituraAjustes.js";
import { saneaMemoria, recordar, olvidar, refuerza } from "./asistente/memoria.js";
import { saneaObjetivos, ponerObjetivo, cambiarEstado, quitarObjetivo } from "./asistente/objetivos.js";
import { saneaTareas, marcarTarea, quitarTarea, limpiarViejas } from "./asistente/tareas.js";
import { aplicarEnTareas, encadenar } from "./asistente/escrituraTareas.js";
import { aplicarEnChecklists } from "./asistente/escrituraChecklists.js";
import { aplicarEnCalendario } from "./asistente/escrituraCalendario.js";
import { aplicarEnRatios } from "./asistente/escrituraRatios.js";
import { aplicarEnBebida } from "./asistente/escrituraBebida.js";
import { aplicarEnCristaleria } from "./asistente/escrituraCristaleria.js";

// El calendario del equipo, dentro de la checklist: del mes a la boda sin cambiar de
// app. Va con import() perezoso a propósito — quien no lo abra no se descarga nada de
// él, y la checklist no engorda para todos por una pantalla que se usa a ratos. El CSS
// del calendario se importa dentro de ese archivo, así que viaja con él.
const CalendarioEnChecklist = React.lazy(() => import("./calendario/EnChecklist.jsx"));
// El asistente vive en su propia carpeta y se monta con una línea. El botón, la carga
// perezosa y el panel van juntos ahí dentro: aquí estaban escritos a mano —botón,
// estado y quince líneas armando el contexto— y montarlo también en el calendario
// habría sido copiar todo eso. Lo copiado se separa; ya nos pasó con el espejo de la nube.
import BotonAsistente from "./asistente/BotonAsistente.jsx";
import { contextoDelAsistente, eventoAbierto } from "./asistente/contexto.js";
import { marcarActualizando, confirmaSiActualizado } from "./asistente/actualizacion.js";
// Qué checklists tocan crear de los eventos que ya se acercan. Va en apuntes.js (y no
// aquí) porque es lo que sabe el CALENDARIO: qué apuntes se acercan, cuáles ya tienen
// checklist y qué campos suyos valen para arrancarla. Se importa suelto —no desde
// EnChecklist— para que no arrastre el calendario entero al bundle de la checklist.
import { checklistsPorCrear, saneaLista, saneaEquipo, mismaLista, recordarTitulosAnteriores, renombresPendientes, renombrarEnArchivo, enlazarRenombre, destinoActual } from "./calendario/apuntes.js";
import { eventoParecido, repetidosDe } from "./repetidos.js";

// Qué evento pide abrir la dirección, si es que pide alguno. Es como el calendario (que
// es otra app, en otra carpeta) manda a la checklist a un evento concreto: sin esto, su
// botón "Abrir" traía aquí y no pasaba nada de nada.
function eventoQuePideElEnlace() {
  try {
    return new URLSearchParams(window.location.search).get("abrir") || "";
  } catch (e) { return ""; }
}


// ─── CONSTANTES ──────────────────────────────────────────────────────────────
// Cuánto se espera a que el evento suba antes de avisar de que el link puede estar
// muerto. Con cobertura normal la subida tarda menos de un segundo; si pasa de aquí,
// más vale decirlo que dejar que manden un link que no abre nada.
const ESPERA_SUBIDA_LINK = 4000;

// Cuánto se espera al archivo de eventos antes de abrir el que pide "?abrir=". Con
// cobertura normal llega en menos de un segundo; sin ella, la lectura de Firestore puede
// quedarse colgada mucho rato, y sin tope el botón "Abrir" del calendario parecería roto
// para siempre. Pasado esto se tira con lo que haya guardado en el propio móvil.
const ESPERA_ARCHIVO_ABRIR = 6000;

// Botellas de 33cl por persona y DÍA en un rodaje. Va por temporada porque la
// diferencia es enorme: una jornada de doce horas al sol en agosto no se parece en
// nada a una de enero. Son ~2,1 litros por cabeza en verano y ~1,5 en invierno,
// además de los refrescos y del agua de 1,5L que va aparte.

// Tercios de respaldo que van SIEMPRE que se lleve barril. La cuenta de litros puede
// dar cero (dos barriles de 50L cubren de sobra a 100 personas), y salir sin una sola
// botella deja el evento entero colgando de que el tirador y el barril funcionen.
// bateaSizeDe, cajaSizeDe, conSufijo, fmtCantidadCompleta, PALABRAS_ALQUILER y
// CATEGORIA_MANUAL están en ./checklist-format.js (compartidos con los modales).

// ─── TEMPORADA ────────────────────────────────────────────────────────────────
// El consumo cambia mucho entre verano e invierno: la cerveza baja de 2 a 1,5 por pax,
// el reparto de vino se da la vuelta (65% blanco en verano, 45% en invierno) y el tinto
// de verano se reduce a la mitad. Ese dato existía en el código pero no había forma de
// cambiarlo desde ninguna parte: estaba fijo en "verano" todo el año, así que una boda
// de diciembre cargaba cerveza de agosto y el doble de blanco que de tinto.
// Ahora sale de la fecha del evento, con la opción de forzarlo a mano.
const MES_VERANO_DESDE = 5, MES_VERANO_HASTA = 9; // de mayo a septiembre

function esFechaDeVerano(fechaISO) {
  // Sin fecha puesta todavía se usa el mes de hoy, que es la mejor pista que hay
  const d = fechaISO ? new Date(fechaISO + "T00:00:00") : new Date();
  const mes = (isNaN(d.getTime()) ? new Date() : d).getMonth() + 1;
  return mes >= MES_VERANO_DESDE && mes <= MES_VERANO_HASTA;
}

// "auto" (por la fecha), "verano" o "invierno" forzados a mano
function esVerano(estacion, fechaISO) {
  if (estacion === "verano") return true;
  if (estacion === "invierno") return false;
  return esFechaDeVerano(fechaISO);
}

// Qué temporada le toca a un evento guardado ANTES de que existiera este dato. Los que
// ya han pasado se quedan clavados en lo que tuvieran: su lista es historia y no tiene
// sentido que las cifras cambien al abrirla. Los que están por venir pasan a automático,
// para que se corrijan solos según su fecha.
function temporadaInicial(estado = {}, hoy = hoyISO()) {
  if (estado.estacion) return estado.estacion;
  const yaPasado = estado.fechaEvento && estado.fechaEvento < hoy;
  if (!yaPasado) return "auto";
  return estado.mesVerano === false ? "invierno" : "verano";
}

// ─── ALQUILERES ───────────────────────────────────────────────────────────────
// Material que no es nuestro: hay que ir a buscarlo antes del evento y devolverlo
// después. Antes eran dos interruptores sueltos (sillas y armario caliente) que solo
// añadían su línea a la carga; la recogida y la devolución había que escribirlas a
// mano en cada evento, y por eso se olvidaban. Ahora cada alquiler que se activa crea
// solo su recogida (el día antes) y su devolución (el día después), con las fechas
// sacadas de la del evento.
//
// Para añadir otro alquiler basta con una entrada más aquí y engancharla a su control.
// Margen de seguridad del 10% SOLO sobre cristalería, vajilla y servilletas:
// es el buffer estándar del sector por roturas/pérdidas (los alquileres recomiendan
// pedir un 10-20% extra de copas y platos). Las bebidas, licores y cápsulas NO llevan
// margen extra: sus ratios ya están calibrados con eventos reales por encima de los
// rangos del sector (ej: vino 0,72 bot/pax frente al estándar de 0,33-0,5).


// EVENTOS, IconoCategoria e IconoItem están en ./checklist-format.js y
// ./components/Iconos.jsx (compartidos con los modales extraídos).
const EVENTO_ICON = { boda: Heart, comunion: Church, cumpleanos: Cake, corporativo: Briefcase, produccion: Clapperboard };


// detectarDelimitador, normalizar y sugerirCategoria están en ./checklist-format.js
// (usados aquí por ModalAgregarItems y por la comparación de nombres).

// calcMesasCocina, enlaceMapa, personalSala, calcPersonal, calcMesasComensales,
// calcMesasTotal, calcCafe, opt y los buildChecklist* están en ./checklist-generadores.js.

// ─── WORD EXPORT ──────────────────────────────────────────────────────────────
// quitarItemsSinCantidad está en ./checklist-format.js.

// ─── RESUMEN DE CAMBIOS REMOTOS (para el aviso de sincronización) ──────────────
const ETIQUETAS_CAMPO = {
  evento: "Tipo de evento", nombreEvento: "Nombre del evento", fechaEvento: "Fecha",
  horaInicio: "Hora de inicio", ubicacion: "Ubicación", notasEvento: "Notas", pax: "Pax adultos", ninos: "Niños",
  barraCoctel: "Barra cóctel", horasCoctel: "Horas de cóctel", barraCopas: "Barra copas", horasCopas: "Horas de copas",
  diasProduccion: "Días de producción",
  dobleServicio: "Doble servicio", tamanoBarril: "Barril de cerveza", numBarriles: "Nº de barriles", llevaEntrante: "Chupitos de cristal (cóctel)", llevaCucharasPorcelana: "Cucharas de porcelana", numCucharasPorcelana: "Canapés en cuchara", llevaCanapes: "Lleva canapés", soloBandeja: "Servicio solo en bandeja",
  dobleTenedor: "Doble tenedor", dobleCuchillo: "Doble cuchillo", dobleCuchara: "Doble cuchara",
  dobleVino: "Doble copa de vino", dobleAgua: "Doble vaso de agua", dobleCava: "Doble copa de cava",
  llevaPaella: "Lleva paella", tipoPaella: "Tamaño de paella", numPaellas: "Nº de paellas",
  estiloPlatoPrincipal: "Estilo plato principal", estiloPlatoPostre: "Estilo plato postre",
  llevaArmarioCaliente: "Armario caliente", llevaMesasCalientes: "Mesas calientes", llevaPlanchaGas: "Plancha de gas", numPlanchasGas: "Nº planchas de gas", llevaPlatos: "Platos", llevaPlatosPostre: "Platos de postre", llevaCubiertos: "Cubiertos", numCamareros: "Nº camareros", paxPorCamarero: "Pax por camarero", numStaff: "Nº staff", tipoBandejas: "Bandejas", numGastros: "Nº de gastros", numMesasBuffet: "Nº de mesas de buffet", platosBuffet: "Platos de buffet por persona", numTronas: "Tronas", llevaCornerVermut: "Corner de vermut", llevaCornerAperol: "Corner de Aperol",
  tipoHorno: "Horno", tipoBBQ: "Barbacoa", barbacoasLadrillo: "Barbacoas de ladrillo", barbacoasRedondas: "Barbacoas redondas", barbacoasRectangular: "Barbacoa rectangular", estacion: "Temporada", tieneBrindisCava: "Brindis con cava",
  tieneFrituras: "Frituras", numFrituras: "Nº frituras", fuerzaTextilTela: "Servilletas de tela",
  llevaChillOut: "Chill out", numChillOut: "Nº chill out",
  llevaPalomitera: "Palomitera", llevaJarrasCristal: "Jarras de cristal", llevaCristaleria: "Llevamos cristalería", llevaHielo: "Llevamos hielo", llevaBebida: "La bebida la pone Gula", tipoCafetera: "Cafetera",
  cafeParaInvitados: "Café para invitados",
  llevaCarpas: "Carpas", llevaGenerador: "Generador",
  llevaMobiliarioAlquiler: "Mobiliario de alquiler", proveedorMobiliarioAlquiler: "Proveedor del mobiliario",
  archivosAlquiler: "Documentos de alquiler",
  alquilaCarpas: "Carpas de alquiler", numCarpas: "Nº de carpas",
  llevaParabanes: "Parabanes", numParabanes: "Nº de parabanes", numBarras: "Nº de barras",
  extraBandejasMadera: "Bandejas madera extra", extraBandejasPlata: "Bandejas plata extra",
  llevaJamonero: "Jamonero", llevaTarta: "Lleva tarta", personasPorPlatoEntrante: "Personas por plato de entrante",
  entranteCompartido: "Entrante compartido", numEntrantesCompartir: "Nº de entrantes a compartir",
  llevaAguasPequenas: "Aguas pequeñas", tipoAguaPequena: "Envase de las aguas pequeñas", hayDesayuno: "Desayuno",
  tipoNevera: "Nevera", tipoCongelador: "Congelador", origenSillas: "Sillas", tipoMesa: "Tipo de mesa",
  logisticaEquipo: "Equipo de logística", tarifaLogistica: "Tarifa de logística", plusFurgoneta: "Plus de furgoneta",
  recogidas: "Recogidas", compras: "Compras",
  itemsManuales: "Items añadidos a mano", overridesManuales: "Cantidades editadas a mano",
  itemsOcultos: "Items quitados", nombresManuales: "Nombres corregidos", unidadesManuales: "Unidades cambiadas a mano", categoriasRenombradas: "Categorías renombradas", ordenCategorias: "Orden de las categorías",
  itemsAlquilerManual: "Items marcados como alquiler proveedor",
  preparados: "Items marcados como preparados", checkeados: "Items marcados como cargados",
  pendientes: "Cosas a medias (lo que falta por preparar)",
  marcasRevisar: "Items con la cantidad cambiada tras marcarlos",
  vueltos: "Items marcados como vueltos", roturas: "Roturas contadas",
  notasCheck: "Recordatorios de notas hechos",
  valoresCalculados: "Foto de cantidades automáticas",
};

// Compara el estado anterior y el recibido y devuelve frases cortas ("Pax adultos: 65 → 88")
function resumirCambios(prev, nuevo) {
  const cambios = [];
  const claves = new Set([...Object.keys(prev || {}), ...Object.keys(nuevo || {})]);
  claves.forEach(k => {
    if (k === "eventoNubeId" || k === "formularioRespuestas") return;
    const a = prev?.[k], b = nuevo?.[k];
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    const etiqueta = ETIQUETAS_CAMPO[k] || k;
    // Las cantidades se dicen UNA A UNA, con nombre y con el antes y el después. Es lo
    // que de verdad tiene que ver quien está cargando el camión: "Regletas: 3 → 5" le
    // dice qué volver a contar; "Cantidades editadas a mano (modificado)", nada.
    if (k === "overridesManuales") {
      cambiosDeCantidad(a, b).forEach(t => cambios.push(t));
      return;
    }
    // Y esta es la consecuencia de la anterior, no un cambio aparte: decirla también
    // sería contar dos veces lo mismo en un aviso que solo enseña las cuatro primeras.
    if (k === "marcasRevisar") return;
    if (typeof b === "boolean" || typeof a === "boolean") {
      cambios.push(`${etiqueta}: ${b ? "sí" : "no"}`);
    } else if (Array.isArray(a) || Array.isArray(b) || typeof a === "object" || typeof b === "object") {
      const na = Array.isArray(a) ? a.length : Object.keys(a || {}).length;
      const nb = Array.isArray(b) ? b.length : Object.keys(b || {}).length;
      cambios.push(na !== nb ? `${etiqueta}: ${na} → ${nb}` : `${etiqueta} (modificado)`);
    } else {
      const fmt = (v) => (v === "" || v === null || v === undefined) ? "—" : v;
      cambios.push(`${etiqueta}: ${fmt(a)} → ${fmt(b)}`);
    }
  });
  return cambios;
}

// horasLogistica, importeLogistica, fmtLogistica y totalLogistica están en
// ./checklist-format.js.

// FASES_TIEMPO y estimarTiemposCarga están en ./tiempos-carga.js (compartidas con
// ModalModoCarga).
// calcularCalibracion y checklistDeEventoGuardado están en ./calibracion.js.
// sumarMinutosHora está en ./tiempos-carga.js.

// fmtRecogidas y fmtCompras están en ./checklist-format.js.

// generarHTMLWord está en ./checklist-format.js.

// El catálogo de precios (leerPrecios, guardarPrecios, fusionarPreciosNube,
// parsePreciosPegados) está en ./precios.js (compartido con ModalModoCarga). Vive SOLO
// en Firestore: el repositorio es público y un catálogo de precios de compra revela
// márgenes.

// HORA_OSCURO, HORA_CLARO, esHoraDeOscuro, leerPreferenciaTema y temaSegunPreferencia
// están en ./tema.js (compartido con main.jsx y formulario/main.jsx).

// Normaliza un texto para buscar sin importar tildes ni mayúsculas.
function _norm(s) {
  return sinTildes(s).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

// Los conceptos de las recogidas se escriben con el verbo delante ("Recoger
// generador"), y al reutilizarlos para el aviso de devolución quedaba un
// "Devolución: Recoger generador" que se lee al revés. Para la devolución se deja
// solo el objeto: "Devolución: generador". Si al quitarlo no queda nada, se
// respeta el texto original tal cual.
function soloObjeto(concepto) {
  const txt = String(concepto ?? "");
  const limpio = txt.replace(/^\s*(recoger|recogida de|recogida|recojer)\s+/i, "").trim();
  return limpio || txt;
}

// ─── DIÁLOGO PROPIO (sustituye a window.prompt/confirm, que rompen la estética) ─
// ─── SELECT CON OPCIÓN "OTRO..." ───────────────────────────────────────────────
// Como un <select> normal, pero con una opción "+ Otro..." al final que revela un
// campo de texto para escribir un valor que no esté en la lista (ej. un estilo de
// plato puntual que no se pide siempre). Los valores nuevos que se escriben se
// guardan en este navegador (localStorage, independiente del evento) para que la
// próxima vez ya aparezcan como una opción más de la lista, en cualquier evento.
// SelectConOtro está en ./components/SelectConOtro.jsx y Dialogo en ./components/Dialogo.jsx.

// ─── MODAL VISTA PREVIA ───────────────────────────────────────────────────────
// ModalVistaPrevia está en ./components/ModalVistaPrevia.jsx.

// ModalModoCarga está en ./components/ModalModoCarga.jsx.

// ─── EL FORMULARIO DE OFICINA: EL ENLACE Y LA BANDEJA ─────────────────────────
// Las dos puntas del canal con la oficina, en una sola pantalla: de dónde sale el
// enlace que se les pasa, y qué han mandado por él.
//
// Aplicar un envío NO escribe nada a escondidas: abre el evento con los datos ya
// puestos para que se revisen. Lo que la oficina no contestó se queda con el valor
// por defecto de la app y sale marcado aquí, para saber qué mirar.
// Un envío en la bandeja: a qué evento va, qué contestaron y qué se puede hacer con
// él. Los ya revisados se ven igual, pero apagados y diciendo dónde acabaron.
// De qué evento habla un envío, para poder nombrarlo en un aviso
// ModalFormularioOficina extraído a src/components/ModalFormularioOficina.jsx

// ModalRecalcular está en ./components/ModalRecalcular.jsx y ModalAgregarItems
// (con su helper parseItemsPegados) en ./components/ModalAgregarItems.jsx.

// Lee el estado guardado (link ?c=... o localStorage) de forma síncrona, ANTES del primer
// render, para que cada useState arranque ya con el valor correcto. Hacerlo en un efecto
// (después del montaje) provoca una carrera con el guardado automático: en StrictMode,
// donde React ejecuta los efectos del montaje dos veces, el efecto de guardado puede
// escribir los valores por defecto en localStorage antes de que el de carga los restaure.
// Nombres de los eventos que este dispositivo ya dio por subidos a la nube. Sirve
// para distinguir "creado aquí y aún sin subir" de "borrado desde otro dispositivo".
const CLAVE_SINCRONIZADOS = "gula_eventos_sincronizados";
// Renombrar una checklist que aún no ha llegado a su apunte del calendario: {de, a}
const CLAVE_RENOMBRE_PENDIENTE = "gula_renombre_pendiente";
function leerSincronizados() {
  const v = leerJSON(CLAVE_SINCRONIZADOS, []);
  return Array.isArray(v) ? v : [];
}
function guardarSincronizados(nombres) {
  guardarJSON(CLAVE_SINCRONIZADOS, nombres);
}

// ─── LINK DE SOLO MARCAR ───────────────────────────────────────────────────────
// El link de un evento se le pasa a quien carga el camión. Hasta ahora daba lo mismo
// que a ti: podía cambiar cantidades, quitar items o tocar la configuración sin
// querer, y eso se sincroniza a todo el mundo. Con "?solo=1" la pantalla se queda en
// modo marcar: se ve la checklist, se abre Modo carga y se marca todo lo que haga
// falta, pero no se puede cambiar QUÉ se carga.
//
// Es una barrera contra el despiste, no contra alguien con mala idea: quien tenga el
// link y sepa quitarle el "?solo=1" vuelve a poder editar. Para impedirlo de verdad
// haría falta que la nube distinguiera quién escribe cada campo, y eso son otras
// reglas y otro día.
// Basta con "solo=1". ANTES exigía ADEMÁS que hubiera "evento=", y eso lo dejaba
// muerto justo cuando no hay nube: sin ella el link no lleva "evento=" sino la
// checklist dentro ("?c=..."), así que "Link para marcar" copiaba un link que se abría
// editable como cualquier otro, sin avisar de nada. Pidiendo solo "solo=1" funciona con
// las dos formas de link.
function esSoloMarcar() {
  try {
    return !!new URLSearchParams(window.location.search).get("solo");
  } catch (e) { return false; }
}

// "Link para marcar" abre DIRECTO en Modo carga, en Salida. Antes aterrizaba en la
// checklist entera y había que encontrar y pulsar "Modo carga": para quien recibe el
// link por WhatsApp y solo tiene que ir marcando lo que sube al camión, eso es una
// pantalla de más y una que no le hace falta. Dentro tiene Salida y Vuelta, que es lo
// que marca logística, y sigue pudiendo salir de ahí si necesita mirar otra cosa.
//
// Va en su propia marca ("carga=1") y no colgado de "solo=1" a propósito: los links
// que ya se mandaron llevan solo "solo=1" y tienen que seguir abriéndose como se
// abrían. Los nuevos llevan las dos.
function abreEnModoCarga() {
  try {
    return !!new URLSearchParams(window.location.search).get("carga");
  } catch (e) { return false; }
}

// Solo ver: la checklist entera para consultarla, sin poder marcar NADA. Es el link
// del metre — necesita saber qué hay y cuánto, pero las marcas de carga son de
// logística y una casilla tocada por error deja a alguien pensando que algo está
// cargado cuando no lo está. Lleva "solo=1" además (misma lectura, sin edición) y lo
// único que quita de más es la entrada a Modo carga.
function esSoloVista() {
  try {
    return !!new URLSearchParams(window.location.search).get("vista");
  } catch (e) { return false; }
}

function leerEstadoGuardado() {
  try {
    const params = new URLSearchParams(window.location.search);
    const c = params.get("c");
    // Se sanea SIEMPRE al entrar: un campo con el tipo equivocado (de un ?c= viejo o
    // manipulado) tumbaba la app al dibujar, y como el estado se guarda, recargar
    // volvía a tumbarla. Ver src/estado.js.
    if (c) return { estado: sanearEstado(JSON.parse(decodeURIComponent(c))), desdeLink: true };
    const guardado = leerTexto("gula_checklist_estado");
    if (guardado) return { estado: sanearEstado(JSON.parse(guardado)), desdeLink: false };
  } catch (e) { /* link corrupto, localStorage no disponible, o JSON inválido: se ignora */ }
  return { estado: {}, desdeLink: false };
}

// SegmentedControl está en ./components/SegmentedControl.jsx y ListaColapsable en
// ./components/ListaColapsable.jsx.

// FilaItem está en ./components/FilaItem.jsx.

// ─── APP PRINCIPAL ────────────────────────────────────────────────────────────
export default function App({ onCerrarSesion } = {}) {
  // El archivo de eventos (colección "indice") es del EQUIPO y sus reglas piden sesión
  // iniciada. Quien abre un link de un evento no la tiene —a propósito: el link se manda
  // al móvil del personal sin darles la app entera— así que sus intentos de sincronizar
  // el archivo se rechazaban siempre y salía un "No se ha podido guardar en la nube"
  // rojo en cada cambio. El evento SÍ se guardaba (sus reglas no piden sesión); lo que
  // fallaba era el archivo, que no es suyo y no tiene por qué tocar.
  // Acceso.jsx solo pasa onCerrarSesion cuando hay sesión de verdad: por eso vale de señal.
  const haySesionEquipo = !!onCerrarSesion;
  const [{ estado: estadoInicial, desdeLink: linkAbiertoInicial }] = useState(leerEstadoGuardado);
  const [evento, setEvento]         = useState(estadoInicial.evento ?? "boda");
  const [nombreEvento, setNombreEvento] = useState(estadoInicial.nombreEvento ?? "");
  const [fechaEvento, setFechaEvento]   = useState(estadoInicial.fechaEvento ?? "");
  const [horaInicio, setHoraInicio]     = useState(estadoInicial.horaInicio ?? "");
  const [ubicacion, setUbicacion]       = useState(estadoInicial.ubicacion ?? "");
  const [notasEvento, setNotasEvento]   = useState(estadoInicial.notasEvento ?? "");
  const [pax, setPax]               = useState(estadoInicial.pax ?? 80);
  const [ninos, setNinos]           = useState(estadoInicial.ninos ?? 0);
  // Solo producción: pax de cada día de rodaje/producción (ej. [12, 17, 12]). Lo
  // reutilizable se calcula para el día de MÁS pax y lo consumible para la SUMA.
  const [diasProduccion, setDiasProduccion] = useState(estadoInicial.diasProduccion ?? []);
  const diasPaxValidos = evento === "produccion" ? diasProduccion.map(d => parseInt(d, 10)).filter(n => n > 0) : [];
  // El pax que manda para las carpas: se montan una vez y se quedan, así que van por
  // el día de más gente, no por la suma de todos.
  const paxCarpas = diasPaxValidos.length ? Math.max(...diasPaxValidos) : pax;
  const [barraCoctel, setBarraCoctel] = useState(estadoInicial.barraCoctel ?? true);
  const [horasCoctel, setHorasCoctel] = useState(estadoInicial.horasCoctel ?? 2);
  const [barraCopas, setBarraCopas]   = useState(estadoInicial.barraCopas ?? false);
  const [horasCopas, setHorasCopas]   = useState(estadoInicial.horasCopas ?? 4);
  const [dobleServicio, setDobleServicio]             = useState(estadoInicial.dobleServicio ?? false);
  // Qué dobla en concreto con "primero + segundo": cubiertos y cristalería por
  // separado, en vez de todo atado al mismo dobleServicio (que ahora solo manda en
  // el plato). Sin contestar la pregunta de seguimiento del formulario (eventos de
  // antes de esta tarea), cae al propio dobleServicio — comportamiento de siempre.
  // La cava nunca dobló con dobleServicio, así que su fallback es fijo a false.
  const [dobleTenedor, setDobleTenedor] = useState(estadoInicial.dobleTenedor ?? estadoInicial.dobleServicio ?? false);
  const [dobleCuchillo, setDobleCuchillo] = useState(estadoInicial.dobleCuchillo ?? estadoInicial.dobleServicio ?? false);
  const [dobleCuchara, setDobleCuchara] = useState(estadoInicial.dobleCuchara ?? estadoInicial.dobleServicio ?? false);
  const [dobleVino, setDobleVino] = useState(estadoInicial.dobleVino ?? estadoInicial.dobleServicio ?? false);
  const [dobleAgua, setDobleAgua] = useState(estadoInicial.dobleAgua ?? estadoInicial.dobleServicio ?? false);
  const [dobleCava, setDobleCava] = useState(estadoInicial.dobleCava ?? false);
  // Barril de cerveza (30L/50L, con tirador): descuenta esos litros de los tercios
  // necesarios en vez de sustituirlos del todo — puede haber tercios y barril a la
  // vez (el barril cubre parte y el resto se completa con botellín), solo barril
  // (si cubre todo lo necesario) o solo tercios (si no se lleva barril)
  const [tamanoBarril, setTamanoBarril] = useState(estadoInicial.tamanoBarril ?? "No lleva");
  const [numBarriles, setNumBarriles]   = useState(estadoInicial.numBarriles ?? 1);
  const [llevaEntrante, setLlevaEntrante]             = useState(estadoInicial.llevaEntrante ?? false);
  // Canapés del cóctel en cuchara de porcelana: cuántos distintos (cada uno, una por persona)
  const [llevaCucharasPorcelana, setLlevaCucharasPorcelana] = useState(estadoInicial.llevaCucharasPorcelana ?? false);
  const [numCucharasPorcelana, setNumCucharasPorcelana] = useState(estadoInicial.numCucharasPorcelana ?? 1);
  // Entrante compartido en plato (independiente de los chupitos del cóctel): cuántas personas
  // comparten cada plato y cuántos entrantes distintos se reparten
  const [entranteCompartido, setEntranteCompartido] = useState(estadoInicial.entranteCompartido ?? false);
  const [numEntrantesCompartir, setNumEntrantesCompartir] = useState(estadoInicial.numEntrantesCompartir ?? 1);
  // "Lleva canapés" hacía dos cosas a la vez: sumar bandejas Y dejar los platos fuera
  // de la carga, y en una boda normal hay canapés en el cóctel Y platos en el banquete,
  // así que marcarlo te dejaba sin platos. Ahora las bandejas van siempre (por pax) y
  // lo único que se marca es si el servicio es entero de bandeja. La casilla vieja ya
  // no existe: se conserva su valor guardado solo para heredarlo aquí, y así los
  // eventos de antes siguen generando su misma lista.
  const [llevaCanapes] = useState(estadoInicial.llevaCanapes ?? false);
  const [soloBandeja, setSoloBandeja] = useState(estadoInicial.soloBandeja ?? estadoInicial.llevaCanapes ?? false);
  const [llevaPaella, setLlevaPaella]                 = useState(estadoInicial.llevaPaella ?? false);
  const [tipoPaella, setTipoPaella]                   = useState(estadoInicial.tipoPaella ?? "Auto");
  // 0 = las que salgan de la gente (una cada 30). Se guarda el 0 en vez de la cuenta
  // ya hecha para que al cambiar el pax se recalcule solo, como antes de poder ponerlo
  // a mano; en cuanto se escribe un número, manda ese.
  const [numPaellas, setNumPaellas]                   = useState(estadoInicial.numPaellas ?? 0);
  const [estiloPlatoPrincipal, setEstiloPlatoPrincipal] = useState(estadoInicial.estiloPlatoPrincipal ?? "Blanco liso");
  // En producción el plato de postre siempre fue el negro/gris, así que ese es su
  // valor de partida; en el resto de eventos, blanco. Solo aplica cuando el evento
  // no trae ya un estilo guardado.
  const [estiloPlatoPostre, setEstiloPlatoPostre]       = useState(estadoInicial.estiloPlatoPostre ?? (estadoInicial.evento === "produccion" ? "Negro/gris" : "Blanco"));
  const [llevaArmarioCaliente, setLlevaArmarioCaliente] = useState(estadoInicial.llevaArmarioCaliente ?? false);
  // En producción siempre llevaba mesas calientes, sin preguntar (rodajes largos, el
  // pase se mantiene caliente todo el día); en el resto no existían ni se ofrecían.
  // Mismo criterio que llevaCarpas: el "casi siempre sí" de producción no lo pierde
  // ningún evento ya guardado antes de esto.
  const [llevaMesasCalientes, setLlevaMesasCalientes] = useState(estadoInicial.llevaMesasCalientes ?? ((estadoInicial.evento ?? "boda") === "produccion"));
  // 0 = el mínimo de serie (GASTROS_MINIMO en checklist-generadores.js); un número
  // manda sobre esa cuenta, igual que numPaellas.
  const [numGastros, setNumGastros] = useState(estadoInicial.numGastros ?? 0);
  // 0 = sin buffets contestados en el formulario (no aparece la línea en la
  // checklist); un número manda y en producción sube el mínimo de siempre por pax,
  // nunca lo baja (ver checklist-generadores.js).
  const [numMesasBuffet, setNumMesasBuffet] = useState(estadoInicial.numMesasBuffet ?? 0);
  // Platos (pequeños) por persona para los buffets: 0 = se come con la mano o en servilleta
  const [platosBuffet, setPlatosBuffet] = useState(estadoInicial.platosBuffet ?? 0);
  // Tronas: solo las que se digan; sin decir (null) no va ninguna (checklist-generadores.js)
  const [numTronas, setNumTronas] = useState(estadoInicial.numTronas ?? null);
  const [llevaCornerVermut, setLlevaCornerVermut] = useState(estadoInicial.llevaCornerVermut ?? false);
  const [llevaCornerAperol, setLlevaCornerAperol] = useState(estadoInicial.llevaCornerAperol ?? false);
  // Plancha de gas: en producción va fija; en el resto es opcional. Suma 1 bombona.
  const [llevaPlanchaGas, setLlevaPlanchaGas] = useState(estadoInicial.llevaPlanchaGas ?? false);
  // Cada plancha lleva SU bombona: antes la plancha era un sí/no y sumaba una sola, así
  // que poner una segunda a mano no subía el gas y se salía con una bombona de menos.
  const [numPlanchasGas, setNumPlanchasGas] = useState(estadoInicial.numPlanchasGas ?? 1);
  // Platos y cubiertos se pueden poner en "No llevan" para servicio de solo bandejas /
  // finger food (cóctel de pie). Van por separado por si solo se quita uno de los dos.
  const [llevaPlatos, setLlevaPlatos]       = useState(estadoInicial.llevaPlatos ?? true);
  // Los eventos guardados antes de separar postre de principal no tienen este campo:
  // se hereda de llevaPlatos para que sigan generando exactamente la misma lista.
  const [llevaPlatosPostre, setLlevaPlatosPostre] = useState(estadoInicial.llevaPlatosPostre ?? estadoInicial.llevaPlatos ?? true);
  const [llevaCubiertos, setLlevaCubiertos] = useState(estadoInicial.llevaCubiertos ?? true);
  const [numCamareros, setNumCamareros]                 = useState(estadoInicial.numCamareros ?? 0);
  // Ratio de camareros configurable: "1 camarero cada X pax". 0 = automático (usa el
  // recomendado por tipo de evento: boda/comunión 12, corporativo 18, cumple/produ 20).
  const [paxPorCamarero, setPaxPorCamarero]             = useState(estadoInicial.paxPorCamarero ?? 0);
  // Staff extra (cocina, producción, refuerzo...) que no sirve mesas pero también
  // consume agua/vasos: se suma a los camareros para calcular esos consumibles
  const [numStaff, setNumStaff]                         = useState(estadoInicial.numStaff ?? 0);
  const [tipoBandejas, setTipoBandejas] = useState(estadoInicial.tipoBandejas ?? "Mixto");
  const [tipoHorno, setTipoHorno]       = useState(estadoInicial.tipoHorno ?? "Pequeño");
  const [tipoBBQ, setTipoBBQ]           = useState(estadoInicial.tipoBBQ ?? "No lleva");
  // Cuántas de cada barbacoa del almacén; null = sin decir (va la de siempre por pax)
  const [barbacoasLadrillo, setBarbacoasLadrillo] = useState(estadoInicial.barbacoasLadrillo ?? null);
  const [barbacoasRedondas, setBarbacoasRedondas] = useState(estadoInicial.barbacoasRedondas ?? null);
  const [barbacoasRectangular, setBarbacoasRectangular] = useState(estadoInicial.barbacoasRectangular ?? null);
  // Los eventos guardados hasta ahora llevan mesVerano: true (era el único valor
  // posible, no había control) y ningún dato de temporada. Los que YA HAN PASADO se
  // quedan fijados en lo que tuvieran, para que su lista no cambie de cifras; los que
  // están por venir pasan a automático y se corrigen solos por su fecha.
  const [estacion, setEstacion] = useState(() => temporadaInicial(estadoInicial));
  const mesVerano = esVerano(estacion, fechaEvento);
  const [tieneBrindisCava, setTieneBrindisCava] = useState(estadoInicial.tieneBrindisCava ?? false);
  const [tieneFrituras, setTieneFrituras]       = useState(estadoInicial.tieneFrituras ?? false);
  const [numFrituras, setNumFrituras]           = useState(estadoInicial.numFrituras ?? 1);
  const [llevaChillOut, setLlevaChillOut]       = useState(estadoInicial.llevaChillOut ?? false);
  const [numChillOut, setNumChillOut]           = useState(estadoInicial.numChillOut ?? 1);
  const [fuerzaTextilTela, setFuerzaTextilTela] = useState(estadoInicial.fuerzaTextilTela ?? false);
  const [llevaPalomitera, setLlevaPalomitera]       = useState(estadoInicial.llevaPalomitera ?? false);
  // En producciones casi siempre van carpas (sitio al aire libre de por sí), así que
  // ahí empiezan activadas — el interruptor está para los sitios que ya tienen sombra
  // propia. En el resto de eventos es la excepción (fincas con nave o interior), así
  // que empiezan apagadas: nadie que abra una boda de antes de esta pregunta se
  // encuentra carpas que no pidió.
  const [llevaCarpas, setLlevaCarpas]               = useState(estadoInicial.llevaCarpas ?? ((estadoInicial.evento ?? "boda") === "produccion"));
  const [llevaGenerador, setLlevaGenerador]         = useState(decisionGenerador(estadoInicial));
  const [furgoAlquiler, setFurgoAlquiler] = useState(estadoInicial.furgoAlquiler ?? null);
  const [segundoCamion, setSegundoCamion] = useState(estadoInicial.segundoCamion ?? null);
  // Mobiliario de alquiler (Event Style): mesas altas, sofás, muebles de barra... No es
  // material nuestro, así que además de salir en la carga hay que ir a por él y devolverlo.
  const [llevaMobiliarioAlquiler, setLlevaMobiliarioAlquiler] = useState(estadoInicial.llevaMobiliarioAlquiler ?? false);
  // Si no se dice proveedor, conceptoAlquiler() usa el fijo de siempre (Event Style).
  const [proveedorMobiliarioAlquiler, setProveedorMobiliarioAlquiler] = useState(estadoInicial.proveedorMobiliarioAlquiler ?? "");
  // Hojas de alquiler adjuntadas desde el formulario (Dealde, Event Style...), para tener
  // registro. Se acumulan; handleAplicarEnvio() decide cuáles son nuevas al llegar un envío.
  const [archivosAlquiler, setArchivosAlquiler] = useState(estadoInicial.archivosAlquiler ?? []);
  // Carpas de alquiler (SOS): las 8 del almacén cubren casi todo, pero cuando el cálculo
  // pide más hay que alquilar las que falten. Solo en producciones.
  const [alquilaCarpas, setAlquilaCarpas] = useState(estadoInicial.alquilaCarpas ?? false);
  // Cuántas carpas hacen falta. 0 = las que salgan de la cuenta por pax; cualquier
  // otro número manda sobre ella (lo pone quien ha visto el sitio, o el formulario).
  const [numCarpas, setNumCarpas] = useState(estadoInicial.numCarpas ?? 0);
  // Parabanes: mobiliario de exterior nuevo, sin fórmula propia por pax (a diferencia
  // de las carpas) — la cantidad la pone quien ha visto el sitio. Excepción en los
  // cinco tipos de evento, así que empieza apagado siempre.
  const [llevaParabanes, setLlevaParabanes] = useState(estadoInicial.llevaParabanes ?? false);
  const [numParabanes, setNumParabanes] = useState(estadoInicial.numParabanes ?? 0);
  // Mesas altas: 2 por barra, 4 si son 100 pax o más. Sin barras contestadas (0), cae
  // sola al cálculo viejo por pax — ver calcMesasAltas en calculos.js.
  const [numBarras, setNumBarras] = useState(estadoInicial.numBarras ?? 0);
  // Color de los manteles. Vacío = el de siempre según el tipo de evento, para que un
  // evento guardado antes de existir esta opción cargue exactamente lo mismo.
  const [colorManteles, setColorManteles] = useState(estadoInicial.colorManteles ?? "");
  const [porcentajeBeige, setPorcentajeBeige] = useState(estadoInicial.porcentajeBeige ?? 50);
  const [llevaJarrasCristal, setLlevaJarrasCristal] = useState(estadoInicial.llevaJarrasCristal ?? false);
  // Independiente de si hay barra libre: puede que no haya cóctel ni copas y aun así
  // se sirva vino/agua/cava con la comida. Por defecto SÍ, como se calculaba siempre
  // antes de existir esta pregunta.
  const [llevaCristaleria, setLlevaCristaleria]     = useState(estadoInicial.llevaCristaleria ?? true);
  // Por defecto SÍ, como se calculaba siempre antes de existir esta pregunta — un
  // evento guardado antes de esto sigue pidiendo hielo igual que siempre.
  const [llevaHielo, setLlevaHielo]                 = useState(estadoInicial.llevaHielo ?? true);
  // "No" significa que la trae el cliente/la finca (bebida aparte); por defecto SÍ
  // (la pone Gula), igual que se calculaba siempre antes de existir esta pregunta.
  const [llevaBebida, setLlevaBebida]               = useState(estadoInicial.llevaBebida ?? true);
  const [tipoCafetera, setTipoCafetera]             = useState(estadoInicial.tipoCafetera ?? "Nespresso");
  // Por defecto SÍ es para invitados (como se calculaba siempre antes de esta
  // pregunta): un evento guardado antes de existir esto carga exactamente lo mismo.
  const [cafeParaInvitados, setCafeParaInvitados]   = useState(estadoInicial.cafeParaInvitados ?? true);
  const [extraBandejasMadera, setExtraBandejasMadera] = useState(estadoInicial.extraBandejasMadera ?? 0);
  const [extraBandejasPlata, setExtraBandejasPlata]   = useState(estadoInicial.extraBandejasPlata ?? 0);
  const [llevaJamonero, setLlevaJamonero]             = useState(estadoInicial.llevaJamonero ?? false);
  // Por defecto SÍ hay tarta: hasta ahora la mesa y los platos se cargaban siempre en
  // boda y comunión, y un evento guardado antes de esto tiene que abrirse igual que
  // estaba. Solo desmarcándolo se quitan (y con ellos la pala y el cuchillo).
  const [llevaTarta, setLlevaTarta]                   = useState(estadoInicial.llevaTarta ?? true);
  const [personasPorPlatoEntrante, setPersonasPorPlatoEntrante] = useState(estadoInicial.personasPorPlatoEntrante ?? 4);
  const [llevaAguasPequenas, setLlevaAguasPequenas]   = useState(estadoInicial.llevaAguasPequenas ?? false);
  // En rodaje las aguas pequeñas van siempre: lo que se elige es el envase. Vacío =
  // como estaba, sin decir nada, para no cambiar los rodajes ya guardados.
  const [tipoAguaPequena, setTipoAguaPequena] = useState(estadoInicial.tipoAguaPequena ?? "");
  const [hayDesayuno, setHayDesayuno]                 = useState(estadoInicial.hayDesayuno ?? false);
  const [tipoNevera, setTipoNevera]         = useState(estadoInicial.tipoNevera ?? "Mediana");
  const [tipoCongelador, setTipoCongelador] = useState(estadoInicial.tipoCongelador ?? "Mediana");
  // Sin proveedor por defecto a propósito: un evento recién creado desde el calendario no
  // ha decidido nada de esto todavía, y darle "Dealde" de fábrica colaba ese proveedor en
  // la checklist (y en su recogida) sin que nadie lo hubiera elegido. Con "" no sale
  // ningún botón marcado en el selector (SegmentedControl no resalta nada que no
  // coincida con ninguna opción) y checklist-generadores.js lo llama "sin elegir" en vez
  // de inventarse un proveedor.
  const [origenSillas, setOrigenSillas]     = useState(estadoInicial.origenSillas ?? ""); // "" (sin elegir) | Dealde | Carvillo | Nuestras | No llevan
  // De qué tipo son las mesas donde SE SIENTA la gente. Las de cocina no se eligen: son
  // siempre rectangulares de 1,80, que es sobre lo que se prepara el servicio.
  // Las redondas no son nuestras, van de alquiler.
  const [tipoMesa, setTipoMesa] = useState(estadoInicial.tipoMesa ?? TIPO_MESA_POR_DEFECTO);
  // Equipo de logística (montaje/desmontaje): cada persona con su propio horario.
  // Si hay un estado guardado con el formato antiguo (horario general) se migra a una fila.
  const [logisticaEquipo, setLogisticaEquipo] = useState(estadoInicial.logisticaEquipo ?? (
    estadoInicial.logisticaQuien || estadoInicial.logisticaInicio || estadoInicial.logisticaFin
      ? [{ nombre: estadoInicial.logisticaQuien || "", inicio: estadoInicial.logisticaInicio || "", fin: estadoInicial.logisticaFin || "" }]
      : []
  )); // [{ nombre, inicio, fin, furgoneta }]
  const [tarifaLogistica, setTarifaLogistica] = useState(estadoInicial.tarifaLogistica ?? 10); // €/hora
  // Plus por poner furgoneta propia: 25€ por defecto (rango habitual 20-30€/evento,
  // por encima del kilometraje oficial de 0,26€/km para que compense). Modificable.
  const [plusFurgoneta, setPlusFurgoneta]     = useState(estadoInicial.plusFurgoneta ?? 25);
  // Recogidas: alquileres/equipo de otros proveedores que hay que devolver o recoger en
  // una fecha/hora concreta (camión plataforma, furgonetas, flores, armario caliente...)
  const [recogidas, setRecogidas] = useState(estadoInicial.recogidas ?? []); // [{ concepto, fecha, hora, notas }]
  // Compras: cosas que hay que comprar para el evento, con fecha límite y aviso previo.
  const [compras, setCompras] = useState(estadoInicial.compras ?? []); // [{ concepto, fecha, cantidad, comprado }]
  // Cronómetros de Modo carga: mide lo que se tarda de verdad cargando y descargando.
  // Por fase: { ms: acumulado en pausa, running: bool, since: timestamp del arranque }.
  const [cronos, setCronos] = useState(estadoInicial.cronos ?? {}); // { carga:{...}, descarga:{...} }
  // Categorías renombradas por el usuario: { "nombre original": "nombre nuevo" }
  const [categoriasRenombradas, setCategoriasRenombradas] = useState(estadoInicial.categoriasRenombradas ?? {});
  const [openCategories, setOpenCategories] = useState({});
  // El link de solo ver (el del metre) abre DIRECTO en la hoja: es la vista buena para
  // quien tiene que saber qué hay y qué se devuelve, no la lista de carga con sus
  // casillas. Al cerrarla queda la checklist, también de solo lectura.
  const [modalPrevia, setModalPrevia]   = useState(esSoloVista);
  const [modalAgregar, setModalAgregar] = useState(false);
  const [compartirMsg, setCompartirMsg] = useState("");
  const [menuCompartir, setMenuCompartir] = useState(false);
  const [agregadosTag, setAgregadosTag] = useState("");
  // Confirmación temporal de qué se acaba de guardar (plantilla o evento), para que
  // quede claro cuál de los dos botones se pulsó
  const [guardadoPlantillaMsg, setGuardadoPlantillaMsg] = useState("");
  const [guardadoEventoMsg, setGuardadoEventoMsg] = useState("");
  const [itemsManuales, setItemsManuales] = useState(estadoInicial.itemsManuales ?? []); // [{ label, cantidad, categoria }] — añadidos a mano por el usuario
  const [overridesManuales, setOverridesManuales] = useState(estadoInicial.overridesManuales ?? {}); // { "categoria::label": "cantidad editada a mano" }
  const [itemsOcultos, setItemsOcultos] = useState(estadoInicial.itemsOcultos ?? {}); // { "categoria::label": true } — items calculados quitados de la lista
  const [nombresManuales, setNombresManuales] = useState(estadoInicial.nombresManuales ?? {});
  // La unidad escrita a mano en una fila ("cajas", "sacos"...). Sin entrada, la de la
  // app: la del generador, las cajas/bateas que se calculan solas o la de por defecto.
  const [unidadesManuales, setUnidadesManuales] = useState(estadoInicial.unidadesManuales ?? {}); // { "categoria::labelOriginal": "unidad" }
  // Orden de categorías elegido a mano (lista de nombres). Vacío = el de la app.
  const [ordenCategorias, setOrdenCategorias] = useState(estadoInicial.ordenCategorias ?? []); // { "categoria::labelOriginal": "nombre corregido" }
  // Preparar (sacar del almacén y dejarlo listo) y cargar en el camión son dos momentos
  // distintos, muchas veces de personas distintas: llevan su propio check para poder
  // controlar la preparación sin mezclarla con lo que ya está subido al camión.
  const [preparados, setPreparados] = useState(estadoInicial.preparados ?? {}); // { "categoria::label": true } — marcados como preparados en "Modo carga"
  // Lo que está A MEDIAS: preparado en parte, y el resto pendiente de que llegue (lo
  // trae el proveedor, se compra el martes...). Sin esto se marcaba como preparado o
  // no, y "lo que falta" vivía en la cabeza de alguien. { "categoria::label": { faltan: "20", nota: "proveedor martes" } }
  const [pendientes, setPendientes] = useState(estadoInicial.pendientes ?? {});
  // Items marcados en Modo carga a los que se les cambió la cantidad DESPUÉS de
  // marcarlos: la marca se conserva (es trabajo hecho) pero se señalan para volver a
  // contarlos. Se limpia al volver a tocar su casilla, que es cuando se han revisado.
  const [marcasRevisar, setMarcasRevisar] = useState(estadoInicial.marcasRevisar ?? {});
  const [checkeados, setCheckeados] = useState(estadoInicial.checkeados ?? {}); // { "categoria::label": true } — marcados como "Sale" (cargado) en "Modo carga"
  // Foto de las cantidades AUTOMÁTICAS (sin edición manual) tal como estaban la última vez
  // que se guardó el evento. Sirve para que "Recalcular" pueda detectar si alguna cantidad
  // cambió de valor por un ajuste de fórmula (como este mismo) desde entonces, sin que el
  // usuario tenga que fiarse de la memoria — los items editados a mano nunca se tocan solos.
  const [valoresCalculados, setValoresCalculados] = useState(estadoInicial.valoresCalculados ?? {});
  const [modalRecalcular, setModalRecalcular] = useState(null); // [{ key, label, categoria, anterior, nuevo }] o null
  const [recalcularMsg, setRecalcularMsg] = useState("");
  const [vueltos, setVueltos] = useState(estadoInicial.vueltos ?? {}); // { "categoria::label": true } — marcados como "Vuelve" (devuelto tras el evento)
  const [roturas, setRoturas] = useState(estadoInicial.roturas ?? {}); // { "categoria::label": "2" } — nº de roturas/pérdidas contadas a la vuelta
  const [notasCheck, setNotasCheck] = useState(estadoInicial.notasCheck ?? {}); // { "texto de la nota": true } — recordatorios de las notas marcados como hechos en "Modo carga"
  const [soloVista] = useState(esSoloVista);
  // El link de logística: entra en Modo carga y ahí se queda, sin puerta de salida
  const [soloCarga] = useState(() => abreEnModoCarga() && !esSoloVista());
  // Con el link de solo ver no se entra en Modo carga ni por la puerta de atrás
  const [modoCarga, setModoCarga] = useState(() => abreEnModoCarga() && !esSoloVista());
  // "Solo ver" es "solo marcar" y además sin marcar: hereda todo lo que aquel bloquea
  // (cantidades, nombres, configuración, añadir y quitar items).
  const [soloMarcar] = useState(() => esSoloMarcar() || esSoloVista());
  // El calendario del equipo, a pantalla completa por encima de la checklist
  const [modalCalendario, setModalCalendario] = useState(false);
  // Barra fina pegada arriba en móvil: la cabecera con los botones ocupa casi un tercio
  // de la pantalla, así que dejarla fija entera sería peor. En su lugar, al bajar de la
  // cabecera aparece una tira de ~50px con lo único que se usa mientras se recorre la
  // lista: dónde estás, el buscador y Modo carga. React no repinta si el valor no
  // cambia, así que basta con fijar el booleano en cada scroll.
  const [barraFija, setBarraFija] = useState(false);
  useEffect(() => {
    const alBajar = () => setBarraFija(window.scrollY > 260);
    window.addEventListener("scroll", alBajar, { passive: true });
    alBajar();
    return () => window.removeEventListener("scroll", alBajar);
  }, []);
  // Items marcados a mano como "alquiler proveedor", para los que no llevan Dealde/Carvillo/
  // Novelda/alquiler en el nombre y por tanto no se detectan solos (ej. algo puntual que no
  // está incluido y hay que alquilar aparte)
  const [itemsAlquilerManual, setItemsAlquilerManual] = useState(estadoInicial.itemsAlquilerManual ?? {}); // { "categoria::labelOriginal": true }
  const [editandoNombre, setEditandoNombre] = useState(null); // clave "categoria::label" del item cuyo nombre se está editando
  const [nombreTemporal, setNombreTemporal] = useState("");
  const [alquilerTemporal, setAlquilerTemporal] = useState(false); // checkbox "alquiler proveedor" mientras se edita un item
  // Diálogo propio activo (confirmaciones y campos de texto con la estética de la app)
  const [dialogo, setDialogo] = useState(null); // { tipo, titulo, mensaje, placeholder, valorInicial, textoConfirmar, peligro, onConfirm }
  // Id del evento en la nube (edición compartida): si existe, los cambios se
  // sincronizan con Firestore y el link es corto (?evento=id)
  const [eventoNubeId, setEventoNubeId] = useState(estadoInicial.eventoNubeId ?? null);
  // Lista de frases con lo que acaba de cambiar desde otro dispositivo (null = sin aviso)
  const [hayCambiosRemotos, setHayCambiosRemotos] = useState(null);
  const [nuevoItemLabel, setNuevoItemLabel] = useState("");
  // En el móvil "Añadir item" va plegado: abierto ocupaba la primera pantalla entera
  const [anadirAbierto, setAnadirAbierto] = useState(false);
  // En una columna, la tarjeta que se ha abierto con su atajo ("evento" o "guardados")
  // y sale ahí, debajo de los botones. Sin atajo abierto la configuración no se ve: antes
  // vivía también debajo de la checklist y se veía repetida (ver index.css)
  const [panelArriba, setPanelArriba] = useState(null);
  const listaAntesDeCerrarRef = React.useRef(null);
  // La tarjeta abierta arriba con su atajo se cierra sola en cuanto se baja hasta la
  // lista: se abre para tocar algo, y al seguir hacia la lista ya no hace falta pasar
  // por encima de ella. Al irse de arriba la lista subiría de golpe
  // lo que medía la tarjeta: se mide dónde estaba la lista y se devuelve ahí, sin salto.
  // El anclaje del navegador (overflow-anchor) se apaga en ese momento para no corregir
  // dos veces.
  useEffect(() => {
    if (!panelArriba) return undefined;
    let pendiente = false;
    const mirar = () => {
      pendiente = false;
      // El propio scroll de la corrección llega aquí cuando ya se ha cerrado
      const lista = document.getElementById("checklist-lista");
      if (!lista || !document.querySelector(".main-layout[data-panel]")) return;
      // Por debajo de la tira fija de arriba (si se ve), que es donde empieza la pantalla útil
      const barra = document.querySelector(".barra-fija")?.getBoundingClientRect();
      const tope = barra && barra.height > 0 ? Math.max(0, barra.bottom) : 0;
      const arriba = lista.getBoundingClientRect().top;
      if (arriba > tope + 8) return;
      listaAntesDeCerrarRef.current = arriba;
      document.documentElement.style.overflowAnchor = "none";
      setPanelArriba(null);
    };
    const alMover = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(mirar); } };
    window.addEventListener("scroll", alMover, { passive: true });
    return () => window.removeEventListener("scroll", alMover);
  }, [panelArriba]);
  React.useLayoutEffect(() => {
    const antes = listaAntesDeCerrarRef.current;
    if (panelArriba !== null || antes === null) return;
    listaAntesDeCerrarRef.current = null;
    const lista = document.getElementById("checklist-lista");
    if (lista) window.scrollBy({ top: lista.getBoundingClientRect().top - antes, behavior: "instant" });
    requestAnimationFrame(() => { document.documentElement.style.overflowAnchor = ""; });
  }, [panelArriba]);
  const [nuevoItemCantidad, setNuevoItemCantidad] = useState("");
  const [nuevoItemCategoria, setNuevoItemCategoria] = useState("");
  const [nuevoItemAlquiler, setNuevoItemAlquiler] = useState(false);
  const [categoriaTocada, setCategoriaTocada] = useState(false);
  const [linkAbierto] = useState(linkAbiertoInicial ?? false);
  // Plantillas guardadas con nombre: configuración reutilizable entre eventos
  const [plantillas, setPlantillas] = useState(() => {
    return leerJSON("gula_plantillas", {}) || {};
  });
  // Eventos guardados completos (con nombre, fecha, logística...): archivo de checklists
  // que se pueden recargar o compartir por link en cualquier momento
  const [eventosGuardados, setEventosGuardados] = useState(() => {
    return leerJSON("gula_eventos_guardados", {}) || {};
  });
  // Avisos de recogidas/devoluciones pendientes (hoy o ya pasadas), mirando TODOS los
  // eventos guardados, no solo el que está abierto — para no olvidar recoger/devolver
  // alquileres (camión plataforma, armario caliente, flores...) de ningún evento.
  const [avisosOcultos, setAvisosOcultos] = useState(false);
  // El formulario de oficina: el código del enlace (vive en la nube, compartido por
  // todos los dispositivos) y lo que han mandado por él. Sin nube esto no existe y la
  // app va exactamente igual que antes.
  const [codigoFormulario, setCodigoFormulario] = useState("");
  const [envios, setEnvios] = useState([]);
  const [cargandoEnvios, setCargandoEnvios] = useState(false);
  const [modalFormulario, setModalFormulario] = useState(false);
  const [enlaceCopiado, setEnlaceCopiado] = useState(false);
  // Aviso flotante cuando la oficina manda o cambia algo con la app abierta
  const [avisoEnvios, setAvisoEnvios] = useState(null);
  // Las checklists que se han creado solas al abrir. Automático no puede querer decir
  // invisible: en el archivo aparecen eventos y hay que poder enterarse de cuáles.
  const [checklistsCreadas, setChecklistsCreadas] = useState([]);
  // A quién avisa la oficina por WhatsApp al mandar o cambiar algo. Se guarda en la
  // nube con el código, así que se pone una vez y vale para todos los dispositivos.
  // El número NO va escrito en el código: este repositorio es público.
  const [avisosWhatsapp, setAvisosWhatsapp] = useState([{ nombre: "Raúl · Jefe de logística", tel: "" }]);
  // Los apuntes del calendario, guardados de la carga que YA se hace al arrancar para
  // crear las checklists que se acercan (y escuchados en vivo desde entonces). Van aquí
  // arriba porque la lista del formulario depende de ellos (ver publicarProximos): el
  // array de dependencias de un efecto se evalúa al pintar, y nombrarlos antes de
  // declararlos revienta la app entera con un ReferenceError.
  const [apuntesCalendario, setApuntesCalendario] = useState([]);
  // null hasta leer el calendario: sin él no se puede saber qué checklist se ha quedado
  // sin apunte, y el formulario sigue enseñándolas todas (ver sinApunteEnElCalendario)
  const [codigoCalendario, setCodigoCalendario] = useState(null);
  const [calendarioLeido, setCalendarioLeido] = useState(false);
  const apuntesParaOficina = calendarioLeido ? apuntesCalendario : null;
  const primeraFotoEnviosRef = React.useRef(true);
  useEffect(() => {
    if (!avisoEnvios) return;
    const t = setTimeout(() => setAvisoEnvios(null), 30000);
    return () => clearTimeout(t);
  }, [avisoEnvios]);
  // ¿Hay una versión nueva publicada? Los .js llevan hash en el nombre, así que si el
  // navegador se queda con el index.html en caché sigue cargando la compilación vieja
  // para siempre y no te enteras. Se compara el id de la compilación cargada con el
  // version.json del servidor (pidiéndolo sin caché) al abrir, al volver a la pestaña
  // y cada 10 minutos. Si no hay conexión, no se dice nada.
  const [versionNueva, setVersionNueva] = useState(false);
  // Qué trae la versión nueva, en frases para quien la usa (ver cambios.js). Aparte de
  // versionNueva porque uno es "hay algo" y el otro es "qué es": sin cambios.length no
  // se pinta la lista, pero el aviso sigue saliendo igual.
  const [cambiosNuevaVersion, setCambiosNuevaVersion] = useState([]);
  // El id de la versión nueva, para poder marcar "a esto me estoy actualizando" justo
  // antes de recargar (ver actualizacion.js) — sin esto, el arranque de después no
  // tiene con qué comparar para saber si la actualización llegó de verdad.
  const [idNuevaVersion, setIdNuevaVersion] = useState(null);
  // Si esta carga ES la que se esperaba tras pulsar Actualizar: se comprueba UNA vez al
  // montar, con el build de ahora mismo, y se borra la marca en cuanto se comprueba —
  // no es una función que se pueda seguir llamando después, sino la respuesta a "¿la
  // actualización que se pidió antes de recargar ha llegado?".
  const [actualizacionAplicada] = useState(() => confirmaSiActualizado(__BUILD_ID__));
  // Feedback de que el clic en "Actualizar" ha registrado: recargar tarda un momento
  // (más en 4G), y sin esto no se notaba que había pasado algo hasta que la pantalla
  // parpadeaba de golpe.
  const [actualizando, setActualizando] = useState(false);
  // Los eventos ya pasados se ocultan por defecto: la lista principal muestra solo los
  // PENDIENTES (fecha futura, el más cercano arriba; los sin fecha al final). Los pasados
  // quedan detrás de un "Ver pasados" para no perder el acceso a ellos.
  const [verPasados, setVerPasados] = useState(false);
  const [filtroEventos, setFiltroEventos] = useState("");
  const { eventosPendientes, eventosPasados } = useMemo(() => {
    const hoy = hoyISO();
    const q = _norm(filtroEventos);
    const pend = [], pas = [];
    Object.keys(eventosGuardados).forEach(n => {
      if (q && !_norm(n).includes(q)) return;
      const f = eventosGuardados[n]?.fechaEvento || "";
      if (f && f < hoy) pas.push(n); else pend.push(n);
    });
    pend.sort((a, b) => {
      const fa = eventosGuardados[a]?.fechaEvento || "", fb = eventosGuardados[b]?.fechaEvento || "";
      if (!fa) return 1;
      if (!fb) return -1;
      return fa.localeCompare(fb);
    });
    pas.sort((a, b) => (eventosGuardados[b]?.fechaEvento || "").localeCompare(eventosGuardados[a]?.fechaEvento || ""));
    return { eventosPendientes: pend, eventosPasados: pas };
  }, [eventosGuardados, filtroEventos]);

  // Avisos de recogidas, devoluciones y compras. Avisan CON ANTELACIÓN: entran en la
  // lista cuando faltan DIAS_AVISO días o menos (o si ya están atrasados), no solo el
  // mismo día. Cada aviso lleva su lista y campo para poder marcarlo como hecho.
  //
  // Cinco días y no tres: una recogida de flores o de minutas no se resuelve el mismo
  // día — hay que llamar, confirmar y pasar a por ello. Con tres días la llamada
  // llegaba justa.
  const DIAS_AVISO = 5;
  // Suelo por abajo: una recogida de hace dos meses que nunca se marcó no es un
  // recordatorio, es ruido que tapa lo de esta semana. Se deja de avisar pasado ese
  // tiempo (el dato sigue en el evento, solo desaparece del panel de avisos).
  const DIAS_AVISO_CADUCA = 60;
  const avisosRecogidas = useMemo(() => {
    // OJO con lo que había aquí: `hoy.setHours(0,0,0,0)` seguido de `toISOString()` da
    // el día ANTERIOR en cualquier huso por delante de Greenwich, o sea todo el año en
    // España. La ventana entera iba corrida un día y "hoy" llegaba a la interfaz siendo
    // ayer. Con aISO/enDiasISO se compara el día de calendario con el día de calendario.
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const diaDeHoy = aISO(hoy);
    const limiteISO = enDiasISO(DIAS_AVISO, hoy);
    const diasHasta = (f) => Math.round((new Date(f + "T00:00:00") - hoy) / 86400000);
    const sueloISO = enDiasISO(-DIAS_AVISO_CADUCA, hoy);
    const dentroVentana = (f) => f && f <= limiteISO && f >= sueloISO;
    const avisos = [];
    Object.entries(eventosGuardados).forEach(([nombreEvt, datos]) => {
      (datos.recogidas || []).forEach((r, idx) => {
        if (!r.concepto) return;
        if (dentroVentana(r.fecha) && !r.recogido) avisos.push({ evento: nombreEvt, idx, concepto: r.concepto, fecha: r.fecha, tipo: "Recogida", lista: "recogidas", campo: "recogido", dias: diasHasta(r.fecha) });
        // La devolución NO se avisa mientras la recogida siga pendiente: todavía no hay
        // nada que devolver y el mismo concepto salía dos veces seguidas ("Recogida:
        // generador" y justo debajo "Devolución: generador"), que es lo que hacía que
        // el aviso pareciera duplicado. En cuanto se marca la recogida como hecha,
        // aparece la devolución. Excepción: si la devolución vence hoy o está atrasada
        // se avisa igual aunque nadie marcara la recogida, para no pagar días de más.
        const devVencida = r.fechaDevolucion && diasHasta(r.fechaDevolucion) <= 0;
        if (dentroVentana(r.fechaDevolucion) && !r.devuelto && (r.recogido || devVencida)) {
          avisos.push({ evento: nombreEvt, idx, concepto: soloObjeto(r.concepto), fecha: r.fechaDevolucion, tipo: "Devolución", lista: "recogidas", campo: "devuelto", dias: diasHasta(r.fechaDevolucion) });
        }
      });
      (datos.compras || []).forEach((c, idx) => {
        if (!c.concepto) return;
        if (dentroVentana(c.fecha) && !c.comprado) avisos.push({ evento: nombreEvt, idx, concepto: c.concepto + (c.cantidad ? ` (${c.cantidad})` : ""), fecha: c.fecha, tipo: "Compra", lista: "compras", campo: "comprado", dias: diasHasta(c.fecha) });
      });
    });
    avisos.sort((a, b) => a.fecha.localeCompare(b.fecha));
    return avisos.map(a => ({ ...a, hoyISO: diaDeHoy }));
  }, [eventosGuardados]);
  // Marca una recogida/devolución/compra como hecha desde el propio aviso: se guarda en el
  // evento afectado (nube incluida) y, si es el evento abierto, también en su estado vivo
  const marcarAvisoHecho = (aviso) => {
    const { lista, campo } = aviso;
    const datos = eventosGuardados[aviso.evento];
    if (datos) {
      const nuevoEstado = { ...datos, [lista]: (datos[lista] || []).map((r, idx) => idx === aviso.idx ? { ...r, [campo]: true } : r) };
      guardarEventos({ ...eventosGuardados, [aviso.evento]: nuevoEstado });
      // El doc individual del link compartido también se actualiza si el evento tiene uno
      if (nubeActiva() && nuevoEstado.eventoNubeId) guardarEventoNube(nuevoEstado.eventoNubeId, nuevoEstado).catch(avisarFalloNube);
    }
    // Si el evento del aviso es el que está abierto en el formulario (mismo nombre o
    // mismo id de nube), su estado vivo también se marca — así un "Guardar evento"
    // posterior no pisa el hecho con el pendiente antiguo
    const esElAbierto = aviso.evento === nombreEvento || (datos && datos.eventoNubeId && datos.eventoNubeId === eventoNubeId);
    if (esElAbierto) {
      const setter = lista === "compras" ? setCompras : setRecogidas;
      setter(prev => prev.map((r, idx) => idx === aviso.idx ? { ...r, [campo]: true } : r));
    }
  };
  // Historial para deshacer cambios manuales (cantidad editada o item quitado).
  // Se guarda un snapshot al EMPEZAR a editar cada item (no por cada tecla).
  // El nombre que has escrito ya es de otro evento guardado: no se auto-guarda para no
  // pisarlo, y se dice claramente en vez de dejarlo en silencio.
  // ¿Esta checklist la creó el calendario y todavía le falta lo suyo? Viene puesta en
  // las que se crean solas y se apaga cuando llegan los datos del formulario o cuando
  // alguien dice que ya está. Se guarda con el evento, así que se ve desde cualquier
  // dispositivo y no solo en el que la creó.
  const [sinConfigurar, setSinConfigurar] = useState(estadoInicial.sinConfigurar ?? false);
  // Lo último que mandó la oficina por el formulario, tal cual lo contestó — no entra
  // en ningún cálculo ni se ve en ninguna pantalla de la checklist. Solo sirve para que
  // el propio formulario se rellene solo si vuelven a elegir este evento (ver
  // resumirParaOficina/respuestasParaOficina en formulario/envios.js): sin esto, un
  // evento "ya configurado" seguía preguntándolo todo de cero, aunque ya se hubiera
  // contestado una vez.
  const [formularioRespuestas, setFormularioRespuestas] = useState(estadoInicial.formularioRespuestas ?? null);
  const [nombreOcupado, setNombreOcupado] = useState(false);
  const [historial, setHistorial] = useState([]);
  const ultimaClaveEditadaRef = React.useRef(null);

  // Snapshot de todo el estado configurable — lo usan tanto el link para el móvil
  // como el guardado automático en localStorage
  const getEstadoActual = () => ({
    sinConfigurar,
    evento, nombreEvento, fechaEvento, horaInicio, ubicacion, notasEvento, pax, ninos,
    barraCoctel, horasCoctel, barraCopas, horasCopas, diasProduccion,
    dobleServicio, dobleTenedor, dobleCuchillo, dobleCuchara, dobleVino, dobleAgua, dobleCava,
    tamanoBarril, numBarriles, llevaEntrante, llevaCucharasPorcelana, numCucharasPorcelana, llevaCanapes, soloBandeja, llevaPaella, tipoPaella, numPaellas, // llevaCanapes: solo se conserva para no perderlo al guardar
    estiloPlatoPrincipal, estiloPlatoPostre,
    llevaArmarioCaliente, llevaMesasCalientes, llevaPlanchaGas, numPlanchasGas, llevaPlatos, llevaPlatosPostre, llevaCubiertos, numCamareros, paxPorCamarero, numStaff, tipoBandejas, numGastros, numMesasBuffet, platosBuffet, numTronas, llevaCornerVermut, llevaCornerAperol,
    tipoHorno, tipoBBQ, barbacoasLadrillo, barbacoasRedondas, barbacoasRectangular, estacion, mesVerano,
    tieneFrituras, numFrituras, fuerzaTextilTela, llevaChillOut, numChillOut,
    llevaPalomitera, llevaJarrasCristal, llevaCristaleria, llevaHielo, llevaBebida, tipoCafetera, cafeParaInvitados, llevaCarpas, llevaGenerador, furgoAlquiler, segundoCamion,
    llevaMobiliarioAlquiler, proveedorMobiliarioAlquiler, archivosAlquiler,
    alquilaCarpas, numCarpas, llevaParabanes, numParabanes, numBarras, tieneBrindisCava, colorManteles, porcentajeBeige,
    extraBandejasMadera, extraBandejasPlata, llevaJamonero, llevaTarta,
    personasPorPlatoEntrante, llevaAguasPequenas, tipoAguaPequena, hayDesayuno,
    entranteCompartido, numEntrantesCompartir,
    tipoNevera, tipoCongelador, origenSillas, tipoMesa, itemsManuales, overridesManuales,
    itemsOcultos, nombresManuales, unidadesManuales, categoriasRenombradas, ordenCategorias, itemsAlquilerManual, preparados, pendientes, checkeados, vueltos, roturas, marcasRevisar, notasCheck, cronos,
    valoresCalculados, logisticaEquipo, tarifaLogistica, plusFurgoneta, recogidas, compras, eventoNubeId,
    formularioRespuestas,
  });
  const estadoActualJSON = JSON.stringify(getEstadoActual());

  // Guarda automáticamente en este navegador cada vez que cambia algo, para no perder
  // la configuración si se recarga la página o se cierra sin querer. El estado inicial
  // ya se restauró de forma síncrona (ver leerEstadoGuardado/estadoInicial arriba), así
  // que no hace falta guardia de "carga completada": no hay carrera con StrictMode.
  useEffect(() => {
    // Si esto devuelve false, lo que la persona lleva escrito NO se está guardando en
    // este navegador (modo privado, o sin sitio). Es lo más grave que puede pasar aquí,
    // y hasta ahora ocurría en silencio: queda apuntado con la compilación y el tamaño.
    if (!guardarTexto("gula_checklist_estado", estadoActualJSON)) {
      apuntaEnDiario("almacen-lleno", { bytes: estadoActualJSON.length });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoActualJSON]);

  // Indicador "Guardado ✓": parpadea un instante tras cada cambio (el guardado en el
  // navegador es inmediato). Se salta el primer render para no aparecer al abrir.
  const [guardadoFlash, setGuardadoFlash] = useState(false);
  // Hasta ahora TODOS los guardados en la nube se tragaban su error en silencio: si
  // fallaban (sin conexión, permisos, o el archivo pasado del límite de 1 MB de
  // Firestore) la app parecía haber guardado. Ahora el fallo se ve y no desaparece
  // solo, para poder actuar antes de perder el trabajo hecho.
  const [errorNube, setErrorNube] = useState(null);
  // El aviso decía SIEMPRE "revisa la conexión", fuera cual fuera el fallo. Con una
  // sesión caducada eso manda a mirar el wifi durante un rato largo mientras lo que
  // hace falta es volver a entrar. Cada causa tiene su frase y su arreglo.
  const avisarFalloNube = (e) => {
    const codigo = String(e?.code || "");
    const msg = String(e?.message || e || "");
    // Además del aviso en pantalla, queda apuntado en el diario del navegador (sin
    // nombres, ver src/diario.js): el aviso se cierra y se olvida, y luego "esta mañana
    // no me dejaba guardar" no se puede mirar en ningún sitio.
    if (/permission-denied|unauthenticated/i.test(codigo + " " + msg)) {
      apuntaEnDiario("nube-denegada", { motivo: msg, codigo });
      setErrorNube("La sesión del equipo ha caducado. Los cambios están guardados en este dispositivo: vuelve a entrar para subirlos.");
      return;
    }
    if (/longer than|exceeds|maximum|too large|invalid-argument|resource-exhausted/i.test(codigo + " " + msg)) {
      apuntaEnDiario("nube-llena", { motivo: msg, codigo });
      setErrorNube("El archivo de eventos ya no cabe en la nube. Borra o archiva eventos antiguos para poder seguir guardando.");
      return;
    }
    apuntaEnDiario("nube-fallo", { motivo: msg, codigo });
    setErrorNube("No se ha podido guardar en la nube. Los cambios están en este dispositivo; revisa la conexión.");
  };
  const primerGuardadoRef = React.useRef(true);
  useEffect(() => {
    if (primerGuardadoRef.current) { primerGuardadoRef.current = false; return; }
    setGuardadoFlash(true);
    const t = setTimeout(() => setGuardadoFlash(false), 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoActualJSON]);

  // ─── SINCRONIZACIÓN EN LA NUBE (si hay configuración de Firebase) ──────────
  // Referencias para distinguir nuestros propios guardados de los de otra persona
  const estadoActualJSONRef = React.useRef(estadoActualJSON);
  estadoActualJSONRef.current = estadoActualJSON;
  const ultimoGuardadoNubeRef = React.useRef(estadoActualJSON);
  const ultimoArchivoGuardadoJSONRef = React.useRef(estadoActualJSON);
  // Los guardados del evento abierto van de uno en uno (ver enFila en nube.js)
  const filaNubeRef = React.useRef(null);
  if (!filaNubeRef.current) filaNubeRef.current = enFila();

  // Las marcas de tiempo de NUESTROS últimos guardados. Sirven para reconocer el eco de
  // lo que hemos escrito nosotros cuando vuelve por la suscripción.
  //
  // No se compara con la hora del móvil de nadie más a propósito: dos teléfonos con el
  // reloj desajustado unos minutos —que es de lo más normal— harían que los cambios de
  // uno se descartaran en el otro sin que nadie entendiera por qué. Solo se reconocen
  // las marcas propias, y para eso el reloj es siempre el mismo.
  const nuestrosGuardadosRef = React.useRef([]);
  const apuntarGuardadoPropio = (ts) => {
    if (!ts) return;
    // Diez llegan de sobra: el eco tarda un segundo, no media hora
    nuestrosGuardadosRef.current = [...nuestrosGuardadosRef.current.slice(-9), ts];
  };

  // Setters de cada campo, para poder aplicar un estado remoto SIN recargar la página.
  // Va ANTES del guardado (justo debajo) porque ahora el guardado también los usa: si
  // la fusión en el servidor trae un campo que este aparato no tenía (otra persona lo
  // cambió mientras tanto), se aplica aquí mismo, con el mismo setter que usa el aviso
  // de "cambios remotos".
  const SETTERS_SYNC = {
    sinConfigurar: setSinConfigurar,
    evento: setEvento, nombreEvento: setNombreEvento, fechaEvento: setFechaEvento,
    horaInicio: setHoraInicio, ubicacion: setUbicacion, notasEvento: setNotasEvento, pax: setPax, ninos: setNinos,
    barraCoctel: setBarraCoctel, horasCoctel: setHorasCoctel, barraCopas: setBarraCopas, horasCopas: setHorasCopas, diasProduccion: setDiasProduccion,
    dobleServicio: setDobleServicio, dobleTenedor: setDobleTenedor, dobleCuchillo: setDobleCuchillo, dobleCuchara: setDobleCuchara,
    dobleVino: setDobleVino, dobleAgua: setDobleAgua, dobleCava: setDobleCava,
    tamanoBarril: setTamanoBarril, numBarriles: setNumBarriles, llevaEntrante: setLlevaEntrante, soloBandeja: setSoloBandeja,
    llevaCucharasPorcelana: setLlevaCucharasPorcelana, numCucharasPorcelana: setNumCucharasPorcelana,
    llevaPaella: setLlevaPaella, tipoPaella: setTipoPaella, numPaellas: setNumPaellas,
    estiloPlatoPrincipal: setEstiloPlatoPrincipal, estiloPlatoPostre: setEstiloPlatoPostre,
    llevaArmarioCaliente: setLlevaArmarioCaliente, llevaMesasCalientes: setLlevaMesasCalientes, llevaPlanchaGas: setLlevaPlanchaGas, numPlanchasGas: setNumPlanchasGas, llevaPlatos: setLlevaPlatos, llevaPlatosPostre: setLlevaPlatosPostre, llevaCubiertos: setLlevaCubiertos, numCamareros: setNumCamareros, paxPorCamarero: setPaxPorCamarero, numStaff: setNumStaff, tipoBandejas: setTipoBandejas, numGastros: setNumGastros, numMesasBuffet: setNumMesasBuffet,
    platosBuffet: setPlatosBuffet, numTronas: setNumTronas, llevaCornerVermut: setLlevaCornerVermut, llevaCornerAperol: setLlevaCornerAperol,
    tipoHorno: setTipoHorno, tipoBBQ: setTipoBBQ, estacion: setEstacion,
    barbacoasLadrillo: setBarbacoasLadrillo, barbacoasRedondas: setBarbacoasRedondas, barbacoasRectangular: setBarbacoasRectangular, tieneBrindisCava: setTieneBrindisCava,
    tieneFrituras: setTieneFrituras, numFrituras: setNumFrituras, fuerzaTextilTela: setFuerzaTextilTela,
    llevaChillOut: setLlevaChillOut, numChillOut: setNumChillOut,
    llevaPalomitera: setLlevaPalomitera, llevaJarrasCristal: setLlevaJarrasCristal, llevaCristaleria: setLlevaCristaleria, llevaHielo: setLlevaHielo, llevaBebida: setLlevaBebida, tipoCafetera: setTipoCafetera,
    cafeParaInvitados: setCafeParaInvitados,
    llevaCarpas: setLlevaCarpas, llevaGenerador: setLlevaGenerador,
    furgoAlquiler: setFurgoAlquiler, segundoCamion: setSegundoCamion,
    llevaMobiliarioAlquiler: setLlevaMobiliarioAlquiler, proveedorMobiliarioAlquiler: setProveedorMobiliarioAlquiler,
    archivosAlquiler: setArchivosAlquiler,
    alquilaCarpas: setAlquilaCarpas, numCarpas: setNumCarpas,
    llevaParabanes: setLlevaParabanes, numParabanes: setNumParabanes, numBarras: setNumBarras,
    colorManteles: setColorManteles, porcentajeBeige: setPorcentajeBeige,
    extraBandejasMadera: setExtraBandejasMadera, extraBandejasPlata: setExtraBandejasPlata, llevaJamonero: setLlevaJamonero, llevaTarta: setLlevaTarta,
    personasPorPlatoEntrante: setPersonasPorPlatoEntrante, llevaAguasPequenas: setLlevaAguasPequenas, tipoAguaPequena: setTipoAguaPequena, hayDesayuno: setHayDesayuno,
    entranteCompartido: setEntranteCompartido, numEntrantesCompartir: setNumEntrantesCompartir,
    tipoNevera: setTipoNevera, tipoCongelador: setTipoCongelador, origenSillas: setOrigenSillas, tipoMesa: setTipoMesa,
    logisticaEquipo: setLogisticaEquipo, tarifaLogistica: setTarifaLogistica, plusFurgoneta: setPlusFurgoneta, recogidas: setRecogidas, compras: setCompras,
    itemsManuales: setItemsManuales, overridesManuales: setOverridesManuales,
    itemsOcultos: setItemsOcultos, nombresManuales: setNombresManuales, unidadesManuales: setUnidadesManuales, categoriasRenombradas: setCategoriasRenombradas, ordenCategorias: setOrdenCategorias,
    itemsAlquilerManual: setItemsAlquilerManual, preparados: setPreparados, pendientes: setPendientes, checkeados: setCheckeados, vueltos: setVueltos, roturas: setRoturas, marcasRevisar: setMarcasRevisar, notasCheck: setNotasCheck, cronos: setCronos,
    valoresCalculados: setValoresCalculados,
    eventoNubeId: setEventoNubeId,
    formularioRespuestas: setFormularioRespuestas,
  };
  const settersSyncRef = React.useRef(SETTERS_SYNC);
  settersSyncRef.current = SETTERS_SYNC;

  // Cada cambio local se sube a la nube con un pequeño retardo (evita subir por cada
  // tecla). Se manda el estado local Y el último que se sabe que tenía el servidor
  // (`ultimoGuardadoNubeRef`): guardarEventoNube solo escribe encima los campos que
  // hayan cambiado entre esos dos, así que un campo que este aparato no ha tocado
  // nunca pisa lo que haya puesto otra persona (ver el porqué largo en nube.js).
  useEffect(() => {
    if (!nubeActiva() || !eventoNubeId) return;
    // Si no ha cambiado nada respecto a lo ya guardado/cargado, no se auto-guarda en el arranque
    if (estadoActualJSON === ultimoGuardadoNubeRef.current) return;
    const t = setTimeout(() => {
      const local = getEstadoActual();
      // El baseline se lee al salir de la fila, no al entrar: así es el que dejó el
      // guardado anterior y este solo sube lo que ha cambiado después
      filaNubeRef.current(() => {
        const baseline = ultimoGuardadoNubeRef.current ? JSON.parse(ultimoGuardadoNubeRef.current) : null;
        return guardarEventoNube(eventoNubeId, local, baseline);
      })
        .then(({ actualizado, fusion }) => {
          const fusionJSON = JSON.stringify(fusion);
          ultimoGuardadoNubeRef.current = fusionJSON;
          ultimoArchivoGuardadoJSONRef.current = fusionJSON;
          apuntarGuardadoPropio(actualizado);
          setErrorNube(null);
          // La fusión puede traer un campo que este aparato no tenía —alguien lo
          // cambió mientras el guardado estaba en camino—: se aplica aquí mismo, sin
          // esperar al eco por la suscripción (ese eco, al ser nuestro, no se vuelve a
          // aplicar más abajo — ver "es mío, no hay nada que aplicar").
          Object.entries(fusion).forEach(([k, v]) => {
            if (k === "nombreEvento" && !v && local.nombreEvento) return;
            if (JSON.stringify(local[k]) !== JSON.stringify(v) && settersSyncRef.current[k]) {
              settersSyncRef.current[k](v);
            }
          });
        })
        .catch(avisarFalloNube);
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoActualJSON, eventoNubeId]);

  // Escucha los guardados de otras personas en este evento: cuando llega uno que
  // no es nuestro se aplica AL INSTANTE (sin recargar) y se muestra un aviso con
  // el detalle de lo que ha cambiado
  useEffect(() => {
    if (!nubeActiva() || !eventoNubeId) return;
    const unsub = suscribirEventoNube(eventoNubeId, (remotoJSON, meta = {}) => {
      if (remotoJSON === estadoActualJSONRef.current || remotoJSON === ultimoGuardadoNubeRef.current) return;
      // El primer aviso de cada escritura es la nuestra sin confirmar: no hay nada que
      // aplicar, ya lo tenemos delante.
      if (meta.pendiente) return;
      // Y aquí está lo que hacía que las horas de barra "se cambiaran solas", sin que
      // nadie tocara nada desde ningún otro sitio: al mover un deslizador varias veces
      // seguidas se suben varios estados, y el eco del penúltimo llega cuando ya vas
      // por el último. Solo se comparaba el texto con el ÚLTIMO guardado nuestro, así
      // que el eco del anterior colaba y te devolvía el valor viejo — el deslizador
      // saltaba solo hacia atrás un segundo después de soltarlo.
      // Reconociendo la marca de tiempo como nuestra, ese eco se descarta entero.
      if (meta.actualizado && nuestrosGuardadosRef.current.includes(meta.actualizado)) return;
      let remoto, previo;
      // También lo que llega de la nube: puede venir de una versión distinta
      try { remoto = sanearEstado(JSON.parse(remotoJSON)); previo = JSON.parse(estadoActualJSONRef.current); }
      catch (e) { return; /* estado remoto corrupto: se ignora */ }
      const cambios = resumirCambios(previo, remoto);
      // Marcar ANTES de aplicar: así el guardado automático que provocará este
      // cambio de estado no se re-detecta como "cambio de otra persona"
      ultimoGuardadoNubeRef.current = remotoJSON;
      ultimoArchivoGuardadoJSONRef.current = remotoJSON;
      Object.entries(remoto).forEach(([k, v]) => {
        // Un doc remoto guardado sin nombre (típico: se puso el nombre solo en el
        // diálogo de guardar, no en el campo) no debe borrar el nombre que ya
        // tenemos: sin esto, al abrir ese evento el snapshot inicial de la nube
        // vaciaba el campo nada más inyectarlo, y el diálogo salía vacío otra vez
        if (k === "nombreEvento" && !v && previo.nombreEvento) return;
        if (settersSyncRef.current[k]) settersSyncRef.current[k](v);
      });
      if (cambios.length > 0) {
        setHayCambiosRemotos(cambios);
        // 25 segundos en vez de 10: da tiempo a leerlo aunque estés cargando el camión
        // con las manos ocupadas. Y siempre se puede cerrar con la ✕.
        clearTimeout(window.__avisoSyncTimer);
        window.__avisoSyncTimer = setTimeout(() => setHayCambiosRemotos(null), 25000);
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventoNubeId]);

  // Si hay nombre de evento, se antepone al link copiado ("Boda Ana y Luis: https://...")
  // para poder distinguir de qué evento es al pegarlo en WhatsApp u otro chat.
  // El aviso que sale en el propio botón de Compartir. Pasa por aquí por dos motivos:
  //   · un aviso nuevo borra el temporizador del anterior, que si no el "✓" de hace dos
  //     segundos apagaba el aviso que acababa de salir;
  //   · y los avisos llevan prioridad, porque el "¡Link copiado!" y el "no ha subido"
  //     compiten: el portapapeles y la subida terminan cada uno cuando quieren, y en
  //     las pruebas se vio que el "✓" llegaba el último y tapaba el fallo. Un aviso de
  //     más prioridad no se deja pisar por uno de menos.
  const avisoCompartirRef = React.useRef(null);
  const avisoPrioridadRef = React.useRef(0);
  const avisarCompartir = (texto, ms = 3000, prioridad = 0) => {
    if (prioridad < avisoPrioridadRef.current) return;
    avisoPrioridadRef.current = prioridad;
    if (avisoCompartirRef.current) clearTimeout(avisoCompartirRef.current);
    setCompartirMsg(texto);
    avisoCompartirRef.current = setTimeout(() => {
      setCompartirMsg("");
      avisoCompartirRef.current = null;
      avisoPrioridadRef.current = 0;
    }, ms);
  };

  // Se copia SOLO la dirección, sin el nombre del evento delante. Llevaba
  // "Evento: https://…" para que en WhatsApp se supiera de cuál era, pero eso rompía
  // pegarlo en la barra del navegador: al ver un texto con espacios, el navegador lo
  // BUSCA en vez de abrirlo, y parecía que el link no funcionaba. En WhatsApp da
  // igual, que ahí la dirección se detecta sola y de qué evento es se escribe al lado.
  // Compartir un link tiene dos caminos, y el orden importa:
  //
  // 1) El botón de compartir del móvil (navigator.share). Manda el NOMBRE y la
  //    DIRECCIÓN por separado, así que en el WhatsApp llega "Boda Fulanita y Mengano ·
  //    carga" con su link debajo, tocable, y sin pasar por el portapapeles. Es lo
  //    que hacía falta: un link suelto entre veinte mensajes no hay quien lo
  //    encuentre después.
  // 2) Si el móvil o el navegador no lo tienen, se copia al portapapeles.
  //
  // Y aquí está la trampa que ya nos costó una vez: se copiaba "Nombre: https://…"
  // y quien pegaba ESO en la barra del navegador no abría nada — al ver un texto con
  // espacios, el navegador BUSCA en vez de abrir. Por eso, cuando toca copiar, la
  // dirección va SOLA y en su propia línea, la última, y el nombre encima. Pegado en
  // el WhatsApp se ve el nombre y el link tocable; y si alguien copia solo la última
  // línea, tiene la dirección limpia.
  const copiarLink = (url, nombre = "", queEs = "") => {
    const titulo = [nombre, queEs].filter(Boolean).join(" · ");
    // El share del móvil tiene que salir DENTRO del toque, igual que la copia: detrás
    // de un await el navegador lo rechaza por no venir de un gesto.
    if (navigator.share) {
      navigator.share({ title: titulo || "Checklist Gula", text: titulo, url })
        .then(() => avisarCompartir("¡Compartido! ✓"))
        // Cancelar el menú de compartir no es un fallo: no se dice nada y no se copia
        // nada a la espalda de nadie.
        .catch(() => {});
      return;
    }
    const texto = titulo ? `${titulo}\n${url}` : url;
    navigator.clipboard.writeText(texto).then(() => {
      avisarCompartir(nombre ? `¡Link de "${nombre}" copiado! ✓` : "¡Link copiado! ✓");
    }).catch(() => {
      // Sin permiso de portapapeles (o sin HTTPS): se muestra el link para copiarlo a
      // mano. Aquí va la dirección sola: es lo que hay que poder seleccionar de un tirón.
      window.prompt("No se pudo copiar automáticamente. Copia el link:", url);
    });
  };

  // ─── ALQUILERES ↔ RECOGIDAS ─────────────────────────────────────────────────
  // Activar un alquiler crea su recogida (el día antes) y su devolución (el día
  // después); desactivarlo la quita. Solo se toca la entrada marcada con `auto`: las
  // recogidas escritas a mano no se rozan nunca. Y si ya se marcó como recogida o
  // devuelta, no se borra aunque se apague el interruptor — el material está de por
  // medio y hay que devolverlo igual.
  // "yaEscritaAMano" es un patrón para reconocer una recogida que ya escribió alguien
  // para lo mismo. Sin esto, la de las sillas salía DUPLICADA en los eventos donde ya
  // había una a mano ("Recoger sillas Dealde"): la automática no la reconocía como
  // suya y creaba otra al lado, con otra fecha. Dos avisos para una sola cosa.
  const sincronizaAlquiler = (clave, activo, concepto, patronManual) => {
    setRecogidas(prev => sincronizaRecogidaAlquiler(prev, clave, activo ? concepto : null, fechaEvento, patronManual));
  };
  const cambiarVehiculoAlquiler = (clave, guardar, valor) => {
    const decision = valor === "No hace falta" ? SIN_ALQUILER_VEHICULO : valor;
    const concepto = conceptoVehiculo(clave, decision);
    guardar(decision);
    sincronizaAlquiler(clave, Boolean(concepto), concepto);
  };
  // Las sillas son alquiler POR DEFECTO ("Dealde"), pero su recogida solo se creaba si
  // alguien tocaba el selector con el dedo. Un evento nuevo, o uno que llega del
  // formulario de la oficina con las sillas ya puestas, se quedaba con sillas de
  // alquiler y sin recogida: nadie sabía cuándo había que ir a por ellas ni cuándo
  // devolverlas, que es justo lo que se olvida.
  const sillasVistasRef = React.useRef(null);
  useEffect(() => {
    // La fecha entra en la clave porque un evento sin fecha todavía no puede crear su
    // recogida: al ponerla, esto se vuelve a mirar y ya se crea con sus dos días.
    const clave = `${origenSillas}::${fechaEvento || ""}`;
    if (sillasVistasRef.current === clave) return;
    const primeraVez = sillasVistasRef.current === null;
    sillasVistasRef.current = clave;
    // Sin fecha de evento no hay nada que decir: una recogida sin día no responde a
    // "¿cuándo hay que ir?", que es justo para lo que existe, y sí saldría contada
    // como pendiente en el resumen. Se espera a que haya fecha.
    if (!fechaEvento) return;
    // Al ABRIR un evento ya pasado tampoco se toca nada: crear ahora su recogida sería
    // sacar un aviso rojo de algo que se hizo hace meses, y quitarla sería borrar el
    // registro de lo que ocurrió. Solo se sincroniza al cambiarlo de verdad.
    if (primeraVez && fechaEvento < hoyISO()) return;
    const esAlquiler = origenSillas === "Dealde" || origenSillas === "Carvillo";
    sincronizaAlquiler("sillas", esAlquiler, conceptoAlquiler("sillas", origenSillas), /silla/i);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origenSillas, fechaEvento]);

  // Si cambia el proveedor del mobiliario de alquiler, se refresca el nombre de su
  // recogida ya creada — el interruptor de arriba es quien decide si existe o no,
  // esto solo mantiene el texto a juego con quién lo presta de verdad.
  const proveedorMobiliarioVistoRef = React.useRef(proveedorMobiliarioAlquiler);
  useEffect(() => {
    if (proveedorMobiliarioVistoRef.current === proveedorMobiliarioAlquiler) return;
    proveedorMobiliarioVistoRef.current = proveedorMobiliarioAlquiler;
    if (!llevaMobiliarioAlquiler) return;
    sincronizaAlquiler("mobiliario", true, conceptoAlquiler("mobiliario", proveedorMobiliarioAlquiler));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proveedorMobiliarioAlquiler]);

  // Al cambiar el tipo se actualizan solo los alquileres propios de ese tipo.
  // Al salir de producción se retiran el generador y las carpas de alquiler, que solo
  // existen ahí.
  // Si las carpas las encendió solas el paso a producción (no alguien a mano)
  const carpasDeProduccionRef = React.useRef(false);
  const handleCambiarTipoEvento = (tipo) => {
    setEvento(tipo);
    if (tipo !== "boda") sincronizaAlquiler("segundoCamion", false);
    if (tipo === "produccion") {
      // Un rodaje es casi siempre al aire libre: si nadie las ha tocado, las carpas
      // empiezan activadas al entrar en producción. El
      // interruptor sigue estando para el sitio puntual que ya tiene sombra propia.
      // Fuera de producción empiezan apagadas (estado inicial de llevaCarpas), así que
      // sin este empujón un evento que arrancó boda y cambia a rodaje se quedaría sin
      // ellas aunque siempre las llevara.
      if (!llevaCarpas) { setLlevaCarpas(true); carpasDeProduccionRef.current = true; }
      if (llevaGenerador) sincronizaAlquiler("generador", true, conceptoAlquiler("generador"));
      const furgo = conceptoVehiculo("furgoAlquiler", furgoAlquiler);
      if (furgo) sincronizaAlquiler("furgoAlquiler", true, furgo);
      // En un rodaje no se alquila mobiliario: si venía marcado, se apaga con su recogida
      if (llevaMobiliarioAlquiler) {
        setLlevaMobiliarioAlquiler(false);
        sincronizaAlquiler("mobiliario", false);
      }
      return;
    }
    sincronizaAlquiler("generador", false);
    sincronizaAlquiler("furgoAlquiler", false);
    const camion = conceptoVehiculo("segundoCamion", segundoCamion);
    if (tipo === "boda" && camion) sincronizaAlquiler("segundoCamion", true, camion);
    if (alquilaCarpas) { setAlquilaCarpas(false); sincronizaAlquiler("carpas", false); }
    // Las carpas que puso solas la producción se van con ella: una boda que pasó por
    // "Producción" sin querer se quedaba con carpas, paredes y pesas. Las que alguien
    // puso a mano se quedan.
    if (carpasDeProduccionRef.current && llevaCarpas) setLlevaCarpas(false);
    carpasDeProduccionRef.current = false;
  };
  // Al poner o cambiar la fecha del evento se recolocan las fechas de los alquileres
  // que sigan con las propuestas por la app. Las que se hayan tocado a mano se quedan.
  const handleCambiarFechaEvento = (nuevaFecha) => {
    setFechaEvento(nuevaFecha);
    setRecogidas(prev => prev.map(r => r.auto && r.fechasAuto
      ? { ...r, fecha: sumaDias(nuevaFecha, -DIAS_ANTES_RECOGIDA), fechaDevolucion: sumaDias(nuevaFecha, DIAS_DESPUES_DEVOLUCION) }
      : r));
  };
  // Cualquier cambio a mano en las fechas de una recogida automática la desengancha de
  // la fecha del evento: a partir de ahí manda lo que haya puesto el usuario.
  const editarRecogida = (i, cambios, tocaFechas = false) =>
    setRecogidas(prev => prev.map((x, idx) => idx === i
      ? { ...x, ...cambios, ...(tocaFechas && x.fechasAuto ? { fechasAuto: false } : {}) }
      : x));

  // Tres links, cada uno para una persona distinta:
  //   "edicion" — sin marcas. Quien lo abre puede cambiarlo todo.
  //   "marcar"  — "solo=1". La checklist entera, sin poder tocar cantidades.
  //   "carga"   — "solo=1&carga=1". Además entra DIRECTO en Modo carga (Salida), que
  //               es a lo único que va quien carga el camión: marcar lo que sube y,
  //               al volver, lo que baja. Sin buscar el botón de Modo carga en la
  //               cabecera con el móvil en una mano.
  // "carga=1" va aparte de "solo=1" y no colgado de él a propósito: los links que ya
  // se mandaron llevan solo "solo=1" y tienen que seguir abriéndose como se abrían.
  const handleGenerarLink = (tipo = "edicion") => {
    const marca = tipo === "carga" ? "&solo=1&carga=1"
      : tipo === "vista" ? "&solo=1&vista=1"
      : tipo === "marcar" ? "&solo=1" : "";
    // Qué link es, para que en el WhatsApp se distinga de los otros del mismo evento.
    // Sin esto, cuatro links iguales del mismo día y a ver quién acierta.
    const queEs = tipo === "carga" ? "carga del camión"
      : tipo === "vista" ? "solo ver"
      : tipo === "marcar" ? "para marcar" : "para editar";
    // Cada clic empieza limpio: si el anterior acabó en un aviso de fallo, ese aviso no
    // puede quedarse mandando y tapar el resultado de este
    avisoPrioridadRef.current = 0;
    if (nubeActiva()) {
      // Link corto con edición compartida: la checklist vive en la nube y los
      // cambios de cualquiera con el link se sincronizan
      const id = eventoNubeId || nuevoIdEvento();
      if (!eventoNubeId) setEventoNubeId(id);
      const estado = { ...getEstadoActual(), eventoNubeId: id };
      ultimoGuardadoNubeRef.current = JSON.stringify(estado);
      // El portapapeles se escribe AQUÍ, dentro del propio clic. El navegador solo deja
      // copiar mientras dura el gesto de quien pulsa: al esperar antes a que el evento
      // subiera, la copia caía fuera del gesto y el navegador la rechazaba — se cerraba
      // el menú y no pasaba nada más. El respaldo (un prompt con el link) tampoco se ve
      // en una app instalada, así que el fallo era invisible.
      copiarLink(`${window.location.origin}${window.location.pathname}?evento=${id}${marca}`, nombreEvento, queEs);
      // Y la subida se comprueba DESPUÉS: el link está copiado, pero hasta que el evento
      // no esté en la nube ese link no abre nada al otro lado. Eso hay que decirlo antes
      // de que lo manden, que es como nacía un link muerto sin que se enterara nadie.
      //
      // Ojo con el plazo: Firestore NO rechaza la escritura cuando no hay conexión, la
      // deja pendiente hasta que el servidor la confirme. Esperando solo al fallo, sin
      // cobertura no llegaría el aviso nunca — que es el caso en el que más falta hace.
      // Por eso se avisa también si tarda demasiado.
      let resuelto = false;
      const aTiempo = setTimeout(() => {
        if (resuelto) return;
        avisarCompartir("Copiado, pero el evento aún NO ha subido ⚠", 9000, 1);
      }, ESPERA_SUBIDA_LINK);
      guardarEventoNube(id, estado)
        .then(({ actualizado }) => { apuntarGuardadoPropio(actualizado); resuelto = true; clearTimeout(aTiempo); setErrorNube(null); })
        .catch((e) => {
          resuelto = true;
          clearTimeout(aTiempo);
          avisarFalloNube(e);
          // En el mismo sitio donde sale "¡Link copiado!", que es donde se está mirando,
          // y con prioridad para que el "✓" del portapapeles no lo tape si llega después
          avisarCompartir("Copiado, pero el evento NO ha subido ✗", 9000, 1);
        });
    } else {
      // Sin nube el link lleva la checklist dentro. Aquí el "solo marcar" también vale:
      // no se sincroniza con nadie, pero evita que quien carga cambie lo que ve.
      copiarLink(`${window.location.origin}${window.location.pathname}?c=${encodeURIComponent(estadoActualJSON)}${marca}`, nombreEvento, queEs);
    }
    setMenuCompartir(false);
  };

  // ─── LAS CHECKLISTS DE LO QUE YA SE ACERCA ────────────────────────────────
  // El calendario sabe que el 19 hay una boda, cómo se llama, de qué tipo es, a qué hora
  // y para cuánta gente. Con eso ya se puede abrir su checklist, y el resto —menú, barra,
  // equipamiento— lo termina de rellenar el formulario de la oficina.
  //
  // Y ahí está la razón de fondo para crearlas solas: la lista de eventos que ve la
  // oficina en el formulario sale del ARCHIVO DE CHECKLISTS, no del calendario (ver
  // resumirParaOficina). Mientras la checklist no existe, esa boda no le aparece en el
  // desplegable, así que la escribe a mano y llega como un evento duplicado.
  //
  // Lo que esto NO hace, y es lo importante:
  //   · No abre nada. Lo que haya en pantalla se queda como está.
  //   · No marca ningún evento como activo ni toca el auto-guardado.
  //   · No sobrescribe una checklist que ya exista con ese nombre (checklistsPorCrear).
  // Solo mete eventos nuevos en el archivo, que es una operación que no quita nada.
  //
  // Devuelve los enlaces (qué apunte va con qué evento) para que el calendario pueda
  // marcarlos y contar lo que ha pasado.
  const crearChecklistsDeApuntes = (apuntes, opciones) => {
    const archivo = eventosGuardadosRef.current || {};
    const { nuevas, enlaces } = checklistsPorCrear(apuntes, archivo, opciones);
    if (Object.keys(nuevas).length > 0) guardarEventos({ ...archivo, ...nuevas });
    return enlaces;
  };

  // Crear las checklists de unos apuntes Y dejar marcado en el calendario cuál es la
  // de cada uno. Las dos cosas van juntas siempre: crear sin marcar deja el apunte
  // suelto y al siguiente arranque la app se ofrece a crearla otra vez.
  //
  // Vive aquí y no dentro del efecto de arranque porque ahora hay dos sitios que la
  // necesitan —el arranque y el asistente— y tener dos copias del mismo baile es
  // exactamente cómo se separan con el tiempo.
  const promoverApuntes = React.useCallback(async (apuntes, opciones) => {
    const enlaces = crearChecklistsDeApuntes(apuntes, opciones);
    if (!enlaces.length) return [];
    const creadas = enlaces.filter(e => e.nueva).map(e => e.nombre);
    try {
      const cs = await resolverCalendario();
      if (cs) {
        const cal = await cargarCalendarioNube(cs.codigo);
        // Los apuntes se marcan de una vez, no uno a uno: si no, las escrituras parten
        // todas de la misma foto y solo la última sobrevive.
        const porId = new Map(enlaces.map(e => [e.id, e.nombre]));
        const marcados = saneaLista(cal ? cal.apuntes : apuntes)
          .map(a => (porId.has(a.id) ? { ...a, evento: porId.get(a.id) } : a));
        await guardarCalendarioNube(cs.codigo, marcados, saneaEquipo(cal ? cal.equipo : []), (cal && cal.ver) || cs.ver);
        setApuntesCalendario(marcados);
      }
    } catch (e) { /* sin conexión: las checklists ya están creadas, el enlace se pone al siguiente arranque */ }
    return creadas;
  }, []);

  const handleNuevoEvento = () => setDialogo({
    tipo: "confirm",
    titulo: "¿Empezar un evento nuevo?",
    mensaje: "Se borrará la configuración guardada de este navegador (pax, extras, items añadidos a mano...).",
    textoConfirmar: "Empezar de cero",
    peligro: true,
    onConfirm: () => {
      borrarDelAlmacen("gula_checklist_estado");
      marcarEventoActivo(""); // evento nuevo: no auto-guarda hasta que se guarde por primera vez
      window.location.href = window.location.origin + window.location.pathname;
    },
  });

  // ─── PLANTILLAS GUARDADAS ─────────────────────────────────────────────────
  const guardarPlantillas = (obj) => {
    setPlantillas(obj);
    guardarJSON("gula_plantillas", obj);
  };
  const handleGuardarPlantilla = () => setDialogo({
    tipo: "prompt",
    titulo: "💾 Guardar como PLANTILLA",
    mensaje: "Guarda solo la configuración reutilizable (pax, extras, equipamiento...), SIN nombre/fecha/ubicación del evento. Útil para reutilizar en futuros eventos parecidos.",
    placeholder: 'Ej: Boda estándar 100 pax',
    textoConfirmar: "Guardar plantilla",
    onConfirm: (nombre) => {
      // La plantilla guarda la configuración reutilizable, no los datos del evento
      // concreto (nombre, fecha, hora, ubicación, equipo de logística), que cambian en cada evento
      const { nombreEvento: _n, fechaEvento: _f, horaInicio: _h, ubicacion: _u, notasEvento: _no,
              logisticaEquipo: _le, eventoNubeId: _id, ...config } = getEstadoActual();
      guardarPlantillas({ ...plantillas, [nombre]: config });
      setGuardadoPlantillaMsg(`✓ Guardada como PLANTILLA: "${nombre}"`);
      setTimeout(() => setGuardadoPlantillaMsg(""), 3500);
    },
  });
  const handleAplicarPlantilla = (nombre) => {
    if (!plantillas[nombre]) return;
    setDialogo({
      tipo: "confirm",
      titulo: `¿Cargar la plantilla "${nombre}"?`,
      mensaje: "Se sustituirá la configuración actual (nombre, fecha, hora y ubicación del evento se mantienen).",
      textoConfirmar: "Cargar plantilla",
      onConfirm: () => {
        // Se escribe el estado combinado en localStorage y se recarga: el arranque
        // síncrono (leerEstadoGuardado) lo restaura igual que tras cerrar el navegador
        guardarJSON("gula_checklist_estado", { ...getEstadoActual(), ...plantillas[nombre] });
        window.location.href = window.location.origin + window.location.pathname;
      },
    });
  };
  // ─── EVENTOS GUARDADOS (checklist completa con nombre, fecha, logística...) ──
  // La nube es la fuente de verdad: gana la escritura más reciente por timestamp.
  // NO se "fusiona" el mapa local con el de la nube (una fusión aditiva nunca puede
  // representar un borrado: si faltaba una clave en un lado solo significa "no tocada",
  // así que un evento recién borrado localmente resucitaba en cuanto llegaba cualquier
  // snapshot -aunque fuera uno viejo, en caché, de antes del borrado- de la nube).
  const ultimaEscrituraLocalRef = React.useRef(0);
  // Última versión del archivo que hemos escrito. Se usa para calcular qué eventos
  // han cambiado y subir SOLO esos, en vez del mapa entero.
  const eventosGuardadosRef = React.useRef(eventosGuardados);
  // Mientras la primera sincronización está en marcha llegan fotos incompletas del
  // archivo: hasta que termina, no se deja que sustituyan la lista local.
  const primeraSincroHechaRef = React.useRef(false);
  // Lo mismo, pero como estado y no como ref: quien tiene que ESPERAR a que el archivo
  // esté (abrir el evento que pide "?abrir=") necesita que React vuelva a pintar cuando
  // termine, y un ref no repinta nada.
  const [archivoListo, setArchivoListo] = useState(false);
  // Nombre del evento "activo" (el que has abierto o guardado en esta sesión). Solo ese
  // se auto-guarda, para no sobrescribir un evento bueno con un borrador del mismo nombre.
  const eventoActivoRef = React.useRef(leerTexto("gula_evento_activo"));
  const marcarEventoActivo = (nombre) => {
    eventoActivoRef.current = nombre || "";
    if (nombre) guardarTexto("gula_evento_activo", nombre); else borrarDelAlmacen("gula_evento_activo");
  };
  // Tema: automático por horario, o fijado a mano. Tres posiciones en el mismo botón:
  //   auto   → oscuro de las 20:00 a las 7:00, claro el resto del día (y cambia solo
  //            mientras la app está abierta: montando al atardecer se pone oscuro)
  //   claro  → siempre claro
  //   oscuro → siempre oscuro
  // Lo elegido se recuerda. Quien ya tenía "claro" u "oscuro" guardado de antes lo
  // conserva; el automático es lo que viene de fábrica.
  const [preferenciaTema, setPreferenciaTema] = useState(() => leerPreferenciaTema());
  const [tema, setTema] = useState(() => temaSegunPreferencia(leerPreferenciaTema()));
  useEffect(() => {
    guardarTexto("gula_tema", preferenciaTema);
    const aplicar = () => setTema(temaSegunPreferencia(preferenciaTema));
    aplicar();
    if (preferenciaTema !== "auto") return;
    // En automático se vuelve a mirar la hora cada 5 minutos y al volver a la pestaña,
    // para que el cambio ocurra aunque la app lleve horas abierta
    const cadaRato = setInterval(aplicar, 5 * 60 * 1000);
    const alVolver = () => { if (document.visibilityState === "visible") aplicar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { clearInterval(cadaRato); document.removeEventListener("visibilitychange", alVolver); };
  }, [preferenciaTema]);
  useEffect(() => { document.documentElement.dataset.tema = tema; }, [tema]);
  // ─── LO QUE SE QUEDÓ SIN SUBIR ────────────────────────────────────────────────
  // El éxito de un evento no confirma los guardados pendientes de los demás.
  const colaArchivoRef = React.useRef(null);
  if (!colaArchivoRef.current) colaArchivoRef.current = crearColaArchivo(avisarFalloNube, () => setErrorNube(null));
  const colaArchivo = colaArchivoRef.current;
  const subirArchivo = (anterior, obj) => {
    ultimaEscrituraLocalRef.current = Date.now();
    return colaArchivo.guardar(anterior, obj);
  };

  const guardarEventos = (obj) => {
    const anterior = eventosGuardadosRef.current;
    eventosGuardadosRef.current = obj;
    setEventosGuardados(obj);
    guardarJSON("gula_eventos_guardados", obj);
    // Con la nube activa el archivo se sincroniza evento a evento: se ve igual desde
    // cualquier dispositivo y, al no ir todo en un solo documento, no hay techo.
    if (nubeActiva() && haySesionEquipo) subirArchivo(anterior, obj);
  };

  // Reintento: al recuperar la conexión y cada minuto mientras quede algo pendiente.
  // Sin esto, quien perdió la sesión a media carga tenía que acordarse de volver a
  // tocar algo para que se subiera, y nadie se acuerda de eso descargando un camión.
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    const reintentar = () => {
      if (navigator.onLine) colaArchivo.reintentar();
    };
    window.addEventListener("online", reintentar);
    const cada = setInterval(reintentar, 60000);
    // Y al volver a la app desde otra pestaña o tras desbloquear el móvil, que es
    // justo cuando se ha recuperado la cobertura sin que salte el evento "online".
    const alVolver = () => { if (document.visibilityState === "visible") reintentar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("online", reintentar);
      document.removeEventListener("visibilitychange", alVolver);
      clearInterval(cada);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haySesionEquipo]);

  useEffect(() => {
    // Sin nube el archivo es el localStorage, que ya está desde el primer render: no hay
    // nada que esperar, y dejar "listo" en falso colgaría para siempre a quien espera al
    // archivo (el "?abrir=" del calendario).
    if (!nubeActiva()) { setArchivoListo(true); return; }
    let cancelado = false;
    const guardarLocal = (mapa) => {
      eventosGuardadosRef.current = mapa;
      setEventosGuardados(mapa);
      guardarJSON("gula_eventos_guardados", mapa);
    };
    // Aplica SOLO lo que ha cambiado. Sustituir la lista entera por la foto de la
    // colección borraba de la pantalla los eventos que Firestore aún no conocía.
    const aplicarCambios = ({ cambios, actualizado }) => {
      if (!cambios || !cambios.length || cancelado) return;
      if (!primeraSincroHechaRef.current) return;
      // Firestore puede devolver el estado anterior si rechaza una escritura
      // optimista. Conservamos el cambio local hasta que se confirme su subida.
      const aplicables = colaArchivo.cambiosRemotos(cambios);
      const base = { ...(eventosGuardadosRef.current || {}) };
      let algo = false;
      aplicables.forEach(c => {
        if (c.tipo === "borrado") {
          if (base[c.nombre] !== undefined) { delete base[c.nombre]; algo = true; }
          return;
        }
        if (JSON.stringify(base[c.nombre]) === JSON.stringify(c.estado)) return; // eco nuestro
        base[c.nombre] = c.estado;
        algo = true;
      });
      if (!algo) return;
      if (actualizado > ultimaEscrituraLocalRef.current) ultimaEscrituraLocalRef.current = actualizado;
      guardarLocal(base);
      guardarSincronizados(Object.keys(base));

      // Y si lo que ha cambiado es el evento que tienes ABIERTO, se aplica a la
      // pantalla, no solo a la lista. Antes esto solo pasaba con los eventos que
      // tenían link compartido, así que dos personas con el mismo evento abierto sin
      // link no se enteraban de nada: cada una editaba su copia y ganaba la última en
      // guardar, en silencio. La lista sí se actualizaba; lo que tenías delante, no.
      let previo;
      try { previo = JSON.parse(estadoActualJSONRef.current); } catch (e) { return; }
      const remoto = cambioDelEventoAbierto(aplicables, eventoActivoRef.current, previo);
      if (!remoto) return;
      const listaCambios = resumirCambios(previo, remoto).filter(t => !/^Foto de cantidades/.test(t));
      if (!listaCambios.length) return; // es nuestro propio guardado de vuelta
      const remotoJSON = JSON.stringify(remoto);
      ultimoArchivoGuardadoJSONRef.current = remotoJSON;
      if (remoto.eventoNubeId) ultimoGuardadoNubeRef.current = remotoJSON;
      Object.entries(remoto).forEach(([k, v]) => {
        if (k === "nombreEvento" && !v && previo.nombreEvento) return;
        if (settersSyncRef.current[k]) settersSyncRef.current[k](v);
      });
      setHayCambiosRemotos(listaCambios);
      clearTimeout(window.__avisoSyncTimer);
      window.__avisoSyncTimer = setTimeout(() => setHayCambiosRemotos(null), 25000);
    };
    // Arranque: se FUSIONA lo que hay en la nube con lo que hay en este dispositivo, y
    // lo que solo esté aquí se sube. Antes se sustituía, así que un evento que todavía
    // no estuviera en la nube desaparecía de la lista. Fusionar lo arregla solo: en
    // cuanto se abre la app, lo que falte vuelve a aparecer y se sube.
    const sincronizar = async () => {
      try {
        const archivo = await cargarArchivoNube();
        if (cancelado) return;
        const local = eventosGuardadosRef.current || {};
        // Lo que hay AHORA MISMO como documento por evento. Es la referencia contra la
        // que se calcula qué falta por subir: si se compara contra el índice viejo, los
        // eventos que solo estaban allí se dan por subidos y nunca llegan a tener su
        // documento, así que desaparecen para los demás dispositivos.
        const enArchivo = archivo && !archivo.vacio ? archivo.mapa : {};
        // Para fusionar sí vale el índice viejo (un solo documento), que es de donde
        // venimos. No se borra: queda como copia de seguridad.
        let remoto = enArchivo;
        if (!archivo || archivo.vacio) {
          const viejo = await cargarIndiceEventosNube();
          if (cancelado) return;
          remoto = (viejo && viejo.mapa) || {};
        }
        // Un evento que está aquí pero no en la nube puede ser dos cosas muy distintas:
        //   · creado en este dispositivo y aún sin subir → hay que conservarlo y subirlo
        //   · borrado desde otro dispositivo               → hay que dejarlo ir
        // Se distinguen con la lista de los que este dispositivo ya dio por subidos: si
        // estaba en esa lista y ya no está en la nube, es que lo borraron fuera.
        // Solo se puede dar un evento por borrado fuera si la lectura de la nube ha ido
        // BIEN y ha traído algo. Si falla o viene vacía (sin conexión, sesión caducada,
        // caché fría) no se sabe nada, y ante la duda no se tira nada: se conserva todo.
        const lecturaFiable = !!archivo && !archivo.vacio;
        const yaSincronizados = lecturaFiable ? leerSincronizados() : [];
        const fusionado = { ...remoto };
        Object.keys(local).forEach(n => {
          if (remoto[n] !== undefined) return;
          if (yaSincronizados.includes(n)) return; // borrado en otro dispositivo
          fusionado[n] = local[n];
        });
        guardarLocal(fusionado);
        ultimaEscrituraLocalRef.current = Date.now();
        // Si el evento que tenemos ABIERTO en pantalla está en la nube, se actualiza
        // la pantalla con la versión fresca de la nube para no pisarla con la copia
        // vieja del localStorage del arranque:
        const nombreAbierto = eventoActivoRef.current || (nombreEvento || "").trim();
        if (nombreAbierto && remoto[nombreAbierto]) {
          const remotoEstado = sanearEstado(remoto[nombreAbierto]);
          let previoEstado;
          try { previoEstado = JSON.parse(estadoActualJSONRef.current); } catch { previoEstado = {}; }
          if (JSON.stringify(previoEstado) !== JSON.stringify(remotoEstado)) {
            const cambios = resumirCambios(previoEstado, remotoEstado).filter(t => !/^Foto de cantidades/.test(t));
            const remotoJSON = JSON.stringify(remotoEstado);
            ultimoArchivoGuardadoJSONRef.current = remotoJSON;
            if (remotoEstado.eventoNubeId) {
              ultimoGuardadoNubeRef.current = remotoJSON;
            }
            Object.entries(remotoEstado).forEach(([k, v]) => {
              if (k === "nombreEvento" && !v && previoEstado.nombreEvento) return;
              if (settersSyncRef.current[k]) settersSyncRef.current[k](v);
            });
            if (cambios.length > 0) {
              setHayCambiosRemotos(cambios);
              clearTimeout(window.__avisoSyncTimer);
              window.__avisoSyncTimer = setTimeout(() => setHayCambiosRemotos(null), 25000);
            }
          }
        }
        // Sin sesión del equipo no se sube nada del archivo: sus reglas la exigen y el
        // intento acaba siempre en un rechazo. Quien abre un link de un evento solo
        // trabaja sobre ese evento.
        if (haySesionEquipo) {
          // La lista de "ya subidos" solo se actualiza si la subida ha ido bien: marcar
          // como subido algo que falló haría que se diera por borrado la próxima vez.
          await sincronizarArchivoNube(enArchivo, fusionado);
          guardarSincronizados(Object.keys(fusionado));
        }
      } catch (e) { /* sin conexión: se sigue con lo que haya en local */ }
      finally { primeraSincroHechaRef.current = true; setArchivoListo(true); }
    };
    sincronizar();
    const unsub = suscribirArchivoNube(aplicarCambios);
    return () => { cancelado = true; unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const construirFotoCalculados = (baseActual = valoresBaseActuales, manuales = overridesManuales, previos = valoresCalculados) => {
    const foto = {};
    Object.entries(baseActual).forEach(([k, v]) => {
      if (manuales[k] !== undefined && String(manuales[k]) !== String(v)) {
        if (previos[k] !== undefined) foto[k] = previos[k];
      } else {
        foto[k] = v;
      }
    });
    return foto;
  };
  const handleGuardarEvento = () => setDialogo({
    tipo: "prompt",
    titulo: "💾 Guardar como EVENTO",
    mensaje: "Guarda esta checklist COMPLETA (con nombre, fecha, ubicación y logística) para volver a abrirla o compartir su link cuando quieras.",
    placeholder: "Ej: Boda Ana y Luis · 15 agosto",
    valorInicial: nombreEvento || "",
    textoConfirmar: "Guardar evento",
    onConfirm: (nombre) => {
      const guardar = () => {
        // Se actualiza la foto de cantidades automáticas al guardar (sin dar por revisadas
        // las cantidades puestas a mano que todavía no hayan pasado por "Recalcular"):
        const foto = construirFotoCalculados();
        setValoresCalculados(foto);
        // El campo "Nombre del evento" se sincroniza con el nombre elegido al guardar:
        // así el siguiente "Guardar evento" ya viene precargado sin volver a escribirlo
        setNombreEvento(nombre);
        marcarEventoActivo(nombre); // a partir de ahora este evento se auto-guarda solo
        const nuevoEstado = { ...getEstadoActual(), nombreEvento: nombre, valoresCalculados: foto };
        ultimoArchivoGuardadoJSONRef.current = JSON.stringify(nuevoEstado);
        // Del archivo de AHORA, no del de cuando se abrió el diálogo: si mientras tanto
        // entró un evento desde otro móvil, con la copia vieja se habría dado por borrado
        guardarEventos({ ...eventosGuardadosRef.current, [nombre]: nuevoEstado });
        setGuardadoEventoMsg(`✓ Guardado como EVENTO: "${nombre}"`);
        setTimeout(() => setGuardadoEventoMsg(""), 3500);
      };
      // Un nombre que ya es de OTRO evento lo pisaba sin avisar (el autoguardado sí lo
      // mira, ver ocupadoPorOtro). Ahora se pregunta antes de sustituirlo.
      if (nombre !== eventoActivoRef.current && eventosGuardadosRef.current?.[nombre]) {
        setDialogo({
          tipo: "confirm",
          titulo: `Ya hay un evento guardado como "${nombre}"`,
          mensaje: "Si sigues, ese evento se sustituye por esta checklist y se pierde lo que tenía. Para guardarlo aparte, ponle otro nombre.",
          textoConfirmar: "Sustituir",
          peligro: true,
          onConfirm: guardar,
        });
        return;
      }
      guardar();
    },
  });
  // Auto-guardado. Antes solo se re-guardaba solo el evento que ya habías guardado o
  // abierto: un evento nuevo vivía únicamente en ESTE navegador hasta que le dabas a
  // "Guardar evento", así que si se rompía el móvil o cambiabas de aparato, se perdía.
  // Ahora se guarda solo desde el primer momento, en cuanto tiene nombre, y con ello
  // sube a la nube como cualquier otro.
  //
  // Lo que NO se puede perder por el camino, y por eso está el guardián:
  //   · Un borrador que por casualidad se llame igual que un evento ya guardado no lo
  //     pisa JAMÁS. Se avisa y no se guarda hasta que le cambies el nombre.
  //   · Escribir el nombre a trozos ("Boda", "Boda Ana", "Boda Ana y Luis") no puede
  //     dejar tres eventos: si el activo se renombra, se MUEVE en vez de duplicarse.
  //   · El primer guardado espera 3 segundos, para no crear nada mientras se escribe.
  // Lo rellena el efecto de "cambiar el nombre se cambia en todos" (más abajo), que necesita
  // escribirEnCalendario y no se puede nombrar aquí antes de declararlo
  const renombreEnCalendarioRef = React.useRef(null);
  useEffect(() => {
    const nombre = (nombreEvento || "").trim();
    if (!nombre) { setNombreOcupado(false); return; }
    const activo = eventoActivoRef.current;
    const esElActivo = nombre === activo;
    const ocupadoPorOtro = !esElActivo && !!eventosGuardados[nombre];
    setNombreOcupado(ocupadoPorOtro);
    if (ocupadoPorOtro) return;
    // Si no ha cambiado nada respecto a lo que ya está en el archivo o se acaba de cargar
    // de la nube, no hay nada que auto-guardar. Esto evita que al abrir la app salte un
    // guardado a los 1,2s con la copia vieja de este móvil y pise lo que un compañero
    // esté editando en ese momento.
    if (estadoActualJSON === ultimoArchivoGuardadoJSONRef.current) return;
    const t = setTimeout(() => {
      setEventosGuardados(prev => {
        // Se vuelve a comprobar aquí dentro: entre el cambio y el guardado han pasado
        // segundos y el nombre o el evento activo pueden ser ya otros
        if (nombre !== (nombreEvento || "").trim()) return prev;
        const activoAhora = eventoActivoRef.current;
        if (nombre !== activoAhora && prev[nombre]) return prev; // se ocupó mientras tanto
        const actualizado = { ...prev };
        // Renombrar el evento activo lo mueve, no lo duplica
        if (activoAhora && activoAhora !== nombre && actualizado[activoAhora]) {
          delete actualizado[activoAhora];
          // Y su apunte del calendario se entera: si no, quedaba con el nombre viejo y la
          // app lo daba por enlace roto y creaba otra checklist en blanco
          renombreEnCalendarioRef.current?.(activoAhora, nombre);
        }
        const estadoActual = getEstadoActual();
        const tieneFoto = estadoActual.valoresCalculados && Object.keys(estadoActual.valoresCalculados).length > 0;
        const fotoAuto = tieneFoto ? estadoActual.valoresCalculados : construirFotoCalculados();
        if (!tieneFoto) setValoresCalculados(fotoAuto);
        const nuevoEstado = { ...estadoActual, nombreEvento: nombre, valoresCalculados: fotoAuto };
        actualizado[nombre] = nuevoEstado;
        marcarEventoActivo(nombre);
        ultimoArchivoGuardadoJSONRef.current = JSON.stringify(nuevoEstado);
        // Sin esto la referencia se queda vieja y el siguiente cálculo de "qué ha
        // cambiado" compara contra un mapa desfasado.
        eventosGuardadosRef.current = actualizado;
        guardarJSON("gula_eventos_guardados", actualizado);
        if (nubeActiva() && haySesionEquipo) subirArchivo(prev, actualizado);
        return actualizado;
      });
    }, esElActivo ? 1200 : 3000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoActualJSON]);
  useEffect(() => {
    let cancelado = false;
    const comprobar = async () => {
      try {
        // version.json se publica en la RAÍZ, y esta app vive en su carpeta: sin el
        // "../" se pediría /checklist/version.json, que no existe — y el aviso de
        // versión nueva dejaría de saltar sin que se notara.
        const r = await fetch(`../version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { id, cambios } = await r.json();
        if (!cancelado && id && id !== __BUILD_ID__) {
          setVersionNueva(true);
          setCambiosNuevaVersion(Array.isArray(cambios) ? cambios : []);
          setIdNuevaVersion(id);
        }
      } catch (e) { /* sin conexión o servida desde fichero: se ignora */ }
    };
    comprobar();
    const cadaRato = setInterval(comprobar, 10 * 60 * 1000);
    const alVolver = () => { if (document.visibilityState === "visible") comprobar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { cancelado = true; clearInterval(cadaRato); document.removeEventListener("visibilitychange", alVolver); };
  }, []);

  const calcularDiferenciasRecalculo = (
    baseActual = valoresBaseActuales,
    manuales = overridesManuales,
    previos = valoresCalculados,
    originales = valoresOriginalesActuales
  ) => {
    const cambios = [];
    const calcBajadaPct = (ant, nue) => {
      const a = Number(ant);
      const n = Number(nue);
      if (!Number.isFinite(a) || !Number.isFinite(n) || a <= 0 || n >= a) return 0;
      return Math.round((1 - n / a) * 100);
    };
    Object.keys(baseActual).forEach(key => {
      const nuevo = baseActual[key];
      const original = (originales && originales[key]) || nuevo;
      const bajaPorRatio = Number(original) > 0 && Number(nuevo) <= Number(original) * 0.85;
      const [categoria, ...resto] = key.split("::");
      const label = resto.join("::");
      const aMano = manuales[key];
      // Cantidad puesta a mano: es justo la que NO se actualiza sola, así que si el
      // cálculo automático ya no coincide (por ejemplo porque ha cambiado el pax) es
      // la primera que hay que ofrecer. Antes se saltaba sin decir nada y el botón
      // contestaba "nada ha cambiado" teniendo una cantidad desfasada delante.
      if (aMano !== undefined) {
        if (String(aMano) === String(nuevo)) return;
        // Si ya se revisó contra este mismo cálculo (y se decidió mantener el valor a
        // mano), no se vuelve a preguntar: solo si el automático se mueve otra vez.
        if (previos[key] === nuevo) return;
        const bajadaPct = calcBajadaPct(aMano, nuevo);
        cambios.push({
          key, categoria, label,
          anterior: String(aMano), nuevo, original,
          aMano: true, bajaPorRatio, bajadaPct,
        });
        return;
      }
      const anterior = previos[key];
      if (anterior !== undefined && anterior !== nuevo) {
        const bajadaPct = calcBajadaPct(anterior, nuevo);
        cambios.push({
          key, categoria, label,
          anterior, nuevo, original,
          aMano: false, bajaPorRatio, bajadaPct,
        });
        return;
      }
      // Si el autoratio baja mucho el cálculo (≥15%) respecto al original (×1) y aún no
      // se ha decidido qué hacer con esa bajada, avisa y deja elegir si bajar o seguir
      // con el original.
      if (bajaPorRatio && previos[`__ratio::${key}`] !== `${nuevo}::${original}`) {
        const bajadaPct = calcBajadaPct(original, nuevo);
        cambios.push({
          key, categoria, label,
          anterior: original, nuevo, original,
          aMano: false, bajaPorRatio: true, bajadaPct,
        });
      }
    });
    return cambios;
  };

  const handleRecalcular = () => {
    const cambios = calcularDiferenciasRecalculo();
    if (cambios.length === 0) {
      setRecalcularMsg("✓ Nada ha cambiado desde el último guardado");
      setTimeout(() => setRecalcularMsg(""), 3500);
      return;
    }
    setModalRecalcular(cambios);
  };
  const handleAplicarRecalculo = (decisiones) => {
    const nuevosOverrides = { ...overridesManuales };
    const nuevoSnapshot = { ...valoresCalculados };
    modalRecalcular.forEach(c => {
      if (decisiones[c.key] === "original" && c.original) {
        nuevosOverrides[c.key] = c.original;
        nuevoSnapshot[c.key] = c.nuevo;
      } else if (decisiones[c.key] === "mantener") {
        nuevosOverrides[c.key] = c.anterior;
        // En la foto se apunta el cálculo automático que se ha revisado, no el valor
        // que se mantiene: así no se vuelve a preguntar por lo ya decidido, pero sí
        // si el automático cambia otra vez más adelante.
        nuevoSnapshot[c.key] = c.nuevo;
      } else {
        // Con "usar el nuevo" hay que QUITAR la edición manual: si se deja puesta, la
        // cantidad se queda clavada en la de antes y el recalculo no se nota.
        if (c.aMano) delete nuevosOverrides[c.key];
        nuevoSnapshot[c.key] = c.nuevo;
      }
      if (c.bajaPorRatio) {
        nuevoSnapshot[`__ratio::${c.key}`] = `${c.nuevo}::${c.original}`;
      }
    });
    setOverridesManuales(nuevosOverrides);
    setValoresCalculados(nuevoSnapshot);
    setModalRecalcular(null);
  };
  // ── El formulario de oficina ──────────────────────────────────────────────
  // El código se lee una vez al abrir; con él ya se puede mirar el buzón.
  useEffect(() => {
    if (!nubeActiva()) return;
    let vivo = true;
    leerConfigFormulario().then(({ codigo, avisos }) => {
      if (!vivo || !codigo) return;
      setCodigoFormulario(codigo);
      if (avisos && avisos.length) setAvisosWhatsapp(avisos);
      refrescarEnviosRef.current(codigo);
    }).catch(() => { /* sin conexión: ya se verá al abrir la bandeja */ });
    return () => { vivo = false; };
  }, []);
  // Y a partir de ahí se escucha en vivo: un envío nuevo, o uno que la oficina
  // corrige porque han cambiado los pax, aparece solo sin recargar ni abrir nada.
  useEffect(() => {
    if (!codigoFormulario || !nubeActiva()) return;
    return suscribirEnvios((lista) => {
      // Lo que llega DESPUÉS de la primera foto es novedad: un envío nuevo o uno que
      // han cambiado. Eso se dice en voz alta, porque un cambio no sube el contador
      // de pendientes y pasaría desapercibido justo cuando más importa.
      setEnvios(prev => {
        const antes = new Map(prev.map(e => [e.id, e]));
        if (primeraFotoEnviosRef.current) { primeraFotoEnviosRef.current = false; return lista; }
        const nuevos = lista.filter(e => !antes.has(e.id));
        const cambiados = lista.filter(e => {
          const a = antes.get(e.id);
          return a && (a.enviado?.seconds || 0) !== (e.enviado?.seconds || 0);
        });
        const frases = [
          ...nuevos.map(e => `Nuevo: ${nombreDelEnvio(e)}`),
          // De un cambio interesa QUÉ han cambiado, no que haya cambiado algo: la
          // versión de antes está aquí en memoria, así que se puede decir.
          ...cambiados.map(e => {
            const dif = cambiosEntreRespuestas((antes.get(e.id) || {}).respuestas || {}, e.respuestas || {});
            const detalle = dif.slice(0, 2).map(c => `${c.pregunta.replace(/^¿|\?$/g, "")}: ${c.antes} → ${c.ahora}`).join("; ");
            return `Cambiado ${nombreDelEnvio(e)}${detalle ? ` — ${detalle}` : ""}${dif.length > 2 ? ` (+${dif.length - 2})` : ""}`;
          }),
        ];
        if (frases.length) setAvisoEnvios({ frases, envios: [...nuevos, ...cambiados] });
        return lista;
      });
    });
  }, [codigoFormulario]);
  // La lista corta que ve la oficina se republica cuando cambian los eventos. Va con
  // retardo para no escribir en la nube en cada tecleo mientras se edita un nombre.
  // También cuando cambia el calendario: borrar el apunte de un repetido tiene que
  // quitar su checklist en blanco del formulario (ver sinApunteEnElCalendario).
  useEffect(() => {
    if (!codigoFormulario || !nubeActiva()) return;
    const t = setTimeout(() => {
      publicarProximos(codigoFormulario, eventosGuardadosRef.current, avisosWhatsapp, apuntesParaOficina).catch(() => { /* se reintenta al siguiente cambio */ });
    }, 2000);
    return () => clearTimeout(t);
  }, [codigoFormulario, eventosGuardados, avisosWhatsapp, apuntesParaOficina]);
  // Pendiente = lo que aún no se ha revisado. El aviso y el contador cuentan eso, no
  // el buzón entero: lo ya revisado se guarda para consultarlo, no para dar la lata.
  const enviosPendientes = repartirEnvios(envios).pendientes;
  // El enlace que se le pasa a la oficina apunta a la carpeta del formulario, que es
  // una app aparte y hermana de esta (por eso se instala sola, sin arrastrar la
  // checklist). Los enlaces viejos —los que apuntan a la raíz con ?enviar=— siguen
  // valiendo: la raíz los desvía aquí (ver public/index.html).
  const enlaceFormulario = codigoFormulario
    ? `${new URL("../formulario/", window.location.href).href}?enviar=${codigoFormulario}`
    : "";
  const refrescarEnvios = async (codigo = codigoFormulario) => {
    if (!codigo || !nubeActiva()) return;
    setCargandoEnvios(true);
    try { setEnvios(await leerEnvios()); }
    catch (e) { /* sin conexión: se queda con lo que ya tenía */ }
    finally { setCargandoEnvios(false); }
  };
  // El efecto de arranque necesita esta función, pero no puede depender de ella sin
  // volver a ejecutarse en cada render: se le pasa por un ref siempre fresco.
  const refrescarEnviosRef = React.useRef(refrescarEnvios);
  refrescarEnviosRef.current = refrescarEnvios;
  const handleCrearCodigoFormulario = async () => {
    const codigo = nuevoCodigo();
    try {
      await guardarConfigFormulario({ codigo, avisos: avisosWhatsapp });
      await publicarProximos(codigo, eventosGuardadosRef.current, avisosWhatsapp, apuntesParaOficina);
      setCodigoFormulario(codigo);
      refrescarEnvios(codigo);
    } catch (e) { avisarFalloNube(e); }
  };
  const handleCambiarCodigoFormulario = () => setDialogo({
    tipo: "confirm",
    titulo: "¿Cambiar el enlace del formulario?",
    mensaje: "El que ya tenga la oficina dejará de funcionar al momento y habrá que pasarles el nuevo. Lo que ya han mandado no se pierde.",
    textoConfirmar: "Cambiar el enlace",
    onConfirm: async () => {
      const viejo = codigoFormulario;
      await handleCrearCodigoFormulario();
      if (viejo) borrarProximos(viejo).catch(() => { /* si no se puede borrar, el nuevo manda igual */ });
    },
  });
  // En el móvil, el compartir del sistema: se manda por WhatsApp sin pegar nada a mano
  const handleCompartirEnlaceFormulario = () => {
    if (!navigator.share) return handleCopiarEnlaceFormulario();
    navigator.share({
      title: "Formulario de Gula",
      text: "Con este enlace nos pas\u00e1is los datos del evento. Se puede guardar en la pantalla de inicio.",
      url: enlaceFormulario,
    }).catch(() => { /* si lo cancelan, no pasa nada */ });
  };
  // Guarda a quién se avisa, en los dos sitios: la config del equipo (para verlo al
  // abrir la app en otro móvil) y la lista que lee el formulario, que es quien pinta
  // el botón de avisar al terminar de mandar.
  const handleGuardarAvisos = (lista) => {
    setAvisosWhatsapp(lista);
    if (!codigoFormulario || !nubeActiva()) return;
    guardarConfigFormulario({ codigo: codigoFormulario, avisos: lista }).catch(avisarFalloNube);
    publicarProximos(codigoFormulario, eventosGuardadosRef.current, lista, apuntesParaOficina).catch(() => { /* se reintenta al siguiente cambio */ });
  };
  const handleCopiarEnlaceFormulario = () => {
    navigator.clipboard.writeText(enlaceFormulario).then(() => {
      setEnlaceCopiado(true);
      setTimeout(() => setEnlaceCopiado(false), 2500);
    }).catch(() => {
      window.prompt("No se pudo copiar automáticamente. Copia el enlace:", enlaceFormulario);
    });
  };
  const handleDescartarEnvio = (envio) => setDialogo({
    tipo: "confirm",
    titulo: "¿Descartar este envío?",
    mensaje: "Sale de la bandeja sin aplicar nada, pero se queda guardado en \"ya revisados\" por si hay que consultarlo luego.",
    textoConfirmar: "Descartar",
    onConfirm: async () => {
      try { await marcarRevisado(envio.id, { aplicado: false }); } catch (e) { avisarFalloNube(e); }
      refrescarEnvios();
    },
  });
  // Este sí borra de verdad, y solo se ofrece sobre los que ya se han revisado
  const handleBorrarEnvio = (envio) => setDialogo({
    tipo: "confirm",
    titulo: "\u00bfBorrar este env\u00edo del todo?",
    mensaje: "Se borra lo que mand\u00f3 la oficina y deja de poder consultarse. El evento no se toca.",
    textoConfirmar: "Borrar",
    peligro: true,
    onConfirm: async () => {
      try { await borrarEnvio(envio.id); } catch (e) { avisarFalloNube(e); }
      setEnvios(prev => prev.filter(x => x.id !== envio.id));
    },
  });
  // Aplicar = abrir el evento con lo contestado ya puesto. No se escribe nada por
  // detrás en un evento que no estás mirando: lo que llega de fuera se revisa.
  const handleAplicarEnvio = (envio) => {
    const cambios = aRespuestasDeLaApp(envio.respuestas || {});
    const guardados = eventosGuardadosRef.current || {};
    // Un envío hecho ANTES de renombrar el evento apunta al nombre viejo: sin esto crearía otra
    // checklist con él (ver destinoActual en apuntes.js)
    const destinoPedido = destinoActual(envio.eventoDestino || cambios.nombreEvento || "", guardados, apuntesCalendario, cambios.fechaEvento || "");
    // Pone el envío en el evento `destino` (o lo crea, si no está en el archivo) y lo abre
    const aplicar = async (destino) => {
      const existe = !!(destino && guardados[destino]);
      const nombre = destino || "Evento del formulario";
      const base = existe ? guardados[destino] : {};
      // Y aquí deja de estar "sin configurar": esto es exactamente lo que le faltaba.
      // El aviso existe para que nadie cargue un camión con los valores de fábrica;
      // una vez llegan los datos de la oficina, seguir avisando sería ruido.
      // formularioRespuestas guarda lo último que contestó la oficina tal cual: es lo
      // que el propio formulario recupera si vuelven a elegir este evento (ver
      // resumirParaOficina), para no preguntarlo todo de cero un evento que "ya
      // configurado" decía tener resuelto.
      const estado = { ...base, ...cambios, nombreEvento: nombre, sinConfigurar: false, formularioRespuestas: envio.respuestas || {} };
      // Las notas se SUMAN, no se sustituyen (ver notasFusionadas en preguntas.js,
      // que explica por qué se compara línea a línea y no el bloque entero).
      estado.notasEvento = notasFusionadas(base.notasEvento, cambios.notasEvento);
      // Los alquileres que trae el envío tienen que traer su recogida y su devolución:
      // si no, la app cargaría el material y nadie iría a buscarlo.
      estado.recogidas = recogidasConAlquileres(estado);
      // Y las flores y las minutas, que no son material nuestro sino un sitio y un
      // día al que hay que ir. Se suman sin duplicar: si ya estaba escrita a mano,
      // manda la que ya había (puede tener la fecha ajustada o estar marcada).
      recogidasDelEnvio(envio.respuestas || {}).forEach(r => {
        if (estado.recogidas.some(x => (x.concepto || "").trim().toLowerCase() === r.concepto.toLowerCase())) return;
        estado.recogidas = [...estado.recogidas, r];
      });
      // Y lo que hay que comprar, a Compras: también se suma sin duplicar, que lo
      // que ya estuviera apuntado puede estar marcado como comprado.
      const comprasAntes = Array.isArray(estado.compras) ? estado.compras : [];
      estado.compras = comprasAntes.slice();
      comprasDelEnvio(envio.respuestas || {}).forEach(c => {
        if (estado.compras.some(x => (x.concepto || "").trim().toLowerCase() === c.concepto.toLowerCase())) return;
        estado.compras = [...estado.compras, c];
      });
      // Lo añadido en el cóctel ("Añadir más": vasitos, conos...), a la checklist como
      // items a mano. También se suma sin duplicar: si ya estaba, manda el que había
      // (puede tener la cantidad corregida). Si la categoría se renombró, va a la nueva.
      const renombradas = estado.categoriasRenombradas || {};
      estado.itemsManuales = Array.isArray(estado.itemsManuales) ? estado.itemsManuales.slice() : [];
      itemsDelEnvio(envio.respuestas || {}).forEach(it => {
        const categoria = renombradas[it.categoria] ?? it.categoria;
        if (estado.itemsManuales.some(x => x.categoria === categoria && (x.label || "").trim().toLowerCase() === it.label.toLowerCase())) return;
        estado.itemsManuales = [...estado.itemsManuales, { ...it, categoria }];
      });
      // Las hojas de alquiler (Dealde, Event Style...) se ACUMULAN, no se sustituyen:
      // el spread de arriba ya puso las del envío nuevo, aquí se le suman las que ya
      // hubiera guardadas. Se limita a las últimas TOPE_ARCHIVOS_ALQUILER para no
      // acercarse al límite de 1 MiB por documento de Firestore.
      const TOPE_ARCHIVOS_ALQUILER = 8;
      const archivosAntes = Array.isArray(base.archivosAlquiler) ? base.archivosAlquiler : [];
      const archivosNuevos = Array.isArray(cambios.archivosAlquiler) ? cambios.archivosAlquiler : [];
      const yaEstaba = a => archivosAntes.some(x => x.origen === a.origen && x.nombre === a.nombre && x.peso === a.peso);
      estado.archivosAlquiler = [...archivosAntes, ...archivosNuevos.filter(a => !yaEstaba(a))].slice(-TOPE_ARCHIVOS_ALQUILER);
      const siguiente = { ...guardados, [nombre]: estado };
      guardarEventos(siguiente);
      // No se borra: queda guardado como revisado, con a qué evento fue a parar
      try { await marcarRevisado(envio.id, { aplicado: true, eventoDestino: nombre }); }
      catch (e) { /* si falla, seguirá en la bandeja y se vuelve a intentar */ }
      guardarJSON("gula_checklist_estado", estado);
      marcarEventoActivo(nombre);
      window.location.href = window.location.origin + window.location.pathname;
    };
    const existe = !!(destinoPedido && guardados[destinoPedido]);
    const nombre = destinoPedido || "Evento del formulario";
    // Llega como evento NUEVO, pero en el archivo ya hay uno que parece el mismo: la
    // checklist que el calendario creó en blanco con el título de la hoja, que la
    // oficina no reconoció. Crearlo otra vez es como salían los repetidos (ver
    // repetidos.js); se ofrece ese primero y crear uno nuevo queda como alternativa.
    const parecido = !existe && !envio.eventoDestino ? eventoParecido(guardados, nombre, cambios) : null;
    if (parecido) {
      const fechaDe = (f) => (f ? new Date(f + "T00:00:00").toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }) : "sin fecha");
      const otroDia = guardados[parecido].fechaEvento !== cambios.fechaEvento;
      return setDialogo({
        tipo: "confirm",
        titulo: `¿Es el evento "${parecido}"?`,
        mensaje: `La oficina lo manda como evento nuevo ("${nombre}"), pero ya hay uno que parece el mismo${otroDia
          ? ` con un día de diferencia (${fechaDe(guardados[parecido].fechaEvento)} en el archivo, ${fechaDe(cambios.fechaEvento)} en el formulario): se queda la del formulario, revisa cuál es la buena`
          : " ese mismo día"}. Si es el mismo, los datos se ponen ahí y no sale repetido.`,
        textoConfirmar: "Aplicar a ese",
        alternativa: { texto: "Crear uno nuevo", onClick: () => aplicar(destinoPedido) },
        onConfirm: () => aplicar(parecido),
      });
    }
    setDialogo({
      tipo: "confirm",
      titulo: existe ? `¿Aplicar al evento "${nombre}"?` : `¿Crear el evento "${nombre}"?`,
      mensaje: existe
        ? "Se abre el evento con los datos del formulario puestos encima de lo que ya tenía. Lo que la oficina no contestó se queda como está."
        : "Se crea el evento con lo que ha contestado la oficina; el resto se queda con los valores de siempre para que lo revises.",
      textoConfirmar: existe ? "Aplicar y abrir" : "Crear y abrir",
      onConfirm: () => aplicar(destinoPedido),
    });
  };
  const handleCargarEvento = (nombre) => {
    if (!eventosGuardados[nombre]) return;
    setDialogo({
      tipo: "confirm",
      titulo: `¿Abrir el evento "${nombre}"?`,
      mensaje: "Se sustituirá todo lo que hay ahora en pantalla por la checklist guardada.",
      textoConfirmar: "Abrir evento",
      onConfirm: () => {
        carpasDeProduccionRef.current = false; // las carpas del evento que se abre son suyas
        // Si el evento se guardó con el campo "Nombre del evento" vacío (se puso el
        // nombre solo en el diálogo de guardar), al abrirlo se usa el nombre con el
        // que está archivado — así el próximo guardado ya viene con nombre puesto
        const estado = { ...eventosGuardados[nombre], nombreEvento: eventosGuardados[nombre].nombreEvento || nombre };
        // El doc compartido de la nube también se actualiza con el nombre: si no, su
        // snapshot (con nombre vacío) volvería a dejar el campo en blanco tras abrir
        if (nubeActiva() && estado.eventoNubeId && !eventosGuardados[nombre].nombreEvento) {
          guardarEventoNube(estado.eventoNubeId, estado).catch(avisarFalloNube);
        }
        guardarJSON("gula_checklist_estado", estado);
        marcarEventoActivo(estado.nombreEvento || nombre); // al abrirlo, este pasa a auto-guardarse
        window.location.href = window.location.origin + window.location.pathname;
      },
    });
  };
  // El calendario (que es otra app, en otra carpeta) manda aquí con "?abrir=<nombre>".
  // Se espera a que el archivo esté cargado: los eventos guardados vienen de la nube y
  // al primer render todavía no están, así que mirar antes de tiempo daba siempre "no
  // existe". Se dispara UNA vez —handleCargarEvento recarga la página sin el
  // parámetro— y si el nombre no aparece se dice, en vez de dejar la pantalla como si
  // no se hubiera pulsado nada.
  // Y esto mismo AL ABRIR LA APP, sin tener que entrar en el calendario.
  //
  // Antes solo pasaba al abrir la pantalla del calendario. Si nadie la abría en una
  // semana, la boda no entraba en el archivo, y por tanto no le salía a la oficina en
  // el desplegable del formulario: la escribía a mano y llegaba duplicada. Que la
  // cadena dependa de que alguien entre en una pantalla concreta es justo lo que no
  // puede ser.
  //
  // LA GUARDIA IMPORTANTE es esperar a archivoListo. Mientras el archivo está bajando
  // de la nube, "Boda X" todavía no consta como guardada; sin esperar, se crearía una
  // encima y al sincronizar SUSTITUIRÍA la de verdad, con sus checks y sus items a mano
  // dentro. Es el único fallo de todo esto que no tendría vuelta atrás.
  // ─── LOS PRECIOS, LOS MISMOS PARA TODOS ───────────────────────────────────
  // El coste estimado del Modo carga sale de un catálogo de precios por unidad. Lo que
  // se corrige a mano vivía SOLO en el navegador de quien lo corregía: dos personas
  // mirando el mismo evento veían costes distintos y ninguna sabía cuál era el bueno.
  //
  // leerPrecios() es SÍNCRONA porque se dibuja con ella, así que la nube no puede
  // sustituirla: el navegador hace de copia local y esto la refresca por detrás.
  //
  // "preciosAlDia" es solo una marca de tiempo para que el panel de precios, si está
  // abierto, se entere de que han cambiado y vuelva a leerlos. No lleva los precios
  // dentro a propósito: quien los quiera, que llame a leerPrecios().
  // Modo carga se descarga sola cuando el navegador está parado: es la pantalla que se
  // abre en el almacén, muchas veces con la cobertura justa, y ahí esperar a la red con
  // el camión delante es lo que no puede pasar. Quien entra por el enlace de solo carga
  // no espera a nada: al pintarse ya la pide.
  useEffect(() => alSobrarTiempo(traerModoCarga, { clave: "modo-carga" }), []);

  const [preciosAlDia, setPreciosAlDia] = useState(0);
  // Al rato muerto: los precios no se ven en la primera pantalla, solo en Modo carga, y
  // hasta que llegan se dibuja con la copia local (leerPrecios() es síncrona).
  useSuscripcionDiferida(nubeActiva() && haySesionEquipo, {
    cargar: cargarPreciosNube,
    suscribir: suscribirPreciosNube,
    aplicar: (remotos) => { fusionarPreciosNube(remotos); setPreciosAlDia(Date.now()); },
  });

  // ─── CUÁNTO SE BEBE EN CADA TIPO DE EVENTO ──────────────────────────────────
  // Mismo trato que los precios y por lo mismo: si cada móvil tuviera el suyo, dos
  // personas mirando la misma comunión cargarían camiones distintos. ponFactores los
  // deja puestos para TODA la app —el generador de la checklist los lee de ahí— y el
  // estado de aquí solo existe para que el panel se vuelva a dibujar.
  // ─── EL CEREBRO DEL ASISTENTE ───────────────────────────────────────────────
  // Lo que ha aprendido del equipo. Va a la nube y no a este navegador por lo mismo que
  // los precios: lo que se aprende en una boda tiene que servir en la siguiente, la mire
  // quien la mire. Si cada móvil recordara sus cosas, el asistente sabría algo distinto
  // según quién preguntara, que es peor que no recordar nada.
  const [memoria, setMemoria] = useState([]);
  const memoriaRef = React.useRef([]);
  React.useEffect(() => { memoriaRef.current = memoria; }, [memoria]);
  // Lo que le importa al equipo. Va a la nube por lo mismo que la memoria: un objetivo
  // que solo ve quien lo escribió no es un objetivo del equipo.
  const [objetivos, setObjetivos] = useState([]);
  const objetivosRef = React.useRef([]);
  React.useEffect(() => { objetivosRef.current = objetivos; }, [objetivos]);
  // Lo que hay que hacer. También del equipo: una tarea que solo ve quien la apuntó no
  // está apuntada.
  const [tareas, setTareas] = useState([]);
  const tareasRef = React.useRef([]);
  React.useEffect(() => { tareasRef.current = tareas; }, [tareas]);
  // Va DESPUÉS de declarar apuntesCalendario (arriba, junto al formulario), nunca antes:
  // el array de dependencias de un useCallback se evalúa al pintar, así que nombrar
  // "apuntesCalendario" antes de su declaración revienta la app entera con un
  // ReferenceError —página en blanco, sin pista de por qué—. El build no lo caza.
  // ─── ESCRIBIR EN EL CALENDARIO DESDE LA CHECKLIST ───────────────────────────
  // El asistente podía crear, editar y borrar apuntes en la app del calendario, pero no
  // aquí: solo se le encendía el conector de checklists. Y el asistente es el mismo en
  // las dos pantallas, así que pedirle lo mismo daba respuestas distintas según por
  // dónde lo hubieras abierto — sin manera de que nadie adivinara por qué.
  //
  // Se lee la nube ANTES de escribir, igual que en promoverApuntes: partir de lo que hay
  // en pantalla escribiría encima de lo que otro acabe de guardar.
  const escribirEnCalendario = React.useCallback(async (cambia) => {
    const cs = await resolverCalendario();
    if (!cs) throw new Error("No hay calendario del equipo todavía.");
    const cal = await cargarCalendarioNube(cs.codigo);
    const antes = saneaLista(cal ? cal.apuntes : apuntesCalendario);
    const despues = saneaLista(recordarTitulosAnteriores(antes, cambia(antes)));
    if (cal && mismaLista(antes, despues)) { setApuntesCalendario(previos => (mismaLista(previos, antes) ? previos : antes)); return; }
    await guardarCalendarioNube(cs.codigo, despues, saneaEquipo(cal ? cal.equipo : []), (cal && cal.ver) || cs.ver);
    setApuntesCalendario(despues);
  }, [apuntesCalendario]);

  const guardarApunte = React.useCallback((apunte, quitar) => {
    // Por id: un apunte editado conserva el suyo, y uno nuevo no pisa a nadie. `quitar`,
    // el id viejo si cambia (ver guardar en useCalendarioNube): en la misma escritura.
    escribirEnCalendario(lista => [...lista.filter(a => a.id !== apunte.id && a.id !== quitar), apunte])
      .catch(() => { /* sin conexión: se dice arriba, no se traga */ });
  }, [escribirEnCalendario]);

  const borrarApunte = React.useCallback((id) => {
    escribirEnCalendario(lista => lista.filter(a => a.id !== id))
      .catch(() => { /* sin conexión */ });
  }, [escribirEnCalendario]);

  // ─── CAMBIAR EL NOMBRE SE CAMBIA EN TODOS ───────────────────────────────────
  // Calendario → checklist: si un apunte cambió de título (guarda el anterior en
  // titulosAnteriores) y su checklist sigue con el nombre viejo, se renombra con todo lo que
  // lleva dentro y el apunte pasa a apuntar al nombre nuevo. Se decide por el ESTADO, no por
  // "lo que acaba de cambiar", así también llega aunque el cambio se hiciera con esta app
  // cerrada. Nunca pisa otra checklist (renombresPendientes) ni toca un nombre puesto a
  // propósito distinto del título.
  //
  // Con 8 s de espera y releyendo al final: otro móvil que acaba de renombrar sube primero
  // el calendario y un momento después el archivo, y con la foto a medias esto subiría la
  // checklist con contenido viejo encima de la que ya editó el otro. Pasado ese rato, si el
  // otro ya la movió, `de` ya no está y no hay nada que hacer.
  const apuntesCalendarioRef = React.useRef(apuntesCalendario);
  apuntesCalendarioRef.current = apuntesCalendario;
  const nombreEventoRef = React.useRef(nombreEvento);
  nombreEventoRef.current = nombreEvento;
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo || !archivoListo || !calendarioLeido) return;
    if (!renombresPendientes(apuntesCalendario, eventosGuardadosRef.current || {}).length) return;
    const t = setTimeout(async () => {
      // Si la abierta es una de estas y quien teclea ya la ha cambiado a otro nombre, no se
      // le cambia el campo debajo de las manos: se deja para la próxima
      const candidatos = renombresPendientes(apuntesCalendarioRef.current, eventosGuardadosRef.current || {})
        .filter(({ de }) => eventoActivoRef.current !== de || (nombreEventoRef.current || "").trim() === de);
      if (!candidatos.length) return;
      // Se mueve el contenido que hay en la NUBE, no la foto de este móvil: otro móvil puede
      // haber renombrado ya y seguido editando, y la foto local iría por detrás. Si no está
      // (ya la movieron), si el nombre nuevo ya existe o no se puede leer, se deja: al ser
      // por estado, se vuelve a intentar solo cuando cambie algo.
      const desdeNube = {};
      const pendientes = [];
      try {
        for (const r of candidatos) {
          const [enNube, destino] = await Promise.all([cargarEventoArchivoNube(r.de), cargarEventoArchivoNube(r.a)]);
          if (!enNube || destino !== null) continue;
          desdeNube[r.de] = enNube;
          pendientes.push(r);
        }
      } catch (e) { return; }
      // El archivo local pudo cambiar durante la lectura: se parte de lo que hay AHORA
      const ahora = eventosGuardadosRef.current || {};
      const aMover = pendientes.filter(r => !ahora[r.a]);
      if (!aMover.length) return;
      const base = { ...ahora };
      // La que está abierta en pantalla se queda con lo suyo (es lo último que hay); el resto
      // se mueve con el contenido de la nube
      aMover.forEach(r => { if (eventoActivoRef.current !== r.de || !base[r.de]) base[r.de] = desdeNube[r.de]; });
      guardarEventos(renombrarEnArchivo(base, aMover));
      pendientes.length = 0;
      pendientes.push(...aMover);
      pendientes.forEach(({ de, a }) => {
        // Si es la que tienes abierta, se renombra también la pantalla: si no, el
        // autoguardado la volvería a escribir con el nombre viejo
        if (eventoActivoRef.current === de) { marcarEventoActivo(a); setNombreEvento(a); }
      });
      escribirEnCalendario(lista => pendientes.reduce((l, r) => enlazarRenombre(l, r.de, r.a, { soloEnlace: true }), lista))
        .catch(() => { /* sin conexión: ya está renombrada, el enlace se pone en el siguiente cambio */ });
    }, 8000);
    return () => clearTimeout(t);
  }, [apuntesCalendario, eventosGuardados, archivoListo, calendarioLeido, haySesionEquipo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Checklist → calendario: al renombrar la checklist, su apunte pasa a llamarse igual y a
  // apuntarle. Con retardo y juntando los cambios seguidos: el nombre se escribe a trozos
  // ("Boda", "Boda Ana"...) y cada trozo no debe llegar al calendario del equipo.
  //
  // El pendiente se guarda en este navegador hasta que sube: si se cierra la pestaña o no
  // hay cobertura en esos segundos, al volver se repite. Y al arrancar se aplica ANTES de
  // crear checklists de los apuntes (ver abajo): si no, el enlace roto crearía una en blanco.
  const volcarRenombrePendiente = React.useCallback(async () => {
    const r = leerJSON(CLAVE_RENOMBRE_PENDIENTE, null);
    if (!r || !r.de || !r.a) { borrarDelAlmacen(CLAVE_RENOMBRE_PENDIENTE); return; }
    const guardados = eventosGuardadosRef.current || {};
    // Ya no vale si la checklist no está con el nombre nuevo (se borró o se volvió a renombrar)
    if (r.de === r.a || guardados[r.de] || !guardados[r.a]) { borrarDelAlmacen(CLAVE_RENOMBRE_PENDIENTE); return; }
    await escribirEnCalendario(lista => enlazarRenombre(lista, r.de, r.a));
    borrarDelAlmacen(CLAVE_RENOMBRE_PENDIENTE);
  }, [escribirEnCalendario]);
  const volcarRenombreRef = React.useRef(volcarRenombrePendiente);
  volcarRenombreRef.current = volcarRenombrePendiente;
  const temporizadorRenombreRef = React.useRef(null);
  useEffect(() => {
    renombreEnCalendarioRef.current = (de, a) => {
      const previo = leerJSON(CLAVE_RENOMBRE_PENDIENTE, null);
      guardarJSON(CLAVE_RENOMBRE_PENDIENTE, { de: previo && previo.de ? previo.de : de, a });
      clearTimeout(temporizadorRenombreRef.current);
      temporizadorRenombreRef.current = setTimeout(() => {
        if (!nubeActiva() || !haySesionEquipo) return;
        volcarRenombreRef.current().catch(() => { /* sin conexión: queda guardado y se repite al volver */ });
      }, 4000);
    };
  }, [haySesionEquipo]);
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    const repetir = () => { if (navigator.onLine && leerJSON(CLAVE_RENOMBRE_PENDIENTE, null)) volcarRenombreRef.current().catch(() => {}); };
    window.addEventListener("online", repetir);
    const cada = setInterval(repetir, 60000);
    return () => { window.removeEventListener("online", repetir); clearInterval(cada); };
  }, [haySesionEquipo]);

  // Mismo patrón que factoresBebida (justo debajo): esta pantalla SÍ necesita estado de
  // ratios de verdad, y no solo leerRatios() al vuelo, porque el panel de "gente por
  // comensal" del Modo carga (ver Ratios.jsx / calibracionPersonal) tiene que enterarse
  // cuando cambian, sea porque llegan de la nube o porque los toca el asistente.
  //
  // Bug real que arregla este efecto: sin él, la checklist arrancaba SIEMPRE con los
  // ratios de fábrica (9/10/20) hasta que algo —el asistente, o abrir el calendario—
  // los pusiera en memoria; el ajuste del equipo guardado en Firestore nunca llegaba
  // aquí solo. En la práctica caducaba rápido porque baseChecklist recalcula en cuanto
  // se toca cualquier campo del evento (pax, tipo…), pero un checklist generado sin
  // tocar nada antes sí podía salir con el ratio equivocado.
  const [ratiosPersonal, setRatiosPersonal] = useState(() => leerRatios());
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remotos) => { if (vivo && remotos) setRatiosPersonal(ponRatios(remotos)); };
    cargarRatiosNube().then(aplicar).catch(() => { /* sin conexión: los de fábrica */ });
    const corta = suscribirRatiosNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);

  // Para el asistente (ver escrituraRatios.js) y para el panel manual de Ratios.jsx en
  // el Modo carga: el mismo ponRatios que deja el valor puesto para TODA la app, más la
  // subida a la nube (antes solo miraba nubeActiva(), sin haySesionEquipo — igual que
  // los demás ajustes compartidos, para que el asistente no intente escribir en
  // Firestore sin sesión de equipo) y ahora también el aviso al estado de este
  // componente para que el panel se entere sin esperar a otro recálculo.
  const guardarRatiosAsistente = React.useCallback((siguiente) => {
    setRatiosPersonal(ponRatios(siguiente));
    if (nubeActiva() && haySesionEquipo) {
      guardarRatiosNube(ratiosCambiados(siguiente)).catch(() => { /* se reintenta al siguiente cambio */ });
    }
  }, [haySesionEquipo]);

  // Lo que dicen los eventos con el número de camareros puesto a mano (ver
  // calibracionPersonal en calibracion.js): se recalcula solo cuando cambia el archivo,
  // que es lo único de lo que depende.
  const personalMedido = useMemo(() => calibracionPersonal(eventosGuardados), [eventosGuardados]);

  const [factoresBebida, setFactoresBebida] = useState(() => leerFactores());
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remotos) => { if (vivo && remotos) setFactoresBebida(ponFactores(remotos)); };
    cargarBebidaNube().then(aplicar).catch(() => { /* sin conexión: todos a 1 */ });
    const corta = suscribirBebidaNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);

  // Lo mismo que la bebida, para el hielo: el factor por tipo de evento que calibra la
  // merma (una estimación) contra lo que de verdad volvió. Mismo equipo, misma regla.
  const [factoresHielo, setFactoresHielo] = useState(() => leerFactoresHielo());
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remotos) => { if (vivo && remotos) setFactoresHielo(ponFactoresHielo(remotos)); };
    cargarHieloNube().then(aplicar).catch(() => { /* sin conexión: todos a 1 */ });
    const corta = suscribirHieloNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);

  // El cerebro del asistente no se ve en la checklist: espera al rato muerto.
  useSuscripcionDiferida(nubeActiva() && haySesionEquipo, {
    cargar: cargarMemoriaNube,
    suscribir: suscribirMemoriaNube,
    aplicar: (remota) => setMemoria(saneaMemoria(remota)),
  });

  // Una sola puerta para guardar: así el estado y la nube nunca se separan, y el
  // asistente puede llamar a esto sin saber que existe Firestore.
  const guardarMemoria = React.useCallback((siguiente) => {
    const limpia = saneaMemoria(siguiente);
    setMemoria(limpia);
    memoriaRef.current = limpia;
    if (nubeActiva() && haySesionEquipo) {
      guardarMemoriaNube(limpia).catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
  }, [haySesionEquipo]);

  const handleRecordar = React.useCallback((texto, tema) => {
    // Se parte de la referencia y no del estado: dentro de una misma respuesta el
    // asistente puede aprender dos cosas seguidas, y con el estado la segunda pisaría
    // a la primera.
    const r = recordar(memoriaRef.current, texto, { tema });
    guardarMemoria(r.memoria);
    return r;
  }, [guardarMemoria]);

  const handleOlvidar = React.useCallback((id) => {
    guardarMemoria(olvidar(memoriaRef.current, id).memoria);
  }, [guardarMemoria]);

  // Los recuerdos que de verdad han viajado en una respuesta suben. No se sube a la nube
  // en cada pregunta —serían escrituras constantes por un contador— sino solo aquí, en
  // el estado, y viaja con el siguiente cambio de verdad.
  const handleUsoMemoria = React.useCallback((ids) => {
    const reforzada = refuerza(memoriaRef.current, ids);
    setMemoria(reforzada);
    memoriaRef.current = reforzada;
  }, []);

  useSuscripcionDiferida(nubeActiva() && haySesionEquipo, {
    cargar: cargarObjetivosNube,
    suscribir: suscribirObjetivosNube,
    aplicar: (r) => setObjetivos(saneaObjetivos(r)),
  });

  const guardarObjetivos = React.useCallback((siguiente) => {
    const limpios = saneaObjetivos(siguiente);
    setObjetivos(limpios);
    objetivosRef.current = limpios;
    if (nubeActiva() && haySesionEquipo) {
      guardarObjetivosNube(limpios).catch(() => { /* sin conexión: sube al siguiente cambio */ });
    }
  }, [haySesionEquipo]);

  useSuscripcionDiferida(nubeActiva() && haySesionEquipo, {
    cargar: cargarTareasNube,
    suscribir: suscribirTareasNube,
    aplicar: (r) => setTareas(saneaTareas(r)),
  });

  const guardarTareas = React.useCallback((siguiente) => {
    // Se limpian las hechas de eventos que ya pasaron al guardar, no en una tarea
    // aparte: una lista que solo crece deja de mirarse, y entonces da igual qué tenga.
    const limpias = limpiarViejas(siguiente, eventosGuardadosRef.current || {});
    setTareas(limpias);
    tareasRef.current = limpias;
    if (nubeActiva() && haySesionEquipo) {
      guardarTareasNube(limpias).catch(() => { /* sin conexión: sube al siguiente cambio */ });
    }
  }, [haySesionEquipo]);

  const handleCambiarBebida = (siguiente) => {
    setFactoresBebida(ponFactores(siguiente));
    if (nubeActiva() && haySesionEquipo) {
      guardarBebidaNube(factoresCambiados(siguiente))
        .catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
  };

  // Mismo patrón que factoresBebida, para la cristalería (ver cristaleria.js). Sin
  // panel manual todavía: hoy solo lo toca el asistente (aplicar_factor_cristaleria),
  // pero vive aquí y no solo en memoria para que el equipo entero cargue lo mismo.
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remotos) => { if (vivo && remotos) ponFactoresCristaleria(remotos); };
    cargarCristaleriaNube().then(aplicar).catch(() => { /* sin conexión: todos a 1 */ });
    const corta = suscribirCristaleriaNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);

  const handleCambiarCristaleria = (siguiente) => {
    ponFactoresCristaleria(siguiente);
    if (nubeActiva() && haySesionEquipo) {
      guardarCristaleriaNube(factoresCristaleriaCambiados(siguiente))
        .catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
  };

  const handleCambiarHielo = (siguiente) => {
    setFactoresHielo(ponFactoresHielo(siguiente));
    if (nubeActiva() && haySesionEquipo) {
      guardarHieloNube(factoresHieloCambiados(siguiente))
        .catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
  };


  // Lo mismo que la bebida y el hielo, para la comida (paella y bandejas): cuánto se
  // usó de verdad por tipo, con la convención "lo vuelto es lo no usado" (ver comida.js).
  const [factoresComida, setFactoresComida] = useState(() => leerFactoresComida());
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remotos) => { if (vivo && remotos) setFactoresComida(ponFactoresComida(remotos)); };
    cargarComidaNube().then(aplicar).catch(() => { /* sin conexión: todos a 1 */ });
    const corta = suscribirComidaNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);

  const handleCambiarComida = (siguiente) => {
    setFactoresComida(ponFactoresComida(siguiente));
    if (nubeActiva() && haySesionEquipo) {
      guardarComidaNube(factoresComidaCambiados(siguiente))
        .catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
  };

  // La estrategia de captación: documento de equipo (no por aparato), lo lee y lo
  // actualiza el asistente. Sin conexión o sin sesión, null: el asistente lo dice.
  const [estrategia, setEstrategia] = useState(null);
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo) return;
    let vivo = true;
    const aplicar = (remota) => { if (vivo) setEstrategia(remota || null); };
    cargarEstrategiaNube().then(aplicar).catch(() => { /* sin conexión: sin estrategia */ });
    const corta = suscribirEstrategiaNube(aplicar);
    return () => { vivo = false; corta(); };
  }, [haySesionEquipo]);
  const handleCambiarEstrategia = (nueva) => {
    const sana = saneaEstrategia(nueva);
    if (!sana) return { error: "Esa no tiene forma de estrategia: faltan canales, contenido, puertas o fase." };
    setEstrategia(sana);
    if (nubeActiva() && haySesionEquipo) {
      guardarEstrategiaNube(sana).catch(() => { /* sin conexión: queda aquí y sube al siguiente cambio */ });
    }
    return { guardada: true, actualizada: sana.actualizada };
  };

  // Lo que dice el histórico: de cada evento con la vuelta apuntada sale cuánto se bebió
  // de verdad. Se recalcula solo cuando cambia el archivo o los factores, que es caro
  // —reconstruye la checklist de cada evento guardado— y no cambia por escribir un pax.
  const bebidaMedida = useMemo(
    () => calibracionBebida(eventosGuardados, factoresBebida),
    [eventosGuardados, factoresBebida],
  );

  // Lo mismo que la bebida, con la vuelta del hielo: cuánto se usó de verdad por tipo.
  const hieloMedido = useMemo(
    () => calibracionHielo(eventosGuardados, factoresHielo),
    [eventosGuardados, factoresHielo],
  );

  // Paella y bandejas con la vuelta marcada: el dato real manda sobre el ratio fijo.
  const comidaMedida = useMemo(
    () => calibracionComida(eventosGuardados, factoresComida),
    [eventosGuardados, factoresComida],
  );

  // La auditoría de negocio: lo que los datos ya saben y todavía no se ha hecho
  // (medidas sin aplicar, roturas sin precio, eventos sin vuelta, huecos del
  // catálogo). Se calcula aquí porque la app es quien lo tiene todo en memoria —
  // precios, factores y medidas — y se la pasa al asistente y a Cerebro. Los
  // huecos del catálogo van aparte porque reconstruyen la checklist (calibracion.js
  // es quien importa el generador; revision.js no, para no engordar el Worker).
  const oportunidades = useMemo(() => {
    const precios = leerPrecios();
    return [
      ...oportunidadesNegocio({
        eventosGuardados, precios,
        calibracionBebida: bebidaMedida, calibracionHielo: hieloMedido, calibracionComida: comidaMedida,
        factoresBebida, factoresHielo, factoresComida,
      }),
      ...huecosDeCatalogo(eventosGuardados, precios).map(h => ({
        tono: "oportunidad",
        texto: `En "${h.nombre}" (${h.fecha}), ${h.sinPrecio} de ${h.total} líneas no tienen precio (${h.ejemplos.join(", ")}${h.sinPrecio > 3 ? "…" : ""}): el Resumen va a quedarse corto.`,
        comoSeArregla: "Ponlos en Modo carga → Resumen → precios.",
        propuesta: null,
      })),
    ];
  }, [eventosGuardados, factoresBebida, factoresHielo, factoresComida, bebidaMedida, hieloMedido, comidaMedida, preciosAlDia]);

  // Guardar un precio lo deja en este navegador Y lo sube. Se suben SOLO los cambiados,
  // no el catálogo entero: si no, el día que se corrija un precio de partida en una
  // versión nueva, la copia subida lo taparía para todo el equipo.
  const handleGuardarPrecios = (precios) => {
    guardarPrecios(precios);
    if (nubeActiva() && haySesionEquipo) {
      // Sube el catálogo ENTERO, no solo lo cambiado: guardarPreciosNube hace un
      // setDoc, que SOBRESCRIBE el documento. La nube es la única fuente de precios
      // —no hay catálogo de partida en el código—, así que subir solo las diferencias
      // dejaría el documento con un agujero cada vez que alguien corrigiera un precio.
      guardarPreciosNube(leerPrecios())
        .catch(() => { /* sin conexión: queda en este navegador y sube al siguiente cambio */ });
    }
  };

  const promocionHechaRef = React.useRef(false);
  useEffect(() => {
    if (!nubeActiva() || !haySesionEquipo || !archivoListo || promocionHechaRef.current) return;
    promocionHechaRef.current = true;
    let vivo = true;
    (async () => {
      try {
        const cs = await resolverCalendario();
        if (!cs || !vivo) return;
        const cal = await cargarCalendarioNube(cs.codigo);
        if (!cal || !vivo) return;
        let apuntes = saneaLista(cal.apuntes);
        // Un renombrado de la checklist que no llegó a subir: se cuenta como ya hecho para
        // que el enlace viejo no se tome por roto y se cree una checklist en blanco
        const pendiente = leerJSON(CLAVE_RENOMBRE_PENDIENTE, null);
        if (pendiente && pendiente.de && pendiente.a && !(eventosGuardadosRef.current || {})[pendiente.de] && (eventosGuardadosRef.current || {})[pendiente.a]) {
          apuntes = enlazarRenombre(apuntes, pendiente.de, pendiente.a);
          volcarRenombreRef.current().catch(() => { /* se repite solo */ });
        }
        setApuntesCalendario(apuntes);
        setCalendarioLeido(true);
        setCodigoCalendario(cs.codigo);
        if (!vivo) return;
        const creadas = await promoverApuntes(apuntes);
        if (creadas.length && vivo) setChecklistsCreadas(creadas);
      } catch (e) { /* sin conexión o sin permisos: se reintenta al siguiente arranque */ }
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [haySesionEquipo, archivoListo]);

  // Y desde ahí, en vivo: un apunte borrado en el calendario (aquí dentro, en su app o
  // en otro móvil) tiene que llegar al formulario sin recargar la checklist. Solo se
  // cambia el estado si la lista cambia de verdad (mismaLista): cada escritura propia
  // dispara su eco y repintar por nada republicaría el formulario por nada.
  useEffect(() => {
    if (!codigoCalendario) return;
    return suscribirCalendarioNube(codigoCalendario, ({ apuntes }) => {
      const nuevos = saneaLista(apuntes);
      setApuntesCalendario(antes => (mismaLista(antes, nuevos) ? antes : nuevos));
      setCalendarioLeido(true);
    });
  }, [codigoCalendario]);

  const pidioAbrir = React.useRef(false);
  // El tope de espera. Se arma solo si la dirección pide abrir algo, para no dejar un
  // temporizador suelto en cada arranque normal de la app.
  const [esperaAbrirVencida, setEsperaAbrirVencida] = useState(false);
  useEffect(() => {
    if (!eventoQuePideElEnlace()) return;
    const t = setTimeout(() => setEsperaAbrirVencida(true), ESPERA_ARCHIVO_ABRIR);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const quiere = eventoQuePideElEnlace();
    if (!quiere || pidioAbrir.current) return;
    if (!archivoListo && !esperaAbrirVencida) return;
    pidioAbrir.current = true;
    if (eventosGuardados[quiere]) { handleCargarEvento(quiere); return; }
    // No existe: se dice. El Dialogo siempre lleva confirmación, así que se usa como
    // aviso con un "Entendido" que no hace nada — antes que dejar la pantalla igual y
    // que parezca que el botón del calendario está roto.
    setDialogo({
      tipo: "confirm",
      titulo: "No encuentro ese evento",
      mensaje: `El calendario pedía abrir "${quiere}", pero no está entre los eventos guardados. Puede que se haya borrado, o que todavía no se haya guardado desde el móvil donde se creó.`,
      textoConfirmar: "Entendido",
      onConfirm: () => {},
    });
  }, [archivoListo, esperaAbrirVencida, eventosGuardados]); // eslint-disable-line react-hooks/exhaustive-deps

  // Copia el link público del evento guardado: quien lo abra ve la checklist
  // en la web (GitHub Pages) sin necesitar nada instalado. Con la nube activa
  // el link es corto y con edición compartida.
  const handleLinkEvento = (nombre) => {
    const guardado = eventosGuardados[nombre];
    if (!guardado) return;
    if (nubeActiva()) {
      const id = guardado.eventoNubeId || nuevoIdEvento();
      const estado = { ...guardado, eventoNubeId: id };
      guardarEventoNube(id, estado).catch(avisarFalloNube);
      if (!guardado.eventoNubeId) guardarEventos({ ...eventosGuardados, [nombre]: estado });
      copiarLink(`${window.location.origin}${window.location.pathname}?evento=${id}`, nombre, "para editar");
    } else {
      copiarLink(`${window.location.origin}${window.location.pathname}?c=${encodeURIComponent(JSON.stringify(guardado))}`, nombre, "para editar");
    }
  };
  const handleBorrarEvento = (nombre) => {
    // Si el evento tiene copia en la nube (la que leen los links "?evento="), se borra
    // con él. Antes se quedaba ahí para siempre: cada evento compartido alguna vez
    // dejaba su documento aunque el evento ya no existiera en ningún sitio. Nadie los
    // referencia, nadie los ve y nadie los podía borrar — solo ocupaban.
    const idNube = eventosGuardados[nombre]?.eventoNubeId;
    return setDialogo({
      tipo: "confirm",
      titulo: `¿Borrar el evento guardado "${nombre}"?`,
      // Se dice la verdad de lo que va a pasar con los links, que no es lo mismo según
      // el tipo: el "?evento=" lee de la nube y dejará de abrir; el viejo "?c=" lleva la
      // checklist dentro y sigue funcionando pase lo que pase.
      mensaje: idNube
        ? "Se borrará también su copia en la nube, así que el link que hayas compartido de ESTE evento dejará de abrir. Los links antiguos que llevan la checklist dentro siguen funcionando."
        : "Los links que ya hayas compartido seguirán funcionando (llevan la checklist dentro).",
      textoConfirmar: "Borrar",
      peligro: true,
      onConfirm: () => {
        const next = { ...eventosGuardadosRef.current };
        delete next[nombre];
        guardarEventos(next);
        // Borrar el que tienes abierto no lo borraba: el autoguardado lo veía como el
        // activo y lo volvía a escribir (y a subir) en cuanto se tocaba algo. Se suelta
        // entero —activo, nombre y copia en la nube— y la pantalla queda como borrador.
        if (nombre === eventoActivoRef.current) {
          marcarEventoActivo("");
          setNombreEvento("");
          setEventoNubeId(null);
        }
        // Si falla no se avisa: el evento ya está borrado de donde importa y volver
        // atrás por esto sería peor. Queda un documento suelto, como hasta ahora.
        if (idNube && nubeActiva()) borrarEventoNube(idNube).catch(() => {});
      },
    });
  };

  // Duplica un evento guardado: copia toda su configuración con otro nombre, pero como
  // evento independiente y "en limpio" (sin los checks de carga/vuelta/roturas ni el link).
  // `ocupado`: el nombre que se intentó y ya era de otro evento (se vuelve a preguntar).
  const handleDuplicarEvento = (nombre, ocupado = "") => setDialogo({
    tipo: "prompt",
    titulo: ocupado ? `Ya hay un evento llamado "${ocupado}"` : "Duplicar evento",
    mensaje: ocupado
      ? "La copia necesita otro nombre: con ese se habría sustituido el evento que ya existe."
      : `Crea una copia de "${nombre}" con la misma configuración pero limpia (sin los checks de Modo carga).`,
    placeholder: `${nombre} (copia)`,
    valorInicial: ocupado ? `${ocupado} (2)` : `${nombre} (copia)`,
    textoConfirmar: "Duplicar",
    onConfirm: (nuevo) => {
      const archivo = eventosGuardadosRef.current || {};
      const base = archivo[nombre];
      const nom = (nuevo || "").trim();
      if (!base || !nom) return;
      // Con el nombre de otro evento lo pisaba sin avisar: se vuelve a pedir el nombre
      if (archivo[nom]) { handleDuplicarEvento(nombre, nom); return; }
      const copia = { ...base, nombreEvento: nom, eventoNubeId: null, preparados: {}, pendientes: {}, checkeados: {}, vueltos: {}, roturas: {}, marcasRevisar: {}, cronos: {} };
      guardarEventos({ ...archivo, [nom]: copia });
      setGuardadoEventoMsg(`✓ Duplicado como "${nom}"`);
      setTimeout(() => setGuardadoEventoMsg(""), 3000);
    },
  });
  // Fila de un evento guardado (se reutiliza en la lista de pendientes y en la de pasados)
  // Los que parecen el mismo evento guardado dos veces (ver repetidos.js): se marcan para
  // borrar el que sobre a mano. Una vez por cambio del archivo, no en cada pintada.
  const repetidos = React.useMemo(() => repetidosDe(eventosGuardados), [eventosGuardados]);
  const filaEvento = (n) => (
    <div className="plantilla-row" key={n}>
      <button className="plantilla-nombre plantilla-nombre-evento" onClick={() => handleCargarEvento(n)} title={`Abrir el evento "${n}"`}>
        <CalendarDays size={15} aria-hidden="true" />
        <span className="plantilla-titulo-evento">{n}</span>
        {avisosRecogidas.some(a => a.evento === n) && (
          <span className="plantilla-aviso-badge" title="Tiene recogidas/devoluciones pendientes"><Clock size={12} /> {avisosRecogidas.filter(a => a.evento === n).length}</span>
        )}
        {/* Cuáles vienen del calendario y siguen sin datos, sin tener que abrirlos uno a
            uno. En una semana con cuatro bodas es la diferencia entre saber qué falta y
            enterarte la víspera. */}
        {/* Y las que se han quedado sin su apunte (se borró del calendario): ya no le
            salen a la oficina en el formulario, y aquí se dice por qué. */}
        {sinApunteEnElCalendario(n, eventosGuardados[n], apuntesParaOficina) ? (
          <span className="plantilla-sin-configurar es-sin-apunte" title="Su apunte ya no está en el calendario: no sale en el formulario. Bórrala si sobra.">sin apunte en el calendario</span>
        ) : eventosGuardados[n]?.sinConfigurar && (
          <span className="plantilla-sin-configurar" title="Creado desde el calendario: falta configurarlo">sin configurar</span>
        )}
        {repetidos.has(n) && (
          <span className="plantilla-sin-configurar es-repetido" title={`Parece el mismo que: ${repetidos.get(n).join(", ")}. Si sobra, bórralo.`}>¿repetido?</span>
        )}
      </button>
      <button className="plantilla-link" onClick={() => handleDuplicarEvento(n)} title="Duplicar evento" aria-label={`Duplicar evento ${n}`}><Copy size={15} /></button>
      <button className="plantilla-link" onClick={() => handleLinkEvento(n)} title="Copiar link para compartir" aria-label={`Copiar link del evento ${n}`}><Link2 size={15} /></button>
      <button className="plantilla-borrar" onClick={() => handleBorrarEvento(n)} aria-label={`Borrar evento guardado ${n}`} title="Borrar evento guardado"><X size={15} /></button>
    </div>
  );

  const handleBorrarPlantilla = (nombre) => setDialogo({
    tipo: "confirm",
    titulo: `¿Borrar la plantilla "${nombre}"?`,
    textoConfirmar: "Borrar",
    peligro: true,
    onConfirm: () => {
      const next = { ...plantillas };
      delete next[nombre];
      guardarPlantillas(next);
    },
  });

  // opts se reconstruía en cada render, así que el useMemo de baseChecklist nunca
  // acertaba y la checklist entera (14 categorías, ~140 items) se recalculaba con
  // CADA tecla que se pulsara en cualquier campo. Memorizado por su contenido, solo
  // se rehace cuando de verdad cambia algo que afecta a las cantidades.
  const opts = useMemo(() => ({
    dobleServicio, dobleTenedor, dobleCuchillo, dobleCuchara, dobleVino, dobleAgua, dobleCava,
    tamanoBarril, numBarriles, llevaPaella, mesVerano, tieneBrindisCava,
    fuerzaTextilTela, colorManteles, porcentajeBeige, tieneFrituras, numFrituras, llevaChillOut, numChillOut, tipoBandejas, tipoBBQ: tipoBBQ.toLowerCase(),
    barbacoasLadrillo, barbacoasRedondas, barbacoasRectangular,
    tipoHorno: tipoHorno.toLowerCase(), llevaEntrante, llevaCucharasPorcelana, numCucharasPorcelana, soloBandeja, llevaArmarioCaliente, llevaMesasCalientes, llevaPlanchaGas, numPlanchasGas, llevaPlatos, llevaPlatosPostre, llevaCubiertos, numCamareros, numStaff, numGastros, numMesasBuffet, platosBuffet, numTronas, llevaCornerVermut, llevaCornerAperol,
    llevaPalomitera, llevaJarrasCristal, llevaCristaleria, llevaHielo, llevaBebida, tipoCafetera, cafeParaInvitados, llevaCarpas, numCarpas, llevaGenerador,
    llevaMobiliarioAlquiler, llevaParabanes, numParabanes, numBarras,
    extraBandejasMadera, extraBandejasPlata, llevaJamonero, llevaTarta,
    personasPorPlatoEntrante, llevaAguasPequenas, tipoAguaPequena, hayDesayuno,
    entranteCompartido, numEntrantesCompartir,
    tipoNevera, tipoCongelador, tipoPaella, numPaellas, origenSillas, tipoMesa,
    estiloPlatoPrincipal, estiloPlatoPostre, diasProduccion,
    paxPorCamarero,
    // Las notas entran en el cálculo por una sola cosa: de ahí salen las alergias, y de
    // las alergias cuántos menús hay que hacer aparte (ver menus-especiales.js).
    notasEvento,
    numLogisticaEquipo: logisticaEquipo.filter(p => (p.nombre && p.nombre.trim()) || p.inicio || p.fin).length,
  }), [
    notasEvento,
    dobleServicio, dobleTenedor, dobleCuchillo, dobleCuchara, dobleVino, dobleAgua, dobleCava,
    tamanoBarril, numBarriles, llevaPaella, mesVerano, tieneBrindisCava,
    fuerzaTextilTela, colorManteles, porcentajeBeige, tieneFrituras, numFrituras, llevaChillOut, numChillOut, tipoBandejas, tipoBBQ,
    barbacoasLadrillo, barbacoasRedondas, barbacoasRectangular,
    tipoHorno, llevaEntrante, llevaCucharasPorcelana, numCucharasPorcelana, soloBandeja, llevaArmarioCaliente, llevaMesasCalientes, llevaPlanchaGas, numPlanchasGas, llevaPlatos,
    llevaPlatosPostre, llevaCubiertos, numCamareros, numStaff, numGastros, numMesasBuffet, platosBuffet, numTronas, llevaCornerVermut, llevaCornerAperol, llevaPalomitera, llevaJarrasCristal, llevaCristaleria, llevaHielo, llevaBebida,
    llevaCarpas, numCarpas, llevaGenerador, llevaMobiliarioAlquiler, llevaParabanes, numParabanes, numBarras,
    tipoCafetera, cafeParaInvitados, extraBandejasMadera, extraBandejasPlata, llevaJamonero, llevaTarta, personasPorPlatoEntrante,
    llevaAguasPequenas, tipoAguaPequena, hayDesayuno, entranteCompartido, numEntrantesCompartir, tipoNevera,
    tipoCongelador, tipoPaella, numPaellas, origenSillas, estiloPlatoPrincipal, estiloPlatoPostre, tipoMesa,
    diasProduccion, paxPorCamarero, logisticaEquipo,
  ]);

  // Checklist calculada (sin los items manuales) — sirve también para listar las categorías reales
  // disponibles a la hora de elegir dónde encajar un item añadido a mano.
  const baseChecklist = useMemo(() =>
    buildChecklist(evento, pax, barraCoctel ? horasCoctel : 0, barraCopas ? horasCopas : 0, ninos, opts),
    [evento, pax, barraCoctel, horasCoctel, barraCopas, horasCopas, ninos, opts]
  );
  // Cantidad automática "de verdad" de cada item calculado ahora mismo, ignorando
  // cualquier edición manual — es lo que compara "Recalcular" contra la foto guardada
  // (valoresCalculados) para detectar cambios de fórmula desde el último guardado.
  const valoresBaseActuales = useMemo(() => {
    const mapa = {};
    baseChecklist.forEach(cat => {
      const nombreCat = categoriasRenombradas[cat.nombre] ?? cat.nombre;
      cat.items.forEach(([label, qty]) => {
        if (qty === null) return; // item "opcional" no activo ahora mismo: nada que comparar
        const esObjetoConSufijo = qty && typeof qty === "object";
        mapa[`${nombreCat}::${label}`] = String(esObjetoConSufijo ? qty.u : qty);
      });
    });
    return mapa;
  }, [baseChecklist, categoriasRenombradas]);
  const valoresOriginalesActuales = useMemo(() => {
    const hayBajadaRatio =
      Object.values((factoresBebida && factoresBebida[evento]) || {}).some(f => Number(f) < 1) ||
      Number((factoresHielo || {})[evento]) < 1 ||
      Object.values((factoresComida && factoresComida[evento]) || {}).some(f => Number(f) < 1) ||
      (Number(paxPorCamarero) > 0 && Number((ratiosPersonal || {})[evento]) > 0);
    if (!hayBajadaRatio) return valoresBaseActuales;
    const prevB = leerFactores();
    const prevH = leerFactoresHielo();
    const prevC = leerFactoresComida();
    try {
      ponFactores({});
      ponFactoresHielo({});
      ponFactoresComida({});
      const sinRatio = buildChecklist(evento, pax, barraCoctel ? horasCoctel : 0, barraCopas ? horasCopas : 0, ninos, { ...opts, paxPorCamarero: 0 });
      const mapa = {};
      sinRatio.forEach(cat => {
        const nombreCat = categoriasRenombradas[cat.nombre] ?? cat.nombre;
        cat.items.forEach(([label, qty]) => {
          if (qty === null) return;
          const esObjetoConSufijo = qty && typeof qty === "object";
          mapa[`${nombreCat}::${label}`] = String(esObjetoConSufijo ? qty.u : qty);
        });
      });
      return mapa;
    } finally {
      ponFactores(prevB);
      ponFactoresHielo(prevH);
      ponFactoresComida(prevC);
    }
  }, [valoresBaseActuales, factoresBebida, factoresHielo, factoresComida, ratiosPersonal, paxPorCamarero, evento, pax, barraCoctel, horasCoctel, barraCopas, horasCopas, ninos, opts, categoriasRenombradas]);
  const cambiosRecalcular = useMemo(
    () => calcularDiferenciasRecalculo(valoresBaseActuales, overridesManuales, valoresCalculados, valoresOriginalesActuales),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [valoresBaseActuales, overridesManuales, valoresCalculados, valoresOriginalesActuales]
  );
  const categoriasDisponibles = useMemo(() => {
    const base = baseChecklist.map(c => categoriasRenombradas[c.nombre] ?? c.nombre);
    // Las categorías creadas por el usuario (vía items añadidos) también están disponibles
    const propias = [...new Set(itemsManuales.map(it => it.categoria))]
      .filter(c => c && c !== CATEGORIA_MANUAL && !base.includes(c));
    return [...base, ...propias];
  }, [baseChecklist, categoriasRenombradas, itemsManuales]);

  const checklist = useMemo(() => {
    // Las categorías renombradas por el usuario se aplican sobre el nombre base:
    // el nuevo nombre pasa a ser la identidad (las claves de ajustes se migran al renombrar)
    const cats = baseChecklist.map(c => ({ ...c, nombre: categoriasRenombradas[c.nombre] ?? c.nombre, items: [...c.items] }));
    // El 3er elemento de la tupla (índice real en itemsManuales) permite borrar el item
    // correcto luego, aunque el buscador esté filtrando la lista visible.
    // Si la categoría del item no existe se crea (así el usuario puede crear categorías nuevas).
    itemsManuales.forEach((it, idx) => {
      let destino = cats.find(c => c.nombre === it.categoria);
      if (!destino) { destino = { nombre: it.categoria || CATEGORIA_MANUAL, items: [] }; cats.push(destino); }
      destino.items.push([it.label, it.cantidad, idx]);
    });
    // Aplica los ajustes manuales (clave: categoría + etiqueta ORIGINAL del item):
    // quita los items ocultos, aplica cantidades editadas y nombres corregidos.
    // La tupla resultante es [nombreMostrado, cantidad, idxManual, labelOriginal, esAlquilerManual] —
    // el label original se conserva como identidad estable del item aunque se renombre.
    cats.forEach(cat => {
      cat.items = cat.items
        .filter(([label]) => !itemsOcultos[`${cat.nombre}::${label}`])
        // Los items "opcionales" (ver opt() en los builders) SIEMPRE ocupan su sitio en
        // el array, con cantidad null si su condición no se cumple ahora mismo — así el
        // orden nunca depende de qué esté activo. Se ocultan aquí salvo que haya una
        // edición manual fijada, en cuyo caso se mantienen EN SU MISMA POSICIÓN natural
        // en vez de "resucitar" al final de la categoría como pasaba antes.
        .filter(([label, qty]) => qty !== null || overridesManuales[`${cat.nombre}::${label}`] !== undefined)
        .map(([label, qty, extra]) => {
          // El tercer dato de la tupla significa dos cosas según de dónde venga el item:
          // el índice dentro de itemsManuales si se añadió a mano (un número), o la marca
          // de alquiler si lo genera la app (true/false). Se leía siempre como índice, así
          // que "Sillas (alquiler Dealde)" y "Armario caliente" pasaban por items manuales:
          // su ✕ no los quitaba (buscaba el índice `true` en la lista de manuales, que no
          // existe) y al renombrarlos se perdía el nombre nuevo.
          const idx = typeof extra === "number" ? extra : undefined;
          const esAlquilerFijo = extra === true;
          const key = `${cat.nombre}::${label}`;
          // qty puede venir como { u, sufijo } (conSufijo): se separa el número editable
          // del texto fijo del envase, que se conserva aparte aunque se edite el número.
          // El sufijo casi siempre es un texto fijo (packs, cajas...), pero en un par de
          // casos (hielo, carpas) tiene un número propio DERIVADO del de delante — "kg ·
          // N taxis", "faltan N, hay que alquilarlas" — que antes se quedaba con el texto
          // de cuando se generó la checklist: editar el número de delante no lo tocaba.
          // Ahí conSufijo() recibe una función en vez de un texto, y se llama aquí con el
          // número YA resuelto (con el override aplicado si lo hay).
          const esObjetoConSufijo = qty && typeof qty === "object";
          const valorBase = esObjetoConSufijo ? qty.u : qty;
          const sufijoBruto = esObjetoConSufijo ? qty.sufijo : undefined;
          const cantidad = overridesManuales[key] !== undefined ? overridesManuales[key] : valorBase;
          const nombre = nombresManuales[key] ?? label;
          // Todos con su unidad (lo pidió el dueño): la del generador si trae; si no, y no
          // es de los que cuentan cajas o bateas solos, la de por defecto ("uds",
          // "botellas"...). Solo con número: debajo de un "—" no dice nada.
          const sufijoGenerador = typeof sufijoBruto === "function" ? sufijoBruto(cantidad) : sufijoBruto;
          const conNumero = !isNaN(parseFloat(String(cantidad).replace(",", ".")));
          const sufijoAuto = sufijoGenerador
            ?? (conNumero && !bateaSizeDe(nombre) && !cajaSizeDe(nombre) ? unidadPorDefecto(label, cat.nombre) : undefined);
          // La escrita a mano manda sobre todo lo anterior, cajas automáticas incluidas;
          // borrarla la devuelve a la de la app. El séptimo dato dice si es a mano.
          const unidadManual = unidadesManuales[key];
          // Y la unidad concuerda con el número ya resuelto: "1 botella", "3 cajas"
          const sufijo = envaseSegunCantidad(unidadManual ?? sufijoAuto, cantidad);
          return [nombre, cantidad, idx, label, esAlquilerFijo || !!itemsAlquilerManual[key], sufijo, unidadManual !== undefined];
        });
    });
    // Si se ocultan todos los items de una categoría, la categoría desaparece también
    const visibles = cats.filter(c => c.items.length > 0);
    // Orden propio: las categorías que se hayan movido a mano mandan (en su orden), y
    // detrás van las demás como las genera la app. Así se puede dejar la lista en el
    // mismo orden en que se carga la furgoneta sin tocar los generadores.
    if (!ordenCategorias.length) return visibles;
    const pos = new Map(ordenCategorias.map((n, i) => [n, i]));
    return visibles
      .map((c, i) => ({ c, i }))
      .sort((a, b) => {
        const pa = pos.has(a.c.nombre) ? pos.get(a.c.nombre) : Infinity;
        const pb = pos.has(b.c.nombre) ? pos.get(b.c.nombre) : Infinity;
        return pa !== pb ? pa - pb : a.i - b.i;
      })
      .map(x => x.c);
  }, [baseChecklist, itemsManuales, overridesManuales, itemsOcultos, nombresManuales, unidadesManuales, categoriasRenombradas, itemsAlquilerManual, ordenCategorias]);

  // Estimación de tiempos para sugerir la hora de fin de logística desde la de inicio.
  // Usa el nº recomendado de logística (1 cada 60 pax) para que la sugerencia sea estable.
  // Gente que va a montar: la del equipo de logística si se ha metido, y si no, la
  // recomendada (1 cada 60 pax). Antes esto usaba SIEMPRE la recomendada, así que
  // añadir gente al equipo no cambiaba el tiempo estimado ni la hora de fin sugerida.
  const logisticaParaTiempos = useMemo(() => {
    const n = logisticaEquipo.filter(p => (p.nombre && p.nombre.trim()) || p.inicio || p.fin).length;
    return n > 0 ? n : Math.max(1, Math.ceil(pax / 60));
  }, [logisticaEquipo, pax]);
  // Ajuste aprendido de los eventos ya cronometrados. Se recalcula solo cuando cambia
  // el archivo de eventos, no en cada render.
  const calibracion = useMemo(() => calcularCalibracion(eventosGuardados), [eventosGuardados]);
  // Horas de la jornada más larga del equipo: la recogida lleva recargo por fatiga.
  const horasJornadaEquipo = useMemo(
    () => logisticaEquipo.reduce((mx, p) => { const h = horasLogistica(p.inicio, p.fin); return h && h > mx ? h : mx; }, 0),
    [logisticaEquipo]);
  // Mismos datos que Modo carga (pax TOTAL con niños y fatiga de jornada): antes la
  // cabecera ignoraba las dos cosas y daba un total distinto al del modal.
  const tiemposCargaForm = useMemo(() => {
    // Se cuenta exactamente lo que se carga: sin items sin cantidad y sin "Personal",
    // igual que hace Modo carga. Antes la cabecera contaba de más y daba otro total.
    const totalItemsCarga = quitarItemsSinCantidad(checklist)
      .filter(c => !/personal/i.test(c.nombre))
      .reduce((a, c) => a + c.items.length, 0);
    return estimarTiemposCarga({ totalItems: totalItemsCarga, pax: pax + ninos, numLogistica: logisticaParaTiempos, horasJornada: horasJornadaEquipo }, calibracion);
  }, [checklist, pax, ninos, logisticaParaTiempos, horasJornadaEquipo, calibracion]);

  // Foto del estado editable a mano, para poder deshacer cualquier cambio manual
  // Los manejadores de cada fila viajan por esta referencia. Su identidad NUNCA cambia,
  // así que React.memo puede saltarse las filas que no han cambiado; y su contenido se
  // refresca en cada render, así que las funciones siempre son las de ahora.
  const accionesFilaRef = React.useRef({});
  accionesFilaRef.current = {
    editarCantidad: (categoria, labelOriginal, valor) => handleEditarCantidad(categoria, labelOriginal, valor),
    editarUnidad: (categoria, labelOriginal, valor) => handleEditarUnidad(categoria, labelOriginal, valor),
    ocultar: (categoria, labelOriginal) => handleOcultarItem(categoria, labelOriginal),
    quitarManual: (idx) => handleRemoveItemManual(idx),
    empezarEdicion: (keyId, label, esAlquiler) => {
      setEditandoNombre(keyId); setNombreTemporal(label); setAlquilerTemporal(esAlquiler);
    },
    confirmarEdicion: (categoria, labelOriginal, manualIdx, label, esAlquilerNuevo) =>
      handleConfirmarEdicionItem(categoria, labelOriginal, manualIdx, label, nombreTemporal, esAlquilerNuevo),
    setNombreTemporal,
    setAlquilerTemporal,
  };

  const snapshotHistorial = () => ({ overridesManuales, itemsManuales, itemsOcultos, nombresManuales, unidadesManuales, categoriasRenombradas, ordenCategorias, itemsAlquilerManual });
  const pushHistorial = () => setHistorial(prev => [...prev.slice(-19), snapshotHistorial()]);

  // La unidad de una fila, escrita a mano. Vacía = vuelve a la de la app (la del
  // generador, las cajas/bateas automáticas o la de por defecto). Se confirma al salir
  // del campo, así que cada cambio es un paso de "Deshacer".
  const handleEditarUnidad = (categoria, labelOriginal, valor) => {
    const key = `${categoria}::${labelOriginal}`;
    const limpio = String(valor ?? "").trim();
    if ((unidadesManuales[key] ?? "") === limpio) return;
    ultimaClaveEditadaRef.current = null;
    pushHistorial();
    setUnidadesManuales(prev => {
      const next = { ...prev };
      if (limpio === "") delete next[key];
      else next[key] = limpio;
      return next;
    });
  };

  const handleEditarCantidad = (categoria, labelOriginal, valor) => {
    const key = `${categoria}::${labelOriginal}`;
    // Snapshot al empezar a editar este item (no por cada tecla): así "Deshacer"
    // recupera la cantidad que había antes de tocar el item, de una vez
    if (ultimaClaveEditadaRef.current !== key) {
      ultimaClaveEditadaRef.current = key;
      pushHistorial();
    }
    setOverridesManuales(prev => {
      const next = { ...prev };
      if (valor.trim() === "") delete next[key];
      else next[key] = valor;
      return next;
    });
    // Al tocar una cantidad a mano, deja de darse por revisada en "Recalcular cantidades"
    // hasta que el usuario decida explícitamente "Mantener" o "Usar" en el modal:
    setValoresCalculados(prev => {
      if (prev[key] === undefined) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    // Si la cantidad cambia, lo ya marcado en "Modo carga" deja de ser fiable: lo que
    // preparaste eran 20 y ahora pone 30. ANTES esto DESMARCABA el item, y eso borraba
    // trabajo hecho — alguien había ido al almacén, lo había contado y lo había
    // marcado, y con cambiar una cifra desde otro sitio se perdía. La marca se queda y
    // el item se señala para revisar: se ve de un vistazo cuál hay que volver a contar
    // sin haber perdido nada por el camino.
    // Las roturas no se tocan: son un hecho ya ocurrido, no dependen de la cantidad.
    setMarcasRevisar(prev => {
      if (!preparados[key] && !checkeados[key] && vueltos[key] === undefined) return prev;
      return { ...prev, [key]: true };
    });
  };
  // Tocar la casilla es haberlo revisado: se le quita el aviso de "la cantidad cambió"
  //
  // Con useCallback y sin depender de nada que cambie con cada marca (todo lo de dentro
  // es setState funcional, sin leer estado de fuera): es lo que hace falta para que las
  // filas de Modo carga (memoizadas, ver ModalModoCarga.jsx) puedan saltarse un
  // re-render cuando NO son ellas las que han cambiado. Con una función nueva en cada
  // pulsación —lo normal sin useCallback— React.memo no sirve de nada: todas las filas
  // reciben una prop "distinta" aunque el contenido sea el mismo. Medido con Playwright
  // en Modo carga con 111 items: marcar una casilla tardaba 50-140ms en repintar
  // (CPU ×4) porque la lista ENTERA se reconciliaba en cada marca.
  const revisado = useCallback((key) => setMarcasRevisar(prev => {
    if (!prev[key]) return prev;
    const next = { ...prev };
    delete next[key];
    return next;
  }), []);
  // Marcarlo como preparado es que ya está TODO: si estaba a medias, deja de estarlo
  const handleTogglePreparado = useCallback((key) => {
    revisado(key);
    setPreparados(prev => {
      const marcando = !prev[key];
      if (marcando) setPendientes(p => { if (!p[key]) return p; const n = { ...p }; delete n[key]; return n; });
      return { ...prev, [key]: marcando };
    });
  }, [revisado]);
  // Apuntar (o quitar) lo que falta de un item. Si falta algo, no está preparado del
  // todo: se le quita la marca de preparado, que se vuelve a poner cuando llegue.
  // Sin número (o 0) no hay nada pendiente y se borra.
  const handlePendiente = useCallback((key, datos) => {
    // Tal como se escribe ("2,5"), que es como se lee; la coma solo se cambia para contar
    const faltan = datos ? String(datos.faltan ?? "").trim() : "";
    const hay = Number(faltan.replace(",", ".")) > 0;
    setPendientes(prev => {
      const next = { ...prev };
      if (!hay) delete next[key];
      else next[key] = datos.nota && datos.nota.trim() ? { faltan, nota: datos.nota.trim() } : { faltan };
      return next;
    });
    if (hay) setPreparados(p => (p[key] ? { ...p, [key]: false } : p));
  }, []);
  // Si algo sale en el camión es porque estaba preparado: marcarlo en Salida lo da
  // por preparado también. Antes las dos listas podían contradecirse —"cargado" pero
  // "sin preparar"— y quien miraba la de preparación volvía a buscar por el almacén
  // algo que ya iba dentro del camión.
  // Al revés NO: desmarcar la salida (se baja algo del camión) no deshace el trabajo
  // de haberlo preparado, que sigue hecho.
  //
  // "marcando" se calcula DENTRO del updater de setCheckeados, no leyendo `checkeados`
  // de fuera: así la función no depende de checkeados y useCallback la deja estable de
  // verdad (ver la nota en `revisado`, arriba, de por qué importa para Modo carga).
  const handleToggleCheckCarga = useCallback((key) => {
    revisado(key);
    setCheckeados(prev => {
      const marcando = !prev[key];
      if (marcando) setPreparados(p => (p[key] ? p : { ...p, [key]: true }));
      return { ...prev, [key]: marcando };
    });
  }, [revisado]);
  const handleToggleNotaCarga = useCallback((texto) => setNotasCheck(prev => ({ ...prev, [texto]: !prev[texto] })), []);
  // Cronómetro de carga/descarga: arrancar acumula desde ahora, pausar suma el tramo
  // corrido al acumulado, reiniciar lo pone a cero. Se guarda/sincroniza con el evento.
  const handleCronoStart = (fase) => setCronos(prev => {
    const c = prev[fase] || { ms: 0, running: false, since: null };
    if (c.running) return prev;
    return { ...prev, [fase]: { ms: c.ms || 0, running: true, since: Date.now() } };
  });
  const handleCronoPause = (fase) => setCronos(prev => {
    const c = prev[fase];
    if (!c || !c.running) return prev;
    const add = c.since ? Date.now() - c.since : 0;
    return { ...prev, [fase]: { ms: (c.ms || 0) + add, running: false, since: null } };
  });
  const handleCronoReset = (fase) => setCronos(prev => ({ ...prev, [fase]: { ms: 0, running: false, since: null } }));
  // A diferencia de roturas, "0" en vuelve es un dato real (confirmado: no ha vuelto
  // nada), distinto de "todavía no se ha revisado" (sin entrada) — solo se borra la
  // clave si se deja el campo vacío del todo.
  const handleVuelveCarga = useCallback((key, valor) => setVueltos(prev => {
    const next = { ...prev };
    if (valor === "") delete next[key];
    else next[key] = valor;
    return next;
  }), []);
  const handleRoturasCarga = useCallback((key, valor) => setRoturas(prev => {
    const next = { ...prev };
    if (!valor || valor === "0") delete next[key];
    else next[key] = valor;
    return next;
  }), []);

  // Quita de la lista un item calculado (los manuales se borran de itemsManuales)
  // Items quitados con la ✕, agrupados por categoría. Antes solo se podían recuperar con
  // "Deshacer", que vive en memoria: al recargar, ese item se había ido para siempre en
  // ese evento. Con esto cada categoría enseña cuántos tiene quitados y deja recuperarlos.
  const ocultosPorCategoria = useMemo(() => {
    const m = {};
    Object.keys(itemsOcultos).forEach(k => {
      if (!itemsOcultos[k]) return;
      const cat = k.split("::")[0];
      (m[cat] ||= []).push(k.slice(cat.length + 2));
    });
    return m;
  }, [itemsOcultos]);
  const handleRecuperarOcultos = (categoria) => {
    pushHistorial();
    setItemsOcultos(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => { if (k.startsWith(`${categoria}::`)) delete next[k]; });
      return next;
    });
  };

  const handleOcultarItem = (categoria, labelOriginal) => {
    ultimaClaveEditadaRef.current = null;
    pushHistorial();
    setItemsOcultos(prev => ({ ...prev, [`${categoria}::${labelOriginal}`]: true }));
  };

  // Corrige el nombre de un item en el sitio. En los calculados se guarda como
  // "nombre corregido" sobre el label original (que sigue siendo la identidad del
  // item, así la cantidad se sigue recalculando sola); en los manuales se edita
  // el item directamente.
  // Confirma la edición de un item: nombre (si cambió) y el tag de alquiler proveedor,
  // ambos desde el mismo modo de edición (✎) — no hay un botón aparte por fila.
  const handleConfirmarEdicionItem = (categoria, labelOriginal, manualIdx, labelMostrado, nuevo, esAlquilerNuevo) => {
    setEditandoNombre(null);
    const nuevoLabel = nuevo.trim() || labelMostrado;
    const cambiaNombre = nuevoLabel !== labelMostrado;
    const key = `${categoria}::${labelOriginal}`;
    const cambiaAlquiler = esAlquilerNuevo !== !!itemsAlquilerManual[key];
    if (!cambiaNombre && !cambiaAlquiler) return;
    ultimaClaveEditadaRef.current = null;
    pushHistorial();
    let keyFinal = key;
    if (cambiaNombre) {
      if (manualIdx !== undefined) {
        setItemsManuales(prev => prev.map((it, i) => i === manualIdx ? { ...it, label: nuevoLabel } : it));
        // La cantidad editada a mano de un item manual va ligada a su nombre: se migra la clave
        const newKey = `${categoria}::${nuevoLabel}`;
        // Todo lo que va ligado al NOMBRE de un item hay que moverlo al nombre nuevo: la
        // cantidad editada a mano y lo marcado en Modo carga. Al renombrar se quedaba
        // huérfano —el item seguía en la lista pero sin su check—, así que lo preparado,
        // lo cargado, lo vuelto y las roturas desaparecían sin avisar.
        //
        // Una sola función para los seis: estaba escrita dos veces seguidas, la primera
        // a mano para overridesManuales y la segunda ya extraída para los demás. Dos
        // sitios donde acordarse del mismo arreglo.
        const migrar = (setter) => setter(prev => {
          if (prev[key] === undefined) return prev;
          const next = { ...prev };
          next[newKey] = next[key];
          delete next[key];
          return next;
        });
        [setOverridesManuales, setUnidadesManuales, setPreparados, setPendientes, setCheckeados, setVueltos, setRoturas, setMarcasRevisar].forEach(migrar);
        keyFinal = newKey;
      } else {
        setNombresManuales(prev => ({ ...prev, [key]: nuevoLabel }));
      }
    }
    if (cambiaAlquiler) {
      setItemsAlquilerManual(prev => {
        const next = { ...prev };
        if (esAlquilerNuevo) next[keyFinal] = true; else delete next[keyFinal];
        return next;
      });
    }
  };

  const handleDeshacer = () => {
    if (historial.length === 0) return;
    const ultimo = historial[historial.length - 1];
    setOverridesManuales(ultimo.overridesManuales);
    setItemsManuales(ultimo.itemsManuales);
    setItemsOcultos(ultimo.itemsOcultos);
    setNombresManuales(ultimo.nombresManuales);
    setUnidadesManuales(ultimo.unidadesManuales ?? {});
    setOrdenCategorias(ultimo.ordenCategorias ?? []);
    setCategoriasRenombradas(ultimo.categoriasRenombradas);
    setItemsAlquilerManual(ultimo.itemsAlquilerManual);
    setHistorial(prev => prev.slice(0, -1));
    ultimaClaveEditadaRef.current = null;
  };

  // Renombra una categoría (botón ✎ de la cabecera). El nuevo nombre pasa a ser la
  // identidad: se migran las claves de todos los ajustes manuales de esa categoría
  // y los items añadidos a mano se mueven con ella.
  // Mueve una categoría una posición arriba o abajo. El orden se guarda con el
  // evento, así que cada tipo de evento puede tener el suyo (el de la furgoneta).
  const handleMoverCategoria = (nombre, direccion) => {
    const actual = checklist.map(c => c.nombre);
    const i = actual.indexOf(nombre);
    const j = i + direccion;
    if (i < 0 || j < 0 || j >= actual.length) return;
    pushHistorial();
    const siguiente = [...actual];
    [siguiente[i], siguiente[j]] = [siguiente[j], siguiente[i]];
    setOrdenCategorias(siguiente);
  };
  const handleRenombrarCategoria = (nombreActual) => setDialogo({
    tipo: "prompt",
    titulo: "Renombrar categoría",
    valorInicial: nombreActual,
    textoConfirmar: "Renombrar",
    onConfirm: (nuevoNombre) => aplicarRenombreCategoria(nombreActual, nuevoNombre),
  });
  const aplicarRenombreCategoria = (nombreActual, nuevoNombre) => {
    if (!nuevoNombre || nuevoNombre === nombreActual) return;
    ultimaClaveEditadaRef.current = null;
    pushHistorial();
    // Si es una categoría base (o una base ya renombrada) el renombre se guarda
    // sobre el nombre ORIGINAL del generador, para sobrevivir a los recálculos
    const original = Object.keys(categoriasRenombradas).find(k => categoriasRenombradas[k] === nombreActual)
      ?? (baseChecklist.some(c => c.nombre === nombreActual) ? nombreActual : null);
    if (original) setCategoriasRenombradas(prev => ({ ...prev, [original]: nuevoNombre }));
    setItemsManuales(prev => prev.map(it => it.categoria === nombreActual ? { ...it, categoria: nuevoNombre } : it));
    const migraClaves = (obj) => {
      const next = {};
      Object.entries(obj).forEach(([k, v]) => {
        next[k.startsWith(`${nombreActual}::`) ? `${nuevoNombre}::${k.slice(nombreActual.length + 2)}` : k] = v;
      });
      return next;
    };
    setOverridesManuales(migraClaves);
    setItemsOcultos(migraClaves);
    setNombresManuales(migraClaves);
    setUnidadesManuales(migraClaves);
    setItemsAlquilerManual(migraClaves);
    // Lo que falta por llegar, lo preparado/cargado/vuelto y la foto de cálculo no se
    // pueden perder por renombrar la categoría.
    setPendientes(migraClaves);
    setPreparados(migraClaves);
    setCheckeados(migraClaves);
    setVueltos(migraClaves);
    setRoturas(migraClaves);
    setMarcasRevisar(migraClaves);
    setNotasCheck(migraClaves);
    setValoresCalculados(migraClaves);
  };

  const handleLabelItemManual = (value) => {
    setNuevoItemLabel(value);
    if (!categoriaTocada) setNuevoItemCategoria(sugerirCategoria(value, categoriasDisponibles) || CATEGORIA_MANUAL);
  };
  // Normaliza para comparar nombres ignorando mayúsculas, acentos y espacios de sobra
  const normalizarNombreItem = (s) => sinTildes(s).trim();
  const insertarItemManual = () => {
    const label = nuevoItemLabel.trim();
    const categoria = nuevoItemCategoria || sugerirCategoria(label, categoriasDisponibles) || CATEGORIA_MANUAL;
    setItemsManuales(prev => [...prev, { label, cantidad: nuevoItemCantidad.trim() || "1", categoria }]);
    if (nuevoItemAlquiler) setItemsAlquilerManual(prev => ({ ...prev, [`${categoria}::${label}`]: true }));
    setNuevoItemLabel(""); setNuevoItemCantidad(""); setNuevoItemCategoria(""); setCategoriaTocada(false); setNuevoItemAlquiler(false);
  };
  const handleAddItemManual = () => {
    const label = nuevoItemLabel.trim();
    if (!label) return;
    const objetivo = normalizarNombreItem(label);
    const yaExiste = checklist.some(cat => cat.items.some(([nombre]) => normalizarNombreItem(nombre) === objetivo));
    if (yaExiste) {
      setDialogo({
        tipo: "confirm",
        titulo: "Ese item ya existe",
        mensaje: `Ya hay un item llamado "${label}" en la checklist. ¿Quieres añadirlo igualmente como uno nuevo (quedará duplicado)?`,
        textoConfirmar: "Añadir igualmente",
        onConfirm: insertarItemManual,
      });
      return;
    }
    insertarItemManual();
  };
  const handleRemoveItemManual = (idx) => {
    ultimaClaveEditadaRef.current = null;
    pushHistorial();
    setItemsManuales(prev => prev.filter((_, i) => i !== idx));
  };

  const { filtro, setFiltro, buscando, visibles: filtered, sinResultados } = useBuscarMaterial(checklist);

  const totalConceptos = checklist.reduce((acc, c) => acc + c.items.length, 0);
  // Datos del resumen de cabecera: lo cargado hasta ahora y lo que queda por recoger
  // o comprar en ESTE evento (los avisos globales incluyen los de otros eventos).
  const itemsCargados = useMemo(() => Object.values(checkeados).filter(Boolean).length, [checkeados]);
  const itemsPreparados = useMemo(() => Object.values(preparados).filter(Boolean).length, [preparados]);
  // Lo que ha vuelto tras el evento — misma cuenta que las dos de arriba, para que el
  // asistente pueda contestar "cuánto llevo cargado" y "cuánto ha vuelto" con el MISMO
  // número que ya se ve en la ficha del Resumen, no uno recalculado aparte.
  const itemsVueltos = useMemo(() => Object.values(vueltos).filter(Boolean).length, [vueltos]);
  const pendientesEvento = useMemo(() =>
    (recogidas || []).filter(r => r.concepto && (!r.recogido || (r.fechaDevolucion && !r.devuelto))).length
    + (compras || []).filter(c => c.concepto && !c.comprado).length,
  [recogidas, compras]);
  const fmtMinutos = (m) => {
    if (!m || m <= 0) return "—";
    const h = Math.floor(m / 60), min = Math.round(m % 60);
    return h > 0 ? (min > 0 ? `${h} h ${min} min` : `${h} h`) : `${min} min`;
  };
  const toggleCategory = (catName) => setOpenCategories(prev => ({ ...prev, [catName]: prev[catName] !== false ? false : true }));

  // Añade en bloque los items confirmados en ModalAgregarItems (ya filtrados de duplicados)
  const handleAgregarItems = (nuevos) => {
    if (nuevos.length === 0) return;
    setItemsManuales(prev => [...prev, ...nuevos.map(n => ({ label: n.label, cantidad: n.qty, categoria: n.categoria }))]);
    setAgregadosTag(`✓ ${nuevos.length} item${nuevos.length === 1 ? "" : "s"} añadido${nuevos.length === 1 ? "" : "s"}`);
    setTimeout(() => setAgregadosTag(""), 3000);
  };

  // ─── COPIA DE SEGURIDAD DEL ARCHIVO COMPLETO ────────────────────────────────
  // Un fichero con TODOS los eventos guardados, que no depende de la nube ni de nada.
  // Si algún día falla la sincronización o se pierde el acceso, con esto se recupera
  // todo. Se puede volver a cargar en cualquier dispositivo desde el mismo sitio.
  const handleExportarCopia = () => {
    const copia = {
      formato: "gula-checklist-copia",
      version: 1,
      exportado: new Date().toISOString(),
      eventos: eventosGuardados,
      plantillas,
      precios: leerPrecios(),
    };
    const blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Gula_copia_${hoyISO()}_${Object.keys(eventosGuardados).length}eventos.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setGuardadoEventoMsg(`✓ Copia descargada con ${Object.keys(eventosGuardados).length} eventos`);
    setTimeout(() => setGuardadoEventoMsg(""), 4000);
  };
  // Al restaurar NO se borra nada: se suman los que falten y se preguntan los que ya
  // existen, para que cargar una copia vieja no pise trabajo más nuevo.
  const handleImportarCopia = (fichero) => {
    if (!fichero) return;
    if (fichero.size > 10 * 1024 * 1024) {
      setGuardadoEventoMsg("✕ El fichero es demasiado grande");
      setTimeout(() => setGuardadoEventoMsg(""), 4000);
      return;
    }
    const esClaveSegura = (k) => k !== "__proto__" && k !== "constructor" && k !== "prototype";
    const lector = new FileReader();
    lector.onerror = () => {
      setGuardadoEventoMsg("✕ No se ha podido leer el fichero");
      setTimeout(() => setGuardadoEventoMsg(""), 4000);
    };
    lector.onload = () => {
      let datos;
      try { datos = JSON.parse(String(lector.result)); }
      catch (e) { setGuardadoEventoMsg("✕ Ese fichero no es una copia válida"); setTimeout(() => setGuardadoEventoMsg(""), 4000); return; }
      if (!datos || datos.formato !== "gula-checklist-copia" || !datos.eventos || typeof datos.eventos !== "object") {
        setGuardadoEventoMsg("✕ Ese fichero no es una copia de Gula");
        setTimeout(() => setGuardadoEventoMsg(""), 4000);
        return;
      }
      const clavesValidas = Object.keys(datos.eventos).filter(esClaveSegura);
      const nuevos = clavesValidas.filter(n => eventosGuardados[n] === undefined);
      const repetidos = clavesValidas.filter(n => eventosGuardados[n] !== undefined);
      setDialogo({
        tipo: "confirm",
        titulo: "Restaurar copia de seguridad",
        mensaje: `La copia tiene ${clavesValidas.length} eventos: ${nuevos.length} que no están aquí y ${repetidos.length} que ya existen. Se añaden los que falten y NO se toca ninguno de los que ya tienes.`,
        textoConfirmar: `Añadir ${nuevos.length} eventos`,
        onConfirm: () => {
          const combinado = { ...eventosGuardados };
          nuevos.forEach(n => { combinado[n] = sanearEstado(datos.eventos[n]); });
          guardarEventos(combinado);
          if (datos.plantillas && typeof datos.plantillas === "object") guardarPlantillas({ ...datos.plantillas, ...plantillas });
          setGuardadoEventoMsg(`✓ Restaurados ${nuevos.length} eventos de la copia`);
          setTimeout(() => setGuardadoEventoMsg(""), 5000);
        },
      });
    };
    lector.readAsText(fichero);
  };

  const handleDescargar = () => {
    const html = generarHTMLWord(evento, pax, ninos, horasCoctel, horasCopas, barraCoctel, barraCopas, checklist, { nombreEvento, fechaEvento, horaInicio, ubicacion, notasEvento, logisticaEquipo, tarifaLogistica, plusFurgoneta, recogidas, compras, diasProduccion, preparados, checkeados, vueltos, roturas });
    const blob = new Blob([html], { type: "application/msword;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Checklist_${EVENTOS[evento]?.label?.replace(/ /g, "_")}_${pax}pax.doc`;
    a.click();
  };

  const getTextoChecklist = () => {
    const texto = checklist.map(cat => `\n▶ ${cat.nombre.toUpperCase()}\n` + cat.items.map(([l, q, , , , sufijo, unidadManual]) => `  • ${l}: ${fmtCantidadCompleta(l, q.u ? q.u : q, sufijo, unidadManual)}`).join("\n")).join("\n");
    const cabecera = [
      nombreEvento ? nombreEvento.toUpperCase() : `CHECKLIST ${EVENTOS[evento]?.label?.toUpperCase()}`,
      `${pax} pax`,
      fechaEvento ? new Date(fechaEvento + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : null,
      horaInicio ? `${horaInicio}h` : null,
      ubicacion || null,
      fmtLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta)
        ? `Logística: ${fmtLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta)}${totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta) > 0 ? ` — Total ${String(totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta)).replace(".", ",")}€` : ""}`
        : null,
      fmtRecogidas(recogidas) ? `Recogidas: ${fmtRecogidas(recogidas)}` : null,
      fmtCompras(compras) ? `Compras: ${fmtCompras(compras)}` : null,
    ].filter(Boolean).join(" · ");
    const notas = notasEvento ? `\n\n📝 NOTAS: ${notasEvento}` : "";
    // El enlace del sitio va al final y en su línea: quien recibe esto por WhatsApp lo
    // que quiere el día del montaje es tocar y que se abra el mapa, no copiar el nombre
    // de la finca y buscarlo a mano.
    const mapa = ubicacion.trim() ? `\n\n📍 Cómo llegar: ${enlaceMapa(ubicacion)}` : "";
    return `${cabecera}\n${texto}${notas}${mapa}`;
  };

  const handleCompartirWord = () => {
    handleDescargar();
    setMenuCompartir(false);
  };

  const handleCompartirPDF = () => {
    const html = generarHTMLWord(evento, pax, ninos, horasCoctel, horasCopas, barraCoctel, barraCopas, checklist, { nombreEvento, fechaEvento, horaInicio, ubicacion, notasEvento, logisticaEquipo, tarifaLogistica, plusFurgoneta, recogidas, compras, diasProduccion, preparados, checkeados, vueltos, roturas });
    const ventana = window.open("", "_blank");
    if (!ventana) {
      window.alert("El navegador ha bloqueado la ventana de impresión. Permite las ventanas emergentes para esta página y vuelve a intentarlo.");
      return;
    }
    ventana.document.write(html);
    ventana.document.close();
    ventana.onload = () => ventana.print();
    setMenuCompartir(false);
  };

  const handleCompartirWhatsapp = () => {
    const url = `https://wa.me/?text=${encodeURIComponent(getTextoChecklist())}`;
    window.open(url, "_blank");
    setMenuCompartir(false);
  };

  const handleCompartirTexto = () => {
    navigator.clipboard.writeText(getTextoChecklist()).then(() => {
      setCompartirMsg("¡Copiado! ✓");
      setTimeout(() => setCompartirMsg(""), 2500);
    }).catch(() => {
      setCompartirMsg("No se pudo copiar ✗");
      setTimeout(() => setCompartirMsg(""), 2500);
    });
    setMenuCompartir(false);
  };

  const metaHoja = { nombreEvento, fechaEvento, horaInicio, ubicacion, notasEvento, logisticaEquipo, tarifaLogistica, plusFurgoneta, recogidas, compras, diasProduccion, preparados, checkeados, vueltos, roturas };

  // Con el link de solo ver, la hoja NO es una ventana encima de la checklist: es todo
  // lo que hay. Detrás no queda nada que mirar ni que tocar, así que tampoco lleva ✕ —
  // cerrarla solo dejaría al metre delante de una lista que no es la que necesita.
  if (soloVista) {
    return (
      <ModalVistaPrevia
        checklist={checklist} evtKey={evento} pax={pax} ninos={ninos}
        meta={metaHoja} sinCerrar
      />
    );
  }

  return (
    <>
      {modalPrevia  && <ModalVistaPrevia checklist={checklist} evtKey={evento} pax={pax} ninos={ninos} meta={metaHoja} onClose={() => setModalPrevia(false)} />}
      {/* Las pantallas perezosas tardan un instante la primera vez. El respaldo dice qué
          está pasando en vez de dejar la pantalla en blanco (ver CargandoPanel.jsx). */}
      {modalCalendario && (
        <React.Suspense fallback={<CargandoPanel texto="Abriendo el calendario…" />}>
          <CalendarioEnChecklist
            onCerrar={() => setModalCalendario(false)}
            onAbrirEvento={(nombre) => { setModalCalendario(false); handleCargarEvento(nombre); }}
            onCrearChecklists={crearChecklistsDeApuntes}
          />
        </React.Suspense>
      )}
      {modoCarga && (
        <React.Suspense fallback={<CargandoPanel texto="Abriendo Modo carga…" />}>
        <ModalModoCarga
          tipoEvento={evento}
          onGuardarPrecios={handleGuardarPrecios}
          preciosAlDia={preciosAlDia}
          factoresBebida={factoresBebida}
          calibracionBebida={bebidaMedida}
          onCambiarBebida={handleCambiarBebida}

          factoresHielo={factoresHielo}
          calibracionHielo={hieloMedido}
          onCambiarHielo={handleCambiarHielo}
          factoresComida={factoresComida}
          calibracionComida={comidaMedida}
          onCambiarComida={handleCambiarComida}
          ratiosPersonal={ratiosPersonal}
          calibracionPersonal={personalMedido}
          onCambiarRatios={guardarRatiosAsistente}
          checklist={checklist}
          preparados={preparados}
          pendientes={pendientes}
          onPendiente={handlePendiente}
          marcasRevisar={marcasRevisar}
          checkeados={checkeados}
          vueltos={vueltos}
          roturas={roturas}
          onTogglePreparado={handleTogglePreparado}
          onToggleSale={handleToggleCheckCarga}
          onVuelve={handleVuelveCarga}
          onRoturas={handleRoturasCarga}
          notasCheck={notasCheck}
          onToggleNota={handleToggleNotaCarga}
          cronos={cronos}
          onCronoStart={handleCronoStart}
          onCronoPause={handleCronoPause}
          onCronoReset={handleCronoReset}
          meta={{
            nombreEvento,
            totalPax: pax + ninos,
            notasEvento,
            numLogistica: logisticaParaTiempos,
            calibracion,
            logisticaReal: logisticaEquipo.filter(p => (p.nombre && p.nombre.trim()) || p.inicio || p.fin).length,
            horasJornada: horasJornadaEquipo,
            // Para la escaleta: la hora de inicio manda y las horas de barra sitúan el
            // resto del día. Las de barra van ya "efectivas" (0 si la barra no está
            // marcada), igual que en el cálculo de la checklist.
            horaInicio,
            horasCoctel: barraCoctel ? horasCoctel : 0,
            horasCopas: barraCopas ? horasCopas : 0,
            logisticaEquipo,
          }}
          onClose={() => setModoCarga(false)}
          // Con el link de logística, Modo carga es la app entera: no hay ✕ ni fondo
          // que tocar para salir. Cerrarlo dejaría a quien está cargando el camión
          // delante de una checklist que no puede tocar y sin forma clara de volver.
          sinCerrar={soloCarga}
        />
        </React.Suspense>
      )}
      {modalFormulario && (
        <React.Suspense fallback={<CargandoPanel texto="Abriendo la bandeja…" />}>
        <ModalFormularioOficina
          codigo={codigoFormulario}
          enlace={enlaceFormulario}
          envios={envios}
          cargando={cargandoEnvios}
          copiado={enlaceCopiado}
          onCrear={handleCrearCodigoFormulario}
          onCambiar={handleCambiarCodigoFormulario}
          onCopiar={handleCopiarEnlaceFormulario}
          onCompartir={handleCompartirEnlaceFormulario}
          avisos={avisosWhatsapp}
          onCambiarAvisos={handleGuardarAvisos}
          onAplicar={handleAplicarEnvio}
          onDescartar={handleDescartarEnvio}
          onBorrar={handleBorrarEnvio}
          onClose={() => setModalFormulario(false)}
        />
        </React.Suspense>
      )}
      {modalAgregar && (
        <React.Suspense fallback={<CargandoPanel texto="Abriendo…" />}>
          <ModalAgregarItems checklist={checklist} categoriasDisponibles={categoriasDisponibles} onClose={() => setModalAgregar(false)} onConfirm={handleAgregarItems} />
        </React.Suspense>
      )}
      {dialogo && <Dialogo config={dialogo} onCerrar={() => setDialogo(null)} />}
      {modalRecalcular && <ModalRecalcular cambios={modalRecalcular} onClose={() => setModalRecalcular(null)} onAplicar={handleAplicarRecalculo} />}

      <div className="app-wrapper app-wrapper-checklist">
        <div className={`guardado-indicador ${guardadoFlash ? "is-visible" : ""}`} aria-live="polite"><Check size={14} /> Guardado</div>
        {errorNube && (
          <div className="error-nube" role="alert">
            <AlertTriangle size={15} />
            <span>{errorNube}</span>
            <button onClick={() => setErrorNube(null)} aria-label="Ocultar aviso" title="Ocultar"><X size={14} /></button>
          </div>
        )}
        {/* BARRA FINA (solo móvil, al bajar de la cabecera) */}
        <div className={`barra-fija ${barraFija ? "is-visible" : ""}`}>
          <span className="barra-fija-nombre" title={nombreEvento || EVENTOS[evento]?.label}>
            {nombreEvento || EVENTOS[evento]?.label}
          </span>
          <BuscarMaterial className="barra-fija-buscar" placeholder="Buscar..." filtro={filtro} setFiltro={setFiltro} />
          {/* Con el link de solo ver no hay entrada a Modo carga: marcar es de logística */}
          {!soloVista && (
            <button className="barra-fija-carga" onClick={() => setModoCarga(true)} title="Modo carga">
              <Package size={15} /><span className="barra-fija-carga-texto">Carga</span>
            </button>
          )}
        </div>

        {/* HEADER */}
        <header className="app-header con-tipo animate-entrance" data-tipo={evento}>
          <div className="header-title-group">
            <div className="header-icon">{React.createElement(EVENTO_ICON[evento] || Heart, { size: 24, strokeWidth: 2.2 })}</div>
            <div className="header-info">
              <h1>{nombreEvento || EVENTOS[evento]?.label || "Generador Checklist"}</h1>
              {/* El subtítulo va en trozos con clase propia porque en móvil se limita a
                  dos líneas: lo que sobraba se perdía por el final, y lo que se perdía
                  era justo el día, la hora y el sitio. El cóctel y el nº de conceptos se
                  esconden ahí (el recuento está abajo en su contador y el cóctel en la
                  configuración) para que quepa lo que hace falta saber de un vistazo. */}
              <p>
                <span className="hdr-quien">
                  {nombreEvento ? `${EVENTOS[evento]?.label} · ` : ""}{diasPaxValidos.length > 0 ? `${diasPaxValidos.join("+")} pax · ${diasPaxValidos.length} días` : `${pax} pax`}
                </span>
                <span className="hdr-detalle">
                  {evento !== "produccion" ? ` · cóctel ${barraCoctel ? horasCoctel : 0}h` : ""} · {totalConceptos} conceptos
                </span>
                <span className="hdr-cuando">
                  {fechaEvento ? ` · ${new Date(fechaEvento + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}` : ""}
                  {horaInicio ? ` · ${horaInicio}h` : ""}
                  {ubicacion ? ` · ${ubicacion}` : ""}
                </span>
              </p>
            </div>
            {/* El logo de Gula. Va aquí, al final del grupo del título y pegado al
                interruptor de tema, porque es el único sitio de la cabecera que no le
                quita espacio a nada: el nombre del evento y su subtítulo se quedan
                donde estaban y los botones de acción no se mueven. Es el dibujo del
                logo haciendo de máscara sobre un degradado, igual que en el formulario:
                el archivo es negro sobre transparente y en tema oscuro no se vería.
                En móvil se esconde — ahí la cabecera va justa y el subtítulo ya se
                recorta a dos líneas, así que sería quitarle sitio a lo que importa. */}
            <span
              className="app-logo"
              role="img"
              aria-label="Gula"
              style={{ WebkitMaskImage: `url(${logoGula})`, maskImage: `url(${logoGula})` }}
            />
            {/* El interruptor de tema va con el título, no en la rejilla de acciones:
                siendo un icono suelto dejaba una celda huérfana y descuadraba la fila
                de botones en el móvil. Lleva texto para que se encuentre. */}
            {(() => {
              const siguiente = { auto: "claro", claro: "oscuro", oscuro: "auto" }[preferenciaTema];
              const etiqueta = {
                auto: `Automático (ahora ${tema})`,
                claro: "Siempre claro",
                oscuro: "Siempre oscuro",
              }[preferenciaTema];
              const rotulo = { auto: "Auto", claro: "Claro", oscuro: "Oscuro" }[preferenciaTema];
              const Icono = preferenciaTema === "auto" ? Clock : (preferenciaTema === "oscuro" ? Moon : Sun);
              return (
                <button
                  className={`btn btn-tema ${preferenciaTema === "auto" ? "es-auto" : ""}`}
                  onClick={() => setPreferenciaTema(siguiente)}
                  title={`${etiqueta} · el automático pone oscuro de ${HORA_OSCURO}:00 a ${HORA_CLARO}:00. Pulsa para pasar a "${{ auto: "automático", claro: "siempre claro", oscuro: "siempre oscuro" }[siguiente]}"`}
                  aria-label={etiqueta}
                ><Icono size={15} /> <span className="btn-tema-texto">{rotulo}</span></button>
              );
            })()}
          </div>
          <div className="header-actions">
            {!soloMarcar && (
              <button className="btn btn-ghost" onClick={handleNuevoEvento} title="Borra la configuración guardada y empieza de cero">Nuevo evento</button>
            )}
            {/* Solo con sesión del equipo: sin ella no hay token que darle al proxy. */}
            {onCerrarSesion && (
              <BotonAsistente
                onOlvidar={handleOlvidar}
                titulo="Preguntar al asistente sobre tus eventos"
                contexto={contextoDelAsistente({
                  eventosGuardados,
                  apuntes: apuntesCalendario,
                  eventoActual: eventoAbierto({
                    nombreEvento, evento, pax, ninos, fechaEvento, horaInicio, ubicacion,
                    notasEvento, barraCoctel, horasCoctel, barraCopas, horasCopas, logisticaEquipo,
                  }),
                  memoria,
                  objetivos,
                  tareas,
                  // La estrategia de captación, si la hay: para proponer marketing sin
                  // contradecir lo acordado (ver asistente/estrategia.js).
                  estrategia,
                  // Mismos números que la ficha del Resumen (totalConceptos/itemsCargados/
                  // itemsPreparados/itemsVueltos): así el asistente puede contestar "cuánto
                  // llevo cargado" con lo que hay de verdad en pantalla, no un recuento
                  // aparte que podría no coincidir si hay categorías o items renombrados a
                  // mano (eso vive en este navegador, no en el evento guardado).
                  progresoCarga: { total: totalConceptos, preparados: itemsPreparados, cargados: itemsCargados, vueltos: itemsVueltos },
                  onMarcarTarea: (id, hecho) => guardarTareas(marcarTarea(tareasRef.current, id, hecho)),
                  onQuitarTarea: (id) => guardarTareas(quitarTarea(tareasRef.current, id)),
                  // Los apuntes del calendario se EDITAN desde el calendario, que es
                  // quien sabe guardarlos; aquí se pueden convertir en checklists, que
                  // es lo que sabe hacer esta app.
                  conectores: {
                    checklists: { puedeCrear: true },
                    // También desde aquí: el asistente es el mismo en las dos pantallas y
                    // no puede contestar cosas distintas según por dónde se abra.
                    calendario: { puedeEscribir: true },
                  },
                  onEscribir: encadenar(
                    aplicarEnTareas({ tareas: tareasRef.current, guardar: guardarTareas }),
                    aplicarEnChecklists({ apuntes: apuntesCalendario, promover: promoverApuntes }),
                    aplicarEnCalendario({ apuntes: apuntesCalendario, guardar: guardarApunte, borrar: borrarApunte }),
                    aplicarEnRatios({ guardar: guardarRatiosAsistente }),
                    aplicarEnBebida({ guardar: handleCambiarBebida }),
                    aplicarEnCristaleria({ guardar: handleCambiarCristaleria }),

                    // Un factor medido se aplica por la MISMA puerta que el botón del
                    // panel: mismo ponFactores, misma subida a la nube, mismo saneado.
                    aplicarEnAjustes({
                      aplicarBebida: (tipo, clave, factor) => {
                        handleCambiarBebida(conFactor(factoresBebida, tipo, clave, factor));
                        return { aplicado: `factor ${factor} para ${clave} en ${tipo}` };
                      },
                      aplicarHielo: (tipo, factor) => {
                        handleCambiarHielo(conFactorHielo(factoresHielo, tipo, factor));
                        return { aplicado: `factor ${factor} para el hielo en ${tipo}` };
                      },
                      aplicarComida: (tipo, clave, factor) => {
                        handleCambiarComida(conFactorComida(factoresComida, tipo, clave, factor));
                        return { aplicado: `factor ${factor} para ${clave} en ${tipo}` };
                      },
                      aplicarEstrategia: (datos) => handleCambiarEstrategia(datos),
                    }),
                  ),
                  onPonerObjetivo: (texto, porQue) => guardarObjetivos(ponerObjetivo(objetivosRef.current, texto, { porQue }).objetivos),
                  onCambiarEstadoObjetivo: (id, estado) => guardarObjetivos(cambiarEstado(objetivosRef.current, id, estado)),
                  onQuitarObjetivo: (id) => guardarObjetivos(quitarObjetivo(objetivosRef.current, id)),
                  onRecordar: handleRecordar,
                  onOlvidar: handleOlvidar,
                  onUsoMemoria: handleUsoMemoria,
                  // Lo primero: si esta carga es la actualización que se pidió, se
                  // confirma UNA vez (actualizacionAplicada ya viene calculado al
                  // montar). Si no, y hay una versión nueva esperando, se avisa de
                  // ella — nunca las dos cosas a la vez, la una es consecuencia de
                  // la otra.
                  avisoActualizacion: actualizacionAplicada
                    ? { cambios: actualizacionAplicada, aplicada: true }
                    : (versionNueva && cambiosNuevaVersion.length ? { cambios: cambiosNuevaVersion, aplicada: false } : null),
                  // Lo que los datos ya saben y no se ha hecho. Solo la checklist lo
                  // calcula (es quien tiene precios y medidas); el calendario no pasa
                  // nada y ver_auditoria le dice la verdad en vez de inventar.
                  oportunidades,
                })}
              />
            )}
            {onCerrarSesion && (
              <button className="btn btn-ghost" onClick={onCerrarSesion} title="Cerrar la sesión del equipo">Cerrar sesión</button>
            )}
            {/* "Vista previa" ya no vive aquí: es la hoja tal como sale en el Word y en
                el PDF, así que su sitio es dentro de Compartir, un segundo antes de
                exportar. Además libera un botón de una cabecera que ocupaba casi un
                tercio de la pantalla del móvil. */}
            {!soloVista && (
              <button className="btn btn-outline" onClick={() => setModoCarga(true)}><Package size={15} /> Modo carga</button>
            )}
            {/* El calendario del equipo. Solo con sesión: los apuntes viven ya en su
                propia colección, pero el CÓDIGO para llegar a ellos sigue en indice/,
                que las reglas abren únicamente al equipo. A quien entra por un link de
                evento se le ofrecería una pantalla que no puede cargar. */}
            {haySesionEquipo && !soloMarcar && (
              <button className="btn btn-outline" onClick={() => setModalCalendario(true)} title="El calendario del equipo: eventos, vacaciones y recogidas">
                <CalendarDays size={15} /> Calendario
              </button>
            )}
            <div className="compartir-menu-wrap">
              <button className="btn btn-green" onClick={() => setMenuCompartir(v => !v)}>{compartirMsg || "Compartir"}</button>
              {menuCompartir && (
                <>
                  <div className="compartir-menu-backdrop" onClick={() => setMenuCompartir(false)} />
                  <div className="compartir-menu">
                    <button onClick={() => { setMenuCompartir(false); setModalPrevia(true); }}><Eye size={15} /> Ver la hoja</button>
                    <div className="compartir-menu-sep" />
                    {/* El de logística: entra directo a marcar lo que sube al camión */}
                    <button onClick={() => handleGenerarLink("carga")} title="Abre directo en Modo carga (Salida): para quien carga el camión"><Package size={15} /> Link de Modo carga</button>
                    {/* El del metre: mira la lista y ya. Las marcas de carga son de
                        logística, y una casilla tocada por error deja a alguien
                        creyendo que algo va en el camión cuando no va. */}
                    <button onClick={() => handleGenerarLink("vista")} title="Solo para consultar la checklist: no deja marcar nada"><Eye size={15} /> Link de solo ver</button>
                    <button onClick={() => handleGenerarLink("edicion")} title="Quien lo abra puede cambiarlo todo"><Link2 size={15} /> Link con edición</button>
                    <button onClick={handleCompartirWord}><FileText size={15} /> Word</button>
                    <button onClick={handleCompartirPDF}><Printer size={15} /> PDF</button>
                    <button onClick={handleCompartirWhatsapp}><MessageCircle size={15} /> WhatsApp (texto)</button>
                    <button onClick={handleCompartirTexto}><ClipboardCopy size={15} /> Copiar texto</button>
                    {/* El canal con la oficina: el enlace que se les pasa y lo que
                        mandan por él. Vive aquí y no en la cabecera, que en el móvil
                        ya iba justa de sitio. */}
                    {nubeActiva() && (
                      <>
                        <div className="compartir-menu-sep" />
                        <button onClick={() => { setMenuCompartir(false); setModalFormulario(true); refrescarEnvios(); }}>
                          <ClipboardCheck size={15} /> Formulario del evento
                          {enviosPendientes.length > 0 && <span className="menu-badge">{enviosPendientes.length}</span>}
                        </button>
                        {/* Sin pasar por el modal: abrir el formulario con su código ya puesto
                            o copiar el enlace para mandarlo, que es lo que se hace a diario. */}
                        {enlaceFormulario && (
                          <>
                            <button onClick={() => { setMenuCompartir(false); window.open(enlaceFormulario, "_blank", "noopener"); }}>
                              <ExternalLink size={15} /> Abrir el formulario
                            </button>
                            <button onClick={() => { setMenuCompartir(false); handleCopiarEnlaceFormulario(); }}>
                              <Link2 size={15} /> Copiar enlace del formulario
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        {/* RESUMEN DEL EVENTO: los datos que antes había que buscar en Vista previa
            o abriendo Modo carga. Se reparte en fichas que envuelven solas, así que
            en móvil caen en dos columnas y en escritorio van en una fila. */}
        <div className="resumen-evento animate-entrance" style={{ animationDelay: "0.04s" }}>
          <div className="resumen-ficha">
            <span className="resumen-ficha-label"><Users size={13} /> Pax total</span>
            <span className="resumen-ficha-valor">{pax + ninos}{ninos > 0 ? <em>{pax} + {ninos} niños</em> : null}</span>
          </div>
          <div className="resumen-ficha">
            <span className="resumen-ficha-label"><Boxes size={13} /> Conceptos</span>
            {/* Mientras no haya nada en el camión, lo que interesa ver es cómo va la
                preparación; en cuanto se empieza a cargar, manda lo cargado. Nunca se
                enseñan las dos: en el móvil la fila no da para tres cifras. */}
            <span className="resumen-ficha-valor">{totalConceptos}{itemsCargados > 0
              ? <em>{itemsCargados} cargados</em>
              : itemsPreparados > 0 ? <em>{itemsPreparados} preparados</em> : null}</span>
          </div>
          <div className="resumen-ficha">
            <span className="resumen-ficha-label"><Clock size={13} /> Tiempo<span className="resumen-ficha-label-mas"> estimado</span></span>
            <span className="resumen-ficha-valor">{fmtMinutos(tiemposCargaForm.totalMin)}<em>{logisticaParaTiempos} logística</em></span>
          </div>
          {totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta) > 0 && (
            <div className="resumen-ficha">
              <span className="resumen-ficha-label"><Truck size={13} /> Coste logística</span>
              <span className="resumen-ficha-valor">{String(totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta)).replace(".", ",")}€</span>
            </div>
          )}
          {pendientesEvento > 0 && (
            <div className="resumen-ficha is-aviso">
              <span className="resumen-ficha-label"><Bell size={13} /> Pendientes</span>
              <span className="resumen-ficha-valor">{pendientesEvento}<em>recogidas y compras</em></span>
            </div>
          )}
        </div>

        {linkAbierto && fechaEvento && fechaEvento < hoyISO() && (
          <div className="archivado-banner">📦 Este evento ya pasó — checklist archivada, solo para consulta.</div>
        )}

        {versionNueva && (
          <div className="version-nueva-banner">
            <div className="cambios-remotos-detalle">
              <strong>⬆️ Hay una versión nueva de la app</strong>
              <span>Tus datos no se tocan: se recarga la página y ya está.</span>
              {cambiosNuevaVersion.length > 0 && (
                <ul className="version-nueva-cambios">
                  {cambiosNuevaVersion.map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              )}
            </div>
            <button className="btn btn-green version-nueva-btn" disabled={actualizando}
              onClick={() => {
                setActualizando(true);
                // Deja dicho a qué build se está actualizando ANTES de recargar: es lo
                // único que hace posible que, tras el reload, el asistente sepa que la
                // actualización llegó y lo confirme (ver actualizacion.js).
                if (idNuevaVersion) marcarActualizando(idNuevaVersion, cambiosNuevaVersion);
                // Medio segundo de margen antes de recargar de verdad: no es solo
                // pintar el cambio (para eso bastaría un requestAnimationFrame), es
                // que se VEA — un parpadeo de un par de fotogramas es tan imperceptible
                // como no poner nada, que es justo lo que se quería arreglar.
                setTimeout(() => window.location.reload(), 500);
              }}>
              <RefreshCw size={14} className={actualizando ? "icono-gira" : ""} aria-hidden="true" />
              {actualizando ? "Actualizando…" : "Actualizar"}
            </button>
          </div>
        )}

        {hayCambiosRemotos && (
          <div className="cambios-remotos-banner">
            <div className="cambios-remotos-detalle">
              <strong>🔄 Actualizado desde otro dispositivo:</strong>
              <span>
                {hayCambiosRemotos.slice(0, 4).join(" · ")}
                {hayCambiosRemotos.length > 4 ? ` · y ${hayCambiosRemotos.length - 4} cambios más` : ""}
              </span>
            </div>
            <button className="cambios-remotos-cerrar" onClick={() => setHayCambiosRemotos(null)} aria-label="Cerrar aviso"><X size={14} /></button>
          </div>
        )}

        {/* Esta checklist la creó el calendario y todavía le falta lo suyo. Va arriba
            del todo y no como un aviso flotante: no es una notificación que pasa, es el
            estado en el que está lo que tienes delante. Una checklist recién nacida se
            ve igual que una terminada, y el pax que se lee puede ser el de fábrica. */}
        {sinConfigurar && !soloMarcar && (
          <div className="aviso-sin-configurar">
            <AlertTriangle size={16} aria-hidden="true" />
            <div className="aviso-sin-configurar-texto">
              <strong>Falta configurar este evento</strong>
              <span>
                Lo ha creado el calendario con lo que sabía: tipo, día
                {ubicacion ? ", sitio" : ""} y pax. Falta lo demás —barra, menú,
                equipamiento—, que llega con el formulario de la oficina o lo pones tú.
                Repasa el pax antes de cargar nada.
              </span>
            </div>
            <button className="btn btn-outline" onClick={() => setSinConfigurar(false)}>
              Ya está configurado
            </button>
          </div>
        )}

        {/* Lo que se ha adelantado solo al abrir. Se dice, y se ofrece ir a verlo:
            son eventos que han aparecido en tu archivo sin que los pidieras. */}
        {checklistsCreadas.length > 0 && (
          <div className="cambios-remotos-banner es-creadas">
            <div className="cambios-remotos-detalle">
              <strong>📅 Del calendario:</strong>
              <span>
                {checklistsCreadas.length === 1
                  ? `He creado la checklist de "${checklistsCreadas[0]}", que ya está cerca.`
                  : `He creado ${checklistsCreadas.length} checklists de eventos que ya están cerca: ${checklistsCreadas.slice(0, 3).join(", ")}${checklistsCreadas.length > 3 ? ` y ${checklistsCreadas.length - 3} más` : ""}.`}
              </span>
            </div>
            <button className="btn btn-outline" onClick={() => { setChecklistsCreadas([]); setModalCalendario(true); }}>Ver el calendario</button>
            <button className="cambios-remotos-cerrar" onClick={() => setChecklistsCreadas([])} aria-label="Cerrar aviso"><X size={14} /></button>
          </div>
        )}

        {/* Con la app abierta, lo que llega del formulario se dice al momento. Un
            cambio no sube el contador de pendientes, así que sin esto pasaría
            desapercibido justo cuando más importa (han cambiado los pax de mañana). */}
        {avisoEnvios && (
          <div className="cambios-remotos-banner">
            <div className="cambios-remotos-detalle">
              <strong>📋 Del formulario:</strong>
              <span>
                {avisoEnvios.frases.slice(0, 3).join(" · ")}
                {avisoEnvios.frases.length > 3 ? ` · y ${avisoEnvios.frases.length - 3} más` : ""}
              </span>
            </div>
            {/* Avisar aquí mismo, en cuanto llega: si hay que abrir la bandeja para
                hacerlo, se hace más tarde o no se hace. Manda el último que ha
                entrado, que es de lo que habla el aviso. */}
            {limpiarAvisos(avisosWhatsapp).map((a, i) => (
              <a
                className="btn btn-outline"
                key={i}
                href={`https://wa.me/${a.tel}?text=${encodeURIComponent(textoAvisoEnvio(avisoEnvios.envios[avisoEnvios.envios.length - 1]))}`}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={14} /> Avisar{a.nombre ? ` a ${a.nombre.split(/[ ·]/)[0]}` : ""}
              </a>
            ))}
            {/* Aceptar sin pasar por la bandeja: cuando llega uno solo, que es lo
                normal, se acepta aquí y el evento se abre ya configurado. Sigue
                preguntando antes, que aplicar toca un evento de verdad. */}
            {avisoEnvios.envios.length === 1 && (
              <button className="btn btn-green" onClick={() => {
                const envio = avisoEnvios.envios[0];
                setAvisoEnvios(null);
                handleAplicarEnvio(envio);
              }}>Aceptar y abrir</button>
            )}
            <button className="btn btn-outline" onClick={() => { setAvisoEnvios(null); setModalFormulario(true); }}>Verlo</button>
            <button className="cambios-remotos-cerrar" onClick={() => setAvisoEnvios(null)} aria-label="Cerrar aviso"><X size={14} /></button>
          </div>
        )}

        {/* Si la oficina ha mandado algo, se dice aquí: en el menú de Compartir hay un
            contador, pero eso hay que abrirlo para verlo y estos datos caducan. */}
        {enviosPendientes.length > 0 && !modalFormulario && (
          <div className="envios-aviso" role="status">
            <ClipboardCheck size={16} />
            <span>
              <strong>{enviosPendientes.length === 1 ? "1 envío" : `${enviosPendientes.length} envíos`} del formulario</strong>
              {" "}sin revisar
            </span>
            <button className="btn btn-green" onClick={() => { setModalFormulario(true); refrescarEnvios(); }}>Ver</button>
          </div>
        )}

        {avisosRecogidas.length > 0 && !avisosOcultos && (() => {
          // Cada aviso vive en SU evento: el detalle completo (con botón ✓ Hecho) solo
          // se enseña para el evento que está abierto ahora mismo; del resto de eventos
          // solo una línea compacta por evento para abrirlo — así no se mezclan
          const esAbierto = (evt) => evt === nombreEvento
            || (!!eventoNubeId && eventosGuardados[evt]?.eventoNubeId === eventoNubeId);
          const delAbierto = avisosRecogidas.filter(a => esAbierto(a.evento));
          const otrosEventos = [...new Set(avisosRecogidas.filter(a => !esAbierto(a.evento)).map(a => a.evento))];
          const textoDias = (d) => d < 0 ? "atrasado" : d === 0 ? "hoy" : d === 1 ? "mañana" : `en ${d} días`;
          return (
            <div className="avisos-recogidas-banner">
              <div className="cambios-remotos-detalle avisos-recogidas-detalle">
                {delAbierto.length > 0 && (
                  <div className="aviso-evento-grupo">
                    <strong>⏰ Pendiente en este evento ({delAbierto[0].evento}):</strong>
                    <span className="avisos-recogidas-lista">
                      {delAbierto.map(a => (
                        <span className={`aviso-recogida-chip ${a.dias < 0 ? "is-atrasado" : a.dias === 0 ? "is-hoy" : ""}`} key={`${a.lista}::${a.idx}::${a.tipo}`}>
                          {/* Todo el texto en UN solo elemento: siendo trozos sueltos,
                              el flex los trataba como piezas independientes y los
                              separaba a lo ancho al partirse en dos líneas. */}
                          <span className="aviso-recogida-texto">
                            {a.tipo}: "{a.concepto}"
                            {a.fecha ? ` (${new Date(a.fecha + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "short" })}` : ""}
                            {a.fecha ? <span className="aviso-recogida-dias"> · {textoDias(a.dias)})</span> : ""}
                          </span>
                          <button
                            className="aviso-recogida-hecho"
                            onClick={() => marcarAvisoHecho(a)}
                            title={`Marcar ${a.tipo.toLowerCase()} como hecha`}
                            aria-label={`Marcar ${a.tipo} de ${a.concepto} como hecha`}
                          >✓ Hecho</button>
                        </span>
                      ))}
                    </span>
                  </div>
                )}
                {otrosEventos.length > 0 && (
                  <div className="aviso-evento-grupo">
                    <strong>⏰ Pendientes en otros eventos:</strong>
                    <span className="avisos-recogidas-lista">
                      {otrosEventos.map(evt => (
                        <button
                          className="aviso-otro-evento-btn"
                          key={evt}
                          onClick={() => handleCargarEvento(evt)}
                          title={avisosRecogidas.filter(a => a.evento === evt).map(a => `${a.tipo}: ${a.concepto}`).join(" · ")}
                        >📋 {evt} ({avisosRecogidas.filter(a => a.evento === evt).length}) →</button>
                      ))}
                    </span>
                  </div>
                )}
              </div>
              <button className="cambios-remotos-cerrar" onClick={() => setAvisosOcultos(true)} aria-label="Cerrar aviso"><X size={14} /></button>
            </div>
          );
        })()}

        <div className="main-layout" data-panel={panelArriba || undefined}>
        {/* En una columna (móvil y tableta) la checklist va PRIMERO: era lo último, tras
            Plantillas, Eventos guardados y la configuración entera (siete pantallas de
            móvil antes de la primera línea). La configuración solo se ve con estos atajos,
            que la abren AHÍ, debajo de ellos; al bajar hasta la checklist se cierra. Antes
            seguía también debajo de la lista y se veía repetida ("quiero quitar el de
            abajo", el dueño). "Configurar el evento" trae además "Añadir varios items", y
            "Eventos guardados" las Plantillas. En dos columnas no se ven. */}
        {!soloMarcar && (
          <nav className="atajos-una-columna" aria-label="Abrir">
            <button type="button" className={`btn btn-outline${panelArriba === "evento" ? " es-abierto" : ""}`}
              aria-expanded={panelArriba === "evento"} aria-controls="cfg-evento"
              onClick={() => setPanelArriba(p => (p === "evento" ? null : "evento"))}>
              {/* Abierto, el icono pasa a ser el de cerrar: una flecha aparte no cabía y
                  partía el botón en dos líneas hasta 412px */}
              {panelArriba === "evento" ? <ChevronUp size={15} aria-hidden="true" /> : <SlidersHorizontal size={15} aria-hidden="true" />} Configurar el evento
            </button>
            <button type="button" className={`btn btn-outline${panelArriba === "guardados" ? " es-abierto" : ""}`}
              aria-expanded={panelArriba === "guardados"} aria-controls="cfg-guardados"
              onClick={() => setPanelArriba(p => (p === "guardados" ? null : "guardados"))}>
              {panelArriba === "guardados" ? <ChevronUp size={15} aria-hidden="true" /> : <FolderOpen size={15} aria-hidden="true" />} Eventos guardados
            </button>
          </nav>
        )}
        <div className="config-sidebar">

        {/* AÑADIR VARIOS ITEMS (pegando texto) */}
        {/* El estado "ya hay items pegados" se marca con una clase, no con colores en
            línea: un estilo en línea gana a las variables del tema y dejaba el botón
            blanco en modo oscuro. */}
        {!soloMarcar && (
        <button
          className={`add-material-btn animate-entrance ${agregadosTag ? "is-hecho" : ""}`}
          style={{ animationDelay: "0.05s" }}
          onClick={() => setModalAgregar(true)}
        >
          <span><ListPlus size={16} /> {agregadosTag || "Añadir varios items pegando texto"}</span>
          <ArrowRight size={16} />
        </button>
        )}

        {/* PLANTILLAS GUARDADAS */}
        {!soloMarcar && (
        <div id="cfg-plantillas" className="config-card plantillas-card animate-entrance" style={{ animationDelay: "0.08s" }}>
          <div className="plantillas-header">
            <span className="section-title" style={{ marginBottom: 0 }}>Plantillas</span>
            <button className="btn btn-navy-outline btn-plantilla" onClick={handleGuardarPlantilla} title="Guarda solo la configuración (pax, extras, equipamiento...) como plantilla reutilizable, SIN nombre/fecha/ubicación"><Save size={14} /> Guardar actual</button>
          </div>
          {guardadoPlantillaMsg && <p className="guardado-confirm">{guardadoPlantillaMsg}</p>}
          {Object.keys(plantillas).length === 0 ? (
            <p className="plantillas-vacio">Guarda configuraciones que repites (ej: "Boda estándar 100 pax") y cárgalas con un click en el próximo evento.</p>
          ) : (
            <ListaColapsable nombres={[...Object.keys(plantillas)].reverse()}>
              {n => (
                <div className="plantilla-row" key={n}>
                  <button className="plantilla-nombre" onClick={() => handleAplicarPlantilla(n)} title={`Cargar la plantilla "${n}"`}><FolderOpen size={15} /> {n}</button>
                  <button className="plantilla-borrar" onClick={() => handleBorrarPlantilla(n)} aria-label={`Borrar plantilla ${n}`} title="Borrar plantilla"><X size={15} /></button>
                </div>
              )}
            </ListaColapsable>
          )}
        </div>
        )}

        {/* EVENTOS GUARDADOS */}
        {!soloMarcar && (
        <div id="cfg-guardados" className="config-card plantillas-card animate-entrance" style={{ animationDelay: "0.09s" }}>
          <div className="plantillas-header">
            <span className="section-title" style={{ marginBottom: 0 }}>Eventos guardados</span>
            {/* Arriba, con el título, solo la acción de cada día — igual que "Guardar
                actual" en Plantillas. Lo demás baja según se use menos. */}
            <div className="plantillas-header-acciones">
              <button className="btn btn-navy-outline btn-plantilla" onClick={handleGuardarEvento} title="Guarda esta checklist COMPLETA (nombre, fecha, ubicación, logística...) para reabrirla o compartir su link"><Save size={14} /> Guardar evento</button>
            </div>
          </div>
          <button className="btn btn-outline btn-secundario-ancho" onClick={handleRecalcular} title="Comprueba si alguna cantidad automática ha cambiado desde el último guardado (por un ajuste de fórmula) y deja elegir cuál usar">
            <RefreshCw size={14} /> Recalcular cantidades
            {cambiosRecalcular.length > 0 && (
              <span className="recalcular-badge" title={`${cambiosRecalcular.length} ${cambiosRecalcular.length === 1 ? "cantidad pendiente de revisar" : "cantidades pendientes de revisar"}`}>
                {cambiosRecalcular.length}
              </span>
            )}
          </button>
          {recalcularMsg && <p className="guardado-confirm">{recalcularMsg}</p>}
          {guardadoEventoMsg && <p className="guardado-confirm">{guardadoEventoMsg}</p>}
          {Object.keys(eventosGuardados).length === 0 ? (
            <p className="plantillas-vacio">Guarda la checklist de cada evento y comparte su link: quien lo abra la verá en la web, lista para hacer check desde el móvil.</p>
          ) : (
            <>
              {Object.keys(eventosGuardados).length > 4 && (
                <div className="buscador-eventos">
                  <Search size={15} className="buscador-eventos-icono" />
                  <input
                    type="text"
                    className="buscador-eventos-input"
                    placeholder="Buscar evento por nombre…"
                    value={filtroEventos}
                    onChange={(e) => setFiltroEventos(e.target.value)}
                    aria-label="Buscar evento por nombre"
                  />
                  {filtroEventos && (
                    <button className="buscador-eventos-limpiar" onClick={() => setFiltroEventos("")} title="Limpiar búsqueda" aria-label="Limpiar búsqueda"><X size={14} /></button>
                  )}
                </div>
              )}
              {eventosPendientes.length > 0 ? (
                <ListaColapsable nombres={eventosPendientes}>{filaEvento}</ListaColapsable>
              ) : (
                <p className="plantillas-vacio">{filtroEventos ? "Ningún evento próximo coincide con la búsqueda." : "No hay eventos próximos."}</p>
              )}
              {eventosPasados.length > 0 && (
                <>
                  <button className="ver-todos-btn" onClick={() => setVerPasados(v => !v)}>
                    {verPasados ? <><ChevronUp size={14} /> Ocultar pasados</> : <><CalendarClock size={14} /> Ver eventos pasados ({eventosPasados.length})</>}
                  </button>
                  {verPasados && <ListaColapsable nombres={eventosPasados}>{filaEvento}</ListaColapsable>}
                </>
              )}
            </>
          )}
          {/* Copia y restauración: mantenimiento, se usa una vez de Pascuas a Ramos.
              Va al pie y en discreto para no competir con lo de cada día. */}
          <div className="mantenimiento-fila">
            <button className="btn-mantenimiento" onClick={handleExportarCopia} title="Descarga un fichero con TODOS tus eventos guardados. Es tu copia de seguridad: no depende de la nube ni de la conexión">
              <Download size={13} /> Descargar copia de seguridad
            </button>
            <label className="btn-mantenimiento" title="Carga una copia de seguridad. Solo AÑADE los eventos que no tengas: nunca pisa los que ya están">
              <Upload size={13} /> Restaurar
              <input type="file" accept="application/json,.json" style={{ display: "none" }}
                onChange={e => { handleImportarCopia(e.target.files && e.target.files[0]); e.target.value = ""; }} />
            </label>
          </div>
        </div>
        )}

        {/* CONFIG */}
        {!soloMarcar && (
        <div id="cfg-evento" className="config-card animate-entrance" style={{ animationDelay: "0.1s" }}>
          <div className="section-title" data-bloque="evento"><IconoBloque bloque="evento" />Evento</div>
          <div className="form-row">
            <div className="form-group">
              <span className="form-label">TIPO DE EVENTO</span>
              <select className="form-select" value={evento} onChange={e => handleCambiarTipoEvento(e.target.value)}>
                {Object.entries(EVENTOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            {diasPaxValidos.length === 0 && (<>
            <div className="form-group">
              <span className="form-label">PAX ADULTOS</span>
              <input type="number" className="form-input" value={pax} onChange={e => setPax(Math.max(0, parseInt(e.target.value) || 0))} min="0" />
            </div>
            <div className="form-group">
              <span className="form-label">NIÑOS</span>
              <input type="number" className="form-input" value={ninos} onChange={e => setNinos(Math.max(0, parseInt(e.target.value) || 0))} min="0" />
            </div>
            </>)}
            <div className="form-group">
              <span className="form-label">Nº CAMAREROS</span>
              <input type="number" className="form-input" placeholder="Auto" value={numCamareros || ""} onChange={e => setNumCamareros(Math.max(0, parseInt(e.target.value) || 0))} min="0" />
            </div>
            <div className="form-group">
              <span className="form-label" title="Si dejas Nº camareros en Auto, se calcula 1 camarero por cada tantos pax. Vacío = valor recomendado por tipo de evento.">1 CAMARERO CADA · PAX</span>
              <input
                type="number"
                className="form-input"
                placeholder={evento === "corporativo" ? "18 (recom.)" : (evento === "cumpleanos" || evento === "produccion") ? "20 (recom.)" : "12 (recom.)"}
                value={paxPorCamarero || ""}
                onChange={e => setPaxPorCamarero(Math.max(0, parseInt(e.target.value) || 0))}
                min="0"
              />
            </div>
            <div className="form-group">
              <span className="form-label">Nº STAFF (cocina, otros)</span>
              <input type="number" className="form-input" placeholder="0" value={numStaff || ""} onChange={e => setNumStaff(Math.max(0, parseInt(e.target.value) || 0))} min="0" />
            </div>
          </div>
          {evento === "produccion" && (
            <div className="logistica-block">
              <div className="dia-produccion-row dia-produccion-numdias">
                <span className="form-label">DÍAS DE PRODUCCIÓN</span>
                <input
                  type="number"
                  min="0"
                  max="7"
                  className="form-input"
                  placeholder="1"
                  value={diasProduccion.length || ""}
                  onChange={e => {
                    // Máximo una semana (más días seguidos no tiene sentido). Al cambiar
                    // el número se conservan los pax ya escritos de los primeros días y
                    // solo se añaden/quitan huecos por el final.
                    const n = Math.min(7, Math.max(0, parseInt(e.target.value, 10) || 0));
                    setDiasProduccion(prev => n <= prev.length ? prev.slice(0, n) : [...prev, ...Array(n - prev.length).fill("")]);
                  }}
                />
                <span className="dia-produccion-hint">máx. 7</span>
              </div>
              {diasProduccion.map((d, i) => (
                <div className="dia-produccion-row" key={i}>
                  <span className="dia-produccion-label">Día {i + 1}</span>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    placeholder="pax"
                    value={d}
                    onChange={e => setDiasProduccion(prev => prev.map((x, idx) => idx === i ? e.target.value : x))}
                  />
                </div>
              ))}
              {diasPaxValidos.length > 0 ? (
                <p className="dias-produccion-resumen">
                  {diasPaxValidos.join(" + ")} pax en {diasPaxValidos.length} días → equipo para el día de {Math.max(...diasPaxValidos)} pax, consumibles para {diasPaxValidos.reduce((a, b) => a + b, 0)} raciones
                </p>
              ) : (
                <p className="dias-produccion-resumen">Pon cuántos días es la producción (máx. 7) y el pax de cada día. Sin días se calcula un solo día con los PAX de arriba.</p>
              )}
            </div>
          )}
          <div className="form-row">
            {/* El nombre y la ubicación son los dos campos de texto libre más largos:
                ocupan la fila entera en vez de media, que dejaba 145px y no se veía
                lo que habías escrito. La fecha y la hora sí caben a media fila. */}
            <div className="form-group form-group-ancho">
              <span className="form-label">NOMBRE DEL EVENTO</span>
              <input type="text" className="form-input" title={nombreEvento || "Nombre del evento"} placeholder="Ej: Boda de Ana y Luis" value={nombreEvento} onChange={e => setNombreEvento(e.target.value)} />
              {nombreOcupado && (
                <span className="aviso-nombre-ocupado">
                  Ya tienes un evento guardado con ese nombre. No se guarda solo para no pisarlo:
                  cámbiale el nombre, o ábrelo desde la lista si es ese.
                </span>
              )}
            </div>
            <div className="form-group">
              <span className="form-label">FECHA</span>
              <input type="date" className="form-input" value={fechaEvento} onChange={e => handleCambiarFechaEvento(e.target.value)} />
            </div>
            <div className="form-group">
              <span className="form-label">HORA DE INICIO</span>
              <input type="time" className="form-input" value={horaInicio} onChange={e => setHoraInicio(e.target.value)} />
            </div>
            <div className="form-group form-group-ancho">
              <span className="form-label">UBICACIÓN</span>
              <div className="ubicacion-row">
                <input type="text" className="form-input" title={ubicacion || "Ubicación"} placeholder="Ej: Finca La Alquería" value={ubicacion} onChange={e => setUbicacion(e.target.value)} />
                {/* Lo que escribe oficina es el nombre del sitio ("Finca La Alquería"),
                    no unas coordenadas: Maps lo busca igual de bien y ahorra copiarlo,
                    abrir la aplicación y pegarlo el día del montaje. Se abre en pestaña
                    nueva para no perder la checklist a medio marcar. */}
                {ubicacion.trim() && (
                  <a
                    className="btn btn-navy-outline btn-mapa"
                    href={enlaceMapa(ubicacion)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Abrir "${ubicacion.trim()}" en Google Maps`}
                  ><MapPin size={15} /> Cómo llegar</a>
                )}
              </div>
            </div>
          </div>
          <div className="form-group notas-group">
            <span className="form-label">NOTAS DEL EVENTO</span>
            <textarea
              className="form-input notas-textarea"
              placeholder="Ej: alergias, peticiones especiales, incidencias a tener en cuenta..."
              value={notasEvento}
              onChange={e => setNotasEvento(e.target.value)}
              rows={3}
            />
          </div>
          <div className="logistica-block" data-bloque="logistica">
            <span className="form-label logistica-label-rec">
              <TituloBloque bloque="logistica" detalle="Cada uno con su horario">EQUIPO DE LOGÍSTICA</TituloBloque>
              <span className="logistica-recomendado" title="Recomendado: 1 persona de logística cada 60 pax. Se usa para repartir el tiempo de carga/descarga.">
                <Truck size={12} /> Recomendado: {Math.max(1, Math.ceil(pax / 60))}
                {logisticaEquipo.length < Math.max(1, Math.ceil(pax / 60)) && (
                  <button
                    className="logistica-add-rec"
                    onClick={() => setLogisticaEquipo(prev => {
                      const rec = Math.max(1, Math.ceil(pax / 60));
                      if (prev.length >= rec) return prev;
                      return [...prev, ...Array.from({ length: rec - prev.length }, () => ({ nombre: "", inicio: "", fin: "", furgoneta: false }))];
                    })}
                  >+ Añadir {Math.max(1, Math.ceil(pax / 60)) - logisticaEquipo.length}</button>
                )}
              </span>
            </span>
            {logisticaEquipo.length > 0 && (
              <div className="logistica-tarifas">
                <div className="form-group">
                  <span className="form-label">€ / hora</span>
                  <input type="number" className="form-input" min="0" step="0.5" value={tarifaLogistica} onChange={e => setTarifaLogistica(Math.max(0, parseFloat(e.target.value) || 0))} />
                </div>
                <div className="form-group">
                  <span className="form-label">Plus furgoneta propia (€)</span>
                  <input type="number" className="form-input" min="0" step="1" value={plusFurgoneta} onChange={e => setPlusFurgoneta(Math.max(0, parseFloat(e.target.value) || 0))} />
                </div>
              </div>
            )}
            {logisticaEquipo.map((p, i) => {
              const horas = horasLogistica(p.inicio, p.fin);
              const importe = importeLogistica(p, tarifaLogistica, plusFurgoneta);
              return (
                <div className="logistica-row" key={i}>
                  <input
                    type="text"
                    className="form-input logistica-nombre"
                    placeholder="Nombre"
                    value={p.nombre}
                    onChange={e => setLogisticaEquipo(prev => prev.map((x, idx) => idx === i ? { ...x, nombre: e.target.value } : x))}
                  />
                  <input
                    type="time"
                    className="form-input logistica-hora"
                    value={p.inicio}
                    title="Hora de inicio"
                    onChange={e => {
                      const nuevaInicio = e.target.value;
                      setLogisticaEquipo(prev => prev.map((x, idx) => {
                        if (idx !== i) return x;
                        const next = { ...x, inicio: nuevaInicio };
                        // Sugerir la hora de fin desde la de inicio (inicio + tiempo estimado
                        // total: preparación + carga + descarga). Solo si el fin está vacío o
                        // se había puesto de forma automática; siempre editable a mano.
                        if (nuevaInicio && tiemposCargaForm.totalMin > 0 && (!x.fin || x.finAuto)) {
                          next.fin = sumarMinutosHora(nuevaInicio, tiemposCargaForm.totalMin);
                          next.finAuto = true;
                        }
                        return next;
                      }));
                    }}
                  />
                  <span className="logistica-sep">–</span>
                  <input
                    type="time"
                    className="form-input logistica-hora"
                    value={p.fin}
                    title={p.finAuto ? "Hora de fin sugerida automáticamente (editable)" : "Hora de fin"}
                    onChange={e => setLogisticaEquipo(prev => prev.map((x, idx) => idx === i ? { ...x, fin: e.target.value, finAuto: false } : x))}
                  />
                  <button
                    type="button"
                    className={`logistica-tipo-btn ${p.tipo === "nomina" ? "is-nomina" : "is-extra"}`}
                    onClick={() => setLogisticaEquipo(prev => prev.map((x, idx) => idx === i ? { ...x, tipo: x.tipo === "nomina" ? "extra" : "nomina" } : x))}
                    title="Extra = se paga por horas · Nómina = ya va en nómina (no suma €/hora al evento)"
                  >{p.tipo === "nomina" ? "Nómina" : "Extra"}</button>
                  <label className="logistica-furgo" title="Plus por llevar furgoneta">
                    <input
                      type="checkbox"
                      checked={p.furgoneta || false}
                      onChange={e => setLogisticaEquipo(prev => prev.map((x, idx) => idx === i ? { ...x, furgoneta: e.target.checked } : x))}
                    />
                    <Truck size={14} />
                  </label>
                  {horas !== null && (
                    <span className="logistica-info">{String(horas).replace(".", ",")}h · <strong>{String(importe).replace(".", ",")}€</strong>{p.tipo === "nomina" ? " nómina" : ""}</span>
                  )}
                  <button
                    className="item-action-btn item-action-borrar"
                    onClick={() => setLogisticaEquipo(prev => prev.filter((_, idx) => idx !== i))}
                    title="Quitar persona"
                    aria-label={`Quitar ${p.nombre || "persona"} de logística`}
                  ><X size={14} /></button>
                </div>
              );
            })}
            <div className="logistica-footer">
              <button
                className="btn-add-logistica"
                onClick={() => setLogisticaEquipo(prev => [...prev, { nombre: "", inicio: "", fin: "", furgoneta: false }])}
              >+ Añadir persona</button>
              {totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta) > 0 && (
                <span className="logistica-total">Total: <strong>{String(totalLogistica(logisticaEquipo, tarifaLogistica, plusFurgoneta)).replace(".", ",")}€</strong></span>
              )}
            </div>
          </div>
          {/* ALQUILERES: material que no es nuestro. Estaban sueltos por el formulario
              (las sillas en Equipamiento, el armario caliente entre los extras) y no
              tenían ninguna relación con las recogidas de aquí abajo: se marcaba el
              alquiler, salía en la carga, y la recogida y la devolución había que
              escribirlas a mano evento tras evento. Ahora van juntos y cada uno crea
              las suyas con las fechas sacadas de la del evento. */}
          <div className="logistica-block" data-bloque="alquileres">
            <span className="form-label"><TituloBloque bloque="alquileres" detalle="Material de otros: crea su recogida y su devolución">ALQUILERES</TituloBloque></span>
            <div className="equip-grid alquileres-grid">
              <SegmentedControl
                label="Sillas"
                value={origenSillas}
                onChange={v => {
                  setOrigenSillas(v);
                  sincronizaAlquiler("sillas", v === "Dealde" || v === "Carvillo", conceptoAlquiler("sillas", v));
                }}
                options={["Dealde", "Carvillo", "Nuestras", "No llevan"]}
              />
              {/* Las mesas de los comensales. Las rectangulares son nuestras y van a
                  SEIS por mesa —no siete— porque aquí se juntan varias para hacer mesas
                  largas, y al juntarlas se pierden las cabeceras. Las redondas no las
                  tenemos: si se eligen, salen como línea de alquiler aparte, y las de
                  cocina se quedan en su línea de 1,8m. */}
              <SegmentedControl
                label="Mesas de los comensales"
                value={tipoMesa}
                onChange={v => {
                  setTipoMesa(v);
                  sincronizaAlquiler("mesas", Boolean(TIPOS_MESA[v] && TIPOS_MESA[v].alquiler), conceptoAlquiler("mesas"), /mesa/i);
                }}
                options={Object.keys(TIPOS_MESA)}
              />
              {evento === "produccion" && (
                <>
                  <SegmentedControl
                    label={furgoAlquiler == null ? "¿Alquilar furgoneta? · Por revisar" : "Furgoneta de alquiler"}
                    value={furgoAlquiler === SIN_ALQUILER_VEHICULO ? "No hace falta" : furgoAlquiler}
                    onChange={valor => cambiarVehiculoAlquiler("furgoAlquiler", setFurgoAlquiler, valor)}
                    options={[...PROVEEDORES_VEHICULO, "No hace falta"]}
                  />
                  <SegmentedControl
                    label={llevaGenerador == null ? "¿Alquilar generador a SOS? · Por revisar" : "Generador · Support On Set (SOS)"}
                    value={llevaGenerador == null ? "" : llevaGenerador ? "Lleva" : "No lleva"}
                    onChange={v => {
                      setLlevaGenerador(v === "Lleva");
                      sincronizaAlquiler("generador", v === "Lleva", conceptoAlquiler("generador"));
                    }}
                    options={["Lleva", "No lleva"]}
                  />
                </>
              )}
              {(proponeSegundoCamion(evento, pax, ninos) || (evento === "boda" && segundoCamion != null)) && (
                <SegmentedControl
                  label={segundoCamion == null ? "Segundo camión · Por revisar" : "Segundo camión de alquiler"}
                  value={segundoCamion === SIN_ALQUILER_VEHICULO ? "No hace falta" : segundoCamion}
                  onChange={valor => cambiarVehiculoAlquiler("segundoCamion", setSegundoCamion, valor)}
                  options={[...PROVEEDORES_VEHICULO, "No hace falta"]}
                />
              )}
              <label className="checkbox-label-normal">
                <input
                  type="checkbox"
                  checked={llevaArmarioCaliente}
                  onChange={e => {
                    setLlevaArmarioCaliente(e.target.checked);
                    sincronizaAlquiler("armarioCaliente", e.target.checked, conceptoAlquiler("armarioCaliente"));
                  }}
                />
                <span className="checkbox-texto">Armario caliente <span className="checkbox-sub">· Dealde</span></span>
              </label>
              {/* En producción se cargan solas, sin preguntar (rodajes largos, el pase se
                  mantiene caliente todo el día): no tiene sentido ofrecer aquí lo que ya
                  se añade automáticamente. */}
              {evento !== "produccion" && (
                <label className="checkbox-label-normal">
                  <input
                    type="checkbox"
                    checked={llevaMesasCalientes}
                    onChange={e => setLlevaMesasCalientes(e.target.checked)}
                  />
                  <span className="checkbox-texto">Mesas calientes</span>
                </label>
              )}
              {/* Gastros: cumpleaños no los usa (todo en bandejas) y producción los calcula
                  solo (2 por chafer), así que aquí solo se ofrece en el resto. En blanco
                  sale el mínimo de serie (GASTROS_MINIMO). */}
              {evento !== "cumpleanos" && evento !== "produccion" && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº de gastros</span>
                  <input
                    type="number"
                    className="form-input"
                    value={numGastros || ""}
                    min="1"
                    placeholder={String(GASTROS_MINIMO)}
                    onChange={e => setNumGastros(Math.max(0, parseInt(e.target.value) || 0))}
                  />
                </div>
              )}
              {/* Mesas de buffet: la suma de lo contestado en el formulario (quesos, dulce...).
                  En blanco no sale ninguna línea, salvo en producción, que sigue con su mínimo
                  de siempre por pax aunque esto esté a 0. */}
              <div className="form-group controls-mini">
                <span className="form-label">Nº de mesas de buffet</span>
                <input
                  type="number"
                  className="form-input"
                  value={numMesasBuffet || ""}
                  min="0"
                  placeholder="0"
                  onChange={e => setNumMesasBuffet(Math.max(0, parseInt(e.target.value) || 0))}
                />
              </div>
              {/* Si se come de los buffets en plato: van con los de postre (plato pequeño) */}
              {evento !== "produccion" && numMesasBuffet > 0 && (
                <div className="form-group controls-mini">
                  <span className="form-label">Platos de buffet por persona</span>
                  <input
                    type="number" className="form-input" value={platosBuffet || ""} min="0" placeholder="0"
                    onChange={e => setPlatosBuffet(Math.max(0, parseInt(e.target.value) || 0))}
                  />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>Se suman a los platos de postre (o van aparte si no los hay)</span>
                </div>
              )}
              {/* Las tronas de los bebés: en blanco no va ninguna. En el almacén hay 3 */}
              {evento !== "produccion" && (
                <div className="form-group controls-mini">
                  <span className="form-label">Tronas</span>
                  <input
                    type="number" className="form-input" min="0" placeholder="0"
                    value={numTronas ?? ""}
                    onChange={e => setNumTronas(e.target.value === "" ? null : Math.max(0, parseInt(e.target.value) || 0))}
                  />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                    {numTronas > TRONAS_EN_ALMACEN ? `Hay ${TRONAS_EN_ALMACEN} en almacén: ${numTronas - TRONAS_EN_ALMACEN === 1 ? "falta 1" : `faltan ${numTronas - TRONAS_EN_ALMACEN}`}` : `Hay ${TRONAS_EN_ALMACEN} en almacén`}
                  </span>
                </div>
              )}
              {/* Mesas altas: 2 por barra, 4 con 100 pax o más. En blanco, con barra libre
                  cae sola al cálculo viejo por pax; sin barra libre (el cliente trae su
                  bebida) se queda a 0 salvo que se conteste aquí a mano — es el único
                  interruptor para llevar mesas altas sin barra (ver calcMesasAltas).
                  Solo boda/comunión/corporativo: cumpleaños y producción no llevan
                  "Mesa alta" en su checklist. */}
              {evento !== "cumpleanos" && evento !== "produccion" && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº de barras</span>
                  <input
                    type="number"
                    className="form-input"
                    value={numBarras || ""}
                    min="0"
                    placeholder="según pax"
                    onChange={e => setNumBarras(Math.max(0, parseInt(e.target.value) || 0))}
                  />
                </div>
              )}
              {/* Mobiliario EXTRA, el que no tenemos: se alquila a Event Style cuando el
                  cliente pide más de lo nuestro. En un rodaje no se lleva, así que ahí no
                  se ofrece. Los chill out son nuestros y se configuran en Extras: esos no
                  hay que devolverlos. */}
              {evento !== "produccion" && (
                <>
                  <label className="checkbox-label-normal">
                    <input
                      type="checkbox"
                      checked={llevaMobiliarioAlquiler}
                      onChange={e => {
                        setLlevaMobiliarioAlquiler(e.target.checked);
                        sincronizaAlquiler("mobiliario", e.target.checked, conceptoAlquiler("mobiliario", proveedorMobiliarioAlquiler));
                      }}
                    />
                    <span className="checkbox-texto">Mobiliario extra <span className="checkbox-sub">· Event Style si no se dice otro proveedor</span></span>
                  </label>
                  {llevaMobiliarioAlquiler && (
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Proveedor (vacío = Event Style)"
                      value={proveedorMobiliarioAlquiler}
                      onChange={e => setProveedorMobiliarioAlquiler(e.target.value)}
                    />
                  )}
                </>
              )}
              {/* Las 8 carpas del almacén cubren casi todo; cuando el cálculo pide más hay
                  que alquilar las que falten, y esas también se van a buscar y se devuelven. */}
              {evento === "produccion" && llevaCarpas && (
                <label className="checkbox-label-normal">
                  <input
                    type="checkbox"
                    checked={alquilaCarpas}
                    onChange={e => {
                      setAlquilaCarpas(e.target.checked);
                      sincronizaAlquiler("carpas", e.target.checked, conceptoAlquiler("carpas"));
                    }}
                  />
                  <span className="checkbox-texto">Carpas de alquiler <span className="checkbox-sub">· Support On Set</span></span>
                </label>
              )}
            </div>
            {!fechaEvento && recogidas.some(r => r.auto) && (
              <p className="alquileres-aviso">Pon la fecha del evento y las de recogida y devolución se rellenan solas.</p>
            )}
            {archivosAlquiler.length > 0 && (
              <div className="form-archivo-lista">
                <span className="form-label">DOCUMENTOS DE ALQUILER (subidos desde el formulario)</span>
                {archivosAlquiler.map((a, i) => (
                  <div className="form-archivo-puesto" key={i}>
                    {/^image\//.test(a.tipo)
                      ? <img src={a.datos} alt="" className="form-archivo-miniatura" />
                      : <span className="form-archivo-icono">PDF</span>}
                    <span className="form-archivo-nombre">
                      {a.etiqueta || a.nombre}
                      <em>{a.nombre}</em>
                    </span>
                    <a href={a.datos} download={a.nombre} className="form-btn-atras">Descargar</a>
                    <button
                      className="form-archivo-quitar"
                      onClick={() => setArchivosAlquiler(prev => prev.filter((_, idx) => idx !== i))}
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="logistica-block" data-bloque="recogidas">
            <span className="form-label"><TituloBloque bloque="recogidas" detalle="Alquileres y equipo de otros a devolver o recoger">RECOGIDAS</TituloBloque></span>
            {recogidas.map((r, i) => (
              <div className="recogida-card" key={i}>
                <div className="recogida-card-top">
                  {r.auto && (
                    <span className="recogida-auto-badge" title="Creada sola al marcar el alquiler. Las fechas salen de la del evento hasta que las cambies a mano">
                      <Tag size={11} /> Alquiler
                    </span>
                  )}
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Ej: Camión plataforma (Albácar)"
                    title={r.concepto || "Qué hay que recoger o devolver"}
                    value={r.concepto}
                    onChange={e => editarRecogida(i, { concepto: e.target.value })}
                  />
                  <button
                    className="item-action-btn item-action-borrar"
                    onClick={() => setRecogidas(prev => prev.filter((_, idx) => idx !== i))}
                    title="Quitar recogida"
                    aria-label={`Quitar recogida ${r.concepto || ""}`}
                  ><X size={14} /></button>
                </div>
                <div className="recogida-card-fechas">
                  <div className="form-group">
                    <span className="form-label">Recogida</span>
                    <div className="recogida-fecha-hora">
                      <input
                        type="date"
                        className="form-input"
                        value={r.fecha}
                        title="Fecha de recogida"
                        onChange={e => editarRecogida(i, { fecha: e.target.value }, true)}
                      />
                      <input
                        type="time"
                        className="form-input"
                        value={r.hora}
                        title="Hora de recogida"
                        onChange={e => editarRecogida(i, { hora: e.target.value })}
                      />
                    </div>
                    <label className={`recogida-estado ${r.recogido ? "is-hecho" : ""}`}>
                      <input
                        type="checkbox"
                        checked={!!r.recogido}
                        onChange={e => editarRecogida(i, { recogido: e.target.checked })}
                      />
                      {r.recogido ? "✓ Recogido" : "Pendiente de recoger"}
                    </label>
                  </div>
                  <div className="form-group">
                    <span className="form-label">Devolución</span>
                    <input
                      type="date"
                      className="form-input"
                      value={r.fechaDevolucion || ""}
                      title="Fecha de devolución"
                      onChange={e => editarRecogida(i, { fechaDevolucion: e.target.value }, true)}
                    />
                    {r.fechaDevolucion && (
                      <label className={`recogida-estado ${r.devuelto ? "is-hecho" : ""}`}>
                        <input
                          type="checkbox"
                          checked={!!r.devuelto}
                          onChange={e => editarRecogida(i, { devuelto: e.target.checked })}
                        />
                        {r.devuelto ? "✓ Devuelto" : "Pendiente de devolver"}
                      </label>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <button
              className="btn-add-logistica"
              onClick={() => setRecogidas(prev => [...prev, { concepto: "", fecha: "", hora: "", fechaDevolucion: "" }])}
            >+ Añadir recogida</button>
          </div>
          <div className="logistica-block" data-bloque="compras">
            <span className="form-label"><TituloBloque bloque="compras" detalle="Qué falta comprar, con fecha límite y aviso">COMPRAS</TituloBloque></span>
            {compras.map((c, i) => (
              <div className="recogida-card" key={i}>
                <div className="recogida-card-top">
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Ej: Hielo, servilletas, pilas walkie..."
                    title={c.concepto || "Qué hay que comprar"}
                    value={c.concepto}
                    onChange={e => setCompras(prev => prev.map((x, idx) => idx === i ? { ...x, concepto: e.target.value } : x))}
                  />
                  <button
                    className="item-action-btn item-action-borrar"
                    onClick={() => setCompras(prev => prev.filter((_, idx) => idx !== i))}
                    title="Quitar compra"
                    aria-label={`Quitar compra ${c.concepto || ""}`}
                  ><X size={14} /></button>
                </div>
                <div className="recogida-card-fechas">
                  <div className="form-group">
                    <span className="form-label">Cantidad / detalle</span>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Ej: 4 bolsas"
                      title={c.cantidad || "Cantidad o detalle"}
                      value={c.cantidad || ""}
                      onChange={e => setCompras(prev => prev.map((x, idx) => idx === i ? { ...x, cantidad: e.target.value } : x))}
                    />
                  </div>
                  <div className="form-group">
                    <span className="form-label">Comprar antes de</span>
                    <input
                      type="date"
                      className="form-input"
                      value={c.fecha || ""}
                      title="Fecha límite de compra"
                      onChange={e => setCompras(prev => prev.map((x, idx) => idx === i ? { ...x, fecha: e.target.value } : x))}
                    />
                    <label className={`recogida-estado ${c.comprado ? "is-hecho" : ""}`}>
                      <input
                        type="checkbox"
                        checked={!!c.comprado}
                        onChange={e => setCompras(prev => prev.map((x, idx) => idx === i ? { ...x, comprado: e.target.checked } : x))}
                      />
                      {c.comprado ? "✓ Comprado" : "Pendiente de comprar"}
                    </label>
                  </div>
                </div>
              </div>
            ))}
            <button
              className="btn-add-logistica"
              onClick={() => setCompras(prev => [...prev, { concepto: "", cantidad: "", fecha: "", comprado: false }])}
            >+ Añadir compra</button>
          </div>
          {evento !== "produccion" && (<>
          <hr />
          <div className="section-title" data-bloque="barra"><IconoBloque bloque="barra" />Barra libre</div>
          <div className="form-row">
            <div className="range-group">
              <label className="checkbox-label">
                <input type="checkbox" checked={barraCoctel} onChange={e => setBarraCoctel(e.target.checked)} />
                Cóctel / aperitivo
              </label>
              <div className="range-slider-container">
                <input type="range" min="0" max="12" step="0.5" className="range-slider" value={horasCoctel} onChange={e => setHorasCoctel(parseFloat(e.target.value))} disabled={!barraCoctel} />
                <span className="range-value">{horasCoctel}h</span>
              </div>
            </div>
            <div className="range-group">
              <label className="checkbox-label">
                <input type="checkbox" checked={barraCopas} onChange={e => setBarraCopas(e.target.checked)} />
                Copas
              </label>
              <div className="range-slider-container">
                <input type="range" min="0" max="24" step="1" className="range-slider" value={horasCopas} onChange={e => setHorasCopas(parseFloat(e.target.value))} disabled={!barraCopas} />
                <span className="range-value">{horasCopas}h</span>
              </div>
            </div>
          </div>
          </>)}
          {/* En producción no sale porque un rodaje no lleva alcohol. En cumpleaños sí:
              estaba oculto del lote en que este evento se trató como "ligero", el mismo
              que le dejó sin vino, cerveza ni cava.
              Va en controls-row y NO en form-row: form-row parte la barra lateral en dos
              columnas iguales, así que al control le tocaban 171px necesitara lo que
              necesitara — y con los 196 que pide se rompía por dentro (primero partiendo
              "No lleva" en dos líneas, luego tirando "50L" a otra fila). controls-row
              reparte por contenido: cada cosa ocupa lo suyo y, si no caben las dos, el
              "Nº barriles" baja entero a la línea siguiente. */}
          {evento !== "produccion" && (
            <div className="controls-row" style={{ marginTop: 12 }}>
              <SegmentedControl label="Barril de cerveza" value={tamanoBarril} onChange={setTamanoBarril} options={["No lleva", "30L", "50L"]} />
              {tamanoBarril !== "No lleva" && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº barriles</span>
                  <CampoNumero valor={numBarriles} onCambio={setNumBarriles} />
                </div>
              )}
            </div>
          )}
          <hr />
          <div className="section-title" data-bloque="extras"><IconoBloque bloque="extras" />Extras</div>
          <div className="checkbox-grid" data-bloque="extras">
            {[
              [dobleServicio,        setDobleServicio,        "Doble servicio",          "dobla el plato"],
              // Qué dobla en concreto (cubiertos y cristalería), aparte del plato de
              // arriba: por defecto caen en dobleServicio (ver useState), pero cada uno
              // es su propia casilla — no todo tiene por qué doblar a la vez.
              ...(evento !== "produccion" ? [
                [dobleTenedor, setDobleTenedor, "Doble tenedor", "primero + segundo"],
                [dobleCuchillo, setDobleCuchillo, "Doble cuchillo", "primero + segundo"],
                [dobleCuchara, setDobleCuchara, "Doble cuchara", "primero + segundo"],
                [dobleVino, setDobleVino, "Doble copa de vino", "no suele doblar: se rellena la misma"],
                [dobleAgua, setDobleAgua, "Doble vaso de agua", "no suele doblar: se rellena el mismo"],
                [dobleCava, setDobleCava, "Doble copa de cava", "no suele doblar: se rellena la misma"],
              ] : []),
              // Era "Entrante de chupito": el chupito es del cóctel, no un entrante (así lo
              // pregunta el formulario). Solo cambia el texto; el campo sigue siendo llevaEntrante.
              [llevaEntrante,        setLlevaEntrante,        "Chupitos de cristal",      "del cóctel: vasos de chupito de cristal"],
              ...(evento !== "produccion"
                ? [[llevaCucharasPorcelana, setLlevaCucharasPorcelana, "Cucharas de porcelana", llevaCucharasPorcelana ? `${numCucharasPorcelana} ${numCucharasPorcelana === 1 ? "canapé" : "canapés"} por persona (ajusta abajo)` : "canapés del cóctel"]]
                : []),
              [entranteCompartido,   setEntranteCompartido,   "Entrante compartido",      "platos para compartir en mesa"],
              /* "Lleva canapés" ya no existe: las bandejas para pasar comida van siempre,
                 calculadas por pax. Lo que de verdad cambia la carga es si el servicio
                 es entero de bandeja, y eso es esta casilla. */
              [soloBandeja,          setSoloBandeja,          "Solo bandeja",             "quita TODOS los platos y suma bandejas"],
              [llevaPaella,          setLlevaPaella,          "Lleva paella",             "calcula paelleros completos"],
              /* El armario caliente es alquiler: vive en el bloque ALQUILERES, junto a
                 las sillas, porque además de cargarlo hay que ir a por él y devolverlo. */
              [tieneFrituras,        setTieneFrituras,        "Hay frituras",             tieneFrituras ? `${numFrituras} ${numFrituras === 1 ? "sartén" : "sartenes"} parisiene (ajusta abajo)` : "sartén parisiene"],
              ...(evento !== "produccion"
                ? [[llevaPlanchaGas, setLlevaPlanchaGas, "Plancha de gas", "suma 1 bombona"]]
                : []),
              ...(evento !== "produccion"
                ? [[tieneBrindisCava, setTieneBrindisCava, "Brindis con cava", "dobla copas de cava"]]
                : []),
              [llevaPalomitera,      setLlevaPalomitera,      "Lleva palomitera",         "carrito de palomitera propio"],
              ...(evento !== "produccion"
                ? [[llevaCornerVermut, setLlevaCornerVermut, "Corner de vermut", "suma su vermut rojo y blanco"],
                  [llevaCornerAperol, setLlevaCornerAperol, "Corner de Aperol", "suma cava, Aperol y agua con gas 0,75L"]]
                : []),
              [llevaChillOut,        setLlevaChillOut,        "Lleva chill out",          llevaChillOut ? `${numChillOut} (ajusta abajo)` : "sofás/zona chill out"],
              [llevaJamonero,        setLlevaJamonero,        "Hay jamonero",             "añade platos extra para el corte"],
              // La mesa y los platos de tarta se cargaban siempre, sin poder quitarlos, y
              // la pala y el cuchillo no se cargaban nunca. Aquí se decide de una vez.
              ...(evento !== "produccion"
                ? [[llevaTarta,      setLlevaTarta,           "Hay tarta",                "mesa, platos, pala y cuchillo"]]
                : []),
              ...(evento !== "produccion"
                ? [[llevaAguasPequenas, setLlevaAguasPequenas, "Aguas pequeñas", "botellas individuales 33cl"]]
                : []),
              [hayDesayuno,          setHayDesayuno,          "Hay desayuno",             "sandwichera + más tazas de café"],
              [cafeParaInvitados,    setCafeParaInvitados,    "Café para invitados",      "desmárcalo si el café es solo para el personal"],
              ...(evento !== "boda"
                ? [[fuerzaTextilTela, setFuerzaTextilTela, "Servilletas de tela", "añade tela y reduce las de papel grandes"]]
                : []),
              ...(evento !== "cumpleanos" && evento !== "produccion"
                ? [[llevaJarrasCristal, setLlevaJarrasCristal, "Jarras de cristal", "para agua/zumos en mesa"]]
                : []),
              ...(evento !== "produccion"
                ? [[llevaCristaleria, setLlevaCristaleria, "Llevamos cristalería", "desmárcalo si no se sirve vino/agua/cava en vaso o copa"]]
                : []),
              [llevaHielo, setLlevaHielo, "Llevamos hielo", "desmárcalo si el sitio ya lo da o no hace falta"],
              ...(evento !== "produccion"
                ? [[llevaBebida, setLlevaBebida, "La bebida la pone Gula", "desmárcalo si la trae el cliente/la finca (bebida aparte)"]]
                : []),
            ].map(([val, fn, lab, sub]) => (
              <label key={lab} className="checkbox-label-normal">
                <input type="checkbox" checked={val} onChange={e => fn(e.target.checked)} />
                <IconoExtra nombre={lab} />
                <span className="checkbox-texto">{lab} <span className="checkbox-sub">· {sub}</span></span>
              </label>
            ))}
          </div>
          {/* La plancha de gas entra en la condición: en un rodaje va siempre y sin
              esto, un rodaje sin paella ni frituras no enseñaba la fila entera y no
              había forma de decir cuántas planchas van (ni, con ellas, las bombonas). */}
          {(entranteCompartido || llevaPaella || tieneFrituras || llevaChillOut
            || llevaPlanchaGas || llevaCucharasPorcelana || evento === "produccion") && (
            <div className="controls-row" style={{ marginTop: 12 }}>
              {entranteCompartido && (
                <>
                  <SegmentedControl label="Se comparte cada" value={personasPorPlatoEntrante} onChange={setPersonasPorPlatoEntrante} options={[3, 4]} />
                  {/* Cuántos entrantes distintos se reparten. Era un campo numérico y no
                      se veía: hay menús con dos entrantes para compartir (y algún día
                      con tres) y cada uno multiplica sus platos. Como selector se ve de
                      un vistazo lo que hay puesto. Si algún menú lleva más de tres, se
                      edita la cantidad del item a mano en la lista. */}
                  <SegmentedControl
                    label="Entrantes a compartir"
                    value={Math.min(3, Math.max(1, numEntrantesCompartir))}
                    onChange={setNumEntrantesCompartir}
                    options={[1, 2, 3]}
                  />
                </>
              )}
              {llevaPaella && (
                <>
                  <SegmentedControl label="Tamaño de paella" value={tipoPaella} onChange={setTipoPaella} options={["Auto", "Pequeña", "Mediana", "Grande"]} />
                  {/* Cuántas paelleras. En blanco = las que salen de la gente (una cada
                      30), que es como funcionaba antes; escribir un número manda sobre
                      la cuenta y arrastra paletas, difusores, trípodes y bombonas. */}
                  <div className="form-group controls-mini">
                    <span className="form-label">Nº de paellas</span>
                    <input
                      type="number"
                      className="form-input"
                      value={numPaellas || ""}
                      min="1"
                      placeholder={String(calcPaella(pax, tipoPaella, 0, evento).n)}
                      onChange={e => setNumPaellas(Math.max(0, parseInt(e.target.value) || 0))}
                    />
                    <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                      En blanco salen {calcPaella(pax, tipoPaella, 0, evento).n} por la gente
                    </span>
                  </div>
                </>
              )}
              {llevaCucharasPorcelana && evento !== "produccion" && (
                <div className="form-group controls-mini">
                  <span className="form-label">Canapés distintos en cuchara</span>
                  <CampoNumero valor={numCucharasPorcelana} onCambio={setNumCucharasPorcelana} />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>Una cuchara por persona y canapé</span>
                </div>
              )}
              {tieneFrituras && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº sartenes parisiene (frituras)</span>
                  <CampoNumero valor={numFrituras} onCambio={setNumFrituras} />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>Ajusta bombonas, difusor, trípode y espumadera</span>
                </div>
              )}
              {/* En producción la plancha va fija, así que el número se ofrece siempre;
                  en el resto, solo si la llevan. Cada plancha lleva su bombona. */}
              {(llevaPlanchaGas || evento === "produccion") && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº planchas de gas</span>
                  <CampoNumero valor={numPlanchasGas} onCambio={setNumPlanchasGas} />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>Cada plancha suma su bombona</span>
                </div>
              )}
              {llevaChillOut && (
                <div className="form-group controls-mini">
                  <span className="form-label">Nº chill out</span>
                  <CampoNumero valor={numChillOut} onCambio={setNumChillOut} />
                </div>
              )}
            </div>
          )}
          <hr />
          <div className="section-title" data-bloque="equipamiento"><IconoBloque bloque="equipamiento" />Equipamiento</div>
          <div className="equip-grid">
            {/* Las sillas se eligen en el bloque ALQUILERES (arriba, con las recogidas):
                según de quién sean hay que ir a buscarlas y devolverlas. */}
            <SegmentedControl label="Bandejas de servicio" value={tipoBandejas} onChange={setTipoBandejas} options={["Madera", "Plata", "Mixto"]} />
            <div className="equip-pareja">
              <div className="form-group">
                <span className="form-label">Madera extra</span>
                <input type="number" className="form-input" value={extraBandejasMadera || ""} placeholder="0" min="0" onChange={e => setExtraBandejasMadera(Math.max(0, parseInt(e.target.value) || 0))} />
              </div>
              <div className="form-group">
                <span className="form-label">Plata extra</span>
                <input type="number" className="form-input" value={extraBandejasPlata || ""} placeholder="0" min="0" onChange={e => setExtraBandejasPlata(Math.max(0, parseInt(e.target.value) || 0))} />
              </div>
            </div>
            {evento !== "produccion" && (
              <>
                <SegmentedControl label="Nevera" value={tipoNevera} onChange={setTipoNevera} options={["No lleva", "Mediana", "Grande"]} />
                <SegmentedControl label="Congelador" value={tipoCongelador} onChange={setTipoCongelador} options={["No lleva", "Mediana", "Grande"]} />
              </>
            )}
            {/* "No lleva" no necesita nada más: los tres generadores solo añaden horno
                cuando el valor es pequeño/grande/ambos, así que con cualquier otro
                valor no se carga ninguno. */}
            <SegmentedControl label="Horno" value={tipoHorno} onChange={setTipoHorno} options={["Pequeño", "Grande", "Ambos", "No lleva"]} />
            <SegmentedControl label="Cafetera" value={tipoCafetera} onChange={setTipoCafetera} options={["Nespresso", "Bar", "Grande"]} />
            {/* La temporada solo mueve bebida (cerveza, reparto de vino y tinto de
                verano), así que en producción no se ofrece: un rodaje no lleva alcohol. */}
            {evento !== "produccion" && (
              <SegmentedControl
                label={`Temporada${estacion === "auto" ? ` · ahora ${mesVerano ? "verano" : "invierno"}` : ""}`}
                value={estacion === "auto" ? "Auto" : (estacion === "verano" ? "Verano" : "Invierno")}
                onChange={v => setEstacion(v === "Auto" ? "auto" : v.toLowerCase())}
                options={["Auto", "Verano", "Invierno"]}
              />
            )}
            {/* Vajilla. El estilo del plato se elige en TODOS los tipos de evento
                (antes cumpleaños y producción solo tenían un interruptor). Donde se
                elige el estilo está también la opción "No llevan", en vez de un
                interruptor aparte, y principal y postre son independientes: se puede
                llevar postre sin principal y al revés. Los cubiertos siguen con
                interruptor porque casi siempre van. */}
            {evento !== "cumpleanos" && evento !== "produccion" && (
              <SegmentedControl label="Barbacoa" value={tipoBBQ} onChange={setTipoBBQ} options={["No lleva", "Pequeña", "Grande"]} />
            )}
            {/* Con barbacoa, cuántas de cada una de las del almacén. En blanco, la de
                siempre (una cada 60 pax del tamaño de arriba). */}
            {evento !== "cumpleanos" && evento !== "produccion" && tipoBBQ !== "No lleva" && (
              <div className="controls-row">
                {[
                  [BARBACOAS.ladrillo, barbacoasLadrillo, setBarbacoasLadrillo, "Grandes de ladrillo"],
                  [BARBACOAS.redonda, barbacoasRedondas, setBarbacoasRedondas, "Pequeñas redondas"],
                  [BARBACOAS.rectangular, barbacoasRectangular, setBarbacoasRectangular, "Pequeña rectangular"],
                ].map(([b, val, fn, lab]) => (
                  <div className="form-group controls-mini" key={lab}>
                    <span className="form-label">{lab}</span>
                    <input
                      type="number" className="form-input" min="0" placeholder="0" value={val ?? ""}
                      onChange={e => fn(e.target.value === "" ? null : Math.max(0, parseInt(e.target.value) || 0))}
                    />
                    <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                      {val > b.hay ? `Hay ${b.hay} en almacén: ${val - b.hay === 1 ? "falta 1" : `faltan ${val - b.hay}`}` : `Hay ${b.hay} en almacén`}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="equip-pareja">
              {/* Cuántos manteles lo sigue calculando la app por las mesas; aquí solo
                  se elige de cuáles. Vacío = el de siempre según el tipo de evento. */}
              <SegmentedControl
                label="Manteles"
                value={colorManteles || colorPorDefecto(evento)}
                onChange={setColorManteles}
                options={["Beige", "Negros", "Ambos"]}
              />
              {(colorManteles || colorPorDefecto(evento)) === "Ambos" && (
                <div className="form-group">
                  <span className="form-label">% BEIGE (el resto, negros)</span>
                  <input
                    type="number" className="form-input" min="0" max="100"
                    value={porcentajeBeige}
                    onChange={e => setPorcentajeBeige(Math.min(100, Math.max(0, parseInt(e.target.value, 10) || 0)))}
                  />
                </div>
              )}
            </div>
            <div className="equip-pareja">
              <SelectConOtro
                label="Estilo plato principal"
                value={llevaPlatos ? estiloPlatoPrincipal : "No llevan"}
                onChange={v => { if (v === "No llevan") setLlevaPlatos(false); else { setLlevaPlatos(true); setEstiloPlatoPrincipal(v); } }}
                options={["Blanco liso", "Relieve blanco", "Verde", "Metálico"]}
                opcionNinguna="No llevan"
              />
              <SelectConOtro
                label="Estilo plato postre"
                value={llevaPlatosPostre ? estiloPlatoPostre : "No llevan"}
                onChange={v => { if (v === "No llevan") setLlevaPlatosPostre(false); else { setLlevaPlatosPostre(true); setEstiloPlatoPostre(v); } }}
                options={["Blanco", "Verde", "Negro/gris"]}
                opcionNinguna="No llevan"
              />
            </div>
            {soloBandeja && (llevaPlatos || llevaPlatosPostre) && (
              <div className="equip-aviso">Con "Solo bandeja" la comida va toda en bandeja, así que los platos no se cargan aunque aquí tengan estilo elegido.</div>
            )}
            <SegmentedControl label="Cubiertos" value={llevaCubiertos ? "Llevan" : "No llevan"} onChange={v => setLlevaCubiertos(v === "Llevan")} options={["Llevan", "No llevan"]} />
            {/* Carpas es equipo estándar de rodaje (van con el resto del equipamiento,
                cantidades solas); en el resto de eventos es la excepción — fincas con
                nave o interior — así que ahí empieza apagado. El "No llevan" es para
                el sitio puntual que ya tiene sombra propia, en cualquiera de los dos
                casos. El generador, en cambio, sigue siendo solo de producción. */}
            {/* El generador está en ALQUILERES: siempre viene de SOS. Las carpas son
                nuestras (8 en almacén), así que su interruptor se queda aquí; si hacen
                falta más, se marcan como alquiler en ese bloque. */}
            {evento === "produccion" && (
              <SegmentedControl
                label="Aguas pequeñas"
                value={tipoAguaPequena || "Sin decir"}
                onChange={v => setTipoAguaPequena(v === "Sin decir" ? "" : v)}
                options={["Plástico", "Cartón", "Sin decir"]}
              />
            )}
            <SegmentedControl
              label="Carpas"
              value={llevaCarpas ? "Llevan" : "No llevan"}
              onChange={v => {
                setLlevaCarpas(v === "Llevan");
                carpasDeProduccionRef.current = false; // ya las ha decidido alguien a mano
                // Sin carpas no hay carpas que alquilar: se apaga también su recogida
                if (v !== "Llevan" && alquilaCarpas) {
                  setAlquilaCarpas(false);
                  sincronizaAlquiler("carpas", false);
                }
              }}
              options={["Llevan", "No llevan"]}
            />
            {/* Cuántas. Vacío = las que salen de la cuenta por pax; un número manda
                sobre ella, porque el sitio lo ha visto una persona y la cuenta no.
                Si pasa de las 8 del almacén, se dice aquí mismo cuántas alquilar. */}
            {llevaCarpas && (
              <div className="form-group">
                <span className="form-label">Nº DE CARPAS</span>
                <input
                  type="number"
                  className="form-input"
                  min="0"
                  placeholder={String(carpasRecomendadas(paxCarpas))}
                  value={numCarpas || ""}
                  onChange={e => {
                    const n = Math.max(0, parseInt(e.target.value, 10) || 0);
                    setNumCarpas(n);
                    // Lo que pase de lo que hay en almacén se alquila, con su recogida
                    const hayQueAlquilar = carpasPorAlquilar(n > 0 ? n : carpasRecomendadas(paxCarpas)) > 0;
                    if (hayQueAlquilar !== alquilaCarpas) {
                      setAlquilaCarpas(hayQueAlquilar);
                      sincronizaAlquiler("carpas", hayQueAlquilar, conceptoAlquiler("carpas"));
                    }
                  }}
                />
                {carpasPorAlquilar(numCarpas || carpasRecomendadas(paxCarpas)) > 0 && (
                  <span className="checkbox-sub">
                    Tenemos {CARPAS_EN_ALMACEN}: hay que alquilar {carpasPorAlquilar(numCarpas || carpasRecomendadas(paxCarpas))} a Support On Set
                  </span>
                )}
              </div>
            )}
            {/* Mobiliario de exterior, junto a las carpas. Sin fórmula propia (no hay
                un "uno cada X pax" fiable): la cantidad la pone quien ha visto el
                sitio, "—" hasta entonces, igual que otros items manuales de la app. */}
            <SegmentedControl
              label="Parabanes"
              value={llevaParabanes ? "Llevan" : "No llevan"}
              onChange={v => setLlevaParabanes(v === "Llevan")}
              options={["Llevan", "No llevan"]}
            />
            {llevaParabanes && (
              <div className="form-group">
                <span className="form-label">Nº DE PARABANES</span>
                <input
                  type="number"
                  className="form-input"
                  min="0"
                  value={numParabanes || ""}
                  onChange={e => setNumParabanes(Math.max(0, parseInt(e.target.value, 10) || 0))}
                />
              </div>
            )}
          </div>
        </div>
        )}

        </div>
        <div id="checklist-lista" className="checklist-main">

        {/* BUSCADOR + DESHACER */}
        <div className="animate-entrance search-row" style={{ animationDelay: "0.2s" }}>
          <BuscarMaterial filtro={filtro} setFiltro={setFiltro} />
          {historial.length > 0 && (
            <button className="btn btn-outline btn-deshacer" onClick={handleDeshacer} title="Deshace el último cambio manual (cantidad editada o item quitado)"><Undo2 size={14} /> Deshacer</button>
          )}
        </div>

        {/* AÑADIR ITEM PERSONALIZADO */}
        {!soloMarcar && (
        <div className={`config-card animate-entrance add-item-card${anadirAbierto ? " es-abierta" : ""}`} style={{ animationDelay: "0.22s" }}>
          {/* Solo en el móvil (ver .add-item-abrir): cuatro campos y un botón eran media
              pantalla entre el buscador y la primera categoría */}
          <button type="button" className="add-item-abrir" aria-expanded={anadirAbierto} onClick={() => setAnadirAbierto(v => !v)}>
            <ListPlus size={16} aria-hidden="true" /> Añadir un item a mano
            <ChevronDown size={16} aria-hidden="true" className={`add-item-flecha${anadirAbierto ? " es-abierta" : ""}`} />
          </button>
          <div className="add-item-row">
            <div className="form-group" style={{ flex: 2 }}>
              <span className="form-label">Añadir item personalizado</span>
              <input
                type="text"
                className="form-input"
                placeholder="Ej: Vela aromática"
                value={nuevoItemLabel}
                onChange={e => handleLabelItemManual(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAddItemManual()}
              />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <span className="form-label">Cantidad</span>
              <input
                type="text"
                className="form-input"
                placeholder="1"
                value={nuevoItemCantidad}
                onChange={e => setNuevoItemCantidad(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAddItemManual()}
              />
            </div>
            <div className="form-group add-item-categoria" style={{ flex: 2 }}>
              <span className="form-label">Categoría</span>
              <select
                className="form-select"
                value={nuevoItemCategoria || CATEGORIA_MANUAL}
                onChange={e => {
                  if (e.target.value === "__nueva__") {
                    setDialogo({
                      tipo: "prompt",
                      titulo: "Nueva categoría",
                      placeholder: "Ej: Atrezzo photocall",
                      textoConfirmar: "Crear",
                      onConfirm: (nueva) => { setNuevoItemCategoria(nueva); setCategoriaTocada(true); },
                    });
                    return;
                  }
                  setNuevoItemCategoria(e.target.value); setCategoriaTocada(true);
                }}
              >
                {categoriasDisponibles.map(c => <option key={c} value={c}>{c}</option>)}
                {nuevoItemCategoria && !categoriasDisponibles.includes(nuevoItemCategoria) && nuevoItemCategoria !== CATEGORIA_MANUAL && (
                  <option value={nuevoItemCategoria}>{nuevoItemCategoria}</option>
                )}
                <option value={CATEGORIA_MANUAL}>{CATEGORIA_MANUAL}</option>
                <option value="__nueva__">+ Nueva categoría…</option>
              </select>
            </div>
            <label className="add-item-alquiler-check" title="Marcar como alquiler proveedor (si no está incluido)">
              <input type="checkbox" checked={nuevoItemAlquiler} onChange={e => setNuevoItemAlquiler(e.target.checked)} />
              <Tag size={12} /> Alquiler proveedor
            </label>
            <button className="btn btn-navy-outline add-item-btn" onClick={handleAddItemManual} disabled={!nuevoItemLabel.trim()}>+ Añadir</button>
          </div>
        </div>
        )}

        {/* CATEGORÍAS */}
        {sinResultados && <SinMateriales filtro={filtro} setFiltro={setFiltro} />}
        {filtered.map((cat, idx) => {
          const isOpen = buscando || openCategories[cat.nombre] !== false;
          const posicion = checklist.findIndex(c => c.nombre === cat.nombre);
          return (
            <div key={cat.nombre} className={`category-section con-cat animate-entrance ${isOpen ? "is-open" : ""}`} style={{ animationDelay: `${0.25 + idx * 0.04}s`, ...estiloCategoria(cat.nombre) }}>
              <div className="category-header" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => !buscando && toggleCategory(cat.nombre)} onKeyDown={e => { if (!buscando && e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleCategory(cat.nombre); } }}>
                <span className="cat-name"><span className="cat-icon"><IconoCategoria nombre={cat.nombre} /></span><span className="cat-name-texto">{cat.nombre}</span></span>
                <span className="cat-count">
                  <button className="cat-edit-btn" onClick={e => { e.stopPropagation(); handleMoverCategoria(cat.nombre, -1); }} disabled={posicion === 0} title="Subir esta categoría" aria-label={`Subir la categoría ${cat.nombre}`}><ChevronUp size={13} /></button>
                  <button className="cat-edit-btn" onClick={e => { e.stopPropagation(); handleMoverCategoria(cat.nombre, 1); }} disabled={posicion === checklist.length - 1} title="Bajar esta categoría" aria-label={`Bajar la categoría ${cat.nombre}`}><ChevronDown size={13} /></button>
                  <button className="cat-edit-btn" onClick={e => { e.stopPropagation(); handleRenombrarCategoria(cat.nombre); }} title="Renombrar categoría" aria-label={`Renombrar categoría ${cat.nombre}`}><Pencil size={13} /></button>
                  {cat.items.length}<span className="arrow">▼</span>
                </span>
              </div>
              <div className="item-list-wrapper">
                <div className="item-list">
                  {cat.items.map(([label, qty, manualIdx, labelOriginal, esAlquilerManual, sufijo, unidadManual], i) => {
                    const keyId = `${cat.nombre}::${labelOriginal ?? label}`;
                    const editando = editandoNombre === keyId;
                    return (
                      <FilaItem
                        key={manualIdx !== null && manualIdx !== undefined ? `${keyId}::m${manualIdx}` : `${keyId}::${i}`}
                        categoria={cat.nombre}
                        label={label}
                        labelOriginal={labelOriginal}
                        displayQty={String(qty && qty.u ? qty.u : qty)}
                        manualIdx={manualIdx}
                        esAlquilerManual={esAlquilerManual}
                        sufijo={sufijo}
                        unidadManual={unidadManual}
                        pendiente={pendientes[keyId]}
                        editado={overridesManuales[keyId] !== undefined}
                        renombrado={manualIdx === undefined && nombresManuales[keyId] !== undefined}
                        editando={editando}
                        // Solo la fila que se está editando recibe estos dos: si los
                        // recibieran todas, escribir un nombre repintaría la lista entera
                        nombreTemporal={editando ? nombreTemporal : null}
                        alquilerTemporal={editando ? alquilerTemporal : null}
                        acciones={accionesFilaRef}
                        soloMarcar={soloMarcar}
                      />
                    );
                  })}
                  {(ocultosPorCategoria[cat.nombre] || []).length > 0 && (
                    <div className="items-quitados">
                      <span className="items-quitados-texto">
                        {ocultosPorCategoria[cat.nombre].length} item{ocultosPorCategoria[cat.nombre].length === 1 ? "" : "s"} quitado{ocultosPorCategoria[cat.nombre].length === 1 ? "" : "s"}
                        <em title={ocultosPorCategoria[cat.nombre].join(" · ")}>{ocultosPorCategoria[cat.nombre].join(" · ")}</em>
                      </span>
                      <button className="items-quitados-btn" onClick={() => handleRecuperarOcultos(cat.nombre)}>
                        <RotateCcw size={13} /> Recuperar
                      </button>
                    </div>
                  )}
                  {/* En el móvil ↑ ↓ ✎ van aquí, al pie: en la cabecera, junto a un nombre
                      largo, no cabían y la píldora bajaba a otra línea, así que unas
                      cabeceras salían mucho más altas que otras ("¿por qué una es más
                      grande que otra?", el dueño). En pantalla grande siguen arriba. */}
                  <div className="cat-pie-edicion">
                    <span className="cat-pie-texto">Categoría</span>
                    <button type="button" className="cat-pie-btn" onClick={() => handleMoverCategoria(cat.nombre, -1)} disabled={posicion === 0} aria-label={`Subir la categoría ${cat.nombre}`}><ChevronUp size={14} aria-hidden="true" /> Subir</button>
                    <button type="button" className="cat-pie-btn" onClick={() => handleMoverCategoria(cat.nombre, 1)} disabled={posicion === checklist.length - 1} aria-label={`Bajar la categoría ${cat.nombre}`}><ChevronDown size={14} aria-hidden="true" /> Bajar</button>
                    <button type="button" className="cat-pie-btn" onClick={() => handleRenombrarCategoria(cat.nombre)} aria-label={`Renombrar categoría ${cat.nombre}`}><Pencil size={13} aria-hidden="true" /> Renombrar</button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        </div>
        </div>
      </div>
    </>
  );
}
