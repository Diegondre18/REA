/* LAP Cerebro: obra. Cronograma de hitos con pagos amarrados, comparador de cotizaciones de proveedores
   e informe semanal al cliente en PDF. */
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState } = hooks;
  const q = () => L.q, act = () => L.act;
  const num = (v) => Number(v) || 0;
  const $ = (n) => L.money(n);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ================= hitos de obra ================= */
  // Hitos típicos de una obra; peso = % del avance, pago = % del contrato de obra que se cobra al cumplirlo.
  const TIPICOS = [
    ["Preliminares e inicio de obra", 3, 10], ["Cimentación", 12, 10], ["Estructura", 20, 15], ["Mampostería y cubiertas", 12, 10],
    ["Instalaciones hidrosanitarias y eléctricas", 12, 10], ["Pañetes, estucos y cielos", 10, 10], ["Pisos y enchapes", 10, 10],
    ["Carpintería y ventanería", 9, 10], ["Pintura y acabados finales", 8, 5], ["Entrega y recibo a satisfacción", 4, 10],
  ];
  const hitosDe = (pid) => (L.state.hitos || []).filter((h) => h.proyecto === pid).sort((a, b) => (a.fecha || "").localeCompare(b.fecha || "") || num(a.orden) - num(b.orden));
  function avances(pid) {
    const hs = hitosDe(pid), t = L.todayIso();
    const tot = hs.reduce((a, h) => a + num(h.peso), 0) || 0;
    const real = hs.filter((h) => h.estado === "cumplido").reduce((a, h) => a + num(h.peso), 0);
    const prog = hs.filter((h) => h.fecha && h.fecha <= t).reduce((a, h) => a + num(h.peso), 0);
    return { hs, tot, real: tot ? (real / tot) * 100 : 0, prog: tot ? (prog / tot) * 100 : 0, atrasados: hs.filter((h) => h.estado !== "cumplido" && h.fecha && h.fecha < t) };
  }
  // Base del pago: el contrato de obra con el cliente (o el contrato total si no hay parte de obra).
  const baseObra = (pid) => { if (!L.G) return 0; const c = L.G.cliente(pid); return (c.porTipo && c.porTipo.obra && c.porTipo.obra.contrato) || c.contrato || 0; };

  function HitoForm({ project, hito, onClose }) {
    const dinero = q().canSeeMoney(project);
    const [f, setF] = useState(() => hito ? { ...hito } : { nombre: "", inicio: L.todayIso(), fecha: L.iso(L.addDays(L.today(), 14)), peso: 10, estado: "pendiente", pagoPct: 0, pagoValor: 0, notas: "" });
    const base = baseObra(project.id);
    const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "number" ? e.target.value : e.target.value });
    const guardar = async (e) => {
      e.preventDefault();
      if (!f.nombre.trim()) { L.toast("Ponle nombre al hito."); return; }
      if (!f.fecha) { L.toast("Pon la fecha en que debe cumplirse."); return; }
      const pct = num(f.pagoPct);
      const data = { nombre: f.nombre.trim().slice(0, 200), inicio: f.inicio || "", fecha: f.fecha, peso: Math.max(0, Math.min(100, num(f.peso))), estado: f.estado, notas: (f.notas || "").slice(0, 1000) };
      if (dinero) Object.assign(data, { pagoPct: pct, pagoValor: num(f.pagoValor) || (pct && base ? Math.round((base * pct) / 100) : 0) });
      const r = await act().save("hitos", hito ? hito.id : null, hito ? data : { ...data, proyecto: project.id, orden: hitosDe(project.id).length + 1 });
      if (r) { L.toast(hito ? "Hito guardado" : "Hito agregado"); onClose(); }
    };
    return html`<form class="glass panel hito-form" onSubmit=${guardar}>
      <div class="hito-grid">
        <label class="fld span2"><span class="lbl">Hito</span><input value=${f.nombre} onInput=${set("nombre")} placeholder="Estructura, entrega de cocina…" /></label>
        <label class="fld"><span class="lbl">Empieza</span><input type="date" value=${f.inicio || ""} onInput=${set("inicio")} /></label>
        <label class="fld"><span class="lbl">Debe cumplirse</span><input type="date" value=${f.fecha} onInput=${set("fecha")} /></label>
        <label class="fld"><span class="lbl">Peso en el avance (%)</span><input type="number" min="0" max="100" value=${f.peso} onInput=${set("peso")} /></label>
        ${dinero && html`<label class="fld"><span class="lbl">Se cobra al cumplirlo (%)</span><input type="number" min="0" max="100" step="0.5" value=${f.pagoPct} onInput=${(e) => setF({ ...f, pagoPct: e.target.value, pagoValor: 0 })} /></label>
          <label class="fld"><span class="lbl">o valor fijo</span><input type="number" min="0" step="1000" value=${f.pagoValor || ""} placeholder=${num(f.pagoPct) && base ? String(Math.round((base * num(f.pagoPct)) / 100)) : "0"} onInput=${set("pagoValor")} /></label>`}
      </div>
      ${dinero && html`<p class="hint">${base ? `El porcentaje se calcula sobre el contrato de obra (${$(base)}).` : "El proyecto no tiene contrato de obra en la calculadora: usa un valor fijo."} Al marcarlo cumplido se crea el cobro pendiente de facturar y se avisa a Administración.</p>`}
      <label class="fld"><span class="lbl">Notas</span><input value=${f.notas || ""} onInput=${set("notas")} placeholder="Condiciones para darlo por cumplido" /></label>
      <div class="inline">${hito && html`<button type="button" class="btn ghost sm" onClick=${async () => { if (confirm("¿Borrar este hito?") && await act().remove("hitos", hito.id)) { L.toast("Hito borrado"); onClose(); } }}>Borrar</button>`}<span class="spacer"></span>
        <button type="button" class="btn ghost" onClick=${onClose}>Cancelar</button><button type="submit" class="btn primary">${hito ? "Guardar" : "Agregar hito"}</button></div>
    </form>`;
  }

  function CronogramaObra({ project }) {
    const s = L.useStore();
    const [edit, setEdit] = useState(null); // null | "new" | id
    const puede = q().canSeeMoney(project); // quienes están a cargo y Gestión
    const dinero = puede;
    const a = avances(project.id);
    const t = L.todayIso();
    const cargar = async () => {
      const base = baseObra(project.id);
      let d = L.parse(project.start && project.start > t ? project.start : t);
      for (let i = 0; i < TIPICOS.length; i++) {
        const [nombre, peso, pct] = TIPICOS[i];
        const dias = Math.max(5, Math.round(peso * 1.5));
        const ini = L.iso(d), fin = L.iso(L.addDays(d, dias));
        await act().save("hitos", null, { proyecto: project.id, nombre, inicio: ini, fecha: fin, peso, estado: "pendiente", pagoPct: pct, pagoValor: base ? Math.round((base * pct) / 100) : 0, orden: i + 1 });
        d = L.addDays(d, dias + 1);
      }
      L.toast("Hitos típicos cargados: ajusta fechas, pesos y pagos");
    };
    const estado = async (h, est) => {
      const r = await act().save("hitos", h.id, { estado: est, fechaReal: est === "cumplido" ? h.fechaReal || t : "" });
      if (r && est === "cumplido") L.toast(num(h.pagoValor) && !h.cobro ? "Hito cumplido: se creó el cobro y se avisó a Administración" : "Hito cumplido");
    };
    const cobro = (h) => h.cobro && (s.cobros || []).find((c) => c.id === h.cobro);
    const rango = a.hs.length ? { a: a.hs.reduce((m, h) => (h.inicio && h.inicio < m ? h.inicio : m), a.hs[0].inicio || a.hs[0].fecha), b: a.hs.reduce((m, h) => (h.fecha > m ? h.fecha : m), a.hs[0].fecha) } : null;
    const span = rango ? Math.max(1, (L.parse(rango.b) - L.parse(rango.a)) / 864e5) : 1;
    const pos = (iso) => rango ? Math.max(0, Math.min(100, (((L.parse(iso) - L.parse(rango.a)) / 864e5) / span) * 100)) : 0;
    return html`<${L.Panel} title="Cronograma de obra" cls="span-12" action=${a.hs.length ? html`<span class=${L.cx("tag", a.real + 5 < a.prog && "warn")}>Real ${Math.round(a.real)} % · programado ${Math.round(a.prog)} %</span>` : null}>
      ${a.hs.length > 0 && html`<div class="obra-curva"><div class="oc-bar"><i class="prog" style=${{ width: a.prog + "%" }}></i><i class="real" style=${{ width: a.real + "%" }}></i></div>
        <p class="hint">${a.real + 5 < a.prog ? `La obra va ${Math.round(a.prog - a.real)} puntos atrás de lo programado.` : "La obra va al día con lo programado."}${a.atrasados.length ? ` ${L.plural(a.atrasados.length, "hito atrasado", "hitos atrasados")}.` : ""}${a.tot && a.tot !== 100 ? ` Los pesos suman ${a.tot} % (deberían sumar 100).` : ""}</p></div>`}
      <div class="hitos">${a.hs.map((h) => { const late = h.estado !== "cumplido" && h.fecha < t; const c = cobro(h); return edit === h.id ? html`<${HitoForm} key=${h.id} project=${project} hito=${h} onClose=${() => setEdit(null)} />` : html`<div class=${L.cx("hito", "st-" + h.estado, late && "late")} key=${h.id}>
        <span class="h-dot"></span>
        <div class="h-main"><b>${h.nombre}</b><small>${[h.inicio && L.fmtShort(h.inicio) + " → " + L.fmtShort(h.fecha), !h.inicio && L.fmtShort(h.fecha), h.peso && h.peso + " % de la obra", h.estado === "cumplido" && h.fechaReal && "cumplido el " + L.fmtShort(h.fechaReal), late && "atrasado"].filter(Boolean).join(" · ")}</small>
          ${rango && html`<span class="h-lane"><i style=${{ left: pos(h.inicio || h.fecha) + "%", width: Math.max(1.5, pos(h.fecha) - pos(h.inicio || h.fecha)) + "%" }}></i><b class="h-today" style=${{ left: pos(t) + "%" }}></b></span>`}</div>
        ${dinero && html`<div class="h-pago">${num(h.pagoValor) ? html`<b class="mono">${$(h.pagoValor)}</b><small>${c ? "cobro " + (c.estado === "pagado" ? "pagado" : c.estado === "facturado" ? "facturado" : "por facturar") : h.pagoPct ? h.pagoPct + " % del contrato" : "al cumplirse"}</small>` : html`<small class="muted">sin pago</small>`}</div>`}
        ${puede ? html`<div class="h-acts"><select aria-label="Estado del hito" value=${h.estado} onChange=${(e) => estado(h, e.target.value)}><option value="pendiente">Pendiente</option><option value="en_curso">En curso</option><option value="cumplido">Cumplido</option></select><button type="button" class="btn sm ghost" onClick=${() => setEdit(h.id)}>Editar</button></div>`
          : html`<span class="tag">${{ pendiente: "Pendiente", en_curso: "En curso", cumplido: "Cumplido" }[h.estado]}</span>`}
      </div>`; })}</div>
      ${edit === "new" && html`<${HitoForm} project=${project} onClose=${() => setEdit(null)} />`}
      ${!a.hs.length && edit !== "new" && html`<p class="note">Arma el cronograma de la obra por hitos: cada uno con fechas, cuánto pesa en el avance y qué porcentaje del contrato se le cobra al cliente al cumplirlo.</p>`}
      ${puede && edit !== "new" && html`<div class="inline wrap"><button type="button" class="btn sm" onClick=${() => setEdit("new")}>＋ Agregar hito</button>${!a.hs.length && html`<button type="button" class="btn sm ghost" onClick=${cargar}>Cargar hitos típicos de obra</button>`}</div>`}
    <//>`;
  }

  /* ================= comparador de cotizaciones ================= */
  function CotizForm({ project, cot, grupo, onClose }) {
    const s = L.useStore();
    const [f, setF] = useState(() => cot ? { ...cot } : { grupo: grupo || "", capitulo: "", proveedor: "", proveedorNombre: "", valor: "", iva: false, plazo: "", fecha: L.todayIso(), validez: "", incluye: "", ruta: "" });
    const provs = s.contactos.filter((c) => c.tipo === "proveedor" || c.tipo === "contratista").sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
    const caps = [...new Set((s.presupuesto || []).filter((x) => x.proyecto === project.id && x.capitulo).map((x) => x.capitulo))];
    const grupos = [...new Set((s.cotizaciones || []).filter((x) => x.proyecto === project.id).map((x) => x.grupo))];
    const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
    const guardar = async (e) => {
      e.preventDefault();
      const prov = provs.find((c) => c.id === f.proveedor);
      const nombre = prov ? prov.nombre : (f.proveedorNombre || "").trim();
      if (!f.grupo.trim() || !nombre || !num(f.valor)) { L.toast("Falta qué se cotiza, el proveedor o el valor."); return; }
      const data = { grupo: f.grupo.trim().slice(0, 200), capitulo: f.capitulo || "", proveedor: prov ? prov.id : "", proveedorNombre: nombre.slice(0, 200), valor: num(f.valor), iva: !!f.iva, plazo: num(f.plazo), fecha: f.fecha || "", validez: f.validez || "", incluye: (f.incluye || "").slice(0, 2000), ruta: (f.ruta || "").slice(0, 1000) };
      const r = await act().save("cotizaciones", cot ? cot.id : null, cot ? data : { ...data, proyecto: project.id, estado: "recibida", by: s.me.id });
      if (r) { L.toast(cot ? "Cotización guardada" : "Cotización agregada"); onClose(); }
    };
    return html`<form class="glass panel hito-form" onSubmit=${guardar}>
      <div class="hito-grid">
        <label class="fld span2"><span class="lbl">Qué se cotiza</span><input list="cot-grupos" value=${f.grupo} onInput=${set("grupo")} placeholder="Carpintería de cocina, ventanería…" /><datalist id="cot-grupos">${grupos.map((g) => html`<option key=${g} value=${g} />`)}</datalist></label>
        <label class="fld"><span class="lbl">Capítulo del presupuesto</span><select value=${f.capitulo} onChange=${set("capitulo")}><option value="">Sin capítulo</option>${caps.map((c) => html`<option key=${c} value=${c}>${c}</option>`)}</select></label>
        <label class="fld"><span class="lbl">Proveedor</span><select value=${f.proveedor} onChange=${set("proveedor")}><option value="">Escribir el nombre…</option>${provs.map((c) => html`<option key=${c.id} value=${c.id}>${c.nombre}</option>`)}</select></label>
        ${!f.proveedor && html`<label class="fld"><span class="lbl">Nombre del proveedor</span><input value=${f.proveedorNombre} onInput=${set("proveedorNombre")} /></label>`}
        <label class="fld"><span class="lbl">Valor</span><input type="number" min="0" step="1000" value=${f.valor} onInput=${set("valor")} /></label>
        <label class="fld"><span class="lbl">Plazo (días)</span><input type="number" min="0" value=${f.plazo} onInput=${set("plazo")} /></label>
        <label class="fld"><span class="lbl">Válida hasta</span><input type="date" value=${f.validez} onInput=${set("validez")} /></label>
      </div>
      <label class="check"><input type="checkbox" checked=${f.iva} onChange=${set("iva")} /><span>El valor incluye IVA</span></label>
      <label class="fld"><span class="lbl">Qué incluye (y qué no)</span><input value=${f.incluye} onInput=${set("incluye")} placeholder="Incluye instalación y transporte; no incluye mesones" /></label>
      <label class="fld"><span class="lbl">Archivo de la cotización</span><input class="mono" value=${f.ruta} onInput=${set("ruta")} placeholder="Ruta del PDF o enlace" /></label>
      <div class="inline">${cot && html`<button type="button" class="btn ghost sm" onClick=${async () => { if (confirm("¿Borrar esta cotización?") && await act().remove("cotizaciones", cot.id)) { L.toast("Cotización borrada"); onClose(); } }}>Borrar</button>`}<span class="spacer"></span>
        <button type="button" class="btn ghost" onClick=${onClose}>Cancelar</button><button type="submit" class="btn primary">${cot ? "Guardar" : "Agregar cotización"}</button></div>
    </form>`;
  }

  function Cotizaciones({ project }) {
    const s = L.useStore();
    const [edit, setEdit] = useState(null); // null | {grupo} | id
    const list = (s.cotizaciones || []).filter((c) => c.proyecto === project.id);
    const grupos = [...new Set(list.map((c) => c.grupo))].sort((a, b) => a.localeCompare(b, "es"));
    const presCap = (cap) => cap ? (s.presupuesto || []).filter((x) => x.proyecto === project.id && x.capitulo === cap).reduce((a, x) => a + num(x.total), 0) : 0;
    const fin = q().isFin();
    const elegir = async (c) => {
      const otras = list.filter((x) => x.grupo === c.grupo && x.id !== c.id && x.estado !== "descartada");
      if (!await act().save("cotizaciones", c.id, { estado: "elegida" })) return;
      for (const x of otras) await act().save("cotizaciones", x.id, { estado: "descartada" });
      if (fin && confirm(`¿Crear el contrato con ${c.proveedorNombre} por ${$(c.valor)}? Queda en la pestaña Finanzas para registrar sus pagos.`)) {
        const r = await act().save("contratos", null, { proyecto: project.id, proveedor: c.proveedor || "", proveedorNombre: c.proveedorNombre, objeto: c.grupo + (c.incluye ? ". " + c.incluye : ""), capitulo: c.capitulo || "", valor: c.valor, fecha: L.todayIso(), estado: "vigente", notas: "Desde la cotización del " + (c.fecha ? L.fmtShort(c.fecha) : "") + "." });
        if (r) L.toast("Contrato creado");
      } else L.toast(`Elegida la de ${c.proveedorNombre}`);
    };
    return html`<${L.Panel} title="Cotizaciones de proveedores" cls="span-12" action=${html`<button type="button" class="btn sm" onClick=${() => setEdit({ grupo: "" })}>＋ Cotización</button>`}>
      ${edit && typeof edit === "object" && html`<${CotizForm} project=${project} grupo=${edit.grupo} onClose=${() => setEdit(null)} />`}
      ${grupos.map((g) => {
        const cs = list.filter((c) => c.grupo === g).sort((a, b) => num(a.valor) - num(b.valor));
        const min = Math.min(...cs.filter((c) => c.estado !== "descartada").map((c) => num(c.valor)).concat(cs.map((c) => num(c.valor))));
        const cap = cs.find((c) => c.capitulo) && cs.find((c) => c.capitulo).capitulo;
        const pres = presCap(cap);
        const t = L.todayIso();
        return html`<div class="cot-grupo" key=${g}>
          <div class="cot-head"><b>${g}</b><small class="muted">${[cap && "capítulo " + cap, pres && "presupuestado " + $(pres), L.plural(cs.length, "cotización", "cotizaciones")].filter(Boolean).join(" · ")}</small><span class="spacer"></span><button type="button" class="btn sm ghost" onClick=${() => setEdit({ grupo: g })}>＋ Otra para comparar</button></div>
          <div class="cot-rows">${cs.map((c) => edit === c.id ? html`<${CotizForm} key=${c.id} project=${project} cot=${c} onClose=${() => setEdit(null)} />` : html`<div class=${L.cx("cot-row", "st-" + (c.estado || "recibida"), num(c.valor) === min && "best")} key=${c.id}>
            <div class="cot-prov"><b>${c.proveedorNombre}</b><small>${[c.incluye, c.validez && (c.validez < t ? "venció el " : "válida hasta ") + L.fmtShort(c.validez)].filter(Boolean).join(" · ")}</small></div>
            <div class="cot-val"><b class="mono">${$(c.valor)}</b><small>${c.iva ? "con IVA" : "sin IVA"}${num(c.valor) === min ? " · la más baja" : " · +" + Math.round(((num(c.valor) - min) / (min || 1)) * 100) + " %"}${pres ? " · " + Math.round((num(c.valor) / pres) * 100) + " % del presupuesto" : ""}</small></div>
            <div class="cot-plazo">${c.plazo ? L.plural(c.plazo, "día", "días") : html`<span class="muted">—</span>`}</div>
            <div class="cot-acts">${c.ruta && html`<${L.PathBlock} path=${c.ruta} />`}
              ${c.estado === "elegida" ? html`<span class="tag">✓ Elegida</span>` : c.estado === "descartada" ? html`<span class="tag light">Descartada</span>` : html`<button type="button" class="btn sm primary" onClick=${() => elegir(c)}>Elegir</button>`}
              <button type="button" class="btn sm ghost" onClick=${() => setEdit(c.id)}>Editar</button></div>
          </div>`)}</div>
        </div>`;
      })}
      ${!grupos.length && !edit && html`<p class="note">Registra las cotizaciones de cada cosa (carpintería, ventanería, enchapes…) para compararlas lado a lado contra el presupuesto. La elegida se vuelve contrato con un clic.</p>`}
    <//>`;
  }

  /* ================= informe semanal al cliente (PDF) ================= */
  function informeHtml(project, desde, hasta, comentario) {
    const s = L.state, p = project;
    const sym = document.getElementById("lap-sym");
    const logo = sym ? `<svg viewBox="${sym.getAttribute("viewBox")}" class="logo">${sym.innerHTML}</svg>` : "";
    const base = location.href.replace(/#.*$/, "").replace(/[^/]*$/, "");
    const enRango = (d) => d && d >= desde && d <= hasta;
    const a = avances(p.id);
    const visitas = s.visitas.filter((v) => v.project === p.id).sort((x, y) => y.fecha.localeCompare(x.fecha));
    const ultAv = visitas[0] ? num(visitas[0].avance) : null;
    const avance = a.hs.length ? Math.round(a.real) : ultAv;
    const hitosSem = a.hs.filter((h) => h.estado === "cumplido" && enRango(h.fechaReal));
    const prox = L.iso(L.addDays(L.parse(hasta), 14));
    const hitosProx = a.hs.filter((h) => h.estado !== "cumplido" && h.fecha <= prox);
    const tareasHechas = s.tareas.filter((x) => x.project === p.id && x.status === "terminado" && enRango(x.doneAt));
    const proxTareas = s.tareas.filter((x) => x.project === p.id && x.status !== "terminado" && x.due && x.due <= prox).sort(L.byDue).slice(0, 12);
    const decis = (s.decisiones || []).filter((d) => d.project === p.id && enRango(d.fecha));
    const visSem = visitas.filter((v) => enRango(v.fecha));
    const reun = s.eventos.filter((e) => e.project === p.id && e.date > hasta && e.date <= prox).sort((x, y) => L.eventStamp(x).localeCompare(L.eventStamp(y)));
    const fotos = [
      ...(s.fotosObra || []).filter((f) => f.proyecto === p.id && enRango(f.fecha)).map((f) => ({ src: L.pbFile(f, f.foto, "480x0"), nota: f.nota, fecha: f.fecha })),
      ...(s.actas || []).filter((x) => x.proyecto === p.id && enRango(x.fecha)).flatMap((x) => (x.fotos || []).map((n) => ({ src: L.pbFile(x, n), nota: (x.fotosNotas || {})[n] || "", fecha: x.fecha }))),
    ].slice(0, 8);
    const li = (arr) => arr.length ? `<ul>${arr.join("")}</ul>` : `<p class="muted">—</p>`;
    const per = `${L.fmtShort(desde)} al ${L.fmtShort(hasta)}`;
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><base href="${base}"><title>Informe semanal ${esc(p.name)}</title><style>
      @font-face { font-family: "Hanken Grotesk"; font-weight: 400; src: url("vendor/fonts/hanken-grotesk-400.woff2") format("woff2"); }
      @font-face { font-family: "Hanken Grotesk"; font-weight: 600; src: url("vendor/fonts/hanken-grotesk-600.woff2") format("woff2"); }
      @page { size: Letter; margin: 16mm 15mm 18mm; }
      * { box-sizing: border-box; } body { font: 10.5pt/1.5 "Hanken Grotesk", sans-serif; color: #17213b; margin: 0; }
      header { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #0057ff; padding-bottom: 10px; margin-bottom: 14px; }
      .logo { width: 46px; height: 40px; color: #0057ff; } .brand b { display: block; letter-spacing: .32em; font-size: 13pt; } .brand small { color: #5b6476; }
      header .num { margin-left: auto; text-align: right; } header .num b { font-size: 14pt; color: #0057ff; display: block; }
      h1 { font-size: 18pt; font-weight: 600; margin: 4px 0 2px; } .sub { color: #5b6476; margin: 0 0 12px; }
      h2 { font-size: 10pt; letter-spacing: .16em; text-transform: uppercase; color: #0057ff; margin: 18px 0 6px; }
      .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; } .kpi { border: 1px solid #dfe3ec; border-radius: 6px; padding: 8px 10px; } .kpi b { font-size: 18pt; font-weight: 600; display: block; } .kpi small { color: #5b6476; }
      .bar { height: 10px; background: #e6ebf5; border-radius: 5px; overflow: hidden; position: relative; margin-top: 6px; } .bar i { position: absolute; top: 0; left: 0; height: 100%; } .bar .prog { background: #b9cbf5; } .bar .real { background: #0057ff; }
      ul { margin: 0; padding-left: 18px; } li { margin: 2px 0; } .muted { color: #8a92a6; }
      table { width: 100%; border-collapse: collapse; font-size: 9.5pt; } td, th { border-bottom: 1px solid #dfe3ec; padding: 5px 6px; text-align: left; vertical-align: top; } th { color: #5b6476; font-weight: 600; font-size: 8.5pt; }
      .com { background: #f3f6fc; border-left: 3px solid #0057ff; padding: 8px 12px; white-space: pre-wrap; }
      .fotos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } figure { margin: 0; break-inside: avoid; } figure img { width: 100%; height: 190px; object-fit: cover; border-radius: 4px; } figcaption { font-size: 8.5pt; color: #5b6476; }
      footer { position: fixed; bottom: -10mm; left: 0; right: 0; font-size: 8pt; color: #8a92a6; display: flex; justify-content: space-between; }
    </style></head><body>
      <header>${logo}<div class="brand"><b>LAP</b><small>Left Angle Partnership</small></div><div class="num"><small>Informe semanal</small><b>${esc(per)}</b></div></header>
      <h1>${esc((p.code ? p.code + " · " : "") + p.name)}</h1><p class="sub">${esc([p.client, L.PHASE[p.phase] && L.PHASE[p.phase].label].filter(Boolean).join(" · "))}</p>
      <div class="kpis">
        <div class="kpi"><b>${avance != null ? avance + " %" : "—"}</b><small>Avance de obra${a.hs.length ? " (programado " + Math.round(a.prog) + " %)" : ultAv != null ? " según la última visita" : ""}</small>${avance != null ? `<div class="bar">${a.hs.length ? `<i class="prog" style="width:${a.prog}%"></i>` : ""}<i class="real" style="width:${avance}%"></i></div>` : ""}</div>
        <div class="kpi"><b>${hitosSem.length + tareasHechas.length}</b><small>Hitos y entregas cumplidos en la semana</small></div>
        <div class="kpi"><b>${visSem.length}</b><small>${visSem.length === 1 ? "Visita de obra" : "Visitas de obra"} en la semana</small></div>
      </div>
      ${comentario ? `<h2>Resumen</h2><div class="com">${esc(comentario)}</div>` : ""}
      <h2>Lo que se hizo</h2>${li([...hitosSem.map((h) => `<li><b>${esc(h.nombre)}</b> · hito cumplido el ${esc(L.fmtShort(h.fechaReal))}</li>`), ...tareasHechas.map((x) => `<li>${esc(x.title)}</li>`), ...visSem.filter((v) => v.resumen).map((v) => `<li>Visita del ${esc(L.fmtShort(v.fecha))}: ${esc(String(v.resumen).slice(0, 400))}</li>`)])}
      ${decis.length ? `<h2>Decisiones de la semana</h2><table><tr><th>Fecha</th><th>Decisión</th><th>Aprobó</th></tr>${decis.map((d) => `<tr><td>${esc(L.fmtShort(d.fecha))}</td><td>${d.tema ? "<b>" + esc(d.tema) + ".</b> " : ""}${esc(d.decision)}</td><td>${esc(d.aprobo || "")}</td></tr>`).join("")}</table>` : ""}
      <h2>Próximos pasos (dos semanas)</h2>${li([...hitosProx.map((h) => `<li><b>${esc(h.nombre)}</b> · ${h.fecha < L.todayIso() ? "atrasado, era para el " : "para el "}${esc(L.fmtShort(h.fecha))}</li>`), ...proxTareas.map((x) => `<li>${esc(x.title)} · ${esc(L.fmtShort(x.due))}</li>`), ...reun.map((e) => `<li>Reunión: ${esc(e.title)} · ${esc(L.fmtShort(e.date))}${e.time ? " " + esc(L.hora12 ? L.hora12(e.time) : e.time) : ""}</li>`)])}
      ${fotos.length ? `<h2>Registro fotográfico</h2><div class="fotos">${fotos.map((f) => `<figure><img src="${f.src}"><figcaption>${esc(f.nota || "")} ${esc(L.fmtShort(f.fecha))}</figcaption></figure>`).join("")}</div>` : ""}
      <footer><span>LAP · Informe semanal · ${esc(p.name)}</span><span>Generado el ${esc(L.fmtLong(L.todayIso()))}</span></footer>
    </body></html>`;
  }
  function InformeSheet({ id }) {
    const p = q().project(id);
    const hoy = L.today();
    const [desde, setDesde] = useState(L.iso(L.addDays(hoy, -6)));
    const [hasta, setHasta] = useState(L.iso(hoy));
    const [com, setCom] = useState("");
    const [busy, setBusy] = useState(false);
    if (!p) return null;
    const generar = async () => {
      setBusy(true);
      const doc = informeHtml(p, desde, hasta, com.trim());
      const name = `Informe ${(p.code || p.name || "").replace(/[\\/:*?"<>|]/g, "")} ${hasta}.pdf`.replace(/\s+/g, " ");
      try {
        if (L.desk && L.desk.printPdf) {
          const r = await L.desk.printPdf(doc, name);
          if (r && r.ok) { L.toast("Informe guardado en PDF"); L.closeSheet(); } else if (r && !r.canceled) L.toast("No se pudo crear el PDF" + (r.error ? ": " + r.error : "."));
        } else {
          const w = window.open("", "_blank");
          if (!w) { L.toast("El navegador bloqueó la ventana del informe."); return; }
          w.document.write(doc); w.document.close(); setTimeout(() => w.print(), 800);
        }
      } finally { setBusy(false); }
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary" disabled=${busy}>${busy ? "Generando…" : "Generar PDF"}</button>`;
    return html`<${L.Sheet} title="Informe semanal al cliente" onClose=${L.closeSheet} onSubmit=${generar} footer=${footer}>
      <p class="muted">Junta lo de la semana de ${p.name}: avance, hitos y tareas cumplidas, visitas, decisiones, próximos pasos y las fotos de obra. Sale con la imagen de LAP, listo para enviar.</p>
      <div class="two"><${L.Field} label="Desde" id="inf-d"><input id="inf-d" type="date" value=${desde} onInput=${(e) => setDesde(e.target.value)} /><//><${L.Field} label="Hasta" id="inf-h"><input id="inf-h" type="date" value=${hasta} onInput=${(e) => setHasta(e.target.value)} /><//></div>
      <${L.Field} label="Mensaje para el cliente (opcional)" id="inf-c" hint="Va arriba como resumen."><textarea id="inf-c" value=${com} onInput=${(e) => setCom(e.target.value)} placeholder="Esta semana terminamos la estructura del segundo piso…"></textarea><//>
    <//>`;
  }

  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), "informe-semanal": InformeSheet };
  Object.assign(L, { CronogramaObra, Cotizaciones, informeHtml, obraAvances: avances });
})();
