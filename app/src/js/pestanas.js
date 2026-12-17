// Pestañas, como en un navegador: cada proyecto, reunión, acta o libreta que se abre queda en su propia pestaña
// (recuerda en qué parte del proyecto quedó y hasta dónde se había bajado). Inicio y las demás secciones van en
// la pestaña principal. Se cierran con ✕ o con clic del medio; Ctrl+Tab pasa a la siguiente.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useEffect } = hooks;
  const KEY = "lap-cerebro-pestanas";
  const DETALLE = ["proyecto", "evento", "acta", "libreta"];
  const SECCION = { inicio: "Inicio", dia: "Mi día", comercial: "Comercial", conocimiento: "Conocimiento", bienvenida: "Bienvenida", semana: "Mi semana", linea: "Línea de tiempo", agenda: "Mi cronograma", proyectos: "Proyectos", reuniones: "Reuniones",
    area: "Área", equipo: "Equipo", solicitudes: "Solicitudes", directorio: "Directorio", ausencias: "Ausencias", finanzas: "Finanzas", oficina: "Oficina",
    agentes: "Agentes", revision: "Revisión", libretas: "Libretas", gestion: "Gestión", chat: "Chat", pausa: "Pausa activa", cierre: "Cierre del día" };
  const leer = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && Array.isArray(v.tabs) ? v : null; } catch (e) { return null; } };
  let estado = leer() || { tabs: [{ key: "main", hash: "#inicio" }] };
  if (!estado.tabs.some((t) => t.key === "main")) estado.tabs.unshift({ key: "main", hash: "#inicio" });
  const guardar = () => { try { localStorage.setItem(KEY, JSON.stringify(estado)); } catch (e) { /* bloqueado */ } };
  const scroll = {}; // posición de cada pestaña
  // Las secciones van en la principal, salvo que se hayan abierto en una pestaña propia («sec:…»).
  let pendiente = "";
  const claveDe = (r) => {
    if (DETALLE.includes(r.name) && r.id) return r.name + "/" + r.id;
    if (pendiente) return pendiente;
    return String(actual).startsWith("sec:") ? actual : "main";
  };
  const hashDe = (r) => "#" + [r.name, r.id, r.tab].filter(Boolean).join("/");
  const mainEl = () => document.querySelector("main.main");

  // Cada vez que cambia la ruta, la pestaña que corresponde se actualiza (o se crea).
  let actual = "main";
  function alCambiarRuta(r) {
    const k = claveDe(r);
    const t = estado.tabs.find((x) => x.key === k);
    if (t) t.hash = hashDe(r);
    else {
      estado.tabs.push({ key: k, hash: hashDe(r) });
      // Máximo 12 pestañas: se cierra la más vieja que no sea la principal ni la actual.
      while (estado.tabs.length > 12) { const i = estado.tabs.findIndex((x) => x.key !== "main" && x.key !== k); if (i < 0) break; estado.tabs.splice(i, 1); }
    }
    actual = k;
    pendiente = "";
    guardar();
  }
  // Abre una sección o un detalle en una pestaña nueva (clic derecho en el menú, Ctrl+clic o clic del medio).
  function abrirEnPestana(hash) {
    const name = String(hash || "").replace(/^#/, "").split("/")[0];
    const id = String(hash || "").replace(/^#/, "").split("/")[1];
    const m = mainEl();
    if (m) scroll[actual] = m.scrollTop;
    if (!(DETALLE.includes(name) && id)) pendiente = "sec:" + Date.now().toString(36);
    L.tabScroll = 0;
    if (location.hash === hash && pendiente) { alCambiarRuta(L.state.route); L.set({}); return; }
    L.go(hash);
  }
  function ir(t) {
    const m = mainEl();
    if (m) scroll[actual] = m.scrollTop;
    L.tabScroll = scroll[t.key] || 0; // la vista principal lo usa al cambiar de ruta
    L.go(t.hash);
  }
  function cerrar(k) {
    const i = estado.tabs.findIndex((x) => x.key === k);
    if (i < 0 || k === "main") return;
    estado.tabs.splice(i, 1);
    guardar();
    if (k === actual) ir(estado.tabs[Math.min(i, estado.tabs.length - 1)] || estado.tabs[0]);
    else L.set({});
  }
  function titulo(t) {
    const s = L.state, q = L.q;
    const [name, id] = t.hash.replace(/^#/, "").split("/");
    if (t.key === "main" || String(t.key).startsWith("sec:")) return name === "area" ? ((L.AREAS.find((a) => a.id === id) || {}).label || "Área") : SECCION[name] || "Inicio";
    if (name === "proyecto") { const p = q.project(id); return p ? (p.code ? p.code + " · " : "") + p.name : null; }
    if (name === "evento") { const e = q.event(id); return e ? e.title : null; }
    if (name === "acta") { const a = (s.actas || []).find((x) => x.id === id); const p = a && q.project(a.project); return a ? "Acta" + (a.numero ? " " + a.numero : "") + (p ? " · " + (p.code || p.name) : "") : null; }
    if (name === "libreta") { const l = (s.libretas || []).find((x) => x.id === id); return l ? l.titulo || l.title || "Libreta" : null; }
    return null;
  }
  const ICONO = { proyecto: "folder", evento: "meet", acta: "note", libreta: "note" };

  function Pestanas() {
    const s = L.useStore();
    useEffect(() => { alCambiarRuta(s.route); L.set({}); }, [s.route.name, s.route.id, s.route.tab]);
    useEffect(() => {
      const onKey = (e) => {
        if (e.ctrlKey && e.key === "Tab") {
          e.preventDefault();
          const i = estado.tabs.findIndex((x) => x.key === actual);
          const n = estado.tabs.length;
          ir(estado.tabs[(i + (e.shiftKey ? n - 1 : 1)) % n]);
        }
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }, []);
    // Lo que ya no existe (un proyecto borrado) se quita solo cuando los datos ya cargaron.
    const vivos = estado.tabs.filter((t) => t.key === "main" || s.mode !== "live" || titulo(t) !== null);
    if (vivos.length !== estado.tabs.length) { estado.tabs = vivos; guardar(); }
    if (estado.tabs.length < 2) return null; // solo la principal: no hace falta la barra
    return html`<nav class="pestanas" role="tablist" aria-label="Pestañas abiertas">
      ${estado.tabs.map((t) => {
        const on = t.key === actual;
        const name = t.hash.replace(/^#/, "").split("/")[0];
        const txt = titulo(t) || "…";
        return html`<div key=${t.key} class=${L.cx("pestana", on && "on", t.key === "main" && "principal")} role="tab" aria-selected=${on} title=${txt}
            onMouseDown=${(e) => { if (e.button === 1) { e.preventDefault(); cerrar(t.key); } }}>
          <button type="button" class="pestana-ir" onClick=${() => !on && ir(t)}><${L.Icon} name=${t.key === "main" ? "home" : ICONO[name] || "folder"} size=${13} /><span>${txt}</span></button>
          ${t.key !== "main" && html`<button type="button" class="pestana-x" aria-label=${"Cerrar " + txt} onClick=${() => cerrar(t.key)}>✕</button>`}
        </div>`;
      })}
    </nav>`;
  }
  // Menú del clic derecho sobre los enlaces del menú lateral (y de cualquier enlace interno «#…»).
  let menu = null;
  const quitarMenu = () => { if (menu) { menu.remove(); menu = null; } };
  document.addEventListener("contextmenu", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || !a.getAttribute("href") || a.getAttribute("href") === "#") return;
    e.preventDefault();
    quitarMenu();
    menu = document.createElement("div");
    menu.className = "ctx-menu glass";
    menu.setAttribute("role", "menu");
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("role", "menuitem"); b.textContent = "Abrir en una pestaña nueva";
    const href = a.getAttribute("href");
    b.addEventListener("click", () => { quitarMenu(); abrirEnPestana(href); });
    menu.appendChild(b);
    document.body.appendChild(menu);
    const w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + "px";
    menu.style.top = Math.min(e.clientY, innerHeight - h - 8) + "px";
    b.focus();
  });
  document.addEventListener("pointerdown", (e) => { if (menu && !menu.contains(e.target)) quitarMenu(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") quitarMenu(); });
  window.addEventListener("blur", quitarMenu);
  // Ctrl+clic o clic del medio en un enlace interno: pestaña nueva.
  document.addEventListener("click", (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href") === "#") return;
    e.preventDefault(); abrirEnPestana(a.getAttribute("href"));
  }, true);
  document.addEventListener("auxclick", (e) => {
    if (e.button !== 1) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href") === "#") return;
    e.preventDefault(); abrirEnPestana(a.getAttribute("href"));
  });
  Object.assign(L, { Pestanas, abrirEnPestana });
})();
