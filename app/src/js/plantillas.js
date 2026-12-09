/* LAP Cerebro: plantillas de proyecto (las arma Gestión), bitácora de decisiones del cliente
   y «quién tiene qué revisión» de los planos. */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, act = () => L.act;
  const num = (v) => Number(v) || 0;
  const label = (list, id) => { const x = (list || []).find((y) => y.id === id); return x ? x.label : id || ""; };

  /* ================= plantillas ================= */
  const vacio = () => ({ fase: "anteproyecto", contenido: "", area: "arquitectura", kind: "diseno", desde: 0, hasta: 5 });
  // Las plantillas básicas por fase, en orden y una después de otra, para empezar a editar.
  function desdeBasicas() {
    const out = []; let base = 0;
    for (const t of L.PLAN_TEMPLATES) {
      let fin = 0;
      for (const [a, b, contenido, area, kind] of t.items) { out.push({ fase: t.id, contenido, area, kind, desde: base + a, hasta: base + b }); fin = Math.max(fin, b); }
      base += fin + 1;
    }
    return out;
  }
  const activas = () => (L.state.plantillas || []).filter((p) => p.activa !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  // Carga los entregables de una plantilla en un plan en borrador. fase = "" para todas.
  async function aplicar(planId, tpl, start, fase) {
    const base = L.parse(start) || L.today();
    const items = (tpl.items || []).filter((x) => x.contenido && (!fase || x.fase === fase)).sort((a, b) => num(a.desde) - num(b.desde));
    const d0 = fase && items.length ? Math.min(...items.map((x) => num(x.desde))) : 0; // una fase sola empieza en la fecha elegida
    let n = 0;
    for (let i = 0; i < items.length; i++) {
      const x = items[i];
      const r = await act().saveItem(null, { plan: planId, date: L.iso(L.addDays(base, num(x.desde) - d0)), end: L.iso(L.addDays(base, Math.max(num(x.desde), num(x.hasta)) - d0)), content: String(x.contenido).slice(0, 500), area: x.area || "", kind: x.kind || "otro", assignees: [], order: i + 1 });
      if (r) n++;
    }
    return n;
  }
  // Al crear un proyecto con plantilla: arma el plan en borrador con todos los entregables.
  async function planDesdePlantilla(projectId, tplId, start) {
    const tpl = (L.state.plantillas || []).find((x) => x.id === tplId);
    if (!tpl) return 0;
    const plan = await act().createPlan(projectId);
    if (!plan) return 0;
    return aplicar(plan.id, tpl, start || L.todayIso(), "");
  }

  function Editor({ tpl, onClose }) {
    const [f, setF] = useState(() => ({ nombre: tpl ? tpl.nombre : "", descripcion: tpl ? tpl.descripcion || "" : "", activa: tpl ? tpl.activa !== false : true, items: tpl ? (tpl.items || []).map((x) => ({ ...x })) : [] }));
    const [busy, setBusy] = useState(false);
    const setI = (i, k, v) => setF({ ...f, items: f.items.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
    const quitar = (i) => setF({ ...f, items: f.items.filter((_, j) => j !== i) });
    const agregar = () => { const last = f.items[f.items.length - 1]; setF({ ...f, items: [...f.items, last ? { ...vacio(), fase: last.fase, area: last.area, desde: num(last.hasta) + 1, hasta: num(last.hasta) + 5 } : vacio()] }); };
    const ordenar = () => setF({ ...f, items: [...f.items].sort((a, b) => L.PHASES.findIndex((p) => p.id === a.fase) - L.PHASES.findIndex((p) => p.id === b.fase) || num(a.desde) - num(b.desde)) });
    const guardar = async () => {
      if (!f.nombre.trim()) { L.toast("Ponle un nombre a la plantilla (por ejemplo «Vivienda unifamiliar»)."); return; }
      const items = f.items.filter((x) => String(x.contenido || "").trim()).map((x) => ({ fase: x.fase, contenido: String(x.contenido).trim().slice(0, 500), area: x.area, kind: x.kind, desde: Math.max(0, Math.round(num(x.desde))), hasta: Math.max(Math.round(num(x.desde)), Math.round(num(x.hasta))) }));
      setBusy(true);
      const r = await act().save("plantillas", tpl ? tpl.id : null, { nombre: f.nombre.trim(), descripcion: f.descripcion.trim(), activa: f.activa, items, ...(tpl ? {} : { by: L.state.me.id }) });
      setBusy(false);
      if (r) { L.toast("Plantilla guardada"); onClose(); }
    };
    const dur = f.items.length ? Math.max(...f.items.map((x) => num(x.hasta))) : 0;
    const fases = [...new Set(f.items.map((x) => x.fase))];
    return html`<div class="glass span-12 tpl-editor">
      <div class="two">
        <label class="fld"><span class="lbl">Nombre</span><input value=${f.nombre} onInput=${(e) => setF({ ...f, nombre: e.target.value })} placeholder="Vivienda unifamiliar, Interiorismo, Obra…" /></label>
        <label class="fld"><span class="lbl">Para qué proyectos sirve</span><input value=${f.descripcion} onInput=${(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Casas de 1 a 3 pisos, con licencia" /></label>
      </div>
      <p class="muted">Cada fila es un entregable del plan. <b>Desde</b> y <b>hasta</b> son los días contados desde el inicio del proyecto. Al usar la plantilla, el plan queda en borrador para que quien dirige ajuste fechas y asigne personas.</p>
      ${f.items.length > 0 && html`<p class="hint">${f.items.length} entregables · ${fases.length} ${fases.length === 1 ? "fase" : "fases"} · unos ${dur} días en total</p>`}
      <div class="tpl-rows">
        <div class="tpl-row tpl-head"><span>Fase</span><span>Entregable</span><span>Área</span><span>Tipo</span><span>Desde</span><span>Hasta</span><span></span></div>
        ${f.items.map((x, i) => html`<div class="tpl-row" key=${i}>
          <select aria-label="Fase" value=${x.fase} onChange=${(e) => setI(i, "fase", e.target.value)}>${L.PHASES.filter((p) => p.id !== "cerrado").map((p) => html`<option key=${p.id} value=${p.id}>${p.label}</option>`)}</select>
          <input aria-label="Entregable" value=${x.contenido} onInput=${(e) => setI(i, "contenido", e.target.value)} placeholder="Qué se entrega" />
          <select aria-label="Área" value=${x.area} onChange=${(e) => setI(i, "area", e.target.value)}>${L.AREAS.map((a) => html`<option key=${a.id} value=${a.id}>${a.label}</option>`)}</select>
          <select aria-label="Tipo" value=${x.kind} onChange=${(e) => setI(i, "kind", e.target.value)}>${L.KINDS.map((k) => html`<option key=${k.id} value=${k.id}>${k.label}</option>`)}</select>
          <input aria-label="Desde el día" type="number" min="0" value=${x.desde} onInput=${(e) => setI(i, "desde", e.target.value)} />
          <input aria-label="Hasta el día" type="number" min="0" value=${x.hasta} onInput=${(e) => setI(i, "hasta", e.target.value)} />
          <button type="button" class="btn ghost sm" aria-label="Quitar" onClick=${() => quitar(i)}>✕</button></div>`)}
      </div>
      <div class="inline wrap">
        <button type="button" class="btn sm" onClick=${agregar}>＋ Agregar entregable</button>
        ${f.items.length > 1 && html`<button type="button" class="btn sm ghost" onClick=${ordenar}>Ordenar por fase y fecha</button>`}
        ${!f.items.length && html`<button type="button" class="btn sm ghost" onClick=${() => setF({ ...f, items: desdeBasicas() })}>Empezar con las básicas de cada fase</button>`}
        <span class="spacer"></span>
        <label class="check inline"><input type="checkbox" checked=${f.activa} onChange=${(e) => setF({ ...f, activa: e.target.checked })} /><span>Disponible para usar</span></label>
        <button type="button" class="btn ghost" onClick=${onClose}>Cancelar</button>
        <button type="button" class="btn primary" disabled=${busy} onClick=${guardar}>Guardar plantilla</button>
      </div>
    </div>`;
  }

  function PlantillasGestion() {
    const s = L.useStore();
    const [edit, setEdit] = useState(null); // null | "new" | id
    const list = (s.plantillas || []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    const borrar = async (p) => { if (confirm(`¿Borrar la plantilla «${p.nombre}»? Los proyectos que ya la usaron no cambian.`) && await act().remove("plantillas", p.id)) L.toast("Plantilla borrada"); };
    const duplicar = async (p) => { const r = await act().save("plantillas", null, { nombre: (p.nombre + " (copia)").slice(0, 120), descripcion: p.descripcion || "", activa: false, items: p.items || [], by: s.me.id }); if (r) { setEdit(r.id); L.toast("Copia creada: ajústala y actívala"); } };
    if (edit) return html`<div class="grid"><${Editor} key=${edit} tpl=${edit === "new" ? null : list.find((x) => x.id === edit)} onClose=${() => setEdit(null)} /></div>`;
    return html`<div class="grid">
      <div class="span-12 toolbar"><span class="muted">Los entregables típicos de cada tipo de proyecto de LAP. Al crear un proyecto se elige una y su plan de entregables queda listo en borrador.</span><span class="spacer"></span>
        <button type="button" class="btn primary" onClick=${() => setEdit("new")}>＋ Nueva plantilla</button></div>
      ${list.length ? list.map((p) => { const it = p.items || []; const fases = [...new Set(it.map((x) => x.fase))]; return html`<div class="glass span-6 tpl-card" key=${p.id}>
        <div class="tpl-card-head"><b>${p.nombre}</b>${p.activa === false && html`<span class="tag">Inactiva</span>`}</div>
        ${p.descripcion && html`<p class="muted">${p.descripcion}</p>`}
        <p class="hint">${L.plural(it.length, "entregable", "entregables")} · ${fases.map((f) => label(L.PHASES, f)).join(", ") || "sin fases"}${it.length ? " · unos " + Math.max(...it.map((x) => num(x.hasta))) + " días" : ""}</p>
        <div class="inline"><button type="button" class="btn sm primary" onClick=${() => setEdit(p.id)}>Editar</button><button type="button" class="btn sm ghost" onClick=${() => duplicar(p)}>Duplicar</button><span class="spacer"></span><button type="button" class="btn sm ghost danger" onClick=${() => borrar(p)}>Borrar</button></div>
      </div>`; }) : html`<div class="glass span-12"><${L.Empty} title="Aún no hay plantillas de LAP" text="Crea una por cada tipo de proyecto que maneja el estudio (vivienda, interiorismo, obra…) con sus fases, entregables, área y duración. Puedes empezar con las básicas y ajustarlas.">
          <button type="button" class="btn primary" onClick=${() => setEdit("new")}>Crear la primera plantilla</button><//></div>`}
    </div>`;
  }

  /* ================= bitácora de decisiones del cliente ================= */
  const FUENTES = [{ id: "reunion", label: "Reunión" }, { id: "correo", label: "Correo" }, { id: "whatsapp", label: "WhatsApp" }, { id: "llamada", label: "Llamada" }, { id: "visita", label: "Visita de obra" }, { id: "otro", label: "Otro" }];
  function DecisionesTab({ project }) {
    const s = L.useStore();
    const me = s.me.id;
    const nueva = () => ({ fecha: L.todayIso(), tema: "", decision: "", fuente: "reunion", referencia: "", aprobo: project.client || "", evento: "" });
    const [f, setF] = useState(null);
    const [edit, setEdit] = useState(null);
    const [busca, setBusca] = useState("");
    const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const list = (s.decisiones || []).filter((d) => d.project === project.id && (!busca || norm([d.tema, d.decision, d.aprobo, d.referencia].join(" ")).includes(norm(busca))))
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.created || "").localeCompare(a.created || ""));
    const reuniones = s.eventos.filter((e) => e.project === project.id && e.date <= L.todayIso()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    const guardar = async (e) => {
      e.preventDefault();
      if (!f.decision.trim()) { L.toast("Escribe qué se decidió."); return; }
      const data = { fecha: f.fecha || L.todayIso(), tema: f.tema.trim().slice(0, 120), decision: f.decision.trim().slice(0, 3000), fuente: f.fuente, referencia: f.referencia.trim().slice(0, 500), aprobo: f.aprobo.trim().slice(0, 200), evento: f.evento || "" };
      const r = await act().save("decisiones", edit, edit ? data : { ...data, project: project.id, by: me });
      if (r) { L.toast(edit ? "Decisión actualizada" : "Decisión registrada"); setF(null); setEdit(null); }
    };
    const puede = (d) => d.by === me || q().isDirector();
    const form = f && html`<form class="glass panel dec-form" onSubmit=${guardar}>
      <div class="two"><label class="fld"><span class="lbl">Tema</span><input value=${f.tema} onInput=${(e) => setF({ ...f, tema: e.target.value })} placeholder="Piso de la sala, fachada, presupuesto…" /></label>
        <label class="fld"><span class="lbl">Fecha</span><input type="date" value=${f.fecha} onInput=${(e) => setF({ ...f, fecha: e.target.value })} /></label></div>
      <label class="fld"><span class="lbl">Qué se decidió</span><textarea value=${f.decision} onInput=${(e) => setF({ ...f, decision: e.target.value })} placeholder="El cliente aprobó piso en madera natural roble para sala y comedor."></textarea></label>
      <div class="two"><label class="fld"><span class="lbl">Quién lo aprobó</span><input value=${f.aprobo} onInput=${(e) => setF({ ...f, aprobo: e.target.value })} placeholder="Nombre del cliente o su representante" /></label>
        <label class="fld"><span class="lbl">Dónde quedó</span><select value=${f.fuente} onChange=${(e) => setF({ ...f, fuente: e.target.value })}>${FUENTES.map((x) => html`<option key=${x.id} value=${x.id}>${x.label}</option>`)}</select></label></div>
      ${f.fuente === "reunion" && reuniones.length > 0 && html`<label class="fld"><span class="lbl">Reunión</span><select value=${f.evento} onChange=${(e) => setF({ ...f, evento: e.target.value })}><option value="">Sin enlazar</option>${reuniones.map((e) => html`<option key=${e.id} value=${e.id}>${L.fmtShort(e.date)} · ${e.title}</option>`)}</select></label>`}
      <label class="fld"><span class="lbl">Soporte (opcional)</span><input value=${f.referencia} onInput=${(e) => setF({ ...f, referencia: e.target.value })} placeholder="Asunto del correo, ruta del PDF, captura del WhatsApp…" /></label>
      <div class="inline"><span class="spacer"></span><button type="button" class="btn ghost" onClick=${() => { setF(null); setEdit(null); }}>Cancelar</button><button type="submit" class="btn primary">${edit ? "Guardar" : "Registrar decisión"}</button></div>
    </form>`;
    return html`
      <div class="toolbar"><span class="muted">Lo que el cliente aprobó o pidió, con fecha y de dónde salió. Evita discusiones después.</span><span class="spacer"></span>
        <input class="dec-search" type="search" value=${busca} onInput=${(e) => setBusca(e.target.value)} placeholder="Buscar decisión" aria-label="Buscar decisión" />
        ${!f && html`<button type="button" class="btn primary" onClick=${() => { setEdit(null); setF(nueva()); }}>＋ Registrar decisión</button>`}</div>
      ${form}
      ${list.length ? html`<div class="glass panel dec-list">${list.map((d) => { const ev = d.evento && q().event ? q().event(d.evento) : s.eventos.find((e) => e.id === d.evento); return html`<div class="dec-item" key=${d.id}>
        <div class="dec-date"><b>${L.fmtShort(d.fecha)}</b><small>${label(FUENTES, d.fuente)}</small></div>
        <div class="dec-body">${d.tema && html`<b class="dec-tema">${d.tema}</b>`}<p>${d.decision}</p>
          <small class="muted">${[d.aprobo && "Aprobó " + d.aprobo, ev && html`<a href=${"#evento/" + ev.id}>${ev.title}</a>`, d.referencia, "registró " + L.first(q().name(d.by))].filter(Boolean).map((x, i) => html`${i ? " · " : ""}${x}`)}</small></div>
        ${puede(d) && html`<div class="dec-acts"><button type="button" class="btn sm ghost" onClick=${() => { setEdit(d.id); setF({ fecha: d.fecha, tema: d.tema || "", decision: d.decision, fuente: d.fuente || "otro", referencia: d.referencia || "", aprobo: d.aprobo || "", evento: d.evento || "" }); }}>Editar</button>
          <button type="button" class="btn sm ghost" onClick=${async () => { if (confirm("¿Borrar esta decisión?") && await act().remove("decisiones", d.id)) L.toast("Decisión borrada"); }}>Borrar</button></div>`}
      </div>`; })}</div>`
        : !f && html`<div class="glass"><${L.Empty} small title=${busca ? "Nada con esa búsqueda" : "Sin decisiones registradas"} text="Registra cada aprobación del cliente: materiales, cambios de diseño, presupuesto. Queda con fecha, quién aprobó y dónde quedó (reunión, correo, WhatsApp)." /></div>`}`;
  }

  /* ================= planos: quién tiene qué revisión ================= */
  // Para cada destinatario, la última revisión que recibió de cada plano. Si no es la vigente, está desactualizado.
  function QuienTiene({ project }) {
    const s = L.useStore();
    const planos = s.planos.filter((p) => p.project === project.id);
    const envios = s.envios.filter((e) => e.project === project.id).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const dest = new Map();
    for (const e of envios) {
      const k = (e.destinatario + "|" + (e.empresa || "")).toLowerCase();
      const d = dest.get(k) || { nombre: e.destinatario, empresa: e.empresa || "", planos: {} };
      for (const it of e.items || []) d.planos[it.plano] = { rev: it.rev || "", fecha: e.fecha };
      dest.set(k, d);
    }
    const filas = [...dest.values()].map((d) => {
      const viejos = Object.entries(d.planos).map(([pid, v]) => ({ p: planos.find((x) => x.id === pid), ...v })).filter((x) => x.p && String(x.p.revision || "") !== String(x.rev || ""));
      return { ...d, viejos, total: Object.keys(d.planos).length };
    }).sort((a, b) => b.viejos.length - a.viejos.length || a.nombre.localeCompare(b.nombre, "es"));
    const reenviar = (d) => L.openTool("envios", null, { project: project.id, destinatario: d.nombre, empresa: d.empresa, proposito: "informacion", items: d.viejos.map((x) => ({ plano: x.p.id, codigo: x.p.codigo, nombre: x.p.nombre, rev: x.p.revision })), notas: "Reenvío con las revisiones vigentes." });
    if (!filas.length) return html`<div class="glass"><${L.Empty} small title="Aún no hay envíos" text="Cuando registres envíos, aquí ves qué revisión tiene cada persona y a quién hay que reenviarle planos actualizados." /></div>`;
    return html`<div class="glass panel quien-list">${filas.map((d) => html`<div class="quien-row" key=${d.nombre + d.empresa}>
      <div><b>${d.nombre}</b>${d.empresa && html`<small class="muted"> · ${d.empresa}</small>`}<div class="hint">${L.plural(d.total, "plano recibido", "planos recibidos")}</div></div>
      <div>${d.viejos.length ? d.viejos.map((x) => html`<span class="chip plain state-para_revision" key=${x.p.id} title=${"Recibió el " + L.fmtShort(x.fecha)}><b class="mono">${x.p.codigo}</b> tiene ${x.rev || "—"}, vigente ${x.p.revision || "—"}</span>`) : html`<span class="muted">✓ Tiene todo al día</span>`}</div>
      <div>${d.viejos.length > 0 && html`<button type="button" class="btn sm primary" onClick=${() => reenviar(d)}>Reenviar actualizados</button>`}</div>
    </div>`)}</div>`;
  }

  Object.assign(L, { PlantillasGestion, DecisionesTab, QuienTiene, plantillasActivas: activas, aplicarPlantilla: aplicar, planDesdePlantilla });
})();
