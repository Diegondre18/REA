/* LAP Cerebro: comercial. Embudo de oportunidades (de prospecto a ganada o perdida, con el motivo) y generador de
   propuestas de honorarios en PDF. Una propuesta ganada se vuelve proyecto con su plantilla y su contrato. */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, act = () => L.act;
  const num = (v) => Number(v) || 0;
  const $ = (n) => L.money(n);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const Icon = (p) => html`<${L.Icon} ...${p} />`;

  const ETAPAS = [
    { id: "prospecto", label: "Prospecto", prob: 10 },
    { id: "reunion", label: "Reunión", prob: 25 },
    { id: "propuesta", label: "Propuesta enviada", prob: 50 },
    { id: "negociacion", label: "Negociación", prob: 75 },
    { id: "ganada", label: "Ganada", prob: 100 },
    { id: "perdida", label: "Perdida", prob: 0 },
  ];
  const ETAPA = Object.fromEntries(ETAPAS.map((e) => [e.id, e]));
  const ABIERTAS = ["prospecto", "reunion", "propuesta", "negociacion"];
  const ORIGENES = { referido: "Referido", cliente_anterior: "Cliente anterior", redes: "Redes sociales", web: "Página web", concurso: "Concurso", aliado: "Aliado", otro: "Otro" };
  const MOTIVOS = { precio: "Precio", tiempos: "Tiempos", alcance: "Alcance", otro_estudio: "Eligió otro estudio", sin_respuesta: "No respondió", desistio: "Desistió del proyecto", otro: "Otro" };
  const TIPOS = { diseno: "Diseño", obra: "Obra", ambos: "Diseño y obra" };

  const FASES_TIPICAS = [
    { nombre: "Levantamiento y concepto", pct: 15, semanas: 2 },
    { nombre: "Anteproyecto", pct: 25, semanas: 4 },
    { nombre: "Proyecto arquitectónico", pct: 35, semanas: 6 },
    { nombre: "Coordinación técnica y licencia", pct: 15, semanas: 4 },
    { nombre: "Acompañamiento en obra", pct: 10, semanas: 0 },
  ];
  const PAGOS_TIPICOS = [
    { concepto: "Anticipo a la firma", pct: 40 },
    { concepto: "Entrega del anteproyecto", pct: 30 },
    { concepto: "Entrega del proyecto arquitectónico", pct: 30 },
  ];
  const propuestaVacia = () => ({
    alcance: "", valorDiseno: 0, costoDirecto: 0, pctAdmin: 10, pctImprevistos: 5, pctUtilidad: 10,
    fases: FASES_TIPICAS.map((x) => ({ ...x })), pagos: PAGOS_TIPICOS.map((x) => ({ ...x })),
    validez: 30, exclusiones: "No incluye estudios de suelos, diseño estructural, diseños técnicos de redes ni el pago de expensas e impuestos de licencia.",
  });

  const ops = () => L.state.oportunidades || [];
  const puedeVer = () => q().isFin();
  const ivaPct = () => (L.G ? num(L.G.cfg().iva) : 19) || 19;

  // Valores de la propuesta: diseño (valor + IVA) y obra por administración delegada AIU (IVA sobre la utilidad).
  function calc(pr, tipo) {
    pr = pr || {};
    const pc = (v, p) => Math.round((num(v) * num(p)) / 100);
    const iva = ivaPct();
    const conD = tipo !== "obra", conO = tipo !== "diseno";
    const d = conD && num(pr.valorDiseno) ? { valor: num(pr.valorDiseno), iva: pc(pr.valorDiseno, iva) } : null;
    if (d) d.total = d.valor + d.iva;
    let o = null;
    if (conO && num(pr.costoDirecto)) {
      const cd = num(pr.costoDirecto), a = pc(cd, pr.pctAdmin), i = pc(cd, pr.pctImprevistos), u = pc(cd, pr.pctUtilidad);
      o = { cd, a, i, u, antesIva: cd + a + i + u, iva: pc(u, iva) };
      o.total = o.antesIva + o.iva;
    }
    const antesIva = (d ? d.valor : 0) + (o ? o.antesIva : 0);
    // Para el embudo cuenta lo que le queda a LAP: los honorarios de diseño y el AIU de la obra.
    const honorarios = (d ? d.valor : 0) + (o ? o.a + o.i + o.u : 0);
    return { d, o, iva, antesIva, total: (d ? d.total : 0) + (o ? o.total : 0), honorarios };
  }
  const valorDe = (op) => num(op.valor) || calc(op.propuesta, op.tipo).honorarios;
  // Sin probabilidad propia (o en 0 estando abierta) vale la de su etapa.
  const probDe = (op) => {
    const v = op.probabilidad;
    if (v === null || v === undefined || v === "" || (!num(v) && ABIERTAS.includes(op.etapa))) return (ETAPA[op.etapa] || {}).prob || 0;
    return num(v);
  };
  const numeroTxt = (op) => (op.numero ? `PRO-${String(op.numero).slice(0, 4)}-${String(op.numero).slice(4).padStart(3, "0")}` : "");
  const diasEn = (op) => {
    const d = op.fechaEtapa || (op.updated || op.created || "").slice(0, 10);
    return d ? Math.max(0, Math.round((L.parse(L.todayIso()) - L.parse(d)) / 864e5)) : 0;
  };

  /* ================= métricas ================= */
  function metricas(lista) {
    const hoy = L.todayIso();
    const hace12 = L.iso(L.addDays(L.today(), -365));
    const abiertas = lista.filter((o) => ABIERTAS.includes(o.etapa));
    const cerradas = lista.filter((o) => (o.etapa === "ganada" || o.etapa === "perdida") && (o.fechaCierre || "") >= hace12);
    const ganadas = cerradas.filter((o) => o.etapa === "ganada");
    const anio = hoy.slice(0, 4);
    const ganadasAnio = lista.filter((o) => o.etapa === "ganada" && (o.fechaCierre || "").startsWith(anio));
    const motivos = {};
    cerradas.filter((o) => o.etapa === "perdida").forEach((o) => { const k = o.motivo || "otro"; motivos[k] = (motivos[k] || 0) + 1; });
    const origen = {};
    ganadas.forEach((o) => { const k = o.origen || "otro"; origen[k] = (origen[k] || 0) + 1; });
    const ciclo = ganadas.filter((o) => o.fechaCierre && o.created).map((o) => (L.parse(o.fechaCierre) - L.parse(o.created.slice(0, 10))) / 864e5).filter((d) => d >= 0);
    return {
      abiertas, pipeline: abiertas.reduce((t, o) => t + valorDe(o), 0),
      ponderado: abiertas.reduce((t, o) => t + (valorDe(o) * probDe(o)) / 100, 0),
      tasa: cerradas.length ? Math.round((ganadas.length / cerradas.length) * 100) : null, cerradas: cerradas.length,
      ganadasAnio: ganadasAnio.length, valorAnio: ganadasAnio.reduce((t, o) => t + valorDe(o), 0),
      motivos: Object.entries(motivos).sort((a, b) => b[1] - a[1]), origen: Object.entries(origen).sort((a, b) => b[1] - a[1]),
      ciclo: ciclo.length ? Math.round(ciclo.reduce((a, b) => a + b, 0) / ciclo.length) : null,
      quietas: abiertas.filter((o) => diasEn(o) >= 21),
    };
  }

  /* ================= vista ================= */
  function Comercial() {
    const s = L.useStore();
    const [resp, setResp] = useState("");
    const [verCerradas, setVerCerradas] = useState(false);
    const [drag, setDrag] = useState(null);
    if (!puedeVer()) return html`<div class="page"><p class="muted">El embudo comercial es para Dirección, Gestión y Administración.</p></div>`;
    const lista = ops().filter((o) => !resp || o.responsable === resp);
    const m = metricas(lista);
    const hace90 = L.iso(L.addDays(L.today(), -90));
    const cols = ETAPAS.filter((e) => verCerradas || ABIERTAS.includes(e.id));
    const deCol = (id) => lista.filter((o) => o.etapa === id && (ABIERTAS.includes(id) || (o.fechaCierre || "") >= hace90 || verCerradas))
      .sort((a, b) => valorDe(b) - valorDe(a));
    const mover = async (op, etapa) => {
      if (!op || op.etapa === etapa) return;
      if (etapa === "perdida" || etapa === "ganada") { L.openSheet("oportunidad", op.id, { cerrar: etapa }); return; }
      await act().save("oportunidades", op.id, { etapa, fechaEtapa: L.todayIso(), probabilidad: ETAPA[etapa].prob, ...(etapa === "propuesta" && !op.fechaPropuesta ? { fechaPropuesta: L.todayIso() } : {}) });
    };
    const responsables = [...new Set(ops().map((o) => o.responsable).filter(Boolean))].map((id) => s.users.find((u) => u.id === id)).filter(Boolean);
    return html`<div class="page comercial">
      <header class="page-head"><div><h1>Comercial</h1><p class="muted">Prospectos y propuestas de honorarios hasta que se ganan o se pierden.</p></div>
        <span class="spacer"></span>
        ${responsables.length > 1 && html`<select class="sel-sm" value=${resp} onChange=${(e) => setResp(e.target.value)} aria-label="Responsable"><option value="">Todos</option>${responsables.map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select>`}
        <label class="check sm"><input type="checkbox" checked=${verCerradas} onChange=${(e) => setVerCerradas(e.target.checked)} /> Ver ganadas y perdidas</label>
        <button type="button" class="btn primary" onClick=${() => L.openSheet("oportunidad", null)}><${Icon} name="plus" /> Nueva oportunidad</button>
      </header>
      <div class="com-kpis">
        <div class="com-kpi"><b>${$(m.pipeline)}</b><small>En juego · ${L.plural(m.abiertas.length, "oportunidad abierta", "oportunidades abiertas")}</small></div>
        <div class="com-kpi"><b>${$(Math.round(m.ponderado))}</b><small>Ponderado por probabilidad</small></div>
        <div class="com-kpi"><b>${m.tasa === null ? "—" : m.tasa + " %"}</b><small>Tasa de cierre (12 meses, ${m.cerradas} cerradas)</small></div>
        <div class="com-kpi"><b>${m.ganadasAnio}</b><small>Ganadas este año · ${$(m.valorAnio)}</small></div>
      </div>
      ${m.quietas.length > 0 && html`<p class="com-aviso">${m.quietas.length === 1 ? "Una oportunidad lleva" : m.quietas.length + " oportunidades llevan"} 3 semanas o más sin moverse: ${m.quietas.slice(0, 4).map((o) => o.nombre).join(", ")}${m.quietas.length > 4 ? "…" : ""}. Vale la pena llamar.</p>`}
      <div class="com-board" style=${"--cols:" + cols.length}>
        ${cols.map((e) => {
          const items = deCol(e.id);
          const tot = items.reduce((t, o) => t + valorDe(o), 0);
          return html`<section key=${e.id} class=${"com-col" + (drag ? " drop" : "")} data-etapa=${e.id}
              onDragOver=${(ev) => { ev.preventDefault(); }} onDrop=${(ev) => { ev.preventDefault(); const op = ops().find((o) => o.id === drag); setDrag(null); mover(op, e.id); }}>
            <header><b>${e.label}</b><span class="muted">${items.length}${tot ? " · " + $(tot) : ""}</span></header>
            ${items.map((o) => html`<article key=${o.id} class=${"com-card " + o.etapa} draggable="true" onDragStart=${() => setDrag(o.id)} onDragEnd=${() => setDrag(null)} onClick=${() => L.openSheet("oportunidad", o.id)} tabindex="0" onKeyDown=${(ev) => ev.key === "Enter" && L.openSheet("oportunidad", o.id)}>
              <b>${o.nombre}</b>
              <span class="muted">${o.clienteNombre || "Sin cliente"}${o.tipo ? " · " + TIPOS[o.tipo] : ""}</span>
              <span class="com-card-foot"><span class="mono">${valorDe(o) ? $(valorDe(o)) : "Sin valor"}</span>
                ${ABIERTAS.includes(o.etapa) ? html`<span class=${"tag" + (diasEn(o) >= 21 ? " warn" : "")}>${probDe(o)} % · ${diasEn(o)} d</span>` : o.etapa === "perdida" ? html`<span class="tag">${MOTIVOS[o.motivo] || "Perdida"}</span>` : o.proyecto ? html`<span class="tag ok">Proyecto</span>` : null}</span>
            </article>`)}
            ${!items.length && html`<p class="muted com-vacio">${e.id === "prospecto" ? "Agrega aquí a quien preguntó por un proyecto." : "—"}</p>`}
          </section>`;
        })}
      </div>
      <div class="com-analisis">
        <section><h3>Por qué se pierden (12 meses)</h3>${m.motivos.length ? m.motivos.map(([k, n]) => html`<div key=${k} class="com-bar"><span>${MOTIVOS[k] || k}</span><i style=${"width:" + Math.round((n / m.motivos[0][1]) * 100) + "%"}></i><b>${n}</b></div>`) : html`<p class="muted">Aún no hay oportunidades perdidas.</p>`}</section>
        <section><h3>De dónde llegan las que se ganan</h3>${m.origen.length ? m.origen.map(([k, n]) => html`<div key=${k} class="com-bar"><span>${ORIGENES[k] || k}</span><i style=${"width:" + Math.round((n / m.origen[0][1]) * 100) + "%"}></i><b>${n}</b></div>`) : html`<p class="muted">Aún no hay oportunidades ganadas.</p>`}
          ${m.ciclo !== null && html`<p class="muted">En promedio, una oportunidad tarda ${m.ciclo} días en ganarse.</p>`}</section>
      </div>
    </div>`;
  }

  /* ================= oportunidad y propuesta ================= */
  function OportunidadSheet({ id, defaults }) {
    const s = L.useStore();
    const op = id ? ops().find((o) => o.id === id) : null;
    const cerrar = (defaults && defaults.cerrar) || "";
    const [f, setF] = useState(() => {
      const base = op ? { ...op, propuesta: { ...propuestaVacia(), ...(op.propuesta || {}) } }
        : { nombre: "", cliente: "", clienteNombre: "", contacto: "", origen: "referido", tipo: "diseno", ubicacion: "", area: "", etapa: "prospecto", valor: "", probabilidad: "", responsable: s.me.id, notas: "", motivo: "", motivoNota: "", propuesta: propuestaVacia() };
      if (cerrar) base.etapa = cerrar;
      return base;
    });
    const [tab, setTab] = useState(cerrar === "perdida" ? "datos" : (op && op.propuesta && (op.propuesta.valorDiseno || op.propuesta.costoDirecto)) || cerrar === "ganada" ? "propuesta" : "datos");
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => { const v = e && e.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e; setF((x) => ({ ...x, [k]: v })); };
    const setP = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, propuesta: { ...x.propuesta, [k]: v } })); };
    const pr = f.propuesta;
    const c = calc(pr, f.tipo);
    const clientes = s.contactos.filter((x) => x.tipo === "cliente").sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
    const listaSet = (k, i, campo) => (e) => { const v = e.target.value; setF((x) => ({ ...x, propuesta: { ...x.propuesta, [k]: x.propuesta[k].map((r, j) => (j === i ? { ...r, [campo]: v } : r)) } })); };
    const listaAdd = (k, row) => setF((x) => ({ ...x, propuesta: { ...x.propuesta, [k]: [...(x.propuesta[k] || []), row] } }));
    const listaDel = (k, i) => setF((x) => ({ ...x, propuesta: { ...x.propuesta, [k]: x.propuesta[k].filter((_, j) => j !== i) } }));
    const sumaPagos = (pr.pagos || []).reduce((t, r) => t + num(r.pct), 0);
    const sumaFases = (pr.fases || []).reduce((t, r) => t + num(r.pct), 0);

    const body = () => {
      const cli = s.contactos.find((x) => x.id === f.cliente);
      const etapaCambia = !op || op.etapa !== f.etapa;
      const limpiaP = {
        ...pr, valorDiseno: num(pr.valorDiseno), costoDirecto: num(pr.costoDirecto), pctAdmin: num(pr.pctAdmin), pctImprevistos: num(pr.pctImprevistos), pctUtilidad: num(pr.pctUtilidad), validez: num(pr.validez) || 30,
        fases: (pr.fases || []).filter((r) => (r.nombre || "").trim()).map((r) => ({ nombre: r.nombre.trim(), pct: num(r.pct), semanas: num(r.semanas) })),
        pagos: (pr.pagos || []).filter((r) => (r.concepto || "").trim()).map((r) => ({ concepto: r.concepto.trim(), pct: num(r.pct) })),
      };
      return {
        nombre: f.nombre.trim(), cliente: cli ? cli.id : "", clienteNombre: cli ? cli.nombre : (f.clienteNombre || "").trim(), contacto: (f.contacto || "").trim(),
        origen: f.origen || "", tipo: f.tipo || "", ubicacion: (f.ubicacion || "").trim(), area: num(f.area), etapa: f.etapa,
        valor: num(f.valor), probabilidad: f.probabilidad === "" || f.probabilidad === null ? (etapaCambia ? ETAPA[f.etapa].prob : probDe(op || f)) : num(f.probabilidad),
        responsable: f.responsable || s.me.id, notas: f.notas || "", motivo: f.etapa === "perdida" ? f.motivo || "otro" : "", motivoNota: f.etapa === "perdida" ? (f.motivoNota || "").trim() : "",
        propuesta: limpiaP,
        ...(etapaCambia ? { fechaEtapa: L.todayIso() } : {}),
        ...(f.etapa === "ganada" || f.etapa === "perdida" ? { fechaCierre: (op && op.fechaCierre && !etapaCambia) ? op.fechaCierre : L.todayIso() } : { fechaCierre: "" }),
        ...(f.etapa === "propuesta" && !(op && op.fechaPropuesta) ? { fechaPropuesta: L.todayIso() } : {}),
        ...(!op ? { by: s.me.id } : {}),
      };
    };
    const guardar = async (extra) => {
      if (!f.nombre.trim()) { L.toast("Escribe el nombre de la oportunidad."); setTab("datos"); return null; }
      if (f.etapa === "perdida" && !f.motivo) { L.toast("Elige por qué se perdió: es lo que permite aprender del embudo."); setTab("datos"); return null; }
      return act().save("oportunidades", op ? op.id : null, { ...body(), ...(extra || {}) });
    };
    const save = async () => {
      if (f.etapa === "ganada" && !(op && op.proyecto)) { await ganar(); return; }
      const r = await guardar();
      if (r) { L.toast(op ? "Cambios guardados" : "Oportunidad creada"); L.closeSheet(); }
    };
    const ganar = async () => {
      const r = await guardar({ etapa: "ganada" });
      if (!r) return;
      let cli = s.contactos.find((x) => x.id === r.cliente);
      if (!cli && (r.clienteNombre || "").trim()) {
        cli = await act().save("contactos", null, { tipo: "cliente", nombre: r.clienteNombre.trim(), proyectos: [] });
        if (cli) await act().silencioso("oportunidades", r.id, { cliente: cli.id });
      }
      L.toast("¡Ganada! Ahora crea el proyecto: elige la plantilla y quién lo dirige.");
      L.openSheet("project", null, { name: r.nombre, cliente: cli ? cli.id : "", client: cli ? cli.nombre : "", phase: f.tipo === "obra" ? "obra" : "anteproyecto",
        notes: [r.ubicacion && "Ubicación: " + r.ubicacion, r.area && "Área: " + r.area + " m²", (r.propuesta || {}).alcance].filter(Boolean).join("\n"), _oportunidad: r.id });
    };
    const pdf = async () => {
      if (!num(pr.valorDiseno) && !num(pr.costoDirecto)) { L.toast("Escribe el valor de los honorarios de diseño o el costo directo de la obra."); return; }
      setBusy(true);
      try {
        let numero = op && op.numero;
        if (!numero) {
          const anio = L.todayIso().slice(0, 4);
          const max = ops().filter((o) => String(o.numero || "").startsWith(anio)).reduce((m, o) => Math.max(m, num(o.numero)), num(anio + "000"));
          numero = max + 1;
        }
        const extra = { numero, ...(ABIERTAS.indexOf(f.etapa) < 2 ? { etapa: "propuesta", fechaEtapa: L.todayIso(), probabilidad: ETAPA.propuesta.prob } : {}) };
        const r = await guardar(extra);
        if (!r) return;
        const doc = propuestaHtml(r);
        const name = `Propuesta ${numeroTxt(r)} ${(r.nombre || "").replace(/[\\/:*?"<>|]/g, "")}.pdf`.replace(/\s+/g, " ");
        if (L.desk && L.desk.printPdf) {
          const x = await L.desk.printPdf(doc, name);
          if (x && x.ok) { L.toast("Propuesta guardada en PDF" + (extra.etapa ? " y la oportunidad pasó a «Propuesta enviada»" : "")); L.closeSheet(); }
          else if (x && !x.canceled) L.toast("No se pudo crear el PDF" + (x.error ? ": " + x.error : "."));
        } else {
          const w = window.open("", "_blank");
          if (!w) { L.toast("El navegador bloqueó la ventana de la propuesta."); return; }
          w.document.write(doc); w.document.close(); setTimeout(() => w.print(), 800); L.closeSheet();
        }
      } finally { setBusy(false); }
    };
    const borrar = async () => { if (op && await act().remove("oportunidades", op.id)) L.closeSheet(); };

    const footer = html`
      ${op && html`<${L.DeleteButton} onConfirm=${borrar} />`}
      <span class="spacer"></span>
      <button type="button" class="btn" disabled=${busy} onClick=${pdf}><${Icon} name="pdf" /> ${busy ? "Generando…" : "Propuesta en PDF"}</button>
      ${op && op.proyecto ? html`<a class="btn" href=${"#proyecto/" + op.proyecto} onClick=${L.closeSheet}>Ver proyecto</a>` : null}
      <button type="submit" class="btn primary">${f.etapa === "ganada" && !(op && op.proyecto) ? "Ganada: crear proyecto" : "Guardar"}</button>`;
    const fld = (label, idf, input, hint) => html`<${L.Field} label=${label} id=${idf} hint=${hint}>${input}<//>`;
    return html`<${L.Sheet} title=${op ? op.nombre : "Nueva oportunidad"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer} wide=${true}>
      <div class="seg com-tabs">
        <button type="button" aria-pressed=${tab === "datos"} onClick=${() => setTab("datos")}>Oportunidad</button>
        <button type="button" aria-pressed=${tab === "propuesta"} onClick=${() => setTab("propuesta")}>Propuesta de honorarios${op && op.numero ? " · " + numeroTxt(op) : ""}</button>
      </div>
      ${tab === "datos" ? html`
        ${fld("Nombre", "op-n", html`<input id="op-n" value=${f.nombre} onInput=${set("nombre")} placeholder="Casa Mesa, remodelación apartamento 502…" />`)}
        <div class="two">
          ${fld("Cliente del directorio", "op-c", html`<select id="op-c" value=${f.cliente || ""} onChange=${set("cliente")}><option value="">— Aún no está en el directorio —</option>${clientes.map((x) => html`<option key=${x.id} value=${x.id}>${x.nombre}</option>`)}</select>`)}
          ${!f.cliente ? fld("Nombre del cliente", "op-cn", html`<input id="op-cn" value=${f.clienteNombre || ""} onInput=${set("clienteNombre")} />`, "Al ganarla, se agrega al directorio.") : fld("Contacto", "op-ct", html`<input id="op-ct" value=${f.contacto || ""} onInput=${set("contacto")} placeholder="Teléfono o correo" />`)}
        </div>
        ${!f.cliente && fld("Contacto", "op-ct", html`<input id="op-ct" value=${f.contacto || ""} onInput=${set("contacto")} placeholder="Teléfono o correo" />`)}
        <div class="three">
          ${fld("Tipo", "op-t", html`<select id="op-t" value=${f.tipo} onChange=${set("tipo")}>${Object.entries(TIPOS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select>`)}
          ${fld("Cómo llegó", "op-o", html`<select id="op-o" value=${f.origen} onChange=${set("origen")}>${Object.entries(ORIGENES).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select>`)}
          ${fld("Responsable", "op-r", html`<select id="op-r" value=${f.responsable} onChange=${set("responsable")}>${q().staff().map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select>`)}
        </div>
        <div class="two">
          ${fld("Ubicación", "op-u", html`<input id="op-u" value=${f.ubicacion || ""} onInput=${set("ubicacion")} />`)}
          ${fld("Área (m²)", "op-a", html`<input id="op-a" type="number" min="0" value=${f.area || ""} onInput=${set("area")} />`)}
        </div>
        <div class="three">
          ${fld("Etapa", "op-e", html`<select id="op-e" value=${f.etapa} onChange=${(e) => setF((x) => ({ ...x, etapa: e.target.value, probabilidad: "" }))}>${ETAPAS.map((e) => html`<option key=${e.id} value=${e.id}>${e.label}</option>`)}</select>`)}
          ${fld("Probabilidad (%)", "op-p", html`<input id="op-p" type="number" min="0" max="100" value=${f.probabilidad === "" || f.probabilidad === null || f.probabilidad === undefined ? "" : f.probabilidad} placeholder=${String((ETAPA[f.etapa] || {}).prob)} onInput=${set("probabilidad")} />`)}
          ${fld("Valor estimado", "op-v", html`<input id="op-v" type="number" min="0" value=${f.valor || ""} placeholder=${c.honorarios ? String(c.honorarios) : ""} onInput=${set("valor")} />`, c.honorarios ? "Vacío = los honorarios de la propuesta." : "Lo que le quedaría a LAP.")}
        </div>
        ${f.etapa === "perdida" && html`<div class="com-perdida">
          ${fld("¿Por qué se perdió?", "op-m", html`<select id="op-m" value=${f.motivo || ""} onChange=${set("motivo")}><option value="">— Elige —</option>${Object.entries(MOTIVOS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select>`)}
          ${fld("Detalle", "op-mn", html`<input id="op-mn" value=${f.motivoNota || ""} onInput=${set("motivoNota")} placeholder="Lo que dijo el cliente, con quién se fue…" />`)}
        </div>`}
        ${fld("Notas", "op-no", html`<textarea id="op-no" value=${f.notas || ""} onInput=${set("notas")} placeholder="Qué busca, presupuesto que mencionó, próximos pasos…"></textarea>`)}
      ` : html`
        ${fld("Alcance", "pr-al", html`<textarea id="pr-al" rows="4" value=${pr.alcance || ""} onInput=${setP("alcance")} placeholder="Diseño arquitectónico de vivienda unifamiliar de dos pisos, incluye…"></textarea>`)}
        ${f.tipo !== "obra" && html`<h4 class="com-h">Honorarios de diseño</h4>
          <div class="two">${fld("Valor antes de IVA", "pr-vd", html`<input id="pr-vd" type="number" min="0" value=${pr.valorDiseno || ""} onInput=${setP("valorDiseno")} />`, f.area && num(pr.valorDiseno) ? $(Math.round(num(pr.valorDiseno) / num(f.area))) + " por m²" : "")}
            <div class="com-tot">${c.d ? html`<span>IVA ${c.iva} %</span><b>${$(c.d.iva)}</b><span>Total diseño</span><b>${$(c.d.total)}</b>` : html`<span class="muted">Escribe el valor para ver el IVA y el total.</span>`}</div></div>
          <div class="com-lista"><div class="com-lista-h"><b>Fases</b><span class="muted">${sumaFases === 100 ? "Suman 100 %" : html`<span class="warn-txt">Suman ${sumaFases} %</span>`}</span></div>
            ${(pr.fases || []).map((r, i) => html`<div key=${i} class="com-row"><input value=${r.nombre} onInput=${listaSet("fases", i, "nombre")} aria-label="Fase" /><input type="number" min="0" max="100" value=${r.pct} onInput=${listaSet("fases", i, "pct")} aria-label="Porcentaje" /><span class="muted">%</span><input type="number" min="0" value=${r.semanas} onInput=${listaSet("fases", i, "semanas")} aria-label="Semanas" /><span class="muted">sem</span><button type="button" class="btn ghost sm" onClick=${() => listaDel("fases", i)} aria-label="Quitar"><${Icon} name="trash" /></button></div>`)}
            <button type="button" class="btn ghost sm" onClick=${() => listaAdd("fases", { nombre: "", pct: 0, semanas: 0 })}><${Icon} name="plus" /> Fase</button></div>`}
        ${f.tipo !== "diseno" && html`<h4 class="com-h">Obra por administración (AIU)</h4>
          <div class="four">
            ${fld("Costo directo", "pr-cd", html`<input id="pr-cd" type="number" min="0" value=${pr.costoDirecto || ""} onInput=${setP("costoDirecto")} />`)}
            ${fld("Administración %", "pr-a", html`<input id="pr-a" type="number" min="0" step="0.5" value=${pr.pctAdmin} onInput=${setP("pctAdmin")} />`)}
            ${fld("Imprevistos %", "pr-i", html`<input id="pr-i" type="number" min="0" step="0.5" value=${pr.pctImprevistos} onInput=${setP("pctImprevistos")} />`)}
            ${fld("Utilidad %", "pr-u", html`<input id="pr-u" type="number" min="0" step="0.5" value=${pr.pctUtilidad} onInput=${setP("pctUtilidad")} />`)}
          </div>
          ${c.o && html`<div class="com-tot wide"><span>AIU</span><b>${$(c.o.a + c.o.i + c.o.u)}</b><span>IVA sobre la utilidad</span><b>${$(c.o.iva)}</b><span>Total obra</span><b>${$(c.o.total)}</b></div>`}`}
        <div class="com-lista"><div class="com-lista-h"><b>Forma de pago${f.tipo === "ambos" ? " (diseño)" : ""}</b><span class="muted">${sumaPagos === 100 ? "Suman 100 %" : html`<span class="warn-txt">Suman ${sumaPagos} %</span>`}</span></div>
          ${(pr.pagos || []).map((r, i) => html`<div key=${i} class="com-row pagos"><input value=${r.concepto} onInput=${listaSet("pagos", i, "concepto")} aria-label="Concepto" /><input type="number" min="0" max="100" value=${r.pct} onInput=${listaSet("pagos", i, "pct")} aria-label="Porcentaje" /><span class="muted">%</span><span class="mono muted">${c.d ? $(Math.round((c.d.total * num(r.pct)) / 100)) : ""}</span><button type="button" class="btn ghost sm" onClick=${() => listaDel("pagos", i)} aria-label="Quitar"><${Icon} name="trash" /></button></div>`)}
          <button type="button" class="btn ghost sm" onClick=${() => listaAdd("pagos", { concepto: "", pct: 0 })}><${Icon} name="plus" /> Pago</button></div>
        <div class="two">
          ${fld("Validez (días)", "pr-va", html`<input id="pr-va" type="number" min="1" value=${pr.validez} onInput=${setP("validez")} />`)}
          <div class="com-tot"><span>Total de la propuesta</span><b>${$(c.total)}</b><span>Honorarios para LAP</span><b>${$(c.honorarios)}</b></div>
        </div>
        ${fld("No incluye", "pr-ex", html`<textarea id="pr-ex" rows="3" value=${pr.exclusiones || ""} onInput=${setP("exclusiones")}></textarea>`)}
        <p class="muted">«Propuesta en PDF» le pone el consecutivo (PRO-año-número), la guarda y, si estaba en prospecto o reunión, la pasa a «Propuesta enviada».</p>
      `}
    <//>`;
  }

  /* ================= PDF ================= */
  function propuestaHtml(op) {
    const pr = { ...propuestaVacia(), ...(op.propuesta || {}) };
    const c = calc(pr, op.tipo);
    const sym = document.getElementById("lap-sym");
    const logo = sym ? `<svg viewBox="${sym.getAttribute("viewBox")}" class="logo">${sym.innerHTML}</svg>` : "";
    const base = location.href.replace(/#.*$/, "").replace(/[^/]*$/, "");
    const hoy = L.todayIso();
    const vence = L.iso(L.addDays(L.today(), num(pr.validez) || 30));
    const resp = (L.state.users || []).find((u) => u.id === op.responsable);
    const fases = (pr.fases || []).filter((x) => x.nombre);
    const semanas = fases.reduce((t, x) => t + num(x.semanas), 0);
    const pagos = (pr.pagos || []).filter((x) => x.concepto);
    const p = (t) => esc(t).replace(/\n/g, "<br>");
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><base href="${base}"><title>Propuesta ${esc(numeroTxt(op))}</title><style>
      @font-face { font-family: "Hanken Grotesk"; font-weight: 400; src: url("vendor/fonts/hanken-grotesk-400.woff2") format("woff2"); }
      @font-face { font-family: "Hanken Grotesk"; font-weight: 600; src: url("vendor/fonts/hanken-grotesk-600.woff2") format("woff2"); }
      @page { size: Letter; margin: 18mm 17mm 20mm; }
      * { box-sizing: border-box; } body { font: 10.5pt/1.55 "Hanken Grotesk", sans-serif; color: #17213b; margin: 0; }
      header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0057ff; padding-bottom: 10px; margin-bottom: 18px; }
      .logo { width: 46px; height: 40px; color: #0057ff; } .brand b { display: block; letter-spacing: .32em; font-size: 13pt; } .brand small { color: #5b6476; }
      header .num { margin-left: auto; text-align: right; } header .num b { font-size: 13pt; color: #0057ff; display: block; } header .num small { color: #5b6476; }
      h1 { font-size: 20pt; font-weight: 600; margin: 0 0 2px; } .sub { color: #5b6476; margin: 0 0 16px; }
      h2 { font-size: 10pt; letter-spacing: .16em; text-transform: uppercase; color: #0057ff; margin: 20px 0 6px; }
      .para { margin: 0 0 6px; } .muted { color: #8a92a6; }
      table { width: 100%; border-collapse: collapse; font-size: 10pt; } td, th { border-bottom: 1px solid #dfe3ec; padding: 6px 6px; text-align: left; vertical-align: top; }
      th { color: #5b6476; font-weight: 600; font-size: 8.5pt; } td.r, th.r { text-align: right; white-space: nowrap; } tr.tot td { font-weight: 600; border-bottom: 2px solid #17213b; } tr.gran td { font-size: 12pt; font-weight: 600; color: #0057ff; border-bottom: 0; }
      .firma { margin-top: 36px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; } .firma div { border-top: 1px solid #17213b; padding-top: 6px; font-size: 9.5pt; }
      footer { position: fixed; bottom: -12mm; left: 0; right: 0; font-size: 8pt; color: #8a92a6; display: flex; justify-content: space-between; }
    </style></head><body>
      <header>${logo}<div class="brand"><b>LAP</b><small>Left Angle Partnership</small></div><div class="num"><small>Propuesta de honorarios</small><b>${esc(numeroTxt(op))}</b><small>${esc(L.fmtLong(hoy))}</small></div></header>
      <h1>${esc(op.nombre)}</h1>
      <p class="sub">${esc([op.clienteNombre && "Para " + op.clienteNombre, op.ubicacion, op.area ? op.area + " m²" : ""].filter(Boolean).join(" · "))}</p>
      ${pr.alcance ? `<h2>Alcance</h2><p class="para">${p(pr.alcance)}</p>` : ""}
      ${c.d && fases.length ? `<h2>Fases del diseño</h2><table><tr><th>Fase</th><th class="r">Duración</th><th class="r">% de honorarios</th><th class="r">Valor</th></tr>
        ${fases.map((x) => `<tr><td>${esc(x.nombre)}</td><td class="r">${num(x.semanas) ? num(x.semanas) + (num(x.semanas) === 1 ? " semana" : " semanas") : "—"}</td><td class="r">${num(x.pct)} %</td><td class="r">${esc($(Math.round((c.d.valor * num(x.pct)) / 100)))}</td></tr>`).join("")}
        ${semanas ? `<tr><td class="muted" colspan="4">Duración estimada del diseño: ${semanas} semanas, contadas desde el anticipo y la entrega de la información.</td></tr>` : ""}</table>` : ""}
      <h2>Valor</h2><table>
        ${c.d ? `<tr><td>Honorarios de diseño</td><td class="r">${esc($(c.d.valor))}</td></tr><tr><td>IVA ${c.iva} %</td><td class="r">${esc($(c.d.iva))}</td></tr><tr class="tot"><td>Total diseño</td><td class="r">${esc($(c.d.total))}</td></tr>` : ""}
        ${c.o ? `<tr><td>Costo directo de obra (estimado)</td><td class="r">${esc($(c.o.cd))}</td></tr>
          <tr><td>Administración ${num(pr.pctAdmin)} %</td><td class="r">${esc($(c.o.a))}</td></tr><tr><td>Imprevistos ${num(pr.pctImprevistos)} %</td><td class="r">${esc($(c.o.i))}</td></tr>
          <tr><td>Utilidad ${num(pr.pctUtilidad)} %</td><td class="r">${esc($(c.o.u))}</td></tr><tr><td>IVA ${c.iva} % sobre la utilidad</td><td class="r">${esc($(c.o.iva))}</td></tr>
          <tr class="tot"><td>Total obra</td><td class="r">${esc($(c.o.total))}</td></tr>` : ""}
        ${c.d && c.o ? `<tr class="gran"><td>Total de la propuesta</td><td class="r">${esc($(c.total))}</td></tr>` : ""}
      </table>
      ${pagos.length && c.d ? `<h2>Forma de pago${c.o ? " del diseño" : ""}</h2><table><tr><th>Pago</th><th class="r">%</th><th class="r">Valor con IVA</th></tr>
        ${pagos.map((x) => `<tr><td>${esc(x.concepto)}</td><td class="r">${num(x.pct)} %</td><td class="r">${esc($(Math.round((c.d.total * num(x.pct)) / 100)))}</td></tr>`).join("")}</table>` : ""}
      ${c.o ? `<p class="para muted">La obra se ejecuta por administración delegada: el costo directo es un estimado y se factura según lo ejecutado, con el AIU sobre el costo real.</p>` : ""}
      ${pr.exclusiones ? `<h2>No incluye</h2><p class="para">${p(pr.exclusiones)}</p>` : ""}
      <h2>Vigencia</h2><p class="para">Esta propuesta es válida hasta el ${esc(L.fmtLong(vence))}.</p>
      <div class="firma"><div><b>${esc(resp ? resp.name : "LAP")}</b><br>LAP · Left Angle Partnership</div><div><b>Aceptada por</b><br>${esc(op.clienteNombre || "El cliente")}</div></div>
      <footer><span>LAP · ${esc(numeroTxt(op))} · ${esc(op.nombre)}</span><span>${esc(L.fmtLong(hoy))}</span></footer>
    </body></html>`;
  }

  /* ================= ganada → proyecto ================= */
  // Lo llama la hoja del proyecto al crearlo desde una oportunidad: amarra la oportunidad y carga el contrato del cliente.
  async function oportunidadGanada(opId, proyectoId) {
    const op = ops().find((o) => o.id === opId);
    if (!op) return;
    await act().silencioso("oportunidades", op.id, { etapa: "ganada", proyecto: proyectoId, fechaCierre: op.fechaCierre || L.todayIso(), probabilidad: 100 });
    if (!q().isFin() || !L.G) return;
    const pr = op.propuesta || {};
    const conD = op.tipo !== "obra" && num(pr.valorDiseno), conO = op.tipo !== "diseno" && num(pr.costoDirecto);
    if (!conD && !conO) return;
    if ((L.state.pfin || []).some((x) => x.proyecto === proyectoId)) return;
    const cli = L.state.contactos.find((x) => x.id === op.cliente) || null;
    const parte = (t, extra) => ({ activo: true, entidad: "lap", efectivo: false, adicionales: [], retenciones: L.G.retencionesDe({}, t, cli), ...extra });
    const diseno = conD ? parte("diseno", { valor: num(pr.valorDiseno) }) : { activo: false };
    const obra = conO ? parte("obra", { costoDirecto: num(pr.costoDirecto), pctAdmin: num(pr.pctAdmin), pctImprevistos: num(pr.pctImprevistos), pctUtilidad: num(pr.pctUtilidad) }) : { activo: false };
    const c = L.G.contratoCliente({ diseno, obra, proyecto: proyectoId }, cli);
    await act().save("proyecto_finanzas", null, { proyecto: proyectoId, diseno, obra, tipoContrato: "", valorContrato: c ? c.ingreso : 0 });
  }

  // Hallazgos para Gestión: oportunidades quietas y propuestas por vencer.
  function hallazgos() {
    if (!puedeVer()) return [];
    const out = [];
    const quietas = ops().filter((o) => ABIERTAS.includes(o.etapa) && diasEn(o) >= 21);
    if (quietas.length) out.push({ key: "com-quietas", level: "media", detail: "Una llamada a tiempo recupera muchas.", title: quietas.length === 1 ? `«${quietas[0].nombre}» lleva ${diasEn(quietas[0])} días sin moverse en el embudo` : `${quietas.length} oportunidades llevan 3 semanas o más sin moverse`, go: "#comercial" });
    const hoy = L.todayIso(), en5 = L.iso(L.addDays(L.today(), 5));
    ops().filter((o) => ["propuesta", "negociacion"].includes(o.etapa) && o.fechaPropuesta).forEach((o) => {
      const vence = L.iso(L.addDays(L.parse(o.fechaPropuesta), num((o.propuesta || {}).validez) || 30));
      if (vence >= hoy && vence <= en5) out.push({ key: "com-vence" + o.id, level: "media", detail: "Llama al cliente antes de que venza o renuévala.", title: `La propuesta de «${o.nombre}» vence el ${L.fmtShort(vence)}`, go: "#comercial" });
    });
    return out;
  }

  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), oportunidad: OportunidadSheet };
  Object.assign(L, { Comercial, oportunidadGanada, propuestaHtml, comercialHallazgos: hallazgos, comercialCalc: calc });
})();
