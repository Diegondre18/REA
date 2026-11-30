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
    if (c.tipo === "proyecto") { const p = q().project(c.proyecto); return p ? (p.code ? p.code + " · " : "") + p.name : c.nombre || "Proyecto"; }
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
    const body = m.texto ? m.texto.slice(0, 140) : m.adjunto ? "📎 Archivo" : "🔗 Enlace";
    const route = "#chat/" + c.id;
    if (!s.muted && !s.screenBusy) L.sound("normal");
    if (L.desk && L.desk.notify) L.desk.notify(title, body, route, false);
    // En el muñeco: de quién es, el mensaje completo y un campo para responder sin abrir la app.
    if (L.desk && L.desk.bubbleNotify) L.desk.bubbleNotify({ id: "chat-" + c.id, title, body, route, kind: "chat", chat: c.id,
      para: c.tipo === "directo" ? (autor ? autor.name : "") : nombreChat(c), grupo: c.tipo !== "directo",
      msgs: [{ autor: autor ? autor.name : "", texto: (m.texto || (m.adjunto ? "📎 Envió un archivo" : "🔗 Envió un enlace")).slice(0, 600) }] });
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
  function Mensaje({ m, mio, mostrarAutor, onEditar }) {
    const [pregunta, setPregunta] = useState(false);
    const autor = q().user(m.autor);
    const esImg = m.adjunto && /\.(png|jpe?g|gif|webp)$/i.test(m.adjunto);
    return html`<div class=${L.cx("msg", mio && "mio", m.borrado && "borrado")}>
      ${!mio && mostrarAutor && html`<div class="msg-autor"><${L.Avatar} id=${m.autor} /> ${autor ? L.first(autor.name) : ""}</div>`}
      <div class="msg-burbuja">
        ${m.borrado ? html`<i>Mensaje eliminado</i>` : html`
          ${m.adjunto && (esImg ? html`<a href=${act().chatFile(m)} target="_blank" rel="noopener"><img class="msg-img" src=${act().chatFile(m, "480x0")} alt=${m.adjunto} /></a>`
            : html`<a class="msg-archivo" href=${act().chatFile(m)} download=${m.adjunto} target="_blank" rel="noopener"><${Icon} name="out" size=${13} /> ${m.adjunto.replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1")}</a>`)}
          ${m.texto && html`<div class="msg-texto">${m.texto}</div>`}
          <${Enlace} e=${m.enlace} />`}
        <span class="msg-meta">${horaDe(m.created)}${m.editado ? " · editado" : ""}</span>
      </div>
      ${mio && !m.borrado && html`<div class="msg-acciones">${pregunta
        ? html`<span>¿Borrar?</span><button type="button" class="link danger" onClick=${() => { setPregunta(false); act().chatBorrar(m.id); }}>Sí, borrar</button><button type="button" class="link" onClick=${() => setPregunta(false)}>No</button>`
        : html`${m.texto && html`<button type="button" class="link" onClick=${() => onEditar(m)}>Editar</button>`}<button type="button" class="link" onClick=${() => setPregunta(true)}>Borrar</button>`}</div>`}
    </div>`;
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
  function Conversacion({ c }) {
    const s = L.useStore();
    const me = s.me.id;
    const [texto, setTexto] = useState("");
    const [editando, setEditando] = useState(null);
    const [archivo, setArchivo] = useState(null);
    const [enlace, setEnlace] = useState(null);
    const [enlazar, setEnlazar] = useState(false);
    const [ajustes, setAjustes] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const lista = useRef(null), input = useRef(null), fileIn = useRef(null);
    const msgs = s.mensajes.filter((m) => m.chat === c.id).sort((a, b) => String(a.created).localeCompare(String(b.created)));
    useEffect(() => { act().chatCargar(c.id); act().chatToken(); setTexto(""); setEditando(null); setArchivo(null); setEnlace(null); setAjustes(false); }, [c.id]);
    // Al llegar mensajes: bajar al final y marcar como leído.
    useEffect(() => {
      if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
      if (noLeido(c) && document.hasFocus()) act().chatMarca(c.id, "at");
    }, [msgs.length, c.id, c.ultimoAt]);
    useEffect(() => { const f = () => { if (noLeido(c)) act().chatMarca(c.id, "at"); }; window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, [c.id, c.ultimoAt]);
    useEffect(() => { const id = setInterval(() => L.set({}), 4000); return () => clearInterval(id); }, []); // "escribiendo…"
    let ultEscribe = 0;
    const alEscribir = (v) => { setTexto(v); if (Date.now() - ultEscribe > 3000) { ultEscribe = Date.now(); act().chatMarca(c.id, "escribe"); } };
    const enviar = async () => {
      if (enviando) return;
      const t = texto.trim();
      if (editando) { if (t && t !== editando.texto) await act().chatEditar(editando.id, t); setEditando(null); setTexto(""); return; }
      if (!t && !archivo && !enlace) return;
      setEnviando(true);
      const r = await act().chatEnviar(c.id, { texto: t, archivo, enlace });
      setEnviando(false);
      if (r) { setTexto(""); setArchivo(null); setEnlace(null); if (r.adjunto) act().chatToken(); act().chatMarca(c.id, "at"); }
      if (input.current) input.current.focus();
    };
    const escriben = s.chatLecturas.filter((l) => l.chat === c.id && l.user !== me && l.escribe && Math.abs(Date.now() - Date.parse(l.escribe)) < 7000).map((l) => L.first(q().name(l.user)));
    // "Visto": en 1 a 1, si la otra persona leyó después de mi último mensaje.
    const ultMio = [...msgs].reverse().find((m) => m.autor === me);
    const suya = c.tipo === "directo" ? s.chatLecturas.find((l) => l.chat === c.id && l.user === otro(c)) : null;
    const visto = !!(ultMio && suya && suya.at && suya.at >= String(ultMio.created).replace(" ", "T"));
    const miembros = (c.miembros || []).filter((u) => q().user(u));
    let diaPrev = "";
    return html`<section class="chat-conv">
      <header class="chat-head">
        ${c.tipo === "directo" ? html`<${L.Avatar} id=${otro(c)} dot />` : html`<span class="chat-ico">${c.tipo === "proyecto" ? html`<${Icon} name="folder" />` : html`<${Icon} name="users" />`}</span>`}
        <div class="chat-head-t"><b>${nombreChat(c)}</b><small>${c.tipo === "directo" ? q().presenceInfo(q().user(otro(c))).label : L.plural(miembros.length, "persona", "personas") + (c.tipo === "proyecto" ? " · grupo del proyecto" : "")}</small></div>
        <span class="spacer"></span>
        ${c.tipo === "proyecto" && html`<a class="btn sm ghost" href=${"#proyecto/" + c.proyecto}>Ir al proyecto</a>`}
        ${c.tipo !== "directo" && html`<button type="button" class="btn sm ghost" onClick=${() => setAjustes(!ajustes)}>${ajustes ? "Cerrar" : "Integrantes"}</button>`}
      </header>
      ${ajustes && html`<${AjustesGrupo} c=${c} onClose=${() => setAjustes(false)} />`}
      <div class="chat-msgs" ref=${lista}>
        ${!msgs.length && html`<p class="muted chat-vacio">${c.tipo === "directo" ? "Escríbele el primer mensaje." : "Aún no hay mensajes en este grupo."} Solo lo ven ${c.tipo === "directo" ? "ustedes dos" : "sus integrantes"}.</p>`}
        ${msgs.map((m, i) => {
          const dia = fechaDe(m.created);
          const sep = dia !== diaPrev ? (diaPrev = dia, html`<div class="chat-dia" key=${"d" + dia}><span>${dia === L.todayIso() ? "Hoy" : L.cap(L.fmtDay(dia))}</span></div>`) : null;
          const prev = msgs[i - 1];
          const mostrarAutor = c.tipo !== "directo" && (!prev || prev.autor !== m.autor || sep);
          return html`${sep}<${Mensaje} key=${m.id} m=${m} mio=${m.autor === me} mostrarAutor=${mostrarAutor} onEditar=${(x) => { setEditando(x); setTexto(x.texto); setTimeout(() => input.current && input.current.focus(), 0); }} />`;
        })}
        ${visto && html`<div class="chat-visto">Visto</div>`}
      </div>
      ${escriben.length > 0 && html`<div class="chat-escribe">${escriben.join(", ")} ${escriben.length > 1 ? "están" : "está"} escribiendo…</div>`}
      ${enlazar && html`<${Enlazar} onElegir=${(e) => { setEnlace(e); setEnlazar(false); }} onCerrar=${() => setEnlazar(false)} />`}
      ${(archivo || enlace || editando) && html`<div class="chat-adjuntos">
        ${editando && html`<span class="tag">Editando un mensaje <button type="button" class="link" onClick=${() => { setEditando(null); setTexto(""); }}>Cancelar</button></span>`}
        ${archivo && html`<span class="tag">📎 ${archivo.name} <button type="button" class="link" onClick=${() => setArchivo(null)}>Quitar</button></span>`}
        ${enlace && html`<span class="tag"><${Enlace} e=${enlace} /> <button type="button" class="link" onClick=${() => setEnlace(null)}>Quitar</button></span>`}
      </div>`}
      <form class="chat-input" onSubmit=${(e) => { e.preventDefault(); enviar(); }}>
        ${!editando && html`<button type="button" class="btn icon ghost" title="Adjuntar archivo o imagen" aria-label="Adjuntar archivo" onClick=${() => fileIn.current && fileIn.current.click()}>📎</button>
        <button type="button" class="btn icon ghost" title="Enlazar una tarea, un proyecto o una reunión" aria-label="Enlazar" onClick=${() => setEnlazar(!enlazar)}>🔗</button>
        <input type="file" ref=${fileIn} hidden onChange=${(e) => { const f = e.target.files && e.target.files[0]; if (f && f.size > 25 * 1024 * 1024) { L.toast("El archivo pasa de 25 MB: compártelo por Dropbox."); return; } setArchivo(f || null); e.target.value = ""; }} />`}
        <textarea ref=${input} rows="1" placeholder=${editando ? "Edita tu mensaje…" : "Escribe un mensaje… (Enter envía, Shift+Enter baja de línea)"} value=${texto}
          onInput=${(e) => alEscribir(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } if (e.key === "Escape" && editando) { setEditando(null); setTexto(""); } }}
          onPaste=${(e) => { const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0]; if (f) { e.preventDefault(); setArchivo(f); } }}></textarea>
        <button type="submit" class="btn primary" disabled=${enviando}>${editando ? "Guardar" : "Enviar"}</button>
      </form>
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

  /* ---------- vista ---------- */
  function ChatView({ id }) {
    const s = L.useStore();
    const [nuevo, setNuevo] = useState(false);
    const [buscar, setBuscar] = useState("");
    const lista = misChats();
    const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const filtrada = buscar ? lista.filter((c) => norm(nombreChat(c)).includes(norm(buscar))) : lista;
    const c = id ? lista.find((x) => x.id === id) : null;
    return html`
      <${L.PageHead} title="Chat" sub="Conversaciones con el equipo. Cada chat solo lo ven quienes están en él." />
      <div class="chat glass">
        <aside class="chat-lista">
          <div class="inline"><input class="chat-buscar" placeholder="Buscar chat…" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar chat" />
            <button type="button" class="btn primary sm" onClick=${() => setNuevo(!nuevo)}>＋ Nuevo</button></div>
          ${nuevo && html`<${NuevoChat} onCreado=${(x) => { setNuevo(false); L.go("#chat/" + x.id); }} onCancel=${() => setNuevo(false)} />`}
          ${filtrada.map((x) => html`<a key=${x.id} href=${"#chat/" + x.id} class=${L.cx("chat-item", c && c.id === x.id && "on", noLeido(x) && "nuevo")}>
            ${x.tipo === "directo" ? html`<${L.Avatar} id=${otro(x)} dot />` : html`<span class="chat-ico">${x.tipo === "proyecto" ? html`<${Icon} name="folder" />` : html`<${Icon} name="users" />`}</span>`}
            <span class="chat-item-t"><b>${nombreChat(x)}</b><small>${x.ultimo ? (x.ultimoAutor === s.me.id ? "Tú: " : "") + x.ultimo : x.tipo === "directo" ? "Sin mensajes" : L.plural((x.miembros || []).length, "persona", "personas")}</small></span>
            <span class="chat-item-h">${horaDe(x.ultimoAt || x.created)}${noLeido(x) ? html`<i class="chat-punto"></i>` : ""}</span>
          </a>`)}
          ${!lista.length && !nuevo && html`<p class="muted">Aún no tienes conversaciones. Toca "＋ Nuevo" para escribirle a alguien o crear un grupo.</p>`}
        </aside>
        ${c ? html`<${Conversacion} c=${c} />` : html`<section class="chat-conv vacio"><${L.Empty} title="Elige una conversación" text="O empieza una nueva con ＋ Nuevo. También puedes escribirle a alguien desde la oficina o desde Equipo." /></section>`}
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
  L.chatDelProyecto = async (pid) => { const c = await act().chatProyecto(pid); if (c) L.go("#chat/" + c.id); };
  Object.assign(L, { ChatView });
})();
