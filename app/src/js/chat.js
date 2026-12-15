// Chat interno: conversaciones 1 a 1, grupos que crea cada quien y el grupo de cada proyecto (se abre cuando alguien
// del proyecto lo pide). Cada conversación solo la ven sus integrantes. Los mensajes llegan en vivo, avisan en la
// burbuja (respetando No molestar, reuniones y pausas) y se pueden editar o borrar.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState, useEffect, useRef } = hooks;
  const q = () => L.q;
  const act = () => L.act;
  const st = () => L.state;
  const Icon = (p) => html`<${L.Icon} ...${p} />`;

  /* ---------- datos ---------- */
  const miLectura = (cid) => st().chatLecturas.find((l) => l.chat === cid && l.user === st().me.id) || null;
  const noLeido = (c) => !!c.ultimoAt && c.ultimoAutor !== st().me.id && c.ultimoAt > ((miLectura(c.id) || {}).at || "");
  const misChats = () => st().chats.filter((c) => (c.miembros || []).includes(st().me.id)).sort((a, b) => String(b.ultimoAt || b.created).localeCompare(String(a.ultimoAt || a.created)));
  L.chatNoLeidos = () => (st().me ? misChats().filter(noLeido).length : 0);
  const otro = (c) => (c.miembros || []).find((u) => u !== st().me.id);
  const nombreChat = (c) => {
    if (c.tipo === "directo") { const u = q().user(otro(c)); return u ? u.name : "Conversación"; }
    if (c.tipo === "proyecto") { const p = q().project(c.proyecto); return (p ? (p.code ? p.code + " · " : "") + p.name : c.nombre || "Proyecto") + (c.canal ? " · #" + c.canal : ""); }
    return c.nombre || "Grupo";
  };
  const horaDe = (iso) => { const d = new Date(String(iso || "").replace(" ", "T")); if (isNaN(d)) return ""; const hoy = L.todayIso(), dia = L.iso(d); const h = L.hora12(String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")); return dia === hoy ? h : L.fmtShort(dia) + (dia > L.iso(L.addDays(L.today(), -6)) ? " " + h : ""); };
  const fechaDe = (iso) => L.iso(new Date(String(iso || "").replace(" ", "T")));

  /* ---------- avisos de mensajes nuevos ---------- */
  L.onMensaje = (m) => {
    const s = st();
    if (!s.me || m.autor === s.me.id) return;
    const c = s.chats.find((x) => x.id === m.chat);
    if (!c) return;
    const abierto = s.route && s.route.name === "chat" && s.route.id === c.id && document.hasFocus();
    if (abierto) { act().chatMarca(c.id, "at"); return; }
    const pres = q().presence(s.me);
    if (pres === "no_molestar" || pres === "reunion" || pres === "pausa") return; // queda sin leer; se ve después
    const autor = q().user(m.autor);
    const title = c.tipo === "directo" ? (autor ? autor.name : "Mensaje") : nombreChat(c) + " · " + (autor ? L.first(autor.name) : "");
    const body = resumen(m).slice(0, 140);
    const route = "#chat/" + c.id;
    if (!s.muted && !s.screenBusy) L.sound("normal");
    if (L.desk && L.desk.notify) L.desk.notify(title, body, route, false);
    // En el muñeco: de quién es, el mensaje completo y un campo para responder sin abrir la app.
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ id: "chat-" + c.id, title, body, route, kind: "chat", chat: c.id,
      para: c.tipo === "directo" ? (autor ? autor.name : "") : nombreChat(c), grupo: c.tipo !== "directo",
      msgs: [{ autor: autor ? autor.name : "", texto: (m.voz ? "🎤 Envió una nota de voz" : m.texto || (m.adjunto ? "📎 Envió un archivo" : "🔗 Envió un enlace")).slice(0, 600) }] });
    if (!(s.route && s.route.name === "chat")) L.toast("💬 " + title + ": " + body.slice(0, 60));
  };

  /* ---------- nuevo chat ---------- */
  function NuevoChat({ onCreado, onCancel }) {
    const s = L.useStore();
    const [modo, setModo] = useState("persona");
    const [buscar, setBuscar] = useState("");
    const [nombre, setNombre] = useState("");
    const [gente, setGente] = useState([]);
    const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const staff = q().staff().filter((u) => u.id !== s.me.id && u.role !== "pantalla" && (!buscar || norm(u.name).includes(norm(buscar))));
    const crearGrupo = async () => {
      if (!nombre.trim()) { L.toast("Ponle un nombre al grupo."); return; }
      if (!gente.length) { L.toast("Elige al menos a una persona."); return; }
      const c = await act().chatGrupo(nombre.trim(), gente);
      if (c) onCreado(c);
    };
    return html`<div class="chat-nuevo">
      <div class="inline"><${L.Seg} label="Tipo de chat" value=${modo} onChange=${setModo} options=${[{ id: "persona", label: "Con una persona" }, { id: "grupo", label: "Grupo" }]} /><span class="spacer"></span><button type="button" class="btn ghost sm" onClick=${onCancel}>Cancelar</button></div>
      ${modo === "grupo" && html`<input class="chat-nombre" placeholder="Nombre del grupo" value=${nombre} onInput=${(e) => setNombre(e.target.value)} aria-label="Nombre del grupo" />`}
      <input class="chat-buscar" placeholder="Buscar persona…" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar persona" />
      <div class="chat-personas">${staff.map((u) => {
        const on = gente.includes(u.id);
        return html`<button type="button" key=${u.id} class=${L.cx("chat-persona", on && "on")} onClick=${async () => {
          if (modo === "persona") { const c = await act().chatDirecto(u.id); if (c) onCreado(c); }
          else setGente(on ? gente.filter((x) => x !== u.id) : [...gente, u.id]);
        }}><${L.Avatar} id=${u.id} /><span>${u.name}</span>${modo === "grupo" && html`<i class="chk">${on ? "✓" : ""}</i>`}</button>`;
      })}</div>
      ${modo === "grupo" && html`<button type="button" class="btn primary" onClick=${crearGrupo}>Crear grupo${gente.length ? " con " + L.plural(gente.length + 1, "persona", "personas") : ""}</button>`}
    </div>`;
  }

  /* ---------- un mensaje ---------- */
  function Enlace({ e }) {
    if (!e || !e.id) return null;
    if (e.tipo === "tarea") { const t = q().task(e.id); return html`<button type="button" class="chat-enlace" onClick=${() => L.openTask(e.id)}><${Icon} name="check" size=${13} /> ${t ? t.title : "Tarea"}</button>`; }
    if (e.tipo === "proyecto") { const p = q().project(e.id); return html`<a class="chat-enlace" href=${"#proyecto/" + e.id}><${Icon} name="folder" size=${13} /> ${p ? (p.code ? p.code + " · " : "") + p.name : "Proyecto"}</a>`; }
    if (e.tipo === "evento") { const ev = q().event(e.id); return html`<a class="chat-enlace" href=${"#evento/" + e.id}><${Icon} name="meet" size=${13} /> ${ev ? ev.title + " · " + L.fmtShort(ev.date) : "Reunión"}</a>`; }
    return null;
  }
  /* ---------- tarjetas: tarea, decisión, reunión y aprobación dentro del chat ---------- */
  const FUENTES_D = [{ id: "reunion", label: "Reunión" }, { id: "correo", label: "Correo" }, { id: "whatsapp", label: "WhatsApp" }, { id: "llamada", label: "Llamada" }, { id: "visita", label: "Visita de obra" }, { id: "otro", label: "Otro" }];
  const ESTADO_T = { pendiente: "Pendiente", en_curso: "En curso", revision: "En revisión", terminado: "Terminada" };
  function Tarjeta({ e }) {
    const s = L.useStore();
    const me = s.me.id;
    if (!e || !e.id) return null;
    if (e.tipo === "tarea") {
      const t = q().task(e.id);
      if (!t) return html`<div class="tj"><div class="tj-h"><${L.Emo} e="📋" /> Tarea</div><p class="muted">Esta tarea ya no existe o no la puedes ver.</p></div>`;
      const mia = (t.assignees || []).includes(me);
      return html`<div class="tj">
        <div class="tj-h"><${L.Emo} e="📋" /> Tarea <span class=${"tj-est e-" + t.status}>${ESTADO_T[t.status] || t.status}</span></div>
        <b class="tj-t">${t.title}</b>
        <small>${(t.assignees || []).map((u) => (u === me ? "Tú" : L.first(q().name(u)))).join(", ") || "Sin asignar"}${t.due ? " · entrega " + L.fmtShort(t.due) : ""}</small>
        <div class="tj-acc"><button type="button" class="btn sm" onClick=${() => L.openTask(t.id)}>Abrir</button>
          ${mia && t.status !== "terminado" && html`<button type="button" class="btn sm primary" onClick=${() => act().saveTask(t.id, { status: "terminado" })}>Marcar hecha</button>`}</div>
      </div>`;
    }
    if (e.tipo === "decision") {
      const d = (s.decisiones || []).find((x) => x.id === e.id);
      if (!d) return html`<div class="tj"><div class="tj-h"><${L.Emo} e="🧾" /> Decisión del cliente</div><p class="muted">Esta decisión se borró de la bitácora.</p></div>`;
      return html`<div class="tj tj-dec">
        <div class="tj-h"><${L.Emo} e="🧾" /> Decisión del cliente</div>
        ${d.tema && html`<b class="tj-t">${d.tema}</b>`}
        <p class="tj-p">${d.decision}</p>
        <small>${d.aprobo ? "Aprobó " + d.aprobo + " · " : ""}${L.fmtShort(d.fecha)} · ${(FUENTES_D.find((f) => f.id === d.fuente) || {}).label || "Otro"}</small>
        <div class="tj-acc"><a class="btn sm" href=${"#proyecto/" + d.project}>Ver la bitácora del proyecto</a></div>
      </div>`;
    }
    if (e.tipo === "evento") {
      const ev = q().event(e.id);
      if (!ev) return html`<div class="tj"><div class="tj-h"><${L.Emo} e="📅" /> Reunión</div><p class="muted">Esta reunión se canceló.</p></div>`;
      const voy = (ev.attendees || []).includes(me);
      return html`<div class="tj">
        <div class="tj-h"><${L.Emo} e="📅" /> ${ev.kind === "cliente" ? "Reunión con cliente" : "Reunión"}</div>
        <b class="tj-t">${ev.title}</b>
        <small>${L.fmtShort(ev.date)}${ev.time ? " · " + L.hora12(ev.time) : ""}${ev.duration ? " · " + ev.duration + " min" : ""} · ${L.plural((ev.attendees || []).length, "persona", "personas")}${voy ? " · vas tú" : ""}</small>
        <div class="tj-acc"><a class="btn sm" href=${"#evento/" + ev.id}>Abrir</a></div>
      </div>`;
    }
    return html`<${Enlace} e=${e} />`;
  }
  function Aprobacion({ m }) {
    const s = L.useStore();
    const me = s.me.id;
    const [cambios, setCambios] = useState(false);
    const [nota, setNota] = useState("");
    const [env, setEnv] = useState(false);
    const a = m.aprobacion;
    if (!a || !a.que) return null;
    const pedido = (a.pedidoA || []);
    const puedo = a.estado === "pendiente" && m.autor !== me && (!pedido.length || pedido.includes(me));
    const responder = async (estado) => {
      if (estado === "cambios" && !nota.trim()) { L.toast("Escribe qué cambios pides."); return; }
      setEnv(true); const r = await act().chatAprobar(m.id, estado, nota.trim()); setEnv(false);
      if (r) { setCambios(false); setNota(""); }
    };
    return html`<div class=${"tj tj-ap a-" + a.estado}>
      <div class="tj-h"><${L.Emo} e="🙋" /> Pide aprobación ${a.estado === "pendiente" ? html`<span class="tj-est e-revision">Pendiente</span>` : a.estado === "aprobado" ? html`<span class="tj-est e-terminado">Aprobado</span>` : html`<span class="tj-est e-cambios">Con cambios</span>`}</div>
      <b class="tj-t">${a.que}</b>
      ${pedido.length > 0 && html`<small>Se le pidió a ${pedido.map((u) => (u === me ? "ti" : L.first(q().name(u)))).join(", ")}</small>`}
      ${a.estado !== "pendiente" && html`<small class="tj-res">${a.estado === "aprobado" ? "✅ Aprobó " : "✏️ Pidió cambios "}${a.por === me ? "tú" : q().name(a.por)} · ${horaDe(a.at)}${a.nota ? html`<br />«${a.nota}»` : ""}</small>`}
      ${puedo && !cambios && html`<div class="tj-acc"><button type="button" class="btn sm primary" disabled=${env} onClick=${() => responder("aprobado")}>✓ Aprobar</button><button type="button" class="btn sm" disabled=${env} onClick=${() => setCambios(true)}>Pedir cambios</button></div>`}
      ${puedo && cambios && html`<div class="tj-cambios"><textarea rows="2" placeholder="¿Qué hay que cambiar?" value=${nota} onInput=${(e) => setNota(e.target.value)} aria-label="Cambios que pides"></textarea>
        <div class="tj-acc"><button type="button" class="btn sm primary" disabled=${env} onClick=${() => responder("cambios")}>Enviar cambios</button><button type="button" class="btn sm ghost" onClick=${() => setCambios(false)}>Cancelar</button></div></div>`}
      ${a.estado === "pendiente" && !puedo && m.autor === me && html`<small class="muted">Esperando respuesta…</small>`}
    </div>`;
  }

  /* ---------- comandos con «/» ---------- */
  const CMDS = [
    { id: "tarea", d: "Crear una tarea y dejarla en el chat", ej: "/tarea Render fachada" },
    { id: "aprobar", d: "Pedir una aprobación con botones Aprobar / Pedir cambios", ej: "/aprobar Paleta de materiales" },
    { id: "decision", d: "Guardar una decisión del cliente en la bitácora", ej: "/decision Piso en madera", proyecto: true },
    { id: "reunion", d: "Agendar una reunión con la gente del chat", ej: "/reunion Revisión de planos" },
  ];
  const cmdsPara = (c, txt) => {
    const m = String(txt || "").match(/^\/(\S*)$/);
    if (!m) return [];
    const k = m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    return CMDS.filter((x) => (!x.proyecto || c.tipo === "proyecto") && x.id.startsWith(k));
  };
  const leerCmd = (c, txt) => {
    const m = String(txt || "").match(/^\/(\S+)(?:\s+([\s\S]*))?$/);
    if (!m) return null;
    const k = m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const x = CMDS.find((y) => y.id === k);
    if (!x) return null;
    if (x.proyecto && c.tipo !== "proyecto") return { error: "Las decisiones del cliente se guardan desde el chat de un proyecto." };
    return { id: x.id, txt: (m[2] || "").trim() };
  };
  function ComandoForm({ c, cmd, onCerrar }) {
    const s = L.useStore();
    const me = s.me.id;
    const hoy = L.todayIso();
    const otros = (c.miembros || []).filter((u) => u !== me && q().user(u));
    const dirs = otros.filter((u) => ["director", "maestro"].includes((q().user(u) || {}).role));
    const [f, setF] = useState(() => ({
      titulo: cmd.txt, para: c.tipo === "directo" ? otros[0] || me : me, due: L.sumarHabiles(hoy, 3), urgencia: "",
      project: c.tipo === "proyecto" ? c.proyecto : "", pedidoA: dirs.length ? dirs : otros.slice(0, 1),
      tema: "", decision: cmd.txt, aprobo: "El cliente", fecha: hoy, fuente: "reunion",
      date: L.sumarHabiles(hoy, 2), time: "10:00", duration: 60, kind: "interna",
    }));
    const [env, setEnv] = useState(false);
    const up = (k, v) => setF((x) => ({ ...x, [k]: v }));
    const gente = (c.miembros || []).filter((u) => q().user(u));
    const nombre = (u) => (u === me ? "Yo" : q().name(u));
    const proyectos = q().myProjects(me);
    const listo = async (fn) => { if (env) return; setEnv(true); try { if (await fn()) onCerrar(); } finally { setEnv(false); } };
    const enviar = (texto, extra) => act().chatEnviar(c.id, { texto, ...extra });
    const crear = () => listo(async () => {
      if (cmd.id === "tarea") {
        if (!f.titulo.trim()) { L.toast("Escribe el nombre de la tarea."); return false; }
        const u = q().user(f.para);
        const t = await act().saveTask(null, { title: f.titulo.trim().slice(0, 300), project: f.project || "", assignees: [f.para], start: hoy, due: f.due || hoy, area: ((u && u.areas) || [])[0] || "", urgencia: f.urgencia.trim() });
        if (!t) return false;
        return enviar("📋 Tarea para " + (f.para === me ? "mí" : L.first(q().name(f.para))) + ": " + t.title, { enlace: { tipo: "tarea", id: t.id, tarjeta: true } });
      }
      if (cmd.id === "aprobar") {
        if (!f.titulo.trim()) { L.toast("Escribe qué hay que aprobar."); return false; }
        if (!f.pedidoA.length && otros.length) { L.toast("Elige a quién le pides la aprobación."); return false; }
        return enviar("🙋 Pide aprobación: " + f.titulo.trim(), { aprobacion: { que: f.titulo.trim().slice(0, 300), pedidoA: f.pedidoA } });
      }
      if (cmd.id === "decision") {
        if (!f.decision.trim()) { L.toast("Escribe qué se decidió."); return false; }
        const d = await act().save("decisiones", null, { project: c.proyecto, fecha: f.fecha || hoy, tema: f.tema.trim().slice(0, 200), decision: f.decision.trim(), fuente: f.fuente, aprobo: f.aprobo.trim(), referencia: "Chat #" + (c.canal || "general"), by: me });
        if (!d) return false;
        return enviar("🧾 Decisión del cliente: " + (d.tema ? d.tema + " — " : "") + d.decision, { enlace: { tipo: "decision", id: d.id, tarjeta: true } });
      }
      if (cmd.id === "reunion") {
        if (!f.titulo.trim()) { L.toast("Escribe el tema de la reunión."); return false; }
        if (!f.date) { L.toast("Elige la fecha."); return false; }
        const ev = await act().saveEvent(null, { project: c.tipo === "proyecto" ? c.proyecto : f.project || "", kind: f.kind, title: f.titulo.trim().slice(0, 200), date: f.date, time: f.time || "", duration: Number(f.duration) || 60, attendees: gente });
        if (!ev) return false;
        return enviar("📅 Reunión: " + ev.title + " · " + L.fmtShort(ev.date) + (ev.time ? " " + L.hora12(ev.time) : ""), { enlace: { tipo: "evento", id: ev.id, tarjeta: true } });
      }
      return false;
    });
    const tit = { tarea: "📋 Nueva tarea", aprobar: "🙋 Pedir aprobación", decision: "🧾 Decisión del cliente", reunion: "📅 Nueva reunión" }[cmd.id];
    const campo = (lbl, el) => html`<label class="fld"><span class="lbl">${lbl}</span>${el}</label>`;
    const elegirProyecto = c.tipo !== "proyecto" && html`${campo("Proyecto", html`<select value=${f.project} onChange=${(e) => up("project", e.target.value)}><option value="">Sin proyecto</option>${proyectos.map((p) => html`<option key=${p.id} value=${p.id}>${p.code ? p.code + " · " : ""}${p.name}</option>`)}</select>`)}`;
    return html`<form class="chat-cmd glass" onSubmit=${(e) => { e.preventDefault(); crear(); }} onKeyDown=${(e) => { if (e.key === "Escape") onCerrar(); }}>
      <div class="chat-cmd-h"><b>${tit}</b><button type="button" class="btn ghost sm" aria-label="Cerrar" onClick=${onCerrar}>✕</button></div>
      ${cmd.id === "tarea" && html`<div class="chat-cmd-g">
        ${campo("Tarea", html`<input autofocus value=${f.titulo} maxLength="300" onInput=${(e) => up("titulo", e.target.value)} placeholder="Ej.: Render fachada para comité" />`)}
        ${campo("Para", html`<select value=${f.para} onChange=${(e) => up("para", e.target.value)}>${gente.map((u) => html`<option key=${u} value=${u}>${nombre(u)}</option>`)}</select>`)}
        ${campo("Entrega", html`<input type="date" value=${f.due} min=${hoy} onInput=${(e) => up("due", e.target.value)} />`)}
        ${elegirProyecto}
        ${f.due === hoy && f.para !== me && campo("¿Por qué es para hoy?", html`<input value=${f.urgencia} onInput=${(e) => up("urgencia", e.target.value)} placeholder="Es para hoy: di por qué es urgente" />`)}
      </div>`}
      ${cmd.id === "aprobar" && html`<div class="chat-cmd-g">
        ${campo("¿Qué hay que aprobar?", html`<input autofocus value=${f.titulo} maxLength="300" onInput=${(e) => up("titulo", e.target.value)} placeholder="Ej.: Paleta de materiales de la cocina" />`)}
        <div class="fld"><span class="lbl">Se lo pides a</span><div class="chat-cmd-gente">${otros.map((u) => html`<label key=${u} class="chk"><input type="checkbox" checked=${f.pedidoA.includes(u)} onChange=${(e) => up("pedidoA", e.target.checked ? [...f.pedidoA, u] : f.pedidoA.filter((x) => x !== u))} /> ${q().name(u)}</label>`)}</div></div>
        <small class="muted">Puedes adjuntar el archivo en otro mensaje antes de pedirla.</small>
      </div>`}
      ${cmd.id === "decision" && html`<div class="chat-cmd-g">
        ${campo("Tema", html`<input value=${f.tema} maxLength="200" onInput=${(e) => up("tema", e.target.value)} placeholder="Ej.: Pisos de la zona social" />`)}
        ${campo("¿Qué se decidió?", html`<textarea autofocus rows="2" value=${f.decision} onInput=${(e) => up("decision", e.target.value)} placeholder="Ej.: Piso en madera natural roble"></textarea>`)}
        ${campo("¿Quién lo aprobó?", html`<input value=${f.aprobo} maxLength="200" onInput=${(e) => up("aprobo", e.target.value)} />`)}
        ${campo("Fecha", html`<input type="date" value=${f.fecha} max=${hoy} onInput=${(e) => up("fecha", e.target.value)} />`)}
        ${campo("Dónde quedó", html`<select value=${f.fuente} onChange=${(e) => up("fuente", e.target.value)}>${FUENTES_D.map((x) => html`<option key=${x.id} value=${x.id}>${x.label}</option>`)}</select>`)}
      </div>`}
      ${cmd.id === "reunion" && html`<div class="chat-cmd-g">
        ${campo("Tema", html`<input autofocus value=${f.titulo} maxLength="200" onInput=${(e) => up("titulo", e.target.value)} placeholder="Ej.: Revisión de planos" />`)}
        ${campo("Fecha", html`<input type="date" value=${f.date} min=${hoy} onInput=${(e) => up("date", e.target.value)} />`)}
        ${campo("Hora", html`<input type="time" value=${f.time} onInput=${(e) => up("time", e.target.value)} />`)}
        ${campo("Duración", html`<select value=${f.duration} onChange=${(e) => up("duration", e.target.value)}>${[30, 45, 60, 90, 120].map((n) => html`<option key=${n} value=${n}>${n} min</option>`)}</select>`)}
        ${campo("Tipo", html`<select value=${f.kind} onChange=${(e) => up("kind", e.target.value)}><option value="interna">Interna</option><option value="cliente">Con cliente</option></select>`)}
        ${elegirProyecto}
        <small class="muted">Invitados: ${L.plural(gente.length, "persona", "personas")} de este chat.</small>
      </div>`}
      <div class="chat-cmd-acc"><span class="spacer"></span><button type="button" class="btn ghost" onClick=${onCerrar}>Cancelar</button><button type="submit" class="btn primary" disabled=${env}>${cmd.id === "aprobar" ? "Pedir aprobación" : cmd.id === "decision" ? "Guardar en la bitácora" : "Crear y enviar"}</button></div>
    </form>`;
  }

  /* ---------- mensajes en burbujas ---------- */
  const RAPIDAS = ["👍", "❤️", "😂", "😮", "✅", "🙏"];
  const EMOJIS = ["😀", "😂", "😊", "😍", "🤔", "😅", "😮", "😢", "😎", "🙌", "👏", "🙏", "👍", "👎", "👌", "💪", "✅", "❌", "⚠️", "🔥", "⭐", "❤️", "🎉", "💡", "📌", "📐", "🏗️", "🏠", "📅", "⏰"];
  const TONOS = ["#e5484d", "#30a46c", "#8e4ec6", "#f76b15", "#12a594", "#0090ff", "#d6409f", "#ad7f58"];
  const tonoDe = (uid) => { let h = 0; for (const ch of String(uid || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TONOS[h % TONOS.length]; };
  const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const resumen = (m) => (!m ? "" : m.borrado ? "Mensaje eliminado" : m.voz ? "🎤 Nota de voz" + (m.duracion ? " (" + mmss(m.duracion) + ")" : "") : m.texto ? m.texto.slice(0, 120) : m.adjunto ? "📎 Archivo" : "🔗 Enlace");
  L.chatResumen = resumen;

  // Nota de voz: botón de reproducir, barras y duración.
  function Voz({ m, mio }) {
    const a = useRef(null);
    const [on, setOn] = useState(false);
    const [t, setT] = useState(0);
    const [dur, setDur] = useState(m.duracion || 0);
    const barras = useRef(null);
    if (!barras.current) { let h = 7; barras.current = Array.from({ length: 34 }, (_, i) => { for (const ch of m.id + i) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return 25 + (h % 75); }); }
    const toggle = () => { const el = a.current; if (!el) return; if (el.paused) { document.querySelectorAll("audio.voz-audio").forEach((x) => x !== el && x.pause()); el.play().catch(() => L.toast("No se pudo reproducir la nota de voz.")); } else el.pause(); };
    const pct = dur ? Math.min(1, t / dur) : 0;
    const saltar = (e) => { const el = a.current; if (!el || !dur) return; const r = e.currentTarget.getBoundingClientRect(); el.currentTime = ((e.clientX - r.left) / r.width) * dur; setT(el.currentTime); };
    return html`<div class="voz">
      <button type="button" class="voz-play" aria-label=${on ? "Pausar" : "Reproducir nota de voz"} onClick=${toggle}>${on ? "❚❚" : "▶"}</button>
      <div class="voz-barras" onClick=${saltar} role="slider" aria-label="Avance de la nota de voz" aria-valuenow=${Math.round(pct * 100)}>${barras.current.map((v, i) => html`<i key=${i} class=${i / barras.current.length < pct ? "on" : ""} style=${{ height: v + "%" }}></i>`)}</div>
      <span class="voz-t">${mmss(on || t ? t : dur)}</span>
      <audio class="voz-audio" ref=${a} preload="metadata" src=${act().chatFile(m)}
        onPlay=${() => setOn(true)} onPause=${() => setOn(false)} onEnded=${() => { setOn(false); setT(0); }}
        onTimeUpdate=${(e) => setT(e.target.currentTime)} onLoadedMetadata=${(e) => { if (isFinite(e.target.duration) && e.target.duration > 0) setDur(e.target.duration); }}></audio>
    </div>`;
  }

  function Cita({ id, onIr, mia }) {
    const s = L.useStore();
    const o = s.mensajes.find((x) => x.id === id);
    const autor = o ? q().user(o.autor) : null;
    return html`<button type="button" class="msg-cita" onClick=${() => o && onIr(o.id)} style=${{ "--tono": o && !mia ? tonoDe(o.autor) : null }}>
      <b>${o ? (o.autor === st().me.id ? "Tú" : autor ? L.first(autor.name) : "Alguien") : "Mensaje"}</b><span>${o ? resumen(o) : "Mensaje anterior (no cargado)"}</span></button>`;
  }

  function Mensaje({ m, mio, grupo, primero, ultimo, ticks, onEditar, onResponder, onIr }) {
    const s = L.useStore();
    const [pregunta, setPregunta] = useState(false);
    const [masRx, setMasRx] = useState(false);
    const [menu, setMenu] = useState("");
    const autor = q().user(m.autor);
    const esImg = m.adjunto && !m.voz && /\.(png|jpe?g|gif|webp)$/i.test(m.adjunto);
    const rx = m.reacciones && typeof m.reacciones === "object" ? Object.entries(m.reacciones).filter(([, us]) => us && us.length) : [];
    const yo = s.me.id;
    return html`<div id=${"msg-" + m.id} onMouseLeave=${() => { if (menu || pregunta) { setMenu(""); setMasRx(false); setPregunta(false); } }} class=${L.cx("msg", mio && "mio", m.borrado && "borrado", primero && "primero", ultimo && "ultimo", m.fijado && "fijado")}>
      ${!mio && html`<span class="msg-av">${ultimo ? html`<${L.Avatar} id=${m.autor} />` : ""}</span>`}
      <div class="msg-col">
        <div class="msg-burbuja">
          ${grupo && !mio && primero && !m.borrado && html`<div class="msg-autor" style=${{ color: tonoDe(m.autor) }}>${autor ? autor.name : "Alguien"}</div>`}
          ${m.borrado ? html`<i>Mensaje eliminado</i>` : html`
            ${m.respondeA && html`<${Cita} id=${m.respondeA} onIr=${onIr} mia=${mio} />`}
            ${m.voz && m.adjunto ? html`<${Voz} m=${m} mio=${mio} />` : m.adjunto && (esImg ? html`<button type="button" class="msg-img-b" title="Abrir imagen" onClick=${() => L.verImagenChat(m)}><img class="msg-img" src=${act().chatFile(m, "480x0")} alt=${m.adjunto} /></button>`
              : html`<a class="msg-archivo" href=${act().chatFile(m)} download=${m.adjunto} target="_blank" rel="noopener"><${Icon} name="out" size=${13} /> ${m.adjunto.replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1")}</a>`)}
            ${m.texto && !(m.enlace && m.enlace.tarjeta) && !(m.aprobacion && m.aprobacion.que) && html`<div class="msg-texto">${L.conEmoji(m.texto)}</div>`}
            ${m.enlace && m.enlace.tarjeta ? html`<${Tarjeta} e=${m.enlace} />` : html`<${Enlace} e=${m.enlace} />`}
            <${Aprobacion} m=${m} />`}
          <span class="msg-meta">${m.fijado ? "📌 " : ""}${horaDe(m.created)}${m.editado ? " · editado" : ""}${mio && !m.borrado ? html` <span class=${L.cx("tick", ticks === 2 && "leido")} title=${ticks === 2 ? "Leído" : "Enviado"}>${ticks === 2 ? "✓✓" : "✓"}</span>` : ""}</span>
        </div>
        ${rx.length > 0 && html`<div class="msg-rx">${rx.map(([e, us]) => html`<button type="button" key=${e} class=${L.cx("rx", us.includes(yo) && "mia")} title=${us.map((u) => (u === yo ? "Tú" : L.first(q().name(u)))).join(", ")} onClick=${() => act().chatReaccion(m.id, e)}><${L.Emo} e=${e} />${us.length > 1 ? " " + us.length : ""}</button>`)}</div>`}
      </div>
      ${!m.borrado && html`<div class=${L.cx("msg-acciones glass", menu && "abierta")} role="toolbar" aria-label="Acciones del mensaje">
        ${pregunta ? html`<span>¿Borrar?</span><button type="button" class="link danger" onClick=${() => { setPregunta(false); setMenu(""); act().chatBorrar(m.id); }}>Sí</button><button type="button" class="link" onClick=${() => setPregunta(false)}>No</button>`
          : menu === "rx" ? html`${(masRx ? EMOJIS.slice(0, 18) : RAPIDAS).map((e) => html`<button type="button" key=${e} class="ma-rx" title=${"Reaccionar " + e} onClick=${() => { setMenu(""); setMasRx(false); act().chatReaccion(m.id, e); }}><${L.Emo} e=${e} /></button>`)}
            ${!masRx && html`<button type="button" class="ma-rx" title="Más reacciones" aria-label="Más reacciones" onClick=${() => setMasRx(true)}>＋</button>`}<button type="button" class="ma-rx" aria-label="Cerrar" onClick=${() => { setMenu(""); setMasRx(false); }}>✕</button>`
          : menu === "mas" ? html`${m.texto && html`<button type="button" class="ma-b" onClick=${() => { setMenu(""); try { navigator.clipboard.writeText(m.texto); L.toast("Texto copiado"); } catch (e) { /* sin portapapeles */ } }}>Copiar</button>`}
            ${mio && m.texto && !m.voz && html`<button type="button" class="ma-b" onClick=${() => { setMenu(""); onEditar(m); }}>Editar</button>`}
            ${mio && html`<button type="button" class="ma-b danger" onClick=${() => setPregunta(true)}>Borrar</button>`}
            <button type="button" class="ma-rx" aria-label="Cerrar" onClick=${() => setMenu("")}>✕</button>`
          : html`<button type="button" class="ma-rx" title="Reaccionar" aria-label="Reaccionar" onClick=${() => setMenu("rx")}><${Icon} name="smile" size=${16} /></button>
            <button type="button" class="ma-rx" title="Responder citando" aria-label="Responder citando" onClick=${() => onResponder(m)}><${Icon} name="reply" size=${16} /></button>
            <button type="button" class=${L.cx("ma-rx", m.fijado && "on")} title=${m.fijado ? "Quitar de fijados" : "Fijar arriba de la conversación"} aria-label=${m.fijado ? "Quitar de fijados" : "Fijar"} onClick=${() => act().chatFijar(m.id, !m.fijado)}>📌</button>
            ${(m.texto || mio) && html`<button type="button" class="ma-rx" title="Más" aria-label="Más acciones" onClick=${() => setMenu("mas")}><${Icon} name="more" size=${16} /></button>`}`}
      </div>`}
    </div>`;
  }

  /* ---------- grabar una nota de voz ---------- */
  function useGrabadora(onListo) {
    const [grabando, setGrabando] = useState(false);
    const [seg, setSeg] = useState(0);
    const r = useRef({});
    const parar = (enviar) => {
      const x = r.current;
      x.enviar = enviar;
      clearInterval(x.timer);
      try { if (x.rec && x.rec.state !== "inactive") x.rec.stop(); } catch (e) { /* ya paró */ }
      if (x.stream) x.stream.getTracks().forEach((t) => t.stop());
      setGrabando(false);
    };
    const empezar = async () => {
      if (!navigator.mediaDevices || !window.MediaRecorder) { L.toast("Este equipo no permite grabar audio."); return; }
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch (e) { L.toast("No hay micrófono o no se dio permiso para usarlo."); return; }
      const tipo = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo, audioBitsPerSecond: 48000 } : undefined);
      const partes = [];
      const t0 = Date.now();
      r.current = { rec, stream, enviar: false, t0 };
      rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
      rec.onstop = () => {
        const x = r.current;
        if (!x.enviar || !partes.length) return;
        const mime = (rec.mimeType || "audio/webm").split(";")[0];
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        const dur = (Date.now() - x.t0) / 1000;
        if (dur < 0.8) { L.toast("La nota de voz quedó muy corta."); return; }
        onListo(new File(partes, "nota-de-voz." + ext, { type: mime }), dur);
      };
      rec.start(250);
      setSeg(0); setGrabando(true);
      r.current.timer = setInterval(() => {
        const s2 = Math.floor((Date.now() - t0) / 1000);
        setSeg(s2);
        if (s2 >= 300) { L.toast("La nota de voz llegó a 5 minutos y se envió."); parar(true); }
      }, 250);
    };
    useEffect(() => () => parar(false), []);
    return { grabando, seg, empezar, enviar: () => parar(true), cancelar: () => parar(false) };
  }

  /* ---------- enlazar una tarea, un proyecto o una reunión ---------- */
  function Enlazar({ onElegir, onCerrar }) {
    const s = L.useStore();
    const [t, setT] = useState("");
    const norm = (x) => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const hay = (x) => !t || norm(x).includes(norm(t));
    const tareas = s.tareas.filter((x) => x.status !== "terminado" && hay(x.title)).slice(0, 6).map((x) => ({ tipo: "tarea", id: x.id, label: x.title, icon: "check" }));
    const proys = s.proyectos.filter((p) => p.status !== "cerrado" && hay((p.code || "") + " " + p.name)).slice(0, 5).map((p) => ({ tipo: "proyecto", id: p.id, label: (p.code ? p.code + " · " : "") + p.name, icon: "folder" }));
    const evs = s.eventos.filter((e) => e.date >= L.todayIso() && hay(e.title)).slice(0, 4).map((e) => ({ tipo: "evento", id: e.id, label: e.title + " · " + L.fmtShort(e.date), icon: "meet" }));
    return html`<div class="chat-enlazar glass">
      <div class="inline"><input autoFocus placeholder="Buscar tarea, proyecto o reunión…" value=${t} onInput=${(e) => setT(e.target.value)} aria-label="Buscar qué enlazar" /><button type="button" class="btn ghost sm" onClick=${onCerrar}>✕</button></div>
      ${[...tareas, ...proys, ...evs].map((x) => html`<button type="button" key=${x.tipo + x.id} class="chat-enlazar-item" onClick=${() => onElegir({ tipo: x.tipo, id: x.id })}><${Icon} name=${x.icon} size=${13} /> ${x.label}</button>`)}
    </div>`;
  }

  /* ---------- conversación ---------- */
  function Conversacion({ c, panel, onPanel }) {
    const s = L.useStore();
    const me = s.me.id;
    const [texto, setTexto] = useState("");
    const [editando, setEditando] = useState(null);
    const [respondiendo, setRespondiendo] = useState(null);
    const [archivo, setArchivo] = useState(null);
    const [enlace, setEnlace] = useState(null);
    const [enlazar, setEnlazar] = useState(false);
    const [emojis, setEmojis] = useState(false);
    const [ajustes, setAjustes] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const [pinIx, setPinIx] = useState(0);
    const [cmd, setCmd] = useState(null);
    const [cmdIx, setCmdIx] = useState(0);
    const lista = useRef(null), input = useRef(null), fileIn = useRef(null);
    const msgs = s.mensajes.filter((m) => m.chat === c.id).sort((a, b) => String(a.created).localeCompare(String(b.created)));
    const enviarVoz = async (file, dur) => {
      setEnviando(true);
      const r = await act().chatEnviar(c.id, { archivo: file, voz: true, duracion: dur, respondeA: respondiendo ? respondiendo.id : "" });
      setEnviando(false);
      if (r) { setRespondiendo(null); act().chatToken(); act().chatMarca(c.id, "at"); }
    };
    const grab = useGrabadora(enviarVoz);
    useEffect(() => { act().chatCargar(c.id); act().chatToken(); setTexto(""); setEditando(null); setRespondiendo(null); setArchivo(null); setEnlace(null); setAjustes(false); setPinIx(0); setCmd(null); grab.cancelar(); }, [c.id]);
    // Al llegar mensajes: bajar al final y marcar como leído.
    useEffect(() => {
      if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
      if (noLeido(c) && document.hasFocus()) act().chatMarca(c.id, "at");
    }, [msgs.length, c.id, c.ultimoAt]);
    useEffect(() => { const f = () => { if (noLeido(c)) act().chatMarca(c.id, "at"); }; window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, [c.id, c.ultimoAt]);
    useEffect(() => { const id = setInterval(() => L.set({}), 4000); return () => clearInterval(id); }, []); // "escribiendo…"
    let ultEscribe = 0;
    const alEscribir = (v) => { setTexto(v); if (Date.now() - ultEscribe > 3000) { ultEscribe = Date.now(); act().chatMarca(c.id, "escribe"); } };
    const enfocar = () => setTimeout(() => input.current && input.current.focus(), 0);
    const enviar = async () => {
      if (enviando) return;
      const t = texto.trim();
      if (editando) { if (t && t !== editando.texto) await act().chatEditar(editando.id, t); setEditando(null); setTexto(""); return; }
      if (t.startsWith("/") && !archivo) { const k = leerCmd(c, t) || (cmdsPara(c, t)[cmdIx] ? { id: cmdsPara(c, t)[cmdIx].id, txt: "" } : null); if (k && k.error) { L.toast(k.error); return; } if (k) { abrirCmd(k); return; } }
      if (!t && !archivo && !enlace) return;
      setEnviando(true);
      const r = await act().chatEnviar(c.id, { texto: t, archivo, enlace, respondeA: respondiendo ? respondiendo.id : "" });
      setEnviando(false);
      if (r) { setTexto(""); setArchivo(null); setEnlace(null); setRespondiendo(null); if (r.adjunto) act().chatToken(); act().chatMarca(c.id, "at"); }
      if (input.current) input.current.focus();
    };
    const abrirCmd = (k) => { setCmd(k); setTexto(""); setCmdIx(0); setEmojis(false); setEnlazar(false); };
    const sugeridos = !editando && !cmd ? cmdsPara(c, texto) : [];
    const irA = (id) => {
      const el = document.getElementById("msg-" + id);
      if (!el) { L.toast("Ese mensaje es anterior a los que están cargados."); return; }
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.remove("resalta"); void el.offsetWidth; el.classList.add("resalta");
    };
    const escriben = s.chatLecturas.filter((l) => l.chat === c.id && l.user !== me && l.escribe && Math.abs(Date.now() - Date.parse(l.escribe)) < 7000).map((l) => L.first(q().name(l.user)));
    // ✓✓: ya lo leyeron (en 1 a 1 la otra persona; en grupo, todos los demás).
    const otrosLect = s.chatLecturas.filter((l) => l.chat === c.id && l.user !== me);
    const nOtros = (c.miembros || []).filter((u) => u !== me && q().user(u)).length;
    const ticksDe = (m) => { const t = String(m.created).replace(" ", "T"); const n = otrosLect.filter((l) => l.at && l.at >= t).length; return nOtros > 0 && n >= nOtros ? 2 : 1; };
    const fijados = msgs.filter((m) => m.fijado && !m.borrado).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
    const pin = fijados.length ? fijados[pinIx % fijados.length] : null;
    const miembros = (c.miembros || []).filter((u) => q().user(u));
    const grupo = c.tipo !== "directo";
    const vacio = !texto.trim() && !archivo && !enlace && !editando;
    let diaPrev = "";
    return html`<section class="chat-conv">
      <header class="chat-head">
        ${c.tipo === "directo" ? html`<${L.Avatar} id=${otro(c)} dot />` : html`<span class="chat-ico">${c.tipo === "proyecto" ? html`<${Icon} name="folder" />` : html`<${Icon} name="users" />`}</span>`}
        <div class="chat-head-t" title=${nombreChat(c)}><b>${c.tipo === "proyecto" ? "#" + (c.canal || "general") : nombreChat(c)}</b><small>${c.tipo === "directo" ? q().presenceInfo(q().user(otro(c))).label : (c.tipo === "proyecto" ? ((q().project(c.proyecto) || {}).name || "Proyecto") + " · " : "") + L.plural(miembros.length, "persona", "personas")}</small></div>
        <span class="spacer"></span>
        ${c.tipo === "proyecto" && c.canal && (c.creadoPor === me || q().isDirector()) && html`<button type="button" class="btn sm ghost" title="Borrar este canal y sus mensajes" onClick=${async () => { if (!confirm("¿Borrar el canal #" + c.canal + " con todos sus mensajes? No se puede deshacer.")) return; const pid = c.proyecto; if (!(await act().chatBorrarCanal(c.id))) return; const g = st().chats.find((x) => x.tipo === "proyecto" && x.proyecto === pid && !x.canal); L.go("#chat" + (g ? "/" + g.id : "")); }}>Borrar canal</button>`}
        ${c.tipo === "proyecto" && html`<a class="btn sm ghost" href=${"#proyecto/" + c.proyecto}>Ir al proyecto</a>`}
        ${c.tipo === "grupo" && html`<button type="button" class="btn sm ghost" onClick=${() => setAjustes(!ajustes)}>${ajustes ? "Cerrar" : "Integrantes"}</button>`}
        <button type="button" class="btn sm ghost" aria-pressed=${!!panel} title=${panel ? "Ocultar los detalles" : "Ver los detalles de la conversación"} onClick=${onPanel}>${panel ? "Ocultar detalles" : "Detalles"}</button>
      </header>
      ${ajustes && html`<${AjustesGrupo} c=${c} onClose=${() => setAjustes(false)} />`}
      ${pin && html`<div class="chat-pin">
        <span aria-hidden="true">📌</span>
        <button type="button" class="chat-pin-t" onClick=${() => irA(pin.id)}><b>Fijado${fijados.length > 1 ? " " + ((pinIx % fijados.length) + 1) + " de " + fijados.length : ""}</b> · ${L.conEmoji(resumen(pin))}</button>
        ${fijados.length > 1 && html`<button type="button" class="link" onClick=${() => setPinIx(pinIx + 1)} aria-label="Ver el siguiente fijado">Siguiente</button>`}
        <button type="button" class="link" onClick=${() => act().chatFijar(pin.id, false)}>Quitar</button>
      </div>`}
      <div class="chat-msgs" ref=${lista}>
        ${!msgs.length && html`<p class="muted chat-vacio">${c.tipo === "directo" ? "Escríbele el primer mensaje." : "Aún no hay mensajes en este grupo."} Solo lo ven ${c.tipo === "directo" ? "ustedes dos" : "sus integrantes"}.</p>`}
        ${msgs.map((m, i) => {
          const dia = fechaDe(m.created);
          const sep = dia !== diaPrev ? (diaPrev = dia, html`<div class="chat-dia" key=${"d" + dia}><span>${dia === L.todayIso() ? "Hoy" : L.cap(L.fmtDay(dia))}</span></div>`) : null;
          const junto = (a, b) => a && b && a.autor === b.autor && fechaDe(a.created) === fechaDe(b.created) && Math.abs(Date.parse(String(b.created).replace(" ", "T")) - Date.parse(String(a.created).replace(" ", "T"))) < 5 * 60e3;
          const primero = !junto(msgs[i - 1], m) || !!sep;
          const sig = msgs[i + 1];
          const ultimo = !junto(m, sig) || (sig && fechaDe(sig.created) !== dia);
          return html`${sep}<${Mensaje} key=${m.id} m=${m} mio=${m.autor === me} grupo=${grupo} primero=${primero} ultimo=${ultimo} ticks=${m.autor === me ? ticksDe(m) : 0}
            onIr=${irA} onResponder=${(x) => { setRespondiendo(x); setEditando(null); enfocar(); }}
            onEditar=${(x) => { setEditando(x); setRespondiendo(null); setTexto(x.texto); enfocar(); }} />`;
        })}
      </div>
      ${escriben.length > 0 && html`<div class="chat-escribe">${escriben.join(", ")} ${escriben.length > 1 ? "están" : "está"} escribiendo…</div>`}
      ${enlazar && html`<${Enlazar} onElegir=${(e) => { setEnlace(e); setEnlazar(false); }} onCerrar=${() => setEnlazar(false)} />`}
      ${respondiendo && html`<div class="chat-respondiendo"><div class="msg-cita" style=${{ "--tono": tonoDe(respondiendo.autor) }}><b>Respondiendo a ${respondiendo.autor === me ? "ti" : L.first(q().name(respondiendo.autor))}</b><span>${L.conEmoji(resumen(respondiendo))}</span></div><button type="button" class="btn ghost sm" aria-label="No responder" onClick=${() => setRespondiendo(null)}>✕</button></div>`}
      ${(archivo || enlace || editando) && html`<div class="chat-adjuntos">
        ${editando && html`<span class="tag">Editando un mensaje <button type="button" class="link" onClick=${() => { setEditando(null); setTexto(""); }}>Cancelar</button></span>`}
        ${archivo && html`<span class="tag">📎 ${archivo.name} <button type="button" class="link" onClick=${() => setArchivo(null)}>Quitar</button></span>`}
        ${enlace && html`<span class="tag"><${Enlace} e=${enlace} /> <button type="button" class="link" onClick=${() => setEnlace(null)}>Quitar</button></span>`}
      </div>`}
      ${cmd && html`<${ComandoForm} key=${cmd.id} c=${c} cmd=${cmd} onCerrar=${() => { setCmd(null); enfocar(); }} />`}
      ${sugeridos.length > 0 && html`<div class="chat-cmds glass" role="listbox" aria-label="Comandos">${sugeridos.map((x, i) => html`<button type="button" key=${x.id} role="option" aria-selected=${i === cmdIx % sugeridos.length} class=${L.cx(i === cmdIx % sugeridos.length && "on")} onMouseDown=${(e) => e.preventDefault()} onClick=${() => abrirCmd({ id: x.id, txt: "" })}><b>/${x.id}</b><span>${x.d}</span><small>${x.ej}</small></button>`)}</div>`}
      ${emojis && html`<div class="chat-emojis glass" role="menu">${EMOJIS.map((e) => html`<button type="button" key=${e} role="menuitem" onClick=${() => { setTexto(texto + e); setEmojis(false); enfocar(); }}><${L.Emo} e=${e} /></button>`)}</div>`}
      ${grab.grabando ? html`<div class="chat-input grabando">
          <button type="button" class="btn ghost sm" onClick=${grab.cancelar}>Cancelar</button>
          <span class="rec-punto" aria-hidden="true"></span><span class="rec-t">Grabando nota de voz · ${mmss(grab.seg)}</span>
          <span class="spacer"></span>
          <button type="button" class="chat-redondo" aria-label="Enviar nota de voz" title="Enviar nota de voz" onClick=${grab.enviar}><${Icon} name="send" size=${18} /></button>
        </div>`
      : html`<form class="chat-input" onSubmit=${(e) => { e.preventDefault(); enviar(); }}>
        ${!editando && html`<button type="button" class="btn icon ghost" title="Emojis" aria-label="Emojis" aria-expanded=${emojis} onClick=${() => setEmojis(!emojis)}><${Icon} name="smile" size=${18} /></button>
        <button type="button" class="btn icon ghost" title="Adjuntar archivo o imagen" aria-label="Adjuntar archivo" onClick=${() => fileIn.current && fileIn.current.click()}><${Icon} name="clip" size=${18} /></button>
        <input type="file" ref=${fileIn} hidden onChange=${(e) => { const f = e.target.files && e.target.files[0]; if (f && f.size > 25 * 1024 * 1024) { L.toast("El archivo pasa de 25 MB: compártelo por Dropbox."); return; } setArchivo(f || null); e.target.value = ""; }} />`}
        <textarea ref=${input} rows="1" placeholder=${editando ? "Edita tu mensaje…" : "Escribe un mensaje… ( / para tarea, aprobación, decisión o reunión)"} value=${texto}
          onInput=${(e) => alEscribir(e.target.value)} onKeyDown=${(e) => { if (sugeridos.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setCmdIx((cmdIx + (e.key === "ArrowDown" ? 1 : sugeridos.length - 1)) % sugeridos.length); return; } if (sugeridos.length && e.key === "Tab") { e.preventDefault(); setTexto("/" + sugeridos[cmdIx % sugeridos.length].id + " "); return; } if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } if (e.key === "Escape") { if (editando) { setEditando(null); setTexto(""); } else if (respondiendo) setRespondiendo(null); } }}
          onPaste=${(e) => { const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0]; if (f) { e.preventDefault(); setArchivo(f); } }}></textarea>
        ${!editando && html`<button type="button" class="btn icon ghost" title="Enlazar una tarea, un proyecto o una reunión" aria-label="Enlazar" onClick=${() => setEnlazar(!enlazar)}><${Icon} name="link" size=${18} /></button>`}
        ${vacio ? html`<button type="button" class="chat-redondo" title="Grabar nota de voz" aria-label="Grabar nota de voz" disabled=${enviando} onClick=${grab.empezar}><${Icon} name="mic" size=${19} /></button>`
          : html`<button type="submit" class="chat-redondo" title=${editando ? "Guardar" : "Enviar"} aria-label=${editando ? "Guardar" : "Enviar"} disabled=${enviando}>${editando ? html`<${Icon} name="check" size=${18} />` : html`<${Icon} name="send" size=${18} />`}</button>`}
      </form>`}
    </section>`;
  }

  // Integrantes de un grupo: agregar, quitar (quien lo creó), cambiar el nombre o salirse.
  function AjustesGrupo({ c, onClose }) {
    const s = L.useStore();
    const [nombre, setNombre] = useState(c.nombre || "");
    const yoCree = c.creadoPor === s.me.id;
    const fuera = q().staff().filter((u) => !(c.miembros || []).includes(u.id) && u.role !== "pantalla");
    const guardar = (data) => act().save("chats", c.id, data);
    return html`<div class="chat-ajustes">
      ${c.tipo === "grupo" && html`<div class="inline"><input value=${nombre} onInput=${(e) => setNombre(e.target.value)} aria-label="Nombre del grupo" /><button type="button" class="btn sm" disabled=${!nombre.trim() || nombre === c.nombre} onClick=${() => guardar({ nombre: nombre.trim() })}>Cambiar nombre</button></div>`}
      <div class="chat-miembros">${(c.miembros || []).map((u) => html`<span class="tag" key=${u}><${L.Avatar} id=${u} /> ${q().name(u)}${c.tipo === "grupo" && yoCree && u !== s.me.id ? html` <button type="button" class="link" aria-label=${"Quitar a " + q().name(u)} onClick=${() => guardar({ miembros: c.miembros.filter((x) => x !== u) })}>✕</button>` : ""}</span>`)}</div>
      ${c.tipo === "grupo" && fuera.length > 0 && html`<select aria-label="Agregar persona" value="" onChange=${(e) => { if (e.target.value) guardar({ miembros: [...c.miembros, e.target.value] }); }}><option value="">＋ Agregar a alguien…</option>${fuera.map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select>`}
      ${c.tipo === "proyecto" && html`<p class="hint">Los integrantes son los del proyecto y el Director creativo; quien entra al proyecto entra al grupo.</p>`}
      ${c.tipo === "grupo" && html`<button type="button" class="btn sm ghost danger" onClick=${async () => { if (await guardar({ miembros: c.miembros.filter((x) => x !== s.me.id) })) { L.toast("Saliste del grupo"); L.go("#chat"); } }}>Salir del grupo</button>`}
    </div>`;
  }

  /* ---------- panel de la derecha: el contexto de la conversación ---------- */
  const DOT = { pendiente: "#8d969e", en_curso: "#0090ff", revision: "#f5b800", terminado: "#30a46c" };
  function Contexto({ c, onCerrar }) {
    const s = L.useStore();
    const me = s.me.id;
    const msgs = s.mensajes.filter((m) => m.chat === c.id && !m.borrado);
    const fijados = msgs.filter((m) => m.fijado).sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
    const archivos = msgs.filter((m) => m.adjunto && !m.voz).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    const imgs = archivos.filter((m) => /\.(png|jpe?g|gif|webp)$/i.test(m.adjunto)).slice(0, 9);
    const otros = archivos.filter((m) => !/\.(png|jpe?g|gif|webp)$/i.test(m.adjunto)).slice(0, 5);
    const ir = (id) => { const el = document.getElementById("msg-" + id); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.remove("resalta"); void el.offsetWidth; el.classList.add("resalta"); } };
    const miembros = (c.miembros || []).filter((u) => q().user(u));
    let cabeza = null;
    if (c.tipo === "proyecto") {
      const p = q().project(c.proyecto);
      const ts = q().projectTasks(c.proyecto);
      const avance = ts.length ? Math.round(ts.reduce((a, t) => a + (t.status === "terminado" ? 100 : Number(t.progress) || 0), 0) / ts.length) : 0;
      const ent = s.eventos.filter((e) => e.project === c.proyecto && e.kind === "entrega" && e.date >= L.todayIso()).sort((a, b) => a.date.localeCompare(b.date))[0];
      const abiertas = ts.filter((t) => t.status !== "terminado").sort((a, b) => String(a.due || "9999").localeCompare(String(b.due || "9999"))).slice(0, 6);
      // Tareas que se mencionaron en esta conversación (enlazadas en un mensaje), primero.
      const enlazadas = [...new Set(msgs.filter((m) => m.enlace && m.enlace.tipo === "tarea").map((m) => m.enlace.id))].map((id) => q().task(id)).filter((t) => t && t.status !== "terminado");
      const lista = [...enlazadas, ...abiertas.filter((t) => !enlazadas.includes(t))].slice(0, 7);
      cabeza = p && html`<div class="ctx-bloque">
          <h4>Proyecto</h4>
          <a class="ctx-proy" href=${"#proyecto/" + p.id}><b>${p.code ? p.code + " · " : ""}${p.name}</b></a>
          <${L.Progress} value=${avance} />
          <small class="muted">${avance} % · ${(L.PHASE[p.phase] || {}).label || "Sin fase"}${ent ? " · entrega " + L.fmtShort(ent.date) : ""}</small>
        </div>
        <div class="ctx-bloque">
          <h4>${enlazadas.length ? "Tareas de esta conversación y del proyecto" : "Tareas abiertas del proyecto"}</h4>
          ${lista.length ? lista.map((t) => html`<button type="button" key=${t.id} class="ctx-fila" onClick=${() => L.openTask(t.id)}>
              <i class="ctx-dot" style=${{ background: DOT[t.status] || DOT.pendiente }} title=${(L.STATUS[t.status] || {}).label || ""}></i>
              <span class="ctx-t">${t.title}${t.due ? html`<small class=${t.due < L.todayIso() ? "tarde" : ""}>${L.fmtShort(t.due)}</small>` : ""}</span>
              ${(t.assignees || [])[0] && html`<${L.Avatar} id=${t.assignees[0]} />`}
            </button>`) : html`<p class="muted ctx-vacio">No hay tareas abiertas.</p>`}
        </div>`;
    } else if (c.tipo === "directo") {
      const u = q().user(otro(c));
      cabeza = u && html`<div class="ctx-bloque ctx-persona">
        <${L.Avatar} id=${u.id} dot />
        <div><b>${u.name}</b><small class="muted">${u.cargo || (u.areas || []).map((a) => (L.AREA[a] || {}).label || a).join(", ")}</small><small>${q().presenceInfo(u).label}</small></div>
      </div>`;
    }
    return html`<aside class="chat-ctx" aria-label="Detalles de la conversación">
      <div class="ctx-top"><b>Detalles</b><button type="button" class="btn ghost sm" aria-label="Ocultar el panel" onClick=${onCerrar}>✕</button></div>
      ${cabeza}
      <div class="ctx-bloque">
        <h4>Fijados</h4>
        ${fijados.length ? fijados.slice(0, 5).map((m) => html`<button type="button" key=${m.id} class="ctx-fila" onClick=${() => ir(m.id)}>📌 <span class="ctx-t">${L.conEmoji(resumen(m))}</span></button>`)
          : html`<p class="muted ctx-vacio">Fija un mensaje con 📌 para tenerlo a la mano.</p>`}
      </div>
      <div class="ctx-bloque">
        <h4>Archivos recientes</h4>
        ${imgs.length > 0 && html`<div class="ctx-imgs">${imgs.map((m) => html`<button type="button" key=${m.id} class="msg-img-b" title="Abrir imagen" onClick=${() => L.verImagenChat(m)}><img src=${act().chatFile(m, "480x0")} alt="" /></button>`)}</div>`}
        ${otros.map((m) => html`<a key=${m.id} class="ctx-fila" href=${act().chatFile(m)} download=${m.adjunto} target="_blank" rel="noopener">📎 <span class="ctx-t">${m.adjunto.replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1")}</span></a>`)}
        ${!archivos.length && html`<p class="muted ctx-vacio">Las fotos y archivos que se manden aquí aparecen en este lugar.</p>`}
      </div>
      ${c.tipo !== "directo" && html`<div class="ctx-bloque">
        <h4>Integrantes · ${miembros.length}</h4>
        <div class="ctx-gente">${miembros.map((u) => html`<button type="button" key=${u} class="ctx-av" title=${q().name(u) + (u === me ? " (tú)" : " · escribirle")} onClick=${() => u !== me && L.escribirA(u)}><${L.Avatar} id=${u} dot /></button>`)}</div>
      </div>`}
    </aside>`;
  }

  /* ---------- vista ---------- */
  const SUGERIDOS = [{ id: "obra", n: "obra", d: "Visitas, fotos y pendientes de obra" }, { id: "cliente-decisiones", n: "cliente-decisiones", d: "Lo que decide el cliente" }, { id: "render", n: "render", d: "Imágenes y versiones" }];
  const leerLS = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const ponerLS = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* nada */ } };
  function ChatView({ id }) {
    const s = L.useStore();
    const me = s.me.id;
    const [nuevo, setNuevo] = useState(false);
    const [buscar, setBuscar] = useState("");
    const [filtro, setFiltro] = useState(() => leerLS("lap-chat-filtro", "todos"));
    const [panel, setPanel] = useState(() => leerLS("lap-chat-panel", window.innerWidth >= 1350 ? "1" : "0") === "1");
    const [railSel, setRailSel] = useState("");
    const [otroCanal, setOtroCanal] = useState("");
    const [abrirProy, setAbrirProy] = useState(false);
    const ponFiltro = (f) => { setFiltro(f); ponerLS("lap-chat-filtro", f); };
    const ponPanel = (v) => { setPanel(v); ponerLS("lap-chat-panel", v ? "1" : "0"); };
    const lista = misChats();
    const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const c = id ? lista.find((x) => x.id === id) : null;
    // Columna de proyectos: los que tienen chat, por actividad reciente.
    const proyIds = [...new Set(lista.filter((x) => x.tipo === "proyecto" && q().project(x.proyecto)).map((x) => x.proyecto))];
    const sel = railSel || (c && c.tipo === "proyecto" ? c.proyecto : "todos");
    useEffect(() => { if (c && c.tipo === "proyecto" && railSel && railSel !== "todos" && railSel !== c.proyecto) setRailSel(""); }, [id]);
    const canales = (pid) => lista.filter((x) => x.tipo === "proyecto" && x.proyecto === pid).sort((a, b) => (a.canal ? 1 : 0) - (b.canal ? 1 : 0) || String(a.canal).localeCompare(String(b.canal)));
    const pendientes = (pid) => canales(pid).filter(noLeido).length;
    const sinChat = q().myProjects(me).filter((p) => !proyIds.includes(p.id));
    const elegirProyecto = async (pid) => {
      setRailSel(pid); setAbrirProy(false);
      const cs = canales(pid);
      if (!cs.length) { const nc = await act().chatProyecto(pid); if (nc) L.go("#chat/" + nc.id); return; }
      if (!c || c.proyecto !== pid) L.go("#chat/" + (cs.find(noLeido) || cs[0]).id);
    };
    const crearCanal = async (pid, nombre) => {
      if (!String(nombre || "").trim()) return;
      const nc = await act().chatProyecto(pid, nombre);
      if (nc) { setOtroCanal(""); L.go("#chat/" + nc.id); }
    };
    const FILTROS = [{ id: "todos", n: "Todos", f: () => true }, { id: "noleidos", n: "No leídos", f: noLeido }, { id: "proyectos", n: "Proyectos", f: (x) => x.tipo === "proyecto" },
      { id: "grupos", n: "Grupos", f: (x) => x.tipo === "grupo" }, { id: "directos", n: "Directos", f: (x) => x.tipo === "directo" }];
    const fil = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const nNoLeidos = lista.filter(noLeido).length;
    const filtrada = lista.filter((x) => fil.f(x) && (!buscar || norm(nombreChat(x)).includes(norm(buscar))));
    const item = (x, corto) => html`<a key=${x.id} href=${"#chat/" + x.id} class=${L.cx("chat-item", c && c.id === x.id && "on", noLeido(x) && "nuevo")}>
      ${x.tipo === "directo" ? html`<${L.Avatar} id=${otro(x)} dot />` : html`<span class="chat-ico">${x.tipo === "proyecto" ? (corto ? "#" : html`<${Icon} name="folder" />`) : html`<${Icon} name="users" />`}</span>`}
      <span class="chat-item-t"><b>${corto && x.tipo === "proyecto" ? x.canal || "general" : nombreChat(x)}</b><small>${x.ultimo ? L.conEmoji((x.ultimoAutor === me ? "Tú: " : "") + x.ultimo) : x.tipo === "directo" ? "Sin mensajes" : L.plural((x.miembros || []).length, "persona", "personas")}</small></span>
      <span class="chat-item-h">${horaDe(x.ultimoAt || x.created)}${noLeido(x) ? html`<i class="chat-punto"></i>` : ""}</span>
    </a>`;
    const proySel = sel !== "todos" ? q().project(sel) : null;
    let columna;
    if (abrirProy) {
      columna = html`
        <div class="chat-proy-t"><b>Abrir el chat de un proyecto</b><small class="muted">Tus proyectos activos que aún no tienen chat.</small></div>
        ${sinChat.map((p) => html`<button type="button" key=${p.id} class="chat-item sugerido" onClick=${() => elegirProyecto(p.id)}><span class="chat-ico"><${Icon} name="folder" /></span><span class="chat-item-t"><b>${p.code ? p.code + " · " : ""}${p.name}</b><small>Abrir #general</small></span></button>`)}
        <button type="button" class="btn ghost sm" onClick=${() => setAbrirProy(false)}>Cancelar</button>`;
    } else if (proySel) {
      const cs = canales(sel);
      const faltan = SUGERIDOS.filter((g) => !cs.some((x) => x.canal === g.id));
      const directos = lista.filter((x) => x.tipo === "directo").slice(0, 6);
      columna = html`
        <div class="chat-proy-t"><b>${proySel.code ? proySel.code + " · " : ""}${proySel.name}</b><a class="link" href=${"#proyecto/" + proySel.id}>Ver proyecto</a></div>
        <div class="chat-sec">Canales del proyecto</div>
        ${cs.map((x) => item(x, true))}
        ${!cs.length && html`<button type="button" class="chat-item sugerido" onClick=${() => crearCanal(sel, "general")}><span class="chat-ico">＋</span><span class="chat-item-t"><b>general</b><small>Abrir el chat del equipo del proyecto</small></span></button>`}
        ${faltan.map((g) => html`<button type="button" key=${g.id} class="chat-item sugerido" onClick=${() => crearCanal(sel, g.id)}><span class="chat-ico">＋</span><span class="chat-item-t"><b>${g.n}</b><small>${g.d}</small></span></button>`)}
        <form class="chat-otro-canal" onSubmit=${(e) => { e.preventDefault(); crearCanal(sel, otroCanal); }}><input placeholder="＋ Otro canal (ej. estructura)" value=${otroCanal} maxLength="30" onInput=${(e) => setOtroCanal(e.target.value)} aria-label="Nombre del canal nuevo" />${otroCanal.trim() && html`<button type="submit" class="btn sm">Crear</button>`}</form>
        ${directos.length > 0 && html`<div class="chat-sec">Directos</div>${directos.map((x) => item(x))}`}`;
    } else {
      columna = html`
          <div class="inline"><input class="chat-buscar" placeholder="Buscar chat…" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar chat" />
            <button type="button" class="btn primary sm" onClick=${() => setNuevo(!nuevo)}>＋ Nuevo</button></div>
          <div class="chat-filtros" role="tablist" aria-label="Filtrar conversaciones">${FILTROS.map((f) => html`<button type="button" key=${f.id} role="tab" aria-selected=${fil.id === f.id} onClick=${() => ponFiltro(f.id)}>${f.n}${f.id === "noleidos" && nNoLeidos ? " " + nNoLeidos : ""}</button>`)}</div>
          ${nuevo && html`<${NuevoChat} onCreado=${(x) => { setNuevo(false); L.go("#chat/" + x.id); }} onCancel=${() => setNuevo(false)} />`}
          ${filtrada.map((x) => item(x))}
          ${lista.length > 0 && !filtrada.length && html`<p class="muted chat-nada">${buscar ? "Ningún chat con ese nombre." : fil.id === "noleidos" ? "Estás al día: no hay mensajes sin leer." : "No hay conversaciones de este tipo."}</p>`}
          ${!lista.length && !nuevo && html`<p class="muted">Aún no tienes conversaciones. Toca "＋ Nuevo" para escribirle a alguien o crear un grupo.</p>`}`;
    }
    const conPanel = !!(c && panel);
    // El chat ocupa justo lo que queda de la ventana: la página no se desplaza, solo la conversación.
    const caja = useRef(null);
    useEffect(() => {
      const el = caja.current; if (!el) return;
      let sc = el.parentElement;
      while (sc && sc !== document.body && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
      const medir = () => {
        if (!el.isConnected) return;
        const base = sc && sc !== document.body ? sc : document.documentElement;
        const top = el.getBoundingClientRect().top - (base === document.documentElement ? 0 : base.getBoundingClientRect().top) + base.scrollTop;
        const pb = parseFloat(getComputedStyle(base).paddingBottom) || 0;
        const h = Math.max(420, Math.floor(base.clientHeight - top - pb - 1));
        el.style.height = h + "px";
      };
      if (sc && sc !== document.body) sc.classList.add("con-chat");
      medir();
      const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
      if (ro) { ro.observe(document.body); if (el.parentElement) ro.observe(el.parentElement); }
      window.addEventListener("resize", medir);
      return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", medir); if (sc && sc !== document.body) sc.classList.remove("con-chat"); };
    }, []);
    return html`
      <${L.PageHead} title="Chat" sub="Conversaciones con el equipo. Cada chat solo lo ven quienes están en él." />
      <div ref=${caja} class=${L.cx("chat glass", conPanel && "con-panel")}>
        <nav class="chat-rail" aria-label="Proyectos">
          <button type="button" class=${L.cx("rail-b", sel === "todos" && "on")} title="Todos los chats" aria-label="Todos los chats" onClick=${() => { setRailSel("todos"); setAbrirProy(false); }}><${Icon} name="chat" />${nNoLeidos > 0 && html`<em>${nNoLeidos}</em>`}</button>
          <span class="rail-sep"></span>
          ${proyIds.map((pid) => { const p = q().project(pid); const n = pendientes(pid); return html`<button type="button" key=${pid} class=${L.cx("rail-b", sel === pid && "on")} title=${(p.code ? p.code + " · " : "") + p.name} aria-label=${"Chats de " + p.name} onClick=${() => elegirProyecto(pid)}>${(p.code || p.name).slice(0, 5)}${n > 0 && html`<em>${n}</em>`}</button>`; })}
          ${sinChat.length > 0 && html`<button type="button" class=${L.cx("rail-b rail-nuevo", abrirProy && "on")} title="Abrir el chat de otro de tus proyectos" aria-label="Abrir el chat de otro proyecto" aria-pressed=${abrirProy} onClick=${() => setAbrirProy(!abrirProy)}><${Icon} name="plus" size=${16} /></button>`}
        </nav>
        <aside class="chat-lista">${columna}</aside>
        ${c ? html`<${Conversacion} c=${c} panel=${conPanel} onPanel=${() => ponPanel(!panel)} />` : html`<section class="chat-conv vacio"><${L.Empty} title="Elige una conversación" text="O empieza una nueva con ＋ Nuevo. También puedes escribirle a alguien desde la oficina o desde Equipo." /></section>`}
        ${conPanel && html`<${Contexto} c=${c} onCerrar=${() => ponPanel(false)} />`}
      </div>`;
  }

  // Respuesta escrita en el globito del muñeco.
  L.chatResponder = async (a) => {
    const texto = String(a.texto || "").trim();
    if (!texto || !a.chat || !st().chats.some((c) => c.id === a.chat)) return;
    const r = await act().chatEnviar(a.chat, { texto });
    if (r) act().chatMarca(a.chat, "at");
  };
  // Abrir (o crear) la conversación con una persona, o el grupo de un proyecto.
  L.escribirA = async (uid) => { const c = await act().chatDirecto(uid); if (c) { L.closeSheet && L.closeSheet(); L.go("#chat/" + c.id); } };
  L.chatDelProyecto = async (pid, canal) => { const c = await act().chatProyecto(pid, canal || ""); if (c) L.go("#chat/" + c.id); };
  Object.assign(L, { ChatView, nombreChat, misChats });
})();
