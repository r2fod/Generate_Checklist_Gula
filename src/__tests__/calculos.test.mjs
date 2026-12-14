// Pruebas UNITARIAS de los números de la bebida. Sin navegador y sin React: entra un
// número, sale un número, y tarda milisegundos.
//
//   node src/__tests__/calculos.test.mjs
//
// Existen por una razón concreta. Los tres fallos de cálculo que aparecieron —la
// cerveza que BAJABA al poner media hora de barra, las champaneras fijas a 4 y el agua
// de rodaje a 3,5 botellas— se cazaron levantando un navegador entero para cada
// comprobación, con una vuelta de dos minutos. Aquí la vuelta es instantánea, así que
// se puede barrer el rango completo en vez de mirar un caso suelto: es justo lo que
// destapó lo de la cerveza, que en un caso aislado no se ve.
//
// Lo que NO va aquí: nada que dependa de pantalla, de estado o de la nube. Eso vive en
// app.test.mjs (navegador) y en sincronizacion.test.mjs.
import {
  calcBebidas, calcDestilados, calcCristaleria, champaneras,
  terciosConBarril, conMargen, bateas, BATEA, calcBandejas,
  BOTELLAS_AGUA_POR_PAX, RESPALDO_TERCIOS_CON_BARRIL, RENDIMIENTO_BARRIL,
  calcHielo, KG_POR_TAXI, KG_POR_BOLSA, taxisDeHielo, calcMesasCalientes, calcMesasAltas,
  ponFactoresHielo, leerFactoresHielo, factoresHieloCambiados, conFactorHielo, factorHieloDe,
} from "../calculos.js";
import { sanearEstado, CAMPOS_VIGILADOS, cambiosDeCantidad } from "../estado.js";
import { queAvisoToca, yaEsApp, estaSilenciado, DIAS_SILENCIO } from "../formulario/instalar.js";
import { codigoDeTexto, direccionConCodigo, leerGuardado, guardar } from "../formulario/codigo.js";
import { saneaEquipo, personaDeTexto, disponiblesEn, saneaLista, mezclaApuntes, choques, estadoDesdeApunte, apuntesPorPromover, checklistsPorCrear, numeraRepetidos, aVistaProxima, idDeApunte, idLibre, recordarTitulosAnteriores, renombresPendientes, renombrarEnArchivo, enlazarRenombre, destinoActual } from "../calendario/apuntes.js";
import { sugerenciasDeLimpieza, grupoDeLista } from "../calendario/limpieza.js";
import { filtrarMaterial } from "../busqueda-material.js";
import assert from "node:assert/strict";
import { nucleoDeTitulo } from "../texto.js";
import { personalNecesario, horasEntre, resumenAsignados, personalQueFalta, saneaAsignados,
  PAX_POR_CAMARERO, saneaRatios, ponRatios, leerRatios, ratiosCambiados } from "../personal.js";
import { MODOS, enlaceDeLaUrl, direccionDelCalendario, enlacesDeCalendario, enlaceCorto } from "../calendario/enlace.js";
import { mesasComensales, lineasDeMesas, mesasParaVestir, tipoMesaValido, TIPOS_MESA, TIPO_MESA_POR_DEFECTO } from "../mesas.js";
import { leerPrecios, guardarPrecios, fusionarPreciosNube, parsePreciosPegados } from "../precios.js";
import { BEBIDAS, CLAVES_BEBIDA, TIPOS_BEBIDA, RATIOS_BEBIDA, FACTOR_NEUTRO,
  saneaFactores, ponFactores, leerFactores, factorDe, factoresDeTipo, conFactor,
  esFactorValido, cuantosAjustados } from "../bebida.js";
import { calibracionBebida, calibracionHielo, calibracionComida, calibracionPersonal,
  catsDeEventoGuardado } from "../calibracion.js";
import { saneaFactoresCristaleria, ponFactoresCristaleria, factorCristaleria,
  esFactorValido as esFactorCristaleriaValido } from "../cristaleria.js";
import { menusEspeciales, totalMenusEspeciales, alergiasDeLasNotas, categoriaMenusEspeciales } from "../menus-especiales.js";
import { escaletaDelEvento, resumenEscaleta, MARGEN_ANTES_MIN, VIAJE_POR_DEFECTO_MIN } from "../escaleta.js";
import { estimarTiemposCarga } from "../tiempos-carga.js";
import { buildChecklist, GASTROS_MINIMO } from "../checklist-generadores.js";
import { envaseSegunCantidad, unidadPorDefecto, fmtCantidadCompleta, cajaSizeDe } from "../checklist-format.js";
import { esConsumible } from "../consumibles.js";
import { aISO, hoyISO, enDiasISO, diaDeMs } from "../fecha.js";
import { sinTildes, limpiaTexto, claveDeTexto } from "../texto.js";
import { leerTexto, guardarTexto, leerJSON, guardarJSON, borrar as borrarDelAlmacen } from "../almacen.js";
import { aplicarTemaInicial } from "../tema.js";
import { apunta, leerDiario, borrarDiario, comoTexto, sinDatosPersonales, SUCESOS, MAX_APUNTES } from "../diario.js";
import { disponiblesEn as disponiblesEnApuntes } from "../calendario/apuntes.js";
import { PERSONAS_POR_PAELLA, paellasPorPax, calcPaella } from "../paella.js";
import { ponFactoresComida, leerFactoresComida, conFactorComida } from "../comida.js";
import { SECTOR, compararRatios, comprobarBebidaSector, factorMinimoSector, comprobarCambioBrusco } from "../asistente/sector.js";
import { CAMBIOS, ultimoCambio } from "../cambios.js";
import { ANCHO, ALTO, ITERACIONES, estadoInicial, paso, bordesDe } from "../asistente/grafoFisica.js";
import { readFileSync, readdirSync, statSync } from "node:fs";

let pasan = 0;
const fallos = [];
const ok = (cond, msg) => {
  if (cond) { pasan++; console.log(`  ✅ ${msg}`); }
  else { fallos.push(msg); console.log(`  ❌ ${msg}`); }
};

// Los dos buscadores conservan la identidad original de cada fila.
const cafeDePrueba = ["Café molido", 2, undefined, "Café"];
const listaDeBusqueda = [{ nombre: "Bebidas", items: [cafeDePrueba, ["Agua", 1]] }];
assert.equal(filtrarMaterial(listaDeBusqueda, "   MOLIDO   cafe  ")[0].items[0], cafeDePrueba);
assert.equal(filtrarMaterial(listaDeBusqueda, "   "), listaDeBusqueda);
assert.deepEqual(filtrarMaterial(listaDeBusqueda, "té verde"), []);
assert.equal(listaDeBusqueda[0].items.length, 2);


// Comprueba que una cantidad NUNCA baja al subir las horas. Los cálculos por tramos
// con topes y suelos son justo donde se cuelan estos saltos, y mirando un caso suelto
// no se ven: hay que recorrer la curva.
const noBaja = (nombre, valores) => {
  for (let i = 1; i < valores.length; i++) {
    const [h0, a] = valores[i - 1], [h1, b] = valores[i];
    if (b < a) return `${nombre}: ${h0}h→${a} pero ${h1}h→${b}`;
  }
  return null;
};

console.log("\n══ Los helpers de siempre ══");
{
  ok(conMargen(100) === 110, "el margen de seguridad es un 10% redondeado hacia arriba (100 → 110)");
  ok(conMargen(0) === 0, "y sobre cero no inventa nada");
  // La coma flotante hacía que 100 * 1.1 diera 110.00000000000001 y el redondeo se
  // llevara una unidad de más justo cuando la cuenta caía redonda. Se comprueba en el
  // rango entero, que es donde se nota.
  {
    const deMas = [];
    for (let n = 0; n <= 500; n++) if (conMargen(n) !== Math.ceil(n * 11 / 10)) deMas.push(n);
    ok(deMas.length === 0, `y no se cuela una unidad de más por la coma flotante (0-500)`);
    ok(conMargen(10) === 11 && conMargen(20) === 22 && conMargen(200) === 220,
      "las cuentas redondas salen redondas (10→11, 20→22, 200→220)");
  }
  ok(bateas(50, 25) === 2 && bateas(51, 25) === 3, "las bateas se redondean hacia arriba (51 de 25 → 3)");
  ok(BATEA.vino === 25 && BATEA.cava === 36, "cada tipo de copa tiene su tamaño de batea");
}

console.log("\n══ Cerveza: las horas no pueden restar ══");
{
  const cerveza = (h) => calcBebidas(100, h, true, false).cerveza;
  const curva = [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 12].map(h => [h, cerveza(h)]);
  const mal = noBaja("cerveza", curva);
  ok(!mal, `subir las horas nunca baja la cerveza${mal ? ` → ${mal}` : ` (${curva.map(([h, v]) => `${h}h:${v}`).join(" ")})`}`);

  // El caso exacto que falló: un evento sin barra lleva la cerveza de la comida, y eso
  // se resolvía llamando con un 2 fijo. Media hora de barra caía por debajo de ese 2.
  ok(cerveza(0.5) >= cerveza(0),
    `media hora de barra no pide menos que no tener barra (${cerveza(0)} → ${cerveza(0.5)})`);
  ok(cerveza(0) === cerveza(2),
    `sin barra se calcula como 2 horas, que es el suelo (${cerveza(0)})`);
  ok(cerveza(8) > cerveza(4) && cerveza(8) === cerveza(12),
    `sube con barras más largas (4h:${cerveza(4)} → 8h:${cerveza(8)}) y de 8h en adelante se estabiliza (${cerveza(12)})`);
  ok(cerveza(4) % 24 === 0, `siempre en cajas de 24 (${cerveza(4)})`);

  // Mover las horas de cóctel y de copas mueve las bebidas frías y el hielo
  const bCoctelCorto = calcBebidas(100, 5, true, false, false, 4); // 1h cóctel + 4h copas
  const bCoctelLargo = calcBebidas(100, 7, true, false, false, 4); // 3h cóctel + 4h copas
  ok(bCoctelLargo.vinoBlanco + bCoctelLargo.vinoTinto > bCoctelCorto.vinoBlanco + bCoctelCorto.vinoTinto
    && bCoctelLargo.tintoVerano > bCoctelCorto.tintoVerano
    && bCoctelLargo.vermutRojo > bCoctelCorto.vermutRojo
    && bCoctelLargo.cocaNormal > bCoctelCorto.cocaNormal
    && bCoctelLargo.hieloKg > bCoctelCorto.hieloKg,
    "subir las horas de cóctel sube vino, tinto de verano, vermut, refrescos y hielo");
  const bCopasLargas = calcBebidas(100, 8, true, false, false, 6); // 2h cóctel + 6h copas
  const bCopasCortas = calcBebidas(100, 4, true, false, false, 2); // 2h cóctel + 2h copas
  ok(bCopasLargas.cerveza > bCopasCortas.cerveza
    && bCopasLargas.cocaNormal > bCopasCortas.cocaNormal
    && bCopasLargas.tonica > bCopasCortas.tonica
    && bCopasLargas.hieloKg > bCopasCortas.hieloKg,
    "subir las horas de copas sube cerveza, refrescos, tónica y hielo");
  // Las horas de copas pesan más en el hielo que las de cóctel, y barras extra / corners suman su cama de hielo
  ok(calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 4 }).kg > calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 1 }).kg,
    "a igual duración total (6h), más horas de copas piden más hielo que más horas de cóctel");
  ok(calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 4, numBarras: 3 }).kg > calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 4, numBarras: 1 }).kg
    && calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 4, numCorners: 2 }).kg > calcHielo(100, { mesVerano: true, horasBarra: 6, horasCopas: 4, numCorners: 0 }).kg,
    "cada barra extra y cada corner frío suman hielo para sus cubetas y champaneras");

  // En verano se bebe más cerveza que en invierno, a igualdad de todo lo demás
  ok(calcBebidas(100, 4, true, false).cerveza > calcBebidas(100, 4, false, false).cerveza,
    "en verano entra más cerveza que en invierno");

  // Los ratios los dicta quien lleva los eventos, no los manuales: 3 tercios por pax
  // en verano y 2 en invierno. Van por encima del rango del sector (1,5-2) a propósito.
  // Se fijan aquí para que no se muevan sin que nadie se entere: un cambio de ratio es
  // dinero en cerveza que sobra o una boda de agosto que se queda seca.
  const verano = calcBebidas(100, 4, true, false).cerveza;
  const invierno = calcBebidas(100, 4, false, false).cerveza;
  ok(verano === 312, `100 pax con 4h de barra en verano: ${verano} tercios (${verano / 24} cajas, ~3/pax)`);
  ok(invierno === 192, `y en invierno: ${invierno} tercios (${invierno / 24} cajas, ~2/pax)`);
  // Que el ratio se mantenga a cualquier tamaño, no solo en el caso de 100
  const fuera = [];
  for (const pax of [40, 65, 150, 200, 300, 500]) {
    for (const [esVerano, ratio] of [[true, 3], [false, 2]]) {
      const t = calcBebidas(pax, 4, esVerano, false).cerveza;
      // Media caja de margen por el redondeo a cajas de 24
      if (Math.abs(t - pax * ratio) > 12) fuera.push(`${pax}pax ${esVerano ? "verano" : "invierno"}: ${t} (esperado ~${pax * ratio})`);
    }
  }
  ok(fuera.length === 0,
    `y el ratio se mantiene a cualquier tamaño${fuera.length ? ` → ${fuera.slice(0, 4).join(" · ")}` : " (12 combinaciones)"}`);
}

console.log("\n══ Red Bull: eso sí es de la barra ══");
{
  ok(calcBebidas(100, 0, true, false).redbull === 0,
    "sin barra no va ni uno");
  ok(calcBebidas(100, 0.5, true, false).redbull > 0,
    "con barra, aunque sea media hora, ya va");
}

console.log("\n══ Tónica: solo con barra de COPAS ══");
{
  // La tónica es mezcla de ginebra. Salían 8 botellas sin barra ninguna y 11 con solo
  // cóctel, porque el mínimo de 6 se aplicaba siempre y las horas que miraba eran las
  // TOTALES. En el aperitivo se sirve vermut, cerveza y refresco; ginebra no.
  const tonica = (total, copas) => calcBebidas(100, total, true, false, false, copas).tonica;
  ok(tonica(0, 0) === 0, "sin barra ninguna no va ni una botella");
  ok(tonica(3, 0) === 0, "y con solo cóctel tampoco, que ahí no se sirve ginebra");
  ok(tonica(4, 4) > 0, "con barra de copas sí");
  ok(tonica(8, 5) > tonica(4, 4),
    `y una barra más larga pide más (${tonica(4, 4)} → ${tonica(8, 5)})`);
  // Media hora de copas ya cuenta: el mínimo de 6 botellas es de compra, no de consumo
  ok(tonica(0.5, 0.5) >= 6, `media hora de copas ya lleva el mínimo de compra (${tonica(0.5, 0.5)})`);
  // Quien llame sin el dato de copas sigue viendo lo de siempre: no se rompe nada
  ok(calcBebidas(100, 4, true, false).tonica > 0,
    "y llamando sin decir las horas de copas se comporta como antes");
}

console.log("\n══ Destilados: solo dependen de las copas ══");
{
  const gin = (h) => calcDestilados(100, h).ginebraPremium;
  const curva = [1, 2, 3, 4, 5, 6, 7, 8, 10, 14].map(h => [h, gin(h)]);
  const mal = noBaja("ginebra", curva);
  ok(!mal, `más horas de copas nunca piden menos ginebra${mal ? ` → ${mal}` : ""}`);
  ok(gin(7) === gin(10) && gin(10) === gin(14),
    `y de 7h en adelante se estabiliza (${gin(7)})`);
  ok(gin(8) > gin(4), `pero hasta ahí sí sube (4h:${gin(4)} → 8h:${gin(8)})`);

  // Los licores que se piden fijos no escalan con nada
  const d4 = calcDestilados(100, 4), d200 = calcDestilados(400, 8);
  ok(d4.mistela === d200.mistela && d4.baileys === d200.baileys,
    "los licores de curiosidad van fijos, no escalan con la gente ni con las horas");
  ok(d4.ballantines >= 2 && calcDestilados(10, 1).ballantines >= 2,
    "y los que se compran de dos en dos nunca bajan de dos");
}

console.log("\n══ Destilados: el reparto del sector (40/30/20/10) ══");
{
  // Referencia de barra libre española: 40% ginebra, 30% ron, 20% whisky, 10% vodka.
  // La ginebra iba por encima y se dejó; ron, whisky y vodka se subieron hasta cuadrar.
  // Este test es el que impide que un retoque suelto vuelva a descuadrar el reparto.
  const reparto = (pax, h) => {
    const d = calcDestilados(pax, h);
    const gin = d.ginebraPremium + d.ginebraSabor;
    const ron = d.ron + d.ronBlanco + d.barcelo;   // Bacardí + Negrita + Barceló
    const total = gin + ron + d.ballantines + d.vodka;
    return { gin, ron, whisky: d.ballantines, vodka: d.vodka, total };
  };
  const OBJETIVO = { gin: 40, ron: 30, whisky: 20, vodka: 10 };
  // Margen de 3 puntos: son botellas enteras, el redondeo no da para más fino. Y solo
  // se comprueba en pedidos con cuerpo (10+ botellas de ginebra): en un evento chico
  // los mínimos de 2 botellas mandan sobre el ratio, y eso es a propósito — antes se
  // queda uno con dos botellas de vodka de sobra que sin vodka a media boda.
  const fuera = [];
  let comprobadas = 0;
  for (const pax of [65, 80, 100, 150, 200, 300]) {
    for (const h of [2, 4, 6]) {
      const r = reparto(pax, h);
      if (r.gin < 10) continue;
      comprobadas++;
      for (const k of Object.keys(OBJETIVO)) {
        const pct = Math.round((r[k] / r.total) * 100);
        if (Math.abs(pct - OBJETIVO[k]) > 3) fuera.push(`${pax}pax ${h}h ${k}=${pct}% (esperado ${OBJETIVO[k]}%)`);
      }
    }
  }
  ok(fuera.length === 0,
    `en pedidos con cuerpo el reparto cuadra con el sector${fuera.length ? ` → ${fuera.slice(0, 4).join(" · ")}` : ` (${comprobadas} combinaciones)`}`);

  const cien = reparto(100, 4);
  ok(cien.gin === 17 && cien.ron === 13 && cien.whisky === 8 && cien.vodka === 4,
    `100 pax y 4h de copas: ginebra ${cien.gin}, ron ${cien.ron}, whisky ${cien.whisky}, vodka ${cien.vodka}`);

  // El ajuste solo podía SUBIR: si alguna de las tres bajase respecto a lo que había,
  // saldríamos cortos en un evento ya presupuestado. Se fijan los mínimos de antes.
  const antes = (pax, h) => {
    const f = Math.min(1.75, h / 4);
    const r = (b) => Math.max(1, Math.round(b * f)), r2 = (b) => Math.max(2, Math.round(b * f));
    return { ron: r(pax / 60) + r2(pax / 50) + r2(pax / 16), whisky: r2(pax / 16), vodka: r(pax / 40) };
  };
  const bajadas = [];
  for (const pax of [10, 30, 50, 65, 80, 100, 150, 200, 300, 500]) {
    for (const h of [0, 1, 2, 4, 6, 8, 12]) {
      const a = antes(pax, h), d = reparto(pax, h);
      for (const k of ["ron", "whisky", "vodka"]) {
        if (d[k] < a[k]) bajadas.push(`${pax}pax ${h}h ${k}: ${a[k]} → ${d[k]}`);
      }
    }
  }
  ok(bajadas.length === 0,
    `y ron, whisky y vodka solo suben, nunca bajan de lo que ya se pedía${bajadas.length ? ` → ${bajadas.slice(0, 4).join(" · ")}` : " (70 combinaciones)"}`);
}

console.log("\n══ Cristalería ══");
{
  const copas = (hp) => calcCristaleria(100, hp, false, false, false);
  // El vino, el agua y el cava NO miran las horas de barra, y esto es lo que se
  // comprueba. Antes se multiplicaban por un factor de horas y dos bodas iguales de 100
  // personas —mismo vino, misma comida— salían con 500 y con 200 copas según si había
  // barra de copas detrás. Se bebe el mismo vino en las dos.
  //
  // La prueba de antes decía "más horas nunca piden MENOS copas de vino". Con el
  // cálculo de ahora esa frase es cierta pase lo que pase (la cifra es constante), así
  // que no comprobaba nada: pasaría igual si el vino se calculara mal. Ahora se exige
  // que sea la MISMA cifra, que es lo que de verdad se decidió.
  const porHoras = [0, 2, 4, 5, 8, 12].map(h => [h, copas(h).vino.u]);
  const distintas = porHoras.filter(([, v]) => v !== porHoras[0][1]);
  ok(distintas.length === 0,
    `las copas de vino no cambian con las horas de barra: ${porHoras.map(([h, v]) => `${h}h:${v}`).join(" ")}`);
  ok(copas(0).vino.u > 0, "sin barra siguen haciendo falta copas: se come y se bebe igual");
  ok(copas(5).cubata.u > copas(0).cubata.u,
    "los vasos de cubata sí crecen con la barra de copas");
  ok(copas(0).cubata.u === 0, "sin copas no se llevan vasos de cubata");
  ok(copas(2).vino.u % BATEA.vino === 0,
    "las copas se piden por bateas completas, que es como se transportan");
  // Doble servicio dobla la cristalería de mesa
  const normal = copas(5), doble = calcCristaleria(100, 5, true, false, false);
  ok(doble.vino.u > normal.vino.u, "el doble servicio dobla las copas de mesa");
  // El brindis sube las copas de cava de 1 a 1,5 por cabeza (todos cogen copa a la vez).
  // Cifras exactas: 110 con margen → 144 en bateas de 36; 165 → 180.
  const conBrindis = calcCristaleria(100, 5, false, true, false);
  ok(normal.cava.u === 144 && conBrindis.cava.u === 180,
    `y el brindis sube las de cava a 1,5 por cabeza (${normal.cava.u} → ${conBrindis.cava.u})`);
  ok(normal.chupito === null && calcCristaleria(100, 5, false, false, true).chupito !== null,
    "los vasos de chupito solo salen si hay entrante de chupito");

  // dobleCopa también acepta un objeto {vino, agua, cava}: un flag por tipo, para
  // "primero + segundo" con doblado granular editable (task #26). El booleano de
  // siempre sigue funcionando igual (probado arriba) — esto es aditivo.
  const soloVino = calcCristaleria(100, 5, { vino: true, agua: false, cava: false }, false, false);
  ok(soloVino.vino.u > normal.vino.u && soloVino.agua.u === normal.agua.u,
    "granular de verdad: solo el vino dobla, el agua se queda igual");
  const soloCava = calcCristaleria(100, 5, { vino: false, agua: false, cava: true }, false, false);
  ok(soloCava.cava.u > normal.cava.u,
    "y la cava SÍ puede doblar con el objeto — con el booleano de siempre, nunca podía");
  const ningunoDobla = calcCristaleria(100, 5, { vino: false, agua: false, cava: false }, false, false);
  ok(ningunoDobla.vino.u === normal.vino.u && ningunoDobla.agua.u === normal.agua.u && ningunoDobla.cava.u === normal.cava.u,
    "objeto con todo a false es exactamente el comportamiento de siempre, sin doblar nada");
}

console.log("\n══ Factores de cristalería (cristaleria.js) ══");
{
  // No es que "se comporten igual" por casualidad: es LA MISMA función, compartida
  // por factorAjuste.js. Si esto fallara, alguien habría vuelto a copiar el rango en
  // vez de importarlo, y los dos podrían acabar diciendo cosas distintas sin que se
  // notara hasta que alguien pusiera un 0,25 y colara por un lado y no por el otro.
  ok(esFactorCristaleriaValido === esFactorValido,
    "esFactorValido de cristalería y de bebida son la misma función, no una copia");
  ok(esFactorCristaleriaValido(1) && !esFactorCristaleriaValido(0.1) && !esFactorCristaleriaValido(5),
    "el rango válido es 0,3-2, igual que bebida");
  ok(Object.keys(saneaFactoresCristaleria({ vino: 0.8, unicornio: 2 })).join() === "vino",
    "una clave que no existe se descarta, no se cuela");
  ok(factorCristaleria({}, "vino") === FACTOR_NEUTRO, "sin tocar nada, el factor es neutro (1)");

  // El efecto real: con el factor a 1 (de partida) el número tiene que ser EXACTAMENTE
  // el mismo de siempre — la prueba de arriba ya fija 144 copas de cava para 100 pax,
  // sin brindis, 5h. Si esto cambiara, cualquiera que no haya tocado el ajuste vería
  // su camión cambiar de un día para otro sin haber pedido nada.
  const sinTocar = calcCristaleria(100, 5, false, false, false);
  ok(sinTocar.cava.u === 144, "de partida, calcCristaleria da lo de siempre");

  ponFactoresCristaleria({ cava: 0.5 });
  const conFactorBajo = calcCristaleria(100, 5, false, false, false);
  ok(conFactorBajo.cava.u < sinTocar.cava.u,
    `con el factor de cava a la mitad, salen menos copas de cava (${sinTocar.cava.u} → ${conFactorBajo.cava.u})`);
  ok(conFactorBajo.vino.u === sinTocar.vino.u,
    "y el vino no se toca: cada clave de cristalería es su propio ajuste");

  ponFactoresCristaleria({});   // se dejan como estaban para el resto de la batería
}

console.log("\n══ Champaneras ══");
{
  ok(champaneras(40) === 2 && champaneras(100) === 3 && champaneras(150) === 4 && champaneras(200) === 5,
    `2 de mínimo y una más por cada 50 (40:${champaneras(40)} 100:${champaneras(100)} 150:${champaneras(150)} 200:${champaneras(200)})`);
  ok(champaneras(0) === 2 && champaneras(1) === 2,
    "nunca bajan de 2, ni en un evento sin gente puesta todavía");
  const curva = [0, 20, 40, 60, 100, 150, 200, 300, 500].map(p => [p, champaneras(p)]);
  ok(!noBaja("champaneras", curva), "y más gente nunca pide menos");
}

console.log("\n══ Barril y tercios ══");
{
  // 192 tercios = 63,4 L. Un barril de 50L rinde 42,5 útiles.
  ok(terciosConBarril(192, 0, 1) === 192,
    `sin barril se llevan todos los tercios (${terciosConBarril(192, 0, 1)})`);
  ok(terciosConBarril(192, 50, 1) === 72,
    `un barril de 50L descuenta lo suyo (${terciosConBarril(192, 50, 1)})`);
  ok(terciosConBarril(192, 30, 1) === 120,
    `y uno de 30L descuenta menos (${terciosConBarril(192, 30, 1)})`);
  ok(terciosConBarril(192, 50, 2) === RESPALDO_TERCIOS_CON_BARRIL
    && terciosConBarril(192, 50, 5) === RESPALDO_TERCIOS_CON_BARRIL,
    `por muchos barriles que se lleven quedan ${RESPALDO_TERCIOS_CON_BARRIL} de respaldo: si el tirador falla, cero es quedarse sin cerveza`);
  ok(terciosConBarril(0, 0, 1) === 0, "y sin cerveza que llevar, no se inventa ninguna");
  ok(RENDIMIENTO_BARRIL === 0.85, "el barril se cuenta al 85%: espuma, purgado y el culo que no sale");
  // Más barriles nunca pueden pedir MÁS tercios
  const curva = [0, 1, 2, 3, 4].map(n => [n, terciosConBarril(192, 50, n)]);
  for (let i = 1; i < curva.length; i++) {
    if (curva[i][1] > curva[i - 1][1]) { ok(false, `añadir barriles no puede subir los tercios (${JSON.stringify(curva)})`); break; }
    if (i === curva.length - 1) ok(true, `añadir barriles solo baja los tercios (${curva.map(([n, v]) => `${n}:${v}`).join(" ")})`);
  }
}

console.log("\n══ El agua de un rodaje ══");
{
  const cajas = (pax, verano) => Math.max(1, Math.ceil(pax * BOTELLAS_AGUA_POR_PAX[verano ? "verano" : "invierno"] / 35));
  ok(BOTELLAS_AGUA_POR_PAX.verano > BOTELLAS_AGUA_POR_PAX.invierno,
    `en verano se bebe más agua que en invierno (${BOTELLAS_AGUA_POR_PAX.verano} vs ${BOTELLAS_AGUA_POR_PAX.invierno})`);
  ok(cajas(30, true) === 6 && cajas(30, false) === 4,
    `30 personas: 6 cajas en verano, 4 en invierno (${cajas(30, true)}/${cajas(30, false)})`);
  ok(cajas(90, true) === 17, `y tres días de 30 piden el triple (${cajas(90, true)})`);
  ok(BOTELLAS_AGUA_POR_PAX.verano * 0.33 >= 2,
    `en verano son al menos 2 litros por cabeza y día (${(BOTELLAS_AGUA_POR_PAX.verano * 0.33).toFixed(1)} L)`);
}

console.log("\n══ Bandejas ══");
{
  const b = (pax, opts) => calcBandejas(pax, opts);
  ok(b(100, {}).pasar === 5, `las de pasar comida van por gente (100 → ${b(100, {}).pasar})`);
  ok(b(0, {}).pasar === 2 && b(5, {}).pasar === 2, "con 2 de mínimo, que algo se pasa siempre");
  ok(b(100, { soloBandeja: true }).pasar > b(100, {}).pasar,
    "si el servicio es entero en bandeja hacen falta más");
  // El tipo elegido suma sobre las de pasar
  ok(b(100, { tipoBandejas: "Madera" }).madera > b(100, { tipoBandejas: "Madera" }).plata,
    "eligiendo madera salen más de madera que de plata");
  ok(b(100, { tipoBandejas: "Plata" }).plata > b(100, { tipoBandejas: "Plata" }).madera,
    "y al revés con la plata");
  ok(b(100, { tipoBandejas: "Mixto" }).madera === b(100, { tipoBandejas: "Mixto" }).plata,
    "en mixto van las mismas de cada");
  ok(b(100, { extraMadera: 7 }).madera === b(100, {}).madera + 7,
    "y lo que se añada a mano se suma tal cual");
  const curva = [0, 20, 50, 100, 200, 400].map(p => [p, b(p, {}).pasar]);
  ok(!noBaja("bandejas", curva), "más gente nunca pide menos bandejas");
}

console.log("\n══ Casos límite: nada puede salir en negativo ni en NaN ══");
{
  const raros = [];
  for (const pax of [0, 1, 7, 1000]) {
    for (const h of [0, 0.5, 4, 24]) {
      const b = calcBebidas(pax, h, true, false);
      const c = calcCristaleria(pax, h / 2, false, false, false);
      const d = calcDestilados(pax, h);
      for (const [nombre, valor] of [...Object.entries(b), ...Object.entries(d)]) {
        if (typeof valor === "number" && (isNaN(valor) || valor < 0)) raros.push(`${nombre}=${valor} (pax ${pax}, ${h}h)`);
      }
      for (const [nombre, v] of Object.entries(c)) {
        if (v && (isNaN(v.u) || v.u < 0)) raros.push(`copas ${nombre}=${v.u} (pax ${pax}, ${h}h)`);
      }
    }
  }
  ok(raros.length === 0, `ninguna cantidad sale negativa ni inválida${raros.length ? ` → ${raros.slice(0, 5).join(" · ")}` : " (16 combinaciones)"}`);
}


console.log("\n══ Sanear el estado que entra ══");
{
  // Un campo con el tipo equivocado tumbaba la app al dibujar, y como el estado se
  // guarda, recargar volvía a tumbarla: se quedaba uno fuera sin salida.
  ok(JSON.stringify(sanearEstado({ evento: "boda", pax: 100 })) === JSON.stringify({ evento: "boda", pax: 100 }),
    "un estado bueno pasa entero, sin tocar nada");
  const roto = sanearEstado({ evento: "boda", pax: 100, recogidas: "esto no es una lista" });
  ok(roto.recogidas === undefined && roto.evento === "boda" && roto.pax === 100,
    "una lista que llega como texto se descarta, y el resto del evento se salva");
  ok(sanearEstado({ checkeados: [1, 2, 3] }).checkeados === undefined,
    "un mapa que llega como lista también se descarta");
  ok(sanearEstado({ preparados: 7 }).preparados === undefined,
    "y un mapa que llega como número");
  ok(sanearEstado({ recogidas: [] }).recogidas !== undefined
    && sanearEstado({ checkeados: {} }).checkeados !== undefined,
    "pero una lista vacía y un mapa vacío son válidos: no se tiran");
  // Lo que no vigila no se toca: un campo de una versión futura no se puede perder
  ok(sanearEstado({ campoQueAunNoExiste: "algo" }).campoQueAunNoExiste === "algo",
    "los campos que no vigila pasan tal cual, que mañana puede haber otros");
  // Y la entrada basura no revienta
  for (const basura of [null, undefined, "texto", 42, [1, 2]]) {
    const r = sanearEstado(basura);
    if (r === null || typeof r !== "object" || Array.isArray(r)) { ok(false, `sanearEstado(${JSON.stringify(basura)}) no devuelve un objeto`); break; }
  }
  ok(true, "y con basura de entrada (null, texto, número, lista) devuelve un objeto vacío, no un error");
  // Todos los campos vigilados están cubiertos por uno de los dos tipos
  ok(CAMPOS_VIGILADOS.LISTAS.length >= 6 && CAMPOS_VIGILADOS.MAPAS.length >= 13,
    `vigila ${CAMPOS_VIGILADOS.LISTAS.length} listas y ${CAMPOS_VIGILADOS.MAPAS.length} mapas`);
  // Las unidades puestas a mano son un mapa más: una lista ahí rompería la checklist
  ok(!("unidadesManuales" in sanearEstado({ unidadesManuales: ["cajas"] }))
    && sanearEstado({ unidadesManuales: { "Bebidas::Nestea": "packs" } }).unidadesManuales["Bebidas::Nestea"] === "packs",
    "las unidades puestas a mano se vigilan: un mapa pasa, una lista se tira");
  // Y lo que falta por preparar, igual
  ok(!("pendientes" in sanearEstado({ pendientes: "faltan 3" }))
    && sanearEstado({ pendientes: { "Bebidas::Nestea": { faltan: "3" } } }).pendientes["Bebidas::Nestea"].faltan === "3",
    "lo que falta por preparar se vigila: un mapa pasa, un texto se tira");
}

console.log("\n══ Instalar el formulario: qué aviso toca en cada móvil ══");
{
  // Agentes de verdad, copiados de dispositivos reales
  const UA = {
    safariIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    whatsappIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    instagramIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 302.0.0.23.113",
    chromeIphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0 Mobile/15E148 Safari/604.1",
    chromeAndroid: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Mobile Safari/537.36",
    ipadOS: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
    macDeVerdad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  };
  const aviso = (ua, tactiles = 0) => queAvisoToca({ ua, puntosTactiles: tactiles });

  ok(aviso(UA.safariIphone) === "iphone",
    "en Safari del iPhone se explican los pasos a mano (ahí no hay botón de instalar)");
  // Este es el caso que dejaba a la gente sin poder instalar: el enlace llega por
  // WhatsApp, se abre en SU navegador y "Añadir a pantalla de inicio" no existe allí.
  ok(aviso(UA.whatsappIphone) === "enSafari",
    "abierto desde WhatsApp, primero manda abrirlo en Safari, no a buscar Compartir");
  ok(aviso(UA.instagramIphone) === "enSafari",
    "y lo mismo con las apps que sí se identifican (Instagram)");
  ok(aviso(UA.chromeIphone) === "iphone",
    "Chrome en iPhone sí es un navegador de verdad: se explican los pasos");
  ok(aviso(UA.chromeAndroid) === null,
    "en Android no se dice nada hasta que el navegador avisa de que se puede instalar");
  ok(queAvisoToca({ ua: UA.chromeAndroid, hayEventoDelNavegador: true }) === "puede",
    "y cuando avisa, sale el botón de instalar de verdad");
  ok(queAvisoToca({ ua: UA.whatsappIphone, hayEventoDelNavegador: true }) === "puede",
    "si el navegador deja pedirlo, eso manda sobre cualquier otra cosa");
  // iPadOS 13+ se hace pasar por Mac: sin mirar el táctil, el iPad se quedaba sin aviso
  ok(aviso(UA.ipadOS, 5) === "iphone", "un iPad, aunque diga que es un Mac, recibe los pasos");
  ok(aviso(UA.macDeVerdad, 0) === null, "y un Mac de verdad, que no tiene táctil, no");
  ok(aviso("") === null && aviso(undefined) === null,
    "sin agente conocido no se inventa nada");

  // El "Ahora no" ya no es para siempre: un toque sin querer dejaba a alguien sin
  // saber nunca cómo instalarlo, y no había forma de recuperar el aviso.
  const almacen = (v) => ({ getItem: () => v, setItem: () => {} });
  const AHORA = 1770000000000;
  const dias = (n) => n * 24 * 60 * 60 * 1000;
  ok(estaSilenciado(almacen(null), AHORA) === false, "sin silenciar, el aviso sale");
  ok(estaSilenciado(almacen(String(AHORA - dias(3))), AHORA) === true,
    "recién silenciado, no molesta");
  ok(estaSilenciado(almacen(String(AHORA - dias(DIAS_SILENCIO + 1))), AHORA) === false,
    `pasados ${DIAS_SILENCIO} días vuelve a ofrecerse`);
  ok(estaSilenciado(almacen("no"), AHORA) === false,
    'quien lo silenció "para siempre" con la versión vieja recupera el aviso');
  ok(estaSilenciado({ getItem: () => { throw new Error("modo privado"); } }, AHORA) === false,
    "y si el navegador no deja leer nada guardado, tampoco se calla");

  // Ya instalado: no se ofrece instalar otra vez
  ok(yaEsApp({ matchMedia: () => ({ matches: true }), navigator: {} }) === true,
    "abierto ya como app, no se ofrece instalarlo");
  ok(yaEsApp({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }) === true,
    "y el iPhone lo dice a su manera (navigator.standalone)");
  ok(yaEsApp({ matchMedia: () => ({ matches: false }), navigator: {} }) === false,
    "en el navegador normal sí se ofrece");
  ok(yaEsApp(null) === false, "y sin ventana no revienta");
}

console.log("\n══ El código del buzón: que no se pierda al guardar la app ══");
{
  // Lo que pasó de verdad: se abre el enlace desde WhatsApp, se guarda en la pantalla
  // de inicio siguiendo los pasos, y al abrir el icono sale "Falta el enlace". En iOS
  // la app guardada estrena su propio almacén y no ve el código que dejó el navegador,
  // así que el código TIENE que ir en la dirección.
  ok(codigoDeTexto("https://r2fod.github.io/Generate_Checklist_Gula/formulario/?enviar=ABC123") === "ABC123",
    "del enlace entero se saca el código");
  ok(codigoDeTexto("  https://ejemplo.com/formulario/index.html?enviar=ABC123&otra=1  ") === "ABC123",
    "aunque venga con espacios, index.html y más parámetros detrás");
  ok(codigoDeTexto("https://ejemplo.com/formulario/?x=1&enviar=ABC123#final") === "ABC123",
    "y aunque el código no sea el primer parámetro");
  ok(codigoDeTexto("ABC123") === "ABC123", "y si pegan el código a pelo, también vale");
  ok(codigoDeTexto("https://ejemplo.com/formulario/") === "",
    "un enlace SIN código no cuela: mejor decirlo que abrir un formulario mudo");
  ok(codigoDeTexto("") === "" && codigoDeTexto(null) === "" && codigoDeTexto(undefined) === "",
    "y con el campo vacío no se inventa nada");
  ok(codigoDeTexto("hola que tal") === "", "ni con texto suelto que no es un código");
  // Los códigos se hacen siempre en mayúsculas y la nube distingue: tecleado a mano en
  // minúsculas (sobre todo en el iPhone) salía "este enlace ya no vale"
  ok(codigoDeTexto("abcdefghjk") === "ABCDEFGHJK" && codigoDeTexto("https://ejemplo.com/formulario/?enviar=abc123") === "ABC123",
    "tecleado en minúsculas, a pelo o en el enlace, vale igual");
  ok(leerGuardado({ getItem: () => "abc123" }) === "ABC123",
    "y lo que se guardó en minúsculas antes de esto también");

  // La dirección tiene que acabar llevando el código, porque es lo que el móvil se
  // guarda al añadir a la pantalla de inicio.
  ok(direccionConCodigo("https://ejemplo.com/formulario/", "ABC123") === "https://ejemplo.com/formulario/?enviar=ABC123",
    "sin código en la dirección, se le pone");
  ok(direccionConCodigo("https://ejemplo.com/formulario/?enviar=ABC123", "ABC123") === null,
    "si ya lo lleva, no se toca nada");
  ok(direccionConCodigo("https://ejemplo.com/formulario/?enviar=VIEJO", "ABC123") === "https://ejemplo.com/formulario/?enviar=ABC123",
    "y si lleva otro distinto, manda el bueno");
  ok(direccionConCodigo("https://ejemplo.com/formulario/", "") === null,
    "sin código guardado no hay nada que poner");
  ok(direccionConCodigo("no es una dirección", "ABC123") === null,
    "y una dirección rara no revienta");

  // Leer y guardar nunca pueden tumbar el arranque, ni en modo privado
  const roto = { getItem: () => { throw new Error("modo privado"); }, setItem: () => { throw new Error("modo privado"); } };
  ok(leerGuardado(roto) === "" && leerGuardado(null) === "",
    "si el navegador no deja leer lo guardado, se sigue sin código en vez de reventar");
  let exploto = false;
  try { guardar(roto, "ABC123"); guardar(null, "ABC123"); } catch (e) { exploto = true; }
  ok(!exploto, "y guardar tampoco revienta cuando no se puede guardar");
}

console.log("\n══ Qué cantidad ha cambiado, y de cuánto a cuánto ══");
{
  // Quien está cargando el camión tiene que enterarse de que le han cambiado una
  // cantidad de algo que ya había marcado. El aviso decía "Cantidades editadas a mano
  // (modificado)": ni qué item, ni de cuánto a cuánto. Eso no es un aviso.
  const c = (a, b) => cambiosDeCantidad(a, b);
  ok(JSON.stringify(c({}, { "Electricidad y camión::Regletas": "5" })) === JSON.stringify(["Regletas: auto → 5"]),
    "poner una cantidad a mano se dice con nombre y valor");
  ok(JSON.stringify(c({ "Electricidad y camión::Regletas": "3" }, { "Electricidad y camión::Regletas": "5" })) === JSON.stringify(["Regletas: 3 → 5"]),
    "y cambiarla dice de cuánto a cuánto, que es lo que hay que volver a contar");
  ok(JSON.stringify(c({ "Barra::Hielo": "8" }, {})) === JSON.stringify(["Hielo: 8 → auto"]),
    'quitar el número escrito a mano no es dejarlo en blanco: vuelve a "auto"');
  ok(c({ "A::Uno": "1" }, { "A::Uno": "1" }).length === 0,
    "y si no cambia nada, no se dice nada");
  // Varios a la vez, ordenados para que el aviso salga siempre igual
  const varios = c({ "A::Sillas": "10", "B::Mesas": "4" }, { "A::Sillas": "12", "B::Mesas": "6" });
  ok(varios.length === 2 && varios[0] === "Mesas: 4 → 6" && varios[1] === "Sillas: 10 → 12",
    `varios cambios salen todos y en orden fijo → ${JSON.stringify(varios)}`);
  // La categoría no se enseña: ya se ve al llegar a la fila y el aviso tiene que caber
  ok(!c({}, { "Electricidad y camión::Regletas": "5" })[0].includes("::"),
    "sin la categoría delante, que el aviso tiene que caber en una línea de móvil");
  // Nada de esto puede tumbar el arranque si llega basura desde la nube
  ok(c(null, undefined).length === 0 && c("texto", 7).length === 0 && c([1, 2], {}).length === 0,
    "y con basura de entrada devuelve una lista vacía, no un error");
}

console.log("\n══ El equipo del calendario: quién queda un día ══");
{
  // Nombres inventados: esto se sube al repositorio, que es público.
  const equipo = saneaEquipo([
    "Fulanita",
    { nombre: "Menganito", apodos: ["Mengano", "MENGANO"] },
    { nombre: "  " },
    "fulanita",
  ]);
  ok(equipo.length === 2, `las repetidas y las vacías no cuentan → ${equipo.length} personas`);
  ok(equipo[0].apodos.includes("fulanita"),
    "el propio nombre entra siempre como apodo, aunque no se escriba ninguno");
  ok(equipo[1].apodos.includes("mengano") && equipo[1].apodos.filter(a => a === "mengano").length === 1,
    "los apodos van en minúsculas y sin repetir");

  // La razón de ser de los apodos: en la hoja cada uno se apunta como le sale.
  ok(personaDeTexto("VACAS MENGANO", equipo) === "Menganito",
    'el apodo en mayúsculas cae en su persona: "VACAS MENGANO" → Menganito');
  ok(personaDeTexto("Vacaciones Menganito", equipo) === "Menganito",
    "y el nombre completo cae en la misma, no crea un segundo fantasma");
  // El fallo que hubo que arreglar: buscar por trozos convertía media hoja en
  // vacaciones de quien tuviera el apodo más corto.
  const conFu = saneaEquipo([{ nombre: "Fulgencia", apodos: ["fu"] }, "Fulanito"]);
  ok(personaDeTexto("Boda de Fulanito", conFu) === "Fulanito",
    '"Fulanito" no es "fu": se busca por palabras completas, no por trozos');
  ok(personaDeTexto("VACAS FU", conFu) === "Fulgencia",
    "pero el apodo suelto sí cae donde toca");
  ok(personaDeTexto("Boda de unos clientes", equipo) === null,
    "y un texto sin nadie del equipo no inventa a nadie");

  // Nombre compuesto: buscándolo palabra a palabra no se encontraba nunca, así que se
  // podía configurar a alguien en el equipo y no asignarle sus vacaciones jamás.
  const compuesto = saneaEquipo(["Zutana Mengana", "Zutana"]);
  ok(personaDeTexto("VACAS ZUTANA MENGANA", compuesto) === "Zutana Mengana",
    "un nombre de dos palabras se reconoce entero, no se pierde");
  ok(personaDeTexto("Vacaciones Zutana", compuesto) === "Zutana",
    "y la Zutana a secas sigue siendo la otra persona, no la compuesta");
  // Sin la Ana suelta en el equipo, para que lo único que pueda casar sea el compuesto
  const soloCompuesto = saneaEquipo(["Zutana Mengana"]);
  ok(personaDeTexto("Mengana y Zutana libran", soloCompuesto) === null,
    "las dos palabras tienen que ir seguidas y en orden, no sueltas por el texto");
  ok(personaDeTexto("Vacas Zutana", soloCompuesto) === null,
    "y media parte del nombre no basta: media plantilla se llamaría igual");

  // Lo que de verdad se enseña en pantalla: cuánta gente queda un día con dos eventos.
  const apuntes = [
    { id: "a", fecha: "2026-09-12", titulo: "Vacas Mengano", tipo: "vacaciones" },
    { id: "b", fecha: "2026-09-12", titulo: "Boda de prueba", tipo: "boda" },
  ];
  const quedan = disponiblesEn(apuntes, "2026-09-12", equipo);
  ok(quedan.length === 1 && quedan[0] === "Fulanita",
    `el que está de vacaciones no cuenta ese día → quedan ${JSON.stringify(quedan)}`);
  ok(disponiblesEn(apuntes, "2026-09-13", equipo).length === 2,
    "y al día siguiente vuelve a estar el equipo entero");
  // Sin equipo configurado no puede quedar nadie: el aviso se calla, no miente.
  ok(disponiblesEn(apuntes, "2026-09-12", []).length === 0,
    "sin equipo configurado no se inventa gente disponible");
}

console.log("\n══ Cuánta gente hace falta: contra lo que se puso de verdad ══");
{
  // Los 19 eventos de la hoja de costes, con el personal que se puso realmente.
  // No son nombres: son cuentas. [tipo, pax, sala, cocina, logistica]
  const REALES = [
    ["boda", 135, 15, 4, 2], ["boda", 100, 14, 5, 2], ["boda", 45, 5, 3, 2],
    ["boda", 40, 6, 2, 2], ["comunion", 26, 3, 2, 2],
    ["corporativo", 150, 13, 5, 2], ["corporativo", 65, 9, 5, 2],
    ["corporativo", 32, 3, 3, 0], ["corporativo", 20, 4, 2, 1],
  ];

  // Lo que importa no es clavar cada evento —eso depende del formato de cada uno— sino
  // no quedarse corto SIEMPRE, que es lo que pasaba: con 1 cada 12 en boda y 1 cada 25
  // en corporativo, el cálculo iba por debajo en todos y cada uno de los casos medidos.
  let bajo = 0, desvios = [];
  for (const [tipo, pax, sala] of REALES) {
    const n = personalNecesario(tipo, pax).sala;
    desvios.push(n - sala);
    if (n < sala) bajo++;
  }
  const medio = desvios.reduce((a, b) => a + Math.abs(b), 0) / desvios.length;
  ok(medio <= 1.5, `el cálculo de sala se acerca a lo que se puso de verdad (desvío medio ${medio.toFixed(1)} personas)`);
  ok(bajo <= REALES.length / 2,
    `y ya no se queda corto de forma sistemática (${bajo} de ${REALES.length}, antes eran los ${REALES.length})`);

  // Los dos casos que destaparon el problema, fijados con su cifra exacta
  ok(personalNecesario("boda", 135).sala === 15,
    "la boda de 135 pax pide 15 camareros, que son los que se pusieron (antes pedía 12)");
  ok(personalNecesario("corporativo", 150).sala === 15,
    "y el corporativo de 150 pide 15, no los 6 de antes");

  // Cocina y logística, que antes no se calculaban en ningún sitio
  ok(personalNecesario("boda", 40).cocina === 2 && personalNecesario("boda", 150).cocina === 5,
    "la cocina va por tramos: 2 hasta 40 pax y 5 de 120 en adelante");
  // La logística no escala con los comensales —depende del camión— pero tampoco se
  // queda clavada en 2 para siempre: una boda de 300 son dos viajes y el doble de
  // material. Sube despacio y con tope.
  ok(personalNecesario("boda", 60).logistica === 2 && personalNecesario("boda", 150).logistica === 3,
    "la logística sube despacio: 2 en 60 pax, 3 en 150");
  ok(personalNecesario("boda", 0).total === 0,
    "sin comensales no hace falta nadie");

  // Un banquete nunca sale con una sola persona de sala
  ok(personalNecesario("boda", 5).sala === 2, "y por pequeño que sea, nunca menos de dos de sala");

  // El ratio a mano del formulario manda: los almuerzos ligeros van a 1 cada 22 medido
  ok(personalNecesario("corporativo", 66, 22).sala === 3,
    "si se fija el ratio a mano, manda el suyo (66 pax a 1 cada 22 → 3)");

  // Lo que NO está medido se dice, en vez de dar un número por bueno
  ok(personalNecesario("cumpleanos", 100).sinMedir && !personalNecesario("boda", 100).sinMedir,
    "cumpleaños y producción se marcan como no medidos: nadie ha comprobado su ratio");
}

console.log("\n══ El ratio ajustable llega de verdad a la checklist (bug real, cazado) ══");
{
  // personalNecesario() (arriba) SÍ leía leerRatios() desde siempre — la usan el
  // calendario y calcular_personal del asistente. Pero buildChecklist(), la que genera
  // la checklist DE VERDAD, tenía su propio 9/10/20 escrito en checklist-generadores.js
  // sin mirar leerRatios() para nada: cambiar el ratio desde el panel del calendario (o
  // desde el asistente con aplicar_ratio) movía la previsión, pero la checklist seguía
  // cargando con el número de fábrica. Se cazó al conectar el asistente y comprobar a
  // fondo que el cambio llegaba a todas partes.
  const cantidadItem = (cats, label) => {
    for (const c of cats) {
      const it = c.items.filter(Boolean).find(x => x[0] === label);
      if (it) return parseInt(String(it[1]), 10);
    }
    return null;
  };

  // Antes del arreglo esto daría SIEMPRE 15 (135/9), pasase lo que pasase con el ratio.
  ponRatios({ boda: 15 });
  ok(cantidadItem(buildChecklist("boda", 135, 2, 4, 0, {}), "Camareros") === 9,
    "con el ratio de boda a 15 (a mano), la checklist pide 9 camareros para 135 pax, no los 15 de fábrica");
  ponRatios({});
  ok(cantidadItem(buildChecklist("boda", 135, 2, 4, 0, {}), "Camareros") === 15,
    "y al quitar el ajuste, vuelve a los 15 de fábrica (135/9)");

  // El mismo bug, en la otra rama de código (cumpleanos no recibe evtKey: usa una
  // clave fija "cumpleanos", no el parámetro, así que es un arreglo aparte).
  ponRatios({ cumpleanos: 10 });
  ok(cantidadItem(buildChecklist("cumpleanos", 100, 0, 3, 0, {}), "Camareros") === 10,
    "y lo mismo en cumpleaños: con el ratio a 10, pide 10 camareros para 100 pax");
  ponRatios({});   // se dejan como estaban para el resto de la batería
}

console.log("\n══ Las tronas, las que se digan (no por niños) ══");
{
  // Antes salían del número de niños y esta prueba lo vigilaba (el dueño había visto
  // tronas sin actualizar al corregir los niños). Ahora no dependen de los niños: "si se
  // deja en blanco no debería poner ninguna, solo se añade si se pone el número" (el
  // dueño). Se comprueba que cambiar los niños no las mueve.
  const cantidadItem = (cats, label) => {
    for (const c of cats) {
      const it = c.items.filter(Boolean).find(x => x[0] === label);
      if (it) return it[1];
    }
    return undefined;
  };
  ok(cantidadItem(buildChecklist("boda", 100, 2, 4, 5, {}), "Tronas") === null
    && cantidadItem(buildChecklist("cumpleanos", 60, 0, 0, 8, {}), "Tronas") === null,
    "con niños y sin decir tronas, no va ninguna (boda y cumpleaños)");
  ok(cantidadItem(buildChecklist("boda", 100, 2, 4, 5, { numTronas: 2 }), "Tronas").u === 2
    && cantidadItem(buildChecklist("boda", 100, 2, 4, 10, { numTronas: 2 }), "Tronas").u === 2,
    "y las dichas no cambian con los niños");
}

console.log("\n══ El café, para invitados o solo para el personal ══");
{
  // El café se pedía SIEMPRE para los invitados, sin preguntar: cafeParaInvitados
  // (por defecto true, para no cambiar ni un evento guardado antes de esta pregunta)
  // apaga solo la parte que se sirve a los invitados — el café del personal (aparte,
  // en Servicio y limpieza) no depende de esto, tenga la cafetera de invitados o no.
  const catCafe = (cats) => cats.find(c => c.nombre === "Café");
  const vasosPersonal = (cats) => cats.find(c => c.nombre === "Servicio y limpieza")
    .items.find(x => x[0] === "Vasos de cartón café mini (personal)")[1];

  const conInvitados = buildChecklist("boda", 100, 2, 4, 0, { cafeParaInvitados: true });
  ok(catCafe(conInvitados).items.some(x => x[0] === "Cafetera Nespresso"),
    "con café para invitados, sale la cafetera de servicio de siempre");
  ok(catCafe(conInvitados).items.some(x => /Tazas café/.test(x[0])),
    "y las tazas para los invitados");
  // El café de invitados y el del personal son independientes, no "uno u otro": con
  // café para invitados marcado, el personal (que curra las mismas horas) TAMBIÉN
  // lleva su propia cafetera — antes se quedaba sin nada, dando por hecho que
  // "tomaba prestado" de la de invitados.
  ok(catCafe(conInvitados).items.some(x => x[0] === "Cafetera Nespresso (para el personal)"),
    "y con café para invitados TAMBIÉN se calcula el del personal, no uno u otro");

  // Sin invitados, el personal se queda sin la cafetera de la que "tomar prestado":
  // hace falta una propia, aunque modesta (nada de tazas ni platos, eso sí es de
  // invitados) — con cápsulas contadas por personal, no por pax del evento.
  const soloPersonal = buildChecklist("boda", 100, 2, 4, 0, { cafeParaInvitados: false });
  ok(!catCafe(soloPersonal).items.some(x => /Tazas café|Platos de café|Infusiones|Jarras de leche/.test(x[0])),
    "sin invitados no se piden tazas, platos, infusiones ni jarras — eso es de invitados");
  ok(catCafe(soloPersonal).items.some(x => x[0] === "Cafetera Nespresso (para el personal)"),
    "pero si el personal sí toma café, se lleva su propia cafetera");
  ok(catCafe(soloPersonal).items.some(x => x[0] === "Leche entera (para el personal)" && x[1] === "2")
    && catCafe(soloPersonal).items.some(x => x[0] === "Leche de avena (para el personal)" && x[1] === "2")
    && catCafe(soloPersonal).items.some(x => x[0] === "Leche sin lactosa (para el personal)" && x[1] === "2"),
    "y cuando es solo café para el personal, se llevan 2 de leche entera, 2 de avena y 2 sin lactosa");
  ok(!catCafe(conInvitados).items.some(x => /^Leche (entera|de avena|sin lactosa) \(para el personal\)$/.test(x[0])),
    "mientras que con café de invitados ya va la línea de Leches variadas");
  ok(JSON.stringify(vasosPersonal(conInvitados)) === JSON.stringify(vasosPersonal(soloPersonal)),
    "y los vasos de cartón del personal no cambian: son aparte, no dependen de esto");
  ok(JSON.stringify(catCafe(conInvitados).items.find(x => x[0] === "Cápsulas café (para el personal)"))
    === JSON.stringify(catCafe(soloPersonal).items.find(x => x[0] === "Cápsulas café (para el personal)")),
    "y las cápsulas del personal son las mismas con o sin café de invitados: el mismo personal");

  const sinContestar = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(catCafe(sinContestar).items.length === catCafe(conInvitados).items.length,
    "sin contestar la pregunta, un evento de siempre pide café de invitados igual que antes");

  // En producción, la cafetera de mantenimiento del equipo (todo el día encendida)
  // no es para invitados: se añade pase lo que pase, aunque el resto se apague.
  const prodConInvitados = catCafe(buildChecklist("produccion", 40, 0, 0, 0, { cafeParaInvitados: true }));
  const prodSinInvitados = catCafe(buildChecklist("produccion", 40, 0, 0, 0, { cafeParaInvitados: false }));
  const tieneMantenimiento = (cat) => cat.items.some(x => /mantenimiento/.test(x[0]));
  ok(tieneMantenimiento(prodConInvitados) && tieneMantenimiento(prodSinInvitados),
    "en producción, la cafetera de mantenimiento no depende de si el café es para invitados");
  ok(prodSinInvitados.items.length === 1,
    "y sin invitados, en un rodaje solo queda esa línea de mantenimiento");
}

// ─── Las Nespresso, según la gente ────────────────────────────────────────────
// "Cafeteras tenemos 1 de bar, 1 industrial que va con café molido y 4 Nespresso: ponlo
// en la checklist de forma inteligente" (el dueño). Antes iba siempre UNA Nespresso,
// fueran 30 o 300.
console.log("\n══ Las Nespresso, según la gente ══");
{
  const nespresso = (tipo, pax, opts = {}) => buildChecklist(tipo, pax, 2, 4, 0, opts)
    .find(c => c.nombre === "Café").items.find(x => x[0] === "Cafetera Nespresso")?.[1];
  ok(nespresso("boda", 40) === "1", "con poca gente, la de siempre, tal cual");
  const cien = nespresso("boda", 100);
  ok(cien.u === 2 && cien.sufijo(2) === "una cada 50 pax", "con 100, dos: una cada 50 invitados");
  const doscientos = nespresso("boda", 200);
  ok(doscientos.u === 3 && doscientos.sufijo(3) === "para 200 pax harían falta 4: mejor la grande",
    "con 200 no llegan: se llevan las 3 libres (la cuarta va al personal) y dice que mejor la grande");
  ok(doscientos.sufijo(4) === "hay 3 libres (otra va al personal) · falta 1",
    "y si se suben a mano más de las que hay, lo dice");
  const rodaje = buildChecklist("produccion", 200, 0, 0, 0, {}).find(c => c.nombre === "Café").items.find(x => x[0] === "Cafetera Nespresso")[1];
  ok(rodaje.u === 4 && rodaje.sufijo(5) === "hay 4 · falta 1", "en un rodaje no hay Nespresso del personal: las 4 libres");
  ok(nespresso("boda", 200, { tipoCafetera: "Grande" }) === undefined, "con la grande, ninguna Nespresso de invitados");
  // "Si se agrega la cafetera grande industrial, que se agregue una Nespresso para el
  // personal" (el dueño): con la grande el personal no se queda sin la suya
  const conGrande = (tipo) => buildChecklist(tipo, 150, 2, 4, 0, { tipoCafetera: "Grande" }).find(c => c.nombre === "Café").items.map(x => x[0]);
  ok(["boda", "comunion", "corporativo", "cumpleanos"].every(t => conGrande(t).includes("Cafetera grande (industrial)")
    && conGrande(t).includes("Cafetera Nespresso (para el personal)") && conGrande(t).includes("Cápsulas café (para el personal)")),
    "con la grande va también la Nespresso del personal, con sus cápsulas, en todos los tipos con personal");
}

// ─── Cafetera de bar: dos bidones de 20L ──────────────────────────────────────
// "Cuando se seleccione cafetera de bar, agrega un bidón beige de 20L lleno y otro de
// 20L vacío: uno para darle agua a la máquina y otro para el agua sucia" (el dueño).
console.log("\n══ Cafetera de bar: bidón lleno y bidón vacío ══");
{
  const cafe = (tipo, opts) => buildChecklist(tipo, 100, 2, 4, 0, opts).find(c => c.nombre === "Café").items.map(x => x[0]);
  const BIDONES = ["Bidón beige 20L (lleno, agua para la máquina)", "Bidón 20L (vacío, para el agua sucia)"];
  ok(["boda", "comunion", "corporativo", "cumpleanos", "produccion"].every(t => BIDONES.every(b => cafe(t, { tipoCafetera: "Bar" }).includes(b))),
    "con la cafetera de bar, en todos los tipos, va el bidón lleno y el vacío");
  ok(["Nespresso", "Grande", undefined].every(tipo => cafe("boda", { tipoCafetera: tipo }).every(l => !/^Bidón/.test(l))),
    "con la Nespresso o la grande no van bidones");
  ok(!cafe("boda", { tipoCafetera: "Bar", cafeParaInvitados: false }).some(l => /^Bidón/.test(l)),
    "y sin café para invitados tampoco: la de bar no sale");
}

// ─── Horno pequeño: sus bandejas y las hondas ─────────────────────────────────
// "Cuando se seleccione horno pequeño hay que agregar sus bandejas de horno más bandejas
// hondas para calentar comida" (el dueño).
console.log("\n══ Horno pequeño: bandejas de horno y bandejas hondas ══");
{
  const items = (tipo, pax, tipoHorno) => buildChecklist(tipo, pax, 2, 4, 0, { tipoHorno }).flatMap(c => c.items).filter(Boolean);
  const valor = (tipo, pax, tipoHorno, label) => items(tipo, pax, tipoHorno).find(x => x[0] === label)?.[1];
  const TIPOS = ["boda", "comunion", "corporativo", "cumpleanos", "produccion"];
  ok(TIPOS.every(t => valor(t, 100, "pequeño", "Bandejas de horno") === "2" && valor(t, 100, "pequeño", "Bandejas hondas (calentar comida)") === "2"),
    "con el horno pequeño, en todos los tipos, van sus 2 bandejas de horno y 2 hondas");
  ok(TIPOS.every(t => valor(t, 100, "ambos", "Bandejas de horno") === "2"),
    "con los dos hornos también (el pequeño está)");
  ok(TIPOS.every(t => ["grande", ""].every(h => valor(t, 100, h, "Bandejas de horno") === undefined && valor(t, 100, h, "Bandejas hondas (calentar comida)") === undefined)),
    "con el horno grande o sin horno no van");
  ok(valor("boda", 40, "pequeño", "Bandejas hondas (calentar comida)") === "2" && valor("boda", 400, "pequeño", "Bandejas hondas (calentar comida)") === "8",
    "las hondas crecen con la gente (una cada 50 pax, mínimo dos)");
}

console.log("\n══ Carpas para todos los tipos de evento (antes solo producción) ══");
{
  // Antes las carpas solo existían en producción (siempre al aire libre). En el resto
  // es la excepción, no la norma —fincas con nave o interior— así que sin contestar
  // nada no aparecen (opt() deja la fila con cantidad null, como el resto de items
  // condicionales de esta app: no se borra la fila, se apaga la cantidad).
  const catMobiliario = (cats) => cats.find(c => c.nombre.startsWith("Mobiliario"));
  const item = (cats, label) => catMobiliario(cats).items.find(x => x[0] === label);

  const sinCarpas = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(item(sinCarpas, "Carpas")[1] === null,
    "sin decir nada, una boda no pide carpas (es la excepción, no la norma)");

  const conCarpas = buildChecklist("boda", 100, 2, 4, 0, { llevaCarpas: true });
  ok(item(conCarpas, "Carpas")[1] !== null, "con llevaCarpas, una boda SÍ las pide");

  // La cuenta es la MISMA función compartida (calcCarpas, en carpas.js) que usa
  // producción: mismo pax, mismo resultado, para no arriesgar la única lógica que ya
  // funcionaba al extraerla del generador de producción.
  const prod = buildChecklist("produccion", 100, 0, 0, 0, {});
  ok(JSON.stringify(item(conCarpas, "Carpas")[1]) === JSON.stringify(item(prod, "Carpas")[1]),
    `boda y producción con el mismo pax piden las mismas carpas → ${JSON.stringify(item(conCarpas, "Carpas")[1])}`);
  ok(item(conCarpas, "Paredes de carpas")[1] === item(prod, "Paredes de carpas")[1]
    && item(conCarpas, "Pesas (15kg)")[1] === item(prod, "Pesas (15kg)")[1],
    "y las mismas paredes y pesas");

  // Producción sigue funcionando exactamente igual que antes de compartir la cuenta
  // con boda/cumpleaños: sin decir nada, sigue llevando carpas (era su valor de
  // siempre) con el número de fábrica.
  ok(item(prod, "Carpas")[1].u === 8 && item(prod, "Paredes de carpas")[1] === "24" && item(prod, "Pesas (15kg)")[1] === "6",
    `producción, sin tocar nada, sigue pidiendo lo mismo de siempre (100 pax → 8 carpas/24 paredes/6 pesas) → ${JSON.stringify(item(prod, "Carpas")[1])}`);

  // Un número puesto a mano (formulario o a mano en la app) manda sobre la
  // recomendación, en cualquiera de los dos tipos.
  const numeroAMano = buildChecklist("boda", 30, 2, 4, 0, { llevaCarpas: true, numCarpas: 2 });
  ok(item(numeroAMano, "Carpas")[1] === "2",
    "un número puesto a mano manda sobre la recomendación, también fuera de producción");

  // Cumpleaños también lo tiene (categoría "Mobiliario", no "Mobiliario, sala y decoración")
  const cumple = buildChecklist("cumpleanos", 60, 0, 0, 8, { llevaCarpas: true });
  ok(item(cumple, "Carpas")[1] !== null, "y en cumpleaños igual");
}

console.log("\n══ Parabanes: mobiliario nuevo, sin fórmula propia ══");
{
  // Sin fórmula por pax (a diferencia de las carpas): sin número puesto, la fila
  // queda en "—" para que lo rellene quien ha visto el sitio, no un cero inventado.
  const catMobiliario = (cats) => cats.find(c => c.nombre.startsWith("Mobiliario"));
  const item = (cats, label) => catMobiliario(cats).items.find(x => x[0] === label);

  const sinDecir = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(item(sinDecir, "Parabanes")[1] === null, "sin decir nada, no piden parabanes");

  const sinNumero = buildChecklist("boda", 100, 2, 4, 0, { llevaParabanes: true });
  ok(item(sinNumero, "Parabanes")[1] === "—", "con parabanes pero sin número, se deja en blanco (—)");

  const conNumero = buildChecklist("boda", 100, 2, 4, 0, { llevaParabanes: true, numParabanes: 4 });
  ok(item(conNumero, "Parabanes")[1] === "4", "y con número, ese manda");

  ok(item(buildChecklist("cumpleanos", 60, 0, 0, 8, { llevaParabanes: true }), "Parabanes")[1] === "—",
    "en cumpleaños igual");
  ok(item(buildChecklist("produccion", 40, 0, 0, 0, { llevaParabanes: true, numParabanes: 2 }), "Parabanes")[1] === "2",
    "y en producción también, con su propio número");
}

console.log("\n══ Mesas calientes: antes solo en producción, sin preguntar ══");
{
  // En producción se cargaban solas (rodajes largos, el pase se mantiene caliente
  // todo el día); en el resto no existían ni se ofrecían, aunque en un banquete largo
  // hacen la misma falta.
  const item = (cats, cat, label) => cats.find(c => c.nombre === cat).items.find(x => x[0] === label);

  const sinContestar = buildChecklist("boda", 90, 2, 4, 0, {});
  ok(item(sinContestar, "Cocina", "Mesas calientes") === undefined,
    "sin contestar, una boda no lleva mesas calientes (no existía la pregunta)");

  const conMesasCalientes = buildChecklist("boda", 90, 2, 4, 0, { llevaMesasCalientes: true });
  ok(item(conMesasCalientes, "Cocina", "Mesas calientes")[1] === String(calcMesasCalientes(90)),
    `con la pregunta contestada, sale 1 por cada ~40 pax (90 → ${calcMesasCalientes(90)})`);

  // Cumpleaños igual, en su categoría propia
  const cumple = buildChecklist("cumpleanos", 90, 0, 3, 8, { llevaMesasCalientes: true });
  ok(item(cumple, "Cocina y Electro", "Mesas calientes")[1] === String(calcMesasCalientes(90)),
    "y en cumpleaños, misma cuenta");

  // Producción no cambia: sigue con su línea fija de siempre, sin depender de esta
  // pregunta (no la usa, la carga siempre)
  const prod = buildChecklist("produccion", 90, 0, 0, 0, {});
  ok(item(prod, "Cocina y sala", "Mesas calientes")[1] === String(calcMesasCalientes(90)),
    "producción las sigue llevando siempre, sin preguntar nada");
}

console.log("\n══ Gastros: un mínimo de serie en vez de dejarlo en blanco ══");
{
  // Antes se dejaba en "—" para que cocina lo apuntara a mano. Cumpleaños no usa
  // gastros (todo en bandejas) y producción los calcula solos (2 por chafer): esto
  // solo toca la línea de boda/comunión/corporativo.
  const item = (cats, cat, label) => cats.find(c => c.nombre === cat).items.find(x => x[0] === label);

  const sinContestar = buildChecklist("boda", 90, 2, 4, 0, {});
  ok(item(sinContestar, "Cocina", "Gastros")[1] === String(GASTROS_MINIMO),
    `sin contestar, sale el mínimo de serie (${GASTROS_MINIMO}), no en blanco`);

  const conNumero = buildChecklist("boda", 90, 2, 4, 0, { numGastros: 8 });
  ok(item(conNumero, "Cocina", "Gastros")[1] === "8", "y un número puesto a mano manda sobre el mínimo");

  // Lo que ya funcionaba, intacto: producción sigue con su propia cuenta (2 por chafer)
  const prod = buildChecklist("produccion", 40, 0, 0, 0, {});
  const numChafersEsperado = Math.max(2, Math.ceil(40 / 40));
  ok(item(prod, "Menaje y Utensilios", "Gastros")[1] === String(numChafersEsperado * 2),
    `producción sigue con su propia cuenta (2 por chafer), sin tocar (${item(prod, "Menaje y Utensilios", "Gastros")[1]})`);
}

console.log("\n══ Mesas de buffet: de texto libre a un número real en la checklist ══");
{
  // Antes "buffets" era texto libre a las notas, sin mover nada de la checklist —
  // ni boda ni cumpleaños tenían ninguna línea de mesa de buffet. Ahora el total
  // que suma el formulario (numMesasBuffet) sí carga una línea de verdad.
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === label);
    return it ? it[1] : undefined;
  };

  const sinContestar = buildChecklist("boda", 90, 2, 4, 0, {});
  const conBuffet = buildChecklist("boda", 90, 2, 4, 0, { numMesasBuffet: 3 });
  ok(item(conBuffet, "Mobiliario, sala y decoración", "Mesas de buffet") === undefined,
    "las mesas de buffet se unifican en Mesas de 1,8m, sin línea separada de Mesas de buffet");
  ok(Number(item(conBuffet, "Mobiliario, sala y decoración", "Mesas de 1,8m"))
    === Number(item(sinContestar, "Mobiliario, sala y decoración", "Mesas de 1,8m")) + 3,
    "con 3 mesas de buffet, la línea de Mesas de 1,8m sube en 3");

  const cumpleBase = buildChecklist("cumpleanos", 60, 0, 0, 8, {});
  const cumple = buildChecklist("cumpleanos", 60, 0, 0, 8, { numMesasBuffet: 2 });
  ok(item(cumple, "Mobiliario", "Mesas de buffet") === undefined
    && Number(item(cumple, "Mobiliario", "Mesas de 1,8m")) === Number(item(cumpleBase, "Mobiliario", "Mesas de 1,8m")) + 2,
    "y en cumpleaños igual: se suman directamente a Mesas de 1,8m");

  // Producción: el mínimo de siempre por pax se mantiene si el formulario dice
  // menos (o no dice nada); una respuesta detallada solo puede subirlo.
  const prodSinContestar = buildChecklist("produccion", 40, 0, 0, 0, {});
  ok(item(prodSinContestar, "Mobiliario", "Mesas de 1,8m") !== undefined,
    "producción sigue generando su línea de mesas de 1,8m de siempre");
  const prodPorDebajo = buildChecklist("produccion", 40, 0, 0, 0, { numMesasBuffet: 1 });
  const prodSinTocar = buildChecklist("produccion", 40, 0, 0, 0, {});
  ok(item(prodPorDebajo, "Mobiliario", "Mesas de 1,8m") === item(prodSinTocar, "Mobiliario", "Mesas de 1,8m"),
    "con menos buffets que el mínimo de pax, la cuenta no baja del mínimo de siempre");
  const prodPorEncima = buildChecklist("produccion", 40, 0, 0, 0, { numMesasBuffet: 20 });
  ok(Number(item(prodPorEncima, "Mobiliario", "Mesas de 1,8m")) > Number(item(prodSinTocar, "Mobiliario", "Mesas de 1,8m")),
    "y con más buffets de los que caben en el mínimo, sí sube");

  // Cajas de madera para alturas: iba fija a "—" pasara lo que pasara. En el almacén
  // hay 4 de madera y 2 de plástico (6 en total), así que con buffet nunca puede pedir
  // más de eso; sin buffet se queda igual que siempre.
  ok(item(sinContestar, "Mobiliario, sala y decoración", "Cajas de madera para alturas") === "—",
    "sin buffet, las cajas de alturas se quedan en \"—\" como siempre");
  ok(item(conBuffet, "Mobiliario, sala y decoración", "Cajas de madera para alturas") === "3",
    "con 3 mesas de buffet, pide 3 cajas");
  const unBuffet = buildChecklist("boda", 90, 2, 4, 0, { numMesasBuffet: 1 });
  ok(item(unBuffet, "Mobiliario, sala y decoración", "Cajas de madera para alturas") === "2",
    "con solo 1 mesa, no baja de 2 (hace falta al menos una altura de verdad)");
  const buffetEnorme = buildChecklist("boda", 90, 2, 4, 0, { numMesasBuffet: 20 });
  ok(item(buffetEnorme, "Mobiliario, sala y decoración", "Cajas de madera para alturas") === "6",
    "y no pasa de 6, que es todo lo que hay en el almacén (4 madera + 2 plástico)");
  const prodConBuffet = buildChecklist("produccion", 40, 0, 0, 0, { numMesasBuffet: 3 });
  ok(item(prodConBuffet, "Mobiliario", "Cajas de madera para alturas") === "3",
    "y en producción, misma cuenta");
}

console.log("\n══ Mesa alta: 1 cada 10 personas, con tope en 15 (almacén) ══");
{
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === label);
    return it ? it[1] : undefined;
  };

  // Sin barra libre (cóctel y copas a 0), ni se calcula
  const sinBarra = buildChecklist("boda", 90, 0, 0, 0, {});
  ok(item(sinBarra, "Mobiliario, sala y decoración", "Mesa alta") === "—",
    "sin cóctel ni copas, no hay mesas altas que montar");

  // Con barra: 1 cada 10 personas (90 pax → 9 mesas altas)
  const sinNumBarras = buildChecklist("boda", 90, 2, 4, 0, {});
  ok(item(sinNumBarras, "Mobiliario, sala y decoración", "Mesa alta") === "9",
    `con barra: 1 cada 10 personas (90 → ${calcMesasAltas(90)})`);

  // Con 100 pax → 10 mesas altas; con 120 pax → 12 mesas altas
  const conUnaBarra = buildChecklist("boda", 100, 2, 4, 0, { numBarras: 1 });
  ok(item(conUnaBarra, "Mobiliario, sala y decoración", "Mesa alta") === "10",
    "100 pax → 10 mesas altas (1 cada 10 personas)");
  const conBarraPaxAlto = buildChecklist("boda", 120, 2, 4, 0, { numBarras: 1 });
  ok(item(conBarraPaxAlto, "Mobiliario, sala y decoración", "Mesa alta") === "12",
    "120 pax → 12 mesas altas");

  // Tope en 15 mesas altas (las que tenemos en almacén)
  const conTopeAlmacen = buildChecklist("boda", 180, 2, 4, 0, { numBarras: 2 });
  ok(item(conTopeAlmacen, "Mobiliario, sala y decoración", "Mesa alta") === "15",
    "180 pax → tope en 15 mesas altas (almacén)");

  // Sin barra libre (el cliente trae su bebida) pero SÍ se contesta "Nº de barras"
  const sinBarraConMesas = buildChecklist("boda", 90, 0, 0, 0, { numBarras: 1 });
  ok(item(sinBarraConMesas, "Mobiliario, sala y decoración", "Mesa alta") === "9",
    "sin barra pero con 'Nº de barras' contestado a mano, sí se calculan mesas altas (90 pax → 9)");
  const sinBarraSinMesas = buildChecklist("boda", 90, 0, 0, 0, { numBarras: 0 });
  ok(item(sinBarraSinMesas, "Mobiliario, sala y decoración", "Mesa alta") === "—",
    "y sin barra Y sin contestar, se queda en '—' como siempre (no cambia el caso normal)");
}

console.log("\n══ Cambiar el nombre se cambia en todos (apunte ↔ checklist) ══");
{
  const ap = (extra) => ({ id: "2027-05-01_boda-x", fecha: "2027-05-01", titulo: "Boda X", tipo: "boda", ...extra });
  // Calendario → checklist
  const antes = [ap({ evento: "Boda X" })];
  const renombrado = recordarTitulosAnteriores(antes, [ap({ titulo: "Boda Y", evento: "Boda X" })]);
  ok(renombrado[0].titulosAnteriores?.join() === "Boda X", "al cambiar el título de un apunte se apunta el que tenía");
  ok(!recordarTitulosAnteriores(antes, [ap({ evento: "Boda X", pax: 80 })])[0].titulosAnteriores,
    "y si solo cambia otro dato (pax) no se apunta nada");
  const sane = saneaLista(renombrado);
  ok(sane[0].titulosAnteriores?.join() === "Boda X", "saneaLista conserva los títulos anteriores (si no, el aviso se perdía al guardar)");
  const archivo = { "Boda X": { sinConfigurar: false } };
  const pend = renombresPendientes(sane, archivo);
  ok(pend.length === 1 && pend[0].de === "Boda X" && pend[0].a === "Boda Y", "la checklist con el nombre de antes se renombra al título nuevo");
  ok(renombresPendientes([ap({ titulo: "Boda Y", evento: "Boda X" })], archivo).length === 0,
    "sin pista de títulos anteriores NO se toca: un nombre puesto a propósito no es un cambio de título");
  ok(renombresPendientes(sane, { "Boda X": {}, "Boda Y": {} }).length === 0, "si el nombre nuevo ya es de otra checklist, no se pisa");
  ok(renombresPendientes(sane, {}).length === 0, "si la checklist ya no existe no hay nada que renombrar");
  // Tras renombrar y enlazar, no queda nada pendiente (no hay bucle)
  const enlazado = enlazarRenombre(sane, "Boda X", "Boda Y");
  ok(enlazado[0].evento === "Boda Y" && enlazado[0].titulo === "Boda Y", "el enlace pasa a apuntar al nombre nuevo");
  ok(renombresPendientes(enlazado, { "Boda Y": {} }).length === 0, "y ya no queda nada pendiente: idempotente, sin bucles");
  // Checklist → calendario
  const desdeChecklist = enlazarRenombre([ap({ evento: "Boda X" })], "Boda X", "Boda Z");
  ok(desdeChecklist[0].titulo === "Boda Z" && desdeChecklist[0].evento === "Boda Z" && desdeChecklist[0].titulosAnteriores?.join() === "Boda X",
    "renombrar la checklist cambia el título y el enlace de su apunte, apuntando el viejo");
  ok(renombresPendientes(desdeChecklist, { "Boda Z": {} }).length === 0, "y la checklist no se vuelve a renombrar de vuelta");
  const tituloPropio = enlazarRenombre([ap({ titulo: "Otro título", evento: "Boda X" })], "Boda X", "Boda Z");
  ok(tituloPropio[0].evento === "Boda Z" && tituloPropio[0].titulo === "Otro título", "si el apunte ya se llamaba distinto, solo se actualiza el enlace");
  const mismo = [ap({ evento: "Boda Q" })];
  ok(enlazarRenombre(mismo, "Boda X", "Boda Z") === mismo, "sin apunte enlazado devuelve la misma lista (no se escribe nada)");
  // Envíos hechos antes del cambio de nombre
  ok(destinoActual("Boda X", { "Boda Y": {} }, enlazado.map(a => ({ ...a, titulosAnteriores: ["Boda X"] }))) === "Boda Y",
    "un envío dirigido al nombre viejo va a la checklist renombrada, no crea otra");
  ok(destinoActual("Boda X", { "Boda X": {} }, []) === "Boda X" && destinoActual("Nueva", {}, []) === "Nueva",
    "y si el nombre existe, o no era de nadie, se queda como está");
  // Fallos cazados al revisar el cambio
  const compartida = [ap({ id: "a", titulo: "Boda X", evento: "Boda X" }), ap({ id: "b", titulo: "Boda X", evento: "Boda X" })];
  const soloEnlace = enlazarRenombre(compartida, "Boda X", "Boda Y", { soloEnlace: true });
  ok(soloEnlace.every(a => a.evento === "Boda Y") && soloEnlace.every(a => a.titulo === "Boda X"),
    "BUG evitado: al renombrar un apunte, los otros que comparten la checklist solo actualizan el enlace, no su título");
  const desdeChecklist2 = enlazarRenombre(compartida, "Boda X", "Boda Y");
  ok(desdeChecklist2.every(a => a.titulo === "Boda Y" && a.evento === "Boda Y"), "y al renombrar la CHECKLIST sí cambia el título de todos los que la nombraban");
  const conPista = [ap({ evento: "Boda Y", titulosAnteriores: ["Boda X"], fecha: "2027-05-01" })];
  ok(destinoActual("Boda X", { "Boda Y": { fechaEvento: "2027-05-01" } }, conPista, "2027-05-01") === "Boda Y", "un envío con la fecha del mismo evento va a la checklist renombrada");
  ok(destinoActual("Boda X", { "Boda Y": { fechaEvento: "2027-05-01" } }, conPista, "2028-09-09") === "Boda X",
    "BUG evitado: otro evento que reutiliza el nombre viejo en OTRA fecha crea el suyo, no se cuela en la checklist renombrada");
  const conB = recordarTitulosAnteriores([ap({ evento: "Boda X" })], [ap({ evento: "Boda X" }), ap({ id: "otro", titulo: "Boda Z", evento: "Boda X" })]);
  ok(!conB.find(a => a.id === "otro").titulosAnteriores,
    "BUG evitado: un apunte NUEVO que comparte checklist con otro no hereda su título como anterior (se llevaría la checklist)");
  const cambiaDeId = recordarTitulosAnteriores([ap({ evento: "Boda X" })], [ap({ id: "2027-05-01_boda-y", titulo: "Boda Y", evento: "Boda X" })]);
  ok(cambiaDeId[0].titulosAnteriores?.join() === "Boda X", "pero si el apunte cambia de id al renombrarlo (otro título) se reconoce por su checklist");
  const dosConPista = [ap({ id: "a", titulo: "Boda Y", evento: "Boda X", titulosAnteriores: ["Boda X"] }), ap({ id: "b", titulo: "Boda W", evento: "Boda X", titulosAnteriores: ["Boda X"] })];
  ok(renombresPendientes(dosConPista, { "Boda X": {} }).length === 1, "BUG evitado: dos apuntes con pista sobre la misma checklist no la duplican con dos nombres");
  const original = { "Boda X": { pax: 80, notas: "n" }, "Otra": {} };
  const movido = renombrarEnArchivo(original, [{ de: "Boda X", a: "Boda Y" }]);
  ok(movido["Boda Y"].pax === 80 && movido["Boda Y"].notas === "n" && movido["Boda Y"].nombreEvento === "Boda Y" && !("Boda X" in movido) && "Otra" in movido,
    "renombrar mueve la checklist con TODO su contenido y deja las demás");
  ok("Boda X" in original && !("Boda Y" in original), "y no modifica el archivo que recibe");
  ok(Object.keys(renombrarEnArchivo({ "Boda X": {}, "Boda Y": { pax: 1 } }, [{ de: "Boda X", a: "Boda Y" }])).length === 2
    && renombrarEnArchivo({ "Boda X": {}, "Boda Y": { pax: 1 } }, [{ de: "Boda X", a: "Boda Y" }])["Boda Y"].pax === 1, "y nunca pisa una que ya existe con el nombre nuevo");
  ok(saneaLista([ap({ titulosAnteriores: ["a", "a", " b ", "", 3, "c", "d", "e", "f"] })])[0].titulosAnteriores.join() === "b,c,d,e,f",
    "solo se guardan los últimos 5 títulos anteriores, sin repetir ni vacíos");
}

console.log("\n══ Platos con doble servicio: misma cuenta en los tres generadores ══");
{
  // Los tres generadores (boda, comida de grupo, producción) repetían la fórmula a mano;
  // ahora salen de una función compartida. Esta prueba fija los números de siempre para
  // que ninguno vuelva a separarse: 100 pax → 110 platos, y con doble 2×100+50 +10% = 275.
  const platos = (cats) => {
    for (const c of cats) { const it = c.items.find(x => String(x[0]).startsWith("Platos trinchero")); if (it) return it[1]; }
    return undefined;
  };
  for (const tipo of ["boda", "comunion", "cumpleanos", "corporativo", "produccion"]) {
    const una = buildChecklist(tipo, 100, 2, 4, 0, { llevaPlatos: true });
    const doble = buildChecklist(tipo, 100, 2, 4, 0, { llevaPlatos: true, dobleServicio: true });
    ok(platos(una) === "110", `${tipo}: sin doble servicio, 100 pax → 110 platos trinchero (con 10% de margen)`);
    ok(platos(doble) === "275", `${tipo}: con doble servicio, 100 pax → 275 platos (2×pax + 50, +10%)`);
  }
}

console.log("\n══ Primero + segundo: cubiertos y cristalería doblan por separado ══");
{
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === label);
    return it ? it[1] : undefined;
  };

  // Sin dobleServicio ni granular, nada dobla (comportamiento de siempre)
  const sinDoblar = buildChecklist("boda", 100, 2, 4, 0, { llevaCubiertos: true });
  const base = item(sinDoblar, "Vajilla", "Tenedores grandes");

  // dobleServicio a secas (eventos de antes de esta tarea, sin campos granulares):
  // TODOS los cubiertos doblan y vino/agua también, cava nunca — exactamente el
  // comportamiento viejo, para no romper nada ya guardado.
  const soloDobleServicio = buildChecklist("boda", 100, 2, 4, 0, { llevaCubiertos: true, dobleServicio: true });
  ok(Number(item(soloDobleServicio, "Vajilla", "Tenedores grandes")) > Number(base),
    "dobleServicio solo (sin granular) sigue doblando los tenedores, como siempre");
  ok(item(soloDobleServicio, "Vajilla", "Tenedores grandes") === item(soloDobleServicio, "Vajilla", "Cuchillos grandes"),
    "y cuchillos igual que tenedores: cae al mismo dobleServicio en los tres");
  const cristalConDobleServicio = calcCristaleria(100, 4, true, false, false);
  ok(cristalConDobleServicio.cava.u === calcCristaleria(100, 4, false, false, false).cava.u,
    "y la cava, con el booleano de siempre, nunca dobla (ni con dobleServicio)");

  // Granular DE VERDAD: solo el tenedor dobla, cuchillo y cuchara no
  const soloTenedor = buildChecklist("boda", 100, 2, 4, 0, {
    llevaCubiertos: true, dobleServicio: true, dobleTenedor: true, dobleCuchillo: false, dobleCuchara: false,
  });
  ok(Number(item(soloTenedor, "Vajilla", "Tenedores grandes")) > Number(base),
    "con el follow-up contestado, el tenedor dobla si se marcó");
  ok(item(soloTenedor, "Vajilla", "Cuchillos grandes") === base,
    "pero el cuchillo NO dobla si no se marcó, aunque dobleServicio sea true");

  // Cristalería granular: solo el vino dobla — la etiqueta lleva "(doble)" solo en
  // la línea que de verdad dobla, no en las otras (antes el sufijo iba atado al
  // dobleServicio de todo el evento, ahora va con el tipo concreto).
  const soloVinoDobla = buildChecklist("boda", 100, 2, 4, 0, {
    dobleServicio: true, dobleVino: true, dobleAgua: false, dobleCava: false,
  });
  const cristalBase = calcCristaleria(100, 4, false, false, false);
  ok(item(soloVinoDobla, "Cristalería", "Copas de vino") === undefined,
    "la línea de vino cambia de etiqueta a \"(doble)\" cuando dobla, no se queda con la de siempre");
  ok(Number(item(soloVinoDobla, "Cristalería", "Copas de vino (doble)")) > cristalBase.vino.u,
    "el vino dobla si se marcó en el follow-up");
  ok(Number(item(soloVinoDobla, "Cristalería", "Vasos de agua")) === cristalBase.agua.u,
    "pero el agua no, aunque dobleServicio sea true, y mantiene su etiqueta sin \"(doble)\"");

  // Mismo hilo en cumpleaños (comparte la misma fórmula de cubiertos/cristalería)
  const cumpleGranular = buildChecklist("cumpleanos", 80, 0, 3, 8, {
    llevaCubiertos: true, dobleServicio: true, dobleTenedor: true, dobleCuchillo: false, dobleCuchara: false,
  });
  const cumpleBase = buildChecklist("cumpleanos", 80, 0, 3, 8, { llevaCubiertos: true });
  ok(Number(item(cumpleGranular, "Vajilla, Cubertería y Cristalería", "Tenedores grandes")) > Number(item(cumpleBase, "Vajilla, Cubertería y Cristalería", "Tenedores grandes")),
    "cumpleaños: el tenedor dobla si se marcó");
  ok(item(cumpleGranular, "Vajilla, Cubertería y Cristalería", "Cuchillos grandes") === item(cumpleBase, "Vajilla, Cubertería y Cristalería", "Cuchillos grandes"),
    "cumpleaños: pero el cuchillo no, si no se marcó");
}

console.log("\n══ Quién va a cada evento: horas e importe ══");
{
  // Una boda acaba de madrugada. Entrar a las 17:00 y salir a las 3:00 son DIEZ horas,
  // no menos catorce: restando a secas el total salía negativo y el coste, disparatado.
  ok(horasEntre("17:00", "03:00") === 10, "un turno que acaba de madrugada cuenta las horas bien (17:00→03:00 = 10h)");
  ok(horasEntre("08:00", "14:30") === 6.5, "y uno normal también (08:00→14:30 = 6,5h)");
  ok(horasEntre("08:00", "") === null && horasEntre("", "") === null,
    "sin las dos horas no se inventa una duración");

  // Un asignado sin nombre no es nadie: no se guarda
  ok(saneaAsignados([{ nombre: "Fulanita", rol: "sala" }, { nombre: "  ", rol: "sala" }, null]).length === 1,
    "un asignado sin nombre no se guarda");
  ok(saneaAsignados([{ nombre: "Mengano", rol: "inventado" }])[0].rol === "sala",
    "un rol que no existe cae en sala");

  const gente = [
    { nombre: "Fulanita", rol: "sala", inicio: "15:00", fin: "01:00", importe: 110 },
    { nombre: "Mengano", rol: "logistica", inicio: "07:30", fin: "23:00", importe: 130 },
    { nombre: "Zutana", rol: "cocina" },
  ];
  const r = resumenAsignados(gente);
  ok(r.total === 3 && r.porRol.sala === 1 && r.porRol.cocina === 1 && r.porRol.logistica === 1,
    "se cuenta cuánta gente hay de cada rol");
  ok(r.horas === 25.5 && r.importe === 240,
    `y se suman horas e importe solo de quien los tiene (${r.horas}h · ${r.importe}€)`);
  // Un total a medias se dice, no se disfraza de total: si no, se cierra un evento
  // creyendo que cuesta 240 cuando falta por meter a un tercio de la gente.
  ok(r.sinHoras === 1 && r.sinImporte === 1,
    "y se avisa de cuántos van sin horario y sin importe");

  // Lo que falta por cubrir, contra lo que hace falta de verdad
  const falta = personalQueFalta(personalNecesario("boda", 135), gente);
  ok(falta.sala === 14 && falta.cocina === 4 && falta.logistica === 2,
    `de una boda de 135 pax, con tres asignados faltan ${falta.sala} de sala y ${falta.logistica} de logística`);
  ok(personalQueFalta({ sala: 2, cocina: 1, logistica: 1 }, gente).sala === 1,
    "y si sobra gente de un rol, no sale un número negativo");
}

console.log("\n══ Tareas: tienen fecha, pero no son eventos ══");
{
  // La hoja de pared está llena de pruebas de menú y visitas técnicas. Antes no tenían
  // tipo, así que no cabían en el calendario — que es tanto como no tenerlas.
  const lista = saneaLista([
    { fecha: "2026-09-03", titulo: "Prueba de menú", tipo: "tarea" },
    { fecha: "2026-09-03", titulo: "Visita técnica", tipo: "tarea" },
    { fecha: "2026-09-12", titulo: "Boda una", tipo: "boda" },
    { fecha: "2026-09-12", titulo: "Boda otra", tipo: "boda" },
  ]);
  ok(lista.length === 4 && lista.filter(a => a.tipo === "tarea").length === 2,
    "una tarea se guarda como tarea, no se convierte en boda por defecto");
  // Lo importante: dos tareas el mismo día NO son un choque. Si contaran, el aviso de
  // "dos eventos el mismo día" saltaría por dos llamadas de teléfono y dejaría de
  // mirarse justo el día que hay dos bodas de verdad.
  const dias = choques(lista).map(c => c.dia);
  ok(dias.length === 1 && dias[0] === "2026-09-12",
    `solo choca el día de las dos bodas, no el de las dos tareas → ${JSON.stringify(dias)}`);
  // Y un tipo que no existe cae en boda, que es el comportamiento de siempre
  ok(saneaLista([{ fecha: "2026-09-03", titulo: "X", tipo: "inventado" }])[0].tipo === "boda",
    "un tipo desconocido sigue cayendo en boda, como antes");
}

console.log("\n══ Traer apuntes de golpe sobre un calendario que ya tiene datos ══");
{
  // "Traer" (Traer.jsx) solo salía abierto con el calendario vacío: con datos ya
  // puestos no había forma de pegar una hoja entera sin borrar lo que ya había primero.
  // mezclaApuntes es lo que deja añadir sin pisar: un id que ya estuviera (misma fecha
  // y título) se descarta de los nuevos, gana el que ya estaba.
  const yaHabia = saneaLista([
    { fecha: "2026-09-12", titulo: "Boda Ana y Luis", tipo: "boda", pax: 120, notas: "Ya confirmado el menú" },
    { fecha: "2026-09-20", titulo: "Comunión García", tipo: "comunion" },
  ]);
  const traidos = saneaLista([
    { fecha: "2026-09-12", titulo: "Boda Ana y Luis", tipo: "boda" }, // mismo id: sin pax ni notas
    { fecha: "2026-10-05", titulo: "Cumpleaños Marta", tipo: "cumpleanos" },
  ]);
  const nuevos = mezclaApuntes(yaHabia, traidos);
  ok(nuevos.length === 1 && nuevos[0].titulo === "Cumpleaños Marta",
    "solo entra el que de verdad es nuevo, no el que ya estaba con otro id igual");
  const final = saneaLista([...yaHabia, ...nuevos]);
  const boda = final.find(a => a.id === yaHabia[0].id);
  ok(boda.pax === 120 && boda.notas === "Ya confirmado el menú",
    "y lo que ya había NO se pisa: el pax y las notas puestas a mano se quedan");
  ok(final.length === 3, `el total suma bien: 2 que ya había + 1 nuevo → ${final.length}`);

  // Traer la MISMA hoja dos veces (el caso normal de "se me olvidó algo, la peno otra
  // vez") no debe duplicar nada de lo que ya se trajo la primera vez.
  const reenviado = mezclaApuntes(saneaLista([...yaHabia, ...nuevos]), traidos);
  ok(reenviado.length === 0, "repetir el mismo pegado no añade nada de segundas");
}

console.log("\n══ Limpiar el calendario: qué sobra tras las importaciones ══");
{
  // Lo que dejó la hoja de pared en el calendario de verdad, con nombres inventados:
  // el mismo evento con la gente en el título, un "Posible" ya confirmado y días del
  // mes de al lado leídos con el mes del bloque (el 1 de mayo, también el 1 de abril).
  ok(nucleoDeTitulo("Posible Produ X 73 PAX").nucleo === "produ x" && nucleoDeTitulo("Posible Produ X").tentativo,
    "el núcleo de un título quita la gente y el «posible»");
  const lista = saneaLista([
    { fecha: "2026-10-08", titulo: "Produ X", tipo: "produccion" },
    { fecha: "2026-10-08", titulo: "Produ X 73 PAX", tipo: "produccion", pax: 73, hora: "08:00" },
    { fecha: "2026-10-09", titulo: "Posible Produ Y", tipo: "produccion" },
    { fecha: "2026-10-09", titulo: "Produ Y", tipo: "produccion" },
    { fecha: "2026-04-01", titulo: "Boda Ana y Luis", tipo: "boda" },
    { fecha: "2026-05-01", titulo: "Boda Ana y Luis", tipo: "boda", hora: "13:00" },
    { fecha: "2026-09-30", titulo: "Comunión Pepa", tipo: "comunion" },
    { fecha: "2026-10-30", titulo: "Comunión Pepa", tipo: "comunion" },
    { fecha: "2026-06-15", titulo: "Corporativo Z", tipo: "corporativo" },
    { fecha: "2026-07-15", titulo: "Corporativo Z", tipo: "corporativo" },
    // Dos camiones el mismo día son dos camiones: lo que no es evento no se toca
    { fecha: "2026-10-08", titulo: "Camión Covey", tipo: "recogida" },
    { fecha: "2026-10-08", titulo: "Camión  covey", tipo: "recogida" },
    // Con checklist creada: se enseña, pero no se marca nunca solo
    { fecha: "2026-11-02", titulo: "Boda Con Checklist", tipo: "boda" },
    { fecha: "2026-11-02", titulo: "Boda con checklist 120 pax", tipo: "boda", evento: "Boda con checklist 120 pax" },
    { fecha: "2026-11-03", titulo: "Boda Otra", tipo: "boda", evento: "Boda Otra" },
    { fecha: "2026-11-03", titulo: "Boda otra (90 pax)", tipo: "boda", personal: [{ nombre: "Fulanita", rol: "camarero" }] },
  ]);
  const grupos = sugerenciasDeLimpieza(lista);
  const de = (clase, fecha) => grupos.find(g => g.clase === clase && g.apuntes.some(a => a.fecha === fecha));
  const rep = de("repetido", "2026-10-08");
  ok(rep && rep.apuntes.length === 2 && rep.queda === "2026-10-08_produ-x-73-pax" && rep.quitar.join() === "2026-10-08_produ-x",
    "repetido: se queda el que trae más datos (hora y gente) y se marca el otro");
  const pos = de("posible", "2026-10-09");
  ok(pos && pos.queda === "2026-10-09_produ-y" && pos.quitar.join() === "2026-10-09_posible-produ-y",
    "«Posible Produ Y» sobra si «Produ Y» ya está ese mismo día");
  ok(de("mes", "2026-04-01")?.quitar.join() === "2026-04-01_boda-ana-y-luis",
    "mes cruzado a principios de mes: sobra el del mes de ANTES (el 1 de mayo se leyó en abril)");
  ok(de("mes", "2026-10-30")?.quitar.join() === "2026-10-30_comunion-pepa",
    "mes cruzado a final de mes: sobra el del mes de DESPUÉS (el 30 de septiembre se leyó en octubre)");
  const medio = de("mes", "2026-06-15");
  ok(medio && medio.quitar.length === 0 && medio.queda === null,
    "a mitad de mes no hay regla: se enseña la pareja y no se marca ninguno");
  ok(!grupos.some(g => g.apuntes.some(a => a.tipo === "recogida")), "dos recogidas iguales el mismo día no se tocan");
  const conCheck = de("repetido", "2026-11-02");
  ok(conCheck && conCheck.queda === "2026-11-02_boda-con-checklist-120-pax" && conCheck.quitar.join() === "2026-11-02_boda-con-checklist",
    "con checklist creada, ese es el que se queda");
  const ambos = de("repetido", "2026-11-03");
  ok(ambos && ambos.quitar.length === 0, "si los dos tienen trabajo dentro (checklist, personal), no se marca ninguno");
  ok(grupos.every(g => g.quitar.every(id => !lista.find(a => a.id === id).evento)),
    "nunca se sugiere borrar uno con checklist");
  ok(sugerenciasDeLimpieza(saneaLista([{ fecha: "2026-01-31", titulo: "Boda Q", tipo: "boda" }, { fecha: "2026-02-28", titulo: "Boda Q", tipo: "boda" }])).length === 0,
    "el 31 de enero no tiene «mismo día» en febrero: no se inventa pareja");
  ok(sugerenciasDeLimpieza([]).length === 0 && sugerenciasDeLimpieza(null).length === 0, "sin apuntes, nada que limpiar");

  const candidatos = [
    { id: "origen", fecha: "2027-01-03", titulo: "Boda Zeta", tipo: "boda" },
    { id: "primero", fecha: "2027-02-03", titulo: "Posible Boda Zeta", tipo: "boda" },
    { id: "segundo", fecha: "2027-02-03", titulo: "Boda Zeta", tipo: "boda" },
  ];
  // El posible de febrero ya se agrupa con su confirmado antes de cruzar los meses.
  assert.deepEqual(sugerenciasDeLimpieza(candidatos).map(g => [g.clase, g.queda, g.quitar]), [
    ["posible", "segundo", ["primero"]],
  ]);
  const elegibles = [
    candidatos[0],
    { ...candidatos[1], titulo: "Boda Zeta Norte" },
    { ...candidatos[2], titulo: "Boda Zeta Sur" },
  ];
  assert.deepEqual(sugerenciasDeLimpieza(elegibles).map(g => [g.clase, g.queda, g.quitar]), [
    ["mes", "primero", ["origen"]],
  ]);

  let lecturasFecha = 0;
  const muchasFechas = Array.from({ length: 60 }, (_, i) => {
    const fecha = `2027-0${1 + Math.floor(i / 20)}-${String(1 + i % 20).padStart(2, "0")}`;
    return {
      id: `ejemplo-${i}`, titulo: `Evento ficticio serie ${i} código`, tipo: "boda",
      get fecha() { lecturasFecha++; return fecha; },
    };
  });
  ok(sugerenciasDeLimpieza(muchasFechas).length === 0 && lecturasFecha < muchasFechas.length * 20,
    "BUG evitado: para sugerir limpieza no se vuelven a recorrer todas las fechas por cada apunte");

  // "Mira por si en calendario también están repetidos" (el dueño): el título de la hoja
  // y el escrito a mano no eran iguales letra a letra, y el mismo evento estaba también
  // al día siguiente. Mismo criterio que el archivo de checklists (repetidos.js).
  const hoja = saneaLista([
    { fecha: "2027-10-09", titulo: "BODA FULANITA Y MENGANO EN LA FINCA?", tipo: "boda" },
    { fecha: "2027-10-09", titulo: "Boda Fulanita y Mengano", tipo: "boda", hora: "13:00" },
    { fecha: "2027-10-10", titulo: "Boda Fulanita y Mengano", tipo: "boda" },
    { fecha: "2027-10-08", titulo: "Produ Zeta", tipo: "produccion" },
    { fecha: "2027-10-09", titulo: "Produ Zeta", tipo: "produccion" },
    { fecha: "2027-10-20", titulo: "Boda", tipo: "boda" },
    { fecha: "2027-10-20", titulo: "Boda Zutana", tipo: "boda" },
  ]);
  const g2 = sugerenciasDeLimpieza(hoja);
  const repHoja = g2.find(g => g.clase === "repetido" && g.apuntes.some(a => a.fecha === "2027-10-09"));
  ok(repHoja && repHoja.quitar.join() === "2027-10-09_boda-fulanita-y-mengano-en-la-finca",
    "el título de la hoja y el escrito a mano, el mismo día, son repetidos: sobra el que trae menos datos");
  const seguidos = g2.find(g => g.clase === "dia");
  ok(seguidos && seguidos.quitar.length === 0 && seguidos.apuntes.map(a => a.fecha).join() === "2027-10-09,2027-10-10"
    && seguidos.apuntes[0].hora === "13:00",
    "y al día siguiente otra vez: sale la pareja, con el que se queda del 9, sin marcar ninguno (el día bueno lo sabe quien mira)");
  ok(!g2.some(g => g.apuntes.some(a => a.tipo === "produccion")), "un rodaje de dos días seguidos no es un repetido");
  ok(!g2.some(g => g.apuntes.some(a => a.titulo === "Boda")), "«Boda» a secas no casa con todas las bodas del día");

  // Con los datos de verdad salían como "días seguidos" un evento de empresa de cuatro
  // días apuntado día a día, y otro de dos con su checklist cada día: no son errores.
  const largos = saneaLista([
    ...["2027-09-28", "2027-09-29", "2027-09-30", "2027-10-01"].map(fecha => ({ fecha, titulo: "CONGRESO ZETA", tipo: "corporativo" })),
    { fecha: "2027-11-05", titulo: "Evento Perengano", tipo: "corporativo", evento: "Evento Perengano" },
    { fecha: "2027-11-06", titulo: "EVENTO PERENGANO", tipo: "corporativo", evento: "EVENTO PERENGANO" },
  ]);
  ok(!sugerenciasDeLimpieza(largos).some(g => g.clase === "dia"),
    "tres días o más seguidos son un evento largo, y dos con su checklist cada uno se montaron a propósito: ninguno sale como «días seguidos»");
}

console.log("\n══ Limpiar el calendario: marcar lo que sobra desde una lista pegada ══");
{
  // Lo que las sugerencias no ven (tareas, recogidas, días cerrados en el mes
  // equivocado: solo miran eventos) lo encuentra quien cruza la hoja con la app, y lo
  // pasa en una lista. "No quiero hacerlo uno a uno" (el dueño): se pega y se marca todo.
  const cal = saneaLista([
    { fecha: "2026-09-28", titulo: "Tarea Zeta", tipo: "tarea" },
    { fecha: "2026-10-28", titulo: "Tarea Zeta", tipo: "tarea" },
    { fecha: "2026-11-02", titulo: "Día cerrado", tipo: "cerrado" },
    { id: "2026-12-04_id-a-mano", fecha: "2026-12-04", titulo: "Evento Ypsilon", tipo: "corporativo" },
    { fecha: "2026-10-30", titulo: "Boda Con Gente", tipo: "boda", personal: [{ nombre: "Fulanita", rol: "camarero" }] },
  ]);
  const r = grupoDeLista(cal, JSON.stringify([
    "2026-10-28_tarea-zeta",
    { fecha: "2026-11-02", titulo: "DÍA CERRADO" },
    { fecha: "2026-12-04", titulo: "Evento Ypsilon" },
    "2026-10-28_tarea-zeta",
    "2026-01-01_no-existe",
    { fecha: "2026-10-30", titulo: "Boda con gente" },
  ]));
  ok(!r.error && r.grupo && r.grupo.clase === "lista", "una lista válida da un grupo propio");
  ok(r.grupo.apuntes.map(a => a.fecha).join() === "2026-10-28,2026-10-30,2026-11-02,2026-12-04",
    "encuentra por id y por fecha+título (sin mayúsculas ni tildes), sin repetir, en orden de fecha");
  ok(r.grupo.apuntes.some(a => a.id === "2026-12-04_id-a-mano"),
    "también el que tiene un id que no sale de su título (por fecha+título, no por id calculado)");
  ok(r.grupo.quitar.join() === "2026-10-28_tarea-zeta,2026-11-02_dia-cerrado,2026-12-04_id-a-mano",
    "marca todo lo de la lista menos lo que tiene personal o checklist: ese se enseña sin marcar");
  ok(!r.grupo.quitar.includes("2026-09-28_tarea-zeta"), "el del día bueno, que no está en la lista, no se toca");
  ok(r.noEstan.join() === "2026-01-01_no-existe", "y dice lo que no ha encontrado, para no dar por borrado lo que no estaba");
  ok(grupoDeLista(cal, "esto no es json").error && grupoDeLista(cal, '{"id":"x"}').error,
    "si no es una lista JSON, error y no se marca nada");
  const nada = grupoDeLista(cal, '["2026-01-01_no-existe"]');
  ok(!nada.error && nada.grupo === null && nada.noEstan.length === 1, "si no encuentra ninguno, no hay grupo pero sí la lista de no encontrados");
}

console.log("\n══ Dos apuntes iguales el mismo día se numeran para distinguirlos ══");
{
  // "Camión Covey" pedido dos veces el mismo día se veía idéntico en el chip del
  // mes: sin abrir el día, no había forma de saber que eran dos furgonetas y no una
  // repetida por error.
  const dia = [
    { id: "a1", titulo: "Camión Covey", tipo: "logistica" },
    { id: "a2", titulo: "Boda Marina", tipo: "boda" },
    { id: "a3", titulo: "Camión Covey", tipo: "logistica" },
  ];
  const numero = numeraRepetidos(dia);
  ok(numero.a1 === 1 && numero.a3 === 2 && numero.a2 === undefined,
    `solo se numeran los que de verdad se repiten → ${JSON.stringify(numero)}`);

  // Un día sin nada repetido no numera a nadie: no hay que ir arrastrando un "1"
  // detrás de cada apunte que no lo necesita.
  const sinRepetidos = numeraRepetidos([
    { id: "b1", titulo: "Boda Ana", tipo: "boda" },
    { id: "b2", titulo: "Camión Covey", tipo: "logistica" },
  ]);
  ok(Object.keys(sinRepetidos).length === 0, "sin repetidos, no se numera nada");
}

console.log("\n══ Los dos enlaces del calendario ══");
{
  // Qué modo abre cada dirección. El que se equivoque aquí abre el calendario de verdad
  // a quien solo tenía que mirar, así que se comprueban los tres casos y los bordes.
  ok(enlaceDeLaUrl("") === null, "sin parámetros es el equipo, que entra por login");
  ok(enlaceDeLaUrl("?abrir=Boda%20X") === null, "un parámetro de otra app no abre ningún modo de enlace");

  const editar = enlaceDeLaUrl("?cal=kq7mfp2xd4rj");
  ok(editar && editar.modo === MODOS.EDICION && editar.codigo === "kq7mfp2xd4rj",
    "?cal= abre en modo edición con su código");

  const mirar = enlaceDeLaUrl("?ver=wz3nbh8tsy6c");
  ok(mirar && mirar.modo === MODOS.LECTURA && mirar.codigo === "wz3nbh8tsy6c",
    "?ver= abre en modo solo lectura");

  // Un código vacío NO es un modo: "?ver=" entraría en solo lectura contra el documento
  // "", que no existe, y se quedaría en un calendario en blanco sin explicación.
  ok(enlaceDeLaUrl("?ver=") === null && enlaceDeLaUrl("?cal=%20%20") === null,
    "un código vacío o en blanco no cuenta como enlace");

  // Con los dos puestos manda el de editar: es el más restrictivo de conceder por error
  // en la dirección contraria (quedarse mirando cuando podías editar se nota; poder
  // editar cuando solo tenías que mirar, no).
  const ambos = enlaceDeLaUrl("?ver=aaa&cal=bbb");
  ok(ambos.modo === MODOS.EDICION, "con los dos parámetros gana el de edición");

  // La dirección de la app del calendario, se copie el enlace desde donde se copie
  const casos = [
    ["https://x.github.io/Repo/calendario/index.html", "https://x.github.io/Repo/calendario/"],
    ["https://x.github.io/Repo/calendario/", "https://x.github.io/Repo/calendario/"],
    // Desde dentro de la checklist: el enlace tiene que salir apuntando al CALENDARIO,
    // no a la checklist. Es el caso que más se va a usar.
    ["https://x.github.io/Repo/checklist/index.html", "https://x.github.io/Repo/calendario/"],
    ["https://x.github.io/Repo/formulario/", "https://x.github.io/Repo/calendario/"],
    ["http://localhost:4178/pruebas/calendario.html", "http://localhost:4178/calendario/"],
    ["https://x.github.io/Repo/", "https://x.github.io/Repo/calendario/"],
  ];
  casos.forEach(([desde, espera]) => {
    ok(direccionDelCalendario(desde) === espera,
      `desde ${desde} → ${direccionDelCalendario(desde)}`);
  });
  ok(direccionDelCalendario("esto no es una dirección") === "",
    "una dirección rota devuelve vacío, no revienta el panel entero");

  // Y los enlaces completos, que es lo que se pega en un WhatsApp
  const es = enlacesDeCalendario("https://x.github.io/Repo/checklist/index.html", { codigo: "aaa", ver: "bbb" });
  ok(es.editar === "https://x.github.io/Repo/calendario/?cal=aaa", `el editable: ${es.editar}`);
  ok(es.ver === "https://x.github.io/Repo/calendario/?ver=bbb", `el de mirar: ${es.ver}`);
  // Lo importante de los dos enlaces: el de mirar NO lleva dentro el código de editar.
  // Si lo llevara, cualquiera que reciba el de ver podría cambiarse el parámetro y
  // ponerse a editar, y los dos enlaces serían el mismo con otra pintura.
  ok(!es.ver.includes("aaa"), "el enlace de mirar no contiene el código de edición");

  // Y de vuelta: lo que se genera se entiende igual al abrirlo
  ok(enlaceDeLaUrl(new URL(es.ver).search).modo === MODOS.LECTURA
     && enlaceDeLaUrl(new URL(es.editar).search).modo === MODOS.EDICION,
    "los enlaces generados se leen de vuelta en el modo que les toca");

  // Lo que se ENSEÑA no es lo que se copia. El entero mide unos 70 caracteres: en un
  // móvil solo se veía "https://r2fod.github.io/Generate_Ch…", justo la parte IDÉNTICA
  // en los dos. Mandar el editable creyendo que mandabas el de mirar no tiene arreglo:
  // ese enlace no se le quita a una persona sin invalidárselo a todas.
  ok(enlaceCorto(es.ver) === "…/calendario/?ver=bbb",
    `el enlace se enseña corto y por el final → "${enlaceCorto(es.ver)}"`);
  ok(enlaceCorto(es.editar) === "…/calendario/?cal=aaa",
    `y así se distingue de un vistazo del otro → "${enlaceCorto(es.editar)}"`);
  ok(enlaceCorto(es.ver).length < 30,
    `y cabe en un móvil estrecho (${enlaceCorto(es.ver).length} caracteres)`);
  // Pero lo que se copia y lo que abre el botón sigue siendo el ENTERO: un enlace
  // recortado que alguien pegue no lleva a ninguna parte.
  ok(es.ver.startsWith("https://") && es.ver.length > enlaceCorto(es.ver).length,
    "lo que se copia sigue siendo el enlace entero, no el recortado");
  ok(enlaceCorto("esto no es una dirección") === "esto no es una dirección",
    "y algo que no es una dirección se enseña tal cual, sin reventar");

  // Sin códigos todavía (recién estrenado, o sin nube) no se ofrece un enlace roto
  ok(enlacesDeCalendario("https://x.github.io/Repo/calendario/", null) === null
     && enlacesDeCalendario("https://x.github.io/Repo/calendario/", { codigo: "aaa", ver: "" }) === null,
    "sin los dos códigos no se ofrece ningún enlace");
}

console.log("\n══ De un apunte del calendario a una checklist empezada ══");
{
  const hoy = new Date("2026-09-01T09:00:00");
  const dia = (n) => {
    const f = new Date(2026, 8, 1 + n);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
  };

  const e = estadoDesdeApunte({
    fecha: dia(5), titulo: "Boda de prueba", tipo: "boda", pax: 120, sitio: "Finca inventada", hora: "14:00",
  });
  ok(e.evento === "boda" && e.nombreEvento === "Boda de prueba" && e.fechaEvento === dia(5),
    "el tipo, el nombre y el día pasan tal cual a la checklist");
  ok(e.pax === 120 && e.ubicacion === "Finca inventada" && e.horaInicio === "14:00",
    "y también los pax, el sitio y la hora, que es lo que no hay que volver a teclear");

  // LO IMPORTANTE: el objeto va INCOMPLETO. La checklist lee cada campo con "?? por
  // defecto", así que todo lo que no esté aquí arranca limpio. Si se colara un campo de
  // más, se estaría fijando en la checklist nueva un valor que nadie ha elegido.
  ok(Object.keys(e).sort().join(",") === "evento,fechaEvento,horaInicio,nombreEvento,pax,sinConfigurar,ubicacion",
    `solo van los seis campos que el apunte sabe, más la marca → ${Object.keys(e).join(", ")}`);
  // LA MARCA: sin ella, una checklist recién nacida se ve EXACTAMENTE igual que una
  // terminada —mismo aspecto, mismos valores por defecto— y nadie sabría que el pax que
  // lee es el de fábrica. Cargar un camión con eso es el fallo caro de todo esto.
  ok(e.sinConfigurar === true,
    "lo creado se marca como pendiente de configurar, para que no se confunda con una terminada");

  // Un apunte a medias (lo normal cuando te acaban de dar la fecha) no inventa nada
  const flaco = estadoDesdeApunte({ fecha: dia(3), titulo: "Boda sin datos", tipo: "boda" });
  ok(Object.keys(flaco).sort().join(",") === "evento,fechaEvento,nombreEvento,sinConfigurar",
    `sin pax ni sitio ni hora no se manda ninguno de los tres → ${Object.keys(flaco).join(", ")}`);
  ok(!("pax" in flaco),
    "y sobre todo NO se manda pax: un 0 pisaría el 80 por defecto y saldría una checklist de cero personas");

  // Lo que no es un evento no tiene checklist que empezar
  ["vacaciones", "recogida", "cerrado", "tarea"].forEach(tipo => {
    ok(estadoDesdeApunte({ fecha: dia(2), titulo: "X", tipo }) === null,
      `un apunte de tipo "${tipo}" no genera checklist`);
  });
  ok(estadoDesdeApunte({ fecha: "", titulo: "", tipo: "boda" }) === null,
    "y un apunte sin día ni nombre tampoco");

  // La gente asignada NO se hereda: en el calendario es previsión de turnos y coste, y
  // en la checklist "numCamareros" mueve cantidades de material. Colarlo cambiaría
  // cuánta comida se carga por lo que alguien apuntó como horario.
  const conGente = estadoDesdeApunte({
    fecha: dia(5), titulo: "Boda con gente", tipo: "boda", pax: 100,
    personal: [{ nombre: "Fulanita", rol: "sala", inicio: "08:00", fin: "02:00", importe: 110 }],
  });
  ok(!("numCamareros" in conGente) && !("personal" in conGente) && !("logisticaEquipo" in conGente),
    "la gente asignada del calendario no se cuela en la checklist");

  // Y los que hay que ofrecer: los que vienen y todavía no tienen checklist
  const lista = saneaLista([
    { fecha: dia(3), titulo: "Boda con checklist", tipo: "boda", evento: "Boda con checklist" },
    { fecha: dia(4), titulo: "Boda sin checklist", tipo: "boda" },
    { fecha: dia(40), titulo: "Boda muy lejos", tipo: "boda" },
    { fecha: dia(2), titulo: "Vacaciones de alguien", tipo: "vacaciones" },
  ]);
  const faltan = apuntesPorPromover(lista, { hoy }).map(a => a.titulo);
  ok(faltan.length === 1 && faltan[0] === "Boda sin checklist",
    `solo se ofrece la que viene y no la tiene → ${JSON.stringify(faltan)}`);
  // Lo pasado no se promueve: crear la checklist de una boda de hace un mes solo
  // ensucia el archivo, y encima aparecería en el desplegable de la oficina.
  const conPasada = saneaLista([...lista, { fecha: "2026-08-20", titulo: "Boda de agosto", tipo: "boda" }]);
  ok(!apuntesPorPromover(conPasada, { hoy }).some(a => a.titulo === "Boda de agosto"),
    "un evento que ya pasó no se promueve");
}

console.log("\n══ Qué checklists se crean solas, y cuáles NO ══");
{
  const hoy = new Date("2026-09-01T09:00:00");
  const lista = saneaLista([
    { fecha: "2026-09-04", titulo: "Boda nueva", tipo: "boda", pax: 120, sitio: "Finca inventada" },
    { fecha: "2026-09-06", titulo: "Boda ya montada", tipo: "boda", pax: 90 },
    { fecha: "2026-09-08", titulo: "Boda ya enlazada", tipo: "boda", evento: "Boda ya enlazada" },
    { fecha: "2026-11-20", titulo: "Boda de noviembre", tipo: "boda", pax: 200 },
    { fecha: "2026-09-05", titulo: "Vacaciones de alguien", tipo: "vacaciones" },
    { fecha: "2026-09-07", titulo: "Prueba de menú", tipo: "tarea" },
  ]);
  // El archivo YA tiene dos de ellas: una con trabajo hecho dentro y otra que además
  // está enlazada desde su apunte. El enlace solo vale si el evento sigue existiendo —
  // uno que apunte a algo borrado se vuelve a crear (se comprueba más abajo).
  const archivo = {
    "Boda ya montada": { evento: "boda", pax: 95, checkeados: { "Bebida::Cerveza": true }, itemsManuales: [{ nombre: "Hielo" }] },
    "Boda ya enlazada": { evento: "boda", pax: 70 },
  };

  const { nuevas, enlaces } = checklistsPorCrear(lista, archivo, { hoy });

  ok(Object.keys(nuevas).length === 1 && nuevas["Boda nueva"],
    `solo se crea la que falta de verdad → ${JSON.stringify(Object.keys(nuevas))}`);

  // LA REGLA QUE PROTEGE EL TRABAJO: una checklist que ya existe NO se toca. Pisarla con
  // una recién nacida borraría sus checks y sus items a mano — justo lo que no se puede
  // permitir que pase solo, sin que nadie lo haya pedido.
  ok(!nuevas["Boda ya montada"],
    "una checklist que ya existe NO se sobrescribe, aunque el apunte no esté enlazado");
  ok(archivo["Boda ya montada"].checkeados["Bebida::Cerveza"] === true
     && archivo["Boda ya montada"].itemsManuales.length === 1,
    "y el archivo que se le pasa no se toca: los checks y los items a mano siguen ahí");

  // Pero sí se ENLAZA: el apunte se queda pegado a la que ya había, para que no vuelva
  // a intentarlo en cada apertura.
  const porNombre = Object.fromEntries(enlaces.map(e => [e.nombre, e]));
  ok(porNombre["Boda ya montada"] && porNombre["Boda ya montada"].nueva === false,
    "la que ya existía se enlaza, pero no cuenta como creada");
  ok(porNombre["Boda nueva"].nueva === true, "y la que se crea sí cuenta como nueva");

  ok(!porNombre["Boda ya enlazada"], "la que ya tenía checklist no se vuelve a mirar");
  ok(!porNombre["Boda de noviembre"], "la de dentro de dos meses todavía no: aún puede moverse");
  ok(!porNombre["Vacaciones de alguien"] && !porNombre["Prueba de menú"],
    "y ni las vacaciones ni una prueba de menú generan checklist");

  // Bug real visto en producción: el asistente proponía crear 5 bodas de dentro de
  // 19-26 días, decía "Hecho" y no se creaba ninguna — porque este mismo filtro de
  // "próximo" (los 14 días de arriba) se aplicaba TAMBIÉN cuando ya se había elegido a
  // mano, por id, exactamente cuáles crear. dias: Infinity es el bypass: quien ya
  // decidió qué crear no necesita que se le vuelva a filtrar por fecha.
  const { nuevas: conBypass } = checklistsPorCrear(lista, archivo, { hoy, dias: Infinity });
  ok(conBypass["Boda de noviembre"],
    "con dias: Infinity, la de dentro de dos meses SÍ se crea si se pide explícitamente");

  // Lo creado lleva lo que sabe el calendario, que es de lo que se trata
  ok(nuevas["Boda nueva"].evento === "boda" && nuevas["Boda nueva"].pax === 120
     && nuevas["Boda nueva"].ubicacion === "Finca inventada" && nuevas["Boda nueva"].fechaEvento === "2026-09-04",
    "lo creado llega con el tipo, el pax, el sitio y el día del apunte");

  // Dos apuntes que se llamen igual dentro de la misma tanda son UN evento, no dos
  const dobles = saneaLista([
    { fecha: "2026-09-04", titulo: "Boda repetida", tipo: "boda" },
    { fecha: "2026-09-05", titulo: "Boda repetida", tipo: "boda" },
  ]);
  const r = checklistsPorCrear(dobles, {}, { hoy });
  ok(Object.keys(r.nuevas).length === 1 && r.enlaces.filter(e => e.nueva).length === 1,
    "dos apuntes con el mismo nombre crean UNA checklist, no dos");

  // Sin nada que hacer no se devuelve nada que hacer: es lo que evita escribir en el
  // archivo (y en la nube) cada vez que alguien abre el calendario.
  const nada = checklistsPorCrear(lista, { ...archivo, "Boda nueva": {} }, { hoy });
  ok(Object.keys(nada.nuevas).length === 0,
    "con todo ya creado no se escribe nada en el archivo");

  // ── EL ENLACE ROTO: borraste la checklist y el apunte sigue apuntando a ella ──
  // Es el agujero de verdad de enlazar por nombre. Sin esto, el calendario cree que esa
  // boda está montada y NO la vuelve a crear nunca: la oficina no la ve en su
  // desplegable, y el botón "Abrir" lleva a un evento que no existe.
  {
    const conEnlace = saneaLista([
      { fecha: "2026-09-04", titulo: "Boda borrada", tipo: "boda", pax: 100, evento: "Boda borrada" },
      { fecha: "2026-09-05", titulo: "Boda viva", tipo: "boda", pax: 80, evento: "Boda viva" },
    ]);
    // En el archivo solo queda una: la otra se borró
    const r = checklistsPorCrear(conEnlace, { "Boda viva": { evento: "boda" } }, { hoy });
    ok(Object.keys(r.nuevas).length === 1 && r.nuevas["Boda borrada"],
      `la que apunta a un evento borrado se vuelve a crear → ${JSON.stringify(Object.keys(r.nuevas))}`);
    ok(!r.enlaces.some(e => e.nombre === "Boda viva"),
      "y la que apunta a un evento que sí existe no se toca");

    // Pero lo que ya pasó no se resucita: borrar la checklist de una boda de hace un mes
    // para hacer limpieza no puede traerla de vuelta en cada arranque.
    const pasada = saneaLista([
      { fecha: "2026-08-01", titulo: "Boda de agosto", tipo: "boda", pax: 100, evento: "Boda de agosto" },
    ]);
    ok(Object.keys(checklistsPorCrear(pasada, {}, { hoy }).nuevas).length === 0,
      "una boda pasada con la checklist borrada NO se resucita");
  }

  // Un apunte SIN id no genera enlace. Parece un detalle y no lo es: quien aplica los
  // enlaces busca el apunte por su id, un id vacío coincide con todos los que tampoco
  // lo tengan, y acaba marcando media lista con el nombre equivocado. Salió así en la
  // prueba de arranque —se marcó una boda de dentro de dos meses— y se rompe callado.
  const sinId = checklistsPorCrear(
    [{ fecha: "2026-09-04", titulo: "Boda sin id", tipo: "boda", pax: 100 }], {}, { hoy });
  ok(sinId.enlaces.length === 0 && Object.keys(sinId.nuevas).length === 0,
    "un apunte sin id no genera enlace: sin él no se puede marcar y marcaría a los demás");
}

// ── La auditoría E1 del calendario (PLAN_MEJORAS) ─────────────────────────────
console.log("\n══ Calendario: varios días, ids que chocan y el cliente de cada año ══");
{
  const hoy = new Date("2026-09-12T09:00:00");
  // Un rodaje del 10 al 13 mirado el día 12: antes "Lo que viene" daba [] (solo miraba
  // el primer día). Sigue, en curso, pero no se le crea checklist (ya ha empezado).
  const rodaje = saneaLista([
    { fecha: "2026-09-10", hasta: "2026-09-13", titulo: "Rodaje X", tipo: "produccion", pax: 40 },
    { fecha: "2026-09-01", hasta: "2026-09-05", titulo: "Rodaje acabado", tipo: "produccion", pax: 40 },
    { fecha: "2026-09-15", titulo: "Boda Y", tipo: "boda", pax: 90 },
  ]);
  const viene = aVistaProxima(rodaje, { hoy });
  ok(viene.length === 2 && viene[0].titulo === "Rodaje X" && viene[0].enCurso && viene[0].faltan === 0
    && viene[1].titulo === "Boda Y" && viene[1].faltan === 3 && !("enCurso" in viene[1]),
    `un evento de varios días sigue en "Lo que viene" mientras dura, el acabado no (${JSON.stringify(viene.map(a => [a.titulo, a.faltan, !!a.enCurso]))})`);
  // Un `hasta` anterior a la fecha (un apunte sin sanear) no puede esconder el evento
  const alReves = aVistaProxima([{ id: "x", fecha: "2026-09-15", hasta: "2026-09-10", titulo: "Boda Z", tipo: "boda" }], { hoy });
  ok(alReves.length === 1 && alReves[0].faltan === 3, `un "hasta" al revés no esconde el evento (${JSON.stringify(alReves.map(a => a.faltan))})`);
  ok(!apuntesPorPromover(rodaje, { hoy }).some(a => a.titulo === "Rodaje X")
    && !Object.values(checklistsPorCrear(rodaje, {}, { hoy }).nuevas).some(e => e.nombreEvento === "Rodaje X"),
    "pero lo que ya ha empezado no se promueve ni se le crea checklist, como antes");

  // Dos títulos que solo se diferencian pasado el carácter 40 daban el mismo id el
  // mismo día, y el nuevo sustituía al otro. idLibre le pone -2; el mismo título
  // (aunque cambien tildes o mayúsculas) sigue siendo el mismo apunte.
  const t1 = "Cena de Navidad Empresa Construcciones Ejemplo Planta 1";
  const ya = saneaLista([{ fecha: "2026-12-12", titulo: t1, tipo: "corporativo" }]);
  const base = idDeApunte("2026-12-12", t1);
  ok(ya[0].id === base && idLibre("2026-12-12", t1.replace("1", "2"), ya) === `${base}-2`,
    `dos títulos largos que chocan: el nuevo va con -2 (${idLibre("2026-12-12", t1.replace("1", "2"), ya)})`);
  ok(idLibre("2026-12-12", t1.toUpperCase(), ya) === base && idLibre("2026-12-13", t1, ya) === idDeApunte("2026-12-13", t1),
    "el mismo título sigue dando el mismo id, y otro día no choca con nada");

  // El cliente de todos los años: la checklist del año pasado tiene el mismo nombre.
  // Enlazar con ella abría su checklist con sus checks; va aparte, con el año.
  const navidad = saneaLista([{ fecha: "2026-09-20", titulo: "Comida Empresa X", tipo: "corporativo", pax: 60 }]);
  const conPasado = checklistsPorCrear(navidad, { "Comida Empresa X": { evento: "corporativo", fechaEvento: "2025-09-19" } }, { hoy });
  ok(conPasado.nuevas["Comida Empresa X 2026"] && conPasado.enlaces[0].nombre === "Comida Empresa X 2026" && conPasado.enlaces[0].nueva,
    `con la del año pasado en el archivo, la de este año va aparte (${JSON.stringify(conPasado.enlaces)})`);
  const mismoEvento = checklistsPorCrear(navidad, { "Comida Empresa X": { evento: "corporativo", fechaEvento: "2026-09-19" } }, { hoy });
  ok(Object.keys(mismoEvento.nuevas).length === 0 && mismoEvento.enlaces[0].nombre === "Comida Empresa X" && !mismoEvento.enlaces[0].nueva,
    "pero con unos días de diferencia es el mismo evento y se enlaza con el que hay");
}

{
  // La marca viaja dentro del estado del evento, así que pasa por sanearEstado cada vez
  // que se abre, se comparte o llega de la nube. Si ahí se perdiera, el aviso saldría
  // una vez y no volvería: sanearEstado conserva lo que no conoce, y esto lo fija.
  const conMarca = sanearEstado({ nombreEvento: "Boda X", sinConfigurar: true, recogidas: [] });
  ok(conMarca.sinConfigurar === true,
    "la marca de 'sin configurar' sobrevive al saneado del estado");
  // Y sigue sobreviviendo aunque el estado traiga basura que sí hay que tirar
  const conBasura = sanearEstado({ sinConfigurar: true, recogidas: "esto no es una lista" });
  ok(conBasura.sinConfigurar === true && !("recogidas" in conBasura),
    "y se conserva aunque se tire un campo con el tipo equivocado");
}

console.log("\n══ Los ratios de personal se pueden ajustar ══");
{
  const base = { ...PAX_POR_CAMARERO };
  ok(base.boda === 9 && base.corporativo === 10,
    `los de partida salen de los 19 eventos medidos (boda 1 cada ${base.boda}, corporativo 1 cada ${base.corporativo})`);

  // Antes de tocar nada, cumpleaños avisa de que su ratio no lo ha comprobado nadie
  ok(personalNecesario("cumpleanos", 100).sinMedir === true,
    "cumpleaños avisa de que su ratio no está comprobado");
  ok(personalNecesario("boda", 100).sinMedir === false,
    "y una boda no, porque el suyo está medido");

  // Ajustarlo cambia la gente de sala, que es de donde salen delantales, bandejas,
  // litos y menús de personal: no es un número decorativo.
  const antes = personalNecesario("boda", 180).sala;
  ponRatios({ boda: 12 });
  const despues = personalNecesario("boda", 180).sala;
  ok(antes === 20 && despues === 15,
    `una boda de 180: 1 cada 9 son ${antes} de sala, 1 cada 12 son ${despues}`);

  // Lo que no se toca se queda en su valor de partida. Importa: así una corrección de
  // los medidos en una versión nueva llega igual a todo lo que nadie haya cambiado.
  ok(leerRatios().corporativo === base.corporativo,
    "lo que nadie ha ajustado sigue en su valor de partida");

  // Y en cuanto alguien pone el suyo, el aviso de "sin comprobar" sobra: ese número ya
  // no es una suposición, sale de quien ha hecho el evento.
  ponRatios({ cumpleanos: 15 });
  ok(personalNecesario("cumpleanos", 100).sinMedir === false,
    "poner el ratio de cumpleaños quita el aviso de 'sin comprobar'");
  ok(personalNecesario("produccion", 100).sinMedir === true,
    "pero producción, que sigue sin ajustar, lo mantiene");

  // Nada de valores que revientan la cuenta: un 0 dividiría por cero y un 500 diría que
  // una boda de 300 se saca con dos personas. Los dos vienen de un dedo resbalando.
  const malos = saneaRatios({ boda: 0, comunion: -3, corporativo: 500, cumpleanos: "doce", produccion: 11 });
  ok(Object.keys(malos).length === 1 && malos.produccion === 11,
    `solo pasan los números con sentido → ${JSON.stringify(malos)}`);
  ponRatios({ boda: 0 });
  ok(leerRatios().boda === base.boda && personalNecesario("boda", 90).sala === 10,
    "un 0 no se aplica: se vuelve al de partida en vez de dividir por cero");

  // Se sube solo lo cambiado, para no congelar los de partida en la nube
  const cambios = ratiosCambiados({ ...base, boda: 11 });
  ok(Object.keys(cambios).length === 1 && cambios.boda === 11,
    `solo se sube lo que alguien ha cambiado → ${JSON.stringify(cambios)}`);

  // Y el parámetro explícito de la checklist (numCamareros de ese evento concreto)
  // sigue mandando sobre el ratio general: es el dato de ESA boda.
  ponRatios({ boda: 12 });
  ok(personalNecesario("boda", 180, 9).sala === 20,
    "el pax por camarero de un evento concreto manda sobre el ratio general");

  ponRatios({});   // se dejan como estaban para el resto de la batería
  ok(leerRatios().boda === base.boda && personalNecesario("cumpleanos", 100).sinMedir === true,
    "y restablecerlos los devuelve a los de partida, avisos incluidos");
}

console.log("\n══ Los precios, los mismos para todo el equipo ══");
{
  // localStorage de mentira: precios.js lo usa directamente y aquí no hay navegador.
  // Ya no hay catálogo de partida en el código —vive solo en Firestore, migrado desde
  // aquí—, así que leerPrecios() en un navegador sin nube y sin nada guardado es {}: el
  // Resumen calcula a 0 hasta que llegue la primera vez con conexión. Es el coste
  // aceptado a cambio de no tener los precios de compra en un repositorio público.
  const almacen = new Map();
  globalThis.localStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
  };

  ok(Object.keys(leerPrecios()).length === 0, "sin nube ni nada guardado, no hay ningún precio");

  // Ahora se guarda el catálogo ENTERO, no solo lo cambiado: no hay base con la que
  // diferenciar, así que "lo cambiado" ya no significa nada.
  guardarPrecios({ "Copas de vino": 1.63, "Cava": 4.0 });
  const guardado = JSON.parse(almacen.get("gula_precios_items"));
  ok(Object.keys(guardado).length === 2 && guardado["Cava"] === 4.0,
    `se guarda el catálogo completo tal cual → ${JSON.stringify(guardado)}`);
  ok(leerPrecios()["Copas de vino"] === 1.63, "y se lee igual");

  // Un texto o un NaN pegado a mano no es un precio: no se guarda ni se sube
  guardarPrecios({ "Copas de vino": 1.63, "Cava": "carísimo", "Vodka": NaN, "Tónica": 9.9 });
  const sucio = leerPrecios();
  ok(Object.keys(sucio).length === 2 && sucio["Tónica"] === 9.9 && !("Cava" in sucio) && !("Vodka" in sucio),
    `los valores que no son un número se descartan al guardar → ${JSON.stringify(sucio)}`);

  // Lo que llega de la nube gana sobre lo de este navegador —es lo que ha decidido el
  // equipo— pero no borra lo de aquí que aún no haya subido.
  guardarPrecios({ "Copas de vino": 1.63, "Vodka": 12.0 });
  const fusionado = fusionarPreciosNube({ "Cava": 4.5 });
  ok(fusionado["Cava"] === 4.5 && fusionado["Vodka"] === 12.0,
    `llega el precio del equipo y se conserva el de aquí (${fusionado["Cava"]} / ${fusionado["Vodka"]})`);
  const trasFusion = JSON.parse(almacen.get("gula_precios_items"));
  ok(trasFusion["Cava"] === 4.5 && trasFusion["Vodka"] === 12.0,
    "y queda guardado en este navegador, para poder dibujar sin esperar a la nube");
  ok(fusionarPreciosNube(null)["Cava"] === 4.5,
    "un documento vacío o corrupto no borra los precios que ya había");

  // El pegado sigue funcionando igual: es como se corrigen
  const pegado = parsePreciosPegados("Cava: 5,20\nVodka  11.40\nlínea que no es un precio");
  ok(pegado["Cava"] === 5.2 && pegado["Vodka"] === 11.4 && Object.keys(pegado).length === 2,
    `pegar precios entiende coma y punto, y se salta lo que no lo es → ${JSON.stringify(pegado)}`);

  delete globalThis.localStorage;
}

console.log("\n══ Los niños beben agua y refresco, no vino ══");
{
  // Comunión de 60 adultos + 25 niños. Antes TODO se calculaba sobre los adultos, así
  // que faltaba agua y refresco para veinticinco personas — y son justo quienes más
  // refresco beben.
  const con = calcBebidas(85, 6, true, false, true, 4, { alcoholPax: 60 });
  const sin = calcBebidas(60, 6, true, false, true, 4);

  ok(con.agua15 > sin.agua15 && con.cocaNormal > sin.cocaNormal,
    `el agua y el refresco cuentan a los niños (${sin.agua15}→${con.agua15} agua · ${sin.cocaNormal}→${con.cocaNormal} coca)`);
  // Pero un niño no bebe el agua de un adulto: cuenta como 0,6. Contarlo entero
  // hinchaba el agua de una comunión sin motivo.
  ok(con.agua15 === 60,
    `25 niños suman como 15 adultos en el agua, no como 25 (${sin.agua15}→${con.agua15}, entero serían 68)`);
  // Las de 33cl NO llevan la corrección: donde más se usan es en producción, y allí no
  // suele haber niños.
  ok(con.aguasPequenasUds === Math.round(85 * 3),
    `las de 33cl van sobre todos, sin corregir (${con.aguasPequenasUds} uds)`);
  ok(con.vinoBlanco + con.vinoTinto === sin.vinoBlanco + sin.vinoTinto,
    "pero el vino no: se calcula solo sobre los adultos");
  ok(con.cerveza === sin.cerveza && con.cava === sin.cava && con.tonica === sin.tonica,
    "ni la cerveza, ni el cava, ni la tónica");
  ok(con.hieloKg > sin.hieloKg,
    `y el hielo sí, que los refrescos de los niños también van fríos (${sin.hieloKg}→${con.hieloKg} kg)`);

  // Sin niños se comporta exactamente igual que antes: alcoholPax cae en pax
  const solo = calcBebidas(100, 6, true, false, true, 4);
  ok(solo.vinoBlanco + solo.vinoTinto === 72 && solo.agua15 === 80,
    "sin niños no cambia nada de lo de siempre");
}

console.log("\n══ Hielo: se puede decir que no hace falta ══");
{
  // Antes se cargaba siempre, sin preguntar: un sitio que ya lo da, o un evento que no
  // lo necesita, se quedaba con kilos, bolsas y taxis enteros de más.
  const con = calcBebidas(100, 4, true, false, false, 4, { llevaHielo: true });
  ok(con.hieloKg > 0 && con.taxisHielo > 0, `por defecto sigue calculando hielo → ${con.hieloKg}kg`);
  const sin = calcBebidas(100, 4, true, false, false, 4, { llevaHielo: false });
  ok(sin.hieloKg === 0 && sin.taxisHielo === 0, "y con \"no hace falta\", se queda a cero");

  // Y en la checklist, la línea entera desaparece (no se queda en "0 kg")
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === "Hielo");
    return it ? it[1] : it;
  };
  const bodaConHielo = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(item(bodaConHielo, "Bebidas frías"), `boda: con hielo por defecto sale la línea → ${item(bodaConHielo, "Bebidas frías").u} kg`);
  const bodaSinHielo = buildChecklist("boda", 100, 2, 4, 0, { llevaHielo: false });
  ok(item(bodaSinHielo, "Bebidas frías") === null, "boda: sin hielo, la línea se apaga (null), no se queda en 0");
  const prodSinHielo = buildChecklist("produccion", 40, 0, 0, 0, { llevaHielo: false });
  ok(item(prodSinHielo, "Desechables y Bebidas") === null, "y en producción igual, con su propia fórmula de taxis");
}

console.log("\n══ Cristalería: independiente de la barra, apagable del todo ══");
{
  // Igual que el hielo: por defecto se sigue calculando todo como siempre.
  const con = calcCristaleria(100, 4, false, true, false);
  ok(con.agua.u > 0 && con.vino.u > 0 && con.cava.u > 0, "por defecto sigue calculando cristalería");
  const sin = calcCristaleria(100, 4, false, true, false, 0, false);
  ok(sin.agua.u === 0 && sin.vino.u === 0 && sin.cava.u === 0 && sin.cubata.u === 0 && sin.chupito === null,
    "y con \"no hace falta\", todo a cero (chupito directamente null)");

  // Y en la checklist, las líneas de cristalería desaparecen (no se quedan en "0")
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === label);
    return it ? it[1] : it;
  };
  const bodaConCristaleria = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(item(bodaConCristaleria, "Cristalería", "Copas de vino"), "boda: con cristalería por defecto sale la línea de vino");
  const bodaSinCristaleria = buildChecklist("boda", 100, 2, 4, 0, { llevaCristaleria: false });
  ok(item(bodaSinCristaleria, "Cristalería", "Copas de vino") === null, "boda: sin cristalería, vino se apaga (null)");
  ok(item(bodaSinCristaleria, "Cristalería", "Vasos de agua") === null, "boda: sin cristalería, agua se apaga (null)");
  ok(item(bodaSinCristaleria, "Cristalería", "Copas de cava") === null, "boda: sin cristalería, cava se apaga (null)");

  // Independiente de la barra: sin cóctel ni copas (0 horas), la cristalería de mesa
  // sigue calculándose igual — es justo lo que pedía el dueño.
  const bodaSinBarra = buildChecklist("boda", 100, 0, 0, 0, {});
  ok(item(bodaSinBarra, "Cristalería", "Copas de vino"), "boda sin barra libre: la cristalería de mesa no depende de ella");

  const cumpleConCristaleria = buildChecklist("cumpleanos", 80, 0, 3, 8, {});
  ok(item(cumpleConCristaleria, "Vajilla, Cubertería y Cristalería", "Copas de vino"), "cumpleaños: con cristalería por defecto sale la línea");
  const cumpleSinCristaleria = buildChecklist("cumpleanos", 80, 0, 3, 8, { llevaCristaleria: false });
  ok(item(cumpleSinCristaleria, "Vajilla, Cubertería y Cristalería", "Copas de vino") === null, "cumpleaños: sin cristalería, vino se apaga");
  ok(item(cumpleSinCristaleria, "Vajilla, Cubertería y Cristalería", "Vasos de agua") === null, "cumpleaños: sin cristalería, agua se apaga");
  ok(item(cumpleSinCristaleria, "Vajilla, Cubertería y Cristalería", "Copas de cava") === null, "cumpleaños: sin cristalería, cava se apaga");
}

console.log("\n══ Bebida aparte: el cliente la trae, Gula no pone nada de beber ══");
{
  // Por defecto (llevaBebida no puesto o true) se calcula todo como siempre.
  const con = calcBebidas(100, 4, true, false, false, 4, { llevaBebida: true });
  ok(con.vinoBlanco > 0 && con.cerveza > 0 && con.agua15 > 0, "por defecto sigue calculando bebida");

  // Con llevaBebida: false, todo el alcohol/refrescos a cero...
  const sin = calcBebidas(100, 4, true, false, false, 4, { llevaBebida: false, llevaHielo: true });
  ok(sin.vinoBlanco === 0 && sin.vinoTinto === 0 && sin.cava === 0 && sin.cerveza === 0 && sin.agua15 === 0
    && sin.cocaNormal === 0 && sin.tonica === 0 && sin.redbull === 0,
    "y con bebida aparte, todo a cero");
  // ...pero el hielo, que es aparte, se sigue calculando igual (tiene su propio interruptor).
  ok(sin.hieloKg > 0 && sin.taxisHielo > 0, `el hielo no se toca → ${sin.hieloKg}kg`);
  const sinNiHielo = calcBebidas(100, 4, true, false, false, 4, { llevaBebida: false, llevaHielo: false });
  ok(sinNiHielo.hieloKg === 0, "salvo que tampoco se quiera hielo, claro (su propio interruptor)");

  // Y en la checklist, las líneas de bebida quedan a "0" (no null): aquí siempre se ha
  // visto el número, nunca una línea que desaparece.
  const item = (cats, cat, label) => {
    const c = cats.find(x => x.nombre === cat);
    const it = c && c.items.find(x => x[0] === label);
    return it ? it[1] : it;
  };
  const bodaConBebida = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(item(bodaConBebida, "Bebidas frías", "Vino blanco").u > 0, "boda: con bebida por defecto sale vino");
  const bodaSinBebida = buildChecklist("boda", 100, 2, 4, 0, { llevaBebida: false });
  ok(item(bodaSinBebida, "Bebidas frías", "Vino blanco").u === 0, "boda: bebida aparte, vino queda a 0 botellas");
  ok(item(bodaSinBebida, "Bebidas frías", "Hielo"), "boda: bebida aparte, el hielo sigue saliendo");

  const cumpleSinBebida = buildChecklist("cumpleanos", 80, 0, 3, 8, { llevaBebida: false });
  ok(item(cumpleSinBebida, "Bebidas", "Vino blanco").u === 0, "cumpleaños: bebida aparte, vino a 0 también");
}

console.log("\n══ Refrescos: los cuatro que nadie calibró ══");
{
  // Coca normal, Zero y Nestea cuadran EXACTOS con el evento de 65 pax del que salieron
  // (120 / 72 / 12). Esos no se tocan.
  const b = calcBebidas(65, 4, true, false);
  ok(b.cocaNormal === 120 && b.cocaZero === 72 && b.nestea === 12,
    `los tres calibrados siguen clavados en su fuente → ${b.cocaNormal}/${b.cocaZero}/${b.nestea}`);

  // Fanta limón (0,08) lleva más ratio que Fanta naranja (0,07), y Aquarius/Sprite (0,10).
  ok(b.fantaNaranja === 34 && b.fantaLimon === 38 && b.aquarius === 48 && b.sprite === 48,
    `Fanta limón (38) > Fanta naranja (34), Aquarius y Sprite restaurados → ${b.fantaNaranja}/${b.fantaLimon}/${b.aquarius}/${b.sprite}`);
}

console.log("\n══ Cocina y logística dejan de aplanarse ══");
{
  const n = (pax) => personalNecesario("boda", pax);
  // Se quedaban clavadas: 5 de cocina y 2 de logística lo mismo para 130 que para 400.
  ok(n(300).cocina > n(150).cocina && n(400).cocina > n(300).cocina,
    `la cocina sube con el evento (150→${n(150).cocina} · 300→${n(300).cocina} · 400→${n(400).cocina})`);
  ok(n(300).logistica > n(100).logistica,
    `y la logística también (100→${n(100).logistica} · 300→${n(300).logistica})`);
  // Los tramos MEDIDOS no se tocan: esos sí salen de los 19 eventos de la hoja
  ok(n(40).cocina === 2 && n(60).cocina === 3 && n(120).cocina === 4,
    "los tramos medidos (≤40, ≤60, ≤120) se quedan exactamente como estaban");
  ok(n(30).logistica === 1 && n(100).logistica === 2,
    "y la logística pequeña también");
  // Ni se dispara: por encima de 4 de logística no se ha visto nunca
  ok(n(1000).logistica === 4, "la logística tiene tope en 4, no crece sin freno");
  // Y la checklist (Cocina y Logística) usa la misma curva medida que personalNecesario()
  // en vez de la fórmula vieja pax*3/50 que disparaba 11 de cocina para 180 pax.
  const personalDeChecklist = (tipo, pax, label) => Number(
    buildChecklist(tipo, pax, 2, 4, 0, {}).find(c => c.nombre === "Personal").items.find(x => x[0] === label)[1]
  );
  ok(personalDeChecklist("boda", 180, "Cocina") === personalNecesario("boda", 180).cocina
    && personalDeChecklist("boda", 180, "Cocina") === 5,
    "en la checklist, una boda de 180 pax pide 5 de cocina (igual que personal.js), no 11");
  ok(personalDeChecklist("boda", 100, "Logística") === personalNecesario("boda", 100).logistica
    && personalDeChecklist("boda", 300, "Logística") === 4,
    "y la logística de la checklist cuadra también con personal.js y su tope de 4");
}

console.log("\n══ El hielo: kilos, bolsas y taxis ══");
{
  ok(KG_POR_TAXI === 24 && KG_POR_BOLSA === 2,
    "un taxi son 12 bolsas de 2 kg = 24 kg");

  const v = (pax, o) => calcHielo(pax, o);

  // Boda de verano con barra y SIN arca en la finca: es el caso que se queda sin hielo
  const veranoSinArca = v(150, { mesVerano: true, horasBarra: 5, tieneCongelador: false });
  ok(veranoSinArca.kg === 183 && veranoSinArca.taxis === 8 && veranoSinArca.bolsas === 92,
    `150 pax, verano, con barra, sin arca → ${veranoSinArca.kg} kg · ${veranoSinArca.taxis} taxis · ${veranoSinArca.bolsas} bolsas`);
  // Las tres unidades tienen que cuadrar entre sí
  ok(veranoSinArca.bolsas === Math.ceil(veranoSinArca.kg / 2)
     && veranoSinArca.taxis === Math.ceil(veranoSinArca.kg / 24),
    "las bolsas y los taxis salen de los kilos, no son cuentas aparte");

  // LA MERMA: con arca el hielo se guarda; sin ella vive en neveras portátiles y en
  // verano se pierde un tercio antes de llegar al vaso.
  const conArca = v(150, { mesVerano: true, horasBarra: 5, tieneCongelador: true });
  ok(conArca.kg === 135 && veranoSinArca.kg > conArca.kg,
    `sin arca hacen falta ${veranoSinArca.kg} kg contra ${conArca.kg} con ella: es la merma por derretimiento`);
  ok(Math.round((veranoSinArca.kg / conArca.kg) * 100) === 136,
    "la merma de verano sin arca es del ~35%");

  // Y con arca YA NO SALE CERO. Antes con congelador no se cargaba hielo, dando por
  // hecho que se fabricaba in situ: un arca te deja guardarlo, no fabricarlo.
  ok(conArca.kg > 0 && conArca.taxis > 0,
    "con arca se sigue cargando hielo: sirve para guardarlo, no para fabricarlo");

  // Temporada y barra
  ok(v(150, { mesVerano: false, horasBarra: 5 }).kg < veranoSinArca.kg,
    "en invierno hace falta menos que en verano");
  const sinBarra = v(150, { mesVerano: true, horasBarra: 0 });
  ok(sinBarra.kg < v(150, { mesVerano: true, horasBarra: 4 }).kg && sinBarra.kg > 0,
    `sin barra hace falta menos, pero no cero: los refrescos y el agua van fríos igual (${sinBarra.kg} kg)`);

  // Nunca medio taxi ni cero taxis con hielo dentro
  ok(v(10, { mesVerano: true, horasBarra: 4 }).taxis === 1,
    "un evento pequeño pide un taxi, no cero");
  ok(v(0, {}).kg === 0 && v(0, {}).taxis === 0,
    "sin gente no se carga hielo");

  // Está en el rango del sector (0,7-1 kg/pax con barra en verano)
  const porPax = veranoSinArca.kg / 150;
  ok(porPax >= 0.7 && porPax <= 1.4,
    `sale a ${porPax.toFixed(2)} kg/pax, dentro del rango alto del sector`);
}

console.log("\n══ Las mesas de los comensales ══");
{
  // SEIS por mesa rectangular, no siete ni ocho: aquí se juntan varias para hacer mesas
  // largas, y al juntarlas se pierden las cabeceras, que es de donde salen los
  // comensales de más que dan las tablas del sector.
  ok(TIPOS_MESA[TIPO_MESA_POR_DEFECTO].porMesa === 6,
    "la rectangular de 1,8m va a 6, porque se juntan y se pierden las cabeceras");
  ok(mesasComensales(100) === 17 && mesasComensales(60) === 10,
    `100 pax → ${mesasComensales(100)} mesas rectangulares · 60 pax → ${mesasComensales(60)}`);
  ok(mesasComensales(0) === 0 && mesasComensales(1) === 1,
    "sin gente no hay mesas, y una persona ya pide una");

  // Las redondas son de alquiler y entran más por mesa
  ok(mesasComensales(120, "Redonda 2m") === 10 && TIPOS_MESA["Redonda 2m"].alquiler === true,
    `120 pax en redonda de 2m → ${mesasComensales(120, "Redonda 2m")} mesas, y son de alquiler`);
  ok(mesasComensales(100, "Redonda 1,5m") === 13 && mesasComensales(100, "Redonda 1,8m") === 10,
    `100 pax en redonda de 1,5 → 13 mesas · de 1,8 → 10`);
  ok(TIPOS_MESA["Redonda 1,5m"].alquiler === true && TIPOS_MESA[TIPO_MESA_POR_DEFECTO].alquiler === false,
    "las redondas son de alquiler; las rectangulares son nuestras");

  // Todo rectangular: UNA sola línea, con las de cocina sumadas, como ha sido siempre.
  // El nombre "Mesas de 1,8m" es la identidad del ítem: si cambiara, los eventos ya
  // guardados perderían sus marcas de carga y sus cantidades corregidas a mano.
  const rect = lineasDeMesas(4, 100);
  ok(rect.length === 1 && rect[0][0] === "Mesas de 1,8m" && rect[0][1] === "21",
    `en rectangular sale una línea con cocina incluida → ${JSON.stringify(rect)}`);

  // Con redondas se parten en dos: las de cocina SIGUEN siendo rectangulares, que es
  // sobre lo que se prepara el servicio, y no se mezclan con las de comer.
  const red = lineasDeMesas(4, 100, "Redonda 1,5m");
  ok(red.length === 2 && red[0][0] === "Mesas de 1,8m" && red[0][1] === "4",
    `las de cocina se quedan rectangulares y aparte → ${JSON.stringify(red[0])}`);
  ok(red[1][0] === "Mesas redondas 1,5m (alquiler)" && red[1][1] === "13" && red[1][2] === true,
    `y las de comer salen marcadas como alquiler → ${JSON.stringify(red[1])}`);

  // Los manteles visten TODAS las mesas, sean del tipo que sean
  ok(mesasParaVestir(4, 100) === 21 && mesasParaVestir(4, 100, "Redonda 1,8m") === 14,
    `se visten todas: 21 en rectangular, 14 en redonda de 1,8`);

  // Un tipo que no existe (de un evento viejo, o de un estado manipulado) cae en el de
  // siempre en vez de reventar la checklist entera
  ok(tipoMesaValido("Inventada") === TIPO_MESA_POR_DEFECTO && mesasComensales(60, "Inventada") === 10,
    "un tipo desconocido cae en la rectangular de siempre");
}

// ─── CUÁNTO SE BEBE EN CADA TIPO DE EVENTO ────────────────────────────────────
{
  console.log("\n── Factores de bebida ──");
  ponFactores({});   // se arranca limpio: otras pruebas de arriba no dejan nada puesto

  // Lo importante del módulo entero: sin tocar nada, TODO sale exactamente como antes
  // de que existiera. Si esta falla, la nueva pieza ha cambiado la carga de camiones
  // que llevan años saliendo bien.
  ok(TIPOS_BEBIDA.every(t => CLAVES_BEBIDA.every(b => factorDe({}, t, b) === FACTOR_NEUTRO)),
    "sin nada puesto, los veinte factores valen 1");
  const bodaBase = calcBebidas(100, 6, true, false, false, 4, { alcoholPax: 100, tipo: "boda" });
  const sinTipo  = calcBebidas(100, 6, true, false, false, 4, { alcoholPax: 100 });
  ok(JSON.stringify(bodaBase) === JSON.stringify(sinTipo),
    "y pasar el tipo sin factores da lo mismo que no pasarlo");

  // Un factor de 0,5 en el vino de comunión baja el vino de la comunión Y NADA MÁS.
  // Es el fallo que se cuela solo: tocar un ratio y llevarse por delante otro.
  ponFactores({ comunion: { vino: 0.5 } });
  const com = calcBebidas(100, 6, true, false, false, 4, { alcoholPax: 100, tipo: "comunion" });
  ok(com.vinoBlanco + com.vinoTinto === Math.round((bodaBase.vinoBlanco + bodaBase.vinoTinto) / 2),
    `el vino de comunión baja a la mitad → ${com.vinoBlanco + com.vinoTinto} de ${bodaBase.vinoBlanco + bodaBase.vinoTinto}`);
  ok(com.cerveza === bodaBase.cerveza && com.cava === bodaBase.cava && com.cocaNormal === bodaBase.cocaNormal,
    "y la cerveza, el cava y el refresco no se mueven");
  const bodaOtraVez = calcBebidas(100, 6, true, false, false, 4, { alcoholPax: 100, tipo: "boda" });
  ok(JSON.stringify(bodaOtraVez) === JSON.stringify(bodaBase),
    "y la boda sigue igual que antes de tocar la comunión");

  // Los cuatro factores llegan a su bebida, cada uno a la suya
  ponFactores({ boda: { cerveza: 0.5, cava: 0.5, refresco: 0.5 } });
  const mitad = calcBebidas(100, 6, true, false, false, 4, { alcoholPax: 100, tipo: "boda" });
  ok(mitad.cerveza < bodaBase.cerveza && mitad.cava < bodaBase.cava && mitad.cocaNormal < bodaBase.cocaNormal,
    "cerveza, cava y refresco bajan cada uno con el suyo");
  ok(mitad.vinoBlanco === bodaBase.vinoBlanco && mitad.vinoTinto === bodaBase.vinoTinto,
    "y el vino, que no se tocó, se queda donde estaba");

  // Un dedo resbalando en el móvil no puede dejar la boda sin vino ni pedir cinco veces
  // la bebida de un evento entero.
  ok(!esFactorValido(0) && !esFactorValido(0.1) && !esFactorValido(5) && !esFactorValido(NaN),
    "un 0, un 0,1 o un 5 no son factores");
  ok(esFactorValido(0.3) && esFactorValido(1) && esFactorValido(2), "0,3, 1 y 2 sí lo son");
  ok(Object.keys(saneaFactores({ boda: { vino: 9 }, inventado: { vino: 1.2 } })).length === 0,
    "lo que no cuela se tira, y un tipo que no existe también");

  // Poner el neutro es QUITAR el factor, no guardar un 1: guardarlo congelaría el ratio
  // de partida el día que se corrija en una versión nueva.
  const puesto = conFactor({}, "boda", "vino", 0.8);
  ok(puesto.boda.vino === 0.8, "conFactor pone el factor");
  ok(Object.keys(conFactor(puesto, "boda", "vino", 1)).length === 0,
    "y volver a 1 lo borra en vez de guardar un 1");
  const dos = conFactor(conFactor({}, "boda", "vino", 0.8), "boda", "cava", 1.2);
  ok(dos.boda.vino === 0.8 && dos.boda.cava === 1.2 && cuantosAjustados(dos) === 2,
    "dos factores del mismo tipo conviven");

  ponFactores({});
  ok(cuantosAjustados(leerFactores()) === 0, "y se puede volver a dejar todo limpio");
}

// ─── LO QUE DICE EL HISTÓRICO ─────────────────────────────────────────────────
{
  console.log("\n── Calibración de bebida con lo que volvió ──");
  ponFactores({});

  // Las etiquetas de BEBIDAS tienen que existir DE VERDAD en una checklist. Si alguien
  // renombra "Vino blanco" en el generador, la calibración deja de encontrarlo y se
  // queda callada para siempre — un fallo que no da error, solo silencio.
  const cats = buildChecklist("boda", 100, 2, 4, 0, {});
  const enLaChecklist = new Set(cats.flatMap(c => c.items.filter(Boolean).map(it => it[0])));
  CLAVES_BEBIDA.forEach(b => {
    const faltan = BEBIDAS[b].items.filter(l => !enLaChecklist.has(l));
    ok(faltan.length === 0, `las líneas de ${BEBIDAS[b].nombre} existen en la checklist${faltan.length ? ` → faltan ${faltan.join(", ")}` : ""}`);
  });

  // Un evento con la vuelta apuntada: sale X, vuelve la mitad → se bebió la mitad.
  const eventoBase = { evento: "comunion", pax: 100, ninos: 0, fechaEvento: "2026-05-01",
    barraCoctel: true, horasCoctel: 2, barraCopas: true, horasCopas: 4, mesVerano: true };
  const catsCom = catsDeEventoGuardado(eventoBase);
  // Se apunta que vuelve la mitad de cada línea de vino, con la clave real de la app
  const conVueltaVino = (frac) => {
    const vueltos = {};
    catsCom.forEach(c => c.items.filter(Boolean).forEach(it => {
      if (!BEBIDAS.vino.items.includes(it[0])) return;
      const qty = parseFloat(String(it[1] && it[1].u ? it[1].u : it[1]).replace(",", "."));
      vueltos[`${c.nombre}::${it[0]}`] = String(Math.round(qty * frac));
    }));
    return { ...eventoBase, vueltos };
  };

  // Con menos de tres eventos NO dice nada: dos eventos son una anécdota, y cambiar la
  // carga de todas las comuniones por dos casos es peor que no tocar nada.
  const dos = { a: conVueltaVino(0.5), b: conVueltaVino(0.5) };
  ok(Object.keys(calibracionBebida(dos, {})).length === 0, "con dos eventos no se pronuncia");

  const tres = { a: conVueltaVino(0.5), b: conVueltaVino(0.5), c: conVueltaVino(0.5) };
  const cal = calibracionBebida(tres, {});
  ok(cal.comunion && cal.comunion.vino && Math.abs(cal.comunion.vino.factor - 0.5) < 0.03,
    `con tres, vuelve la mitad → factor ~0,5 (${cal.comunion && cal.comunion.vino && cal.comunion.vino.factor})`);
  ok(cal.comunion.vino.nEventos === 3, "y dice en cuántos eventos se ha medido");
  ok(!cal.comunion.cerveza && !cal.comunion.cava,
    "y de lo que no se apuntó la vuelta no dice nada");

  // La mediana, no la media: un evento raro (un barril reventado, un cronómetro mal)
  // no puede llevarse por delante el factor de todos los demás.
  const conRaro = { a: conVueltaVino(0.5), b: conVueltaVino(0.5), c: conVueltaVino(0.5), d: conVueltaVino(0) };
  ok(Math.abs(calibracionBebida(conRaro, {}).comunion.vino.factor - 0.5) < 0.03,
    "un evento en el que no volvió nada no arrastra la mediana");

  // Converge: aplicar la sugerencia y volver a medir tiene que dar 1, no otra corrección
  // encima. Si no, cada visita al panel bajaría el vino otro tanto hasta dejarlo en nada.
  ponFactores({ comunion: { vino: 0.5 } });
  // Consumo clavado = no vuelve nada, no "vuelve todo": si volviera todo el consumo
  // sería cero y el factor también, que es otra cosa distinta.
  const yaAjustado = { a: conVueltaVino(0), b: conVueltaVino(0), c: conVueltaVino(0) };
  const seg = calibracionBebida(yaAjustado, { comunion: { vino: 0.5 } });
  ok(seg.comunion && Math.abs(seg.comunion.vino.factor - 0.5) < 0.03,
    `con el factor ya puesto y consumo clavado, se queda en 0,5 (${seg.comunion && seg.comunion.vino.factor})`);
  ponFactores({});

  // "Vuelven más de las que salieron" es imposible y no puede contarse como consumo 0
  const imposible = {};
  catsCom.forEach(c => c.items.filter(Boolean).forEach(it => {
    if (BEBIDAS.vino.items.includes(it[0])) imposible[`${c.nombre}::${it[0]}`] = "9999";
  }));
  const conImposible = { a: { ...eventoBase, vueltos: imposible }, b: conVueltaVino(0.5), c: conVueltaVino(0.5) };
  ok(!calibracionBebida(conImposible, {}).comunion,
    "una línea con más vuelta que carga tira ese evento entero, y quedan dos");

  // Suelo de seguridad del sector: una vuelta enorme (ej. vuelve el 85% del vino, consumo de solo el 15%)
  // no baja el factor por debajo del suelo del sector (0,46 en vino)
  const consumoBajo = { a: conVueltaVino(0.85), b: conVueltaVino(0.85), c: conVueltaVino(0.85) };
  const calSuelo = calibracionBebida(consumoBajo, {});
  ok(calSuelo.comunion && calSuelo.comunion.vino.factor === 0.46 && calSuelo.comunion.vino.ajustadoPorSuelo,
    `un consumo medido de 0,15 se frena en el suelo del sector (0,46) → ${calSuelo.comunion && calSuelo.comunion.vino.factor}`);

  // Un evento sin vueltos, uno con el tipo cambiado a mano y uno vacío no revientan nada
  ok(Object.keys(calibracionBebida({ x: { evento: "boda", pax: 50 }, y: {}, z: { evento: "inventado", vueltos: {} } }, {})).length === 0,
    "eventos sin datos, vacíos o de un tipo que no existe se ignoran sin reventar");
}


// ─── CUÁNTO HIELO SE USÓ DE VERDAD ────────────────────────────────────────────
{
  console.log("\n── Calibración de hielo con lo que volvió ──");
  ponFactoresHielo({});

  // La línea "Hielo" tiene que existir DE VERDAD en una checklist. Si alguien la renombra
  // en el generador, la calibración deja de encontrarla y se queda callada para siempre —
  // un fallo que no da error, solo silencio. La misma trampa que las líneas de bebida.
  const catsH = buildChecklist("boda", 100, 2, 4, 0, { mesVerano: true });
  const etiquetasH = new Set(catsH.flatMap(c => c.items.filter(Boolean).map(it => it[0])));
  ok(etiquetasH.has("Hielo"), "la línea de hielo existe en la checklist de verdad");

  // El factor de hielo guarda las mismas reglas que el de bebida: esparcido, acotado, y
  // poner el neutro lo quita en vez de congelar un 1.
  const puestoH = conFactorHielo({}, "boda", 1.2);
  ok(puestoH.boda === 1.2, "conFactorHielo pone el factor");
  ok(Object.keys(conFactorHielo(puestoH, "boda", 1)).length === 0,
    "y volver a 1 lo borra en vez de guardar un 1");
  ok(Object.keys(ponFactoresHielo({ boda: 9, comunion: 1.1 })).length === 1
      && leerFactoresHielo().comunion === 1.1,
    "fuera de 0,3–2 se rechaza (un 9 es un dedo resbalando, no un evento)");
  ok(factoresHieloCambiados({ boda: 0.8 }).boda === 0.8, "y lo sube a la nube limpio");
  ok(factorHieloDe() === 1 && factorHieloDe("boda") === 1, "sin tocar, todo arranca en 1");
  ponFactoresHielo({});

  // calcHielo aplica el factor SOLO al tipo al que se le pasó, no a los demás:
  // dos bodas de 100 pax no pueden cargar hielo distinto por quién las mire.
  const kgNeutro = calcHielo(100, { mesVerano: true, horasBarra: 4, tipo: "boda" }).kg;
  ponFactoresHielo({ boda: 2 });
  const kgFactor = calcHielo(100, { mesVerano: true, horasBarra: 4, tipo: "boda" }).kg;
  const kgOtroTipo = calcHielo(100, { mesVerano: true, horasBarra: 4, tipo: "comunion" }).kg;
  ok(kgFactor > kgNeutro, `con factor 2 el kilo sube (${kgNeutro} → ${kgFactor})`);
  ok(kgOtroTipo === kgNeutro, "y no se lo lleva a otro tipo que nadie ha medido");
  ponFactoresHielo({});

  // Un evento con la vuelta del hielo apuntada: sale X, vuelve la mitad → se usó la mitad.
  // La vuelta puede ser en kilos (no solo "true = todo"), y esa es la ventaja frente a
  // una caja: el hielo se pesa.
  const eventoH = { evento: "boda", pax: 100, ninos: 0, fechaEvento: "2026-07-01",
    barraCoctel: true, horasCoctel: 2, barraCopas: true, horasCopas: 4,
    mesVerano: true, tipoCongelador: "Mediana" };
  const catsBodaH = catsDeEventoGuardado(eventoH);
  const conVueltaHielo = (frac) => {
    const vueltos = {};
    catsBodaH.forEach(c => c.items.filter(Boolean).forEach(it => {
      if (it[0] !== "Hielo") return;
      const qty = parseFloat(String(it[1] && it[1].u ? it[1].u : it[1]).replace(",", "."));
      vueltos[`${c.nombre}::${it[0]}`] = String(Math.round(qty * frac));
    }));
    return { ...eventoH, vueltos };
  };

  // Con menos de tres eventos NO dice nada: dos son una anécdota.
  const dosH = { a: conVueltaHielo(0.5), b: conVueltaHielo(0.5) };
  ok(Object.keys(calibracionHielo(dosH, {})).length === 0, "con dos eventos no se pronuncia");

  const tresH = { a: conVueltaHielo(0.5), b: conVueltaHielo(0.5), c: conVueltaHielo(0.5) };
  const calH = calibracionHielo(tresH, {});
  ok(calH.boda && Math.abs(calH.boda.factor - 0.5) < 0.03,
    `con tres, vuelve la mitad → factor ~0,5 (${calH.boda && calH.boda.factor})`);
  ok(calH.boda && calH.boda.nEventos === 3, "y dice en cuántos eventos se ha medido");

  // La mediana, no la media: un evento en el que no volvió nada no arrastra al resto.
  const raroH = { a: conVueltaHielo(0.5), b: conVueltaHielo(0.5), c: conVueltaHielo(0.5), d: conVueltaHielo(0) };
  ok(Math.abs(calibracionHielo(raroH, {}).boda.factor - 0.5) < 0.03,
    "un evento en el que no volvió nada no arrastra la mediana");

  // Converge: aplicar la sugerencia y volver a medir da 1, no otra corrección encima.
  // Si no, cada visita al panel bajaría el hielo otro tanto hasta dejarlo en nada.
  ponFactoresHielo({ boda: 0.5 });
  const yaAjustadoH = { a: conVueltaHielo(0), b: conVueltaHielo(0), c: conVueltaHielo(0) };
  const segH = calibracionHielo(yaAjustadoH, { boda: 0.5 });
  ok(segH.boda && Math.abs(segH.boda.factor - 0.5) < 0.03,
    `con el factor ya puesto y consumo clavado, se queda en 0,5 (${segH.boda && segH.boda.factor})`);
  ponFactoresHielo({});

  // Sin la vuelta del hielo apuntada no dice nada: adivinar cuánta se usó es peor que
  // callarse. Y "vuelven más kilos de los que salieron" es imposible y no se cuenta.
  const sinVueltaH = { ...eventoH, vueltos: { "Bebidas frías::Cava": true } };
  ok(Object.keys(calibracionHielo({ a: sinVueltaH, b: conVueltaHielo(0.5), c: conVueltaHielo(0.5) }, {})).length === 0,
    "un evento sin la vuelta del hielo se descarta y quedan dos");
  const masQueSalió = {};
  catsBodaH.forEach(c => c.items.filter(Boolean).forEach(it => {
    if (it[0] === "Hielo") masQueSalió[`${c.nombre}::${it[0]}`] = "9999";
  }));
  ok(Object.keys(calibracionHielo({ a: { ...eventoH, vueltos: masQueSalió }, b: conVueltaHielo(0.5), c: conVueltaHielo(0.5) }, {})).length === 0,
    "y volver más de lo que salió tira el evento entero");

  ponFactoresHielo({});
}

// ─── CUÁNTA COMIDA SE USÓ DE VERDAD (PAELLA Y BANDEJAS) ────────────────────────
{
  console.log("\n── Calibración de comida con lo que volvió ──");
  ponFactoresComida({});

  // Anti-silencio: las líneas que busca la calibración tienen que existir DE VERDAD
  // en una checklist. La paella tiene etiqueta dinámica ("Paella <talla>"), así que va
  // por matcher — y el matcher no puede pisar "Paletas de paella" ni "Descansadores".
  const catsComida = buildChecklist("boda", 100, 2, 4, 0, { mesVerano: true, llevaPaella: true });
  const etiquetasC = catsComida.flatMap(c => c.items.filter(Boolean).map(it => it[0]));
  const lineasPaella = etiquetasC.filter(l => l.startsWith("Paella "));
  ok(lineasPaella.length === 1 && lineasPaella[0] === "Paella grande",
    "con 100 pax hay una línea de paella (grande) y el matcher la encuentra");
  ok(etiquetasC.includes("Paletas de paella") && etiquetasC.includes("Descansadores de paella"),
    "las líneas que comparten el nombre existen y el matcher no las cuenta");
  ok(etiquetasC.includes("Bandejas de madera") && etiquetasC.includes("Bandejas de plata"),
    "y las dos líneas de bandejas existen");

  // El factor de comida guarda las mismas reglas que los demás: esparcido, acotado,
  // y poner el neutro lo quita.
  const puestoC = conFactorComida({}, "boda", "paella", 1.2);
  ok(puestoC.boda.paella === 1.2, "conFactorComida pone el factor");
  ok(Object.keys(conFactorComida(puestoC, "boda", "paella", 1)).length === 0,
    "y volver a 1 lo borra en vez de guardar un 1");
  ok(Object.keys(ponFactoresComida({ boda: { paella: 9, bandejas: 1.1 } })).length === 1
      && leerFactoresComida().boda.bandejas === 1.1,
    "fuera de 0,3–2 se rechaza (un 9 es un dedo resbalando, no un evento)");
  ponFactoresComida({});

  // calcPaella aplica el factor por tipo, y el número a mano manda sobre él.
  const neutraC = paellasPorPax(100, "boda");
  ponFactoresComida({ boda: { paella: 2 } });
  const conFactorC = paellasPorPax(100, "boda");
  const otroTipoC = paellasPorPax(100, "comunion");
  ok(conFactorC > neutraC, `con factor 2 la cuenta de paella sube (${neutraC} → ${conFactorC})`);
  ok(otroTipoC === neutraC, "y no se lo lleva a otro tipo que nadie ha medido");
  ok(calcPaella(100, "Auto", 3, "boda").n === 3, "y el número a mano manda sobre el factor");
  ponFactoresComida({});

  // calcBandejas escala la cuenta por pax, NO los extras manuales: los extras son una
  // decisión puntual de este evento, no el ratio.
  const bandejasNeutras = calcBandejas(100, {});
  ponFactoresComida({ boda: { bandejas: 2 } });
  const bandejasFactor = calcBandejas(100, { tipo: "boda" });
  const bandejasExtra = calcBandejas(100, { tipo: "boda", extraMadera: 5 });
  ok(bandejasFactor.madera > bandejasNeutras.madera, "con factor 2 las bandejas de madera suben");
  ok(bandejasExtra.madera - bandejasFactor.madera === 5, "y los extras manuales no se escalan");
  ponFactoresComida({});

  // Un evento con la vuelta marcada: salen 4 paellas, vuelven 2 SIN USAR → se usaron
  // 2 de 4. La convención (la que el panel de comida dice en pantalla) es la que la
  // bebida ya usa: lo vuelto es lo no usado.
  const eventoC = { evento: "boda", pax: 100, ninos: 0, fechaEvento: "2026-07-01",
    barraCoctel: true, horasCoctel: 2, barraCopas: true, horasCopas: 4,
    mesVerano: true, tipoCongelador: "Mediana", llevaPaella: true };
  const catsC = catsDeEventoGuardado(eventoC);
  // La vuelta se construye contra la reconstrucción ACTUAL (refleja el factor
  // vigente): en la prueba de convergencia eso importa de verdad.
  const conVueltaComida = (fracPaella, fracBandeja, extra = {}) => {
    const cats = catsDeEventoGuardado({ ...eventoC, ...extra });
    const vueltos = {};
    cats.forEach(c => c.items.filter(Boolean).forEach(it => {
      const label = it[0];
      const esPaella = label.startsWith("Paella ");
      const esBandeja = label === "Bandejas de madera" || label === "Bandejas de plata";
      if (!esPaella && !esBandeja) return;
      const qty = parseFloat(String(it[1] && it[1].u ? it[1].u : it[1]).replace(",", "."));
      vueltos[`${c.nombre}::${label}`] = String(Math.round(qty * (esPaella ? fracPaella : fracBandeja)));
    }));
    return { ...eventoC, ...extra, vueltos };
  };

  // Con menos de tres eventos NO dice nada (ni de la paella ni de las bandejas).
  ok(Object.keys(calibracionComida({ a: conVueltaComida(0.5, 0.5), b: conVueltaComida(0.5, 0.5) }, {})).length === 0,
    "con dos eventos no se pronuncia");

  const tresC = { a: conVueltaComida(0.5, 0.5), b: conVueltaComida(0.5, 0.5), c: conVueltaComida(0.5, 0.5) };
  const calC = calibracionComida(tresC, {});
  ok(calC.boda?.paella && Math.abs(calC.boda.paella.factor - 0.5) < 0.03,
    `con tres y media vuelta de paellas, factor de paella ~0,5 (${calC.boda?.paella?.factor})`);
  ok(calC.boda?.bandejas && Math.abs(calC.boda.bandejas.factor - 0.5) < 0.03,
    `y las bandejas se calibran en paralelo (${calC.boda?.bandejas?.factor})`);
  ok(calC.boda?.paella && calC.boda.paella.nEventos === 3, "y dice en cuántos eventos se ha medido");

  // La mediana, no la media: un evento en el que no salió ninguna paella no arrastra.
  const raroC = { a: conVueltaComida(0.5, 0.5), b: conVueltaComida(0.5, 0.5), c: conVueltaComida(0.5, 0.5), d: conVueltaComida(0, 0.5) };
  ok(Math.abs(calibracionComida(raroC, {}).boda.paella.factor - 0.5) < 0.03,
    "un evento en el que no salió ninguna paella no arrastra la mediana");

  // Converge: aplicar la sugerencia y volver a medir da 1, no otra corrección encima.
  ponFactoresComida({ boda: { paella: 0.5 } });
  const yaAjustadoC = { a: conVueltaComida(0, 0), b: conVueltaComida(0, 0), c: conVueltaComida(0, 0) };
  const segC = calibracionComida(yaAjustadoC, { boda: { paella: 0.5 } });
  ok(segC.boda?.paella && Math.abs(segC.boda.paella.factor - 0.5) < 0.03,
    `con el factor ya puesto y todo usado, se queda en 0,5 (${segC.boda?.paella?.factor})`);
  ponFactoresComida({});

  // Las paellas a mano NO cuentan: ese número no es el ratio, y medirlo contra el
  // ratio sesgaría el factor para siempre. Las bandejas del mismo evento sí.
  const tresManual = { a: conVueltaComida(0.5, 0.5, { numPaellas: 3 }), b: conVueltaComida(0.5, 0.5, { numPaellas: 3 }), c: conVueltaComida(0.5, 0.5, { numPaellas: 3 }) };
  const calManual = calibracionComida(tresManual, {});
  ok(!calManual.boda?.paella, "tres eventos con paella a mano no calibran la paella");
  ok(calManual.boda?.bandejas, "pero sí calibran las bandejas");

  // Sin la vuelta marcada no dice nada, y "vuelven más de las que salieron" es
  // imposible y tira el evento entero.
  ok(Object.keys(calibracionComida({ a: { ...eventoC, vueltos: { "Bebidas frías::Cava": true } }, b: conVueltaComida(0.5, 0.5), c: conVueltaComida(0.5, 0.5) }, {})).length === 0,
    "un evento sin la vuelta marcada se descarta y con dos no se pronuncia");
  const masQueSalióC = {};
  catsC.forEach(c => c.items.filter(Boolean).forEach(it => {
    const label = it[0];
    if (label.startsWith("Paella ") || label === "Bandejas de madera" || label === "Bandejas de plata") masQueSalióC[`${c.nombre}::${label}`] = "9999";
  }));
  ok(Object.keys(calibracionComida({ a: { ...eventoC, vueltos: masQueSalióC }, b: conVueltaComida(0.5, 0.5), c: conVueltaComida(0.5, 0.5) }, {})).length === 0,
    "y volver más de lo que salió tira el evento entero");

  ponFactoresComida({});
}

// ─── CUÁNTA GENTE HIZO FALTA DE VERDAD (calibracionPersonal) ──────────────────
{
  console.log("\n══ El ratio de personal también se calibra con lo puesto a mano ══");

  // Tres bodas de 140 pax con 10 camareros puestos a mano: 140/10 = 14 exacto en las
  // tres, sin ambigüedad de redondeo.
  const boda140con10 = { evento: "boda", pax: 140, numCamareros: 10 };

  // Con menos de tres eventos no se pronuncia: dos son anécdota.
  ok(Object.keys(calibracionPersonal({ a: boda140con10, b: boda140con10 })).length === 0,
    "con dos eventos no se pronuncia");

  const tres = { a: boda140con10, b: boda140con10, c: boda140con10 };
  const cal = calibracionPersonal(tres);
  ok(cal.boda && cal.boda.ratio === 14, `con tres eventos a 140/10, sugiere 1 cada 14 (${cal.boda && cal.boda.ratio})`);
  ok(cal.boda.nEventos === 3, "y dice en cuántos eventos se ha medido");
  ok(!cal.comunion && !cal.corporativo, "y de los tipos sin datos no dice nada");

  // La mediana, no la media: un evento raro (un cliente que pidió el doble de gente)
  // no se lleva por delante el ratio de todos los demás.
  const conRaro = { a: boda140con10, b: boda140con10, c: boda140con10, d: { evento: "boda", pax: 140, numCamareros: 70 } };
  ok(calibracionPersonal(conRaro).boda.ratio === 14, "un evento suelto no arrastra la mediana");

  // Sin numCamareros puesto (0, o sin campo), el evento no cuenta como medida: es
  // exactamente el mismo caso que "nadie ha tocado el automático".
  const sinNumCamareros = { a: boda140con10, b: boda140con10, c: { evento: "boda", pax: 140 } };
  ok(Object.keys(calibracionPersonal(sinNumCamareros)).length === 0,
    "sin numCamareros puesto a mano, ese evento no es una medida");

  // Un evento que ADEMÁS tiene paxPorCamarero puesto a mano no cuenta: ya es "aquí quiero
  // un ratio distinto a propósito", no "el de serie se quedó corto".
  const conRatioPropio = { a: boda140con10, b: boda140con10, c: { ...boda140con10, paxPorCamarero: 20 } };
  ok(Object.keys(calibracionPersonal(conRatioPropio)).length === 0,
    "un evento con su propio ratio puesto a mano no cuenta como medida del ratio de serie");

  // Cada tipo de evento se mide por su cuenta.
  const comunion140con10 = { evento: "comunion", pax: 140, numCamareros: 10 };
  const dosTypos = { a: boda140con10, b: boda140con10, c: boda140con10, d: comunion140con10, e: comunion140con10, f: comunion140con10 };
  const calDos = calibracionPersonal(dosTypos);
  ok(calDos.boda.ratio === 14 && calDos.comunion.ratio === 14, "boda y comunión se miden cada una por su lado");

  // Un ratio que saliera fuera de lo razonable (1-60, ver saneaRatios) no se sugiere:
  // sería un dato mal metido, no una medida real.
  const disparatado = { a: { evento: "boda", pax: 6000, numCamareros: 10 }, b: { evento: "boda", pax: 6000, numCamareros: 10 }, c: { evento: "boda", pax: 6000, numCamareros: 10 } };
  ok(!calibracionPersonal(disparatado).boda, "un ratio fuera de 1-60 no se sugiere, aunque haya tres eventos");

  // Eventos sin datos, de un tipo que no existe, o sin pax no revientan nada
  ok(Object.keys(calibracionPersonal({
    x: { evento: "boda", numCamareros: 10 },
    y: {},
    z: { evento: "inventado", pax: 100, numCamareros: 10 },
  })).length === 0, "eventos sin pax, vacíos o de un tipo que no existe se ignoran sin reventar");
}

// ─── LOS MENÚS QUE HAY QUE HACER APARTE ───────────────────────────────────────
{
  console.log("\n── Menús especiales a partir de las alergias ──");
  const de = (t) => menusEspeciales(alergiasDeLasNotas(t));
  const cuantos = (t, clave) => (de(t).find(m => m.clave === clave) || {}).n;

  // El ejemplo que sale escrito en el propio formulario. Si esto falla, falla lo que la
  // gente va a escribir de verdad.
  const real = de("⚠️ ALERGIAS: 2 celíacos, 1 alérgico al marisco en la mesa 4, 1 vegano");
  ok(totalMenusEspeciales(real) === 4, `el ejemplo del formulario da 4 menús → ${totalMenusEspeciales(real)}`);
  ok(cuantos("⚠️ ALERGIAS: 2 celíacos, 1 alérgico al marisco en la mesa 4, 1 vegano", "gluten") === 2,
    "dos celíacos son dos menús sin gluten");
  // El 4 de "en la mesa 4" no son cuatro menús, y ese es el fallo que más caro sale:
  // cocina prepara cuatro raciones sin marisco y faltan tres platos normales.
  ok(cuantos("⚠️ ALERGIAS: 1 alérgico al marisco en la mesa 4", "marisco") === 1,
    "y el número de una mesa no se cuenta como comensales");

  // Escrito con números en palabra, que es como se contesta desde el móvil
  ok(cuantos("ALERGIAS: dos veganos y un intolerante a la lactosa", "vegano") === 2 &&
     cuantos("ALERGIAS: dos veganos y un intolerante a la lactosa", "lactosa") === 1,
    "\"dos veganos y un intolerante a la lactosa\" sale bien");

  // Sin número es UNA persona: quedarse corto en cocina es el fallo caro
  ok(cuantos("ALERGIAS: celíaco", "gluten") === 1, "sin número se cuenta uno");

  // La misma familia repartida en dos frases se suma
  ok(cuantos("ALERGIAS: 2 celíacos. 1 celíaco más que avisó ayer", "gluten") === 3,
    "la misma alergia en dos frases se suma");

  // Contestar que no hay no puede crear una categoría
  ["", "   ", "ninguna", "No", "no hay", "-", "sin alergias"].forEach(t => {
    ok(de(`ALERGIAS: ${t}`).length === 0, `"${t || "(vacío)"}" no crea ningún menú`);
  });

  // MENCIONAR un alérgeno no es PEDIR un menú. Sin esto, "el postre lleva frutos secos"
  // mandaba a cocina a preparar un menú que nadie ha pedido.
  ok(de("El postre lleva frutos secos").length === 0,
    "mencionar un alérgeno sin pedir nada no crea un menú");
  ok(cuantos("ALERGIAS: 1 sin frutos secos", "secos") === 1,
    "pero \"1 sin frutos secos\" sí");

  // Lo que la app NO entiende sale igual, contado y con el texto. Una alergia que se
  // calla porque no se ha sabido clasificar es justo lo que esto viene a evitar.
  const raro = de("ALERGIAS: 2 alérgicos al sésamo");
  ok(raro.length === 1 && raro[0].clave === "revisar" && raro[0].n === 2,
    `una alergia desconocida sale para revisar, no se pierde → ${JSON.stringify(raro)}`);

  // Las notas que no son alergias no ensucian la cuenta
  ok(de("⚠️ ALERGIAS: 1 vegano\nHablar con Marta al llegar. Aparcar detrás.").length === 1,
    "el resto de las notas no cuenta como menús");

  // Y sin la marca del formulario, escrito a mano en las notas, también se lee
  ok(cuantos("Ojo: hay 3 celíacos", "gluten") === 3, "escrito a mano en las notas también vale");

  // La categoría entra en la checklist SOLO si hay alguno, y va la primera
  ok(categoriaMenusEspeciales("nada que reseñar") === null, "sin alergias no hay categoría");
  const cat = categoriaMenusEspeciales("⚠️ ALERGIAS: 2 celíacos, 1 vegano");
  ok(cat.nombre === "Menús especiales" && cat.items.length === 2, "con alergias sale la categoría");

  const conAlergias = buildChecklist("boda", 100, 2, 4, 0, { notasEvento: "⚠️ ALERGIAS: 2 celíacos" });
  const sinAlergias = buildChecklist("boda", 100, 2, 4, 0, {});
  ok(conAlergias[0].nombre === "Menús especiales", "y va la primera de la checklist");
  ok(conAlergias.length === sinAlergias.length + 1, "sin tocar ninguna otra categoría");
  ok(JSON.stringify(conAlergias.slice(1)) === JSON.stringify(sinAlergias),
    "y el resto de la checklist sale exactamente igual que antes");

  // Los cinco tipos de evento la llevan: una alergia no depende de si es boda o rodaje
  ["boda", "comunion", "corporativo", "cumpleanos", "produccion"].forEach(t => {
    const c = buildChecklist(t, 60, 2, 2, 0, { notasEvento: "ALERGIAS: 1 celíaco" });
    ok(c[0] && c[0].nombre === "Menús especiales", `${t} también saca los menús especiales`);
  });
}

// ─── LA ESCALETA DEL DÍA ──────────────────────────────────────────────────────
{
  console.log("\n── Escaleta del día ──");
  const base = { horaInicio: "13:00", horasCoctel: 1, horasCopas: 4, totalItems: 140,
    pax: 100, numLogistica: 3, horasJornada: 10 };
  const e = escaletaDelEvento(base);
  const dame = (fase) => e.find(t => t.fase === fase);
  const enMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

  // Sin hora de inicio no hay escaleta. Enseñar una que empieza a las 00:00 sería
  // enseñar una mentira ordenada, y alguien saldría del obrador a esa hora.
  ok(escaletaDelEvento({}).length === 0 && escaletaDelEvento({ horaInicio: "nolaes" }).length === 0,
    "sin hora de inicio no se inventa ninguna escaleta");

  // Va en orden y sin huecos: el fin de cada tramo es el principio del siguiente. Es lo
  // único que hace que una escaleta sirva para algo.
  let encadenada = true;
  for (let i = 1; i < e.length; i++) if (e[i - 1].fin !== e[i].hora) encadenada = false;
  ok(encadenada, "los tramos van encadenados, sin huecos ni solapes");

  // La hora de inicio es la única que no se negocia: el montaje tiene que estar acabado
  // antes, con su margen de respiro.
  ok(dame("margen").fin === "13:00" && dame("margen").minutos === MARGEN_ANTES_MIN,
    `el repaso acaba justo a la hora de inicio (${dame("margen").fin})`);
  ok(dame("montaje").fin === dame("margen").hora, "y el montaje acaba cuando empieza el repaso");

  // El cóctel arranca a la hora de inicio y las copas van después del servicio
  ok(dame("coctel").hora === "13:00", "el cóctel empieza a la hora de inicio");
  ok(enMin(dame("copas").hora) > enMin(dame("servicio").hora), "y las copas van después del servicio");
  ok(dame("recogida").hora === dame("copas").fin, "la recogida empieza al cerrar la barra");

  // Sin barra de cóctel no hay tramo de cóctel: no se pinta un tramo de cero minutos
  const sinCoctel = escaletaDelEvento({ ...base, horasCoctel: 0 });
  ok(!sinCoctel.find(t => t.fase === "coctel"), "sin cóctel no sale el tramo de cóctel");
  ok(sinCoctel.find(t => t.fase === "servicio").hora === "13:00",
    "y el servicio pasa a empezar a la hora de inicio");
  const sinCopas = escaletaDelEvento({ ...base, horasCopas: 0 });
  ok(!sinCopas.find(t => t.fase === "copas"), "y sin barra de copas tampoco sale el suyo");

  // El viaje no lo sabe la app y se marca. Una escaleta que se saca un tiempo de viaje
  // de la manga es peor que no tenerla, porque parece que lo sabe.
  ok(dame("viaje").estimado === true && dame("viaje").minutos === VIAJE_POR_DEFECTO_MIN,
    "el viaje sale marcado como estimado");
  ok(escaletaDelEvento({ ...base, viajeMin: 90 }).find(t => t.fase === "viaje").estimado !== true,
    "y si se dice cuánto se tarda, deja de estar marcado");

  // Más carga o menos gente empujan la salida hacia atrás, nunca hacia delante
  const masItems = escaletaDelEvento({ ...base, totalItems: 400 });
  ok(enMin(masItems[0].hora) < enMin(e[0].hora), "con más carga hay que salir antes");
  const menosGente = escaletaDelEvento({ ...base, numLogistica: 1 });
  ok(enMin(menosGente[0].hora) < enMin(e[0].hora), "y con menos gente de logística también");

  // El horario que ya se ha decidido manda, pero el desfase se dice en voz alta: es
  // tiempo que va a faltar en el montaje, no un detalle.
  const conEquipo = escaletaDelEvento({ ...base, logisticaEquipo: [{ inicio: "09:00" }, { inicio: "10:00" }] });
  const prep = conEquipo.find(t => t.fase === "prep");
  ok(prep.horaDecidida === "09:00", "coge la entrada más temprana del equipo, no la más tarde");
  ok(prep.desfaseMin > 0, `y avisa de cuánto se entra tarde (${prep.desfaseMin} min)`);
  const aTiempo = escaletaDelEvento({ ...base, logisticaEquipo: [{ inicio: "05:00" }] });
  ok(aTiempo.find(t => t.fase === "prep").desfaseMin < 0, "entrando pronto el desfase sale a favor");

  // Un evento de noche que se recoge pasada medianoche no puede reventar la escaleta
  const nocturno = escaletaDelEvento({ ...base, horaInicio: "21:00", horasCopas: 5 });
  ok(nocturno.every(t => /^\d{2}:\d{2}$/.test(t.hora) && /^\d{2}:\d{2}$/.test(t.fin)),
    "un evento que acaba de madrugada sigue dando horas válidas");

  // El resumen de una línea es lo que de verdad se pregunta por el grupo de WhatsApp
  ok(/^Salida \d{2}:\d{2} · inicio 13:00 · recogida hasta \d{2}:\d{2}$/.test(resumenEscaleta(e)),
    `el resumen sale en una línea → "${resumenEscaleta(e)}"`);
  ok(resumenEscaleta([]) === "", "y sin escaleta el resumen es vacío, no un texto a medias");
}

console.log("\n══ Lo que estaba escrito cuatro veces (fecha, texto, almacén) ══");
{
  // ─── src/fecha.js ───────────────────────────────────────────────────────────
  // Una sola función de "hoy", y es la del calendario del dispositivo: las fechas de
  // esta app son días que escribe una persona ("la boda del 12"), no instantes.
  ok(aISO(new Date(2026, 8, 13)) === "2026-09-13", "aISO da el día del calendario del dispositivo, con ceros delante");
  ok(hoyISO(new Date(2026, 0, 5, 23, 59)) === "2026-01-05", "hoyISO es ese día hasta el último minuto, no el de UTC");

  // EL FALLO QUE ESTABA EN PRODUCCIÓN, todos los días del año. Los avisos de recogidas
  // hacían `hoy.setHours(0,0,0,0)` y luego `toISOString()`: poner el reloj a medianoche
  // LOCAL y pasarlo a UTC da el día ANTERIOR en cualquier huso por delante de Greenwich,
  // o sea siempre en España. La ventana de avisos iba corrida un día entero y "hoy"
  // llegaba a la interfaz siendo ayer.
  const mediaNocheLocal = new Date(2026, 7, 23);   // 23 de agosto, 00:00 de aquí
  const comoSeHacia = mediaNocheLocal.toISOString().slice(0, 10);
  ok(aISO(mediaNocheLocal) === "2026-08-23",
    `aISO respeta el día local a medianoche (${aISO(mediaNocheLocal)}), que es cuando el viejo cálculo se iba a ayer`);
  ok(comoSeHacia === "2026-08-23" || comoSeHacia === "2026-08-22",
    `y la cuenta vieja da ${comoSeHacia} según el huso de la máquina: por eso no puede usarse para comparar días`);

  // Las ventanas se suman por días de CALENDARIO, no por 86.400.000 ms: los dos días del
  // cambio de hora tienen 23 y 25 horas, y con milisegundos la ventana se descuadra.
  ok(enDiasISO(5, new Date(2026, 7, 23)) === "2026-08-28", "enDiasISO suma cinco días");
  ok(enDiasISO(-60, new Date(2026, 7, 23)) === "2026-06-24", "y en negativo va hacia atrás (el suelo de los avisos)");
  ok(enDiasISO(1, new Date(2026, 2, 28, 23, 0)) === "2026-03-29" && enDiasISO(1, new Date(2026, 9, 24, 23, 0)) === "2026-10-25",
    "los días del cambio de hora (29 de marzo y 25 de octubre) siguen siendo un día, no 23 ni 25 horas");
  ok(diaDeMs(Date.parse("2026-08-23T12:00:00Z")).length === 10 && diaDeMs(0) === "",
    "diaDeMs agrupa por día y no inventa nada cuando no hay marca de tiempo");

  // El fallo de verdad al extraer aISO: se dejó como `export { aISO } from "…"`, que
  // reexporta pero NO define el nombre en el módulo, así que las funciones de abajo que
  // lo usaban reventaban al llamarlas. El build no lo caza, ejecutar sí.
  ok(Array.isArray(disponiblesEnApuntes([], "2026-09-13")),
    "apuntes.js sigue pudiendo USAR aISO además de reexportarlo (un `export … from` a secas lo dejaba sin definir)");

  // ─── src/texto.js ───────────────────────────────────────────────────────────
  ok(sinTildes("Bodá de los ÁLVAREZ") === "boda de los alvarez", "sinTildes baja a minúsculas y quita los acentos");
  ok(sinTildes(null) === "" && sinTildes(undefined) === "", "y lo que no es texto no revienta: sale vacío");
  ok(limpiaTexto("  dos   espacios  ") === "dos espacios", "limpiaTexto colapsa espacios y recorta los extremos");
  ok(limpiaTexto("abcdef", 3) === "abc", "y corta al tope que se le pida");
  ok(claveDeTexto("Pedir las SILLAS de alquiler!") === "pedir-las-sillas-de-alquiler",
    "la clave de un texto es la misma escrito con mayúsculas, tildes o signos: es la identidad del recuerdo");
  // La ñ NO sobrevive: NFD la parte en "n" + tilde y la tilde se tira. Se deja así a
  // posta —es lo que hacían las cuatro copias— porque la clave es la IDENTIDAD de lo ya
  // guardado: "arreglarlo" convertiría cada recuerdo con ñ en uno nuevo y duplicado.
  ok(claveDeTexto("El año que viene") === "el-ano-que-viene",
    "la ñ se pierde igual que antes: la clave es la identidad de lo ya guardado y no puede cambiar");
  ok(claveDeTexto("a".repeat(90), 50).length === 50, "y respeta el tope, que es el que ya tienen los ids guardados");

  // ─── src/almacen.js ─────────────────────────────────────────────────────────
  const trastero = new Map();
  globalThis.localStorage = {
    getItem: (k) => (trastero.has(k) ? trastero.get(k) : null),
    setItem: (k, v) => trastero.set(k, String(v)),
    removeItem: (k) => trastero.delete(k),
  };
  ok(leerTexto("no-existe", "nada") === "nada", "lo que no está devuelve el valor por defecto");
  ok(guardarTexto("x", "hola") === true && leerTexto("x") === "hola", "guardarTexto dice que sí pudo, y se lee igual");
  ok(guardarJSON("y", { a: 1 }) === true && leerJSON("y").a === 1, "y con JSON, ida y vuelta");
  trastero.set("roto", "{esto no es json");
  ok(leerJSON("roto", { vacio: true }).vacio === true,
    "un JSON a medio escribir se trata como si no estuviera: no puede impedir abrir la app");
  ok(borrarDelAlmacen("x") === true && leerTexto("x", "ya no") === "ya no", "borrar deja la clave como si nunca hubiera estado");

  // El modo privado de Safari deja escribir... hasta que revienta. Que devuelva false y
  // no lance es lo que permite a las conversaciones tirar la mitad vieja y reintentar.
  globalThis.localStorage = {
    getItem: () => { throw new Error("bloqueado"); },
    setItem: () => { throw new Error("sin sitio"); },
    removeItem: () => { throw new Error("bloqueado"); },
  };
  ok(leerTexto("lo que sea", "por defecto") === "por defecto", "si leer lanza, sale el valor por defecto y la app sigue");
  ok(leerJSON("lo que sea", null) === null, "con JSON igual");
  ok(guardarTexto("a", "b") === false && guardarJSON("a", {}) === false, "y si escribir lanza, se dice que NO se pudo en vez de tumbar la app");

  // ─── src/tema.js ────────────────────────────────────────────────────────────
  // aplicarTemaInicial estaba copiada en los dos arranques (checklist y formulario).
  // Se prueba con un document de mentira: lo único que hace es escribir el atributo.
  globalThis.localStorage = { getItem: () => "oscuro", setItem: () => {}, removeItem: () => {} };
  globalThis.document = { documentElement: { dataset: {} } };
  ok(aplicarTemaInicial() === "oscuro" && globalThis.document.documentElement.dataset.tema === "oscuro",
    "aplicarTemaInicial deja el tema en el <html> antes de montar React (nada de fogonazo blanco)");
  delete globalThis.document;
  delete globalThis.localStorage;

  // ─── Y que no vuelvan a duplicarse ──────────────────────────────────────────
  // Estas tres cuentas estaban copiadas 4, 4 y 13 veces. Copiarlas otra vez es gratis y
  // no se nota hasta que una de las copias se queda atrás, así que lo vigila una prueba.
  const ficheros = [];
  const recorrer = (dir) => {
    for (const n of readdirSync(dir)) {
      if (n === "__tests__" || n === "node_modules") continue;
      const ruta = `${dir}/${n}`;
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else if (/\.jsx?$/.test(n)) ficheros.push(ruta);
    }
  };
  recorrer("src");
  const sinComentarios = (t) => t.split("\n").filter(l => !l.trim().startsWith("//")).join("\n");
  // Las dos excepciones son GENERADORES DE IDENTIDAD —idDeApunte (`fecha_slug`) e
  // idDeNombreEvento (`evt_<slug>-<hash>`)—: ahí la cuenta no se toca ni para limpiarla,
  // porque cambiar un carácter cambia el id y deja huérfano lo que ya está guardado.
  const conNFDpropio = ["src/texto.js", "src/calendario/apuntes.js", "src/nube.js"];
  const copiasSinTildes = ficheros.filter(f => !conNFDpropio.includes(f)
    && /normalize\("NFD"\)/.test(sinComentarios(readFileSync(f, "utf8"))));
  ok(copiasSinTildes.length === 0, `sinTildes solo vive en src/texto.js (copias: ${copiasSinTildes.join(", ") || "ninguna"})`);

  // localStorage se toca en un solo sitio. Las dos excepciones reciben el almacén COMO
  // PARÁMETRO (así se prueban con uno de mentira) y no van a por el global.
  const conAlmacen = ["src/almacen.js", "src/formulario/codigo.js", "src/formulario/instalar.js"];
  const copiasAlmacen = ficheros.filter(f => !conAlmacen.includes(f)
    && /localStorage\.(get|set|remove)Item/.test(sinComentarios(readFileSync(f, "utf8"))));
  ok(copiasAlmacen.length === 0, `el try/catch de localStorage vive solo en src/almacen.js (copias: ${copiasAlmacen.join(", ") || "ninguna"})`);

  // Y que nadie vuelva a sacar un día de calendario de `toISOString()`: es la cuenta que
  // daba ayer en España. Los nombres de fichero de las copias también pasaron por aquí.
  const copiasUTC = ficheros.filter(f => f !== "src/fecha.js"
    && /toISOString\(\)\.slice\(0, 10\)/.test(sinComentarios(readFileSync(f, "utf8"))));
  ok(copiasUTC.length === 0,
    `el día de hoy sale siempre de src/fecha.js, nunca de toISOString (copias: ${copiasUTC.join(", ") || "ninguna"})`);

  // ─── Repo público: ningún dato real ────────────────────────────────────────
  // Ya se colaron tres nombres reales una vez (ver CONTEXTO) y el catálogo de
  // precios de compra vivió en el código, revelando márgenes en un repo público.
  // El barrido automático es el único cierre que no depende de que alguien se
  // acuerde. Lo que NO se barre y por qué: __tests__ (los fixtures son
  // ficticios A PROPÓSITO y los patrones viven ahí para probar
  // sinDatosPersonales); los € sueltos (hay ejemplos redondos en comentarios;
  // el riesgo real era el catálogo, que se comprueba abajo); worker/pegar.js
  // (generado; el CI lo compara byte a byte contra la fuente).
  const telefono = /(^|[^\d])(?:\+34[\s.-]?)?[69]\d{2}[\s.-]?\d{3}[\s.-]?\d{3}[\s.-]?\d{3}([^\d]|$)/;
  const correo = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/;
  const correoFicticio = /@(ejemplo\.com|example\.\w+|gula\.local)\b|equipo@gula\.com/;
  const datosReales = [];
  ficheros.forEach(f => {
    readFileSync(f, "utf8").split("\n").forEach((linea, i) => {
      if (telefono.test(linea)) datosReales.push(`${f}:${i + 1} (teléfono)`);
      if (correo.test(linea) && !correoFicticio.test(linea)) datosReales.push(`${f}:${i + 1} (correo)`);
    });
  });
  ok(datosReales.length === 0,
    `ningún teléfono ni correo real en src/ (barrido: ${datosReales.slice(0, 3).join("; ") || "limpio"})`);
  ok(ficheros.every(f => !readFileSync(f, "utf8").includes("PRECIOS_BASE")),
    "PRECIOS_BASE no existe en el código: los precios de compra viven en Firestore (ver \"Hecho\")");

  const copiasTema = ficheros.filter(f => f !== "src/tema.js"
    && /function aplicarTemaInicial/.test(readFileSync(f, "utf8")));
  ok(copiasTema.length === 0, `aplicarTemaInicial vive solo en src/tema.js (copias: ${copiasTema.join(", ") || "ninguna"})`);

  // CSS: el mismo selector, en el mismo sitio (fuera o dentro del mismo @media), no
  // vuelve a poner una propiedad que ya puso otro bloque suyo. Así estaban .form-input
  // (el del formulario pisaba al de la checklist), .category-section o el aviso de
  // cambios: la segunda copia gana sin que se vea, y quien toca la primera no ve efecto.
  const hojas = ["src/index.css", "src/calendario/calendario.css"];
  const bloquesCss = (t) => {
    const fuera = [], pila = [];
    let ini = 0;
    t = t.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    for (let i = 0; i < t.length; i++) {
      if (t[i] === "{") { pila.push([t.slice(ini, i).trim().replace(/\s+/g, " "), i]); ini = i + 1; }
      else if (t[i] === "}") {
        const [sel, desde] = pila.pop();
        const cuerpo = t.slice(desde + 1, i);
        if (!cuerpo.includes("{")) fuera.push({ ctx: pila.map(p => p[0]).join(" > "), sel, cuerpo, linea: t.slice(0, desde).split("\n").length });
        ini = i + 1;
      } else if (t[i] === ";" && !pila.length) ini = i + 1;
    }
    return fuera;
  };
  const pisadas = [];
  for (const hoja of hojas) {
    const vistas = new Map();
    for (const b of bloquesCss(readFileSync(hoja, "utf8"))) {
      if (b.ctx.startsWith("@keyframes")) continue;
      b.cuerpo.split(";").map(d => d.split(":")[0].trim()).filter(Boolean).forEach(prop => {
        const clave = `${b.ctx}|${b.sel}|${prop}`, antes = vistas.get(clave);
        if (antes && antes !== b.linea) pisadas.push(`${hoja}:${b.linea} ${b.sel} { ${prop} } (ya en la ${antes})`);
        else vistas.set(clave, b.linea);
      });
    }
  }
  ok(pisadas.length === 0, `ninguna regla CSS repite una propiedad de otro bloque del mismo selector (${pisadas.slice(0, 3).join("; ") || "ninguna"})`);

  // Y los tamaños de letra salen de la escala (--fs-*): con tamaños sueltos se llegó a
  // 43 distintos. Solo valen sueltos los diminutos que quedan por DEBAJO de la escala
  // (mini calendario, fichas a 360px), medidos a mano.
  const minEscala = parseFloat(readFileSync("src/index.css", "utf8").match(/--fs-3xs:\s*([\d.]+)rem/)[1]);
  const sueltos = hojas.flatMap(h => [...readFileSync(h, "utf8").matchAll(/font-size:\s*([\d.]+)rem/g)]
    .filter(m => parseFloat(m[1]) >= minEscala).map(m => `${h}: ${m[1]}rem`));
  ok(sueltos.length === 0, `los tamaños de letra en rem salen de la escala --fs-* (${sueltos.slice(0, 3).join("; ") || "ninguno suelto"})`);

  // El calendario arrancaba SIEMPRE en claro: aplicarTemaInicial() se llamaba en el
  // arranque de la checklist y del formulario, pero se quedó fuera cuando el calendario
  // se separó en su propia carpeta/app (ni el automático por horario ni "oscuro" puesto
  // a mano desde otra app llegaban ahí). Se comprueba en LOS TRES arranques a la vez
  // para que una cuarta app que se añada algún día no repita el mismo olvido.
  const arranquesSinTema = ["src/main.jsx", "src/formulario/main.jsx", "src/calendario/main.jsx"]
    .filter(f => !/aplicarTemaInicial\(\)/.test(readFileSync(f, "utf8")));
  ok(arranquesSinTema.length === 0,
    `los tres arranques llaman a aplicarTemaInicial() (sin llamarla: ${arranquesSinTema.join(", ") || "ninguno"})`);

  // pruebas/medir.mjs lanzaba su Vite con `npx vite`, y `.kill()` solo mata a npx: el
  // Vite de verdad se quedaba huérfano y con el puerto ocupado para la siguiente vez.
  // Encima usaba el mismo puerto que `app.test.mjs`, así que ese huérfano tumbaba el
  // barrido entero del navegador si alguien lanzaba `npm run medir` antes de `npm run
  // test` en la misma sesión (como pasó al revisar esta rama).
  const medir = readFileSync("pruebas/medir.mjs", "utf8");
  ok(!/spawn\(\s*["']npx["']/.test(medir),
    "medir.mjs lanza Vite directo (node_modules/.bin/vite), no por npx: así vite.kill() mata al proceso de verdad");
  const appTest = readFileSync("src/__tests__/app.test.mjs", "utf8");
  const puertosAppTest = [...appTest.matchAll(/PUERTO2?\s*=\s*(\d+)/g)].map(m => m[1]);
  const puertoMedir = (medir.match(/const PUERTO\s*=\s*(\d+)/) || [])[1];
  ok(!!puertoMedir && !puertosAppTest.includes(puertoMedir),
    `medir.mjs (puerto ${puertoMedir}) no comparte puerto con app.test.mjs (${puertosAppTest.join(", ")})`);
}

console.log("\n══ Las animaciones en bucle no pueden mover la maqueta ══");
{
  // Una animación infinita se recalcula 60 veces por segundo mientras esté en pantalla.
  // Si toca `width`, `top`, `margin` o cualquier cosa de la caja, cada fotograma obliga
  // al navegador a rehacer la maqueta ENTERA de la página; con `transform` y `opacity`
  // se queda en la GPU y no toca nada más. En un móvil de montaje, con el asistente
  // abierto (que tiene al compañero respirando siempre), es la diferencia entre una
  // lista que se desplaza suave y una que da tirones.
  const hojas = ["src/index.css", "src/calendario/calendario.css"].map(f => [f, readFileSync(f, "utf8")]);

  const bloques = {};
  for (const [fichero, texto] of hojas) {
    const re = /@keyframes\s+([\w-]+)\s*\{/g;
    let m;
    while ((m = re.exec(texto))) {
      // Hay que casar la llave de cierre a mano: dentro hay más bloques ({ from }, { to }).
      let i = re.lastIndex, nivel = 1;
      while (nivel > 0 && i < texto.length) {
        if (texto[i] === "{") nivel++;
        else if (texto[i] === "}") nivel--;
        i++;
      }
      bloques[m[1]] = { fichero, cuerpo: texto.slice(re.lastIndex, i - 1) };
    }
  }

  const enBucle = new Set();
  for (const [, texto] of hojas) {
    const re = /animation\s*:\s*([^;]+);/g;
    let m;
    while ((m = re.exec(texto))) {
      if (!/infinite/.test(m[1])) continue;
      for (const nombre of Object.keys(bloques)) {
        if (new RegExp(`\\b${nombre}\\b`).test(m[1])) enBucle.add(nombre);
      }
    }
  }
  ok(enBucle.size > 20, `se han encontrado las animaciones en bucle para revisarlas (${enBucle.size})`);

  // Lo que SÍ puede animarse en bucle. transform y opacity no tocan la maqueta. Estas
  // excepciones son de pintado (no de maqueta) y están medidas y aceptadas:
  //   · form-logo-colores — el degradado del logo del formulario, 11 s por vuelta.
  //   · hum-habla         — la boca del muñeco, un path de SVG diminuto y solo mientras habla.
  //   · hum-micro-late    — el aro del micrófono, solo mientras está escuchando.
  //   · asis-burbuja-viva — el pulso de la burbuja flotante, siempre en bucle: solo
  //     border-color y box-shadow, ninguno de los dos de la lista DE_MAQUETA de abajo.
  // Ninguna provoca reflow; si alguien añade una que mueva la caja, esta prueba lo dice.
  const SEGURAS = new Set(["transform", "opacity", "d", "background-position", "box-shadow", "color", "fill", "stroke", "border-color"]);
  const DE_MAQUETA = /^(width|height|top|left|right|bottom|margin|padding|font-size|border-width|inset|max-height|min-height|max-width|min-width|flex|gap)/;
  const culpables = [];
  for (const nombre of enBucle) {
    const propiedades = [...new Set([...bloques[nombre].cuerpo.matchAll(/([a-z-]+)\s*:/g)].map(x => x[1]))];
    const malas = propiedades.filter(p => DE_MAQUETA.test(p) || !SEGURAS.has(p));
    if (malas.length) culpables.push(`${nombre} (${malas.join(", ")})`);
  }
  ok(culpables.length === 0,
    `ninguna animación en bucle mueve la maqueta${culpables.length ? ` → ${culpables.join(" · ")}` : ""}`);
}

console.log("\n══ El diario de fallos: útil y sin un solo nombre ══");
{
  // Sin esto, "esta mañana no me dejaba guardar" no se puede mirar en ningún sitio: lo
  // que pasó estaba en la consola de un móvil que ya se ha cerrado. Y como esto se pega
  // en el WhatsApp del equipo y el repositorio es público, lo que NO puede llevar es el
  // nombre de un cliente, de nadie del equipo, ni un teléfono.
  const trastero = new Map();
  globalThis.localStorage = {
    getItem: (k) => (trastero.has(k) ? trastero.get(k) : null),
    setItem: (k, v) => trastero.set(k, String(v)),
    removeItem: (k) => trastero.delete(k),
  };
  borrarDiario();

  // ─── Lo que sí apunta ───────────────────────────────────────────────────────
  apunta("nube-denegada", { motivo: "Missing or insufficient permissions.", codigo: "permission-denied" });
  const uno = leerDiario();
  ok(uno.length === 1 && uno[0].que === "nube-denegada" && uno[0].codigo === "permission-denied",
    "apunta lo que ha pasado con su código de error, que es lo que de verdad dice qué mirar");
  ok(typeof uno[0].cuando === "number", "y cuándo, que es la mitad de lo que se pregunta");

  // ─── Lo que NO apunta ───────────────────────────────────────────────────────
  ok(leerDiario().every(a => !("nombreEvento" in a)),
    "un dato que no está en la lista blanca no se guarda aunque se le pase");
  apunta("nube-fallo", { motivo: "No se pudo guardar", nombreEvento: "Boda de Fulanita y Mengano", pax: 120 });
  const dos = leerDiario()[0];
  ok(!("nombreEvento" in dos) && dos.pax === 120,
    "los números pasan (pax=120) y los textos libres NO: ahí es donde viajarían los nombres");

  // El motivo sí es texto libre —viene del proveedor— así que va tachado.
  ok(sinDatosPersonales("Fallo al escribir «Boda de Fulanita»") === "Fallo al escribir «nombre»",
    "lo entrecomillado se tacha: en los mensajes de esta app casi siempre es el nombre de un evento");
  ok(sinDatosPersonales("Avisa a fulanita@ejemplo.com o al 600 11 22 33") === "Avisa a «correo» o al «teléfono»",
    "correos y teléfonos también");
  ok(sinDatosPersonales("PERMISSION_DENIED en indice/evt_boda-fulanita-9f3a") === "PERMISSION_DENIED en indice/«id»",
    "y la ruta del documento, porque el id sale del nombre del evento");
  ok(sinDatosPersonales("x".repeat(500)).length <= 200, "un motivo kilométrico se corta: es un diario, no un volcado");

  // ─── El tamaño y la etiqueta ────────────────────────────────────────────────
  ok(apunta("lo-que-sea", { motivo: "x" }).length === leerDiario().length
    && leerDiario().every(a => a.que !== "lo-que-sea"),
    "una etiqueta que no está en SUCESOS no se apunta: añadir una obliga a pasar por la lista y mirar si lleva nombres");
  for (let i = 0; i < MAX_APUNTES + 5; i++) apunta("nube-fallo", { intento: i });
  ok(leerDiario().length === MAX_APUNTES,
    `el diario no crece sin fin (${MAX_APUNTES} apuntes): el sitio que ocupa se lo quita al archivo de eventos`);
  ok(leerDiario()[0].intento === MAX_APUNTES + 4, "y lo último que pasó va primero, que es lo que se mira");

  // ─── Estructurado: dónde y con qué compilación ──────────────────────────────
  // Sin la compilación, una queja no se puede casar con ningún despliegue: el móvil de
  // un montaje puede llevar días con el bundle viejo en caché. Y sin el "dónde", tres
  // apps distintas escriben en el mismo diario sin saberse cuál fue.
  borrarDiario();
  apunta("nube-fallo", { motivo: "sin conexión" });
  const estructurado = leerDiario()[0];
  ok(typeof estructurado.version === "string" && estructurado.version.length > 0,
    `cada apunte dice de qué compilación es (aquí "${estructurado.version}", que en node no hay build)`);
  ok(typeof estructurado.donde === "string", "y en cuál de las tres apps ha pasado, sacado de la carpeta");
  ok(!/[A-ZÁÉÍÓÚ][a-z]+ [A-ZÁÉÍÓÚ]/.test(JSON.stringify(estructurado)),
    "y ahí dentro no hay nada con pinta de nombre de persona");

  // ─── Lo que se pega en el chat ──────────────────────────────────────────────
  borrarDiario();
  ok(comoTexto([]) === "Sin fallos apuntados en este dispositivo.", "sin fallos lo dice, en vez de dar un texto vacío");
  apunta("pantalla-rota", { motivo: 'No se pudo leer "Boda de Fulanita"' });
  const texto = comoTexto();
  ok(texto.includes(SUCESOS["pantalla-rota"]) && !/Fulanita/.test(texto),
    `lo que se copia se entiende y no lleva nombres → ${texto}`);
  ok(/\[[a-z?]+ [\w.:-]+\]/.test(texto),
    "y cada línea lleva delante dónde pasó y con qué compilación, entre corchetes");

  delete globalThis.localStorage;
}

console.log("\n══ El sector, como banda de sanidad ══");
{
  // Dentro de la banda: ni por encima ni por debajo, delta 0. No es para pisar lo
  // medido — solo para saber si un número está dentro de lo normal.
  const dentro = compararRatios({ vino: 0.4 });
  ok(dentro.find(r => r.id === "vino").tono === "dentro", "un ratio dentro de la banda sale 'dentro'");
  ok(dentro.find(r => r.id === "vino").deltaPct === 0, "y sin delta, porque no hace falta ajustar nada");

  // Por debajo: el ejemplo de la propia app, la boda a 9 pax/camarero contra la banda
  // de banquete del sector (12-15) — a propósito, medición de 19 eventos reales.
  const camareros = compararRatios({ camareros_banquete: 9 });
  ok(camareros.find(r => r.id === "camareros_banquete").tono === "por-debajo",
    "menos pax por camarero que la banda del sector sale 'por-debajo' (más gente que el sector, no menos servicio)");

  // Por encima: la paella de 1 cada 30, si el sector dijera menos personas por
  // paellera, tendría que salir "por-encima" (más gente por paellera de la que da el
  // sector, o sea menos paella por persona).
  const porEncima = compararRatios({ paella: 40 });
  ok(porEncima.find(r => r.id === "paella").tono === "por-encima" && porEncima.find(r => r.id === "paella").deltaPct > 0,
    "un ratio por encima de la banda lleva el delta en positivo");

  // Sin dato: un ratio que existe en SECTOR pero no se le ha pasado ningún actual — no
  // se omite, sale marcado como "sin-dato". La regla de oro: cada afirmación sale de un
  // dato, y "no lo sé" también tiene que salir de algún sitio, no de omitir la fila.
  const sinDato = compararRatios({ vino: 0.4 });
  ok(sinDato.find(r => r.id === "hielo_verano").tono === "sin-dato",
    "un ratio sin actual que comparar sale 'sin-dato', no se omite en silencio");
  ok(sinDato.find(r => r.id === "hielo_verano").actual === null, "y su 'actual' es null, no un 0 que parecería un dato real");

  // Todos los ratios de SECTOR tienen banda [min, max] con min <= max: un min > max
  // dejaría cualquier número marcado "por-debajo" Y "por-encima" a la vez, imposible.
  const bandasValidas = Object.values(SECTOR).every(r => Array.isArray(r.banda) && r.banda.length === 2 && r.banda[0] <= r.banda[1]);
  ok(bandasValidas, "todas las bandas del sector son [min, max] con min <= max");

  // Los ratios propios de la casa que sector.js compara existen de verdad en sus
  // ficheros — que sector.js no se quede comparando contra un número que ya no existe.
  ok(PERSONAS_POR_PAELLA === 30, "la paella sigue en paella.js con el mismo valor que documenta sector.js");

  // comprobarBebidaSector: avisa cuando un factor baja el ratio por debajo de la banda del sector
  // (riesgo de falta si no se meten las vueltas de forma recurrente)
  const vinoNormal = comprobarBebidaSector("vino", 1);
  ok(!vinoNormal.peligroBajo && vinoNormal.ratioEfectivo === 0.72, "vino con factor 1 no da peligro bajo");

  const vinoBajo = comprobarBebidaSector("vino", 0.4);
  ok(vinoBajo.peligroBajo && vinoBajo.ratioEfectivo < 0.33, "vino con factor 0.4 cae por debajo de la banda del sector (0,29 < 0,33)");
  ok(vinoBajo.aviso && vinoBajo.aviso.includes("Riesgo de falta si no se apuntaron todas las vueltas"), "avisa del riesgo de falta por vueltas no recurrentes");

  const cervezaBaja = comprobarBebidaSector("cerveza", 0.4, { esVerano: true });
  ok(cervezaBaja.peligroBajo && cervezaBaja.ratioEfectivo < 1.5, "cerveza verano con factor 0.4 cae por debajo del sector (1,2 < 1,5)");

  const cavaBajo = comprobarBebidaSector("cava", 0.5);
  ok(cavaBajo.peligroBajo && cavaBajo.ratioEfectivo < 0.125, "cava con factor 0.5 cae por debajo del sector (0,10 < 0,125)");

  const refrescoBajo = comprobarBebidaSector("refresco", 0.3);
  ok(refrescoBajo.peligroBajo && refrescoBajo.ratioEfectivo < 2.0, "refresco con factor 0.3 cae por debajo del sector (1,33 < 2,0)");

  // Suelos mínimos del sector
  ok(factorMinimoSector("vino") === 0.46, "suelo de vino es 0,46 (0,33 / 0,72)");
  ok(factorMinimoSector("cerveza") === 0.50, "suelo de cerveza es 0,50");
  ok(factorMinimoSector("cava") === 0.63, "suelo de cava es 0,63");
  ok(factorMinimoSector("refresco") === 0.45, "suelo de refresco es 0,45");

  // comprobarCambioBrusco: detecta variaciones >= 15% o 20%
  const bruscoFuerte = comprobarCambioBrusco(1.0, 0.70);
  ok(bruscoFuerte.esBrusco && bruscoFuerte.deltaPct === -30, "detecta variación brusca de -30%");
  ok(bruscoFuerte.aviso && bruscoFuerte.aviso.includes("Variación brusca"), "da mensaje explicativo");

  const leve = comprobarCambioBrusco(1.0, 0.95);
  ok(!leve.esBrusco && leve.deltaPct === -5, "variación leve (-5%) no es brusca");
}

console.log("\n══ Qué ha cambiado, para quien lo usa ══");
{
  // La más reciente es la PRIMERA: es lo que enseña ultimoCambio(), y es lo único que
  // vite.config.js publica en version.json — un cambio mal ordenado se enseñaría como
  // "lo nuevo" sin serlo.
  ok(ultimoCambio() === CAMBIOS[0], "ultimoCambio() es la primera entrada de la lista");
  ok(Array.isArray(ultimoCambio().cambios) && ultimoCambio().cambios.length > 0,
    "la entrada más reciente trae al menos un cambio");

  // Cada entrada tiene fecha AAAA-MM-DD y una lista de frases no vacías: un hueco en
  // blanco ahí se vería como una línea vacía en el aviso de "hay una versión nueva".
  const fechaValida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(f);
  ok(CAMBIOS.every(e => fechaValida(e.fecha)), "todas las entradas llevan fecha AAAA-MM-DD");
  ok(CAMBIOS.every(e => Array.isArray(e.cambios) && e.cambios.length > 0 && e.cambios.every(c => c.trim().length > 0)),
    "y ninguna se ha quedado con la lista de cambios vacía o con una frase en blanco");

  // Orden: más reciente primero. Con solo una entrada esto es trivialmente cierto, pero
  // la prueba está para el día que haya dos y alguien las escriba en el orden que no es.
  const fechas = CAMBIOS.map(e => e.fecha);
  ok(JSON.stringify(fechas) === JSON.stringify([...fechas].sort().reverse()),
    "las entradas están ordenadas de más reciente a más antigua");
}

console.log("\n══ Las pantallas gordas llegan tarde, pero con red debajo ══");
{
  // React.lazy sin un <Suspense> encima NO da un aviso: lanza al pintar y tumba la app
  // entera (pantalla en blanco). El build no lo caza y las pruebas de nodo tampoco, así
  // que se comprueba en el fichero: cada componente perezoso, con su respaldo delante.
  const app = readFileSync("src/App.jsx", "utf8");
  const perezosos = [...app.matchAll(/const (\w+) = React\.lazy\(/g)].map(m => m[1]);
  ok(perezosos.length >= 4, `hay pantallas perezosas de verdad (${perezosos.join(", ")})`);

  const sinRespaldo = perezosos.filter(nombre => {
    // Cada sitio donde se pinta tiene que llevar un <React.Suspense> por encima, cerca:
    // el respaldo se pone justo antes, no en la raíz de la app (allí taparía TODA la
    // pantalla en vez del hueco de la que se está abriendo).
    const usos = [...app.matchAll(new RegExp(`<${nombre}[\\s/>]`, "g"))].map(m => m.index);
    return usos.some(i => !/<React\.Suspense/.test(app.slice(Math.max(0, i - 400), i)));
  });
  ok(sinRespaldo.length === 0,
    `ninguna pantalla perezosa se pinta sin Suspense (sin respaldo: ${sinRespaldo.join(", ") || "ninguna"})`);

  // El respaldo va con estilos EN LÍNEA a propósito: las clases de esas pantallas viajan
  // dentro del trozo que se está descargando, así que mientras carga no existen todavía.
  const respaldo = readFileSync("src/components/CargandoPanel.jsx", "utf8");
  ok(/position: "fixed"/.test(respaldo) && !/className=/.test(respaldo),
    "el respaldo se coloca con estilos en línea, no con clases que aún no han llegado");

  // Y Modo carga, que es la que se abre en el almacén con la cobertura justa, se pide
  // sola en el primer rato muerto en vez de esperar al dedo sobre el botón.
  ok(/alSobrarTiempo\(traerModoCarga/.test(app),
    "Modo carga se precarga en el rato muerto: en el almacén no se espera a la red");
}

console.log("\n══ La física del grafo de Cerebro (grafoFisica.js) ══");
{
  const nodos = [
    { id: "a", tipo: "finca", nombre: "Finca X", peso: 3 },
    { id: "b", tipo: "aviso", nombre: "Sin enchufe", peso: 1 },
    { id: "c", tipo: "tipo-evento", nombre: "Comunión", peso: 5 },
    { id: "d", tipo: "aviso", nombre: "3 de cocina", peso: 1 },
  ];
  const enlaces = [
    { de: "a", a: "b", por: "finca-aviso" },
    { de: "c", a: "d", por: "tipo-aviso" },
    // Uno que apunta a un nodo que no está en la lista: bordesDe tiene que
    // descartarlo, no reventar con un índice undefined.
    { de: "a", a: "fantasma", por: "roto" },
  ];

  const bordes = bordesDe(nodos, enlaces);
  ok(bordes.length === 2, `bordesDe descarta el enlace a un nodo que no existe (${bordes.length} de 3)`);
  ok(bordes.every(([i, j]) => nodos[i] && nodos[j]),
    "y los índices que deja apuntan de verdad a nodos de la lista");

  const dentroDeLaCaja = (sim) => sim.every(n =>
    Number.isFinite(n.x) && Number.isFinite(n.y) &&
    n.x >= 14 && n.x <= ANCHO - 14 && n.y >= 14 && n.y <= ALTO - 14);

  const inicial = estadoInicial(nodos);
  ok(dentroDeLaCaja(inicial), "estadoInicial reparte los nodos dentro del viewBox, sin NaN");

  // De golpe (lo que corre con prefers-reduced-motion): las 200 vueltas seguidas.
  const deGolpe = estadoInicial(nodos);
  for (let i = 0; i < ITERACIONES; i++) paso(deGolpe, bordes);
  ok(dentroDeLaCaja(deGolpe), "tras las 200 vueltas de golpe, nadie se sale del viewBox ni da NaN");

  // Repartido en fotogramas (lo que corre normalmente): mismos nodos, mismos bordes,
  // pero la relajación llamada 4 en 4 como hace la animación. Tiene que llegar EXACTO
  // al mismo sitio que de golpe — la animación reparte el trabajo en el tiempo, no
  // cambia la física. Si algún día divergen, es que se ha colado un salto de estado
  // entre fotogramas (justo el bug que este refactor tenía que evitar).
  const porFotogramas = estadoInicial(nodos);
  let hecho = 0;
  while (hecho < ITERACIONES) {
    for (let i = 0; i < 4 && hecho < ITERACIONES; i++, hecho++) paso(porFotogramas, bordes);
  }
  const iguales = deGolpe.every((n, i) =>
    Math.abs(n.x - porFotogramas[i].x) < 1e-9 && Math.abs(n.y - porFotogramas[i].y) < 1e-9);
  ok(iguales, "repartir las 200 vueltas en fotogramas de 4 da EXACTO el mismo resultado que de golpe");

  // Un nodo sin ningún enlace (el aviso "b" no conecta con nadie salvo por su propio
  // borde con "a") también tiene que acabar dentro de la caja: es el caso que el
  // término CENTRO existe para cubrir.
  const suelto = [{ id: "solo", tipo: "aviso", nombre: "Nadie me conecta", peso: 1 }];
  const simSuelto = estadoInicial(suelto);
  for (let i = 0; i < ITERACIONES; i++) paso(simSuelto, []);
  ok(dentroDeLaCaja(simSuelto), "un nodo sin ningún enlace también queda atraído al centro, no se escapa");
}

// Bug real, cazado por el dueño en producción: en Modo carga → Vuelta, apuntar "0" en
// lo que ha vuelto de Hielo (fundido/gastado entero, lo normal) sugería marcarlo como
// rotura ("faltan 70"). El hielo no se rompe, se consume — igual que toda bebida,
// comida, combustible o desechable.
console.log("\n══ Qué se gasta y qué de verdad puede romperse ══");
{
  ok(esConsumible("Bebidas frías", "Hielo") === true, "el hielo se consume, no se rompe");
  ok(esConsumible("Bebidas", "Vino tinto") === true, "una bebida entera también");
  ok(esConsumible("Bebidas frías", "Barril de cerveza (30L)") === true,
    "aunque el nombre lleve el tamaño metido dentro (categoría entera consumible)");
  ok(esConsumible("Alcoholes y licores", "Ginebra (Seagrams/Tanqueray)") === true,
    "los licores también: si no vuelven es porque se han servido");
  ok(esConsumible("Desechables y Bebidas", "Vasos de cartón (L/M/S)") === true,
    "los desechables de producción, por definición");

  // Herramientas de verdad que se cuelan dentro de una categoría consumible: esas SÍ
  // pueden romperse o perderse, no se beben ni se comen.
  ok(esConsumible("Bebidas frías", "Tirador de cerveza") === false,
    "el tirador de cerveza no se bebe: es la herramienta, no la bebida");
  ok(esConsumible("Desechables y Bebidas", "Calentador de agua") === false,
    "el calentador tampoco: es un aparato, no algo que se reparte y se gasta");

  // Sueltos consumibles dentro de categorías por lo demás reutilizables
  ok(esConsumible("Café", "Cápsulas café (estándar/descafeinado)") === true,
    "las cápsulas se gastan aunque la cafetera (misma categoría) no");
  ok(esConsumible("Café", "Leche entera (para el personal)") === true
    && esConsumible("Café", "Leche de avena (para el personal)") === true
    && esConsumible("Café", "Leche sin lactosa (para el personal)") === true,
    "las leches del personal también son consumibles: si se gastan no son roturas");
  ok(esConsumible("Café", "Cafetera Nespresso") === false,
    "la cafetera en sí sí es reutilizable: si falta, es una pérdida de verdad");
  ok(esConsumible("Paella y fuego", "Carbón") === true, "el carbón se quema");
  ok(esConsumible("Paella y fuego", "Paella grande") === false,
    "la paellera no se quema: si no vuelve, es una rotura o una pérdida");
  // El envase no es el contenido: el gas se gasta, pero la bombona (vacía) es la que se
  // espera que vuelva con el equipo — si falta la bombona entera, sigue siendo pérdida.
  ok(esConsumible("Electricidad y otros", "Garrafa gasolina (llena)") === false,
    "la garrafa vuelve vacía, no es ella la que se gasta, es lo de dentro");
  ok(esConsumible("Paella y fuego", "Bombonas llenas") === false,
    "mismo caso que la garrafa: la bombona vuelve, el gas de dentro no");
  ok(esConsumible("Cristalería", "Vasos de chupito de plástico (barra libre)") === true,
    "estos sí son de usar y tirar (van en bolsas de 80), a diferencia del resto de barware");
  ok(esConsumible("Servicio y limpieza", "Fairy") === true, "el jabón se gasta");
  ok(esConsumible("Servicio y limpieza", "Escoba") === false,
    "la escoba es una herramienta, no algo que se gasta con el uso de una noche");
  ok(esConsumible("Mantelería y textiles", "Servilletas grandes") === true,
    "servilletas de PAPEL: se tiran, no vuelven");
  ok(esConsumible("Mantelería y textiles", "Servilletas de tela") === false,
    "las de TELA sí vuelven y se lavan: no son lo mismo que las de papel");
  ok(esConsumible("Electricidad y camión", "Bridas") === true, "las bridas se cortan al usarlas");
  ok(esConsumible("Electricidad y camión", "Walkies") === false,
    "los walkies son equipo, no algo que se gaste con un uso");

  // Lo que no es ni una cosa ni la otra (vajilla, cristalería, mobiliario): por
  // defecto NO es consumible, que es lo seguro — si algo no vuelve, se sigue pudiendo
  // apuntar como rotura, que es justo el comportamiento de siempre para estas.
  ok(esConsumible("Cristalería", "Copas de vino") === false, "la cristalería, de toda la vida, se rompe");
  ok(esConsumible("Vajilla", "Platos trinchero (Blanco liso)") === false, "la vajilla también");
  ok(esConsumible("Mobiliario, sala y decoración", "Mesa alta") === false, "y el mobiliario");
}

console.log("\n══ Mesas calientes y taxis de hielo, como funciones sueltas ══");
{
  // Extraídas de dentro de sus builders para que las tres checklists (boda, cumpleaños,
  // producción) usen la misma cuenta en vez de repetirla — y aquí se prueban sin montar
  // ningún builder.
  ok(calcMesasCalientes(40) === 1 && calcMesasCalientes(41) === 2,
    `1 mesa caliente por cada ~40 pax: 40 → 1, 41 → 2 (${calcMesasCalientes(40)}, ${calcMesasCalientes(41)})`);
  ok(calcMesasCalientes(0) === 1, "sin pax puesto, el mínimo es 1, no 0");

  // Mesas altas: 1 cada 10 personas, con tope en 15 (las que hay en almacén).
  ok(calcMesasAltas(80) === 8 && calcMesasAltas(100) === 10,
    `1 mesa alta cada 10 pax: 80 → ${calcMesasAltas(80)}, 100 → ${calcMesasAltas(100)}`);
  ok(calcMesasAltas(150) === 15 && calcMesasAltas(200) === 15,
    `tope en 15 mesas altas en almacén: 150 → ${calcMesasAltas(150)}, 200 → ${calcMesasAltas(200)}`);
  ok(calcMesasAltas(10) === 2, "suelo de 2 mesas altas en eventos muy pequeños");

  ok(taxisDeHielo(24) === 1 && taxisDeHielo(25) === 2,
    `24kg entran en 1 taxi, 25kg ya piden 2 (${taxisDeHielo(24)}, ${taxisDeHielo(25)})`);
  ok(taxisDeHielo(0) === 1, "sin kg, el mínimo sigue siendo 1 taxi, no 0");
}

console.log("\n══ Auditoría de cálculos: 6 bugs reales cazados sin llegar a un evento ══");
{
  // El dueño pidió una revisión a fondo de los cálculos automáticos sin tocar nada
  // hasta confirmar cada hallazgo. Estos seis venían de fórmulas que no hacían lo que
  // su propio comentario decía, o que no seguían el mismo patrón que su fórmula
  // hermana en el fichero de al lado.
  const cantidadItem = (cats, label) => {
    for (const c of cats) {
      const it = c.items.filter(Boolean).find(x => x[0] === label);
      if (it) return it[1];
    }
    return null;
  };
  // Como cantidadItem pero para las líneas envueltas en conSufijo() ({u, sufijo}),
  // como los packs de vasos: devuelve el número puro, no el objeto.
  const unidadesItem = (cats, label) => {
    const v = cantidadItem(cats, label);
    return v && typeof v === "object" ? v.u : parseInt(v, 10);
  };

  // 1) Montaje es tiempo de TODO el equipo (camareros y cocina incluidos), no solo de
  // logística — lo dice el propio comentario de tiempos-carga.js. Pasaba por la misma
  // reparte() que carga/descarga, así que con poca gente de logística se disparaba.
  const conUnaPersona = estimarTiemposCarga({ totalItems: 140, pax: 100, numLogistica: 1, horasJornada: 0 });
  const conTresPersonas = estimarTiemposCarga({ totalItems: 140, pax: 100, numLogistica: 3, horasJornada: 0 });
  ok(conUnaPersona.montajeMin === conTresPersonas.montajeMin,
    `el montaje no cambia con el nº de logística, es tiempo de todo el equipo (1 persona: ${conUnaPersona.montajeMin}min, 3 personas: ${conTresPersonas.montajeMin}min)`);
  ok(conUnaPersona.cargaMin > conTresPersonas.cargaMin,
    "la carga SÍ se reparte entre la gente de logística, eso no cambia");

  // 2) Un corporativo con tarta cargaba pala y cuchillo pero nunca la mesa: la
  // pregunta del formulario incluye "corporativo" desde siempre, el generador no.
  const corpConTarta = buildChecklist("corporativo", 80, 2, 4, 0, { llevaTarta: true });
  ok(cantidadItem(corpConTarta, "Pala de tarta") === "1" && cantidadItem(corpConTarta, "Cuchillo de tarta") === "1",
    "un corporativo con tarta ya cargaba pala y cuchillo");
  ok(cantidadItem(corpConTarta, "Mesa redonda (tarta corporativo)") === "1",
    "y ahora también carga la mesa donde ponerla, como boda/comunión/cumpleaños");

  // 3) Cumpleaños: "Descansadores de paella" salía fijo en 2 sin mirar cuántas
  // paelleras había de verdad — con muchas paelleras a la vez, faltaban soportes.
  const nPaellasGrande = calcPaella(210, "Auto", 0, "cumpleanos").n;
  ok(nPaellasGrande > 2, `hace falta un cumpleaños con más de 2 paelleras para que el bug se note (aquí: ${nPaellasGrande})`);
  const cumpleConPaella = buildChecklist("cumpleanos", 210, 0, 0, 0, { llevaPaella: true });
  ok(cantidadItem(cumpleConPaella, "Descansadores de paella") === String(nPaellasGrande),
    `los descansadores escalan con el nº de paelleras, como en boda (${cantidadItem(cumpleConPaella, "Descansadores de paella")} para ${nPaellasGrande} paelleras)`);

  // 4) Producción: "Trípode" salía fijo en 1 (+ frituras), cuando debía escalar con
  // el nº de paelleras igual que "Paravientos", calculado justo al lado con la misma
  // cuenta y que sí estaba bien.
  const prodConPaella = buildChecklist("produccion", 100, 0, 0, 0, { llevaPaella: true });
  const nPaellasProd = calcPaella(100, "Auto", 0, "produccion").n;
  ok(nPaellasProd > 1, `hace falta un rodaje con más de 1 paellera para que el bug se note (aquí: ${nPaellasProd})`);
  ok(cantidadItem(prodConPaella, "Trípode") === String(nPaellasProd)
    && cantidadItem(prodConPaella, "Paravientos") === String(nPaellasProd),
    `el trípode escala con el nº de paelleras, igual que ya hacían los paravientos (${cantidadItem(prodConPaella, "Trípode")} para ${nPaellasProd} paelleras)`);

  // 5) personasPorPlatoEntrante sin valor por defecto en el generador puro: llamado
  // sin pasar por el useState de App.jsx (p.ej. al recalibrar un evento guardado sin
  // ese campo) daba "cada undefined pax" en vez de caer al mismo 4 de la UI.
  const sinCampoAlDia = buildChecklist("boda", 100, 2, 4, 0, { entranteCompartido: true, llevaEntrante: true });
  const sufijoEntrante = cantidadItem(sinCampoAlDia, "Platos extra entrante");
  ok(sufijoEntrante && sufijoEntrante.sufijo && !/undefined/.test(sufijoEntrante.sufijo),
    `sin personasPorPlatoEntrante, cae al 4 por defecto en vez de "undefined pax": ${JSON.stringify(sufijoEntrante)}`);

  // 6) Producción de varios días: los vasos desechables del personal se calculaban
  // UNA vez para todo el rodaje, mientras que el agua de la misma gente ya se
  // multiplicaba por jornada — un rodaje de 3 días se quedaba con los vasos de uno.
  const unDia = buildChecklist("produccion", 40, 0, 0, 0, { diasProduccion: ["40"] });
  const tresDias = buildChecklist("produccion", 40, 0, 0, 0, { diasProduccion: ["40", "40", "40"] });
  const vasosUnDia = unidadesItem(unDia, "Vasos de plástico (personal)");
  const vasosTresDias = unidadesItem(tresDias, "Vasos de plástico (personal)");
  ok(vasosTresDias === vasosUnDia * 3,
    `los vasos de plástico del personal se multiplican por los días de rodaje, como el agua (1 día: ${vasosUnDia}, 3 días: ${vasosTresDias})`);
  const cafeUnDia = unidadesItem(unDia, "Vasos de cartón café mini (personal)");
  const cafeTresDias = unidadesItem(tresDias, "Vasos de cartón café mini (personal)");
  ok(cafeTresDias === cafeUnDia * 3, "y lo mismo con los vasos de café del personal");

  // 7) "Agua con gas" y "Cerveza 0,0": su propio comentario decía "se piden en cajas
  // de 24 (1 caja mínimo real)", pero el número que salía eran botellas sueltas sin
  // redondear a caja ni tener suelo. La cerveza 0,0 además ignoraba las horas de
  // barra, a diferencia de la cerveza con alcohol de al lado.
  const b = calcBebidas(20, 2, true, false);
  ok(b.aguaConGas % 24 === 0 && b.aguaConGas >= 24,
    `agua con gas sale en cajas de 24 completas, con un mínimo de una caja (evento pequeño: ${b.aguaConGas})`);
  ok(b.cerveza00 % 24 === 0 && b.cerveza00 >= 24,
    `cerveza 0,0 también, mismo criterio (${b.cerveza00})`);
  const cerveza00ConBarra = calcBebidas(100, 4, true, false).cerveza00;
  const cerveza00MediaHora = calcBebidas(100, 0.5, true, false).cerveza00;
  ok(cerveza00ConBarra > cerveza00MediaHora,
    `la cerveza 0,0 ya responde a las horas de barra libre, como la cerveza normal (4h: ${cerveza00ConBarra}, media hora: ${cerveza00MediaHora})`);
}

// ─── El envase de debajo del número concuerda con él ────────────────────────
// "1 botellas" o "3 caja" obligan a leer dos veces; el dueño pidió que cambie según
// la cantidad. Solo toca la primera palabra si es un envase: el resto se respeta.
console.log("\n── Envase según la cantidad ──");
{
  ok(envaseSegunCantidad("botellas", "1") === "botella", '1 → "botella"');
  ok(envaseSegunCantidad("botella", "12") === "botellas", '12 → "botellas"');
  ok(envaseSegunCantidad("caja(s)", "3") === "cajas" && envaseSegunCantidad("caja(s)", "1") === "caja",
    'el "(s)" de las plantillas se resuelve: "caja" / "cajas"');
  ok(envaseSegunCantidad("packs (6 uds)", "1") === "pack (6 uds)", "lo de detrás se respeta");
  ok(envaseSegunCantidad("packs (6 uds)", "1,0") === "pack (6 uds)", "con coma decimal también");
  ok(envaseSegunCantidad("kg · 3 taxis", "1") === "kg · 3 taxis", "kg no es un envase: no se toca");
  ok(envaseSegunCantidad("cajas", "—") === "cajas", 'sin número ("—") se queda como estaba');
  ok(envaseSegunCantidad("bolsas", "0") === "bolsas", "0 va en plural: 0 bolsas");
  ok(envaseSegunCantidad("uds", "1") === "ud" && envaseSegunCantidad("uds", "23") === "uds",
    'las unidades sueltas también: "1 ud", "23 uds"');
  ok(envaseSegunCantidad("personas", "1") === "persona" && envaseSegunCantidad("sacos", "1") === "saco",
    '"1 persona", "1 saco"');
}

// ─── Todos con su unidad ────────────────────────────────────────────────────
// De unos 400 items, 300 salían con el número solo ("23" debajo de las mesas, "8" en
// el Ballantines). El dueño: "hay cosas que no tienen unidades o cajas, ponle a todos".
console.log("\n── La unidad de los que no traían ninguna ──");
{
  ok(unidadPorDefecto("Ballantines", "Alcoholes y licores") === "botellas", "los licores, en botellas");
  ok(unidadPorDefecto("Camareros", "Personal") === "personas", "el personal, en personas");
  ok(unidadPorDefecto("Carbón", "Paella y fuego") === "sacos" && unidadPorDefecto("Leña", "Paella y fuego") === "sacos",
    "el carbón y la leña, en sacos");
  ok(unidadPorDefecto("Redbull", "Bebidas frías") === "latas", "el Red Bull, en latas");
  ok(unidadPorDefecto("Vermut rojo", "Bebidas frías") === "botellas", "el vermut, en botellas");
  ok(unidadPorDefecto("Mesas de 1,8m", "Mobiliario") === "uds" && unidadPorDefecto("Tenedores grandes", "Vajilla") === "uds",
    'lo demás, en unidades sueltas: "uds"');
  // El agua con gas y la cerveza 0,0 ya se calculaban en cajas de 24 y no lo decían
  ok(cajaSizeDe("Agua con gas") === 24 && cajaSizeDe("Cerveza 0,0") === 24,
    "agua con gas y cerveza 0,0 cuentan sus cajas de 24 solas, como los refrescos");
  ok(cajaSizeDe("Cerveza sin gluten") === null, "y la sin gluten no, que no va en cajas de 24");
  // Una unidad puesta a mano manda sobre las cajas automáticas, en Word y Modo carga
  ok(fmtCantidadCompleta("Nestea", "5", "latas", true) === "5 latas",
    "con unidad a mano sale la de la persona, no las cajas");
  ok(fmtCantidadCompleta("Nestea", "5", undefined) === "5 (1 caja de 24)",
    "y sin ella, las cajas automáticas de siempre");
}

// ─── Manteles, rollo de papel, tronas, platos de buffet y corners ──────────────
// "Que cuente los manteles teniendo en cuenta las mesas de 1,8, las de buffet y las de
// las barras, y que no falte el rollo de mantel de papel, que es para las mesas de
// cocina" (el dueño). Lo que ya se contaba (todas las mesas de 1,8, las altas y las de
// repuesto) se queda igual: se suman las de buffet y las barras.
console.log("\n── Manteles, rollo, tronas, platos de buffet y corners ──");
{
  const linea = (evt, opts, re, pax = 100, ninos = 10) => buildChecklist(evt, pax, 2, 4, ninos, { llevaPlatos: true, ...opts })
    .flatMap(c => c.items.map(i => [c.nombre, ...i])).find(x => re.test(x[1]));
  const num = (x) => (x ? Number(typeof x[2] === "object" ? x[2]?.u : x[2]) : null);
  const manteles = (evt, opts) => num(linea(evt, opts, /^Manteles/));
  ok(manteles("boda", { numMesasBuffet: 2, numBarras: 2 }) === manteles("boda", { numBarras: 2 }) + 2,
    "cada mesa de buffet suma su mantel");
  // De 1 a 3 barras con 100 pax: 2 barras más × 4 mesas de 1,8m por barra (= 8 manteles de barra)
  ok(manteles("boda", { numBarras: 3 }) === manteles("boda", { numBarras: 1 }) + 8,
    "cada barra suma sus 4 manteles de mesa de 1,8m");
  ok(manteles("cumpleanos", { numMesasBuffet: 1 }) === manteles("cumpleanos", {}) + 1,
    "en un cumpleaños, igual con los buffets");
  ok(["boda", "cumpleanos", "produccion"].every(evt => num(linea(evt, { diasProduccion: ["20"] }, /^Rollo de mantel de papel/)) === 1),
    "el rollo de mantel de papel, en las tres checklists");

  // "Si se deja en blanco no debería poner ninguna; solo tenemos 3 en inventario" (el dueño)
  const tronas = (opts) => linea("boda", opts, /^Tronas/)[2];
  ok(tronas({}) === null && tronas({ numTronas: 0 }) === null && tronas({ numTronas: 2 }).u === 2,
    "las tronas: solo las que se digan; sin decir, ninguna (aunque haya niños)");
  ok(tronas({ numTronas: 2 }).sufijo(2) === "de 3 en almacén" && tronas({ numTronas: 5 }).sufijo(5) === "de 3 en almacén · faltan 2"
    && tronas({ numTronas: 4 }).sufijo(4) === "de 3 en almacén · falta 1",
    "y con más de las 3 del almacén, la línea dice cuántas faltan");
  ok(linea("cumpleanos", {}, /^Tronas/)[2] === null && linea("cumpleanos", { numTronas: 1 }, /^Tronas/)[2].u === 1,
    "en un cumpleaños, igual");

  const postre = (opts) => num(linea("boda", opts, /^Platos postre/, 100, 0));
  ok(postre({ platosBuffet: 1 }) === postre({}) + 100 && postre({ platosBuffet: 2 }) === postre({}) + 200,
    "los platos de los buffets se suman a los de postre, por persona");
  // Comiendo de pie en bandeja la línea de postre no sale: los de buffet no se pierden
  ok(linea("boda", { platosBuffet: 1, soloBandeja: true }, /^Platos postre/, 100, 0)[2] === null
    && num(linea("boda", { platosBuffet: 1, soloBandeja: true }, /^Platos pequeños \(buffets\)/, 100, 0)) === 100
    && num(linea("cumpleanos", { platosBuffet: 2, llevaPlatosPostre: false }, /^Platos pequeños \(buffets\)/, 100, 0)) === 200
    && linea("boda", { platosBuffet: 1 }, /^Platos pequeños \(buffets\)/, 100, 0)[2] === null,
    "y si no van platos de postre (o todo es en bandeja), los de buffet salen en su propia línea");

  const mesas18 = (evt, opts) => num(linea(evt, opts, /^Mesas de 1,8m$/));
  ok(mesas18("boda", { numBarras: 3 }) === mesas18("boda", { numBarras: 1 }) + 8,
    "a partir de 100 pax, cada barra lleva 4 mesas de 1,8m (de 1 a 3 barras sube en 8)");
  // Con 100 adultos (0 niños) y 1 barra: 17 comensales + 8 cocina + 2 gueridón + 4 barra = 31 mesas de 1,8m
  ok(num(linea("boda", {}, /^Mesas de 1,8m$/, 100, 0)) === 31,
    "en boda de 100 pax: 17 de comensales + 8 cocina + 2 gueridón + 4 de barra = 31 mesas de 1,8m");
  ok(mesas18("boda", { llevaCornerVermut: true }) === mesas18("boda", {}) + 1
    && mesas18("boda", { llevaCornerAperol: true }) === mesas18("boda", {}) + 1
    && mesas18("boda", { llevaCornerVermut: true, llevaCornerAperol: true }) === mesas18("boda", {}) + 2,
    "cada corner (Vermut y Aperol) suma 1 mesa de 1,8m");
  ok(manteles("boda", { llevaCornerVermut: true, llevaCornerAperol: true }) === manteles("boda", {}) + 2,
    "y cada corner suma también su mantel");
  ok(num(linea("boda", { llevaCornerVermut: true }, /^Vermut rojo/)) === 2 * num(linea("boda", {}, /^Vermut rojo/))
    && num(linea("boda", { llevaCornerVermut: true }, /^Vermut blanco/)) === 2 * num(linea("boda", {}, /^Vermut blanco/)),
    "el corner de vermut suma su propio vermut al del aperitivo");
  ok(linea("cumpleanos", {}, /^Vermut rojo/)[2] === null && num(linea("cumpleanos", { llevaCornerVermut: true }, /^Vermut rojo/)) > 0,
    "en un cumpleaños el vermut solo sale con el corner");

  const cava = (opts) => num(linea("boda", opts, /^Cava$/));
  ok(cava({ llevaCornerAperol: true }) === cava({}) + 12 && num(linea("boda", { llevaCornerAperol: true }, /^Aperol/)) === 6
    && num(linea("boda", { llevaCornerAperol: true }, /^Agua con gas 0,75L/)) === 4,
    "el corner de Aperol: un spritz por adulto (100 → 12 de cava, 6 de Aperol, 4 de agua con gas de 0,75)");
  ok(linea("boda", {}, /^Aperol/)[2] === null && linea("boda", { llevaCornerAperol: true, llevaBebida: false }, /^Aperol/)[2] === null,
    "sin corner no sale, y si la bebida la trae el cliente tampoco");
}

// ─── La barbacoa: cuántas de cada, con su carbón y su leña ─────────────────────
// "Debería preguntar si lleva barbacoa, y si lleva agregar carbón y leña, y que puedas
// decir cuántas grandes o pequeñas" y "grandes de ladrillo tenemos 2, redondas pequeñas
// metálicas 3 y 1 rectangular metálica" (el dueño).
console.log("\n── La barbacoa, por tipo ──");
{
  const fuego = (opts) => buildChecklist("boda", 100, 2, 4, 0, opts).find(c => c.nombre === "Paella y fuego").items
    .filter(i => i[1] !== null).map(i => [i[0], typeof i[1] === "object" ? i[1] : i[1]]);
  const de = (lineas, re) => lineas.find(([l]) => re.test(l));
  const antes = fuego({ tipoBBQ: "grande" });
  ok(de(antes, /^Barbacoa grande$/)[1] === "2" && de(antes, /^Reja BBQ grande/)[1] === "1"
    && de(antes, /^Carbón/)[1] === "4" && de(antes, /^Leña/)[1] === "1",
    "sin decir cuántas, lo de siempre: \"Barbacoa grande\" por pax, con su reja, carbón y leña");
  ok(!fuego({ tipoBBQ: "no lleva" }).some(([l]) => /Barbacoa|Carbón|Leña/.test(l)), "y sin barbacoa, nada de eso");
  const con = fuego({ tipoBBQ: "grande", barbacoasLadrillo: 4, barbacoasRedondas: 1 });
  ok(de(con, /^Barbacoa grande de ladrillo/)[1].u === 4 && de(con, /^Barbacoa pequeña redonda/)[1].u === 1
    && !de(con, /^Barbacoa pequeña rectangular/) && !de(con, /^Barbacoa grande$/),
    "diciendo cuántas, una línea por cada tipo que va");
  ok(de(con, /^Barbacoa grande de ladrillo/)[1].sufijo(4) === "de 2 en almacén · faltan 2"
    && de(con, /^Barbacoa pequeña redonda/)[1].sufijo(1) === "de 3 en almacén",
    "y con más de las que hay en el almacén, lo dice");
  ok(de(con, /^Reja BBQ grande/)[1] === "4" && de(con, /^Carbón/)[1] === "5" && de(con, /^Leña/)[1] === "5",
    "una reja por barbacoa grande, y carbón y leña para todas (al menos un saco cada una)");
  const pequenas = fuego({ tipoBBQ: "pequeña", barbacoasRedondas: 2, barbacoasRectangular: 1 });
  ok(!de(pequenas, /^Reja BBQ grande/) && de(pequenas, /^Barbacoa pequeña rectangular/)[1].sufijo(1) === "de 1 en almacén",
    "solo pequeñas: sin la reja de las grandes");
}

console.log("\n──────────────────────────────────────────────────────────");
console.log(`  ${pasan} comprobaciones pasadas, ${fallos.length} fallidas`);
if (fallos.length) { console.log("\n  Fallos:"); fallos.forEach(f => console.log(`   · ${f}`)); process.exit(1); }
console.log("  Todo correcto.");
