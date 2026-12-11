// Google Calendar en el perfil: cada persona conecta su cuenta y Dirección carga el archivo de la app de Google.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState, useEffect, useRef } = hooks;

  function GoogleBox() {
    const s = L.useStore();
    const [st, setSt] = useState(null);
    const [busy, setBusy] = useState("");
    const [err, setErr] = useState("");
    const archivo = useRef(null);
    const load = () => L.act.google("").then(setSt).catch(() => setSt({ error: "sin-servidor" }));
    useEffect(() => { load(); }, []);
    const call = async (k, fn) => { setBusy(k); setErr(""); try { await fn(); } catch (e) { setErr(L.errMsg(e)); } setBusy(""); };
    const lbl = html`<span class="lbl">Google Calendar</span>`;
    if (!st) return html`<div class="fld">${lbl}<span class="muted">Cargando…</span></div>`;
    if (st.error === "sin-servidor") return html`<div class="fld">${lbl}<span class="hint">El servidor del estudio todavía no tiene esta función. Se activa cuando el NAS se actualice.</span></div>`;
    const escritorio = !!(window.lap && window.lap.googleOAuth);

    const subirJson = (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = "";
      if (!f) return;
      call("cfg", async () => { const txt = await f.text(); await L.act.google("/config", "POST", { json: txt }); L.toast("Google Calendar configurado para el estudio."); await load(); });
    };
    const conectar = () => call("con", async () => {
      const r = await window.lap.googleOAuth(st.clientId, s.me.email || "");
      const x = await L.act.google("/conectar", "POST", r);
      L.toast("Google Calendar conectado" + (x.email ? ": " + x.email : "") + ".");
      await load();
      const y = await L.act.google("/sincronizar", "POST");
      if (y.total) L.toast(y.enviadas + " de " + y.total + " reuniones próximas enviadas a Google Calendar.");
    });

    const config = st.puedeConfigurar && html`<div class="tg-cfg">
      <input type="file" accept=".json,application/json" hidden ref=${archivo} onChange=${subirJson} />
      ${st.configurado
        ? html`<p class="hint">La app de Google del estudio está configurada.</p>
          <div class="inline wrap"><button type="button" class="btn sm ghost" disabled=${!!busy} onClick=${() => archivo.current.click()}>Cambiar el archivo de Google</button>
            <button type="button" class="btn sm ghost danger" disabled=${!!busy} onClick=${() => { if (confirm("¿Quitar la configuración de Google Calendar? Nadie podrá conectar su cuenta hasta volver a cargarla.")) call("cfg", async () => { await L.act.google("/config", "DELETE"); await load(); }); }}>Quitar</button></div>`
        : html`<p class="hint">Para que el equipo conecte Google Calendar, carga una vez el archivo JSON del cliente OAuth («Desktop app») que descargaste de Google Cloud.</p>
          <div class="inline"><button type="button" class="btn sm primary" disabled=${!!busy} onClick=${() => archivo.current.click()}>${busy === "cfg" ? "Cargando…" : "Cargar el archivo JSON"}</button></div>`}
      <span class="hint">La clave del archivo queda guardada solo en el servidor; nadie del equipo la puede ver.</span>
    </div>`;

    let mio;
    if (!st.configurado) mio = !st.puedeConfigurar && html`<span class="hint">Dirección todavía no ha configurado Google Calendar.</span>`;
    else if (st.conectado) {
      mio = html`<p class="hint">Conectado${st.email ? html` como <b>${st.email}</b>` : ""}. Las reuniones que agendes en el Cerebro quedan en tu Google Calendar, invitan a los asistentes y traen su enlace de Meet. Si mueves o cancelas una en Google, el Cerebro se entera en unos minutos.</p>
        ${st.error && html`<span class="err">${st.error}</span>`}
        <div class="inline wrap"><button type="button" class="btn sm" disabled=${!!busy} onClick=${() => call("sync", async () => { const y = await L.act.google("/sincronizar", "POST"); L.toast(y.total ? y.enviadas + " de " + y.total + " reuniones enviadas a Google." : "Tus próximas reuniones ya están en Google."); })}>${busy === "sync" ? "Enviando…" : "Enviar mis próximas reuniones"}</button>
          ${escritorio && st.error && html`<button type="button" class="btn sm primary" disabled=${!!busy} onClick=${conectar}>Volver a conectar</button>`}
          <button type="button" class="btn sm ghost danger" disabled=${!!busy} onClick=${() => call("des", async () => { await L.act.google("/desconectar", "POST"); await load(); })}>Desconectar</button></div>`;
    } else if (!escritorio) mio = html`<span class="hint">Conecta tu Google Calendar desde la app del Cerebro en tu PC.</span>`;
    else {
      mio = html`<p class="hint">Conecta tu cuenta @laparq.com: las reuniones que agendes aquí (o con /reunion en el chat) quedan en Google Calendar con su enlace de Meet e invitan a los asistentes.</p>
        <div class="inline"><button type="button" class="btn sm primary" disabled=${!!busy} onClick=${conectar}>${busy === "con" ? "Esperando a Google…" : "Conectar Google Calendar"}</button></div>
        ${busy === "con" && html`<span class="hint">Se abrió Google en tu navegador: elige tu cuenta @laparq.com y pulsa «Continuar» / «Permitir».</span>`}`;
    }
    return html`<div class="fld tg-box">${lbl}${mio}${config}${err && html`<span class="err">${err}</span>`}</div>`;
  }

  // Estado de una reunión en Google (para la vista de la reunión).
  function GoogleEstado({ ev }) {
    if (!ev || ev.kind === "entrega") return null;
    if (ev.gId) return html`<span class="hint g-ok">✓ En Google Calendar${ev.meetUrl ? " · con Meet" : ""}</span>`;
    if (ev.gEstado) return html`<span class="hint">${ev.gEstado}</span>`;
    return null;
  }

  Object.assign(L, { GoogleBox, GoogleEstado });
})();
