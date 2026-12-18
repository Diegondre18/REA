// Libretas: páginas de bloques (como Notion) y tableros libres (un mini Miro), personales o compartidas
// con permiso de ver o de editar. Cada persona tiene además su libreta personal, su página de inicio.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState, useEffect, useRef, useLayoutEffect } = hooks;
  const q = () => L.q;
  const act = () => L.act;
  const Icon = (p) => html`<${L.Icon} ...${p} />`;

  /* ---------- menciones: @[Nombre](u:ID) y @[Código](p:ID) ---------- */
  const MENTION = /@\[([^\]]{1,80})\]\(([up]):([a-z0-9]{15})\)/g;
  const URL_RE = /(https?:\/\/[^\s<]+)/g;
  // Texto con menciones y enlaces convertidos en chips (para mostrar, no para editar).
  function Rich({ text }) {
    const out = [];
    const src = String(text || "");
    let last = 0, m;
    const pushText = (t) => {
      let l2 = 0, u;
      URL_RE.lastIndex = 0;
      while ((u = URL_RE.exec(t))) {
        if (u.index > l2) out.push(t.slice(l2, u.index));
        const href = u[1];
        out.push(html`<a class="rich-link" href=${href} target="_blank" rel="noopener" onClick=${(e) => e.stopPropagation()}>${href.replace(/^https?:\/\/(www\.)?/, "").slice(0, 48)}</a>`);
        l2 = u.index + href.length;
      }
      if (l2 < t.length) out.push(t.slice(l2));
    };
    MENTION.lastIndex = 0;
    while ((m = MENTION.exec(src))) {
      if (m.index > last) pushText(src.slice(last, m.index));
      const [, label, kind, id] = m;
      out.push(kind === "u"
        ? html`<button type="button" class="mention" onClick=${(e) => { e.stopPropagation(); L.openSheet("profile", id); }}>@${label}</button>`
        : html`<a class="mention" href=${"#proyecto/" + id} onClick=${(e) => e.stopPropagation()}>@${label}</a>`);
      last = m.index + m[0].length;
    }
    if (last < src.length) pushText(src.slice(last));
    return html`${out}`;
  }
  const plainText = (t) => String(t || "").replace(MENTION, "@$1");

  // Área de texto que crece sola y sugiere personas y proyectos al escribir @.
  function MentionArea({ value, onInput, onKeyDown, onBlur, onFocus, placeholder, cls, inputRef, autoFocus, disabled }) {
    const ref = useRef(null);
    const [pick, setPick] = useState(null); // { q, start, idx }
    const el = () => (inputRef && inputRef.current) || ref.current;
    const grow = () => { const t = el(); if (t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; } };
    useLayoutEffect(grow, [value]);
    useEffect(() => { if (autoFocus && el()) { el().focus(); const n = el().value.length; el().setSelectionRange(n, n); } }, []);
    const options = () => {
      if (!pick) return [];
      const t = pick.q.toLowerCase();
      const people = q().staff().filter((u) => (u.name || "").toLowerCase().includes(t)).slice(0, 6).map((u) => ({ k: "u", id: u.id, label: u.name, sub: u.cargo || "Persona" }));
      const projects = L.state.proyectos.filter((p) => (p.name + " " + (p.code || "")).toLowerCase().includes(t)).slice(0, 4).map((p) => ({ k: "p", id: p.id, label: p.code || p.name, sub: p.name }));
      return [...people, ...projects];
    };
    const check = (t) => {
      const caret = t.selectionStart;
      const before = t.value.slice(0, caret);
      const m = /(^|\s)@([^\s@]{0,30})$/.exec(before);
      setPick(m ? { q: m[2], start: caret - m[2].length - 1, idx: 0 } : null);
    };
    const choose = (o) => {
      const t = el();
      const caret = t.selectionStart;
      const token = `@[${o.label}](${o.k}:${o.id}) `;
      const next = t.value.slice(0, pick.start) + token + t.value.slice(caret);
      onInput(next);
      setPick(null);
      requestAnimationFrame(() => { const p = pick.start + token.length; t.focus(); t.setSelectionRange(p, p); });
    };
    const opts = options();
    return html`<span class="mention-wrap">
      <textarea ref=${inputRef || ref} class=${L.cx("mention-area", cls)} rows="1" value=${value} placeholder=${placeholder} disabled=${disabled}
        onInput=${(e) => { onInput(e.target.value); check(e.target); grow(); }}
        onKeyDown=${(e) => {
          if (pick && opts.length) {
            if (e.key === "ArrowDown") { e.preventDefault(); setPick({ ...pick, idx: (pick.idx + 1) % opts.length }); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setPick({ ...pick, idx: (pick.idx - 1 + opts.length) % opts.length }); return; }
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(opts[pick.idx]); return; }
            if (e.key === "Escape") { e.preventDefault(); setPick(null); return; }
          }
          if (onKeyDown) onKeyDown(e);
        }}
        onBlur=${(e) => { setTimeout(() => setPick(null), 150); if (onBlur) onBlur(e); }} onFocus=${onFocus} />
      ${pick && opts.length > 0 && html`<span class="mention-pop glass">${opts.map((o, i) => html`<button type="button" key=${o.k + o.id} class=${i === pick.idx ? "on" : ""} onMouseDown=${(e) => { e.preventDefault(); choose(o); }}>
        ${o.k === "u" ? html`<${L.Avatar} id=${o.id} />` : html`<${Icon} name="folder" />`}<span><b>${o.label}</b><small>${o.sub}</small></span></button>`)}</span>`}
    </span>`;
  }

  /* ---------- permisos ---------- */
  const rol = (lib, uid = L.state.me && L.state.me.id) => {
    if (!lib || !uid) return "";
    if (lib.owner === uid) return "owner";
    if ((lib.editores || []).includes(uid)) return "editar";
    if ((lib.lectores || []).includes(uid)) return "ver";
    return "";
  };
  const canEdit = (lib) => ["owner", "editar"].includes(rol(lib));
  const itemsOf = (id) => L.state.libretaItems.filter((i) => i.libreta === id);

  /* ---------- plantillas ---------- */
  const T = (tipo, texto = "", extra = {}) => ({ tipo, texto, ...extra });
  const NOTE_COLORS = [
    { id: "amarillo", c: "#ffe9a3" }, { id: "rosado", c: "#ffd0e0" }, { id: "azul", c: "#cfe0ff" },
    { id: "verde", c: "#cdeed6" }, { id: "naranja", c: "#ffdcb5" }, { id: "blanco", c: "#ffffff" },
  ];
  const esHex = (v) => /^#[0-9a-f]{3,8}$/i.test(String(v || ""));
  const colorOf = (id) => (esHex(id) ? id : (NOTE_COLORS.find((c) => c.id === id) || NOTE_COLORS[0]).c);
  const TEMPLATES = {
    pagina: [
      { id: "blanco", label: "En blanco", icono: "📄", items: [T("texto")] },
      { id: "reunion", label: "Notas de reunión", icono: "🗒️", items: [T("h1", "Reunión"), T("texto", "Fecha: " + new Date().toLocaleDateString("es-CO")), T("h2", "Asistentes"), T("lista", ""), T("h2", "Temas"), T("lista", ""), T("h2", "Compromisos"), T("check", "")] },
      { id: "pendientes", label: "Pendientes", icono: "✅", items: [T("h1", "Pendientes"), T("check", ""), T("check", ""), T("check", "")] },
      { id: "brief", label: "Brief de cliente", icono: "📐", items: [T("h1", "Brief"), T("h2", "Cliente y contacto"), T("texto"), T("h2", "Necesidades y programa"), T("lista"), T("h2", "Presupuesto y tiempos"), T("texto"), T("h2", "Referentes"), T("texto"), T("h2", "Restricciones (norma, lote, licencias)"), T("lista")] },
      { id: "entrega", label: "Checklist antes de entregar", icono: "📦", items: [T("h1", "Antes de entregar"), T("check", "Planos con la revisión vigente y rótulo actualizado"), T("check", "Renders revisados por Dirección creativa"), T("check", "Archivos en la carpeta de entregas, con nombre del estándar"), T("check", "PDF combinado y revisado página por página"), T("check", "Correo al cliente con lista de lo enviado")] },
    ],
    tablero: [
      { id: "blanco", label: "En blanco", icono: "🧩", items: [] },
      { id: "referentes", label: "Referentes", icono: "🖼️", items: [
        T("marco", "Fachada", { x: 40, y: 40, w: 520, h: 420, z: 1 }), T("marco", "Interiores", { x: 600, y: 40, w: 520, h: 420, z: 1 }),
        T("marco", "Materiales", { x: 40, y: 500, w: 520, h: 420, z: 1 }), T("marco", "Iluminación", { x: 600, y: 500, w: 520, h: 420, z: 1 })] },
      { id: "ideas", label: "Lluvia de ideas", icono: "💡", items: [
        T("texto", "Tema central", { x: 380, y: 60, w: 300, h: 60, z: 2 }),
        T("nota", "Idea", { x: 140, y: 200, w: 200, h: 160, color: "amarillo", z: 3 }), T("nota", "Idea", { x: 430, y: 200, w: 200, h: 160, color: "rosado", z: 3 }),
        T("nota", "Idea", { x: 720, y: 200, w: 200, h: 160, color: "azul", z: 3 })] },
      { id: "moodboard", label: "Moodboard", icono: "🎨", items: [T("marco", "Moodboard", { x: 40, y: 40, w: 1100, h: 700, z: 1 }), T("nota", "Paleta, texturas, sensación", { x: 80, y: 100, w: 240, h: 150, color: "blanco", z: 3 })] },
    ],
  };
  const PERSONAL = [
    T("h1", "Mi libreta"),
    T("texto", "Tu espacio: notas, pendientes propios y lo que necesitas a la mano. Solo lo ves tú."),
    T("widget", "", { widget: "tareas" }), T("widget", "", { widget: "reuniones" }), T("widget", "", { widget: "proyectos" }),
    T("h2", "Notas rápidas"), T("texto", ""),
    T("h2", "Pendientes míos"), T("check", ""),
  ];
  const ICONS = ["📄", "🗒️", "✅", "📐", "📦", "🖼️", "💡", "🎨", "🏛️", "🛋️", "🌿", "📸", "🧱", "🪑", "🔑", "⭐"];

  async function createItems(libId, items) {
    let orden = 1000;
    for (const it of items) {
      await act().save("libreta_items", null, { libreta: libId, by: L.state.me.id, orden, ...it });
      orden += 1000;
    }
  }
  async function crearLibreta({ titulo, tipo, icono, plantilla, personal }) {
    const lib = await act().save("libretas", null, { owner: L.state.me.id, titulo, tipo, icono, personal: !!personal });
    if (!lib) return null;
    const tpl = personal ? { items: PERSONAL } : (TEMPLATES[tipo].find((t) => t.id === plantilla) || TEMPLATES[tipo][0]);
    await createItems(lib.id, tpl.items);
    return lib;
  }
  // La libreta personal se crea la primera vez que se abre.
  let creatingPersonal = null;
  async function personalId() {
    const me = L.state.me.id;
    const found = L.state.libretas.find((l) => l.owner === me && l.personal);
    if (found) return found.id;
    if (!creatingPersonal) creatingPersonal = crearLibreta({ titulo: "Mi libreta", tipo: "pagina", icono: "⭐", personal: true }).finally(() => { creatingPersonal = null; });
    const lib = await creatingPersonal;
    return lib ? lib.id : "";
  }

  /* ---------- lista de libretas ---------- */
  function Libretas() {
    const s = L.useStore();
    const me = s.me.id;
    const mine = s.libretas.filter((l) => l.owner === me && !l.personal).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    const shared = s.libretas.filter((l) => l.owner !== me).sort((a, b) => (b.updated || "").localeCompare(a.updated || ""));
    const personal = s.libretas.find((l) => l.owner === me && l.personal);
    const openPersonal = async () => { const id = await personalId(); if (id) L.go("#libreta/" + id); };
    const card = (l) => {
      const n = itemsOf(l.id).length;
      const people = [...new Set([l.owner, ...(l.editores || []), ...(l.lectores || [])])];
      const r = rol(l);
      return html`<a class="lib-card glass" key=${l.id} href=${"#libreta/" + l.id}>
        <span class="lib-ico">${l.icono || (l.tipo === "tablero" ? "🧩" : "📄")}</span>
        <span class="lib-main"><b>${l.titulo}</b><small>${l.tipo === "tablero" ? "Tablero" : "Página"} · ${n} ${l.tipo === "tablero" ? (n === 1 ? "elemento" : "elementos") : (n === 1 ? "bloque" : "bloques")} · ${L.relTime(l.updated)}</small></span>
        <span class="lib-side">${people.length > 1 && html`<${L.Faces} ids=${people} max=${4} />`}
          ${r !== "owner" ? html`<span class="tag">${r === "editar" ? "Puedes editar" : "Solo ver"} · de ${L.first(q().name(l.owner))}</span>` : people.length > 1 ? html`<span class="tag">Compartida</span>` : html`<span class="tag light">Privada</span>`}</span>
      </a>`;
    };
    return html`
      <${L.PageHead} title="Libretas" sub="Páginas de notas y tableros libres. Son tuyas; las compartes con quien quieras, para ver o para editar.">
        <button type="button" class="btn" onClick=${() => L.openSheet("libreta-miro")}>Importar desde Miro</button>
        <button type="button" class="btn primary" onClick=${() => L.openSheet("libreta-nueva")}><${Icon} name="plus" size=${12} /> Nueva libreta</button>
      <//>
      <div class="grid">
        <button type="button" class="lib-personal glass span-12" onClick=${openPersonal}>
          <span class="lib-ico">⭐</span><span class="lib-main"><b>Mi libreta</b><small>${personal ? "Tus notas, pendientes propios, tareas de hoy y reuniones en una sola página." : "Ábrela para crearla: tus notas, pendientes propios, tareas de hoy y reuniones."}</small></span><${Icon} name="right" />
        </button>
        <${L.Panel} title="Mis libretas" cls="span-12">
          ${mine.length ? html`<div class="lib-grid">${mine.map(card)}</div>` : html`<p class="note">Crea una página para tus notas o un tablero libre para referentes, ideas o moodboards. Después la compartes si quieres.</p>`}
        <//>
        <${L.Panel} title="Compartidas conmigo" cls="span-12">
          ${shared.length ? html`<div class="lib-grid">${shared.map(card)}</div>` : html`<p class="note">Cuando alguien te invite a una libreta, aparece aquí. Te llega un aviso.</p>`}
        <//>
      </div>`;
  }

  /* ---------- nueva libreta ---------- */
  function NuevaLibreta() {
    const [tipo, setTipo] = useState("pagina");
    const [plantilla, setPlantilla] = useState("blanco");
    const [titulo, setTitulo] = useState("");
    const [icono, setIcono] = useState("");
    const [busy, setBusy] = useState(false);
    const tpls = TEMPLATES[tipo];
    const tpl = tpls.find((t) => t.id === plantilla) || tpls[0];
    const save = async () => {
      if (busy) return;
      setBusy(true);
      const lib = await crearLibreta({ titulo: titulo.trim() || (tpl.id === "blanco" ? (tipo === "tablero" ? "Tablero sin título" : "Página sin título") : tpl.label), tipo, icono: icono || tpl.icono, plantilla });
      setBusy(false);
      if (lib) { L.closeSheet(); L.go("#libreta/" + lib.id); }
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary" disabled=${busy}>${busy ? "Creando…" : "Crear libreta"}</button>`;
    return html`<${L.Sheet} title="Nueva libreta" onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <div class="fld"><span class="lbl">Tipo</span>
        <div class="lib-types">
          <button type="button" aria-pressed=${tipo === "pagina"} onClick=${() => { setTipo("pagina"); setPlantilla("blanco"); }}><${Icon} name="note" size=${20} /><b>Página</b><small>Notas con títulos, listas, casillas, imágenes y bloques de tus tareas y reuniones.</small></button>
          <button type="button" aria-pressed=${tipo === "tablero"} onClick=${() => { setTipo("tablero"); setPlantilla("blanco"); }}><${Icon} name="board" size=${20} /><b>Tablero libre</b><small>Un lienzo para notas, imágenes, enlaces y marcos donde quieras. Ideal para referentes.</small></button>
        </div></div>
      <div class="fld"><span class="lbl">Plantilla</span><div class="lib-tpls">${tpls.map((t) => html`<button type="button" key=${t.id} aria-pressed=${plantilla === t.id} onClick=${() => setPlantilla(t.id)}><span>${t.icono}</span>${t.label}</button>`)}</div></div>
      <${L.Field} label="Nombre" id="lib-t"><input id="lib-t" value=${titulo} onInput=${(e) => setTitulo(e.target.value)} placeholder=${tpl.id === "blanco" ? "Ej.: Referentes hotel Nogal" : tpl.label} maxlength="120" /><//>
      <div class="fld"><span class="lbl">Ícono</span><div class="lib-icons">${ICONS.map((i) => html`<button type="button" key=${i} aria-pressed=${(icono || tpl.icono) === i} onClick=${() => setIcono(i)}>${i}</button>`)}</div></div>
    <//>`;
  }

  /* ---------- compartir ---------- */
  function Compartir({ id }) {
    const s = L.useStore();
    const lib = s.libretas.find((l) => l.id === id);
    const [map, setMap] = useState(() => {
      const m = {};
      if (lib) { (lib.lectores || []).forEach((u) => { m[u] = "ver"; }); (lib.editores || []).forEach((u) => { m[u] = "editar"; }); }
      return m;
    });
    if (!lib) return null;
    const people = q().staff().filter((u) => u.id !== lib.owner);
    const save = async () => {
      const lectores = Object.keys(map).filter((u) => map[u] === "ver");
      const editores = Object.keys(map).filter((u) => map[u] === "editar");
      if (await act().save("libretas", lib.id, { lectores, editores })) { L.toast(lectores.length + editores.length ? "Listo. Les llega un aviso." : "Ahora la libreta es privada."); L.closeSheet(); }
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    return html`<${L.Sheet} title=${"Compartir «" + lib.titulo + "»"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <p class="note">Quien puede <b>ver</b> la encuentra en sus libretas compartidas. Quien puede <b>editar</b> también agrega, cambia y borra lo que hay adentro, pero no la puede borrar ni compartir con otros.</p>
      <div class="share-list">${people.map((u) => html`<div class="share-row" key=${u.id}>
        <${L.Avatar} id=${u.id} /><span class="share-name"><b>${u.name}</b><small>${u.cargo || q().roleLabel(u)}</small></span>
        <${L.Seg} label=${"Acceso de " + u.name} value=${map[u.id] || ""} onChange=${(v) => setMap({ ...map, [u.id]: v })} options=${[{ id: "", label: "Sin acceso" }, { id: "ver", label: "Ver" }, { id: "editar", label: "Editar" }]} />
      </div>`)}</div>
    <//>`;
  }

  /* ---------- vista de una libreta ---------- */
  function LibretaView({ id }) {
    const s = L.useStore();
    const lib = s.libretas.find((l) => l.id === id);
    const [titulo, setTitulo] = useState(lib ? lib.titulo : "");
    const [confirmDel, setConfirmDel] = useState(false);
    useEffect(() => { if (lib && document.activeElement && document.activeElement.id !== "lib-title") setTitulo(lib.titulo); }, [lib && lib.titulo]);
    if (!lib) return html`<div class="glass"><${L.Empty} title="Esta libreta no existe o ya no la tienes compartida"><a class="btn" href="#libretas">Ver libretas</a><//></div>`;
    const r = rol(lib);
    const edit = canEdit(lib);
    const people = [...new Set([lib.owner, ...(lib.editores || []), ...(lib.lectores || [])])];
    const saveTitle = () => { const t = titulo.trim(); if (t && t !== lib.titulo) act().save("libretas", lib.id, { titulo: t }); else setTitulo(lib.titulo); };
    return html`
      <div class=${L.cx("lib-view", lib.tipo === "tablero" && "is-board")}>
        <div class="lib-head">
          <a class="btn icon ghost" href="#libretas" aria-label="Volver a libretas"><${Icon} name="left" /></a>
          <span class="lib-ico big">${lib.icono || (lib.tipo === "tablero" ? "🧩" : "📄")}</span>
          ${edit ? html`<input id="lib-title" class="lib-title" value=${titulo} onInput=${(e) => setTitulo(e.target.value)} onBlur=${saveTitle} onKeyDown=${(e) => { if (e.key === "Enter") e.target.blur(); }} aria-label="Nombre de la libreta" maxlength="120" />`
            : html`<h1 class="lib-title">${lib.titulo}</h1>`}
          <span class="spacer"></span>
          ${people.length > 1 && html`<${L.Faces} ids=${people} max=${5} />`}
          ${r !== "owner" && html`<span class="tag">${r === "editar" ? "Puedes editar" : "Solo ver"} · de ${L.first(q().name(lib.owner))}</span>`}
          ${lib.importInfo && html`<button type="button" class="btn ghost" title="Archivo con la ubicación y el tamaño de cada elemento traído de Miro, sin textos ni imágenes" onClick=${() => guardarDiagnostico({ ...lib.importInfo, diagnostico: lib.importInfo.elementos })}>Diagnóstico de Miro</button>`}
          ${r === "owner" && !lib.personal && html`<button type="button" class="btn" onClick=${() => L.openSheet("libreta-compartir", lib.id)}><${Icon} name="share" /> Compartir</button>`}
          ${r === "owner" && !lib.personal && (confirmDel
            ? html`<button type="button" class="btn danger" onClick=${async () => { if (await act().remove("libretas", lib.id)) { L.toast("Libreta borrada"); L.go("#libretas"); } }}>Confirmar: borrar</button><button type="button" class="btn ghost" onClick=${() => setConfirmDel(false)}>No</button>`
            : html`<button type="button" class="btn icon ghost" aria-label="Borrar libreta" title="Borrar libreta" onClick=${() => setConfirmDel(true)}><${Icon} name="trash" /></button>`)}
        </div>
        ${lib.tipo === "tablero" ? html`<${Tablero} lib=${lib} edit=${edit} />` : html`<${Pagina} lib=${lib} edit=${edit} />`}
      </div>`;
  }

  /* ---------- página de bloques ---------- */
  const BLOCKS = [
    { id: "texto", label: "Texto", hint: "Párrafo normal" },
    { id: "h1", label: "Título", hint: "# al inicio" },
    { id: "h2", label: "Subtítulo", hint: "## al inicio" },
    { id: "lista", label: "Lista", hint: "- al inicio" },
    { id: "numero", label: "Lista numerada", hint: "1. al inicio" },
    { id: "check", label: "Casilla", hint: "[] al inicio" },
    { id: "cita", label: "Destacado", hint: "> al inicio" },
    { id: "separador", label: "Separador", hint: "---" },
    { id: "imagen", label: "Imagen", hint: "Subir o pegar" },
    { id: "enlace", label: "Enlace", hint: "Página web" },
    { id: "widget:tareas", label: "Mis tareas", hint: "Pendientes y atrasadas" },
    { id: "widget:reuniones", label: "Mis reuniones", hint: "Próximos 7 días" },
    { id: "widget:entregas", label: "Próximas entregas", hint: "De mis proyectos" },
    { id: "widget:proyectos", label: "Mis proyectos", hint: "Accesos directos" },
  ];
  const SHORTCUTS = [[/^# $/, "h1"], [/^## $/, "h2"], [/^[-*] $/, "lista"], [/^1[.)] $/, "numero"], [/^\[\] ?$/, "check"], [/^> $/, "cita"], [/^---$/, "separador"]];
  const CONT = { lista: "lista", numero: "numero", check: "check" };

  async function compressImage(file, max = 1800) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      if (k === 1 && file.size < 1.5e6) return file;
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
      return blob ? new File([blob], (file.name || "imagen").replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
    } catch (e) { return file; }
  }
  async function uploadItem(data, file) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) if (v !== undefined && v !== null) fd.append(k, v);
    fd.append("imagen", await compressImage(file));
    return act().save("libreta_items", null, fd);
  }
  // Poner la imagen a un recuadro vacío (p. ej. el lugar de una tabla de Miro), con buena resolución.
  async function llenarImagen(it, file) {
    if (!file || !/^image\//.test(file.type)) return null;
    const fd = new FormData();
    fd.append("imagen", await compressImage(file, 6000));
    const rec = await act().save("libreta_items", it.id, fd);
    if (rec) L.toast("Imagen puesta");
    return rec;
  }
  const pickFile = (accept = "image/*") => new Promise((res) => {
    const i = document.createElement("input");
    i.type = "file"; i.accept = accept;
    i.onchange = () => res(i.files && i.files[0] ? i.files[0] : null);
    i.click();
  });

  function Pagina({ lib, edit }) {
    const s = L.useStore();
    const items = s.libretaItems.filter((i) => i.libreta === lib.id).sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const [focusId, setFocusId] = useState("");
    const [menu, setMenu] = useState(null); // { id } menú de tipo de bloque
    const [dragId, setDragId] = useState("");
    const ordenAfter = (it) => {
      const i = items.findIndex((x) => x.id === it.id);
      const next = items[i + 1];
      return next ? ((it.orden || 0) + (next.orden || 0)) / 2 : (it.orden || 0) + 1000;
    };
    const add = async (after, tipo = "texto", extra = {}) => {
      const orden = after ? ordenAfter(after) : (items.length ? (items[items.length - 1].orden || 0) + 1000 : 1000);
      const rec = await act().save("libreta_items", null, { libreta: lib.id, tipo, texto: "", by: L.state.me.id, orden, ...extra });
      if (rec) setFocusId(rec.id);
      return rec;
    };
    const remove = async (it) => {
      const i = items.findIndex((x) => x.id === it.id);
      await act().remove("libreta_items", it.id);
      if (items[i - 1]) setFocusId(items[i - 1].id);
    };
    const setTipo = async (it, val) => {
      setMenu(null);
      if (val === "imagen") {
        const f = await pickFile(); if (!f) return;
        const rec = await uploadItem({ libreta: lib.id, tipo: "imagen", texto: "", by: L.state.me.id, orden: it.orden }, f);
        if (rec && !it.texto) act().remove("libreta_items", it.id);
        return;
      }
      if (val.startsWith("widget:")) { await act().save("libreta_items", it.id, { tipo: "widget", widget: val.slice(7), texto: "" }); return; }
      await act().save("libreta_items", it.id, { tipo: val, texto: val === "separador" ? "" : (it.texto || "").replace(/^\//, "") });
      setFocusId(it.id);
    };
    const drop = async (target) => {
      const it = items.find((x) => x.id === dragId);
      setDragId("");
      if (!it || it.id === target.id) return;
      const rest = items.filter((x) => x.id !== it.id);
      const i = rest.findIndex((x) => x.id === target.id);
      const prev = rest[i - 1];
      const orden = prev ? ((prev.orden || 0) + (target.orden || 0)) / 2 : (target.orden || 0) - 1000;
      await act().save("libreta_items", it.id, { orden });
    };
    // Pegar una imagen en la página la agrega como bloque.
    useEffect(() => {
      if (!edit) return undefined;
      const onPaste = async (e) => {
        const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith("image/"));
        if (!f) return;
        e.preventDefault();
        const last = items[items.length - 1];
        await uploadItem({ libreta: lib.id, tipo: "imagen", texto: "", by: L.state.me.id, orden: last ? (last.orden || 0) + 1000 : 1000 }, f);
      };
      document.addEventListener("paste", onPaste);
      return () => document.removeEventListener("paste", onPaste);
    }, [edit, items.length]);
    let n = 0;
    return html`<div class="page-doc glass">
      ${items.map((it) => {
        n = it.tipo === "numero" ? n + 1 : 0;
        return html`<${Bloque} key=${it.id} it=${it} edit=${edit} num=${n} focus=${focusId === it.id} onFocused=${() => setFocusId("")}
          onEnter=${(rest) => add(it, CONT[it.tipo] || "texto", rest ? { texto: rest } : {})} onRemove=${() => remove(it)} onMenu=${() => setMenu(menu && menu.id === it.id ? null : { id: it.id })}
          menuOpen=${menu && menu.id === it.id} onTipo=${(v) => setTipo(it, v)} onDragStart=${() => setDragId(it.id)} onDrop=${() => drop(it)} dragging=${dragId === it.id} />`;
      })}
      ${edit && html`<button type="button" class="page-add" onClick=${() => add(items[items.length - 1])}><${Icon} name="plus" size=${12} /> Agregar un bloque <span class="muted">· escribe / para elegir el tipo, @ para mencionar</span></button>`}
      ${!items.length && !edit && html`<p class="note">Esta página está vacía.</p>`}
    </div>`;
  }

  function Bloque({ it, edit, num, focus, onFocused, onEnter, onRemove, onMenu, menuOpen, onTipo, onDragStart, onDrop, dragging }) {
    const [val, setVal] = useState(it.texto || "");
    const [editing, setEditing] = useState(false);
    const [over, setOver] = useState(false);
    const ref = useRef(null);
    const timer = useRef(0);
    useEffect(() => { if (!editing) setVal(it.texto || ""); }, [it.texto]);
    useEffect(() => { if (focus && edit) { setEditing(true); onFocused(); } }, [focus]);
    useLayoutEffect(() => { if (editing && ref.current) { ref.current.focus(); const n = ref.current.value.length; ref.current.setSelectionRange(n, n); } }, [editing]);
    useEffect(() => () => clearTimeout(timer.current), []);
    const persist = (v) => { clearTimeout(timer.current); timer.current = setTimeout(() => { if (v !== (it.texto || "")) act().save("libreta_items", it.id, { texto: v }); }, 500); };
    const onInput = (v) => {
      for (const [re, tipo] of SHORTCUTS) if (re.test(v) && it.tipo !== tipo) { setVal(""); onTipo(tipo); return; }
      if (v === "/" ) { onMenu(); }
      setVal(v); persist(v);
    };
    const onKeyDown = (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const t = e.target, caret = t.selectionStart;
        const head = t.value.slice(0, caret), rest = t.value.slice(caret);
        // Enter en un ítem de lista vacío lo vuelve texto normal (como en Notion).
        if (!t.value && CONT[it.tipo]) { onTipo("texto"); return; }
        if (rest) { setVal(head); persist(head); }
        onEnter(rest);
      } else if (e.key === "Backspace" && !e.target.value) {
        e.preventDefault();
        if (it.tipo !== "texto") onTipo("texto"); else onRemove();
      } else if (e.key === "Escape") e.target.blur();
    };
    const blur = () => { clearTimeout(timer.current); if (val !== (it.texto || "")) act().save("libreta_items", it.id, { texto: val }); setEditing(false); };
    const tipo = it.tipo;
    const body = () => {
      if (tipo === "separador") return html`<hr class="blk-sep" />`;
      if (tipo === "widget") return html`<${Widget} kind=${it.widget} />`;
      if (tipo === "imagen") return html`<figure class="blk-img">${it.imagen ? html`<img src=${L.pbFile(it, it.imagen)} alt=${plainText(it.texto) || "Imagen"} loading="lazy" />` : html`<span class="muted">Imagen</span>`}
        ${edit ? html`<input class="blk-cap" value=${val} placeholder="Pie de foto" onInput=${(e) => { setVal(e.target.value); persist(e.target.value); }} />` : it.texto && html`<figcaption>${it.texto}</figcaption>`}</figure>`;
      if (tipo === "enlace") {
        const url = it.url || "";
        return html`<div class="blk-link">${edit ? html`<input value=${url} placeholder="Pega la dirección (https://…)" onChange=${(e) => act().save("libreta_items", it.id, { url: e.target.value.trim() })} />` : ""}
          ${/^https?:\/\//.test(url) && html`<a href=${url} target="_blank" rel="noopener"><${Icon} name="link" /> ${url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70)}</a>`}</div>`;
      }
      const cls = "blk-text t-" + tipo;
      const text = editing && edit
        ? html`<${MentionArea} inputRef=${ref} cls=${cls} value=${val} onInput=${onInput} onKeyDown=${onKeyDown} onBlur=${blur} placeholder=${tipo === "h1" ? "Título" : tipo === "h2" ? "Subtítulo" : "Escribe, / para elegir el tipo, @ para mencionar"} />`
        : html`<div class=${L.cx(cls, !val && "empty", tipo === "check" && it.hecho && "done")} onClick=${() => edit && setEditing(true)} tabindex=${edit ? 0 : null} onFocus=${() => edit && setEditing(true)}>${val ? html`<${Rich} text=${val} />` : edit ? html`<span class="ph">${tipo === "h1" ? "Título" : tipo === "h2" ? "Subtítulo" : "Escribe algo…"}</span>` : ""}</div>`;
      return html`<div class="blk-row">
        ${tipo === "lista" && html`<span class="blk-bullet">•</span>`}
        ${tipo === "numero" && html`<span class="blk-bullet num">${num}.</span>`}
        ${tipo === "check" && html`<input type="checkbox" class="blk-check" checked=${!!it.hecho} disabled=${!edit} onChange=${(e) => act().save("libreta_items", it.id, { hecho: e.target.checked })} aria-label="Hecho" />`}
        ${text}</div>`;
    };
    return html`<div class=${L.cx("blk", "b-" + tipo, over && "drop-over", dragging && "dragging")}
      onDragOver=${(e) => { if (edit) { e.preventDefault(); setOver(true); } }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { e.preventDefault(); setOver(false); onDrop(); }}>
      ${edit && html`<span class="blk-tools">
        <button type="button" class="blk-handle" draggable="true" onDragStart=${(e) => { e.dataTransfer.effectAllowed = "move"; onDragStart(); }} title="Arrastra para mover; clic para cambiar el tipo" onClick=${onMenu} aria-label="Tipo de bloque y mover"><${Icon} name="drag" /></button>
      </span>`}
      ${body()}
      ${menuOpen && html`<div class="blk-menu glass" role="menu">
        ${BLOCKS.map((b) => html`<button type="button" key=${b.id} onMouseDown=${(e) => { e.preventDefault(); onTipo(b.id); }}><b>${b.label}</b><small>${b.hint}</small></button>`)}
        <div class="sep"></div><button type="button" class="danger" onMouseDown=${(e) => { e.preventDefault(); onMenu(); onRemove(); }}><b>Borrar bloque</b></button>
      </div>`}
    </div>`;
  }

  // Bloques vivos con datos del estudio.
  function Widget({ kind }) {
    const s = L.useStore();
    const me = s.me.id;
    const t0 = L.todayIso();
    if (kind === "tareas") {
      const list = q().myTasks(me).filter((t) => t.status !== "terminado" && (!t.start || t.start <= L.iso(L.addDays(L.today(), 2)))).sort(L.byDue).slice(0, 8);
      return html`<div class="blk-widget"><div class="w-head"><${Icon} name="check" /> Mis tareas</div>
        ${list.length ? html`<div class="rows">${list.map((t) => html`<${L.TaskRow} key=${t.id} task=${t} />`)}</div>` : html`<p class="note">Nada pendiente para estos días.</p>`}</div>`;
    }
    if (kind === "reuniones") {
      const until = L.iso(L.addDays(L.today(), 7));
      const list = q().myEvents(me).filter((e) => e.date >= t0 && e.date <= until).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))).slice(0, 6);
      return html`<div class="blk-widget"><div class="w-head"><${Icon} name="meet" /> Mis reuniones de la semana</div>
        ${list.length ? html`<div class="rows">${list.map((e) => html`<${L.EventRow} key=${e.id} ev=${e} />`)}</div>` : html`<p class="note">Sin reuniones en los próximos 7 días.</p>`}</div>`;
    }
    if (kind === "entregas") {
      const mine = new Set(q().myProjects(me).map((p) => p.id));
      const list = s.eventos.filter((e) => e.kind === "entrega" && e.date >= t0 && mine.has(e.project)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
      return html`<div class="blk-widget"><div class="w-head"><${Icon} name="flag" /> Próximas entregas</div>
        ${list.length ? html`<div class="rows">${list.map((e) => html`<${L.EventRow} key=${e.id} ev=${e} />`)}</div>` : html`<p class="note">Sin entregas próximas en tus proyectos.</p>`}</div>`;
    }
    if (kind === "proyectos") {
      const list = q().myProjects(me);
      return html`<div class="blk-widget"><div class="w-head"><${Icon} name="folder" /> Mis proyectos</div>
        ${list.length ? html`<div class="w-projects">${list.map((p) => html`<a key=${p.id} class="w-proj" href=${"#proyecto/" + p.id}><span class="mono">${p.code || ""}</span> ${p.name}</a>`)}</div>` : html`<p class="note">Aún no estás en ningún proyecto.</p>`}</div>`;
    }
    return html`<div class="blk-widget"><p class="note">Bloque no disponible.</p></div>`;
  }

  /* ---------- tablero libre (mini Miro) ---------- */
  const DEF = { nota: { w: 200, h: 160 }, texto: { w: 280, h: 60 }, imagen: { w: 320, h: 240 }, enlace: { w: 280, h: 90 }, marco: { w: 600, h: 420 },
    icono: { w: 72, h: 72 }, anotacion: { w: 240, h: 120 }, forma: { w: 180, h: 120 }, tabla: { w: 720, h: 320 } };
  // Colores de tinta para trazos, líneas, flechas, formas y texto. «tinta» sigue el tema (negro o blanco).
  const INK = [
    { id: "tinta", c: "var(--fg)", n: "Tinta" }, { id: "rojo", c: "#e5484d", n: "Rojo" }, { id: "naranja", c: "#f76b15", n: "Naranja" },
    { id: "amarillo", c: "#f5b800", n: "Amarillo" }, { id: "verde", c: "#30a46c", n: "Verde" }, { id: "azul", c: "#0090ff", n: "Azul" },
    { id: "morado", c: "#8e4ec6", n: "Morado" }, { id: "gris", c: "#8b8d98", n: "Gris" }, { id: "blanco", c: "#ffffff", n: "Blanco" },
  ];
  const inkOf = (id) => (esHex(id) ? id : (INK.find((c) => c.id === id) || INK[0]).c);
  const GROSORES = [{ s: 2, n: "Fino" }, { s: 4, n: "Medio" }, { s: 8, n: "Grueso" }, { s: 14, n: "Muy grueso" }];
  const ICONOS = ["✅", "❌", "⚠️", "❓", "❗", "⭐", "❤️", "👍", "👎", "💡", "📌", "📍", "🔥", "⏰", "📅", "💰", "📐", "📏", "🏠", "🏗️", "🚪", "🪟", "🛋️", "🌳", "🚗", "☀️", "💧", "⚡", "🔒", "🎯", "✏️", "👀", "🎉", "1️⃣", "2️⃣", "3️⃣"];
  const DIBUJO = new Set(["trazo", "linea", "flecha"]);
  // Zoom mínimo: bajo para que un tablero grande (por ejemplo, uno traído de Miro) quepa entero.
  const ZMIN = 0.02;
  const FORMAS = { rect: "Rectángulo", elipse: "Círculo", rombo: "Rombo", triangulo: "Triángulo" };
  const TOOLS = [
    { id: "mano", n: "Seleccionar y mover", k: "v" }, { id: "pincel", n: "Pincel", k: "p" }, { id: "resaltador", n: "Resaltador", k: "h" },
    { id: "linea", n: "Línea", k: "l" }, { id: "flecha", n: "Flecha", k: "a" }, { id: "rect", n: "Rectángulo", k: "r" },
    { id: "elipse", n: "Círculo", k: "o" }, { id: "rombo", n: "Rombo", k: "d" }, { id: "triangulo", n: "Triángulo", k: "g" },
    { id: "borrador", n: "Borrador (borra trazos, líneas y flechas)", k: "e" },
  ];
  const TOOL_SVG = {
    mano: "M5 3l13 7-6 1.5L9 18z", pincel: "M4 20c3 0 4-1.5 4-3.5S9.5 13 11 13s3 1.5 3 3M14 16L20 4", resaltador: "M5 19h7M9 15l8-11 3 2-8 11-4 1z",
    linea: "M4 20L20 4", flecha: "M4 20L20 4M11 4h9v9", rect: "M4 6h16v12H4z", elipse: "M12 5c4.5 0 8 3 8 7s-3.5 7-8 7-8-3-8-7 3.5-7 8-7z",
    rombo: "M12 3l9 9-9 9-9-9z", triangulo: "M12 4l9 16H3z", borrador: "M8 20h12M5 15l9-9 5 5-7 7H8z",
  };
  const ToolIco = ({ id }) => html`<svg class="tool-ico" viewBox="0 0 24 24" aria-hidden="true"><path d=${TOOL_SVG[id]} /></svg>`;
  const r1 = (v) => Math.round(v * 10) / 10;
  // Trazo suave: curvas por los puntos medios.
  function pathD(pts) {
    if (!pts.length) return "";
    if (pts.length < 3) { const a = pts[0], b = pts[1] || [a[0] + 0.01, a[1]]; return `M${a[0]} ${a[1]} L${b[0]} ${b[1]}`; }
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) d += ` Q${pts[i][0]} ${pts[i][1]} ${(pts[i][0] + pts[i + 1][0]) / 2} ${(pts[i][1] + pts[i + 1][1]) / 2}`;
    const l = pts[pts.length - 1];
    return d + ` L${l[0]} ${l[1]}`;
  }
  const headLen = (s) => Math.max(12, s * 3.2);
  function arrowHead(a, b, s) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L0 = headLen(s), k = 0.45;
    const p1 = [b[0] - L0 * Math.cos(ang - k), b[1] - L0 * Math.sin(ang - k)], p2 = [b[0] - L0 * Math.cos(ang + k), b[1] - L0 * Math.sin(ang + k)];
    return `M${p1[0]} ${p1[1]} L${b[0]} ${b[1]} L${p2[0]} ${p2[1]}`;
  }
  function shapeSvg(k, w, h, s) {
    const i = s / 2 + 1;
    if (k === "elipse") return html`<ellipse cx=${w / 2} cy=${h / 2} rx=${Math.max(1, w / 2 - i)} ry=${Math.max(1, h / 2 - i)} />`;
    if (k === "rombo") return html`<polygon points=${`${w / 2},${i} ${w - i},${h / 2} ${w / 2},${h - i} ${i},${h / 2}`} />`;
    if (k === "triangulo") return html`<polygon points=${`${w / 2},${i} ${w - i},${h - i} ${i},${h - i}`} />`;
    if (k === "rrect") return html`<rect x=${i} y=${i} width=${Math.max(1, w - 2 * i)} height=${Math.max(1, h - 2 * i)} rx=${Math.min(w, h) * 0.12} />`;
    if (k === "paralelogramo") return html`<polygon points=${`${w * 0.2},${i} ${w - i},${i} ${w * 0.8},${h - i} ${i},${h - i}`} />`;
    if (k === "rect0") return html`<rect x=${i} y=${i} width=${Math.max(1, w - 2 * i)} height=${Math.max(1, h - 2 * i)} />`;
    return html`<rect x=${i} y=${i} width=${Math.max(1, w - 2 * i)} height=${Math.max(1, h - 2 * i)} rx="8" />`;
  }
  const dashOf = (f, s) => (f.d ? `${s * 2.6} ${s * 2}` : null);
  // Trazos, líneas y flechas: los puntos se guardan relativos a su caja y se escalan al cambiar el tamaño.
  function Dibujo({ it }) {
    const f = it.forma || {}, w = it.w || 1, h = it.h || 1, s = f.s || 4;
    const sx = w / (f.vw || w), sy = h / (f.vh || h);
    const pts = (f.pts || []).map(([x, y]) => [x * sx, y * sy]);
    if (!pts.length) return null;
    // Líneas y flechas: dos puntos (recta) o varios (con codos o curva, como las traídas de Miro).
    const d = it.tipo === "trazo" ? pathD(pts) : "M" + pts.map((q0) => q0[0] + " " + q0[1]).join(" L");
    const st = { stroke: inkOf(f.c), strokeWidth: s, opacity: f.o || 1 };
    return html`<svg class="bi-svg" width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`}>
      <path class="hit" d=${d} />
      <path class="ink" d=${d} style=${st} stroke-dasharray=${dashOf(f, s)} />
      ${it.tipo === "flecha" && pts.length > 1 && html`<path class="ink" d=${arrowHead(pts[pts.length - 2], pts[pts.length - 1], s)} style=${st} />`}
      ${it.tipo === "flecha" && f.ambos && pts.length > 1 && html`<path class="ink" d=${arrowHead(pts[1], pts[0], s)} style=${st} />`}
      ${it.tipo !== "trazo" && it.texto && (() => { const m = pts[Math.floor((pts.length - 1) / 2)], n = pts[Math.ceil((pts.length - 1) / 2)]; const fs = (f.st && f.st.fs) || 14;
        return html`<text class="ink-cap" x=${(m[0] + n[0]) / 2} y=${(m[1] + n[1]) / 2} font-size=${fs} text-anchor="middle" dominant-baseline="middle" fill=${(f.st && f.st.col) || "#1a1a1a"}>${it.texto}</text>`; })()}
    </svg>`;
  }
  // Lo que se está dibujando, en coordenadas del lienzo.
  function Borrador({ d }) {
    if (!d || !d.pts.length) return null;
    const { kind, pts, st } = d;
    const sty = { stroke: inkOf(st.c), strokeWidth: st.s, opacity: st.o || 1, fill: st.f ? inkOf(st.c) : "none", fillOpacity: st.f ? 0.15 : 0 };
    let body;
    if (FORMAS[kind]) {
      const [a, b] = [pts[0], pts[pts.length - 1]];
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
      body = html`<g transform=${`translate(${x} ${y})`} style=${sty} stroke-dasharray=${dashOf(st, st.s)}>${shapeSvg(kind, w, h, st.s)}</g>`;
    } else {
      const dd = kind === "pincel" || kind === "resaltador" ? pathD(pts) : `M${pts[0][0]} ${pts[0][1]} L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}`;
      body = html`<path class="ink" d=${dd} style=${{ ...sty, fill: "none" }} stroke-dasharray=${dashOf(st, st.s)} />
        ${kind === "flecha" && pts.length > 1 && html`<path class="ink" d=${arrowHead(pts[0], pts[pts.length - 1], st.s)} style=${{ ...sty, fill: "none" }} />`}`;
    }
    return html`<svg class="board-draft" width="1" height="1">${body}</svg>`;
  }

  function Tablero({ lib, edit }) {
    const s = L.useStore();
    const items = s.libretaItems.filter((i) => i.libreta === lib.id);
    const view = useRef(null);
    const [cam, setCam] = useState(() => { try { return JSON.parse(localStorage.getItem("lap-tablero-" + lib.id)) || { x: 40, y: 40, z: 1 }; } catch (e) { return { x: 40, y: 40, z: 1 }; } });
    const [sel, setSel] = useState("");
    const [editId, setEditId] = useState("");
    const [live, setLive] = useState({}); // posiciones mientras se arrastra
    const [color, setColor] = useState("amarillo");
    const [tool, setTool] = useState("mano");
    const [ink, setInk] = useState("tinta");
    const [grosor, setGrosor] = useState(4);
    const [rayas, setRayas] = useState(false);
    const [relleno, setRelleno] = useState(false);
    const [draft, setDraft] = useState(null);
    const [iconos, setIconos] = useState(false);
    const [celda, setCelda] = useState(null); // { id, r, c } de la tabla seleccionada
    const camRef = useRef(cam); camRef.current = cam;
    useEffect(() => { try { localStorage.setItem("lap-tablero-" + lib.id, JSON.stringify(cam)); } catch (e) { /* sin espacio */ } }, [cam]);
    const maxZ = () => items.reduce((m, i) => Math.max(m, i.z || 0), 0);
    const minZ = () => items.reduce((m, i) => Math.min(m, i.z || 0), 0);
    const center = () => {
      const r = view.current.getBoundingClientRect(), c = camRef.current;
      return { x: Math.round((r.width / 2 - c.x) / c.z), y: Math.round((r.height / 2 - c.y) / c.z) };
    };
    const toWorld = (e) => { const r = view.current.getBoundingClientRect(), c = camRef.current; return [(e.clientX - r.left - c.x) / c.z, (e.clientY - r.top - c.y) / c.z]; };
    const create = async (tipo, extra = {}) => {
      const c = center(), d = DEF[tipo];
      const rec = await act().save("libreta_items", null, { libreta: lib.id, tipo, texto: tipo === "marco" ? "Marco" : "", by: L.state.me.id,
        x: c.x - d.w / 2, y: c.y - d.h / 2, w: d.w, h: d.h, z: tipo === "marco" ? 1 : maxZ() + 1, color: tipo === "nota" ? color : tipo === "texto" && ink !== "tinta" ? ink : "", ...extra });
      if (rec) { setTool("mano"); setSel(rec.id); if (tipo === "tabla") setCelda({ id: rec.id, r: 0, c: 0 }); else if (tipo !== "imagen" && tipo !== "enlace" && tipo !== "icono") setEditId(rec.id); }
    };
    const addImage = async (file, at) => {
      const c = at || center();
      const img = await compressImage(file);
      let w = 320, h = 240;
      try { const b = await createImageBitmap(img); const k = Math.min(1, 420 / Math.max(b.width, b.height)); w = Math.round(b.width * k); h = Math.round(b.height * k); } catch (e) { /* tamaño por defecto */ }
      const fd = new FormData();
      Object.entries({ libreta: lib.id, tipo: "imagen", texto: "", by: L.state.me.id, x: c.x - w / 2, y: c.y - h / 2, w, h, z: maxZ() + 1 }).forEach(([k, v]) => fd.append(k, v));
      fd.append("imagen", img);
      const rec = await act().save("libreta_items", null, fd);
      if (rec) setSel(rec.id);
    };
    const selItem = items.find((i) => i.id === sel);
    const conEstilo = selItem && (DIBUJO.has(selItem.tipo) || selItem.tipo === "forma");
    // Cambiar color, grosor, rayas o relleno: si hay un dibujo seleccionado, se le aplica.
    const estilo = (patch) => {
      if (patch.c !== undefined) setInk(patch.c);
      if (patch.s !== undefined) setGrosor(patch.s);
      if (patch.d !== undefined) setRayas(patch.d);
      if (patch.f !== undefined) setRelleno(patch.f);
      if (!selItem) return;
      if (conEstilo) act().save("libreta_items", selItem.id, { forma: { ...(selItem.forma || {}), ...patch } });
      else if (patch.c !== undefined && (selItem.tipo === "texto" || selItem.tipo === "anotacion")) act().save("libreta_items", selItem.id, { color: patch.c === "tinta" ? "" : patch.c });
    };
    const curStyle = (kind) => ({ c: ink, s: kind === "resaltador" ? Math.max(12, grosor * 3) : grosor, d: kind === "resaltador" ? false : rayas, o: kind === "resaltador" ? 0.38 : 1, f: relleno });
    // Terminar un dibujo: se guarda con su caja y los puntos relativos a ella.
    const terminar = async (kind, pts, st) => {
      if (!pts.length) return;
      if (FORMAS[kind]) {
        const [a, b] = [pts[0], pts[pts.length - 1]];
        let x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
        if (w < 8 && h < 8) { w = DEF.forma.w; h = DEF.forma.h; x = a[0] - w / 2; y = a[1] - h / 2; }
        const rec = await act().save("libreta_items", null, { libreta: lib.id, tipo: "forma", texto: "", by: L.state.me.id, x: Math.round(x), y: Math.round(y), w: Math.round(Math.max(w, 10)), h: Math.round(Math.max(h, 10)), z: maxZ() + 1,
          forma: { k: kind, c: st.c, s: st.s, d: st.d, f: st.f } });
        if (rec) { setTool("mano"); setSel(rec.id); }
        return;
      }
      const tipo = kind === "pincel" || kind === "resaltador" ? "trazo" : kind;
      let p = tipo === "trazo" ? pts : [pts[0], pts[pts.length - 1]];
      if (tipo !== "trazo" && Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) < 6) return;
      if (p.length === 1) p = [p[0], [p[0][0] + 0.1, p[0][1]]];
      const pad = st.s / 2 + 4 + (tipo === "flecha" ? headLen(st.s) : 0);
      const xs = p.map((q0) => q0[0]), ys = p.map((q0) => q0[1]);
      const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
      const w = r1(Math.max(...xs) + pad - x0), h = r1(Math.max(...ys) + pad - y0);
      const rel = p.map(([x, y]) => [r1(x - x0), r1(y - y0)]);
      const rec = await act().save("libreta_items", null, { libreta: lib.id, tipo, texto: "", by: L.state.me.id, x: r1(x0), y: r1(y0), w, h, z: maxZ() + 1,
        forma: { pts: rel, vw: w, vh: h, c: st.c, s: st.s, d: st.d, o: st.o } });
      if (rec && tipo !== "trazo") { setTool("mano"); setSel(rec.id); }
    };
    const borrarEn = (ev, hechos) => {
      for (const el of document.elementsFromPoint(ev.clientX, ev.clientY)) {
        const b = el.closest && el.closest("[data-bid]");
        if (!b || hechos.has(b.dataset.bid)) continue;
        if (DIBUJO.has(b.dataset.tipo) && el.classList.contains("hit")) { hechos.add(b.dataset.bid); act().remove("libreta_items", b.dataset.bid); }
      }
    };
    // Dibujar sobre el lienzo con la herramienta elegida.
    const onDrawDown = (e) => {
      if (e.button === 1) { onBgDown(e); return; }
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      try { window.getSelection().removeAllRanges(); } catch (er) { /* nada */ }
      setSel(""); setEditId(""); setIconos(false);
      const kind = tool;
      if (kind === "borrador") {
        const hechos = new Set();
        borrarEn(e, hechos);
        const move = (ev) => borrarEn(ev, hechos);
        const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
        window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
        return;
      }
      const st = curStyle(kind);
      const p0 = toWorld(e);
      let pts = [p0];
      setDraft({ kind, pts, st });
      const move = (ev) => {
        let p = toWorld(ev);
        if (kind === "pincel" || kind === "resaltador") {
          const l = pts[pts.length - 1];
          if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2 / camRef.current.z) return;
          pts = [...pts, p];
        } else {
          if (ev.shiftKey) {
            const dx = p[0] - p0[0], dy = p[1] - p0[1];
            if (FORMAS[kind]) { const m = Math.max(Math.abs(dx), Math.abs(dy)); p = [p0[0] + Math.sign(dx || 1) * m, p0[1] + Math.sign(dy || 1) * m]; }
            else { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(dx, dy); p = [p0[0] + Math.cos(a) * len, p0[1] + Math.sin(a) * len]; }
          }
          pts = [p0, p];
        }
        setDraft({ kind, pts, st });
      };
      const up = () => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
        setDraft(null);
        terminar(kind, pts, st);
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    };
    const duplicar = async () => {
      if (!selItem || selItem.tipo === "imagen") return;
      const { id, created, updated, collectionId, collectionName, expand, imagen, ...rest } = selItem;
      const rec = await act().save("libreta_items", null, { ...rest, by: L.state.me.id, x: (selItem.x || 0) + 24, y: (selItem.y || 0) + 24, z: selItem.tipo === "marco" ? selItem.z : maxZ() + 1 });
      if (rec) setSel(rec.id);
    };
    // Pegar imágenes o enlaces, y soltar archivos sobre el tablero.
    useEffect(() => {
      if (!edit) return undefined;
      const onPaste = async (e) => {
        if (e.target && /textarea|input/i.test(e.target.tagName)) return;
        const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith("image/"));
        if (f && selItem && selItem.tipo === "imagen" && !selItem.imagen) { e.preventDefault(); llenarImagen(selItem, f); return; }
        if (selItem && selItem.tipo === "tabla") {
          const cl = celda && celda.id === selItem.id ? celda : { r: 0, c: 0 };
          if (f) { e.preventDefault(); L_TABLA.imagen(selItem, cl.r, cl.c, f); return; }
          const tx = (e.clipboardData && e.clipboardData.getData("text")) || "";
          if (tx.trim()) { e.preventDefault(); L_TABLA.pegarTexto(selItem, cl.r, cl.c, tx); return; }
        }
        if (f) { e.preventDefault(); addImage(f); return; }
        const t = (e.clipboardData && e.clipboardData.getData("text")) || "";
        if (/^https?:\/\/\S+$/.test(t.trim())) { e.preventDefault(); create("enlace", { url: t.trim() }); }
        else if (t.trim()) { e.preventDefault(); create("nota", { texto: t.trim().slice(0, 2000) }); }
      };
      document.addEventListener("paste", onPaste);
      return () => document.removeEventListener("paste", onPaste);
    }, [edit, items.length, color, ink, sel, celda]);
    useEffect(() => {
      const onKey = (e) => {
        if (!edit || editId) return;
        if (e.target && (e.target.isContentEditable || /textarea|input|select/i.test(e.target.tagName))) return;
        if (document.querySelector(".sheet-wrap, .sheet")) return;
        const st0 = items.find((i) => i.id === sel);
        if (st0 && st0.tipo === "tabla" && celda && celda.id === sel && (e.key === "Delete" || e.key === "Backspace")) {
          e.preventDefault(); const k = celda.r + "-" + celda.c, cel = tablaDe(st0).celdas[k] || {};
          if (cel.img) L_TABLA.quitarImagen(st0, celda.r, celda.c); else L_TABLA.texto(st0, celda.r, celda.c, "");
          return;
        }
        if (sel && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); act().remove("libreta_items", sel); setSel(""); return; }
        if (sel && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicar(); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === "Escape") { setTool("mano"); setSel(""); setIconos(false); return; }
        const t = TOOLS.find((x) => x.k === e.key.toLowerCase());
        if (t) { e.preventDefault(); setTool(t.id); if (t.id !== "mano") setSel(""); }
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, [sel, editId, edit, items.length, celda]);
    // Zoom con la rueda, alrededor del mouse.
    const onWheel = (e) => {
      e.preventDefault();
      const r = view.current.getBoundingClientRect();
      const c = camRef.current;
      if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { setCam({ ...c, x: c.x - e.deltaX }); return; }
      const z = Math.max(ZMIN, Math.min(3, c.z * Math.exp(-e.deltaY * 0.0015)));
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      setCam({ z, x: mx - ((mx - c.x) / c.z) * z, y: my - ((my - c.y) / c.z) * z });
    };
    useEffect(() => {
      const v = view.current;
      v.addEventListener("wheel", onWheel, { passive: false });
      return () => v.removeEventListener("wheel", onWheel);
    }, []);
    // Mover el lienzo arrastrando el fondo.
    const onBgDown = (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      setSel(""); setEditId(""); setIconos(false);
      const start = { x: e.clientX, y: e.clientY, cx: camRef.current.x, cy: camRef.current.y };
      const move = (ev) => setCam({ ...camRef.current, x: start.cx + ev.clientX - start.x, y: start.cy + ev.clientY - start.y });
      const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    };
    // Mover o cambiar el tamaño de un elemento.
    const startDrag = (e, it, mode) => {
      if (!edit || e.button !== 0) return;
      e.stopPropagation();
      setSel(it.id); setIconos(false);
      if (editId === it.id && mode === "move") return;
      const z = camRef.current.z;
      const fino = DIBUJO.has(it.tipo) || it.tipo === "icono" || it.tipo === "forma";
      const mw = fino ? 10 : 60, mh = fino ? 10 : 40;
      const st = { x: e.clientX, y: e.clientY, ix: it.x || 0, iy: it.y || 0, w: it.w || 200, h: it.h || 150 };
      let moved = false;
      const calc = (ev) => {
        const dx = (ev.clientX - st.x) / z, dy = (ev.clientY - st.y) / z;
        if (mode === "move") return { x: Math.round(st.ix + dx), y: Math.round(st.iy + dy) };
        if (it.tipo === "icono") { const k = Math.max(mw, Math.round(Math.max(st.w + dx, st.h + dy))); return { w: k, h: k }; }
        return { w: Math.max(mw, Math.round(st.w + dx)), h: Math.max(mh, Math.round(st.h + dy)) };
      };
      const move = (ev) => {
        if (Math.abs(ev.clientX - st.x) + Math.abs(ev.clientY - st.y) > 2) moved = true;
        setLive((l) => ({ ...l, [it.id]: calc(ev) }));
      };
      const up = (ev) => {
        window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
        const patch = calc(ev);
        // ¿Se soltó una imagen o un texto sobre la celda de una tabla? Pasa a la celda.
        if (moved && mode === "move" && ["imagen", "texto", "nota", "anotacion", "forma"].includes(it.tipo)) {
          const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el.dataset && el.dataset.celda && el.closest("[data-bid]") && el.closest("[data-bid]").dataset.bid !== it.id);
          const tb = hit && items.find((x) => x.id === hit.closest("[data-bid]").dataset.bid);
          if (tb) {
            const [r, c] = hit.dataset.celda.split("-").map(Number);
            soltarEnCelda(tb, r, c, it).then((ok) => { setLive((l) => { const n = { ...l }; delete n[it.id]; return n; }); if (ok) { setSel(tb.id); setCelda({ id: tb.id, r, c }); } else act().save("libreta_items", it.id, patch); });
            return;
          }
        }
        if (moved) {
          if (it.tipo !== "marco" && mode === "move") patch.z = Math.max(it.z || 0, maxZ() + 1);
          act().save("libreta_items", it.id, patch).finally(() => setLive((l) => { const n = { ...l }; delete n[it.id]; return n; }));
        } else setLive((l) => { const n = { ...l }; delete n[it.id]; return n; });
      };
      window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    };
    const onDropFiles = (e) => {
      if (!edit) return;
      e.preventDefault();
      const files = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter((f) => f.type.startsWith("image/"));
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((el) => el.dataset && el.dataset.celda);
      const tb = hit && items.find((x) => x.id === hit.closest("[data-bid]").dataset.bid);
      if (tb && files.length) { const [rr, cc] = hit.dataset.celda.split("-").map(Number); L_TABLA.imagen(tb, rr, cc, files[0]); return; }
      const r = view.current.getBoundingClientRect(), c = camRef.current;
      files.forEach((f, i) => addImage(f, { x: Math.round((e.clientX - r.left - c.x) / c.z) + i * 30, y: Math.round((e.clientY - r.top - c.y) / c.z) + i * 30 }));
    };
    const fit = () => {
      if (!items.length) { setCam({ x: 40, y: 40, z: 1 }); return; }
      const r = view.current.getBoundingClientRect();
      const n = (v) => (Number.isFinite(+v) ? +v : 0);
      // Con muchos elementos, uno suelto muy lejos no deja todo diminuto: se encuadra el 96 % central.
      const cuant = (arr, k) => { const v = [...arr].sort((a, c) => a - c); return v[Math.min(v.length - 1, Math.max(0, Math.round((v.length - 1) * k)))]; };
      const corte = items.length > 25 ? 0.02 : 0;
      const x0 = cuant(items.map((i) => n(i.x)), corte), y0 = cuant(items.map((i) => n(i.y)), corte);
      const x1 = cuant(items.map((i) => n(i.x) + n(i.w)), 1 - corte), y1 = cuant(items.map((i) => n(i.y) + n(i.h)), 1 - corte);
      const z = Math.max(ZMIN, Math.min(1.5, Math.min((r.width - 80) / (x1 - x0 || 1), (r.height - 80) / (y1 - y0 || 1))));
      setCam({ z, x: 40 - x0 * z + (r.width - 80 - (x1 - x0) * z) / 2, y: 40 - y0 * z + (r.height - 80 - (y1 - y0) * z) / 2 });
    };
    const zoomBy = (k) => { const r = view.current.getBoundingClientRect(), c = camRef.current; const z = Math.max(ZMIN, Math.min(3, c.z * k)); const mx = r.width / 2, my = r.height / 2; setCam({ z, x: mx - ((mx - c.x) / c.z) * z, y: my - ((my - c.y) / c.z) * z }); };
    const sorted = [...items].sort((a, b) => (a.z || 0) - (b.z || 0));
    // Lo que muestran los controles de estilo: el del dibujo seleccionado, o el actual.
    const fs = conEstilo ? selItem.forma || {} : null;
    const vInk = fs ? fs.c || "tinta" : selItem && (selItem.tipo === "texto" || selItem.tipo === "anotacion") ? selItem.color || "tinta" : ink;
    const vGrosor = fs ? fs.s || 4 : grosor, vRayas = fs ? !!fs.d : rayas, vRelleno = fs ? !!fs.f : relleno;
    const draw = edit && tool !== "mano";
    return html`<div class="board-wrap">
      ${edit && html`<div class="board-tools glass">
        <div class="tool-group" role="group" aria-label="Herramientas">
          ${TOOLS.map((t) => html`<button type="button" key=${t.id} class="tool-btn" aria-pressed=${tool === t.id} title=${t.n + " (" + t.k.toUpperCase() + ")"} aria-label=${t.n}
            onClick=${() => { setTool(t.id); if (t.id !== "mano") setSel(""); setIconos(false); }}><${ToolIco} id=${t.id} /></button>`)}
        </div>
        <span class="sep"></span>
        <span class="swatches ink" role="group" aria-label="Color de tinta">${INK.map((c) => html`<button type="button" key=${c.id} class="swatch" aria-pressed=${vInk === c.id} title=${c.n} aria-label=${c.n} style=${{ background: c.c }} onClick=${() => estilo({ c: c.id })}></button>`)}</span>
        <span class="tool-group" role="group" aria-label="Grosor">
          ${GROSORES.map((g) => html`<button type="button" key=${g.s} class="tool-btn" aria-pressed=${vGrosor === g.s} title=${g.n} aria-label=${"Grosor " + g.n.toLowerCase()} onClick=${() => estilo({ s: g.s })}><span class="grosor" style=${{ height: Math.min(g.s, 10) + "px" }}></span></button>`)}
        </span>
        <button type="button" class="tool-btn" aria-pressed=${vRayas} title="Línea punteada (a rayas)" aria-label="Línea punteada" onClick=${() => estilo({ d: !vRayas })}><svg class="tool-ico" viewBox="0 0 24 24"><path d="M3 12h4M10 12h4M17 12h4" /></svg></button>
        <button type="button" class="tool-btn" aria-pressed=${vRelleno} title="Relleno de las formas" aria-label="Relleno de las formas" onClick=${() => estilo({ f: !vRelleno })}><svg class="tool-ico" viewBox="0 0 24 24"><path d="M4 6h16v12H4z" style=${{ fill: "currentColor", fillOpacity: vRelleno ? 0.45 : 0 }} /></svg></button>
        ${selItem && selItem.tipo === "flecha" && html`<button type="button" class="tool-btn" aria-pressed=${!!(selItem.forma || {}).ambos} title="Punta en los dos extremos" aria-label="Punta en los dos extremos" onClick=${() => estilo({ ambos: !(selItem.forma || {}).ambos })}><svg class="tool-ico" viewBox="0 0 24 24"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" /></svg></button>`}
        <span class="sep"></span>
        <button type="button" class="btn sm" onClick=${() => create("nota")} title="Nota adhesiva"><span class="swatch" style=${{ background: colorOf(color) }}></span> Nota</button>
        <span class="swatches">${NOTE_COLORS.map((c) => html`<button type="button" key=${c.id} class="swatch" aria-pressed=${color === c.id} title=${"Nota " + c.id} style=${{ background: c.c }} onClick=${() => { setColor(c.id); if (selItem && selItem.tipo === "nota") act().save("libreta_items", selItem.id, { color: c.id }); }}></button>`)}</span>
        <button type="button" class="btn sm" onClick=${() => create("texto")} title="Texto (T)">Texto</button>
        <button type="button" class="btn sm" onClick=${() => create("anotacion")} title="Anotación con tu nombre y la fecha"><${Icon} name="chat" /> Anotación</button>
        <span class="icon-pick">
          <button type="button" class="btn sm" aria-expanded=${iconos} onClick=${() => setIconos(!iconos)}>☺ Iconos</button>
          ${iconos && html`<div class="icon-pop glass" role="menu">${ICONOS.map((ic) => html`<button type="button" key=${ic} role="menuitem" onClick=${() => { setIconos(false); create("icono", { texto: ic }); }}>${ic}</button>`)}</div>`}
        </span>
        <button type="button" class="btn sm" onClick=${async () => { const f = await pickFile(); if (f) addImage(f); }}><${Icon} name="image" /> Imagen</button>
        <button type="button" class="btn sm" onClick=${() => create("enlace")}><${Icon} name="link" /> Enlace</button>
        <button type="button" class="btn sm" onClick=${() => create("marco")}>Marco</button>
        <button type="button" class="btn sm" title="Tabla con texto e imágenes en las celdas" onClick=${() => create("tabla", { forma: { cols: [1, 1, 1, 1], rows: [1, 1, 1], head: true, celdas: {} } })}>Tabla</button>
        ${selItem && selItem.tipo === "tabla" && (() => { const cl = celda && celda.id === selItem.id ? celda : { r: 0, c: 0 }; const tt = tablaDe(selItem); const cel = tt.celdas[cl.r + "-" + cl.c] || {};
          return html`<span class="sep"></span><span class="muted tabla-pos">Fila ${cl.r + 1} · Col ${cl.c + 1}</span>
          <button type="button" class="btn sm ghost" onClick=${() => L_TABLA.fila(selItem, cl.r)} title="Agregar una fila debajo">＋ Fila</button>
          <button type="button" class="btn sm ghost" onClick=${() => L_TABLA.columna(selItem, cl.c)} title="Agregar una columna a la derecha">＋ Columna</button>
          <button type="button" class="btn sm ghost" disabled=${tt.rows.length < 2} onClick=${() => L_TABLA.fila(selItem, cl.r, true)}>− Fila</button>
          <button type="button" class="btn sm ghost" disabled=${tt.cols.length < 2} onClick=${() => L_TABLA.columna(selItem, cl.c, true)}>− Columna</button>
          <button type="button" class="btn sm ghost" onClick=${async () => { const f = await pickFile(); if (f) L_TABLA.imagen(selItem, cl.r, cl.c, f); }}><${Icon} name="image" /> Imagen en la celda</button>
          ${cel.img && html`<button type="button" class="btn sm ghost" onClick=${() => L_TABLA.quitarImagen(selItem, cl.r, cl.c)}>Quitar imagen</button>`}
          <button type="button" class="btn sm ghost" aria-pressed=${tt.head} onClick=${() => guardarTabla(selItem, { head: !tt.head })}>Encabezado</button>`; })()}
        ${selItem && html`<span class="sep"></span>
          ${selItem.tipo !== "imagen" && html`<button type="button" class="btn sm ghost" onClick=${duplicar} title="Duplicar (Ctrl+D)"><${Icon} name="copy" /> Duplicar</button>`}
          ${selItem.tipo !== "marco" && html`<button type="button" class="btn sm ghost" onClick=${() => act().save("libreta_items", selItem.id, { z: maxZ() + 1 })} title="Traer al frente">Al frente</button>
          <button type="button" class="btn sm ghost" onClick=${() => act().save("libreta_items", selItem.id, { z: minZ() - 1 })} title="Enviar atrás">Atrás</button>`}
          <button type="button" class="btn sm ghost danger" onClick=${() => { act().remove("libreta_items", selItem.id); setSel(""); }}><${Icon} name="trash" /> Borrar</button>`}
        <span class="spacer"></span>
        <button type="button" class="btn sm ghost" onClick=${() => zoomBy(1 / 1.2)} aria-label="Alejar">−</button>
        <span class="mono zoom-pct">${Math.round(cam.z * 100)}%</span>
        <button type="button" class="btn sm ghost" onClick=${() => zoomBy(1.2)} aria-label="Acercar">+</button>
        <button type="button" class="btn sm ghost" onClick=${fit}>Ver todo</button>
      </div>`}
      ${!edit && html`<div class="board-tools glass"><span class="spacer"></span>
        <button type="button" class="btn sm ghost" onClick=${() => zoomBy(1 / 1.2)} aria-label="Alejar">−</button>
        <span class="mono zoom-pct">${Math.round(cam.z * 100)}%</span>
        <button type="button" class="btn sm ghost" onClick=${() => zoomBy(1.2)} aria-label="Acercar">+</button>
        <button type="button" class="btn sm ghost" onClick=${fit}>Ver todo</button></div>`}
      <div class=${L.cx("board-view", draw && "drawing", draw && "tool-" + tool)} ref=${view} onPointerDown=${onBgDown} onDragOver=${(e) => edit && e.preventDefault()} onDrop=${onDropFiles}
        style=${{ backgroundSize: `${24 * Math.max(cam.z, 0.25)}px ${24 * Math.max(cam.z, 0.25)}px`, backgroundPosition: `${cam.x}px ${cam.y}px` }}>
        <div class="board-world" style=${{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})` }}>
          ${sorted.map((it) => {
            const p = { ...it, ...(live[it.id] || {}) };
            return html`<${BoardItem} key=${it.id} it=${p} sel=${sel === it.id} editing=${editId === it.id} edit=${edit}
              onDown=${(e) => startDrag(e, it, "move")} onResize=${(e) => startDrag(e, it, "resize")}
              onEdit=${() => edit && setEditId(it.id)} onDone=${() => setEditId("")}
              celda=${celda && celda.id === it.id ? celda : null} onCelda=${(r, c) => { setSel(it.id); setCelda({ id: it.id, r, c }); }} />`;
          })}
          <${Borrador} d=${draft} />
        </div>
        ${draw && html`<div class="board-draw" onPointerDown=${onDrawDown} onMouseDown=${(e) => e.preventDefault()}></div>`}
        ${!items.length && !draft && html`<div class="board-empty"><b>Tablero vacío</b><span>${edit ? "Dibuja con el pincel, traza líneas y flechas, o agrega notas, formas, iconos e imágenes desde la barra. También puedes pegar (Ctrl+V) o soltar imágenes aquí." : "Todavía no hay nada aquí."}</span></div>`}
      </div>
      <p class="board-hint muted">${edit
        ? "Atajos: V seleccionar · P pincel · H resaltador · L línea · A flecha · R rectángulo · O círculo · E borrador · Mayús: recto o proporcional · Esc: volver a seleccionar · Rueda: acercar · Doble clic para escribir · Supr borra · Ctrl+D duplica"
        : "Rueda del mouse: acercar o alejar · Arrastra el fondo para moverte"}</p>
    </div>`;
  }

  /* ---------- tablas editables del tablero ---------- */
  // forma = { cols: [fracciones], rows: [fracciones], head: bool, celdas: { "f-c": { t, img } } }; las imágenes de las
  // celdas van en el campo «archivos» del elemento.
  const tablaDe = (it) => { const f = it.forma || {}; return { cols: f.cols && f.cols.length ? f.cols : [1, 1, 1], rows: f.rows && f.rows.length ? f.rows : [1, 1, 1], head: f.head !== false, celdas: f.celdas || {} }; };
  const guardarTabla = (it, cambios) => act().save("libreta_items", it.id, { forma: { ...(it.forma || {}), ...tablaDe(it), ...cambios } });
  // Insertar o quitar una fila/columna moviendo las celdas.
  function moverCeldas(celdas, eje, desde, delta) {
    const out = {};
    for (const [k, v] of Object.entries(celdas)) {
      let [r, c] = k.split("-").map(Number);
      const i = eje === "r" ? r : c;
      if (delta < 0 && i === desde) continue;
      if (i >= desde + (delta < 0 ? 1 : 0)) { if (eje === "r") r += delta; else c += delta; }
      out[r + "-" + c] = v;
    }
    return out;
  }
  const L_TABLA = {
    async fila(it, r, quitar) {
      const t = tablaDe(it);
      if (quitar) { if (t.rows.length < 2) return; const rows = t.rows.filter((_, i) => i !== r); await guardarTabla(it, { rows, celdas: moverCeldas(t.celdas, "r", r, -1) }); return act().save("libreta_items", it.id, { h: Math.max(40, Math.round((it.h || 200) * (1 - t.rows[r] / t.rows.reduce((a, b) => a + b, 0)))) }); }
      const prom = t.rows.reduce((a, b) => a + b, 0) / t.rows.length;
      const rows = [...t.rows.slice(0, r + 1), prom, ...t.rows.slice(r + 1)];
      await guardarTabla(it, { rows, celdas: moverCeldas(t.celdas, "r", r + 1, 1) });
      return act().save("libreta_items", it.id, { h: Math.round((it.h || 200) * (rows.reduce((a, b) => a + b, 0) / t.rows.reduce((a, b) => a + b, 0))) });
    },
    async columna(it, c, quitar) {
      const t = tablaDe(it);
      if (quitar) { if (t.cols.length < 2) return; const cols = t.cols.filter((_, i) => i !== c); await guardarTabla(it, { cols, celdas: moverCeldas(t.celdas, "c", c, -1) }); return act().save("libreta_items", it.id, { w: Math.max(60, Math.round((it.w || 400) * (1 - t.cols[c] / t.cols.reduce((a, b) => a + b, 0)))) }); }
      const prom = t.cols.reduce((a, b) => a + b, 0) / t.cols.length;
      const cols = [...t.cols.slice(0, c + 1), prom, ...t.cols.slice(c + 1)];
      await guardarTabla(it, { cols, celdas: moverCeldas(t.celdas, "c", c + 1, 1) });
      return act().save("libreta_items", it.id, { w: Math.round((it.w || 400) * (cols.reduce((a, b) => a + b, 0) / t.cols.reduce((a, b) => a + b, 0))) });
    },
    // Imagen en una celda: se sube al elemento y la celda la nombra (la anterior se borra).
    async imagen(it, r, c, file) {
      if (!file || !/^image\//.test(file.type)) return;
      const antes = new Set(it.archivos || []);
      const fd = new FormData();
      fd.append("archivos+", await compressImage(file, 2400));
      const viejo = (tablaDe(it).celdas[r + "-" + c] || {}).img;
      if (viejo) fd.append("archivos-", viejo);
      const rec = await act().save("libreta_items", it.id, fd);
      if (!rec) return;
      const nombre = (rec.archivos || []).find((x) => !antes.has(x));
      const t = tablaDe(rec);
      return act().save("libreta_items", it.id, { forma: { ...(rec.forma || {}), ...t, celdas: { ...t.celdas, [r + "-" + c]: { ...(t.celdas[r + "-" + c] || {}), img: nombre } } } });
    },
    async quitarImagen(it, r, c) {
      const t = tablaDe(it), k = r + "-" + c, cel = t.celdas[k] || {};
      if (!cel.img) return;
      const fd = new FormData(); fd.append("archivos-", cel.img);
      await act().save("libreta_items", it.id, fd);
      const { img, ...resto } = cel;
      return guardarTabla(L.state.libretaItems.find((x) => x.id === it.id) || it, { celdas: { ...t.celdas, [k]: resto } });
    },
    texto(it, r, c, t0) { const t = tablaDe(it), k = r + "-" + c; return guardarTabla(it, { celdas: { ...t.celdas, [k]: { ...(t.celdas[k] || {}), t: t0 } } }); },
    // Pegar texto copiado de Excel, Google Sheets o Miro (columnas con tabulador, filas con salto de línea).
    async pegarTexto(it, r0, c0, txt) {
      const filas = String(txt).replace(/\r/g, "").replace(/\n$/, "").split("\n").map((l) => l.split("\t"));
      const t = tablaDe(it);
      const rows = [...t.rows], cols = [...t.cols];
      const need = r0 + filas.length, needC = c0 + Math.max(...filas.map((f) => f.length));
      while (rows.length < need) rows.push(rows.reduce((a, b) => a + b, 0) / rows.length);
      while (cols.length < needC) cols.push(cols.reduce((a, b) => a + b, 0) / cols.length);
      const celdas = { ...t.celdas };
      filas.forEach((f, i) => f.forEach((v, j) => { const k = (r0 + i) + "-" + (c0 + j); celdas[k] = { ...(celdas[k] || {}), t: v.trim() }; }));
      const w = Math.round((it.w || 400) * (cols.reduce((a, b) => a + b, 0) / t.cols.reduce((a, b) => a + b, 0)));
      const h = Math.round((it.h || 200) * (rows.reduce((a, b) => a + b, 0) / t.rows.reduce((a, b) => a + b, 0)));
      return act().save("libreta_items", it.id, { w, h, forma: { ...(it.forma || {}), ...t, rows, cols, celdas } });
    },
  };
  // Pasa a una celda un elemento del tablero que se soltó encima (imagen o texto), y lo quita del tablero.
  async function soltarEnCelda(tabla, r, c, item) {
    if (item.tipo === "imagen" && item.imagen) {
      const blob = await fetch(L.pbFile(item, item.imagen)).then((x) => x.blob()).catch(() => null);
      if (!blob) return false;
      await L_TABLA.imagen(tabla, r, c, new File([blob], item.imagen, { type: blob.type || "image/jpeg" }));
    } else if (["texto", "nota", "anotacion", "forma"].includes(item.tipo) && String(item.texto || "").trim()) {
      const t = tablaDe(L.state.libretaItems.find((x) => x.id === tabla.id) || tabla), k = r + "-" + c, prev = (t.celdas[k] || {}).t;
      await L_TABLA.texto(L.state.libretaItems.find((x) => x.id === tabla.id) || tabla, r, c, prev ? prev + "\n" + item.texto : item.texto);
    } else return false;
    await act().remove("libreta_items", item.id);
    return true;
  }
  L.tablaTablero = { ...L_TABLA, soltarEnCelda };
  function TablaCeldas({ it, edit, sel, celda, onCelda, onEditar, onFin }) {
    const t = tablaDe(it);
    const [edita, setEdita] = useState(null); // "f-c"
    const [val, setVal] = useState("");
    const [cols, setCols] = useState(null); // mientras se arrastra un borde
    const [rows, setRows] = useState(null);
    const caja = useRef(null);
    const cs = cols || t.cols, rs = rows || t.rows;
    const fin = (guardar) => { if (guardar && edita) { const [r, c] = edita.split("-").map(Number); if (val !== ((t.celdas[edita] || {}).t || "")) L_TABLA.texto(it, r, c, val); } setEdita(null); onFin(); };
    const empezar = (r, c) => { if (!edit) return; const k = r + "-" + c; setEdita(k); setVal((t.celdas[k] || {}).t || ""); onCelda(r, c); onEditar(); };
    // Cambiar el ancho de una columna o el alto de una fila arrastrando su borde.
    const borde = (eje, i) => (e) => {
      e.stopPropagation(); e.preventDefault();
      const rect = caja.current.getBoundingClientRect();
      const arr = [...(eje === "c" ? t.cols : t.rows)], total = arr.reduce((a, b) => a + b, 0);
      const px = (eje === "c" ? rect.width : rect.height) / total, x0 = eje === "c" ? e.clientX : e.clientY;
      const a0 = arr[i], b0 = arr[i + 1];
      let ult = arr;
      const mv = (ev) => {
        const d = ((eje === "c" ? ev.clientX : ev.clientY) - x0) / px;
        const a = Math.max(total * 0.03, Math.min(a0 + b0 - total * 0.03, a0 + d));
        ult = arr.map((v, j) => (j === i ? a : j === i + 1 ? a0 + b0 - a : v));
        (eje === "c" ? setCols : setRows)(ult);
      };
      const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); guardarTabla(it, eje === "c" ? { cols: ult } : { rows: ult }).finally(() => { setCols(null); setRows(null); }); };
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    };
    const sumC = cs.reduce((a, b) => a + b, 0), sumR = rs.reduce((a, b) => a + b, 0);
    let accC = 0, accR = 0;
    return html`<div class="tabla" ref=${caja} style=${{ gridTemplateColumns: cs.map((v) => v + "fr").join(" "), gridTemplateRows: rs.map((v) => v + "fr").join(" ") }}>
      ${rs.map((_, r) => cs.map((_, c) => {
        const k = r + "-" + c, cel = t.celdas[k] || {}, on = sel && celda && celda.r === r && celda.c === c;
        return html`<div key=${k} class=${L.cx("tcel", t.head && r === 0 && "thead", on && "on")} data-celda=${k}
          onPointerDown=${(e) => { if (sel && edit) { e.stopPropagation(); onCelda(r, c); } }} onDblClick=${(e) => { e.stopPropagation(); empezar(r, c); }}>
          ${cel.img && html`<img src=${L.pbFile(it, cel.img, "480x0")} alt="" draggable="false" />`}
          ${edita === k ? html`<textarea class="tcel-edit" value=${val} autoFocus onInput=${(e) => setVal(e.target.value)} onBlur=${() => fin(true)} onPointerDown=${(e) => e.stopPropagation()}
              onKeyDown=${(e) => { e.stopPropagation(); if (e.key === "Escape") fin(false); if (e.key === "Tab") { e.preventDefault(); fin(true); const n = c + 1 < cs.length ? [r, c + 1] : r + 1 < rs.length ? [r + 1, 0] : null; if (n) setTimeout(() => empezar(n[0], n[1]), 0); } }}></textarea>`
            : cel.t && html`<span class="tcel-t">${cel.t}</span>`}
        </div>`;
      }))}
      ${edit && sel && cs.slice(0, -1).map((v, i) => { accC += v; return html`<span key=${"bc" + i} class="tborde-c" style=${{ left: (accC / sumC) * 100 + "%" }} onPointerDown=${borde("c", i)}></span>`; })}
      ${edit && sel && rs.slice(0, -1).map((v, i) => { accR += v; return html`<span key=${"br" + i} class="tborde-r" style=${{ top: (accR / sumR) * 100 + "%" }} onPointerDown=${borde("r", i)}></span>`; })}
    </div>`;
  }

  function BoardItem({ it, sel, editing, edit, onDown, onResize, onEdit, onDone, celda, onCelda }) {
    const [val, setVal] = useState(it.texto || "");
    useEffect(() => { if (!editing) setVal(it.texto || ""); }, [it.texto, editing]);
    const done = () => { if (val !== (it.texto || "")) act().save("libreta_items", it.id, { texto: val }); onDone(); };
    const dib = DIBUJO.has(it.tipo);
    // Estilo exacto (tablero traído de Miro): tamaño de letra, colores, alineación y rotación de cada elemento.
    const ex = (it.forma && it.forma.st) || null;
    const style = { left: (it.x || 0) + "px", top: (it.y || 0) + "px", width: (it.w || 200) + "px", height: (it.h || 150) + "px", zIndex: it.z || 0,
      background: it.tipo === "nota" ? colorOf(ex && ex.bg ? ex.bg : it.color) : null, color: (it.tipo === "texto" || it.tipo === "anotacion") && it.color ? inkOf(it.color) : null };
    const VA = { top: "flex-start", middle: "center", bottom: "flex-end" };
    const txtSt = ex ? { fontSize: ex.fs ? ex.fs + "px" : null, color: ex.col || null, textAlign: ex.ta || null, fontWeight: ex.fw || null, fontFamily: ex.ff || null, lineHeight: ex.lh || null } : null;
    if (ex) {
      if (ex.rot) { style.transform = "rotate(" + ex.rot + "deg)"; style.transformOrigin = "50% 50%"; }
      if (it.tipo === "texto") { Object.assign(style, txtSt); if (ex.bg) style.background = ex.bg; if (ex.nw) style.whiteSpace = "nowrap"; }
      if (it.tipo === "nota") { Object.assign(style, txtSt); style.padding = Math.max(4, Math.round((it.w || 200) * 0.06)) + "px"; style.display = "flex"; style.flexDirection = "column"; style.justifyContent = VA[ex.va] || "flex-start"; if (ex.col) style.color = ex.col; }
      if (it.tipo === "marco") { style.background = ex.bg || "#ffffff"; }
    }
    const text = editing
      ? html`<${MentionArea} cls="bi-edit" value=${val} onInput=${setVal} onBlur=${done} autoFocus=${true} onKeyDown=${(e) => { if (e.key === "Escape") e.target.blur(); e.stopPropagation(); }} placeholder="Escribe…" />`
      : html`<div class="bi-text">${val ? html`<${Rich} text=${val} />` : edit && it.tipo !== "forma" ? html`<span class="ph">Doble clic para escribir</span>` : ""}</div>`;
    let inner;
    if (dib) inner = html`<${Dibujo} it=${it} />`;
    else if (it.tipo === "forma") {
      const f = it.forma || {}, s = f.s || 4, col = inkOf(f.c);
      const relleno = ex && ex.bg ? { fill: ex.bg, fillOpacity: ex.fo == null ? 1 : ex.fo } : { fill: f.f ? col : "transparent", fillOpacity: f.f ? 0.15 : 0 };
      const sw = ex && ex.bw === 0 ? 0 : s;
      inner = html`<svg class="bi-svg" width=${it.w || 1} height=${it.h || 1}><g style=${{ stroke: sw ? col : "none", strokeWidth: sw, ...relleno }} stroke-dasharray=${dashOf(f, s)}>${shapeSvg(f.k, it.w || 1, it.h || 1, sw)}</g></svg>
        <div class="bi-forma-text" style=${ex ? { ...txtSt, inset: "6%", alignItems: VA[ex.va] || "center", justifyContent: ex.ta === "left" ? "flex-start" : ex.ta === "right" ? "flex-end" : "center" } : { color: f.c && f.c !== "blanco" ? col : null }}>${text}</div>`;
    } else if (it.tipo === "icono") inner = html`<span class="bi-icono" style=${{ fontSize: Math.round(Math.min(it.w || 72, it.h || 72) * 0.78) + "px" }}>${it.texto || "⭐"}</span>`;
    else if (it.tipo === "anotacion") {
      const u = q().user(it.by);
      const f = it.created ? new Date(String(it.created).replace(" ", "T")) : null;
      inner = html`<div class="bi-anot-head"><${L.Avatar} id=${it.by} /><b>${u ? u.name : "Alguien"}</b>${f && !isNaN(f) && html`<small>${f.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}</small>`}</div>${text}`;
    } else if (it.tipo === "imagen") inner = it.imagen ? html`<img src=${L.pbFile(it, it.imagen, (it.w || 0) <= 480 ? "480x0" : "")} alt="" draggable="false" />`
      : html`<div class="bi-hueco"><b>${it.texto || "Imagen"}</b>${edit && html`<span>Doble clic para elegir la imagen, o selecciónalo y pega con Ctrl+V.</span>`}</div>`;
    else if (it.tipo === "enlace") inner = html`<div class="bi-link">${edit && (editing || !it.url) ? html`<input value=${it.url || ""} placeholder="https://…" onPointerDown=${(e) => e.stopPropagation()} onChange=${(e) => act().save("libreta_items", it.id, { url: e.target.value.trim() })} onBlur=${onDone} />` : ""}
      ${/^https?:\/\//.test(it.url || "") && html`<a href=${it.url} target="_blank" rel="noopener" onPointerDown=${(e) => e.stopPropagation()}><${Icon} name="link" /><span><b>${(it.url || "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}</b><small>${(it.url || "").replace(/^https?:\/\/(www\.)?[^/]+/, "").slice(0, 60) || "/"}</small></span></a>`}</div>`;
    else if (it.tipo === "tabla") inner = html`${edit && sel && html`<span class="tabla-asa" title="Arrastra para mover la tabla">⠿ Tabla</span>`}<${TablaCeldas} it=${it} edit=${edit} sel=${sel} celda=${celda} onCelda=${onCelda || (() => {})} onEditar=${onEdit} onFin=${onDone} />`;
    else if (it.tipo === "marco") inner = html`<div class="bi-frame-title" style=${ex && ex.tfs ? { fontSize: ex.tfs + "px", top: -(ex.tfs * 1.6) + "px" } : null} onDblClick=${(e) => { e.stopPropagation(); onEdit(); }}>${editing ? html`<input value=${val} onInput=${(e) => setVal(e.target.value)} onBlur=${done} onKeyDown=${(e) => { if (e.key === "Enter" || e.key === "Escape") e.target.blur(); e.stopPropagation(); }} autoFocus onPointerDown=${(e) => e.stopPropagation()} />` : val || "Marco"}</div>`;
    else inner = text;
    return html`<div class=${L.cx("bi", "bi-" + it.tipo, dib && "bi-draw", ex && "bi-exacto", sel && "sel", editing && "editing")} style=${style} data-bid=${it.id} data-tipo=${it.tipo}
      onPointerDown=${onDown} onDblClick=${async (e) => { e.stopPropagation(); if (it.tipo === "imagen" && !it.imagen && edit) { const f = await pickFile(); if (f) llenarImagen(it, f); return; } if (it.tipo !== "imagen" && it.tipo !== "icono" && it.tipo !== "tabla" && !dib) onEdit(); }}>
      ${inner}
      ${edit && sel && html`<span class="bi-resize" onPointerDown=${(e) => { e.stopPropagation(); onResize(e); }} aria-hidden="true"></span>`}
    </div>`;
  }

  /* ---------- importar un tablero de Miro (una vez) ---------- */
  const NOMBRE_MIRO = { table_text: "textos de tabla", connector: "flechas", mindmap_node: "mapas mentales", document: "documentos", embed: "contenidos incrustados", preview: "vistas previas", table: "tablas", shape_group: "grupos" };
  // Archivo con la ubicación y el tamaño de cada elemento de Miro (sin textos ni imágenes), para revisar la importación.
  async function guardarDiagnostico(r) {
    const txt = JSON.stringify({ escala: r.escala, huerfanos: r.huerfanos, padresPedidos: r.padresPedidos, conectores: r.conectores, elementos: r.diagnostico }, null, 1);
    const nombre = "diagnostico-miro.json";
    try {
      if (window.lap && window.lap.saveFile) { await window.lap.saveFile(btoa(unescape(encodeURIComponent(txt))), nombre); return; }
    } catch (e) { /* sigue con la descarga normal */ }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "application/json" })); a.download = nombre; a.click();
  }
  function ImportarMiro() {
    const [tablero, setTablero] = useState("");
    const [token, setToken] = useState("");
    const [titulo, setTitulo] = useState("");
    const [escala, setEscala] = useState("");
    const [busy, setBusy] = useState(false);
    const [clave, setClave] = useState(null); // { guardada, puede }
    const [cambiar, setCambiar] = useState(false);
    const [guardarla, setGuardarla] = useState(true);
    useEffect(() => { act().miroClave().then(setClave); }, []);
    const usarGuardada = clave && clave.guardada && !cambiar;
    const save = async () => {
      if (busy || !tablero.trim() || (!usarGuardada && !token.trim())) return;
      setBusy(true);
      if (!usarGuardada && guardarla && clave && clave.puede) { const ok = await act().miroGuardarClave(token.trim()); if (!ok) { setBusy(false); return; } }
      const r = await act().miroImportar({ tablero: tablero.trim(), token: usarGuardada ? "" : token.trim(), titulo: titulo.trim(), escala: escala ? Number(escala) : 0 });
      setBusy(false);
      if (!r) return;
      const om = Object.entries(r.omitidos || {});
      L.closeSheet();
      L.go("#libreta/" + r.libreta);
      L.toast(["Tablero importado: " + L.plural(r.creados, "elemento", "elementos") + ".",
        r.imagenesFallidas ? L.plural(r.imagenesFallidas, "imagen no se pudo", "imágenes no se pudieron") + " traer." : "",
        r.tablas ? L.plural(r.tablas, "tabla quedó", "tablas quedaron") + " como tabla editable en su lugar." + (r.enTablas ? " Miro no dice en qué celda va cada cosa: lo que tenían dentro quedó en un marco a la derecha para arrastrarlo a su celda." : "") : "",
        om.length ? "Quedaron por fuera: " + om.map(([k, n]) => n + " " + (NOMBRE_MIRO[k] || k)).join(", ") + "." : "",
        usarGuardada || (guardarla && clave && clave.puede) ? "" : "Ya puedes borrar la clave en Miro: el Cerebro no la guardó."].filter(Boolean).join(" "), r.diagnostico ? { label: "Guardar diagnóstico", run: () => guardarDiagnostico(r) } : null);
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary" disabled=${busy || !tablero.trim() || (!usarGuardada && !token.trim())}>${busy ? "Importando… puede tardar unos minutos" : "Importar"}</button>`;
    return html`<${L.Sheet} title="Importar desde Miro" onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <p class="hint">Se crea un tablero libre nuevo con las notas, textos, formas, flechas, marcos e imágenes del tablero de Miro. Después se trabaja todo aquí.</p>
      <${L.Field} label="Enlace del tablero de Miro" id="miro-b"><input id="miro-b" value=${tablero} onInput=${(e) => setTablero(e.target.value)} placeholder="https://miro.com/app/board/…" /><//>
      ${usarGuardada ? html`<div class="fld"><span class="lbl">Clave de Miro</span><p class="hint">Se usa la clave guardada en el servidor del estudio.${clave.puede ? " " : ""}${clave.puede && html`<button type="button" class="link" onClick=${() => setCambiar(true)}>Cambiarla</button> · <button type="button" class="link" onClick=${async () => { if (await act().miroQuitarClave()) { setClave({ ...clave, guardada: false }); L.toast("Clave de Miro quitada del servidor"); } }}>Quitarla</button>`}</p></div>`
        : html`<${L.Field} label="Clave de Miro (access token)" id="miro-t" hint="Es el «access token» que da Miro al pulsar «Instalar la aplicación y obtener el token de OAuth». No es el «Secreto de cliente»."><input id="miro-t" type="password" autocomplete="off" value=${token} onInput=${(e) => setToken(e.target.value)} /><//>
          ${clave && clave.puede ? html`<label class="check"><input type="checkbox" checked=${guardarla} onChange=${(e) => setGuardarla(e.target.checked)} /><span><b>Guardar la clave para la próxima vez</b><small>Queda solo en el servidor del estudio; nadie la puede ver desde la app.</small></span></label>`
            : html`<p class="hint">Se usa solo para esta importación y no se guarda. Para no tener que escribirla cada vez, alguien de Dirección, Gestión o Administración la puede guardar.</p>`}`}
      <${L.Field} label="Tamaño" id="miro-e" hint="Queda con las mismas medidas, letras y colores que en Miro. Usa otro tamaño solo si lo quieres más pequeño."><select id="miro-e" value=${escala} onChange=${(e) => setEscala(e.target.value)}>
        <option value="">Igual que en Miro (recomendado)</option><option value="0.5">50 %</option><option value="0.25">25 %</option><option value="0.1">10 %</option><option value="0.05">5 %</option>
      </select><//>
      <${L.Field} label="Nombre del tablero (opcional)" id="miro-n"><input id="miro-n" value=${titulo} maxlength="120" onInput=${(e) => setTitulo(e.target.value)} placeholder="Si lo dejas vacío, usa el nombre que tiene en Miro" /><//>
    <//>`;
  }

  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), "libreta-nueva": NuevaLibreta, "libreta-compartir": Compartir, "libreta-miro": ImportarMiro };
  Object.assign(L, { Libretas, LibretaView, MentionArea, Rich, plainText, personalLibreta: personalId, compressImage });
})();
