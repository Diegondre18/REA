/* LAP Cerebro: Mi día (al abrir) y lo que le pediste a otros. */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, act = () => L.act;
  const open = (x) => x.status !== "terminado";
  const pname = (id) => { const p = L.q.project(id); return p ? p.code || p.name : ""; };
  const who = (ids) => (ids || []).map((id) => L.first((L.q.user(id) || {}).name || "")).filter(Boolean).join(", ");

  // Tareas que yo pedí (creé y asigné) a otras personas y siguen abiertas.
  const pedidas = (me) => L.state.tareas.filter((x) => open(x) && x.asignadaPor === me && (x.assignees || []).length && !(x.assignees || []).includes(me));

  function PendientesOtros({ cls = "span-12", limite = 0 }) {
    const s = L.useStore();
    const t = L.todayIso();
    const list = pedidas(s.me.id).sort(L.byDue);
    const grupos = {};
    for (const x of list) { const k = (x.assignees || [])[0]; (grupos[k] = grupos[k] || []).push(x); }
    const keys = Object.keys(grupos).sort((a, b) => grupos[b].filter((x) => x.due && x.due < t).length - grupos[a].filter((x) => x.due && x.due < t).length || who([a]).localeCompare(who([b]), "es"));
    const atr = list.filter((x) => x.due && x.due < t).length;
    return html`<${L.Panel} title="Lo que le pediste a otros" cls=${cls} action=${html`<span class=${L.cx("tag", atr && "warn")}>${atr ? atr + " atrasada" + (atr > 1 ? "s" : "") : list.length}</span>`}>
      <div class="rows">${list.length ? keys.map((k) => { const items = limite ? grupos[k].slice(0, limite) : grupos[k]; return html`<div key=${k}>
        <div class="group-label">${who([k]) || "Sin asignar"}<span class="mono">${grupos[k].length}</span></div>
        ${items.map((x) => html`<div class="row" key=${x.id} onClick=${() => L.openTask(x.id)}><span class="glyph" data-s=${x.status}></span>
          <span class="row-body"><b>${x.title}</b><span class="row-meta">${[pname(x.project), (x.assignees || []).length > 1 && "con " + who(x.assignees.slice(1)), x.progress ? x.progress + "%" : null].filter(Boolean).map((m) => html`<span key=${m}>${m}</span>`)}</span></span>
          ${x.due && html`<${L.Due} task=${x} />`}</div>`)}
        ${items.length < grupos[k].length && html`<p class="hint">y ${grupos[k].length - items.length} más</p>`}</div>`; })
        : html`<p class="note">No tienes tareas abiertas que le hayas pedido a otra persona.</p>`}</div>
    <//>`;
  }

  // Minutos medidos hoy (automáticos y manuales).
  const minHoy = (me) => (L.state.tiempos || []).filter((x) => x.user === me && x.fecha === L.todayIso()).reduce((a, x) => a + (Number(x.minutos) || 0) + (Number(x.extra) || 0), 0);

  function MiDia() {
    const s = L.useStore();
    const me = s.me, t = L.todayIso(), ayer = L.iso(L.addDays(L.today(), -1));
    const mias = q().myTasks(me.id).filter(open).sort(L.byDue);
    const late = mias.filter((x) => x.due && x.due < t);
    const hoy = mias.filter((x) => x.due === t || (x.status === "en_curso" && !(x.due && x.due < t) && x.due !== t));
    const nuevas = mias.filter((x) => x.asignadaPor && x.asignadaPor !== me.id && String(x.created || "").slice(0, 10) >= ayer && !late.includes(x) && !hoy.includes(x));
    const reun = q().myEvents(me.id).filter((e) => e.date === t).sort((a, b) => L.eventStamp(a).localeCompare(L.eventStamp(b)));
    const [busy, setBusy] = useState("");
    const activas = q().activas(me);
    const empezar = async (id, on) => {
      setBusy(id); await act().toggleWorking(id, on); setBusy("");
      const n = q().activas(L.state.me).length;
      L.toast(on ? (n > 1 ? "Listo: el tiempo se reparte entre " + n + " tareas" : "Listo: el tiempo se cuenta para esa tarea") : n ? "Listo: esa tarea dejó de contar" : "Listo: ya no se cuenta tiempo");
    };
    const fila = (x) => { const yo = activas.includes(x.id); return html`<div class="row dia-row" key=${x.id}>
      <span class="glyph" data-s=${x.status}></span>
      <span class="row-body" onClick=${() => L.openTask(x.id)}><b>${x.title}</b><span class="row-meta">${[pname(x.project), x.asignadaPor && x.asignadaPor !== me.id && "te la pidió " + who([x.asignadaPor]), x.progress ? x.progress + "%" : null].filter(Boolean).map((m) => html`<span key=${m}>${m}</span>`)}</span></span>
      ${x.due && html`<${L.Due} task=${x} />`}
      <button type="button" class=${L.cx("btn sm", yo ? "on" : "ghost")} disabled=${busy === x.id} title=${yo ? "Dejar de contar tiempo en esta tarea" : activas.length ? "Sumar esta tarea; el tiempo se reparte entre todas" : "Empezar a contar tiempo"} onClick=${() => empezar(x.id, !yo)}>${yo ? "■ Trabajando" : "▶ Empezar"}</button></div>`; };
    const grupo = (label, items, cls) => items.length > 0 && html`<div class=${L.cx("group-label", cls)}>${label}<span class="mono">${items.length}</span></div>${items.map(fila)}`;
    const min = minHoy(me.id);
    const dia = L.G ? L.G.horasDia(new Date()) * 60 : 480;
    const nada = !late.length && !hoy.length && !nuevas.length;
    return html`
      <${L.PageHead} eyebrow=${L.cap(L.fmtLong(t))} title=${`${L.greeting()}, ${L.first(me.name)}.`}
        sub=${nada ? "Nada vence hoy. Buen día para adelantar lo de la semana." : `Hoy: ${[late.length && L.plural(late.length, "atrasada", "atrasadas"), hoy.length && L.plural(hoy.length, "tarea para hoy", "tareas para hoy"), reun.length && L.plural(reun.length, "reunión", "reuniones")].filter(Boolean).join(", ")}.`}>
        <button type="button" class="btn" onClick=${() => L.openSheet("task", null, { assignees: [me.id], due: t })}>＋ Tarea para hoy</button>
      <//>
      <div class="grid">
        ${L.BienvenidaAviso && html`<${L.BienvenidaAviso} />`}
        <${L.Panel} title="Tu día" cls="span-7" action=${html`<a class="link" href="#semana">Mi semana</a>`}>
          <div class="rows">
            ${grupo("Atrasadas", late, "late")}
            ${grupo("Para hoy y en curso", hoy, "today")}
            ${grupo("Te pidieron desde ayer", nuevas)}
            ${nada && html`<p class="note">No tienes nada atrasado ni para hoy.${mias.length ? " Abajo en Mi semana ves lo que viene." : ""}</p>`}
          </div>
        <//>
        <div class="span-5 stack">
          <${L.Panel} title="Reuniones de hoy" action=${html`<a class="link" href="#reuniones">Todas</a>`}>
            <div class="rows">${reun.length ? reun.map((e) => html`<${L.EventRow} key=${e.id} ev=${e} />`) : html`<p class="note">Sin reuniones hoy.</p>`}</div>
          <//>
          <${L.Panel} title="Tus horas de hoy" action=${html`<a class="link" href="#cierre">Cierre del día</a>`}>
            <div class="dia-horas"><b>${Math.floor(min / 60)} h${min % 60 >= 1 ? " " + String(Math.round(min % 60)).padStart(2, "0") : ""}</b><span class="muted">de ${String(Math.round(dia / 6) / 10).replace(".", ",")} h de jornada</span></div>
            <${L.Progress} value=${Math.min(100, Math.round((min / dia) * 100))} />
            <p class="hint">${activas.length > 1 ? "Se reparte por igual entre " + activas.length + " tareas: " + activas.map((id) => "«" + ((q().task(id) || {}).title || "tarea") + "»").join(", ") + "." : activas.length ? "Se está contando en «" + ((q().task(activas[0]) || {}).title || "tu tarea") + "». Puedes darle ▶ a otra y el tiempo se reparte." : "Marca ▶ Empezar en una tarea para que tus horas se cuenten solas."}</p>
          <//>
        </div>
        <${PendientesOtros} cls="span-12" limite=${5} />
        <div class="span-12 inline"><button type="button" class="btn ghost" onClick=${() => L.go("#inicio")}>Ir al inicio</button></div>
      </div>`;
  }

  // Al abrir la app por primera vez en el día se muestra Mi día.
  const KEY = "lap-cerebro-midia";
  let mostrado = false;
  L.subscribe(() => {
    const s = L.state;
    if (mostrado || !s.me || (s.mode !== "live" && s.mode !== "sync") || s.route.name !== "inicio") return;
    mostrado = true;
    const t = L.todayIso();
    let visto = ""; try { visto = localStorage.getItem(KEY) || ""; } catch (e) { /* bloqueado */ }
    if (visto === t || s.me.role === "pantalla") return;
    try { localStorage.setItem(KEY, t); } catch (e) { /* bloqueado */ }
    setTimeout(() => { if (L.state.route.name === "inicio") L.go("#dia"); }, 0);
  });

  Object.assign(L, { MiDia, PendientesOtros });
})();
