// Prueba de extremo a extremo: la app REAL (compilación `--mode prueba`) en dos "móviles" a
// la vez, contra un Firestore simulado que comparten (el mismo de sincronizacion.test.mjs, con
// las mismas reglas). Es lo único que ejercita el cableado de App.jsx del renombrado
// apunte ↔ checklist, que las pruebas de funciones sueltas no tocan.
//
//   npm run build:prueba && node src/__tests__/extremo-a-extremo.test.mjs
//
// Qué NO prueba: latencia ni cortes de red reales de Firebase (el simulado responde al
// instante) ni las reglas de seguridad de verdad (eso es `npm run reglas:emulador`).
import { chromium } from "playwright-core";
import { spawn } from "child_process";
import { existsSync } from "fs";
import { almacen, setSesion, limpiarPrevios, fakeDb, fakeFs } from "./firestore-simulado.mjs";
import { ponConexionDePruebas } from "../firestore.js";
import * as N from "../nube.js";
import { enDiasISO } from "../fecha.js";

ponConexionDePruebas({ db: fakeDb, fs: fakeFs });
setSesion(true);
almacen.clear(); limpiarPrevios();

const CHROMIUM = [process.env.CHROMIUM_PATH, "/opt/pw-browsers/chromium", "/opt/pw-browsers/chromium-1243/chrome-linux/chrome"].find(r => r && existsSync(r));
const PUERTO = 4179;
const URL_APP = `http://localhost:${PUERTO}/checklist/index.html`;
let pasan = 0; const fallos = [];
const ok = (c, m) => { if (c) { pasan++; console.log(`  ✅ ${m}`); } else { fallos.push(m); console.log(`  ❌ ${m}`); } };
const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function hasta(cond, ms = 45000, cada = 400) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) { if (await cond()) return true; await espera(cada); }
  return false;
}

if (!existsSync("dist-prueba/checklist/index.html")) { console.error('Falta dist-prueba/. Ejecuta "npm run build:prueba".'); process.exit(1); }
try { await fetch(URL_APP); console.error(`El puerto ${PUERTO} ya está ocupado.`); process.exit(1); } catch (e) { /* libre */ }
const srv = spawn("python3", ["-m", "http.server", String(PUERTO), "--directory", "dist-prueba"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) { try { if ((await fetch(URL_APP)).ok) break; } catch (e) { /* levantando */ } await espera(250); }

// ─── EL PUENTE: el "Firestore" del navegador habla con el de node ─────────────
const SCRIPT_NAVEGADOR = `(() => {
  const llamar = (op, ...a) => window.__nodoFs(op, ...a);
  const oyentes = new Map(); let n = 0;
  const snapDoc = (ref, d) => ({ id: ref.id, exists: () => d !== null && d !== undefined, data: () => d, metadata: { hasPendingWrites: false } });
  const snapCol = (s) => { const docs = s.docs.map(x => ({ id: x.id, data: () => x.data })); return { empty: !docs.length, docs, forEach: f => docs.forEach(f), docChanges: () => (s.cambios || []).map(c => ({ type: c.type, doc: { id: c.id, data: () => c.data } })), metadata: { hasPendingWrites: false } }; };
  window.__gulaSnap = (id, s) => { const o = oyentes.get(id); if (o) o.cb(o.esDoc ? snapDoc(o.ref, s) : snapCol(s)); };
  const fs = {
    doc: (_db, a, b) => { if (_db && _db.esColeccion) a = _db; if (a && a.esColeccion) { const id = 'id' + Math.random().toString(36).slice(2, 10); return { ruta: a.col + '/' + id, col: a.col, id }; } const ruta = b === undefined ? a : a + '/' + b; const i = ruta.indexOf('/'); return { ruta, col: ruta.slice(0, i), id: ruta.slice(i + 1) }; },
    collection: (_db, col) => ({ col, esColeccion: true }),
    serverTimestamp: () => '__hora-del-servidor__',
    setDoc: (ref, data) => llamar('setDoc', ref, data),
    updateDoc: (ref, data) => llamar('updateDoc', ref, data),
    deleteDoc: (ref) => llamar('deleteDoc', ref),
    getDoc: async (ref) => snapDoc(ref, await llamar('getDoc', ref)),
    getDocs: async (ref) => snapCol({ docs: (await llamar('getDocs', ref)).docs }),
    runTransaction: async (_db, cuerpo) => { const escr = []; const tx = { get: (ref) => fs.getDoc(ref), set: (ref, d, o) => { escr.push([ref, d, o || null]); } }; const r = await cuerpo(tx); await llamar('commit', escr); return r; },
    onSnapshot: (ref, cb) => { const id = ++n; oyentes.set(id, { cb, ref, esDoc: !ref.esColeccion }); llamar('suscribir', id, ref); return () => { oyentes.delete(id); llamar('cancelar', id).catch(() => {}); }; },
  };
  window.__gulaConexionDePrueba = { db: {}, fs };
  window.__gulaSesionDePrueba = { uid: 'prueba' };
})();`;

async function instalarPuente(context) {
  const subs = new Map();
  await context.exposeBinding("__nodoFs", async (source, op, a, b) => {
    const page = source.page;
    const clave = (id) => `${page.url()}#${id}`;
    switch (op) {
      case "setDoc": return void await fakeFs.setDoc(a, b);
      case "updateDoc": return void await fakeFs.updateDoc(a, b);
      case "deleteDoc": return void await fakeFs.deleteDoc(a);
      case "getDoc": { const d = (await fakeFs.getDoc(a)).data(); return d === undefined ? null : d; }
      case "getDocs": { const s = await fakeFs.getDocs(a); return { docs: s.docs.map(d => ({ id: d.id, data: d.data() })) }; }
      case "commit": return void await fakeFs.runTransaction(null, async tx => { a.forEach(([ref, data, o]) => tx.set(ref, data, o || undefined)); });
      case "suscribir": {
        const id = a, ref = b;
        const enviar = (s) => page.evaluate(([i, x]) => window.__gulaSnap(i, x), [id, s]).catch(() => {});
        let unsub;
        if (ref.esColeccion) {
          let primera = true;
          unsub = fakeFs.onSnapshot(ref, (snap) => {
            const docs = []; snap.forEach(d => docs.push({ id: d.id, data: d.data() }));
            // La primera foto de un oyente nuevo trae TODO como "añadido", como el Firestore de verdad
            if (primera) { primera = false; enviar({ docs, cambios: docs.map(d => ({ type: "added", ...d })) }); return; }
            enviar({ docs, cambios: snap.docChanges().map(c => ({ type: c.type, id: c.doc.id, data: c.doc.data() })) });
          });
        } else {
          let ultimo;
          unsub = fakeFs.onSnapshot({ col: ref.col, esColeccion: true }, () => {
            const d = almacen.get(ref.ruta) ?? null; const j = JSON.stringify(d);
            if (j === ultimo) return; ultimo = j; enviar(d);
          });
        }
        subs.set(clave(id), unsub); return;
      }
      case "cancelar": { const u = subs.get(clave(a)); if (u) { u(); subs.delete(clave(a)); } return; }
      default: throw new Error("operación desconocida: " + op);
    }
  });
  await context.addInitScript(SCRIPT_NAVEGADOR);
}

const browser = await chromium.launch({ executablePath: CHROMIUM, args: ["--no-sandbox"] });
const errores = [];
async function movil(nombre) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await instalarPuente(context);
  await context.route(/googleapis|firebaseio|firebaseapp|gstatic|workers\.dev/, r => r.abort());
  return { nombre, context, async abrir() { const p = await context.newPage(); p.on("pageerror", e => errores.push(`${nombre}: ${e.message}`)); await p.goto(URL_APP, { waitUntil: "load" }); return p; } };
}
const guardadosDe = (p) => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")));
const enNube = () => [...almacen.entries()].filter(([k]) => k.startsWith("indice/evt_")).map(([, v]) => v.nombre).sort();
async function calendario() { const cs = await N.resolverCalendario(); const cal = await N.cargarCalendarioNube(cs.codigo); return { cs, apuntes: cal.apuntes }; }
const estado = (nombre, extra = {}) => ({ evento: "boda", pax: 90, nombreEvento: nombre, ubicacion: "Finca", notasEvento: "a mano", ...extra });

try {
  // ═══ 1. Calendario → checklist, con DOS móviles abiertos a la vez ═══
  console.log("\n══ Renombrar un apunte en el calendario, con dos móviles abiertos ══");
  const lejana = enDiasISO(120);
  await N.sincronizarArchivoNube({}, { "Boda X": estado("Boda X", { fechaEvento: lejana }), "Otra": estado("Otra", { fechaEvento: lejana, pax: 10 }) });
  const { cs } = await calendario();
  await N.guardarCalendarioNube(cs.codigo, [{ id: "a1", fecha: lejana, titulo: "Boda X", tipo: "boda", evento: "Boda X" }], [], cs.ver);
  const A = await movil("A"), B = await movil("B");
  const pa = await A.abrir(), pb = await B.abrir();
  ok(await hasta(async () => (await guardadosDe(pa)).includes("Boda X") && (await guardadosDe(pb)).includes("Boda X"), 30000), "los dos móviles arrancan y ven la checklist 'Boda X'");
  // Alguien renombra el apunte en el calendario (como lo escribe la pantalla: título nuevo + el anterior apuntado)
  const { apuntes: antes } = await calendario();
  await N.guardarCalendarioNube(cs.codigo, antes.map(a => ({ ...a, titulo: "Boda Y", titulosAnteriores: ["Boda X"] })), [], cs.ver);
  ok(await hasta(() => enNube().join() === "Boda Y,Otra", 60000), "tras renombrar el apunte, en la nube queda UNA checklist 'Boda Y' (y la otra intacta), sin 'Boda X'");
  const y = [...almacen.values()].find(v => v.nombre === "Boda Y");
  ok(y && JSON.parse(y.estado).notasEvento === "a mano" && JSON.parse(y.estado).pax === 90 && JSON.parse(y.estado).nombreEvento === "Boda Y", "con todo su contenido y su nombre interno nuevo");
  ok(await hasta(async () => (await calendario()).apuntes[0].evento === "Boda Y", 20000), "y el apunte pasa a apuntar a 'Boda Y'");
  ok(await hasta(async () => (await guardadosDe(pa)).sort().join() === "Boda Y,Otra" && (await guardadosDe(pb)).sort().join() === "Boda Y,Otra", 20000), "los dos móviles acaban con la misma lista: 'Boda Y' y 'Otra'");
  await espera(14000);
  ok(enNube().join() === "Boda Y,Otra", "pasados 14 s (ambos móviles ya han evaluado) sigue habiendo UNA sola: nadie la duplica ni resucita la vieja");
  await A.context.close(); await B.context.close();

  // ═══ 2. Checklist → calendario, tecleando el nombre en la pantalla ═══
  console.log("\n══ Renombrar la checklist en la pantalla: el apunte lo sigue ══");
  const C = await movil("C");
  const pc = await C.abrir();
  ok(await hasta(async () => (await guardadosDe(pc)).includes("Boda Y"), 30000), "el móvil arranca con 'Boda Y'");
  await pc.locator(".plantilla-titulo-evento", { hasText: "Boda Y" }).first().click();
  await pc.getByRole("button", { name: "Abrir evento" }).click();
  const campo = pc.locator('input.form-input[placeholder="Ej: Boda de Ana y Luis"]').first();
  await campo.waitFor({ timeout: 15000 }).catch(async e => { await pc.screenshot({ path: process.env.CAPTURA_E2E || "/tmp/e2e.png" }); throw e; });
  ok(await hasta(async () => (await campo.inputValue()) === "Boda Y", 15000), "al abrirla, el campo de nombre trae 'Boda Y'");
  await campo.fill("Boda Z");
  ok(await hasta(() => enNube().join() === "Boda Z,Otra", 30000), "al teclear el nombre nuevo, la checklist se mueve a 'Boda Z' en la nube");
  ok(await hasta(async () => { const a = (await calendario()).apuntes[0]; return a.titulo === "Boda Z" && a.evento === "Boda Z"; }, 40000), "y su apunte del calendario pasa a 'Boda Z' (título y enlace)");
  const apunte = (await calendario()).apuntes[0];
  ok(apunte.titulosAnteriores?.includes("Boda Y"), "apuntando 'Boda Y' como título anterior");
  await espera(12000);
  ok(enNube().join() === "Boda Z,Otra", "y no vuelve a renombrarse de vuelta ni queda la vieja");
  await C.context.close();

  // ═══ 3. Cerrar antes de que llegue al calendario: no debe duplicarse al volver ═══
  console.log("\n══ Cerrar la pestaña antes de que el apunte se entere ══");
  const proxima = enDiasISO(5);   // dentro de los 14 días: la app crearía una checklist en blanco si ve el enlace roto
  await N.sincronizarArchivoNube({}, { "Fiesta P": estado("Fiesta P", { fechaEvento: proxima }) });
  const calAntes = (await calendario()).apuntes;
  await N.guardarCalendarioNube(cs.codigo, [...calAntes, { id: "p1", fecha: proxima, titulo: "Fiesta P", tipo: "boda", evento: "Fiesta P" }], [], cs.ver);
  const D = await movil("D");
  let pd = await D.abrir();
  ok(await hasta(async () => (await guardadosDe(pd)).includes("Fiesta P"), 30000), "el móvil ve 'Fiesta P'");
  await pd.locator(".plantilla-titulo-evento", { hasText: "Fiesta P" }).first().click();
  await pd.getByRole("button", { name: "Abrir evento" }).click();
  const campoD = pd.locator('input.form-input[placeholder="Ej: Boda de Ana y Luis"]').first();
  await campoD.waitFor({ timeout: 15000 });
  await campoD.fill("Fiesta Q");
  ok(await hasta(() => enNube().includes("Fiesta Q") && !enNube().includes("Fiesta P"), 20000), "la checklist ya está como 'Fiesta Q' en la nube");
  ok((await calendario()).apuntes.find(a => a.id === "p1").evento === "Fiesta P", "pero el apunte todavía apunta a 'Fiesta P' (el enlace va con retardo)");
  const pendiente = await pd.evaluate(() => localStorage.getItem("gula_renombre_pendiente"));
  ok(pendiente && JSON.parse(pendiente).a === "Fiesta Q", "el renombrado pendiente queda guardado en el navegador");
  await pd.close();                                  // se cierra la pestaña antes de que suba
  pd = await D.abrir();                              // y se vuelve a abrir (mismo navegador)
  ok(await hasta(async () => (await calendario()).apuntes.find(a => a.id === "p1").evento === "Fiesta Q", 40000), "al volver, el apunte acaba apuntando a 'Fiesta Q'");
  await espera(8000);
  ok(!enNube().includes("Fiesta P") && enNube().filter(n => /^Fiesta/.test(n)).join() === "Fiesta Q",
    "y NO se ha creado una checklist en blanco 'Fiesta P' por el enlace roto (el duplicado que se quería evitar)");
  await D.context.close();

  // ═══ 4. Abrir el formulario sin pasar por el modal ═══
  console.log("\n══ Compartir → Abrir el formulario / Copiar enlace ══");
  await N.guardarConfigFormulario({ codigo: "CODIGO1", avisos: [] });
  const E = await movil("E");
  await E.context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PUERTO}` });
  const pe = await E.abrir();
  const menu = pe.locator(".compartir-menu-wrap > .btn").first();
  await menu.waitFor({ timeout: 30000 });
  await menu.click();
  const abrir = pe.locator(".compartir-menu button", { hasText: "Abrir el formulario" });
  ok(await hasta(async () => (await abrir.count()) === 1, 20000), "con el enlace creado, Compartir ofrece 'Abrir el formulario'");
  const [nueva] = await Promise.all([E.context.waitForEvent("page"), abrir.first().click()]);
  ok(/\/formulario\/\?enviar=CODIGO1/.test(nueva.url()), `lo abre en pestaña nueva con su código (${nueva.url().replace(/^.*\/formulario/, "/formulario")})`);
  await nueva.close();
  await menu.click();
  await pe.locator(".compartir-menu button", { hasText: "Copiar enlace del formulario" }).first().click();
  ok(/\/formulario\/\?enviar=CODIGO1$/.test(await pe.evaluate(() => navigator.clipboard.readText())), "y 'Copiar enlace' deja el enlace con código en el portapapeles");
  await E.context.close();
} finally {
  await browser.close(); srv.kill();
}
ok(errores.length === 0, `la app no lanza errores en ninguno de los móviles${errores.length ? " → " + errores.slice(0, 3).join(" | ") : ""}`);
console.log(`\n${pasan} comprobaciones pasadas, ${fallos.length} fallidas`);
if (fallos.length) { console.log("Fallos:\n - " + fallos.join("\n - ")); process.exit(1); }
console.log("Todo correcto.");
process.exit(0);
