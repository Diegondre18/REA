/* LAP Cerebro: rentabilidad en vivo de cada proyecto y carga del equipo a 4 semanas.
   Lo ven Dirección, Administración y Gestión (pestañas de Gestión). */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, G = () => L.G;
  const num = (v) => Number(v) || 0;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const pname = (pid) => { const p = q().project(pid); return p ? (p.code ? p.code + " · " : "") + p.name : "Sin proyecto"; };
  const COLORS = { verde: "#22a06b", amarillo: "#e5a000", rojo: "#e5484d", gris: "#a0a7b0" };
  const Bar = ({ value, max, level, mark }) => html`<span class="gbar vivo-bar"><i style=${{ width: Math.max(0, Math.min(100, max ? (value / max) * 100 : 0)) + "%", background: level ? COLORS[level] : null }}></i>${mark != null && html`<b class="vivo-mark" style=${{ left: Math.max(0, Math.min(100, mark * 100)) + "%" }} title="Avance del proyecto"></b>`}</span>`;

  /* ---------- rentabilidad en vivo ---------- */
  // Proyecta el cierre del proyecto con el ritmo actual: si con el X% de avance ya se gastó tanto en equipo,
  // al 100% se gastará esa proporción. La obra (proveedores) ya es el costo total contratado.
  function vivo(pid) {
    const s = G().semaforo(pid);
    const r = s.r, h = r.hNormal + r.hExtra;
    const av = s.avance;
    const usoH = r.horasPresupuesto ? h / r.horasPresupuesto : null;
    const proy = av >= 0.1 && r.ingresos ? (() => {
      const equipo = r.equipo / av, fijos = r.fijos / av;
      const costo = r.obra + equipo + fijos;
      return { horas: h / av, costo, margen: ((r.ingresos - costo) / r.ingresos) * 100 };
    })() : null;
    let level = "verde";
    if ((usoH !== null && usoH > 1) || (proy && proy.margen < 0) || (r.margen !== null && r.margen < 0)) level = "rojo";
    else if ((usoH !== null && usoH >= 0.8 && av < usoH - 0.1) || (proy && proy.margen < r.margenObjetivo)) level = "amarillo";
    else if (!r.ingresos && !r.horasPresupuesto) level = "gris";
    return { s, r, h, av, usoH, proy, level };
  }
  function RentaVivo() {
    L.useStore();
    const [ver, setVer] = useState("todos");
    const data = L.state.proyectos.filter((p) => p.status !== "cerrado").map((p) => ({ p, v: vivo(p.id) }))
      .filter((x) => ver === "todos" || x.v.level === "rojo" || x.v.level === "amarillo")
      .sort((a, b) => ({ rojo: 0, amarillo: 1, verde: 2, gris: 3 }[a.v.level] - { rojo: 0, amarillo: 1, verde: 2, gris: 3 }[b.v.level]) || (a.v.proy ? a.v.proy.margen : 999) - (b.v.proy ? b.v.proy.margen : 999));
    const alertas = L.state.proyectos.filter((p) => p.status !== "cerrado").map((p) => ({ p, v: vivo(p.id) })).filter((x) => x.v.usoH !== null && x.v.usoH >= 0.8);
    return html`<div class="grid">
      <div class="span-12 toolbar"><span class="muted">Horas gastadas contra las presupuestadas y el margen al que va a cerrar cada proyecto si sigue al ritmo de hoy. La raya negra en la barra de horas es el avance de las tareas.</span><span class="spacer"></span>
        <${L.Seg} label="Mostrar" value=${ver} onChange=${setVer} options=${[{ id: "todos", label: "Todos" }, { id: "riesgo", label: "Solo en riesgo" }]} /></div>
      ${alertas.length > 0 && html`<div class="span-12 banner glass"><p><strong>${alertas.length === 1 ? "Un proyecto pasó" : alertas.length + " proyectos pasaron"} el 80 % de sus horas:</strong> ${alertas.map((x) => `${pname(x.p.id)} (${Math.round(x.v.usoH * 100)} % de horas con ${Math.round(x.v.av * 100)} % de avance)`).join(" · ")}.</p></div>`}
      <div class="glass span-12 vivo-card">
        <div class="vivo-row vivo-head"><span>Proyecto</span><span>Horas</span><span>Avance</span><span>Margen hoy</span><span>Margen al cierre</span></div>
        ${data.map(({ p, v }) => html`<a class=${"vivo-row lv-" + v.level} key=${p.id} href=${"#proyecto/" + p.id + "/finanzas"}>
          <span class="vivo-name"><i class="luz" style=${{ background: COLORS[v.level] }}></i><b>${pname(p.id)}</b></span>
          <span class="vivo-h">${v.r.horasPresupuesto ? html`<${Bar} value=${v.h} max=${v.r.horasPresupuesto} level=${v.usoH > 1 ? "rojo" : v.usoH >= 0.8 ? "amarillo" : "verde"} mark=${v.av} /><small>${Math.round(v.h)} de ${Math.round(v.r.horasPresupuesto)} h · ${Math.round(v.usoH * 100)} %</small>` : html`<small class="muted">${Math.round(v.h)} h · sin presupuesto de horas</small>`}</span>
          <span class="mono">${Math.round(v.av * 100)} %</span>
          <span class="mono">${v.r.margen !== null ? Math.round(v.r.margen) + " %" : "—"}</span>
          <span class=${L.cx("mono", v.proy && v.proy.margen < 0 ? "neg" : v.proy && v.proy.margen < v.r.margenObjetivo ? "low" : "")}>${v.proy ? Math.round(v.proy.margen) + " %" : html`<small class="muted">${v.r.ingresos ? "falta avance" : "sin contrato"}</small>`}${v.proy && v.r.horasPresupuesto ? html`<small class="muted"> · ~${Math.round(v.proy.horas)} h</small>` : ""}</span>
        </a>`)}
        ${!data.length && html`<p class="note">${ver === "todos" ? "No hay proyectos activos." : "Ningún proyecto está en riesgo."}</p>`}
      </div>
      <p class="span-12 hint">La meta de margen es la de cada proyecto (o la general en Ajustes). El margen al cierre se calcula desde el 10 % de avance. Las horas presupuestadas se ponen en la pestaña Finanzas del proyecto.</p>
    </div>`;
  }

  /* ---------- carga del equipo a 4 semanas ---------- */
  const MED = 4, ALTA = 6;
  const nivel = (n) => (n >= ALTA ? "high" : n >= MED ? "med" : n ? "ok" : "");
  function CargaEquipo() {
    const s = L.useStore();
    const [area, setArea] = useState("todas");
    const lunes = L.monday(L.today());
    const semanas = [0, 1, 2, 3].map((i) => { const a = L.addDays(lunes, 7 * i); return { a: L.iso(a), b: L.iso(L.addDays(a, 6)), n: L.isoWeek(a) }; });
    const t = L.todayIso();
    const gente = q().staff().filter((u) => u.role !== "pantalla" && (area === "todas" || (u.areas || []).includes(area))).sort((x, y) => (x.name || "").localeCompare(y.name || "", "es"));
    const abierta = (x) => x.status !== "terminado" && x.due;
    const filas = gente.map((u) => {
      const celdas = semanas.map((w) => {
        const ini = w.a < t && w === semanas[0] ? t : w.a, fin = L.iso(L.addDays(L.parse(w.a), 4));
        const tareas = s.tareas.filter((x) => abierta(x) && (x.assignees || []).includes(u.id) && (x.start || x.due) <= w.b && x.due >= w.a);
        const aus = s.ausencias.filter((a) => a.user === u.id && a.desde <= w.b && a.hasta >= w.a);
        let libres = 0;
        for (let d = L.parse(ini); L.iso(d) <= fin; d = L.addDays(d, 1)) { const i = L.iso(d); if (L.esHabil(i) && !aus.some((a) => a.desde <= i && a.hasta >= i && a.tipo !== "fuera")) libres++; }
        const proys = [...new Set(tareas.map((x) => x.project).filter(Boolean))];
        return { w, n: tareas.length, tareas, aus, libres, proys, late: tareas.filter((x) => x.due < t).length };
      });
      const total = celdas.reduce((a, c) => a + c.n, 0);
      return { u, celdas, total, espacio: celdas.filter((c) => c.libres > 0 && c.n < MED).length };
    });
    const conEspacio = filas.filter((f) => f.espacio >= 3).map((f) => L.first(f.u.name));
    const cargados = filas.filter((f) => f.celdas.slice(0, 2).some((c) => c.n >= ALTA)).map((f) => L.first(f.u.name));
    const areas = L.AREAS || [];
    return html`<div class="grid">
      <div class="span-12 toolbar"><span class="muted">Tareas abiertas que cada persona tiene en cada semana y los días que puede trabajar (sin fines de semana, festivos ni ausencias). Úsalo antes de aceptar un proyecto nuevo o de repartir trabajo.</span><span class="spacer"></span>
        ${areas.length > 0 && html`<select aria-label="Área" value=${area} onChange=${(e) => setArea(e.target.value)}><option value="todas">Todo el estudio</option>${areas.map((a) => html`<option key=${a.id} value=${a.id}>${a.label}</option>`)}</select>`}</div>
      <div class="glass metrics two span-12" role="list">
        <div class="metric" role="listitem"><b>${conEspacio.length}</b><span>Con espacio en el mes${conEspacio.length ? ": " + conEspacio.join(", ") : ""}</span></div>
        <div class=${L.cx("metric", cargados.length ? "alert" : "zero")} role="listitem"><b>${cargados.length}</b><span>Sobrecargados en las próximas 2 semanas${cargados.length ? ": " + cargados.join(", ") : ""}</span></div>
      </div>
      <div class="glass span-12 carga-card">
        <div class="carga-row carga-head"><span>Persona</span>${semanas.map((w, i) => html`<span key=${w.a}>${i === 0 ? "Esta semana" : i === 1 ? "Próxima" : "Semana " + w.n}<small>${L.fmtShort(w.a)}</small></span>`)}</div>
        ${filas.map((f) => html`<div class="carga-row" key=${f.u.id}>
          <span class="carga-who"><${L.Avatar} id=${f.u.id} cls="sm" /><b>${f.u.name}</b></span>
          ${f.celdas.map((c) => html`<span key=${c.w.a} class=${L.cx("carga-cell", nivel(c.n), !c.libres && "aus")} title=${c.tareas.map((x) => "• " + x.title + (x.project ? " (" + pname(x.project) + ")" : "")).join("\n") || "Sin tareas"}>
            <b>${c.libres ? c.n || "—" : "Ausente"}</b>
            <small>${c.libres ? [L.plural(c.libres, "día", "días"), c.proys.length && L.plural(c.proys.length, "proyecto", "proyectos"), c.late && c.late + "↯"].filter(Boolean).join(" · ") : c.n ? L.plural(c.n, "tarea", "tareas") + " en esas fechas" : ""}</small></span>`)}
        </div>`)}
        ${!filas.length && html`<p class="note">No hay personas en esta área.</p>`}
      </div>
      <p class="span-12 hint"><span class="tl-legend"><i class="ld ok"></i>Normal <i class="ld med"></i>Cargada (${MED}+ tareas) <i class="ld high"></i>Sobrecargada (${ALTA}+) · ↯ atrasadas · pasa el mouse por una casilla para ver las tareas.</span></p>
    </div>`;
  }

  Object.assign(L, { RentaVivo, CargaEquipo, rentaVivo: vivo });
})();
