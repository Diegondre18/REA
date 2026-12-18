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

function boardId(txt) {
  const s = String(txt || "").trim();
  const m = /board\/([^/?#]+)/.exec(s);
  return decodeURIComponent(m ? m[1] : s).replace(/\/$/, "");
}

function importar(e) {
  const b = e.requestInfo().body || {};
  const token = String(b.token || "").trim();
  const id = boardId(b.tablero);
  if (!token) throw new BadRequestError("Falta la clave de Miro.");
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
  const xs = Object.keys(caja).map((k) => caja[k].x), ys = Object.keys(caja).map((k) => caja[k].y);
  const mx = xs.length ? Math.min.apply(null, xs) : 0, my = ys.length ? Math.min.apply(null, ys) : 0;
  // Escala: en Miro el texto tiene su propio tamaño de letra; en el Cerebro es fijo (≈16 px).
  // Se escala todo el tablero para que el tamaño de letra más común quede en 16 px y no se vean
  // textos diminutos junto a imágenes gigantes. Sin textos, se toma el ancho típico de las notas (200).
  const mediana = (v) => { v = v.filter((x) => x > 0).sort((a, c) => a - c); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  const letras = mediana(items.filter((it) => it.type === "text" || it.type === "shape").map((it) => parseFloat((it.style || {}).fontSize) || 0));
  const notas = mediana(items.filter((it) => it.type === "sticky_note").map((it) => caja[it.id].w));
  let k = letras ? 16 / letras : notas ? 200 / notas : 1;
  // Las notas tampoco deben quedar diminutas (su texto también es fijo): mínimo ~120 px de ancho.
  if (notas && notas * k < 120) k = 120 / notas;
  if (b.escala && Number(b.escala) > 0) k = Number(b.escala);
  k = Math.min(2, Math.max(0.02, k));
  for (const id in caja) { const c = caja[id]; c.x = (c.x - mx) * k + 80; c.y = (c.y - my) * k + 80; c.w *= k; c.h *= k; }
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
  const capa = { frame: 0, image: 1, shape: 2, card: 3, sticky_note: 3, app_card: 3, text: 4 };
  const orden = items.slice().sort((a, c) => (capa[a.type] == null ? 3 : capa[a.type]) - (capa[c.type] == null ? 3 : capa[c.type]));
  const res = { libreta: lib.id, creados: 0, omitidos: {}, imagenesFallidas: 0, escala: Math.round(k * 1000) / 1000, huerfanos, padresPedidos: pedidos,
    // Diagnóstico sin textos ni imágenes: solo tipo, posición, tamaño y marco de cada elemento.
    diagnostico: items.slice(0, 3000).map((it) => ({ id: it.id, t: it.type, p: it.position || null, g: it.geometry || null, padre: it.parent ? it.parent.id : "", fs: (it.style || {}).fontSize || "" })) };
  const omitir = (t) => { res.omitidos[t] = (res.omitidos[t] || 0) + 1; };
  let z = 1;
  function nuevo(tipo, c, extra) {
    const r = new Record(col);
    r.set("libreta", lib.id); r.set("tipo", tipo); r.set("by", me);
    r.set("x", R(c.x - ox)); r.set("y", R(c.y - oy)); r.set("w", R(Math.max(c.w, 10))); r.set("h", R(Math.max(c.h, 10))); r.set("z", z++);
    for (const k in extra) r.set(k, extra[k]);
    return r;
  }
  for (const it of orden) {
    const c = caja[it.id], d = it.data || {}, st = it.style || {};
    try {
      if (it.type === "sticky_note") app.save(nuevo("nota", c, { texto: plano(d.content), color: NOTA[st.fillColor] || "amarillo" }));
      else if (it.type === "text") app.save(nuevo("texto", c, { texto: plano(d.content), color: st.color ? tinta(st.color) : "" }));
      else if (it.type === "frame") app.save(nuevo("marco", c, { texto: plano(d.title) || "Marco" }));
      else if (it.type === "card" || it.type === "app_card") {
        const t = [plano(d.title), plano(d.description)].filter(Boolean).join("\n\n");
        app.save(nuevo("nota", c, { texto: t, color: "blanco" }));
      } else if (it.type === "shape") {
        const k = FORMA[d.shape] || "rect";
        const relleno = st.fillColor && st.fillColor !== "transparent" && Number(st.fillOpacity == null ? 1 : st.fillOpacity) > 0;
        const borde = Number(st.borderWidth) || 2;
        const color = st.borderColor && st.borderOpacity !== "0.0" ? st.borderColor : st.fillColor;
        app.save(nuevo("forma", c, { texto: plano(d.content), forma: { k, c: tinta(color), s: Math.min(14, Math.max(1, Math.round(borde))), d: st.borderStyle === "dashed" || st.borderStyle === "dotted", f: !!relleno } }));
      } else if (it.type === "image") {
        const r = nuevo("imagen", c, { texto: plano(d.title) });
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
      const s = Math.min(14, Math.max(1, Math.round(Number(st.strokeWidth) || 2)));
      const finF = st.endStrokeCap && st.endStrokeCap !== "none", iniF = st.startStrokeCap && st.startStrokeCap !== "none";
      let p0 = a, p1 = b2;
      if (!finF && iniF) { p0 = b2; p1 = a; }
      const flecha = finF || iniF;
      const pad = s / 2 + 4 + (flecha ? Math.max(12, s * 3.2) : 0);
      const x0 = Math.min(p0[0], p1[0]) - pad, y0 = Math.min(p0[1], p1[1]) - pad;
      const w = R(Math.max(p0[0], p1[0]) + pad - x0), h = R(Math.max(p0[1], p1[1]) + pad - y0);
      const r = new Record(col);
      r.set("libreta", lib.id); r.set("tipo", flecha ? "flecha" : "linea"); r.set("by", me);
      r.set("x", R(x0)); r.set("y", R(y0)); r.set("w", w); r.set("h", h); r.set("z", z++);
      r.set("texto", (cn.captions || []).map((x) => plano(x.content)).filter(Boolean).join(" · "));
      r.set("forma", { pts: [[R(p0[0] - x0), R(p0[1] - y0)], [R(p1[0] - x0), R(p1[1] - y0)]], vw: w, vh: h, c: tinta(st.strokeColor), s, d: st.strokeStyle === "dashed" || st.strokeStyle === "dotted", o: 1, ambos: !!(finF && iniF) });
      app.save(r);
      res.creados++;
    } catch (err) { omitir("connector"); }
  }
  return e.json(200, res);
}

module.exports = { importar, plano, tinta, boardId };
