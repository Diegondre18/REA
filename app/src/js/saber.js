/* LAP Cerebro: el saber del estudio. Base de conocimiento, encuesta de cierre de proyecto y onboarding
   de personas nuevas. */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, act = () => L.act;
  const num = (v) => Number(v) || 0;
  const Icon = (p) => html`<${L.Icon} ...${p} />`;
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  /* ================= base de conocimiento ================= */
  const CATS = [
    { id: "normas", label: "Normas y licencias" }, { id: "detalles", label: "Detalles constructivos" },
    { id: "proveedores", label: "Proveedores recomendados" }, { id: "lecciones", label: "Lecciones aprendidas" },
    { id: "procesos", label: "Cómo hacemos las cosas" }, { id: "dibujo", label: "Normas de dibujo" },
    { id: "software", label: "Software y trucos" }, { id: "otro", label: "Otro" },
  ];
  const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));
  const arts = () => L.state.conocimiento || [];
  const puedeEditar = (a) => a && (a.by === L.state.me.id || q().isFin());
  const buscar = (lista, term) => {
    const t = norm(term).trim();
    if (!t) return lista;
    const palabras = t.split(/\s+/);
    return lista.filter((a) => { const h = norm([a.titulo, a.etiquetas, a.contenido, a.ruta, (CAT[a.categoria] || {}).label].join(" ")); return palabras.every((p) => h.includes(p)); });
  };
  // Texto con enlaces: las URL se vuelven clic.
  const conEnlaces = (t) => String(t || "").split(/(https?:\/\/[^\s]+)/g).map((x, i) => (i % 2 ? html`<a key=${i} href=${x} target="_blank" rel="noopener">${x}</a>` : x));

  function Conocimiento() {
    const s = L.useStore();
    const [term, setTerm] = useState("");
    const [cat, setCat] = useState("");
    const todas = arts();
    const lista = buscar(todas.filter((a) => !cat || a.categoria === cat), term)
      .sort((a, b) => (b.fijado ? 1 : 0) - (a.fijado ? 1 : 0) || String(b.updated || "").localeCompare(String(a.updated || "")));
    const autor = (id) => (s.users.find((u) => u.id === id) || {}).name || "";
    return html`
      <${L.PageHead} eyebrow="Estudio" title="Base de conocimiento" sub="Normas, detalles, proveedores y lecciones de LAP. Todos leen y todos aportan.">
        <button type="button" class="btn primary" onClick=${() => L.openSheet("articulo", null, cat ? { categoria: cat } : {})}><${Icon} name="plus" /> Nuevo artículo</button>
      <//>
      <div class="kb-bar">
        <div class="search kb-search"><${Icon} name="search" size=${14} /><input type="search" value=${term} placeholder="Buscar: RETIE, baranda, carpintero, licencia…" aria-label="Buscar en la base de conocimiento" onInput=${(e) => setTerm(e.target.value)} /></div>
        <div class="kb-cats">
          <button type="button" class=${L.cx("chip-btn", !cat && "on")} onClick=${() => setCat("")}>Todo <span class="mono">${todas.length}</span></button>
          ${CATS.map((c) => { const n = todas.filter((a) => a.categoria === c.id).length; return (n > 0 || cat === c.id) && html`<button type="button" key=${c.id} class=${L.cx("chip-btn", cat === c.id && "on")} onClick=${() => setCat(cat === c.id ? "" : c.id)}>${c.label} <span class="mono">${n}</span></button>`; })}
        </div>
      </div>
      ${!todas.length ? html`<div class="kb-vacio"><p><b>La base de conocimiento está vacía.</b> Empiecen por lo que más se pregunta en la oficina: la norma de licencias, los proveedores de confianza, las capas de dibujo, los detalles de baranda o de cubierta que siempre se repiten.</p>
          <p class="muted">Las lecciones de las encuestas de cierre de proyecto también pueden guardarse aquí con un clic.</p></div>`
        : !lista.length ? html`<p class="note">Nada coincide${term ? " con «" + term.trim() + "»" : ""}.</p>`
        : html`<div class="kb-grid">${lista.map((a) => html`<article key=${a.id} class="kb-card" tabindex="0" onClick=${() => L.openSheet("articulo", a.id)} onKeyDown=${(e) => e.key === "Enter" && L.openSheet("articulo", a.id)}>
            <span class="kb-cat">${a.fijado ? "📌 " : ""}${(CAT[a.categoria] || CAT.otro).label}</span>
            <b>${a.titulo}</b>
            <p>${String(a.contenido || "").slice(0, 180)}${String(a.contenido || "").length > 180 ? "…" : ""}</p>
            <span class="kb-foot muted">${[autor(a.by), a.proyecto && (q().project(a.proyecto) || {}).name, L.fmtShort(String(a.updated || "").slice(0, 10))].filter(Boolean).join(" · ")}</span>
          </article>`)}</div>`}`;
  }

  function ArticuloSheet({ id, defaults }) {
    const s = L.useStore();
    const a = id ? arts().find((x) => x.id === id) : null;
    const [edit, setEdit] = useState(!a);
    const [f, setF] = useState(() => a ? { ...a } : { titulo: "", categoria: "procesos", contenido: "", etiquetas: "", ruta: "", enlace: "", proyecto: "", fijado: false, ...(defaults || {}) });
    const set = (k) => (e) => { const v = e.target.type === "checkbox" ? e.target.checked : e.target.value; setF((x) => ({ ...x, [k]: v })); };
    if (id && !a) return null;
    const save = async () => {
      if (!edit) { L.closeSheet(); return; }
      if (!f.titulo.trim()) { L.toast("Escribe el título."); return; }
      const body = { titulo: f.titulo.trim(), categoria: f.categoria, contenido: f.contenido || "", etiquetas: (f.etiquetas || "").trim(), ruta: (f.ruta || "").trim(), enlace: (f.enlace || "").trim(), proyecto: f.proyecto || "", fijado: !!(f.fijado && q().isFin()), ...(a ? {} : { by: s.me.id }) };
      if (await act().save("conocimiento", a ? a.id : null, body)) { L.toast(a ? "Artículo actualizado" : "Artículo guardado en la base de conocimiento"); L.closeSheet(); }
    };
    const borrar = async () => { if (await act().remove("conocimiento", a.id)) L.closeSheet(); };
    const autor = a && (s.users.find((u) => u.id === a.by) || {}).name;
    const footer = html`${a && edit && puedeEditar(a) && html`<${L.DeleteButton} onConfirm=${borrar} />`}<span class="spacer"></span>
      ${a && !edit && puedeEditar(a) && html`<button type="button" class="btn" onClick=${() => setEdit(true)}><${Icon} name="edit" /> Editar</button>`}
      <button type="submit" class="btn primary">${edit ? "Guardar" : "Cerrar"}</button>`;
    if (!edit) return html`<${L.Sheet} title=${a.titulo} onClose=${L.closeSheet} onSubmit=${save} footer=${footer} wide=${true}>
      <p class="kb-meta"><span class="tag">${(CAT[a.categoria] || CAT.otro).label}</span> ${[autor && "Por " + autor, "actualizado el " + L.fmtShort(String(a.updated || "").slice(0, 10)), a.proyecto && (q().project(a.proyecto) || {}).name].filter(Boolean).join(" · ")}</p>
      <div class="kb-texto">${conEnlaces(a.contenido)}</div>
      ${a.ruta && html`<${L.PathBlock} path=${a.ruta} />`}
      ${a.enlace && html`<p><a href=${a.enlace} target="_blank" rel="noopener">${a.enlace}</a></p>`}
      ${a.etiquetas && html`<p class="muted">Etiquetas: ${a.etiquetas}</p>`}
    <//>`;
    return html`<${L.Sheet} title=${a ? "Editar artículo" : "Nuevo artículo"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer} wide=${true}>
      <${L.Field} label="Título" id="kb-t"><input id="kb-t" value=${f.titulo} onInput=${set("titulo")} placeholder="Retiros de fachada en Bogotá, Carpintero de confianza…" /><//>
      <div class="two">
        <${L.Field} label="Categoría" id="kb-c"><select id="kb-c" value=${f.categoria} onChange=${set("categoria")}>${CATS.map((c) => html`<option key=${c.id} value=${c.id}>${c.label}</option>`)}</select><//>
        <${L.Field} label="Proyecto de origen (opcional)" id="kb-p"><select id="kb-p" value=${f.proyecto || ""} onChange=${set("proyecto")}><option value="">—</option>${s.proyectos.map((p) => html`<option key=${p.id} value=${p.id}>${p.code ? p.code + " · " : ""}${p.name}</option>`)}</select><//>
      </div>
      <${L.Field} label="Contenido" id="kb-x"><textarea id="kb-x" rows="12" value=${f.contenido} onInput=${set("contenido")} placeholder="Lo que hay que saber, paso a paso. Los enlaces se pueden pegar tal cual."></textarea><//>
      <div class="two">
        <${L.Field} label="Ruta en la red (opcional)" id="kb-r" hint="Solo el texto de la ruta: el archivo no se mueve."><input id="kb-r" class="mono" value=${f.ruta} onInput=${set("ruta")} placeholder="\\\\NAS\\LAP\\Normas\\…" /><//>
        <${L.Field} label="Enlace (opcional)" id="kb-e"><input id="kb-e" value=${f.enlace} onInput=${set("enlace")} placeholder="https://…" /><//>
      </div>
      <${L.Field} label="Etiquetas" id="kb-g" hint="Palabras para encontrarlo, separadas por coma."><input id="kb-g" value=${f.etiquetas} onInput=${set("etiquetas")} placeholder="licencia, curaduría, retiros" /><//>
      ${q().isFin() && html`<label class="check"><input type="checkbox" checked=${!!f.fijado} onChange=${set("fijado")} /> Fijar arriba (lo esencial para todos)</label>`}
    <//>`;
  }

  /* ================= encuesta de cierre ================= */
  const encuestas = (pid) => (L.state.encuestas || []).filter((e) => e.proyecto === pid);
  const cerrando = (p) => p && (p.phase === "liquidacion" || p.phase === "cerrado" || p.status === "cerrado");
  const equipoDe = (p) => {
    const ids = new Set([p.leader, p.apoyo, ...(p.apoyos || []), ...(p.members || [])].filter(Boolean));
    L.state.tareas.filter((t) => t.project === p.id).forEach((t) => (t.assignees || []).forEach((u) => ids.add(u)));
    return [...ids].map((id) => L.state.users.find((u) => u.id === id)).filter((u) => u && u.role !== "pantalla");
  };
  const puedeVerTodas = (p) => q().isFin() || p.leader === L.state.me.id;
  const Estrellas = ({ value, onChange, label }) => html`<div class="stars" role="radiogroup" aria-label=${label}>
    ${[1, 2, 3, 4, 5].map((n) => html`<button type="button" key=${n} role="radio" aria-checked=${num(value) === n} aria-label=${n + " de 5"} class=${num(value) >= n ? "on" : ""} onClick=${() => onChange(n)}>★</button>`)}</div>`;

  function CierreTab({ project: p }) {
    const s = L.useStore();
    const me = s.me;
    const mia = encuestas(p.id).find((e) => e.user === me.id);
    const [f, setF] = useState(() => mia ? { ...mia } : { nota: 0, cliente: 0, bien: "", mal: "", mejorar: "" });
    const [editando, setEditando] = useState(!mia);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e && e.target ? e.target.value : e }));
    const enviar = async () => {
      if (!num(f.nota)) { L.toast("Califica cómo salió el proyecto (1 a 5 estrellas)."); return; }
      if (!(f.bien || "").trim() && !(f.mal || "").trim() && !(f.mejorar || "").trim()) { L.toast("Escribe al menos una cosa: qué salió bien, qué no o qué cambiarías."); return; }
      const body = { nota: num(f.nota), cliente: num(f.cliente) || null, bien: (f.bien || "").trim(), mal: (f.mal || "").trim(), mejorar: (f.mejorar || "").trim() };
      if (await act().save("encuestas_cierre", mia ? mia.id : null, mia ? body : { ...body, proyecto: p.id, user: me.id })) { L.toast("Gracias: tu encuesta de cierre quedó guardada"); setEditando(false); }
    };
    const todas = encuestas(p.id);
    const eq = equipoDe(p);
    const faltan = eq.filter((u) => !todas.some((e) => e.user === u.id));
    const prom = (k) => { const v = todas.map((e) => num(e[k])).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1).replace(".", ",") : "—"; };
    const nombre = (id) => (s.users.find((u) => u.id === id) || {}).name || "";
    const leccion = (e) => L.openSheet("articulo", null, { categoria: "lecciones", proyecto: p.id, titulo: "Lección de " + p.name,
      contenido: [e.mal && "Qué no salió bien:\n" + e.mal, e.mejorar && "Qué cambiar la próxima vez:\n" + e.mejorar, e.bien && "Qué repetir:\n" + e.bien].filter(Boolean).join("\n\n") });
    const enCierre = cerrando(p);
    return html`<div class="grid">
      <${L.Panel} title="Tu encuesta de cierre" cls="span-6">
        ${!enCierre && !mia && html`<p class="hint">La encuesta se pide cuando el proyecto entra en Liquidación o se cierra. Si ya quieres dejar tus notas, puedes hacerlo.</p>`}
        ${editando ? html`<div class="enc-form">
          <div class="enc-q"><span>¿Cómo salió el proyecto, en general?</span><${Estrellas} value=${f.nota} onChange=${set("nota")} label="Cómo salió el proyecto" /></div>
          <div class="enc-q"><span>¿Cómo crees que quedó el cliente?</span><${Estrellas} value=${f.cliente} onChange=${set("cliente")} label="Cómo quedó el cliente" /></div>
          <${L.Field} label="Qué salió bien (para repetirlo)" id="enc-b"><textarea id="enc-b" value=${f.bien} onInput=${set("bien")}></textarea><//>
          <${L.Field} label="Qué no salió bien" id="enc-m"><textarea id="enc-m" value=${f.mal} onInput=${set("mal")}></textarea><//>
          <${L.Field} label="Qué cambiarías la próxima vez" id="enc-x"><textarea id="enc-x" value=${f.mejorar} onInput=${set("mejorar")}></textarea><//>
          <div class="inline"><span class="spacer"></span>${mia && html`<button type="button" class="btn ghost" onClick=${() => setEditando(false)}>Cancelar</button>`}<button type="button" class="btn primary" onClick=${enviar}>${mia ? "Guardar cambios" : "Enviar encuesta"}</button></div>
          <p class="hint">La ven quien dirige el proyecto, Gestión y Dirección. Nadie más.</p>
        </div>` : html`<p>Ya respondiste${mia.updated ? " el " + L.fmtShort(String(mia.updated).slice(0, 10)) : ""}. Gracias.</p><button type="button" class="btn" onClick=${() => setEditando(true)}><${Icon} name="edit" /> Cambiar mis respuestas</button>`}
      <//>
      ${puedeVerTodas(p) && html`<${L.Panel} title="Lo que dijo el equipo" cls="span-6">
        <div class="enc-res"><div><b>${prom("nota")}</b><small>Cómo salió</small></div><div><b>${prom("cliente")}</b><small>Cómo quedó el cliente</small></div><div><b>${todas.length}/${Math.max(eq.length, todas.length)}</b><small>Respondieron</small></div></div>
        ${faltan.length > 0 && html`<p class="hint">Faltan: ${faltan.map((u) => L.first(u.name)).join(", ")}.</p>`}
        <div class="enc-lista">${todas.map((e) => html`<div key=${e.id} class="enc-item">
          <div class="inline"><b>${nombre(e.user)}</b><span class="mono muted">${"★".repeat(num(e.nota))}</span><span class="spacer"></span>${(e.mal || e.mejorar) && html`<button type="button" class="btn ghost sm" onClick=${() => leccion(e)}>Guardar como lección</button>`}</div>
          ${e.bien && html`<p><span class="enc-k ok">Bien</span> ${e.bien}</p>`}
          ${e.mal && html`<p><span class="enc-k bad">No tan bien</span> ${e.mal}</p>`}
          ${e.mejorar && html`<p><span class="enc-k">Cambiar</span> ${e.mejorar}</p>`}
        </div>`)}${!todas.length && html`<p class="note">Nadie ha respondido todavía.</p>`}</div>
      <//>`}
    </div>`;
  }

  /* ================= onboarding ================= */
  const PASOS_BASE = [
    { id: "accesos", titulo: "Recibe tus accesos", detalle: "Correo de LAP, tu usuario del Cerebro, Dropbox y la carpeta del NAS. Pídelos a Administración si falta alguno." },
    { id: "cerebro", titulo: "Completa tu perfil en el Cerebro", detalle: "Foto, cargo, cumpleaños y tu horario. En Tu perfil también conectas Telegram para que te lleguen los avisos al celular." },
    { id: "tailscale", titulo: "Instala Tailscale si vas a trabajar desde fuera", detalle: "Así el Cerebro funciona desde la casa o la obra. Pide la invitación a Dirección." },
    { id: "carpetas", titulo: "Conoce las carpetas de proyectos", detalle: "Dónde va cada cosa: planos, renders, entregas al cliente y obra. Nunca muevas ni renombres carpetas de otros sin avisar." },
    { id: "dibujo", titulo: "Lee las normas de dibujo de LAP", detalle: "Capas, nombres de archivo, rótulos y plantillas. Están en la base de conocimiento, categoría «Normas de dibujo»." },
    { id: "equipo", titulo: "Conoce al equipo y a tu padrino", detalle: "Tu padrino o madrina te acompaña la primera semana: pregúntale todo." },
    { id: "proyectos", titulo: "Revisa los proyectos donde vas a estar", detalle: "Abre cada proyecto: plan, tareas, planos y decisiones del cliente." },
    { id: "horario", titulo: "Horario, pausas, ausencias y horas", detalle: "Marca ▶ Empezar en tus tareas para que las horas se cuenten solas, y cierra el día con el registro propuesto." },
    { id: "primera", titulo: "Termina tu primera tarea en el Cerebro", detalle: "Muévela a Revisión o Terminado y deja la ruta del archivo." },
  ];
  const onb = () => L.state.onboarding || [];
  const plantillaOnb = () => onb().find((o) => o.plantilla);
  const pasosPlantilla = () => { const t = plantillaOnb(); return t && (t.pasos || []).length ? t.pasos : PASOS_BASE; };
  const miOnb = () => onb().find((o) => !o.plantilla && o.user === L.state.me.id);
  const avance = (o) => { const ps = o.pasos || []; const h = ps.filter((x) => x.hecho).length; return { h, n: ps.length, pct: ps.length ? Math.round((h / ps.length) * 100) : 0 }; };

  function Bienvenida() {
    const s = L.useStore();
    const o = miOnb();
    if (!o) return html`<${L.PageHead} eyebrow="Bienvenida" title="Tu primera semana" sub="No tienes una lista de bienvenida asignada." />`;
    const a = avance(o);
    const padrino = s.users.find((u) => u.id === o.padrino);
    const marcar = async (id) => {
      const pasos = (o.pasos || []).map((x) => (x.id === id ? { ...x, hecho: !x.hecho, fecha: !x.hecho ? L.todayIso() : "" } : x));
      const todo = pasos.every((x) => x.hecho);
      await act().silencioso("onboarding", o.id, { pasos, completado: todo ? L.todayIso() : "" });
      if (todo && !o.completado) L.toast("¡Completaste tu bienvenida a LAP!");
    };
    return html`
      <${L.PageHead} eyebrow="Bienvenida a LAP" title=${`Hola, ${L.first(s.me.name)}.`} sub=${a.pct === 100 ? "Completaste tu lista de bienvenida. Ya eres parte del equipo." : `Esta es tu lista para la primera semana: llevas ${a.h} de ${a.n}.`} />
      <div class="grid">
        <${L.Panel} title="Tu lista" cls="span-8">
          <${L.Progress} value=${a.pct} />
          <div class="onb-pasos">${(o.pasos || []).map((x, i) => html`<label key=${x.id} class=${L.cx("onb-paso", x.hecho && "hecho")}>
            <input type="checkbox" checked=${!!x.hecho} onChange=${() => marcar(x.id)} />
            <span><b>${i + 1}. ${x.titulo}</b>${x.detalle && html`<small>${conEnlaces(x.detalle)}</small>`}${x.hecho && x.fecha && html`<small class="muted">Hecho el ${L.fmtShort(x.fecha)}</small>`}</span>
          </label>`)}</div>
        <//>
        <div class="span-4 stack">
          ${padrino && html`<${L.Panel} title="Tu padrino">
            <div class="inline"><${L.Avatar} id=${padrino.id} /><span><b>${padrino.name}</b><br /><span class="muted">${padrino.cargo || ""}</span></span></div>
            <p class="hint">Te acompaña la primera semana. Escríbele por el chat del Cerebro.</p>
          <//>`}
          <${L.Panel} title="Para leer" action=${html`<a class="link" href="#conocimiento">Base de conocimiento</a>`}>
            <div class="rows">${arts().filter((x) => x.fijado || x.categoria === "dibujo" || x.categoria === "procesos").slice(0, 6).map((x) => html`<button type="button" key=${x.id} class="row link-row" onClick=${() => L.openSheet("articulo", x.id)}><b>${x.titulo}</b><span class="muted">${(CAT[x.categoria] || CAT.otro).label}</span></button>`)}
              ${!arts().length && html`<p class="note">Aún no hay artículos en la base de conocimiento.</p>`}</div>
          <//>
          ${L.MovilLink && html`<${L.Panel} title="Desde el celular"><${L.MovilLink} /><//>`}
        </div>
      </div>`;
  }

  // Gestión → Onboarding: los pasos de LAP y cómo va cada persona nueva.
  function OnboardingGestion() {
    const s = L.useStore();
    const [pasos, setPasos] = useState(() => pasosPlantilla().map((x) => ({ ...x })));
    const [nuevo, setNuevo] = useState({ user: "", padrino: "" });
    const tpl = plantillaOnb();
    const dirty = JSON.stringify(pasos) !== JSON.stringify(pasosPlantilla());
    const setP = (i, k) => (e) => { const v = e.target.value; setPasos((ps) => ps.map((x, j) => (j === i ? { ...x, [k]: v } : x))); };
    const mover = (i, d) => setPasos((ps) => { const c = [...ps]; const j = i + d; if (j < 0 || j >= c.length) return ps; [c[i], c[j]] = [c[j], c[i]]; return c; });
    const guardar = async () => {
      const limpios = pasos.filter((x) => (x.titulo || "").trim()).map((x) => ({ id: x.id || "p" + Math.random().toString(36).slice(2, 8), titulo: x.titulo.trim(), detalle: (x.detalle || "").trim() }));
      if (await act().save("onboarding", tpl ? tpl.id : null, { plantilla: true, pasos: limpios, ...(tpl ? {} : { by: s.me.id }) })) L.toast("Pasos de bienvenida guardados");
    };
    const personas = onb().filter((o) => !o.plantilla);
    const sinLista = q().staff().filter((u) => !personas.some((o) => o.user === u.id));
    const iniciar = async () => {
      if (!nuevo.user) { L.toast("Elige a la persona nueva."); return; }
      const r = await act().save("onboarding", null, { plantilla: false, user: nuevo.user, padrino: nuevo.padrino || "", inicio: L.todayIso(), pasos: pasosPlantilla().map((x) => ({ ...x, hecho: false, fecha: "" })), by: s.me.id });
      if (r) { L.toast("Lista de bienvenida asignada: la verá al abrir el Cerebro"); setNuevo({ user: "", padrino: "" }); }
    };
    const nombre = (id) => (s.users.find((u) => u.id === id) || {}).name || "—";
    return html`<div class="grid">
      <${L.Panel} title="Personas nuevas" cls="span-12">
        <div class="onb-nuevo">
          <select value=${nuevo.user} onChange=${(e) => setNuevo((x) => ({ ...x, user: e.target.value }))} aria-label="Persona nueva"><option value="">Persona nueva…</option>${sinLista.map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select>
          <select value=${nuevo.padrino} onChange=${(e) => setNuevo((x) => ({ ...x, padrino: e.target.value }))} aria-label="Padrino"><option value="">Padrino o madrina…</option>${q().staff().filter((u) => u.id !== nuevo.user).map((u) => html`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select>
          <button type="button" class="btn primary" onClick=${iniciar}><${Icon} name="plus" /> Asignar lista de bienvenida</button>
        </div>
        <div class="rows">${personas.map((o) => { const a = avance(o); return html`<div key=${o.id} class="row onb-row">
          <b>${nombre(o.user)}</b><span class="muted">Desde ${L.fmtShort(o.inicio || String(o.created || "").slice(0, 10))}${o.padrino ? " · padrino: " + L.first(nombre(o.padrino)) : ""}</span>
          <${L.Progress} value=${a.pct} /><span class="mono">${a.h}/${a.n}</span>
          ${o.completado ? html`<span class="tag ok">Completó</span>` : html`<span class="tag">${(o.pasos || []).find((x) => !x.hecho) ? "Va en: " + (o.pasos || []).find((x) => !x.hecho).titulo : ""}</span>`}
          <${L.DeleteButton} label="Quitar" onConfirm=${() => act().remove("onboarding", o.id)} />
        </div>`; })}${!personas.length && html`<p class="note">Cuando llegue alguien, asígnale la lista: la verá en «Bienvenida» y en su Mi día hasta completarla.</p>`}</div>
      <//>
      <${L.Panel} title="Pasos de bienvenida de LAP" cls="span-12" action=${dirty ? html`<button type="button" class="btn primary sm" onClick=${guardar}>Guardar pasos</button>` : null}>
        <p class="hint">Cambiar los pasos aplica a las listas que se asignen desde ahora.</p>
        <div class="onb-edit">${pasos.map((x, i) => html`<div key=${x.id || i} class="onb-erow">
          <span class="mono muted">${i + 1}</span>
          <input value=${x.titulo} onInput=${setP(i, "titulo")} aria-label="Paso" />
          <input value=${x.detalle || ""} onInput=${setP(i, "detalle")} aria-label="Detalle" placeholder="Detalle (opcional)" />
          <button type="button" class="btn ghost sm" onClick=${() => mover(i, -1)} aria-label="Subir">↑</button>
          <button type="button" class="btn ghost sm" onClick=${() => mover(i, 1)} aria-label="Bajar">↓</button>
          <button type="button" class="btn ghost sm" onClick=${() => setPasos((ps) => ps.filter((_, j) => j !== i))} aria-label="Quitar"><${Icon} name="trash" /></button>
        </div>`)}
        <button type="button" class="btn ghost sm" onClick=${() => setPasos((ps) => [...ps, { id: "p" + Math.random().toString(36).slice(2, 8), titulo: "", detalle: "" }])}><${Icon} name="plus" /> Paso</button></div>
      <//>
    </div>`;
  }

  // Aviso en Mi día mientras la bienvenida no esté completa.
  function BienvenidaAviso() {
    L.useStore();
    const o = miOnb();
    if (!o || o.completado) return null;
    const a = avance(o);
    return html`<div class="span-12 onb-aviso"><b>Tu bienvenida a LAP:</b> llevas ${a.h} de ${a.n} pasos. <a class="link" href="#bienvenida">Ver la lista</a></div>`;
  }

  // Enlace al modo celular para obra (lo sirve el mismo servidor).
  function MovilLink() {
    const s = L.useStore();
    const red = s.ajustes.find((a) => a.clave === "red");
    const fuera = red && red.valor && red.valor.remota ? String(red.valor.remota).replace(/\/+$/, "") : "";
    const base = String(s.serverUrl || "").replace(/\/+$/, "");
    const url = (b) => (/^https?:\/\//.test(b) ? b : "http://" + b) + "/movil/";
    const copiar = (u) => { try { navigator.clipboard.writeText(u); L.toast("Enlace copiado"); } catch (e) { /* sin portapapeles */ } };
    return html`<div class="movil-link">
      <p class="hint">Fotos, visitas, pendientes y firmas de actas desde el teléfono. Ábrelo en el navegador del celular:</p>
      ${base && html`<p><span class="muted">En la oficina</span><br /><button type="button" class="link mono" onClick=${() => copiar(url(base))}>${url(base)}</button></p>`}
      ${fuera && html`<p><span class="muted">En la obra (con Tailscale)</span><br /><button type="button" class="link mono" onClick=${() => copiar(url(fuera))}>${url(fuera)}</button></p>`}
    </div>`;
  }

  function MovilSheet() {
    return html`<${L.Sheet} title="Modo celular para obra" onClose=${L.closeSheet} onSubmit=${L.closeSheet} footer=${html`<span class="spacer"></span><button type="submit" class="btn primary">Listo</button>`}>
      <${MovilLink} />
      <p class="hint">Entra con el mismo correo y contraseña del Cerebro. En el celular: menú del navegador → «Agregar a la pantalla de inicio» para tenerlo como una app.</p>
    <//>`;
  }

  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), articulo: ArticuloSheet, movil: MovilSheet };
  Object.assign(L, { Conocimiento, CierreTab, BienvenidaLAP: Bienvenida, OnboardingGestion, BienvenidaAviso, MovilLink, buscarConocimiento: (t) => buscar(arts(), t), KB_CATS: CAT, encuestaCierre: cerrando });
})();
