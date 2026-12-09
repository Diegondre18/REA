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
  const claveDe = (r) => (DETALLE.includes(r.name) && r.id ? r.name + "/" + r.id : "main");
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
    guardar();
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
    if (t.key === "main") return name === "area" ? ((L.AREAS.find((a) => a.id === id) || {}).label || "Área") : SECCION[name] || "Inicio";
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
  Object.assign(L, { Pestanas });
})();
