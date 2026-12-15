// Visor de imágenes del chat: abre la imagen en grande (zoom, guardar) y permite dibujar encima
// (pincel, flecha, rectángulo, texto) para devolverla comentada como respuesta en el mismo chat.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks, Icon } = L;
  const { useState, useEffect, useRef } = hooks;
  const act = () => L.act;

  let abrir = null;
  L.verImagenChat = (m) => { if (abrir) abrir(m); else window.open(act().chatFile(m), "_blank"); };

  const COLORES = ["#ea0029", "#ffb800", "#0057ff", "#30a46c", "#111111", "#ffffff"];
  const GROSOR = [3, 6, 12];
  const nombreLimpio = (m) => String(m.adjunto || "imagen.png").replace(/_[a-z0-9]{10}(\.\w+)$/i, "$1");

  function flecha(ctx, x1, y1, x2, y2, w) {
    const a = Math.atan2(y2 - y1, x2 - x1), h = Math.max(14, w * 4);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - h * Math.cos(a - Math.PI / 7), y2 - h * Math.sin(a - Math.PI / 7));
    ctx.lineTo(x2 - h * Math.cos(a + Math.PI / 7), y2 - h * Math.sin(a + Math.PI / 7));
    ctx.closePath(); ctx.fill();
  }
  function pintar(ctx, t) {
    ctx.strokeStyle = t.color; ctx.fillStyle = t.color; ctx.lineWidth = t.w; ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (t.tipo === "pincel") { ctx.beginPath(); t.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (t.p.length === 1) ctx.lineTo(t.p[0][0] + 0.1, t.p[0][1]); ctx.stroke(); }
    else if (t.tipo === "flecha") flecha(ctx, t.a[0], t.a[1], t.b[0], t.b[1], t.w);
    else if (t.tipo === "rect") { ctx.strokeRect(Math.min(t.a[0], t.b[0]), Math.min(t.a[1], t.b[1]), Math.abs(t.b[0] - t.a[0]), Math.abs(t.b[1] - t.a[1])); }
    else if (t.tipo === "circulo") { ctx.beginPath(); ctx.ellipse((t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2, Math.abs(t.b[0] - t.a[0]) / 2, Math.abs(t.b[1] - t.a[1]) / 2, 0, 0, Math.PI * 2); ctx.stroke(); }
    else if (t.tipo === "texto") {
      const fs = Math.max(18, t.w * 5);
      ctx.font = `600 ${fs}px "Hanken Grotesk", sans-serif`; ctx.textBaseline = "top";
      ctx.lineWidth = Math.max(3, fs / 6); ctx.strokeStyle = t.color === "#ffffff" ? "#111" : "#fff";
      String(t.txt).split("\n").forEach((l, i) => { ctx.strokeText(l, t.a[0], t.a[1] + i * fs * 1.2); ctx.fillText(l, t.a[0], t.a[1] + i * fs * 1.2); });
    }
  }

  function Visor({ m, onClose }) {
    const [img, setImg] = useState(null);
    const [error, setError] = useState("");
    const [dibujar, setDibujar] = useState(false);
    const [herr, setHerr] = useState("pincel");
    const [color, setColor] = useState(COLORES[0]);
    const [w, setW] = useState(GROSOR[1]);
    const [trazos, setTrazos] = useState([]);
    const [zoom, setZoom] = useState(false);
    const [nota, setNota] = useState("");
    const [enviando, setEnviando] = useState(false);
    const lienzo = useRef(null), actual = useRef(null), area = useRef(null);
    const [caja, setCaja] = useState({ w: 0, h: 0 });
    const W = img ? Math.min(Math.max(img.naturalWidth, 1600), 2400) : 0, H = img ? Math.round(img.naturalHeight * (W / img.naturalWidth)) : 0;

    useEffect(() => {
      const i = new Image(); i.crossOrigin = "anonymous";
      i.onload = () => setImg(i); i.onerror = () => setError("No se pudo cargar la imagen.");
      i.src = act().chatFile(m);
    }, [m.id]);
    useEffect(() => {
      const el = area.current; if (!el) return;
      const medir = () => setCaja({ w: el.clientWidth - 24, h: el.clientHeight - 24 });
      medir(); const ro = new ResizeObserver(medir); ro.observe(el); return () => ro.disconnect();
    }, [dibujar]);
    useEffect(() => {
      const k = (e) => {
        if (e.target && /input|textarea/i.test(e.target.tagName)) return;
        if (e.key === "Escape") onClose();
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && dibujar) { e.preventDefault(); e.stopPropagation(); setTrazos((t) => t.slice(0, -1)); }
      };
      window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true);
    }, [dibujar]);
    const redibujar = (extra) => {
      const cv = lienzo.current; if (!cv || !img) return;
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
      for (const t of trazos) pintar(ctx, t);
      if (extra) pintar(ctx, extra);
    };
    useEffect(() => { redibujar(); }, [img, trazos, dibujar]);

    const punto = (e) => { const r = lienzo.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
    const escala = () => { const r = lienzo.current.getBoundingClientRect(); return W / r.width; };
    const down = (e) => {
      if (!dibujar) return;
      e.preventDefault();
      const p = punto(e), ww = w * escala();
      if (herr === "texto") {
        const txt = window.prompt("Texto del comentario:");
        if (txt && txt.trim()) setTrazos((t) => [...t, { tipo: "texto", a: p, txt: txt.trim(), color, w: ww }]);
        return;
      }
      lienzo.current.setPointerCapture(e.pointerId);
      actual.current = herr === "pincel" ? { tipo: "pincel", p: [p], color, w: ww } : { tipo: herr, a: p, b: p, color, w: ww };
      redibujar(actual.current);
    };
    const move = (e) => {
      const t = actual.current; if (!t) return;
      const p = punto(e);
      if (t.tipo === "pincel") t.p.push(p); else t.b = p;
      redibujar(t);
    };
    const up = () => { const t = actual.current; actual.current = null; if (t) setTrazos((x) => [...x, t]); };

    const png = () => lienzo.current.toDataURL("image/png");
    const guardar = async () => {
      try {
        const nombre = trazos.length ? nombreLimpio(m).replace(/\.\w+$/, "") + " comentado.png" : nombreLimpio(m);
        if (trazos.length) {
          const b64 = png().split(",")[1];
          if (window.lap && window.lap.saveFile) await window.lap.saveFile(b64, nombre);
          else { const a = document.createElement("a"); a.href = png(); a.download = nombre; a.click(); }
        } else {
          const blob = await (await fetch(act().chatFile(m))).blob();
          if (window.lap && window.lap.saveFile) {
            const b64 = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
            await window.lap.saveFile(b64, nombre);
          } else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre; a.click(); }
        }
      } catch (err) { L.toast("No se pudo guardar la imagen."); }
    };
    const enviar = async () => {
      if (!trazos.length || enviando) return;
      setEnviando(true);
      try {
        const blob = await new Promise((r) => lienzo.current.toBlob(r, "image/png"));
        const archivo = new File([blob], nombreLimpio(m).replace(/\.\w+$/, "") + "-comentado.png", { type: "image/png" });
        const r = await act().chatEnviar(m.chat, { texto: nota.trim(), archivo, respondeA: m.id });
        if (r) { act().chatToken && act().chatToken(); L.toast("Imagen con comentarios enviada al chat."); onClose(); }
      } catch (err) { L.toast("No se pudo enviar: la imagen no se puede editar en este equipo."); }
      setEnviando(false);
    };

    const H_ = (id, label, icon) => html`<button type="button" class=${L.cx("vz-h", herr === id && "on")} title=${label} aria-label=${label} aria-pressed=${herr === id} onClick=${() => setHerr(id)}>${icon}</button>`;
    return html`<div class="visor" role="dialog" aria-modal="true" aria-label="Imagen" onClick=${(e) => { if (e.target.classList.contains("visor") || e.target.classList.contains("vz-area")) onClose(); }}>
      <div class="vz-barra">
        <span class="vz-nombre">${nombreLimpio(m)}</span>
        ${!dibujar && html`<button type="button" class="vz-b" onClick=${() => setZoom(!zoom)}>${zoom ? "Ajustar a la pantalla" : "Tamaño real"}</button>`}
        <button type="button" class=${L.cx("vz-b", dibujar && "on")} onClick=${() => { setDibujar(!dibujar); setZoom(false); }}><${Icon} name="pen" size=${13} /> ${dibujar ? "Dejar de dibujar" : "Dibujar encima"}</button>
        <button type="button" class="vz-b" onClick=${guardar}><${Icon} name="download" size=${13} /> Guardar</button>
        <button type="button" class="vz-b vz-x" aria-label="Cerrar" onClick=${onClose}>✕</button>
      </div>
      ${dibujar && html`<div class="vz-herr">
        ${H_("pincel", "Pincel", "✎")}${H_("flecha", "Flecha", "➜")}${H_("rect", "Rectángulo", "▭")}${H_("circulo", "Círculo", "◯")}${H_("texto", "Texto", "T")}
        <span class="vz-sep"></span>
        ${COLORES.map((c) => html`<button type="button" key=${c} class=${L.cx("vz-c", color === c && "on")} style=${{ background: c }} aria-label=${"Color " + c} onClick=${() => setColor(c)}></button>`)}
        <span class="vz-sep"></span>
        ${GROSOR.map((g) => html`<button type="button" key=${g} class=${L.cx("vz-g", w === g && "on")} aria-label=${"Grosor " + g} onClick=${() => setW(g)}><i style=${{ width: g + 2 + "px", height: g + 2 + "px" }}></i></button>`)}
        <span class="vz-sep"></span>
        <button type="button" class="vz-b" disabled=${!trazos.length} onClick=${() => setTrazos(trazos.slice(0, -1))}>Deshacer</button>
        <button type="button" class="vz-b" disabled=${!trazos.length} onClick=${() => setTrazos([])}>Borrar todo</button>
      </div>`}
      <div ref=${area} class=${L.cx("vz-area", zoom && "zoom")}>
        ${error ? html`<p class="vz-err">${error}</p>` : !img ? html`<p class="vz-err">Cargando…</p>`
          : html`<canvas ref=${lienzo} width=${W} height=${H} style=${zoom || !caja.w ? null : (() => { const k = Math.min(caja.w / W, caja.h / H); return { width: Math.round(W * k) + "px", height: Math.round(H * k) + "px" }; })()} class=${L.cx("vz-lienzo", dibujar && "dib")} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} onClick=${() => { if (!dibujar) setZoom(!zoom); }}></canvas>`}
      </div>
      ${dibujar && html`<div class="vz-enviar">
        <input class="input" placeholder="Comentario para acompañar la imagen (opcional)" value=${nota} onInput=${(e) => setNota(e.target.value)} onKeyDown=${(e) => { if (e.key === "Enter") enviar(); }} />
        <button type="button" class="btn primary" disabled=${!trazos.length || enviando} onClick=${enviar}><${Icon} name="send" size=${13} /> ${enviando ? "Enviando…" : "Responder con la imagen comentada"}</button>
      </div>`}
    </div>`;
  }

  // Se monta una vez dentro del chat.
  function VisorHost() {
    const [m, setM] = useState(null);
    useEffect(() => { abrir = setM; return () => { if (abrir === setM) abrir = null; }; }, []);
    return m ? html`<${Visor} key=${m.id} m=${m} onClose=${() => setM(null)} />` : null;
  }
  // Va fuera de .app para quedar encima de la barra de título.
  const montar = () => { const d = document.createElement("div"); d.id = "visor-root"; document.body.appendChild(d); L.render(html`<${VisorHost} />`, d); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", montar); else montar();
})();
