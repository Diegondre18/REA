// Paneles laterales: tarea, reunión o comité, proyecto y perfil.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks, q, act, Field, Sheet, PeoplePicker, Avatar, Faces, Icon, DeleteButton } = L;
  const { useState, useEffect } = hooks;

  const useForm = (initial) => {
    const [f, setF] = useState(initial);
    const set = (k) => (e) => setF((p) => ({ ...p, [k]: e && e.target ? (e.target.type === "checkbox" ? e.target.checked : e.target.value) : e }));
    return [f, setF, set];
  };
  const Pills = ({ options, value, onChange, disabled, attr }) => html`
    <div class="stages">${options.map((o) => html`<button type="button" key=${o.id} ...${attr ? { [attr]: o.id } : {}} aria-pressed=${Array.isArray(value) ? value.includes(o.id) : value === o.id} disabled=${disabled} onClick=${() => onChange(o.id)}>${o.label}</button>`)}</div>`;
  const toggleIn = (arr, id) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  const projectOptions = () => L.state.proyectos.filter((p) => p.status !== "cerrado").sort((a, b) => a.name.localeCompare(b.name, "es"));

  /* ---------- tarea ---------- */
  const TAMANOS = [{ id: "ajuste", label: "Ajuste rápido" }, { id: "normal", label: "Normal" }, { id: "grande", label: "Grande" }];
  // Un "ajuste rápido" que le asignaron a alguien: lo confirma quien lo hace. Si dice que no, pasa a normal y la
  // entrega se mueve a lo que suele tardar.
  function ConfirmarAjuste({ task }) {
    const s = L.useStore();
    const soy = (task.assignees || []).includes(s.me.id);
    const quien = q.name(task.asignadaPor) || "Alguien";
    if (!soy) return html`<p class="note">Esperando que ${(task.assignees || []).filter((u) => u !== s.me.id).map((u) => L.first(q.name(u))).join(", ")} confirme que es un ajuste rápido.</p>`;
    const responder = async (ok) => {
      if (ok) { if (await act.save("tareas", task.id, { confirmacion: "ok" })) L.toast("Confirmado: es un ajuste rápido"); return; }
      const sg = L.durSuggest && task.kind ? L.durSuggest(task.kind, [s.me.id], task.start || L.todayIso(), "normal") : null;
      const due = sg && sg.due > (task.due || "") ? sg.due : task.due;
      if (await act.save("tareas", task.id, { confirmacion: "rechazada", tamano: "normal", due })) L.toast(due !== task.due ? "Quedó como tarea normal, para el " + L.fmtDay(due) : "Quedó como tarea normal");
    };
    return html`<div class="note ajuste-conf"><p><b>${quien} te lo asignó como ajuste rápido${task.due === L.todayIso() ? " para hoy" : ""}.</b> ${task.urgencia ? "Motivo: «" + task.urgencia + "». " : ""}¿De verdad es un ajuste?</p>
      <div class="inline"><button type="button" class="btn sm primary" onClick=${() => responder(true)}>Sí, es un ajuste</button><button type="button" class="btn sm" onClick=${() => responder(false)}>No, es más grande</button></div></div>`;
  }
  /* ---------- pasos dentro de la tarea ---------- */
  const clPct = (list) => Math.round((list.filter((x) => x.ok).length / list.length) * 100);
  function Checklist({ items, onChange }) {
    const [txt, setTxt] = useState("");
    const add = () => { const t = txt.trim(); if (!t) return; onChange([...items, { t: t.slice(0, 200), ok: false }]); setTxt(""); };
    const done = items.filter((x) => x.ok).length;
    return html`<div class="fld"><span class="lbl">Pasos${items.length ? html` <span class="muted">· ${done} de ${items.length}</span>` : ""}</span>
      ${items.length > 0 && html`<div class="cl-bar" aria-hidden="true"><i style=${{ width: clPct(items) + "%" }}></i></div>`}
      <div class="checklist">${items.map((x, i) => html`<label key=${i} class=${L.cx("cl-item", x.ok && "ok")}>
        <input type="checkbox" checked=${!!x.ok} onChange=${(e) => onChange(items.map((y, j) => (j === i ? { ...y, ok: e.target.checked } : y)))} />
        <span>${x.t}</span>
        <button type="button" class="x" aria-label=${"Quitar " + x.t} onClick=${(e) => { e.preventDefault(); onChange(items.filter((_, j) => j !== i)); }}>✕</button></label>`)}</div>
      <div class="cl-add"><input value=${txt} onInput=${(e) => setTxt(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder=${items.length ? "Otro paso…" : "Divide la tarea en pasos: planta, cortes, fachadas…"} aria-label="Nuevo paso" />
        <button type="button" class="btn sm" disabled=${!txt.trim()} onClick=${add}>Agregar</button></div>
      ${items.length > 0 && html`<span class="hint">El avance se calcula con los pasos hechos, y la tarea solo se puede entregar cuando todos estén marcados.</span>`}
    </div>`;
  }

  /* ---------- comentarios con @menciones ---------- */
  function Comentarios({ task }) {
    const s = L.useStore();
    const [list, setList] = useState(null);
    const [txt, setTxt] = useState("");
    const [ment, setMent] = useState([]); // ids mencionados
    const [pick, setPick] = useState(null); // { q, at, i }
    const [busy, setBusy] = useState(false);
    const ta = L.hooks.useRef(null);
    useEffect(() => {
      let alive = true;
      act.comentarios(task.id).then((l) => { if (alive) setList(l); });
      const off = act.suscribirComentarios(task.id, (ev) => setList((cur) => {
        const c = cur || [];
        if (ev.action === "delete") return c.filter((x) => x.id !== ev.record.id);
        return c.some((x) => x.id === ev.record.id) ? c.map((x) => (x.id === ev.record.id ? ev.record : x)) : [...c, ev.record];
      }));
      return () => { alive = false; off(); };
    }, [task.id]);
    const people = q.staff();
    const norm = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const matches = pick ? people.filter((u) => norm(u.name).includes(norm(pick.q))).slice(0, 6) : [];
    const onInput = (e) => {
      const v = e.target.value, pos = e.target.selectionStart;
      setTxt(v);
      const m = /(^|\s)@([\wÁÉÍÓÚÑáéíóúñ]*)$/.exec(v.slice(0, pos));
      setPick(m ? { q: m[2], at: pos - m[2].length - 1, i: 0 } : null);
    };
    const choose = (u) => {
      const name = L.first(u.name);
      const before = txt.slice(0, pick.at), after = txt.slice(pick.at + 1 + pick.q.length);
      const nv = before + "@" + name + " " + after;
      setTxt(nv); setPick(null);
      if (!ment.includes(u.id)) setMent([...ment, u.id]);
      setTimeout(() => { if (ta.current) { ta.current.focus(); const p = (before + "@" + name + " ").length; ta.current.setSelectionRange(p, p); } }, 0);
    };
    const send = async () => {
      const t = txt.trim(); if (!t || busy) return;
      // Solo cuenta la mención si el nombre sigue escrito en el texto.
      const ids = ment.filter((id) => t.includes("@" + L.first(q.name(id))));
      setBusy(true);
      const rec = await act.comentar(task.id, t, ids);
      setBusy(false);
      if (rec) { setTxt(""); setMent([]); setList((c) => (c || []).some((x) => x.id === rec.id) ? c : [...(c || []), rec]); }
    };
    const onKey = (e) => {
      if (pick && matches.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); setPick({ ...pick, i: (pick.i + 1) % matches.length }); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); setPick({ ...pick, i: (pick.i - 1 + matches.length) % matches.length }); return; }
        if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(matches[pick.i]); return; }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setPick(null); return; }
      }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); }
    };
    // Resalta las @menciones al mostrar el comentario.
    const body = (c) => {
      const names = (c.menciones || []).map((id) => "@" + L.first(q.name(id))).filter((n) => n.length > 1);
      if (!names.length) return c.texto;
      const re = new RegExp("(" + names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
      return c.texto.split(re).map((part, i) => (names.includes(part) ? html`<span key=${i} class="mention">${part}</span>` : part));
    };
    return html`<div class="fld"><span class="lbl">Comentarios${list && list.length ? html` <span class="muted">· ${list.length}</span>` : ""}</span>
      <div class="comments">
        ${list === null ? html`<p class="muted">Cargando…</p>` : list.map((c) => html`<div class="cmt" key=${c.id}><${L.Avatar} id=${c.user} />
          <div><div class="cmt-head"><b>${q.name(c.user)}</b><span>${L.relTime(c.created)}</span>${c.user === s.me.id && html`<button type="button" class="cmt-del" onClick=${() => act.borrarComentario(c.id).then((ok) => ok && setList((l) => l.filter((x) => x.id !== c.id)))}>Borrar</button>`}</div>
          <div class="cmt-body">${body(c)}</div></div></div>`)}
        <div class="cmt-new">
          ${pick && matches.length > 0 && html`<div class="mention-pop glass" role="listbox">${matches.map((u, i) => html`<button type="button" key=${u.id} class=${i === pick.i ? "on" : ""} onMouseDown=${(e) => { e.preventDefault(); choose(u); }}><${L.Avatar} id=${u.id} /> ${u.name}</button>`)}</div>`}
          <textarea ref=${ta} value=${txt} onInput=${onInput} onKeyDown=${onKey} placeholder="Escribe un comentario. Usa @ para avisarle a alguien." aria-label="Nuevo comentario"></textarea>
          <div class="inline"><button type="button" class="btn sm primary" disabled=${busy || !txt.trim()} onClick=${send}>Comentar</button><span class="hint">Ctrl+Enter para enviar. Les llega aviso a quienes menciones y a los responsables.</span></div>
        </div>
      </div>
    </div>`;
  }

  function TaskSheet({ id, defaults }) {
    const s = L.useStore();
    const task = id ? q.task(id) : null;
    const me = s.me;
    const t0 = L.today();
    const [f, setF, set] = useForm(() => task ? { ...task } : {
      title: "", project: "", area: (me.areas || []).find((a) => a !== "direccion") || "", kind: "", status: "pendiente", stage: "", progress: 0,
      assignees: [me.id], start: L.iso(t0), due: L.iso(L.addDays(t0, 3)), startTime: "", dueTime: "", meeting: "", path: "", version: "", engine: "", resolution: "", notes: "", tamano: "normal", urgencia: "", ...defaults,
    });
    const [meetingTouched, setMeetingTouched] = useState(!!task);
    const [newMeeting, setNewMeeting] = useState(null); // { title, date, time }
    const [err, setErr] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => { act.setViewing(id || ""); return () => act.setViewing(""); }, [id]);
    // Si el proyecto ya tiene una reunión con cliente agendada, la tarea queda para la más cercana.
    useEffect(() => {
      if (meetingTouched || !f.project) return;
      const m = q.nextClientMeeting(f.project);
      setF((p) => ({ ...p, meeting: m ? m.id : "" }));
    }, [f.project, s.eventos.length]);

    if (id && !task) return html`<${Sheet} title="Tarea" onClose=${L.closeSheet} footer=${html`<button type="button" class="btn" onClick=${L.closeSheet}>Cerrar</button>`}><p class="note">Esta tarea ya no existe.</p><//>`;

    const project = q.project(f.project);
    const candidates = project ? [...new Set([project.leader, ...q.apoyosDe(project), ...(project.members || [])].filter(Boolean))] : q.staff().map((u) => u.id);
    const meetings = f.project ? q.projectEvents(f.project).filter((e) => e.kind !== "comite" && (e.date >= L.todayIso() || e.id === f.meeting)) : [];
    const viz = f.area === "visualizacion";
    const workers = id ? q.workingOn(id) : [];
    const mine = workers.some((u) => u.id === me.id);
    const others = id ? q.viewing(id) : [];
    const plan = task && task.plan && s.planes.find((p) => p.id === task.plan);

    const save = async () => {
      if (!f.title.trim()) { setErr("Escribe qué hay que hacer."); return; }
      const ab = q.absenceIssues(f.assignees, f.start, f.due, f.startTime, f.dueTime).block;
      if (ab.length && (!task || JSON.stringify([task.assignees, task.start, task.due, task.startTime || "", task.dueTime || ""]) !== JSON.stringify([f.assignees, f.start, f.due, f.startTime || "", f.dueTime || ""]))) { L.toast(ab[0].text); return; }
      if (f.status === "terminado" && viz && !f.path) { setErr("Agrega la ruta de la carpeta para dejarlo en el archivo."); return; }
      setSaving(true);
      let meeting = f.meeting;
      if (newMeeting && newMeeting.date && f.project) {
        const ev = await act.saveEvent(null, { project: f.project, kind: "cliente", title: newMeeting.title || "Reunión con cliente", date: newMeeting.date, time: newMeeting.time || "", duration: 60, attendees: candidates });
        if (!ev) { setSaving(false); return; }
        meeting = ev.id;
      }
      let start = f.start, due = f.due;
      if (start && due && due < start) [start, due] = [due, start];
      const body = {
        title: f.title.trim(), project: f.project || "", area: f.area || "", kind: f.kind || "", status: f.status, stage: f.status === "en_curso" && viz ? f.stage || "" : "",
        progress: Number(f.progress) || 0, assignees: f.assignees || [], start: start || "", due: due || "", startTime: (start && f.startTime) || "", dueTime: (due && f.dueTime) || "", meeting: meeting || "",
        path: (f.path || "").trim(), version: (f.version || "").trim(), engine: (f.engine || "").trim(), resolution: (f.resolution || "").trim(), notes: f.notes || "",
        dependsOn: (f.dependsOn || []).filter((d) => d !== id), parent: f.parent || "",
        tamano: f.tamano || "normal", urgencia: (f.urgencia || "").trim().slice(0, 300),
        checklist: f.checklist || [],
      };
      // Con pasos, el avance sale solo de los pasos hechos.
      if (body.checklist.length && body.status !== "terminado") body.progress = clPct(body.checklist);
      if (!id && f.origen) body.origen = f.origen;
      const rec = await act.saveTask(id, body);
      setSaving(false);
      if (rec) { L.toast(id ? "Cambios guardados" : "Tarea creada"); L.closeSheet(); }
    };
    const remove = async () => { if (await act.deleteTask(id)) { L.toast("Tarea eliminada"); L.closeSheet(); } };
    const pickFolder = async () => { const dir = await L.desk.pickFolder(f.path || (project && project.folder) || ""); if (dir) setF((p) => ({ ...p, path: dir })); };

    const footer = html`
      ${id && html`<${DeleteButton} onConfirm=${remove} />`}<span class="spacer"></span>
      <button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button>
      <button type="submit" class="btn primary" disabled=${saving}>${id ? "Guardar" : "Crear tarea"}</button>`;

    return html`
      <${Sheet} title=${id ? "Tarea" : "Nueva tarea"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
        ${id && html`<div class="stack">
          ${others.length > 0 && html`<div class="presence-note"><${Faces} ids=${others.map((u) => u.id)} /><p>${others.map((u) => L.first(u.name)).join(", ")} ${others.length === 1 ? "también tiene" : "también tienen"} abierta esta tarea. Si varios guardan, queda el último cambio.</p></div>`}
          <div class="work-box"><p>${workers.length ? html`<b>${workers.map((u) => q.first(u.id)).join(", ")}</b> ${workers.length === 1 && !mine ? "está" : workers.length === 1 ? "estás" : "están"} trabajando en esto ahora.` : "Nadie la tiene marcada como su trabajo de ahora."}</p>
            <div class="inline wrap">
              ${q.task(id) && q.task(id).status !== "terminado" && html`<button type="button" class=${L.cx("btn sm", mine && "on")} onClick=${() => act.toggleWorking(id, !mine)}>${mine ? "Dejar de trabajar en esto" : "Estoy trabajando en esto"}</button>`}
              ${q.task(id) && q.task(id).status !== "terminado"
                ? html`<button type="button" class="btn sm primary" onClick=${async () => { if (await act.saveTask(id, { status: "terminado" })) { L.toast("Entregada: " + q.task(id).title); L.closeSheet(); } }}><${L.Icon} name="check" size=${13} /> Entregar</button>`
                : q.task(id) && html`<span class="tag">Entregada${q.task(id).doneAt ? " el " + L.fmtShort(q.task(id).doneAt) : ""}</span><button type="button" class="btn sm ghost" onClick=${() => act.saveTask(id, { status: "en_curso" })}>Reabrir</button>`}
            </div></div>
        </div>`}
        ${task && task.confirmacion === "pendiente" && html`<${ConfirmarAjuste} task=${task} />`}
        <${Field} label="Qué hay que hacer" id="t-title" error=${err && !f.title.trim() ? err : ""}><input id="t-title" value=${f.title} onInput=${set("title")} placeholder="Renders de fachada, planos de licencia, moodboard…" /><//>
        <div class="two">
          <${Field} label="Proyecto" id="t-project"><select id="t-project" value=${f.project} onChange=${set("project")}><option value="">Sin proyecto</option>${projectOptions().map((p) => html`<option key=${p.id} value=${p.id}>${p.code ? p.code + " · " : ""}${p.name}</option>`)}</select><//>
          <${Field} label="Tipo" id="t-kind"><select id="t-kind" value=${f.kind} onChange=${(e) => { const k = e.target.value; setF((p) => ({ ...p, kind: k, area: p.area || L.KIND_AREA[k] || "" })); }}><option value="">Sin tipo</option>${L.KINDS.map((k) => html`<option key=${k.id} value=${k.id}>${k.label}</option>`)}</select><//>
        </div>
        <div class="fld"><span class="lbl">Área</span><${Pills} options=${L.AREAS} value=${f.area} attr="data-a" onChange=${(a) => setF((p) => ({ ...p, area: p.area === a ? "" : a }))} /></div>
        <div class="fld"><span class="lbl">Tamaño</span><${Pills} options=${TAMANOS} value=${f.tamano || "normal"} onChange=${(t) => setF((p) => ({ ...p, tamano: t }))} />
          <span class="hint">${(f.tamano || "normal") === "ajuste" ? "Cambios o correcciones de pocas horas: se puede pedir para el mismo día, pero quien la hace lo confirma. Si tarda más de un día, queda como normal." : (f.tamano === "grande" ? "Un modelado completo, un set de planos…" : "La mayoría de las tareas.") + " El plazo no puede ser menor de lo que esa persona suele tardar."}</span></div>
        <div class="fld"><span class="lbl">Estado</span><${Pills} options=${L.STATUSES} value=${f.status} attr="data-s" onChange=${(st) => setF((p) => ({ ...p, status: st, progress: st === "terminado" ? 100 : p.progress }))} /></div>
        ${viz && f.status === "en_curso" && html`<div class="fld"><span class="lbl">Etapa de visualización</span><${Pills} options=${L.STAGES} value=${f.stage} onChange=${(st) => setF((p) => ({ ...p, stage: p.stage === st ? "" : st }))} /></div>`}
        <div class="fld"><span class="lbl">Responsables</span><${PeoplePicker} candidates=${candidates} value=${f.assignees || []} onChange=${set("assignees")} range=${[f.start, f.due, f.startTime, f.dueTime]} />
          <${L.AbsenceNote} ids=${f.assignees} start=${f.start} due=${f.due} startTime=${f.startTime} dueTime=${f.dueTime} /></div>
        <div class="two">
          <${Field} label="Inicio" id="t-start"><div class="fecha-hora"><input id="t-start" type="date" value=${f.start} onInput=${set("start")} /><input type="time" aria-label="Hora de inicio (opcional)" title="Hora de inicio (opcional)" value=${f.startTime || ""} onInput=${set("startTime")} /></div><//>
          <${Field} label="Entrega" id="t-due"><div class="fecha-hora"><input id="t-due" type="date" value=${f.due} onInput=${set("due")} /><input type="time" aria-label="Hora de entrega (opcional)" title="Hora de entrega (opcional)" value=${f.dueTime || ""} onInput=${set("dueTime")} /></div><//>
        </div>
        ${[["Inicio", f.start], ["Entrega", f.due]].filter(([, d]) => d && !L.esHabil(d)).map(([n, d]) => html`<p class="hint warn-hint" key=${n}>${n}: el ${L.fmtShort(d)} es ${L.festivo(d) ? "festivo (" + L.festivo(d) + ")" : "fin de semana"}.</p>`)}
        ${L.DurationHint && f.status !== "terminado" && html`<${L.DurationHint} kind=${f.kind} assignees=${f.assignees} start=${f.start} due=${f.due} tamano=${f.tamano || "normal"} onUse=${(d) => setF((p) => ({ ...p, due: d }))} />`}
        ${f.due === L.todayIso() && f.status !== "terminado" && (f.assignees || []).some((u) => u !== me.id) && html`<${Field} label="¿Por qué es urgente? (es para hoy)" id="t-urg" hint="Queda registrado: Dirección ve cuántas entregas para el mismo día hay y por qué."><input id="t-urg" value=${f.urgencia || ""} onInput=${set("urgencia")} placeholder="El cliente lo pidió para la reunión de mañana…" maxlength="300" /><//>`}
        ${f.project && html`<${Field} label="Es contenido para la reunión" id="t-meeting" hint=${!newMeeting && f.meeting && !meetingTouched ? "Se eligió sola la reunión con cliente más cercana del proyecto." : ""}>
          <select id="t-meeting" value=${newMeeting ? "__new" : f.meeting || ""} onChange=${(e) => { const v = e.target.value; setMeetingTouched(true); if (v === "__new") setNewMeeting({ title: "Reunión con cliente", date: f.due || L.todayIso(), time: "10:00" }); else { setNewMeeting(null); setF((p) => ({ ...p, meeting: v })); } }}>
            <option value="">Ninguna</option>
            ${meetings.map((m) => html`<option key=${m.id} value=${m.id}>${L.fmtDay(m.date)} · ${m.title}</option>`)}
            <option value="__new">Registrar una reunión con el cliente…</option>
          </select>
          ${newMeeting && html`<div class="three"><input aria-label="Nombre de la reunión" value=${newMeeting.title} onInput=${(e) => setNewMeeting({ ...newMeeting, title: e.target.value })} /><input aria-label="Fecha" type="date" value=${newMeeting.date} onInput=${(e) => setNewMeeting({ ...newMeeting, date: e.target.value })} /><input aria-label="Hora" type="time" value=${newMeeting.time} onInput=${(e) => setNewMeeting({ ...newMeeting, time: e.target.value })} /></div>`}
        <//>`}
        <${Field} label="Avance" id="t-progress"><div class="range-row"><input id="t-progress" type="range" min="0" max="100" step="5" value=${Number(f.progress) || 0} onInput=${set("progress")} /><span class="mono" style="width:40px;text-align:right">${Number(f.progress) || 0}%</span></div><//>
        <${Field} label="Carpeta del entregable" id="t-path" hint="Dónde queda el archivo final. Al terminar, aparece en el archivo con esta ruta." error=${err && f.title.trim() ? err : ""}>
          <div class="pick-row"><input id="t-path" class="mono" value=${f.path} onInput=${set("path")} placeholder="\\\\NAS\\Proyectos\\…\\Final\\" />
            ${L.desk && html`<button type="button" class="btn" onClick=${pickFolder}>Elegir…</button>`}
            ${L.desk && f.path && html`<button type="button" class="btn icon" title="Abrir carpeta" aria-label="Abrir carpeta" onClick=${() => L.openPath(f.path)}><${Icon} name="folder" /></button>`}</div>
        <//>
        <div class=${viz ? "three" : "two"}>
          <${Field} label="Versión" id="t-version"><input id="t-version" class="mono" value=${f.version} onInput=${set("version")} placeholder="v01" /><//>
          ${viz && html`<${Field} label="Motor" id="t-engine"><input id="t-engine" list="dl-engine" value=${f.engine} onInput=${set("engine")} placeholder="V-Ray, Corona…" /><//>`}
          ${viz && html`<${Field} label="Resolución" id="t-res"><input id="t-res" class="mono" list="dl-res" value=${f.resolution} onInput=${set("resolution")} placeholder="3840×2160" /><//>`}
        </div>
        ${f.project && html`<${L.DependsField} id=${id} project=${f.project} value=${f.dependsOn || []} onChange=${(v) => setF((p) => ({ ...p, dependsOn: v }))} />`}
        <${Checklist} items=${f.checklist || []} disabled=${false} onChange=${(list) => {
          setF((p) => ({ ...p, checklist: list, progress: list.length && p.status !== "terminado" ? clPct(list) : p.progress }));
          if (id) act.saveTask(id, { checklist: list, ...(list.length && task.status !== "terminado" ? { progress: clPct(list) } : {}) });
        }} />
        <${Field} label="Notas" id="t-notes"><textarea id="t-notes" value=${f.notes} onInput=${set("notes")} placeholder="Comentarios del cliente, referencias, pendientes"></textarea><//>
        ${task && html`<${Comentarios} task=${task} />`}
        ${task && html`<${L.TaskExtras} task=${task} />`}
        ${task && task.parent && q.task(task.parent) && html`<p class="meta-line">Subtarea de <a href="#" onClick=${(e) => { e.preventDefault(); L.openTask(task.parent); }}>${q.task(task.parent).title}</a></p>`}
        ${task && task.origen && html`<p class="meta-line">${L.originLabel(task.origen)}</p>`}
        ${plan && html`<p class="meta-line">Viene del plan de entregables v${plan.version} del proyecto.</p>`}
        ${task && task.updated && html`<p class="meta-line">Última edición ${task.updatedBy ? "de " + q.first(task.updatedBy) + " " : ""}${L.relTime(task.updated)}</p>`}
        <datalist id="dl-engine">${L.ENGINES.map((x) => html`<option key=${x} value=${x}></option>`)}</datalist>
        <datalist id="dl-res">${L.RESOLUTIONS.map((x) => html`<option key=${x} value=${x}></option>`)}</datalist>
      <//>`;
  }

  /* ---------- reunión, comité o entrega ---------- */
  function EventSheet({ id, defaults }) {
    const s = L.useStore();
    const ev = id ? q.event(id) : null;
    const [f, setF, set] = useForm(() => {
      if (ev) return { ...ev };
      const p = q.project(defaults.project);
      return { kind: "cliente", title: "", project: "", date: L.iso(L.addDays(L.today(), 7)), time: "10:00", duration: 60, attendees: p ? [...new Set([p.leader, ...(p.members || [])].filter(Boolean))] : [s.me.id], place: "", meetUrl: "", agenda: "", ...defaults };
    });
    const [frec, setFrec] = useState("");
    const [hasta, setHasta] = useState(() => L.iso(L.addDays(L.today(), 90)));
    const serieId = ev ? ev.serie || (ev.frecuencia ? ev.id : "") : "";
    const [todas, setTodas] = useState(false);
    const [err, setErr] = useState("");
    const project = q.project(f.project);
    const candidates = project ? [...new Set([project.leader, ...(project.members || [])].filter(Boolean))] : q.staff().map((u) => u.id);
    const defTitle = () => ({ cliente: "Reunión con cliente", comite: "Comité interno", entrega: "Entrega", interna: "Reunión interna" }[f.kind] + (project ? " · " + project.name : ""));

    const save = async () => {
      if (!f.date) { setErr("Elige la fecha."); return; }
      const base = { kind: f.kind, title: (f.title || "").trim() || defTitle(), project: f.project || "", time: f.time || "", duration: Number(f.duration) || 0, attendees: f.attendees || [], place: f.place || "", meetUrl: (f.meetUrl || "").trim(), agenda: f.agenda || "" };
      const fechas = id || !frec ? [f.date] : L.fechasSerie(f.date, frec, hasta);
      let first = null;
      if (id) {
        if (!(await act.saveEvent(id, { ...base, date: f.date }))) return;
        // Cambios a las siguientes de la serie (sin mover sus fechas).
        if (todas && serieId) for (const x of L.state.eventos.filter((y) => y.id !== id && (y.serie === serieId || y.id === serieId) && y.date >= f.date)) await act.saveEvent(x.id, base);
      } else {
        for (const d of fechas) {
          const rec = await act.saveEvent(null, { ...base, date: d, frecuencia: frec || "", serie: first ? first.id : "" });
          if (!rec) return;
          first = first || rec;
        }
      }
      L.toast(id ? "Cambios guardados" : fechas.length > 1 ? `${fechas.length} reuniones programadas` : "Agendado");
      L.closeSheet();
      if (!id && first) L.go("#evento/" + first.id);
    };
    const remove = async () => { if (await act.deleteEvent(id)) { L.toast("Eliminado"); L.closeSheet(); L.go(project ? "#proyecto/" + project.id + "/reuniones" : "#reuniones"); } };
    const removeSerie = async () => {
      const list = L.state.eventos.filter((y) => (y.serie === serieId || y.id === serieId) && y.date >= ev.date && y.id !== id);
      for (const x of list) await act.deleteEvent(x.id);
      await remove();
    };
    const footer = html`${id && html`<${DeleteButton} onConfirm=${remove} label=${serieId ? "Borrar solo esta" : undefined} />`}${id && serieId && html`<${DeleteButton} onConfirm=${removeSerie} label="Borrar esta y las siguientes" />`}<span class="spacer"></span>
      <button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">${id ? "Guardar" : "Agendar"}</button>`;
    return html`
      <${Sheet} title=${id ? "Editar" : "Agendar"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
        <div class="fld"><span class="lbl">Qué es</span><${Pills} options=${L.EVENT_KINDS} value=${f.kind} onChange=${set("kind")} /></div>
        <${Field} label="Proyecto" id="e-project"><select id="e-project" value=${f.project} onChange=${(e) => { const p = q.project(e.target.value); setF((x) => ({ ...x, project: e.target.value, attendees: p ? [...new Set([p.leader, ...(p.members || [])].filter(Boolean))] : x.attendees })); }}><option value="">Sin proyecto</option>${projectOptions().map((p) => html`<option key=${p.id} value=${p.id}>${p.code ? p.code + " · " : ""}${p.name}</option>`)}</select><//>
        <${Field} label="Nombre" id="e-title"><input id="e-title" value=${f.title} onInput=${set("title")} placeholder=${defTitle()} /><//>
        <div class="three">
          <${Field} label="Fecha" id="e-date" error=${err}><input id="e-date" type="date" value=${f.date} onInput=${set("date")} /><//>
          <${Field} label="Hora" id="e-time"><input id="e-time" type="time" value=${f.time} onInput=${set("time")} /><//>
          <${Field} label="Minutos" id="e-dur"><input id="e-dur" type="number" min="0" step="15" value=${f.duration} onInput=${set("duration")} /><//>
        </div>
        ${!id && f.kind !== "entrega" && html`<div class="two">
          <${Field} label="Se repite" id="e-frec"><select id="e-frec" value=${frec} onChange=${(e) => setFrec(e.target.value)}><option value="">No se repite</option><option value="semanal">Cada semana</option><option value="quincenal">Cada 15 días</option><option value="mensual">Cada mes</option></select><//>
          ${frec && html`<${Field} label="Hasta" id="e-hasta" hint=${L.plural(L.fechasSerie(f.date, frec, hasta).length, "reunión", "reuniones")}><input id="e-hasta" type="date" value=${hasta} min=${f.date} onInput=${(e) => setHasta(e.target.value)} /><//>`}
        </div>`}
        ${id && serieId && html`<div class="fld"><span class="lbl">Esta reunión se repite. ¿Qué cambios aplicar?</span>
          <${Pills} options=${[{ id: "una", label: "Solo esta reunión" }, { id: "todas", label: "Esta y las siguientes" }]} value=${todas ? "todas" : "una"} onChange=${(v) => setTodas(v === "todas")} />
          <span class="hint">${String(serieId).startsWith("g") ? "Viene de una reunión repetitiva de Google Calendar." : ev.frecuencia === "mensual" ? "Se repite cada mes." : ev.frecuencia === "quincenal" ? "Se repite cada 15 días." : "Se repite cada semana."} ${todas ? "Se cambian el nombre, la hora, los asistentes, el lugar y la agenda de las siguientes; sus fechas no se mueven." : "Las demás reuniones de la serie quedan igual."}</span></div>`}
        <div class="fld"><span class="lbl">Asisten</span><${PeoplePicker} candidates=${candidates} value=${f.attendees || []} onChange=${set("attendees")} /></div>
        <${Field} label="Lugar" id="e-place"><input id="e-place" value=${f.place} onInput=${set("place")} placeholder="Sala de reuniones, oficina del cliente…" /><//>
        <${Field} label="Enlace de Meet" id="e-meet" hint="Pégalo aquí después de agendarla en Google Calendar."><input id="e-meet" class="mono" value=${f.meetUrl} onInput=${set("meetUrl")} placeholder="https://meet.google.com/…" /><//>
        <${Field} label=${f.kind === "comite" ? "Temas a revisar" : "Agenda"} id="e-agenda"><textarea id="e-agenda" value=${f.agenda} onInput=${set("agenda")}></textarea><//>
      <//>`;
  }

  /* ---------- proyecto ---------- */
  function ProjectSheet({ id, defaults }) {
    const s = L.useStore();
    const p = id ? q.project(id) : null;
    // Desde una oportunidad ganada llegan nombre, cliente, fase y notas; _oportunidad la amarra al crear.
    const { _oportunidad: deOportunidad, ...pre } = (!id && defaults) || {};
    const [f, setF, set] = useForm(() => p ? { apoyo: "", ...p, apoyos: [...(p.apoyos || [])] } : { name: "", code: "", client: "", phase: "anteproyecto", status: "activo", leader: s.me.role === "director" ? "" : s.me.id, apoyo: "", apoyos: [], members: s.me.role === "director" ? [] : [s.me.id], areas: [], start: L.todayIso(), end: "", folder: "", notes: "", ...pre });
    const [err, setErr] = useState("");
    const propias = !id && L.plantillasActivas ? L.plantillasActivas() : [];
    const [tplId, setTplId] = useState("");
    const can = !id || q.canLead(p);
    const save = async () => {
      if (!f.name.trim()) { setErr("Escribe el nombre del proyecto."); return; }
      if (!f.leader) { L.toast("Elige quién dirige el proyecto."); return; }
      const todos = [f.apoyo, ...(f.apoyos || [])].filter(Boolean);
      if (todos.includes(f.leader)) { L.toast("El apoyo debe ser otra persona, no quien dirige el proyecto."); return; }
      if (new Set(todos).size !== todos.length) { L.toast("Esa persona ya está como apoyo."); return; }
      const cli = s.contactos.find((c) => c.id === f.cliente);
      if (!cli) { L.toast("Elige el cliente del directorio (o créalo aquí mismo)."); return; }
      const [apoyo = "", ...apoyos] = todos;
      const members = [...new Set([f.leader, ...todos, ...(f.members || [])].filter(Boolean))];
      const rec = await act.saveProject(id, { name: f.name.trim(), code: (f.code || "").trim(), cliente: cli.id, client: L.nombreCliente(cli), phase: f.phase, status: f.status, leader: f.leader, apoyo, apoyos, members, areas: f.areas || [], start: f.start || "", end: f.end || "", folder: (f.folder || "").trim(), fotosFinales: (f.fotosFinales || "").trim(), notes: f.notes || "" });
      if (rec) {
        // El proyecto queda en "Proyectos asociados" del cliente (y sale del cliente anterior si cambió).
        const antes = p && p.cliente && p.cliente !== cli.id ? s.contactos.find((c) => c.id === p.cliente) : null;
        if (antes && (antes.proyectos || []).includes(rec.id)) await act.silencioso("contactos", antes.id, { proyectos: antes.proyectos.filter((x) => x !== rec.id) });
        if (!(cli.proyectos || []).includes(rec.id)) await act.silencioso("contactos", cli.id, { proyectos: [...(cli.proyectos || []), rec.id] });
        let msg = id ? "Cambios guardados" : "Proyecto creado";
        if (!id && deOportunidad && L.oportunidadGanada) await L.oportunidadGanada(deOportunidad, rec.id);
        if (!id && tplId) {
          const puede = q.isDirector() || f.leader === s.me.id || todos.includes(s.me.id);
          const n = puede ? await L.planDesdePlantilla(rec.id, tplId, f.start) : 0;
          msg = n ? `Proyecto creado con ${n} entregables en el plan (borrador): ajusta fechas y asigna personas` : "Proyecto creado. Quien lo dirige carga la plantilla desde la pestaña Plan.";
        }
        L.toast(msg); L.closeSheet(); if (!id) L.go("#proyecto/" + rec.id + (tplId ? "/plan" : ""));
      }
    };
    const remove = async () => { if (await act.deleteProject(id)) { L.toast("Proyecto eliminado"); L.closeSheet(); L.go("#proyectos"); } };
    const pickFolder = async () => { const dir = await L.desk.pickFolder(f.folder || ""); if (dir) setF((x) => ({ ...x, folder: dir })); };
    const pickFotos = async () => { const dir = await L.desk.pickFolder(f.fotosFinales || f.folder || ""); if (dir) setF((x) => ({ ...x, fotosFinales: dir })); };
    const ro = !can;
    const clientes = s.contactos.filter((c) => c.tipo === "cliente").sort((a, b) => L.nombreCliente(a).localeCompare(L.nombreCliente(b), "es"));
    // Crear un cliente sin salir del formulario del proyecto.
    const [nuevo, setNuevo] = useState(null);
    const crearCliente = async () => {
      if (!nuevo.nombre.trim()) { L.toast("Escribe el nombre o la razón social."); return; }
      const rec = await act.save("contactos", null, { tipo: "cliente", nombre: nuevo.nombre.trim(), tipoId: nuevo.tipoId || "", identificacion: nuevo.identificacion.trim(), proyectos: [] });
      if (rec) { setF((x) => ({ ...x, cliente: rec.id })); setNuevo(null); L.toast("Cliente agregado al directorio"); }
    };
    // Apoyos: el primero y los que se agregan con "+". Nadie puede repetirse ni ser quien dirige.
    const elegidos = [f.leader, f.apoyo, ...(f.apoyos || [])].filter(Boolean);
    const opcionesApoyo = (actual) => q.staff().filter((u) => u.role !== "director").map((u) => html`<option key=${u.id} value=${u.id} disabled=${u.id !== actual && elegidos.includes(u.id)}>${u.name}</option>`);
    const agregarApoyo = () => setF((x) => ({ ...x, apoyos: [...(x.apoyos || []), ""] }));
    const cambiarApoyo = (i, v) => setF((x) => ({ ...x, apoyos: (x.apoyos || []).map((u, k) => (k === i ? v : u)) }));
    const quitarApoyo = (i) => setF((x) => ({ ...x, apoyos: (x.apoyos || []).filter((_, k) => k !== i) }));
    const footer = html`${id && can && html`<${DeleteButton} onConfirm=${remove} label="Eliminar proyecto" />`}<span class="spacer"></span>
      <button type="button" class="btn ghost" onClick=${L.closeSheet}>${can ? "Cancelar" : "Cerrar"}</button>${can && html`<button type="submit" class="btn primary">${id ? "Guardar" : "Crear proyecto"}</button>`}`;
    return html`
      <${Sheet} title=${id ? "Proyecto" : "Nuevo proyecto"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
        ${ro && html`<p class="note">Solo quienes están a cargo del proyecto pueden cambiar estos datos.</p>`}
        <${Field} label="Nombre" id="p-name" error=${err}><input id="p-name" value=${f.name} onInput=${set("name")} disabled=${ro} placeholder="Torre Alameda" /><//>
        <div class="two">
          <${Field} label="Código" id="p-code"><input id="p-code" class="mono" value=${f.code} onInput=${set("code")} disabled=${ro} placeholder="TA-24" /><//>
          <${Field} label="Cliente (del directorio)" id="p-cliente" hint=${!f.cliente && f.client ? "Antes decía «" + f.client + "»: elígelo o créalo en el directorio." : ""}><select id="p-cliente" value=${f.cliente || ""} onChange=${(e) => { if (e.target.value === "__nuevo") { setNuevo({ nombre: "", tipoId: "NIT", identificacion: "" }); return; } set("cliente")(e); }} disabled=${ro}>
            <option value="">Elige el cliente…</option>${clientes.map((c) => html`<option key=${c.id} value=${c.id}>${L.nombreCliente(c)}${c.comercial && c.comercial.trim() && c.comercial.trim() !== c.nombre ? " (" + c.nombre + ")" : ""}${c.identificacion ? " · " + (c.tipoId ? c.tipoId + " " : "") + c.identificacion : ""}</option>`)}
            ${!ro && html`<option value="__nuevo">＋ Nuevo cliente…</option>`}</select><//>
        </div>
        ${nuevo && html`<div class="nuevo-cliente glass"><b>Nuevo cliente</b>
          <input aria-label="Nombre o razón social" placeholder="Nombre o razón social" value=${nuevo.nombre} onInput=${(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          <div class="inline"><select aria-label="Tipo de identificación" value=${nuevo.tipoId} onChange=${(e) => setNuevo({ ...nuevo, tipoId: e.target.value })}><option value="NIT">NIT</option><option value="CC">CC</option><option value="CE">CE</option></select>
            <input class="mono" aria-label="Número de identificación" placeholder="Número" value=${nuevo.identificacion} onInput=${(e) => setNuevo({ ...nuevo, identificacion: e.target.value })} /></div>
          <div class="inline"><button type="button" class="btn sm primary" onClick=${crearCliente}>Agregar al directorio</button><button type="button" class="btn sm ghost" onClick=${() => setNuevo(null)}>Cancelar</button></div>
          <small class="muted">La carpeta del RUT y los demás documentos se pone después en el Directorio.</small></div>`}
        <div class="two">
          <${Field} label="Fase" id="p-phase"><select id="p-phase" value=${f.phase} onChange=${set("phase")} disabled=${ro}>${L.PHASES.map((x) => html`<option key=${x.id} value=${x.id}>${x.label}</option>`)}</select><//>
          <${Field} label="Estado" id="p-status"><select id="p-status" value=${f.status} onChange=${set("status")} disabled=${ro}><option value="activo">Activo</option><option value="pausado">En pausa</option><option value="cerrado">Cerrado</option></select><//>
        </div>
        ${propias.length > 0 && html`<${Field} label="Plantilla" id="p-tpl" hint="Arma el plan de entregables en borrador con lo típico de este tipo de proyecto, contando desde la fecha de inicio."><select id="p-tpl" value=${tplId} onChange=${(e) => setTplId(e.target.value)}><option value="">Sin plantilla</option>${propias.map((t) => html`<option key=${t.id} value=${t.id}>${t.nombre}${t.descripcion ? " · " + t.descripcion : ""}</option>`)}</select><//>`}
        <div class="fld"><span class="lbl">Áreas que participan</span><${Pills} options=${L.AREAS} value=${f.areas || []} attr="data-a" disabled=${ro} onChange=${(a) => setF((x) => ({ ...x, areas: toggleIn(x.areas || [], a) }))} /></div>
        <div class="fld a-cargo"><span class="lbl">A cargo del proyecto</span>
          <div class="cargo-row"><span class="cargo-rol">Director creativo</span>${q.creativeDirector() ? html`<span class="inline"><${Avatar} id=${q.creativeDirector().id} /> ${q.creativeDirector().name}</span>` : html`<span class="muted">Aún no hay Director creativo</span>`}<span class="hint">Siempre, en todos los proyectos</span></div>
          <div class="cargo-row"><label class="cargo-rol" for="p-leader">Dirige el proyecto</label><select id="p-leader" value=${f.leader || ""} onChange=${set("leader")} disabled=${ro}><option value="">Elige a la persona…</option>${q.staff().filter((u) => u.role !== "director").map((u) => html`<option key=${u.id} value=${u.id} disabled=${u.id === f.apoyo || (f.apoyos || []).includes(u.id)}>${u.name}</option>`)}</select></div>
          <div class="cargo-row"><label class="cargo-rol" for="p-apoyo">Apoyo (opcional)</label><select id="p-apoyo" value=${f.apoyo || ""} onChange=${set("apoyo")} disabled=${ro}><option value="">Sin apoyo</option>${opcionesApoyo(f.apoyo)}</select></div>
          ${(f.apoyos || []).map((uid, i) => html`<div class="cargo-row" key=${"ap" + i}><label class="cargo-rol" for=${"p-apoyo-" + i}>Apoyo ${i + 2}</label><span class="inline apoyo-extra"><select id=${"p-apoyo-" + i} value=${uid || ""} onChange=${(e) => cambiarApoyo(i, e.currentTarget.value)} disabled=${ro}><option value="">Elige a la persona…</option>${opcionesApoyo(uid)}</select>${!ro && html`<button type="button" class="btn ghost sm quitar-apoyo" title="Quitar este apoyo" aria-label=${"Quitar el apoyo " + (i + 2)} onClick=${() => quitarApoyo(i)}>✕</button>`}</span></div>`)}
          ${!ro && html`<div class="cargo-row"><span></span><button type="button" class="btn ghost sm mas-apoyo" onClick=${agregarApoyo} disabled=${!f.apoyo || (f.apoyos || []).some((x) => !x)} title=${!f.apoyo ? "Primero elige el primer apoyo" : "Agregar otra persona de apoyo"}>＋ Agregar apoyo</button></div>`}
          <span class="hint">Quien dirige y los apoyos arman el plan de entregables, lo envían a visto bueno y lo aprueban; también editan el proyecto.</span></div>
        <div class="fld"><span class="lbl">Integrantes</span><${PeoplePicker} candidates=${q.staff().map((u) => u.id)} value=${f.members || []} onChange=${set("members")} disabled=${ro} /></div>
        <div class="two">
          <${Field} label="Inicio" id="p-start"><input id="p-start" type="date" value=${f.start} onInput=${set("start")} disabled=${ro} /><//>
          <${Field} label="Entrega final" id="p-end"><input id="p-end" type="date" value=${f.end} onInput=${set("end")} disabled=${ro} /><//>
        </div>
        <${Field} label="Carpeta del proyecto" id="p-folder"><div class="pick-row"><input id="p-folder" class="mono" value=${f.folder} onInput=${set("folder")} disabled=${ro} placeholder="\\\\NAS\\Proyectos\\TA-24_TorreAlameda\\" />${L.desk && can && html`<button type="button" class="btn" onClick=${pickFolder}>Elegir…</button>`}</div><//>
        ${(id || f.phase === "obra" || f.phase === "liquidacion" || f.phase === "cerrado") && html`<${Field} label="Fotos finales del proyecto" id="p-fotos" hint="Carpeta o enlace con las fotos ya tomadas. El agente Cierre lo pide al cerrar."><div class="pick-row"><input id="p-fotos" class="mono" value=${f.fotosFinales || ""} onInput=${set("fotosFinales")} disabled=${ro} placeholder="Carpeta o enlace de las fotos" />${L.desk && can && html`<button type="button" class="btn" onClick=${pickFotos}>Elegir…</button>`}</div><//>`}
        <${Field} label="Notas" id="p-notes"><textarea id="p-notes" value=${f.notes} onInput=${set("notes")} disabled=${ro}></textarea><//>
      <//>`;
  }

  /* ---------- perfil ---------- */
  // Contraseñas: Dirección le pone una nueva a otra persona; cada uno cambia la suya.
  function ClaveBox({ u, isMe }) {
    const [open, setOpen] = useState(false);
    const [old, setOld] = useState("");
    const [nueva, setNueva] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const noEnter = (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } };
    const reset = () => { setOpen(false); setOld(""); setNueva(""); setErr(""); };
    async function go() {
      if (nueva.length < 8) { setErr("La contraseña necesita al menos 8 caracteres."); return; }
      setBusy(true); setErr("");
      const msg = isMe ? await L.act.changeMyPassword(old, nueva) : await L.act.setUserPassword(u.id, nueva);
      setBusy(false);
      if (msg) { setErr(msg); return; }
      L.toast(isMe ? "Listo: tu contraseña cambió." : `Listo. Dile a ${u.name.split(" ")[0]} su contraseña nueva.`);
      reset();
    }
    if (!open) return html`<div class="fld"><span class="lbl">Contraseña</span><div class="inline"><button type="button" class="btn sm" onClick=${() => setOpen(true)}>${isMe ? "Cambiar mi contraseña" : "Poner una contraseña nueva"}</button></div></div>`;
    return html`<div class="fld clave-box">
      <span class="lbl">${isMe ? "Cambiar mi contraseña" : `Contraseña nueva para ${u.name}`}</span>
      ${isMe && html`<${L.PassInput} placeholder="Contraseña actual" autocomplete="current-password" value=${old} onInput=${(e) => setOld(e.target.value)} onKeyDown=${noEnter} />`}
      <${L.PassInput} placeholder="Contraseña nueva (8 o más caracteres)" autocomplete="new-password" value=${nueva} onInput=${(e) => setNueva(e.target.value)} onKeyDown=${noEnter} />
      ${!isMe && html`<small class="muted">Su rol y sus datos no cambian. Luego dile la contraseña en persona.</small>`}
      ${err && html`<p class="err">${err}</p>`}
      <div class="inline"><button type="button" class="btn sm primary" disabled=${busy} onClick=${go}>${busy ? "Guardando…" : "Guardar contraseña"}</button><button type="button" class="btn sm ghost" onClick=${reset}>Cancelar</button></div>
    </div>`;
  }

  function ProfileSheet({ id }) {
    const s = L.useStore();
    const u = q.user(id) || s.me;
    const isMe = u.id === s.me.id;
    const director = q.isDirector();
    const [f, setF, set] = useForm(() => ({ name: u.name || "", cargo: u.cargo || "", areas: (u.areas || []).filter((a) => a !== "direccion"), estado: u.estado || "", role: u.role || "miembro" }));
    const [autostart, setAutostart] = useState(null);
    const [version, setVersion] = useState("");
    const [hostInfo, setHostInfo] = useState(null);
    const [leaveHost, setLeaveHost] = useState(false);
    useEffect(() => {
      if (!isMe || !L.desk) return;
      L.desk.getAutostart().then(setAutostart).catch(() => {});
      L.desk.appInfo().then((i) => setVersion(i.version)).catch(() => {});
      if (L.desk.hostStatus) L.desk.hostStatus().then(setHostInfo).catch(() => {});
    }, []);
    const hosting = !!(hostInfo && hostInfo.hosting);
    const can = isMe || director;
    const save = async () => {
      const body = { cargo: f.cargo.trim(), areas: f.role === "director" ? ["direccion", ...f.areas] : f.areas };
      if (isMe) { body.name = f.name.trim() || u.name; body.estado = f.estado.trim(); }
      if (director && !isMe && f.role !== u.role) body.role = f.role;
      if (await act.saveUser(u.id, body)) { L.toast("Guardado"); L.closeSheet(); }
    };
    const areaOptions = L.AREAS;
    const roleOptions = [{ id: "miembro", label: "Integrante" }, { id: "director", label: "Director creativo (un solo cupo)" }, { id: "pantalla", label: "Pantalla de la oficina (TV, solo mirar)" }, ...(q.isMaestro() ? [{ id: "maestro", label: "Perfil maestro" }] : [])];
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>${can ? "Cancelar" : "Cerrar"}</button>${can && html`<button type="submit" class="btn primary">Guardar</button>`}`;
    return html`
      <${Sheet} title=${isMe ? "Tu perfil" : "Persona"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
        <div class="profile-head"><${Avatar} id=${u.id} cls="xl" dot /><div><b>${u.name}</b><span class="muted">${u.email || ""}</span><span class="tag">${q.roleLabel(u)}${q.online(u) && q.presence(u) !== "disponible" ? " · " + q.presenceInfo(u).label : ""}</span></div>
          ${!isMe && u.role !== "maestro" && u.role !== "pantalla" && html`<div class="push stack-btns">${L.escribirA && html`<button type="button" class="btn sm primary" onClick=${() => L.escribirA(u.id)}><${L.Icon} name="chat" size=${13} /> Escribirle</button>`}<button type="button" class="btn sm" onClick=${() => L.openSheet("toque", u.id)}><${L.Icon} name="bell" size=${13} /> Tocar el hombro</button><button type="button" class="btn sm" onClick=${() => L.openSheet("gracias", u.id)}>Dar las gracias</button></div>`}</div>
        ${L.graciasPara && L.graciasPara(u.id).length > 0 && html`<p class="muted kudo-count">${isMe ? "Has recibido" : "Ha recibido"} ${L.plural(L.graciasPara(u.id).length, "agradecimiento", "agradecimientos")} del equipo.</p>`}
        ${isMe && html`<${Field} label="Nombre" id="u-name"><input id="u-name" value=${f.name} onInput=${set("name")} /><//>`}
        <${Field} label="Cargo" id="u-cargo"><input id="u-cargo" value=${f.cargo} onInput=${set("cargo")} disabled=${!can} placeholder="Arquitecta, visualizador, coordinadora…" /><//>
        <div class="fld"><span class="lbl">${u.role === "director" || f.role === "director" ? "Áreas, además de Dirección" : "Equipo"}</span><${Pills} options=${areaOptions} value=${f.areas} attr="data-a" disabled=${!can} onChange=${(a) => setF((x) => ({ ...x, areas: toggleIn(x.areas, a) }))} /></div>
        ${isMe && html`<${Field} label="Nota para el equipo" id="u-estado" hint="Lo ve el equipo junto a tu nombre. Por ejemplo: en obra hasta las 3."><input id="u-estado" value=${f.estado} onInput=${set("estado")} maxlength="80" /><//>`}
        ${director && !isMe && (u.role !== "maestro" || q.isMaestro()) && html`<${Field} label="Rol" id="u-role" hint="La Dirección creativa ve todo y aprueba cualquier plan. Para pasarla a otra persona, primero quítasela a quien la tiene.">
          <select id="u-role" value=${f.role} onChange=${set("role")}>${roleOptions.map((o) => html`<option key=${o.id} value=${o.id}>${o.label}</option>`)}</select><//>`}
        ${director && !isMe && (u.role !== "maestro" || q.isMaestro()) && html`<${ClaveBox} u=${u} isMe=${false} />`}
        ${isMe && html`
          <div class="settings">
            <div class="fld"><span class="lbl">Muñeco de la oficina</span><div class="inline">${L.MunecoPreview && html`<span class="pix-mini"><${L.MunecoPreview} cfg=${L.PIX.config(s.me)} /></span>`}<button type="button" class="btn sm" onClick=${() => L.openSheet("muneco")}>${s.me.muneco && s.me.muneco.ropa ? "Cambiar mi muñeco" : "Crear mi muñeco"}</button></div></div>
            ${L.DeskSettings && html`<${L.DeskSettings} />`}
            ${L.WellSettings && html`<${L.WellSettings} />`}
            <div class="fld"><span class="lbl">Almuerzo del viernes</span><${L.Seg} label="Turno de almuerzo del viernes" value=${s.me.almuerzoViernes || "12"} onChange=${(v) => L.act.saveUser(s.me.id, { almuerzoViernes: v })} options=${[{ id: "12", label: "12:00 a 1:00" }, { id: "13", label: "1:00 a 2:00" }]} /><span class="hint">Las horas que trabajes en tu almuerzo cuentan como extra.</span></div>
            <${ClaveBox} u=${u} isMe=${true} />
            ${L.TelegramBox && html`<${L.TelegramBox} />`}
            ${L.GoogleBox && html`<${L.GoogleBox} />`}
            <div class="fld"><span class="lbl">Apariencia</span><${L.Seg} label="Apariencia" value=${s.theme} onChange=${L.setTheme} options=${L.THEMES} /></div>
            ${L.desk && autostart !== null && html`<label class="check"><input type="checkbox" checked=${autostart} onChange=${(e) => { setAutostart(e.target.checked); L.desk.setAutostart(e.target.checked); }} /><span><b>Abrir al iniciar Windows</b><small>La app se abre sola al prender el PC y te deja conectado con el equipo. Al cerrar la ventana sigue en la bandeja, junto al reloj.</small></span></label>`}
            ${hosting ? html`
              <div class="host-box">
                <span class="lbl">Servidor del estudio</span>
                <p><b>Este PC es el servidor.</b> Arranca solo cada vez que se abre la app; mientras este PC esté prendido, el equipo trabaja conectado. Los demás PC lo encuentran solos.</p>
                ${(hostInfo.addresses || []).length > 0 && html`<p class="muted">Si algún PC pide la dirección: <span class="mono">${hostInfo.addresses.join(" · ")}</span></p>`}
                ${hostInfo.error && html`<p class="err">${hostInfo.error}</p>`}
                <div class="inline wrap">
                  <button type="button" class="btn sm" onClick=${() => { L.closeSheet(); L.auth.gate("maestro"); }}>Crear o recuperar perfil maestro</button>
                  <button type="button" class="btn sm" onClick=${async () => { const ok = await L.desk.hostFirewall(); L.toast(ok ? "Firewall listo: los demás PC pueden entrar." : "Windows no dio el permiso. Pide a quien administra el PC que lo acepte."); }}>Revisar el firewall</button>
                  ${leaveHost ? html`<button type="button" class="btn sm danger" onClick=${L.auth.stopHosting}>Confirmar: dejar de ser el servidor</button><button type="button" class="btn sm ghost" onClick=${() => setLeaveHost(false)}>No</button>`
                    : html`<button type="button" class="btn sm ghost danger" onClick=${() => setLeaveHost(true)}>Dejar de ser el servidor</button>`}
                </div>
                ${leaveHost && html`<p class="hint">Los datos se quedan guardados en este PC. Mientras no haya otro servidor, nadie podrá conectarse.</p>`}
              </div>
              ${L.BackupBox && html`<${L.BackupBox} />`}` : html`
              <div class="fld"><span class="lbl">Servidor</span><p class="mono">${s.serverUrl.replace(/^https?:\/\//, "")}</p></div>
              <${RemoteBox} />
              ${L.BackupSummary && html`<${L.BackupSummary} />`}`}
            <div class="inline">${!hosting && html`<button type="button" class="btn sm" onClick=${() => { L.closeSheet(); L.auth.changeServer(); }}>Cambiar de servidor</button>`}<button type="button" class="btn sm" onClick=${L.auth.logout}>Cerrar sesión</button></div>
            ${L.desk && L.desk.checkUpdates ? html`<${UpdateBox} version=${version} />` : version && html`<p class="meta-line">LAP Cerebro ${version}</p>`}
          </div>`}
      <//>`;
  }

  // Dirección de fuera de la oficina: todos la ven; Dirección la cambia para todo el estudio.
  function RemoteBox() {
    L.useStore();
    const cur = L.auth.remoteAddress().replace(/^https?:\/\//, "");
    const [v, setV] = useState(cur);
    const [edit, setEdit] = useState(false);
    const [busy, setBusy] = useState(false);
    const dir = L.q.isDirector();
    if (!dir && !cur) return null;
    return html`<div class="fld"><span class="lbl">Desde fuera de la oficina</span>
      ${edit ? html`<div class="inline wrap"><input class="mono" aria-label="Dirección desde fuera de la oficina" value=${v} onInput=${(e) => setV(e.target.value)} placeholder="100.x.x.x:8090" />
          <button type="button" class="btn sm primary" disabled=${busy} onClick=${async () => { setBusy(true); const ok = await L.auth.saveRemote(v); setBusy(false); if (ok) setEdit(false); }}>Guardar</button>
          <button type="button" class="btn sm ghost" onClick=${() => { setV(cur); setEdit(false); }}>Cancelar</button></div>
        <span class="hint">La dirección de Tailscale del servidor. Se guarda para todo el estudio: cada PC la aprende sola y la usa cuando la de la oficina no responde.</span>`
        : html`<p>${cur ? html`<span class="mono">${cur}</span> <span class="muted">· la app la usa sola cuando no está en la red de la oficina</span>` : html`<span class="muted">Sin configurar.</span>`}
          ${dir && html` <button type="button" class="btn sm ghost" onClick=${() => setEdit(true)}>${cur ? "Cambiar" : "Configurar"}</button>`}</p>`}
    </div>`;
  }

  // Actualizaciones: versión instalada, botón para buscar y lo que está pasando (buscando, descargando, error).
  function UpdateBox({ version }) {
    const s = L.useStore();
    const u = s.updateState || { state: "idle" };
    const busy = u.state === "checking" || u.state === "downloading";
    const text = {
      idle: "",
      checking: "Buscando una versión nueva…",
      latest: "Tienes la versión más reciente.",
      downloading: `Descargando la versión ${u.version || "nueva"}… ${u.percent ? u.percent + "%" : ""}`,
      ready: `La versión ${u.version} está lista. Se instala al reiniciar la app.`,
      error: u.error || "No se pudo buscar la actualización.",
      dev: "En modo de desarrollo las actualizaciones no se buscan.",
    }[u.state] || "";
    return html`<div class="update-box">
      <span class="lbl">Actualizaciones</span>
      <p>LAP Cerebro <b class="mono">${version || "…"}</b>${u.state === "latest" && u.at ? html` <span class="muted">· revisado ${L.relTime(u.at)}</span>` : ""}</p>
      ${text && html`<p class=${L.cx(u.state === "error" ? "err" : "muted", "upd-msg")}>${text}</p>`}
      ${u.state === "downloading" && html`<span class="bar-track wide" data-s="en_curso"><i style=${{ width: (u.percent || 2) + "%" }}></i></span>`}
      <div class="inline">
        ${u.state === "ready" ? html`<button type="button" class="btn sm primary" onClick=${() => L.desk.installUpdate()}>Reiniciar y actualizar</button>`
          : html`<button type="button" class="btn sm" disabled=${busy} onClick=${() => L.desk.checkUpdates()}>${u.state === "downloading" ? "Descargando…" : u.state === "checking" ? "Buscando…" : "Buscar actualizaciones"}</button>`}
      </div>
    </div>`;
  }

  function SheetHost() {
    const s = L.useStore();
    const sh = s.sheet;
    if (!sh) return null;
    const k = sh.type + (sh.id || "new");
    if (sh.type === "task") return html`<${TaskSheet} key=${k} id=${sh.id} defaults=${sh.defaults} />`;
    if (sh.type === "event") return html`<${EventSheet} key=${k} id=${sh.id} defaults=${sh.defaults} />`;
    if (sh.type === "project") return html`<${ProjectSheet} key=${k} id=${sh.id} defaults=${sh.defaults} />`;
    if (sh.type === "profile") return html`<${ProfileSheet} key=${k} id=${sh.id} />`;
    if (sh.type === "muneco") return html`<${L.MunecoSheet} key=${k} />`;
    if (sh.type === "toque") return html`<${L.ToqueSheet} key=${k} id=${sh.id} />`;
    if (sh.type === "gracias") return html`<${L.GraciasSheet} key=${k} id=${sh.id} />`;
    if (sh.type === "anuncio") return html`<${L.AnuncioSheet} key=${k} id=${sh.id} />`;
    if (L.EXTRA_SHEETS && L.EXTRA_SHEETS[sh.type]) return html`<${L.EXTRA_SHEETS[sh.type]} key=${k} id=${sh.id} defaults=${sh.defaults} />`;
    if (sh.type === "tool") { const { col, ...d } = sh.defaults; return html`<${L.ToolSheet} key=${k + col} col=${col} id=${sh.id} defaults=${d} />`; }
    return null;
  }

  Object.assign(L, { SheetHost, Pills, useForm });
})();
