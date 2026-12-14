// «Exportar mi semana»: una hoja con reuniones, tareas y entregables de la semana, en PNG o PDF,
// para copiar, guardar o enviar por el chat. También la semana de otra persona, de un área o de un proyecto.
// Nunca incluye chats ni finanzas.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks, q } = L;
  const { useState, useEffect } = hooks;
  const esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const open = (t) => t.status !== "terminado";
  const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const porNombre = (us) => [...us].sort((a, b) => (a.name || "").localeCompare(b.name || "", "es"));

  /* ---------- directores de área (solo Arquitectura y Arquitectura Interior) ---------- */
  const AREAS_CON_DIRECTOR = ["arquitectura", "interior"];
  const directoresArea = () => { const r = (L.state.ajustes || []).find((a) => a.clave === "areas"); return (r && r.valor && r.valor.directores) || {}; };
  const directorDe = (area) => (AREAS_CON_DIRECTOR.includes(area) ? directoresArea()[area] || "" : "");
  const areasQueDirijo = (uid) => AREAS_CON_DIRECTOR.filter((a) => directoresArea()[a] === uid);
  const gente = (area) => q.staff().filter((u) => (u.areas || []).includes(area));
  // ¿De quién puede exportar la semana esta persona? Dirección, Gestión y Administración: de todos. Quien dirige un área: de su área.
  const puedeVer = (quien) => {
    const me = L.state.me;
    if (!me) return false;
    const [k, id] = quien.split(":");
    if (k === "u" && id === me.id) return true;
    if (k === "p") return true; // un proyecto: lo puede exportar quien lo ve
    if (q.isFin()) return true;
    const mias = areasQueDirijo(me.id);
    if (k === "a") return mias.includes(id);
    if (k === "u") { const u = q.user(id); return !!u && (u.areas || []).some((a) => mias.includes(a)); }
    return false;
  };
  const opcionesQuien = () => {
    const me = L.state.me, out = [{ id: "u:" + me.id, label: "Yo · " + me.name }];
    const todas = q.isFin();
    const mias = areasQueDirijo(me.id);
    const areas = todas ? L.AREAS.map((a) => a.id) : mias;
    for (const a of areas) if (gente(a).length) out.push({ id: "a:" + a, label: "Equipo de " + L.AREA[a].label });
    for (const u of porNombre(q.staff())) if (u.id !== me.id && puedeVer("u:" + u.id)) out.push({ id: "u:" + u.id, label: u.name });
    return out;
  };

  /* ---------- datos de la semana ---------- */
  function datos(quien, offset, inc) {
    const s = L.state;
    const mon = L.addDays(L.monday(L.today()), 7 * offset);
    const a = L.iso(mon), b = L.iso(L.addDays(mon, 6));
    const [k, id] = quien.split(":");
    let titulo, uids = [], deProyecto = null;
    if (k === "u") { uids = [id]; titulo = "Semana de " + q.name(id); }
    else if (k === "a") { uids = gente(id).map((u) => u.id); titulo = "Semana del equipo de " + L.AREA[id].label; }
    else { deProyecto = id; const p = q.project(id); titulo = "Semana de " + (p ? (p.code ? p.code + " · " : "") + p.name : "proyecto"); }
    const varios = k !== "u";
    const mio = (lista) => (lista || []).some((u) => uids.includes(u));
    const tareas = s.tareas.filter((t) => (deProyecto ? t.project === deProyecto : mio(t.assignees)) && t.due && (t.start || t.due) <= b && t.due >= a && (open(t) || t.due >= a))
      .sort((x, y) => (x.start || x.due).localeCompare(y.start || y.due));
    const eventos = s.eventos.filter((e) => e.date >= a && e.date <= b && (deProyecto ? e.project === deProyecto : mio(e.attendees) || (e.kind === "entrega" && tareas.some((t) => t.project && t.project === e.project))))
      .sort((x, y) => L.eventStamp(x).localeCompare(L.eventStamp(y)));
    const reuniones = inc.reuniones ? eventos.filter((e) => e.kind !== "entrega") : [];
    const entregasEv = inc.entregas ? eventos.filter((e) => e.kind === "entrega") : [];
    // Días: lunes a viernes, y sábado o domingo solo si hay algo agendado ese día.
    const dias = Array.from({ length: 7 }, (_, i) => L.iso(L.addDays(mon, i))).filter((d, i) => i < 5
      || reuniones.some((e) => e.date === d) || entregasEv.some((e) => e.date === d) || (inc.tareas && tareas.some((t) => t.due === d)));
    const ausencias = inc.ausencias ? s.ausencias.filter((x) => x.desde <= b && x.hasta >= a && q.user(x.user) && (varios ? uids.includes(x.user) : true)) : [];
    const horas = inc.horas ? (s.horas || []).filter((h) => h.fecha >= a && h.fecha <= b && (deProyecto ? h.project === deProyecto : uids.includes(h.user))) : [];
    return { titulo, a, b, mon, dias, tareas: inc.tareas ? tareas : [], reuniones, entregasEv, ausencias, horas, varios, deProyecto };
  }

  /* ---------- la hoja (HTML) ---------- */
  function hoja(d, formato) {
    const base = location.href.replace(/#.*$/, "").replace(/[^/]*$/, "");
    const sym = document.getElementById("lap-sym");
    const logo = sym ? `<svg viewBox="${sym.getAttribute("viewBox")}" class="logo">${sym.innerHTML}</svg>` : "";
    const n = d.dias.length, t = L.todayIso();
    const col = (iso) => d.dias.indexOf(iso);
    // Columnas que ocupa una tarea dentro de los días que se muestran.
    const rango = (x) => {
      const ini = (x.start || x.due) < d.a ? d.a : (x.start || x.due), fin = x.due > d.b ? d.b : x.due;
      const vis = d.dias.filter((z) => z >= ini && z <= fin);
      if (!vis.length) return null;
      return [col(vis[0]) + 2, col(vis[vis.length - 1]) + 3];
    };
    const dia = (iso) => { const z = L.parse(iso); return `${L.DIAS_C[z.getDay()]} ${z.getDate()}`; };
    const hora = (h) => (h ? (L.hora12 ? L.hora12(h) : h) : "");
    const nombres = (ids) => (ids || []).map((u) => L.first(q.name(u))).filter(Boolean).join(", ");
    const filas = [];
    if (d.reuniones.length) {
      filas.push(`<div class="lbl"><b>Reuniones</b></div>` + d.dias.map((z) => `<div class="cel">${d.reuniones.filter((e) => e.date === z).map((e) => `<div class="ev ${esc(e.kind)}">${e.time ? `<span>${esc(hora(e.time))}</span> ` : ""}${esc(e.title)}</div>`).join("")}</div>`).join(""));
    }
    if (d.entregasEv.length) {
      filas.push(`<div class="lbl"><b>Entregas</b></div>` + d.dias.map((z) => `<div class="cel">${d.entregasEv.filter((e) => e.date === z).map((e) => { const p = q.project(e.project); return `<div class="ev entrega">◆ ${esc(p ? p.code || p.name : "")} ${esc(e.title)}</div>`; }).join("")}</div>`).join(""));
    }
    const porProyecto = new Map();
    for (const x of d.tareas) { const kk = x.project || ""; if (!porProyecto.has(kk)) porProyecto.set(kk, []); porProyecto.get(kk).push(x); }
    for (const [pid, xs] of porProyecto) {
      const p = q.project(pid);
      if (!d.deProyecto) filas.push(`<div class="proy" style="grid-column:1 / ${n + 2}">${esc(p ? (p.code ? p.code + " · " : "") + p.name : "Sin proyecto")}</div>`);
      for (const x of xs) {
        const r = rango(x);
        const hecha = x.status === "terminado";
        const entrega = !x.start || x.start === x.due;
        const prog = Number(x.progress) || 0;
        const nota = [(x.start || x.due) < d.a ? "← desde " + L.fmtShort(x.start || x.due) : "", x.plan ? "Plan" : "", hecha ? "✓ entregada" : prog ? prog + " %" : "", x.due > d.b ? "sigue hasta " + L.fmtShort(x.due) + " →" : (!entrega && x.due <= d.b ? "vence " + dia(x.due) : "")].filter(Boolean).join(" · ");
        const quien = d.varios ? `<small>${esc(nombres(x.assignees))}</small>` : "";
        filas.push(`<div class="lbl tarea">${esc(x.title)}${quien}</div>` + (r ? `<div class="barra ${entrega ? "ent" : ""} ${hecha ? "hecha" : ""} ${x.due < t && !hecha ? "tarde" : ""}" style="grid-column:${r[0]} / ${r[1]}">${entrega ? "◆ Entrega" + (x.dueTime ? " " + esc(hora(x.dueTime)) : "") + (hecha ? " ✓" : "") : esc(nota)}${!entrega && prog && !hecha ? `<i style="width:${Math.min(100, prog)}%"></i>` : ""}</div>` : `<div style="grid-column:2 / ${n + 2}"></div>`));
      }
    }
    if (!filas.length) filas.push(`<div class="vacio" style="grid-column:1 / ${n + 2}">Nada agendado esta semana.</div>`);
    const tipo = (id) => (L.AUSENCIA_TIPOS.find((x) => x.id === id) || { label: "Ausente" }).label;
    const aus = d.ausencias.length ? `<h3>Quién no estará</h3><p>${d.ausencias.map((x) => `<b>${esc(q.name(x.user))}</b> · ${esc(tipo(x.tipo))}, ${esc(L.fmtShort(x.desde))} al ${esc(L.fmtShort(x.hasta))}`).join("<br>")}</p>` : "";
    let hrs = "";
    if (d.horas.length) {
      const porP = new Map();
      for (const h of d.horas) { const kk = d.varios ? q.name(h.user) : (q.project(h.project) || { name: "Sin proyecto" }).name; porP.set(kk, (porP.get(kk) || 0) + Number(h.horas || 0)); }
      const tot = [...porP.values()].reduce((x, y) => x + y, 0);
      hrs = `<h3>Horas registradas · ${Math.round(tot * 10) / 10} h</h3><p>${[...porP.entries()].sort((x, y) => y[1] - x[1]).map(([kk, v]) => `${esc(kk)}: ${Math.round(v * 10) / 10} h`).join(" · ")}</p>`;
    }
    const entregas = d.tareas.filter((x) => x.due >= d.a && x.due <= d.b).length + d.entregasEv.length;
    const enCurso = d.tareas.filter((x) => open(x) && (x.start || x.due) <= d.b && x.due > d.b).length;
    const resumen = [entregas && L.plural(entregas, "entrega", "entregas"), enCurso && enCurso + " en curso", d.reuniones.length && L.plural(d.reuniones.length, "reunión", "reuniones")].filter(Boolean).join(" · ") || "Semana libre";
    const ahora = new Date();
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><base href="${base}"><title>${esc(d.titulo)}</title><style>
      @font-face { font-family: "Hanken Grotesk"; font-weight: 400; src: url("vendor/fonts/hanken-grotesk-400.woff2") format("woff2"); }
      @font-face { font-family: "Hanken Grotesk"; font-weight: 600; src: url("vendor/fonts/hanken-grotesk-600.woff2") format("woff2"); }
      @font-face { font-family: "Geist Mono"; font-weight: 400; src: url("vendor/fonts/geist-mono-400.woff2") format("woff2"); }
      @page { size: Letter landscape; margin: 11mm 11mm 12mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      html, body { margin: 0; background: #fff; }
      body { font: 12.5px/1.4 "Hanken Grotesk", sans-serif; color: #17213b; ${formato === "png" ? "width: 1200px; padding: 34px 38px 30px;" : ""} }
      header { display: flex; align-items: flex-end; gap: 14px; border-bottom: 2px solid #17213b; padding-bottom: 12px; margin-bottom: 14px; }
      .logo { width: 40px; height: 34px; color: #0057ff; }
      .marca { font-family: "Geist Mono", monospace; letter-spacing: .36em; font-size: 11px; color: #0057ff; }
      h1 { font-size: 24px; font-weight: 400; margin: 2px 0 0; }
      .sem { font-family: "Geist Mono", monospace; font-size: 11px; color: #5b6476; letter-spacing: .04em; text-transform: uppercase; }
      .der { margin-left: auto; text-align: right; color: #5b6476; font-size: 12px; }
      .der b { display: block; color: #17213b; font-size: 13px; font-weight: 600; }
      .g { display: grid; grid-template-columns: 230px repeat(${n}, 1fr); }
      .g > div { border-bottom: 1px solid #e3e7ef; min-height: 34px; padding: 6px 6px; }
      .h { font-weight: 600; font-size: 11.5px; color: #5b6476; text-align: center; padding-top: 4px !important; min-height: 0 !important; }
      .h.hoy { color: #0057ff; } .h.lbl { text-align: left; }
      .h small { display: block; font-weight: 400; color: #ea0029; font-size: 10px; }
      .lbl { font-size: 12px; grid-column: 1; } .lbl.tarea { color: #3d4658; padding-left: 14px !important; } .lbl small { display: block; color: #8a92a6; font-size: 10.5px; }
      .cel { display: flex; flex-direction: column; gap: 3px; }
      .ev { font-size: 11px; border-left: 3px solid #0057ff; background: #e8efff; border-radius: 4px; padding: 3px 6px; line-height: 1.25; break-inside: avoid; }
      .ev span { color: #5b6476; font-family: "Geist Mono", monospace; font-size: 10px; }
      .ev.interna { border-color: #30a46c; background: #e6f5ec; } .ev.comite { border-color: #a39373; background: #f4efe6; border-left-style: dashed; } .ev.entrega { border-color: #ea0029; background: #fde8ec; }
      .proy { font-weight: 600; font-size: 12.5px; background: #f6f8fb; min-height: 0 !important; padding: 7px 6px 5px !important; }
      .barra { position: relative; align-self: center; margin: 2px 3px; min-height: 24px !important; padding: 4px 8px !important; border-radius: 5px; background: #dbe6ff; border: 0 !important; border-left: 3px solid #0057ff !important; font-size: 11px; color: #17213b; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .barra i { position: absolute; left: 0; bottom: 0; height: 3px; background: #0057ff; }
      .barra.ent { background: #fde8ec; border-left-color: #ea0029 !important; }
      .barra.hecha { background: #e6f5ec; border-left-color: #30a46c !important; color: #3d4658; }
      .barra.tarde { background: #fff0e0; border-left-color: #e07b00 !important; }
      .vacio { color: #8a92a6; text-align: center; padding: 24px !important; }
      h3 { font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: #0057ff; margin: 16px 0 4px; font-weight: 600; }
      h3 + p { margin: 0; font-size: 12px; color: #3d4658; }
      footer { margin-top: 18px; font-size: 10px; color: #8a92a6; display: flex; justify-content: space-between; }
    </style></head><body>
      <header>${logo}<div><div class="marca">LAP · CEREBRO</div><h1>${esc(d.titulo)}</h1><div class="sem">Semana ${L.isoWeek(d.mon)} · ${esc(L.fmtShort(d.a))} al ${esc(L.fmtShort(d.b))} de ${d.mon.getFullYear()}</div></div>
        <div class="der"><b>${esc(resumen)}</b>Generado el ${esc(L.fmtShort(L.todayIso()))}, ${esc(hora(String(ahora.getHours()).padStart(2, "0") + ":" + String(ahora.getMinutes()).padStart(2, "0")))}</div></header>
      <div class="g">
        <div class="h lbl">${d.deProyecto ? "Tarea" : "Proyecto y tarea"}</div>${d.dias.map((z) => `<div class="h ${z === t ? "hoy" : ""}">${esc(dia(z))}${L.festivo(z) ? `<small>${esc(L.festivo(z))}</small>` : ""}</div>`).join("")}
        ${filas.join("")}
      </div>
      ${aus}${hrs}
      <footer><span>LAP Cerebro · ${esc(d.titulo)}</span><span>Azul: en curso · Rojo: entrega · Verde: terminada · Naranja: atrasada</span></footer>
    </body></html>`;
  }

  /* ---------- generar ---------- */
  const nombreArchivo = (d, ext) => `${d.titulo} S${L.isoWeek(d.mon)}.${ext}`.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ");
  async function png(d) {
    const desk = window.lap;
    if (!desk || !desk.htmlPng) throw new Error("Exportar en imagen funciona en la app del Cerebro en tu PC.");
    const r = await desk.htmlPng(hoja(d, "png"), 2400);
    if (!r || !r.ok) throw new Error((r && r.error) || "No se pudo crear la imagen.");
    return r.data;
  }
  const aArchivo = (b64, nombre) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], nombre, { type: "image/png" }); };

  /* ---------- la ventana «Exportar» ---------- */
  const INC0 = { reuniones: true, tareas: true, entregas: true, ausencias: false, horas: false };
  function ExportarSheet({ defaults }) {
    const s = L.useStore();
    const me = s.me;
    const quienes = defaults && defaults.quien && defaults.quien.startsWith("p:") ? [{ id: defaults.quien, label: "Proyecto · " + ((q.project(defaults.quien.slice(2)) || {}).name || "") }].concat(opcionesQuien()) : opcionesQuien();
    const [quien, setQuien] = useState((defaults && defaults.quien && puedeVer(defaults.quien) && defaults.quien) || "u:" + me.id);
    const [offset, setOffset] = useState((defaults && defaults.offset) || 0);
    const [formato, setFormato] = useState("png");
    const [inc, setInc] = useState(INC0);
    const [paso, setPaso] = useState("");
    const [busy, setBusy] = useState("");
    const [sel, setSel] = useState([]);
    const [msg, setMsg] = useState("");
    const [buscar, setBuscar] = useState("");
    const esApp = !!(window.lap && window.lap.htmlPng);
    const d = datos(quien, offset, inc);
    const hacer = (k, fn) => async () => { setBusy(k); try { await fn(); } catch (e) { L.toast(e.message || String(e)); } finally { setBusy(""); } };
    const guardar = hacer("guardar", async () => {
      if (formato === "pdf") {
        const doc = hoja(d, "pdf");
        if (window.lap && window.lap.printPdf) { const r = await window.lap.printPdf(doc, nombreArchivo(d, "pdf")); if (r && r.ok) L.toast("PDF guardado"); else if (r && !r.canceled) throw new Error("No se pudo crear el PDF" + (r.error ? ": " + r.error : ".")); }
        else { const w = window.open("", "_blank"); if (!w) throw new Error("El navegador bloqueó la ventana."); w.document.write(doc); w.document.close(); setTimeout(() => w.print(), 800); }
        return;
      }
      const b64 = await png(d);
      const r = await window.lap.saveFile(b64, nombreArchivo(d, "png"));
      if (r && r.ok) L.toast("Imagen guardada");
    });
    const copiar = hacer("copiar", async () => { const b64 = await png(d); if (await window.lap.copyImage(b64)) L.toast("Imagen copiada: pégala en WhatsApp o en un correo con Ctrl+V."); else throw new Error("No se pudo copiar la imagen."); });
    const enviar = hacer("enviar", async () => {
      if (!sel.length) throw new Error("Elige a quién enviarla.");
      const b64 = await png(d);
      let n = 0;
      for (const destino of sel) {
        let chatId = destino;
        if (destino.startsWith("u:")) { const c = await L.act.chatDirecto(destino.slice(2)); chatId = c && c.id; }
        if (!chatId) continue;
        const ok = await L.act.chatEnviar(chatId, { texto: msg.trim(), archivo: aArchivo(b64, nombreArchivo(d, "png")) });
        if (ok) n++;
      }
      if (n) { L.toast(n === 1 ? "Enviada por el chat." : "Enviada a " + n + " conversaciones."); L.closeSheet(); }
    });
    const tog = (k) => setInc({ ...inc, [k]: !inc[k] });
    const toggleSel = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
    const chats = (L.misChats ? L.misChats() : []).filter((c) => c.tipo !== "directo");
    const destinos = [
      ...q.staff().filter((u) => u.id !== me.id).map((u) => ({ id: "u:" + u.id, label: u.name, tipo: "directo" })),
      ...chats.map((c) => ({ id: c.id, label: L.nombreChat ? L.nombreChat(c) : c.nombre || "Chat", tipo: c.tipo === "proyecto" ? "proyecto" : "grupo" })),
    ].filter((x) => !buscar.trim() || norm(x.label).includes(norm(buscar)));
    const footer = paso === "chat"
      ? html`<button type="button" class="btn ghost" onClick=${() => setPaso("")}>Atrás</button><span class="spacer"></span><button type="button" class="btn primary" disabled=${!!busy || !sel.length} onClick=${enviar}>${busy === "enviar" ? "Enviando…" : sel.length > 1 ? "Enviar a " + sel.length : "Enviar"}</button>`
      : html`<span class="spacer"></span>
        ${esApp && formato === "png" && html`<button type="button" class="btn" disabled=${!!busy} onClick=${copiar}>${busy === "copiar" ? "Copiando…" : "Copiar imagen"}</button>`}
        <button type="button" class="btn" disabled=${!!busy} onClick=${guardar}>${busy === "guardar" ? "Generando…" : "Guardar archivo"}</button>
        ${esApp && html`<button type="button" class="btn primary" disabled=${!!busy} onClick=${() => setPaso("chat")}>Enviar por chat…</button>`}`;
    const semLabel = (o) => { const m = L.addDays(L.monday(L.today()), 7 * o); return (o === 0 ? "Esta semana" : o === 1 ? "La próxima" : "La anterior") + " · " + L.fmtShort(m) + " al " + L.fmtShort(L.addDays(m, 6)); };
    return html`<${L.Sheet} title=${paso === "chat" ? "Enviar por chat" : quien === "u:" + me.id ? "Exportar mi semana" : "Exportar la semana"} onClose=${L.closeSheet} footer=${footer}>
      ${paso === "chat" ? html`
        <p class="muted">Se envía como imagen: <b>${d.titulo}</b>, semana ${L.isoWeek(d.mon)}.</p>
        <input class="input" placeholder="Buscar persona, grupo o canal…" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} />
        <div class="exp-dest">${destinos.slice(0, 80).map((x) => html`<label key=${x.id} class=${L.cx("exp-op", sel.includes(x.id) && "on")}><input type="checkbox" checked=${sel.includes(x.id)} onChange=${() => toggleSel(x.id)} /><span>${x.label}</span><small>${x.tipo}</small></label>`)}</div>
        <${L.Field} label="Mensaje (opcional)" id="exp-msg"><input id="exp-msg" value=${msg} onInput=${(e) => setMsg(e.target.value)} placeholder="Así va mi semana" /><//>`
      : html`
        <${L.Field} label="Semana de" id="exp-q">
          <select id="exp-q" class="select" value=${quien} onChange=${(e) => setQuien(e.target.value)}>${quienes.map((o) => html`<option key=${o.id} value=${o.id}>${o.label}</option>`)}</select>
        <//>
        <${L.Seg} label="Semana" value=${offset} onChange=${setOffset} options=${[-1, 0, 1].map((o) => ({ id: o, label: o === 0 ? "Esta semana" : o === 1 ? "Próxima" : "Anterior" }))} />
        <p class="hint">${semLabel(offset)}</p>
        <div class="exp-fmt">
          <label class=${L.cx("exp-op", formato === "png" && "on")}><input type="radio" name="exp-f" checked=${formato === "png"} onChange=${() => setFormato("png")} /><span><b>Imagen PNG</b><small>Para WhatsApp, un correo o el chat</small></span></label>
          <label class=${L.cx("exp-op", formato === "pdf" && "on")}><input type="radio" name="exp-f" checked=${formato === "pdf"} onChange=${() => setFormato("pdf")} /><span><b>PDF</b><small>Hoja horizontal, para imprimir</small></span></label>
        </div>
        <div class="exp-inc"><div class="exp-inc-t">Qué incluye</div>
          ${[["reuniones", "Reuniones"], ["tareas", "Tareas y entregables de planes (con su barra)"], ["entregas", "Entregas de proyecto"], ["ausencias", "Ausencias del equipo"], ["horas", "Horas registradas"]].map(([k2, l]) => html`<label key=${k2} class="exp-chk"><input type="checkbox" checked=${inc[k2]} onChange=${() => tog(k2)} /> ${l}</label>`)}
        </div>
        <p class="hint">${[d.tareas.length && L.plural(d.tareas.length, "tarea", "tareas"), d.reuniones.length && L.plural(d.reuniones.length, "reunión", "reuniones"), d.dias.length > 5 && "incluye fin de semana"].filter(Boolean).join(" · ") || "No hay nada agendado en esa semana"}. No incluye chats ni finanzas.</p>
        ${!esApp && html`<p class="hint">Copiar la imagen y enviarla por el chat funcionan en la app del Cerebro en tu PC.</p>`}`}
    <//>`;
  }

  /* ---------- quien dirige el área (Arquitectura y Arquitectura Interior) ---------- */
  function DirectorArea({ area }) {
    const s = L.useStore();
    const [edit, setEdit] = useState(false);
    if (!AREAS_CON_DIRECTOR.includes(area)) return null;
    const dir = directorDe(area);
    const puede = q.isFin();
    const guardar = async (uid) => {
      const r = (s.ajustes || []).find((a) => a.clave === "areas");
      const valor = { ...((r && r.valor) || {}), directores: { ...directoresArea(), [area]: uid } };
      if (await L.act.save("ajustes", r ? r.id : null, { clave: "areas", valor })) { L.toast(uid ? q.name(uid) + " dirige " + L.AREA[area].label + "." : "Área sin director."); setEdit(false); }
    };
    if (edit) return html`<span class="dir-area"><select class="select" value=${dir} onChange=${(e) => guardar(e.target.value)}><option value="">Sin director</option>${gente(area).map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select><button type="button" class="btn sm ghost" onClick=${() => setEdit(false)}>Cancelar</button></span>`;
    return html`<span class="dir-area">${dir ? html`<${L.Avatar} id=${dir} /> <span>Dirige <b>${q.name(dir)}</b></span>` : html`<span class="muted">Sin director de área</span>`}${puede && html`<button type="button" class="btn sm ghost" onClick=${() => setEdit(true)}>${dir ? "Cambiar" : "Elegir director"}</button>`}</span>`;
  }

  const exportar = (quien, offset) => L.openSheet("exportar-semana", null, { quien: quien || "", offset: offset || 0 });
  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), "exportar-semana": ExportarSheet };
  Object.assign(L, { hojaSemana: (quien, offset, inc, f) => hoja(datos(quien, offset, inc || { reuniones: true, tareas: true, entregas: true, ausencias: true, horas: true }), f || "png"), exportarSemana: exportar, DirectorArea, directorDe, areasQueDirijo, puedeExportar: puedeVer, AREAS_CON_DIRECTOR });
})();
