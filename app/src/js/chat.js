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
            ${m.voz && m.adjunto ? html`<${Voz} m=${m} mio=${mio} />` : m.adjunto && (esImg ? html`<a href=${act().chatFile(m)} target="_blank" rel="noopener"><img class="msg-img" src=${act().chatFile(m, "480x0")} alt=${m.adjunto} /></a>`
              : html`<a class="msg-archivo" href=${act().chatFile(m)} download=${m.adjunto} target="_blank" rel="noopener"><${Icon} name="out" size=${13} /> ${m.adjunto.replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1")}</a>`)}
            ${m.texto && html`<div class="msg-texto">${m.texto}</div>`}
            <${Enlace} e=${m.enlace} />`}
          <span class="msg-meta">${m.fijado ? "📌 " : ""}${horaDe(m.created)}${m.editado ? " · editado" : ""}${mio && !m.borrado ? html` <span class=${L.cx("tick", ticks === 2 && "leido")} title=${ticks === 2 ? "Leído" : "Enviado"}>${ticks === 2 ? "✓✓" : "✓"}</span>` : ""}</span>
        </div>
        ${rx.length > 0 && html`<div class="msg-rx">${rx.map(([e, us]) => html`<button type="button" key=${e} class=${L.cx("rx", us.includes(yo) && "mia")} title=${us.map((u) => (u === yo ? "Tú" : L.first(q().name(u)))).join(", ")} onClick=${() => act().chatReaccion(m.id, e)}>${e} ${us.length > 1 ? us.length : ""}</button>`)}</div>`}
      </div>
      ${!m.borrado && html`<div class=${L.cx("msg-acciones glass", menu && "abierta")} role="toolbar" aria-label="Acciones del mensaje">
        ${pregunta ? html`<span>¿Borrar?</span><button type="button" class="link danger" onClick=${() => { setPregunta(false); setMenu(""); act().chatBorrar(m.id); }}>Sí</button><button type="button" class="link" onClick=${() => setPregunta(false)}>No</button>`
          : menu === "rx" ? html`${(masRx ? EMOJIS.slice(0, 18) : RAPIDAS).map((e) => html`<button type="button" key=${e} class="ma-rx" title=${"Reaccionar " + e} onClick=${() => { setMenu(""); setMasRx(false); act().chatReaccion(m.id, e); }}>${e}</button>`)}
            ${!masRx && html`<button type="button" class="ma-rx" title="Más reacciones" aria-label="Más reacciones" onClick=${() => setMasRx(true)}>＋</button>`}<button type="button" class="ma-rx" aria-label="Cerrar" onClick=${() => { setMenu(""); setMasRx(false); }}>✕</button>`
          : menu === "mas" ? html`${m.texto && html`<button type="button" class="ma-b" onClick=${() => { setMenu(""); try { navigator.clipboard.writeText(m.texto); L.toast("Texto copiado"); } catch (e) { /* sin portapapeles */ } }}>Copiar</button>`}
            ${mio && m.texto && !m.voz && html`<button type="button" class="ma-b" onClick=${() => { setMenu(""); onEditar(m); }}>Editar</button>`}
            ${mio && html`<button type="button" class="ma-b danger" onClick=${() => setPregunta(true)}>Borrar</button>`}
            <button type="button" class="ma-rx" aria-label="Cerrar" onClick=${() => setMenu("")}>✕</button>`
          : html`<button type="button" class="ma-rx" title="Reaccionar" aria-label="Reaccionar" onClick=${() => setMenu("rx")}>😀</button>
            <button type="button" class="ma-rx" title="Responder citando" aria-label="Responder citando" onClick=${() => onResponder(m)}>↩</button>
            <button type="button" class=${L.cx("ma-rx", m.fijado && "on")} title=${m.fijado ? "Quitar de fijados" : "Fijar arriba de la conversación"} aria-label=${m.fijado ? "Quitar de fijados" : "Fijar"} onClick=${() => act().chatFijar(m.id, !m.fijado)}>📌</button>
            ${(m.texto || mio) && html`<button type="button" class="ma-rx" title="Más" aria-label="Más acciones" onClick=${() => setMenu("mas")}>⋯</button>`}`}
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
  function Conversacion({ c }) {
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
    const lista = useRef(null), input = useRef(null), fileIn = useRef(null);
    const msgs = s.mensajes.filter((m) => m.chat === c.id).sort((a, b) => String(a.created).localeCompare(String(b.created)));
    const enviarVoz = async (file, dur) => {
      setEnviando(true);
      const r = await act().chatEnviar(c.id, { archivo: file, voz: true, duracion: dur, respondeA: respondiendo ? respondiendo.id : "" });
      setEnviando(false);
      if (r) { setRespondiendo(null); act().chatToken(); act().chatMarca(c.id, "at"); }
    };
    const grab = useGrabadora(enviarVoz);
    useEffect(() => { act().chatCargar(c.id); act().chatToken(); setTexto(""); setEditando(null); setRespondiendo(null); setArchivo(null); setEnlace(null); setAjustes(false); setPinIx(0); grab.cancelar(); }, [c.id]);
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
      if (!t && !archivo && !enlace) return;
      setEnviando(true);
      const r = await act().chatEnviar(c.id, { texto: t, archivo, enlace, respondeA: respondiendo ? respondiendo.id : "" });
      setEnviando(false);
      if (r) { setTexto(""); setArchivo(null); setEnlace(null); setRespondiendo(null); if (r.adjunto) act().chatToken(); act().chatMarca(c.id, "at"); }
      if (input.current) input.current.focus();
    };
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
        <div class="chat-head-t"><b>${nombreChat(c)}</b><small>${c.tipo === "directo" ? q().presenceInfo(q().user(otro(c))).label : L.plural(miembros.length, "persona", "personas") + (c.tipo === "proyecto" ? " · grupo del proyecto" : "")}</small></div>
        <span class="spacer"></span>
        ${c.tipo === "proyecto" && html`<a class="btn sm ghost" href=${"#proyecto/" + c.proyecto}>Ir al proyecto</a>`}
        ${c.tipo !== "directo" && html`<button type="button" class="btn sm ghost" onClick=${() => setAjustes(!ajustes)}>${ajustes ? "Cerrar" : "Integrantes"}</button>`}
      </header>
      ${ajustes && html`<${AjustesGrupo} c=${c} onClose=${() => setAjustes(false)} />`}
      ${pin && html`<div class="chat-pin">
        <span aria-hidden="true">📌</span>
        <button type="button" class="chat-pin-t" onClick=${() => irA(pin.id)}><b>Fijado${fijados.length > 1 ? " " + ((pinIx % fijados.length) + 1) + " de " + fijados.length : ""}</b> · ${resumen(pin)}</button>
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
      ${respondiendo && html`<div class="chat-respondiendo"><div class="msg-cita" style=${{ "--tono": tonoDe(respondiendo.autor) }}><b>Respondiendo a ${respondiendo.autor === me ? "ti" : L.first(q().name(respondiendo.autor))}</b><span>${resumen(respondiendo)}</span></div><button type="button" class="btn ghost sm" aria-label="No responder" onClick=${() => setRespondiendo(null)}>✕</button></div>`}
      ${(archivo || enlace || editando) && html`<div class="chat-adjuntos">
        ${editando && html`<span class="tag">Editando un mensaje <button type="button" class="link" onClick=${() => { setEditando(null); setTexto(""); }}>Cancelar</button></span>`}
        ${archivo && html`<span class="tag">📎 ${archivo.name} <button type="button" class="link" onClick=${() => setArchivo(null)}>Quitar</button></span>`}
        ${enlace && html`<span class="tag"><${Enlace} e=${enlace} /> <button type="button" class="link" onClick=${() => setEnlace(null)}>Quitar</button></span>`}
      </div>`}
      ${emojis && html`<div class="chat-emojis glass" role="menu">${EMOJIS.map((e) => html`<button type="button" key=${e} role="menuitem" onClick=${() => { setTexto(texto + e); setEmojis(false); enfocar(); }}>${e}</button>`)}</div>`}
      ${grab.grabando ? html`<div class="chat-input grabando">
          <button type="button" class="btn ghost sm" onClick=${grab.cancelar}>Cancelar</button>
          <span class="rec-punto" aria-hidden="true"></span><span class="rec-t">Grabando nota de voz · ${mmss(grab.seg)}</span>
          <span class="spacer"></span>
          <button type="button" class="chat-redondo" aria-label="Enviar nota de voz" title="Enviar nota de voz" onClick=${grab.enviar}>➤</button>
        </div>`
      : html`<form class="chat-input" onSubmit=${(e) => { e.preventDefault(); enviar(); }}>
        ${!editando && html`<button type="button" class="btn icon ghost" title="Emojis" aria-label="Emojis" aria-expanded=${emojis} onClick=${() => setEmojis(!emojis)}>😀</button>
        <button type="button" class="btn icon ghost" title="Adjuntar archivo o imagen" aria-label="Adjuntar archivo" onClick=${() => fileIn.current && fileIn.current.click()}>📎</button>
        <input type="file" ref=${fileIn} hidden onChange=${(e) => { const f = e.target.files && e.target.files[0]; if (f && f.size > 25 * 1024 * 1024) { L.toast("El archivo pasa de 25 MB: compártelo por Dropbox."); return; } setArchivo(f || null); e.target.value = ""; }} />`}
        <textarea ref=${input} rows="1" placeholder=${editando ? "Edita tu mensaje…" : "Escribe un mensaje… (Enter envía, Shift+Enter baja de línea)"} value=${texto}
          onInput=${(e) => alEscribir(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } if (e.key === "Escape") { if (editando) { setEditando(null); setTexto(""); } else if (respondiendo) setRespondiendo(null); } }}
          onPaste=${(e) => { const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0]; if (f) { e.preventDefault(); setArchivo(f); } }}></textarea>
        ${!editando && html`<button type="button" class="btn icon ghost" title="Enlazar una tarea, un proyecto o una reunión" aria-label="Enlazar" onClick=${() => setEnlazar(!enlazar)}>🔗</button>`}
        ${vacio ? html`<button type="button" class="chat-redondo" title="Grabar nota de voz" aria-label="Grabar nota de voz" disabled=${enviando} onClick=${grab.empezar}>🎤</button>`
          : html`<button type="submit" class="chat-redondo" title=${editando ? "Guardar" : "Enviar"} aria-label=${editando ? "Guardar" : "Enviar"} disabled=${enviando}>${editando ? "✓" : "➤"}</button>`}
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

  /* ---------- vista ---------- */
  function ChatView({ id }) {
    const s = L.useStore();
    const [nuevo, setNuevo] = useState(false);
    const [buscar, setBuscar] = useState("");
    const lista = misChats();
    const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const [filtro, setFiltro] = useState(() => { try { return localStorage.getItem("lap-chat-filtro") || "todos"; } catch (e) { return "todos"; } });
    const ponFiltro = (f) => { setFiltro(f); try { localStorage.setItem("lap-chat-filtro", f); } catch (e) { /* nada */ } };
    const FILTROS = [{ id: "todos", n: "Todos", f: () => true }, { id: "noleidos", n: "No leídos", f: noLeido }, { id: "proyectos", n: "Proyectos", f: (x) => x.tipo === "proyecto" },
      { id: "grupos", n: "Grupos", f: (x) => x.tipo === "grupo" }, { id: "directos", n: "Directos", f: (x) => x.tipo === "directo" }];
    const fil = FILTROS.find((f) => f.id === filtro) || FILTROS[0];
    const nNoLeidos = lista.filter(noLeido).length;
    const filtrada = lista.filter((c) => fil.f(c) && (!buscar || norm(nombreChat(c)).includes(norm(buscar))));
    const c = id ? lista.find((x) => x.id === id) : null;
    return html`
      <${L.PageHead} title="Chat" sub="Conversaciones con el equipo. Cada chat solo lo ven quienes están en él." />
      <div class="chat glass">
        <aside class="chat-lista">
          <div class="inline"><input class="chat-buscar" placeholder="Buscar chat…" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar chat" />
            <button type="button" class="btn primary sm" onClick=${() => setNuevo(!nuevo)}>＋ Nuevo</button></div>
          <div class="chat-filtros" role="tablist" aria-label="Filtrar conversaciones">${FILTROS.map((f) => html`<button type="button" key=${f.id} role="tab" aria-selected=${fil.id === f.id} onClick=${() => ponFiltro(f.id)}>${f.n}${f.id === "noleidos" && nNoLeidos ? " " + nNoLeidos : ""}</button>`)}</div>
          ${nuevo && html`<${NuevoChat} onCreado=${(x) => { setNuevo(false); L.go("#chat/" + x.id); }} onCancel=${() => setNuevo(false)} />`}
          ${filtrada.map((x) => html`<a key=${x.id} href=${"#chat/" + x.id} class=${L.cx("chat-item", c && c.id === x.id && "on", noLeido(x) && "nuevo")}>
            ${x.tipo === "directo" ? html`<${L.Avatar} id=${otro(x)} dot />` : html`<span class="chat-ico">${x.tipo === "proyecto" ? html`<${Icon} name="folder" />` : html`<${Icon} name="users" />`}</span>`}
            <span class="chat-item-t"><b>${nombreChat(x)}</b><small>${x.ultimo ? (x.ultimoAutor === s.me.id ? "Tú: " : "") + x.ultimo : x.tipo === "directo" ? "Sin mensajes" : L.plural((x.miembros || []).length, "persona", "personas")}</small></span>
            <span class="chat-item-h">${horaDe(x.ultimoAt || x.created)}${noLeido(x) ? html`<i class="chat-punto"></i>` : ""}</span>
          </a>`)}
          ${lista.length > 0 && !filtrada.length && html`<p class="muted chat-nada">${buscar ? "Ningún chat con ese nombre." : fil.id === "noleidos" ? "Estás al día: no hay mensajes sin leer." : "No hay conversaciones de este tipo."}</p>`}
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
