// Prueba de la sincronización con la nube contra un Firestore en memoria que aplica
// LAS MISMAS reglas de seguridad que firestore.rules. Reproduce el arranque de la app
// (fusionar lo local con lo remoto y subir lo que falte) en escenarios de dos
// dispositivos, que es donde estaban los fallos que no se veían de otra forma.
//
//   node src/__tests__/sincronizacion.test.mjs
import { almacen, setSesion, limpiarPrevios, fakeDb, fakeFs, reglasPermiten, COLECCIONES_CUBIERTAS } from './firestore-simulado.mjs';
import { readFileSync } from 'node:fs';
import { ponConexionDePruebas } from '../firestore.js';
// El nube.js DE VERDAD, el que se publica. Antes esto importaba una copia a mano de 288
// líneas con la conexión cambiada, así que estas pruebas —que son la red que ha impedido
// dos veces esta semana subir algo roto— no cubrían el código que se envía, sino una
// copia suya que ya se había separado dos veces.
//
// Los imports se evalúan antes que esta línea, pero da igual: nube.js no pide la
// conexión al cargarse, solo dentro de sus funciones. Para cuando corre la primera
// prueba, la de mentira ya está puesta.
import * as N from '../nube.js';
ponConexionDePruebas({ db: fakeDb, fs: fakeFs });
const ok=(c,m)=>{console.log(`  ${c?'✅':'❌'} ${m}`); if(!c) process.exitCode=1;};

// Réplica EXACTA del arranque de App.jsx (sincronizar + suscripción)
function crearDispositivo(nombre, local, sincronizados = []) {
  const d = { nombre, local: { ...local }, sinc: [...sincronizados], primeraHecha: false, ultimaEscritura: 0, unsub: null, errores: [] };
  d.arrancar = async () => {
    const aplicar = ({ mapa, actualizado }) => {
      if (!d.primeraHecha) return;
      if (actualizado <= d.ultimaEscritura) return;
      d.ultimaEscritura = actualizado; d.local = mapa; d.sinc = Object.keys(mapa);
    };
    try {
      const archivo = await N.cargarArchivoNube();
      const local = d.local || {};
      const enArchivo = archivo && !archivo.vacio ? archivo.mapa : {};
      let remoto = enArchivo;
      if (!archivo || archivo.vacio) { const viejo = await N.cargarIndiceEventosNube(); remoto = (viejo && viejo.mapa) || {}; }
      const fus = { ...remoto };
      Object.keys(local).forEach(n => {
        if (remoto[n] !== undefined) return;
        if (d.sinc.includes(n)) return;
        fus[n] = local[n];
      });
      d.local = fus;
      d.ultimaEscritura = Date.now();
      await N.sincronizarArchivoNube(enArchivo, fus);
      d.sinc = Object.keys(fus);
    } catch (e) { d.errores.push(e.message); }
    finally { d.primeraHecha = true; }
    d.unsub = N.suscribirArchivoNube(({ cambios, actualizado }) => {
      if (!d.primeraHecha || !cambios || !cambios.length) return;
      const base = { ...d.local };
      let algo = false;
      cambios.forEach(c => {
        if (c.tipo === 'borrado') { if (base[c.nombre] !== undefined) { delete base[c.nombre]; algo = true; } return; }
        if (JSON.stringify(base[c.nombre]) === JSON.stringify(c.estado)) return;
        base[c.nombre] = c.estado; algo = true;
      });
      if (!algo) return;
      if (actualizado > d.ultimaEscritura) d.ultimaEscritura = actualizado;
      d.local = base; d.sinc = Object.keys(base);
    });
  };
  return d;
}
const ev = (n) => ({ evento:'boda', pax:n });

console.log('══ ESCENARIO REAL: móvil con todo, PC con lo viejo ══');
almacen.clear(); limpiarPrevios();
// El índice antiguo tiene lo que había ANTES de que las escrituras se bloquearan
almacen.set('indice/eventosGuardados', { mapa: JSON.stringify({'Produccion Carlos':ev(20),'Boda Fulanita y Mengano':ev(100),'Cena Pluto':ev(50)}), actualizado: 1000 });
const movil = crearDispositivo('móvil', {'Produccion Carlos':ev(20),'Boda Fulanita y Mengano':ev(100),'Cena Pluto':ev(50),'Produ kitten':ev(20),'Produccion Movistar':ev(30),'Boda nueva':ev(120)});
const pc = crearDispositivo('PC', {});

await pc.arrancar();
console.log(`  PC al abrir primero: ${Object.keys(pc.local).length} eventos → ${JSON.stringify(Object.keys(pc.local))}`);
ok(Object.keys(pc.local).length===3, 'el PC ve los 3 que había en el índice antiguo (no puede ver lo que nunca subió)');
ok(pc.errores.length===0, `sin errores de permisos: ${JSON.stringify(pc.errores)}`);

await movil.arrancar();
console.log(`  móvil al abrir: ${Object.keys(movil.local).length} eventos`);
ok(Object.keys(movil.local).length===6, 'el móvil conserva los suyos y suma los del índice');
ok(movil.errores.length===0, `sin errores de permisos: ${JSON.stringify(movil.errores)}`);
const subidos = [...almacen.keys()].filter(k=>k.startsWith('indice/evt_')).length;
ok(subidos===6, `y sube los 6 a la nube (${subidos} documentos evt_)`);

// El PC vuelve a abrir
const pc2 = crearDispositivo('PC otra vez', pc.local, pc.sinc);
await pc2.arrancar();
console.log(`  PC al volver a abrir: ${Object.keys(pc2.local).length} eventos → ${JSON.stringify(Object.keys(pc2.local))}`);
ok(Object.keys(pc2.local).length===6, 'AHORA el PC ve los 6');

console.log('\n══ El PC abre PRIMERO y el móvil después (orden inverso) ══');
almacen.clear(); limpiarPrevios();
almacen.set('indice/eventosGuardados', { mapa: JSON.stringify({'Cena Pluto':ev(50)}), actualizado: 1000 });
const pcA = crearDispositivo('PC', {'Solo del PC':ev(10)});
await pcA.arrancar();
const movB = crearDispositivo('móvil', {'Solo del móvil':ev(20),'Cena Pluto':ev(50)});
await movB.arrancar();
const pcC = crearDispositivo('PC', pcA.local, pcA.sinc); await pcC.arrancar();
ok(Object.keys(pcC.local).length===3, `nadie pierde nada en ningún orden: ${JSON.stringify(Object.keys(pcC.local))}`);

console.log('\n══ Sin sesión iniciada (las reglas deniegan) ══');
almacen.clear(); limpiarPrevios();
setSesion(false);
const sinSesion = crearDispositivo('sin sesión', {'Mío':ev(10)});
await sinSesion.arrancar();
ok(Object.keys(sinSesion.local).length===1, 'lo local NO se pierde aunque la nube deniegue');
ok(sinSesion.errores.length>0, `y el error se detecta para poder avisar: ${JSON.stringify(sinSesion.errores)}`);
setSesion(true);

// ── El evento compartido: dos personas guardando casi a la vez ───────────────
// El bug real: dos móviles con la checklist del mismo evento abierta. Antes,
// guardarEventoNube sobrescribía el documento ENTERO con el estado local de quien
// guardara último, así que el segundo guardado borraba lo que el primero acababa
// de escribir aunque tocaran campos distintos. La solución: una transacción que
// solo escribe encima los campos que de verdad cambiaron respecto a la base común
// (`baseline`), campo a campo — no el documento entero.
console.log('\n══ El evento compartido: dos personas guardando casi a la vez ══');
{
  almacen.clear(); limpiarPrevios(); setSesion(true);
  const id = 'evt_compartido';
  const base = { pax: 100, checkeados: ['mesas'], notasEvento: 'Sin gluten mesa 4' };

  const primero = await N.guardarEventoNube(id, base);
  ok(primero && primero.actualizado > 0, 'el primer guardado (sin baseline) crea el documento');

  // Dispositivo A marca un ítem nuevo, dispositivo B cambia el pax — ambos partiendo
  // de la MISMA base (`primero.fusion`), sin saber del otro.
  const baseline = primero.fusion;
  const localA = { ...baseline, checkeados: ['mesas', 'sillas'] };
  const localB = { ...baseline, pax: 120 };

  const rA = await N.guardarEventoNube(id, localA, baseline);
  ok(JSON.stringify(rA.fusion.checkeados) === JSON.stringify(['mesas', 'sillas']) && rA.fusion.pax === 100,
    'A guarda su check nuevo sin tocar el pax, que sigue en 100');

  const rB = await N.guardarEventoNube(id, localB, baseline);
  ok(rB.fusion.pax === 120 && JSON.stringify(rB.fusion.checkeados) === JSON.stringify(['mesas', 'sillas']),
    'B guarda su pax nuevo Y CONSERVA el check de A, que B ni sabía que existía');

  const final = JSON.parse(almacen.get(`eventos/${id}`).estado);
  ok(final.pax === 120 && JSON.stringify(final.checkeados) === JSON.stringify(['mesas', 'sillas']),
    `en el documento final no se ha perdido nada de ninguno de los dos: ${JSON.stringify(final)}`);

  // Sin baseline (p. ej. el primer guardado de una sesión que no llegó a cargar
  // nada antes): se compara contra lo que ya hay en el servidor, no se pierde.
  const sinBaseline = await N.guardarEventoNube(id, { ...final, notasEvento: 'Sin gluten mesa 4 y mesa 7' });
  ok(sinBaseline.fusion.pax === 120 && sinBaseline.fusion.notasEvento === 'Sin gluten mesa 4 y mesa 7',
    'sin baseline explícito, se compara contra el servidor y tampoco se pierde nada');

  // Conflicto de verdad: los DOS tocan el mismo campo desde la misma base. Aquí sí
  // gana el último en escribir, pero SOLO en ese campo — el resto sigue a salvo.
  const baseline2 = sinBaseline.fusion;
  await N.guardarEventoNube(id, { ...baseline2, pax: 150 }, baseline2);
  const rConflicto = await N.guardarEventoNube(id, { ...baseline2, pax: 200 }, baseline2);
  ok(rConflicto.fusion.pax === 200 && JSON.stringify(rConflicto.fusion.checkeados) === JSON.stringify(['mesas', 'sillas']),
    'mismo campo, misma base: gana el último en escribir, pero solo ahí — lo demás no se toca');
}

// ── El MISMO aparato guardando dos veces seguidas con la red lenta ─────────────
// (PLAN_MEJORAS E2.3) Los dos guardados salían a la vez desde el mismo baseline: si el
// segundo (el nuevo) confirmaba antes, el primero llegaba después y dejaba en la nube
// el valor viejo. En fila (enFila), cada uno sale cuando ha acabado el anterior y con
// el baseline que este dejó.
console.log('\n══ El mismo aparato, dos guardados seguidos con la red lenta ══');
{
  almacen.clear(); limpiarPrevios(); setSesion(true);
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const id = 'evt_red_lenta';
  const inicio = (await N.guardarEventoNube(id, { horasCoctel: 4, pax: 100 })).fusion;

  // Sin fila: los dos con la misma base, y el primero tarda más en llegar
  const lento = espera(40).then(() => N.guardarEventoNube(id, { ...inicio, horasCoctel: 5 }, inicio));
  await N.guardarEventoNube(id, { ...inicio, horasCoctel: 6 }, inicio);
  await lento;
  const sinFila = JSON.parse(almacen.get(`eventos/${id}`).estado).horasCoctel;
  ok(sinFila === 5, `sin fila, el guardado viejo que llega tarde deja el valor viejo (${sinFila}, no 6): el fallo`);

  // En fila: el baseline se lee al salir, del guardado anterior
  await N.guardarEventoNube(id, { horasCoctel: 4, pax: 100 });
  let ultimo = { horasCoctel: 4, pax: 100 };
  const fila = N.enFila();
  const guardar = (local, retraso) => fila(async () => {
    await espera(retraso);
    const r = await N.guardarEventoNube(id, local, ultimo);
    ultimo = r.fusion;
    return r;
  });
  await Promise.all([guardar({ horasCoctel: 5, pax: 100 }, 40), guardar({ horasCoctel: 6, pax: 100 }, 0)]);
  const enFila = JSON.parse(almacen.get(`eventos/${id}`).estado).horasCoctel;
  ok(enFila === 6, `en fila, el último cambio es el que queda (${enFila})`);

  // Y un guardado que falla no atasca la fila
  const orden = [];
  const f2 = N.enFila();
  const fallido = f2(async () => { orden.push('a'); throw new Error('sin red'); }).catch(() => orden.push('a falló'));
  await f2(async () => { orden.push('b'); });
  await fallido;
  ok(JSON.stringify(orden) === JSON.stringify(['a', 'a falló', 'b']) || JSON.stringify(orden) === JSON.stringify(['a', 'b', 'a falló']),
    `si uno falla, el siguiente sale igual (${orden.join(' → ')})`);
}

// ── Modo carga: dos personas marcando casillas DISTINTAS del mismo camión ────────
// El bug real (reportado por el dueño): con varios marcando en Modo carga a la vez,
// a unos se les desmarcaba lo que acababan de marcar otros. `checkeados` (y
// preparados/vueltos/roturas/marcasRevisar/notasCheck) es UN SOLO campo con las
// marcas de TODOS los items ({ "categoría::item": true }), así que el merge
// campo-a-campo de arriba no bastaba: las dos personas tocan ese mismo campo, y
// aunque en items distintos, se trataba como "lo ha cambiado este aparato" y subía
// su copia entera del mapa — todavía sin la marca de la otra persona.
console.log('\n══ Modo carga: varios marcando items DISTINTOS del mismo camión ══');
{
  almacen.clear(); limpiarPrevios(); setSesion(true);
  const id = 'evt_carga';
  const base = { pax: 100, checkeados: { 'Bebida::Copas de vino': true }, preparados: {}, vueltos: {}, roturas: {} };

  const primero = await N.guardarEventoNube(id, base);
  const baseline = primero.fusion;

  // A marca "Vasos" y B marca "Jarras", casi a la vez, los dos partiendo de la MISMA
  // base — ninguno sabe todavía lo que ha marcado el otro.
  const localA = { ...baseline, checkeados: { ...baseline.checkeados, 'Cocina::Vasos': true } };
  const localB = { ...baseline, checkeados: { ...baseline.checkeados, 'Cocina::Jarras': true } };

  const rA = await N.guardarEventoNube(id, localA, baseline);
  ok(rA.fusion.checkeados['Cocina::Vasos'] === true && rA.fusion.checkeados['Bebida::Copas de vino'] === true,
    'A guarda su marca sin perder lo que ya había');

  const rB = await N.guardarEventoNube(id, localB, baseline);
  ok(rB.fusion.checkeados['Cocina::Jarras'] === true,
    'B guarda su propia marca');
  ok(rB.fusion.checkeados['Cocina::Vasos'] === true,
    `B NO le borra a A lo que acaba de marcar, aunque B ni sabía que existía: ${JSON.stringify(rB.fusion.checkeados)}`);

  const final = JSON.parse(almacen.get(`eventos/${id}`).estado);
  ok(final.checkeados['Cocina::Vasos'] === true && final.checkeados['Cocina::Jarras'] === true
    && final.checkeados['Bebida::Copas de vino'] === true,
    `en el documento final están las marcas de los dos, nadie ha perdido la suya: ${JSON.stringify(final.checkeados)}`);

  // Desmarcar también cuenta como "lo he tocado" (false es un valor real, no ausencia)
  const baseline2 = rB.fusion;
  const localC = { ...baseline2, checkeados: { ...baseline2.checkeados, 'Cocina::Vasos': false } };
  const rC = await N.guardarEventoNube(id, localC, baseline2);
  ok(rC.fusion.checkeados['Cocina::Vasos'] === false && rC.fusion.checkeados['Cocina::Jarras'] === true,
    'desmarcar un item tampoco toca las marcas de los demás');

  // El mismo item, dos personas a la vez (aquí, las roturas del mismo item: cada una
  // cuenta un número distinto sin saber de la otra): ahí sí gana el último — no hay
  // forma de saber cuál de los dos es "la verdad" — pero solo en ESE item.
  const baseline3 = rC.fusion;
  await N.guardarEventoNube(id, { ...baseline3, roturas: { ...baseline3.roturas, 'Cocina::Vasos': '2' } }, baseline3);
  const rMismoItem = await N.guardarEventoNube(id, { ...baseline3, roturas: { ...baseline3.roturas, 'Cocina::Vasos': '3' } }, baseline3);
  ok(rMismoItem.fusion.roturas['Cocina::Vasos'] === '3' && rMismoItem.fusion.checkeados['Cocina::Jarras'] === true,
    'mismo item, misma base: gana el último en escribir, pero el resto (Jarras) sigue intacto');
}

console.log('\n══ El calendario se muda a su carpeta propia ══');
{
  almacen.clear(); limpiarPrevios(); setSesion(true);

  // Lo que hay hoy en producción: el calendario del equipo dentro de indice/, con sus
  // apuntes y su equipo, y sin códigos porque todavía no existían.
  const APUNTES = JSON.stringify([{ id: '2026-09-19_boda-una', fecha: '2026-09-19', titulo: 'Boda una', tipo: 'boda', pax: 180 }]);
  const EQUIPO = JSON.stringify([{ nombre: 'Fulanita', apodos: ['fulanita'] }]);
  almacen.set('indice/calendario', { apuntes: APUNTES, equipo: EQUIPO, actualizado: 111 });

  const cs = await N.resolverCalendario();
  ok(cs.codigo.length === 12 && cs.ver.length === 12 && cs.codigo !== cs.ver,
    `salen dos códigos distintos de 12 caracteres → ${cs.codigo} / ${cs.ver}`);

  // LO QUE MÁS IMPORTA: el documento de siempre se queda ENTERO. Si la mudanza saliera
  // mal, los apuntes siguen exactamente donde han estado siempre.
  const viejo = almacen.get('indice/calendario');
  ok(viejo.apuntes === APUNTES && viejo.equipo === EQUIPO,
    'el documento viejo conserva sus apuntes y su equipo, intactos');
  ok(viejo.codigo === cs.codigo && viejo.ver === cs.ver,
    'y se le añaden los dos códigos, sin quitarle nada');

  // La copia llega completa a los dos documentos nuevos
  const bueno = await N.cargarCalendarioNube(cs.codigo);
  const copia = await N.cargarCalendarioNube(cs.ver);
  ok(bueno.apuntes.length === 1 && bueno.apuntes[0].titulo === 'Boda una' && bueno.equipo.length === 1,
    'el calendario de verdad llega con sus apuntes y su equipo');
  ok(JSON.stringify(copia.apuntes) === JSON.stringify(bueno.apuntes),
    'y la copia de mirar arranca con lo mismo');
  ok(bueno.ver === cs.ver && copia.ver === '',
    'el de verdad sabe cuál es su copia; la copia NO sabe de quién es copia');

  // Segunda vez: NO se vuelve a mudar. Si se mudara, cada arranque estrenaría códigos
  // nuevos y los enlaces repartidos dejarían de abrir.
  const otra = await N.resolverCalendario();
  ok(otra.codigo === cs.codigo && otra.ver === cs.ver,
    'abrir otra vez devuelve los MISMOS códigos: los enlaces repartidos siguen valiendo');

  // Guardar refresca las dos: quien edita por enlace no puede dejar a los que miran con
  // los turnos de la semana pasada.
  await N.guardarCalendarioNube(cs.codigo, [
    { id: '2026-09-19_boda-una', fecha: '2026-09-19', titulo: 'Boda una', tipo: 'boda', pax: 180 },
    { id: '2026-10-10_boda-dos', fecha: '2026-10-10', titulo: 'Boda dos', tipo: 'boda', pax: 90 },
  ], [{ nombre: 'Fulanita', apodos: ['fulanita'] }], cs.ver);
  ok((await N.cargarCalendarioNube(cs.codigo)).apuntes.length === 2
     && (await N.cargarCalendarioNube(cs.ver)).apuntes.length === 2,
    'al guardar se refrescan las dos, la de verdad y la de mirar');

  // LA GARANTÍA DE LOS DOS ENLACES: quien solo tiene el de mirar escribe en OTRO
  // documento. Aunque lo pisara entero, el calendario de verdad no se entera — y como
  // nunca se lee de vuelta, el siguiente guardado lo deja como estaba.
  almacen.set(`calendario/${cs.ver}`, { apuntes: '[]', equipo: '[]', actualizado: 999 });
  ok((await N.cargarCalendarioNube(cs.codigo)).apuntes.length === 2,
    'destrozar la copia de mirar NO toca el calendario de verdad');
  await N.guardarCalendarioNube(cs.codigo, (await N.cargarCalendarioNube(cs.codigo)).apuntes, [], cs.ver);
  ok((await N.cargarCalendarioNube(cs.ver)).apuntes.length === 2,
    'y el siguiente guardado la deja otra vez como estaba');

  // Y lo que sostiene todo: sin cuenta se puede abrir el calendario por su código, pero
  // NO llegar a los códigos. Por eso el que recibe el enlace de mirar no puede
  // ascender al de editar.
  setSesion(false);
  ok((await N.cargarCalendarioNube(cs.ver)).apuntes.length === 2,
    'sin cuenta el enlace abre el calendario: para eso está');
  let tapado = false;
  try { await N.resolverCalendario(); } catch (e) { tapado = true; }
  ok(tapado, 'pero sin cuenta NO se puede llegar a los códigos: de mirar no se pasa a editar');
  setSesion(true);
}

console.log('\n══ Al abrir la app: las checklists de lo que ya viene ══');
{
  almacen.clear(); limpiarPrevios(); setSesion(true);
  const { checklistsPorCrear, saneaLista } = await import('../calendario/apuntes.js');

  // El calendario del equipo, con una boda a la vuelta de la esquina y otra lejos
  const hoy = new Date();
  const enDias = (n) => {
    const f = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n);
    return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
  };
  const APUNTES = [
    { fecha: enDias(4), titulo: 'Boda que viene', tipo: 'boda', pax: 120, sitio: 'Finca inventada' },
    { fecha: enDias(6), titulo: 'Boda ya montada', tipo: 'boda', pax: 90 },
    { fecha: enDias(60), titulo: 'Boda lejana', tipo: 'boda', pax: 200 },
  ];
  almacen.set('indice/calendario', { apuntes: JSON.stringify(APUNTES), equipo: '[]', actualizado: 1 });
  const cs = await N.resolverCalendario();

  // Y en el archivo, una checklist con TRABAJO HECHO dentro
  const conTrabajo = { evento: 'boda', pax: 95, checkeados: { 'Bebida::Cerveza': true }, itemsManuales: [{ nombre: 'Hielo' }] };

  // ── Réplica de lo que hace App al arrancar ──
  const arrancar = async (archivoInicial, archivoListo) => {
    // La guardia: mientras el archivo no ha cargado no se toca nada. Es lo único que
    // impide crear una checklist encima de otra que aún no consta.
    if (!archivoListo) return { archivo: archivoInicial, creadas: [], escribio: false };
    const cal = await N.cargarCalendarioNube(cs.codigo);
    // saneaLista igual que hace App: es lo que pone el id de cada apunte, y sin id no
    // hay forma de enlazarlo con su evento.
    const apuntes = saneaLista(cal.apuntes);
    const { nuevas, enlaces } = checklistsPorCrear(apuntes, archivoInicial);
    const archivo = Object.keys(nuevas).length ? { ...archivoInicial, ...nuevas } : archivoInicial;
    if (enlaces.length) {
      const porId = new Map(enlaces.map(e => [e.id, e.nombre]));
      await N.guardarCalendarioNube(
        cs.codigo,
        apuntes.map(a => (porId.has(a.id) ? { ...a, evento: porId.get(a.id) } : a)),
        cal.equipo, cal.ver,
      );
    }
    return { archivo, creadas: enlaces.filter(e => e.nueva).map(e => e.nombre), escribio: enlaces.length > 0 };
  };

  // EL CASO PELIGROSO: arrancar con el archivo todavía cargando. Sin la guardia, "Boda
  // ya montada" no consta, se crearía una vacía encima, y al sincronizar sustituiría la
  // de verdad con sus checks dentro. No tiene vuelta atrás.
  const pronto = await arrancar({}, false);
  ok(!pronto.escribio && pronto.creadas.length === 0,
    'con el archivo aún cargando NO se crea nada: es lo que impide pisar una checklist con trabajo hecho');

  // Ahora con el archivo cargado de verdad
  const r1 = await arrancar({ 'Boda ya montada': conTrabajo }, true);
  ok(r1.creadas.length === 1 && r1.creadas[0] === 'Boda que viene',
    `solo se crea la que falta y está cerca → ${JSON.stringify(r1.creadas)}`);
  ok(!r1.creadas.includes('Boda lejana'), 'la de dentro de dos meses no: todavía puede moverse');
  ok(r1.archivo['Boda ya montada'].checkeados['Bebida::Cerveza'] === true
     && r1.archivo['Boda ya montada'].itemsManuales.length === 1,
    'y la que ya estaba montada conserva sus checks y sus items a mano, intactos');
  ok(r1.archivo['Boda que viene'].pax === 120 && r1.archivo['Boda que viene'].ubicacion === 'Finca inventada',
    'la creada llega con el pax y el sitio que sabía el calendario');

  // Los apuntes quedan marcados EN LA NUBE, no solo en pantalla: si no, al siguiente
  // arranque se volverían a crear.
  const despues = await N.cargarCalendarioNube(cs.codigo);
  const marcados = despues.apuntes.filter(a => a.evento).map(a => a.titulo).sort();
  ok(marcados.length === 2 && marcados[0] === 'Boda que viene' && marcados[1] === 'Boda ya montada',
    `los dos apuntes cercanos quedan enlazados con su evento → ${JSON.stringify(marcados)}`);

  // Segundo arranque: no hay nada que hacer y NO se escribe. Sin esto, cada apertura de
  // la app escribiría el calendario entero en la nube sin motivo.
  const r2 = await arrancar(r1.archivo, true);
  ok(!r2.escribio && r2.creadas.length === 0,
    'al volver a abrir la app no se crea ni se escribe nada: ya está todo hecho');

  // Y la copia de solo lectura se ha ido refrescando con los apuntes marcados
  const copia = await N.cargarCalendarioNube(cs.ver);
  ok(copia.apuntes.filter(a => a.evento).length === 2,
    'y el enlace de solo mirar enseña el calendario al día, no una foto de antes');

  // ── Y AHORA SE BORRA UNA CHECKLIST ──
  // El apunte sigue apuntando a ella. Sin curar el enlace, el calendario creería que esa
  // boda está montada y no la volvería a crear NUNCA: no le saldría a la oficina en el
  // desplegable del formulario, y el botón "Abrir" llevaría a un evento que no existe.
  const sinElla = { ...r1.archivo };
  delete sinElla['Boda que viene'];
  const r3 = await arrancar(sinElla, true);
  ok(r3.creadas.length === 1 && r3.creadas[0] === 'Boda que viene',
    `al borrar una checklist, su apunte vuelve a contar como pendiente y se rehace → ${JSON.stringify(r3.creadas)}`);
  ok(r3.archivo['Boda ya montada'].checkeados['Bebida::Cerveza'] === true,
    'y la otra, que sigue estando, no se toca al pasar por ahí');
}

console.log('\n══ Escenarios duros ══');
// 1. Borrar un evento en un dispositivo llega al otro
almacen.clear(); limpiarPrevios();
const a1 = crearDispositivo('A', {'Uno':ev(10),'Dos':ev(20),'Tres':ev(30)});
await a1.arrancar();
const b1 = crearDispositivo('B', {}); await b1.arrancar();
ok(Object.keys(b1.local).length===3, `B recibe los 3 de A: ${JSON.stringify(Object.keys(b1.local))}`);
// A borra "Dos"
const sinDos = { 'Uno':ev(10), 'Tres':ev(30) };
await N.sincronizarArchivoNube(a1.local, sinDos); a1.local = sinDos;
const b2 = crearDispositivo('B', b1.local, b1.sinc); await b2.arrancar();
ok(!Object.keys(b2.local).includes('Dos'), `el borrado llega a B: ${JSON.stringify(Object.keys(b2.local))}`);

// 2. Abrir dos veces seguidas no duplica ni borra
almacen.clear(); limpiarPrevios();
const c1 = crearDispositivo('C', {'Uno':ev(10),'Dos':ev(20)}); await c1.arrancar();
const docs1 = [...almacen.keys()].filter(k=>k.startsWith('indice/evt_')).length;
const c2 = crearDispositivo('C', c1.local, c1.sinc); await c2.arrancar();
const docs2 = [...almacen.keys()].filter(k=>k.startsWith('indice/evt_')).length;
ok(docs1===2 && docs2===2, `abrir dos veces deja 2 documentos, no ${docs2}`);
ok(Object.keys(c2.local).length===2, 'y siguen los 2 eventos');

// 3. Un evento editado en el móvil llega al PC
almacen.clear(); limpiarPrevios();
const m1 = crearDispositivo('móvil', {'Boda':{evento:'boda',pax:100}}); await m1.arrancar();
await N.sincronizarArchivoNube(m1.local, {'Boda':{evento:'boda',pax:150}});
const p1 = crearDispositivo('PC', {'Boda':{evento:'boda',pax:100}}, ['Boda']); await p1.arrancar();
ok(p1.local['Boda'].pax===150, `el PC recibe la edición del móvil (pax=${p1.local['Boda'].pax})`);

// 4. Nombres con tildes, barras y muy largos
almacen.clear(); limpiarPrevios();
const raros = {'Comunión Zutano/Zutana':ev(40), ['x'.repeat(200)]:ev(10), 'Boda 50% + extra':ev(60)};
const r1 = crearDispositivo('raros', raros); await r1.arrancar();
const r2 = crearDispositivo('otro', {}); await r2.arrancar();
ok(Object.keys(r2.local).length===3, `nombres raros viajan bien: ${JSON.stringify(Object.keys(r2.local).map(s=>s.slice(0,22)))}`);

// 5. El documento antiguo NO se toca nunca
almacen.clear(); limpiarPrevios();
almacen.set('indice/eventosGuardados', { mapa: JSON.stringify({'Viejo':ev(10)}), actualizado: 1 });
const v1 = crearDispositivo('V', {'Nuevo':ev(20)}); await v1.arrancar();
const antiguo = almacen.get('indice/eventosGuardados');
ok(JSON.parse(antiguo.mapa).Viejo !== undefined && antiguo.actualizado===1, 'el documento antiguo queda intacto como copia de seguridad');
ok(Object.keys(v1.local).length===2, 'y sus eventos se recuperan y se suben');

console.log('\n══ El fallo que hacía desaparecer eventos de la pantalla ══');
// Una escritura en vuelo hace que Firestore entregue una foto con SOLO ese documento.
// Tomarla por la lista buena borraba los demás. Con cambios, no puede pasar.
almacen.clear(); limpiarPrevios();
const d1 = crearDispositivo('D', {'Boda que viene':ev(100), 'Pasado':ev(80)});
await d1.arrancar();
await new Promise(r => setTimeout(r, 0));   // la suscripción se registra en un microtask
ok(Object.keys(d1.local).length===2, `arranca con los 2: ${JSON.stringify(Object.keys(d1.local))}`);
// Se edita SOLO uno: la foto que llega trae un único documento
await N.sincronizarArchivoNube(d1.local, { ...d1.local, 'Boda que viene': ev(175) });
ok(Object.keys(d1.local).length===2, `tras editar uno siguen los 2: ${JSON.stringify(Object.keys(d1.local))}`);
ok(d1.local['Boda que viene'].pax===175, 'y el editado se actualiza');
ok(d1.local['Pasado'] !== undefined, 'el que no se tocó NO desaparece');

// ─── QUÉ SE APLICA AL EVENTO QUE TIENES ABIERTO ───────────────────────────────
// Dos personas con el mismo evento abierto y sin link compartido no se enteraban de
// nada: la lista se actualizaba, pero lo que tenías delante no, y ganaba la última en
// guardar en silencio. Estos son los guardianes de esa aplicación, que es la parte que
// puede pisarte lo que estás viendo.
console.log("\n══ Qué se aplica al evento que tienes abierto ══");
{
  const { cambioDelEventoAbierto } = await import("../sincronizacion-eventos.js");
  const cambios = [
    { nombre: "Boda Ana", tipo: "cambio", estado: { pax: 120 } },
    { nombre: "Produ Movistar", tipo: "cambio", estado: { pax: 25 } },
    { nombre: "Cumple Marta", tipo: "borrado" },
  ];
  ok(cambioDelEventoAbierto(cambios, "Boda Ana", {})?.pax === 120,
    "se aplica el cambio del evento abierto");
  ok(cambioDelEventoAbierto(cambios, "Otra boda", {}) === null,
    "y solo ese: el de otro evento no toca tu pantalla");
  ok(cambioDelEventoAbierto(cambios, "Cumple Marta", {}) === null,
    "un borrado no se aplica a la pantalla");
  ok(cambioDelEventoAbierto(cambios, "", {}) === null,
    "sin evento abierto no se aplica nada");
  ok(cambioDelEventoAbierto(cambios, "Boda Ana", { eventoNubeId: "abc123" }) === null,
    "con link compartido manda su propia suscripción, no esta");
}

// ─── ARRANQUE CON EVENTO ABIERTO NO PISA CAMBIOS AJENOS ───────────────────────
// Si una persona está modificando cantidades y otra abre la app (teniendo en su
// memoria local una versión vieja del mismo evento), el arranque de la segunda NO
// debe subir su copia vieja ni pisar lo que la primera acaba de editar.
console.log("\n══ Arranque con evento abierto no pisa cambios de otra persona ══");
{
  almacen.clear(); limpiarPrevios();
  // La compañera ya ha guardado sus modificaciones en la nube
  const estadoNube = { nombreEvento: "Boda Ana", pax: 120, overridesManuales: { "Cocina::Platos": "150" } };
  await N.sincronizarArchivoNube({}, { "Boda Ana": estadoNube });

  // Raúl arranca con su copia vieja en local
  const estadoViejoLocal = { nombreEvento: "Boda Ana", pax: 80, overridesManuales: {} };
  const dRaul = crearDispositivo("Raúl", { "Boda Ana": estadoViejoLocal }, ["Boda Ana"]);
  await dRaul.arrancar();

  // Comprobar que en la nube NO se ha pisado con el estado viejo de Raúl
  const enNubeTrasArranque = (await N.cargarArchivoNube()).mapa["Boda Ana"];
  ok(enNubeTrasArranque.pax === 120, "la nube conserva el pax editado por la compañera (120)");
  ok(enNubeTrasArranque.overridesManuales["Cocina::Platos"] === "150", "la nube conserva las cantidades editadas por la compañera");
  ok(dRaul.local["Boda Ana"].pax === 120, "el dispositivo que arranca adopta el pax de la nube");
  ok(dRaul.local["Boda Ana"].overridesManuales["Cocina::Platos"] === "150", "el dispositivo que arranca adopta las cantidades de la nube");
}

// ── Las recogidas que trae un envío del formulario ────────────────────────────
// Los interruptores de la pantalla crean la recogida de cada alquiler al pulsarlos.
// Cuando la configuración llega de fuera (un envío de la oficina) no hay clic que
// valga: si esto falla, la app carga material de alquiler y NADIE va a buscarlo.
console.log("\n══ Alquileres → recogidas, sin pantalla ══");
{
  const { recogidasConAlquileres } = await import("../alquileres.js");
  const conceptos = (rs) => rs.map(r => r.concepto).sort();

  const boda = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-08-11",
    origenSillas: "Carvillo", llevaArmarioCaliente: true, llevaMobiliarioAlquiler: true,
  });
  ok(JSON.stringify(conceptos(boda)) === JSON.stringify(["Armario caliente (Dealde)", "Mobiliario (Event Style)", "Sillas (Carvillo)"]),
    `cada alquiler trae su recogida con su proveedor → ${JSON.stringify(conceptos(boda))}`);
  const sillas = boda.find(r => r.auto === "sillas");
  ok(sillas.fecha === "2027-08-10" && sillas.fechaDevolucion === "2027-08-12",
    `se recoge el día antes y se devuelve el día después → ${sillas.fecha} / ${sillas.fechaDevolucion}`);

  ok(recogidasConAlquileres({ evento: "boda", origenSillas: "Nuestras" }).length === 0,
    "las sillas nuestras no crean recogida");
  ok(recogidasConAlquileres({ evento: "boda", origenSillas: "No llevan" }).length === 0,
    "y si no se llevan sillas, tampoco");

  // En un rodaje no hay mobiliario de Event Style, y las carpas solo si se alquilan
  const rodaje = recogidasConAlquileres({
    evento: "produccion", fechaEvento: "2027-09-05",
    llevaMobiliarioAlquiler: true, llevaGenerador: true, llevaCarpas: true, alquilaCarpas: true,
  });
  ok(JSON.stringify(conceptos(rodaje)) === JSON.stringify(["Carpas (Support On Set)", "Generador (Support On Set)"]),
    `en un rodaje: generador y carpas a SOS, y nada de Event Style → ${JSON.stringify(conceptos(rodaje))}`);
  ok(recogidasConAlquileres({ evento: "produccion", llevaCarpas: true }).length === 0,
    "las carpas del almacén no crean recogida: solo las alquiladas");

  // Mobiliario: si se dice proveedor, manda sobre el fijo de siempre (Event Style)
  const conProveedorPropio = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-08-11",
    llevaMobiliarioAlquiler: true, proveedorMobiliarioAlquiler: "Decoraciones Ruiz",
  });
  ok(conceptos(conProveedorPropio)[0] === "Mobiliario (Decoraciones Ruiz)",
    `sin proveedor propio se queda en Event Style, con él manda el nuevo → ${JSON.stringify(conceptos(conProveedorPropio))}`);
  const sinProveedorPropio = recogidasConAlquileres({ evento: "boda", llevaMobiliarioAlquiler: true });
  ok(conceptos(sinProveedorPropio)[0] === "Mobiliario (Event Style)",
    "sin decir proveedor, sigue siendo Event Style de toda la vida");

  // Lo escrito a mano no se toca NUNCA, y lo ya recogido tampoco se borra
  const conManual = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-08-11", origenSillas: "Dealde",
    recogidas: [{ concepto: "Camión plataforma", fecha: "2027-08-09" }],
  });
  ok(conManual.some(r => r.concepto === "Camión plataforma" && !r.auto) && conManual.length === 2,
    `la recogida escrita a mano se queda como estaba → ${JSON.stringify(conceptos(conManual))}`);
  const yaRecogido = recogidasConAlquileres({
    evento: "boda", origenSillas: "Nuestras",
    recogidas: [{ concepto: "Sillas (Dealde)", auto: "sillas", recogido: true }],
  });
  ok(yaRecogido.length === 1,
    "un alquiler ya recogido no se borra aunque se apague: el material está de por medio");

  // Cambiar de proveedor renombra, no duplica
  const cambiado = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-08-11", origenSillas: "Carvillo",
    recogidas: [{ concepto: "Sillas (Dealde)", auto: "sillas", fecha: "2027-08-01", fechasAuto: false }],
  });
  ok(cambiado.length === 1 && cambiado[0].concepto === "Sillas (Carvillo)" && cambiado[0].fecha === "2027-08-01",
    `cambiar de proveedor renombra y respeta la fecha puesta a mano → ${JSON.stringify(cambiado[0])}`);
}

// ── Decisiones de alquiler para producciones y bodas ──────────────────────────
console.log("\n══ Alquileres de producción y segundo camión ══");
{
  const { recogidasConAlquileres } = await import("../alquileres.js");
  const { buildChecklist } = await import("../checklist-generadores.js");
  const { aRespuestasDeLaApp, preguntasDe } = await import("../formulario/preguntas.js");
  const { resumirParaOficina } = await import("../formulario/envios.js");
  const fecha = "2027-09-05";
  const produccion = { tipo: "produccion", fecha };
  const boda = { tipo: "boda", fecha, adultos: 79, ninos: 2 };
  const pregunta = (r, id) => preguntasDe(r.tipo, r).find(p => p.id === id);
  const proveedores = pregunta(produccion, "furgoAlquiler")?.opciones.filter(o => o.valor !== "no") || [];
  const [primero, segundo] = proveedores.map(o => o.valor);
  ok(proveedores.length === 2 && !pregunta(boda, "furgoAlquiler") && !pregunta(boda, "generador"),
    "la furgo admite dos proveedores en producción y solo producción pregunta por furgo y generador");
  ok(pregunta(boda, "segundoCamion")?.opciones.some(o => o.valor === segundo)
    && !pregunta({ ...boda, ninos: 1, staff: 10 }, "segundoCamion")
    && !pregunta({ ...boda, tipo: "corporativo" }, "segundoCamion"),
    "el segundo camión se propone en bodas a partir de 81 invitados, con niños y sin staff");

  const nuevo = aRespuestasDeLaApp(produccion);
  const material = estado => buildChecklist("produccion", 40, 0, 0, 0, estado).flatMap(c => c.items.filter(([, cantidad]) => cantidad != null));
  ok(!material(nuevo).some(([label]) => /Generador|Garrafa gasolina/.test(label)) && recogidasConAlquileres(nuevo).length === 0,
    "BUG evitado: un rodaje nuevo sin decidir no genera material ni recogidas de alquiler");
  const rodaje = aRespuestasDeLaApp({ ...produccion, furgoAlquiler: primero, generador: "si" });
  const recogidas = recogidasConAlquileres(rodaje);
  ok(recogidas.some(r => r.auto === "furgoAlquiler" && r.fecha === "2027-09-04" && r.fechaDevolucion === "2027-09-06")
    && recogidas.some(r => r.auto === "generador") && material(rodaje).some(([label]) => label === "Generador"),
    "confirmar los alquileres crea las recogidas existentes con sus fechas");
  const sinRespuesta = aRespuestasDeLaApp({ ...produccion, furgoAlquiler: null, generador: null });
  ok(!("furgoAlquiler" in sinRespuesta) && !("llevaGenerador" in sinRespuesta)
    && recogidasConAlquileres({ ...rodaje, ...sinRespuesta, recogidas }).length === 2,
    "un segundo envío con respuestas pendientes conserva las decisiones y recogidas guardadas");

  const manual = { concepto: "Recoger furgoneta", fecha: "2027-09-03", hora: "12:00" };
  const conManual = recogidasConAlquileres({ ...rodaje, recogidas: [manual] });
  ok(conManual.includes(manual) && !conManual.some(r => r.auto === "furgoAlquiler"),
    "una reserva manual de furgo conserva sus datos y evita otra recogida");
  const confirmado = aRespuestasDeLaApp({ ...boda, segundoCamion: segundo });
  ok(recogidasConAlquileres({ ...confirmado, recogidas: [{ concepto: "Camión" }] }).length === 2,
    "el camión principal apuntado a mano no ocupa el lugar del segundo");
  ok(!("segundoCamion" in aRespuestasDeLaApp({ ...boda, ninos: 1, segundoCamion: segundo })),
    "una respuesta oculta y residual no se aplica en una boda de 80 invitados");
  ok(recogidasConAlquileres({ ...rodaje, ...aRespuestasDeLaApp({ ...produccion, furgoAlquiler: "no", generador: "no" }), recogidas }).length === 0,
    "decir que no los necesita retira las recogidas automáticas pendientes");

  const [oficina] = resumirParaOficina({
    "Rodaje de prueba": { ...rodaje, formularioRespuestas: { generador: "no", furgoAlquiler: segundo, notas: "privadas" } },
  }, "2027-01-01");
  ok(oficina?.respuestasPrevias?.generador === "si" && oficina.respuestasPrevias.furgoAlquiler === primero
    && !("notas" in oficina.respuestasPrevias),
    "la oficina recupera las decisiones guardadas del evento aunque sean posteriores al último envío");
}

// ── Un envío, leído en la bandeja ─────────────────────────────────────────────
// Quien revisa el envío tiene que leer lo mismo que vio quien lo mandó, y sobre todo
// tiene que distinguir "han dicho que no" de "no lo saben": lo segundo es lo que hay
// que mirar antes del evento.
console.log("\n══ Cómo se lee un envío en la bandeja ══");
{
  const { resumirEnvio } = await import("../formulario/preguntas.js");
  const filas = resumirEnvio({
    tipo: "boda", nombre: "Boda Ana y Luis", sitio: "Finca La Alquería",
    fecha: "2027-08-11", horaInicio: "12:30", horaFin: "02:00",
    adultos: 120, ninos: 10, coctel: 3, copas: 0,
    servicio: "bandeja", horno: "Grande", sillas: "Carvillo",
    menu: ["paella"], extras: [], entrante: null, notas: "",
  });
  const de = (id) => filas.find(f => f.id === id);
  ok(de("sillas").respuesta === "Las alquilamos a Carvillo",
    `las sillas se leen con su proveedor → "${de("sillas").respuesta}"`);
  ok(de("copas").respuesta === "no hay",
    `"cero horas de barra" se lee como no hay, no como sin contestar → "${de("copas").respuesta}"`);
  ok(de("entrante").respuesta === "no lo sé" && de("entrante").sinContestar === true,
    "lo que no saben sale marcado aparte, que es lo que hay que revisar");
  ok(de("coctel").sinContestar === false && de("gente").respuesta === "120 adultos · 10 niños",
    `lo contestado se lee entero → "${de("gente").respuesta}"`);
  ok(de("cuando").respuesta.includes("12:30") && de("cuando").respuesta.includes("a 02:00"),
    `la hora de fin se enseña aunque no configure nada → "${de("cuando").respuesta}"`);
  ok(!filas.some(f => f.id === "dias"),
    "y de una boda no se enseña la de los días, que es solo de rodaje");
  // Las carpas SÍ se preguntan en una boda (dejó de ser solo de producción): es la
  // excepción, no la norma, pero cuando hace falta se pregunta igual.
  ok(filas.some(f => f.id === "carpas"),
    "pero las carpas sí, aunque sea la excepción en una boda");
}

// ── Aplicar un envío no puede pisar lo que ya había ───────────────────────────
// Un envío llega de fuera y se mezcla con un evento que ya tiene trabajo hecho:
// fechas de recogida, notas de logística... Lo que trae el envío manda, pero lo que
// nadie ha contestado no puede borrar nada.
console.log("\n══ Un envío sobre un evento que ya existe ══");
{
  const { recogidasConAlquileres } = await import("../alquileres.js");
  // El envío cambia la fecha del evento: las recogidas automáticas se mueven con ella
  const movidas = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-09-04", origenSillas: "Dealde",
    recogidas: [
      { concepto: "Sillas (Dealde)", auto: "sillas", fecha: "2027-08-10", fechaDevolucion: "2027-08-12", fechasAuto: true },
      { concepto: "Camión plataforma", fecha: "2027-08-09" },
    ],
  });
  const sillas = movidas.find(r => r.auto === "sillas");
  ok(sillas.fecha === "2027-09-03" && sillas.fechaDevolucion === "2027-09-05",
    `si el envío mueve la fecha del evento, la recogida se va con ella → ${sillas.fecha} / ${sillas.fechaDevolucion}`);
  ok(movidas.find(r => !r.auto).fecha === "2027-08-09",
    "y la escrita a mano se queda donde estaba");

  const aMano = recogidasConAlquileres({
    evento: "boda", fechaEvento: "2027-09-04", origenSillas: "Dealde",
    recogidas: [{ concepto: "Sillas (Dealde)", auto: "sillas", fecha: "2027-08-01", fechasAuto: false }],
  });
  ok(aMano[0].fecha === "2027-08-01",
    "una fecha de recogida puesta a mano no se mueve ni cambiando la del evento");
}

// ── La sección del cóctel ─────────────────────────────────────────────────────
// "Lo de chupito de cristal debería ir en una sección de cóctel donde te pregunte si hay
// chupito de cristal, si hay cuchara de porcelana, una opción de añadir más y luego el
// campo de algo más que aclarar" (el dueño). El chupito iba en "¿Lleva entrante?", con
// la comida; el brindis, los barriles y las aguas pequeñas, en lo presupuestado. Los
// envíos de antes tienen que seguir diciendo lo mismo (respuestasAlDia).
console.log("\n══ La sección del cóctel ══");
{
  const { aRespuestasDeLaApp, preguntasDe, opcionesDe, PREGUNTAS, resumirEnvio, itemsDelEnvio, respuestasAlDia } = await import("../formulario/preguntas.js");
  const { buildChecklist } = await import("../checklist-generadores.js");
  const ids = (t, r) => preguntasDe(t, r).map(p => p.id);

  const boda = ids("boda", { coctel: 2 });
  ok(boda.indexOf("coctelLleva") === boda.indexOf("coctel") + 1 && boda.indexOf("copas") > boda.indexOf("coctelLleva"),
    "lo que se sirve en el cóctel va justo detrás de sus horas, antes de la barra");
  ok(!ids("boda", { coctel: 0 }).includes("coctelLleva") && ids("boda", { coctel: null }).includes("coctelLleva")
    && !ids("produccion", {}).includes("coctelLleva"),
    "sin cóctel no se pregunta (con \"no lo sé\" sí), y en un rodaje nunca");
  ok(!opcionesDe(PREGUNTAS.find(p => p.id === "entrante"), "boda").some(o => o.valor === "chupito"),
    "el chupito ya no está en \"¿Lleva entrante?\"");
  const conBarra = ids("boda", { coctel: 2 });
  ok(conBarra.indexOf("barraLleva") > conBarra.indexOf("copas") && conBarra.indexOf("barraLleva") < conBarra.indexOf("servicio")
    && !opcionesDe(PREGUNTAS.find(p => p.id === "extras"), "boda").some(o => ["brindis", "barril30", "barril50", "aguasPequenas"].includes(o.valor)),
    "brindis, barriles y aguas pequeñas, con la barra y no entre lo presupuestado");

  const nuevo = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, coctel: 2, coctelLleva: ["chupito", "cuchara"], numCucharasPorcelana: 3,
    barraLleva: ["brindis", "barril50"], numBarriles: 2, extras: ["jamonero"],
  });
  ok(nuevo.llevaEntrante === true && nuevo.llevaCucharasPorcelana === true && nuevo.numCucharasPorcelana === 3,
    `el chupito y las cucharas llegan a la app → ${nuevo.numCucharasPorcelana} canapés en cuchara`);
  ok(nuevo.tieneBrindisCava === true && nuevo.tamanoBarril === "50L" && nuevo.numBarriles === 2 && nuevo.llevaJamonero === true,
    "y lo de la barra, igual que cuando iba en lo presupuestado");
  const sinCoctel = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, coctel: 0 });
  ok(sinCoctel.llevaEntrante === false && sinCoctel.llevaCucharasPorcelana === false,
    "sin cóctel no hay chupitos ni cucharas que cargar");

  // Un envío de antes: el chupito en el entrante y el brindis en lo presupuestado
  const viejo = { tipo: "boda", adultos: 80, coctel: 2, entrante: ["chupito", "compartir"], extras: ["brindis", "jarras"] };
  const deAntes = aRespuestasDeLaApp(viejo);
  ok(deAntes.llevaEntrante === true && deAntes.entranteCompartido === true && deAntes.tieneBrindisCava === true && deAntes.llevaJarrasCristal === true,
    "un envío de antes sigue cargando lo mismo: chupito, entrante, brindis y jarras");
  const filas = resumirEnvio(viejo);
  const fila = (id) => filas.find(f => f.id === id)?.respuesta;
  ok(fila("coctelLleva") === "Chupitos en vaso de cristal" && fila("barraLleva") === "Brindis con cava",
    `y en la bandeja se lee en su sitio de ahora → cóctel "${fila("coctelLleva")}", barra "${fila("barraLleva")}"`);
  ok(JSON.stringify(respuestasAlDia({ entrante: ["compartir"] }).coctelLleva) === "[]"
    && respuestasAlDia({ coctelLleva: ["cuchara"], entrante: ["chupito"] }).coctelLleva.join() === "cuchara",
    "un entrante de antes sin chupito dice que no lo lleva; uno de ahora no se toca");

  // Las cucharas, en la vajilla: una por persona y canapé, con margen
  const linea = (evt, opts) => buildChecklist(evt, 100, 2, 4, 0, opts).flatMap(c => c.items.map(i => [c.nombre, ...i]))
    .find(x => x[1] === "Cucharas de porcelana (canapés)");
  const una = linea("boda", { llevaCucharasPorcelana: true }), dos = linea("cumpleanos", { llevaCucharasPorcelana: true, numCucharasPorcelana: 2 });
  ok(una[0] === "Vajilla" && una[2] === "110" && dos[2].u === 220 && linea("boda", {})[2] === null,
    `las cucharas de porcelana salen de la gente → ${una[2]} con un canapé, ${dos[2].u} con dos; sin marcar, nada`);

  // "Añadir más": items a mano en la misma categoría, por persona y con el margen
  const items = itemsDelEnvio({ tipo: "boda", adultos: 100, ninos: 10, coctelLleva: ["otro"],
    coctelOtros: [{ nombre: "Vasito de cristal", porPersona: 2 }, { nombre: "  " }] });
  ok(items.length === 1 && items[0].label === "Vasito de cristal" && items[0].cantidad === "242" && items[0].categoria === "Vajilla",
    `lo añadido llega como item: ${JSON.stringify(items[0])}`);
  ok(itemsDelEnvio({ tipo: "cumpleanos", coctelLleva: ["otro"], coctelOtros: [{ nombre: "Cono", porPersona: 1 }] })[0].cantidad === ""
    && itemsDelEnvio({ tipo: "boda", coctelLleva: ["chupito"], coctelOtros: [{ nombre: "Cono" }] }).length === 0,
    "sin gente se deja la cantidad en blanco, y sin marcar \"Añadir más\" no llega nada");

  // Lo de cada tipo: en un rodaje no hay niños
  ok(!opcionesDe(PREGUNTAS.find(p => p.id === "excepcionesMesa"), "produccion").some(o => o.valor === "menuInfantil")
    && opcionesDe(PREGUNTAS.find(p => p.id === "excepcionesMesa"), "comunion").some(o => o.valor === "menuInfantil"),
    "un rodaje no pregunta por menú infantil; una comunión sí");
  const comida = ids("boda", { menu: ["paella"], entrante: ["compartir"] });
  ok(comida.indexOf("tamanoPaella") === comida.indexOf("menu") + 1 && comida.indexOf("cafe") > comida.indexOf("entrantePersonas"),
    "la paella se pregunta justo al marcarla, y el café cierra lo que se come");
}

// ── Buffets con platos, tronas y corners de vermut y de Aperol ────────────────
// "Que te pregunte si para el buffet hacen falta platos y los agregue", "mira si
// pregunta lo de la trona", "cuando pones corner de vermut que ponga extra de vermut" y
// "corner de Aperol: cava, agua con gas 0,75 y Aperol" (el dueño).
console.log("\n══ Buffets: platos, tronas y corners ══");
{
  const { aRespuestasDeLaApp, preguntasDe, opcionesDe, PREGUNTAS } = await import("../formulario/preguntas.js");
  const ids = (t, r) => preguntasDe(t, r).map(p => p.id);
  const conBuffet = ids("boda", { buffets: ["quesos"] });
  ok(conBuffet.indexOf("buffetPlatos") === conBuffet.indexOf("buffets") + 1 && !ids("boda", { buffets: [] }).includes("buffetPlatos")
    && !ids("produccion", { buffets: ["quesos"] }).includes("buffetPlatos"),
    "si hay buffets, justo detrás se pregunta si llevan platos (en un rodaje no)");
  const si = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, buffets: ["quesos"], buffetPlatos: "si", platosBuffetPorPersona: 2 });
  const no = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, buffets: ["quesos"], buffetPlatos: "no" });
  const sinNumero = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, buffets: ["quesos"], buffetPlatos: "si" });
  ok(si.platosBuffet === 2 && no.platosBuffet === 0 && sinNumero.platosBuffet === 1,
    `los platos de los buffets llegan por persona (${si.platosBuffet}; "no" es 0; sin número, 1)`);

  const gente = PREGUNTAS.find(p => p.id === "gente");
  const campoTronas = gente.campos.find(c => c.id === "tronas");
  ok(!!campoTronas, "las tronas se preguntan con la gente");
  ok(campoTronas.aviso(3) === "" && campoTronas.aviso(5) === "Tenemos 3: faltan 2, hay que conseguirlas.",
    `y si piden más de las 3 del almacén, se avisa al escribirlo → "${campoTronas.aviso(5)}"`);
  ok(aRespuestasDeLaApp({ tipo: "comunion", adultos: 60, ninos: 12, tronas: 2 }).numTronas === 2
    && aRespuestasDeLaApp({ tipo: "comunion", adultos: 60, ninos: 12 }).numTronas === undefined,
    "y llegan a la app; sin contestar, no se toca nada (y en la checklist no va ninguna)");

  const buffets = PREGUNTAS.find(p => p.id === "buffets");
  ok(["vermut", "aperol"].every(v => opcionesDe(buffets, "boda").some(o => o.valor === v))
    && !opcionesDe(buffets, "produccion").some(o => o.valor === "vermut" || o.valor === "aperol"),
    "corner de vermut y de Aperol entre los buffets (no en un rodaje)");
  const corners = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, buffets: ["vermut", "aperol"], vermutNumero: 1, aperolNumero: 2 });
  ok(corners.llevaCornerVermut === true && corners.llevaCornerAperol === true && corners.numMesasBuffet === 3,
    `los corners llegan a la app y cuentan sus mesas (${corners.numMesasBuffet})`);
  const otros = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, buffets: ["quesos"] });
  ok(otros.llevaCornerVermut === false && otros.llevaCornerAperol === false, "y sin marcarlos, apagados");
}

// ── La barbacoa, con su pregunta y cuántas de cada ───────────────────────────
console.log("\n══ La barbacoa, con su pregunta ══");
{
  const { aRespuestasDeLaApp, preguntasDe, opcionesDe, PREGUNTAS, resumirEnvio } = await import("../formulario/preguntas.js");
  const ids = (r) => preguntasDe("boda", r).map(p => p.id);
  const con = ids({ barbacoa: "si" });
  ok(con.indexOf("barbacoa") === con.indexOf("horno") + 1 && con.indexOf("barbacoasCuantas") === con.indexOf("barbacoa") + 1
    && !ids({ barbacoa: "no" }).includes("barbacoasCuantas") && !preguntasDe("produccion", {}).some(p => p.id === "barbacoa"),
    "se pregunta en la cocina, detrás del horno; cuántas, solo si la lleva (y en un rodaje, nada)");
  ok(!opcionesDe(PREGUNTAS.find(p => p.id === "extras"), "boda").some(o => o.valor === "barbacoa"),
    "ya no es una casilla de lo presupuestado");
  const cuantas = PREGUNTAS.find(p => p.id === "barbacoasCuantas");
  ok(cuantas.campos.map(c => c.aviso(c.id === "barbacoasRectangular" ? 2 : 4)).join(" | ")
    === "Tenemos 2: faltan 2, hay que conseguirlas. | Tenemos 3: falta 1, hay que conseguirlas. | Tenemos 1: falta 1, hay que conseguirlas.",
    "cada tipo avisa si se piden más de las que hay (2, 3 y 1)");
  const e = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, barbacoa: "si", barbacoasLadrillo: 2, barbacoasRedondas: 1 });
  ok(e.tipoBBQ === "Grande" && e.barbacoasLadrillo === 2 && e.barbacoasRedondas === 1 && e.barbacoasRectangular === 0,
    "las de cada tipo llegan a la app");
  const pequenas = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, barbacoa: "si", barbacoasRedondas: 2 });
  const sinNumero = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, barbacoa: "si" });
  const no = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, barbacoa: "no" });
  ok(pequenas.tipoBBQ === "Pequeña" && sinNumero.tipoBBQ === "Grande" && sinNumero.barbacoasLadrillo === null && no.tipoBBQ === "No lleva",
    "solo pequeñas = pequeña; sin decir cuántas, la de siempre; y \"no\" la quita");
  // Un envío de antes: la barbacoa era una casilla de "extras"
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 80, extras: ["barbacoa"] }).tipoBBQ === "Grande"
    && aRespuestasDeLaApp({ tipo: "boda", adultos: 80, extras: ["jarras"] }).tipoBBQ === "No lleva"
    && resumirEnvio({ tipo: "boda", extras: ["barbacoa"] }).find(f => f.id === "barbacoa").respuesta === "Sí",
    "un envío de antes sigue cargando lo mismo, y en la bandeja se lee en su pregunta");
  // En el repaso y la bandeja, con 1 en singular ("1 tronas", "1 pequeñas redondas")
  const fila = (r, id) => resumirEnvio({ tipo: "boda", ...r }).find(f => f.id === id).respuesta;
  ok(fila({ barbacoa: "si", barbacoasLadrillo: 1, barbacoasRedondas: 2, barbacoasRectangular: 1 }, "barbacoasCuantas")
      === "1 grande de ladrillo · 2 pequeñas redondas · 1 pequeña rectangular"
    && fila({ adultos: 1, ninos: 1, tronas: 1 }, "gente") === "1 adulto · 1 niño · 1 trona"
    && fila({ adultos: 90, tronas: 2 }, "gente") === "90 adultos · 2 tronas",
    "con 1, en singular; con más, en plural");
}

// ── La cafetera, y no preguntar lo que no hace falta ─────────────────────────
// "Cuando te pregunta café para invitados, que puedas elegir qué cafetera, y analiza
// bien las preguntas para que sea lo más inteligente y profesional" (el dueño). La
// cafetera era lo único de la configuración que el formulario no preguntaba.
console.log("\n══ La cafetera, y lo que no hace falta preguntar ══");
{
  const { aRespuestasDeLaApp, preguntasDe, PREGUNTAS } = await import("../formulario/preguntas.js");
  const ids = (t, r) => preguntasDe(t, r).map(p => p.id);
  const inv = ids("boda", { cafe: "invitados" });
  ok(inv.indexOf("cafetera") === inv.indexOf("cafe") + 1 && !ids("boda", { cafe: "personal" }).includes("cafetera")
    && ids("produccion", { cafe: "invitados" }).includes("cafetera"),
    "con café para los invitados se pregunta la cafetera, justo detrás (también en un rodaje); solo personal, no");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 200, cafe: "invitados", cafetera: "Grande" }).tipoCafetera === "Grande"
    && aRespuestasDeLaApp({ tipo: "boda", cafe: "personal", cafetera: "Grande" }).tipoCafetera === undefined,
    "la cafetera llega a la app; si el café es solo del personal, no se toca");
  const nota = (adultos) => PREGUNTAS.find(p => p.id === "cafetera").nota({ tipo: "boda", adultos });
  ok(/150 personas salen unos 330 cafés: irían 3 Nespresso\./.test(nota(150)),
    "y la nota dice cuántos cafés salen con la gente, para elegir con eso");
  ok(/basta una Nespresso/.test(nota(40)) && /mejor la grande \(3 cargas\)/.test(nota(220)) && /Tenemos 4 Nespresso y 1 de bar/.test(nota(40)) && /el personal lleva su Nespresso aparte/.test(nota(220)),
    "y recomienda con el almacén: una Nespresso, varias o, si no llegan, la grande");
  ok(!ids("boda", { servicio: "bandeja" }).includes("estiloPlato") && !ids("boda", { distinto: ["sinPlatos"] }).includes("estiloPlato")
    && ids("boda", {}).includes("estiloPlato"),
    "el estilo del plato no se pregunta si no van platos (de pie en bandeja, o \"no llevamos platos\")");
  ok(!ids("boda", { estiloPlato: "Verde", distinto: ["sinPlatosPostre"] }).includes("estiloPlatoPostre")
    && ids("boda", { estiloPlato: "Verde" }).includes("estiloPlatoPostre"),
    "ni el de postre si no van platos de postre");
}

// ── Un menú puede llevar los dos entrantes ────────────────────────────────────
// En la app el de chupito y el de compartir son dos interruptores distintos (uno
// carga vasos de chupito, el otro platos extra) y hay menús que llevan los dos. El
// formulario obligaba a elegir uno, así que el otro se perdía.
console.log("\n══ Entrante de chupito Y para compartir ══");
{
  const { aRespuestasDeLaApp, resumirEnvio } = await import("../formulario/preguntas.js");

  const losDos = aRespuestasDeLaApp({
    tipo: "boda", nombre: "Boda dos entrantes", adultos: 100,
    entrante: ["chupito", "compartir"], compartirNumero: 2, entrantePersonas: 3,
  });
  ok(losDos.llevaEntrante === true && losDos.entranteCompartido === true,
    "se pueden llevar los dos entrantes a la vez");
  ok(losDos.numEntrantesCompartir === 2 && losDos.personasPorPlatoEntrante === 3,
    `y con sus cifras: ${losDos.numEntrantesCompartir} entrantes, uno cada ${losDos.personasPorPlatoEntrante} pax`);

  const soloChupito = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, entrante: ["chupito"] });
  ok(soloChupito.llevaEntrante === true && soloChupito.entranteCompartido === false,
    "solo el de chupito no activa el compartido");

  const ninguno = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, entrante: [] });
  ok(ninguno.llevaEntrante === false && ninguno.entranteCompartido === false,
    "y decir que no lleva ninguno es una respuesta, no un hueco");

  // Sin contestar cada cuántas personas, manda el valor de siempre de la app
  const sinDetalle = aRespuestasDeLaApp({ tipo: "boda", adultos: 80, entrante: ["compartir"] });
  ok(sinDetalle.entranteCompartido === true && sinDetalle.personasPorPlatoEntrante === undefined,
    "si no dicen cada cuántas personas, no se inventa: se queda el valor de la app");

  // La pregunta del detalle solo aparece si hay entrante para compartir
  const filasCon = resumirEnvio({ tipo: "boda", entrante: ["compartir"], entrantePersonas: 4 });
  const filasSin = resumirEnvio({ tipo: "boda", entrante: ["chupito"] });
  ok(filasCon.some(f => f.id === "entrantePersonas") && !filasSin.some(f => f.id === "entrantePersonas"),
    "y lo de cada cuántas personas solo se pregunta si hay entrante para compartir");

  // No hace falta quedarse en 3 o 4: se puede poner cualquier número
  const otroNumero = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, entrante: ["compartir"],
    entrantePersonas: "otras", entrantePersonasOtras: 7,
  });
  ok(otroNumero.personasPorPlatoEntrante === 7,
    `"Otro número" manda su propia cifra, no solo 3 o 4 → cada ${otroNumero.personasPorPlatoEntrante}`);

  // "Individual" no es un entrante compartido de verdad — es un plato por persona,
  // sin tener que marcar "compartir" y poner "otro número: 1" a mano.
  const individual = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, entrante: ["compartir"], entrantePersonas: 1,
  });
  ok(individual.personasPorPlatoEntrante === 1,
    `"Individual" manda 1 persona por plato → cada ${individual.personasPorPlatoEntrante}`);

  // Ahora "individual" es su propia casilla en "¿Lleva entrante?", no hay que pasar
  // por "compartir" para decir que en realidad no se comparte.
  const individualDirecto = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, entrante: ["individual"], individualNumero: 2,
  });
  ok(individualDirecto.entranteCompartido === true && individualDirecto.personasPorPlatoEntrante === 1,
    "\"Individual\" directo también da ratio 1, sin marcar \"compartir\"");
  ok(individualDirecto.numEntrantesCompartir === 2,
    `y con su propio número de entrantes distintos → ${individualDirecto.numEntrantesCompartir}`);

  // Y no hace falta preguntar "cada cuántas personas" si solo es individual: por eso
  // esa pantalla sigue atada solo a "compartir", no a cualquier entrante.
  const filasSoloIndividual = resumirEnvio({ tipo: "boda", entrante: ["individual"] });
  ok(!filasSoloIndividual.some(f => f.id === "entrantePersonas"),
    "con solo \"individual\" no se pregunta cada cuántas personas: el ratio ya es 1");

  // Individual y compartir a la vez: los dos cuentan, cada uno con su número de
  // entrantes distintos (la checklist solo tiene una línea, así que se suman).
  const ambos = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, entrante: ["individual", "compartir"],
    individualNumero: 1, compartirNumero: 2, entrantePersonas: 4,
  });
  ok(ambos.numEntrantesCompartir === 3 && ambos.personasPorPlatoEntrante === 4,
    `individual + compartir se suman → ${ambos.numEntrantesCompartir} entrantes, ratio de "compartir" (cada ${ambos.personasPorPlatoEntrante})`);
}

// ── El staff se pregunta con los adultos y los niños ──────────────────────────
// No son invitados, pero están ahí: la app los suma al personal para agua y vasos.
console.log("\n══ Staff en el recuento de gente ══");
{
  const { aRespuestasDeLaApp, resumirEnvio } = await import("../formulario/preguntas.js");
  const con = aRespuestasDeLaApp({ tipo: "boda", adultos: 120, ninos: 10, staff: 6 });
  ok(con.pax === 120 && con.ninos === 10 && con.numStaff === 6,
    `el staff viaja aparte de los invitados → ${con.pax} + ${con.ninos} niños + ${con.numStaff} staff`);
  const sin = aRespuestasDeLaApp({ tipo: "boda", adultos: 120 });
  ok(sin.numStaff === undefined,
    "y si no lo ponen, no se inventa un cero: se queda el valor de la app");
  const fila = resumirEnvio({ tipo: "boda", adultos: 120, ninos: 10, staff: 6 }).find(f => f.id === "gente");
  ok(fila.respuesta.includes("6 staff"),
    `la bandeja lo enseña con el resto de la gente → "${fila.respuesta}"`);
}

// ── Borrar un evento lo borra también de la nube ──────────────────────────────
// Si el borrado solo pasara en este navegador, el evento volvería en cuanto otro
// dispositivo sincronizara su copia, y además seguiría saliéndole a la oficina en la
// lista de próximos del formulario.
console.log("\n══ Borrar un evento ══");
{
  const { calcularCambiosArchivo, idDeNombreEvento } = await import("../nube.js");
  const { resumirParaOficina } = await import("../formulario/envios.js");

  const antes = { "Boda Ana": { pax: 100, fechaEvento: "2027-08-11" }, "Cumple Marta": { pax: 30, fechaEvento: "2027-09-02" } };
  const despues = { "Boda Ana": antes["Boda Ana"] };
  const { escribir, borrar } = calcularCambiosArchivo(antes, despues);
  ok(borrar.length === 1 && borrar[0].nombre === "Cumple Marta",
    `el evento borrado se manda a borrar de la nube → ${JSON.stringify(borrar.map(b => b.nombre))}`);
  ok(borrar[0].id === idDeNombreEvento("Cumple Marta"),
    "y se borra justo su documento, no otro");
  ok(escribir.length === 0,
    "y no se reescribe el que no se ha tocado");

  // Y deja de estar en la lista corta que ve la oficina
  const paraOficina = resumirParaOficina(despues, "2027-01-01").map(e => e.nombre);
  ok(!paraOficina.includes("Cumple Marta") && paraOficina.includes("Boda Ana"),
    `y desaparece de los próximos que ve la oficina → ${JSON.stringify(paraOficina)}`);
}

console.log("\n══ Reintentos del archivo por evento ══");
{
  almacen.clear(); limpiarPrevios();
  const nombreA = "Evento de prueba A", nombreB = "Evento de prueba B", nombreC = "Evento de prueba C";
  const ruta = nombre => "indice/" + N.idDeNombreEvento(nombre);
  const paxRemoto = nombre => JSON.parse(almacen.get(ruta(nombre))?.estado || "null")?.pax;
  const intentos = [];
  const fallan = new Set([ruta(nombreA)]);
  const errorSimulado = new Error("Fallo de escritura simulado");
  let esperaEscritura = null;
  const fsControlado = {
    ...fakeFs,
    async setDoc(ref, datos) {
      intentos.push(ref.ruta);
      if (fallan.has(ref.ruta)) throw errorSimulado;
      if (esperaEscritura && ref.ruta === ruta(nombreA)) {
        const espera = esperaEscritura;
        esperaEscritura = null;
        espera.inicio.resolve();
        await espera.fin.promise;
      }
      return fakeFs.setDoc(ref, datos);
    },
    async deleteDoc(ref) {
      intentos.push(ref.ruta);
      if (fallan.has(ref.ruta)) throw errorSimulado;
      return fakeFs.deleteDoc(ref);
    },
  };
  ponConexionDePruebas({ db: fakeDb, fs: fsControlado });
  try {
    let aviso = null;
    const cola = N.crearColaArchivo(e => { aviso = e; }, () => { aviso = null; });
    const tienePendiente = nombre => cola.cambiosRemotos([{ nombre }]).length === 0;
    const a = { [nombreA]: ev(20) };
    const b = { [nombreB]: ev(40) };
    const c = { [nombreC]: ev(60) };

    await cola.guardar({}, a);
    await N.sincronizarArchivoNube({}, c);
    await cola.guardar({ ...a, ...c }, { ...a, ...b, ...c });
    ok(tienePendiente(nombreA) && !tienePendiente(nombreB) && paxRemoto(nombreB) === 40 && aviso === errorSimulado,
      "BUG evitado: un guardado exitoso posterior no descarta el fallo anterior");
    ok(!tienePendiente(nombreC) && intentos.filter(r => r === ruta(nombreC)).length === 1,
      "los cambios de otra persona se reciben sin reescribirlos al reintentar");

    const recibidos = [];
    const dejarDeEscuchar = N.suscribirArchivoNube(({ cambios }) => recibidos.push(...cola.cambiosRemotos(cambios)));
    try {
      await Promise.resolve();
      const guardarRemoto = (nombre, pax) => fakeFs.setDoc(fakeFs.doc(fakeDb, ruta(nombre)), {
        nombre, estado: JSON.stringify(ev(pax)), actualizado: Date.now(),
      });
      await guardarRemoto(nombreA, 10);
      await guardarRemoto(nombreC, 65);
      ok(!recibidos.some(cambio => cambio.nombre === nombreA)
        && recibidos.some(cambio => cambio.nombre === nombreC && cambio.estado.pax === 65),
      "BUG evitado: un aviso remoto del evento pendiente no pisa su edición local y llegan los demás cambios");
    } finally {
      dejarDeEscuchar();
    }

    fallan.clear();
    await cola.reintentar();
    ok(paxRemoto(nombreA) === 20 && !tienePendiente(nombreA) && aviso === null,
      "el primer evento pendiente llega al recuperar la conexión");

    fallan.add(ruta(nombreA));
    const bEditado = { [nombreB]: ev(45) };
    await cola.guardar({ ...a, ...b, ...c }, { ...bEditado, ...c });
    ok(tienePendiente(nombreA) && !tienePendiente(nombreB) && paxRemoto(nombreB) === 45,
      "en un fallo parcial solo queda pendiente el borrado fallido");
    const bAjeno = { [nombreB]: ev(50) };
    await N.sincronizarArchivoNube(bEditado, bAjeno);
    fallan.clear();
    await cola.reintentar();
    ok(paxRemoto(nombreA) === undefined && paxRemoto(nombreB) === 50,
      "reintentar el borrado conserva la modificación remota del evento ya confirmado");

    const esperando = { inicio: Promise.withResolvers(), fin: Promise.withResolvers() };
    esperaEscritura = esperando;
    const vieja = cola.guardar({}, a);
    await esperando.inicio.promise;
    await cola.guardar(a, { ...a, ...b });
    ok(paxRemoto(nombreB) === 40 && tienePendiente(nombreA),
      "un guardado a la espera de la red no bloquea la escritura de otro evento");
    await cola.guardar({ ...a, ...b }, b);
    esperando.fin.reject(errorSimulado);
    await vieja;
    await cola.reintentar();
    ok(paxRemoto(nombreA) === undefined && !tienePendiente(nombreA) && aviso === null,
      "el fallo tardío de una versión anterior no resucita un evento borrado");

    const otraEspera = { inicio: Promise.withResolvers(), fin: Promise.withResolvers() };
    esperaEscritura = otraEspera;
    const aPendiente = cola.guardar({}, a);
    await otraEspera.inicio.promise;
    fallan.add(ruta(nombreA));
    const aEditado = { [nombreA]: ev(25) };
    await cola.guardar(a, aEditado);
    otraEspera.fin.resolve();
    await aPendiente;
    ok(tienePendiente(nombreA) && aviso === errorSimulado,
      "el éxito tardío de una versión anterior no confirma la versión nueva");
    fallan.clear();
    await cola.reintentar();
    ok(paxRemoto(nombreA) === 25, "el reintento envía la última versión local del evento");
  } finally {
    ponConexionDePruebas({ db: fakeDb, fs: fakeFs });
  }
}

// "configurado" viaja en la lista corta, para que el formulario distinga los
// eventos que el calendario creó en blanco (sinConfigurar) de los que ya tienen
// datos de verdad — sin depender de si ESTE móvil mandó algo antes (eso es aparte,
// mios.js/localStorage).
console.log("\n══ 'configurado' en la lista corta de la oficina ══");
{
  const { resumirParaOficina } = await import("../formulario/envios.js");
  const eventos = {
    "Boda sin configurar": { pax: 100, fechaEvento: "2027-08-11", sinConfigurar: true },
    "Boda ya configurada": { pax: 100, fechaEvento: "2027-08-12", sinConfigurar: false },
    "Boda de siempre": { pax: 100, fechaEvento: "2027-08-13" },
  };
  const lista = resumirParaOficina(eventos, "2027-01-01");
  const de = (nombre) => lista.find(e => e.nombre === nombre);
  ok(de("Boda sin configurar").configurado === false,
    "sinConfigurar:true → configurado:false");
  ok(de("Boda ya configurada").configurado === true,
    "sinConfigurar:false → configurado:true");
  ok(de("Boda de siempre").configurado === true,
    "sin el campo (eventos de siempre, montados a mano) cuenta como configurado");
}

// "He borrado del calendario eventos duplicados y en el formulario no se actualiza"
// (el dueño). El formulario lista el ARCHIVO de checklists, no el calendario, y cada
// repetido había dejado su checklist en blanco (sinConfigurar). Al borrar el apunte, esa
// checklist sigue en el archivo: ahora deja de ofrecerse a la oficina. No se borra.
console.log("\n══ Una checklist en blanco cuyo apunte se ha borrado no sale en el formulario ══");
{
  const { resumirParaOficina, sinApunteEnElCalendario } = await import("../formulario/envios.js");
  const archivo = {
    "Produ X": { evento: "produccion", fechaEvento: "2027-10-08", sinConfigurar: true },          // su apunte se borró
    "Produ X 73 PAX": { evento: "produccion", fechaEvento: "2027-10-08", sinConfigurar: true },   // enlazada
    "Boda por crear": { evento: "boda", fechaEvento: "2027-10-10", sinConfigurar: true },         // apunte sin enlazar aún
    "Boda configurada": { evento: "boda", fechaEvento: "2027-10-11", sinConfigurar: false },      // con datos: se queda
    "Boda de siempre": { evento: "boda", fechaEvento: "2027-10-12" },                             // hecha a mano
  };
  const apuntes = [
    { fecha: "2027-10-08", titulo: "Produ X 73 PAX", tipo: "produccion", evento: "Produ X 73 PAX" },
    { fecha: "2027-10-10", titulo: "Boda por crear", tipo: "boda" },
  ];
  const nombres = (lista) => lista.map(e => e.nombre);
  const conCal = nombres(resumirParaOficina(archivo, "2027-01-01", apuntes));
  ok(!conCal.includes("Produ X"), `la checklist en blanco del apunte borrado ya no sale → ${JSON.stringify(conCal)}`);
  ok(conCal.includes("Produ X 73 PAX") && conCal.includes("Boda por crear"),
    "las que tienen su apunte (enlazado o por enlazar, por el título) siguen saliendo");
  ok(conCal.includes("Boda configurada") && conCal.includes("Boda de siempre"),
    "y una con datos de verdad, o hecha a mano, sale aunque no tenga apunte: no se esconde trabajo");
  ok(nombres(resumirParaOficina(archivo, "2027-01-01")).length === 5,
    "sin calendario leído (apuntes null) no se quita nada: no saber no es no haber");
  ok(!nombres(resumirParaOficina(archivo, "2027-01-01", [])).includes("Boda por crear"),
    "con el calendario leído y vacío, las checklists en blanco ya no tienen apunte");
  ok(sinApunteEnElCalendario("Produ X", archivo["Produ X"], apuntes) && !sinApunteEnElCalendario("Produ X", archivo["Produ X"], null),
    "sinApunteEnElCalendario: sí con calendario, nunca sin él");
}

// "Veo duplicados eventos, revisa bien qué pasa" (el dueño). El calendario crea la
// checklist en blanco con el título de la hoja; la oficina no la reconoce, manda "Es un
// evento nuevo" con el nombre escrito a su manera, y al aplicarlo salía otro evento.
console.log("\n══ Eventos repetidos en el archivo ══");
{
  const { mismoTitulo, parecenElMismo, repetidosDe, eventoParecido, blancaConGemela } = await import("../repetidos.js");
  const { resumirParaOficina } = await import("../formulario/envios.js");
  const HOJA = "BODA FULANITA Y MENGANO EN LA FINCA?";
  const archivo = {
    [HOJA]: { evento: "boda", fechaEvento: "2027-10-09", sinConfigurar: true },
    "Boda Fulanita Y Mengano": { evento: "boda", fechaEvento: "2027-10-09", sinConfigurar: false, ubicacion: "Finca" },
    "Boda Fulanita y Mengano": { evento: "boda", fechaEvento: "2027-10-10", sinConfigurar: false, ubicacion: "Finca" },
    "Boda Zutana": { evento: "boda", fechaEvento: "2027-10-10" },
    "Boda Zutana y Perengano": { evento: "boda", fechaEvento: "2027-12-10" },
    "Produ Fulanita y Mengano": { evento: "produccion", fechaEvento: "2027-10-09" },
  };
  ok(mismoTitulo("Boda Fulanita y Mengano", HOJA) && mismoTitulo("Boda Fulanita Y Mengano", "boda fulanita y mengano"),
    "el mismo título sin mayúsculas, o uno dentro del otro por palabras enteras");
  ok(!mismoTitulo("Boda", "Boda Zutana") && !mismoTitulo("Boda Fulana", "Boda Fulanita y Mengano"),
    "pero «Boda» a secas no casa con todas las bodas, ni una palabra a medias");
  ok(!parecenElMismo("Boda Zutana", archivo["Boda Zutana"], "Boda Zutana y Perengano", archivo["Boda Zutana y Perengano"]),
    "con dos meses de diferencia no es el mismo evento");
  ok(!parecenElMismo("Boda Fulanita Y Mengano", archivo["Boda Fulanita Y Mengano"], "Produ Fulanita y Mengano", archivo["Produ Fulanita y Mengano"]),
    "ni con otro tipo de evento");
  const rep = repetidosDe(archivo);
  ok(rep.get(HOJA)?.length === 2 && rep.get("Boda Fulanita y Mengano")?.length === 2 && !rep.has("Boda Zutana"),
    `los tres de Fulanita y Mengano se marcan como repetidos entre sí, y nada más → ${JSON.stringify([...rep.keys()])}`);
  ok(eventoParecido(archivo, "boda fulanita y mengano", { evento: "boda", fechaEvento: "2027-10-09" }) === "Boda Fulanita Y Mengano",
    "un envío «nuevo» se ofrece al que ya hay ese día, y antes al que tiene datos que al de en blanco");
  ok(eventoParecido({ [HOJA]: archivo[HOJA] }, "Boda Fulanita y Mengano", { evento: "boda", fechaEvento: "2027-10-10" }) === HOJA,
    "con un día de diferencia también se ofrece (la hoja y la oficina no siempre ponen el mismo día)");
  ok(eventoParecido(archivo, "Boda Perengano", { evento: "boda", fechaEvento: "2027-10-09" }) === null,
    "y si no se parece a ninguno, se crea como siempre");
  ok(blancaConGemela(HOJA, archivo[HOJA], archivo) && !blancaConGemela("Boda Fulanita y Mengano", archivo["Boda Fulanita y Mengano"], archivo),
    "la checklist en blanco con gemela con datos el mismo día sobra; una con datos nunca");
  const paraOficina = resumirParaOficina(archivo, "2027-01-01").map(e => e.nombre);
  ok(!paraOficina.includes(HOJA) && paraOficina.includes("Boda Fulanita Y Mengano") && paraOficina.includes("Boda Fulanita y Mengano"),
    `la oficina ya no ve la de en blanco; las dos con datos (días distintos) siguen, que la fecha buena la decide alguien → ${JSON.stringify(paraOficina)}`);
  const soloBlanca = { [HOJA]: archivo[HOJA], "Boda Fulanita y Mengano": archivo["Boda Fulanita y Mengano"] };
  ok(resumirParaOficina(soloBlanca, "2027-01-01").some(e => e.nombre === HOJA),
    "con la gemela a un día de diferencia, la de en blanco no se esconde: no se sabe cuál es el día bueno");
}

// ── Un evento "ya configurado" se rellena solo si vino de un envío anterior ───────
// El dueño avisó de un conflicto: la lista decía "Ya configurado" pero al entrar
// preguntaba todo de cero — la etiqueta hablaba de la CHECKLIST, no del formulario.
// Si ese evento se configuró aplicando un envío, App.jsx guarda las respuestas de
// aquella vez en `formularioRespuestas`; ahora viajan de vuelta (filtradas) para que
// el formulario se rellene solo. Si se configuró a mano en la app (sin pasar nunca
// por el formulario), no hay nada que traer — sigue preguntando todo, pero al menos
// ya no promete lo que no puede cumplir (ver el texto distinto en Formulario.jsx).
console.log("\n══ 'respuestasPrevias': el formulario se rellena solo si ya se aplicó un envío ══");
{
  const { resumirParaOficina, respuestasParaOficina } = await import("../formulario/envios.js");

  // Filtro puro: qué pasa y qué se queda fuera
  const filtradas = respuestasParaOficina({
    tipo: "boda", nombreYsitio: {}, cuando: {}, // ya viajan sueltos (nombre/fecha/sitio/tipo)
    adultos: 120, ninos: 5, menu: ["paella"], entrante: ["individual"],
    comprar: "una escalera", alergias: "1 celíaco", notas: "llamar antes",
    menu_comentario: "sin cebolla", imprimirMenuArchivo: "data:image/png;base64,AAAA",
  });
  ok(filtradas.adultos === 120 && filtradas.ninos === 5 && JSON.stringify(filtradas.menu) === '["paella"]'
     && JSON.stringify(filtradas.entrante) === '["individual"]',
    `las respuestas de verdad se quedan → ${JSON.stringify(filtradas)}`);
  ok(!("tipo" in filtradas) && !("nombreYsitio" in filtradas) && !("cuando" in filtradas),
    "lo que ya viaja suelto (tipo/nombre/sitio/fecha) no se duplica aquí");
  ok(!("comprar" in filtradas) && !("alergias" in filtradas) && !("notas" in filtradas),
    "el texto libre (comprar/alergias/notas) se queda fuera: puede llevar cualquier cosa");
  ok(!("menu_comentario" in filtradas) && !("imprimirMenuArchivo" in filtradas),
    "los comentarios por pregunta y los archivos subidos tampoco viajan de vuelta");

  ok(respuestasParaOficina(null) === null && respuestasParaOficina(undefined) === null,
    "sin respuestas guardadas, no hay nada que filtrar");
  ok(respuestasParaOficina({ comprar: "algo", notas: "algo" }) === null,
    "si tras filtrar no queda nada de verdad, se manda null, no un objeto vacío");
  ok(respuestasParaOficina({ notasLargas: "x".repeat(30_000) }) === null,
    "y si lo que queda pesa demasiado (tope de 20 KB), tampoco se manda: mejor eso que reventar publico/{codigo}");

  // Integrado en resumirParaOficina: solo los eventos con formularioRespuestas llevan
  // respuestasPrevias; los configurados a mano (sin ese campo) no la llevan
  const eventos = {
    "Boda con envío aplicado": {
      pax: 120, fechaEvento: "2027-08-11", sinConfigurar: false,
      formularioRespuestas: { adultos: 120, menu: ["paella"], comprar: "no repetir esto" },
    },
    "Boda a mano": { pax: 80, fechaEvento: "2027-08-12", sinConfigurar: false },
  };
  const lista = resumirParaOficina(eventos, "2027-01-01");
  const conEnvio = lista.find(e => e.nombre === "Boda con envío aplicado");
  const aMano = lista.find(e => e.nombre === "Boda a mano");
  ok(!!conEnvio.respuestasPrevias && conEnvio.respuestasPrevias.adultos === 120,
    `el evento configurado por un envío trae sus respuestas → ${JSON.stringify(conEnvio.respuestasPrevias)}`);
  ok(!("comprar" in conEnvio.respuestasPrevias),
    "filtradas también aquí: \"no repetir esto\" (comprar) no debería aparecer");
  ok(aMano.respuestasPrevias === undefined,
    "el configurado a mano, sin formularioRespuestas, no lleva la clave ni vacía");
  ok(!("pax" in conEnvio) && !("pax" in aMano),
    "y lo que la checklist calcula por su cuenta (pax del evento, no de un envío) sigue sin viajar aquí");
}

// ── "Ya mandaste esto" — mismo buscador para el repaso y la lista de elegir evento ──
// Antes cada pantalla comparaba nombres a su manera, con el mismo código repetido dos
// veces. Ahora las dos llaman a buscarEnvioPorNombre: si el emparejamiento cambia (por
// ejemplo, a tener en cuenta acentos) solo hay que tocarlo una vez.
console.log("\n══ buscarEnvioPorNombre: sin mayúsculas ni espacios de sobra ══");
{
  const { buscarEnvioPorNombre } = await import("../formulario/mios.js");
  const mios = [
    { id: "a1", eventoDestino: "Boda Ana", nombre: "Boda Ana", enviado: 1 },
    { id: "a2", eventoDestino: "", nombre: "Cumple Marta", enviado: 2 },
  ];
  ok(buscarEnvioPorNombre(mios, "Boda Ana")?.id === "a1",
    "encuentra por eventoDestino");
  ok(buscarEnvioPorNombre(mios, "  boda ana  ")?.id === "a1",
    "sin fijarse en mayúsculas ni espacios de sobra");
  ok(buscarEnvioPorNombre(mios, "Cumple Marta")?.id === "a2",
    "y si no hay eventoDestino, cae al nombre");
  ok(buscarEnvioPorNombre(mios, "Boda Que No Existe") === null,
    "nada si no hay envío con ese nombre");
  ok(buscarEnvioPorNombre(mios, "") === null && buscarEnvioPorNombre(mios, undefined) === null,
    "y sin nombre que buscar, tampoco hay falso positivo");

  // La "Comida de empresa" de cada año se llama igual: con fecha, el envío del año
  // pasado no cuenta como ya mandado para el de este
  const anuales = [{ id: "c25", eventoDestino: "Comida Empresa", nombre: "Comida Empresa", fecha: "2025-12-12", enviado: 1 }];
  ok(buscarEnvioPorNombre(anuales, "Comida Empresa", "2026-12-12") === null,
    "mismo nombre en otra fecha: no es el mismo envío");
  ok(buscarEnvioPorNombre(anuales, "Comida Empresa", "2025-12-12")?.id === "c25"
    && buscarEnvioPorNombre(anuales, "Comida Empresa")?.id === "c25"
    && buscarEnvioPorNombre([{ ...anuales[0], fecha: "" }], "Comida Empresa", "2026-12-12")?.id === "c25",
    "en su fecha sí, y sin fecha por alguno de los dos lados se sigue mirando solo el nombre");
}

// ── Corregir un envío: solo se manda otro si de verdad ya no se puede corregir ──────
// Un corte de red caía en el mismo hueco que "logística ya lo revisó": se mandaba un
// envío nuevo (duplicado) y se decía, en falso, que ya estaba revisado.
console.log("\n══ noSePuedeCorregir: revisado o borrado sí, la red no ══");
{
  const { noSePuedeCorregir } = await import("../formulario/envios.js");
  ok(noSePuedeCorregir({ code: "permission-denied" }) && noSePuedeCorregir({ code: "not-found" }),
    "revisado (las reglas lo niegan) o borrado de la bandeja: se manda uno nuevo");
  ok(!noSePuedeCorregir({ code: "unavailable" }) && !noSePuedeCorregir({ code: "deadline-exceeded" })
    && !noSePuedeCorregir(new Error("sin-nube")) && !noSePuedeCorregir(undefined),
    "un corte o la nube sin conectar: error y se reintenta el mismo");
}

// ── Flores y minutas: no son material, son un sitio y un día ──────────────────
// No se cargan del almacén: alguien tiene que ir a por ellas. Si no acaban en las
// recogidas con su fecha, no avisa nadie y el día del evento no están.
console.log("\n══ Flores y minutas → recogidas ══");
{
  const { recogidasDelEnvio, resumirEnvio, archivosDelEnvio } = await import("../formulario/preguntas.js");

  const r = recogidasDelEnvio({
    tipo: "boda", flores: "si", floresQuien: "Floristería Mar", floresFecha: "2027-08-10",
    minutas: "si", minutasQuien: "Imprenta Ruiz", minutasFecha: "2027-08-09",
  });
  ok(r.length === 2 && r[0].concepto === "Flores (Floristería Mar)" && r[0].fecha === "2027-08-10",
    `las flores van con su sitio y su día → ${JSON.stringify(r[0])}`);
  ok(r[1].concepto === "Minutas (Imprenta Ruiz)" && r[1].fecha === "2027-08-09",
    `y las minutas igual → ${JSON.stringify(r[1])}`);
  ok(!r.some(x => x.auto),
    "no son automáticas: se portan como una recogida escrita a mano y nada las quita sola");

  ok(recogidasDelEnvio({ flores: "no", minutas: "no" }).length === 0,
    "si no llevan, no se crea ninguna recogida");
  ok(recogidasDelEnvio({}).length === 0,
    "y si no lo han contestado, tampoco se inventa nada");
  const sinQuien = recogidasDelEnvio({ flores: "si", floresFecha: "2027-08-10" });
  ok(sinQuien[0].concepto === "Flores",
    `sin saber a quién, la recogida se crea igual → "${sinQuien[0].concepto}"`);

  // En la bandeja se leen con su sitio y su día, no como un "Sí" pelado
  const fila = resumirEnvio({
    tipo: "boda", flores: "si", floresQuien: "Floristería Mar", floresFecha: "2027-08-10",
  }).find(f => f.id === "flores");
  ok(/Floristería Mar/.test(fila.respuesta) && /ago/.test(fila.respuesta),
    `y se leen enteras en la bandeja → "${fila.respuesta}"`);

  // Minutas en todos los eventos menos en rodaje; flores en todos
  const ids = (tipo) => resumirEnvio({ tipo }).map(f => f.id);
  ok(ids("produccion").includes("flores") && !ids("produccion").includes("minutas"),
    "en un rodaje se preguntan las flores pero no las minutas");
  ok(ids("cumpleanos").includes("minutas") && ids("boda").includes("minutas"),
    "y las minutas se preguntan en el resto de eventos");

  // Lo que hay que imprimir, solo en rodaje
  ok(ids("produccion").includes("imprimirMenu") && ids("produccion").includes("etiquetas"),
    "en un rodaje se pregunta por el menú a imprimir y por las etiquetas");
  ok(!ids("boda").includes("imprimirMenu"),
    "y en una boda no se pregunta nada de imprimir");

  const conArchivo = archivosDelEnvio({
    imprimirMenu: "si",
    imprimirMenuArchivo: { nombre: "menu.jpg", tipo: "image/jpeg", datos: "data:image/jpeg;base64,AAAA", peso: 1234 },
  });
  ok(conArchivo.length === 1 && conArchivo[0].etiqueta === "Menú para imprimir",
    `el archivo adjunto llega a la bandeja → ${conArchivo[0].archivo.nombre}`);
  ok(archivosDelEnvio({ imprimirMenu: "si" }).length === 0,
    "y decir que sí sin adjuntar nada no inventa un archivo vacío");
}

// ── Carpas: se pregunta el número, no si hay sombra ───────────────────────────
// Preguntar "¿hay sombra?" es preguntar por el problema; lo que hay que cargar es un
// número de carpas. Se propone el que sale de la gente y se puede cambiar, y lo que
// pase de las 8 del almacén se alquila solo.
console.log("\n══ Cuántas carpas y cuántas alquilar ══");
{
  const { carpasRecomendadas, carpasPorAlquilar, paxDelDiaGrande, CARPAS_EN_ALMACEN } = await import("../carpas.js");
  const { aRespuestasDeLaApp, resumirEnvio, opcionesDe, PREGUNTAS, preguntasDe } = await import("../formulario/preguntas.js");

  ok(carpasRecomendadas(40) === 6, `40 pax → 6 carpas (4 de comer + buffet + camión): ${carpasRecomendadas(40)}`);
  ok(carpasRecomendadas(12) === 3, `12 pax → 3: ${carpasRecomendadas(12)}`);
  ok(carpasRecomendadas(0) === 3, "sin gente puesta se propone el mínimo, no cero");
  ok(carpasPorAlquilar(11) === 3 && carpasPorAlquilar(6) === 0,
    `de 11 hay que alquilar 3, y de 6 ninguna (almacén: ${CARPAS_EN_ALMACEN})`);
  ok(paxDelDiaGrande(["12", "17", "12"]) === 17,
    "manda el día de más gente: las carpas se montan una vez y se quedan");

  const pocas = aRespuestasDeLaApp({ tipo: "produccion", dias: [30], carpas: "si", numCarpas: 5 });
  ok(pocas.llevaCarpas === true && pocas.numCarpas === 5 && pocas.alquilaCarpas === false,
    "5 carpas caben en el almacén: no se alquila ninguna");
  const muchas = aRespuestasDeLaApp({ tipo: "produccion", dias: [120], carpas: "si", numCarpas: 12 });
  ok(muchas.alquilaCarpas === true,
    "12 no caben: se marca el alquiler solo, sin preguntarlo aparte");
  const ninguna = aRespuestasDeLaApp({ tipo: "produccion", dias: [30], carpas: "no" });
  ok(ninguna.llevaCarpas === false && ninguna.numCarpas === undefined,
    "y si no hacen falta, no se lleva ninguna");

  // Las carpas dejaron de ser solo de producción: la misma pregunta, contestada en
  // una boda, tiene que volcarse igual (antes vivía dentro del "if produccion" y no
  // se leía nunca fuera de ahí).
  const bodaConCarpas = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, carpas: "si", numCarpas: 3 });
  ok(bodaConCarpas.llevaCarpas === true && bodaConCarpas.numCarpas === 3,
    "una boda que contesta carpas también las guarda");

  // Parabanes: mismo patrón que carpas pero sin cuenta propia — el número, si lo hay,
  // se guarda tal cual.
  const conParabanes = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, parabanes: "si", numParabanes: 3 });
  ok(conParabanes.llevaParabanes === true && conParabanes.numParabanes === 3,
    "contestar que sí, con número, guarda los dos campos");
  const sinNumeroParabanes = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, parabanes: "si" });
  ok(sinNumeroParabanes.llevaParabanes === true && sinNumeroParabanes.numParabanes === undefined,
    "sí pero sin número: se queda sin número, no se inventa uno");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).llevaParabanes === undefined,
    "sin contestar, no se toca");

  // "¿Cómo se come?" también en producción: buildChecklistProduccion ya sabía ocultar
  // platos/hondos/metálicos con soloBandeja, pero nadie podía contestarlo desde el
  // formulario para un rodaje. El ratio de camareros (paxPorCamarero) NO se toca aquí:
  // producción tiene el suyo propio (leerRatios().produccion), y el 25/12 de un
  // banquete sentado no pinta nada en un rodaje.
  ok(preguntasDe("produccion", {}).some(p => p.id === "servicio"),
    "la pregunta ahora también sale en un rodaje");
  const produBandeja = aRespuestasDeLaApp({ tipo: "produccion", dias: [30], servicio: "bandeja" });
  ok(produBandeja.soloBandeja === true && produBandeja.paxPorCamarero === undefined,
    "en producción activa soloBandeja pero no toca el ratio de camareros");
  const produSentados = aRespuestasDeLaApp({ tipo: "produccion", dias: [30], servicio: "sentados" });
  ok(produSentados.soloBandeja === false,
    "y \"sentados\" lo deja en false, no sin contestar");
  const bodaBandeja = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, servicio: "bandeja" });
  ok(bodaBandeja.soloBandeja === true && bodaBandeja.paxPorCamarero === 25,
    "en una boda sigue ajustando también el ratio de camareros, como siempre");

  // Mesas calientes: antes se cargaban solas en producción y en el resto ni existían
  // ni se preguntaban.
  const conMesasCalientes = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, mesasCalientes: "si" });
  ok(conMesasCalientes.llevaMesasCalientes === true, "contestar que sí lo guarda");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, mesasCalientes: "no" }).llevaMesasCalientes === false,
    "y que no, también");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).llevaMesasCalientes === undefined,
    "sin contestar, no se toca (se queda con lo que ya tuviera el evento)");

  // Gastros: "auto" no manda ningún número (se queda con el mínimo de serie que pone
  // el builder), "otros" con número sí manda.
  const gastrosAuto = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, cuantosGastros: "auto" });
  ok(gastrosAuto.numGastros === 0, `"los de siempre" no fuerza ningún número (${gastrosAuto.numGastros})`);
  const gastrosOtros = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, cuantosGastros: "otros", numGastros: 6 });
  ok(gastrosOtros.numGastros === 6, "otro número sí se guarda");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).numGastros === undefined,
    "sin contestar, no se toca");

  // Hielo: antes se cargaba siempre, sin preguntar
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, hielo: "si" }).llevaHielo === true,
    "contestar que sí lo guarda");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, hielo: "no" }).llevaHielo === false,
    "y que no hace falta, también");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).llevaHielo === undefined,
    "sin contestar, no se toca (se queda con lo que ya tuviera el evento)");

  // Con congelador no hace falta ni preguntar: no tiene sentido llevarlo y no
  // querer hielo, así que la pregunta solo sale sin congelador.
  ok(preguntasDe("boda", { congelador: "No lleva" }).some(p => p.id === "hielo"),
    "sin congelador, sí se pregunta");
  ok(!preguntasDe("boda", { congelador: "Mediana" }).some(p => p.id === "hielo"),
    "con congelador mediano, no se pregunta");
  ok(!preguntasDe("boda", { congelador: "Grande" }).some(p => p.id === "hielo"),
    "ni con uno grande");
  ok(!preguntasDe("boda", {}).some(p => p.id === "hielo"),
    "y sin contestar todavía lo del congelador, tampoco (por defecto no se muestra hasta saberlo)");

  // Cristalería y bebida aparte: solo tienen sentido SIN barra libre — con cóctel o
  // copas la respuesta es obvia (Gula pone las dos), así que se preguntan solo cuando
  // ni cóctel ni copas tienen horas.
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, cristaleria: "si" }).llevaCristaleria === true,
    "contestar que sí lo guarda");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, cristaleria: "no" }).llevaCristaleria === false,
    "y que no hace falta, también");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).llevaCristaleria === undefined,
    "sin contestar, no se toca (se queda con lo que ya tuviera el evento)");
  ok(preguntasDe("boda", { coctel: 0, copas: 0 }).some(p => p.id === "cristaleria"),
    "se pregunta si cóctel y copas están a 0 horas");
  ok(preguntasDe("boda", {}).some(p => p.id === "cristaleria"),
    "y si cóctel/copas no se han contestado todavía");
  ok(!preguntasDe("boda", { coctel: 2, copas: 0 }).some(p => p.id === "cristaleria"),
    "pero no si hay barra de cóctel: la trae Gula seguro");
  ok(!preguntasDe("boda", { coctel: 0, copas: 3 }).some(p => p.id === "cristaleria"),
    "ni si hay barra de copas");
  ok(!preguntasDe("produccion", {}).some(p => p.id === "cristaleria"),
    "en un rodaje no se pregunta: no lleva cristalería de mesa");

  // Bebida aparte: mismo patrón de si: que cristalería, y solo tiene sentido cuando
  // hay barra en el evento (CON_BARRA) sin horas de cóctel/copas puestas.
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, bebidaAparte: "si" }).llevaBebida === false,
    "el cliente trae la bebida: no se calcula");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, bebidaAparte: "no" }).llevaBebida === true,
    "la sirve Gula: se calcula como siempre");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).llevaBebida === undefined,
    "sin contestar, no se toca");
  ok(preguntasDe("boda", { coctel: 0, copas: 0 }).some(p => p.id === "bebidaAparte"),
    "se pregunta sin barra libre");
  ok(!preguntasDe("boda", { coctel: 2, copas: 0 }).some(p => p.id === "bebidaAparte"),
    "no se pregunta con barra de cóctel");
  ok(!preguntasDe("boda", { coctel: 0, copas: 3 }).some(p => p.id === "bebidaAparte"),
    "ni con barra de copas");
  ok(!preguntasDe("produccion", {}).some(p => p.id === "bebidaAparte"),
    "en un rodaje no se pregunta");

  // Mesas altas: por nº de barras en vez de una fórmula fija por pax. Se pregunta
  // SIEMPRE (a diferencia de bebidaAparte/cristaleria): con barra de verdad calcula
  // las mesas de la barra; sin barra, checklist-generadores.js igual las calcula si
  // se contesta aquí — es lo que necesitaba un evento con bebida aparte que aun así
  // lleva mesas altas (caso real: sin barra ni de cóctel ni de copas).
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, numBarras: 1 }).numBarras === 1,
    "1 barra se guarda tal cual");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, numBarras: 2 }).numBarras === 2,
    "2 barras también");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, numBarras: "otras", numBarrasOtras: 5 }).numBarras === 5,
    "\"otro número\" manda el número escrito, no el texto \"otras\"");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90 }).numBarras === undefined,
    "sin contestar, no se toca (se queda con lo que ya tuviera el evento)");
  ok(preguntasDe("boda", { coctel: 0, copas: 0 }).some(p => p.id === "numBarras"),
    "se pregunta aunque cóctel y copas estén a 0 horas: puede que igual lleve mesas altas");
  ok(preguntasDe("boda", {}).some(p => p.id === "numBarras"),
    "y aunque cóctel/copas no se hayan contestado todavía");
  ok(preguntasDe("boda", { coctel: 2, copas: 0 }).some(p => p.id === "numBarras"),
    "y con cóctel puesto, claro que también");
  ok(!preguntasDe("produccion", { coctel: 2 }).some(p => p.id === "numBarras"),
    "en un rodaje no se pregunta: no lleva \"Mesa alta\" en su checklist");

  // Lo que ya no se pregunta en un rodaje
  const ids = resumirEnvio({ tipo: "produccion" }).map(f => f.id);
  ok(!ids.includes("sombra") && !ids.includes("carpasAlquiler"),
    "ya no se pregunta por la sombra ni si se alquilan: lo dice el número");
  ok(!ids.includes("extras"),
    "y sin chill out ni palomitera no queda nada que preguntar de lo presupuestado: esa pantalla no sale");
  ok(resumirEnvio({ tipo: "boda" }).some(f => f.id === "extras"),
    "pero en una boda esa pregunta sigue estando");

  // Jamonero: vivía en "¿Qué lleva el menú?" junto a la paella, pero no es comida —
  // es un servicio que se presupuesta, así que se movió a "extras", con el desayuno
  // (con quien comparte fórmula: los dos suman platos extra de postre).
  const extrasPregunta = PREGUNTAS.find(p => p.id === "extras");
  ok(opcionesDe(extrasPregunta, "boda").some(o => o.valor === "jamonero"),
    "el jamonero se ofrece en \"extras\" para una boda");
  ok(opcionesDe(extrasPregunta, "produccion").every(o => o.valor !== "jamonero"),
    "pero no en un rodaje, igual que antes en \"menu\"");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, extras: ["jamonero"] }).llevaJamonero === true,
    "marcarlo en extras lo guarda");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, menu: ["jamonero"] }).llevaJamonero === undefined,
    "marcarlo por error en \"menu\" (que ya no lo ofrece) no hace nada: no hay opción con ese valor ahí");

  // "Primero + segundo" (antes "Dos platos principales") sigue doblando el plato
  // en toda la checklist (dobleServicio, sin tocar). Lo que YA NO hace es doblar
  // cubiertos/cristalería a ciegas: eso ahora lo decide la pregunta de seguimiento
  // "queDobla" — el valor que guarda ("dosPlatos") no se ha tocado.
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, menu: ["dosPlatos"] }).dobleServicio === true,
    "marcarlo sigue doblando el servicio (el plato), con el texto nuevo");
  const menuPregunta = PREGUNTAS.find(p => p.id === "menu");
  ok(/primero \+ segundo/i.test(opcionesDe(menuPregunta, "boda").find(o => o.valor === "dosPlatos").texto),
    "la opción se llama \"Primero + segundo\", no \"Dos platos principales\"");

  // "queDobla": solo sale si se marcó "primero + segundo", con cubiertos premarcados
  // (lo normal) y cristalería sin marcar (no suele doblar, se rellena la misma copa).
  ok(!preguntasDe("boda", { menu: ["paella"] }).some(p => p.id === "queDobla"),
    "sin marcar primero+segundo, no se pregunta qué dobla");
  ok(preguntasDe("boda", { menu: ["dosPlatos"] }).some(p => p.id === "queDobla"),
    "marcando primero+segundo, sí se pregunta");
  const queDoblaPregunta = PREGUNTAS.find(p => p.id === "queDobla");
  ok(JSON.stringify(queDoblaPregunta.porDefecto) === JSON.stringify(["tenedor", "cuchillo", "cuchara"]),
    "por defecto vienen marcados los cubiertos, no la cristalería");

  const conDefecto = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, menu: ["dosPlatos"], queDobla: ["tenedor", "cuchillo", "cuchara"] });
  ok(conDefecto.dobleTenedor === true && conDefecto.dobleCuchillo === true && conDefecto.dobleCuchara === true,
    "marcados los tres cubiertos, los tres doblan");
  ok(conDefecto.dobleVino === false && conDefecto.dobleAgua === false && conDefecto.dobleCava === false,
    "y sin marcar cristalería, ninguna dobla");

  const soloTenedorYVino = aRespuestasDeLaApp({ tipo: "boda", adultos: 90, menu: ["dosPlatos"], queDobla: ["tenedor", "vino"] });
  ok(soloTenedorYVino.dobleTenedor === true && soloTenedorYVino.dobleCuchillo === false && soloTenedorYVino.dobleCuchara === false,
    "granular de verdad: solo el tenedor dobla, no los otros dos cubiertos");
  ok(soloTenedorYVino.dobleVino === true && soloTenedorYVino.dobleAgua === false && soloTenedorYVino.dobleCava === false,
    "y de la cristalería, solo el vino, si es lo único marcado");

  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 90, menu: ["dosPlatos"] }).dobleTenedor === undefined,
    "sin contestar queDobla todavía (aunque se marcara primero+segundo), no se toca: cae al dobleServicio de siempre");
}

// ── A quién se avisa por WhatsApp ─────────────────────────────────────────────
// El aviso dentro de la app solo salta si la app está abierta. Desde la bandeja se
// puede avisar por WhatsApp con todo cerrado, y por eso los números tienen que
// quedar limpios: WhatsApp no traga espacios, guiones ni el "+".
console.log("\n══ Avisos por WhatsApp ══");
{
  const { limpiarAvisos } = await import("../formulario/envios.js");
  const l = limpiarAvisos([{ nombre: "  Raúl · Jefe de logística ", tel: "+34 600 11 22 33" }]);
  // Número INVENTADO a propósito: el repositorio es público. Los de verdad viven
  // en Firestore, puestos una vez desde la app.
  ok(l[0].tel === "34600112233", `el número se limpia para el enlace → ${l[0].tel}`);
  ok(l[0].nombre === "Raúl · Jefe de logística", "y el nombre se queda sin espacios de más");
  ok(limpiarAvisos([{ nombre: "Sin número", tel: "" }]).length === 0,
    "un contacto sin número no viaja: sería un botón que no lleva a ningún sitio");
  ok(limpiarAvisos([{ nombre: "Corto", tel: "123" }]).length === 0,
    "y un número imposible tampoco");
  ok(limpiarAvisos(Array.from({ length: 12 }, (_, i) => ({ nombre: `N${i}`, tel: "34600111222" }))).length === 6,
    "como mucho 6, que si no cada envío de la bandeja es una fila de botones");
  ok(limpiarAvisos(null).length === 0 && limpiarAvisos(undefined).length === 0,
    "sin nadie configurado no falla: simplemente no sale el botón");
}

// ── Qué han cambiado, no que hayan cambiado algo ──────────────────────────────
// Cuando la oficina corrige un envío, lo útil es la diferencia: "120 → 140 adultos"
// se lee de un vistazo, "han cambiado algo" obliga a abrirlo y compararlo a mano.
console.log("\n══ La diferencia entre dos versiones de un envío ══");
{
  const { cambiosEntreRespuestas } = await import("../formulario/preguntas.js");
  const antes = { tipo: "boda", nombre: "Boda A", adultos: 120, ninos: 10, horno: "Grande", copas: 4 };
  const dif = cambiosEntreRespuestas(antes, { ...antes, adultos: 140, horno: "Ambos" });
  ok(dif.length === 2, `solo salen las que han cambiado (${dif.length})`);
  const gente = dif.find(c => c.id === "gente");
  ok(gente.antes.includes("120") && gente.ahora.includes("140"),
    `y se leen en palabras → "${gente.antes} → ${gente.ahora}"`);
  ok(dif.some(c => c.id === "horno" && c.ahora === "Los dos"),
    "también las de elegir, con el texto de la opción y no su código");
  ok(cambiosEntreRespuestas(antes, antes).length === 0,
    "si no ha cambiado nada, no se dice nada");
  ok(cambiosEntreRespuestas({}, {}).length === 0,
    "y con envíos vacíos no revienta");
}

// ── Lo que no se puede dejar en blanco ────────────────────────────────────────
// El nombre y el día no son "un dato más": sin nombre logística recibe un "Evento
// sin nombre" y no sabe de qué le hablan, y sin día no se pueden calcular las
// recogidas (flores, minutas, alquileres), que es lo que hace que alguien vaya a
// buscarlas a tiempo.
console.log("\n══ Elegir otro evento no arrastra las respuestas del anterior ══");
{
  // "Ya no hace las preguntas correctas según el tipo de evento" (el dueño): con un
  // borrador de una boda a medias, elegir una producción de la lista la empezaba con el
  // cóctel, las sillas y la gente de la boda.
  const { respuestasAlElegir, preguntasDe } = await import("../formulario/preguntas.js");
  const borrador = { tipo: "boda", nombre: "Boda A", coctel: 2, copas: 4, sillas: "Dealde", adultos: 120 };
  const produ = { nombre: "Produ B", tipo: "produccion", sitio: "Nave", fecha: "2027-08-11" };
  const r = respuestasAlElegir(produ, borrador, "Boda A");
  ok(r.tipo === "produccion" && r.nombre === "Produ B" && r.coctel === undefined && r.sillas === undefined && r.adultos === undefined,
    `otro evento empieza sin las respuestas del anterior → ${JSON.stringify(r)}`);
  const ids = preguntasDe(r.tipo, r).map(p => p.id);
  ok(ids.includes("dias") && ids.includes("generador") && !ids.includes("coctel"),
    "y con las preguntas de su tipo: días y generador de la producción, no el cóctel de la boda");
  const mismo = respuestasAlElegir({ nombre: "Boda A", tipo: "boda", sitio: "", fecha: "2027-09-01" }, borrador, "Boda A");
  ok(mismo.coctel === 2 && mismo.sillas === "Dealde", "el mismo evento sigue con lo que ya llevaba contestado");
  const conPrevias = respuestasAlElegir({ ...produ, respuestasPrevias: { carpas: "no", tipo: "boda" } }, borrador, "Boda A");
  ok(conPrevias.carpas === "no" && conPrevias.tipo === "produccion" && conPrevias.coctel === undefined,
    "y uno ya configurado trae lo suyo, con el tipo del evento y nada del borrador");
}

console.log("\n══ Lo obligatorio del formulario ══");
{
  const { respuestasQueFaltan, preguntasDe } = await import("../formulario/preguntas.js");
  const vacio = respuestasQueFaltan({ tipo: "boda" }).map(f => f.id);
  ok(vacio.includes("nombreYsitio") && vacio.includes("cuando"),
    `sin nombre ni día se avisa de las dos → ${JSON.stringify(vacio)}`);
  ok(respuestasQueFaltan({ tipo: "boda", nombre: "Boda A", fecha: "2027-08-11" }).length === 0,
    "con nombre y día no falta nada");
  ok(respuestasQueFaltan({ tipo: "boda", nombre: "   ", fecha: "2027-08-11" }).length === 1,
    "un nombre de solo espacios no cuenta como nombre");
  ok(respuestasQueFaltan({ tipo: "produccion", nombre: "Rodaje", fecha: "2027-08-11" }).length === 0,
    "y en un rodaje pide lo mismo, ni más ni menos");

  // Y esas dos preguntas ya no ofrecen "No lo sé": sería una salida a un callejón
  const dela = (id, tipo) => preguntasDe(tipo, {}).find(p => p.id === id);
  ok(dela("nombreYsitio", "boda").noSe === false && dela("cuando", "boda").noSe === false,
    "no se puede contestar \"no lo sé\" al nombre ni al día");
  ok(dela("horno", "boda").noSe !== false,
    "pero al resto sí: una respuesta en blanco sigue siendo información buena");

  // Las sillas se preguntan en TODOS los tipos, rodaje incluido. Antes el rodaje se
  // saltaba la pregunta y al aplicar el envío forzaba "Nuestras", así que pisaba el
  // alquiler que hubiera puesto en la app y se llevaba por delante su recogida.
  for (const tipo of ["boda", "comunion", "corporativo", "cumpleanos", "produccion"]) {
    ok(!!dela("sillas", tipo), `en ${tipo} se pregunta quién pone las sillas`);
  }
}

// ── Manteles: la app pone cuántos, la oficina de qué color ────────────────────
// Lo importante es que el reparto SUME el total calculado: si cargara el número
// completo de cada color, se iría el doble de manteles en el camión.
console.log("\n══ Color de los manteles ══");
{
  const { repartoManteles, colorPorDefecto } = await import("../manteles.js");
  const { aRespuestasDeLaApp, opcionesDe, PREGUNTAS } = await import("../formulario/preguntas.js");

  ok(colorPorDefecto("boda") === "Beige" && colorPorDefecto("produccion") === "Negros",
    "sin elegir nada se carga lo de siempre: beige en salón, negros en rodaje");

  const uno = repartoManteles(11, "Negros");
  ok(uno.length === 1 && uno[0][0] === "Manteles negros" && uno[0][1] === "11",
    `un solo color lleva el total → ${JSON.stringify(uno)}`);

  const dos = repartoManteles(11, "Ambos", 50);
  const suma = dos.reduce((a, [, n]) => a + Number(n), 0);
  ok(suma === 11, `de los dos colores, la suma es el total calculado (${suma} de 11)`);
  ok(dos[0][0] === "Manteles beige" && dos[0][1] === "6" && dos[1][1] === "5",
    `y se reparte por el porcentaje → ${JSON.stringify(dos)}`);
  const setenta = repartoManteles(11, "Ambos", 70);
  ok(setenta[0][1] === "8" && setenta[1][1] === "3",
    `70% beige de 11 son 8 y 3 → ${JSON.stringify(setenta)}`);
  ok(repartoManteles(11, "Ambos", 100).length === 1,
    "al 100% no se carga una línea de cero del otro color");

  // Los nombres son los de siempre: el nombre ES la identidad del item, y cambiarlo
  // perdería las marcas de carga de los eventos que ya existen
  ok(repartoManteles(5, "Beige")[0][0] === "Manteles beige",
    "el nombre del item no cambia respecto a lo que ya había");

  const e = aRespuestasDeLaApp({
    tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100,
    manteles: "Ambos", porcentajeBeige: 70, estiloPlato: "Otro", estiloPlatoCual: "Pizarra",
  });
  ok(e.colorManteles === "Ambos" && e.porcentajeBeige === 70,
    "el color y el reparto viajan del formulario a la app");
  ok(e.estiloPlatoPrincipal === "Pizarra",
    `y un plato escrito a mano llega tal cual → "${e.estiloPlatoPrincipal}"`);
  const lista = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Verde" });
  ok(lista.estiloPlatoPrincipal === "Verde", "y uno de la lista, con su nombre exacto");
  const sinDecir = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Otro", estiloPlatoCual: "  " });
  ok(sinDecir.estiloPlatoPrincipal === undefined,
    "si eligen \"Otro\" y no escriben nada, no se pisa el plato que tuviera la app");

  // El de postre no se queda solo en blanco/verde/negro: azul y naranja son colores
  // reales que se piden (antes había que escribirlos siempre a mano en "Otro")
  const azul = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Verde", estiloPlatoPostre: "Azul" });
  ok(azul.estiloPlatoPostre === "Azul", "el plato de postre azul llega tal cual, sin pasar por \"Otro\"");
  const naranja = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Verde", estiloPlatoPostre: "Naranja" });
  ok(naranja.estiloPlatoPostre === "Naranja", "y el naranja igual");

  // Y el plato grande (relieve) también, para cuando el postre se sirve en el mismo
  // plato que el principal en vez de uno pequeño aparte.
  const relieve = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Verde", estiloPlatoPostre: "Relieve blanco" });
  ok(relieve.estiloPlatoPostre === "Relieve blanco", "el plato de postre \"Relieve blanco\" llega tal cual, sin pasar por \"Otro\"");
  ok(opcionesDe(PREGUNTAS.find(p => p.id === "estiloPlatoPostre"), "boda").some(o => o.valor === "Relieve blanco"),
    "y sale como botón rápido, igual que en el plato principal");

  // "Mismo que el principal": muchas veces el postre va en el MISMO plato grande que
  // el principal, no en uno pequeño aparte propio de postre — se copia el valor de
  // arriba en vez de obligar a repetirlo a mano o inventar un plato que no existe.
  const mismoQuePrincipal = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, estiloPlato: "Verde", estiloPlatoPostre: "Mismo que el principal" });
  ok(mismoQuePrincipal.estiloPlatoPostre === "Verde",
    `"Mismo que el principal" copia el estilo del plato principal → "${mismoQuePrincipal.estiloPlatoPostre}"`);
  const mismoConEscrito = aRespuestasDeLaApp({
    tipo: "boda", adultos: 100, estiloPlato: "Otro", estiloPlatoCual: "Pizarra", estiloPlatoPostre: "Mismo que el principal",
  });
  ok(mismoConEscrito.estiloPlatoPostre === "Pizarra",
    "y si el principal se escribió a mano, copia lo escrito, no la palabra \"Otro\"");
}

// ── Lo que hay que comprar ────────────────────────────────────────────────────
// El hielo no está en el almacén: alguien pasa a comprarlo. Va a Compras, que ya
// tiene su aviso, en vez de quedarse enterrado en las notas del evento.
console.log("\n══ Compras que trae el envío ══");
{
  const { comprasDelEnvio, resumirEnvio } = await import("../formulario/preguntas.js");
  const c = comprasDelEnvio({ comprar: "20 sacos de hielo\n· Hielo seco\n\n   \n- Limas" });
  ok(c.length === 3, `una línea, una compra (${c.length})`);
  ok(c[0].concepto === "20 sacos de hielo" && c[1].concepto === "Hielo seco" && c[2].concepto === "Limas",
    `y se limpian las viñetas y los huecos → ${JSON.stringify(c.map(x => x.concepto))}`);
  ok(c.every(x => x.comprado === false),
    "ninguna llega marcada como comprada: eso lo marca quien va a la tienda");
  ok(comprasDelEnvio({}).length === 0 && comprasDelEnvio({ comprar: "  " }).length === 0,
    "y sin nada que comprar no se inventa una línea vacía");

  // En la bandeja se lee sin abrir el envío, y las notas siguen siendo cosa aparte
  const filas = resumirEnvio({ tipo: "boda", comprar: "20 sacos de hielo\nHielo seco", notas: "Alergia al marisco" });
  ok(filas.find(f => f.id === "comprar").respuesta === "20 sacos de hielo · Hielo seco",
    "las compras se leen en una línea en la bandeja");
  ok(filas.find(f => f.id === "notas").respuesta === "Alergia al marisco",
    "y no se mezclan con las notas del evento");
}

// ── Notas del evento: se suman línea a línea, no se duplican ─────────────────
// El bug real: al reenviar un formulario corregido, la oficina no borra lo que ya
// había escrito, así que "nuevas" llega con una copia completa de "antes" dentro,
// más lo añadido. Comparar el bloque entero nunca detectaba esa inclusión (el texto
// viejo, más corto, no puede "contener" al nuevo, más largo) y todo se concatenaba
// otra vez → notas duplicadas → filas duplicadas en "Recordatorios del evento".
console.log("\n══ Notas del evento: se suman línea a línea, no se duplican ══");
{
  const { notasFusionadas } = await import("../formulario/preguntas.js");
  const antes = "Alergia al marisco\nLlamar antes de las 10h";
  const reenviadas = "Alergia al marisco\nLlamar antes de las 10h\nTraer 2 tronas extra";
  ok(notasFusionadas(antes, reenviadas) === "Alergia al marisco\nLlamar antes de las 10h\nTraer 2 tronas extra",
    "el reenvío con lo de siempre repetido no duplica nada, solo suma lo nuevo");

  ok(notasFusionadas("Alergia al marisco", "Sin gluten en la mesa 4") === "Alergia al marisco\nSin gluten en la mesa 4",
    "notas nuevas de verdad se añaden al final, sin tocar lo que ya había");

  const fusionadas = notasFusionadas(antes, reenviadas);
  ok(notasFusionadas(fusionadas, reenviadas) === fusionadas,
    "aplicar el mismo envío dos veces no cambia nada la segunda vez (idempotente)");

  ok(notasFusionadas("", "Primeras notas") === "Primeras notas", "sin notas antes, se queda solo lo nuevo");
  ok(notasFusionadas("Notas de siempre", "") === "Notas de siempre", "sin nada nuevo, se queda lo de antes");
  ok(notasFusionadas("Alergia al marisco", "ALERGIA AL MARISCO") === "Alergia al marisco",
    "la comparación ignora mayúsculas: no duplica por un cambio de caja");
}

// ── El armario caliente también es alquiler ───────────────────────────────────
// Se pide a Dealde: no basta con cargarlo en la checklist, hay que ir a buscarlo y
// devolverlo. Si no viaja en el envío, la app lo carga y nadie va a por él.
console.log("\n══ Armario caliente ══");
{
  const { aRespuestasDeLaApp, resumirEnvio } = await import("../formulario/preguntas.js");
  const { recogidasConAlquileres } = await import("../alquileres.js");

  const con = aRespuestasDeLaApp({ tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100, armarioCaliente: "si" });
  ok(con.llevaArmarioCaliente === true, "marcarlo llega a la app");
  const r = recogidasConAlquileres(con);
  ok(r.some(x => x.concepto === "Armario caliente (Dealde)" && x.fecha === "2027-08-10" && x.fechaDevolucion === "2027-08-12"),
    `y trae su recogida en Dealde con sus fechas → ${JSON.stringify(r.map(x => x.concepto))}`);

  const sin = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, armarioCaliente: "no" });
  ok(sin.llevaArmarioCaliente === false && recogidasConAlquileres(sin).length === 0,
    "decir que no lleva no crea ninguna recogida");
  ok(aRespuestasDeLaApp({ tipo: "boda", adultos: 100 }).llevaArmarioCaliente === undefined,
    "y si no lo contestan, se queda lo que tuviera la app");

  const ids = (t) => resumirEnvio({ tipo: t }).map(f => f.id);
  ok(ids("boda").includes("armarioCaliente") && ids("cumpleanos").includes("armarioCaliente"),
    "se pregunta en los eventos de salón");
  ok(!ids("produccion").includes("armarioCaliente"),
    "y no en un rodaje, que ahí no se lleva");
}

// ── Lo que se presupuesta aparte ──────────────────────────────────────────────
// Jarras, aguas pequeñas y cuántos barriles. Van dentro de "¿está presupuestado
// algo de esto?" y no en preguntas propias: son tres cosas que se marcan de un
// vistazo y el formulario ya tiene quince pantallas.
console.log("\n══ Jarras, aguas y barriles ══");
{
  const { aRespuestasDeLaApp, opcionesDe, preguntasDe, PREGUNTAS } = await import("../formulario/preguntas.js");
  const extras = PREGUNTAS.find(p => p.id === "extras");
  const ops = (t) => opcionesDe(extras, t).map(o => o.valor);

  ok(ops("boda").includes("jarras") && !ops("cumpleanos").includes("jarras"),
    "las jarras se ofrecen donde la app las tiene: no en cumpleaños ni en rodaje");
  // El interruptor real de la checklist (llevaAguasPequenas) no lo preguntaba nadie en
  // un banquete: se quedaba siempre apagado salvo que alguien se acordara de tocarlo a
  // mano en la app. En rodaje no hace falta: ahí van siempre, solo se pregunta el
  // envase (ver "Envase de las aguas pequeñas", debajo).
  // Ahora con la barra (barraLleva), no entre lo presupuestado: ver "La sección del cóctel"
  const deBarra = (t) => preguntasDe(t, {}).some(p => p.id === "barraLleva")
    && opcionesDe(PREGUNTAS.find(p => p.id === "barraLleva"), t).some(o => o.valor === "aguasPequenas");
  ok(deBarra("boda") && !deBarra("produccion") && !ops("boda").includes("aguasPequenas"),
    "las aguas pequeñas sí se preguntan, con la barra, para un banquete, pero no en rodaje");

  const e = aRespuestasDeLaApp({
    tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100,
    extras: ["barril50", "jarras", "aguasPequenas"], numBarriles: 3,
  });
  ok(e.tamanoBarril === "50L" && e.numBarriles === 3,
    `el barril lleva su tamaño y cuántos → ${e.tamanoBarril} ×${e.numBarriles}`);
  ok(e.llevaJarrasCristal === true, "y las jarras llegan marcadas");
  ok(e.llevaAguasPequenas === true, "y las aguas pequeñas activan el interruptor de la checklist");

  const sinBarril = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, extras: ["jarras"], numBarriles: 3 });
  ok(sinBarril.numBarriles === undefined,
    "sin barril marcado no se cuela un número de barriles");
  const nada = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, extras: [] });
  ok(nada.llevaJarrasCristal === false && nada.llevaAguasPequenas === false,
    "y decir que no hay nada presupuestado es una respuesta, no un hueco");
}

// ── Aguas pequeñas: en rodaje van siempre, lo que cambia es el envase ─────────
// La app tenía el interruptor al revés: lo ofrecía en los eventos de salón, cuando
// las cajas de 33cl son el agua de beber de todo el día en un rodaje.
console.log("\n══ Envase de las aguas pequeñas ══");
{
  const { aRespuestasDeLaApp, resumirEnvio } = await import("../formulario/preguntas.js");
  const e = aRespuestasDeLaApp({ tipo: "produccion", nombre: "R", fecha: "2027-08-11", dias: [30], aguaPequena: "Cartón" });
  ok(e.tipoAguaPequena === "Cartón", `el envase viaja a la app → ${e.tipoAguaPequena}`);
  ok(aRespuestasDeLaApp({ tipo: "produccion", dias: [30] }).tipoAguaPequena === undefined,
    "y sin contestar no se inventa: se queda como estaba");
  const ids = (t) => resumirEnvio({ tipo: t }).map(f => f.id);
  ok(ids("produccion").includes("aguaPequena") && !ids("boda").includes("aguaPequena"),
    "solo se pregunta en rodaje");
}

// ── Paella: cuántas y de qué tamaño ──────────────────────────────────────────
// El formulario preguntaba SI había paella pero ni la talla ni el número: la talla se
// quedaba en "Auto" y el número siempre salía de la gente (una cada 30). Con el mismo
// pax cocina puede querer dos medianas en vez de una grande, y eso arrastra paletas,
// trípodes, paravientos y bombonas.
console.log("\n══ Paella: cuántas y de qué tamaño ══");
{
  const { aRespuestasDeLaApp, resumirEnvio, resumirRespuesta, PREGUNTAS } = await import("../formulario/preguntas.js");
  const { calcPaella, paellasPorPax, tallaPorPax } = await import("../paella.js");

  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100, menu: ["paella"] };
  const puesto = aRespuestasDeLaApp({ ...base, tamanoPaella: "Mediana", cuantasPaellas: "otras", numPaellas: 3 });
  ok(puesto.tipoPaella === "Mediana" && puesto.numPaellas === 3,
    `la talla y el número viajan a la app → ${puesto.tipoPaella} × ${puesto.numPaellas}`);

  const auto = aRespuestasDeLaApp({ ...base, tamanoPaella: "Auto", cuantasPaellas: "auto" });
  ok(auto.tipoPaella === "Auto" && auto.numPaellas === 0,
    "y decir \"las que salgan según la gente\" es una respuesta: se escribe, no se deja a medias");

  const sinTocar = aRespuestasDeLaApp(base);
  ok(sinTocar.tipoPaella === undefined && sinTocar.numPaellas === undefined,
    "sin contestar no se inventa nada: el evento se queda como estaba");

  // Las dos preguntas solo aparecen si el menú lleva paella
  const ids = (r) => resumirEnvio(r).map(f => f.id);
  const conPaella = ids({ tipo: "boda", menu: ["paella"] });
  const sinPaella = ids({ tipo: "boda", menu: ["frito"] });
  ok(conPaella.includes("tamanoPaella") && conPaella.includes("cuantasPaellas"),
    "con paella en el menú se pregunta talla y número");
  ok(!sinPaella.includes("tamanoPaella") && !sinPaella.includes("cuantasPaellas"),
    "y sin paella no se pregunta ninguna de las dos");
  ok(ids({ tipo: "produccion", menu: ["paella"] }).includes("cuantasPaellas"),
    "en un rodaje también, que también se hace paella");

  // La cuenta es la misma en las dos puntas: un solo sitio, no dos que se separan
  ok(calcPaella(100, "Auto", 0).n === paellasPorPax(100) && paellasPorPax(100) === 4,
    `100 personas → ${paellasPorPax(100)} paellas (una cada 30)`);
  ok(calcPaella(100, "Auto", 0).talla === tallaPorPax(100) && tallaPorPax(100) === "grande",
    "y la talla que sale de la gente es la misma que propone el formulario");
  ok(calcPaella(100, "Mediana", 2).n === 2 && calcPaella(100, "Mediana", 2).talla === "mediana",
    "lo puesto a mano manda sobre la cuenta (2 medianas con 100 personas)");
  ok(calcPaella(100, "Auto", 0).n === 4,
    "y con el número en blanco se vuelve a la cuenta de siempre");

  // El repaso tiene que enseñar el número, no un "Otro número" pelado
  const pNum = PREGUNTAS.find(p => p.id === "cuantasPaellas");
  const resumen = resumirRespuesta(pNum, { ...base, cuantasPaellas: "otras", numPaellas: 3 }, "boda");
  ok(/3/.test(resumen), `el repaso enseña cuántas son → "${resumen}"`);
  const pCarpas = PREGUNTAS.find(p => p.id === "carpas");
  const resCarpas = resumirRespuesta(pCarpas, { tipo: "produccion", carpas: "si", numCarpas: 11 }, "produccion");
  ok(/11/.test(resCarpas), `y las carpas también, que se quedaban en "Sí" → "${resCarpas}"`);
}

// ── Frituras: cuántas sartenes parisiene ─────────────────────────────────────
// Se marcaba "Algo frito" y nada más: la app se quedaba en una sartén aunque hubiera
// tres frituras a la vez, y cada una arrastra su difusor, su trípode y su bombona.
//
// Al añadirlo salió un fallo que llevaba tiempo ahí: en las preguntas de MARCAR el
// número se guardaba siempre en "<valor>Numero" ignorando el campoNumero de la
// pregunta. Los barriles decían guardarse en numBarriles y se guardaban en
// barril30Numero, así que el número que escribían en oficina no llegaba nunca: la app
// recibía "barril de 30L" y cargaba uno.
console.log("\n══ Frituras y el número de las preguntas de marcar ══");
{
  const { aRespuestasDeLaApp, resumirEnvio, PREGUNTAS } = await import("../formulario/preguntas.js");

  const f = aRespuestasDeLaApp({ tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100, menu: ["frito"], numFrituras: 3 });
  ok(f.tieneFrituras === true && f.numFrituras === 3,
    `las sartenes parisiene viajan a la app → ${f.numFrituras}`);

  const sinFrito = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, menu: ["paella"], numFrituras: 3 });
  ok(sinFrito.tieneFrituras === false && sinFrito.numFrituras === undefined,
    "sin marcar frito no se cuela un número de sartenes");

  const soloMarca = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, menu: ["frito"] });
  ok(soloMarca.tieneFrituras === true && soloMarca.numFrituras === undefined,
    "y marcarlo sin decir cuántas deja el valor de la app, no un cero");

  // La pregunta declara dónde va el número, y ahí tiene que ir
  const menu = PREGUNTAS.find(p => p.id === "menu");
  const frito = menu.opciones.find(o => o.valor === "frito");
  ok(frito.conNumero && frito.campoNumero === "numFrituras",
    "la pregunta del menú pide el número y dice dónde guardarlo");

  // El fallo de los barriles: lo que escribían se perdía por el camino
  const b = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, extras: ["barril30"], numBarriles: 3 });
  ok(b.tamanoBarril === "30L" && b.numBarriles === 3,
    `y los barriles ya no pierden su número → ${b.tamanoBarril} × ${b.numBarriles}`);

  // Las que NO declaran campoNumero siguen guardando donde siempre: no se rompe nada
  const extras = PREGUNTAS.find(p => p.id === "extras");
  const chill = extras.opciones.find(o => o.valor === "chillout");
  ok(!chill.campoNumero, "el chill out no declara campoNumero: sigue en chilloutNumero");
  const c = aRespuestasDeLaApp({ tipo: "boda", adultos: 100, extras: ["chillout"], chilloutNumero: 2 });
  ok(c.llevaChillOut === true && c.numChillOut === 2,
    `y su número sigue llegando igual → ${c.numChillOut}`);

  ok(resumirEnvio({ tipo: "boda", menu: ["frito"], numFrituras: 3 }).some(f2 => /3/.test(f2.respuesta)),
    "el repaso enseña cuántas sartenes son antes de mandarlo");
}

// ── Tarta y alergias ─────────────────────────────────────────────────────────
// La mesa de la tarta y sus platos se cargaban SIEMPRE en boda y comunión, hubiera
// tarta o no; en un cumpleaños no se cargaba mesa ninguna, y es donde siempre la hay;
// y la pala y el cuchillo con los que se corta no se cargaban en ningún sitio.
//
// Las alergias vivían dentro del cajón de "algo que tener en cuenta", entre la petición
// del cliente y con quién hablar al llegar. Ahora tienen pantalla propia y salen las
// primeras y marcadas en las notas del evento, que es por donde llegan a la hoja, al
// Word y al texto de WhatsApp.
console.log("\n══ Tarta y alergias ══");
{
  const { aRespuestasDeLaApp, recogidasDelEnvio, resumirEnvio } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };

  ok(aRespuestasDeLaApp(base).llevaTarta === undefined,
    "sin contestar lo de la tarta no se toca: el evento se queda como estaba");
  ok(aRespuestasDeLaApp({ ...base, tarta: "si" }).llevaTarta === true,
    "decir que sí carga su mesa redonda, los platos, la pala y el cuchillo");
  ok(aRespuestasDeLaApp({ ...base, tarta: "no" }).llevaTarta === false,
    "y decir que no los quita");
  ok(recogidasDelEnvio({ tarta: "si" }).length === 0,
    "la tarta no crea recogida: solo dice si la hay");

  // Alergias: primero, marcadas, y sin pisar el resto de las notas
  const dos = aRespuestasDeLaApp({ ...base, alergias: "2 celíacos", notas: "Llamar a Marta al llegar" });
  ok(/^⚠️ ALERGIAS: 2 celíacos/.test(dos.notasEvento) && /Llamar a Marta/.test(dos.notasEvento),
    `las alergias van las primeras y las notas detrás → ${JSON.stringify(dos.notasEvento)}`);
  ok(aRespuestasDeLaApp({ ...base, alergias: "1 vegano" }).notasEvento === "⚠️ ALERGIAS: 1 vegano",
    "sin más notas, van solas");
  ok(aRespuestasDeLaApp({ ...base, notas: "Solo esto" }).notasEvento === "Solo esto",
    "y sin alergias no se cuela ningún aviso vacío");
  ok(aRespuestasDeLaApp(base).notasEvento === undefined,
    "sin contestar ninguna de las dos, las notas del evento no se tocan");

  // Las dos preguntas existen donde tienen que existir
  const ids = (t) => resumirEnvio({ tipo: t }).map(f => f.id);
  ok(ids("boda").includes("alergias") && ids("produccion").includes("alergias"),
    "las alergias se preguntan en todos los tipos de evento");
  ok(ids("boda").includes("tarta") && ids("cumpleanos").includes("tarta") && !ids("produccion").includes("tarta"),
    "y la tarta en todos menos en un rodaje");
}

// Excepciones de mesa: de texto libre a casillas con su número de mesas cada una
// (mismo patrón que buffets: marcar + conNumero) — no toca el cálculo agregado por
// pax, lo complementa. Ni excepciones ni buffets mueven un número de la checklist
// que no sea el suyo propio (buffets sí mueve numMesasBuffet, ver el siguiente
// bloque); la línea de notas se reconstruye con resumirRespuesta() en los dos casos.
console.log("\n══ Excepciones de mesa y buffets ══");
{
  const { aRespuestasDeLaApp, opcionesDe, PREGUNTAS } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };
  const con = aRespuestasDeLaApp({
    ...base, alergias: "1 vegano",
    excepcionesMesa: ["menuInfantil", "otro"], menuInfantilNumero: 3, otroNumero: 1,
    buffets: ["quesos"], quesosNumero: 2,
  });
  ok(con.notasEvento === "⚠️ ALERGIAS: 1 vegano\n🍽️ EXCEPCIONES DE MESA: Menú infantil (3), Otro (1)\n🥐 BUFFETS: Buffet de quesos (2)",
    `alergias, excepciones y buffets, cada uno en su línea → ${JSON.stringify(con.notasEvento)}`);
  ok(aRespuestasDeLaApp({ ...base, excepcionesMesa: ["menuInfantil"] }).notasEvento === "🍽️ EXCEPCIONES DE MESA: Menú infantil",
    "marcada sin poner número, sale sin paréntesis — no se inventa una cifra");
  ok(aRespuestasDeLaApp({ ...base, excepcionesMesa: [] }).notasEvento === undefined,
    "marcar la pantalla sin marcar ninguna casilla no deja una línea vacía");
  ok(aRespuestasDeLaApp(base).notasEvento === undefined,
    "sin contestar ninguna de las tres, las notas del evento no se tocan");
  // "Doble tenedor"/"Doble cuchillo"/"Cristalería aparte" vivían aquí, pero eran una
  // excepción de UNA mesa cuando el dueño quería el default de todo el evento — eso
  // ya lo cubre "queDobla" (en el menú). Ya no se ofrecen: solo quedan las que de
  // verdad son por mesa.
  ok(opcionesDe(PREGUNTAS.find(p => p.id === "excepcionesMesa"), "boda").every(o => !["dobleTenedor", "dobleCuchillo", "cristaleriaAparte"].includes(o.valor)),
    "las opciones de doblado ya no están en excepcionesMesa");
}

// Buffets: antes era texto libre sin efecto en la checklist ("buffet de quesos" no
// cargaba ninguna mesa); ahora es marcado múltiple con su número de mesas cada uno
// (mismo patrón que chillout/barril30 en "extras"), y ese total sí llega a la
// checklist como numMesasBuffet.
console.log("\n══ Buffets: las mesas sí llegan a la checklist ══");
{
  const { aRespuestasDeLaApp } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };
  ok(aRespuestasDeLaApp({ ...base, buffets: ["quesos"] }).numMesasBuffet === 1,
    "marcar un buffet sin poner número cuenta como 1 mesa, no 0");
  ok(aRespuestasDeLaApp({ ...base, buffets: ["quesos", "dulce"], quesosNumero: 2, dulceNumero: 1 }).numMesasBuffet === 3,
    "dos buffets con su propio número se suman (2 + 1 = 3)");
  ok(aRespuestasDeLaApp({ ...base, buffets: [] }).numMesasBuffet === 0,
    "marcar la pantalla sin marcar ningún buffet baja a 0: si ya había mesas de un envío anterior, se quitan");
  ok(aRespuestasDeLaApp(base).numMesasBuffet === undefined,
    "sin contestar la pantalla (ni siquiera visitarla), no se toca");
}

// "Otro" no es un buffet más: pueden ser varios (gildas, un rincón de gin-tonics...),
// cada uno con su propio nombre y sus propias mesas, así que lleva lista, no número.
console.log("\n══ Buffets: 'Otro' admite varios, cada uno con su nombre ══");
{
  const { aRespuestasDeLaApp, resumirEnvio } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };
  const conDos = aRespuestasDeLaApp({
    ...base, buffets: ["otro"],
    buffetsOtros: [{ nombre: "Gildas", mesas: 1 }, { nombre: "Rincón de gin-tonics", mesas: 2 }],
  });
  ok(conDos.numMesasBuffet === 3, `las mesas de los dos "otro" se suman (1 + 2 = 3) → ${conDos.numMesasBuffet}`);

  ok(aRespuestasDeLaApp({ ...base, buffets: ["otro"], buffetsOtros: [{ nombre: "Gildas" }] }).numMesasBuffet === 1,
    "un 'otro' sin poner mesas cuenta como 1, no 0");

  ok(aRespuestasDeLaApp({ ...base, buffets: ["otro"], buffetsOtros: [] }).numMesasBuffet === 0,
    "marcar 'otro' sin haber añadido ninguna fila todavía no suma nada");

  const filas = resumirEnvio({
    ...base, buffets: ["otro"],
    buffetsOtros: [{ nombre: "Gildas", mesas: 1 }, { nombre: "Rincón de gin-tonics", mesas: 2 }],
  });
  const resumen = filas.find(f => f.id === "buffets").respuesta;
  ok(resumen === "Gildas (1), Rincón de gin-tonics (2)",
    `en las notas sale cada uno con su nombre, no "Otro" a secas → "${resumen}"`);

  // Las filas sin nombre (a medias de escribir) no ensucian el resumen
  const aMedias = resumirEnvio({ ...base, buffets: ["otro"], buffetsOtros: [{ nombre: "", mesas: 1 }] });
  ok(aMedias.find(f => f.id === "buffets").respuesta === "",
    "una fila sin nombre todavía no sale en las notas");
}

// Mobiliario de alquiler (qué + proveedor propio) y "otros alquileres" (cajón de
// sastre): el sí/no y el proveedor del mobiliario van al estado como el resto de
// interruptores; el qué de cada uno va a las notas, igual que alergias/excepciones.
console.log("\n══ Mobiliario y otros alquileres ══");
{
  const { aRespuestasDeLaApp } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };

  ok(aRespuestasDeLaApp(base).llevaMobiliarioAlquiler === undefined,
    "sin contestar, no se toca el valor por defecto del evento");
  ok(aRespuestasDeLaApp({ ...base, mobiliarioAlquiler: "no" }).llevaMobiliarioAlquiler === false,
    "decir que no lleva se guarda igual que decir que sí");

  const con = aRespuestasDeLaApp({
    ...base, mobiliarioAlquiler: "si",
    mobiliarioAlquilerQue: "Mesas altas y sofás", mobiliarioAlquilerProveedor: "Decoraciones Ruiz",
  });
  ok(con.llevaMobiliarioAlquiler === true && con.proveedorMobiliarioAlquiler === "Decoraciones Ruiz",
    "sí lleva, con su proveedor propio");
  ok(con.notasEvento === "🪑 MOBILIARIO ALQUILADO: Mesas altas y sofás (Decoraciones Ruiz)",
    `el qué y el proveedor van juntos a las notas → ${JSON.stringify(con.notasEvento)}`);

  const sinProveedor = aRespuestasDeLaApp({ ...base, mobiliarioAlquiler: "si", mobiliarioAlquilerQue: "Barra" });
  ok(sinProveedor.proveedorMobiliarioAlquiler === undefined,
    "sin decir proveedor, el estado no se toca: manda el fijo de siempre (Event Style)");
  ok(sinProveedor.notasEvento === "🪑 MOBILIARIO ALQUILADO: Barra",
    "sin proveedor, la nota no lleva paréntesis vacío");

  const otro = aRespuestasDeLaApp({
    ...base, otroAlquilerQue: "Vajilla especial", otroAlquilerProveedor: "Menaje Sur",
  });
  ok(otro.notasEvento === "🔑 OTRO ALQUILER: Vajilla especial (Menaje Sur)",
    `el cajón de sastre también junta qué y proveedor → ${JSON.stringify(otro.notasEvento)}`);

  ok(aRespuestasDeLaApp({ ...base, otroAlquilerQue: "  " }).notasEvento === undefined,
    "el cajón de sastre en blanco no deja una línea vacía");

  // Las hojas de alquiler adjuntadas se acumulan en archivosAlquiler, cada una con su
  // origen y su etiqueta (para saber cuál es cuál en la lista de la app)
  const archivo = { nombre: "hoja.pdf", tipo: "application/pdf", datos: "data:application/pdf;base64,AA==", peso: 100 };
  const conArchivos = aRespuestasDeLaApp({
    ...base, mobiliarioAlquiler: "si", mobiliarioAlquilerQue: "Mesas altas", mobiliarioAlquilerArchivo: archivo,
    otroAlquilerQue: "Vajilla", otroAlquilerArchivo: { ...archivo, nombre: "otra.pdf" },
  });
  ok(conArchivos.archivosAlquiler.length === 2,
    `los dos adjuntos viajan juntos → ${JSON.stringify(conArchivos.archivosAlquiler.map(a => a.nombre))}`);
  ok(conArchivos.archivosAlquiler[0].origen === "mobiliarioAlquiler" && conArchivos.archivosAlquiler[0].etiqueta === "Mesas altas",
    "el primero lleva su origen y su descripción como etiqueta");
  ok(conArchivos.archivosAlquiler[1].origen === "otroAlquiler",
    "y el segundo el suyo");
  ok(aRespuestasDeLaApp(base).archivosAlquiler === undefined,
    "sin adjuntar nada, no se crea la lista");
}

// Comentario libre por pregunta (ComentarioPregunta en Formulario.jsx, campo
// "<id>_comentario"): se anexa a las notas del evento con el texto de la pregunta
// delante, detrás de alergias y de las notas generales — mismo mecanismo que ya
// usan esas dos, así que notasFusionadas (al aplicar el envío) también dedup lo
// que aquí se escriba si se reenvía sin tocarlo.
console.log("\n══ Comentario libre por pregunta ══");
{
  const { aRespuestasDeLaApp, notasFusionadas } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };

  ok(aRespuestasDeLaApp(base).notasEvento === undefined,
    "sin ningún comentario puesto, las notas del evento no se tocan");
  const uno = aRespuestasDeLaApp({ ...base, gente_comentario: "20 son niños de menos de 5 años" });
  ok(/¿Cuánta gente\? 20 son niños de menos de 5 años/.test(uno.notasEvento),
    `el comentario lleva delante el texto de SU pregunta → ${JSON.stringify(uno.notasEvento)}`);

  // Junto con alergias y notas: alergias primero, notas generales después, los
  // comentarios por pregunta al final — ningún orden se pisa entre sí.
  const todo = aRespuestasDeLaApp({
    ...base, alergias: "1 celíaco", notas: "Llamar antes de llegar",
    gente_comentario: "Confirmar niños la semana antes",
  });
  ok(todo.notasEvento === "⚠️ ALERGIAS: 1 celíaco\nLlamar antes de llegar\n· ¿Cuánta gente? Confirmar niños la semana antes",
    `alergias, notas y comentario cada uno en su línea → ${JSON.stringify(todo.notasEvento)}`);

  ok(aRespuestasDeLaApp({ ...base, gente_comentario: "   " }).notasEvento === undefined,
    "un comentario en blanco no deja una línea vacía");

  // Reenviar el formulario sin cambiar el comentario no lo duplica en el evento: es
  // el mismo notasFusionadas que ya evita duplicar alergias y notas (línea a línea,
  // sin distinguir mayúsculas).
  const primeraVez = aRespuestasDeLaApp({ ...base, gente_comentario: "Confirmar niños" }).notasEvento;
  const fusionadas = notasFusionadas(primeraVez, primeraVez);
  ok(fusionadas === primeraVez,
    "reenviar sin tocar el comentario no lo duplica en las notas del evento");
}

// El café se pedía siempre para los invitados, sin preguntar: cafeParaInvitados
// (calcCafe, en checklist-generadores.js) apaga esa parte cuando la oficina dice que
// es solo para el personal, sin tocar el café aparte del propio equipo.
console.log("\n══ El café, ¿para quién? ══");
{
  const { aRespuestasDeLaApp } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };

  ok(aRespuestasDeLaApp(base).cafeParaInvitados === undefined,
    "sin contestar, no se toca: el evento se queda con el valor por defecto (true)");
  ok(aRespuestasDeLaApp({ ...base, cafe: "invitados" }).cafeParaInvitados === true,
    "\"Para los invitados\" pone cafeParaInvitados a true");
  ok(aRespuestasDeLaApp({ ...base, cafe: "personal" }).cafeParaInvitados === false,
    "\"Solo para el personal\" lo pone a false");
}

// ── Lo que se sale de lo normal ──────────────────────────────────────────────
// El formulario no preguntaba por los platos, los platos de postre, los cubiertos, las
// bandejas ni la plancha de gas. Un evento creado desde aquí se quedaba con los valores
// por defecto de la app sin que nadie los hubiera confirmado, y no había forma de decir
// que ESTA boda va sin cubiertos o con bandejas solo de plata.
//
// Va en una pantalla de casillas y no en cuatro preguntas: la respuesta es "lo de
// siempre" en casi todos los eventos, y el formulario ya pasa de veinte pantallas.
console.log("\n══ Algo distinto de lo normal ══");
{
  const { aRespuestasDeLaApp, resumirEnvio, PREGUNTAS } = await import("../formulario/preguntas.js");
  const base = { tipo: "boda", nombre: "B", fecha: "2027-08-11", adultos: 100 };
  const campos = ["llevaPlatos", "llevaPlatosPostre", "llevaCubiertos", "llevaPlanchaGas", "tipoBandejas"];
  const solo = (e) => Object.fromEntries(campos.filter(k => k in e).map(k => [k, e[k]]));

  // Sin contestar no se toca NADA: la app se queda con lo que ya tuviera. Es la regla de
  // todo el formulario y aquí importa el doble, porque son campos que ya tienen valor.
  ok(Object.keys(solo(aRespuestasDeLaApp(base))).length === 0,
    "sin contestar la pantalla, ninguno de esos campos se toca");

  // Contestarla sin marcar nada SÍ es una respuesta: "va lo de siempre"
  const normal = solo(aRespuestasDeLaApp({ ...base, distinto: [] }));
  ok(normal.llevaPlatos === true && normal.llevaPlatosPostre === true
    && normal.llevaCubiertos === true && normal.tipoBandejas === "Mixto",
    `contestarla sin marcar nada deja lo de siempre → ${JSON.stringify(normal)}`);

  const sinCubiertos = aRespuestasDeLaApp({ ...base, distinto: ["sinCubiertos"] });
  ok(sinCubiertos.llevaCubiertos === false && sinCubiertos.llevaPlatos === true,
    "marcar una casilla quita solo lo suyo, no arrastra al resto");

  // Sin platos tampoco hay platos de postre: servir el postre en plato cuando no se
  // llevan platos no existe, y dejarlo suelto cargaba unos sin los otros.
  const sinPlatos = aRespuestasDeLaApp({ ...base, distinto: ["sinPlatos"] });
  ok(sinPlatos.llevaPlatos === false && sinPlatos.llevaPlatosPostre === false,
    "quitar los platos quita también los de postre");
  ok(aRespuestasDeLaApp({ ...base, distinto: ["sinPlatosPostre"] }).llevaPlatos === true,
    "pero quitar solo los de postre deja los principales");

  // Las bandejas son una elección de tres metida en casillas
  const tipo = (marcadas) => aRespuestasDeLaApp({ ...base, distinto: marcadas }).tipoBandejas;
  ok(tipo(["bandejasMadera"]) === "Madera" && tipo(["bandejasPlata"]) === "Plata",
    "marcar un tipo de bandeja manda");
  ok(tipo(["bandejasMadera", "bandejasPlata"]) === "Mixto",
    "y marcar los dos es llevar de los dos: mixtas, igual que no marcar ninguno");

  const plancha = aRespuestasDeLaApp({ ...base, distinto: ["planchaGas"], numPlanchasGas: 3 });
  ok(plancha.llevaPlanchaGas === true && plancha.numPlanchasGas === 3,
    `la plancha de gas se pide con su número → ${plancha.numPlanchasGas}`);
  ok(aRespuestasDeLaApp({ ...base, distinto: [] }).llevaPlanchaGas === false,
    "y sin marcarla no va, que es lo normal");

  // Un rodaje también carga platos, cubiertos y bandejas: la pantalla no puede quedarse
  // fuera. La plancha sí, que producción no la lee.
  const rodaje = aRespuestasDeLaApp({ tipo: "produccion", distinto: ["sinPlatos", "bandejasPlata"] });
  ok(rodaje.llevaPlatos === false && rodaje.tipoBandejas === "Plata",
    "en un rodaje también manda: allí se cargan platos y bandejas igual");
  ok(!("llevaPlanchaGas" in rodaje),
    "pero la plancha de gas no se le toca, que producción no la usa");

  const ids = (t) => resumirEnvio({ tipo: t }).map(f => f.id);
  ok(ids("boda").includes("distinto") && ids("produccion").includes("distinto"),
    "la pantalla se pregunta en todos los tipos de evento");
  const opts = PREGUNTAS.find(q => q.id === "distinto").opciones.map(o => o.valor);
  ok(opts.length === 6 && opts.includes("sinPlatos") && opts.includes("bandejasPlata"),
    `y son seis casillas en UNA pantalla, no cuatro preguntas sueltas → ${opts.join(", ")}`);
}

// ─── LAS DOS COLECCIONES DE LA OFICINA ────────────────────────────────────────
// Son las únicas a las que se llega SIN sesión de equipo: cualquiera con el enlace del
// formulario escribe en ellas. Hasta ahora el Firestore simulado las denegaba todas, así
// que estas reglas —las que de verdad separan "mandar lo mío" de "leer lo de los demás"—
// solo estaban probadas pegándolas en la consola y mirando. Ahora corren aquí.
console.log('\n══ El buzón de la oficina: publico/ y envios/ ══');
{
  const { publicarProximos, leerProximos, borrarProximos, enviarFormulario, corregirEnvio,
    leerEnvios, marcarRevisado } = await import('../formulario/envios.js');
  const { MARCA_SERVIDOR } = await import('./firestore-simulado.mjs');

  almacen.clear(); limpiarPrevios(); setSesion(true);
  const CODIGO = 'ABC234DEF5';

  // La app publica la lista corta (tiene sesión). Va SOLO nombre, día, sitio y tipo.
  await publicarProximos(CODIGO, {
    'Boda Fulanita y Mengano': { evento: 'boda', pax: 120, fechaEvento: '2099-09-13', ubicacion: 'Finca inventada', notasEvento: 'lo que sea' },
  }, [{ nombre: 'Logística', tel: '600 11 22 33' }]);
  const publicado = almacen.get(`publico/${CODIGO}`);
  ok(publicado.eventos.length === 1 && !('pax' in publicado.eventos[0]),
    'lo que se publica para la oficina no lleva pax ni nada de dentro del evento');

  // Con los apuntes del calendario, la checklist en blanco de uno borrado no se publica
  await publicarProximos(CODIGO, {
    'Boda Fulanita y Mengano': { evento: 'boda', fechaEvento: '2099-09-13' },
    'Boda repetida': { evento: 'boda', fechaEvento: '2099-09-13', sinConfigurar: true },
  }, [], [{ fecha: '2099-09-13', titulo: 'Boda Fulanita y Mengano', tipo: 'boda' }]);
  ok(almacen.get(`publico/${CODIGO}`).eventos.map(e => e.nombre).join() === 'Boda Fulanita y Mengano',
    'publicar con el calendario deja fuera la checklist en blanco cuyo apunte se borró');
  await publicarProximos(CODIGO, {
    'Boda Fulanita y Mengano': { evento: 'boda', pax: 120, fechaEvento: '2099-09-13', ubicacion: 'Finca inventada', notasEvento: 'lo que sea' },
  }, [{ nombre: 'Logística', tel: '600 11 22 33' }]);

  // Y la lee quien tiene el enlace, sin cuenta ninguna.
  setSesion(false);
  const leido = await leerProximos(CODIGO);
  ok(leido.ok && leido.eventos.length === 1, 'con el código se lee la lista sin sesión: es como entra la oficina');
  ok((await leerProximos('OTROCODIGO')).ok === false, 'y con un código que no existe no se inventa nada');

  // Sin sesión NO se puede escribir ahí: si se pudiera, quien tiene el enlace del
  // formulario podría cambiarle a todo el mundo la lista de eventos.
  let pudoEscribir = true;
  try { await publicarProximos(CODIGO, {}, []); } catch (e) { pudoEscribir = false; }
  ok(!pudoEscribir, 'pero sin sesión no se puede escribir en publico/: el enlace es para leer y mandar, no para tocar');
  let pudoBorrar = true;
  try { await borrarProximos(CODIGO); } catch (e) { pudoBorrar = false; }
  ok(!pudoBorrar, 'ni borrarla, que dejaría a la oficina sin poder elegir evento');
  ok(reglasPermiten(`publico/${CODIGO}`, 'list', false) === false,
    'y la colección no se puede listar: sin el código no hay forma de dar con un buzón');

  // ─── Mandar y corregir ──────────────────────────────────────────────────────
  const id = await enviarFormulario(CODIGO, { tipo: 'boda', pax: 120 }, 'Boda Fulanita y Mengano');
  const envio = almacen.get(`envios/${id}`);
  ok(!!envio && envio.codigo === CODIGO, 'quien tiene el código puede CREAR un envío sin cuenta');
  ok(envio.enviado === MARCA_SERVIDOR,
    'la fecha la pone el servidor, no el reloj del móvil: un móvil con la hora mal no adelanta ni atrasa un envío');

  // Lo que NO puede hacer quien solo tiene el código: leer el buzón entero.
  let pudoLeer = true;
  try { await leerEnvios(); } catch (e) { pudoLeer = false; }
  ok(!pudoLeer, 'sin sesión no se puede listar el buzón: los envíos de las demás no son suyos');

  // Corregir lo suyo, mientras nadie lo haya revisado, sí.
  await corregirEnvio(id, { tipo: 'boda', pax: 140 }, 'Boda Fulanita y Mengano');
  ok(almacen.get(`envios/${id}`).respuestas.pax === 140 && almacen.get(`envios/${id}`).corregido === true,
    'y puede corregirlo mientras esté sin revisar: cambian los pax y no hace falta mandar otro');

  // Colar un campo que no toca, o cambiar el código, no: el buzón no es un almacén.
  const conCampoRaro = fakeFs.updateDoc(fakeFs.doc(fakeDb, 'envios', id), { respuestas: { pax: 1 }, enviado: MARCA_SERVIDOR, loQueSea: 'x' })
    .then(() => true).catch(() => false);
  ok((await conCampoRaro) === false, 'un campo que no está en la lista tumba la corrección: el buzón no vale de almacén');
  const cambiandoCodigo = fakeFs.updateDoc(fakeFs.doc(fakeDb, 'envios', id), { codigo: 'OTRO', respuestas: { pax: 1 }, enviado: MARCA_SERVIDOR })
    .then(() => true).catch(() => false);
  ok((await cambiandoCodigo) === false, 'ni se puede mover un envío al buzón de otro cambiándole el código');

  // En cuanto logística lo revisa, se acabó corregir: lo aplicado ya está en la
  // checklist, y una corrección silenciosa después dejaría las dos cosas distintas.
  setSesion(true);
  await marcarRevisado(id, { aplicado: true, eventoDestino: 'Boda Fulanita y Mengano' });
  ok(await leerEnvios().then(l => l.length === 1), 'el equipo con sesión sí lee la bandeja');
  setSesion(false);
  let pudoCorregirRevisado = true;
  try { await corregirEnvio(id, { tipo: 'boda', pax: 200 }, ''); } catch (e) { pudoCorregirRevisado = false; }
  ok(!pudoCorregirRevisado,
    'y una vez revisado ya no se corrige: lo aplicado y lo mandado dejarían de decir lo mismo');
  ok(almacen.get(`envios/${id}`).respuestas.pax === 140, 'lo guardado sigue siendo lo último válido, no lo rechazado');
  setSesion(true);
}

// ─── QUE EL SIMULADO Y LAS REGLAS DE VERDAD NO SE SEPAREN ─────────────────────
// El simulado reescribe las reglas en JavaScript. Eso lo hace rápido y sin red, pero el
// día que alguien añada una colección a `firestore.rules` —o quite una— el simulado
// seguirá aplicando las de antes y estas pruebas dirán que todo va bien. El motor real
// se prueba aparte (`npm run reglas:test`, necesita el emulador); esto es lo que corre
// SIEMPRE y avisa de que los dos se han separado.
console.log('\n══ Renombrar con varios móviles a la vez ══');
{
  const { renombresPendientes, renombrarEnArchivo, enlazarRenombre } = await import('../calendario/apuntes.js');
  almacen.clear(); limpiarPrevios(); setSesion(true);
  // Estado de partida: una checklist con contenido, y su apunte ya renombrado en el calendario
  const inicial = { 'Boda X': { evento: 'boda', pax: 90, nombreEvento: 'Boda X', notasEvento: 'a mano', fechaEvento: '2099-05-01' }, 'Otra': { evento: 'boda', pax: 10, nombreEvento: 'Otra', fechaEvento: '2099-06-01' } };
  await N.sincronizarArchivoNube({}, inicial);
  const apuntes = [{ id: '1', fecha: '2099-05-01', titulo: 'Boda Y', tipo: 'boda', evento: 'Boda X', titulosAnteriores: ['Boda X'] }];

  // Dos móviles ven lo mismo, calculan el renombrado y lo suben A LA VEZ (cada uno parte de su foto)
  const foto = async () => (await N.cargarArchivoNube()).mapa;
  const fotoA = await foto(), fotoB = await foto();
  const sigA = renombrarEnArchivo(fotoA, renombresPendientes(apuntes, fotoA));
  const sigB = renombrarEnArchivo(fotoB, renombresPendientes(apuntes, fotoB));
  await Promise.all([N.sincronizarArchivoNube(fotoA, sigA), N.sincronizarArchivoNube(fotoB, sigB)]);
  const final1 = await foto();
  ok(Object.keys(final1).sort().join() === 'Boda Y,Otra', 'dos móviles renombrando a la vez dejan UNA checklist con el nombre nuevo y ninguna con el viejo');
  ok(final1['Boda Y'].pax === 90 && final1['Boda Y'].notasEvento === 'a mano' && final1['Boda Y'].nombreEvento === 'Boda Y',
    'y con todo su contenido y su nombre interno actualizado');
  ok(final1['Otra'].pax === 10, 'las demás checklists no se tocan');

  // El enlace del calendario también converge: las dos escrituras llevan al mismo apunte
  const enlA = enlazarRenombre(apuntes, 'Boda X', 'Boda Y', { soloEnlace: true });
  const enlB = enlazarRenombre(enlA, 'Boda X', 'Boda Y', { soloEnlace: true });
  ok(enlA[0].evento === 'Boda Y' && enlB === enlA, 'enlazar dos veces es lo mismo que una (no hay bucle ni segundo cambio)');
  ok(renombresPendientes(enlA, final1).length === 0, 'y con el enlace puesto no queda nada por renombrar');

  // Un móvil con la foto VIEJA (aún con 'Boda X') comprueba la nube antes de mover: ya no está, así que no sube nada
  const enNubeX = await N.cargarEventoArchivoNube('Boda X');
  const enNubeY = await N.cargarEventoArchivoNube('Boda Y');
  ok(enNubeX === null && enNubeY && enNubeY.pax === 90, 'la lectura puntual de la nube dice que "Boda X" ya no está y "Boda Y" sí, con su contenido (la foto vieja no se sube encima)');
  ok(await N.cargarEventoArchivoNube('Nunca existió') === null, 'y un evento que no existe se lee como null, no como error');

  // Un tercer móvil que editaba la checklist con el nombre viejo: solo reescribe la suya, no resucita nada si ya no está
  const tercero = { ...final1, Otra: { ...final1['Otra'], pax: 12 } };
  await N.sincronizarArchivoNube(final1, tercero);
  const final2 = await foto();
  ok(final2['Otra'].pax === 12 && final2['Boda Y'].pax === 90 && !('Boda X' in final2), 'una edición de otra checklist mientras tanto no deshace el renombrado');
}

console.log('\n══ El simulado cubre las mismas colecciones que firestore.rules ══');
{
  const reglas = readFileSync('firestore.rules', 'utf8');
  // Los `match /coleccion/{id}` de primer nivel. Se salta el comodín final
  // (`{document=**}`), que es el "todo lo demás, denegado".
  // "databases" no es una colección: es el `match /databases/{database}/documents` que
  // envuelve a todas. Se descarta a mano, que es más honesto que una expresión más lista.
  const enElFichero = [...reglas.matchAll(/match\s+\/([a-zA-Z_]+)\/\{/g)].map(m => m[1]);
  const unicas = [...new Set(enElFichero)].filter(c => c !== "databases");
  ok(unicas.length >= 5, `se han leído las colecciones del fichero de reglas → ${unicas.join(', ')}`);

  const faltan = unicas.filter(c => !COLECCIONES_CUBIERTAS.includes(c));
  ok(faltan.length === 0,
    `el simulado cubre todas las de firestore.rules (sin cubrir: ${faltan.join(', ') || 'ninguna'})`);

  const sobran = COLECCIONES_CUBIERTAS.filter(c => !unicas.includes(c));
  ok(sobran.length === 0,
    `y no se ha quedado aplicando reglas de colecciones que ya no existen (${sobran.join(', ') || 'ninguna'})`);

  // La regla de cierre tiene que seguir ahí: sin ella, una colección nueva nace abierta.
  ok(/match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/.test(reglas),
    'y el "todo lo demás, denegado" del final sigue en su sitio');

  // El simulado tiene que denegar de verdad lo que no conoce, no dejarlo pasar.
  ok(reglasPermiten('loquesea/x', 'get', true) === false && reglasPermiten('loquesea/x', 'write', true) === false,
    'una colección que no está en las reglas se deniega también en el simulado, con sesión y sin ella');
}

console.log('\n──────────────────────────────────────────────────────────');

{
  const { resumirParaOficina } = await import("../formulario/envios.js");
  const { respuestasAlElegir } = await import("../formulario/preguntas.js");
  const anterior = "Posible jornada de prueba";
  const fecha = "2027-10-08";
  const [evento] = resumirParaOficina({ [anterior]: { fechaEvento: fecha, sinConfigurar: true } }, fecha, [
    { fecha, titulo: "Jornada confirmada", tipo: "boda", evento: anterior },
  ]);
  ok(evento?.nombre === "Jornada confirmada", "BUG evitado: el formulario muestra el título actualizado del apunte");
  ok(evento?.eventoDestino === anterior, "el envío sigue vinculado a la checklist original");
  ok(respuestasAlElegir(evento, { notas: "Borrador de prueba" }, anterior).notas === "Borrador de prueba", "el cambio de título conserva el borrador");
}
