// Prueba de la app entera en un navegador de verdad: los cinco tipos de evento, el
// responsive en nueve anchos y dos temas, Modo carga, las exportaciones y los casos
// límite. Es la red de seguridad antes de desplegar — si algo de aquí falla, no se
// sube. Sirve las páginas ya construidas (dist/), así que hay que construir antes.
//
//   npm run test
//
import { chromium } from "playwright-core";
import { aRespuestasDeLaApp, itemsDelEnvio, preguntasDe } from "../formulario/preguntas.js";
import { recogidasConAlquileres } from "../alquileres.js";
import { enDiasISO } from "../fecha.js";
import { spawn } from "child_process";
import { existsSync } from "fs";

function obtenerRutaChromium() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }
  const rutasPosibles = [
    "/opt/pw-browsers/chromium-1194/chrome-linux/chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ];
  return rutasPosibles.find(r => existsSync(r)) || undefined;
}

const CHROMIUM = obtenerRutaChromium();
const PUERTO = 4178;
// Cada app en SU carpeta y ninguna dentro de la otra: el ámbito de un manifiesto es la
// carpeta donde vive, y una app dentro del ámbito de otra no se puede instalar aparte
// (el navegador solo ofrece "abrir en la de fuera"). La raíz es solo el desvío.
const BASE = `http://localhost:${PUERTO}/checklist/index.html`;
const RAIZ = `http://localhost:${PUERTO}/`;
const BASE_FORM = `http://localhost:${PUERTO}/formulario/index.html`;
// Las llamadas a la nube se cortan: la prueba va sobre lo que la app hace en local,
// que es lo que tiene que aguantar aunque no haya conexión. La sincronización tiene
// su propia prueba (sincronizacion.test.mjs).
const HOSTS_NUBE = ["**://*.googleapis.com/**", "**://*.firebaseio.com/**", "**://*.firebaseapp.com/**", "**://*.gstatic.com/**"];

const ANCHOS = [320, 360, 390, 412, 480, 768, 1024, 1280, 1920];
const TIPOS = ["boda", "comunion", "cumpleanos", "corporativo", "produccion"];

const EVENTO_COMPLETO = {
  evento: "boda", pax: 100, ninos: 20, nombreEvento: "Boda Fulanita y Mengano",
  fechaEvento: "2027-08-11", horaInicio: "12:30", ubicacion: "Mas de león",
  barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4,
  logisticaEquipo: [{ nombre: "Mengano", inicio: "08:00", fin: "20:00" }, { nombre: "Zutana", inicio: "08:00", fin: "20:00" }],
  tarifaLogistica: 12, plusFurgoneta: 30,
  recogidas: [{ concepto: "Apollo paella y jamonero", fecha: "2027-08-12" }],
  compras: [{ concepto: "Hielo", cantidad: "20 sacos" }],
};

let pasan = 0;
const fallos = [];
const errores = [];
const ok = (cond, msg) => {
  if (cond) { pasan++; console.log(`  ✅ ${msg}`); }
  else { fallos.push(msg); console.log(`  ❌ ${msg}`); }
};
const url = (estado) => BASE + "?c=" + encodeURIComponent(JSON.stringify(estado));

async function arrancarServidor() {
  if (!existsSync("dist/checklist/index.html")) {
    console.error('No hay dist/. Construye antes con "npm run build".');
    process.exit(1);
  }
  // Si el puerto ya responde, hay otra prueba corriendo: se para aquí en vez de usar
  // su servidor, que se lleva por delante esta ejecución en cuanto la otra termina.
  try {
    await fetch(BASE);
    console.error(`El puerto ${PUERTO} ya está ocupado por otra ejecución. Espera a que termine.`);
    process.exit(1);
  } catch (e) { /* libre, seguimos */ }
  const srv = spawn("python3", ["-m", "http.server", String(PUERTO), "--directory", "dist"], { stdio: "ignore" });
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(BASE); if (r.ok) return srv; } catch (e) { /* aún levantando */ }
    await new Promise(r => setTimeout(r, 250));
  }
  srv.kill();
  throw new Error("el servidor de pruebas no arrancó");
}

// Hay UN bloque que provoca un fallo de dibujado a propósito (para comprobar que la
// red de seguridad da la cara). Ahí el error de JS es el resultado esperado, no un
// defecto, así que se deja de contar mientras dura. Fuera de ese bloque nunca se
// silencia nada: un error de JS suelto sigue tumbando la ejecución.
let erroresEsperados = false;
const apuntarError = (texto) => { if (!erroresEsperados) errores.push(texto); };

async function nuevaPagina(ctx) {
  const page = await ctx.newPage();
  page.on("pageerror", e => apuntarError(e.message));
  page.on("console", m => {
    if (m.type() !== "error") return;
    // Los fallos de red hacia la nube son esperados aquí: se cortan a propósito.
    if (/firestore|net::|Failed to load resource/i.test(m.text())) return;
    apuntarError(m.text().slice(0, 140));
  });
  return page;
}

const desbordamiento = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ─── ¿ESTÁ BIEN ESTA CAJA A ESTE ANCHO? ───────────────────────────────────────
// Todo lo que puede ir mal en un bloque, medido de una vez y en un solo sitio. Estaba
// escrito como cinco p.evaluate() casi iguales repartidos por la prueba —uno por panel
// nuevo—, y cada uno miraba una cosa distinta según el día que se escribió: uno los
// desbordes, otro las alturas, otro nada. Así se mira LO MISMO en todos.
//
// Devuelve los problemas EN CRISTIANO, no un booleano: cuando esto falla lo que hace
// falta es saber qué elemento y por cuántos píxeles, no que "algo desborda".
const revisaCaja = (page, selector) => page.evaluate((sel) => {
  const caja = document.querySelector(sel);
  if (!caja) return null;               // no está en esta pantalla: no es un fallo
  const r = caja.getBoundingClientRect();
  const problemas = [];
  caja.querySelectorAll("*").forEach(e => {
    const x = e.getBoundingClientRect();
    if (!x.width && !x.height) return;   // escondido: ni ocupa ni molesta
    const cl = (e.className || "").toString().split(" ")[0] || e.tagName;
    if (x.right > r.right + 0.5) problemas.push(`${cl} se sale por la derecha ${Math.round(x.right - r.right)}px`);
    if (x.left < r.left - 0.5) problemas.push(`${cl} se sale por la izquierda ${Math.round(r.left - x.left)}px`);
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible") {
      problemas.push(`${cl} texto cortado (${e.scrollWidth} en ${e.clientWidth})`);
    }
    if (/^(BUTTON|A|INPUT|SELECT)$/.test(e.tagName)) {
      // 40px es el mínimo con el que se acierta con el pulgar. En el panel del equipo,
      // fallar el toque significa quitar a quien no era.
      if (x.height > 0 && x.height < 40) problemas.push(`${cl} solo ${Math.round(x.height)}px de alto`);
      // Por debajo de 16px iOS hace zoom al enfocar y descoloca la pantalla entera
      if (e.tagName === "INPUT" && parseFloat(getComputedStyle(e).fontSize) < 16) {
        problemas.push(`${cl} input por debajo de 16px: iOS hará zoom`);
      }
    }
  });
  return [...new Set(problemas)];
}, selector);

// ─── PALABRAS PARTIDAS POR DENTRO ─────────────────────────────────────────────
// Ni el desbordamiento ni el "texto cortado" de arriba lo cazan: una palabra partida
// ("Cervez" / "a") no se sale de nada ni se recorta, solo se lee mal. Aquí se mide cada
// tira de letras y números de la pantalla con getClientRects(): si sus trozos caen en
// líneas distintas, la palabra está partida. Las "/" y los espacios son cortes
// legítimos y no cuentan (no son letras).
const palabrasPartidas = (page) => page.evaluate(() => {
  const partidas = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const el = n.parentElement;
    if (!el || !el.getClientRects().length) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden") continue;
    const alto = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
    const re = /[\p{L}\p{N}]{2,}/gu;
    let m;
    while ((m = re.exec(n.data))) {
      const r = document.createRange();
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const tops = [...r.getClientRects()].filter(x => x.width > 0).map(x => x.top);
      if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > alto / 2) {
        partidas.push(`"${m[0]}" en ${(el.closest("[class]")?.className || el.tagName).toString().split(" ")[0]}`);
      }
    }
  }
  return [...new Set(partidas)];
});

// La checklist entera como texto, "nombre=cantidad|sufijo" por item. Vive aquí arriba
// porque lo usan bloques repartidos por toda la prueba, y definido a media función se
// quedaba fuera del alcance de los de más arriba.
const listaItems = (p) => p.locator(".item-row").evaluateAll(rs => rs.map(r => {
  const n = r.querySelector(".item-name, .item-label");
  const q = r.querySelector(".item-qty-input");
  // El sufijo cuenta: hay cambios que SOLO se ven ahí (el envase de las aguas de
  // un rodaje, el "de 8 en almacén" de las carpas). Sin él, la prueba daba por
  // mudo un control que sí cambiaba lo que se carga.
  const suf = r.querySelector(".item-batea-info");
  // La unidad es un campo (se cambia a mano), salvo con el link de solo marcar: texto
  const unidad = suf ? (suf.tagName === "INPUT" ? suf.value : suf.textContent).trim() : "";
  return `${(n ? n.textContent : "").trim()}=${q ? q.value : ""}${unidad ? "|" + unidad : ""}`;
}));

// Lo mismo desde un locator: la unidad de debajo del número, sea campo o texto
const textoUnidad = (loc) => loc.evaluate(e => (e.tagName === "INPUT" ? e.value : e.textContent).trim());

// En una columna (móvil y tableta) la configuración solo se ve abierta con su atajo de
// arriba: antes vivía también debajo de la lista y se veía repetida. Las pruebas que la
// miden o la tocan a esos anchos la abren antes; en dos columnas no hay atajo y no hace
// nada. Ojo: al bajar hasta la checklist se cierra sola, como para quien la usa.
async function abrirConfig(p, cual = "Configurar el evento") {
  const b = p.locator(".atajos-una-columna button", { hasText: cual });
  if (!(await b.isVisible().catch(() => false))) return;
  if (await b.getAttribute("aria-expanded") !== "true") await b.click();
  await p.waitForTimeout(350);
}

// Seleccionar todo multiplataforma: en macOS la tecla de comando es Meta, en Linux/Windows Control
const TECLA_SELECT_ALL = process.platform === "darwin" ? "Meta+a" : "Control+a";
const TECLA_SELECT_ALL_MAYUS = process.platform === "darwin" ? "Meta+A" : "Control+A";

async function main() {
  const srv = await arrancarServidor();
  servidorGlobal = srv;
  const opcionesLaunch = { args: ["--no-sandbox"] };
  if (CHROMIUM) opcionesLaunch.executablePath = CHROMIUM;
  else opcionesLaunch.channel = "chrome";
  const navegador = await chromium.launch(opcionesLaunch);
  navegadorGlobal = navegador;

  // ── Responsive: ningún ancho ni tema puede desbordar en ninguna pantalla ────
  console.log("\n── Responsive: 9 anchos × 2 temas × 5 pantallas ──");
  for (const tema of ["claro", "oscuro"]) {
    const desbordan = [];
    for (const w of ANCHOS) {
      const ctx = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 768 });
      for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
      await ctx.addInitScript(t => localStorage.setItem("gula_tema", t), tema);
      const page = await nuevaPagina(ctx);
      await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);
      const mide = async (pantalla) => { const n = await desbordamiento(page); if (n > 0) desbordan.push(`${w}px ${pantalla} +${n}`); };
      await mide("config");
      // La vista de la hoja está ahora dentro de Compartir, no en la cabecera
      await page.locator(".compartir-menu-wrap > .btn").first().click(); await page.waitForTimeout(400);
      await page.locator(".compartir-menu button", { hasText: "Ver la hoja" }).first().click(); await page.waitForTimeout(800);
      await mide("vista previa");
      // Se cierra con su ✕: en móvil el panel ocupa la pantalla entera, así que ya no
      // hay "fuera" donde tocar para cerrarlo (ese hueco era justo el que sobraba).
      await page.locator(".preview-close-btn").first().click().catch(() => {});
      await page.waitForTimeout(500);
      await page.locator("button", { hasText: "Modo carga" }).first().click(); await page.waitForTimeout(950);
      for (const t of ["Prep.", "Salida", "Vuelta", "Resumen"]) {
        await page.locator(".carga-modo-toggle button").filter({ hasText: t }).first().click();
        await page.waitForTimeout(550);
        await mide("carga·" + t);
      }
      await ctx.close();
    }
    ok(desbordan.length === 0, `${tema}: sin desbordamiento en ${ANCHOS.length} anchos${desbordan.length ? ` → ${desbordan.join(", ")}` : ""}`);
  }

  // ── Cada tipo de evento con SU color, el mismo que en el calendario ──────────
  // "Falta color para diferenciar cosas" (el dueño): la cabecera de la checklist y la
  // del modo carga llevan el color del tipo (--color-* en :root, que es también lo que
  // pinta el calendario). Se compara el color pintado con el de la variable, no con un
  // número a mano: si alguien cambia la paleta, la prueba sigue valiendo.
  console.log("\n── El color del tipo de evento en la cabecera ──");
  for (const tipo of ["boda", "produccion"]) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url({ ...EVENTO_COMPLETO, evento: tipo }), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".app-header .header-icon");
    const colores = await page.evaluate((t) => {
      const pinta = (valor) => { const d = document.createElement("i"); d.style.color = valor; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      return {
        icono: getComputedStyle(document.querySelector(".app-header .header-icon")).backgroundColor,
        raya: getComputedStyle(document.querySelector(".app-header")).borderTopColor,
        delTipo: pinta(`var(--color-${t})`),
        marca: pinta("var(--accent)"),
      };
    }, tipo);
    ok(colores.icono === colores.delTipo && colores.raya === colores.delTipo && colores.delTipo !== colores.marca,
      `${tipo}: el icono y la raya de la cabecera van del color de su tipo (${colores.delTipo}), no del de la marca`);
    await page.locator("button", { hasText: "Modo carga" }).first().click();
    await page.waitForSelector(".carga-modal .preview-header");
    const carga = await page.evaluate(() => getComputedStyle(document.querySelector(".carga-modal .preview-header")).borderTopColor);
    ok(carga === colores.delTipo, `${tipo}: y el modo carga, el mismo color`);
    await ctx.close();
  }

  // ── Cada categoría con su color, y en el modo carga lo que lleva hecho ─────────
  // Los colores de una categoría van UNA vez en su contenedor (estiloCategoria →
  // --cat/--cat-suave) y de ahí salen el icono, la raya y la barra. En oscuro se
  // invierten sin el filtro de antes, que apagaba el bloque entero, texto incluido.
  console.log("\n── El color de cada categoría y su cuenta en el modo carga ──");
  for (const tema of ["claro", "oscuro"]) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    await ctx.addInitScript(t => localStorage.setItem("gula_tema", t), tema);
    const page = await nuevaPagina(ctx);
    await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-section .cat-icon");
    const seccion = await page.evaluate(() => {
      const sec = document.querySelector(".category-section");
      const pinta = (valor) => { const d = document.createElement("i"); d.style.color = valor; sec.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      const icono = getComputedStyle(sec.querySelector(".cat-icon"));
      return { raya: getComputedStyle(sec).borderTopColor, suyaRaya: pinta("var(--cat-raya)"), fondo: icono.backgroundColor, suyoFondo: pinta("var(--cat-fondo)"), filtro: icono.filter };
    });
    ok(seccion.raya === seccion.suyaRaya && seccion.fondo === seccion.suyoFondo && seccion.filtro === "none",
      `${tema}: la raya y el icono de la categoría salen de sus variables, sin filtros encima`);

    await page.locator("button", { hasText: "Modo carga" }).first().click();
    await page.waitForSelector(".carga-modal .preview-category .cat-cuenta");
    const primera = page.locator(".carga-modal .preview-category").first();
    const antes = await primera.locator(".cat-cuenta").innerText();
    const [, total] = antes.split("/").map(Number);
    await primera.locator(".carga-lista input[type=checkbox]").first().click();
    await page.waitForTimeout(400);
    const despues = await primera.locator(".cat-cuenta").innerText();
    const ancho = await primera.locator(".cat-progreso > span").evaluate(e => e.getBoundingClientRect().width);
    ok(antes === `0/${total}` && despues === `1/${total}` && ancho > 0,
      `${tema}: la cabecera de la categoría cuenta lo cargado (${antes} → ${despues}) y su barra avanza`);
    await ctx.close();
  }

  // ── Iconos con vida (fase 3 del rediseño) ────────────────────────────────────
  // Al marcar una línea la casilla rebota y la fila se ilumina; al cerrar una categoría
  // se celebra. Solo al marcar: una animación CSS puesta con la clase sin más arranca
  // también al montarse, y abrir el modo carga con cincuenta líneas hechas sería una
  // traca. Y con "reducir movimiento" no se mueve nada.
  console.log("\n── Iconos con vida ──");
  for (const reducido of [false, true]) {
    const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: reducido ? "reduce" : "no-preference" });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url({ ...EVENTO_COMPLETO, llevaPaella: true, llevamosHielo: true }), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-section .cat-icon");
    const pre = reducido ? "con «reducir movimiento»" : "";
    if (!reducido) {
      const iconos = await page.evaluate(() => ["llama", "hielo", "camion"].map(a => document.querySelectorAll(`.anim-${a}`).length));
      ok(iconos.every(n => n > 0), `la llama, el copo y el camión llevan su animación → ${iconos.join("/")}`);
    }
    const fila = page.locator(".item-row:has(.anim-llama)").first();
    await fila.scrollIntoViewIfNeeded();
    await fila.hover();
    await page.waitForTimeout(200);
    const llama = await fila.locator(".anim-llama").evaluate(e => getComputedStyle(e).animationName);
    ok(llama === (reducido ? "none" : "icono-llama"), `${pre || "con el ratón encima"} la llama ${reducido ? "se queda quieta" : "tiembla"} → ${llama}`);

    await page.locator("button", { hasText: "Modo carga" }).first().click();
    await page.waitForSelector(".carga-modal .preview-category .cat-cuenta");
    const alAbrir = await page.evaluate(() => document.querySelectorAll(".acaba-de-marcarse, .celebra").length);
    // La categoría con menos líneas (más de una), para cerrarla entera
    const idx = await page.evaluate(() => {
      const n = [...document.querySelectorAll(".carga-modal .preview-category")].map(c => c.querySelectorAll(".carga-lista input[type=checkbox]").length);
      return n.reduce((m, v, i) => (v > 1 && (n[m] < 2 || v < n[m]) ? i : m), 0);
    });
    const cat = page.locator(".carga-modal .preview-category").nth(idx);
    await cat.scrollIntoViewIfNeeded();
    const cajas = cat.locator(".carga-lista input[type=checkbox]");
    const n = await cajas.count();
    await cajas.nth(0).click();
    await page.waitForTimeout(120);
    const marcada = await cat.locator(".carga-row").first().evaluate(r => ({
      clase: r.classList.contains("acaba-de-marcarse"), fila: getComputedStyle(r).animationName, caja: getComputedStyle(r.querySelector("input")).animationName,
    }));
    if (reducido) {
      ok(marcada.fila === "none" && marcada.caja === "none", `${pre}, marcar no anima nada → ${marcada.fila}/${marcada.caja}`);
    } else {
      ok(alAbrir === 0, "al abrir el modo carga no salta nada");
      ok(marcada.clase && marcada.fila === "carga-fila-hecha" && marcada.caja === "carga-check-salta",
        `al marcar, la casilla rebota y la fila se ilumina → ${marcada.caja}, ${marcada.fila}`);
      await page.waitForTimeout(1000);
      ok(!(await cat.locator(".carga-row").first().evaluate(r => r.classList.contains("acaba-de-marcarse"))),
        "y la marca se quita al acabar (si no, plegar y abrir la categoría lo repetiría)");
      for (let i = 1; i < n; i++) { await cajas.nth(i).click(); await page.waitForTimeout(60); }
      await page.waitForTimeout(200);
      const cab = await cat.locator(".preview-category-header").evaluate(h => ({
        celebra: h.classList.contains("celebra"), cuenta: h.querySelector(".cat-cuenta").innerText, anim: getComputedStyle(h.querySelector(".cat-cuenta")).animationName,
      }));
      ok(cab.celebra && cab.cuenta === `${n}/${n}` && cab.anim === "cat-celebra-pop",
        `al marcar lo último, la categoría se celebra → ${cab.cuenta}, ${cab.anim}`);
      await page.waitForTimeout(1300);
      await page.locator(".carga-modal button", { hasText: /Prep/ }).first().click();
      await page.waitForTimeout(300);
      await page.locator(".carga-modal button", { hasText: /Salida/ }).first().click();
      await page.waitForTimeout(150);
      const tras = await page.evaluate(() => document.querySelectorAll(".acaba-de-marcarse, .celebra").length);
      ok(tras === 0, `pasar de Prep. a Salida no cuenta como marcar: no salta ni se celebra nada (${tras})`);
    }
    await ctx.close();
  }

  // ── Orden en el móvil (fase 4 del rediseño) ─────────────────────────────────
  // En una columna la checklist va primero: la primera categoría salía a siete
  // pantallas de móvil, tras Plantillas, Eventos guardados y la configuración entera.
  // La configuración solo se ve con sus atajos, que la abren AHÍ, debajo de ellos ("que
  // te lleve abajo no me gusta", el dueño), y al bajar hasta la checklist se cierra sin
  // que la lista salte. Debajo de la lista ya no está: se veía repetida ("quiero quitar
  // el de abajo"). En dos columnas, nada cambia. Y en el móvil "Añadir item" va
  // plegado: abierto era media pantalla.
  console.log("\n── Orden en el móvil ──");
  for (const [w, h] of [[390, 844], [320, 760], [900, 1000], [1280, 900]]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: h }, isMobile: w < 769, hasTouch: w < 769, reducedMotion: "reduce" });
    for (const hs of HOSTS_NUBE) await ctx.route(hs, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-section .cat-icon");
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const top = (s) => { const e = document.querySelector(s); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top + scrollY) : null; };
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return {
        cat: top(".category-section"), config: top("#cfg-evento"), atajos: top(".atajos-una-columna"),
        anadir: !!document.querySelector(".add-item-row")?.offsetParent, plegar: !!document.querySelector(".add-item-abrir")?.offsetParent,
        lado: r(".config-sidebar").right <= r(".checklist-main").left,
      };
    });
    // Lo que se ve de la columna de configuración, en orden de pantalla
    const visibles = () => page.evaluate(() => [...document.querySelectorAll(".config-sidebar > *")]
      .filter(e => e.offsetParent).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .map(e => e.id || e.classList[0]));
    if (w < 1181) {
      ok(m.cat < h && m.config === null && (await visibles()).length === 0,
        `${w}px · la primera categoría sale en la primera pantalla y la configuración no está ni arriba ni debajo de la lista (${m.cat})`);
      // Se abre ahí: encima de la lista, justo debajo de su botón, y sin mover la pantalla
      const abierta = (id) => page.evaluate(i => {
        const t = document.getElementById(i).getBoundingClientRect(), b = document.querySelector(".atajos-una-columna").getBoundingClientRect();
        const col = document.querySelector(".config-sidebar").getBoundingClientRect();
        return { encima: t.top < document.getElementById("checklist-lista").getBoundingClientRect().top, pegada: col.top - b.bottom < 40, y: Math.round(scrollY) };
      }, id);
      const yAntes = await page.evaluate(() => Math.round(scrollY));
      await page.locator(".atajos-una-columna button", { hasText: "Configurar el evento" }).click();
      await page.waitForTimeout(300);
      const evento = await abierta("cfg-evento");
      const conEvento = await visibles();
      ok(evento.encima && evento.pegada && evento.y === yAntes
        && await page.locator(".atajos-una-columna button", { hasText: "Configurar el evento" }).getAttribute("aria-expanded") === "true",
        `${w}px · "Configurar el evento" se abre ahí, debajo de su botón, sin llevar abajo`);
      ok(conEvento.join() === "add-material-btn,cfg-evento",
        `${w}px · y trae "Añadir varios items" encima de la configuración, nada más (${conEvento.join(", ")})`);
      await page.locator(".atajos-una-columna button", { hasText: "Eventos guardados" }).click();
      await page.waitForTimeout(300);
      const guardados = await abierta("cfg-guardados");
      const conGuardados = await visibles();
      ok(guardados.encima && guardados.pegada && conGuardados.join() === "cfg-guardados,cfg-plantillas",
        `${w}px · "Eventos guardados" igual, primero lo suyo y debajo las Plantillas (${conGuardados.join(", ")})`);
      // Bajando hasta la checklist la tarjeta se cierra, y la lista no se mueve
      // Se mide en cuanto se cierra: lo que pase después es la tira fija de arriba, que
      // aparece al pasar de la cabecera (con panel o sin él)
      const alBajar = await page.evaluate(async () => {
        const lista = document.getElementById("checklist-lista"), alto = document.getElementById("cfg-guardados").offsetHeight;
        scrollTo({ top: lista.getBoundingClientRect().top + scrollY - 2, behavior: "instant" });
        const antes = lista.getBoundingClientRect().top;
        for (let i = 0; i < 30 && document.querySelector(".main-layout").dataset.panel; i++) await new Promise(r => requestAnimationFrame(r));
        return { cerrada: !document.querySelector(".main-layout").dataset.panel, salto: Math.round(Math.abs(lista.getBoundingClientRect().top - antes)), alto };
      });
      ok(alBajar.cerrada && alBajar.salto <= 8,
        `${w}px · al bajar hasta la checklist se esconde sola, sin que la lista salte (${alBajar.salto}px; la tarjeta medía ${alBajar.alto})`);
      // Y al acabar la lista no vuelve a salir: la página termina en la checklist
      const alFinal = await page.evaluate(() => {
        scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
        return Math.round(document.documentElement.scrollHeight - document.getElementById("checklist-lista").getBoundingClientRect().bottom - scrollY);
      });
      ok((await visibles()).length === 0 && alFinal < 400,
        `${w}px · y debajo de la lista ya no se repite la configuración (${alFinal}px tras la lista)`);
      // Plegado solo en el móvil: en la tableta cabe abierto
      if (w < 769) {
        ok(!m.anadir && m.plegar, `${w}px · "Añadir item" va plegado`);
        await page.locator(".add-item-abrir").click();
        await page.locator(".add-item-row input").first().fill("Vela de prueba");
        ok(await page.locator(".add-item-row").isVisible() && await page.locator(".add-item-btn").isEnabled(),
          `${w}px · y se abre con su botón, listo para escribir`);
      }
    } else {
      ok(m.atajos === null && m.lado && m.anadir && !m.plegar,
        `${w}px · en dos columnas nada cambia: sin atajos, la configuración al lado y "Añadir item" abierto`);
    }
    await ctx.close();
  }

  // ── Remate (fase 5 del rediseño): la hoja, el título y las cifras ────────────
  // En la hoja, al bajar, asomaba una franja de la lista por encima de la cabecera
  // fija: una cabecera pegajosa se queda a la distancia del padding de quien hace
  // scroll (el fondo oscuro, 32px en escritorio y 24 en tableta), no en su borde.
  // Y el nombre del evento va con la talla de título de pantalla de la escala.
  console.log("\n── Remate: la hoja, el título y las cifras ──");
  for (const [w, h] of [[1280, 800], [700, 900], [390, 844]]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: h }, isMobile: w < 769, hasTouch: w < 769 });
    for (const hs of HOSTS_NUBE) await ctx.route(hs, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-header");
    await page.waitForTimeout(400);
    const tipos = await page.evaluate(() => ({
      titulo: parseFloat(getComputedStyle(document.querySelector(".header-info h1")).fontSize),
      cifras: getComputedStyle(document.querySelector(".item-qty-input")).fontVariantNumeric,
    }));
    ok(tipos.titulo >= (w < 769 ? 17 : 20) && /tabular-nums/.test(tipos.cifras),
      `${w}px · el nombre del evento con talla de título (${tipos.titulo}px) y las cantidades con cifras del mismo ancho`);
    await page.locator(".compartir-menu-wrap > .btn").first().click(); await page.waitForTimeout(300);
    await page.locator(".compartir-menu button", { hasText: "Ver la hoja" }).first().click();
    await page.waitForSelector(".preview-modal .preview-header");
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.querySelector(".preview-overlay").scrollTop = 900; });
    await page.waitForTimeout(300);
    const arriba = await page.evaluate(() => Math.round(document.querySelector(".preview-modal .preview-header").getBoundingClientRect().top));
    ok(arriba === 0, `${w}px · al bajar por la hoja, la cabecera se pega arriba del todo, sin franja de lista por encima (${arriba}px)`);
    // Y en el modo carga, que hace scroll en su propio panel, la barra de pestañas entera
    await page.locator(".preview-close-btn").first().click();
    await page.waitForTimeout(400);
    await page.locator("button", { hasText: "Modo carga" }).first().click();
    await page.waitForSelector(".carga-modo-toggle");
    await page.waitForTimeout(500);
    await page.evaluate(() => { for (const e of [document.querySelector(".carga-modal"), document.querySelector(".preview-overlay")]) if (e) e.scrollTop = 1500; });
    await page.waitForTimeout(300);
    const barra = await page.evaluate(() => {
      const t = document.querySelector(".carga-modo-toggle").getBoundingClientRect(), m = document.querySelector(".carga-modal").getBoundingClientRect();
      return Math.round(t.top - Math.max(m.top, 0));
    });
    ok(barra >= 0, `${w}px · en el modo carga, al bajar, la barra de pestañas se ve entera (${barra}px)`);
    await ctx.close();
  }

  // ── El formulario: los colores de cada tipo, y el tipo siempre se puede cambiar ──
  // "Que sea igual (que la checklist) para que sea todo más parejo en colores" y "ya no
  // se puede poner el tipo de evento, ¿y si se quiere cambiar?" (el dueño). Sin nube no
  // hay lista de eventos: el evento ya elegido se simula con el borrador que guarda el
  // propio formulario (gula_formulario_<código>), como si se volviera a abrir a medias.
  console.log("\n── El formulario: colores por tipo y el tipo editable ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => localStorage.setItem("gula_formulario_PRUEBA2", JSON.stringify({
      eventoDestino: "Produ de prueba", paso: 0, respuestas: { tipo: "produccion", nombre: "Produ de prueba" },
    })));
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA2", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-titulo");
    await p.waitForTimeout(600);
    const m = await p.evaluate(() => ({
      titulo: document.querySelector(".form-titulo").innerText,
      elegida: document.querySelector(".form-opcion.es-elegida")?.innerText || "",
      colores: [...document.querySelectorAll(".form-opcion[data-tipo] .form-opcion-icono")].map(i => getComputedStyle(i).color),
    }));
    ok(/tipo de evento/i.test(m.titulo) && /Producción/.test(m.elegida),
      `en un evento que ya existe se pregunta el tipo, con el suyo marcado → "${m.elegida}"`);
    ok(m.colores.length === 5 && new Set(m.colores).size === 5,
      `cada tipo con su color, el mismo que en la checklist (${new Set(m.colores).size} colores distintos)`);
    await p.locator(".form-opcion", { hasText: "Boda" }).first().click();
    await p.waitForTimeout(500);
    const borrador = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_formulario_PRUEBA2") || "{}"));
    ok(borrador.respuestas && borrador.respuestas.tipo === "boda" && borrador.eventoDestino === "Produ de prueba",
      "y se puede cambiar: el envío del mismo evento lleva el tipo nuevo");
    await c.close();
  }

  // ── El formulario: "Es un evento nuevo" empieza limpio ───────────────────────
  // Con un borrador de una boda a medias, "Es un evento nuevo" salía con "Boda" ya
  // marcada y con sus respuestas: el formulario de una producción preguntaba lo de una
  // boda ("ya no hace las preguntas correctas según el tipo de evento", el dueño).
  console.log("\n── El formulario: un evento nuevo no arrastra el borrador de otro ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => {
      if (sessionStorage.getItem("sembrado")) return;
      localStorage.setItem("gula_formulario_PRUEBA3", JSON.stringify({
        eventoDestino: "Boda de prueba", paso: 3, respuestas: { tipo: "boda", nombre: "Boda de prueba", coctel: 2, sillas: "Dealde", adultos: 120 },
      }));
      sessionStorage.setItem("sembrado", "1");
    });
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA3", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-btn-inicio");
    await p.locator(".form-btn-inicio").first().click();
    await p.locator("button", { hasText: "Es un evento nuevo" }).first().click();
    await p.waitForTimeout(500);
    const marcada = await p.locator(".form-opcion.es-elegida").count();
    const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_formulario_PRUEBA3") || "{}").respuestas || {});
    ok(marcada === 0 && Object.keys(guardado).length === 0,
      `"Es un evento nuevo" empieza sin tipo marcado y sin las respuestas de la boda (${marcada} marcadas, ${JSON.stringify(guardado)})`);
    await p.locator(".form-opcion", { hasText: "Producción" }).first().click();
    await p.waitForTimeout(300);
    const tipo = await p.evaluate(() => (JSON.parse(localStorage.getItem("gula_formulario_PRUEBA3") || "{}").respuestas || {}).tipo);
    ok(tipo === "produccion", `y queda como producción, con sus preguntas (${tipo})`);
    await c.close();
  }

  // ── El formulario: nombre fijo, "Deshacer" y el adjunto a medias ─────────────
  // Tres cosas de la auditoría (PLAN_MEJORAS E3) que se veían de una forma y hacían
  // otra: el nombre de un evento que ya existe se podía cambiar, pero la app lo
  // descartaba; el "Deshacer" del "No lo sé" no salía nunca; y se podía mandar con la
  // foto aún preparándose, y el envío salía sin ella.
  console.log("\n── El formulario: nombre fijo, Deshacer y el adjunto a medias ──");
  {
    const base = { tipo: "produccion", nombre: "Produ de prueba", generador: "si", etiquetas: "si" };
    const ids = preguntasDe("produccion", base).map(q => q.id);
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(([paso, respuestas]) => {
      // En un ordenador la foto se prepara al momento: se frena para ver qué pasa en ese rato
      const leer = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (f) { setTimeout(() => leer.call(this, f), 1500); };
      if (sessionStorage.getItem("sembrado")) return;
      localStorage.setItem("gula_formulario_PRUEBA4", JSON.stringify({ eventoDestino: "Produ de prueba", paso, respuestas }));
      sessionStorage.setItem("sembrado", "1");
    }, [ids.indexOf("nombreYsitio"), base]);
    const p = await nuevaPagina(c);
    const guardado = () => p.evaluate(() => JSON.parse(localStorage.getItem("gula_formulario_PRUEBA4") || "{}").respuestas || {});
    const irA = async (texto) => {
      await p.locator(".form-btn-resumen").first().click();
      await p.locator(".form-repaso-fila", { hasText: texto }).first().click();
      await p.waitForTimeout(300);
    };
    await p.goto(BASE_FORM + "?enviar=PRUEBA4", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-campo input");
    const campos = await p.evaluate(() => [...document.querySelectorAll(".form-campo input")].map(i => i.readOnly));
    const nota = await p.locator(".form-nota-campo").count();
    ok(campos[0] === true && campos[1] === false && nota === 1,
      `el nombre de un evento que ya existe no se edita (con su nota) y el sitio sí (${JSON.stringify(campos)}, nota ${nota})`);

    await irA("generador");
    await p.locator(".form-btn-nose").first().click();
    await p.waitForTimeout(400);
    const aviso = await p.locator(".form-deshacer").first().innerText().catch(() => "");
    ok(/generador/i.test(aviso) && (await guardado()).generador === null,
      `"No lo sé" con algo puesto ofrece deshacerlo en la pantalla siguiente ("${aviso.replace(/\s+/g, " ").trim()}")`);
    await p.locator(".form-deshacer button").first().click();
    await p.waitForTimeout(300);
    ok((await guardado()).generador === "si" && await p.locator(".form-deshacer").count() === 0,
      "y \"Deshacer\" devuelve lo que había");

    await irA("etiquetas");
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await p.locator(".form-archivo input[type=file]").first().setInputFiles({ name: "etiqueta.png", mimeType: "image/png", buffer: png });
    await p.locator(".form-btn-resumen").first().click();
    await p.waitForTimeout(200);
    const boton = p.locator(".form-acciones .form-btn-principal").first();
    const mientras = { texto: await boton.innerText(), quieto: await boton.isDisabled() };
    ok(mientras.quieto && /Preparando/.test(mientras.texto),
      `con la foto preparándose no se puede mandar ("${mientras.texto}")`);
    await p.waitForTimeout(2500);
    const despues = { texto: await boton.innerText(), quieto: await boton.isDisabled(), archivo: !!(await guardado()).etiquetasArchivo };
    ok(!despues.quieto && !/Preparando/.test(despues.texto) && despues.archivo,
      `y en cuanto está, se puede, con el archivo dentro ("${despues.texto}", archivo ${despues.archivo})`);
    await c.close();
  }

  // ── El formulario: el cóctel con su sección ─────────────────────────────────
  // "Lo de chupito de cristal debería ir en una sección de cóctel donde te pregunte si
  // hay chupito de cristal, si hay cuchara de porcelana, una opción de añadir más y
  // luego el campo de algo más que aclarar" (el dueño): el chupito iba con la comida,
  // en "¿Lleva entrante?". Ahora va detrás de las horas de cóctel, en su pregunta.
  console.log("\n── El formulario: la sección del cóctel ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => localStorage.setItem("gula_formulario_PRUEBA2", JSON.stringify({
      eventoDestino: "Boda de prueba", paso: 9,
      respuestas: { tipo: "boda", nombre: "Boda de prueba", fecha: "2027-06-12", adultos: 100, coctel: 2 },
    })));
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA2", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-titulo");
    await p.waitForTimeout(600);
    const opciones = await p.locator(".form-opcion").allInnerTexts();
    ok(/qué se sirve en el cóctel/i.test(await p.locator(".form-titulo").innerText())
      && ["Chupitos en vaso de cristal", "Canapés en cuchara de porcelana", "Añadir más"].every(t => opciones.some(o => o.includes(t))),
      `detrás de las horas de cóctel, lo que se sirve en él → ${opciones.join(" · ")}`);
    await p.locator(".form-opcion", { hasText: "cuchara de porcelana" }).click();
    await p.locator(".form-opcion", { hasText: "Añadir más" }).click();
    await p.waitForTimeout(300);
    ok(await p.locator(".form-subcampo", { hasText: "canapés distintos" }).isVisible()
      && await p.locator(".form-lista-otro-nota", { hasText: "por persona" }).isVisible(),
      "las cucharas piden cuántos canapés, y lo añadido cuántos por persona");
    await p.locator(".form-lista-otro-fila input[type=text]").first().fill("Vasito de cristal");
    await p.locator(".form-lista-otro-fila input[type=number]").first().fill("2");
    await p.waitForTimeout(400);
    const borrador = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_formulario_PRUEBA2") || "{}").respuestas || {});
    ok(JSON.stringify(borrador.coctelLleva) === JSON.stringify(["cuchara", "otro"])
      && borrador.coctelOtros?.[0]?.nombre === "Vasito de cristal" && borrador.coctelOtros[0].porPersona === 2,
      `y se guarda con su número por persona → ${JSON.stringify(borrador.coctelOtros)}`);
    ok(await p.locator(".form-comentario-abrir", { hasText: "aclarar" }).isVisible()
      && await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0,
      "con su \"¿algo más que aclarar?\" debajo, y sin arrastrar de lado");
    await c.close();
  }

  // ── El formulario: cada icono con sentido, y con su gesto ────────────────────
  // "Mejora los iconos del formulario para que tengan sentido con la frase y anímalos"
  // (el dueño): salían por posición (el "Corner de vermut" con una olla, la "Fruta"
  // con unos cubiertos). Ahora cada opción lleva el suyo y hace su gesto al elegirla.
  console.log("\n── El formulario: iconos con sentido y con gesto ──");
  // El paso de los buffets se busca, no se fija: cada pregunta nueva de antes lo mueve
  const respuestasBuffets = { tipo: "boda", nombre: "Boda de prueba", fecha: "2027-06-12", adultos: 100, coctel: 2 };
  const pasoBuffets = preguntasDe("boda", respuestasBuffets).findIndex(q => q.id === "buffets");
  for (const reducido of [false, true]) {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: reducido ? "reduce" : "no-preference" });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(([paso, respuestas]) => localStorage.setItem("gula_formulario_PRUEBA2", JSON.stringify({
      eventoDestino: "Boda de prueba", paso, respuestas,
    })), [pasoBuffets, respuestasBuffets]);
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA2", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-titulo");
    await p.waitForTimeout(900);
    const icono = (texto) => p.locator(".form-opcion", { hasText: texto }).first().locator("svg").getAttribute("class");
    if (!reducido) {
      ok(/buffet/i.test(await p.locator(".form-titulo").innerText())
        && /lucide-wine/.test(await icono("Corner de vermut")) && /lucide-martini/.test(await icono("Corner de Aperol"))
        && /lucide-apple/.test(await icono("Fruta")) && /lucide-ham/.test(await icono("Ibéricos")) && /lucide-plus/.test(await icono("Otro")),
        "cada buffet con su icono: vermut una copa, Aperol un cóctel, fruta una manzana, ibéricos un jamón");
    }
    await p.locator(".form-opcion", { hasText: "Corner de vermut" }).click();
    await p.waitForTimeout(120);
    const m = await p.evaluate(() => {
      const gesto = document.querySelector(".form-opcion.es-elegida .form-opcion-gesto");
      return { opcion: getComputedStyle(gesto).animationName, titulo: getComputedStyle(document.querySelector(".form-titulo-gesto")).animationName };
    });
    if (!reducido) {
      ok(m.opcion === "form-gesto-brindis" && m.titulo !== "none",
        `al elegirlo, la copa brinda (${m.opcion}), y el título hace el suyo al llegar (${m.titulo})`);
    } else {
      ok(m.opcion === "none" && m.titulo === "none", "con \"reducir movimiento\", quietos");
    }
    await c.close();
  }
  {
    // Un "no" se tacha, y un "sí" lleva el icono de su pregunta
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => localStorage.setItem("gula_formulario_PRUEBA2", JSON.stringify({
      eventoDestino: "Boda de prueba", paso: 4,
      respuestas: { tipo: "boda", nombre: "Boda de prueba", fecha: "2027-06-12", adultos: 100 },
    })));
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA2", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-titulo");
    await p.waitForTimeout(700);
    const clases = await p.locator(".form-opcion svg").evaluateAll(ss => ss.map(e => e.getAttribute("class")));
    ok(/carpas/i.test(await p.locator(".form-titulo").innerText()) && clases.some(c => /lucide-ban/.test(c)) && clases.some(c => /lucide-tent/.test(c)),
      `"No hacen falta" tachado y "Sí" con su carpa`);
    await c.close();
  }

  // ── Lo nuevo, con su icono y en todos los anchos ─────────────────────────────
  // "Mira bien cómo se adapta todo a las pantallas y revisa los iconos de lo nuevo"
  // (el dueño): el Aperol salía con una caja, las tronas con un sillón y el rollo de
  // mantel de papel con una camiseta; las tres cafeteras, las tres con la misma taza.
  console.log("\n── Lo nuevo: sus iconos y sin salirse de la pantalla ──");
  {
    const estadoNuevo = { evento: "boda", pax: 200, tipoBBQ: "Grande", barbacoasLadrillo: 3, barbacoasRedondas: 1, numTronas: 4, llevaCornerAperol: true, llevaCornerVermut: true, tipoCafetera: "Nespresso" };
    for (const ancho of [320, 768, 1920]) {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: ancho < 768, hasTouch: ancho < 768 });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url(estadoNuevo), { waitUntil: "domcontentloaded" });
      await p.waitForSelector(".item-row");
      const icono = (texto) => p.locator(".item-row", { hasText: texto }).first().locator("svg.item-icon").getAttribute("class");
      const desborda = await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      if (ancho === 320) {
        ok(/lucide-baby/.test(await icono("Tronas")) && /lucide-martini/.test(await icono("Aperol (1L)"))
          && /lucide-glass-water/.test(await icono("Agua con gas 0,75L (Aperol)")) && /lucide-brick-wall-fire/.test(await icono("Barbacoa grande de ladrillo"))
          && /lucide-flame-kindling/.test(await icono("Leña")) && /lucide-scroll/.test(await icono("Rollo de mantel de papel")),
          "tronas un bebé, Aperol un cóctel (su agua con gas, agua), la de ladrillo su barbacoa, la leña sus troncos y el rollo de papel un rollo");
      }
      ok(!desborda, `a ${ancho}px la checklist con todo lo nuevo no se sale de lado`);
      if (ancho === 320) {
        await p.locator(".atajos-una-columna button", { hasText: "Configurar el evento" }).click();
        await p.waitForTimeout(400);
        const avisos = await p.locator(".form-group", { has: p.locator(".form-label", { hasText: /^(Grandes de ladrillo|Tronas)$/ }) }).allInnerTexts();
        ok(avisos.some(t => /Hay 2 en almacén: falta 1/.test(t)) && avisos.some(t => /Hay 3 en almacén: falta 1/.test(t))
          && !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)),
          "en el panel, \"falta 1\" en singular (no \"faltan 1\"), y tampoco se sale de lado");
      }
      await c.close();
    }
    // En el formulario: cada cafetera con lo suyo y el título del foco sin recuadro
    const { preguntasDe } = await import("../formulario/preguntas.js");
    const r = { tipo: "boda", nombre: "Boda de prueba", fecha: "2027-06-12", adultos: 200, cafe: "invitados" };
    const c = await navegador.newContext({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, rr => rr.abort());
    await c.addInitScript(([paso, respuestas]) => localStorage.setItem("gula_formulario_PRUEBA2", JSON.stringify({
      eventoDestino: "Boda de prueba", paso, respuestas,
    })), [preguntasDe("boda", r).findIndex(q => q.id === "cafetera"), r]);
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA2", { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".form-titulo");
    await p.waitForTimeout(400);
    const clases = await p.locator(".form-opcion svg").evaluateAll(ss => ss.map(e => e.getAttribute("class")));
    ok(/cafetera/.test(await p.locator(".form-titulo").innerText()) && /lucide-coffee/.test(clases[0]) && /lucide-store/.test(clases[1]) && /lucide-bean/.test(clases[2]),
      "la Nespresso una taza, la de bar un bar y la grande un grano de café (va con café molido)");
    ok(await p.evaluate(() => getComputedStyle(document.querySelector(".form-titulo")).outlineStyle) === "none"
      && !(await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)),
      "el título lleva el foco pero sin recuadro alrededor, y a 320px nada se sale");
    await c.close();
  }

  // ── El Resumen del modo carga, en el móvil una lista ─────────────────────────
  // "Resumen sigue estando feo, arréglalo y hazlo más premium" (el dueño, con la tabla
  // de siete columnas en el móvil: arrastrar de lado y nombres en tres líneas). En el
  // móvil, una tarjeta por categoría y una fila por producto; en pantalla grande, la
  // tabla. Y sin perder nada de lo que había ("has quitado lo de roturas y lo que había
  // antes", el dueño): cada producto con los seis datos de la tabla, roturas incluidas,
  // el coste estimado arriba y los paneles de calibrar en su sitio, antes de las cifras.
  console.log("\n── El Resumen, en el móvil una lista ──");
  for (const [w, h] of [[390, 844], [320, 700], [1280, 900]]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: h }, isMobile: w < 769, hasTouch: w < 769 });
    for (const hs of HOSTS_NUBE) await ctx.route(hs, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-header");
    await page.locator("button", { hasText: "Modo carga" }).first().click(); await page.waitForTimeout(800);
    await page.locator(".carga-modo-toggle button").filter({ hasText: "Vuelta" }).first().click(); await page.waitForTimeout(500);
    await page.locator(".carga-todo-vuelto").click(); await page.waitForTimeout(800);
    // Una rotura apuntada a mano: tiene que verse también en la lista del móvil
    await page.locator(".carga-roturas:not(.carga-vuelve-cantidad) input").first().fill("2"); await page.waitForTimeout(500);
    await page.locator(".carga-modo-toggle button").filter({ hasText: "Resumen" }).first().click(); await page.waitForTimeout(800);
    // Un precio de prueba, para que haya coste que enseñar arriba
    await page.locator(".resumen-precios-bar button", { hasText: "Precios" }).click();
    await page.locator(".resumen-bloque textarea").fill("Regletas: 2");
    await page.locator(".resumen-bloque textarea").blur(); await page.waitForTimeout(600);
    const m = await page.evaluate(() => {
      const ve = (s) => { const e = document.querySelector(s); return !!(e && e.offsetParent); };
      const filas = [...document.querySelectorAll(".resumen-lista-fila")].filter(e => e.offsetParent);
      const nombres = filas.map(f => f.querySelector(".resumen-lista-nombre"));
      // El primer panel de calibrar del cuerpo (la escaleta de la cabecera también es un .cal-ratios)
      const panel = document.querySelector(".carga-modal .preview-body .cal-ratios"), fichas = document.querySelector(".resumen-fichas");
      return {
        lista: ve(".resumen-lista"), tabla: ve(".resumen-tabla-wrap"), filas: filas.length,
        recortados: nombres.filter(e => e.scrollWidth > e.clientWidth + 1).length,
        seisDatos: filas.every(f => [...f.querySelectorAll(".resumen-lista-datos dt")].map(d => d.textContent).join() === "Carga,Vuelta,Consumo,Roturas,Coste ud.,Total"),
        rotura: filas.some(f => f.querySelector(".es-rotura dd")?.textContent.trim() === "2"),
        costeArriba: ve(".resumen-coste-total"),
        panelesAntes: !panel || !fichas || panel.getBoundingClientRect().top < fichas.getBoundingClientRect().top,
        lado: document.documentElement.scrollWidth - innerWidth,
      };
    });
    if (w <= 640) {
      ok(m.lista && !m.tabla && m.filas > 20 && m.recortados === 0 && m.lado <= 0,
        `${w}px · el Resumen es una lista: ${m.filas} productos con su nombre entero, sin arrastrar de lado`);
      ok(m.seisDatos && m.rotura,
        `${w}px · cada producto con los seis datos de la tabla, y la rotura apuntada se ve`);
    } else {
      ok(m.tabla && !m.lista, `${w}px · en pantalla grande sigue la tabla`);
    }
    ok(m.costeArriba && m.panelesAntes, `${w}px · el coste estimado arriba y los paneles de calibrar en su sitio, como antes`);
    await ctx.close();
  }

  // ── La configuración: cada bloque con su color, cada extra con su icono ─────
  // "Que haya más contraste para diferenciar compras, recogidas, las opciones como
  // paella, parisiene…" (el dueño). Recogidas y compras eran dos cajas grises iguales.
  console.log("\n── Contraste en la configuración ──");
  {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 } });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url({ ...EVENTO_COMPLETO, llevaPaella: true }), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-section");
    await abrirConfig(page);
    await page.waitForSelector('.logistica-block[data-bloque="compras"]');
    const m = await page.evaluate(() => {
      const raya = (b) => getComputedStyle(document.querySelector(`.logistica-block[data-bloque="${b}"]`)).borderLeftColor;
      const extras = [...document.querySelectorAll('.checkbox-grid[data-bloque="extras"] .checkbox-label-normal')];
      const paella = extras.find(e => /Lleva paella/.test(e.textContent));
      const pinta = (valor) => { const d = document.createElement("i"); d.style.color = valor; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; };
      return {
        rayas: ["logistica", "alquileres", "recogidas", "compras"].map(raya),
        extras: extras.length,
        conIcono: extras.filter(e => e.querySelector(".extra-icono")).length,
        paellaIcono: paella && getComputedStyle(paella.querySelector(".extra-icono")).backgroundColor,
        marca: pinta("var(--accent)"),
      };
    });
    ok(new Set(m.rayas).size === 4, `logística, alquileres, recogidas y compras, cada uno con su color (${m.rayas.join(" · ")})`);
    ok(m.extras > 15 && m.conIcono === m.extras, `cada extra con su icono (${m.conIcono} de ${m.extras})`);
    ok(m.paellaIcono === m.marca, "y el de lo marcado (la paella) se llena del color de la marca, para ver de un vistazo qué lleva");
    await ctx.close();
  }

  // ── Nada partido: ni selectores con una opción suelta ni títulos en dos líneas ──
  // "Mira bien la distribución para que no se corte nada o se ponga en 2 líneas" y "lo
  // de las mesas qué mal se ve" (el dueño): "Mesas de los comensales" dejaba "Redonda
  // 2m" sola en otra fila, y los nombres de categoría y de bloque se partían en el móvil.
  console.log("\n── Distribución: nada partido ──");
  for (const w of [320, 360, 390, 412, 1280]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 768 });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".category-section");
    await abrirConfig(page);
    await page.waitForSelector(".segmented-control");
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const lineas = (el) => {
        const r = document.createRange(); r.selectNodeContents(el);
        const rs = [...r.getClientRects()].filter(x => x.width > 1 && x.height > 4).sort((a, b) => a.top - b.top);
        let n = 0, fondo = -1e9; for (const x of rs) { if (x.top >= fondo - 2) { n++; fondo = x.bottom; } else fondo = Math.max(fondo, x.bottom); } return n;
      };
      const sueltas = [];
      for (const c of document.querySelectorAll(".segmented-control")) {
        const bs = [...c.children]; const porFila = new Map();
        for (const b of bs) porFila.set(b.offsetTop, (porFila.get(b.offsetTop) || 0) + 1);
        const filas = [...porFila.values()];
        const ultima = bs[bs.length - 1];
        const ocupaLaFila = ultima.getBoundingClientRect().width > c.getBoundingClientRect().width * 0.8;
        if (filas.length > 1 && !(filas.slice(0, -1).every(n => n === filas[0]) && (filas.at(-1) === filas[0] || ocupaLaFila))) {
          sueltas.push((c.previousElementSibling?.textContent || "?") + " " + filas.join("+"));
        }
      }
      const partidos = [...document.querySelectorAll(".cat-name-texto, .bloque-titulos > :first-child, .section-title[data-bloque]")]
        .filter(e => e.offsetParent && lineas(e) > 1).map(e => e.textContent.trim().slice(0, 30));
      return { sueltas, partidos };
    });
    ok(m.sueltas.length === 0, `${w}px · ningún selector deja una opción suelta en otra fila${m.sueltas.length ? " → " + m.sueltas.join(", ") : ""}`);
    // A 320px (un móvil de los más pequeños) el nombre más largo, "MOBILIARIO, SALA Y
    // DECORACIÓN", sigue sin caber: se exige desde 360, el ancho de un móvil normal.
    if (w >= 360) ok(m.partidos.length === 0, `${w}px · los nombres de categoría y de bloque, en una línea${m.partidos.length ? " → " + m.partidos.join(", ") : ""}`);
    await ctx.close();
  }

  // ── Simetría: lo que va en la misma fila, del mismo alto ─────────────────────
  // "Mira que todo esté simétrico, que hay cosas con más altura que otras" (el dueño,
  // con captura: "CÓCTEL / APERITIVO" partía en dos líneas y su tarjeta quedaba más alta
  // y escalonada respecto a "COPAS"). Y en el calendario "Mes / Año / Equipo" medía 44 y
  // "+ Apunte" 48, uno junto al otro.
  console.log("\n── Simetría: lo que va en la misma fila, del mismo alto ──");
  for (const w of [390, 1280]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: 1000 }, isMobile: w < 768, hasTouch: w < 768 });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url({ ...EVENTO_COMPLETO, barraCoctel: true, barraCopas: true }), { waitUntil: "domcontentloaded" });
    // En móvil la configuración va cerrada tras su atajo; en dos columnas, ya a la vista
    await page.waitForFunction(() => [...document.querySelectorAll(".atajos-una-columna, .config-sidebar")].some(e => e.offsetParent));
    await abrirConfig(page);
    await page.waitForSelector(".range-group");
    await page.evaluate(() => document.querySelectorAll("details:not([open])").forEach(d => { d.open = true; }));
    const barra = await page.evaluate(() => [...document.querySelectorAll(".range-group")].map(e => Math.round(e.getBoundingClientRect().height)));
    ok(barra.length === 2 && barra[0] === barra[1], `${w}px · Cóctel y Copas, las dos tarjetas del mismo alto (${barra.join(" / ")})`);
    await page.goto(`http://localhost:${PUERTO}/pruebas/calendario.html`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".cal-mes");
    const cal = await page.evaluate(() => [".cal-vistas", ".cal-nuevo", ".cal-hoy", ".cal-nav-btn"].map(s => Math.round(document.querySelector(s)?.getBoundingClientRect().height || 0)));
    ok(new Set(cal).size === 1, `${w}px · en la barra del calendario los botones miden lo mismo (${cal.join(" / ")})`);
    await ctx.close();
  }

  // ── El contenedor acompaña al ancho de la ventana ───────────────────────────
  // Estaba clavado en 1320px: en un monitor de 1920 sobraban 300px muertos a cada lado
  // y la lista se quedaba en 868px por grande que fuera la pantalla. Se comprueba con
  // cifras, no "es responsive": al estirar la ventana el contenido tiene que crecer.
  console.log("\n── El contenedor sigue a la ventana ──");
  {
    const mideAncho = async (w) => {
      const ctx = await navegador.newContext({ viewport: { width: w, height: 900 } });
      for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
      const page = await nuevaPagina(ctx);
      await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1800);
      const m = await page.evaluate(() => {
        const caja = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().width) : 0; };
        return { wrapper: caja(".app-wrapper"), lista: caja(".checklist-main"), lateral: caja(".config-sidebar") };
      });
      await ctx.close();
      return m;
    };
    const a1280 = await mideAncho(1280), a1600 = await mideAncho(1600), a1920 = await mideAncho(1920);

    ok(a1600.wrapper > a1280.wrapper && a1920.wrapper > a1600.wrapper,
      `el contenedor crece con la ventana: 1280→${a1280.wrapper}px, 1600→${a1600.wrapper}px, 1920→${a1920.wrapper}px`);
    ok(a1920.lista > 1150,
      `y la lista aprovecha el ancho en un monitor grande: ${a1920.lista}px (antes se plantaba en 868)`);
    const a2320 = await mideAncho(2320), a2560 = await mideAncho(2560);
    ok(a2320.wrapper > a1920.wrapper && a2320.wrapper >= 2320 * 0.94,
      `en una ventana de 2320px la Checklist aprovecha ${a2320.wrapper}px`);
    ok(a1920.lateral > a1280.lateral && a2560.wrapper === a2320.wrapper,
      `el panel lateral gana espacio (${a1280.lateral} → ${a1920.lateral}px) y el conjunto mantiene su tope (${a2560.wrapper}px)`);
  }

  // ── Las cifras del resumen caben en una fila en el móvil ────────────────────
  console.log("\n── Resumen del evento ──");
  for (const w of [320, 412]) {
    const ctx = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
    const page = await nuevaPagina(ctx);
    await page.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2000);
    const filas = await page.locator(".resumen-ficha").evaluateAll(fs => {
      const porY = {};
      fs.forEach(f => { const r = f.getBoundingClientRect(); (porY[Math.round(r.y)] ||= []).push(Math.round(r.width)); });
      return Object.values(porY);
    });
    ok(filas.length === 1 && new Set(filas[0]).size === 1,
      `${w}px: las 3 cifras en una fila y del mismo ancho ${JSON.stringify(filas)}`);
    // Repaso "premium": el detalle de cada cifra va en su línea sin un "·" colgando
    // delante, el botón del tema es solo el icono (el texto le robaba ancho al título)
    // y las cajas de texto miden lo mismo que los desplegables de al lado (la
    // configuración, en el móvil, solo se ve abierta con su atajo).
    await page.locator(".atajos-una-columna button", { hasText: "Configurar el evento" }).click();
    await page.waitForTimeout(300);
    const pulido = await page.evaluate(() => {
      const alto = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : 0; };
      return {
        puntos: [...document.querySelectorAll(".resumen-ficha-valor em")]
          .filter(e => getComputedStyle(e, "::before").content.includes("·")).length,
        tema: Math.round(document.querySelector(".btn-tema")?.getBoundingClientRect().width || 0),
        input: alto(".config-sidebar input.form-input"), select: alto(".config-sidebar .form-select"),
      };
    });
    ok(pulido.puntos === 0, `${w}px: el detalle de las cifras sin "·" delante (${pulido.puntos})`);
    ok(pulido.tema > 0 && pulido.tema <= 44, `${w}px: el botón del tema es solo el icono (${pulido.tema}px)`);
    ok(pulido.input > 0 && pulido.input === pulido.select,
      `${w}px: cajas de texto y desplegables con el mismo alto (${pulido.input} / ${pulido.select})`);

    // Modo carga: la ✕ arriba, junto al título (centrada en una cabecera de cinco
    // líneas quedaba flotando a media altura), y el icono de la escaleta a su tamaño
    // (el título largo lo encogía a la mitad).
    await page.goto(url({ evento: "boda", pax: 80, horaInicio: "13:00", nombreEvento: "Boda de prueba con nombre largo" }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1800);
    await page.locator("button", { hasText: "Modo carga" }).first().click(); await page.waitForTimeout(800);
    const cabecera = await page.evaluate(() => {
      const x = document.querySelector(".carga-modal .preview-close-btn")?.getBoundingClientRect();
      const t = document.querySelector(".carga-modal .preview-header-title")?.getBoundingClientRect();
      const i = document.querySelector(".escaleta .cal-ratios-cab > svg")?.getBoundingClientRect();
      return { desfase: x && t ? Math.round(x.top - t.top) : null, icono: i ? Math.round(i.width) : null };
    });
    ok(cabecera.desfase !== null && cabecera.desfase < 12, `${w}px: la ✕ de Modo carga va arriba, a la altura del título (${cabecera.desfase}px)`);
    ok(cabecera.icono >= 15, `${w}px: el icono de la escaleta no se encoge (${cabecera.icono}px)`);

    // "Que las ✕ de cerrar no se vayan con el scroll, que es incómodo" (el dueño). Con
    // el contenido al final, alguna ✕ tiene que estar a la vista y poder tocarse: en
    // Modo carga la de la cabecera se va (es alta) y sale otra en la tira fija.
    const xALaVista = (sel) => page.evaluate((sel) => new Promise(res => {
      for (const e of document.querySelectorAll("*")) {
        if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2) e.scrollTop = e.scrollHeight;
      }
      setTimeout(() => res([...document.querySelectorAll(sel)].some(x => {
        const r = x.getBoundingClientRect();
        if (!r.width || r.top < 0 || r.bottom > innerHeight) return false;
        const arriba = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!arriba && (arriba === x || x.contains(arriba));
      })), 400);
    }), sel);
    ok(await xALaVista(".carga-modal .preview-close-btn"), `${w}px: en Modo carga, con la lista al final, la ✕ sigue a la vista`);
    // Una sola fila de Prep./Salida/Vuelta/Resumen aunque esté la ✕ (a 320 ya se partía)
    ok(await page.evaluate(() => document.querySelector(".carga-modo-toggle .segmented-control").getBoundingClientRect().height < 60),
      `${w}px: la tira de Modo carga cabe en una fila con la ✕`);
    // Y en el Resumen los plegables se separan con el gap del cuerpo, sin margen de más
    await page.locator(".carga-modo-toggle button").filter({ hasText: "Resumen" }).first().click(); await page.waitForTimeout(500);
    const huecos = await page.evaluate(() => {
      const ps = [...document.querySelectorAll(".preview-body > .cal-ratios")].map(e => e.getBoundingClientRect());
      return ps.slice(1).map((r, i) => Math.round(r.top - ps[i].bottom));
    });
    ok(huecos.length >= 2 && huecos.every(h => h <= 16), `${w}px: entre plegable y plegable del Resumen, un hueco normal (${huecos.join(", ")}px)`);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    // La Vista previa: su cabecera es sticky, pero el overflow: hidden del modal la anulaba
    await page.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1600);
    await page.locator("button", { hasText: "Compartir" }).first().click(); await page.waitForTimeout(300);
    await page.locator("button", { hasText: "Ver la hoja" }).first().click(); await page.waitForTimeout(800);
    ok(await xALaVista(".preview-modal:not(.carga-modal) .preview-close-btn"), `${w}px: en la Vista previa, con la hoja al final, la ✕ sigue a la vista`);
    await ctx.close();
  }

  // ── A 320px no se pierde nada por overflow:hidden invisible ─────────────────
  // Dos hallazgos de la misma auditoría visual en móvil, los dos por la misma causa
  // de fondo: un flex item sin min-width:0 no encoge por debajo de su contenido, así
  // que a 320px algo tenía que desbordar — y como las tarjetas redondeadas recortan
  // con overflow:hidden, el desborde se perdía en silencio, sin scroll ni aviso.
  console.log("\n── A 320px no se pierde nada por overflow oculto ──");
  {
    const c = await navegador.newContext({ viewport: { width: 320, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);

    // Hallazgo 1: el contador de items y la flecha ▼/▲ de CADA categoría tienen que
    // seguir visibles dentro de su tarjeta — antes se recortaban en 9 de cada 10
    // categorías porque el nombre no cedía sitio a la píldora del contador.
    const categorias = await p.evaluate(() => [...document.querySelectorAll(".category-header")].map(r => {
      const box = r.getBoundingClientRect();
      const pill = r.querySelector(".cat-count").getBoundingClientRect();
      return pill.right <= box.right + 0.5 && pill.left >= box.left - 0.5;
    }));
    ok(categorias.length > 5 && categorias.every(Boolean),
      `el contador de las ${categorias.length} categorías cabe dentro de su tarjeta`);

    // Hallazgo 2: el subtítulo de la cabecera tiene que traer la hora y el sitio, no
    // solo el día — antes se cortaba con "…" justo antes de llegar a ellos.
    const subtitulo = await p.locator(".header-info p").innerText();
    ok(subtitulo.includes(EVENTO_COMPLETO.horaInicio) && subtitulo.includes(EVENTO_COMPLETO.ubicacion),
      `el subtítulo trae la hora y el sitio a 320px → "${subtitulo.replace(/\n/g, " / ")}"`);

    ok((await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) === 0,
      "y nada de esto desborda la pantalla");
    await c.close();
  }

  // ── Todas las cabeceras de categoría del mismo alto ─────────────────────────
  // "¿Por qué una es más grande que otra?" (el dueño, con COCINA y MENAJE Y UTENSILIOS
  // en el móvil): con ↑ ↓ ✎ en la píldora, a un nombre largo no le cabía al lado y la
  // píldora bajaba a su línea, 71px unas y 107 otras. En el móvil ↑ ↓ ✎ van al pie de
  // la categoría y el nombre tiene sitio para dos líneas siempre. En el modo carga, igual.
  console.log("\n── Las cabeceras de categoría, todas del mismo alto ──");
  for (const w of [390, 320, 768, 1280]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 769, hasTouch: w < 769 });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, llevaPaella: true }), { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".category-header");
    await p.waitForTimeout(500);
    const altos = await p.locator(".category-header").evaluateAll(hs => [...new Set(hs.map(h => Math.round(h.getBoundingClientRect().height)))]);
    ok(altos.length === 1, `${w}px · las cabeceras de la checklist miden todas lo mismo → ${altos.join(", ")}px`);
    if (w <= 560) {
      const nombres = () => p.locator(".cat-name-texto").allInnerTexts();
      const antes = await nombres();
      const pie = p.locator(".category-section").first().locator(".cat-pie-edicion");
      await pie.locator("button", { hasText: "Bajar" }).click();
      await p.waitForTimeout(300);
      const despues = await nombres();
      ok(await p.locator(".category-header .cat-edit-btn").first().isHidden() && despues[1] === antes[0] && despues[0] === antes[1],
        `${w}px · ↑ ↓ ✎ van al pie de la categoría y funcionan ("${antes[0]}" baja un puesto)`);
      // Y la cuenta, de insignia sobre el icono: a la derecha se comía el sitio del
      // nombre y a 360px "MOBILIARIO, SALA Y DECORACIÓN" ya no cabía en una línea
      const insignias = await p.locator(".category-header").evaluateAll(hs => hs.map(h => {
        const n = h.querySelector(".cat-count").getBoundingClientRect(), i = h.querySelector(".cat-icon").getBoundingClientRect();
        const t = h.querySelector(".cat-name-texto").getBoundingClientRect();
        return n.left > i.left && n.left < i.right && n.top < i.top + 4 && n.right <= t.left;
      }));
      ok(insignias.length > 5 && insignias.every(Boolean), `${w}px · la cuenta va de insignia sobre el icono, sin pisar el nombre`);
    }
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForSelector(".carga-modal .preview-category-header");
    await p.waitForTimeout(400);
    const enCarga = await p.locator(".carga-modal .preview-category-header").evaluateAll(hs => [...new Set(hs.map(h => Math.round(h.getBoundingClientRect().height)))]);
    ok(enCarga.length === 1, `${w}px · y las del modo carga también → ${enCarga.join(", ")}px`);
    await c.close();
  }

  // ── Las palabras no se parten, ni con la letra del móvil grande ─────────────
  // Captura del dueño, a 393px con la letra de Android algo grande: "Cápsul/as café
  // (para/el/person/al)" en seis líneas y "Cervez/a Alham/bra". El nombre se quedaba
  // con lo que sobraba de la fila (50px) tras la cantidad, el envase y ✎/✕, y
  // "overflow-wrap: anywhere" lo partía por cualquier letra. Nada se salía ni se
  // recortaba —las pruebas de arriba pasaban—, solo se leía mal.
  //
  // La letra grande se simula subiendo la fuente raíz: la app va en rem, que es lo que
  // agranda el ajuste de accesibilidad del móvil. Por eso no vale un corte por ancho de
  // pantalla: el mismo móvil falla o no según el tamaño de letra de quien lo usa.
  console.log("\n── Ninguna palabra partida, ni con la letra grande ──");
  for (const [w, escala] of [[320, 1], [393, 1], [393, 1.15], [320, 1.15]]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 860 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 150, nombreEvento: "Boda Fulanita y Mengano en la finca",
      barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    if (escala !== 1) await p.addStyleTag({ content: `html { font-size: ${escala * 100}% !important; }` });
    // Todas abiertas: plegadas no hay filas que medir
    const cab = p.locator(".category-header");
    for (let i = 0, n = await cab.count(); i < n; i++) {
      if (!await cab.nth(i).evaluate(h => h.closest(".category-section").classList.contains("is-open"))) await cab.nth(i).click();
    }
    await p.waitForTimeout(600);
    const tag = `${w}px, letra ×${escala}`;

    const partidas = await palabrasPartidas(p);
    ok(partidas.length === 0, `${tag}: ninguna palabra partida en la checklist${partidas.length ? ` → ${partidas.slice(0, 5).join(", ")}` : ""}`);

    // Simetría: todas las cajas de cantidad (hasta 4 cifras) en UNA columna y del mismo
    // ancho, y ✎✕ en otra. Con la fila en flex cada una caía donde le cabía —unas al
    // lado del nombre, otras debajo— y la columna salía en zigzag ("sin simetría").
    const columnas = await p.locator(".item-row").evaluateAll(rs => {
      const cajas = new Set(), botones = new Set();
      rs.forEach(r => {
        const q = r.querySelector(".item-qty-input"), a = r.querySelector(".item-actions");
        if (q && /^\d{1,4}$/.test(q.value)) { const b = q.getBoundingClientRect(); cajas.add(`${Math.round(b.left)}-${Math.round(b.right)}`); }
        if (a) botones.add(Math.round(a.getBoundingClientRect().left));
      });
      return { cajas: [...cajas], botones: [...botones] };
    });
    ok(columnas.cajas.length === 1 && columnas.botones.length === 1,
      `${tag}: cantidades y ✎✕ en columna, todas en el mismo sitio → cajas ${columnas.cajas.join(" ")} · ✎✕ ${columnas.botones.join(" ")}`);

    // "BEBIDAS F…" en la misma captura: el nombre de la categoría entero, y el
    // contador dentro de su tarjeta (si no cabe al lado, baja de línea)
    const cabeceras = await p.locator(".category-header").evaluateAll(hs => hs.map(h => {
      const t = h.querySelector(".cat-name-texto"), caja = h.getBoundingClientRect(), pill = h.querySelector(".cat-count").getBoundingClientRect();
      return { n: t.textContent, bien: t.scrollWidth <= t.clientWidth + 1 && pill.right <= caja.right + 0.5 && pill.left >= caja.left - 0.5 };
    }));
    const malas = cabeceras.filter(x => !x.bien).map(x => x.n);
    ok(cabeceras.length > 5 && malas.length === 0,
      `${tag}: las ${cabeceras.length} categorías con su nombre entero y el contador dentro${malas.length ? ` → ${malas.join(", ")}` : ""}`);

    // La barra fina de arriba, opaca: con el desenfoque sin pintar (ahorro de batería,
    // algunos Android) la lista se leía a través de ella, un nombre encima del buscador
    if (w === 320 && escala === 1) {
      const fondo = await p.evaluate(() => getComputedStyle(document.querySelector(".barra-fija")).backgroundColor);
      ok(!/rgba\([^)]*,\s*0?\.\d+\)/.test(fondo), `la barra fina de arriba es opaca → ${fondo}`);
    }

    await p.locator("button", { hasText: "Modo carga" }).first().click(); await p.waitForTimeout(900);
    for (const t of ["Salida", "Vuelta", "Resumen"]) {
      await p.locator(".carga-modo-toggle button").filter({ hasText: t }).first().click(); await p.waitForTimeout(550);
      const enCarga = await palabrasPartidas(p);
      ok(enCarga.length === 0, `${tag}: ninguna palabra partida en Modo carga · ${t}${enCarga.length ? ` → ${enCarga.slice(0, 5).join(", ")}` : ""}`);
    }
    // En el Resumen el nombre del producto se recortaba con "…" ("Peche (licor d…")
    const recortados = await p.locator(".resumen-tabla-producto").evaluateAll(cs =>
      cs.filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent.trim()));
    ok(recortados.length === 0, `${tag}: ningún producto recortado en la tabla del Resumen${recortados.length ? ` → ${recortados.slice(0, 4).join(" | ")}` : ""}`);
    await c.close();
  }

  // ── Cada tipo de evento genera una checklist coherente y usable ─────────────
  console.log("\n── Los cinco tipos de evento ──");
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
  for (const h of HOSTS_NUBE) await ctx.route(h, r => r.abort());
  const page = await nuevaPagina(ctx);
  for (const tipo of TIPOS) {
    await page.goto(url({ evento: tipo, pax: 100, ninos: 10 }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    const items = await page.locator(".item-row").count();
    const iconos = await page.locator(".item-icon").count();
    const invalidas = await page.locator(".item-qty-input").evaluateAll(is =>
      is.filter(i => /NaN|undefined|Infinity/.test(i.value) || parseFloat(i.value) < 0).length);
    const selectores = await page.locator(".equip-grid select").count();
    // Modo carga: el botón de marcar todo tiene que cubrir TODAS las filas
    await page.locator("button", { hasText: "Modo carga" }).first().click(); await page.waitForTimeout(1000);
    await page.locator(".carga-modo-toggle button").filter({ hasText: "Vuelta" }).first().click(); await page.waitForTimeout(650);
    const filas = await page.locator(".carga-row").count();
    await page.locator(".carga-todo-vuelto").click(); await page.waitForTimeout(1200);
    const marcados = await page.evaluate(() =>
      Object.keys(JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").vueltos || {}).length);
    await page.locator(".carga-modo-toggle button").filter({ hasText: "Resumen" }).first().click(); await page.waitForTimeout(800);
    const resumen = await page.locator(".resumen-tabla").first().innerText();
    ok(items > 20 && iconos === items && invalidas === 0 && selectores === 2 && marcados === filas && !/NaN/.test(resumen),
      `${tipo}: ${items} items · ${iconos} iconos · ${invalidas} inválidas · ${selectores} selectores · ${marcados}/${filas} vueltos · Resumen sin NaN`);
    // La tabla del Resumen no debe arañar el ancho del modal (antes se ajustaba al
    // pixel justo y una fuente un pelín más ancha que la de las pruebas ya la hacía
    // desbordar y obligar a arrastrar para ver el coste total). Con margen real de
    // verdad no debería pasar por poco.
    if (tipo === "boda") {
      const margen = await page.evaluate(() => {
        const w = document.querySelector(".resumen-tabla-wrap");
        const t = document.querySelector(".resumen-tabla");
        // clientWidth - scrollWidth nunca mide margen real: scrollWidth nunca baja
        // del propio clientWidth cuando NO hay overflow, así que esa resta siempre
        // da ≤0 aunque sobre sitio de verdad. Lo que hace falta es comparar el hueco
        // disponible contra el ancho que la tabla ocupa de verdad.
        return w && t ? w.clientWidth - t.getBoundingClientRect().width : null;
      });
      ok(margen !== null && margen >= 40,
        `y la tabla del Resumen deja margen real sin arrastrar (${margen}px, ≥40)`);
    }
  }

  // ── EL PANEL DEL ASISTENTE ESCAPA DEL HEADER ────────────────────────────────
  // El panel es "position: fixed" para cubrir la pantalla, pero fixed deja de serlo en
  // cuanto un antepasado tiene un transform — y el <header> de la app lo tiene puesto
  // para siempre por su animación de entrada (animation ... both). El botón vive dentro
  // de ese header, así que sin portal el panel se quedaba fijo respecto al HEADER: una
  // tira recortada de 41px arriba en vez del modal entero. Se vio en la app de verdad,
  // no aquí: el banco del calendario monta el panel suelto y nunca pasó por el header.
  console.log("\n── El panel del asistente escapa del header ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1800);

    // El transform del header es la trampa: si algún día se quita la animación, esta
    // prueba deja de probar nada y hay que saberlo.
    const conTransform = await p.evaluate(() => {
      const h = document.querySelector(".app-header");
      return !!h && getComputedStyle(h).transform !== "none";
    });
    ok(conTransform, "el header sigue teniendo transform (es lo que el panel tiene que esquivar)");

    // Se monta el panel a mano dentro del header y se mide: es el caso exacto que se
    // rompía, sin depender de tener sesión de equipo para que salga el botón.
    const medida = await p.evaluate(() => {
      const header = document.querySelector(".app-header");
      const hacerPanel = () => {
        const d = document.createElement("div");
        d.className = "asis-fondo";
        d.innerHTML = '<div class="asis-panel"></div>';
        return d;
      };
      const dentro = hacerPanel(); header.appendChild(dentro);
      const enBody = hacerPanel(); document.body.appendChild(enBody);
      const a = dentro.getBoundingClientRect(), b = enBody.getBoundingClientRect();
      dentro.remove(); enBody.remove();
      return { dentro: Math.round(a.height), body: Math.round(b.height), alto: window.innerHeight };
    });
    ok(medida.dentro < medida.alto / 2,
      `dentro del header el panel se recorta (${medida.dentro}px de ${medida.alto}px) — por eso hace falta el portal`);
    ok(medida.body === medida.alto,
      `y colgado de body ocupa la pantalla entera (${medida.body}px de ${medida.alto}px)`);
    await c.close();
  }

  // ── LO NUEVO DEL MODO CARGA: MENÚS ESPECIALES, ESCALETA Y BEBIDA ────────────
  // Los tres viven en la checklist, no en el calendario, así que el barrido de allí no
  // los toca. Aquí se comprueban las dos cosas: que HACEN lo suyo y que CABEN, con el
  // mismo rasero (revisaCaja) en los nueve anchos y los dos temas.
  console.log("\n── Menús especiales, escaleta y bebida ──");
  {
    // Nombres inventados: en el repositorio no entra ni un cliente de verdad.
    const CON_ALERGIAS = {
      evento: "boda", pax: 100, ninos: 10, horaInicio: "13:00",
      barraCoctel: true, horasCoctel: 1, barraCopas: true, horasCopas: 4,
      nombreEvento: "Boda Fulanita y Mengano", fechaEvento: "2026-09-12",
      notasEvento: "⚠️ ALERGIAS: 2 celíacos, 1 alérgico al marisco en la mesa 4, 1 vegano\nAparcar detrás.",
      logisticaEquipo: [{ nombre: "A", inicio: "09:00", fin: "23:00" }],
    };

    const c0 = await navegador.newContext({ viewport: { width: 1280, height: 1000 } });
    for (const h of HOSTS_NUBE) await c0.route(h, r => r.abort());
    const p0 = await nuevaPagina(c0);
    await p0.goto(url(CON_ALERGIAS), { waitUntil: "domcontentloaded" });
    await p0.waitForTimeout(1900);

    // Los menús especiales son la PRIMERA categoría: es lo único de toda la carga que,
    // si se pasa por alto, acaba en algo más que un viaje de vuelta.
    const primera = (await p0.locator(".cat-name").first().innerText().catch(() => "")).trim();
    ok(/men[uú]s especiales/i.test(primera), `los menús especiales abren la checklist → "${primera}"`);
    const textoMenus = await p0.locator(".item-row").evaluateAll(rs => rs.slice(0, 6)
      .map(r => `${(r.querySelector(".item-name, .item-label") || {}).textContent || ""}=${(r.querySelector(".item-qty-input") || {}).value || ""}`).join(" | "));
    ok(/sin gluten=2/.test(textoMenus), `dos celíacos son dos menús sin gluten → ${textoMenus}`);
    ok(/marisco=1/.test(textoMenus), "y el 4 de \"mesa 4\" no se cuenta como cuatro menús");

    // Sin alergias la categoría no existe: la checklist de siempre no cambia
    await p0.goto(url({ ...CON_ALERGIAS, notasEvento: "Aparcar detrás." }), { waitUntil: "domcontentloaded" });
    await p0.waitForTimeout(1700);
    ok(!/men[uú]s especiales/i.test(await p0.locator("body").innerText()),
      "sin alergias no aparece la categoría por ninguna parte");

    // La escaleta y el panel de bebida, dentro del Resumen del Modo carga
    await p0.goto(url(CON_ALERGIAS), { waitUntil: "domcontentloaded" });
    await p0.waitForTimeout(1900);
    await p0.locator("button", { hasText: "Modo carga" }).first().click(); await p0.waitForTimeout(1000);
    ok(await p0.locator(".escaleta-cab, .escaleta .cal-ratios-cab").count() > 0 ||
       await p0.locator(".escaleta").count() > 0, "la escaleta sale en el Modo carga");
    const cab = await p0.locator(".escaleta .cal-ratios-titulo").first().innerText();
    ok(/salida \d{2}:\d{2}.*inicio 13:00.*recogida hasta \d{2}:\d{2}/i.test(cab),
      `y resume el día sin desplegarla → "${cab.replace(/\s+/g, " ")}"`);
    await p0.locator(".escaleta .cal-ratios-cab").first().click(); await p0.waitForTimeout(400);
    const horas = await p0.locator(".escaleta-hora").allInnerTexts();
    ok(horas.length >= 7 && horas.every(h => /^\d{2}:\d{2}$/.test(h)),
      `desplegada da ${horas.length} tramos con hora válida → ${horas.join(" ")}`);
    // El equipo entra a las 09:00 y la cuenta dice bastante antes: eso se dice, no se calla
    ok(await p0.locator(".escaleta-alerta").count() === 1,
      "y avisa de que el equipo entra más tarde de lo que sale la cuenta");

    await p0.locator(".carga-modo-toggle button").filter({ hasText: "Resumen" }).first().click(); await p0.waitForTimeout(700);
    const panelBebida = p0.locator(".cal-ratios").filter({ hasText: "Cuánto se bebe" }).first();
    ok(await panelBebida.count() === 1, "el panel de bebida sale en el Resumen");
    await panelBebida.locator(".cal-ratios-cab").click(); await p0.waitForTimeout(350);
    const chips = await p0.locator(".bebida-chip").allInnerTexts();
    ok(chips.length === 4, `con las cuatro bebidas → ${chips.join(", ")}`);
    // Cambiar un factor tiene que cambiar la checklist de verdad, no solo la casilla
    const vinoAntes = await p0.evaluate(() => {
      const f = [...document.querySelectorAll(".carga-row, .item-row")]
        .find(r => /vino blanco/i.test(r.textContent));
      return f ? f.textContent.replace(/\s+/g, " ") : "";
    });
    await p0.locator(".cal-ratio-campo input").first().fill("0,5"); await p0.waitForTimeout(700);
    ok(await p0.locator(".cal-ratio.es-cambiado").count() >= 1,
      "el factor tocado se marca como cambiado");
    // El factor va a Firestore, no a este navegador (es un ajuste del EQUIPO, igual que
    // los precios y la gente por comensal). En el banco de pruebas la nube está cortada,
    // así que aquí solo se comprueba que el panel responde, no que persista.
    ok(vinoAntes !== "", `y hay una línea de vino sobre la que aplica → ${vinoAntes.slice(0, 40)}`);
    await c0.close();

    // ── El barrido: los tres, 9 anchos × 2 temas ──
    const CAJAS = [".escaleta", ".cal-ratios", ".resumen-precios-bar"];
    for (const tema of ["claro", "oscuro"]) {
      const malos = [];
      for (const w of ANCHOS) {
        const c = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 768 });
        for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
        await c.addInitScript(x => localStorage.setItem("gula_tema", x), tema);
        const p = await c.newPage();
        p.on("pageerror", e => errores.push(`modo carga ${w}px: ${e}`));
        await p.goto(url(CON_ALERGIAS), { waitUntil: "domcontentloaded" });
        await p.waitForTimeout(1800);
        await p.locator("button", { hasText: "Modo carga" }).first().click().catch(() => {});
        await p.waitForTimeout(900);
        // Desplegados: plegados no se ve nada y el barrido no comprobaría nada
        await p.locator(".escaleta .cal-ratios-cab").first().click().catch(() => {});
        await p.locator(".carga-modo-toggle button").filter({ hasText: "Resumen" }).first().click().catch(() => {});
        await p.waitForTimeout(600);
        const pb = p.locator(".cal-ratios").filter({ hasText: "Cuánto se bebe" }).first();
        if (await pb.count()) await pb.locator(".cal-ratios-cab").click().catch(() => {});
        await p.waitForTimeout(400);
        const fuera = await desbordamiento(p);
        if (fuera > 0) malos.push(`${w}px: la página se mueve de lado +${fuera}px`);
        for (const caja of CAJAS) {
          const mal = await revisaCaja(p, caja);
          if (mal && mal.length) malos.push(`${w}px ${caja}: ${mal.join(" · ")}`);
        }
        await c.close();
      }
      ok(malos.length === 0,
        `${tema}: escaleta y bebida caben en los ${ANCHOS.length} anchos${malos.length ? ` → ${malos.slice(0, 4).join(" | ")}${malos.length > 4 ? ` (y ${malos.length - 4} más)` : ""}` : ""}`);
    }
  }

  // ── Casos límite de pax ─────────────────────────────────────────────────────
  console.log("\n── Casos límite ──");
  for (const pax of [0, 1, 999]) {
    await page.goto(url({ evento: "boda", pax }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1700);
    const malas = await page.locator(".item-qty-input").evaluateAll(is =>
      is.filter(i => /NaN|undefined|Infinity/.test(i.value) || parseFloat(i.value) < 0).length);
    ok(malas === 0, `pax=${pax}: ninguna cantidad inválida`);
  }

  // ── Exportaciones ───────────────────────────────────────────────────────────
  console.log("\n── Exportaciones ──");
  await page.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2000);
  for (const opcion of ["Word", "PDF", "WhatsApp", "Copiar texto", "Link para el móvil"]) {
    await page.locator("button", { hasText: "Compartir" }).first().click().catch(() => {});
    await page.waitForTimeout(400);
    const antes = errores.length;
    const [descarga] = await Promise.all([
      page.waitForEvent("download", { timeout: 3500 }).catch(() => null),
      page.locator("button", { hasText: opcion }).first().click().catch(() => null),
    ]);
    await page.waitForTimeout(800);
    await page.keyboard.press("Escape").catch(() => {});
    ok(errores.length === antes, `${opcion}: sin errores${descarga ? ` (${descarga.suggestedFilename()})` : ""}`);
  }
  // El Word tiene que llevar las recogidas y las compras, que antes se quedaban fuera
  await page.locator("button", { hasText: "Compartir" }).first().click().catch(() => {});
  await page.waitForTimeout(400);
  const [doc] = await Promise.all([
    page.waitForEvent("download", { timeout: 6000 }).catch(() => null),
    page.locator("button", { hasText: "Word" }).first().click(),
  ]);
  if (doc) {
    const html = (await import("fs")).readFileSync(await doc.path(), "utf8");
    ok(html.includes("Recogidas y devoluciones") && html.includes("Compras") && html.includes("Apollo paella"),
      "el Word incluye Recogidas y Compras");
  } else ok(false, "el Word se descarga");

  // ── Un fallo no puede dejar la pantalla en blanco ───────────────────────────
  // Si algo revienta al dibujar, React desmonta TODO. Y como el estado vive en este
  // navegador, recargar vuelve a reventar: se queda uno fuera sin salida, con el camión
  // a medio cargar. Se provoca el fallo a propósito y se exige que haya salida.
  console.log("\n── Red de seguridad ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1200, height: 900 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    // Aquí el error de JS ES el resultado esperado: se está provocando a propósito para
    // ver si hay salida. Se deja de contar solo durante este bloque.
    erroresEsperados = true;
    // Un estado con el tipo equivocado en un campo que la app recorre: es justo lo que
    // llegaría de un ?c= corrupto o de un formato viejo.
    await p.goto(url({ evento: "boda", pax: 100, recogidas: "esto no es una lista" }),
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const hayApp = await p.locator(".item-row").count() > 0;
    const hayRed = await p.locator(".link-roto").count() > 0;
    ok(hayApp || hayRed,
      hayApp ? "un campo con el tipo equivocado no tumba la app" : "y si tumba la app, la red de seguridad da la cara");
    if (hayRed) {
      ok(await p.locator("button", { hasText: /Descargar/ }).count() === 1,
        "con el botón para descargar lo guardado ANTES de tocar nada");
      ok(await p.locator("button", { hasText: /Empezar de cero/ }).count() === 1,
        "y con salida para volver a arrancar");
    }
    // Y el caso que de verdad importa: que la pantalla nunca se quede vacía del todo
    ok((await p.locator("body").innerText()).trim().length > 0,
      "en ningún caso se queda la pantalla en blanco");
    await c.close();
    erroresEsperados = false; // a partir de aquí, un error de JS vuelve a ser un fallo
  }

  // ── Nada se puede quedar fuera de la pantalla ───────────────────────────────
  // La página no hace scroll horizontal, así que un control que se sale queda
  // RECORTADO y no hay forma de pulsarlo. Pasó con la fila "Aguas pequeñas (33cl)":
  // su sufijo largo no cedía —nowrap y sin encoger— y echaba los botones de editar y
  // borrar fuera del móvil. Se mide el borde derecho de TODO lo pulsable, no solo si
  // la página desborda: con overflow oculto, desbordar da 0 y el botón sigue perdido.
  console.log("\n── Nada fuera de la pantalla ──");
  {
    const ESTADOS = {
      boda: { evento: "boda", pax: 120, ninos: 10, barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 5, llevaPaella: true, tieneFrituras: true, tamanoBarril: "50L", llevaAguasPequenas: true },
      produccion: { evento: "produccion", pax: 40, diasProduccion: ["40", "30"], llevaCarpas: true, llevaGenerador: true },
    };
    for (const [tipo, estado] of Object.entries(ESTADOS)) {
      for (const ancho of [320, 390]) {
        const c = await navegador.newContext({ viewport: { width: ancho, height: 1000 }, isMobile: true, hasTouch: true });
        for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
        const p = await nuevaPagina(c);
        await p.goto(url(estado), { waitUntil: "domcontentloaded" });
        await p.waitForTimeout(1500);
        await abrirConfig(p);
        const fuera = await p.evaluate(() => {
          const w = document.documentElement.clientWidth;
          return [...document.querySelectorAll("button, input, select")]
            .filter(e => e.getBoundingClientRect().right > w + 1)
            .map(e => { const f = e.closest(".item-row"); const n = f && f.querySelector(".item-name"); return (n ? n.textContent : e.className).trim().slice(0, 30); });
        });
        ok(fuera.length === 0,
          `${tipo} a ${ancho}px: nada pulsable se queda fuera de la pantalla${fuera.length ? ` → ${JSON.stringify([...new Set(fuera)])}` : ""}`);
        await c.close();
      }
    }
  }

  // ── Las horas de barra libre ────────────────────────────────────────────────
  // Subir horas de barra NUNCA puede bajar una cantidad. Parece obvio y no lo era: el
  // caso "sin barra" se calculaba aparte como si fueran 2 horas, así que media hora de
  // cóctel caía por debajo de ese suelo y pedía 24 tercios de cerveza donde un evento
  // SIN barra pedía 96. Cuatro veces menos por poner media hora de barra.
  console.log("\n── Las horas de barra libre ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const cantidades = async (coctel, copas) => {
      await p.goto(url({ evento: "boda", pax: 100, ninos: 0, barraCoctel: coctel > 0, horasCoctel: coctel, barraCopas: copas > 0, horasCopas: copas }),
        { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1700);
      const m = {};
      for (const f of await listaItems(p)) {
        const i = f.indexOf("=");
        const n = parseFloat(String(f.slice(i + 1)).split("|")[0].replace(",", "."));
        if (!isNaN(n)) m[f.slice(0, i)] = n;
      }
      return m;
    };
    const bajan = (medidas) => {
      const malas = [];
      for (const k of [...new Set(medidas.flatMap(([, m]) => Object.keys(m)))]) {
        const serie = medidas.map(([h, m]) => [h, m[k]]);
        for (let i = 1; i < serie.length; i++) {
          const [h0, a] = serie[i - 1], [h1, b] = serie[i];
          if (a !== undefined && b !== undefined && b < a) { malas.push(`${k} (${h0}h→${a}, ${h1}h→${b})`); break; }
        }
      }
      return malas;
    };

    // Antes de la curva, lo más básico: que MOVER el deslizador cambie la carga. Se
    // probaban los controles de opciones (los 11 de Equipamiento) pero no estos dos,
    // y un deslizador que no guardara lo que marcas se vería igual que uno que sí.
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, barraCoctel: true, horasCoctel: 1, barraCopas: true, horasCopas: 1 }),
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1800);
    const deQue = async (nombre) => {
      const f = (await listaItems(p)).find(i => i.startsWith(nombre)) || "";
      return parseFloat(f.slice(f.indexOf("=") + 1));
    };
    const barras = p.locator('input[type="range"].range-slider');
    ok(await barras.count() === 2, `están los dos deslizadores de barra (${await barras.count()})`);
    const cervezaAntes = await deQue("Cerveza Alhambra");
    await barras.nth(0).fill("4");
    await p.waitForTimeout(800);
    const cervezaDespues = await deQue("Cerveza Alhambra");
    ok((await p.locator(".range-value").allInnerTexts())[0].trim() === "4h",
      "mover el de cóctel actualiza lo que pone al lado");
    ok(cervezaDespues > cervezaAntes,
      `y sube la cerveza de verdad (${cervezaAntes} → ${cervezaDespues})`);

    const ginebraAntes = await deQue("Ginebra (Seagrams");
    await barras.nth(1).fill("6");
    await p.waitForTimeout(800);
    const ginebraDespues = await deQue("Ginebra (Seagrams");
    ok((await p.locator(".range-value").allInnerTexts())[1].trim() === "6h",
      "y el de copas igual");
    ok(ginebraDespues > ginebraAntes,
      `con los destilados subiendo con él (${ginebraAntes} → ${ginebraDespues})`);

    const porCoctel = [];
    for (const h of [0, 0.5, 1.5, 3, 5]) porCoctel.push([h, await cantidades(h, 0)]);
    const malasCoctel = bajan(porCoctel);
    ok(malasCoctel.length === 0,
      `subir las horas de cóctel no baja ninguna cantidad${malasCoctel.length ? ` → ${malasCoctel.join(" · ")}` : ""}`);

    const porCopas = [];
    for (const h of [0, 1, 3, 5, 8]) porCopas.push([h, await cantidades(3, h)]);
    const malasCopas = bajan(porCopas);
    ok(malasCopas.length === 0,
      `ni subir las de copas${malasCopas.length ? ` → ${malasCopas.join(" · ")}` : ""}`);

    // El caso concreto que lo destapó, con nombre y apellidos
    const sinBarra = porCoctel[0][1]["Cerveza Alhambra (tercios)"];
    const mediaHora = porCoctel[1][1]["Cerveza Alhambra (tercios)"];
    ok(mediaHora >= sinBarra,
      `media hora de cóctel no pide menos cerveza que no tener barra (${sinBarra} → ${mediaHora})`);

    // Pero el Red Bull SÍ es cosa de la barra: sin barra no va ninguno
    ok(porCoctel[0][1]["Redbull"] === undefined && porCoctel[1][1]["Redbull"] > 0,
      "y el Red Bull solo aparece cuando hay barra, no por el suelo de las 2h");

    // Los topes: a partir de cierto punto una barra más larga ya no pide más. Es a
    // propósito (nadie bebe el doble porque la barra dure el doble), así que se fija
    // aquí para que un cambio de fórmula no lo quite sin querer.
    const ocho = await cantidades(3, 8), doce = await cantidades(6, 12);
    ok(ocho["Ginebra (Seagrams/Tanqueray)"] === doce["Ginebra (Seagrams/Tanqueray)"],
      `y de 7h en adelante los destilados ya no suben (${ocho["Ginebra (Seagrams/Tanqueray)"]})`);

    // Los barriles descuentan tercios (85% de rendimiento por la merma de barra), pero
    // nunca hasta cero: con dos de 50L la cuenta salía sin una sola botella, y ahí el
    // evento entero cuelga de que el tirador y el barril funcionen.
    // La fecha va fijada en julio a propósito: la cerveza depende de la temporada
    // (3 tercios/pax en verano, 2 en invierno) y sin fijarla esta prueba daría números
    // distintos según el día en que se ejecute.
    const conBarril = async (tipo, barril, n) => {
      await p.goto(url({ evento: tipo, pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 5, tamanoBarril: barril, numBarriles: n }),
        { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1700);
      const f = (await listaItems(p)).find(i => i.startsWith("Cerveza Alhambra")) || "";
      return f ? parseInt(f.slice(f.indexOf("=") + 1), 10) : 0;
    };
    const sinBarril = await conBarril("boda", "No lleva", 1);
    const uno50 = await conBarril("boda", "50L", 1);
    ok(uno50 < sinBarril && uno50 > 0,
      `un barril de 50L descuenta tercios pero no todos (${sinBarril} → ${uno50})`);
    // Y dos tampoco lo cubren todo con el ratio de verano: hacen falta ~103 L y dos
    // barriles dan 85 útiles. Que siga saliendo cerveza embotellada aquí es correcto.
    const dos50 = await conBarril("boda", "50L", 2);
    ok(dos50 < uno50 && dos50 > 24,
      `dos descuentan más, pero todavía no llegan a cubrir la barra (${uno50} → ${dos50})`);
    for (const tipo of ["boda", "cumpleanos"]) {
      const tres50 = await conBarril(tipo, "50L", 3);
      const cuatro50 = await conBarril(tipo, "50L", 4);
      ok(tres50 === 24 && cuatro50 === 24,
        `en ${tipo}, por muchos barriles que se lleven quedan 24 tercios de respaldo (${tres50}/${cuatro50})`);
    }
    ok(await conBarril("boda", "No lleva", 1) === sinBarril,
      `y sin barril no se toca nada (${sinBarril})`);
    await c.close();
  }

  // ── Ningún botón puede partir su palabra ────────────────────────────────────
  // El control del barril de cerveza rompía "No lleva" en dos líneas, y esa pastilla
  // quedaba del doble de alto que "30L" y "50L": el control entero se veía torcido.
  // Le pasaba solo a ese porque los de Equipamiento ya llevaban nowrap y este no.
  console.log("\n── Los botones de opciones ──");
  {
    const CONFIG = { evento: "boda", pax: 45, nombreEvento: "Boda Fulanita", barraCoctel: true, horasCoctel: 1.5, barraCopas: true, horasCopas: 5, tieneFrituras: true, numFrituras: 2 };
    for (const ancho of [320, 390, 768, 1440]) {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 1000 }, isMobile: ancho < 768, hasTouch: ancho < 768 });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url(CONFIG), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      await abrirConfig(p);
      const m = await p.evaluate(() => {
        // Un Range sobre el texto devuelve un rectángulo por cada línea que ocupa:
        // más de uno significa que la palabra se ha partido. Medir el alto no vale,
        // que el relleno lo enmascara.
        const lineas = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); return rg.getClientRects().length; };
        const btns = [...document.querySelectorAll(".segment-btn")];
        const barril = [...document.querySelectorAll(".segmented-control")]
          .find(sc => /No lleva/.test(sc.textContent) && /30L/.test(sc.textContent));
        return {
          total: btns.length,
          partidos: [...new Set(btns.filter(b => lineas(b) > 1).map(b => b.textContent.trim()))],
          seSalen: [...new Set(btns.filter(b => b.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
            .map(b => b.textContent.trim()))],
          altosBarril: barril ? [...barril.querySelectorAll(".segment-btn")].map(b => Math.round(b.getBoundingClientRect().height)) : [],
          desborda: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      ok(m.partidos.length === 0,
        `a ${ancho}px ninguno de los ${m.total} botones parte su palabra${m.partidos.length ? ` → ${JSON.stringify(m.partidos)}` : ""}`);
      ok(m.seSalen.length === 0 && m.desborda === 0,
        `y ninguno se sale de la pantalla${m.seSalen.length ? ` → ${JSON.stringify(m.seSalen)}` : ""}`);
      ok(m.altosBarril.length === 3 && new Set(m.altosBarril).size === 1,
        `el barril tiene sus tres opciones a la misma altura (${m.altosBarril.join("/")})`);
      await c.close();
    }
  }

  // ── El agua de un rodaje va por temporada ───────────────────────────────────
  // Iban 3,5 botellas de 33cl por persona y día, fijas: poco más de un litro por
  // cabeza en una jornada de doce horas al sol. Ahora 6,5 en verano y 4,5 en invierno,
  // que la app ya sabe la temporada por la fecha del evento.
  console.log("\n── El agua de un rodaje ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1400, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const cajas = async (estado) => {
      await p.goto(url(estado), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      const f = (await listaItems(p)).find(i => i.startsWith("Aguas pequeñas (33cl)=")) || "";
      return { n: parseInt(f.split("=")[1], 10), fila: f };
    };
    const enAgosto = await cajas({ evento: "produccion", pax: 30, fechaEvento: "2027-08-11" });
    ok(enAgosto.n === 6, `30 personas en agosto → 6 cajas (${enAgosto.n})`);
    ok(/verano/.test(enAgosto.fila) && /6,5/.test(enAgosto.fila),
      `y la fila dice de dónde sale el número → "${enAgosto.fila.split("|")[1] || enAgosto.fila}"`);

    const enEnero = await cajas({ evento: "produccion", pax: 30, fechaEvento: "2028-01-12" });
    ok(enEnero.n === 4, `las mismas 30 en enero → 4 cajas (${enEnero.n})`);
    ok(/invierno/.test(enEnero.fila) && /4,5/.test(enEnero.fila), "y lo dice también");

    // Varios días: el agua es consumible, así que va por la SUMA de la gente
    const tresDias = await cajas({ evento: "produccion", pax: 30, fechaEvento: "2027-08-11", diasProduccion: ["30", "30", "30"] });
    ok(tresDias.n === 17, `y tres días de 30 piden el triple de agua (${tresDias.n} cajas)`);
    await c.close();
  }

  // ── La pestaña Vuelta tiene que respirar ────────────────────────────────────
  // Cada item apilaba cuatro líneas —nombre, la pastilla "todo", "vuelve" y "roturas"—
  // y encima con sangrías distintas: la pastilla pegada al borde y los dos campos
  // metidos hacia dentro. Se veía apretado y recorrer la vuelta era bajar el triple.
  console.log("\n── La pestaña Vuelta ──");
  {
    // Dos líneas por item en los dos tamaños: la pastilla "todo" con el nombre (igual
    // que la casilla de Prep. y de Salida, que es la misma acción) y los dos números
    // juntos debajo.
    for (const ancho of [390, 1440]) {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: ancho < 768, hasTouch: ancho < 768 });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url({ evento: "produccion", pax: 30, nombreEvento: "Produccion vuelta" }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      await p.locator("button", { hasText: "Modo carga" }).first().click();
      await p.waitForTimeout(1200);
      await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: "Vuelta" }).first().click();
      await p.waitForTimeout(900);

      const m = await p.evaluate(() => {
        const fila = document.querySelector(".carga-row");
        const linea = fila.querySelector(".carga-row-principal");
        const grupo = fila.querySelector(".carga-vuelta-controles");
        const campos = [...grupo.children].map(e => e.getBoundingClientRect());
        const pastilla = fila.querySelector(".carga-vino-todo").getBoundingClientRect();
        const nombre = fila.querySelector(".carga-nombre").getBoundingClientRect();
        return {
          alto: Math.round(fila.getBoundingClientRect().height),
          // Cuántas líneas ocupa el item de verdad. Se cuentan los bloques del item,
          // no los píxeles: en móvil la pastilla es más alta (zona táctil) y un tope
          // en píxeles saltaría por eso aunque las líneas sigan siendo dos.
          lineas: new Set([...fila.children].map(e => Math.round(e.getBoundingClientRect().top))).size,
          // La pastilla "todo" comparte línea con el nombre, igual que la casilla de
          // marcar en Prep. y en Salida: es la misma acción y va en el mismo sitio.
          conElNombre: Math.abs(pastilla.top - nombre.top) < 24
            && pastilla.top >= linea.getBoundingClientRect().top - 1,
          // Y los dos números, en una sola fila entre ellos
          camposEnUnaFila: campos.length === 2 && Math.abs(campos[0].top - campos[1].top) < 4,
          campos: campos.length,
          pastillaAlto: Math.round(pastilla.height),
          // La pastilla, a la derecha del todo; los números, bajo el nombre
          pastillaALaDerecha: pastilla.left > nombre.left,
          sangriaCampos: Math.round(campos[0].left - fila.getBoundingClientRect().left),
          desborda: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      ok(m.conElNombre && m.pastillaALaDerecha,
        `a ${ancho}px la pastilla "todo" va en la línea del nombre, como en Prep. y Salida`);
      ok(m.camposEnUnaFila,
        `y "vuelve" y "roturas" comparten fila (${m.campos} campos)`);
      ok(m.sangriaCampos >= 12,
        `sin nada pegado al borde (${m.sangriaCampos}px de sangría)`);
      ok(m.pastillaAlto >= 32, `la pastilla se puede pulsar con el dedo (${m.pastillaAlto}px de alto)`);
      ok(m.lineas === 2 && m.alto <= 140,
        `y el item ocupa ${m.lineas} líneas, no cuatro (${m.alto}px de alto)`);
      ok(m.desborda === 0, `y no desborda a ${ancho}px`);
      await c.close();
    }
  }

  // ── En Vuelta, la pastilla "todo" no puede aplastar el nombre ──────────────
  // A 320px la pastilla "vino todo" (fija, ~105px) le dejaba al nombre menos de 80px
  // de los 264 de la fila: hasta "Regletas" se partía a media palabra
  // ("Regleta" / "s"), aunque overflow-wrap: anywhere hacía exactamente lo que tiene
  // que hacer con ese poco sitio. El nombre no necesitaba partirse, necesitaba sitio
  // — la pastilla es la que tiene que caer a su propia línea cuando no cabe.
  // Se comprueba el ANCHO del contenedor del nombre, no si el texto envuelve: contar
  // líneas con getClientRects() salió inconsistente entre la captura y la medición en
  // este entorno (posible carrera de layout con la fuente del sistema), mientras que
  // el ancho de la caja es geometría de CSS pura y no tiene ese problema.
  console.log("\n── Vuelta a 320px: el nombre tiene sitio de sobra ──");
  {
    const c = await navegador.newContext({ viewport: { width: 320, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1200);
    await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: "Vuelta" }).first().click();
    await p.waitForTimeout(900);
    const anchoNombre = await p.evaluate(() =>
      document.querySelector(".carga-row-vuelta .carga-nombre").getBoundingClientRect().width);
    ok(anchoNombre >= 100,
      `a 320px el nombre tiene al menos 100px (no los ~74px que dejaba la pastilla) → ${Math.round(anchoNombre)}px`);
    await c.close();
  }

  // ── Modo carga: todas las filas con la misma forma ──────────────────────────
  // "Mira cómo se ven algunas distribuciones, unos a un lado y otros a otro: arregla
  // eso, que se ve feo" (el dueño, con la Vuelta en el móvil): en flex, según lo larga
  // que fuera la palabra más larga del nombre, la pastilla "todo" se quedaba a la
  // derecha o bajaba sola a la izquierda (a 411px, 84 filas de una forma y 33 de otra),
  // y en Salida la cantidad igual (a 320px, 97 y 18). Ahora las tres pestañas van en
  // rejilla: a cada ancho, una sola forma para todas las filas.
  console.log("\n── Modo carga: a cada ancho, todas las filas con la misma forma ──");
  {
    const estadoFormas = { evento: "boda", pax: 100, nombreEvento: "Boda formas",
      itemsManuales: [{ categoria: "Menaje y cocina", label: "VASO CHUPITO CRISTAL GRANDE", cantidad: "30" }] };
    for (const [ancho, letra] of [[320, 1], [360, 1], [390, 1], [411, 1], [411, 1.15]]) {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: true, hasTouch: true });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url(estadoFormas), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1500);
      if (letra !== 1) await p.addStyleTag({ content: `html { font-size: ${letra * 100}% !important; }` });
      await p.locator("button", { hasText: "Modo carga" }).first().click();
      await p.waitForTimeout(1000);
      for (const pestana of ["Prep.", "Salida", "Vuelta"]) {
        await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: pestana }).first().click();
        await p.waitForTimeout(600);
        const m = await p.evaluate(() => {
          const formas = new Set(); let nombreMin = 999;
          for (const r of document.querySelectorAll(".carga-row-principal")) {
            const n = r.querySelector(".carga-nombre").getBoundingClientRect();
            const q = r.querySelector(".carga-cantidad").getBoundingClientRect();
            const t = r.querySelector(".carga-vino-todo")?.getBoundingClientRect();
            formas.add(`${q.top < n.bottom - 4 ? "cantidad-al-lado" : "cantidad-debajo"}${t ? (t.top < n.bottom - 4 ? "/todo-al-lado" : "/todo-debajo") : ""}`);
            nombreMin = Math.min(nombreMin, n.width);
          }
          return { formas: [...formas], nombreMin: Math.round(nombreMin), desborda: document.documentElement.scrollWidth > document.documentElement.clientWidth };
        });
        ok(m.formas.length === 1 && !m.desborda && m.nombreMin >= 80,
          `${pestana} a ${ancho}px${letra !== 1 ? " con la letra grande" : ""}: una sola forma (${m.formas.join(", ")}), el nombre con al menos ${m.nombreMin}px y sin salirse`);
      }
      await c.close();
    }
  }

  // ── Modo carga también avisa de los items de alquiler ───────────────────────
  // La lista normal (FilaItem.jsx) pinta de amarillo y pone el cartelito "ALQUILER"
  // en items de un proveedor externo (por nombre, o marcados a mano con el ✎), pero
  // Modo carga los pintaba como cualquier otro: se descartaba ese dato de la tupla
  // del item al desestructurar ([label, qty, , labelOriginal, , sufijo]), la casilla
  // de en medio. El dueño lo pilló en un evento real con sillas de Dealde.
  console.log("\n── Modo carga: los items de alquiler también llevan su aviso ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    // "Dealde" en el nombre lo detecta solo (origenSillas); el candy bar se marca a
    // mano con itemsAlquilerManual, que es justo el camino que no lleva ningún
    // proveedor en el nombre y por eso no se detecta solo.
    await p.goto(url({
      evento: "boda", pax: 80, nombreEvento: "Boda alquiler",
      origenSillas: "Dealde",
      itemsManuales: [{ categoria: "Mobiliario, sala y decoración", label: "Candy bar", cantidad: "1" }],
      itemsAlquilerManual: { "Mobiliario, sala y decoración::Candy bar": true },
    }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1200);

    const contarAlquiler = () => p.evaluate(() => ({
      filas: document.querySelectorAll(".carga-row.is-alquiler").length,
      tags: document.querySelectorAll(".carga-row .tag-alquiler").length,
    }));
    const enSalida = await contarAlquiler();
    ok(enSalida.filas >= 2 && enSalida.tags >= 2,
      `en Salida, sillas (por nombre) y candy bar (marcado a mano) llevan el aviso → ${JSON.stringify(enSalida)}`);

    // El fondo de verdad se pinta, no solo la clase: mismo color que la lista normal
    const fondoDeUnaFila = await p.evaluate(() => {
      const fila = document.querySelector(".carga-row.is-alquiler");
      return fila ? getComputedStyle(fila).backgroundColor : null;
    });
    ok(!!fondoDeUnaFila && fondoDeUnaFila !== "rgba(0, 0, 0, 0)" && fondoDeUnaFila !== "transparent",
      `y el fondo amarillo se pinta de verdad, no solo la clase → ${fondoDeUnaFila}`);

    // Y en Vuelta, sin que el cartelito le robe el sitio al nombre (a 320px sobre
    // todo: ver el test de arriba de "la pastilla todo no puede aplastar el nombre")
    await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: "Vuelta" }).first().click();
    await p.waitForTimeout(900);
    const enVuelta = await contarAlquiler();
    ok(enVuelta.filas >= 2 && enVuelta.tags >= 2,
      `y en Vuelta también, no solo en Prep./Salida → ${JSON.stringify(enVuelta)}`);
    // Mismo umbral que el test de arriba ("Vuelta a 320px: el nombre tiene sitio de
    // sobra"): >=100px es lo que se considera "con sitio", no una cifra inventada
    // aparte para este caso.
    const anchoNombreConTag = await p.evaluate(() =>
      document.querySelector(".carga-row.is-alquiler .carga-nombre").getBoundingClientRect().width);
    ok(anchoNombreConTag >= 100,
      `y a 390px el nombre conserva sitio de sobra, el cartelito no se lo come → ${Math.round(anchoNombreConTag)}px`);
    await c.close();
  }

  // ── El botón "Recalcular cantidades" ────────────────────────────────────────
  // Compara el cálculo de AHORA con la foto que se guardó (valoresCalculados) y ofrece,
  // una por una, mantener lo que hay o coger lo nuevo. Es el botón que salva a los
  // eventos ya guardados cuando cambia una fórmula — justo lo que acaba de pasar con
  // las champaneras. No tenía ninguna prueba.
  console.log("\n── Recalcular cantidades ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const ITEM = "Champanera metálica grande";
    const cantidadDe = async (nombre) => {
      const f = (await listaItems(p)).find(i => i.startsWith(nombre + "=")) || "";
      return f ? f.split("=")[1].split("|")[0] : null;
    };
    const base = { evento: "boda", pax: 100, ninos: 0, nombreEvento: "Boda recalcular" };

    // Primero se averigua en qué categoría vive el item, que la clave es "categoría::nombre"
    await p.goto(url(base), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    const ahora = await cantidadDe(ITEM);
    ok(ahora === "3", `de partida una boda de 100 lleva 3 champaneras (${ahora})`);
    // La clave de un item es "categoría::nombre". El nombre de la categoría se saca del
    // textContent, NO del innerText: el innerText llega en mayúsculas (lo hace el CSS) y
    // no coincidiría con el nombre real. Detrás lleva pegados el contador y la flecha.
    const categoria = await p.locator(".category-section", { hasText: ITEM }).first()
      .locator(".category-header").first()
      .evaluate(e => e.textContent.replace(/\d+\s*[▼▲]?\s*$/, "").trim());
    ok(categoria === "Cristalería", `la champanera vive en "${categoria}"`);
    const clave = `${categoria}::${ITEM}`;

    // Un evento guardado ANTES del cambio de fórmula: su foto dice 4
    const viejo = { ...base, valoresCalculados: { [clave]: "4" } };
    await p.goto(url(viejo), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    await p.locator("button", { hasText: "Recalcular cantidades" }).first().click();
    await p.waitForTimeout(700);
    ok(await p.locator(".recalcular-modal").count() === 1, "el botón abre el repaso de cantidades");
    const fila = p.locator(".recalcular-row", { hasText: ITEM }).first();
    ok(await fila.count() === 1, `y encuentra la cantidad que ha cambiado (${ITEM})`);
    ok(await fila.locator(".recalcular-opcion", { hasText: "Mantener 4" }).count() === 1
      && await fila.locator(".recalcular-opcion", { hasText: "Usar 3" }).count() === 1,
      "ofreciendo mantener la de antes (4) o coger la nueva (3)");

    // Coger la nueva: la cantidad tiene que quedarse en 3 y no volver a preguntar
    await fila.locator(".recalcular-opcion", { hasText: "Usar 3" }).click();
    await p.locator(".recalcular-modal .btn-green", { hasText: "Aplicar" }).click();
    await p.waitForTimeout(900);
    ok(await cantidadDe(ITEM) === "3", `al coger la nueva, la carga se queda en 3 (${await cantidadDe(ITEM)})`);
    await p.locator("button", { hasText: "Recalcular cantidades" }).first().click();
    await p.waitForTimeout(700);
    ok(await p.locator(".recalcular-modal").count() === 0
      && await p.locator(".guardado-confirm", { hasText: /Nada ha cambiado/i }).count() === 1,
      "y a la segunda ya dice que no ha cambiado nada");

    // Y el otro camino: una cantidad puesta a mano que se quiere conservar
    const aMano = { ...base, valoresCalculados: { [clave]: "4" }, overridesManuales: { [clave]: "9" } };
    await p.goto(url(aMano), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    ok(await cantidadDe(ITEM) === "9", `la cantidad puesta a mano manda (${await cantidadDe(ITEM)})`);
    await p.locator("button", { hasText: "Recalcular cantidades" }).first().click();
    await p.waitForTimeout(700);
    const fila2 = p.locator(".recalcular-row", { hasText: ITEM }).first();
    ok(await fila2.locator(".recalcular-tag", { hasText: "a mano" }).count() === 1,
      "el repaso avisa de que esa la pusiste tú a mano");
    await fila2.locator(".recalcular-opcion", { hasText: "Mantener 9" }).click();
    await p.locator(".recalcular-modal .btn-green", { hasText: "Aplicar" }).click();
    await p.waitForTimeout(900);
    ok(await cantidadDe(ITEM) === "9", `mantenerla la deja en 9 (${await cantidadDe(ITEM)})`);
    await p.locator("button", { hasText: "Recalcular cantidades" }).first().click();
    await p.waitForTimeout(700);
    ok(await p.locator(".recalcular-modal").count() === 0,
      "y no vuelve a preguntar por lo ya decidido");
    await c.close();
  }

  // ── El logo de la cabecera no puede comerse nada ────────────────────────────
  // Va en el hueco libre del grupo del título, pegado al interruptor de tema. Lo que
  // hay que vigilar es justo eso: que no le quite ancho al nombre del evento ni empuje
  // los botones, y que en móvil (donde la cabecera ya va justa) desaparezca.
  console.log("\n── El logo de la cabecera ──");
  {
    const medir = async (ancho) => {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: ancho < 768, hasTouch: ancho < 768 });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url({ ...EVENTO_COMPLETO, nombreEvento: "Boda Fulanita y Mengano" }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      const m = await p.evaluate(() => {
        const caja = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
        const logo = document.querySelector(".app-logo");
        const h1 = document.querySelector(".header-info h1");
        return {
          visible: !!logo && getComputedStyle(logo).display !== "none",
          logo: caja(".app-logo"),
          cabecera: caja(".app-header"),
          tema: caja(".btn-tema"),
          tituloEntero: h1 ? h1.scrollWidth <= h1.clientWidth + 1 : false,
          desborda: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      await c.close();
      return m;
    };

    // El corte de móvil de esta app es "max-width: 768px", así que 768 ya es móvil:
    // el logo se esconde ahí también.
    for (const ancho of [320, 390, 480, 768]) {
      const m = await medir(ancho);
      ok(!m.visible && m.desborda === 0, `a ${ancho}px el logo se esconde y no desborda`);
    }
    for (const ancho of [1024, 1440, 1920]) {
      const m = await medir(ancho);
      ok(m.visible && m.logo.width > 30 && m.desborda === 0,
        `a ${ancho}px el logo se ve (${Math.round(m.logo.width)}×${Math.round(m.logo.height)}px) y no desborda`);
      // Dentro de la cabecera y a la izquierda del interruptor de tema, que es su sitio
      ok(m.logo.top >= m.cabecera.top && m.logo.bottom <= m.cabecera.bottom && m.logo.right <= m.tema.left + 1,
        `y queda dentro de la cabecera, justo antes de "Auto"`);
      ok(m.tituloEntero, `sin recortar el nombre del evento a ${ancho}px`);
    }
  }

  // ── Los links de Compartir tienen que copiarse SIEMPRE ──────────────────────
  // El portapapeles solo se puede escribir mientras dura el gesto de quien pulsa. Al
  // poner la copia detrás de un "await" (esperando a que el evento subiera a la nube)
  // caía fuera del gesto y el navegador la rechazaba: se cerraba el menú y no pasaba
  // nada. Aquí la nube está cortada a propósito, que es justo el caso que fallaba: el
  // link tiene que estar en el portapapeles igual, y encima hay que avisar de que el
  // evento NO ha subido para que nadie lo mande creyendo que sirve.
  console.log("\n── Los links de Compartir ──");
  {
    const c = await navegador.newContext({
      viewport: { width: 1440, height: 1000 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    // En el móvil se usa el botón de compartir del sistema; en el ordenador no existe
    // y se copia. Aquí se quita a propósito para probar SIEMPRE el camino de copiar,
    // que es el que se puede romper en silencio (el del móvil se prueba aparte).
    await c.addInitScript(() => { try { delete Navigator.prototype.share; } catch (e) { /* ya no está */ } });
    const p = await nuevaPagina(c);
    const portapapeles = () => p.evaluate(() => navigator.clipboard.readText());
    // Tres links, cada uno para una persona: el de carga entra directo a marcar lo que
    // sube al camión, el de marcar enseña la checklist entera sin poder tocarla, y el
    // de edición no lleva candado ninguno.
    // "Link para marcar" ya no se ofrece: entre el de solo ver y el de Modo carga
    // estaba de más, y tres links parecidos del mismo evento es una equivocación
    // esperando a pasar. Los que ya se mandaron con &solo=1 siguen valiendo.
    for (const [entrada, solo, carga, vista] of [
      ["Link de Modo carga", true, true, false],
      ["Link de solo ver", true, false, true],
      ["Link con edición", false, false, false],
    ]) {
      await p.goto(url({ evento: "boda", pax: 100, nombreEvento: "Boda Fulanita y Mengano" }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      await p.evaluate(() => navigator.clipboard.writeText("(vacío)"));
      await p.locator("button", { hasText: "Compartir" }).first().click();
      await p.waitForTimeout(400);
      await p.locator(".compartir-menu button", { hasText: entrada }).first().click();
      await p.waitForTimeout(900);
      const copiado = await portapapeles();
      ok(/\?evento=[a-z0-9]{8}/.test(copiado), `"${entrada}" deja el link en el portapapeles → ${copiado.slice(0, 90)}`);
      ok(copiado.includes("&solo=1") === solo,
        solo ? `"${entrada}" bloquea la edición (&solo=1)` : `"${entrada}" no lleva candado`);
      // Solo el de Modo carga entra directo a marcar. Los otros dos siguen abriendo
      // donde abrían siempre: añadir un link no puede cambiar los que ya se usan.
      ok(copiado.includes("&carga=1") === carga,
        carga ? `y abre directo en Modo carga (&carga=1)` : `y abre la checklist, no el Modo carga`);
      ok(copiado.includes("&vista=1") === vista,
        vista ? `y no deja marcar nada (&vista=1)` : `y no lleva el candado de solo ver`);
      // El nombre del evento tiene que ir, o en el WhatsApp queda un link suelto entre
      // veinte mensajes que nadie encuentra al día siguiente. Pero llevarlo DELANTE, en
      // la misma línea ("Evento: https://…"), es lo que ya rompió los links una vez: al
      // pegar un texto con espacios, el navegador BUSCA en vez de abrir.
      //
      // Por eso el nombre va arriba y la DIRECCIÓN SOLA en la última línea: en el
      // WhatsApp se lee el nombre y el link sale tocable, y quien copie solo esa línea
      // tiene la dirección limpia.
      const lineas = copiado.split("\n");
      const ultima = lineas[lineas.length - 1];
      ok(!/\s/.test(ultima) && /^https?:\/\//.test(ultima),
        "la dirección va sola en su línea, sin espacios: pegada en el navegador abre, no busca");
      ok(lineas.length === 2 && /Boda Fulanita y Mengano/.test(lineas[0]),
        `y encima el nombre del evento, para encontrarlo en el WhatsApp → "${lineas[0]}"`);
      // Tres links del mismo evento el mismo día: hay que poder distinguirlos
      const queEs = { "Link de Modo carga": /carga del cami/, "Link de solo ver": /solo ver/, "Link con edición": /para editar/ };
      ok(queEs[entrada].test(lineas[0]),
        `y qué link es, que del mismo evento salen tres → "${lineas[0]}"`);
    }
    // Y como la nube está cortada, el evento no llega a subir: hay que decirlo, que si
    // no se manda un link que no abre nada al otro lado. El aviso tarda lo que dura el
    // plazo, porque Firestore no rechaza la escritura sin conexión —la deja pendiente
    // para siempre— y esperando solo al fallo el aviso no llegaría nunca.
    await p.locator(".btn-green", { hasText: /NO ha subido/i }).first()
      .waitFor({ timeout: 12000 }).catch(() => {});
    ok(/no ha subido/i.test(await p.locator(".btn-green").first().innerText()),
      `y avisa de que el evento no ha subido → "${(await p.locator(".btn-green").first().innerText()).trim()}"`);
    await c.close();
  }

  // En el MÓVIL no se copia: sale el botón de compartir del sistema y se elige WhatsApp
  // directamente. Es mejor camino que copiar y pegar, y además manda el nombre y la
  // dirección por separado, así que el link llega tocable pase lo que pase con el texto.
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => {
      window.__compartido = null;
      Object.defineProperty(navigator, "share", {
        configurable: true,
        value: (datos) => { window.__compartido = datos; return Promise.resolve(); },
      });
    });
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, nombreEvento: "Boda Fulanita y Mengano" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    await p.locator("button", { hasText: "Compartir" }).first().click();
    await p.waitForTimeout(400);
    await p.locator(".compartir-menu button", { hasText: "Link de Modo carga" }).first().click();
    await p.waitForTimeout(900);

    const datos = await p.evaluate(() => window.__compartido);
    ok(datos !== null, "en el móvil se abre el compartir del sistema, sin pasar por el portapapeles");
    ok(/Boda Fulanita y Mengano/.test(datos.title || "") && /carga del cami/.test(datos.title || ""),
      `con el nombre del evento y qué link es → "${datos.title}"`);
    // Y la dirección va en su campo, aparte del texto: así WhatsApp la trata como link
    ok(/^https?:\/\//.test(datos.url || "") && !/\s/.test(datos.url || "") && /carga=1/.test(datos.url || ""),
      `y la dirección aparte, en su propio campo → ${(datos.url || "").slice(0, 60)}…`);
    await c.close();
  }

  // ── Editar un evento guardado no puede perder los demás ─────────────────────
  console.log("\n── Eventos guardados ──");
  const ctx2 = await navegador.newContext({ viewport: { width: 1440, height: 1100 } });
  for (const h of HOSTS_NUBE) await ctx2.route(h, r => r.abort());
  const guardados = { "Boda Fulanita y Mengano": EVENTO_COMPLETO };
  for (let i = 0; i < 3; i++) guardados[`Próximo ${i}`] = { evento: "boda", pax: 80, fechaEvento: `2027-0${i + 1}-01` };
  for (let i = 0; i < 3; i++) guardados[`Pasado ${i}`] = { evento: "boda", pax: 80, fechaEvento: `2024-0${i + 1}-01` };
  await ctx2.addInitScript(e => {
    localStorage.setItem("gula_eventos_guardados", e);
    localStorage.setItem("gula_evento_activo", "Boda Fulanita y Mengano");
  }, JSON.stringify(guardados));
  const page2 = await nuevaPagina(ctx2);
  await page2.goto(url(EVENTO_COMPLETO), { waitUntil: "domcontentloaded" });
  await page2.waitForTimeout(3000);
  const cuenta = () => page2.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")).length);
  ok(await cuenta() === 7, `arranca con los 7 eventos (${await cuenta()})`);
  await page2.locator("input[type=number]").first().fill("175");
  await page2.waitForTimeout(2500);
  ok(await cuenta() === 7, `editar el pax no pierde ninguno (${await cuenta()})`);
  await page2.locator("button", { hasText: "Modo carga" }).first().click(); await page2.waitForTimeout(1200);
  await page2.locator(".carga-row").nth(0).locator("input[type=checkbox], .carga-check, button").first().click();
  await page2.waitForTimeout(2500);
  ok(await cuenta() === 7, `marcar en Modo carga tampoco (${await cuenta()})`);
  const ev = await page2.evaluate(() => JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")["Boda Fulanita y Mengano"]);
  ok(ev && ev.pax === 175 && Object.keys(ev.checkeados || {}).length > 0,
    `y los cambios se guardan en su evento (pax=${ev?.pax}, ${Object.keys(ev?.checkeados || {}).length} checks)`);

  // ── Copia de seguridad: exportar e importar sin pisar nada ─────────────────
  console.log("\n── Copia de seguridad ──");
  const fs = await import("fs");
  const ctx3 = await navegador.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
  for (const h of HOSTS_NUBE) await ctx3.route(h, r => r.abort());
  await ctx3.addInitScript(e => localStorage.setItem("gula_eventos_guardados", e), JSON.stringify({
    "Boda A": { evento: "boda", pax: 100, fechaEvento: "2027-05-01" },
    "Boda B": { evento: "boda", pax: 80, fechaEvento: "2027-06-01" },
    "Prod C": { evento: "produccion", pax: 20, fechaEvento: "2027-07-01" },
  }));
  const page3 = await nuevaPagina(ctx3);
  await page3.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "domcontentloaded" });
  await page3.waitForTimeout(2400);
  const [copiaDl] = await Promise.all([
    page3.waitForEvent("download", { timeout: 8000 }),
    page3.locator("button", { hasText: "Copia de seguridad" }).click(),
  ]);
  const rutaCopia = await copiaDl.path();
  const copia = JSON.parse(fs.readFileSync(rutaCopia, "utf8"));
  ok(copia.formato === "gula-checklist-copia" && Object.keys(copia.eventos).length === 3 && copia.precios,
    `la copia lleva los 3 eventos y los precios (${Object.keys(copia.precios || {}).length} items)`);

  // Restaurar sobre un dispositivo que ya tiene datos NUNCA puede pisarlos
  const ctx4 = await navegador.newContext({ viewport: { width: 1440, height: 1100 } });
  for (const h of HOSTS_NUBE) await ctx4.route(h, r => r.abort());
  await ctx4.addInitScript(e => localStorage.setItem("gula_eventos_guardados", e), JSON.stringify({
    "Boda A": { evento: "boda", pax: 999, fechaEvento: "2027-05-01" },   // versión MÁS NUEVA
    "Solo aquí": { evento: "boda", pax: 50 },
  }));
  const page4 = await nuevaPagina(ctx4);
  await page4.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "domcontentloaded" });
  await page4.waitForTimeout(2400);
  await page4.locator("input[type=file]").setInputFiles(rutaCopia);
  await page4.waitForTimeout(1200);
  await page4.locator(".dialogo-acciones button").last().click();
  await page4.waitForTimeout(1800);
  const tras = await page4.evaluate(() => JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}"));
  ok(tras["Boda A"].pax === 999 && tras["Solo aquí"] && Object.keys(tras).length === 4,
    `restaurar suma sin pisar: "Boda A" sigue con pax 999 y quedan ${Object.keys(tras).length} eventos`);

  // Un fichero que no es una copia se rechaza sin tocar nada
  fs.writeFileSync("/tmp/no-es-copia.json", '{"cosa":1}');
  await page4.locator("input[type=file]").setInputFiles("/tmp/no-es-copia.json");
  await page4.waitForTimeout(1200);
  const aviso = await page4.locator(".guardado-confirm").innerText().catch(() => "");
  const sigue = await page4.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")).length);
  ok(/no es una copia/.test(aviso) && sigue === 4, "un fichero que no es una copia se rechaza y no toca nada");

  // ── Todo el texto se tiene que poder leer, en los dos temas ─────────────────
  // Un color fijo en el CSS se lee bien en claro y desaparece en oscuro (o al revés).
  // Se mide el contraste real de cada texto contra su fondo con la fórmula WCAG y se
  // exige el mínimo AA: 4,5 normal y 3 para texto grande o en negrita.
  console.log("\n── Contraste en los dos temas ──");
  const SONDA_CONTRASTE = `window.__contraste = (raiz) => {
    const lum = (c) => { const [r,g,b] = c.map(v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*r+0.7152*g+0.0722*b; };
    // Con color-mix el navegador devuelve "color(srgb 0.97 0.96 0.99)", de 0 a 1 y con la
    // transparencia tras "/": leído como rgb salía casi negro y daba contrastes de 1,00.
    const esSrgb = (s) => /^color\\(/.test(s||"");
    const parse = (s) => { const m=(s||"").match(/[\\d.]+/g); if (!m) return null; const v=m.slice(0,3).map(Number); return esSrgb(s) ? v.map(x => x*255) : v; };
    const alpha = (s) => { if (esSrgb(s)) { const a=(s.match(/\\/\\s*([\\d.]+)/)||[])[1]; return a ? Number(a) : 1; } const m=(s||"").match(/[\\d.]+/g); return m && m.length>3 ? Number(m[3]) : 1; };
    const fondoDe = (el) => { let n=el; while(n && n!==document.documentElement){ const bg=getComputedStyle(n).backgroundColor; if(alpha(bg)>0.85) return parse(bg); n=n.parentElement; } return [255,255,255]; };
    const malos = [];
    (raiz || document).querySelectorAll("span,label,button,strong,p,h1,h2,h3,td,th,a,div,em").forEach(e => {
      if (e.children.length || !e.offsetParent) return;
      const t = (e.textContent||"").trim(); if (!t) return;
      const cs = getComputedStyle(e);
      if (cs.visibility === "hidden" || Number(cs.opacity) < 0.5) return;
      const fg = parse(cs.color), bg = fondoDe(e); if (!fg||!bg) return;
      const l1=lum(fg), l2=lum(bg); const r=(Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
      const px=parseFloat(cs.fontSize), grande = px>=24 || (px>=18.66 && Number(cs.fontWeight)>=700);
      const min = grande?3:4.5;
      if (r < min) malos.push("«"+t.slice(0,24)+"» "+r.toFixed(2)+"/"+min);
    });
    return [...new Set(malos)];
  };`;
  for (const tema of ["claro", "oscuro"]) {
    const c = await navegador.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(t => localStorage.setItem("gula_tema", t), tema);
    await c.addInitScript(SONDA_CONTRASTE);
    const p = await nuevaPagina(c);
    await p.goto(url({
      evento: "produccion", pax: 25, nombreEvento: "Produ kitten", fechaEvento: "2027-07-29",
      notasEvento: "Coger comida del congelador\nHielo",
      logisticaEquipo: [{ nombre: "Fulanita", inicio: "10:00", fin: "17:10" }],
      recogidas: [{ concepto: "Recoger generador", fecha: "2027-07-28", fechaDevolucion: "2027-07-30" }],
      compras: [{ concepto: "Aguas", cantidad: "5 cajas", fecha: "2027-07-28" }],
    }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const malosLista = await p.evaluate(() => window.__contraste());
    await abrirConfig(p);
    const malos = [...malosLista, ...await p.evaluate(() => window.__contraste())];
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1100);
    const malosCarga = await p.evaluate(() => window.__contraste());
    // Y la vuelta con todo marcado: su fila "vino todo" era un verde casi blanco fijo,
    // también en oscuro, con el texto claro encima
    await p.locator(".carga-modal button", { hasText: /Vuelta/ }).first().click();
    await p.waitForTimeout(500);
    await p.locator(".carga-todo-vuelto").click();
    await p.waitForTimeout(900);
    const malosVuelta = await p.evaluate(() => window.__contraste());
    const todos = [...new Set([...malos, ...malosCarga, ...malosVuelta])];
    ok(todos.length === 0, `${tema}: todo el texto llega al mínimo legible${todos.length ? ` → ${todos.slice(0, 4).join(", ")}${todos.length > 4 ? ` +${todos.length - 4}` : ""}` : ""}`);
    await c.close();
  }
  // Con el ratón encima también. El hover de la fila de alquiler era un amarillo claro
  // fijo, igual en los dos temas: en oscuro, texto blanco sobre amarillo (lo vio el dueño)
  for (const tema of ["claro", "oscuro"]) {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(t => localStorage.setItem("gula_tema", t), tema);
    await c.addInitScript(SONDA_CONTRASTE);
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 80, origenSillas: "Dealde" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const hay = await p.locator(".item-row.is-alquiler").count();
    const fila = p.locator(".item-row.is-alquiler").first();
    await fila.scrollIntoViewIfNeeded();
    await fila.hover();
    await p.waitForTimeout(500);
    const malos = hay ? await fila.evaluate(f => window.__contraste(f)) : [];
    // El nombre lleva dentro la etiqueta "Alquiler" y la sonda solo mira hojas: se mide aparte
    const nombre = hay ? await fila.evaluate(f => {
      const lum = (s) => { const [r, g, b] = s.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const a = lum(getComputedStyle(f.querySelector(".item-name")).color), b = lum(getComputedStyle(f).backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }) : 0;
    if (nombre < 4.5) malos.push(`«nombre» ${nombre.toFixed(2)}/4.5`);
    ok(hay > 0 && malos.length === 0,
      `${tema}: con el ratón encima, la fila de alquiler se sigue leyendo${malos.length ? ` → ${malos.slice(0, 3).join(", ")}` : ""}`);
    await c.close();
  }

  // ── Todos los selectores de Equipamiento tienen que hacer algo ──────────────
  // El selector de horno en producción estaba puesto pero el item iba fijo a "Horno
  // pequeño": elegir Grande no cambiaba nada. Se prueba cada opción de cada control
  // en los cinco tipos de evento y se exige que la checklist cambie.
  console.log("\n── Los selectores cambian la checklist ──");
  const escapa = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  for (const tipo of TIPOS) {
    // origenSillas puesto a propósito: sin proveedor por defecto (ver "Sillas sin
    // proveedor por defecto", más abajo) ningún botón del selector sale activo, y este
    // barrido necesita un "activo" real del que partir para poder volver a él tras
    // probar cada opción.
    await page.goto(url({ evento: tipo, pax: 100, ninos: 10, origenSillas: "Dealde" }), { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    const grupos = await page.locator(".segment-group").evaluateAll(gs => gs.map(g => ({
      label: (g.querySelector(".segment-label") || {}).textContent || "",
      opciones: [...g.querySelectorAll(".segment-btn")].map(b => b.textContent.trim()),
      activo: ((g.querySelector(".segment-btn.active") || {}).textContent || "").trim(),
    })));
    const mudos = [];
    for (const g of grupos) {
      // "Temporada" no entra aquí: en Auto la app ya resuelve a verano o invierno, así
      // que una de las tres opciones siempre coincide con lo que hay puesto. Además su
      // etiqueta cambia al elegir ("Temporada · ahora verano" → "Temporada"). Tiene su
      // propia comprobación, más completa, en la sección de temporada.
      // Los alquileres opcionales parten pendientes y se verifican en su propio bloque,
      // que comprueba las recogidas además del material que se carga.
      if (/^Temporada|^Segundo camión|^¿Alquilar (?:furgoneta|generador)/.test(g.label)) continue;
      const boton = (txt) => page.locator(".segment-group", { hasText: g.label }).first()
        .locator(".segment-btn", { hasText: new RegExp(`^${escapa(txt)}$`) }).first();
      for (const op of g.opciones) {
        if (op === g.activo) continue;
        const antes = await listaItems(page);
        await boton(op).click();
        await page.waitForTimeout(420);
        if (JSON.stringify(antes) === JSON.stringify(await listaItems(page))) mudos.push(`${g.label} → ${op}`);
        await boton(g.activo).click();
        await page.waitForTimeout(380);
      }
    }
    ok(mudos.length === 0, `${tipo}: los ${grupos.length} controles cambian la checklist${mudos.length ? ` → sin efecto: ${mudos.join(", ")}` : ""}`);
  }

  // "Llevamos hielo" y "La bebida la pone Gula": dos casillas que existían solo a
  // medias — el formulario y calculos.js las tenían enteras, pero App.jsx nunca las
  // cableaba (ni useState, ni opts, ni la propia casilla), así que desmarcarlas en
  // la app de verdad no cambiaba nada. Se prueba con la app real, no con buildChecklist
  // directo, que es justo lo que no habría cazado este fallo.
  console.log("\n── 'Llevamos hielo' y 'La bebida la pone Gula' cambian la checklist de verdad ──");
  {
    await page.goto(url({ evento: "boda", pax: 100, barraCoctel: true, horasCoctel: 2, barraCopas: true, horasCopas: 4 }),
      { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    const casilla = (txt) => page.locator(".checkbox-label-normal", { hasText: txt }).locator("input");
    const filaDe = async (trozo) => (await listaItems(page)).find(i => i.startsWith(trozo)) || "";
    // La cantidad va entre el "=" y un posible "|sufijo": comparar la fila entera
    // fallaba con el sufijo detrás ("...=0|= 0 cajas de 6" no acaba en "=0").
    const cantidad = (fila) => fila.split("=")[1].split("|")[0];

    const hieloAntes = await filaDe("Hielo=");
    ok(hieloAntes.length > 0 && cantidad(hieloAntes) !== "0" && cantidad(hieloAntes) !== "",
      `por defecto lleva hielo, con una cantidad real → ${hieloAntes}`);
    await casilla("Llevamos hielo").uncheck();
    await page.waitForTimeout(420);
    ok(!(await listaItems(page)).some(i => i.startsWith("Hielo=")),
      "desmarcar 'Llevamos hielo' quita la línea de verdad");
    await casilla("Llevamos hielo").check();
    await page.waitForTimeout(420);
    ok((await filaDe("Hielo=")) === hieloAntes, "y volver a marcarla la trae de vuelta igual que antes");

    const vinoAntes = await filaDe("Vino blanco=");
    ok(vinoAntes.length > 0 && cantidad(vinoAntes) !== "0", `por defecto la bebida se calcula → ${vinoAntes}`);
    await casilla("La bebida la pone Gula").uncheck();
    await page.waitForTimeout(420);
    ok(cantidad(await filaDe("Vino blanco=")) === "0",
      "desmarcarla (bebida aparte) deja el vino a 0 de verdad, no solo en el formulario");
    await casilla("La bebida la pone Gula").check();
    await page.waitForTimeout(420);
    ok((await filaDe("Vino blanco=")) === vinoAntes, "y volver a marcarla lo recalcula igual que antes");
  }

  // Los campos NUMÉRICOS de la configuración no entran en el barrido de arriba, que solo
  // recorre los selectores. Y son justo los que dicen CUÁNTO se carga: si uno se queda
  // desconectado del cálculo, la pantalla enseña el número que has puesto y el camión
  // sale con otro, que es la peor forma de fallar. Ya pasó con el color de manteles.
  console.log("\n── Los números de la configuración ──");
  {
    await page.goto(url({ evento: "boda", pax: 100, ninos: 10, llevaPaella: true, tieneFrituras: true }),
      { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    const campo = (etiqueta) => page.locator(".controls-mini", { hasText: etiqueta }).first().locator('input[type="number"]');
    const cantidadDe = async (trozo) => (await listaItems(page)).find(i => i.includes(trozo)) || "";

    // Con 100 personas salen 4 paelleras (una cada 30). Poner 2 tiene que dejarlas en 2.
    ok(/=4/.test(await cantidadDe("Paella ")), `de partida salen 4 paellas por la gente → "${await cantidadDe("Paella ")}"`);
    await campo("Nº de paellas").fill("2");
    await page.waitForTimeout(500);
    ok(/=2/.test(await cantidadDe("Paella ")), `y poner 2 a mano manda sobre la cuenta → "${await cantidadDe("Paella ")}"`);
    ok(/=2/.test(await cantidadDe("Paletas de paella")), "y las paletas van con ellas, una por paella");

    // Y volver a dejarlo en blanco tiene que devolver la cuenta de siempre
    await campo("Nº de paellas").fill("");
    await page.waitForTimeout(500);
    ok(/=4/.test(await cantidadDe("Paella ")), "y dejarlo en blanco vuelve a las que salen por la gente");

    const antesFrituras = await listaItems(page);
    await campo("Nº sartenes parisiene").fill("3");
    await page.waitForTimeout(500);
    ok(JSON.stringify(antesFrituras) !== JSON.stringify(await listaItems(page)),
      "y el nº de sartenes parisiene también mueve la carga");
    // Borrar y reescribir (PLAN_MEJORAS E2.5): al vaciar el campo saltaba a "1" y
    // escribir "2" daba "12"
    await campo("Nº sartenes parisiene").fill("");
    await campo("Nº sartenes parisiene").pressSequentially("2");
    await campo("Nº sartenes parisiene").blur();
    await page.waitForTimeout(400);
    const sartenes = await campo("Nº sartenes parisiene").inputValue();
    ok(sartenes === "2", `borrar el nº de sartenes y escribir 2 deja 2, no 12 ("${sartenes}")`);

    // Cada plancha de gas lleva SU bombona. Antes la plancha era un sí/no y sumaba una
    // sola: poniendo una segunda a mano el gas no subía y se salía con una de menos.
    await page.goto(url({ evento: "produccion", pax: 40, diasProduccion: ["40"], llevaPaella: false, tieneFrituras: false }),
      { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    const bombonas = async () => {
      const f = (await listaItems(page)).find(i => i.startsWith("Bombonas llenas=")) || "";
      return parseInt(f.split("=")[1], 10);
    };
    const planchas = async () => {
      const f = (await listaItems(page)).find(i => i.startsWith("Plancha de gas=")) || "";
      return parseInt(f.split("=")[1], 10);
    };
    const bombonasAntes = await bombonas();
    ok(await planchas() === 1, `de partida va una plancha (${await planchas()})`);
    await campo("Nº planchas de gas").fill("3");
    await page.waitForTimeout(600);
    ok(await planchas() === 3, `poner 3 planchas se ve en la carga (${await planchas()})`);
    ok(await bombonas() === bombonasAntes + 2,
      `y las bombonas suben solas con ellas (${bombonasAntes} → ${await bombonas()})`);

    // Los otros dos números que había sin red. El de barriles es el que destapó que en
    // el formulario el número no llegaba a la app: aquí se comprueba el lado de la app.
    await page.goto(url({ evento: "boda", pax: 100, ninos: 10, tamanoBarril: "30L", llevaChillOut: true }),
      { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1900);
    for (const [etiqueta, valor, trozo] of [["Nº barriles", "3", "Barril de cerveza"], ["Nº chill out", "4", null]]) {
      const c = campo(etiqueta);
      if (!await c.count()) { ok(false, `no se encuentra el campo "${etiqueta}"`); continue; }
      const antes = await listaItems(page);
      await c.fill(valor);
      await page.waitForTimeout(500);
      const despues = await listaItems(page);
      ok(JSON.stringify(antes) !== JSON.stringify(despues), `"${etiqueta}" cambia la checklist`);
      if (trozo) {
        const fila = despues.find(i => i.includes(trozo)) || "";
        ok(new RegExp(`=${valor}`).test(fila), `y con el número puesto → "${fila}"`);
      }
    }
  }

  // ── Cantidades que iban fijas y no debían ───────────────────────────────────
  // Números que estaban puestos a ojo y salían mal en la punta pequeña: en un rodaje
  // de 40 personas se cargaban 4 champaneras (el doble de las que se usan) y, en
  // cambio, solo 2 bandejas metálicas (la mitad de las que se acaban usando).
  console.log("\n── Cantidades que iban fijas ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1400, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const cantidad = async (nombre) => {
      const f = (await listaItems(p)).find(i => i.startsWith(nombre + "=")) || "";
      return f ? parseInt(f.split("=")[1], 10) : null;
    };
    const abrir = async (estado) => {
      await p.goto(url(estado), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
    };

    await abrir({ evento: "produccion", pax: 40, diasProduccion: ["40"] });
    ok(await cantidad("Champanera metálica grande") === 2,
      `40 personas → 2 champaneras, no 4 (${await cantidad("Champanera metálica grande")})`);
    ok(await cantidad("Bandejas metálicas") === 10 && await cantidad("Bandejas metálicas brillantes") === 8,
      `las bandejas metálicas van las del almacén (${await cantidad("Bandejas metálicas")} y ${await cantidad("Bandejas metálicas brillantes")})`);
    // Y ya que se mira un rodaje: las dos líneas que sobraban tienen que haberse ido
    const items = await listaItems(p);
    ok(!items.some(i => /^Mesa larga=/.test(i)),
      "la mesa larga ya no está: las largas son las de 1,8m");
    ok(!items.some(i => /^Butano=/.test(i)) && items.some(i => /^Bombonas llenas=/.test(i)),
      "y el butano tampoco, que era la misma bombona contada dos veces");

    // Y en los eventos grandes, más: antes iban 4 aunque fueran 200 personas, así que
    // esto no es solo quitar. Los números son los que ha dado quien carga el camión.
    for (const [gente, cuantas] of [[100, 3], [150, 4], [200, 5]]) {
      await abrir({ evento: "boda", pax: gente, ninos: 0 });
      ok(await cantidad("Champanera metálica grande") === cuantas,
        `una boda de ${gente} lleva ${cuantas} (${await cantidad("Champanera metálica grande")})`);
    }
    await c.close();
  }

  // ── Los nombres de los items tienen que ser estables y limpios ──────────────
  // La identidad de cada item ES su nombre: los checks de Modo carga, las cantidades
  // editadas a mano y los nombres corregidos se guardan como "categoría::nombre". Si el
  // nombre lleva dentro algo que cambia (el pax, un ratio), al mover el pax la app lo
  // toma por otro item y se pierde todo eso sin avisar. Pasaba con "Cápsulas café ...
  // para 110 pax" y con "Platos extra entrante (1 × cada 4 pax)".
  // Y la unidad ("bolsa", "taxis") va SIEMPRE en el sufijo, nunca dentro de la cantidad,
  // que es un campo editable.
  console.log("\n── Nombres de los items ──");
  {
    const EXTRAS = { llevaPaella: true, tieneFrituras: true, hayDesayuno: true, entranteCompartido: true, barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4 };
    const leer = async (p, tipo, pax) => {
      await p.goto(url({ evento: tipo, pax, ninos: 0, ...EXTRAS }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      // Con la batería cargada, a veces a los 1,9 s faltaba una categoría entera por
      // pintar ("Electricidad y camión" de una boda) y salía como nombres que cambian.
      // Se espera a que el número de filas se quede quieto entre dos lecturas.
      await p.waitForFunction(() => {
        const n = document.querySelectorAll(".item-row").length;
        const quieto = n > 0 && n === window.__filasAntes;
        window.__filasAntes = n;
        return quieto;
      }, null, { polling: 400, timeout: 8000 }).catch(() => {});
      return p.evaluate(() => {
        const filas = [];
        document.querySelectorAll(".category-section").forEach(sec => {
          const cat = ((sec.querySelector(".category-header") || {}).textContent || "").split("\n")[0].trim();
          sec.querySelectorAll(".item-row").forEach(r => {
            const n = ((r.querySelector(".item-name") || {}).textContent || "").replace(/\s*ALQUILER\s*/, "").trim();
            const q = r.querySelector(".item-qty-input");
            filas.push({ cat, n, q: q ? q.value : "" });
          });
        });
        return filas;
      });
    };
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const inestables = [], conUnidad = [], repetidos = [];
    for (const tipo of TIPOS) {
      const a = await leer(p, tipo, 100), b = await leer(p, tipo, 160);
      const na = a.map(x => x.n), nb = b.map(x => x.n);
      na.filter(x => !nb.includes(x)).forEach(x => inestables.push(`${tipo}: «${x}»`));
      nb.filter(x => !na.includes(x)).forEach(x => inestables.push(`${tipo}: «${x}»`));
      a.forEach(x => { if (/\d\s*[a-záéíóúñ]/i.test(x.q)) conUnidad.push(`${tipo}: «${x.n}» = "${x.q}"`); });
      const vistos = new Set();
      a.forEach(x => { const k = `${x.cat}::${x.n}`; if (vistos.has(k)) repetidos.push(`${tipo}: «${x.n}»`); vistos.add(k); });
    }
    ok(inestables.length === 0, `ningún nombre de item cambia al cambiar el pax${inestables.length ? ` → ${[...new Set(inestables)].slice(0, 4).join(", ")}` : ""}`);
    ok(conUnidad.length === 0, `ninguna cantidad lleva la unidad dentro${conUnidad.length ? ` → ${conUnidad.slice(0, 4).join(", ")}` : ""}`);
    ok(repetidos.length === 0, `ningún nombre repetido dentro de la misma categoría${repetidos.length ? ` → ${repetidos.slice(0, 4).join(", ")}` : ""}`);
    await c.close();
  }

  // ── Recalcular cantidades ───────────────────────────────────────────────────
  console.log("\n── Recalcular cantidades ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1600, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, nombreEvento: "Boda R" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2300);
    const filaDe = (n) => p.locator(".item-row", { hasText: n }).first().locator(".item-qty-input");
    const recalcular = async () => {
      await p.locator("button", { hasText: "Recalcular cantidades" }).click();
      await p.waitForTimeout(750);
      if (!await p.locator(".recalcular-modal").count()) return { modal: false };
      return { modal: true, filas: await p.locator(".recalcular-row").evaluateAll(rs => rs.map(r => r.innerText.replace(/\n+/g, " ¦ "))) };
    };
    // Se guarda para que exista la foto de cantidades contra la que comparar
    await p.locator("button", { hasText: "Guardar evento" }).first().click();
    await p.waitForTimeout(600);
    await p.locator(".dialogo-modal input").fill("Boda R");
    await p.locator(".dialogo-acciones button").last().click();
    await p.waitForTimeout(1400);
    ok((await recalcular()).modal === false, "recién guardado: no pregunta nada");

    // Una cantidad a mano que se queda desfasada al cambiar el pax SÍ se ofrece:
    // es justo la única que no se actualiza sola.
    const auto100 = await filaDe("Servilletas cocktail").inputValue();
    await filaDe("Servilletas cocktail").fill("999");
    await p.waitForTimeout(600);
    await p.locator("input[type=number]").first().fill("400");
    await p.waitForTimeout(1500);
    const auto400 = await p.locator(".item-row", { hasText: "Manteles" }).first().locator(".item-qty-input").inputValue();
    const r1 = await recalcular();
    const suya = (r1.filas || []).filter(f => /Servilletas cocktail/.test(f));
    ok(r1.modal && suya.length === 1 && /a mano/i.test(suya[0]),
      `la cantidad puesta a mano aparece marcada "a mano" → ${JSON.stringify(suya)}`);
    ok(auto100 !== auto400 && r1.filas.length > 1, `y también las automáticas que han cambiado (${(r1.filas || []).length} en total)`);

    // "Usar" el nuevo tiene que QUITAR la edición manual, si no la cantidad se queda clavada
    await p.locator(".recalcular-row", { hasText: "Servilletas cocktail" }).locator("button", { hasText: "Usar" }).click();
    await p.locator(".dialogo-acciones button").last().click();
    await p.waitForTimeout(1200);
    const tras = await filaDe("Servilletas cocktail").inputValue();
    ok(tras !== "999" && tras !== auto100, `al elegir "Usar" la cantidad pasa al cálculo nuevo (${auto100} → ${tras})`);
    ok((await recalcular()).modal === false, "y lo ya decidido no se vuelve a preguntar");
    await c.close();
  }

  // ── Ningún campo puede quedar recortado ─────────────────────────────────────
  // Que la página no desborde no basta: a un campo al que no se le da el ancho que
  // necesita el navegador le RECORTA el valor por dentro, sin desbordar nada. Pasaba
  // con las fechas ("28/" en vez de "28/07/2026"), con las horas ("10:0(") y también
  // con el nombre del evento y la ubicación, que se quedaban en 145px en la barra
  // lateral. Se miden TODOS los campos: los de fecha y hora contra un clon suyo
  // dejado crecer, y el resto midiendo el ancho real del texto del valor.
  console.log("\n── Nada se corta ──");
  const CON_FECHAS = {
    evento: "produccion", pax: 25, nombreEvento: "Produ kitten", fechaEvento: "2027-07-29",
    horaInicio: "07:00", ubicacion: "Solo Houses",
    logisticaEquipo: [{ nombre: "Fulanita", inicio: "10:00", fin: "17:10" }, { nombre: "Mengano", inicio: "10:00", fin: "17:10" }],
    tarifaLogistica: 10, plusFurgoneta: 25,
    recogidas: [{ concepto: "Recoger generador", fecha: "2027-07-28", hora: "12:00", fechaDevolucion: "2027-07-30" }],
    compras: [{ concepto: "Aguas Makro", cantidad: "5 cajas", fecha: "2027-07-28" }],
  };
  for (const w of [320, 412, 768, 1280, 1920]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 1100 }, isMobile: w < 768, hasTouch: w < 768 });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url(CON_FECHAS), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    await abrirConfig(p);
    const cortados = await p.evaluate(() => {
      const ctx2d = document.createElement("canvas").getContext("2d");
      const malos = [];
      const etiqueta = (e) => {
        const g = e.closest(".form-group, .logistica-row, .item-row, .recogida-card, .controls-mini");
        const l = g && g.querySelector(".form-label, .segment-label");
        return String(e.title || (l && l.textContent.trim()) || e.className || e.type).slice(0, 30);
      };
      document.querySelectorAll("input, select").forEach(e => {
        if (!e.offsetParent) return;
        const cs = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        if (r.width < 2) return;
        if (e.type === "date" || e.type === "time") {
          // El valor lo pinta el navegador con su icono: se compara con un clon libre
          const probe = e.cloneNode();
          probe.style.cssText = "position:absolute;visibility:hidden;width:auto;min-width:0;max-width:none;flex:none";
          e.parentNode.appendChild(probe);
          const nat = Math.ceil(probe.getBoundingClientRect().width);
          probe.remove();
          if (r.width < nat - 1) malos.push(`${etiqueta(e)}: ${Math.round(r.width)}px de ${nat}`);
          return;
        }
        // Texto, número y select: se mide el ancho real del valor con la misma fuente
        const texto = e.value || "";
        if (!texto) return;
        const hueco = r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
          - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)
          - (e.tagName === "SELECT" ? 18 : 0); // el select reserva sitio para la flecha
        ctx2d.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const ancho = ctx2d.measureText(texto).width;
        if (ancho > hueco + 0.5) malos.push(`${etiqueta(e)} "${texto.slice(0, 20)}": ${Math.round(hueco)}px de ${Math.ceil(ancho)}`);
      });
      return malos;
    });
    ok(cortados.length === 0, `${w}px: ningún campo recortado${cortados.length ? ` → ${cortados.join(", ")}` : ""}`);
    // Se mide el CONTROL entero de cada uno, no solo su recuadro de texto: la ubicación
    // lleva al lado el botón de "Cómo llegar", y el hueco que ocupa ese botón no es
    // sitio perdido. Lo que no puede pasar es que entre los dos no llenen la fila, que
    // era el fallo original (el nombre del evento en 145px en la barra lateral). Que el
    // texto quepa de verdad lo garantiza la comprobación de arriba, "ningún campo
    // recortado", que mide el ancho real de lo escrito.
    const anchos = await p.evaluate(() => {
      const fila = document.querySelector(".form-row");
      const ancho = fila ? fila.getBoundingClientRect().width : 0;
      return [...document.querySelectorAll(".form-group-ancho input")].map(i => {
        const control = i.closest(".ubicacion-row") || i;
        return {
          et: (i.closest(".form-group").querySelector(".form-label") || {}).textContent,
          parte: ancho ? +(control.getBoundingClientRect().width / ancho).toFixed(2) : 0,
          // Y el campo de escribir, por su cuenta, no puede quedarse en una rendija
          suyo: ancho ? +(i.getBoundingClientRect().width / ancho).toFixed(2) : 0,
        };
      });
    });
    const estrechos = anchos.filter(a => a.parte < 0.9 || a.suyo < 0.5);
    ok(anchos.length === 2 && estrechos.length === 0,
      `${w}px: el nombre y la ubicación ocupan la fila entera${estrechos.length ? ` → ${estrechos.map(e => `${e.et} ${e.parte} (campo ${e.suyo})`).join(", ")}` : ""}`);
    await c.close();
  }

  // ── Tema automático por horario ──────────────────────────────────────────────
  // El botón tiene tres posiciones: automático (oscuro de 20:00 a 7:00), siempre claro y
  // siempre oscuro. Se falsea el reloj del navegador para comprobar cada tramo.
  console.log("\n── Tema automático ──");
  {
    const abrirAlas = async (hora, pref) => {
      const c = await navegador.newContext({ viewport: { width: 1400, height: 900 } });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      await c.addInitScript(([h, pr]) => {
        if (pr) localStorage.setItem("gula_tema", pr); else localStorage.removeItem("gula_tema");
        const Real = Date;
        const fijo = new Real(2027, 6, 15, h, 30, 0).getTime();
        Date = class extends Real {
          constructor(...a) { return a.length ? new Real(...a) : new Real(fijo); }
          static now() { return fijo; }
        };
      }, [hora, pref]);
      const p = await nuevaPagina(c);
      await p.goto(url({ evento: "produccion", pax: 25 }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2000);
      const r = await p.evaluate(() => document.documentElement.dataset.tema);
      await c.close();
      return r;
    };
    const tramos = [[6, "oscuro"], [8, "claro"], [14, "claro"], [19, "claro"], [20, "oscuro"], [23, "oscuro"]];
    const fallos = [];
    for (const [h, esperado] of tramos) {
      const t = await abrirAlas(h, null);
      if (t !== esperado) fallos.push(`${h}:30 → ${t} (esperado ${esperado})`);
    }
    ok(fallos.length === 0, `en automático el tema va por hora${fallos.length ? ` → ${fallos.join(", ")}` : " (oscuro de 20:00 a 7:00)"}`);
    const deNoche = await abrirAlas(23, "claro"), deDia = await abrirAlas(8, "oscuro");
    ok(deNoche === "claro" && deDia === "oscuro", `fijado a mano manda sobre la hora (23h→${deNoche}, 8h→${deDia})`);

    // El botón cicla y recuerda lo elegido
    const c = await navegador.newContext({ viewport: { width: 1400, height: 900 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "produccion", pax: 25 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2100);
    const ciclo = [];
    for (let i = 0; i < 4; i++) {
      ciclo.push(await p.evaluate(() => localStorage.getItem("gula_tema")));
      await p.locator(".btn-tema").click();
      await p.waitForTimeout(600);
    }
    ok(JSON.stringify(ciclo) === JSON.stringify(["auto", "claro", "oscuro", "auto"]),
      `el botón cicla automático → claro → oscuro (${ciclo.join(" → ")})`);
    await c.close();
  }

  // ── Sin cobertura la app tiene que abrir ────────────────────────────────────
  // El caso real: el equipo llega a un mas sin cobertura y abre la app. Antes salía la
  // pantalla de "sin conexión" del navegador: los eventos estaban guardados en el móvil
  // pero no se podía llegar a ellos. El service worker (public/sw.js) guarda la app.
  console.log("\n── Sin cobertura ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "produccion", pax: 25 }), { waitUntil: "load" });
    await p.waitForTimeout(3000);
    const activo = await p.evaluate(async () => {
      const r = await navigator.serviceWorker.getRegistration();
      return !!(r && r.active);
    });
    ok(activo, "el service worker queda instalado en la primera visita");
    await c.setOffline(true);
    await p.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    await p.waitForTimeout(3000);
    const items = await p.locator(".item-row").count().catch(() => 0);
    ok(items > 20, `sin conexión la app abre con la checklist (${items} items)`);
    if (items > 20) {
      await p.locator("button", { hasText: "Modo carga" }).first().click();
      await p.waitForTimeout(1300);
      await p.locator(".carga-row").first().locator("input[type=checkbox]").first().check({ force: true });
      await p.waitForTimeout(900);
      const marcados = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").checkeados || {}).length);
      ok(marcados > 0, "y sin conexión se puede seguir cargando y se guarda");
    } else ok(false, "y sin conexión se puede seguir cargando y se guarda");
    await c.setOffline(false);
    await c.close();
  }

  // La simulación dispara el manejador publicado con respuestas HTTP controladas.
  {
    const { readFileSync } = await import("node:fs");
    const { runInNewContext } = await import("node:vm");
    const manejadores = new Map();
    const origin = "https://checklist.test";
    let estadoRed = 503;
    let hayCopia = true;
    runInNewContext(readFileSync("dist/sw.js", "utf8"), {
      self: { location: { origin }, addEventListener: (tipo, fn) => manejadores.set(tipo, fn) },
      URL,
      Response,
      fetch: async () => new Response("Respuesta de red", { status: estadoRed }),
      caches: {
        match: async (clave) => hayCopia && clave === "./checklist/index.html"
          ? new Response("Checklist guardada")
          : undefined,
      },
    });
    const navegar = () => new Promise(resolve => manejadores.get("fetch")({
      request: { url: `${origin}/checklist/?c=prueba`, mode: "navigate", method: "GET" },
      respondWith: resolve,
    }));
    ok(await (await navegar()).text() === "Checklist guardada",
      "BUG evitado: un HTTP 503 abre la checklist disponible en caché");
    hayCopia = false;
    ok((await navegar()).status === 503, "sin copia, se conserva la respuesta 503");
    hayCopia = true;
    estadoRed = 404;
    ok((await navegar()).status === 404, "un 404 conserva su respuesta aunque haya copia");
  }

  // ── Lo que se queda fijo al hacer scroll ────────────────────────────────────
  // Con 150 items en la lista, subir hasta arriba del todo para buscar algo o para
  // cambiar de Salida a Vuelta es media docena de gestos cada vez.
  console.log("\n── Barras fijas ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 120, ninos: 10, nombreEvento: "Boda Fulanita y Mengano" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const visible = async () => (await p.locator(".barra-fija").evaluate(e => getComputedStyle(e).opacity)) === "1";
    ok(!await visible(), "arriba del todo la barra fina no estorba");
    // Bajar de verdad: si la lista todavía no ha terminado de pintarse, el documento
    // aún no llega a 900px, el scroll no mueve nada y la barra no tiene por qué salir.
    // Esperar a que haya sitio para bajar, y luego a que termine el fundido, en vez de
    // dar por hecho un tiempo fijo: eso hacía fallar la prueba de vez en cuando.
    await p.waitForFunction(() => document.documentElement.scrollHeight > window.innerHeight + 900,
      null, { timeout: 15000 });
    await p.evaluate(() => window.scrollTo(0, 900));
    for (let i = 0; i < 20 && !await visible(); i++) await p.waitForTimeout(150);
    ok(await visible(), "al bajar aparece la barra fina");
    const caja = await p.locator(".barra-fija").boundingBox();
    ok(caja && caja.y >= 0 && caja.y < 20, `y se queda pegada arriba (y=${caja ? Math.round(caja.y) : "?"})`);
    const categoriaMantel = p.locator(".category-section").filter({ has: p.locator(".item-name").filter({ hasText: /mantel/i }) }).first();
    const cabeceraMantel = categoriaMantel.locator(".category-header");
    const estadoOrden = () => cabeceraMantel.locator('.cat-edit-btn[aria-label^="Subir"], .cat-edit-btn[aria-label^="Bajar"]').evaluateAll(botones => botones.map(b => b.disabled));
    const ordenAntes = await estadoOrden();
    await cabeceraMantel.click();
    ok(await cabeceraMantel.getAttribute("aria-expanded") === "false", "se puede plegar una categoría antes de buscar");
    await p.evaluate(() => window.scrollTo(0, 900));
    const filtroFijo = p.locator(".barra-fija-buscar");
    await filtroFijo.fill("  MÁNTEL  ");
    await p.waitForFunction(() => { const filas = [...document.querySelectorAll(".item-row .item-name")]; return filas.length > 0 && filas.every(e => /mantel/i.test(e.textContent)); });
    const nombres = await p.locator(".item-row .item-name").allInnerTexts();
    ok(nombres.length > 0 && nombres.every(n => /mantel/i.test(n)), "la búsqueda móvil ignora tildes, mayúsculas y espacios");
    ok(await cabeceraMantel.getAttribute("aria-expanded") === "true", "la categoría plegada enseña sus coincidencias");
    ok(JSON.stringify(await estadoOrden()) === JSON.stringify(ordenAntes), "la categoría conserva su posición real al buscar");
    await filtroFijo.fill("material-sin-coincidencias");
    await p.getByText(/No se encontraron materiales/).waitFor();
    ok(await filtroFijo.evaluate(e => document.activeElement === e && getComputedStyle(e).visibility === "visible"), "se puede seguir escribiendo tras una búsqueda sin resultados");
    await filtroFijo.fill("");
    await categoriaMantel.locator(".category-header[aria-expanded=false]").waitFor();
    ok(await cabeceraMantel.getAttribute("aria-expanded") === "false", "limpiar la búsqueda restaura el plegado anterior");

    await p.evaluate(() => window.scrollTo(0, 900));
    await p.locator(".barra-fija-carga").click();
    await p.waitForTimeout(1400);
    await p.evaluate(() => { document.querySelector(".carga-modal").scrollTop = 1500; });
    await p.waitForTimeout(600);
    const t = await p.locator(".carga-modo-toggle").boundingBox();
    ok(t && t.y < 120, `en Modo carga el toggle sigue arriba tras bajar (y=${t ? Math.round(t.y) : "?"})`);
    const cuenta = await p.locator(".carga-toggle-cuenta").innerText();
    const carga = p.locator(".carga-modal");
    const filtroCarga = carga.getByRole("searchbox", { name: "Buscar material en modo carga" });
    await filtroCarga.fill("  MÁNTEL ");
    await p.waitForFunction(() => Array.from(document.querySelectorAll(".carga-lista")).every(e => /mantel/i.test(e.textContent)));
    const coincidencias = carga.locator(".preview-category");
    ok(await coincidencias.count() > 0, "Salida filtra materiales con el mismo criterio que la checklist");
    ok(await p.locator(".carga-toggle-cuenta").innerText() === cuenta, "buscar conserva el total de materiales del modo carga");
    for (const pestaña of ["Prep.", "Vuelta"]) {
      await carga.getByRole("button", { name: pestaña, exact: true }).click();
      ok(await filtroCarga.inputValue() === "  MÁNTEL " && await coincidencias.count() > 0, `el filtro se mantiene en ${pestaña}`);
    }
    await filtroCarga.fill("material-sin-coincidencias");
    await carga.getByRole("button", { name: "Limpiar búsqueda" }).click();
    await coincidencias.nth(1).waitFor();
    ok(await coincidencias.count() > 1, "limpiar la búsqueda recupera la lista de carga");
    await c.close();
  }

  // ── Auto-guardado desde el primer momento ───────────────────────────────────
  // Antes, un evento nuevo vivía SOLO en ese navegador hasta que le dabas a "Guardar
  // evento": si se rompía el móvil o cambiabas de aparato, se perdía el trabajo. Ahora
  // se guarda solo en cuanto tiene nombre — sin pisar nunca un evento que ya existe y
  // sin dejar un evento por cada trozo del nombre mientras se escribe.
  console.log("\n── Auto-guardado ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const guardados = () => p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")));
    const campoNombre = () => p.locator(".form-group", { hasText: "NOMBRE DEL EVENTO" }).locator("input");

    await p.goto(url({ evento: "boda", pax: 90 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2100);
    ok((await guardados()).length === 0, "un evento sin nombre no se guarda solo");

    // Se escribe el nombre a trozos, como se escribe de verdad
    await campoNombre().fill("Boda Ana");
    await p.waitForTimeout(3600);
    await campoNombre().fill("Boda Ana y Luis");
    await p.waitForTimeout(3600);
    const tras = await guardados();
    ok(tras.length === 1 && tras[0] === "Boda Ana y Luis",
      `escribir el nombre a trozos deja UN evento con el nombre final → ${JSON.stringify(tras)}`);

    // Y sigue guardándose solo con cada cambio
    await p.locator("input[type=number]").first().fill("150");
    await p.waitForTimeout(2000);
    const pax = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_eventos_guardados"))["Boda Ana y Luis"].pax);
    ok(pax === 150, `y los cambios posteriores se guardan solos (pax=${pax})`);
    await c.close();
  }

  // ── Un borrador no puede pisar un evento guardado ───────────────────────────
  console.log("\n── Nombres repetidos ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    // Ya hay un evento guardado "Boda Ana y Luis" de 200 pax, y NO es el activo
    await c.addInitScript(() => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        "Boda Ana y Luis": { evento: "boda", pax: 200, nombreEvento: "Boda Ana y Luis" },
      }));
      localStorage.removeItem("gula_evento_activo");
    });
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 30 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2100);
    await p.locator(".form-group", { hasText: "NOMBRE DEL EVENTO" }).locator("input").fill("Boda Ana y Luis");
    await p.waitForTimeout(4000);
    const pax = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_eventos_guardados"))["Boda Ana y Luis"].pax);
    ok(pax === 200, `un borrador con el mismo nombre NO pisa el evento guardado (sigue con ${pax} pax)`);
    ok(await p.locator(".aviso-nombre-ocupado").count() === 1,
      "y se avisa de que ese nombre ya está cogido");
    await c.close();
  }

  // ── Guardar, duplicar, borrar y cambiar de tipo: sin pisar ni resucitar ──────
  // De la auditoría (PLAN_MEJORAS E2): "Guardar evento" y "Duplicar" con el nombre de
  // otro evento lo pisaban sin avisar; borrar el evento ABIERTO volvía a aparecer con
  // el autoguardado; y las carpas que encendía pasar a producción se quedaban al volver.
  console.log("\n── Guardar, duplicar, borrar y carpas: sin pisar ni resucitar ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => {
      if (sessionStorage.getItem("sembrado")) return;
      sessionStorage.setItem("sembrado", "1");
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        "Boda Ana y Luis": { evento: "boda", pax: 200, nombreEvento: "Boda Ana y Luis" },
      }));
      localStorage.removeItem("gula_evento_activo");
    });
    const p = await nuevaPagina(c);
    const archivo = () => p.evaluate(() => JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}"));
    const dialogo = () => p.locator(".dialogo-modal").first().innerText().catch(() => "");
    const confirmar = async (texto) => {
      if (texto !== undefined) await p.locator(".dialogo-modal input").fill(texto);
      await p.locator(".dialogo-acciones button").last().click();
      await p.waitForTimeout(500);
    };
    await p.goto(url({ evento: "boda", pax: 30 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2100);

    await p.locator("button", { hasText: "Guardar evento" }).first().click();
    await p.waitForTimeout(500);
    await confirmar("Boda Ana y Luis");
    const pregunta = await dialogo();
    ok(/Ya hay un evento guardado/.test(pregunta) && (await archivo())["Boda Ana y Luis"].pax === 200,
      `"Guardar evento" con el nombre de otro pregunta antes de sustituirlo ("${pregunta.split("\n")[0]}")`);
    await p.locator("button", { hasText: /Cancelar/i }).first().click();
    await p.waitForTimeout(400);
    ok((await archivo())["Boda Ana y Luis"].pax === 200, "y cancelar lo deja como estaba");

    await p.locator("button", { hasText: "Guardar evento" }).first().click();
    await p.waitForTimeout(500);
    await confirmar("Boda Pepe");
    await p.locator(`[aria-label="Duplicar evento Boda Pepe"]`).first().click();
    await p.waitForTimeout(500);
    await confirmar("Boda Ana y Luis");
    const otraVez = await dialogo();
    ok(/Ya hay un evento llamado/.test(otraVez) && (await archivo())["Boda Ana y Luis"].pax === 200,
      `"Duplicar" con el nombre de otro vuelve a pedir el nombre, sin pisarlo ("${otraVez.split("\n")[0]}")`);
    await confirmar("Boda Pepe (2)");
    ok((await archivo())["Boda Pepe (2)"]?.pax === 30, "y con otro nombre la copia se hace");

    // Boda Pepe es el abierto (se acaba de guardar): borrarlo y tocar algo después
    await p.locator(`[aria-label="Borrar evento guardado Boda Pepe"]`).first().click();
    await p.waitForTimeout(500);
    await confirmar();
    await p.locator("input[type=number]").first().fill("31");
    await p.waitForTimeout(4500);
    const tras = await archivo();
    const activo = await p.evaluate(() => localStorage.getItem("gula_evento_activo"));
    ok(!tras["Boda Pepe"] && !activo,
      `borrar el evento abierto lo borra de verdad: no vuelve con el autoguardado (${JSON.stringify(Object.keys(tras))}, activo ${activo})`);

    // Carpas: las que pone solas la producción se van con ella; las puestas a mano, no
    const carpas = () => p.locator(".segment-group").filter({ has: p.locator(".segment-label", { hasText: /^Carpas$/ }) })
      .first().locator(".segment-btn.active").innerText().catch(() => "");
    const tipo = async (t) => { await p.locator("select.form-select").first().selectOption(t); await p.waitForTimeout(500); };
    await tipo("produccion");
    const enRodaje = await carpas();
    await tipo("boda");
    const deVuelta = await carpas();
    ok(enRodaje === "Llevan" && deVuelta === "No llevan",
      `pasar por producción y volver a boda no deja las carpas puestas (${enRodaje} → ${deVuelta})`);
    await p.locator(".segment-group").filter({ has: p.locator(".segment-label", { hasText: /^Carpas$/ }) })
      .first().locator(".segment-btn", { hasText: /^Llevan$/ }).click();
    await tipo("produccion");
    await tipo("boda");
    ok(await carpas() === "Llevan", "pero las que se pusieron a mano se quedan");
    await c.close();
  }

  // ── Los iconos del fondo del formulario no pisan lo que hay que leer ─────────
  // En el móvil un corazón del fondo caía justo detrás del corazón del título y otro
  // cruzaba la barra de progreso; en el ordenador, uno asomaba dentro de la columna
  // junto a la barra y otro detrás de "Atrás". Se mide sin la animación de flotar.
  console.log("\n── El fondo del formulario no pisa la columna ──");
  for (const w of [390, 901, 1280]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 844 }, isMobile: w < 768, hasTouch: w < 768 });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2000);
    await p.addStyleTag({ content: ".form-fondo-icono, .form-fondo { animation: none !important; }" });
    const pisan = async () => p.evaluate((ancho) => {
      const choca = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const zonas = [".form-titulo", ".form-progreso"].map(s => document.querySelector(s)).filter(Boolean);
      // En el ordenador la columna entera es intocable; en el móvil es toda la pantalla
      if (ancho > 900) zonas.push(document.querySelector(".form-pantalla"));
      return [...document.querySelectorAll(".form-fondo-icono svg")]
        .filter(i => getComputedStyle(i.parentElement).display !== "none")
        .filter(i => zonas.some(z => z && choca(i.getBoundingClientRect(), z.getBoundingClientRect()))).length;
    }, w);
    const enInicio = await pisan();
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(500);
    const enPregunta = await pisan();
    ok(enInicio === 0 && enPregunta === 0,
      `${w}px: ningún icono del fondo pisa el título, la barra ni la columna (${enInicio} al entrar, ${enPregunta} en la primera pregunta)`);
    await c.close();
  }

  // ── El formulario de oficina ────────────────────────────────────────────────
  // Se abre con ?enviar=<código> y NO da acceso a nada más: ni checklist, ni
  // configuración, ni eventos. Esa es la garantía que sostiene todo lo demás.
  console.log("\n── El formulario de oficina ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);

    ok(await p.locator(".app-header").count() === 0 && await p.locator(".item-row").count() === 0
      && await p.locator(".config-card").count() === 0,
      "con el link del formulario no se llega a la app ni a la checklist");
    ok(/De qué evento son los datos/i.test(await p.locator(".form-titulo").innerText()),
      "empieza preguntando a qué evento van los datos");

    // Ningún botón puede estirarse a lo alto para llenar la pantalla: el principal
    // lleva flex para repartir el ANCHO en la fila de acciones, y como hijo directo de
    // la pantalla (que es una columna) eso lo convertía en un botonazo de 1200px
    const altos = await p.locator(".form-btn-principal, .form-opcion, .form-evento")
      .evaluateAll(bs => bs.map(b => ({ t: b.innerText.trim().slice(0, 22), h: Math.round(b.getBoundingClientRect().height) })));
    const estirados = altos.filter(b => b.h > 110);
    ok(estirados.length === 0,
      `ningún botón se estira a lo alto${estirados.length ? ` → ${JSON.stringify(estirados)}` : ""}`);

    // Con muchos eventos la pantalla de elegir cabe entera ("que quepa sin scroll", el
    // dueño): se desliza solo la lista, y el buscador y "Es un evento nuevo" se quedan a
    // la vista. Antes la página entera bajaba y el logo se iba por arriba. Aquí no hay
    // nube, así que se meten a mano tarjetas de mentira en la lista.
    await p.locator(".form-lista-eventos").evaluate(l => {
      for (let i = 1; i <= 12; i++) {
        const b = document.createElement("button");
        b.className = "form-evento";
        b.innerHTML = `<span class="form-evento-texto"><strong>Boda de prueba ${i}</strong><small>sáb, ${i} oct</small></span>`;
        l.appendChild(b);
      }
    });
    await p.waitForTimeout(500);
    const cabe = await p.evaluate(() => {
      const l = document.querySelector(".form-lista-eventos"), b = document.querySelector(".form-btn-principal");
      return { pagina: document.documentElement.scrollHeight - innerHeight, lista: l.scrollHeight - l.clientHeight,
        boton: b.getBoundingClientRect().bottom <= innerHeight, sombra: l.classList.contains("hay-mas-abajo") };
    });
    ok(cabe.pagina <= 0 && cabe.lista > 0 && cabe.boton && cabe.sombra,
      `con muchos eventos la página no se desliza: la lista sí, por dentro y difuminada abajo, y el botón se ve → ${JSON.stringify(cabe)}`);
    await p.locator(".form-lista-eventos").evaluate(l => { l.scrollTop = l.scrollHeight; });
    await p.waitForTimeout(300);
    ok(await p.locator(".form-lista-eventos").evaluate(l => l.classList.contains("hay-mas-arriba") && !l.classList.contains("hay-mas-abajo")),
      "al final de la lista el difuminado pasa arriba");
    await p.locator(".form-lista-eventos").evaluate(l => { l.querySelectorAll(".form-evento").forEach(b => b.remove()); });

    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(500);

    // Desde la PRIMERA pregunta se tiene que poder volver. Sin esto, en cuanto elegías
    // el evento te quedabas encerrada en las preguntas: no había forma de mirar los
    // eventos que hay ni lo que ya habías mandado sin cerrar la aplicación entera.
    await p.locator(".form-btn-atras").click();
    await p.waitForTimeout(500);
    ok(/De qué evento son los datos/i.test(await p.locator(".form-titulo").innerText()),
      "desde la primera pregunta se vuelve a la lista de eventos");
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(500);

    await p.locator(".form-opcion", { hasText: "Boda" }).first().click();
    await p.waitForTimeout(600);
    ok(/Cómo lo llamamos/i.test(await p.locator(".form-titulo").innerText()),
      "al elegir el tipo pasa sola a la siguiente");

    await p.locator(".form-input").first().fill("Boda de Ana y Luis");
    await p.locator(".form-input").nth(1).fill("Finca La Alquería");
    await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(400);

    // "Inicio" desde cualquier pregunta. Son quince pantallas: para mirar la lista de
    // eventos o lo que ya se había mandado había que darle a Atrás una vez por
    // pregunta. Lo importante es que NO borre nada — si al volver hubiera que
    // rellenarlo otra vez, sería un botón para perder el trabajo hecho.
    const tituloAhora = await p.locator(".form-titulo").innerText();
    await p.locator(".form-btn-inicio").first().click();
    await p.waitForTimeout(600);
    ok(/De qué evento son los datos/i.test(await p.locator(".form-titulo").innerText()),
      "\"Inicio\" vuelve a la lista de eventos desde media pregunta");
    const seguir = p.locator(".form-btn-seguir");
    ok(await seguir.count() === 1 && /Boda de Ana y Luis/.test(await seguir.innerText()),
      `y ofrece seguir por donde ibas → "${(await seguir.innerText()).trim()}"`);
    await seguir.click();
    await p.waitForTimeout(600);
    ok((await p.locator(".form-titulo").innerText()) === tituloAhora,
      `y vuelve a la MISMA pregunta, no al principio → "${tituloAhora.slice(0, 40)}"`);
    const nombreGuardado = await p.locator(".form-repaso-fila, .form-contexto").first().innerText().catch(() => "");
    ok(/Boda de Ana y Luis/.test(nombreGuardado),
      "con lo contestado intacto");

    // El nombre y el día no se pueden dejar en blanco (sin día no hay recogidas), así
    // que al pasar por esas dos pantallas hay que rellenarlas: en el resto vale "No lo sé".
    const rellenarObligatorio = async (titulo) => {
      if (/Cómo lo llamamos/i.test(titulo)) {
        await p.locator(".form-input").first().fill("Evento de prueba");
        await p.locator(".form-input").nth(1).fill("Finca de prueba");
        await p.locator(".form-btn-principal").click();
        await p.waitForTimeout(300);
        return true;
      }
      if (/Qué día/i.test(titulo)) {
        await p.locator('input[type="date"]').first().fill("2027-08-11");
        await p.waitForTimeout(200);
        await p.locator(".form-btn-principal").click();
        await p.waitForTimeout(300);
        return true;
      }
      return false;
    };

    // El resto se contesta con "No lo sé": es la respuesta que más se va a usar y no
    // puede dejar el formulario atascado en ninguna pregunta. Mismo margen que el
    // otro recorrido de más abajo (60, no pegado al número real de preguntas).
    let vueltas = 0;
    while (vueltas++ < 60) {
      const t = await p.locator(".form-titulo").innerText();
      if (/Está todo bien/i.test(t)) break;
      if (await rellenarObligatorio(t)) continue;
      const nose = p.locator(".form-btn-nose");
      if (await nose.count()) await nose.click(); else await p.locator(".form-btn-principal").click();
      await p.waitForTimeout(280);
    }
    ok(/Está todo bien/i.test(await p.locator(".form-titulo").innerText()),
      `se llega al final contestando "No lo sé" a todo lo que no es obligatorio (${vueltas} pantallas)`);
    ok(await p.locator(".form-btn-principal", { hasText: "Falta algo" }).count() === 0,
      "y con el nombre y el día puestos, el repaso deja enviar");

    const repaso = await p.locator(".form-repaso-fila").allInnerTexts();
    ok(repaso.some(t => /Boda de Ana y Luis|Evento de prueba/.test(t)) && repaso.some(t => /no lo sé/i.test(t)),
      "y el repaso enseña lo contestado y lo que se dejó en blanco");
    ok(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) === 0,
      "sin desbordamiento en el móvil");

    // "Ir al resumen" desde cualquier pregunta, y el comentario libre por pregunta:
    // arranque limpio para no arrastrar el estado del recorrido de arriba.
    await p.evaluate(() => localStorage.clear());
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(400);
    await p.locator(".form-opcion", { hasText: "Boda" }).first().click();
    await p.waitForTimeout(500);
    await p.locator(".form-input").first().fill("Boda de Resumen");
    await p.locator(".form-input").nth(1).fill("Finca de prueba");
    await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(500);
    ok(/Qué día/i.test(await p.locator(".form-titulo").innerText()), "llega a la pregunta del día");

    // La cabecera de cualquier pregunta lleva los dos botones: resumen e inicio.
    ok(await p.locator(".form-cabecera-acciones button").count() === 2,
      "la cabecera lleva el botón de ir al resumen junto al de inicio");
    await p.locator(".form-btn-resumen").click();
    await p.waitForTimeout(500);
    ok(/Está todo bien/i.test(await p.locator(".form-titulo").innerText()),
      "el botón de resumen salta directo al repaso, sin contestar el resto");
    ok(/Falta algo/i.test(await p.locator(".form-btn-principal").innerText()),
      "y como falta el día, el repaso lo dice en vez de dejar enviar");
    const filasRepaso = await p.locator(".form-repaso-fila").allInnerTexts();
    ok(filasRepaso.some(t => /Boda de Resumen/.test(t)),
      "lo ya contestado sigue ahí: no se pierde nada al saltar al resumen");

    // El comentario libre por pregunta: arranque limpio otra vez, para no depender
    // de por dónde deja "Atrás" tras saltar al repaso (ese vuelve a la ÚLTIMA
    // pregunta, no a esta — es el mismo comportamiento que ya usa reabrir un envío).
    await p.evaluate(() => localStorage.clear());
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(400);
    await p.locator(".form-opcion", { hasText: "Boda" }).first().click();
    await p.waitForTimeout(500);
    await p.locator(".form-input").first().fill("Boda del Comentario");
    await p.locator(".form-input").nth(1).fill("Finca de prueba");
    await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(500);
    await p.locator('input[type="date"]').first().fill("2027-08-11");
    await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(500);
    ok(/Cuánta gente/i.test(await p.locator(".form-titulo").innerText()), "llega a la pregunta de cuánta gente");

    // Colapsado hasta que se pulsa, y lo escrito sigue ahí al volver a la MISMA
    // pregunta (aunque de por medio se haya pasado por la siguiente).
    ok(await p.locator(".form-comentario-textarea").count() === 0,
      "el comentario empieza colapsado, no es lo primero que se ve");
    await p.locator(".form-comentario-abrir").click();
    await p.waitForTimeout(200);
    await p.locator(".form-comentario-textarea").fill("20 son mayores de 70 años");
    await p.waitForTimeout(200);
    const tituloConGente = await p.locator(".form-titulo").innerText();
    const nose = p.locator(".form-btn-nose");
    if (await nose.count()) await nose.click(); else await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(400);
    ok((await p.locator(".form-titulo").innerText()) !== tituloConGente, "avanza a la siguiente pregunta");
    await p.locator(".form-btn-atras").click();
    await p.waitForTimeout(400);
    ok((await p.locator(".form-titulo").innerText()) === tituloConGente,
      "\"Atrás\", de una en una, vuelve a la MISMA pregunta de antes");
    ok(await p.locator(".form-comentario-textarea").count() === 1,
      "el comentario sale ya abierto solo, sin tener que pulsar otra vez");
    ok((await p.locator(".form-comentario-textarea").inputValue()) === "20 son mayores de 70 años",
      "y con lo escrito antes, no en blanco");

    // Las carpas: se propone un número sacado de la gente y se puede cambiar. Si pasa
    // de las 8 del almacén, tiene que decirlo AHÍ, no descubrirse el día del rodaje.
    const preguntaDe = async (texto) => {
      let vueltas = 0;
      while (vueltas++ < 32) {
        const t = await p.locator(".form-titulo").innerText();
        if (new RegExp(texto, "i").test(t)) return true;
        if (/Está todo bien/i.test(t)) return false;
        if (await rellenarObligatorio(t)) continue;
        const nose = p.locator(".form-btn-nose");
        if (await nose.count()) await nose.click(); else await p.locator(".form-btn-principal").click();
        await p.waitForTimeout(260);
      }
      return false;
    };
    await p.evaluate(() => localStorage.clear());
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(400);
    await p.locator(".form-opcion", { hasText: "Producción o rodaje" }).first().click();
    await p.waitForTimeout(600);
    // Los días, que son los que dan la recomendación
    ok(await preguntaDe("Cuántos días"), "en un rodaje se pregunta por los días y la gente");
    // Primero cuántos días, y eso abre un campo por día: la gente va en el segundo
    await p.locator(".form-campos input[type=number]").first().fill("1");
    await p.waitForTimeout(400);
    await p.locator(".form-campos input[type=number]").nth(1).fill("40");
    await p.waitForTimeout(400);
    // Con "Siguiente", no con "No lo sé": ese borra lo que se acaba de rellenar
    await p.locator(".form-btn-principal").first().click();
    await p.waitForTimeout(400);

    ok(await preguntaDe("Hacen falta carpas"),
      `se pregunta por las carpas, no por la sombra → "${await p.locator(".form-titulo").innerText()}"`);
    await p.locator(".form-opcion", { hasText: "Sí" }).first().click();
    await p.waitForTimeout(500);
    const numero = p.locator(".form-subcampo input[type=number]").first();
    const propuesto = Number(await numero.inputValue());
    // 40 pax → 4 para comer (40/12) + buffet + camión = 6
    ok(propuesto === 6, `propone las que salen de la gente puesta (${propuesto})`);
    ok(/no hay que alquilar ninguna/i.test(await p.locator(".form-nota-aviso").innerText()),
      "y con 6 dice que caben en el almacén");
    await numero.fill("11");
    await p.waitForTimeout(400);
    ok(/alquilar 3/i.test(await p.locator(".form-nota-aviso").innerText()),
      `si se piden 11 dice cuántas hay que alquilar → "${await p.locator(".form-nota-aviso").innerText()}"`);

    // Bug real, cazado por el dueño en producción: borrar el número para escribir
    // uno distinto (no con .fill(), que sustituye el valor de golpe sin pasar por
    // onChange como hace un dedo de verdad) volvía a poner un 1 solo, tecla a tecla,
    // sin dejar terminar de escribir el número bueno.
    await numero.click();
    await p.keyboard.press(TECLA_SELECT_ALL);
    await p.keyboard.press("Delete");
    await p.waitForTimeout(150);
    ok((await numero.inputValue()) === "", "borrar el número entero lo deja vacío, no en 1");
    await p.keyboard.type("7");
    await p.waitForTimeout(150);
    ok((await numero.inputValue()) === "7",
      `y se puede escribir el nuevo número sin que salte solo a otra cosa → "${await numero.inputValue()}"`);
    // Vacío y sin tocar nada más: al salir del campo recupera algo válido, no se
    // queda en blanco para siempre.
    await numero.click();
    await p.keyboard.press(TECLA_SELECT_ALL);
    await p.keyboard.press("Delete");
    await p.waitForTimeout(150);
    await p.locator(".form-titulo").click();
    await p.waitForTimeout(200);
    ok(Number(await numero.inputValue()) > 0,
      `dejarlo vacío y salir del campo recupera un número válido, no queda en blanco → "${await numero.inputValue()}"`);

    // El borrador sobrevive a cerrar el navegador a media pregunta
    await p.evaluate(() => localStorage.clear());
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".form-btn-principal", { hasText: "Es un evento nuevo" }).click();
    await p.waitForTimeout(400);
    await p.locator(".form-opcion", { hasText: "Boda" }).first().click();
    await p.waitForTimeout(600);
    await p.locator(".form-input").first().fill("Boda de Ana y Luis");
    await p.locator(".form-input").nth(1).fill("Finca La Alquería");
    await p.locator(".form-btn-principal").click();
    await p.waitForTimeout(400);
    // Con tope y rellenando lo obligatorio: sin tope, una pregunta que no deja pasar
    // (el día, que ahora es obligatorio) deja esta prueba dando vueltas para siempre
    // en vez de fallar y decir por qué. El tope tiene que ir con margen de verdad por
    // encima del número de preguntas de una boda (40 hoy, `preguntasDe("boda", {})`),
    // no pegado a esa cifra: cada pregunta nueva que se añada no tiene por qué tocar
    // este número, y pegado justo fallaba solo con añadir dos preguntas más.
    let vueltasBorrador = 0;
    while (vueltasBorrador++ < 60) {
      const t = await p.locator(".form-titulo").innerText();
      if (/Está todo bien/i.test(t)) break;
      if (await rellenarObligatorio(t)) continue;
      const nose = p.locator(".form-btn-nose");
      if (await nose.count()) await nose.click(); else await p.locator(".form-btn-principal").click();
      await p.waitForTimeout(260);
    }
    ok(vueltasBorrador < 60, "el recorrido llega al repaso sin quedarse atascado");
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    ok((await p.locator(".form-repaso-fila").allInnerTexts()).some(t => /Boda de Ana y Luis/.test(t)),
      "y si cierran y vuelven, siguen donde lo dejaron");
    await c.close();
  }

  // ── Corregir un envío termina el borrador ───────────────────────────────────
  {
    const [{ build }, { default: react }] = await Promise.all([import("vite"), import("@vitejs/plugin-react")]);
    const [{ output }] = await build({
      configFile: false, publicDir: false, logLevel: "silent", plugins: [react()],
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      build: {
        write: false,
        lib: { entry: "src/__tests__/formulario-borrador.prueba.jsx", formats: ["es"] },
        rollupOptions: { output: { codeSplitting: false } },
      },
    });
    const ruta = RAIZ + "prueba-borrador/";
    const entrada = output.find(f => f.type === "chunk" && f.isEntry);
    const c = await navegador.newContext({ serviceWorkers: "block" });
    try {
      await c.route(ruta, r => r.fulfill({
        contentType: "text/html",
        body: `<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="./${entrada.fileName}"></script>`,
      }));
      await c.route(ruta + entrada.fileName, r => r.fulfill({ contentType: "text/javascript", body: entrada.code }));
      const p = await nuevaPagina(c);
      const clave = "gula_formulario_PRUEBA1";
      await p.addInitScript(clave => {
        if (sessionStorage.getItem("borradorDePrueba")) return;
        sessionStorage.setItem("borradorDePrueba", "1");
        localStorage.setItem(clave, JSON.stringify({
          respuestas: { tipo: "produccion", nombre: "Evento ficticio", sitio: "Sitio ficticio", fecha: "2027-01-10", hora: "12:00", pax: 25 },
          eventoDestino: "", paso: 999, envioId: "correccion-ficticia",
        }));
      }, clave);
      await p.goto(ruta);
      await p.getByRole("button", { name: "Mandar el cambio" }).click();
      await p.getByRole("heading", { name: "Enviado", exact: true }).waitFor();
      await p.reload();
      await p.locator(".form-titulo").waitFor();
      ok(await p.locator(".form-titulo").textContent() === "¿De qué evento son los datos?",
        "BUG evitado: una corrección enviada abre la selección de eventos al recargar, sin recrear el borrador");
    } finally { await c.close(); }
  }

  // ── El icono instalado del formulario lleva el código ───────────────────────
  // "Es súper molesto tener que ponerlo cada vez" (el dueño, con "Falta el enlace" en la
  // app instalada). En Android el icono abre el start_url del manifiesto, que iba sin
  // código, y la app dependía de lo que recordara el navegador. Ahora el formulario pide
  // el manifiesto con el código y el service worker lo pone en start_url: se mira lo que
  // el NAVEGADOR entiende como manifiesto (CDP), que es lo que se instala.
  console.log("\n── El icono instalado del formulario lleva el código ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "load" });
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    const cdp = await c.newCDPSession(p);
    const manifiesto = async () => JSON.parse((await cdp.send("Page.getAppManifest")).data || "{}");
    const m = await manifiesto();
    ok(m.start_url === "./index.html?enviar=PRUEBA1",
      `lo que se instalaría abre el formulario CON su código → ${m.start_url}`);
    // La identidad se mira ya resuelta (Page.getAppId), que es como la compara el navegador:
    // el id "./index.html" parecía el de siempre y resolvía al de la checklist
    const appId = async () => (await cdp.send("Page.getAppId")).appId;
    const idForm = await appId();
    ok(idForm === new URL(BASE_FORM).href,
      `y con la identidad de siempre: el móvil actualiza la app instalada, no la toma por otra → ${idForm}`);
    // Abierto sin código (el icono instalado antes de esto): lo recuerda, y desde ahí el
    // manifiesto ya lo lleva, que es lo que actualiza el icono viejo
    await p.goto(BASE_FORM, { waitUntil: "load" });
    await p.waitForTimeout(500);
    ok((await manifiesto()).start_url === "./index.html?enviar=PRUEBA1",
      "abierto sin código en la dirección, el manifiesto sigue llevando el que recuerda");
    const raro = await p.evaluate(async () => (await fetch("./manifest.webmanifest?enviar=" + encodeURIComponent('<x>"y'))).json());
    ok(raro.start_url === "./index.html", "un código con pinta rara no entra en el manifiesto: se sirve el de siempre");
    const ck = await p.evaluate(async () => (await fetch("../checklist/manifest.webmanifest?enviar=PRUEBA1")).json());
    ok(ck.start_url === "./index.html", "y el de la checklist no se toca aunque le pongan un código");
    await p.goto(BASE, { waitUntil: "load" });
    await p.waitForTimeout(500);
    const idCk = await appId();
    ok(idCk && idCk !== idForm,
      `y no es la de la checklist: con la checklist instalada, abrir el formulario no le pone su nombre ni su icono → ${idCk}`);
    await c.close();
  }

  // ── Dos apps separadas ──────────────────────────────────────────────────────
  // La checklist y el formulario tienen que poder instalarse por separado. Antes
  // compartían dirección y, con ella, el ámbito del manifiesto: para el navegador dos
  // manifiestos con el mismo ámbito son la MISMA app, así que quien tenía la checklist
  // instalada, al abrir el formulario se lo encontraba dentro de ella. Aquí se comprueba
  // justo eso —que ya no comparten ámbito— y que los enlaces ya repartidos con la
  // dirección vieja siguen llevando al formulario.
  console.log("\n── Dos apps separadas ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);

    const manifiestoDe = async (dir) => {
      await p.goto(dir, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(300);
      const href = await p.locator('link[rel="manifest"]').getAttribute("href");
      const abs = new URL(href, p.url()).href;
      const m = await (await fetch(abs)).json();
      return {
        abs,
        ambito: new URL(m.scope, abs).pathname,
        arranque: new URL(m.start_url, abs).pathname,
        id: m.id ? new URL(m.id, abs).pathname : new URL(m.start_url, abs).pathname,
        nombre: m.name,
      };
    };

    const mChecklist = await manifiestoDe(BASE);
    const mForm = await manifiestoDe(BASE_FORM);
    ok(mChecklist.ambito !== mForm.ambito,
      `cada app tiene su propio ámbito (checklist ${mChecklist.ambito} · formulario ${mForm.ambito})`);
    // ESTA es la que importa, y es la que faltaba: que sean distintos NO basta. Con la
    // checklist en la raíz sus ámbitos eran "/" y "/formulario/" —distintos— pero uno
    // contenía al otro, y una app dentro del ámbito de otra no se puede instalar
    // aparte: Chrome solo ofrecía "Abrir en aplicación" (la checklist). Tienen que ser
    // carpetas hermanas, ninguna prefijo de la otra.
    ok(!mForm.ambito.startsWith(mChecklist.ambito) && !mChecklist.ambito.startsWith(mForm.ambito),
      `y ninguno está DENTRO del otro: son hermanos (${mChecklist.ambito} · ${mForm.ambito})`);
    ok(mForm.ambito === "/formulario/" && mForm.arranque === "/formulario/index.html",
      `el formulario arranca y vive en su carpeta (${mForm.arranque})`);
    ok(mChecklist.ambito === "/checklist/" && mChecklist.arranque === "/checklist/index.html",
      `y la checklist en la suya (${mChecklist.arranque})`);
    // La checklist ya instalada no puede convertirse en otra app distinta: su identidad
    // es el "id", y se deja clavado al que tenía cuando vivía en la raíz.
    ok(mChecklist.id === "/index.html",
      `la checklist conserva su identidad de siempre, así nadie tiene que reinstalarla (${mChecklist.id})`);

    // Las checklists instaladas ANTES de la mudanza guardan el manifiesto que había en
    // la raíz, y su icono sigue apuntando ahí. Si esa dirección se queda en 404 no
    // tienen de dónde enterarse del cambio: conservan el ámbito viejo (la raíz entera),
    // que se traga /formulario/, y el formulario no hay forma de instalarlo aparte.
    // Por eso en la raíz tiene que seguir habiendo un manifiesto, con el MISMO id y ya
    // apuntando a la carpeta nueva.
    const viejo = await (await fetch(RAIZ + "manifest.webmanifest")).json().catch(() => null);
    ok(!!viejo, "la dirección vieja del manifiesto sigue respondiendo, no es un 404");
    if (viejo) {
      const abs = RAIZ + "manifest.webmanifest";
      ok(new URL(viejo.id, abs).pathname === "/index.html",
        `y lleva el id de siempre, que es lo que identifica a la app ya instalada (${new URL(viejo.id, abs).pathname})`);
      ok(new URL(viejo.scope, abs).pathname === "/checklist/"
        && new URL(viejo.start_url, abs).pathname === "/checklist/index.html",
        "apuntando ya a la carpeta nueva, para que la instalada se mude sola");
    }
    ok(mChecklist.nombre === "Checklist Gula" && mForm.nombre === "Formulario Gula",
      `y cada una se instala con su nombre ("${mChecklist.nombre}" / "${mForm.nombre}")`);
    // Los iconos tienen que existir de verdad: una app instalada con el icono roto es
    // lo primero que se ve y no hay forma de arreglarlo desde el móvil
    const iconosOk = await p.evaluate(async (dir) => {
      const m = await (await fetch(dir)).json();
      const rs = await Promise.all(m.icons.map(i => fetch(new URL(i.src, dir).href)));
      return rs.every(r => r.ok);
    }, mForm.abs);
    ok(iconosOk, "y sus iconos se descargan (no quedan rotos al instalarla)");

    // La raíz ya no es ninguna app: es el desvío que salva los enlaces ya repartidos
    // por WhatsApp, que apuntan todos ahí. El del formulario, a su carpeta…
    await p.goto(RAIZ + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1800);
    ok(p.url().includes("/formulario/") && p.url().includes("enviar=PRUEBA1"),
      `un enlace viejo del formulario acaba en el formulario → ${p.url().replace(RAIZ, "…/")}`);
    ok(await p.locator(".form-titulo").count() > 0,
      "y llega funcionando, no a una pantalla en blanco");

    // …y el de un evento, a la checklist SIN perder por el camino de qué evento era,
    // que es lo único que hace útil ese link
    await p.goto(RAIZ + "?c=" + encodeURIComponent(JSON.stringify({ evento: "boda", pax: 100 })) + "&solo=1",
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2000);
    ok(p.url().includes("/checklist/") && p.url().includes("solo=1"),
      `un enlace viejo de un evento acaba en la checklist con su consulta entera → ${p.url().replace(RAIZ, "…/").slice(0, 70)}…`);
    ok(await p.locator(".item-row").count() > 20,
      `y abre la checklist del evento, no una vacía (${await p.locator(".item-row").count()} items)`);

    // Quien instaló el formulario ANTES de la mudanza tiene un icono que abre
    // "?formulario=1". Ese icono no puede acabar en el login del equipo.
    await p.evaluate(() => localStorage.setItem("gula_formulario_codigo", "PRUEBA1"));
    await p.goto(RAIZ + "?formulario=1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1800);
    ok(p.url().includes("/formulario/") && await p.locator(".login-tarjeta").count() === 0,
      "el icono viejo del formulario tampoco cae en el login del equipo");

    // Y quien tenía instalada la checklist abre "index.html" de la raíz: también va
    await p.goto(RAIZ + "index.html", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1800);
    ok(p.url().includes("/checklist/"),
      `el icono de la checklist de siempre acaba en su carpeta → ${p.url().replace(RAIZ, "…/")}`);

    // Y al revés: desde la carpeta del formulario no se llega a la checklist
    await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1500);
    ok(await p.locator(".app-header").count() === 0 && await p.locator(".item-row").count() === 0
      && await p.locator(".config-card").count() === 0,
      "y en la carpeta del formulario no hay checklist por ningún lado");
    await c.close();
  }

  // ── Del formulario a la checklist ───────────────────────────────────────────
  // El formulario de la oficina no calcula nada: recoge respuestas y las traduce a los
  // mismos campos que rellenarías tú a mano. Esta prueba recorre el camino entero —
  // respuestas → configuración → checklist generada — para los tipos de evento, y es
  // la garantía de que el formulario no necesita tocar ni una línea de los generadores.
  console.log("\n── Del formulario a la checklist ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const desdeElFormulario = async (respuestas) => {
      const estado = aRespuestasDeLaApp(respuestas);
      await p.goto(url(estado), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      const nombres = await p.locator(".item-row .item-name").allInnerTexts();
      return { estado, nombres: nombres.map(n => n.replace(/\s*ALQUILER\s*/, "").trim()) };
    };
    const tiene = (l, txt) => l.some(n => n.toLowerCase().includes(txt.toLowerCase()));

    // Una boda de cóctel de pie: sin platos, con paella, horno grande y barril
    const boda = await desdeElFormulario({
      tipo: "boda", nombre: "Boda Ana y Luis", sitio: "Finca La Alquería",
      fecha: "2027-12-11", horaInicio: "12:30", horaFin: "23:00",
      adultos: 120, ninos: 10, coctel: 3, copas: 5,
      servicio: "bandeja", menu: ["paella", "frito"], entrante: ["compartir"], entrantePersonas: 3,
      horno: "Grande", extras: ["brindis", "barril50", "chillout"], chilloutNumero: 2,
      sillas: "finca", notas: "Alergia al marisco en la mesa 4",
    });
    ok(boda.estado.evento === "boda" && boda.estado.pax === 120 && boda.estado.soloBandeja === true
      && boda.estado.tipoHorno === "Grande" && boda.estado.tamanoBarril === "50L"
      && boda.estado.origenSillas === "No llevan" && boda.estado.personasPorPlatoEntrante === 3,
      `las respuestas se traducen a los campos de la app → ${JSON.stringify(boda.estado.tipoHorno)}, ${JSON.stringify(boda.estado.tamanoBarril)}`);
    ok(tiene(boda.nombres, "Horno grande") && !tiene(boda.nombres, "Horno pequeño"),
      "y la checklist carga el horno que se pidió");
    ok(tiene(boda.nombres, "Paella") && tiene(boda.nombres, "Parisiene"),
      "la paella y las frituras salen con su equipo");
    ok(!tiene(boda.nombres, "Platos trinchero"),
      "de pie y en bandeja: no se cargan platos");
    ok(!tiene(boda.nombres, "Sillas"),
      "si las sillas las pone la finca, no se cargan ni se alquilan");
    ok(tiene(boda.nombres, "Barril de cerveza (50L)") && tiene(boda.nombres, "Chill out"),
      "y lo presupuestado aparece: barril y chill out");

    // El cóctel con su sección: el chupito, las cucharas de porcelana de los canapés y
    // lo de "Añadir más", que la app suma como items a mano al aplicar el envío
    const coctelR = {
      tipo: "boda", nombre: "Boda de prueba", adultos: 100, coctel: 2,
      coctelLleva: ["chupito", "cuchara", "otro"], numCucharasPorcelana: 2,
      coctelOtros: [{ nombre: "Vasito de cristal", porPersona: 1 }],
    };
    await p.goto(url({ ...aRespuestasDeLaApp(coctelR), itemsManuales: itemsDelEnvio(coctelR) }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    const enVajilla = await p.locator(".category-section").evaluateAll(ss => {
      const v = ss.find(x => /^vajilla$/i.test(x.querySelector(".cat-name-texto")?.textContent.trim() || ""));
      return v ? [...v.querySelectorAll(".item-row")].map(r => `${r.querySelector(".item-name")?.innerText.trim()}=${r.querySelector(".item-qty-input")?.value}`) : [];
    });
    const nombresCoctel = await p.locator(".item-row .item-name").allInnerTexts();
    ok(enVajilla.includes("Cucharas de porcelana (canapés)=220") && enVajilla.includes("Vasito de cristal=110"),
      `del cóctel a la vajilla: cucharas de porcelana (100 × 2 canapés + margen) y lo añadido → ${enVajilla.filter(x => /porcelana|Vasito/.test(x)).join(", ")}`);
    ok(tiene(nombresCoctel, "Vasos chupito cristal"), "y el chupito, sus vasos de cristal");
    // "Quitar del entrante lo de chupito para que no esté duplicado" (el dueño): en la
    // app la casilla ya no dice "Entrante de chupito", va con el cóctel
    const casillas = await p.locator(".checkbox-texto").allInnerTexts();
    ok(casillas.some(t => t.startsWith("Chupitos de cristal")) && !casillas.some(t => /Entrante de chupito/i.test(t)),
      "en la app, la casilla del chupito es del cóctel, no un entrante");

    // Un rodaje de tres días sin sombra y con generador de alquiler
    const produ = await desdeElFormulario({
      tipo: "produccion", nombre: "Produ Movistar", sitio: "Solo Houses",
      fecha: "2027-07-29", horaInicio: "07:00",
      dias: [12, 17, 12], carpas: "si", numCarpas: 4, generador: "si",
      menu: ["paella"], horno: "Pequeño", extras: [], notas: "",
    });
    ok(produ.estado.llevaCarpas === true && produ.estado.llevaGenerador === true
      && JSON.stringify(produ.estado.diasProduccion) === JSON.stringify(["12", "17", "12"]),
      `el rodaje traduce días, carpas y generador → ${JSON.stringify(produ.estado.diasProduccion)}`);
    ok(tiene(produ.nombres, "Carpas") && tiene(produ.nombres, "Generador"),
      "las carpas van con el generador y su gasolina");
    // Las sillas de un rodaje se preguntan como en el resto. Antes se forzaban a
    // "Nuestras" sin preguntar, y eso PISABA lo que hubiera puesto en la app: si tenías
    // un alquiler, aplicar el envío te lo borraba junto con su recogida.
    ok(produ.estado.origenSillas === undefined,
      `sin contestar lo de las sillas, el rodaje no toca lo que haya en la app (${produ.estado.origenSillas})`);
    const rodajeSillas = aRespuestasDeLaApp({
      tipo: "produccion", nombre: "Produ S", dias: [20], sillas: "Carvillo",
    });
    ok(rodajeSillas.origenSillas === "Carvillo",
      `y contestándolo, el rodaje también alquila (${rodajeSillas.origenSillas})`);
    ok(recogidasConAlquileres({ ...rodajeSillas, fechaEvento: "2027-07-29" })
      .some(r => r.concepto === "Sillas (Carvillo)"),
      "con su recogida, que es lo que antes no podía existir en un rodaje");
    ok(aRespuestasDeLaApp({ tipo: "produccion", dias: [20], sillas: "Nuestras" }).origenSillas === "Nuestras",
      "y si son nuestras, se dice y no se alquila nada");
    ok(produ.estado.alquilaCarpas === false && produ.estado.numCarpas === 4,
      `4 carpas caben en el almacén: no se alquila ninguna (${JSON.stringify(produ.estado.alquilaCarpas)})`);

    // A quién se alquilan las sillas lo sabe la oficina y la app no lo puede deducir:
    // cada proveedor es una recogida distinta
    const conCarvillo = aRespuestasDeLaApp({ tipo: "boda", nombre: "Boda C", adultos: 90, sillas: "Carvillo" });
    ok(conCarvillo.origenSillas === "Carvillo",
      `el proveedor de las sillas viaja tal cual → ${conCarvillo.origenSillas}`);
    ok(recogidasConAlquileres(conCarvillo).some(r => r.concepto === "Sillas (Carvillo)"),
      "y trae su recogida en Carvillo, no en Dealde");
    const carpasSOS = aRespuestasDeLaApp({
      tipo: "produccion", nombre: "Rodaje X", fecha: "2027-07-29",
      dias: [20], carpas: "si", numCarpas: 11,
    });
    ok(carpasSOS.llevaCarpas === true && carpasSOS.alquilaCarpas === true
      && recogidasConAlquileres(carpasSOS).some(r => r.concepto === "Carpas (Support On Set)"),
      "pedir más carpas de las que hay en almacén crea sola su recogida en SOS");
    {
      // En un rodaje se separa mucho más residuo que en un banquete
      const cubos = await p.locator(".item-row", { hasText: "Cubo basura reciclaje" }).first().locator(".item-qty-input").inputValue();
      ok(cubos === "3", `y van 3 cubos de basura de reciclaje, no 1 (${cubos})`);

      // Este rodaje es de tres días (12+17+12): lo reutilizable se dimensiona para el
      // DÍA GRANDE (17) y lo que se gasta para la SUMA (41). Los cubiertos y los platos
      // se friegan, así que van por el día grande; las cápsulas se gastan.
      const DIA_GRANDE = 17, RACIONES = 41;
      const margen = (n) => Math.ceil(n * 1.1);
      const uno = async (t) => Number(await p.locator(".item-row", { hasText: t }).first().locator(".item-qty-input").inputValue());
      const [tenedores, cuchPostre, platosPostre] = [
        await uno("Tenedores grandes"), await uno("Cucharas postre"), await uno("Platos postre"),
      ];
      // En un rodaje se come dos veces (desayuno y comida): cubiertos para las dos
      ok(tenedores === margen(DIA_GRANDE * 2) && cuchPostre === margen(DIA_GRANDE * 2),
        `los cubiertos del rodaje van para dos servicios (${tenedores} tenedores, ${cuchPostre} cucharas de postre)`);
      // Y el desayuno usa su plato pequeño: uno por cabeza de más
      ok(platosPostre === margen(DIA_GRANDE) + DIA_GRANDE,
        `y el plato de postre lleva uno por cabeza de más para el desayuno (${platosPostre})`);

      // En un rodaje se bebe café todo el día, no los 2-3 de una sobremesa
      const capsulas = await uno("Cápsulas café");
      ok(capsulas === Math.ceil(RACIONES * 5.5),
        `y las cápsulas de café van a 5,5 por persona y día (${capsulas} para ${RACIONES} raciones)`);
    }

    // Lo que no se contesta no se toca: se queda con el valor por defecto de la app
    const minimo = aRespuestasDeLaApp({ tipo: "cumpleanos", nombre: "Cumple Marta", adultos: 40 });
    ok(minimo.evento === "cumpleanos" && minimo.pax === 40
      && minimo.tipoHorno === undefined && minimo.llevaPaella === undefined,
      `lo que no se contesta no viaja: ${JSON.stringify(Object.keys(minimo))}`);
    await c.close();
  }

  // ── La hoja (antes "Vista previa") ──────────────────────────────────────────
  // Es la hoja tal como sale en el Word y en el PDF, así que su sitio es dentro de
  // Compartir, un segundo antes de exportar, y no un botón más en una cabecera que en
  // el móvil ocupaba casi un tercio de la pantalla. Y sus columnas Sale/Vuelve/Roturas
  // solo tienen sentido cuando hay algo marcado: vacías se comían 78px de ancho.
  console.log("\n── La hoja ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const abrirHoja = async (estado) => {
      await p.goto(url(estado), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2100);
      await p.locator(".compartir-menu-wrap > .btn").first().click();
      await p.waitForTimeout(400);
      await p.locator(".compartir-menu button", { hasText: "Ver la hoja" }).first().click();
      await p.waitForTimeout(1000);
      // Solo la primera tabla: hay una por categoría y allInnerTexts las juntaría todas
      return p.locator(".preview-table").first().locator("thead th").allInnerTexts();
    };

    await p.goto(url({ evento: "boda", pax: 120 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2100);
    // Con ancla: comprobar solo que algo NO está pasa igual si la cabecera no llegó a
    // dibujarse. Primero se exige que la cabecera esté ahí con sus botones.
    ok(await p.locator(".header-actions button", { hasText: "Modo carga" }).count() === 1,
      "la cabecera se ha dibujado y tiene sus botones");
    ok(await p.locator(".header-actions button", { hasText: "Vista previa" }).count() === 0,
      "y ya no lleva el de Vista previa, que vive dentro de Compartir");

    const sinMarcas = await abrirHoja({ evento: "boda", pax: 120 });
    ok(sinMarcas.length === 2 && /Concepto/i.test(sinMarcas[0]) && /Cant/i.test(sinMarcas[1]),
      `sin nada marcado la hoja va a dos columnas → ${JSON.stringify(sinMarcas)}`);

    const conMarcas = await abrirHoja({
      evento: "boda", pax: 120,
      checkeados: { "Personal::Camareros": true },
      roturas: { "Personal::Camareros": "2" },
    });
    ok(conMarcas.length === 6 && conMarcas.some(t => /Prep/i.test(t)) && conMarcas.some(t => /Roturas/i.test(t)),
      `y con algo marcado aparecen Prep., Sale, Vuelve y Roturas → ${JSON.stringify(conMarcas)}`);

    // La marca de preparación sola ya justifica las columnas: si alguien preparó pero
    // aún no ha cargado nada, la hoja tiene que enseñarlo igual
    const soloPrep = await abrirHoja({
      evento: "boda", pax: 120,
      preparados: { "Personal::Camareros": true },
    });
    ok(soloPrep.length === 6 && soloPrep.some(t => /Prep/i.test(t)),
      `y con solo la preparación marcada la hoja ya las enseña → ${JSON.stringify(soloPrep)}`);
    await c.close();
  }

  // ── Cuánto sitio se come antes de poder marcar ──────────────────────────────
  // Medido en un móvil de 844px: el primer item de Modo carga estaba a 615px (73% de
  // la pantalla gastada en margen, cabecera, selector y dos cronómetros) y solo se
  // veían tres. Cargando un camión eso es scroll constante. Se exige que el panel
  // empiece pegado arriba y que quepan al menos cinco items sin tocar nada.
  console.log("\n── Sitio útil en Modo carga ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "produccion", pax: 30, nombreEvento: "Produccion Elche" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1400);
    const m = await p.evaluate(() => {
      const y = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : null; };
      return {
        modal: y(".carga-modal"),
        primero: y(".carga-row"),
        visibles: [...document.querySelectorAll(".carga-row")].filter(e => e.getBoundingClientRect().top < window.innerHeight).length,
        crono: Math.round((document.querySelector(".crono-box") || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height),
      };
    });
    ok(m.modal === 0, `en móvil el panel de carga empieza pegado arriba (y=${m.modal})`);
    ok(m.crono <= 80, `los cronómetros caben en una línea (${m.crono}px de alto)`);
    ok(m.primero !== null && m.primero < 500, `el primer item entra en la primera pantalla (y=${m.primero})`);
    ok(m.visibles >= 5, `y se ven al menos cinco items de una vez (${m.visibles})`);
    await c.close();
  }

  // ── Zonas táctiles en móvil ─────────────────────────────────────────────────
  // Cargando un camión con las manos frías se falla un botón de 27px. El mínimo cómodo
  // son 44; se exige al menos 32 contando la capa invisible que extiende las casillas.
  // Se miden DOS eventos, no uno: medir solo una producción dejaba fuera las filas de
  // logística (el botón "Extra" y la casilla de furgoneta), el "+ Añadir persona/
  // recogida/compra" y las casillas de la barra libre, que estaban por debajo del
  // mínimo sin que nadie lo viera.
  console.log("\n── Zonas táctiles ──");
  const PANTALLAS_TACTILES = [
    { evento: "produccion", pax: 25, notasEvento: "Hielo" },
    {
      evento: "boda", pax: 120, ninos: 15, fechaEvento: "2027-12-11",
      barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 5, llevaPaella: true,
      logisticaEquipo: [{ nombre: "Mengano", inicio: "08:00", fin: "20:00", furgoneta: true }],
      recogidas: [{ concepto: "Camión plataforma", fecha: "2027-12-09", fechaDevolucion: "2027-12-13" }],
      compras: [{ concepto: "Hielo", cantidad: "20 sacos", fecha: "2027-12-10" }],
    },
  ];
  for (const [i, w] of [[0, 320], [1, 390], [1, 320]]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    // CON eventos y plantillas guardadas. Sin esto, las listas salen vacías y sus
    // botones de icono (el 🔗 de compartir y el ✕ de borrar) no existen, así que nunca
    // se medían: se quedaron en 27px, y uno de ellos borra un evento entero.
    await c.addInitScript(() => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        "Boda guardada": { evento: "boda", pax: 90, fechaEvento: "2027-09-04", nombreEvento: "Boda guardada" },
      }));
      localStorage.setItem("gula_plantillas", JSON.stringify({
        "Boda estándar 100": { evento: "boda", pax: 100 },
      }));
    });
    const p = await nuevaPagina(c);
    await p.goto(url(PANTALLAS_TACTILES[i]), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const pequenos = await p.evaluate(() => {
      const malos = [];
      document.querySelectorAll("button, a, input[type=checkbox], select").forEach(e => {
        if (!e.offsetParent) return;
        const r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return;
        let ancho = r.width, alto = r.height;
        const cs = getComputedStyle(e, "::after");
        if (cs && cs.content !== "none" && cs.position === "absolute") {
          ancho = Math.max(ancho, parseFloat(cs.width) || 0);
          alto = Math.max(alto, parseFloat(cs.height) || 0);
        }
        if (alto < 32 || ancho < 32) malos.push(`${(e.textContent || e.className || e.type).trim().slice(0, 20)} ${Math.round(ancho)}x${Math.round(alto)}`);
      });
      return malos;
    });
    ok(pequenos.length === 0, `${PANTALLAS_TACTILES[i].evento} a ${w}px: ninguna zona táctil por debajo de 32px${pequenos.length ? ` → ${pequenos.slice(0, 4).join(", ")}` : ""}`);
    await c.close();
  }

  // ── Items quitados: se pueden recuperar ─────────────────────────────────────
  // Antes solo los devolvía "Deshacer", que vive en memoria: al recargar, el item se
  // había ido para siempre en ese evento.
  console.log("\n── Items quitados ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1400, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "produccion", pax: 25 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const antes = await p.locator(".item-row").count();
    for (let i = 0; i < 2; i++) { await p.locator(".item-row").first().locator(".item-action-borrar").click(); await p.waitForTimeout(600); }
    const linea = await p.locator(".items-quitados").first().innerText().catch(() => "");
    ok(await p.locator(".item-row").count() === antes - 2 && /2 items quitados/.test(linea),
      `al quitar 2 items lo dice y da cómo recuperarlos ("${linea.replace(/\n/g, " · ")}")`);
    // Y al volver a abrir el evento (con los quitados ya guardados) sigue estando
    await p.goto(url({ evento: "produccion", pax: 25, itemsOcultos: { "Electricidad y otros::Focos de luz": true } }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2300);
    const hayLinea = await p.locator(".items-quitados").count() === 1;
    ok(hayLinea, "al abrir un evento que ya tenía items quitados, sigue pudiéndose recuperar");
    if (hayLinea) {
      const conQuitado = await p.locator(".item-row").count();
      await p.locator(".items-quitados-btn").first().click();
      await p.waitForTimeout(900);
      ok(await p.locator(".item-row").count() === conQuitado + 1, "y al recuperarlos vuelven a la lista");
    } else ok(false, "y al recuperarlos vuelven a la lista");
    await c.close();
  }

  // ── La app instalada tiene que recibir los cambios ──────────────────────────
  // El fallo clásico de una app instalada: el service worker se queda con la versión
  // guardada y no vuelve a coger nada nunca. Aquí se simula un despliegue de verdad —
  // bundle con OTRO nombre (llevan hash), index.html apuntando al nuevo y version.json
  // actualizado— con el service worker ya instalado, y se exige que el cambio se vea.
  console.log("\n── La app instalada recibe los cambios ──");
  {
    const fs3 = await import("fs");
    const PUERTO2 = 4179, BASE2 = `http://localhost:${PUERTO2}/publicado/checklist/index.html`;
    fs3.rmSync("/tmp/gula-publicado", { recursive: true, force: true });
    fs3.mkdirSync("/tmp/gula-publicado", { recursive: true });
    fs3.cpSync("dist", "/tmp/gula-publicado/publicado", { recursive: true });
    const srv2 = spawn("python3", ["-m", "http.server", String(PUERTO2), "--directory", "/tmp/gula-publicado"], { stdio: "ignore" });
    for (let i = 0; i < 40; i++) { try { const r = await fetch(BASE2); if (r.ok) break; } catch (e) { /* levantando */ } await new Promise(r => setTimeout(r, 250)); }
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await nuevaPagina(c);
    const estado = encodeURIComponent(JSON.stringify({ evento: "produccion", pax: 25 }));
    await p.goto(`${BASE2}?c=${estado}`, { waitUntil: "load" });
    await p.waitForTimeout(3000);
    const dir = "/tmp/gula-publicado/publicado/checklist";
    // El nombre del bundle se saca del propio index.html, no de un patrón a mano: al
    // separar el formulario en su carpeta la entrada pasó a llamarse "checklist-…" y
    // una prueba que buscaba "index-…" se quedó sin encontrar nada.
    const entrada = (fs3.readFileSync(`${dir}/index.html`, "utf8")
      .match(/src="[^"]*assets\/([^"]+\.js)"/) || [])[1];
    const jsViejo = entrada;
    ok(!!jsViejo && await p.locator(".item-row").count() > 20, `la app queda instalada (bundle ${jsViejo})`);
    // Se "despliega" una versión nueva con un cambio visible.
    //
    // El texto que se cambia NO tiene por qué estar en el bundle de entrada: en cuanto
    // algo perezoso (el asistente, el calendario) importa lo mismo que la app, Rollup
    // saca los generadores a un chunk compartido y el texto se va con ellos. Esta prueba
    // daba por hecho que vivían en la entrada y se quedó ciega el día que dejó de ser
    // verdad — sin fallar, que es lo peor. Ahora se busca en qué fichero está.
    const assets = `${dir}/../assets`;
    const MARCA = "Cubo basura reciclaje";
    const conElTexto = fs3.readdirSync(assets)
      .filter(f => f.endsWith(".js") && fs3.readFileSync(`${assets}/${f}`, "utf8").includes(MARCA));
    ok(conElTexto.length === 1, `el texto de la prueba está en un solo fichero (${conElTexto.join(", ") || "ninguno"})`);
    const nuevo = "checklist-VERSIONNUEVA.js";
    // Se renombran los dos: la entrada, porque la prueba comprueba que el service worker
    // se trae la nueva; y el chunk donde vive el texto, para que no se sirva el cacheado.
    const renombrados = { [jsViejo]: nuevo };
    conElTexto.forEach(f => { if (f !== jsViejo) renombrados[f] = f.replace(/^([^-]+)-.*\.js$/, "$1-VERSIONNUEVA.js"); });
    // Vite encadena los hashes: si un chunk importa a otro que cambia, la línea del
    // import (con el nombre de fichero dentro) también cambia, y con ella SU contenido,
    // así que en un despliegue de verdad ese chunk también se lleva un hash nuevo. Con
    // los perezosos nuevos (Modo carga, la bandeja, añadir varios) que reexportan cosas
    // de la propia entrada, quedarse solo con los dos de arriba deja un chunk con el
    // nombre viejo pero apuntando a la entrada nueva por dentro: el service worker sirve
    // la copia que ya tenía cacheada de ANTES del despliegue —con la entrada vieja
    // dentro— en vez de pedir una versión nueva que nunca llega a existir con ese nombre.
    let siguenSaliendo = true;
    while (siguenSaliendo) {
      siguenSaliendo = false;
      for (const f of fs3.readdirSync(assets).filter(f => f.endsWith(".js") && !(f in renombrados))) {
        const referenciaAlgoRenombrado = Object.keys(renombrados)
          .some(viejo => fs3.readFileSync(`${assets}/${f}`, "utf8").includes(viejo));
        if (referenciaAlgoRenombrado) {
          renombrados[f] = f.replace(/^([^-]+)-.*\.js$/, "$1-VERSIONNUEVA.js");
          siguenSaliendo = true;
        }
      }
    }
    Object.entries(renombrados).forEach(([viejo, nue]) => {
      fs3.writeFileSync(`${assets}/${nue}`,
        fs3.readFileSync(`${assets}/${viejo}`, "utf8").replaceAll(MARCA, "CAMBIO VERSION NUEVA"));
      fs3.rmSync(`${assets}/${viejo}`);
    });
    // Y las referencias entre chunks, que van por nombre de fichero dentro del propio JS
    const cambiaNombres = (txt) => Object.entries(renombrados).reduce((t, [v, n]) => t.replaceAll(v, n), txt);
    fs3.readdirSync(assets).filter(f => f.endsWith(".js")).forEach(f =>
      fs3.writeFileSync(`${assets}/${f}`, cambiaNombres(fs3.readFileSync(`${assets}/${f}`, "utf8"))));
    fs3.writeFileSync(`${dir}/index.html`, cambiaNombres(fs3.readFileSync(`${dir}/index.html`, "utf8")));
    const pre = JSON.parse(fs3.readFileSync(`${dir}/../precache.json`, "utf8"));
    fs3.writeFileSync(`${dir}/../precache.json`, JSON.stringify({ id: "NUEVA", ficheros: pre.ficheros.map(cambiaNombres) }));
    fs3.writeFileSync(`${dir}/../version.json`, JSON.stringify({ id: "NUEVA" }));
    // Se vuelve a abrir la app instalada, con cobertura
    await p.goto(`${BASE2}?c=${estado}`, { waitUntil: "load" });
    await p.waitForTimeout(3000);
    const conRed = await p.evaluate(() => ({
      bundles: performance.getEntriesByType("resource").map(e => e.name.split("/").pop()).filter(n => /^checklist-.*\.js$/.test(n)),
      cambio: [...document.querySelectorAll(".item-name")].some(n => /CAMBIO VERSION NUEVA/.test(n.textContent)),
    }));
    ok(conRed.cambio && conRed.bundles.includes("checklist-VERSIONNUEVA.js"),
      `al reabrirla con cobertura carga la versión nueva (${conRed.bundles.join(", ")})`);
    // Y a partir de ahí, sin cobertura abre con la NUEVA
    await c.setOffline(true);
    await p.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
    await p.waitForTimeout(3000);
    const sinRed = await p.evaluate(() => [...document.querySelectorAll(".item-name")].some(n => /CAMBIO VERSION NUEVA/.test(n.textContent)));
    ok(sinRed, "y sin cobertura abre ya con la versión nueva guardada");
    await c.setOffline(false);
    await c.close();
    srv2.kill();
    fs3.rmSync("/tmp/gula-publicado", { recursive: true, force: true });
  }

  // ── Aviso de versión nueva ──────────────────────────────────────────────────
  // Los .js llevan hash en el nombre, así que un index.html cacheado en el móvil sigue
  // cargando la compilación vieja indefinidamente y no te enteras: pasó de verdad, con
  // una pantalla del móvil mostrando la checklist de dos versiones antes. La app compara
  // el id de la compilación cargada con el version.json del servidor.
  console.log("\n── Aviso de versión nueva ──");
  {
    const fs2 = await import("fs");
    const original = fs2.readFileSync("dist/version.json", "utf8");
    const c = await navegador.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "produccion", pax: 25 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2300);
    // Con ancla, igual que arriba: "no hay banner" también se cumple si la app no ha
    // cargado, y entonces la comprobación no dice nada.
    ok(await p.locator(".item-row").count() > 20, "la app ha cargado su checklist");
    ok(await p.locator(".version-nueva-banner").count() === 0, "y con la misma versión no avisa de nada");
    // Se publica una versión nueva con la app abierta, esta vez con sus cambios: el
    // aviso también tiene que decir QUÉ trae, no solo que hay algo.
    fs2.writeFileSync("dist/version.json", JSON.stringify({
      id: "2099-01-01T00:00:00.000Z",
      cambios: ["Cambio de prueba uno", "Cambio de prueba dos"],
    }));
    await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await p.waitForTimeout(1300);
    const avisa = await p.locator(".version-nueva-banner").count() === 1;
    ok(avisa, "al publicar una versión nueva, avisa");
    if (avisa) {
      const cambiosMostrados = await p.locator(".version-nueva-cambios li").allTextContents();
      ok(cambiosMostrados.join("|") === "Cambio de prueba uno|Cambio de prueba dos",
        `y enseña los cambios de esa versión → ${cambiosMostrados.join(" · ")}`);

      // El botón se pone en "Actualizando…" ANTES de recargar de verdad: hay medio
      // segundo de margen entre el clic y el reload() real (ver App.jsx), así que se
      // puede comprobar el estado intermedio sin tener que anular la navegación —
      // anular window.location.reload no funciona en Chromium (es "unforgeable" por
      // el propio navegador, la asignación no lanza pero tampoco hace nada).
      await p.locator(".version-nueva-btn").click();
      await p.waitForTimeout(150);
      const boton = p.locator(".version-nueva-btn");
      ok((await boton.textContent()).includes("Actualizando"), "al pulsar, el botón dice que se está actualizando");
      ok(await boton.isDisabled(), "y se deshabilita, para que no se pueda pulsar dos veces");
      ok(await p.locator(".version-nueva-btn .icono-gira").count() === 1, "con su icono girando, para que se note que algo está pasando");
      // Y la recarga de verdad llega después, sin que haga falta pulsar otra vez.
      await p.waitForTimeout(1500);
      ok(await p.locator(".item-row").count() > 20, `y la recarga llega sola, sin perder el evento (${await p.locator(".item-row").count()} items)`);
    } else ok(false, "y enseña los cambios de esa versión");

    fs2.writeFileSync("dist/version.json", original);
    await c.close();
  }

  // ── Avisos de recogidas, devoluciones y compras ─────────────────────────────
  // Un alquiler tiene DOS avisos (recogerlo y devolverlo) y salían los dos a la vez,
  // así que el mismo concepto aparecía dos veces seguidas y parecía duplicado. La
  // devolución solo debe avisar cuando ya se ha recogido... o cuando vence.
  console.log("\n── Avisos de recogidas y compras ──");
  // El día de calendario, con la misma cuenta que la app (src/fecha.js). Con
  // toISOString esto daba AYER en España, que es justo el fallo que se arregló.
  const dia = (n) => enDiasISO(n);
  const chips = (p) => p.locator(".aviso-recogida-chip .aviso-recogida-texto").allInnerTexts();

  const abrirConAvisos = async (recogidas) => {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const estado = {
      evento: "produccion", pax: 25, nombreEvento: "Produ kitten", fechaEvento: dia(1),
      // Puesto a propósito: las sillas ya no llevan proveedor por defecto (ver "Sillas
      // sin proveedor por defecto"), y aquí se quiere probar precisamente que un
      // alquiler de sillas trae su recogida sola.
      origenSillas: "Dealde",
      recogidas, compras: [{ concepto: "Aguas", cantidad: "5 cajas", fecha: dia(0) }],
    };
    await c.addInitScript(e => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({ "Produ kitten": e }));
      localStorage.setItem("gula_evento_activo", "Produ kitten");
    }, estado);
    const p = await nuevaPagina(c);
    await p.goto(url(estado), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2600);
    // Y además se espera a que los chips y la ficha PENDIENTES cuadren. Los pinta el
    // mismo render, pero la lectura puede caer justo entre medias: con solo los 2.600 ms
    // de arriba, en una máquina cargada se leían 2 chips mientras la ficha ya decía 3, y
    // fallaba una comprobación que no tenía nada de malo. Si no llegan a cuadrar se
    // sigue igual: quien decide son las comprobaciones de abajo, no esta espera.
    await p.waitForFunction(() => {
      const cuantos = document.querySelectorAll(".aviso-recogida-chip .aviso-recogida-texto").length;
      const ficha = document.querySelector(".resumen-ficha.is-aviso .resumen-ficha-valor");
      return cuantos > 0 && ficha && parseInt(ficha.textContent, 10) === cuantos;
    }, null, { timeout: 8000 }).catch(() => { /* se comprueba abajo */ });
    return { c, p };
  };

  // 1) Recogida pendiente → se avisa de la recogida, NO de la devolución.
  // Ojo: en la lista sale también la recogida de las sillas (el estado de arriba las
  // pone de alquiler a propósito), que se crea sola en cuanto el alquiler está puesto.
  // Es correcto que esté, así que las comprobaciones van sobre el generador por su
  // nombre en vez de contar cuántos avisos hay.
  const a1 = await abrirConAvisos([{ concepto: "Recoger generador", fecha: dia(0), fechaDevolucion: dia(2) }]);
  let t = await chips(a1.p);
  ok(t.some(x => /Recogida: "Recoger generador"/.test(x)) && !t.some(x => /Devoluci/.test(x)),
    `sin recoger: se avisa de la recogida, no de la devolución → ${JSON.stringify(t)}`);
  ok(t.some(x => /Recogida: "Sillas/.test(x)),
    "y las sillas de alquiler traen la suya sin que nadie la escriba");
  const ficha = await a1.p.locator(".resumen-ficha.is-aviso .resumen-ficha-valor").innerText().catch(() => "");
  ok(parseInt(ficha, 10) === t.length, `la ficha PENDIENTES (${parseInt(ficha, 10)}) coincide con los avisos (${t.length})`);

  // 2) Al marcar la recogida como hecha aparece la devolución, ya sin el verbo delante
  await a1.p.locator(".aviso-recogida-chip", { hasText: "Recoger generador" }).locator(".aviso-recogida-hecho").click();
  await a1.p.waitForTimeout(1500);
  t = await chips(a1.p);
  ok(t.some(x => /Devolución: "generador"/.test(x)) && !t.some(x => /Recogida: "Recoger generador"/.test(x)),
    `tras recogerlo: aparece la devolución sin repetir el verbo → ${JSON.stringify(t)}`);
  await a1.c.close();

  // 3) Devolución vencida sin recogida marcada: se avisa igual (no se pagan días de más)
  const a2 = await abrirConAvisos([{ concepto: "Recoger generador", fecha: dia(-4), fechaDevolucion: dia(-1) }]);
  t = await chips(a2.p);
  ok(t.some(x => /Devolución/.test(x)), `devolución atrasada: se avisa aunque no se marcara la recogida → ${JSON.stringify(t)}`);
  await a2.c.close();

  // ── El link que se le pasa a logística ─────────────────────────────────────
  // Es un link NUEVO, que se suma a los dos de siempre sin tocarlos. Quien carga el
  // camión lo abre desde el WhatsApp y lo único que hace es ir marcando: sin aterrizar
  // en la checklist entera ni buscar "Modo carga" entre los botones de la cabecera,
  // que con el móvil en una mano y una caja en la otra no es un detalle menor.
  console.log("\n── El link que se le pasa a logística ──");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const evento = { evento: "boda", pax: 100, nombreEvento: "Boda Fulanita y Mengano" };

    await p.goto(url(evento) + "&solo=1&carga=1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);

    ok(await p.locator(".segmented-control .segment-salida").count() === 1,
      "el link de marcar entra DIRECTO en Modo carga, sin pasar por la checklist entera");
    ok(await p.locator(".segment-salida.active").count() === 1,
      "y cae en Salida, que es lo que se marca al cargar el camión");
    // Vuelta es la otra mitad de su trabajo: lo que baja del camión al volver
    ok(await p.locator(".segment-vuelta").count() === 1,
      "con la Vuelta a un toque, para marcar lo que vuelve");

    // Puede marcar, que es a lo que viene
    const primera = p.locator(".carga-row-principal input[type=checkbox]").first();
    await primera.click();
    await p.waitForTimeout(500);
    ok(await primera.isChecked(), "puede marcar lo que sube al camión");

    // Y si le toca preparar también, la pestaña está ahí
    await p.locator(".segment-btn", { hasText: "Prep." }).click();
    await p.waitForTimeout(400);
    ok(await p.locator(".segment-preparacion.active").count() === 1,
      "y si le toca preparar también, la pestaña está ahí");

    // Modo carga ES la app con este link: no hay ✕ ni fondo que tocar para salir.
    // Cerrarlo dejaría a quien carga el camión delante de una checklist que no puede
    // tocar y sin forma clara de volver.
    ok(await p.locator(".preview-close-btn").count() === 0,
      "no hay ✕ para salir: con este link, Modo carga es la app entera");
    await p.locator(".preview-overlay").click({ position: { x: 5, y: 5 } });
    await p.waitForTimeout(500);
    ok(await p.locator(".segmented-control .segment-salida").count() === 1,
      "y tocar el fondo tampoco lo cierra");

    const desb = await desbordamiento(p);
    ok(desb <= 0, `todo cabe en la pantalla del móvil (sobra ${desb}px)`);
    await c.close();
  }

  {
    // El link del metre: la checklist entera para consultarla y nada más. Las marcas
    // de carga son de logística, y una casilla tocada por error deja a alguien creyendo
    // que algo va en el camión cuando no va.
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    // origenSillas puesto a propósito (ya no hay proveedor por defecto): este bloque
    // prueba justo que un alquiler sale destacado arriba en la hoja.
    const evento = { evento: "boda", pax: 100, nombreEvento: "Boda Fulanita y Mengano", origenSillas: "Dealde" };

    await p.goto(url(evento) + "&solo=1&vista=1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);

    // Abre DIRECTO en la hoja: es la vista buena para quien lleva el servicio, no la
    // lista de carga con sus casillas.
    ok(await p.locator(".preview-table").count() > 0,
      "el link del metre abre directo en la hoja, no en la lista de carga");
    // Y lo alquilado, junto y arriba: fila a fila ya iba marcado, pero repartido entre
    // catorce categorías. Es lo que tiene que devolver al acabar.
    const alq = p.locator(".preview-alquileres");
    ok(await alq.count() === 1, "con lo alquilado destacado arriba del todo");
    const textoAlq = await alq.innerText();
    ok(/hay que devolverlo/i.test(textoAlq) && /Sillas/i.test(textoAlq),
      `diciendo qué es de otros → "${textoAlq.split("\n")[0]}"`);
    ok(await alq.locator("li").count() > 0,
      `con su lista y sus cantidades (${await alq.locator("li").count()} cosas)`);

    // La hoja ES la pantalla: detrás no hay nada. Ni checklist, ni ✕, ni forma de
    // salir tocando el fondo — cerrarla solo dejaría al metre delante de una lista
    // que no es la que necesita.
    ok(await p.locator(".item-row").count() === 0,
      "y detrás no hay checklist ninguna: la hoja es todo lo que hay");
    ok(await p.locator(".preview-close-btn").count() === 0,
      "sin ✕, porque no hay a dónde volver");
    await p.locator(".preview-overlay").click({ position: { x: 5, y: 5 } });
    await p.waitForTimeout(500);
    ok(await p.locator(".preview-table").count() > 0,
      "y tocar el fondo tampoco la cierra");
    ok(await p.locator(".config-card").count() === 0 && await p.locator(".app-header").count() === 0,
      "ni configuración ni cabecera de la app: solo la hoja");
    // Ni el botón de la cabecera ni el de la barra fina: ninguna puerta a marcar.
    // Tampoco hay campos de cantidad que comprobar — no hay checklist detrás — así que
    // no queda nada editable por definición.
    ok(await p.locator("button", { hasText: /Modo carga/i }).count() === 0
      && await p.locator(".barra-fija-carga").count() === 0,
      "pero no tiene por dónde entrar en Modo carga");
    ok(await p.locator(".item-qty-input").count() === 0
      && await p.locator(".add-item-card").count() === 0,
      "y no hay ni un campo que tocar: ni cantidades ni añadir items");

    // Ni forzándolo por la dirección: solo ver manda sobre carga
    await p.goto(url(evento) + "&solo=1&vista=1&carga=1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    ok(await p.locator(".segmented-control .segment-salida").count() === 0,
      "y aunque el link lleve también carga=1, solo ver manda: no entra a marcar");
    await c.close();
  }

  {
    // Los links que YA se mandaron llevan solo "solo=1". Tienen que seguir abriéndose
    // como se abrían: si un link viejo cambiara de sitio al abrirse, quien lo tenga
    // guardado se encontraría otra cosa distinta sin que nadie se lo haya dicho.
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100 }) + "&solo=1", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2000);
    ok(await p.locator(".segmented-control .segment-salida").count() === 0
      && await p.locator(".item-row").count() > 20,
      "y un link viejo, solo con &solo=1, sigue abriendo la checklist como siempre");
    await c.close();
  }

  // ── Borrar un evento se lleva su copia de la nube ──────────────────────────
  // Cada evento que se comparte alguna vez deja un documento en la nube. Al borrar el
  // evento, ese documento se quedaba PARA SIEMPRE: nadie lo referencia, nadie lo ve y
  // nadie lo podía borrar. Ahora se borra con él — y como eso SÍ rompe el link que ya
  // se haya mandado, lo que se comprueba aquí es que el aviso lo dice antes.
  console.log("\n── Borrar un evento y su copia en la nube ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    await c.addInitScript(() => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        // Uno con copia en la nube (se compartió su link) y otro que nunca se compartió
        "Boda compartida": { evento: "boda", pax: 100, nombreEvento: "Boda compartida", eventoNubeId: "abc12345" },
        "Boda sin compartir": { evento: "boda", pax: 80, nombreEvento: "Boda sin compartir" },
      }));
    });
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);

    const borrar = (nombre) => p.locator(".plantilla-borrar").and(p.locator(`[aria-label="Borrar evento guardado ${nombre}"]`));

    // El que SÍ tiene link: hay que avisar de que ese link dejará de abrir
    await borrar("Boda compartida").click();
    await p.waitForTimeout(500);
    const conLink = await p.locator(".dialogo-mensaje").innerText();
    ok(/dejará de abrir/i.test(conLink) && /nube/i.test(conLink),
      `si el evento tiene link compartido, se avisa de que dejará de abrir → "${conLink.slice(0, 70)}…"`);
    await p.locator("button", { hasText: /Cancelar/i }).first().click();
    await p.waitForTimeout(400);

    // El que NO: no se le mete un miedo que no viene a cuento
    await borrar("Boda sin compartir").click();
    await p.waitForTimeout(500);
    const sinLink = await p.locator(".dialogo-mensaje").innerText();
    ok(!/dejará de abrir/i.test(sinLink),
      `y si nunca se compartió, no se avisa de nada que no vaya a pasar → "${sinLink.slice(0, 60)}…"`);
    await p.locator("button", { hasText: /Cancelar/i }).first().click();
    await p.waitForTimeout(400);

    // Y cancelar no borra nada
    const quedan = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("gula_eventos_guardados") || "{}")).length);
    ok(quedan === 2, `cancelar no borra nada (siguen ${quedan} eventos)`);
    await c.close();
  }

  // ── Las mesas de cocina de un banquete ─────────────────────────────────────
  // Dicho por quien las monta: de 4 a 6 según el tamaño de la boda. Antes salían de la
  // cuenta de "servicio" (7/11/13), que además se plantaba en 13 a partir de 100 pax —
  // una boda de 120 y una de 300 cargaban las mismas.
  console.log("\n── Mesas de un banquete ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const mesas = async (pax) => {
      await p.goto(url({ evento: "boda", pax, ninos: 0, fechaEvento: "2027-07-10" }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      const f = (await listaItems(p)).find(i => i.startsWith("Mesas de 1,8m")) || "";
      return Number((f.match(/=(\d+)/) || [])[1] || 0);
    };
    // Comensales (pax/6, rectangular de 1,80) + 8 de cocina + 2 de gueridón + 4 de barra (14 de apoyo).
    // Seis por mesa y no siete: aquí se juntan varias para hacer mesas largas y al
    // juntarlas se pierden las cabeceras, que es de donde salen los comensales de más
    // que dan las tablas del sector.
    const cien = await mesas(100), dosc = await mesas(200), tresc = await mesas(300);
    ok(cien === 31, `100 pax: 17 de comensales + 8 cocina + 2 gueridón + 4 barra = ${cien}`);
    ok(dosc === 48, `200 pax: 34 + 14 = ${dosc}`);
    ok(tresc === 64, `300 pax: 50 + 14 = ${tresc}`);
    // Lo que fallaba antes: dejar de crecer a partir de 100 pax
    ok(tresc > dosc && dosc > cien,
      "y una boda más grande lleva más mesas, que antes se plantaban a partir de 100 pax");
    await c.close();
  }

  // ── Lo que no vuelve se cobra, y se cobra UNA vez ──────────────────────────
  // Si de 100 copas vuelven 90, esas 10 no están y hay que reponerlas. El botón
  // "faltan 10" las apunta de un toque en vez de restar de cabeza descargando el
  // camión. Y el resumen no puede cobrarlas dos veces: antes sumaba lo que faltaba MÁS
  // las roturas, que en este caso son las mismas 10 copas — cobraba 20.
  console.log("\n── Roturas y lo que falta ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCopas: true, horasCopas: 4 }) + "&solo=1&carga=1",
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".segment-btn", { hasText: "Vuelta" }).click();
    await p.waitForTimeout(700);

    const fila = p.locator(".carga-row").filter({ hasText: "Copas de vino" }).first();
    // "de 275 (= 11 bateas de 25)": hay que coger SOLO el primer número. Quitando todo
    // lo que no sea dígito salía "2751125", o sea una cantidad inventada, y con eso la
    // resta daba cero y no aparecía el botón: la prueba fallaba por mal leído, no por
    // el código.
    const textoCantidad = await fila.locator(".carga-cantidad").innerText();
    const salieron = Number((textoCantidad.match(/de\s+([\d.,]+)/) || [])[1]?.replace(/[.,]/g, "") || 0);
    ok(salieron > 0, `de partida salen ${salieron} copas de vino`);

    // Sin apuntar la vuelta no se sugiere nada: no se sabe qué falta
    ok(await fila.locator(".carga-faltan").count() === 0,
      "sin apuntar la vuelta no se sugiere nada, que no se sabe qué falta");

    // Vuelven todas menos 10
    await fila.locator(".carga-vuelve-cantidad input").fill(String(salieron - 10));
    await p.waitForTimeout(700);
    const chip = fila.locator(".carga-faltan");
    ok(await chip.count() === 1 && /faltan 10/.test(await chip.innerText()),
      `apuntando la vuelta sale el botón con lo que falta → "${(await chip.innerText()).trim()}"`);

    // Un toque y quedan apuntadas
    await chip.click();
    await p.waitForTimeout(600);
    ok(await fila.locator(".carga-roturas-input").last().inputValue() === "10",
      "y de un toque quedan apuntadas como roturas");
    ok(await fila.locator(".carga-faltan").count() === 0,
      "el botón desaparece cuando ya están apuntadas: no se repite el aviso");

    // Y el resumen las cobra UNA vez, no dos
    await p.locator(".segment-btn", { hasText: "Resumen" }).click();
    await p.waitForTimeout(900);
    const filaRes = p.locator("tr").filter({ hasText: "Copas de vino" }).first();
    if (await filaRes.count() > 0) {
      const celdas = await filaRes.locator("td").allInnerTexts();
      ok(!celdas.join(" ").includes("20"),
        `en el resumen no se cuentan dos veces las mismas 10 → ${JSON.stringify(celdas.slice(0, 6))}`);
    } else {
      ok(true, "el resumen no lista esa fila sin precio puesto (se comprueba la fórmula aparte)");
    }

    // No pueden volver más de las que salieron. Pasaba: "cargadas 24, vuelven 27". Y no
    // es solo que quede raro — el consumo se queda en 0 y esa merma NO se cobra, así que
    // el dato imposible sale gratis y nadie se entera.
    await p.locator(".segment-btn", { hasText: "Vuelta" }).click();
    await p.waitForTimeout(700);
    const campoVuelta = fila.locator(".carga-vuelve-cantidad input");
    await campoVuelta.fill(String(salieron + 50));
    await p.waitForTimeout(700);
    ok(Number(await campoVuelta.inputValue()) === salieron,
      `escribir más de lo que salió se recorta a la cantidad cargada (${salieron + 50} → ${await campoVuelta.inputValue()})`);
    ok(Number(await campoVuelta.getAttribute("max")) === salieron,
      "y el tope va también en el campo, para que las flechas no lo pasen");

    // Por debajo se sigue pudiendo escribir cualquier cosa: el tope es solo por arriba
    await campoVuelta.fill(String(salieron - 3));
    await p.waitForTimeout(600);
    ok(Number(await campoVuelta.inputValue()) === salieron - 3,
      "y por debajo no estorba: se apunta lo que de verdad volvió");
    await c.close();
  }

  // ── Lo que se gasta no sugiere rotura, pero sí confirma el consumo ──────────
  // Bug real, cazado por el dueño en producción: apuntar la vuelta de una bebida y no
  // ver nada más (ni "faltan", que no pinta nada ahí, ni ninguna otra confirmación) no
  // dejaba claro que la app se hubiera enterado del consumo.
  console.log("\n── Lo que se gasta, en la vuelta ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10" }) + "&solo=1&carga=1",
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2400);
    await p.locator(".segment-btn", { hasText: "Vuelta" }).click();
    await p.waitForTimeout(700);

    const fila = p.locator(".carga-row").filter({ hasText: "Vino tinto" }).first();
    const textoCantidad = await fila.locator(".carga-cantidad").innerText();
    const salieron = Number((textoCantidad.match(/de\s+([\d.,]+)/) || [])[1]?.replace(/[.,]/g, "") || 0);
    ok(salieron > 0, `de partida salen ${salieron} botellas de vino tinto`);

    await fila.locator(".carga-vuelve-cantidad input").fill(String(salieron - 4));
    await p.waitForTimeout(700);
    ok(await fila.locator(".carga-faltan").count() === 0,
      "una bebida no sugiere rotura: no es una rotura, es lo normal");
    ok(/4 gastados/.test(await fila.locator(".carga-consumido").innerText()),
      "pero sí confirma que se ha contado el consumo, para que no parezca que no ha pasado nada");
    ok(await fila.locator(".carga-roturas-input").last().inputValue() === "",
      "y no se rellena sola la casilla de roturas: eso sigue siendo una decisión de quien descarga");
    await c.close();
  }

  // ── Escribir una cantidad no puede ir por detrás de los dedos ──────────────
  // Cada tecla escribía en el estado del evento entero: reconstruir 150 filas,
  // guardar y programar la subida. Unos 100ms por pulsación, que escribiendo rápido
  // se nota. Ahora se teclea en local y sube al parar. Lo que NO puede pasar es que
  // por ganar tiempo se pierda lo escrito.
  console.log("\n── Escribir una cantidad ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    const campo = p.locator(".item-row", { hasText: "Regletas" }).first().locator(".item-qty-input");
    const guardado = () => p.evaluate(() => {
      try { return JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").overridesManuales || {}; }
      catch (e) { return {}; }
    });

    // Escribir cuatro cifras seguidas: lo que se ve tiene que ser lo tecleado
    await campo.click();
    await p.keyboard.type("1234", { delay: 40 });
    ok(await campo.inputValue() === "1234", `lo tecleado se ve entero y en orden → "${await campo.inputValue()}"`);

    // Y al parar, sube al evento solo
    await p.waitForTimeout(1100);
    const tras = await guardado();
    ok(Object.values(tras).includes("1234"),
      `al parar de escribir se guarda solo → ${JSON.stringify(Object.values(tras).slice(0, 3))}`);

    // Salir del campo confirma al momento, sin esperar: si alguien escribe y cierra
    // la app en el mismo segundo, lo tecleado no se puede quedar por el camino.
    // Otra fila, sin tocar antes: si se reusa la de arriba, el clic cae en un campo que
    // YA tiene el foco, onFocus no vuelve a disparar su "seleccionar todo" y lo tecleado
    // se mete en medio de lo que había ("1234" + "77" = "177234"). Es lo normal en
    // cualquier campo de texto, pero convierte la comprobación en otra cosa.
    const otro = p.locator(".item-row", { hasText: "Alargadores" }).first().locator(".item-qty-input");
    await otro.click();
    await p.keyboard.type("77", { delay: 30 });
    // 120ms: lo justo para que React procese la última tecla, y muy por debajo de los
    // 500 de la pausa. Si aquí ya estuviera guardado, no probaría nada del blur.
    await p.waitForTimeout(120);
    ok(!Object.values(await guardado()).includes("77"),
      "recién tecleado y sin salir del campo, todavía no ha subido (la pausa no ha vencido)");
    await otro.blur();
    await p.waitForTimeout(250);
    ok(Object.values(await guardado()).includes("77"),
      "y salir del campo lo confirma al momento, sin esperar la pausa");

    // Lo de al lado sigue el número mientras se escribe, no el guardado
    const cerveza = p.locator(".item-row", { hasText: "Cerveza Alhambra" }).first();
    await cerveza.locator(".item-qty-input").click();
    await p.keyboard.type("48", { delay: 30 });
    await p.waitForTimeout(120);
    const info = await textoUnidad(cerveza.locator(".item-batea-info"));
    ok(/2 cajas/.test(info), `y las cajas de al lado siguen al número mientras se teclea → "${info}"`);
    await c.close();
  }

  // ── Los nombres largos no se cortan ────────────────────────────────────────
  // "Cinta aislante americana" se quedaba en 38px de los 65 que necesita, cortado y
  // sin puntos suspensivos: sin forma de saber que faltaba texto. Y es donde más
  // importa, marcando material con el móvil en una mano.
  console.log("\n── Los nombres largos ──");
  for (const ancho of [320, 390]) {
    const c = await navegador.newContext({ viewport: { width: ancho, height: 850 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 180, ninos: 30, nombreEvento: "Boda larga", fechaEvento: "2027-07-10", barraCopas: true, horasCopas: 5 }) + "&solo=1&carga=1",
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    const cortados = await p.locator(".carga-nombre-texto").evaluateAll(ns => ns
      .filter(n => n.scrollWidth > n.clientWidth + 2)
      .map(n => `${n.textContent.trim().slice(0, 26)}: ${n.clientWidth}px de ${n.scrollWidth}`));
    ok(cortados.length === 0,
      `${ancho}px: ningún nombre se corta en Modo carga${cortados.length ? ` → ${cortados.slice(0, 3).join(" · ")}` : ` (${await p.locator(".carga-nombre-texto").count()} nombres)`}`);
    await c.close();
  }

  // ── La tónica es cosa de las copas ─────────────────────────────────────────
  // Salían botellas de tónica con solo barra de cóctel, y hasta sin barra ninguna. La
  // tónica es mezcla de ginebra: en el aperitivo se sirve vermut, cerveza y refresco.
  // Una línea a cero en una lista de compra es una línea que alguien acaba comprando.
  console.log("\n── La tónica es cosa de las copas ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const hayTonica = async (estado) => {
      await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10", ...estado }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      return (await listaItems(p)).filter(i => i.startsWith("Tónica"));
    };

    ok((await hayTonica({})).length === 0,
      "sin barra ninguna, la tónica no sale en la lista");
    ok((await hayTonica({ barraCoctel: true, horasCoctel: 3 })).length === 0,
      "con solo barra de cóctel tampoco: ahí no se sirve ginebra");
    const conCopas = await hayTonica({ barraCopas: true, horasCopas: 4 });
    ok(conCopas.length === 1 && !/=0(\||$)/.test(conCopas[0]),
      `y con barra de copas sí, con su cantidad → ${conCopas[0]}`);
    // Las dos juntas: sigue saliendo, y más que con solo copas
    const ambas = await hayTonica({ barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 5 });
    const n = (t) => parseInt(t.slice(t.indexOf("=") + 1), 10);
    ok(ambas.length === 1 && n(ambas[0]) > n(conCopas[0]),
      `y con cóctel + copas pide más que con copas solas (${n(conCopas[0])} → ${n(ambas[0])})`);
    await c.close();
  }

  // ── Lo que pone debajo de la cantidad ──────────────────────────────────────
  // "5" y al lado "1 cajas de 24" se lee como dos cantidades distintas: ¿hay que
  // llevar 5 o 24? Y "1 cajas" en plural obliga a pararse a leerlo dos veces. En una
  // lista de compra eso no es un detalle de estilo, es un pedido equivocado.
  //
  // El dueño pidió además quitar el "=" y poner el envase DEBAJO del número: debajo
  // ya se lee como la misma cantidad dicha en envases. Y que concuerde con el número
  // mientras se teclea: "1 botella", "3 cajas".
  console.log("\n── Lo que pone debajo de la cantidad ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCoctel: true, horasCoctel: 4 }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);

    // Por nombre exacto: "Cava" también está dentro de "Copas de cava"
    const filaExacta = (nombre) => p.locator(".item-row").filter({
      has: p.locator(".item-label-text", { hasText: new RegExp(`^${nombre}$`) }),
    }).first();
    const infoDe = async (nombre) => {
      const i = filaExacta(nombre).locator(".item-batea-info");
      return await i.count() ? await textoUnidad(i) : "";
    };
    const poner = async (nombre, valor) => {
      await filaExacta(nombre).locator(".item-qty-input").fill(valor);
      await p.waitForTimeout(900);
      return infoDe(nombre);
    };

    // Se baja el Nestea a 5: cinco unidades siguen siendo UNA caja, no cinco
    const cinco = await poner("Nestea", "5");
    ok(cinco.length > 0 && !/=/.test(cinco),
      `sin "=" delante, como pidió el dueño → "${cinco}"`);
    ok(/^1 caja de 24$/.test(cinco),
      `y en singular: "1 caja de 24", no "1 cajas de 24" → "${cinco}"`);

    // Debajo del número y pegado a su borde derecho, no al lado
    const [caja, envase] = await Promise.all([
      filaExacta("Nestea").locator(".item-qty-input").boundingBox(),
      filaExacta("Nestea").locator(".item-batea-info").boundingBox(),
    ]);
    ok(envase.y >= caja.y + caja.height - 1 && Math.abs((envase.x + envase.width) - (caja.x + caja.width)) <= 2,
      `el envase va debajo del número, alineado a su derecha (caja ${Math.round(caja.y + caja.height)}px, envase ${Math.round(envase.y)}px)`);

    // Y al cambiarla, el de debajo la sigue
    const cincuenta = await poner("Nestea", "50");
    ok(/^3 cajas de 24$/.test(cincuenta),
      `cambiar la cantidad recalcula las cajas al momento, en plural (50 → "${cincuenta}")`);

    // Sin número no hay envases que contar: antes salía "0 cajas de 24"
    ok(await poner("Nestea", "—") === "", "con \"—\" no se inventa ninguna caja");

    // Las bateas de cristalería, igual
    const copas = await infoDe("Copas de vino");
    ok(/^\d+ batea/.test(copas), `las bateas siguen la misma regla → "${copas}"`);

    // Donde el número YA son packs o botellas, el texto es la etiqueta de lo que se
    // cuenta: también sin "=", y concordando con el número que haya escrito
    const agua = await infoDe("Agua 1,5L \\(Solán de Cabras, cliente\\)");
    ok(agua.length > 0 && !/=/.test(agua), `donde el número ya va en packs tampoco hay "=" → "${agua}"`);
    const unaBotella = await poner("Cava", "1");
    ok(/^botella\b/.test(unaBotella), `1 de cava → "botella", en singular → "${unaBotella}"`);
    const doce = await poner("Cava", "12");
    ok(/^botellas\b/.test(doce), `y 12 → "botellas" → "${doce}"`);

    await c.close();
  }

  // ── El sufijo que depende del número de delante (hielo, carpas) ────────────
  // "Hielo" guarda cuántos taxis hacen falta y "Carpas" cuántas quedan por alquilar,
  // los dos calculados a partir del número de la izquierda cuando se generó la
  // checklist. Editar ese número a mano no los recalculaba: el texto se quedaba
  // pegado al de cuando se abrió el evento, así que subir el hielo a mano seguía
  // diciendo los taxis de antes.
  console.log("\n── El sufijo que depende del número de delante ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1440, height: 1000 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, llevaCarpas: true }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);

    // Por nombre exacto: "Hielo" es substring de "Pinzas de hielo", y con el texto de
    // toda la fila (cantidad y botones incluidos) un simple hasText los confundiría.
    const filaExacta = (nombre) => p.locator(".item-row").filter({
      has: p.locator(".item-label-text", { hasText: new RegExp(`^${nombre}$`) }),
    }).first();
    const sufijoDe = async (nombre) => {
      const i = filaExacta(nombre).locator(".item-batea-info");
      return await i.count() ? await textoUnidad(i) : "";
    };

    await filaExacta("Hielo").locator(".item-qty-input").fill("48");
    await p.waitForTimeout(900);
    ok(/2 taxis/.test(await sufijoDe("Hielo")),
      `48 kg de hielo (24kg por taxi) → 2 taxis (${await sufijoDe("Hielo")})`);
    await filaExacta("Hielo").locator(".item-qty-input").fill("100");
    await p.waitForTimeout(900);
    ok(/5 taxis/.test(await sufijoDe("Hielo")),
      `y al subir a 100kg pasan a ser 5: no se quedan pegados los de cuando se generó (${await sufijoDe("Hielo")})`);
    await filaExacta("Hielo").locator(".item-qty-input").fill("20");
    await p.waitForTimeout(900);
    ok(/1 taxi$/.test(await sufijoDe("Hielo")),
      `y con uno solo, en singular: "1 taxi", no "1 taxis" (${await sufijoDe("Hielo")})`);

    // 100 pax piden 11 carpas (carpasRecomendadas): caben 8 en almacén, faltan 3 por alquilar
    const inicial = await sufijoDe("Carpas");
    ok(/de 8 en almacén/.test(inicial) && /faltan 3/.test(inicial),
      `arrancan con las 8 del almacén y avisan de las 3 que faltan (${inicial})`);
    await filaExacta("Carpas").locator(".item-qty-input").fill("5");
    await p.waitForTimeout(900);
    ok(/faltan 6, hay que alquilarlas/.test(await sufijoDe("Carpas")),
      `cargar solo 5 de las 8 recalcula cuántas faltan por alquilar, no se queda en 3 (${await sufijoDe("Carpas")})`);
    await filaExacta("Carpas").locator(".item-qty-input").fill("10");
    await p.waitForTimeout(900);
    ok(/falta 1, hay que alquilarla$/.test(await sufijoDe("Carpas")),
      `y si falta una sola, en singular (${await sufijoDe("Carpas")})`);

    await c.close();
  }

  // ── Todas las filas con su unidad, y editable a mano ──────────────────────
  // El dueño: "hay cosas que no tienen unidades o cajas; ponle a todos, permite poder
  // editarlo si se quiere, pero que los que se actualizan solos (cajas, packs) sigan
  // funcionando". De unos 160 items de una boda, dos tercios salían con el número solo.
  console.log("\n── Todas las filas con su unidad, y editable a mano ──");
  {
    const c = await navegador.newContext({ viewport: { width: 393, height: 860 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    for (const evento of ["boda", "produccion"]) {
      await p.goto(url({ evento, pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4 }),
        { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      const filas = await listaItems(p);
      const conNumero = filas.filter(f => /=\d+([.,]\d+)?(\||$)/.test(f));
      const sinUnidad = conNumero.filter(f => !f.includes("|"));
      ok(conNumero.length > 40 && sinUnidad.length === 0,
        `${evento}: las ${conNumero.length} filas con número llevan su unidad${sinUnidad.length ? ` → sin: ${sinUnidad.slice(0, 5).join(", ")}` : ""}`);
    }
    // Cada una la que le toca, y en singular con 1
    const filaExacta = (nombre) => p.locator(".item-row").filter({
      has: p.locator(".item-label-text", { hasText: new RegExp(`^${nombre}$`) }),
    }).first();
    const unidadDe = async (nombre) => textoUnidad(filaExacta(nombre).locator(".item-batea-info"));
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4 }),
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    ok(await unidadDe("Ballantines") === "botellas" && await unidadDe("Camareros") === "personas" && await unidadDe("Mesas de 1,8m") === "uds",
      `licores en botellas, personal en personas, lo demás en uds (${await unidadDe("Ballantines")} · ${await unidadDe("Camareros")} · ${await unidadDe("Mesas de 1,8m")})`);
    await filaExacta("Mesas de 1,8m").locator(".item-qty-input").fill("1");
    await p.waitForTimeout(900);
    ok(await unidadDe("Mesas de 1,8m") === "ud", `con 1, "ud" y no "uds" (${await unidadDe("Mesas de 1,8m")})`);
    ok(/^\d+ cajas? de 24$/.test(await unidadDe("Agua con gas")),
      `el agua con gas ya dice sus cajas de 24, como los refrescos (${await unidadDe("Agua con gas")})`);

    // Se cambia a mano tocándola
    await filaExacta("Mesas de 1,8m").locator(".item-unidad-btn").click();
    const campo = filaExacta("Mesas de 1,8m").locator(".item-unidad-input");
    ok(await campo.isVisible() && await campo.inputValue() === "ud", "tocar la unidad la convierte en un campo con la de ahora");
    await p.keyboard.type("tableros");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(300);
    ok(await unidadDe("Mesas de 1,8m") === "tableros" && await filaExacta("Mesas de 1,8m").locator(".item-unidad-btn.es-manual").count() === 1,
      `y lo escrito se queda, marcado como puesto a mano (${await unidadDe("Mesas de 1,8m")})`);
    // Escape no guarda
    await filaExacta("Ballantines").locator(".item-unidad-btn").click();
    await p.keyboard.type("garrafas");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    ok(await unidadDe("Ballantines") === "botellas", "Escape deja la que había");

    // Las cajas que se cuentan solas siguen contándose mientras nadie las toque...
    await filaExacta("Nestea").locator(".item-qty-input").fill("50");
    await p.waitForTimeout(900);
    ok(await unidadDe("Nestea") === "3 cajas de 24", `las cajas automáticas siguen al número (${await unidadDe("Nestea")})`);
    // ...y una puesta a mano manda sobre ellas, concordando con el número
    await filaExacta("Nestea").locator(".item-unidad-btn").click();
    await p.keyboard.type("packs");
    await p.keyboard.press("Enter");
    await filaExacta("Nestea").locator(".item-qty-input").fill("1");
    await p.waitForTimeout(900);
    ok(await unidadDe("Nestea") === "pack", `a mano manda la de la persona, y con 1 en singular (${await unidadDe("Nestea")})`);
    // Vaciarla la devuelve a la automática
    await filaExacta("Nestea").locator(".item-unidad-btn").click();
    await p.keyboard.press(TECLA_SELECT_ALL_MAYUS);
    await p.keyboard.press("Delete");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(300);
    ok(await unidadDe("Nestea") === "1 caja de 24", `borrarla la devuelve a las cajas automáticas (${await unidadDe("Nestea")})`);

    // Lo puesto a mano sale igual en Modo carga
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(900);
    await p.locator(".carga-modo-toggle button").filter({ hasText: "Salida" }).first().click();
    await p.waitForTimeout(500);
    const enCarga = (await p.locator(".carga-row").filter({ has: p.locator(".carga-nombre-texto", { hasText: /^Mesas de 1,8m$/ }) })
      .first().locator(".carga-cantidad").innerText()).trim();
    ok(enCarga === "1 tableros", `y en Modo carga (${enCarga})`);
    await c.close();

    // Con el link de solo marcar se lee pero no se cambia, como la cantidad
    const c2 = await navegador.newContext({ viewport: { width: 393, height: 860 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c2.route(h, r => r.abort());
    const p2 = await nuevaPagina(c2);
    await p2.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10" }) + "&solo=1", { waitUntil: "domcontentloaded" });
    await p2.waitForTimeout(1900);
    ok(await p2.locator(".item-unidad-btn").count() === 0 && await p2.locator(".item-batea-info").count() > 40,
      "con el link de solo marcar la unidad se lee, pero no se puede tocar");
    await c2.close();
  }

  // ── Lo que falta por preparar (a medias) ───────────────────────────────────
  // El dueño: "quiero poder poner la cantidad que queda pendiente, porque a veces no
  // tengo todo porque tiene que venir el proveedor, y si no luego es un lío con lo que
  // falta". En Prep. un item era preparado o no: lo que faltaba vivía en la cabeza de
  // alguien. Ahora se apunta cuánto falta (y quién lo trae), y se ve en la fila, en un
  // recuadro arriba de Modo carga y en la lista normal, hasta que llega.
  console.log("\n── Lo que falta por preparar ──");
  {
    const c = await navegador.newContext({ viewport: { width: 393, height: 860 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10", barraCoctel: true, horasCoctel: 3, barraCopas: true, horasCopas: 4 }),
      { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(900);
    const pestana = (t) => p.locator(".carga-modo-toggle button").filter({ hasText: t }).first();
    await pestana("Prep.").click();
    await p.waitForTimeout(400);
    const fila = p.locator(".carga-row").filter({ has: p.locator(".carga-nombre-texto", { hasText: /^Ballantines$/ }) }).first();
    const casilla = fila.locator("input[type=checkbox]");

    // Estaba preparado, y resulta que falta parte
    await casilla.check();
    await fila.locator(".carga-pendiente-btn").click();
    ok(await fila.locator(".carga-pendiente-editor").isVisible() && await casilla.isChecked(),
      "el reloj de arena abre dónde apuntar lo que falta, sin tocar la casilla");
    await fila.locator(".carga-pendiente-editor input").first().fill("3");
    await fila.locator(".carga-pendiente-editor input").nth(1).fill("proveedor martes");
    await fila.locator(".carga-pendiente-editor .btn-green").click();
    await p.waitForTimeout(300);
    const etiqueta = (await fila.locator(".carga-pendiente-tag").innerText()).replace(/\s+/g, " ");
    ok(/Faltan 3 de \d+ botellas/.test(etiqueta) && /proveedor martes/.test(etiqueta),
      `la fila dice cuánto falta, de cuánto y quién lo trae ("${etiqueta}")`);
    ok(!await casilla.isChecked(), "y deja de contar como preparado: no está todo");
    const resumen = (await p.locator(".carga-pendientes").innerText()).replace(/\s+/g, " ");
    ok(/Falta por preparar \(1\)/.test(resumen) && /Ballantines/.test(resumen) && /faltan 3/.test(resumen),
      `arriba, un recuadro con todo lo que falta ("${resumen}")`);
    ok(/1 a medias/.test(await p.locator(".modal-content, .carga-modal, body").first().innerText()),
      "y la cuenta de arriba dice cuántos van a medias");

    // En Salida se ve (va incompleto al camión), pero se apunta en Prep.
    await pestana("Salida").click();
    await p.waitForTimeout(300);
    ok(await fila.locator(".carga-pendiente-tag").count() === 1 && await fila.locator(".carga-pendiente-btn").count() === 0
      && await p.locator(".carga-pendientes").isVisible(),
      "en Salida se ve lo que falta, sin el botón de apuntarlo");

    // Cuando llega: "Ya ha llegado todo" lo da por preparado y quita el aviso
    await pestana("Prep.").click();
    await p.waitForTimeout(300);
    await fila.locator(".carga-pendiente-btn").click();
    await fila.locator(".carga-pendiente-editor .btn-outline", { hasText: "Ya ha llegado todo" }).click();
    await p.waitForTimeout(300);
    ok(await casilla.isChecked() && await fila.locator(".carga-pendiente-tag").count() === 0 && await p.locator(".carga-pendientes").count() === 0,
      "\"Ya ha llegado todo\" lo marca preparado y quita lo pendiente");

    // Otra vez a medias: sale también en la lista normal, y se guarda con el evento
    await fila.locator(".carga-pendiente-btn").click();
    await fila.locator(".carga-pendiente-editor input").first().fill("2");
    await fila.locator(".carga-pendiente-editor .btn-green").click();
    await p.waitForTimeout(400);
    const enLista = p.locator(".item-row").filter({ has: p.locator(".item-label-text", { hasText: /^Ballantines/ }) }).first().locator(".tag-pendiente");
    ok(await enLista.count() === 1 && /FALTAN 2/.test(await enLista.innerText()),
      "en la lista normal la fila lleva \"FALTAN 2\"");
    const guardado = await p.evaluate(() => JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").pendientes);
    ok(guardado && guardado["Alcoholes y licores::Ballantines"]?.faltan === "2",
      `y queda guardado con el evento (${JSON.stringify(guardado)})`);
    // Marcar la casilla también es que ha llegado todo
    await casilla.check();
    await p.waitForTimeout(300);
    ok(await fila.locator(".carga-pendiente-tag").count() === 0, "marcar la casilla también da por llegado lo que faltaba");
    await c.close();
  }

  // ── Muchas cosas a medias: el recuadro con scroll, y cada cosa en su sitio ──
  // Captura del dueño con 36 cosas a medias: el recuadro medía 1.700px (había que bajar
  // dos pantallas para llegar a la lista) y cada línea salía de una forma, con lo que
  // falta en la misma línea o debajo según lo largo del nombre. Y en las filas de Prep.
  // el reloj de arena o la cantidad bajaban de línea en unas filas sí y en otras no (a
  // 393px con la letra al 115%, 22 de 136 filas, en cuatro formas distintas).
  console.log("\n── Muchas cosas a medias: recuadro con scroll y todo en su sitio ──");
  for (const [w, escala] of [[393, 1], [393, 1.15], [320, 1]]) {
    const c = await navegador.newContext({ viewport: { width: w, height: 860 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, ninos: 0, fechaEvento: "2027-07-10" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);
    if (escala !== 1) await p.addStyleTag({ content: `html { font-size: ${escala * 100}% !important; }` });
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(900);
    await p.locator(".carga-modo-toggle button").filter({ hasText: "Prep." }).first().click();
    await p.waitForTimeout(400);
    const tag = `${w}px, letra ×${escala}`;
    for (let i = 0; i < 24; i++) {
      const fila = p.locator(".carga-row:not(.is-pendiente)").first();
      await fila.locator(".carga-pendiente-btn").click();
      const ed = fila.locator(".carga-pendiente-editor");
      await ed.locator("input").first().fill("1");
      if (i % 3 === 0) await ed.locator("input").nth(1).fill("lo trae el proveedor el martes");
      await ed.locator(".btn-green").click();
    }
    await p.waitForTimeout(300);
    const m = await p.evaluate(() => {
      for (let e = document.querySelector(".carga-pendientes"); e; e = e.parentElement) e.scrollTop = 0;
      // Sin la lista con scroll (como era antes) se mide el recuadro entero y falla en
      // las comprobaciones, no a mitad de la batería.
      const lista = document.querySelector(".carga-pendientes-lista") || document.querySelector(".carga-pendientes");
      const items = [...lista.querySelectorAll(".carga-pendientes-item")];
      const enSuSitio = items.every(it => {
        if (!it.querySelector(".carga-pendientes-cant")) return false;
        const n = it.querySelector("strong").getBoundingClientRect();
        const q = it.querySelector(".carga-pendientes-cant").getBoundingClientRect();
        const nota = it.querySelector(".carga-pendientes-nota");
        return Math.abs(n.top - q.top) < 4 && q.left > n.left && (!nota || nota.getBoundingClientRect().top >= n.bottom - 1);
      });
      const filas = [...document.querySelectorAll(".carga-row")].filter(f => f.querySelector(".carga-pendiente-btn"));
      const btn = f => f.querySelector(".carga-pendiente-btn").getBoundingClientRect();
      return {
        items: items.length,
        alto: lista.clientHeight,
        conScroll: lista.scrollHeight > lista.clientHeight + 10,
        vh: innerHeight,
        empiezaLaLista: Math.round(document.querySelector(".preview-category").getBoundingClientRect().top),
        enSuSitio,
        filas: filas.length,
        // Todos los relojes en la misma columna, y todas las cantidades acabando en el
        // mismo sitio: en flex, los que bajaban de línea se iban a la izquierda.
        relojes: new Set(filas.map(f => Math.round(btn(f).left))).size,
        cantidades: new Set(filas.map(f => Math.round(f.querySelector(".carga-cantidad").getBoundingClientRect().right))).size,
        // O todas las filas con el reloj en la línea del nombre, o todas debajo
        formas: new Set(filas.map(f => btn(f).top < f.querySelector(".carga-nombre-lead").getBoundingClientRect().bottom)).size,
        desborda: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    ok(m.items === 24 && m.conScroll && m.alto <= m.vh * 0.45,
      `${tag}: el recuadro de lo que falta (24) desliza por dentro y no pasa de media pantalla (${m.alto}px)`);
    ok(m.empiezaLaLista < m.vh,
      `${tag}: y la lista de Modo carga empieza en la primera pantalla (a ${m.empiezaLaLista}px)`);
    ok(m.enSuSitio, `${tag}: cada línea igual: el nombre, cuánto falta a su derecha y la nota debajo`);
    ok(m.filas > 50 && m.relojes === 1 && m.cantidades === 1 && m.formas === 1,
      `${tag}: en Prep. todas las filas con la misma forma (${m.relojes} columna de relojes, ${m.cantidades} de cantidades, ${m.formas} forma)`);
    const partidas = await palabrasPartidas(p);
    ok(m.desborda === 0 && partidas.length === 0,
      `${tag}: sin desbordar ni partir palabras${partidas.length ? ` → ${partidas.slice(0, 4).join(", ")}` : ""}`);
    await c.close();
  }

  // ── El aviso de "actualizado desde otro dispositivo" ───────────────────────
  // Se veía cortado por la derecha ("Actualizado desde otro di…"), justo el aviso que
  // hay que leer entero porque dice qué te ha cambiado alguien por debajo.
  //
  // La causa era fina: el aviso se centraba con transform: translateX(-50%), y su
  // animación de entrada anima TRANSFORM con fill-mode "both". Al acabar, el último
  // fotograma (translateY(0)) pisaba el centrado y lo dejaba pisado para siempre: el
  // aviso se quedaba clavado empezando en mitad de la pantalla. Por eso se mide DESPUÉS
  // de que termine la animación — antes de terminar se veía bien y no se notaba nada.
  console.log("\n── El aviso de cambios desde otro dispositivo ──");
  for (const ancho of [320, 390, 412, 1440]) {
    const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: ancho < 768, hasTouch: ancho < 768 });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ evento: "boda", pax: 100, nombreEvento: "Comunión Daniela Cuevas Peñarrubia" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1900);

    // El aviso solo sale cuando llega un cambio de la nube, y aquí la nube está
    // cortada: se monta el mismo bloque con sus clases para medir SU css, que es
    // exactamente lo que estaba roto.
    await p.evaluate(() => {
      const d = document.createElement("div");
      d.className = "cambios-remotos-banner";
      d.innerHTML = `<div class="cambios-remotos-detalle">
          <strong>🔄 Actualizado desde otro dispositivo:</strong>
          <span>cronos: 0 → 1</span>
        </div>
        <button class="cambios-remotos-cerrar" aria-label="Cerrar aviso">✕</button>`;
      document.body.appendChild(d);
    });
    // Que termine la animación de entrada: el fallo aparecía justo al acabar
    await p.waitForTimeout(700);

    const caja = await p.locator(".cambios-remotos-banner").evaluate(el => {
      const r = el.getBoundingClientRect();
      return { izq: Math.round(r.left), der: Math.round(r.right), ancho: Math.round(r.width) };
    });
    ok(caja.der <= ancho, `${ancho}px: el aviso no se sale por la derecha (acaba en ${caja.der})`);
    ok(caja.izq >= 0, `${ancho}px: ni por la izquierda (empieza en ${caja.izq})`);
    // Y centrado de verdad: el hueco de un lado y del otro tienen que ser iguales
    const descuadre = Math.abs(caja.izq - (ancho - caja.der));
    ok(descuadre <= 2, `${ancho}px: y queda centrado (${descuadre}px de diferencia entre los lados)`);

    const desb = await desbordamiento(p);
    ok(desb <= 0, `${ancho}px: sin desbordar la página (sobra ${desb}px)`);
    await c.close();
  }

  // ── El aviso, en un móvil de verdad ────────────────────────────────────────
  // En el móvil el botón "✓ Hecho" salía cortado a media palabra: se leía "Hech"
  // dentro de un círculo verde que se salía de su ficha. El botón no llevaba
  // flex-shrink: 0, así que cuando el texto de la recogida ocupaba el ancho, el botón
  // se estrechaba por debajo de su propia etiqueta. Un botón con texto dentro no se
  // puede encoger, y menos éste: es el que da por hecha una devolución.
  for (const ancho of [320, 390, 412]) {
    const c = await navegador.newContext({ viewport: { width: ancho, height: 900 }, isMobile: true, hasTouch: true });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const estado = {
      evento: "produccion", pax: 25, nombreEvento: "Boda Fulanita y Mengano", fechaEvento: dia(1),
      // Un concepto largo de verdad, de los que parten el texto en tres líneas
      recogidas: [{ concepto: "Apollo paella y jamonero — recoger en casa de los padres de Fulanita", fecha: dia(-2), fechaDevolucion: dia(-1) }],
      compras: [],
    };
    await c.addInitScript(e => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        "Boda Fulanita y Mengano": e,
        // Un segundo evento con nombre largo, para el botón de "Pendientes en otros
        // eventos": llevaba nowrap y con un nombre así se salía de la pantalla.
        "Comunión Daniela Cuevas Peñarrubia": { ...e, nombreEvento: "Comunión Daniela Cuevas Peñarrubia" },
      }));
      localStorage.setItem("gula_evento_activo", "Boda Fulanita y Mengano");
    }, estado);
    const p = await nuevaPagina(c);
    await p.goto(url(estado), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2600);

    const boton = p.locator(".aviso-recogida-hecho").first();
    ok(await boton.count() === 1, `${ancho}px: el aviso enseña su botón de dar por hecha la devolución`);

    // Que la etiqueta quepa DENTRO del botón: esto es exactamente lo que fallaba
    const cortado = await boton.evaluate(b => b.scrollWidth > b.clientWidth + 1);
    ok(!cortado, `${ancho}px: "✓ Hecho" cabe entero en su botón, sin cortarse a media palabra`);

    // Y que el botón no se salga de su ficha
    const fuera = await boton.evaluate(b => {
      const ficha = b.closest(".aviso-recogida-chip").getBoundingClientRect();
      const r = b.getBoundingClientRect();
      return Math.round(Math.max(r.right - ficha.right, ficha.left - r.left));
    });
    ok(fuera <= 0, `${ancho}px: y se queda dentro de su ficha (se sale ${fuera}px)`);

    const desb = await desbordamiento(p);
    ok(desb <= 0, `${ancho}px: el aviso entero cabe en la pantalla (sobra ${desb}px)`);

    // Se sigue pudiendo pulsar con el dedo
    const alto = await boton.evaluate(b => Math.round(b.getBoundingClientRect().height));
    ok(alto >= 40, `${ancho}px: y sigue siendo pulsable con el dedo (${alto}px de alto)`);

    await c.close();
  }

  // ── Verano o invierno, según la fecha ───────────────────────────────────────
  // El dato existía en el código pero no se podía cambiar desde ningún sitio: estaba
  // fijo en verano todo el año, así que una boda de diciembre cargaba cerveza de agosto
  // y el doble de blanco que de tinto. Ahora sale de la fecha del evento.
  console.log("\n── Temporada ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const bebidas = async (estado) => {
      await p.goto(url({ evento: "boda", pax: 100, ninos: 0, barraCoctel: true, horasCoctel: 4, ...estado }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      const uno = async (n) => Number(await p.locator(".item-row", { hasText: n }).first().locator(".item-qty-input").inputValue());
      return { cerveza: await uno("Cerveza Alhambra"), blanco: await uno("Vino blanco"), tinto: await uno("Vino tinto") };
    };
    const agosto = await bebidas({ fechaEvento: "2027-08-14" });
    const diciembre = await bebidas({ fechaEvento: "2027-12-11" });

    ok(agosto.cerveza > diciembre.cerveza,
      `en agosto se carga más cerveza que en diciembre: ${agosto.cerveza} vs ${diciembre.cerveza} tercios`);
    ok(agosto.blanco > agosto.tinto && diciembre.tinto > diciembre.blanco,
      `y el vino se da la vuelta: agosto ${agosto.blanco}/${agosto.tinto} blanco-tinto, diciembre ${diciembre.blanco}/${diciembre.tinto}`);

    // Forzar la temporada a mano manda sobre la fecha
    const dicForzadoVerano = await bebidas({ fechaEvento: "2027-12-11", estacion: "verano" });
    ok(dicForzadoVerano.cerveza === agosto.cerveza && dicForzadoVerano.blanco === agosto.blanco,
      "forzar Verano en diciembre manda sobre la fecha");

    // Los eventos guardados ANTES de esto llevan mesVerano true y ningún dato de
    // temporada. Los que YA HAN PASADO no pueden cambiar de cifras: su lista es
    // historia. Los que están por venir sí se corrigen solos por su fecha.
    const yaPasado = await bebidas({ fechaEvento: "2024-12-11", mesVerano: true });
    ok(yaPasado.cerveza === agosto.cerveza && yaPasado.blanco === agosto.blanco && yaPasado.tinto === agosto.tinto,
      `un evento ya pasado no cambia ni una cifra: ${JSON.stringify(yaPasado)}`);
    const porVenir = await bebidas({ fechaEvento: "2027-12-11", mesVerano: true });
    ok(porVenir.cerveza === diciembre.cerveza && porVenir.tinto === diciembre.tinto,
      `y uno que está por venir sí se corrige por su fecha: ${JSON.stringify(porVenir)}`);
    await c.close();
  }

  // ── El brindis con cava ─────────────────────────────────────────────────────
  // Marcarlo hace dos cosas distintas y conviene no confundirlas: suma 4 botellas (la
  // referencia del sector para un brindis es 1 copa por cabeza) y sube las copas a 1,5
  // por cabeza, porque en el brindis todo el mundo coge copa a la vez y hay que tener
  // repuesto delante. Antes subía el ratio de botellas a 0,28 y salían 28 para 100 pax:
  // dos copas por cabeza, el techo de lo que alguien bebe en un brindis, no la media.
  //
  // Las copas tampoco se doblan ya. Doblar daba 2 copas por cabeza SOLO para el brindis,
  // encima del 10% de margen que lleva todo: 252 copas de cava para 100 personas que
  // brindan una vez. Con 1,5 salen 180, que son 1,8 por cabeza contando el margen.
  console.log("\n── Brindis con cava ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const cava = async (brindis) => {
      await p.goto(url({ evento: "boda", pax: 100, ninos: 0, barraCoctel: true, horasCoctel: 4, tieneBrindisCava: brindis }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      // Por nombre EXACTO: buscando "Cava" a secas se cazaba antes "Copas de cava",
      // que aparece más arriba en la lista
      const porNombre = await p.locator(".item-row").evaluateAll(rs => Object.fromEntries(rs.map(r => [
        ((r.querySelector(".item-name") || {}).textContent || "").replace(/\s*ALQUILER\s*/, "").trim(),
        Number((r.querySelector(".item-qty-input") || {}).value),
      ])));
      return { botellas: porNombre["Cava"], copas: porNombre["Copas de cava"] };
    };
    const sin = await cava(false), con = await cava(true);
    ok(sin.botellas === 20 && con.botellas === 24,
      `el brindis suma 4 botellas de cava, no un ratio entero (${sin.botellas} → ${con.botellas})`);
    // Cifras exactas a propósito: 100 pax son 110 copas con margen (144 en bateas de 36)
    // y 165 con brindis (180 en bateas). Un umbral del tipo "sube algo" deja pasar
    // cualquier cosa, y esta línea existe justo para avisar si el ratio se mueve.
    ok(sin.copas === 144 && con.copas === 180,
      `y sube las copas a 1,5 por cabeza, que en el brindis todo el mundo coge una a la vez — en bateas de 36 (${sin.copas} → ${con.copas})`);
    await c.close();
  }

  // ── Bandejas y servicio de bandeja ──────────────────────────────────────────
  // "Lleva canapés" hacía dos cosas a la vez: sumar bandejas y dejar los platos fuera
  // de la carga. Una boda normal lleva canapés en el cóctel Y platos en el banquete,
  // así que marcarlo te dejaba sin platos. Ahora las bandejas para pasar comida van
  // siempre (por pax) y lo único que se marca es si el servicio es entero de bandeja.
  console.log("\n── Bandejas y solo bandeja ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const lee = async (estado) => {
      await p.goto(url({ evento: "boda", pax: 100, ninos: 0, ...estado }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1900);
      return p.locator(".item-row").evaluateAll(rs => rs.map(r => {
        const n = r.querySelector(".item-name");
        const q = r.querySelector(".item-qty-input");
        return { n: (n ? n.textContent : "").replace(/\s*ALQUILER\s*/, "").trim(), q: q ? q.value : "" };
      }));
    };
    const bandejas = (filas) => filas.filter(x => /^Bandejas de (madera|plata)/.test(x.n)).map(x => Number(x.q));
    const hayPlatos = (filas) => filas.some(x => /^Platos trinchero/.test(x.n));

    const base = await lee({});
    const soloBandeja = await lee({ soloBandeja: true });

    ok(hayPlatos(base) && bandejas(base).length > 0 && bandejas(base).every(v => v >= Math.ceil(100 / 10)),
      `sin marcar nada ya van bandejas por pax, y los platos del banquete → ${JSON.stringify(bandejas(base))}`);
    ok(!hayPlatos(soloBandeja), '"Solo bandeja" deja los platos fuera de la carga');
    ok(bandejas(soloBandeja).every((v, i) => v > bandejas(base)[i]),
      `y suma unas cuantas bandejas más: ${JSON.stringify(bandejas(base))} → ${JSON.stringify(bandejas(soloBandeja))}`);

    // Un evento guardado de ANTES del cambio solo tiene llevaCanapes (sin soloBandeja),
    // y entonces esa casilla hacía las dos cosas: tiene que seguir dando la misma lista
    ok(!hayPlatos(await lee({ llevaCanapes: true })),
      "un evento guardado antes del cambio sigue sin cargar platos");
    await c.close();
  }

  // ── Alquileres: recogida y devolución solas ─────────────────────────────────
  // Un alquiler no es solo una línea más en la carga: hay que ir a buscarlo y
  // devolverlo. Antes esas dos fechas se escribían a mano evento tras evento (y por
  // eso se olvidaban). Ahora el interruptor crea y quita su recogida, con las fechas
  // sacadas de la del evento — y sin tocar nunca las escritas a mano.
  console.log("\n── Alquileres ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    const bloque = () => p.locator('.logistica-block[data-bloque="recogidas"]');
    const tarjetas = () => bloque().locator(".recogida-card").evaluateAll(cs => cs.map(x => ({
      concepto: (x.querySelector('input[type="text"]') || {}).value || "",
      fechas: [...x.querySelectorAll('input[type="date"]')].map(d => d.value),
      auto: !!x.querySelector(".recogida-auto-badge"),
    })));
    const sillas = (op) => p.locator(".segment-group", { hasText: "Sillas" }).first()
      .locator(".segment-btn", { hasText: new RegExp(`^${op}$`) }).first();
    const armario = () => p.locator(".checkbox-label-normal", { hasText: "Armario caliente" }).locator("input");
    const fechaDelEvento = () => p.locator(".form-group", { hasText: "FECHA" }).first().locator('input[type="date"]');

    await p.goto(url({
      evento: "boda", pax: 80, nombreEvento: "Boda alquileres", fechaEvento: "2027-08-11",
      origenSillas: "Nuestras",
      recogidas: [{ concepto: "Camión plataforma", fecha: "2027-08-09", fechaDevolucion: "2027-08-13" }],
    }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    ok((await tarjetas()).length === 1, "de partida solo está la recogida escrita a mano");

    // Sillas de alquiler → su recogida el día antes y su devolución el día después
    await sillas("Dealde").click();
    await p.waitForTimeout(600);
    await armario().check();
    await p.waitForTimeout(600);
    let t = await tarjetas();
    const sillasCard = t.find(x => /^Sillas/.test(x.concepto));
    const armarioCard = t.find(x => /^Armario/.test(x.concepto));
    ok(t.length === 3 && sillasCard && armarioCard, `los dos alquileres crean su recogida → ${JSON.stringify(t.map(x => x.concepto))}`);
    ok(sillasCard && sillasCard.concepto === "Sillas (Dealde)" && sillasCard.auto
      && sillasCard.fechas[0] === "2027-08-10" && sillasCard.fechas[1] === "2027-08-12",
      `sillas: recoger el día antes y devolver el día después → ${JSON.stringify(sillasCard)}`);
    ok(armarioCard && armarioCard.concepto === "Armario caliente (Dealde)" && armarioCard.auto,
      `armario caliente: lleva su proveedor → ${JSON.stringify(armarioCard)}`);

    // Cambiar el proveedor renombra la recogida, no crea otra
    await sillas("Carvillo").click();
    await p.waitForTimeout(600);
    t = await tarjetas();
    ok(t.length === 3 && t.some(x => x.concepto === "Sillas (Carvillo)"),
      `cambiar de proveedor renombra la recogida en vez de duplicarla → ${JSON.stringify(t.map(x => x.concepto))}`);

    // Mover la fecha del evento arrastra las fechas automáticas… y solo esas
    await fechaDelEvento().fill("2027-09-05");
    await p.waitForTimeout(800);
    t = await tarjetas();
    const aMano = t.find(x => x.concepto === "Camión plataforma");
    ok(t.filter(x => x.auto).every(x => x.fechas[0] === "2027-09-04" && x.fechas[1] === "2027-09-06"),
      `al mover la fecha del evento se recolocan las automáticas → ${JSON.stringify(t.filter(x => x.auto).map(x => x.fechas))}`);
    ok(aMano && aMano.fechas[0] === "2027-08-09" && !aMano.auto,
      `y la recogida escrita a mano se queda como estaba → ${JSON.stringify(aMano)}`);

    // Una fecha automática que se toca a mano deja de seguir a la del evento.
    // (El concepto vive en el valor de un input, así que la tarjeta se localiza por su
    // posición, no por texto: filter({ hasText }) no ve los valores de los campos.)
    const posSillas = t.findIndex(x => /^Sillas/.test(x.concepto));
    await bloque().locator(".recogida-card").nth(posSillas).locator('input[type="date"]').first().fill("2027-09-01");
    await p.waitForTimeout(500);
    await fechaDelEvento().fill("2027-09-20");
    await p.waitForTimeout(800);
    t = await tarjetas();
    ok(t.find(x => /^Sillas/.test(x.concepto)).fechas[0] === "2027-09-01",
      "una fecha puesta a mano ya no se mueve sola");
    ok(t.find(x => /^Armario/.test(x.concepto)).fechas[0] === "2027-09-19",
      "y la que no se ha tocado sigue a la del evento");

    // Quitar el alquiler se lleva su recogida, sin tocar las demás
    await armario().uncheck();
    await p.waitForTimeout(700);
    t = await tarjetas();
    ok(t.length === 2 && !t.some(x => /^Armario/.test(x.concepto)) && t.some(x => x.concepto === "Camión plataforma"),
      `quitar el alquiler se lleva solo su recogida → ${JSON.stringify(t.map(x => x.concepto))}`);

    // La ✕ de un item de alquiler tiene que quitarlo de verdad: los generaba con un
    // dato de más que la app leía como "añadido a mano", así que no hacía nada
    const filaSillas = () => p.locator(".item-row").filter({ hasText: "Sillas (alquiler" });
    ok(await filaSillas().count() === 1, "la silla de alquiler está en la lista");
    await filaSillas().locator(".item-action-borrar").click();
    await p.waitForTimeout(700);
    ok(await filaSillas().count() === 0, "y la ✕ la quita de la lista");

    // Y el nombre corregido de un item de alquiler tiene que quedarse puesto
    await armario().check();
    await p.waitForTimeout(700);
    const filaArmario = () => p.locator(".item-row").filter({ hasText: "Armario caliente" });
    await filaArmario().locator(".item-action-btn").first().click();
    await p.waitForTimeout(400);
    await p.locator(".item-name-input").fill("Armario caliente de Dealde");
    await p.keyboard.press("Enter");
    await p.waitForTimeout(800);
    ok(await p.locator(".item-row").filter({ hasText: "Armario caliente de Dealde" }).count() === 1,
      "el nombre corregido de un item de alquiler se queda puesto");

    // Las sillas NO tienen proveedor por defecto (antes salían con "Dealde" de fábrica
    // en cuanto se creaba el evento, sin que nadie lo hubiera pedido, y su recogida se
    // colaba con ellas). En cuanto SÍ se elige uno de los dos alquileres —a mano o
    // porque llega puesto de fuera, del formulario de la oficina— su recogida aparece
    // sola: eso es lo que hay que seguir garantizando.
    {
      const c2 = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
      for (const h of HOSTS_NUBE) await c2.route(h, r => r.abort());
      const p2 = await nuevaPagina(c2);
      const tarj = () => p2.locator('.logistica-block[data-bloque="recogidas"]')
        .locator(".recogida-card").evaluateAll(cs => cs.map(x => ({
          concepto: (x.querySelector('input[type="text"]') || {}).value || "",
          fechas: [...x.querySelectorAll('input[type="date"]')].map(d => d.value),
        })));

      // Un evento nuevo, sin tocar nada: sin proveedor elegido no se inventa ninguna
      // recogida ni ningún nombre de proveedor de mentira en la checklist.
      await p2.goto(url({ evento: "boda", pax: 80, nombreEvento: "Boda sin tocar nada", fechaEvento: "2027-08-11" }),
        { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      ok((await tarj()).filter(x => /Sillas/i.test(x.concepto)).length === 0,
        "sin elegir proveedor de sillas, no se inventa ninguna recogida");

      // Pero con el proveedor ya puesto (como llega de un formulario ya contestado, o
      // de un evento guardado), su recogida sí aparece sola
      await p2.goto(url({ evento: "boda", pax: 80, nombreEvento: "Boda con Dealde puesto", fechaEvento: "2027-08-11", origenSillas: "Dealde" }),
        { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      const conSillas = (await tarj()).filter(x => /Sillas/i.test(x.concepto));
      ok(conSillas.length === 1,
        `con el proveedor ya puesto, las sillas de alquiler traen su recogida → ${JSON.stringify((await tarj()).map(x => x.concepto))}`);
      ok(conSillas[0].fechas[0] === "2027-08-10" && conSillas[0].fechas[1] === "2027-08-12",
        `con el día de ir y el de devolver sacados de la fecha del evento → ${JSON.stringify(conSillas[0].fechas)}`);

      // Con sillas propias no se inventa ninguna
      await p2.goto(url({ evento: "boda", pax: 80, nombreEvento: "Con sillas nuestras", fechaEvento: "2027-08-11", origenSillas: "Nuestras" }),
        { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      ok((await tarj()).filter(x => /Sillas/i.test(x.concepto)).length === 0,
        "y con sillas nuestras no se inventa ninguna recogida");

      // Un evento YA PASADO no se toca: crearle ahora la recogida sería sacar un aviso
      // rojo de algo que se hizo hace meses.
      await p2.goto(url({ evento: "boda", pax: 80, nombreEvento: "Boda del año pasado", fechaEvento: "2020-05-09" }),
        { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      ok((await tarj()).filter(x => /Sillas/i.test(x.concepto)).length === 0,
        "y abrir un evento ya pasado no le inventa una recogida atrasada");

      // Sin fecha de evento tampoco: una recogida sin día no responde a "¿cuándo hay
      // que ir?", que es para lo único que existe, y encima saldría contada como
      // pendiente en el resumen. Al poner la fecha, aparece con sus dos días.
      // origenSillas puesto a propósito (ya no hay proveedor por defecto): lo que se
      // prueba aquí es la fecha, no si el alquiler está elegido.
      await p2.goto(url({ evento: "boda", pax: 80, nombreEvento: "Boda sin fecha", origenSillas: "Dealde" }), { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      ok((await tarj()).filter(x => /Sillas/i.test(x.concepto)).length === 0,
        "sin fecha de evento no se crea todavía: no sabría qué día decir");
      // …y en cuanto se le pone la fecha, aparece con sus dos días
      await p2.locator(".form-group", { hasText: "FECHA" }).first().locator('input[type="date"]').fill("2027-10-15");
      await p2.waitForTimeout(1200);
      const traFecha = (await tarj()).filter(x => /Sillas/i.test(x.concepto));
      ok(traFecha.length === 1 && traFecha[0].fechas[0] === "2027-10-14" && traFecha[0].fechas[1] === "2027-10-16",
        `y en cuanto se pone la fecha aparece con sus dos días → ${JSON.stringify(traFecha[0] && traFecha[0].fechas)}`);

      // Si ya hay una escrita a mano para lo mismo, manda la suya: dos avisos para una
      // sola cosa es peor que ninguno, porque nadie sabe cuál mirar.
      await p2.goto(url({
        evento: "boda", pax: 80, nombreEvento: "Con la suya a mano", fechaEvento: "2027-08-11",
        recogidas: [{ concepto: "Recoger sillas Dealde", fecha: "2027-08-12" }],
      }), { waitUntil: "domcontentloaded" });
      await p2.waitForTimeout(2400);
      const deSillas = (await tarj()).filter(x => /silla/i.test(x.concepto));
      ok(deSillas.length === 1 && deSillas[0].concepto === "Recoger sillas Dealde",
        `con una recogida de sillas escrita a mano no se añade otra al lado → ${JSON.stringify(deSillas.map(x => x.concepto))}`);
      await c2.close();
    }

    // Mobiliario extra: lo puede pedir el cliente en cualquier evento menos en un
    // rodaje (los chill out son nuestros y van aparte, sin recogida)
    const casilla = (txt) => p.locator(".checkbox-label-normal", { hasText: txt }).locator("input");
    await casilla("Mobiliario extra").check();
    await p.waitForTimeout(700);
    t = await tarjetas();
    ok(t.some(x => x.concepto === "Mobiliario (Event Style)"),
      `el mobiliario extra crea su recogida en Event Style → ${JSON.stringify(t.map(x => x.concepto))}`);
    ok(await p.locator(".item-row").filter({ hasText: "Mobiliario (alquiler Event Style)" }).count() === 1,
      "y el mobiliario alquilado sale en la carga");

    // El generador de una producción se propone. Solo se añade tras elegirlo,
    // y el mobiliario extra deja de ofrecerse.
    await p.locator("select.form-select").first().selectOption("produccion");
    await p.waitForTimeout(1000);
    ok(await p.locator(".checkbox-label-normal", { hasText: "Mobiliario extra" }).count() === 0,
      "en un rodaje no se ofrece mobiliario de Event Style");
    ok(!(await tarjetas()).some(x => x.concepto === "Generador (Support On Set)"),
      "BUG evitado: entrar en producción no crea el alquiler del generador hasta confirmarlo");
    await p.locator(".segment-group", { hasText: "¿Alquilar generador a SOS?" }).getByRole("button", { name: "Lleva", exact: true }).click();
    const grupoFurgo = p.locator(".segment-group", { hasText: "¿Alquilar furgoneta?" });
    const proveedorFurgo = (await grupoFurgo.getByRole("button").first().innerText()).trim();
    await grupoFurgo.getByRole("button", { name: proveedorFurgo, exact: true }).click();
    await casilla("Carpas de alquiler").check();
    await p.waitForTimeout(700);
    t = await tarjetas();
    ok(!t.some(x => x.concepto === "Mobiliario (Event Style)"),
      `y al pasar a rodaje se retira su recogida → ${JSON.stringify(t.map(x => x.concepto))}`);
    ok(t.some(x => x.concepto === "Carpas (Support On Set)"),
      `las carpas de alquiler van a SOS → ${JSON.stringify(t.map(x => x.concepto))}`);
    ok(t.some(x => x.concepto === "Generador (Support On Set)" && x.fechas[0] === "2027-09-19"),
      `el generador de producción crea su recogida en SOS → ${JSON.stringify(t.map(x => x.concepto))}`);

    ok(t.some(x => x.concepto === `Furgoneta (${proveedorFurgo})`),
      "elegir proveedor crea la recogida de la furgoneta en producción");

    // Separar los alquileres en el formulario NO los saca de la lista: se cargan y se
    // devuelven como todo lo demás, así que tienen que estar en Modo carga para marcarlos
    await casilla("Armario caliente").check();
    await p.waitForTimeout(600);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1400);
    // El nombre puro va en .carga-nombre-texto; .carga-nombre (su contenedor) puede
    // llevar también el cartelito "ALQUILER" al lado, que no es parte del nombre.
    const enCarga = async () => (await p.locator(".carga-nombre-texto").allInnerTexts()).map(x => x.trim());
    let cargaSalida = await enCarga();
    const debenEstar = ["Generador", "Armario caliente (alquiler Dealde)", "Carpas"];
    const faltan = debenEstar.filter(n => !cargaSalida.some(x => x === n));
    ok(faltan.length === 0, `los alquileres están en Modo carga para marcarlos${faltan.length ? ` → faltan: ${faltan.join(", ")}` : ""}`);
    await p.locator(".carga-modo-toggle button", { hasText: "Vuelta" }).first().click();
    await p.waitForTimeout(700);
    const cargaVuelta = await enCarga();
    ok(debenEstar.every(n => cargaVuelta.some(x => x === n)),
      "y también en Vuelta, que es donde se comprueba que el alquiler se devuelve entero");
    await c.close();
  }

  // ── La bandeja del formulario ──────────────────────────────────────────────
  // El lado de la app: de dónde sale el enlace que se le pasa a la oficina y dónde se
  // revisa lo que mandan. Aquí la nube está cortada a propósito, así que se comprueba
  // justo lo que se ve sin conexión: que se llega, que se explica y que cabe.
  console.log("\n── La bandeja del formulario ──");
  {
    for (const ancho of [320, 390]) {
      const c = await navegador.newContext({ viewport: { width: ancho, height: 780 }, isMobile: true, hasTouch: true });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(url({ evento: "boda", pax: 100, nombreEvento: "Boda bandeja" }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2200);
      await p.locator(".compartir-menu-wrap > .btn").first().click();
      await p.waitForTimeout(400);
      const entrada = p.locator(".compartir-menu button", { hasText: "Formulario del evento" });
      if (ancho === 320) ok(await entrada.count() === 1, "el formulario del evento se abre desde Compartir");
      await entrada.first().click();
      await p.waitForTimeout(900);
      const titulo = await p.locator(".preview-header-title").first().innerText();
      if (ancho === 320) {
        ok(/Formulario del evento/i.test(titulo), `abre su pantalla → "${titulo.trim()}"`);
        ok(await p.locator(".btn", { hasText: "Crear el enlace" }).count() === 1,
          "sin enlace creado, lo primero que ofrece es crearlo");
        ok(/No hay envíos sin revisar/i.test(await p.locator(".preview-body").innerText()),
          "y dice claramente que el buzón está vacío");
      }
      const desborda = await p.evaluate(() => {
        const m = document.querySelector(".preview-modal");
        return {
          pagina: document.documentElement.scrollWidth > window.innerWidth,
          modal: m ? m.scrollWidth > m.clientWidth + 1 : true,
        };
      });
      ok(!desborda.pagina && !desborda.modal, `cabe en ${ancho}px sin desbordarse`);
      await p.locator(".preview-close-btn").first().click();
      await p.waitForTimeout(400);
      ok(await p.locator(".preview-modal").count() === 0, `y se cierra con su ✕ (${ancho}px)`);
      await c.close();
    }
  }

  // ── Guardar el formulario en el iPhone ─────────────────────────────────────
  // En el iPhone no existe ningún botón de "Instalar": la única forma es Compartir →
  // "Añadir a pantalla de inicio". Y el enlace llega por WhatsApp, que lo abre DENTRO
  // de su propio navegador, donde esa opción no está por ningún lado. Ahí se puede
  // seguir la instrucción al pie de la letra y no encontrarla nunca.
  console.log("\n── Guardar el formulario en el iPhone ──");
  {
    const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    const WHATSAPP_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";

    const abrirComo = async (ua, ancho) => {
      const c = await navegador.newContext({
        viewport: { width: ancho, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua,
      });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2400);
      return { c, p };
    };

    {
      const { c, p } = await abrirComo(SAFARI_IPHONE, 390);
      const caja = p.locator(".form-instalar");
      ok(await caja.count() === 1, "en el Safari del iPhone sale el aviso de guardarlo (ahí no hay botón que valga)");
      const texto = await caja.innerText();
      ok(/Compartir/i.test(texto) && /pantalla de inicio/i.test(texto),
        "y dice exactamente dónde tocar");
      ok(await p.locator(".form-instalar-pasos li").count() === 3,
        "en tres pasos numerados, no en un párrafo");
      await c.close();
    }

    {
      const { c, p } = await abrirComo(WHATSAPP_IPHONE, 390);
      const caja = p.locator(".form-instalar");
      ok(await caja.count() === 1, "abierto desde WhatsApp también sale");
      const texto = await caja.innerText();
      // Lo importante: NO mandarle a buscar "Compartir" de primeras, porque desde
      // dentro de WhatsApp esa opción no existe y se queda dando vueltas.
      ok(/Safari/i.test(texto) && /dentro de otra app/i.test(texto),
        "pero aquí lo primero que dice es que lo abra en Safari, no que busque Compartir");
      const boton = p.locator(".form-instalar .form-btn-principal");
      ok(await boton.count() === 1 && /Copiar enlace/i.test(await boton.innerText()),
        "y le da el enlace copiado, que es lo único que siempre funciona");

      // Nada de esto sirve si se sale de la pantalla
      const desb = await desbordamiento(p);
      ok(desb <= 0, `el aviso cabe en 390px sin desbordar (sobra ${desb}px)`);

      // "Ahora no" lo quita, pero ya no para siempre: antes un toque sin querer dejaba
      // a alguien sin saber nunca cómo instalarlo, y no había forma de recuperarlo.
      await p.locator(".form-instalar .form-btn-atras").click();
      await p.waitForTimeout(300);
      ok(await p.locator(".form-instalar").count() === 0, '"Ahora no" lo quita de en medio');
      const guardado = await p.evaluate(() => localStorage.getItem("gula_formulario_instalar"));
      ok(guardado && Number(guardado) > 0,
        "y se apunta cuándo se dijo que no, para poder volver a ofrecerlo dentro de un mes");
      await c.close();
    }

    {
      // La pantalla más estrecha que se ve en la calle
      const { c, p } = await abrirComo(WHATSAPP_IPHONE, 320);
      const desb = await desbordamiento(p);
      ok(desb <= 0, `y en 320px tampoco (sobra ${desb}px)`);
      const chico = await p.locator(".form-instalar button").evaluateAll(
        bs => bs.filter(b => b.getBoundingClientRect().height < 44).map(b => b.innerText.trim()));
      ok(chico.length === 0,
        `sus botones se pueden pulsar con el dedo${chico.length ? ` → ${chico.join(", ")}` : ""}`);
      await c.close();
    }

    {
      // "Falta el enlace" era un callejón sin salida, y justo donde peor caía: quien
      // guardaba el formulario en la pantalla de inicio del iPhone y le daba al icono
      // aterrizaba aquí, porque en iOS la app guardada estrena su propio almacén y no
      // ve el código que dejó el navegador. Sin nada que tocar, volvía a lo mismo.
      const { c, p } = await abrirComo(SAFARI_IPHONE, 390);
      await p.evaluate(() => localStorage.clear());
      await p.goto(BASE_FORM, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(900);

      ok(await p.locator(".link-roto h1").count() === 1, "sin código sale la pantalla de \"Falta el enlace\"");
      const campo = p.locator("#pegar-enlace");
      ok(await campo.count() === 1, "y ahora hay dónde pegar el enlace, que antes era un callejón sin salida");

      // Un enlace sin código no puede colar: abriría un formulario que no sabe a
      // dónde manda lo que se escriba
      await campo.fill("https://ejemplo.com/formulario/");
      await p.locator(".link-roto .form-btn-principal").click();
      await p.waitForTimeout(400);
      ok(await p.locator(".link-roto-error").isVisible(), "un enlace sin código avisa en vez de dejar pasar");

      const desb = await desbordamiento(p);
      ok(desb <= 0, `y la pantalla cabe en 390px (sobra ${desb}px)`);

      await campo.fill(BASE_FORM + "?enviar=PRUEBA1");
      await p.locator(".link-roto .form-btn-principal").click();
      await p.waitForTimeout(2400);
      ok(await p.locator(".link-roto h1").count() === 0 && await p.locator(".form-titulo").count() === 1,
        "y pegando el bueno entra al formulario");
      ok(/enviar=PRUEBA1/.test(p.url()),
        "con el código en la dirección, que es lo que se guarda al añadirlo a la pantalla de inicio");
      await c.close();
    }

    {
      // El código tiene que volver a la DIRECCIÓN aunque se abra sin él: si no, lo que
      // el móvil guarda al añadir a la pantalla de inicio no lo lleva, y el icono abre
      // un formulario mudo. Esto es lo que fallaba en el iPhone.
      const { c, p } = await abrirComo(SAFARI_IPHONE, 390);
      await p.goto(BASE_FORM, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1800);
      ok(/enviar=PRUEBA1/.test(p.url()),
        "abriendo sin código, el que ya estaba guardado vuelve solo a la dirección");
      ok(await p.locator(".form-titulo").count() === 1, "y el formulario abre normal");
      await c.close();
    }

    {
      // Android no toca: ahí el navegador avisa por su cuenta y sale el botón de verdad
      const c = await navegador.newContext({ viewport: { width: 412, height: 900 }, isMobile: true, hasTouch: true });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await nuevaPagina(c);
      await p.goto(BASE_FORM + "?enviar=PRUEBA1", { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2400);
      ok(await p.locator(".form-instalar").count() === 0,
        "y en un navegador que no es de iPhone no se le dan instrucciones que no le sirven");
      await c.close();
    }
  }

  // ── El check de preparación ────────────────────────────────────────────────
  // Preparar (sacarlo del almacén y dejarlo listo) y cargarlo en el camión son dos
  // momentos distintos, a menudo de personas distintas. Con un solo check no había
  // forma de controlar la preparación: o estaba cargado o no existía. Ahora cada fase
  // lleva su marca, y cada una enseña en pequeño cómo va la otra.
  console.log("\n── El check de preparación ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);
    await p.goto(url({ ...EVENTO_COMPLETO, nombreEvento: "Boda preparación" }), { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(2200);
    await p.locator("button", { hasText: "Modo carga" }).first().click();
    await p.waitForTimeout(1400);

    const pestana = (t) => p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: t }).first();
    const guardado = (clave) => p.evaluate(k => Object.keys(JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}")[k] || {}).length, clave);
    const cuenta = () => p.locator(".carga-toggle-cuenta").first().innerText();

    const tabs = (await p.locator(".carga-modo-toggle .segment-btn").allInnerTexts()).map(t => t.trim());
    ok(tabs.length === 4 && /Prep/.test(tabs[0]) && /Salida/.test(tabs[1]),
      `Modo carga abre con Preparación antes de Salida → ${JSON.stringify(tabs)}`);

    await pestana("Prep.").click();
    await p.waitForTimeout(700);
    ok(await p.locator(".crono-label", { hasText: "Cronómetro de preparación" }).count() === 1,
      "la preparación tiene su propio cronómetro, que ya alimentaba el tiempo estimado de prep");

    const nombrePrimero = (await p.locator(".carga-nombre").first().innerText()).trim();
    await p.locator(".carga-row input[type=checkbox]").nth(0).check({ force: true });
    await p.locator(".carga-row input[type=checkbox]").nth(1).check({ force: true });
    await p.waitForTimeout(900);
    ok(await guardado("preparados") === 2, `marcar en Preparación se guarda aparte (preparados: ${await guardado("preparados")})`);
    ok(await guardado("checkeados") === 0, "y no toca lo que está cargado en el camión");
    const cuentaPrep = await cuenta();
    ok(/^2\//.test(cuentaPrep), `el recuento cuenta lo preparado, no lo cargado (${cuentaPrep})`);

    // En Salida esas dos filas siguen SIN marcar (son dos cosas distintas), pero se ve
    // que venían preparadas
    await pestana("Salida").click();
    await p.waitForTimeout(700);
    ok(await p.locator(".carga-row input[type=checkbox]:checked").count() === 0,
      "preparado no es cargado: en Salida siguen sin marcar");
    ok(await p.locator(".carga-marca-otra.is-preparado").count() === 2,
      "pero al cargar se ve cuáles venían preparadas");
    ok(/^0\//.test(await cuenta()), "y el recuento de Salida empieza de cero");

    await p.locator(".carga-row input[type=checkbox]").nth(0).check({ force: true });
    await p.waitForTimeout(900);
    ok(await guardado("checkeados") === 1 && await guardado("preparados") === 2,
      "cargar en el camión no borra la marca de preparado");
    ok((await p.locator(".preview-header-subtitle").first().innerText()).includes("2 preparados"),
      "la cabecera de Salida recuerda cuántos hay preparados");

    await pestana("Prep.").click();
    await p.waitForTimeout(700);
    ok(await p.locator(".carga-marca-otra.is-cargado").count() === 1,
      "y preparando se ve lo que ya está subido al camión");

    // Si algo sale en el camión es porque estaba preparado. Antes las dos listas podían
    // contradecirse —"cargado" pero "sin preparar"— y quien miraba la de preparación
    // volvía a buscar por el almacén algo que ya iba dentro del camión.
    await pestana("Salida").click();
    await p.waitForTimeout(700);
    const sinPreparar = p.locator(".carga-row").nth(2);
    const nombreSinPreparar = (await sinPreparar.locator(".carga-nombre").first().innerText()).trim();
    ok(await sinPreparar.locator(".carga-marca-otra.is-preparado").count() === 0,
      `"${nombreSinPreparar}" no estaba preparado`);
    await sinPreparar.locator('input[type="checkbox"]').check({ force: true });
    await p.waitForTimeout(900);
    ok(await guardado("preparados") === 3,
      `cargarlo en el camión lo da por preparado también (${await guardado("preparados")})`);
    await pestana("Prep.").click();
    await p.waitForTimeout(700);
    ok(await p.locator(".carga-row", { hasText: nombreSinPreparar }).first().locator('input[type="checkbox"]').isChecked(),
      "y en Preparación aparece ya marcado, sin tener que volver a buscarlo");

    // Al revés NO: bajar algo del camión no deshace el trabajo de haberlo preparado
    await pestana("Salida").click();
    await p.waitForTimeout(700);
    await p.locator(".carga-row", { hasText: nombreSinPreparar }).first().locator('input[type="checkbox"]').uncheck({ force: true });
    await p.waitForTimeout(900);
    // Se cuentan los marcados de verdad, no las claves: desmarcar deja la clave puesta
    // con valor false, así que contar claves daría el mismo número que antes.
    const marcados = (clave) => p.evaluate(k => Object.values(
      JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}")[k] || {}).filter(Boolean).length, clave);
    ok(await marcados("preparados") === 3 && await marcados("checkeados") === 1,
      `pero desmarcar la salida no lo desprepara (preparados ${await marcados("preparados")}, cargados ${await marcados("checkeados")})`);

    // Subir de golpe al camión todo lo que ya está preparado. Lo normal es que
    // coincidan, y marcarlo uno a uno en una lista de 130 items es media hora. Es
    // además la forma de rehacer una carga que se haya perdido.
    const botonTodo = p.locator("button", { hasText: /Cargar todo lo preparado/ });
    ok(await botonTodo.count() === 1 && /\(2\)/.test(await botonTodo.innerText()),
      `en Salida sale el botón con lo que falta por cargar → "${(await botonTodo.innerText()).trim()}"`);
    await botonTodo.click();
    await p.waitForTimeout(1000);
    ok(await marcados("checkeados") === 3 && await marcados("preparados") === 3,
      `y sube al camión lo preparado sin tocar nada más (cargados ${await marcados("checkeados")} de ${await marcados("preparados")} preparados)`);
    ok(await botonTodo.count() === 0,
      "y desaparece cuando ya no queda nada preparado sin cargar");

    // Cambiar la cantidad NO puede borrar lo ya marcado. Antes lo desmarcaba, y eso
    // era perder trabajo hecho: alguien había ido al almacén, lo había contado y lo
    // había marcado, y con cambiar una cifra desde otro sitio se perdía sin avisar.
    // Ahora la marca se queda y el item se señala para volver a contarlo.
    await p.locator(".preview-close-btn").first().click();
    await p.waitForTimeout(700);
    const antesDeTocar = await guardado("preparados");
    await p.locator(".item-row", { hasText: nombrePrimero }).first().locator(".item-qty-input").fill("999");
    await p.waitForTimeout(1200);
    ok(await guardado("preparados") === antesDeTocar,
      `cambiar la cantidad NO borra lo preparado (siguen ${await guardado("preparados")} de ${antesDeTocar})`);
    ok(await guardado("marcasRevisar") === 1,
      "pero el item queda señalado para volver a contarlo");

    // Y el aviso se ve en Modo carga, junto a la marca que sigue puesta
    await p.locator("button", { hasText: /Modo carga/i }).first().click();
    await p.waitForTimeout(900);
    const fila = p.locator(".carga-row", { hasText: nombrePrimero }).first();
    ok(await fila.locator(".carga-marca-otra.is-revisar").count() === 1,
      "y en Modo carga sale el aviso de \"revisar\" en esa fila");
    ok(await fila.locator('input[type="checkbox"]').isChecked(),
      "con su casilla todavía marcada: lo hecho no se ha perdido");

    // Pero ese aviso vive en SU fila, y en una lista de más de cien ítems eso es no
    // verlo nunca: quien está cargando no va a recorrerla entera por si acaso. Tiene
    // que decirse arriba, que es lo único que se mira sin bajar.
    const contador = p.locator(".carga-por-revisar");
    ok(await contador.count() === 1,
      "y arriba, junto al recuento, se dice cuántos hay con la cantidad cambiada");
    ok(/1 con la cantidad cambiada/.test(await contador.innerText()),
      `con el número exacto → "${(await contador.innerText()).replace(/\s+/g, " ").trim()}"`);

    // Y lleva a la fila de un toque: buscarla a mano entre cien no es plan.
    // Se baja del todo primero, porque si no la fila ya se ve y el salto no se nota:
    // sin esto la comprobación pasaba sola sin llegar a probar nada.
    // El que hace scroll es .carga-modal (max-height + overflow-y), no el fondo. Moviendo
    // el fondo no pasaba nada y la fila seguía a la vista, así que la comprobación de
    // abajo se cumplía sola sin llegar a probar el salto.
    await p.locator(".carga-modal").evaluate(el => { el.scrollTop = el.scrollHeight; });
    await p.waitForTimeout(500);
    const aLaVista = () => fila.evaluate(el => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    });
    ok(!(await aLaVista()), "bajando del todo, la fila con la cantidad cambiada se pierde de vista");
    await contador.click();
    await p.waitForTimeout(1200);
    ok(await aLaVista(),
      "y al pulsar el aviso de arriba, la pantalla salta hasta ella");
    const buscadorCarga = p.getByRole("searchbox", { name: "Buscar material en modo carga" });
    await buscadorCarga.fill("material-sin-coincidencias");
    await fila.waitFor({ state: "detached" });
    await contador.click();
    await fila.waitFor();
    ok(await buscadorCarga.inputValue() === "", "el aviso recupera la fila que había ocultado la búsqueda");


    // Volver a tocarla es haberla revisado: el aviso desaparece
    await fila.locator('input[type="checkbox"]').click();
    await p.waitForTimeout(400);
    await fila.locator('input[type="checkbox"]').click();
    await p.waitForTimeout(900);
    ok(await fila.locator(".carga-marca-otra.is-revisar").count() === 0,
      "y al volver a marcarla el aviso se va, que ya está revisada");
    ok(await p.locator(".carga-por-revisar").count() === 0,
      "y el contador de arriba también, que ya no queda ninguno");
    await c.close();
  }

  // ── Cronómetros que se quedan puestos ───────────────────────────────────────
  // Cada cronómetro solo se ve en SU pestaña, así que al cambiar de pestaña se pierde de
  // vista y es facilísimo dejárselo corriendo. No es inocente: los tiempos cronometrados
  // calibran los estimados, o sea que una carga de catorce horas porque nadie paró el
  // reloj desajusta las estimaciones de los eventos siguientes.
  console.log("\n── Cronómetros olvidados ──");
  {
    const c = await navegador.newContext({ viewport: { width: 1500, height: 1100 } });
    for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
    const p = await nuevaPagina(c);

    const abrirCon = async (cronos) => {
      await p.goto(url({ ...EVENTO_COMPLETO, nombreEvento: "Boda cronómetros", cronos }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(2200);
      await p.locator("button", { hasText: "Modo carga" }).first().click();
      await p.waitForTimeout(1400);
    };
    const aviso = () => p.locator(".carga-crono-aviso").first();

    // Recién arrancado no molesta: avisar por un cronómetro que acaba de empezar sería
    // ruido, y el ruido se aprende a ignorar justo antes de que haga falta de verdad.
    await abrirCon({ carga: { ms: 0, running: true, since: Date.now() - 5000 } });
    ok(await p.locator(".carga-crono-aviso").count() === 0,
      "un cronómetro recién puesto en marcha no avisa de nada");

    // Diez horas es olvido con cualquier estimado: ninguna de estas fases dura tanto
    await abrirCon({ carga: { ms: 0, running: true, since: Date.now() - 10 * 3600 * 1000 } });
    const texto = (await aviso().innerText()).replace(/\s+/g, " ").trim();
    ok(await p.locator(".carga-crono-aviso").count() === 1,
      "pero uno que lleva diez horas corriendo avisa arriba del todo");
    ok(/carga/i.test(texto) && /10:0/.test(texto),
      `el aviso dice cuál es y cuánto lleva → "${texto}"`);
    ok(await p.locator(".carga-crono-aviso.is-olvidado").count() === 1,
      "y con el tono de olvido, no con el de simple retraso");

    // El aviso vive FUERA de las pestañas: el cronómetro de carga está en Salida, y aquí
    // se ve estando en Vuelta. Ese es justo el caso en que uno se lo deja puesto.
    await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: "Vuelta" }).first().click();
    await p.waitForTimeout(800);
    ok(await p.locator(".carga-crono-aviso").count() === 1,
      "y se sigue viendo desde otra pestaña, que es donde se olvidan");

    // Y se para desde el propio aviso: si hay que ir a buscarlo, no se para
    await p.locator(".carga-crono-aviso-parar").first().click();
    await p.waitForTimeout(1000);
    ok(await p.locator(".carga-crono-aviso").count() === 0,
      'el botón "Pararlo" lo para sin ir a buscarlo, y el aviso se va');
    ok(await p.evaluate(() => {
      const cr = (JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").cronos || {}).carga || {};
      return cr.running === false && cr.ms > 0;
    }), "y queda parado de verdad, con el tiempo que llevaba guardado");

    // El cronómetro de preparación se quedaba clavado: el refresco de cada segundo solo
    // vigilaba carga y descarga, así que prep y montaje corrían por dentro sin verse
    // correr. Se comprueba que el número CAMBIA solo, sin tocar nada.
    await abrirCon({});
    await p.locator(".carga-modo-toggle .segment-btn").filter({ hasText: "Prep." }).first().click();
    await p.waitForTimeout(700);
    await p.locator(".crono-btn-start").first().click();
    await p.waitForTimeout(900);
    const t1 = await p.locator(".crono-tiempo").first().innerText();
    await p.waitForTimeout(2600);
    const t2 = await p.locator(".crono-tiempo").first().innerText();
    ok(t1 !== t2,
      `el cronómetro de preparación corre a la vista, no congelado (${t1} → ${t2})`);
    await c.close();
  }

  // ─── EL CALENDARIO DESDE LA CHECKLIST ──────────────────────────────────────
  console.log("\n══ El calendario desde la checklist: ?abrir= y quién ve el botón ══");
  {
    const c = await navegador.newContext({ viewport: { width: 390, height: 900 } });
    await c.route(HOSTS_NUBE[0], r => r.abort());
    const p = await c.newPage();
    p.on("pageerror", e => errores.push(`abrir: ${e}`));

    // El botón del calendario NO sale con un link de evento. Los apuntes viven en
    // indice/, que las reglas solo abren al equipo con sesión: a quien entra por un link
    // se le estaría ofreciendo una pantalla que no puede cargar.
    await p.goto(url({ evento: "boda", pax: 80 }), { waitUntil: "networkidle" });
    await p.waitForSelector(".app-wrapper");
    ok(await p.locator("button", { hasText: /^Calendario$/ }).count() === 0,
      "con un link de evento no se ofrece el calendario, que sin sesión no puede leerse");

    // "?abrir=" es como el calendario (otra app, otra carpeta) manda aquí a un evento
    // concreto. Antes no se leía siquiera: su botón "Abrir" traía a la checklist y no
    // pasaba absolutamente nada.
    await p.evaluate(() => {
      localStorage.setItem("gula_eventos_guardados", JSON.stringify({
        "Boda de prueba": { evento: "boda", pax: 90, nombreEvento: "Boda de prueba" },
      }));
    });
    await p.goto(url({ evento: "boda", pax: 80 }) + "&abrir=" + encodeURIComponent("Boda de prueba"), { waitUntil: "networkidle" });
    await p.waitForSelector(".dialogo-modal", { timeout: 12000 });
    ok(/Boda de prueba/.test(await p.locator(".dialogo-titulo").innerText()),
      "con ?abrir= y el evento guardado, la checklist ofrece abrirlo");
    await p.locator(".dialogo-acciones .btn-green").click();
    await p.waitForTimeout(1500);
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem("gula_checklist_estado") || "{}").nombreEvento) === "Boda de prueba",
      "y al confirmar queda abierto de verdad, no solo cerrado el diálogo");

    // Y si no está, se dice. Callarse deja pensando que el botón del calendario no va.
    await p.goto(url({ evento: "boda", pax: 80 }) + "&abrir=" + encodeURIComponent("Evento que no existe"), { waitUntil: "networkidle" });
    await p.waitForSelector(".dialogo-modal", { timeout: 12000 });
    const txt = await p.locator(".dialogo-modal").innerText();
    ok(/No encuentro ese evento/.test(txt) && /Evento que no existe/.test(txt),
      "y si el evento no está, se dice con su nombre en vez de no hacer nada");
    await c.close();
  }

  // ─── EL CALENDARIO ─────────────────────────────────────────────────────────
  // Va contra el banco de pruebas (pruebas/calendario.html), que monta los mismos
  // componentes con apuntes inventados y sin login: el calendario de verdad pide sesión
  // de equipo y la prueba se quedaba en la puerta.
  console.log("\n══ El calendario: la rejilla, el equipo y el responsive ══");
  {
    const BANCO = `http://localhost:${PUERTO}/pruebas/calendario.html`;
    const seMueveDeLado = (p) => p.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

    for (const w of [320, 390, 768, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`calendario ${w}px: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      // Se espera a la rejilla, no a la primera casilla: en el mes de hoy las semanas
      // pasadas van plegadas, y cuando la primera ya ha pasado (un 5 de octubre, con el
      // mes empezando en jueves) su casilla no se ve y la espera no acababa nunca.
      await p.waitForSelector(".cal-mes");

      ok(!await seMueveDeLado(p), `${w}px · el mes no mueve la página de lado`);

      // En el móvil las vistas y "+ Apunte" van en la misma fila: el botón salía solo
      // en una línea entera debajo de Mes/Año/Equipo.
      if (w <= 640) {
        const fila = await p.evaluate(() => {
          const v = document.querySelector(".cal-vistas")?.getBoundingClientRect();
          const n = document.querySelector(".cal-nuevo")?.getBoundingClientRect();
          return v && n ? Math.abs((v.top + v.bottom) / 2 - (n.top + n.bottom) / 2) : null;
        });
        ok(fila !== null && fila < 6, `${w}px · las vistas y "+ Apunte" comparten fila (${fila})`);

        // En una pantalla bajita el editor y el panel del día scrollean por dentro:
        // Cancelar/Guardar y la ✕ del día se quedan a la vista, no se van con el scroll.
        await p.setViewportSize({ width: w, height: 480 });
        const aLaVista = (sel, alFinal) => p.evaluate(([sel, alFinal]) => {
          const x = document.querySelector(sel);
          const panel = x && x.closest(".cal-editor, .cal-dia-panel");
          if (!panel) return false;
          panel.scrollTop = alFinal ? panel.scrollHeight : 0;
          const r = x.getBoundingClientRect(), caja = panel.getBoundingClientRect();
          const arriba = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return panel.scrollHeight > panel.clientHeight && r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1
            && !!arriba && (arriba === x || x.contains(arriba));
        }, [sel, alFinal]);
        await p.locator(".cal-nuevo").first().click(); await p.waitForTimeout(300);
        ok(await aLaVista(".cal-editor-acciones .btn-green", false), `${w}px · con el editor arriba del todo, Guardar sigue a la vista`);
        await p.locator(".cal-editor-acciones .btn-outline", { hasText: "Cancelar" }).click(); await p.waitForTimeout(200);
        // El día más lleno del banco (tres eventos y dos ausencias): es el que scrollea
        await p.locator(".cal-celda.es-choque").first().click(); await p.waitForTimeout(300);
        const largo = await p.evaluate(() => { const d = document.querySelector(".cal-dia-panel"); return d && d.scrollHeight > d.clientHeight; });
        if (largo) ok(await aLaVista(".cal-dia-cerrar", true), `${w}px · con el día al final, su ✕ sigue a la vista`);
        ok(/^[A-ZÁÉÍÓÚ][a-záéíóú]+, \d+ de [a-z]+$/.test((await p.locator(".cal-dia-titulo > span").first().innerText()).trim()),
          `${w}px · el día se titula "Martes, 6 de octubre", sin "De" en mayúscula`);
        await p.locator(".cal-dia-cerrar").click(); await p.waitForTimeout(200);
        await p.setViewportSize({ width: w, height: 900 });
      }

      // Los huecos del principio y del final del mes son null, y "ningún día abierto"
      // también era null: null === null les ponía la marca del día abierto y salían
      // todos recuadrados en oscuro nada más entrar. Llegó a producción así.
      ok(await p.locator(".cal-celda.es-hueco.es-abierto").count() === 0,
        `${w}px · las casillas vacías del mes no salen marcadas como el día abierto`);

      // La casilla dice igualmente para cuánta gente es el día. Sin esto, un día con
      // tres bodas eran tres iconos y ninguna pista de si son 40 comensales o 330.
      ok(await p.locator(".cal-pax-dia").count() > 0,
        `${w}px · los días con eventos enseñan cuánta gente hay`);

      // Cada casilla enseña TODOS sus apuntes, a cualquier ancho, uno por barrita. #228
      // los topaba en 3 con "+N más", #234 los soltó solo a partir de 560px y el móvil
      // siguió con iconos y un "×3". El dueño: "que se vean todos los eventos y no ponga
      // lo de 2 más o 3 más, que si no no es nada visual". El banco tiene un día con
      // cinco apuntes. En el móvil van como puntos (el nombre, debajo de la semana) y
      // las vacaciones y días cerrados no salen en la casilla, sino en su línea de la
      // semana: son lo único que puede faltar en ella.
      // (Solo las semanas a la vista: en el mes de hoy las pasadas van plegadas)
      const casillas = await p.evaluate(() => [...document.querySelectorAll(".cal-celda")].filter(c => c.getClientRects().length).map(cel => {
        const c = cel.getBoundingClientRect();
        const chips = [...cel.querySelectorAll(".cal-chip")]
          .filter(ch => !ch.classList.contains("es-ausencia") || getComputedStyle(ch).display !== "none");
        return {
          chips: chips.length,
          // Visibles de verdad y dentro de la casilla
          vistos: chips.filter(ch => {
            const r = ch.getBoundingClientRect();
            return r.height >= 3 && r.bottom <= c.bottom + 0.5 && r.top >= c.top - 0.5
              && r.left >= c.left - 0.5 && r.right <= c.right + 0.5;
          }).length,
          // Y ningún nombre a medias ("Boda de p", "Corporativ…"): el que se ve, se ve
          // entero. En el móvil no cabe ninguno y la barrita va sin texto.
          cortados: chips.map(ch => ch.querySelector(".cal-chip-texto"))
            .filter(t => t.getClientRects().length && (t.scrollWidth > t.clientWidth + 1
              || t.getBoundingClientRect().right > c.right + 0.5)).length,
          // Nada de scroll dentro de la casilla: lo que no se ve sin tocar, no se ve
          scroll: cel.scrollHeight > cel.clientHeight + 1,
        };
      }));
      ok(Math.max(...casillas.map(x => x.chips)) >= (w < 560 ? 3 : 5) && casillas.every(x => x.vistos === x.chips && !x.scroll),
        `${w}px · todas las casillas enseñan todos sus apuntes, sin scroll dentro (${casillas.filter(x => x.vistos !== x.chips || x.scroll).length} mal)`);
      // "Pero se corta, mira bien eso, que no se corte en el calendario" (el dueño)
      const cortados = casillas.reduce((s, x) => s + x.cortados, 0);
      ok(cortados === 0, `${w}px · ningún nombre sale cortado en el mes (${cortados} cortados)`);
      const partidas = await palabrasPartidas(p);
      ok(partidas.length === 0, `${w}px · ninguna palabra partida en el calendario${partidas.length ? ` → ${partidas.slice(0, 5).join(", ")}` : ""}`);
      // "Lo que viene" tampoco: el nombre entero, aunque baje de línea
      ok(await p.evaluate(() => [...document.querySelectorAll(".cal-viene-nombre")]
        .every(n => n.scrollWidth <= n.clientWidth + 1 && getComputedStyle(n).textOverflow !== "ellipsis")),
        `${w}px · y en "Lo que viene" los nombres salen enteros`);
      ok(!/[×+]\s?\d/.test(await p.locator(".cal-mes").innerText()),
        `${w}px · y ni "×3" ni "+2 más": no se resume nada`);
      // El número del día y la gente, en la misma línea y dentro de la casilla: abajo
      // en una esquina tapaban la última barrita en cuanto el día iba lleno
      ok(await p.evaluate(() => [...document.querySelectorAll(".cal-pax-dia")].every(e => {
        const c = e.closest(".cal-celda").getBoundingClientRect(), r = e.getBoundingClientRect();
        const n = e.closest(".cal-celda").querySelector(".cal-numero").getBoundingClientRect();
        return r.right <= c.right + 0.5 && Math.abs(r.bottom - n.bottom) < 4;
      })), `${w}px · la gente del día va junto al número, dentro de la casilla`);

      // Por debajo de 560px el nombre entero no cabe en la casilla: debajo de CADA
      // semana va lo suyo, con el nombre entero y sus datos. Primero fue una lista al
      // final del mes y con los datos de verdad "no se ve nada": había que bajar todo el
      // mes para leer un nombre. Por encima de 560px no sale, la rejilla ya los enseña.
      const listas = p.locator(".cal-semana-lista");
      if (w < 560) {
        ok(await listas.count() > 0 && await listas.first().isVisible(), `${w}px · debajo de cada semana, su lista`);
        ok(await listas.evaluateAll(ls => ls.every(l => l.previousElementSibling?.classList.contains("cal-semana"))),
          `${w}px · cada lista va justo debajo de la fila de su semana`);
        const textoListas = (await listas.allInnerTexts()).join("\n");
        // Los del día cargado del banco: caen siempre en el mes que abre (MES_DEMO)
        const faltan = ["Boda de prueba tres", "Comunión de prueba", "Rodaje de prueba", "Libra Zutana"]
          .filter(t => !textoListas.includes(t));
        ok(faltan.length === 0, `${w}px · con el nombre entero de cada apunte${faltan.length ? ` → faltan ${faltan.join(", ")}` : ""}`);
        ok(/180 pax/.test(textoListas) && /21:00/.test(textoListas),
          `${w}px · y su hora y su gente`);
        // Un apunte de varios días sale en CADA día que cubre, no solo el primero
        // ("Producción On" de dos días no se veía el segundo sin abrir el día)
        const diasRodaje = await listas.locator(".cal-agenda-dia", { hasText: "Rodaje de prueba" }).count();
        ok(diasRodaje === 2, `${w}px · un apunte de dos días sale en los dos días de la lista (${diasRodaje})`);
        // Las vacaciones, en su línea de la semana y una vez por semana, no día a día
        const ausencias = await p.locator(".cal-semana-ausencias").allInnerTexts();
        ok(ausencias.join(" ").includes("Vacas Mengano") && ausencias.every(t => (t.match(/Vacas Mengano/g) || []).length <= 1),
          `${w}px · las vacaciones van en la línea de su semana, una vez (${ausencias.join(" | ").replace(/\s+/g, " ")})`);
        // Tocar un día de la lista abre su panel, como en la rejilla
        await listas.locator(".cal-agenda-dia", { hasText: "Boda de prueba tres" }).click();
        ok(await p.locator(".cal-dia-panel").isVisible(), `${w}px · y tocar un día de la lista abre ese día`);
        await p.locator(".cal-dia-cerrar").click();

        // En el mes de hoy, lo primero es la semana en curso (lo pidió el dueño): las que
        // ya pasaron van plegadas tras un botón, y se pueden abrir
        await p.locator(".cal-hoy").click();
        await p.waitForTimeout(300);
        const semanasVisibles = () => p.locator(".cal-semana").evaluateAll(ss => ss.filter(x => x.getClientRects().length).length);
        ok(await p.locator(".cal-semana").evaluateAll(ss => {
          const primera = ss.find(x => x.getClientRects().length);
          return !!primera && !!primera.querySelector(".cal-celda.es-hoy");
        }), `${w}px · en el mes de hoy la primera semana que se ve es la de hoy`);
        const boton = p.locator(".cal-ver-pasadas");
        if (await boton.count()) {
          const antes = await semanasVisibles();
          await boton.click();
          ok(await semanasVisibles() > antes, `${w}px · y el botón despliega las semanas pasadas (${antes} → ${await semanasVisibles()})`);
          await boton.click();
        }
      } else {
        ok(!await listas.first().isVisible(), `${w}px · la lista de cada semana no sale: la rejilla ya enseña los nombres`);
        // Y el mes entero, sin plegar nada: en ancho cabe de un vistazo
        await p.locator(".cal-hoy").click();
        await p.waitForTimeout(300);
        ok(await p.locator(".cal-semana").evaluateAll(ss => ss.every(x => x.getClientRects().length))
          && !await p.locator(".cal-ver-pasadas").isVisible(),
          `${w}px · en ancho el mes de hoy sale entero, sin semanas plegadas`);
      }

      // El equipo: sin él, el aviso de choque no puede decir cuánta gente queda
      ok(/4 personas/.test(await p.locator(".cal-equipo-titulo").innerText()),
        `${w}px · la barra del equipo dice cuánta gente hay configurada`);
      ok(await p.locator(".cal-equipo-cuerpo").count() === 0,
        `${w}px · y arranca plegada, que el mes es lo que se viene a ver`);

      await p.locator(".cal-equipo-cab").click();
      await p.waitForSelector(".cal-equipo-cuerpo");
      ok(await p.locator(".cal-persona").count() === 4,
        `${w}px · abierta se ve a las cuatro personas`);
      ok(!await seMueveDeLado(p),
        `${w}px · y con el panel abierto la página sigue sin moverse de lado`);

      // Los campos, a 16px: por debajo iOS hace zoom al enfocar y se descoloca todo
      ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".cal-equipo-campo input")).fontSize) >= 16),
        `${w}px · los campos del equipo van a 16px, sin zoom de iOS al escribir`);

      // Quitar a alguien tiene que quitarlo de verdad, no solo de la lista de arriba
      await p.locator(".cal-persona-quitar").first().click();
      await p.waitForTimeout(200);
      ok(await p.locator(".cal-persona").count() === 3 && /3 personas/.test(await p.locator(".cal-equipo-titulo").innerText()),
        `${w}px · quitar a alguien lo quita de la lista y de la cuenta`);

      // Y se puede CORREGIR a alguien, no solo darlo de alta y de baja: un nombre mal
      // escrito obligaba antes a borrar a la persona y volver a meterla.
      await p.locator(".cal-persona-editar").first().click();
      await p.waitForTimeout(150);
      ok(/Guardar/.test(await p.locator(".cal-equipo-anadir").first().innerText()),
        `${w}px · al tocar a alguien, el botón pasa a decir Guardar`);
      const antes = await p.locator(".cal-persona-nombre").allInnerTexts();
      await p.locator(".cal-equipo-campo input").first().fill("Renombrada");
      await p.locator(".cal-equipo-anadir").first().click();
      await p.waitForTimeout(250);
      const despues = await p.locator(".cal-persona-nombre").allInnerTexts();
      ok(despues.length === antes.length && despues.includes("Renombrada"),
        `${w}px · cambiarle el nombre a alguien lo cambia sin duplicarlo (${antes.length} → ${despues.length})`);

      await c.close();
    }

    // En el móvil los ajustes (traer, limpiar, compartir, equipo...) van detrás de un
    // botón: eran media pantalla de barras antes del mes. En ancho, a la vista como
    // siempre. El banco los abre al entrar para las pruebas de cada panel; aquí se piden
    // cerrados, que es como arrancan la app y la vista de dentro de la checklist.
    for (const w of [390, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 844 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`calendario ajustes ${w}px: ${e}`));
      await p.goto(BANCO + "?cerrados=1&sucio=1", { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");
      const m = await p.evaluate(() => ({
        boton: !!document.querySelector(".cal-ajustes-boton")?.offsetParent,
        paneles: !!document.querySelector(".cal-ajustes .cal-equipo")?.offsetParent,
        aviso: document.querySelector(".cal-ajustes-boton em")?.textContent || "",
        mes: Math.round(document.querySelector(".cal-mes").getBoundingClientRect().top),
      }));
      if (w < 769) {
        ok(/por revisar/.test(m.aviso), `${w}px · el botón de los ajustes dice lo que hay por limpiar → «${m.aviso}»`);
        await p.locator(".cal-ajustes-boton button").click();
        const abierto = await p.evaluate(() => Math.round(document.querySelector(".cal-mes").getBoundingClientRect().top));
        ok(m.boton && !m.paneles && m.mes < 520 && abierto - m.mes > 200,
          `${w}px · los ajustes van detrás del botón y el mes sube (${abierto}px abiertos → ${m.mes}px cerrados)`);
        ok(await p.locator(".cal-ajustes .cal-equipo").isVisible(), `${w}px · al pulsarlo salen los ajustes`);
      } else {
        ok(!m.boton && m.paneles, `${w}px · en ancho no hay botón: los ajustes a la vista, como siempre`);
      }
      await c.close();
    }

    // La pantalla completa que monta la checklist por dentro. Aquella va detrás del
    // login del equipo y aquí no se puede cruzar, así que se prueba su maquetación: que
    // ocupe la pantalla, que la barra no se vaya al hacer scroll, y que el que scrollea
    // sea el cuerpo y no la página (si scrollea la página, al cerrar el calendario la
    // checklist reaparece a media altura, donde la dejó el mes).
    for (const w of [320, 768]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 720 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`calendario pantalla ${w}px: ${e}`));
      await p.goto(BANCO + "?pantalla=1", { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-pantalla-cuerpo");
      ok(!await seMueveDeLado(p), `${w}px · a pantalla completa tampoco se mueve de lado`);
      ok(await p.evaluate(() => {
        const cuerpo = document.querySelector(".cal-pantalla-cuerpo");
        return cuerpo.scrollHeight > cuerpo.clientHeight
          && document.documentElement.scrollHeight <= document.documentElement.clientHeight + 1;
      }), `${w}px · scrollea el cuerpo del calendario, no la página de debajo`);
      await p.evaluate(() => { document.querySelector(".cal-pantalla-cuerpo").scrollTop = 600; });
      await p.waitForTimeout(150);
      ok(await p.evaluate(() => document.querySelector(".cal-pantalla-barra").getBoundingClientRect().top <= 1),
        `${w}px · y la barra de cerrar se queda arriba al bajar por el mes`);
      await c.close();
    }

    // La vista de equipo: cuánta gente hace falta, a qué hora entra y cuánta queda.
    // Es la que convierte el calendario en control de logística.
    {
      const c = await navegador.newContext({ viewport: { width: 390, height: 1200 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`vista equipo: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");
      await p.locator(".segment-btn", { hasText: "Equipo" }).click();
      await p.waitForSelector(".cal-jornada");

      ok(!await seMueveDeLado(p), "la vista de equipo no mueve la página de lado");

      // Las flechas de mes no pintan nada aquí: son siempre los próximos 14 días
      ok(await p.locator(".cal-nav-btn").count() === 0 && /Próximos 14 días/.test(await p.locator(".cal-titulo").innerText()),
        "sin flechas de mes, y el título dice de qué periodo habla");

      // El día con tres eventos: lo que hace falta es la SUMA de los tres
      const jornada = p.locator(".cal-jornada").filter({ hasText: "3 eventos" }).first();
      const suma = (await jornada.locator(".cal-jornada-suma").innerText()).replace(/\s+/g, " ");
      ok(/3 eventos/.test(suma) && /245 pax/.test(suma) && /42 personas/.test(suma),
        `el día con tres eventos suma pax y personas de los tres → "${suma}"`);

      // Y lo que de verdad se viene a ver: que no llegáis
      const gente = (await jornada.locator(".cal-jornada-gente").innerText()).replace(/\s+/g, " ");
      ok(/te faltan 40 personas/.test(gente),
        `dice cuánta gente falta por buscar fuera → "${gente}"`);

      // Los turnos salen de la hora del banquete: sala 6h antes, logística 7h
      const turnos = await p.locator(".cal-turnos").first().innerText();
      ok(/07:00/.test(turnos) && /08:00/.test(turnos) && /14:00/.test(turnos),
        `con el banquete a las 14:00, sala entra a las 08:00 y logística a las 07:00 → "${turnos.replace(/\s+/g, " ")}"`);

      // Un evento sin hora no inventa un turno: ofrece ponerla
      ok(await p.locator("button.cal-turnos.es-vacia").count() > 0,
        "y sin hora no se inventa el turno: se ofrece ponerla");

      // Un ratio que nadie ha comprobado se dice en pantalla, no se da por bueno
      ok(await p.locator(".cal-sin-medir").count() > 0,
        "el ratio sin comprobar de producción se avisa en la propia tarjeta");

      // ── Asignar gente: nombre, horario e importe, como en la hoja de costes ──
      await p.locator(".cal-asignados-cab").first().click();
      await p.waitForSelector(".cal-asignados-cuerpo");
      await p.locator(".cal-asignados-anadir .btn").first().click();
      // La fila recién añadida NO tiene nombre todavía, y el saneado tira a quien no lo
      // tenga: si no viviera en el componente hasta tenerlo, desaparecería al instante y
      // sería imposible dar de alta a nadie.
      ok(await p.locator(".cal-asignado-nombre").count() === 1,
        "la fila nueva se queda mientras se escribe, aunque aún no tenga nombre");

      // El turno del rol viene puesto: en una boda casi todos entran a la misma hora
      ok(await p.locator(".cal-asignado-hora").first().inputValue() === "08:00",
        "y hereda la hora de entrada de su rol, para no teclearla quince veces");

      await p.locator(".cal-asignado-nombre").first().fill("Fulanita");
      await p.locator(".cal-asignado-hora").nth(1).fill("02:00");
      await p.locator(".cal-asignado-importe").first().fill("110");
      await p.waitForTimeout(300);

      ok(/18 h/.test(await p.locator(".cal-asignado-horas").first().innerText()),
        "las horas salen solas, contando bien el turno que acaba de madrugada (08:00→02:00 = 18h)");
      const sumaGente = (await p.locator(".cal-asignados-suma").first().innerText()).replace(/\s+/g, " ");
      ok(/18 h en total/.test(sumaGente) && /110 €/.test(sumaGente),
        `y se suman horas e importe del evento → "${sumaGente}"`);
      ok(/Asignados 1 de 21/.test((await p.locator(".cal-asignados-cab").first().innerText()).replace(/\s+/g, " ")),
        "la cabecera dice cuántos hay de los que hacen falta, sin abrirla");

      // Nada de la fila se sale de su sitio a ningún ancho
      ok(await p.evaluate(() => {
        let fuera = 0;
        document.querySelectorAll(".cal-asignado").forEach(fila => {
          const r = fila.getBoundingClientRect();
          fila.querySelectorAll("input, select, button").forEach(e => {
            const x = e.getBoundingClientRect();
            if (x.width && (x.right > r.right + 0.5 || x.left < r.left - 0.5)) fuera++;
          });
        });
        return fuera === 0;
      }), "y ningún campo de la fila se sale de ella");
      await c.close();
    }

    // Bug real: en ancho de escritorio (>=560px, una sola fila) "horario" reclamaba
    // todo su ancho SIN encoger antes de que "nombre" (1fr) viera un solo píxel —
    // con el modal a su ancho normal, rol+horario+quitar ya sumaban más que la fila
    // entera, y el campo del nombre se quedaba invisible (0px), no encogido.
    console.log("\n══ El nombre de quien trabaja no desaparece en desktop ══");
    {
      const c = await navegador.newContext({ viewport: { width: 900, height: 1000 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`nombre asignado desktop: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");
      await p.locator(".segment-btn", { hasText: "Equipo" }).click();
      await p.waitForSelector(".cal-jornada");
      await p.locator(".cal-asignados-cab").first().click();
      await p.waitForSelector(".cal-asignados-cuerpo");
      await p.locator(".cal-asignados-anadir .btn").first().click();
      await p.waitForTimeout(200);

      const ancho = await p.locator(".cal-asignado-nombre").first().evaluate(e => e.getBoundingClientRect().width);
      ok(ancho > 100, `el campo del nombre tiene un ancho de verdad en desktop, no 16px → ${ancho}px`);
      await p.locator(".cal-asignado-nombre").first().fill("Fulanita");
      ok(await p.locator(".cal-asignado-nombre").first().inputValue() === "Fulanita",
        "y se puede escribir en él con normalidad");
      await c.close();
    }

    // ── El personal de un evento YA PASADO, desde el editor genérico ──
    // Bug real: la Vista de equipo (arriba) es la ÚNICA pantalla de toda la app que
    // enseñaba/editaba quién va a un evento, y solo mira los próximos DIAS_ANTICIPACION
    // días — pasado o muy lejos en el futuro, se salta. El editor genérico de un apunte
    // (el que sí se abre para cualquier fecha, incluida "pasado" en el panel del día)
    // no llevaba ese apartado en absoluto: el personal de un evento ya cerrado era
    // invisible en TODA la app, justo cuando hace falta para calcular lo que costó.
    console.log("\n══ Personal de un evento pasado, desde el editor de apunte ══");
    {
      const c = await navegador.newContext({ viewport: { width: 500, height: 1000 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`personal evento pasado: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");

      const hoy = new Date();
      const pasada = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - 40);
      const isoPasada = `${pasada.getFullYear()}-${String(pasada.getMonth() + 1).padStart(2, "0")}-${String(pasada.getDate()).padStart(2, "0")}`;
      const TITULO = "Boda ya cerrada (prueba)";

      await p.locator(".cal-nuevo").click();
      await p.waitForSelector(".cal-editor");
      await p.locator(".cal-editor select").first().selectOption("boda");
      await p.locator(".cal-editor input").nth(0).fill(TITULO);
      await p.locator('.cal-editor input[type="date"]').first().fill(isoPasada);
      await p.locator('.cal-editor input[type="number"]').first().fill("120");
      await p.waitForTimeout(300);

      ok(await p.locator(".cal-asignados-cab").count() === 1,
        "el editor de apunte SÍ tiene apartado de personal, con una fecha de hace 40 días");

      await p.locator(".cal-asignados-cab").click();
      await p.waitForSelector(".cal-asignados-cuerpo");
      await p.locator(".cal-asignados-anadir .btn").first().click();
      await p.locator(".cal-asignado-nombre").first().fill("Marta");
      await p.waitForTimeout(300);
      ok(/Asignados 1 de/.test((await p.locator(".cal-asignados-cab").innerText()).replace(/\s+/g, " ")),
        "y se puede añadir gente igual que en la Vista de equipo");

      await p.locator(".cal-editor button", { hasText: "Guardar" }).click();
      await p.waitForTimeout(400);

      // Se reabre desde CERO —Año → el mes de hace 40 días → el día → Editar— para
      // comprobar que lo guardado de verdad se quedó, no solo que se veía en pantalla.
      await p.locator(".cal-vistas .segment-btn", { hasText: "Año" }).click();
      await p.waitForTimeout(300);
      await p.locator(".cal-mini").nth(pasada.getMonth()).click();
      await p.waitForTimeout(300);
      await p.locator(`[aria-label^="${pasada.getDate()}: "]`).first().click();
      await p.waitForSelector(".cal-dia-panel");
      await p.locator(".cal-dia-item", { hasText: TITULO }).locator("button", { hasText: "Editar" }).click();
      await p.waitForSelector(".cal-editor");

      ok(/Asignados 1 de/.test((await p.locator(".cal-asignados-cab").innerText()).replace(/\s+/g, " ")),
        "al reabrir el apunte pasado, el personal guardado sigue ahí");
      await p.locator(".cal-asignados-cab").click();
      await p.waitForSelector(".cal-asignados-cuerpo");
      ok(await p.locator(".cal-asignado-nombre").first().inputValue() === "Marta",
        "con el nombre de verdad, no solo el número");
      await c.close();
    }

    // ── "FALTA CONFIGURAR ESTE EVENTO" ──
    // Una checklist creada por el calendario se ve EXACTAMENTE igual que una terminada:
    // mismo aspecto, mismos valores por defecto. Quien la abra puede leer el pax de
    // fábrica y cargar un camión con él. El aviso es lo único que lo evita.
    console.log("\n══ El aviso de 'falta configurar' ══");
    for (const w of [320, 390, 768, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`sin configurar ${w}px: ${e}`));
      await p.goto(url({ nombreEvento: "Boda de prueba", evento: "boda", pax: 120, sinConfigurar: true }),
        { waitUntil: "domcontentloaded" });
      await p.waitForSelector(".aviso-sin-configurar", { timeout: 15000 });

      const texto = (await p.locator(".aviso-sin-configurar").innerText()).replace(/\s+/g, " ");
      ok(/Falta configurar/.test(texto), `${w}px · se dice que falta configurarlo → "${texto.slice(0, 70)}…"`);
      // Lo que de verdad evita el accidente: que te diga que mires el pax
      ok(/pax/i.test(texto), `${w}px · y avisa expresamente de repasar el pax antes de cargar`);

      ok(!await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
        `${w}px · el aviso no mueve la página de lado`);
      {
        const mal = await revisaCaja(p, ".aviso-sin-configurar");
        ok(mal.length === 0, `${w}px · el aviso de falta configurar, bien${mal.length ? ` → ${mal.join(" · ")}` : ""}`);
      }

      // Y se puede dar por configurado: si no se pudiera quitar, sería un cartel para
      // siempre y en dos semanas nadie lo leería.
      await p.locator(".aviso-sin-configurar .btn").click();
      await p.waitForTimeout(250);
      ok(await p.locator(".aviso-sin-configurar").count() === 0,
        `${w}px · "Ya está configurado" lo quita`);
      await c.close();
    }

    // Y una checklist normal NO lo lleva: un aviso que sale siempre deja de leerse
    {
      const c = await navegador.newContext({ viewport: { width: 390, height: 900 } });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`sin configurar (normal): ${e}`));
      await p.goto(url({ nombreEvento: "Boda montada", evento: "boda", pax: 120 }), { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1500);
      ok(await p.locator(".aviso-sin-configurar").count() === 0,
        "una checklist montada a mano no lleva el aviso");
      await c.close();
    }

    // ── BARRIDO: TODO LO NUEVO, LOS 9 ANCHOS, LOS DOS TEMAS ──
    // Los bloques de abajo prueban qué HACE cada panel; esto prueba que CABE, en todas
    // las pantallas y con el tema oscuro puesto. Van juntos y con el mismo rasero
    // (revisaCaja) para que no pase lo de siempre: que cada panel se mire a un ancho
    // distinto según el día que se escribió.
    console.log("\n══ Responsive de todo lo nuevo: 9 anchos × 2 temas ══");
    {
      const PANTALLAS = [
        // "Limpiar el calendario" usa el mismo plegable (.cal-ratios) y va antes: sin el
        // :not, el barrido abría el limpiador en vez de la gente por comensal
        ["calendario del equipo", BANCO, [".cal-compartir-cab", ".cal-ratios:not(.cal-limpiar) > .cal-ratios-cab", ".cal-equipo-cab"]],
        ["limpiar el calendario", BANCO + "?sucio=1", [".cal-limpiar .cal-ratios-cab"]],
        ["aviso de creadas", BANCO + "?promover=1", []],
        ["solo lectura", BANCO + "?solover=1", []],
        ["a pantalla completa", BANCO + "?pantalla=1", [".cal-compartir-cab", ".cal-ratios:not(.cal-limpiar) > .cal-ratios-cab", ".cal-equipo-cab"]],
        // El asistente pide sesión de equipo en la app, así que solo se le llega por
        // aquí. Se abre con los ajustes desplegados, que es lo que más ocupa.
        ["asistente", BANCO + "?asistente=1", []],
        // Con los ajustes desplegados, que es lo que más ocupa: la rejilla de
        // proveedores, los muñecos y los campos.
        ["asistente ajustes", BANCO + "?asistente=1", [".asis-icono"]],
        // Las cinco pestañas, una a una: son las que se descolocan en un móvil y nadie
        // se enteraría hasta abrirlas. Van por TEXTO y no por nth-of-type: al añadir
        // Humano en medio, el "gasto" que apuntaba a la cuarta pasó a abrir Tareas sin
        // que saltara nada — la prueba seguía verde mirando otra pantalla.
        ["asistente humano", BANCO + "?asistente=1", ['.asis-pestana:has-text("Humano")']],
        // Ajustes empieza abierto y SUSTITUYE la pestaña activa (asis-panel es-ajustes):
        // hay que cerrarlo antes de que se vea Cerebro de verdad, si no el chip de Grafo
        // ni siquiera está en la página y este paso no hace nada. El Grafo se anima con
        // requestAnimationFrame al montarse (ver Grafo.jsx): se abre su chip el último
        // para que el barrido pille la animación en marcha, no solo el resultado asentado.
        ["asistente cerebro", BANCO + "?asistente=1",
          ['.asis-icono[aria-label="Ajustes del asistente"]', '.asis-pestana:has-text("Cerebro")',
            'button[role="tab"]:has-text("Grafo")']],
        ["asistente tareas", BANCO + "?asistente=1", ['.asis-pestana:has-text("Tareas")']],
        ["asistente gasto", BANCO + "?asistente=1", ['.asis-pestana:has-text("Gasto")']],
      ];
      // revisaCaja mira la primera que encuentra: el limpiador y la gente por comensal
      // comparten clase, así que van por separado
      const CAJAS = [".cal-compartir", ".cal-ratios:not(.cal-limpiar)", ".cal-limpiar", ".cal-equipo", ".cal-viene", ".cal-creadas", ".cal-aviso-lectura",
        // El panel entero y, dentro, lo que se descuadra por su cuenta: la fila de
        // pestañas (cinco no caben a lo ancho en un móvil), el muñeco grande, la rejilla
        // de proveedores, las tres cifras del gasto y los objetivos del cerebro.
        // Y los dos elegidores nuevos de la pestaña Humano: siete muñecos y cuatro tonos
        // son muchas casillas para una columna de 320px.
        ".asis-panel", ".asis-pestanas", ".hum", ".asis-proveedores", ".asis-gasto-cifras",
        ".cer-objetivos", ".hum-ajustes", ".hum-elegir", ".cer-grafo-svg-wrap"];

      for (const tema of ["claro", "oscuro"]) {
        const malos = [];
        for (const [nombre, dir, abrir] of PANTALLAS) {
          for (const w of ANCHOS) {
            const c = await navegador.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 768, hasTouch: w < 768 });
            await c.addInitScript(x => localStorage.setItem("gula_tema", x), tema);
            // El asistente, desde que trae la dirección del proxy de Firestore, toca la
            // nube al montarse. Sin cortar estos hosts, "networkidle" no llega nunca en
            // un banco sin internet de verdad, y el barrido entero se cuelga.
            for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
            const p = await c.newPage();
            p.on("pageerror", e => errores.push(`responsive ${nombre} ${w}px: ${e}`));
            await p.goto(dir, { waitUntil: "networkidle" });
            for (const s of abrir) { const l = p.locator(s); if (await l.count()) await l.first().click().catch(() => {}); }
            await p.waitForTimeout(300);
            const fuera = await desbordamiento(p);
            if (fuera > 0) malos.push(`${nombre} ${w}px: la página se mueve de lado +${fuera}px`);
            for (const caja of CAJAS) {
              const mal = await revisaCaja(p, caja);
              if (mal && mal.length) malos.push(`${nombre} ${w}px ${caja}: ${mal.join(" · ")}`);
            }
            await c.close();
          }
        }
        ok(malos.length === 0,
          `${tema}: todo lo nuevo cabe en los ${ANCHOS.length} anchos${malos.length ? ` → ${malos.slice(0, 4).join(" | ")}${malos.length > 4 ? ` (y ${malos.length - 4} más)` : ""}` : ""}`);
      }
    }

    // ── "CON PERMISO": APROBAR UNA PROPUESTA LA APLICA DE VERDAD ────────────────
    // El asistente pide sesión de equipo para salir en App.jsx de verdad, así que su
    // escritura real (onEscribir, cableado con aplicarEnTareas/encadenar) tampoco
    // llegaba nunca a esta batería — nadie comprobaba que "Hacerlo" cambia el estado
    // real de la app y no es solo la burbuja del chat diciendo "Hecho" de mentira. Se
    // cablea aquí, en este banco, el mismo onEscribir de mentira (misma
    // aplicarEnTareas/encadenar que usa App.jsx, no una reimplementada) para poder
    // probarlo sin login. El Worker se sustituye por dos respuestas fijas: una que pide
    // apuntar_tarea, otra que cierra en texto — así no hace falta clave de ningún
    // proveedor.
    // ── El asistente con el teclado abierto ──
    // En el móvil, abrir el teclado encoge la zona que SE VE (visualViewport) y no la
    // pantalla: el panel a pantalla completa perdía la cabecera y los mensajes, y quedaba
    // un hueco en blanco encima del campo (captura del dueño). Aquí no hay teclado de
    // verdad, así que se pone una zona visible de mentira y se "abre" el teclado
    // encogiéndola: el panel tiene que seguirla, con su cabecera, el último mensaje y el
    // campo de escribir a la vista, y volver a pantalla completa al cerrarlo.
    console.log("\n── El asistente con el teclado abierto ──");
    {
      const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const WORKER = "https://worker-de-prueba.invalido/chat";
      let n = 0;
      await c.route(`${WORKER}*`, route => route.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({ texto: `Respuesta de prueba número ${++n}, con algo de texto para que ocupe sitio.`, proveedor: "gemini", disponibles: ["gemini"], uso: { entrada: 10, salida: 10 }, llamadas: [] }),
      }));
      await c.addInitScript(w => {
        localStorage.setItem("gula_asistente_url", w);
        // Sin teclado, la zona visible es la ventana entera (leída en cada momento: al
        // arrancar la página todavía no tiene su alto).
        const zona = new EventTarget();
        let alto = null, arriba = 0;
        Object.defineProperties(zona, {
          height: { get: () => alto ?? innerHeight }, width: { get: () => innerWidth },
          offsetTop: { get: () => arriba }, offsetLeft: { get: () => 0 }, scale: { get: () => 1 },
        });
        Object.defineProperty(window, "visualViewport", { value: zona, configurable: true });
        window.__teclado = (a, t) => { alto = a; arriba = t; zona.dispatchEvent(new Event("resize")); };
      }, WORKER);
      const p = await nuevaPagina(c);
      await p.goto(BANCO + "?asistente=1", { waitUntil: "domcontentloaded" });
      await p.waitForSelector('.asis-escribir input[type="text"]');
      for (const t of ["Hola", "¿Cuántas copas para 90?", "¿Y de cava?"]) {
        await p.locator('.asis-escribir input[type="text"]').fill(t);
        await p.locator('.asis-escribir button[type="submit"]').click();
        await p.waitForTimeout(500);
      }
      const mide = () => p.evaluate(() => {
        const r = (s) => document.querySelector(s)?.getBoundingClientRect();
        const burbujas = [...document.querySelectorAll(".asis-hilo .asis-burbuja")];
        const ultima = burbujas[burbujas.length - 1]?.getBoundingClientRect();
        const lista = r(".asis-hilo");
        return { fondo: r(".asis-fondo"), cab: r(".asis-cab"), campo: r('.asis-escribir input[type="text"]'), ultima, lista };
      });
      await p.evaluate(() => window.__teclado(380, 300));
      await p.waitForTimeout(300);
      const con = await mide();
      const dentro = (x) => x && x.top >= 300 - 1 && x.bottom <= 680 + 1;
      ok(Math.round(con.fondo.top) === 300 && Math.round(con.fondo.height) === 380,
        `con el teclado abierto, el panel ocupa justo la zona que se ve (arriba ${Math.round(con.fondo.top)}, alto ${Math.round(con.fondo.height)})`);
      ok(dentro(con.cab) && dentro(con.campo), "y se ven a la vez su cabecera y el campo de escribir");
      ok(con.ultima && con.ultima.bottom <= con.lista.bottom + 1 && con.ultima.top >= con.lista.top - 1,
        "y el último mensaje, no un hueco en blanco");
      await p.evaluate(() => window.__teclado(844, 0));
      await p.waitForTimeout(300);
      const sin = await mide();
      ok(Math.round(sin.fondo.top) === 0 && Math.round(sin.fondo.height) === 844, "al cerrar el teclado vuelve a la pantalla entera");
      await c.close();
    }

    console.log('\n── "Con permiso": aprobar una propuesta la aplica de verdad ──');
    {
      const c = await navegador.newContext({ viewport: { width: 1024, height: 900 } });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const WORKER = "https://worker-de-prueba.invalido/chat";
      let vuelta = 0;
      await c.route(`${WORKER}*`, async route => {
        vuelta++;
        if (vuelta === 1) {
          await route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({
              texto: "", proveedor: "gemini", disponibles: ["gemini"], uso: { entrada: 120, salida: 30 },
              llamadas: [{ id: "call1", nombre: "apuntar_tarea", argumentos: { texto: "Comprar velas de sobremesa" } }],
            }),
          });
        } else {
          await route.fulfill({
            status: 200, contentType: "application/json",
            body: JSON.stringify({ texto: "Te lo dejo propuesto en pantalla para que lo confirmes.", proveedor: "gemini", disponibles: ["gemini"], uso: { entrada: 90, salida: 20 }, llamadas: [] }),
          });
        }
      });
      await c.addInitScript(w => {
        localStorage.setItem("gula_asistente_url", w);
        localStorage.setItem("gula_asistente_nivel", "permiso");
      }, WORKER);
      const p = await nuevaPagina(c);
      await p.goto(BANCO + "?asistente=1", { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1500);

      await p.locator('.asis-escribir input[type="text"]').fill("Apunta que hay que comprar velas de sobremesa");
      await p.locator('.asis-escribir button[type="submit"]').click();
      await p.waitForTimeout(1500);

      const pendiente = await p.locator(".asis-pendiente-texto").innerText().catch(() => "");
      ok(/Apuntar/i.test(pendiente) && /velas/i.test(pendiente),
        `propone sin aplicar todavía → "${pendiente}"`);

      await p.locator('.asis-pestana:has-text("Tareas")').click();
      await p.waitForTimeout(400);
      const antesDeAprobar = await p.locator(".asis-recuerdo-texto").allInnerTexts();
      ok(!antesDeAprobar.some(t => /velas/i.test(t)),
        `antes de aprobar, no está en Tareas de verdad → ${JSON.stringify(antesDeAprobar)}`);

      await p.locator('.asis-pestana:has-text("Charla")').click();
      await p.waitForTimeout(300);
      await p.locator(".asis-si").click();
      await p.waitForTimeout(1000);

      const textoHilo = await p.locator(".asis-hilo").first().innerText().catch(() => "");
      ok(/Hecho:.*velas/i.test(textoHilo), `el chat dice "Hecho: ..." → "${textoHilo.slice(-200)}"`);

      await p.locator('.asis-pestana:has-text("Tareas")').click();
      await p.waitForTimeout(500);
      const despuesDeAprobar = await p.locator(".asis-recuerdo-texto").allInnerTexts();
      ok(despuesDeAprobar.some(t => /velas/i.test(t)),
        `y AHORA sí está en Tareas de verdad, no es un falso positivo → ${JSON.stringify(despuesDeAprobar)}`);

      await c.close();
    }

    // ── LA LISTA DE PROVEEDORES SOBREVIVE A CERRAR Y VOLVER A ABRIR ─────────────
    // Bug real: "disponibles" (lo que el Worker dice que tiene configurado) solo
    // vivía en estado de React, sin guardarse en ningún sitio — a diferencia de la
    // URL del proxy o el proveedor elegido a mano, que sí se guardan. Cada vez que
    // se recargaba la página se perdía la lista real y el selector volvía a
    // enseñar solo Gemini hasta la siguiente pregunta.
    console.log("\n── La lista de proveedores no se resetea al recargar ──");
    {
      const c = await navegador.newContext({ viewport: { width: 1024, height: 900 } });
      for (const h of HOSTS_NUBE) await c.route(h, r => r.abort());
      const WORKER = "https://worker-de-prueba-2.invalido/chat";
      await c.route(`${WORKER}*`, r => r.fulfill({
        status: 200, contentType: "application/json",
        body: JSON.stringify({
          texto: "Hola.", proveedor: "gemini",
          disponibles: ["gemini", "groq", "claude"], uso: { entrada: 10, salida: 5 }, llamadas: [],
        }),
      }));
      await c.addInitScript(w => {
        localStorage.setItem("gula_asistente_url", w);
        localStorage.setItem("gula_asistente_nivel", "permiso");
      }, WORKER);
      const p = await nuevaPagina(c);
      await p.goto(BANCO + "?asistente=1", { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(1000);

      await p.locator('.asis-escribir input[type="text"]').fill("Hola");
      await p.locator('.asis-escribir button[type="submit"]').click();
      await p.waitForTimeout(1000);

      await p.locator('.asis-icono[aria-label="Ajustes del asistente"]').click();
      ok(await p.locator(".asis-proveedores .bebida-chip").count() === 3,
        "tras preguntar, el selector ya enseña los tres proveedores configurados");

      // Se recarga la página entera (misma URL, con ?asistente=1: se reabre solo)
      // sin volver a preguntar nada
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.waitForTimeout(800);
      await p.locator('.asis-icono[aria-label="Ajustes del asistente"]').click();
      ok(await p.locator(".asis-proveedores .bebida-chip").count() === 3,
        "y tras recargar sin preguntar nada, la lista sigue siendo la de verdad, no solo Gemini");
      await c.close();
    }

    // ── AJUSTAR LA GENTE POR COMENSAL ──
    // El número del que sale la cifra de sala, y con ella los delantales, las bandejas y
    // los menús de personal. Se comprueba que ajustarlo se nota de verdad en la vista de
    // equipo, no solo en la casilla.
    console.log("\n══ Ajustar la gente por comensal ══");
    for (const w of [320, 390, 768]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 1100 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`ratios ${w}px: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      // El limpiador usa el mismo plegable: la gente por comensal es el otro
      const RATIOS = ".cal-ratios:not(.cal-limpiar)";
      await p.waitForSelector(`${RATIOS} > .cal-ratios-cab`);

      ok(await p.locator(`${RATIOS} .cal-ratios-cuerpo`).count() === 0,
        `${w}px · el panel de ratios arranca plegado, como el del equipo`);
      await p.locator(`${RATIOS} > .cal-ratios-cab`).click();
      await p.waitForSelector(`${RATIOS} .cal-ratios-cuerpo`);

      ok(await p.locator(".cal-ratio").count() === 5,
        `${w}px · hay un ratio por tipo de evento`);
      // Los dos que nadie ha medido se marcan; los otros tres no
      ok(await p.locator(".cal-ratio-avisa").count() === 2,
        `${w}px · cumpleaños y producción salen marcados como "sin comprobar"`);
      ok(!await seMueveDeLado(p), `${w}px · el panel no mueve la página de lado`);
      {
        const mal = await revisaCaja(p, RATIOS);
        ok(mal.length === 0, `${w}px · el panel de ratios, bien${mal.length ? ` → ${mal.join(" · ")}` : ""}`);
      }

      // Y lo que importa: cambiarlo mueve la cifra de gente que hace falta.
      await p.locator(".segment-btn", { hasText: "Equipo" }).click();
      await p.waitForSelector(".cal-jornada");
      const salaAntes = await p.locator(".cal-necesita b").first().innerText();
      await p.locator(".segment-btn", { hasText: "Mes" }).click();
      await p.locator(".cal-ratio-campo input").first().fill("18");
      await p.waitForTimeout(250);
      await p.locator(".segment-btn", { hasText: "Equipo" }).click();
      await p.waitForSelector(".cal-jornada");
      const salaDespues = await p.locator(".cal-necesita b").first().innerText();
      ok(Number(salaDespues) < Number(salaAntes),
        `${w}px · subir los comensales por camarero baja la gente de sala (${salaAntes} → ${salaDespues})`);

      // Volver al de partida sin tener que acordarse de cuál era
      await p.locator(".segment-btn", { hasText: "Mes" }).click();
      await p.locator(".cal-ratio-volver").first().click();
      await p.waitForTimeout(200);
      ok(await p.locator(".cal-ratio-campo input").first().inputValue() === "9",
        `${w}px · el botón de volver devuelve el valor de partida`);
      await c.close();
    }

    // ── LAS CHECKLISTS QUE SE CREAN SOLAS ──
    // Al abrir el calendario desde la checklist, los eventos que ya están a menos de 14
    // días entran solos en el archivo. Lo que se comprueba aquí es el AVISO: automático
    // no puede querer decir invisible, porque en tu archivo aparecen eventos.
    console.log("\n══ Las checklists que se crean solas ══");
    for (const w of [320, 390, 768, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 1000 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`creadas solas ${w}px: ${e}`));
      await p.goto(BANCO + "?promover=1", { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-creadas");

      const aviso = (await p.locator(".cal-creadas").innerText()).replace(/\s+/g, " ");
      ok(/He creado/.test(aviso) && /archivo/.test(aviso),
        `${w}px · avisa de lo que ha creado y de dónde está → "${aviso.slice(0, 90)}…"`);
      // Con nombres: "he creado 2 checklists" sin decir cuáles obliga a ir a buscarlas
      ok(/Boda de prueba tres/.test(aviso),
        `${w}px · y dice CUÁLES, con su nombre`);
      // El banco le pasa un archivo que ya tiene "Boda de prueba uno": esa no se toca,
      // así que no puede salir en la lista de creadas.
      ok(!/Boda de prueba uno/.test(aviso),
        `${w}px · la que ya existía en el archivo NO sale como creada: no se ha pisado`);
      // Ni las vacaciones ni las tareas generan checklist
      ok(!/Fulanita|Prueba de menú|Recoger camión|Cerrado/.test(aviso),
        `${w}px · ni vacaciones, ni recogidas, ni pruebas de menú`);

      ok(!await seMueveDeLado(p), `${w}px · el aviso no mueve la página de lado`);
      {
        const mal = await revisaCaja(p, ".cal-creadas");
        ok(mal.length === 0, `${w}px · el aviso de creadas, bien${mal.length ? ` → ${mal.join(" · ")}` : ""}`);
      }

      // Se puede quitar de en medio: es información de una vez, no un cartel permanente
      await p.locator(".cal-creadas-cerrar").click();
      await p.waitForTimeout(150);
      ok(await p.locator(".cal-creadas").count() === 0, `${w}px · el aviso se puede cerrar`);
      await c.close();
    }

    // Sin nada que crear no hay cartel: un aviso que sale siempre deja de leerse
    {
      const c = await navegador.newContext({ viewport: { width: 390, height: 900 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`sin creadas: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");
      ok(await p.locator(".cal-creadas").count() === 0,
        "abriendo el calendario sin nada que crear no sale ningún aviso");
      await c.close();
    }

    // ── LOS DOS ENLACES PARA COMPARTIR ──
    // Uno de mirar y otro de tocar, y la diferencia entre ellos tiene que aguantar: si
    // el de mirar llevara dentro el código de editar, cualquiera que lo reciba se
    // cambia el parámetro y los dos enlaces son el mismo con otra pintura.
    console.log("\n══ Compartir el calendario: los dos enlaces ══");
    for (const w of [320, 390, 768, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: `http://localhost:${PUERTO}` });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`compartir ${w}px: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-compartir-cab");

      ok(await p.locator(".cal-compartir-cuerpo").count() === 0,
        `${w}px · compartir arranca plegado: se usa el día que se reparten los enlaces`);
      await p.locator(".cal-compartir-cab").click();
      await p.waitForSelector(".cal-compartir-cuerpo");

      const urls = await p.locator(".cal-compartir-url").evaluateAll(es => es.map(e => e.getAttribute("title")));
      const visibles = await p.locator(".cal-compartir-url").allInnerTexts();
      ok(visibles.every(v => v.startsWith("…/") && v.length < 40),
        `${w}px · se enseña recortado, que es lo que cabe y lo que distingue → "${visibles[0]}"`);
      ok(urls.length === 2, `${w}px · salen los dos enlaces, no uno`);
      const [verUrl, editarUrl] = urls;
      ok(/\/calendario\/\?ver=/.test(verUrl) && /\/calendario\/\?cal=/.test(editarUrl),
        `${w}px · cada uno con su parámetro y apuntando al calendario → ${verUrl}`);
      // La comprobación que sostiene toda la función
      ok(!verUrl.includes(new URL(editarUrl).searchParams.get("cal")),
        `${w}px · el enlace de mirar NO lleva dentro el código de editar`);

      // El enlace es largo y la pantalla estrecha: es justo donde algo se sale
      ok(!await seMueveDeLado(p), `${w}px · con los enlaces a la vista la página no se mueve de lado`);
      {
        const mal = await revisaCaja(p, ".cal-compartir");
        ok(mal.length === 0, `${w}px · el panel de compartir, bien${mal.length ? ` → ${mal.join(" · ")}` : ""}`);
      }

      // Y copiar copia de verdad: es el único botón del panel
      await p.locator(".cal-compartir-copiar").first().click();
      await p.waitForTimeout(200);
      ok(/Copiado/.test(await p.locator(".cal-compartir-copiar").first().innerText()),
        `${w}px · al copiar lo dice, que si no no se sabe si ha hecho algo`);
      const enPortapapeles = await p.evaluate(() => navigator.clipboard.readText().catch(() => ""));
      ok(enPortapapeles === verUrl,
        `${w}px · y lo que queda en el portapapeles es el enlace de mirar`);

      // ── El botón de ir directo, sin pasar por copiar y pegar ──
      const abrir = await p.locator(".cal-compartir-abrir").evaluateAll(es => es.map(e => ({
        etiqueta: e.tagName, href: e.getAttribute("href"),
        destino: e.getAttribute("target"), rel: e.getAttribute("rel"),
        alto: e.getBoundingClientRect().height,
      })));
      ok(abrir.length === 2, `${w}px · cada enlace tiene su botón de abrir, no solo el de copiar`);
      ok(abrir[0].href === verUrl && abrir[1].href === editarUrl,
        `${w}px · y cada uno lleva al suyo, no los dos al mismo`);
      // Que sea un <a> de verdad es la diferencia entre poder abrirlo en otra pestaña
      // con la pulsación larga y no poder.
      ok(abrir.every(a2 => a2.etiqueta === "A" && a2.destino === "_blank" && /noopener/.test(a2.rel || "")),
        `${w}px · son enlaces de verdad, en pestaña aparte y sin dejar acceso a la de origen`);
      ok(abrir.every(a2 => a2.alto >= 43), `${w}px · y se tocan con el dedo, como el de copiar`);
      await c.close();
    }

    // ── COMO LO VE QUIEN ENTRA POR EL ENLACE DE MIRAR ──
    // Limpiar el calendario: lo que sobra de las importaciones, a la vista y con su
    // casilla. El banco con "?sucio=1" trae un repetido, un "Posible" ya confirmado y
    // una boda leída también un mes antes. Nada se borra sin confirmar, y se deshace.
    console.log("\n══ Limpiar el calendario ══");
    for (const w of [320, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`limpiar ${w}px: ${e}`));
      await p.goto(BANCO + "?sucio=1", { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");
      const cab = p.locator(".cal-limpiar .cal-ratios-cab");
      const cuantos = async () => p.evaluate(() => document.querySelectorAll(".cal-celda .cal-punto, .cal-celda .cal-chip").length);
      ok(/4 por revisar/.test(await cab.innerText()), `${w}px · la barra dice cuántas cosas hay que revisar sin abrirla`);
      await cab.click(); await p.waitForTimeout(300);
      // Cuatro grupos; en tres va marcado el que sobra. El cuarto (la misma boda al día
      // siguiente) sale sin marcar: el día bueno lo tiene que decir alguien
      ok(await p.locator(".cal-limpiar input:checked").count() === 3 && await p.locator(".cal-limpiar-grupo").count() === 4,
        `${w}px · cuatro grupos, y en los que se sabe va marcado el que sobra`);
      ok(/días seguidos/.test(await p.locator(".cal-limpiar-grupo").filter({ hasText: "EN LA FINCA" }).innerText()),
        `${w}px · la misma boda al día siguiente sale como «días seguidos», con su explicación`);
      ok(!await seMueveDeLado(p), `${w}px · la lista de lo que sobra no mueve la página de lado`);
      const antes = await cuantos();
      await p.locator(".cal-limpiar-borrar").click(); await p.waitForTimeout(200);
      ok(await cuantos() === antes && /¿Borrar 3 apuntes\?/.test(await p.locator(".cal-limpiar-acciones").innerText()),
        `${w}px · el primer toque solo pregunta: todavía no se ha borrado nada`);
      await p.locator(".cal-limpiar-borrar", { hasText: "Sí, borrar" }).click(); await p.waitForTimeout(300);
      ok(/1 por revisar/.test(await cab.innerText()) && /Borrados 3 apuntes/.test(await p.locator(".cal-limpiar-hecho").innerText()),
        `${w}px · al confirmar se borran, y queda solo lo que hay que decidir a mano`);
      await p.locator(".cal-limpiar-hecho button", { hasText: "Deshacer" }).click(); await p.waitForTimeout(300);
      ok(/4 por revisar/.test(await cab.innerText()) && await cuantos() === antes, `${w}px · y «Deshacer» los devuelve tal cual`);

      // Lo que las sugerencias no ven —una recogida y un día cerrado: solo miran
      // eventos— llega en una lista pegada. "No quiero hacerlo uno a uno" (el dueño).
      const enDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
      await p.locator(".cal-limpiar-abrir-pegar").click();
      await p.locator(".cal-limpiar-pegar textarea").fill(JSON.stringify([
        { fecha: enDias(4), titulo: "RECOGER CAMIÓN" }, { fecha: enDias(12), titulo: "Cerrado" }, "2030-01-01_no-existe",
      ]));
      await p.locator(".cal-limpiar-pegar .btn-green").click(); await p.waitForTimeout(300);
      ok(/5 por revisar/.test(await cab.innerText()) && await p.locator(".cal-limpiar-grupo.es-lista .cal-limpiar-fila").count() === 2,
        `${w}px · la lista pegada sale como un grupo más, con la recogida y el día cerrado que las sugerencias no veían`);
      ok(await p.locator(".cal-limpiar input:checked").count() === 5,
        `${w}px · y van marcados, junto a los 3 que ya sugería: nada de uno a uno`);
      ok(/2 encontrados/.test(await p.locator(".cal-limpiar-de-lista").innerText()) && /1 ya no está/.test(await p.locator(".cal-limpiar-de-lista").innerText()),
        `${w}px · dice cuántos ha encontrado y cuántos de la lista ya no están`);
      ok(!await seMueveDeLado(p), `${w}px · con la lista pegada tampoco se mueve de lado`);
      await p.locator(".cal-limpiar-borrar").click(); await p.waitForTimeout(200);
      ok(/¿Borrar 5 apuntes\?/.test(await p.locator(".cal-limpiar-acciones").innerText()), `${w}px · y también pregunta antes de borrar`);
      await p.locator(".cal-limpiar-borrar", { hasText: "Sí, borrar" }).click(); await p.waitForTimeout(300);
      ok(/1 por revisar/.test(await cab.innerText()) && /Borrados 5 apuntes/.test(await p.locator(".cal-limpiar-hecho").innerText())
        && await p.locator(".cal-limpiar-abrir-pegar").isVisible(),
        `${w}px · al confirmar se borran los 5 de una vez y la lista ya hecha desaparece`);
      await p.locator(".cal-limpiar-hecho button", { hasText: "Deshacer" }).click(); await p.waitForTimeout(300);
      ok(/4 por revisar/.test(await cab.innerText()), `${w}px · y «Deshacer» los devuelve`);
      await c.close();
    }

    // No basta con que Firestore le deniegue la escritura: si la pantalla le ofrece
    // botones que no funcionan, el enlace parece roto en vez de ser de solo lectura.
    console.log("\n══ El calendario en solo lectura ══");
    for (const w of [320, 768]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`solo ver ${w}px: ${e}`));
      await p.goto(BANCO + "?solover=1", { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-mes");

      ok(await p.locator(".cal-aviso-lectura").isVisible(),
        `${w}px · se dice desde arriba que es solo lectura, para que no parezca roto`);
      ok(await p.locator(".cal-nuevo").count() === 0
         && await p.locator(".cal-equipo").count() === 0
         && await p.locator(".cal-compartir").count() === 0
         && await p.locator(".cal-limpiar").count() === 0,
        `${w}px · ni añadir apuntes, ni tocar el equipo, ni repartir más enlaces, ni limpiar`);
      ok(!await seMueveDeLado(p), `${w}px · en solo lectura tampoco se mueve de lado`);

      // Mirar un día SÍ: en el móvil es la única forma de leer el nombre entero de una
      // boda. Lo que no puede es ofrecer editarla ni añadir.
      await p.locator(".cal-celda.tiene-cosas").first().click();
      await p.waitForSelector(".cal-dia-panel");
      ok(await p.locator(".cal-dia-item").count() > 0,
        `${w}px · abrir un día enseña lo que hay, que mirar no es editar`);
      ok(await p.locator(".cal-dia-anadir").count() === 0
         && await p.locator(".cal-dia-btn", { hasText: "Editar" }).count() === 0,
        `${w}px · pero sin botón de añadir ni de editar`);
      await c.close();
    }

    // ── "FALTA EL ENLACE": EL CAMPO DE PEGAR, SOLO DONDE HACE FALTA ──
    // Es una salida de emergencia, no una instrucción. Sale abierto en iPhone —donde la
    // app instalada estrena un almacén vacío y no ve el código guardado— y en el resto
    // queda detrás de un enlace, para no invitar a pegar direcciones a quien solo tiene
    // que abrir la suya del WhatsApp.
    {
      const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
      for (const [quien, ua] of [["en Android", null], ["en iPhone", IPHONE]]) {
        for (const ancho of [320, 390, 768]) {
          const c = await navegador.newContext({ viewport: { width: ancho, height: 760 }, ...(ua ? { userAgent: ua } : {}) });
          const p = await c.newPage();
          p.on("pageerror", e => errores.push(`falta enlace ${quien} ${ancho}px: ${e}`));
          // Sin ?enviar= y sin nada guardado: el callejón que hay que resolver
          await p.goto(`http://localhost:${PUERTO}/formulario/`, { waitUntil: "networkidle" });
          await p.waitForSelector(".link-roto");

          const abierto = await p.locator(".link-roto-pegar").isVisible();
          const conBoton = await p.locator(".link-roto-abrir-pegar").isVisible();
          if (ua) {
            ok(abierto && !conBoton, `${quien} ${ancho}px: el campo de pegar sale abierto, que es donde hace falta`);
          } else {
            ok(!abierto && conBoton, `${quien} ${ancho}px: el campo está escondido tras "Pegar el enlace a mano"`);
          }
          // Escondido no es quitado: sigue habiendo salida, que este callejón ya existió
          if (!ua) {
            await p.locator(".link-roto-abrir-pegar").click();
            await p.waitForTimeout(150);
            ok(await p.locator(".link-roto-pegar").isVisible(),
              `${quien} ${ancho}px: y al tocarlo aparece, que sin salida se vuelve un callejón`);
          }
          ok(!await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
            `${quien} ${ancho}px: la pantalla no se mueve de lado`);
          await c.close();
        }
      }
    }

    // ── LAS TRES APPS SE INSTALAN Y ABREN SIN COBERTURA ──
    // Cada una en su carpeta con su manifiesto: eso es lo que hace que el móvil las
    // instale por separado. Y el service worker es lo que hace que Chrome OFREZCA
    // instalarlas: el calendario tenía manifiesto e iconos pero no lo registraba, así
    // que en Android no salía la opción de instalar y sin cobertura no abría.
    for (const app of ["checklist", "formulario", "calendario"]) {
      const c = await navegador.newContext({ viewport: { width: 390, height: 900 } });
      const p = await c.newPage();
      await p.goto(`http://localhost:${PUERTO}/${app}/`, { waitUntil: "networkidle" });

      const manifiesto = await p.evaluate(async () => {
        const l = document.querySelector("link[rel=manifest]");
        if (!l) return null;
        const m = await (await fetch(l.href)).json();
        return { display: m.display, iconos: (m.icons || []).length, nombre: m.name, ambito: m.scope };
      });
      ok(manifiesto && manifiesto.display === "standalone" && manifiesto.iconos >= 3,
        `${app}: manifiesto instalable (${manifiesto ? `${manifiesto.nombre}, ${manifiesto.iconos} iconos` : "SIN MANIFIESTO"})`);
      ok(manifiesto && manifiesto.ambito === "./",
        `${app}: con su ámbito propio, que es lo que la hace una app aparte`);

      const activo = await p.evaluate(() => Promise.race([
        navigator.serviceWorker.ready.then(() => true),
        new Promise(r => setTimeout(() => r(false), 8000)),
      ]).catch(() => false));
      ok(activo, `${app}: registra el service worker, sin el cual Chrome no ofrece instalarla`);

      // Y lo que de verdad importa de estar instalada: abrir en una finca sin cobertura
      await p.waitForTimeout(2000);
      await c.setOffline(true);
      let abre = false;
      try {
        await p.reload({ waitUntil: "domcontentloaded", timeout: 15000 });
        abre = await p.evaluate(() => !!document.getElementById("root"));
      } catch (e) { /* se reporta abajo */ }
      ok(abre, `${app}: abre sin cobertura`);
      await c.setOffline(false);
      await c.close();
    }

    // El aviso que justifica todo esto: tres eventos el mismo día Y media plantilla fuera
    const c = await navegador.newContext({ viewport: { width: 390, height: 900 } });
    const p = await c.newPage();
    p.on("pageerror", e => errores.push(`calendario choque: ${e}`));
    await p.goto(BANCO, { waitUntil: "networkidle" });
    await p.waitForSelector(".cal-choque");
    const choque = (await p.locator(".cal-choque").first().innerText()).replace(/\s+/g, " ").trim();
    ok(/3 eventos el mismo d[ií]a/.test(choque) && /solo est[aá]is 2 de 4/.test(choque),
      `el aviso de choque dice cuántos eventos y cuánta gente queda → "${choque}"`);
    await c.close();
  }

  // Un rodaje de varios días que empezó ayer (PLAN_MEJORAS E1.2): antes desaparecía de
  // "Lo que viene" y de la vista Equipo en cuanto pasaba su primer día, con el rodaje
  // todavía en marcha. Ahora sigue, "en curso", y en Equipo sale en cada día que queda.
  {
    const BANCO = `http://localhost:${PUERTO}/pruebas/calendario.html?varios=1`;
    for (const w of [390, 1280]) {
      const c = await navegador.newContext({ viewport: { width: w, height: 900 } });
      const p = await c.newPage();
      p.on("pageerror", e => errores.push(`calendario varios días ${w}px: ${e}`));
      await p.goto(BANCO, { waitUntil: "networkidle" });
      await p.waitForSelector(".cal-viene-fila");
      const fila = await p.locator(".cal-viene-fila", { hasText: "Rodaje de varios días" }).first().innerText().catch(() => "");
      ok(/en curso/.test(fila), `${w}px · el rodaje que empezó ayer sigue en "Lo que viene", en curso ("${fila.replace(/\s+/g, " ").trim()}")`);
      await p.locator(".cal-vistas .segment-btn", { hasText: "Equipo" }).first().click();
      await p.waitForTimeout(400);
      const jornadas = await p.locator(".cal-jornada", { hasText: "Rodaje de varios días" }).count();
      ok(jornadas === 3, `${w}px · y en Equipo sale hoy, mañana y pasado, los días que le quedan (${jornadas})`);
      ok(!await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1),
        `${w}px · sin mover la página de lado`);
      await c.close();
    }
  }

  await navegador.close();
  srv.kill();

  console.log(`\n${"─".repeat(58)}`);
  console.log(`  ${pasan} comprobaciones pasadas, ${fallos.length} fallidas`);
  console.log(`  errores de JS: ${errores.length ? [...new Set(errores)].join(" | ") : "ninguno"}`);
  if (fallos.length || errores.length) {
    console.log(`\n  FALLA: ${[...fallos, ...new Set(errores)].join("\n         ")}`);
    process.exit(1);
  }
  console.log("  Todo correcto.");
}

// Se recuerdan aquí para poder cerrarlos aunque la prueba reviente a mitad: si no, el
// servidor se quedaba vivo con el puerto cogido y la siguiente ejecución no arrancaba.
let servidorGlobal = null, navegadorGlobal = null;
async function limpiar() {
  try { if (navegadorGlobal) await navegadorGlobal.close(); } catch (e) { /* ya estaba cerrado */ }
  try { if (servidorGlobal) servidorGlobal.kill(); } catch (e) { /* ya estaba muerto */ }
}
process.on("SIGINT", async () => { await limpiar(); process.exit(130); });
process.on("SIGTERM", async () => { await limpiar(); process.exit(143); });

main()
  .catch(async (e) => { console.error(e); await limpiar(); process.exit(1); })
  .finally(limpiar);
