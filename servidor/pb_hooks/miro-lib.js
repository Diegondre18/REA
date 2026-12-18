// Importar un tablero de Miro a un tablero libre del Cerebro (una sola vez).
// La clave de Miro llega en la petición, se usa solo durante la importación y no se guarda en ninguna parte.
const API = $os.getenv("LAP_MIRO_API") || "https://api.miro.com";

function pedir(token, path) {
  const url = /^https?:/.test(path) ? path : API + path;
  const res = $http.send({ url, method: "GET", headers: { authorization: "Bearer " + token, accept: "application/json" }, timeout: 30 });
  const j = res.json || {};
  if (res.statusCode === 401) throw new BadRequestError("Miro no aceptó la clave. Revisa que la copiaste completa y que la app está instalada en el equipo de ese tablero.");
  if (res.statusCode === 403) throw new BadRequestError("La clave no tiene permiso para leer ese tablero. Instala la app en el equipo de Miro donde está el tablero, con el permiso «boards:read».");
  if (res.statusCode === 404) throw new BadRequestError("Miro no encontró ese tablero. Revisa el enlace.");
  if (res.statusCode === 429) throw new BadRequestError("Miro pidió esperar un momento. Intenta de nuevo en un minuto.");
  if (res.statusCode < 200 || res.statusCode >= 300) throw new BadRequestError("Miro respondió con un error (" + res.statusCode + "): " + (j.message || ""));
  return j;
}
function todos(token, path) {
  const out = [];
  let cursor = "";
  for (let i = 0; i < 200; i++) {
    const j = pedir(token, path + (path.indexOf("?") >= 0 ? "&" : "?") + "limit=50" + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
    (j.data || []).forEach((x) => out.push(x));
    cursor = j.cursor || "";
    if (!cursor) break;
  }
  return out;
}

// Texto plano a partir del HTML de Miro.
function plano(html) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h\d)>/gi, "\n").replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n").trim().slice(0, 20000);
}

// Colores: notas (nombres de Miro) y tinta (hex → el más cercano de la paleta del Cerebro).
const NOTA = {
  gray: "blanco", light_yellow: "amarillo", yellow: "amarillo", orange: "naranja", light_green: "verde", green: "verde", dark_green: "verde",
  cyan: "azul", light_pink: "rosado", pink: "rosado", violet: "rosado", red: "rosado", light_blue: "azul", blue: "azul", dark_blue: "azul", black: "blanco",
};
const INK = { tinta: [26, 26, 26], rojo: [229, 72, 77], naranja: [247, 107, 21], amarillo: [245, 184, 0], verde: [48, 164, 108], azul: [0, 144, 255], morado: [142, 78, 198], gris: [139, 141, 152], blanco: [255, 255, 255] };
function tinta(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "tinta";
  const n = parseInt(m[1], 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  let mejor = "tinta", d0 = 1e9;
  for (const k in INK) { const v = INK[k]; const d = (v[0] - c[0]) ** 2 + (v[1] - c[1]) ** 2 + (v[2] - c[2]) ** 2; if (d < d0) { d0 = d; mejor = k; } }
  return mejor;
}
const FORMA = { rectangle: "rect", round_rectangle: "rect", flow_chart_process: "rect", circle: "elipse", flow_chart_connector: "elipse", triangle: "triangulo", rhombus: "rombo", flow_chart_decision: "rombo" };

// Colores de las notas de Miro (nombre → color exacto).
const NOTA_HEX = {
  gray: "#f5f6f8", light_yellow: "#fff9b1", yellow: "#f5d128", orange: "#ff9d48", light_green: "#d5f692", green: "#c9df56",
  dark_green: "#93d275", cyan: "#67c6c0", light_pink: "#ffcee0", pink: "#ea94bb", violet: "#c6a2d2", red: "#f0939d",
  light_blue: "#a6ccf5", blue: "#6cd8fa", dark_blue: "#9ea9ff", black: "#1a1a1a",
};
const FUENTES = {
  arial: "Arial, sans-serif", open_sans: "'Open Sans', Arial, sans-serif", roboto: "Roboto, Arial, sans-serif", montserrat: "Montserrat, Arial, sans-serif",
  times_new_roman: "'Times New Roman', serif", georgia: "Georgia, serif", noto_sans: "'Noto Sans', Arial, sans-serif", plex_sans: "'IBM Plex Sans', Arial, sans-serif",
  plex_serif: "'IBM Plex Serif', Georgia, serif", plex_mono: "'IBM Plex Mono', monospace", lato: "Lato, Arial, sans-serif", raleway: "Raleway, Arial, sans-serif",
  pt_sans: "'PT Sans', Arial, sans-serif", pt_serif: "'PT Serif', Georgia, serif", source_sans_pro: "'Source Sans Pro', Arial, sans-serif", caveat: "Caveat, cursive",
};
const hexOk = (v) => (/^#[0-9a-f]{3,8}$/i.test(String(v || "").trim()) ? String(v).trim() : "");
// Tamaño de letra de una nota de Miro: allá se ajusta solo al texto; se calcula para que quepa en la nota.
function letraNota(texto, w, h) {
  const n = Math.max(1, String(texto || "").length);
  const area = Math.max(1, (w * 0.86) * (h * 0.86));
  const fs = Math.sqrt(area / (n * 0.62 * 1.3));
  return Math.max(8, Math.min(fs, h * 0.3, w * 0.22));
}

// Clave de Miro guardada en el servidor (la guardan Dirección, Gestión o Administración).
function filaClave(app) { try { return app.findFirstRecordByFilter("miro_config", "id != ''"); } catch (e) { return null; } }
function claveGuardada(app) { const r = filaClave(app); return r ? r.getString("token") : ""; }
function puedeClave(u) {
  const rol = u.getString("role");
  if (rol === "director" || rol === "maestro") return true;
  const a = u.getStringSlice ? u.getStringSlice("areas") : [];
  return a.indexOf("administracion") >= 0 || a.indexOf("gestion") >= 0;
}
function estadoClave(e) { const r = filaClave(e.app); return e.json(200, { guardada: !!(r && r.getString("token")), desde: r ? r.getString("updated") : "", puede: puedeClave(e.auth) }); }
function guardarClave(e) {
  if (!puedeClave(e.auth)) throw new ForbiddenError("Solo Dirección, Gestión o Administración pueden guardar la clave de Miro.");
  const t = String((e.requestInfo().body || {}).token || "").trim();
  if (!t) throw new BadRequestError("Falta la clave.");
  pedir(t, "/v2/boards?limit=1"); // comprueba que Miro la acepte
  let r = filaClave(e.app);
  if (!r) r = new Record(e.app.findCollectionByNameOrId("miro_config"));
  r.set("token", t); r.set("por", e.auth.id);
  e.app.save(r);
  return e.json(200, { guardada: true });
}
function quitarClave(e) {
  if (!puedeClave(e.auth)) throw new ForbiddenError("Solo Dirección, Gestión o Administración pueden quitar la clave de Miro.");
  const r = filaClave(e.app); if (r) e.app.delete(r);
  return e.json(200, { guardada: false });
}

function boardId(txt) {
  const s = String(txt || "").trim();
  const m = /board\/([^/?#]+)/.exec(s);
  return decodeURIComponent(m ? m[1] : s).replace(/\/$/, "");
}

function importar(e) {
  const b = e.requestInfo().body || {};
  const token = String(b.token || "").trim() || claveGuardada(e.app);
  const id = boardId(b.tablero);
  if (!token) throw new BadRequestError("Falta la clave de Miro. Escríbela o guárdala en el Cerebro (la puede guardar Dirección, Gestión o Administración).");
  if (!id) throw new BadRequestError("Falta el enlace del tablero de Miro.");
  const app = e.app, me = e.auth.id;

  const tablero = pedir(token, "/v2/boards/" + encodeURIComponent(id));
  const items = todos(token, "/v2/boards/" + encodeURIComponent(id) + "/items");
  let conectores = [];
  try { conectores = todos(token, "/v2/boards/" + encodeURIComponent(id) + "/connectors"); } catch (err) { conectores = []; }
  if (items.length > 3000) throw new BadRequestError("El tablero tiene " + items.length + " elementos; el máximo para importar es 3000.");

  // Cajas en coordenadas absolutas (Miro da el centro; dentro de un marco, relativo a su esquina).
  const porId = {};
  items.forEach((it) => { porId[it.id] = it; });
  // Padres que no vinieron en la lista (p. ej. un marco): se piden uno por uno para ubicar bien a sus hijos.
  let pedidos = 0;
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    const faltan = [...new Set(items.filter((it) => it.parent && it.parent.id && !porId[it.parent.id]).map((it) => it.parent.id))];
    if (!faltan.length) break;
    for (const pidM of faltan.slice(0, 100)) {
      try { const x = pedir(token, "/v2/boards/" + encodeURIComponent(id) + "/items/" + encodeURIComponent(pidM)); if (x && x.id) { porId[x.id] = x; items.push(x); pedidos++; } } catch (err) { porId[pidM] = null; }
    }
  }
  const caja = {};
  let huerfanos = 0;
  function cajaDe(it, prof) {
    if (caja[it.id]) return caja[it.id];
    const g = it.geometry || {}, p = it.position || {};
    let w = Number(g.width) || 0, h = Number(g.height) || 0;
    if (it.type === "sticky_note") { if (!w) w = 200; if (!h) h = (it.data && it.data.shape === "rectangle") ? Math.round(w * 0.6) : w; }
    if (!w) w = 200; if (!h) h = it.type === "text" ? Math.max(40, Math.round(w * 0.25)) : Math.round(w * 0.75);
    let cx = Number(p.x) || 0, cy = Number(p.y) || 0;
    // Dentro de un marco, Miro da la posición relativa a la esquina del marco.
    const padre = it.parent && porId[it.parent.id];
    if (padre && (prof || 0) < 6 && p.relativeTo !== "canvas_center") { const pc = cajaDe(padre, (prof || 0) + 1); cx += pc.x; cy += pc.y; }
    else if (it.parent && it.parent.id && !padre) huerfanos++;
    const c = { x: cx - w / 2, y: cy - h / 2, w, h };
    caja[it.id] = c;
    return c;
  }
  items.forEach((it) => cajaDe(it, 0));
  // Lo que está dentro de una tabla de Miro llega sin posición (0,0) y sin marco: la API de Miro no dice en qué
  // celda va. No se pone (se amontonaría); la tabla queda como un recuadro para pegarle su imagen.
  const hayTablas = items.some((it) => it.type === "table");
  const sinLugar = (it) => hayTablas && it.type !== "table" && !(it.parent && it.parent.id) && it.position && Number(it.position.x) === 0 && Number(it.position.y) === 0;
  const enTablas = items.filter(sinLugar).length;
  for (const it of items) if (sinLugar(it) || it.type === "table_text") delete caja[it.id];
  const xs = Object.keys(caja).map((k) => caja[k].x), ys = Object.keys(caja).map((k) => caja[k].y);
  const mx = xs.length ? Math.min.apply(null, xs) : 0, my = ys.length ? Math.min.apply(null, ys) : 0;
  // Réplica exacta: el tablero queda con las mismas medidas que en Miro (cada texto lleva su tamaño de letra).
  // Solo si se pide otro tamaño se escala todo, letras y bordes incluidos.
  let k = b.escala && Number(b.escala) > 0 ? Number(b.escala) : 1;
  k = Math.min(2, Math.max(0.02, k));
  for (const id in caja) { const c = caja[id]; c.x = (c.x - mx) * k + 80; c.y = (c.y - my) * k + 80; c.w *= k; c.h *= k; }
  // Bandeja: lo que estaba dentro de las tablas (sin ubicación) queda ordenado en una cuadrícula a la derecha,
  // para arrastrar cada cosa a su celda.
  const bandejaItems = items.filter((it) => sinLugar(it) && it.type !== "table_text" && it.type !== "preview");
  let bandeja = null;
  if (bandejaItems.length) {
    const ks = Object.keys(caja);
    const x0b = (ks.length ? Math.max.apply(null, ks.map((i) => caja[i].x + caja[i].w)) : 0) + 400 * k;
    const y0b = ks.length ? Math.min.apply(null, ks.map((i) => caja[i].y)) : 80;
    const celda = 320 * k, porFila = Math.max(4, Math.ceil(Math.sqrt(bandejaItems.length)));
    bandejaItems.forEach((it, i) => {
      const g = it.geometry || {};
      let w = (Number(g.width) || 200) * k, h = (Number(g.height) || (it.type === "text" ? 50 : 150)) * k;
      const f = Math.min(1, (celda * 0.85) / w, (celda * 0.85) / h);
      w *= f; h *= f;
      const cx = x0b + (i % porFila) * celda + celda / 2, cy = y0b + 60 * k + Math.floor(i / porFila) * celda + celda / 2;
      caja[it.id] = { x: cx - w / 2, y: cy - h / 2, w, h };
    });
    bandeja = { x: x0b - 20 * k, y: y0b, w: porFila * celda + 40 * k, h: Math.ceil(bandejaItems.length / porFila) * celda + 100 * k };
  }
  const ox = 0, oy = 0;
  const absX = (v) => (Number(v) - mx) * k + 80, absY = (v) => (Number(v) - my) * k + 80;
  const R = (n) => Math.round(n * 10) / 10;

  // Libreta nueva.
  const libretas = app.findCollectionByNameOrId("libretas");
  const lib = new Record(libretas);
  lib.set("owner", me);
  lib.set("titulo", String(b.titulo || tablero.name || "Tablero de Miro").slice(0, 120));
  lib.set("icono", "🧩");
  lib.set("tipo", "tablero");
  app.save(lib);

  const col = app.findCollectionByNameOrId("libreta_items");
  const capa = { frame: 0, table: 0.5, image: 1, shape: 2, card: 3, sticky_note: 3, app_card: 3, text: 4 };
  const orden = items.slice().sort((a, c) => (capa[a.type] == null ? 3 : capa[a.type]) - (capa[c.type] == null ? 3 : capa[c.type]));
  const res = { libreta: lib.id, enTablas, creados: 0, omitidos: {}, imagenesFallidas: 0, escala: Math.round(k * 1000) / 1000, huerfanos, padresPedidos: pedidos,
    // Diagnóstico sin textos ni imágenes: solo tipo, posición, tamaño y marco de cada elemento.
    diagnostico: items.slice(0, 3000).map((it) => ({ id: it.id, t: it.type, p: it.position || null, g: it.geometry || null, padre: it.parent ? it.parent.id : "", padreOk: !!(it.parent && porId[it.parent.id]),
      caja: caja[it.id] ? { x: R(caja[it.id].x), y: R(caja[it.id].y), w: R(caja[it.id].w), h: R(caja[it.id].h) } : null, fs: (it.style || {}).fontSize || "", llaves: Object.keys(it).join(",") })) };
  const omitir = (t) => { res.omitidos[t] = (res.omitidos[t] || 0) + 1; };
  let z = 1;
  function nuevo(tipo, c, extra) {
    const r = new Record(col);
    r.set("libreta", lib.id); r.set("tipo", tipo); r.set("by", me);
    r.set("x", R(c.x - ox)); r.set("y", R(c.y - oy)); r.set("w", R(Math.max(c.w, 10))); r.set("h", R(Math.max(c.h, 10))); r.set("z", z++);
    for (const k in extra) r.set(k, extra[k]);
    return r;
  }
  // Estilo exacto de cada elemento (lo dibuja el tablero tal cual): letra, colores, alineación y rotación.
  const R2 = (n) => Math.round(n * 100) / 100;
  const rot = (it) => { const r = Number((it.geometry || {}).rotation) || 0; return r ? R2(r) : 0; };
  const letra = (v, def) => { const n = parseFloat(v); return R2((n > 0 ? n : def) * k); };
  const fuente = (st) => FUENTES[String(st.fontFamily || "").toLowerCase()] || "";
  let nTabla = 0;
  if (bandeja) app.save(nuevo("marco", bandeja, { texto: "Lo que estaba dentro de las tablas de Miro: arrástralo a su celda", forma: { st: { bg: "#f7f7f9", tfs: R2(Math.max(14, 22 * k)) } } }));
  for (const it of orden) {
    const c = caja[it.id], d = it.data || {}, st = it.style || {};
    if (!c) continue; // dentro de una tabla: ya contado
    try {
      if (it.type === "table") {
        nTabla++;
        app.save(nuevo("tabla", c, { texto: "Tabla " + nTabla + " de Miro", forma: { cols: [1, 1, 1, 1], rows: [1, 1, 1, 1], head: true, celdas: { "0-0": { t: "Tabla " + nTabla + " de Miro" } } } }));
        res.tablas = (res.tablas || 0) + 1; res.creados++;
        continue;
      }
      if (it.type === "sticky_note") {
        const texto = plano(d.content), bg = NOTA_HEX[st.fillColor] || hexOk(st.fillColor) || NOTA_HEX.light_yellow;
        app.save(nuevo("nota", c, { texto, color: NOTA[st.fillColor] || "amarillo", forma: { st: { bg, fs: R2(letraNota(texto, c.w, c.h)), ta: st.textAlign || "center", va: st.textAlignVertical || "middle", col: st.fillColor === "black" ? "#ffffff" : "#1a1a1a", rot: rot(it) } } }));
      } else if (it.type === "text") {
        const bg = hexOk(st.fillColor) && Number(st.fillOpacity == null ? 1 : st.fillOpacity) > 0 ? st.fillColor : "";
        const negrita = /^\s*(<p>)?\s*<(strong|b)>/i.test(String(d.content || ""));
        app.save(nuevo("texto", c, { texto: plano(d.content), color: "", forma: { st: { fs: letra(st.fontSize, 14), col: hexOk(st.color) || "#1a1a1a", ta: st.textAlign || "left", ff: fuente(st), fw: negrita ? 700 : 0, bg, rot: rot(it),
          // En Miro cabe en una línea: aquí no se parte aunque la letra sea un poco más ancha.
          nw: c.h < letra(st.fontSize, 14) * 1.9 && String(d.content || "").split(/<\/p>|<br/i).filter((x) => x.replace(/<[^>]+>/g, "").trim()).length <= 1 } } }));
      } else if (it.type === "frame") {
        app.save(nuevo("marco", c, { texto: plano(d.title) || "Marco", forma: { st: { bg: hexOk(st.fillColor) || "#ffffff", tfs: R2(Math.max(10, 14 * k)) } } }));
      } else if (it.type === "card" || it.type === "app_card") {
        const t = [plano(d.title), plano(d.description)].filter(Boolean).join("\n\n");
        app.save(nuevo("nota", c, { texto: t, color: "blanco", forma: { st: { bg: "#ffffff", fs: letra(14, 14), ta: "left", va: "top", col: "#1a1a1a", rot: rot(it) } } }));
      } else if (it.type === "shape") {
        const kind = d.shape === "rectangle" ? "rect0" : d.shape === "round_rectangle" ? "rrect" : d.shape === "parallelogram" ? "paralelogramo" : FORMA[d.shape] || "rect0";
        const fo = Number(st.fillOpacity == null ? 1 : st.fillOpacity);
        const bg = hexOk(st.fillColor) && fo > 0 ? st.fillColor : "";
        const bo = Number(st.borderOpacity == null ? 1 : st.borderOpacity) > 0 ? hexOk(st.borderColor) : "";
        const bw = bo ? Number(st.borderWidth) || 2 : 0;
        app.save(nuevo("forma", c, { texto: plano(d.content), forma: { k: kind, c: bo || "#1a1a1a", s: R2(Math.max(bw ? 0.5 : 0, bw * k)), d: st.borderStyle === "dashed" || st.borderStyle === "dotted", f: !!bg,
          st: { bg, fo: R2(fo), bw: bw ? R2(bw * k) : 0, fs: letra(st.fontSize, 14), col: hexOk(st.color) || "#1a1a1a", ta: st.textAlign || "center", va: st.textAlignVertical || "middle", ff: fuente(st), rot: rot(it) } } }));
      } else if (it.type === "image") {
        const r = nuevo("imagen", c, { texto: plano(d.title), forma: { st: { rot: rot(it) } } });
        try {
          let u = String(d.imageUrl || "");
          if (u) {
            u = u.replace(/format=[a-z]+/, "format=original");
            if (u.indexOf("redirect=") < 0) u += (u.indexOf("?") >= 0 ? "&" : "?") + "redirect=false";
            const meta = pedir(token, u);
            const bin = $http.send({ url: meta.url, method: "GET", timeout: 60 });
            if (bin.statusCode === 200 && bin.body && bin.body.length) {
              const tipo = String((bin.headers && (bin.headers["Content-Type"] || bin.headers["content-type"])) || "");
              const ext = /png/.test(tipo) ? "png" : /webp/.test(tipo) ? "webp" : /gif/.test(tipo) ? "gif" : "jpg";
              r.set("imagen", $filesystem.fileFromBytes(bin.body, "miro." + ext));
            } else res.imagenesFallidas++;
          } else res.imagenesFallidas++;
        } catch (err) { res.imagenesFallidas++; }
        try { app.save(r); } catch (err) { r.set("imagen", null); res.imagenesFallidas++; app.save(r); }
      } else { omitir(it.type || "otro"); continue; }
      res.creados++;
    } catch (err) { omitir(it.type || "otro"); }
  }

  // Conectores → líneas o flechas rectas entre los puntos de sus extremos.
  const punto = (ext) => {
    if (!ext) return null;
    const iid = ext.id || (ext.item && (ext.item.id || ext.item));
    if (iid && caja[iid]) {
      const k = caja[iid], p = ext.position || {};
      const fx = p.x != null ? parseFloat(String(p.x)) / 100 : 0.5, fy = p.y != null ? parseFloat(String(p.y)) / 100 : 0.5;
      return [k.x + k.w * (isNaN(fx) ? 0.5 : fx) - ox, k.y + k.h * (isNaN(fy) ? 0.5 : fy) - oy];
    }
    if (ext.position && ext.position.x != null) return [absX(ext.position.x), absY(ext.position.y)];
    return null;
  };
  for (const cn of conectores) {
    try {
      const ea = cn.startItem || cn.start, eb = cn.endItem || cn.end;
      let a = punto(ea), b2 = punto(eb);
      if (!a || !b2) { omitir("connector"); continue; }
      // Sin punto exacto, la línea sale del borde de la caja (no del centro).
      const borde = (ext, desde, hacia) => {
        const iid = ext && (ext.id || (ext.item && (ext.item.id || ext.item)));
        if (!iid || !caja[iid] || (ext.position && ext.position.x != null)) return desde;
        const k = caja[iid], dx = hacia[0] - desde[0], dy = hacia[1] - desde[1];
        if (!dx && !dy) return desde;
        const t = Math.min(dx ? (k.w / 2) / Math.abs(dx) : 1e9, dy ? (k.h / 2) / Math.abs(dy) : 1e9, 1);
        return [desde[0] + dx * t, desde[1] + dy * t];
      };
      const a0 = a;
      a = borde(ea, a, b2); b2 = borde(eb, b2, a0);
      const st = cn.style || {};
      const s = R2(Math.max(0.5, (Number(st.strokeWidth) || 2) * k));
      const finF = st.endStrokeCap && st.endStrokeCap !== "none", iniF = st.startStrokeCap && st.startStrokeCap !== "none";
      let p0 = a, p1 = b2, e0 = ea;
      if (!finF && iniF) { p0 = b2; p1 = a; e0 = eb; }
      const flecha = finF || iniF;
      // Recta, con codos o curva, como en Miro. Sale horizontal si el punto de salida está en un lado de la caja.
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const pos = (e0 && e0.position) || {};
      const lado = pos.x != null && (parseFloat(pos.x) <= 1 || parseFloat(pos.x) >= 99);
      const arriba = pos.y != null && (parseFloat(pos.y) <= 1 || parseFloat(pos.y) >= 99);
      const horiz = lado ? true : arriba ? false : Math.abs(dx) >= Math.abs(dy);
      let pts = [p0, p1];
      if (cn.shape === "elbowed") {
        pts = horiz ? [p0, [p0[0] + dx / 2, p0[1]], [p0[0] + dx / 2, p1[1]], p1] : [p0, [p0[0], p0[1] + dy / 2], [p1[0], p0[1] + dy / 2], p1];
      } else if (cn.shape === "curved") {
        const c1 = horiz ? [p0[0] + dx / 2, p0[1]] : [p0[0], p0[1] + dy / 2], c2 = horiz ? [p1[0] - dx / 2, p1[1]] : [p1[0], p1[1] - dy / 2];
        pts = [];
        for (let i2 = 0; i2 <= 20; i2++) {
          const t = i2 / 20, u = 1 - t;
          pts.push([u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1]]);
        }
      }
      const pad = s / 2 + 4 + (flecha ? Math.max(12, s * 3.2) : 0);
      const xs2 = pts.map((q) => q[0]), ys2 = pts.map((q) => q[1]);
      const x0 = Math.min.apply(null, xs2) - pad, y0 = Math.min.apply(null, ys2) - pad;
      const w = R(Math.max.apply(null, xs2) + pad - x0), h = R(Math.max.apply(null, ys2) + pad - y0);
      const r = new Record(col);
      r.set("libreta", lib.id); r.set("tipo", flecha ? "flecha" : "linea"); r.set("by", me);
      r.set("x", R(x0)); r.set("y", R(y0)); r.set("w", w); r.set("h", h); r.set("z", z++);
      r.set("texto", (cn.captions || []).map((x) => plano(x.content)).filter(Boolean).join(" · "));
      r.set("forma", { pts: pts.map((q) => [R(q[0] - x0), R(q[1] - y0)]), vw: w, vh: h, c: hexOk(st.strokeColor) || "#1a1a1a", s, d: st.strokeStyle === "dashed" || st.strokeStyle === "dotted", o: 1, ambos: !!(finF && iniF),
        st: { fs: letra(st.fontSize, 14), col: hexOk(st.color) || "#1a1a1a" } });
      app.save(r);
      res.creados++;
    } catch (err) { omitir("connector"); }
  }
  // El diagnóstico queda en la libreta para descargarlo después.
  try { lib.set("importInfo", { fecha: new Date().toISOString(), escala: res.escala, huerfanos: res.huerfanos, padresPedidos: res.padresPedidos, conectores: conectores.length, elementos: res.diagnostico }); app.save(lib); } catch (err) { /* sin diagnóstico */ }
  return e.json(200, res);
}

module.exports = { importar, plano, tinta, boardId, estadoClave, guardarClave, quitarClave };
