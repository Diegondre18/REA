// Pantallas de Gestión: tablero, mapa de proyectos con semáforo, estado de pagos (cliente y proveedores),
// presupuesto y control de costos (con importación de Excel), flujo de caja, gastos fijos, horas y rentabilidad.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks } = L;
  const { useState, useMemo } = hooks;
  const q = () => L.q;
  const act = () => L.act;
  const G = () => L.G;
  const Icon = (p) => html`<${L.Icon} ...${p} />`;
  const num = (v) => Number(v) || 0;
  const sum = (arr, fn) => (arr || []).reduce((a, x) => a + num(fn(x)), 0);
  const $ = (n) => L.money(n);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const pname = (pid) => { const p = q().project(pid); return p ? (p.code ? p.code + " · " : "") + p.name : "Sin proyecto"; };
  const h1 = (n) => (Math.round(num(n) * 10) / 10).toLocaleString("es-CO");

  /* ---------- semáforo ---------- */
  const COLORS = { verde: "#22a06b", amarillo: "#e5a000", rojo: "#e5484d", gris: "#a0a7b0" };
  const WORD = { verde: "Bien", amarillo: "Atención", rojo: "En riesgo", gris: "Sin datos" };
  function Luz({ level, size = 12, title }) {
    return html`<i class="luz" style=${{ width: size + "px", height: size + "px", background: COLORS[level] || COLORS.gris }} title=${title || WORD[level]} aria-label=${title || WORD[level]}></i>`;
  }
  function Semaforo({ pid, compact }) {
    L.useStore();
    const s = G().semaforo(pid);
    if (compact) return html`<span class="sema-mini" title=${s.dims.map((d) => d.label + ": " + d.txt).join("\n")}><${Luz} level=${s.total} size=${10} /></span>`;
    return html`<div class="sema glass">
      <div class="sema-total"><${Luz} level=${s.total} size=${18} /><b>${WORD[s.total]}</b></div>
      <div class="sema-dims">${s.dims.map((d) => html`<div class="sema-dim" key=${d.k}><${Luz} level=${d.level} /><span><b>${d.label}</b><small>${d.txt}</small></span></div>`)}</div>
    </div>`;
  }

  const STATE_KEY = { proyecto_finanzas: "pfin", pagos_proveedor: "pagosProv", gastos_fijos: "gastosFijos", premios_semana: "premiosSemana" };
  /* ---------- formulario genérico ---------- */
  // defaults: { col, title, fields: [{ k, label, type, options, required }], data, after }
  function GForm({ id, defaults }) {
    const s = L.useStore();
    const { col, title, fields, data = {} } = defaults || {};
    const rec = id ? (s[STATE_KEY[col] || col] || []).find((x) => x.id === id) : null;
    const [f, setF] = useState(() => { const o = {}; fields.forEach((x) => { o[x.k] = rec ? rec[x.k] : data[x.k] !== undefined ? data[x.k] : x.type === "bool" ? false : ""; }); return o; });
    const [err, setErr] = useState("");
    const save = async () => {
      const miss = fields.find((x) => x.required && (f[x.k] === "" || f[x.k] === null || f[x.k] === undefined));
      if (miss) { setErr("Falta: " + miss.label); return; }
      const body = { ...data };
      fields.forEach((x) => { body[x.k] = x.type === "number" || x.type === "money" ? (f[x.k] === "" ? 0 : num(f[x.k])) : f[x.k]; });
      const r = await act().save(col, id || null, body);
      if (r) { L.toast("Guardado"); L.closeSheet(); }
    };
    const remove = async () => { if (await act().remove(col, id)) { L.toast("Borrado"); L.closeSheet(); } };
    const field = (x) => {
      const v = f[x.k] === undefined || f[x.k] === null ? "" : f[x.k];
      const set = (val) => setF((o) => ({ ...o, [x.k]: val }));
      const idf = "gf-" + x.k;
      let input;
      if (x.type === "select") input = html`<select id=${idf} value=${v} onChange=${(e) => set(e.target.value)}>${(x.options || []).map((o) => html`<option key=${o.id} value=${o.id}>${o.label}</option>`)}</select>`;
      else if (x.type === "bool") return html`<label class="check" key=${x.k}><input type="checkbox" checked=${!!v} onChange=${(e) => set(e.target.checked)} /><span><b>${x.label}</b>${x.hint && html`<small>${x.hint}</small>`}</span></label>`;
      else if (x.type === "textarea") input = html`<textarea id=${idf} rows="3" value=${v} onInput=${(e) => set(e.target.value)}></textarea>`;
      else if (x.type === "date") input = html`<input id=${idf} type="date" value=${v} onInput=${(e) => set(e.target.value)} />`;
      else if (x.type === "number" || x.type === "money") input = html`<input id=${idf} type="number" step=${x.step || (x.type === "money" ? "1000" : "any")} value=${v} onInput=${(e) => set(e.target.value)} />`;
      else input = html`<input id=${idf} value=${v} onInput=${(e) => set(e.target.value)} placeholder=${x.placeholder || ""} />`;
      return html`<${L.Field} key=${x.k} label=${x.label + (x.type === "money" && v !== "" ? " · " + $(v) : "")} id=${idf} hint=${x.hint}>${input}<//>`;
    };
    const footer = html`${id && html`<${L.DeleteButton} onConfirm=${remove} />`}<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    return html`<${L.Sheet} title=${title || "Editar"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      ${rec && rec.soporte && html`<div class="fld"><span class="lbl">Soporte (factura o comprobante)</span>${/\.pdf$/i.test(rec.soporte)
        ? html`<a class="btn sm" href=${L.pbFile(rec, rec.soporte)} download>Descargar el PDF</a>`
        : html`<img class="soporte-img" src=${L.pbFile(rec, rec.soporte, "480x0")} alt="Foto de la factura o el comprobante" />`}</div>`}
      ${fields.map(field)}${err && html`<p class="err">${err}</p>`}
    <//>`;
  }
  const open = (col, id, title, fields, data) => L.openSheet("g-form", id || null, { col, title, fields, data });

  /* ---------- formularios de cada cosa ---------- */
  const F = {
    pfin: (pid, id) => open("proyecto_finanzas", id, "Datos del proyecto", [
      { k: "valorContrato", label: "Valor del contrato con el cliente", type: "money", hint: "Todo lo que paga el cliente al estudio: diseño y obra." },
      { k: "horasPresupuesto", label: "Horas presupuestadas del equipo", type: "number" },
      { k: "margenObjetivo", label: "Margen objetivo (%)", type: "number", hint: "Si lo dejas en 0 se usa el de los ajustes de Gestión." },
      { k: "notas", label: "Notas", type: "textarea" },
    ], { proyecto: pid }),
    contrato: (pid, id) => open("contratos", id, id ? "Contrato con proveedor" : "Nuevo contrato con proveedor", [
      { k: "proveedorNombre", label: "Proveedor", required: true, placeholder: "Carpintería, contratista de obra…" },
      { k: "objeto", label: "Objeto del contrato", required: true },
      { k: "capitulo", label: "Capítulo del presupuesto", placeholder: "Opcional" },
      { k: "valor", label: "Valor del contrato", type: "money", required: true },
      { k: "fecha", label: "Fecha", type: "date" },
      { k: "estado", label: "Estado", type: "select", options: [{ id: "vigente", label: "Vigente" }, { id: "terminado", label: "Terminado" }] },
      { k: "notas", label: "Notas", type: "textarea" },
    ], { proyecto: pid, estado: "vigente", fecha: L.todayIso() }),
    adicional: (cid, id) => open("adicionales", id, "Adicional", [
      { k: "descripcion", label: "Qué se adicionó", required: true },
      { k: "valor", label: "Valor", type: "money", required: true },
      { k: "fecha", label: "Fecha", type: "date" },
      { k: "aprobado", label: "Aprobado", type: "bool", hint: "Solo los adicionales aprobados suman a lo que se le debe al proveedor." },
    ], { contrato: cid, fecha: L.todayIso() }),
    pago: (cid, id, adicional) => open("pagos_proveedor", id, adicional ? "Pago de adicional" : "Pago a proveedor", [
      { k: "fecha", label: "Fecha", type: "date", required: true },
      { k: "valor", label: "Valor", type: "money", required: true },
      { k: "concepto", label: "Concepto", placeholder: "Anticipo, acta de avance #2…" },
      { k: "factura", label: "Factura o comprobante" },
      { k: "adicional", label: "Es pago de un adicional", type: "bool" },
    ], { contrato: cid, fecha: L.todayIso(), adicional: !!adicional }),
    costo: (pid, id) => open("costos", id, "Costo real", [
      { k: "fecha", label: "Fecha", type: "date" },
      { k: "capitulo", label: "Capítulo" },
      { k: "descripcion", label: "Descripción", required: true },
      { k: "proveedor", label: "Proveedor" },
      { k: "factura", label: "Factura" },
      { k: "tipo", label: "Tipo", type: "select", options: [["material", "Material"], ["mano_obra", "Mano de obra"], ["equipo", "Equipo"], ["transporte", "Transporte"], ["otro", "Otro"]].map(([id2, label]) => ({ id: id2, label })) },
      { k: "valor", label: "Valor", type: "money", required: true },
    ], { proyecto: pid, fecha: L.todayIso(), tipo: "material" }),
    flujo: (id, data) => open("flujo", id, "Movimiento de caja", [
      { k: "fecha", label: "Fecha", type: "date", required: true },
      { k: "tipo", label: "Tipo", type: "select", options: [{ id: "ingreso", label: "Ingreso" }, { id: "egreso", label: "Egreso" }] },
      { k: "concepto", label: "Concepto", required: true },
      { k: "categoria", label: "Categoría", placeholder: "Honorarios, obra, impuestos, préstamo…" },
      { k: "valor", label: "Valor", type: "money", required: true },
      { k: "estado", label: "Estado", type: "select", options: [{ id: "proyectado", label: "Proyectado" }, { id: "real", label: "Real (ya pasó)" }] },
      { k: "proyecto", label: "Proyecto", type: "select", options: [{ id: "", label: "De la oficina (sin proyecto)" }, ...L.state.proyectos.map((p) => ({ id: p.id, label: pname(p.id) }))] },
    ], { fecha: L.todayIso(), tipo: "egreso", estado: "proyectado", proyecto: "", ...(data || {}) }),
    gasto: (id) => open("gastos_fijos", id, "Gasto fijo de la oficina", [
      { k: "concepto", label: "Concepto", required: true, placeholder: "Arriendo, internet, contador…" },
      { k: "categoria", label: "Categoría", type: "select", options: CATS },
      { k: "valor", label: "Valor", type: "money", required: true },
      { k: "periodicidad", label: "Cada cuánto se paga", type: "select", options: [["mensual", "Mensual"], ["bimestral", "Cada 2 meses"], ["trimestral", "Cada 3 meses"], ["semestral", "Cada 6 meses"], ["anual", "Anual"]].map(([id2, label]) => ({ id: id2, label })) },
      { k: "diaPago", label: "Día de pago", type: "number" },
      { k: "activo", label: "Activo", type: "bool" },
      { k: "notas", label: "Notas", type: "textarea" },
    ], { categoria: "otro", periodicidad: "mensual", activo: true }),
    tarifa: (uid, id) => open("tarifas", id, "Costo por hora de " + q().name(uid), [
      { k: "valorHora", label: "Costo de una hora de trabajo", type: "money", required: true, hint: "Salario más prestaciones dividido entre las horas del mes. Solo lo ven Dirección, Administración y Gestión." },
    ], { user: uid }),
    tiempo: (id, data) => open("tiempos", id, "Tiempo trabajado", [
      { k: "fecha", label: "Fecha", type: "date", required: true },
      { k: "proyecto", label: "Proyecto", type: "select", options: [{ id: "", label: "Sin proyecto" }, ...L.state.proyectos.map((p) => ({ id: p.id, label: pname(p.id) }))] },
      { k: "minutos", label: "Minutos en horario", type: "number" },
      { k: "extra", label: "Minutos extra (fuera de horario)", type: "number" },
      { k: "nota", label: "Nota" },
    ], { fecha: L.todayIso(), user: L.state.me.id, auto: false, ...(data || {}) }),
  };
  const CATS = [["arriendo", "Arriendo"], ["servicios", "Servicios públicos"], ["nomina", "Nómina"], ["seguridad_social", "Seguridad social"], ["software", "Software y licencias"], ["contabilidad", "Contabilidad"], ["impuestos", "Impuestos"], ["mantenimiento", "Mantenimiento"], ["transporte", "Transporte"], ["otro", "Otro"]].map(([id, label]) => ({ id, label }));

  /* ---------- importar Excel ---------- */
  const KINDS = {
    presupuesto: { label: "Presupuesto", cols: [["capitulo", "Capítulo"], ["codigo", "Ítem / código"], ["descripcion", "Descripción"], ["unidad", "Unidad"], ["cantidad", "Cantidad"], ["valorUnitario", "Valor unitario"], ["total", "Valor total"]],
      guess: { capitulo: /cap[ií]tulo|grupo/, codigo: /^(i?tem|c[oó]d|no\.?|n[°º])/, descripcion: /descrip|actividad|concepto|nombre/, unidad: /^(und|un|unidad|u\.?)$/, cantidad: /cant/, valorUnitario: /unit|v\.?\s*u|precio/, total: /total|parcial|valor$/ } },
    costos: { label: "Control de costos", cols: [["fecha", "Fecha"], ["capitulo", "Capítulo"], ["codigo", "Ítem / código"], ["descripcion", "Descripción"], ["proveedor", "Proveedor"], ["factura", "Factura"], ["valor", "Valor"]],
      guess: { fecha: /fecha/, capitulo: /cap[ií]tulo|grupo/, codigo: /^(i?tem|c[oó]d)/, descripcion: /descrip|concepto|detalle/, proveedor: /proveed|tercero|beneficiario/, factura: /factura|doc|comprobante/, valor: /valor|total|monto|costo/ } },
    flujo: { label: "Flujo de caja", cols: [["fecha", "Fecha"], ["concepto", "Concepto"], ["categoria", "Categoría"], ["ingreso", "Ingreso"], ["egreso", "Egreso"], ["valor", "Valor (si hay una sola columna)"], ["tipo", "Tipo (ingreso/egreso)"]],
      guess: { fecha: /fecha|mes/, concepto: /concepto|descrip|detalle/, categoria: /categ|rubro|cuenta/, ingreso: /ingreso|entrada|cr[eé]dito/, egreso: /egreso|salida|gasto|d[eé]bito/, valor: /^valor|monto/, tipo: /^tipo/ } },
  };
  // Números como "$ 1.234.567,89", "1,234,567.89" o con paréntesis negativos.
  function parseNum(v) {
    if (typeof v === "number") return v;
    let t = String(v == null ? "" : v).trim();
    if (!t) return null;
    const neg = /^\(.*\)$/.test(t) || /^-/.test(t);
    t = t.replace(/[^\d.,]/g, "");
    if (!t) return null;
    const lc = t.lastIndexOf(","), ld = t.lastIndexOf(".");
    if (lc > -1 && ld > -1) t = lc > ld ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    else if (lc > -1) t = /,\d{1,2}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
    else if (ld > -1 && /\.\d{3}(\.|$)/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, "");
    const n = Number(t);
    return Number.isFinite(n) ? (neg ? -n : n) : null;
  }
  function parseDate(v) {
    if (v instanceof Date && !isNaN(v)) return L.iso(v);
    if (typeof v === "number" && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 864e5)); return L.iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); }
    const t = String(v || "").trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(t);
    if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
    return "";
  }
  function ImportSheet({ defaults }) {
    const s = L.useStore();
    const [kind, setKind] = useState((defaults && defaults.kind) || "presupuesto");
    const [proyecto, setProyecto] = useState((defaults && defaults.proyecto) || "");
    const [book, setBook] = useState(null); // { name, sheets: { nombre: rows[][] } }
    const [hoja, setHoja] = useState("");
    const [headerRow, setHeaderRow] = useState(0);
    const [map, setMap] = useState({});
    const [modo, setModo] = useState("reemplazar");
    const [busy, setBusy] = useState("");
    const K = KINDS[kind];
    const rows = book && hoja ? book.sheets[hoja] || [] : [];
    const headers = (rows[headerRow] || []).map((h) => String(h == null ? "" : h).trim());
    const autoMap = (hdrs, k) => {
      const m = {};
      for (const [field] of KINDS[k].cols) {
        const re = KINDS[k].guess[field];
        const i = hdrs.findIndex((h, j) => re && re.test(h.toLowerCase()) && !Object.values(m).includes(j));
        if (i > -1) m[field] = i;
      }
      return m;
    };
    const pickHeader = (rs) => {
      for (let i = 0; i < Math.min(rs.length, 30); i++) if ((rs[i] || []).filter((c) => typeof c === "string" && c.trim()).length >= 3) return i;
      return 0;
    };
    const load = async () => {
      const i = document.createElement("input");
      i.type = "file"; i.accept = ".xlsx,.xls,.xlsm,.csv,.ods";
      i.onchange = async () => {
        const file = i.files && i.files[0]; if (!file) return;
        if (!window.XLSX) { L.toast("No se pudo cargar el lector de Excel."); return; }
        setBusy("Leyendo…");
        try {
          const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
          const sheets = {};
          for (const n of wb.SheetNames) sheets[n] = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" });
          const first = wb.SheetNames[0];
          const hr = pickHeader(sheets[first]);
          setBook({ name: file.name, sheets }); setHoja(first); setHeaderRow(hr);
          setMap(autoMap((sheets[first][hr] || []).map((h) => String(h || "").trim()), kind));
        } catch (e) { L.toast("No pude leer ese archivo: " + (e.message || e)); }
        setBusy("");
      };
      i.click();
    };
    const changeSheet = (n) => { setHoja(n); const hr = pickHeader(book.sheets[n]); setHeaderRow(hr); setMap(autoMap((book.sheets[n][hr] || []).map((h) => String(h || "").trim()), kind)); };
    const changeKind = (k) => { setKind(k); if (book) setMap(autoMap(headers, k)); };
    const val = (r, f) => (map[f] === undefined || map[f] === "" ? "" : r[map[f]]);
    // Filas → registros. En el presupuesto, las filas sin cantidad ni valores son títulos de capítulo.
    const build = () => {
      const out = [];
      let cap = "";
      const data = rows.slice(headerRow + 1);
      data.forEach((r, i) => {
        if (!r || !r.some((c) => String(c).trim())) return;
        if (kind === "presupuesto") {
          const desc = String(val(r, "descripcion") || "").trim();
          const cant = parseNum(val(r, "cantidad")), vu = parseNum(val(r, "valorUnitario"));
          let tot = parseNum(val(r, "total"));
          const capCol = String(val(r, "capitulo") || "").trim();
          if (capCol) cap = capCol;
          if (!desc) return;
          if (cant === null && vu === null && (tot === null || map.capitulo === undefined) && !/total/i.test(desc)) { if (map.capitulo === undefined) cap = desc; if (cant === null && vu === null && tot === null) return; }
          if (/^total|subtotal/i.test(desc)) return;
          if (tot === null && cant !== null && vu !== null) tot = cant * vu;
          if (tot === null && cant === null) return;
          out.push({ proyecto, capitulo: cap, codigo: String(val(r, "codigo") || "").trim().slice(0, 40), descripcion: desc.slice(0, 1000), unidad: String(val(r, "unidad") || "").trim().slice(0, 30), cantidad: cant || 0, valorUnitario: vu || 0, total: tot || 0, orden: (i + 1) * 10 });
        } else if (kind === "costos") {
          const desc = String(val(r, "descripcion") || "").trim();
          const v = parseNum(val(r, "valor"));
          if (!desc || v === null || /^total|subtotal/i.test(desc)) return;
          out.push({ proyecto, fecha: parseDate(val(r, "fecha")) || L.todayIso(), capitulo: String(val(r, "capitulo") || "").trim(), codigo: String(val(r, "codigo") || "").trim().slice(0, 40), descripcion: desc.slice(0, 1000), proveedor: String(val(r, "proveedor") || "").trim().slice(0, 200), factura: String(val(r, "factura") || "").trim().slice(0, 80), tipo: "otro", valor: v });
        } else {
          const concepto = String(val(r, "concepto") || "").trim();
          const fecha = parseDate(val(r, "fecha"));
          if (!concepto || !fecha) return;
          const ing = parseNum(val(r, "ingreso")), egr = parseNum(val(r, "egreso")), v = parseNum(val(r, "valor"));
          const tipoTxt = String(val(r, "tipo") || "").toLowerCase();
          const push = (tipo, valor) => out.push({ fecha, concepto: concepto.slice(0, 300), categoria: String(val(r, "categoria") || "").trim().slice(0, 80), tipo, valor: Math.abs(valor), estado: fecha <= L.todayIso() ? "real" : "proyectado", proyecto: proyecto || "" });
          if (ing) push("ingreso", ing);
          if (egr) push("egreso", egr);
          if (!ing && !egr && v) push(/egr|sal|gas/.test(tipoTxt) || v < 0 ? "egreso" : "ingreso", v);
        }
      });
      return out;
    };
    const preview = book ? build() : [];
    const col = kind === "presupuesto" ? "presupuesto" : kind === "costos" ? "costos" : "flujo";
    const needProject = kind !== "flujo";
    const go = async () => {
      if (needProject && !proyecto) { L.toast("Elige el proyecto."); return; }
      if (!preview.length) { L.toast("No encontré filas para importar. Revisa las columnas."); return; }
      setBusy("Importando…");
      if (modo === "reemplazar" && kind !== "flujo") {
        const old = (kind === "presupuesto" ? s.presupuesto : s.costos).filter((x) => x.proyecto === proyecto);
        for (const o of old) await act().remove(col, o.id);
      }
      let ok = 0;
      const queue = [...preview];
      const worker = async () => { while (queue.length) { const r = queue.shift(); if (await act().save(col, null, r)) ok += 1; setBusy(`Importando… ${ok} de ${preview.length}`); } };
      await Promise.all([worker(), worker(), worker(), worker()]);
      setBusy("");
      L.toast(`Listo: ${ok} ${ok === 1 ? "fila importada" : "filas importadas"}.`);
      L.closeSheet();
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary" disabled=${!!busy || !preview.length}>${busy || `Importar ${preview.length || ""} filas`}</button>`;
    return html`<${L.Sheet} title="Importar desde Excel" onClose=${L.closeSheet} onSubmit=${go} footer=${footer} wide=${true}>
      <div class="two">
        <${L.Field} label="Qué vas a importar" id="im-k"><select id="im-k" value=${kind} onChange=${(e) => changeKind(e.target.value)}>${Object.entries(KINDS).map(([k, v]) => html`<option key=${k} value=${k}>${v.label}</option>`)}</select><//>
        <${L.Field} label=${needProject ? "Proyecto" : "Proyecto (opcional)"} id="im-p"><select id="im-p" value=${proyecto} onChange=${(e) => setProyecto(e.target.value)}><option value="">${needProject ? "Elige el proyecto…" : "De la oficina"}</option>${s.proyectos.map((p) => html`<option key=${p.id} value=${p.id}>${pname(p.id)}</option>`)}</select><//>
      </div>
      <div class="fld"><button type="button" class="btn" onClick=${load}><${Icon} name="out" /> ${book ? "Cambiar archivo" : "Elegir archivo de Excel"}</button>${book && html` <span class="muted">${book.name}</span>`}</div>
      ${book && html`
        <div class="two">
          <${L.Field} label="Hoja" id="im-h"><select id="im-h" value=${hoja} onChange=${(e) => changeSheet(e.target.value)}>${Object.keys(book.sheets).map((n) => html`<option key=${n} value=${n}>${n}</option>`)}</select><//>
          <${L.Field} label="Fila de los títulos" id="im-r" hint="La fila donde están los nombres de las columnas."><input id="im-r" type="number" min="1" value=${headerRow + 1} onInput=${(e) => { const n = Math.max(0, num(e.target.value) - 1); setHeaderRow(n); setMap(autoMap((rows[n] || []).map((h) => String(h || "").trim()), kind)); }} /><//>
        </div>
        <div class="fld"><span class="lbl">Columnas</span><div class="map-grid">${K.cols.map(([f, label]) => html`<label key=${f}><span>${label}</span><select value=${map[f] === undefined ? "" : map[f]} onChange=${(e) => setMap({ ...map, [f]: e.target.value === "" ? undefined : Number(e.target.value) })}><option value="">— No está —</option>${headers.map((h, i) => html`<option key=${i} value=${i}>${h || "Columna " + (i + 1)}</option>`)}</select></label>`)}</div></div>
        ${kind !== "flujo" && html`<${L.Seg} label="Si ya hay datos" value=${modo} onChange=${setModo} options=${[{ id: "reemplazar", label: "Reemplazar lo que hay" }, { id: "agregar", label: "Agregar a lo que hay" }]} />`}
        <div class="fld"><span class="lbl">Vista previa · ${L.plural(preview.length, "fila", "filas")}${kind === "presupuesto" ? " · total " + $(preview.reduce((a, r) => a + num(r.total), 0)) : kind === "costos" ? " · total " + $(preview.reduce((a, r) => a + num(r.valor), 0)) : ""}</span>
          <div class="imp-prev">${preview.slice(0, 8).map((r, i) => html`<div class="imp-row" key=${i}>${kind === "presupuesto" ? html`<small>${r.capitulo}</small><span>${r.codigo} ${r.descripcion}</span><b class="mono">${$(r.total)}</b>`
            : kind === "costos" ? html`<small>${r.fecha} · ${r.capitulo}</small><span>${r.descripcion}</span><b class="mono">${$(r.valor)}</b>`
            : html`<small>${r.fecha} · ${r.tipo}</small><span>${r.concepto}</span><b class="mono">${$(r.valor)}</b>`}</div>`)}
            ${preview.length > 8 && html`<p class="note">…y ${preview.length - 8} más.</p>`}${!preview.length && html`<p class="note">Elige qué columna corresponde a cada dato.</p>`}</div></div>`}
    <//>`;
  }

  /* ---------- barras simples ---------- */
  function FlujoChart({ meses }) {
    const max = Math.max(1, ...meses.map((m) => Math.max(m.ing + m.ingP, m.egr + m.egrP)));
    const W = 640, H = 180, bw = W / meses.length;
    const y = (v) => H - 20 - (v / max) * (H - 40);
    return html`<svg class="flujo-chart" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Ingresos y egresos por mes">
      ${meses.map((m, i) => {
        const x = i * bw + bw * 0.18, w = bw * 0.3;
        return html`<g key=${m.key}>
          <rect x=${x} y=${y(m.ing + m.ingP)} width=${w} height=${H - 20 - y(m.ing + m.ingP)} class="b-ing p" />
          <rect x=${x} y=${y(m.ing)} width=${w} height=${H - 20 - y(m.ing)} class="b-ing" />
          <rect x=${x + w + 2} y=${y(m.egr + m.egrP)} width=${w} height=${H - 20 - y(m.egr + m.egrP)} class="b-egr p" />
          <rect x=${x + w + 2} y=${y(m.egr)} width=${w} height=${H - 20 - y(m.egr)} class="b-egr" />
          <text x=${i * bw + bw / 2} y=${H - 4} text-anchor="middle" class="ax">${m.label}</text>
          <title>${m.label}: ingresos ${$(m.ing + m.ingP)}, egresos ${$(m.egr + m.egrP)}, saldo ${$(m.saldo)}</title>
        </g>`;
      })}
    </svg>`;
  }
  function Bar({ value, max, level }) {
    return html`<span class="gbar"><i style=${{ width: Math.max(0, Math.min(100, max ? (value / max) * 100 : 0)) + "%", background: level ? COLORS[level] : null }}></i></span>`;
  }

  /* ---------- vista principal ---------- */
  const TABS = [
    { id: "resumen", label: "Tablero" }, { id: "mapa", label: "Mapa de proyectos" }, { id: "pagos", label: "Estado de pagos" },
    { id: "presupuesto", label: "Presupuesto y costos" }, { id: "flujo", label: "Flujo de caja" }, { id: "gastos", label: "Gastos fijos" },
    { id: "vivo", label: "Rentabilidad en vivo" }, { id: "carga", label: "Carga del equipo" }, { id: "horas", label: "Horas y rentabilidad" }, { id: "nomina", label: "Nómina" }, { id: "plantillas", label: "Plantillas" }, { id: "onboarding", label: "Bienvenida" }, { id: "ajustes", label: "Ajustes" },
  ];
  function Gestion({ tab }) {
    const s = L.useStore();
    if (!q().isFin()) return html`<div class="glass"><${L.Empty} title="Solo para Dirección, Administración y Gestión" text="Quien lidera un proyecto ve su parte en la pestaña Finanzas del proyecto." /></div>`;
    const cur = TABS.some((t) => t.id === tab) ? tab : "resumen";
    return html`
      <${L.PageHead} title="Gestión" sub="Presupuestos, costos, pagos, caja, horas y rentabilidad de los proyectos. Solo lo ven Dirección, Administración y Gestión.">
        <button type="button" class="btn" onClick=${() => L.openSheet("g-import", null, { kind: "presupuesto" })}><${Icon} name="out" /> Importar Excel</button>
      <//>
      <nav class="tabs" aria-label="Secciones de Gestión">${TABS.map((x) => html`<a key=${x.id} href=${"#gestion/" + x.id} aria-current=${cur === x.id ? "page" : null}>${x.label}</a>`)}</nav>
      ${cur === "resumen" && html`<${Tablero} />`}
      ${cur === "mapa" && html`<${Mapa} />`}
      ${cur === "pagos" && html`<${Pagos} />`}
      ${cur === "presupuesto" && html`<${Presupuestos} />`}
      ${cur === "flujo" && html`<${Flujo} />`}
      ${cur === "gastos" && html`<${Gastos} />`}
      ${cur === "vivo" && L.RentaVivo && html`<${L.RentaVivo} />`}
      ${cur === "carga" && L.CargaEquipo && html`<${L.CargaEquipo} />`}
      ${cur === "horas" && html`<${Horas} />`}
      ${cur === "nomina" && html`<${Nomina} />`}
      ${cur === "plantillas" && L.PlantillasGestion && html`<${L.PlantillasGestion} />`}
      ${cur === "onboarding" && L.OnboardingGestion && html`<${L.OnboardingGestion} />`}
      ${cur === "ajustes" && html`<${Ajustes} />`}`;
  }
  const activos = () => L.state.proyectos.filter((p) => p.status !== "cerrado");

  // Entregas para el mismo día y "ajustes rápidos" que no lo eran, este mes: por proyecto y por quien las pidió.
  function Expres() {
    const s = L.useStore();
    const mes = L.todayIso().slice(0, 7);
    const deMes = (t) => String(t.created || "").slice(0, 7) === mes;
    const expres = s.tareas.filter((t) => deMes(t) && t.urgencia && t.due === String(t.created || "").slice(0, 10));
    const malos = s.tareas.filter((t) => deMes(t) && (t.reclasificada || t.confirmacion === "rechazada"));
    const cuenta = (lista, key) => { const m = {}; for (const t of lista) { const k = key(t) || ""; m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    return html`<${L.Panel} title=${"Entregas exprés de " + L.MES_L[Number(mes.slice(5)) - 1]} cls="span-6">
      <div class="glass metrics money two" role="list"><div class="metric"><b>${expres.length}</b><span>Para el mismo día</span></div><div class="metric"><b>${malos.length}</b><span>«Ajustes» que no lo eran</span></div></div>
      ${expres.length || malos.length ? html`<div class="rent-list">
        ${cuenta([...expres, ...malos], (t) => t.project).slice(0, 5).map(([pid, n]) => html`<div class="rent-row" key=${"p" + pid}><span>${pid ? pname(pid) : "Sin proyecto"}</span><b class="mono">${n}</b></div>`)}
        <span class="lbl">Quién las pidió</span>
        ${cuenta(expres, (t) => t.asignadaPor).slice(0, 5).map(([uid, n]) => html`<div class="rent-row" key=${"u" + uid}><span>${uid ? q().name(uid) : "—"}</span><b class="mono">${n}</b></div>`)}
      </div>` : html`<p class="note">Este mes no hay entregas para el mismo día ni ajustes mal marcados.</p>`}
    <//>`;
  }

  function Tablero() {
    const s = L.useStore();
    const ps = activos();
    const data = ps.map((p) => ({ p, sem: G().semaforo(p.id) }));
    const tot = (f) => data.reduce((a, x) => a + num(f(x)), 0);
    const prov = G().proveedores();
    const meses = G().flujoMeses(1, 5);
    const finMes = meses[1];
    const mesIni = L.iso(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const horasMes = G().tiemposDe({ desde: mesIni });
    const hN = horasMes.reduce((a, r) => a + r.normal, 0), hE = horasMes.reduce((a, r) => a + r.extra, 0);
    const count = (lv) => data.filter((x) => x.sem.total === lv).length;
    const findings = (L.gestionFindings ? L.gestionFindings() : []).slice(0, 6);
    return html`<div class="grid">
      <div class="glass metrics span-12 money four" role="list">
        <div class="metric" role="listitem"><b>${$(tot((x) => x.sem.cl.contrato))}</b><span>Contratado (proyectos activos)</span></div>
        <div class="metric" role="listitem"><b>${$(tot((x) => x.sem.cl.pagado))}</b><span>Cobrado</span></div>
        <div class=${L.cx("metric", tot((x) => x.sem.cl.vencido) ? "alert" : "")} role="listitem"><b>${$(tot((x) => x.sem.cl.debe))}</b><span>Nos deben${tot((x) => x.sem.cl.vencido) ? " · " + $(tot((x) => x.sem.cl.vencido)) + " vencido" : ""}</span></div>
        <div class="metric" role="listitem"><b>${$(tot((x) => x.sem.cl.porFacturar))}</b><span>Por facturar</span></div>
        <div class="metric" role="listitem"><b>${$(prov.debe)}</b><span>Debemos a proveedores</span></div>
        <div class="metric" role="listitem"><b>${$(G().fijosMes())}</b><span>Gastos fijos al mes</span></div>
        <div class=${L.cx("metric", finMes && finMes.saldo < 0 ? "alert" : "")} role="listitem"><b>${$(finMes ? finMes.saldo : 0)}</b><span>Caja al cierre del mes</span></div>
        <div class="metric" role="listitem"><b>${h1(hN + hE)} h</b><span>Horas este mes${hE ? " · " + h1(hE) + " extra (" + pct(hE, hN + hE) + "%)" : ""}</span></div>
      </div>
      <${L.Panel} title="Semáforo" cls="span-4">
        <div class="sema-count">${["verde", "amarillo", "rojo"].map((lv) => html`<a key=${lv} href="#gestion/mapa"><${Luz} level=${lv} size=${16} /><b>${count(lv)}</b><span>${WORD[lv]}</span></a>`)}</div>
      <//>
      <${L.Panel} title="Flujo de caja" cls="span-8" action=${html`<a class="btn sm ghost" href="#gestion/flujo">Ver detalle</a>`}>
        <${FlujoChart} meses=${meses} /><p class="legend"><i class="lg ing"></i>Ingresos <i class="lg egr"></i>Egresos · claro = proyectado</p>
      <//>
      <${L.Panel} title="Rentabilidad por proyecto" cls="span-6">
        <div class="rent-list">${data.filter((x) => x.sem.r.ingresos).sort((a, b) => (a.sem.r.margen || 0) - (b.sem.r.margen || 0)).map((x) => html`<a class="rent-row" key=${x.p.id} href=${"#proyecto/" + x.p.id + "/finanzas"}>
          <span>${pname(x.p.id)}</span><${Bar} value=${Math.max(0, x.sem.r.margen || 0)} max=${Math.max(40, x.sem.r.margenObjetivo * 1.5)} level=${x.sem.dims.find((d) => d.k === "margen").level} /><b class="mono">${Math.round(x.sem.r.margen || 0)}%</b></a>`)}
          ${!data.some((x) => x.sem.r.ingresos) && html`<p class="note">Pon el valor del contrato en cada proyecto (pestaña Finanzas del proyecto) para ver su rentabilidad.</p>`}</div>
      <//>
      <${Expres} />
      <${L.Panel} title="Lo que dice el agente de Gestión" cls="span-6" action=${html`<a class="btn sm ghost" href="#agentes/gestion">Ver todo</a>`}>
        <div class="rows">${findings.length ? findings.map((f) => html`<a class="row" key=${f.key} href=${f.go || "#gestion"}><span class=${"lvl " + f.level}></span><div class="row-main"><div class="row-title">${f.title}</div><div class="row-meta"><span>${f.detail}</span></div></div></a>`) : html`<p class="note">Todo en orden por ahora.</p>`}</div>
      <//>
    </div>`;
  }

  function Mapa() {
    const s = L.useStore();
    const [filtro, setFiltro] = useState("");
    const data = activos().map((p) => ({ p, sem: G().semaforo(p.id) })).filter((x) => !filtro || x.sem.total === filtro)
      .sort((a, b) => ({ rojo: 0, amarillo: 1, verde: 2 }[a.sem.total] - { rojo: 0, amarillo: 1, verde: 2 }[b.sem.total]));
    return html`<div class="toolbar"><${L.Seg} label="Mostrar" value=${filtro} onChange=${setFiltro} options=${[{ id: "", label: "Todos" }, { id: "rojo", label: "En riesgo" }, { id: "amarillo", label: "Atención" }, { id: "verde", label: "Bien" }]} /></div>
      <div class="mapa-grid">${data.map(({ p, sem }) => {
        const prov = G().proveedores(p.id);
        return html`<a class=${"mapa-card glass lv-" + sem.total} key=${p.id} href=${"#proyecto/" + p.id + "/finanzas"}>
          <div class="mc-head"><${Luz} level=${sem.total} size=${14} /><b>${p.code ? html`<span class="mono">${p.code}</span> ` : ""}${p.name}</b></div>
          <div class="mc-bars">
            <label><span>Entregas</span><${Bar} value=${sem.avance} max=${1} level=${sem.dims[0].level} /><small>${Math.round(sem.avance * 100)}%</small></label>
            <label><span>Cobrado</span><${Bar} value=${sem.cl.pagado} max=${sem.cl.contrato} level=${sem.dims[1].level} /><small>${pct(sem.cl.pagado, sem.cl.contrato)}%</small></label>
            <label><span>Pagado a proveedores</span><${Bar} value=${prov.pagado} max=${prov.total} /><small>${pct(prov.pagado, prov.total)}%</small></label>
            <label><span>Costos</span><${Bar} value=${sem.pre.real} max=${sem.pre.presupuesto} level=${sem.dims[2].level} /><small>${sem.pre.presupuesto ? pct(sem.pre.real, sem.pre.presupuesto) + "%" : "—"}</small></label>
            <label><span>Horas</span><${Bar} value=${sem.r.hNormal + sem.r.hExtra} max=${sem.r.horasPresupuesto} level=${sem.dims[3].level} /><small>${sem.r.horasPresupuesto ? pct(sem.r.hNormal + sem.r.hExtra, sem.r.horasPresupuesto) + "%" : h1(sem.r.hNormal + sem.r.hExtra) + " h"}</small></label>
          </div>
          <div class="mc-dims">${sem.dims.map((d) => html`<span key=${d.k} title=${d.label + ": " + d.txt}><${Luz} level=${d.level} size=${8} /> ${d.label}</span>`)}</div>
        </a>`;
      })}${!data.length && html`<p class="note">No hay proyectos en este grupo.</p>`}</div>`;
  }

  function Pagos() {
    L.useStore();
    const data = activos().map((p) => ({ p, cl: G().cliente(p.id), pr: G().proveedores(p.id) })).filter((x) => x.cl.contrato || x.pr.list.length);
    const T = (f) => data.reduce((a, x) => a + num(f(x)), 0);
    return html`<div class="grid">
      <${L.Panel} title="Cliente" cls="span-12">
        <div class="pay-table">
          <div class="pay-row head"><div>Proyecto</div><div>Contrato</div><div>Facturado</div><div>Pagado</div><div>Nos debe</div><div>Por facturar</div></div>
          ${data.map(({ p, cl }) => html`<a class="pay-row" key=${p.id} href=${"#proyecto/" + p.id + "/finanzas"}><div class="t">${pname(p.id)}</div><div class="mono">${$(cl.contrato)}</div><div class="mono">${$(cl.facturado)}</div><div class="mono">${$(cl.pagado)}</div><div class=${L.cx("mono", cl.vencido && "late")}>${$(cl.debe)}</div><div class="mono">${$(cl.porFacturar)}</div></a>`)}
          <div class="pay-row foot"><div>Total</div><div class="mono">${$(T((x) => x.cl.contrato))}</div><div class="mono">${$(T((x) => x.cl.facturado))}</div><div class="mono">${$(T((x) => x.cl.pagado))}</div><div class="mono">${$(T((x) => x.cl.debe))}</div><div class="mono">${$(T((x) => x.cl.porFacturar))}</div></div>
        </div>
      <//>
      <${L.Panel} title="Proveedores" cls="span-12">
        <div class="pay-table">
          <div class="pay-row head"><div>Proyecto</div><div>Contratos</div><div>Adicionales</div><div>Pagado</div><div>Les debemos</div><div>Proveedores</div></div>
          ${data.filter((x) => x.pr.list.length).map(({ p, pr }) => html`<a class="pay-row" key=${p.id} href=${"#proyecto/" + p.id + "/finanzas"}><div class="t">${pname(p.id)}</div><div class="mono">${$(pr.valor)}</div><div class="mono">${$(pr.adicionales)}</div><div class="mono">${$(pr.pagado)}</div><div class="mono">${$(pr.debe)}</div><div>${pr.list.length}</div></a>`)}
        </div>
        ${!data.some((x) => x.pr.list.length) && html`<p class="note">Registra los contratos con proveedores en la pestaña Finanzas de cada proyecto.</p>`}
      <//>
    </div>`;
  }

  function Presupuestos() {
    const s = L.useStore();
    const [pid, setPid] = useState(() => (activos()[0] || {}).id || "");
    const pre = pid ? G().presupuestoDe(pid) : null;
    const [abierto, setAbierto] = useState("");
    return html`<div class="toolbar">
        <select value=${pid} onChange=${(e) => setPid(e.target.value)} aria-label="Proyecto">${s.proyectos.map((p) => html`<option key=${p.id} value=${p.id}>${pname(p.id)}</option>`)}</select>
        <span class="spacer"></span>
        <button type="button" class="btn" onClick=${() => L.openSheet("g-import", null, { kind: "presupuesto", proyecto: pid })}>Importar presupuesto</button>
        <button type="button" class="btn" onClick=${() => L.openSheet("g-import", null, { kind: "costos", proyecto: pid })}>Importar costos</button>
        <button type="button" class="btn primary" onClick=${() => F.costo(pid)}><${Icon} name="plus" size=${12} /> Costo</button>
      </div>
      ${pre && html`<div class="grid">
        <div class="glass metrics span-12 money four" role="list">
          <div class="metric"><b>${$(pre.presupuesto)}</b><span>Presupuesto</span></div>
          <div class="metric"><b>${$(pre.real)}</b><span>Gastado</span></div>
          <div class=${L.cx("metric", pre.real > pre.presupuesto && pre.presupuesto ? "alert" : "")}><b>${$(pre.presupuesto - pre.real)}</b><span>Disponible</span></div>
          <div class="metric"><b>${pre.presupuesto ? pct(pre.real, pre.presupuesto) : 0}%</b><span>Ejecutado</span></div>
        </div>
        <${L.Panel} title="Por capítulo" cls="span-12">
          ${pre.capitulos.length ? html`<div class="cap-table">
            <div class="cap-row head"><div>Capítulo</div><div>Presupuesto</div><div>Gastado</div><div>Diferencia</div><div>Ejecución</div></div>
            ${pre.capitulos.map((c) => {
              const lv = !c.presupuesto ? "gris" : c.real > c.presupuesto ? "rojo" : c.real > c.presupuesto * 0.9 ? "amarillo" : "verde";
              return html`<${L.Fragment} key=${c.capitulo}><button type="button" class="cap-row" onClick=${() => setAbierto(abierto === c.capitulo ? "" : c.capitulo)}>
                <div class="t">${c.capitulo}<small>${L.plural(c.items, "ítem", "ítems")}</small></div><div class="mono">${$(c.presupuesto)}</div><div class="mono">${$(c.real)}</div>
                <div class=${L.cx("mono", c.real > c.presupuesto && "late")}>${$(c.presupuesto - c.real)}</div><div class="inline"><${Bar} value=${c.real} max=${c.presupuesto || c.real} level=${lv} /><small>${c.presupuesto ? pct(c.real, c.presupuesto) + "%" : "—"}</small></div></button>
                ${abierto === c.capitulo && html`<div class="cap-detail">
                  ${pre.items.filter((i) => (i.capitulo || "Sin capítulo") === c.capitulo).sort((a, b) => num(a.orden) - num(b.orden)).map((i) => html`<div class="cap-item" key=${i.id}><span class="mono">${i.codigo}</span><span>${i.descripcion}</span><small>${num(i.cantidad).toLocaleString("es-CO")} ${i.unidad} × ${$(i.valorUnitario)}</small><b class="mono">${$(i.total)}</b></div>`)}
                  ${pre.costos.filter((x) => (x.capitulo || "Sin capítulo") === c.capitulo).map((x) => html`<button type="button" class="cap-item cost" key=${x.id} onClick=${() => F.costo(pid, x.id)}><span class="mono">${x.fecha}</span><span>${x.soporte ? "📎 " : ""}${x.descripcion}${x.proveedor ? " · " + x.proveedor : ""}</span><small>${x.factura || ""}</small><b class="mono">${$(x.valor)}</b></button>`)}
                </div>`}<//>`;
            })}</div>` : html`<p class="note">Importa el presupuesto desde Excel. El lector encuentra solo las columnas de capítulo, ítem, descripción, unidad, cantidad, valor unitario y total; puedes corregirlas antes de importar. Después registra o importa los costos reales para comparar.</p>`}
        <//>
      </div>`}`;
  }

  function Flujo() {
    const s = L.useStore();
    const meses = G().flujoMeses(2, 9);
    const movs = [...s.flujo].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 60);
    return html`<div class="toolbar"><span class="muted light">Incluye los cobros (pagados y esperados), los pagos a proveedores, los gastos fijos y los movimientos que registres o importes.</span><span class="spacer"></span>
        <button type="button" class="btn" onClick=${() => L.openSheet("g-import", null, { kind: "flujo" })}>Importar flujo</button>
        <button type="button" class="btn primary" onClick=${() => F.flujo()}><${Icon} name="plus" size=${12} /> Movimiento</button></div>
      <div class="grid">
        <${L.Panel} title="Por mes" cls="span-12"><${FlujoChart} meses=${meses} /><p class="legend"><i class="lg ing"></i>Ingresos <i class="lg egr"></i>Egresos · claro = proyectado</p>
          <div class="flujo-table">
            <div class="fl-row head"><div>Mes</div><div>Ingresos</div><div>Egresos</div><div>Neto</div><div>Saldo</div></div>
            ${meses.map((m) => html`<div class="fl-row" key=${m.key}><div>${m.label}</div><div class="mono">${$(m.ing + m.ingP)}${m.ingP ? html`<small> (${$(m.ingP)} proy.)</small>` : ""}</div><div class="mono">${$(m.egr + m.egrP)}${m.egrP ? html`<small> (${$(m.egrP)} proy.)</small>` : ""}</div><div class=${L.cx("mono", m.ing + m.ingP - m.egr - m.egrP < 0 && "late")}>${$(m.ing + m.ingP - m.egr - m.egrP)}</div><div class=${L.cx("mono", m.saldo < 0 && "late")}><b>${$(m.saldo)}</b></div></div>`)}
          </div>
          ${!G().cfg().saldoInicial && html`<p class="note">Pon el saldo inicial de caja en Ajustes para que el saldo sea el real.</p>`}
        <//>
        <${L.Panel} title="Movimientos registrados" cls="span-12">
          <div class="rows">${movs.length ? movs.map((m) => html`<div class="row" key=${m.id} onClick=${() => F.flujo(m.id)}><span class=${"lvl " + (m.tipo === "ingreso" ? "baja" : "media")}></span>
            <div class="row-main"><div class="row-title">${m.concepto}</div><div class="row-meta"><span>${m.categoria || (m.tipo === "ingreso" ? "Ingreso" : "Egreso")}</span>${m.proyecto && html`<span>${pname(m.proyecto)}</span>`}<span>${m.estado === "real" ? "Real" : "Proyectado"}</span></div></div>
            <div class="row-side"><b class=${L.cx("mono", m.tipo === "egreso" && "neg")}>${m.tipo === "egreso" ? "−" : "+"}${$(m.valor)}</b><span class="mono muted">${m.fecha}</span></div></div>`) : html`<p class="note">Sin movimientos todavía.</p>`}</div>
        <//>
      </div>`;
  }

  function Gastos() {
    const s = L.useStore();
    const per = { mensual: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };
    const list = [...s.gastosFijos].sort((a, b) => num(b.valor) / (per[b.periodicidad] || 1) - num(a.valor) / (per[a.periodicidad] || 1));
    const byCat = CATS.map((c) => ({ ...c, v: list.filter((g) => g.categoria === c.id && g.activo !== false).reduce((a, g) => a + num(g.valor) / (per[g.periodicidad] || 1), 0) })).filter((c) => c.v);
    const total = G().fijosMes();
    const hoy = new Date();
    const nomMes = G().nominaMes(hoy.getFullYear(), hoy.getMonth());
    return html`<div class="toolbar"><span class="muted light">Lo que cuesta la oficina cada mes${nomMes ? html`: <b>${$(total + nomMes)}</b> con la nómina` : ""}. La nómina se calcula en la pestaña Nómina y llega a cada proyecto por las horas trabajadas; los gastos fijos se reparten entre las horas trabajadas para calcular la rentabilidad real de cada proyecto.</span><span class="spacer"></span><button type="button" class="btn primary" onClick=${() => F.gasto()}><${Icon} name="plus" size=${12} /> Gasto fijo</button></div>
      <div class="grid">
        <div class="glass metrics span-12 money four" role="list">
          <div class="metric"><b>${$(total)}</b><span>Al mes</span></div><div class="metric"><b>${$(total * 12)}</b><span>Al año</span></div>
          <div class="metric"><b>${$(G().tasaFijos())}</b><span>Por hora trabajada</span></div><div class="metric"><b>${$(nomMes)}</b><span>Nómina del mes (salarios + prestaciones)</span></div>
        </div>
        <${L.Panel} title="Gastos" cls="span-8"><div class="rows">${list.length ? list.map((g) => html`<div class=${L.cx("row", g.activo === false && "muted")} key=${g.id} onClick=${() => F.gasto(g.id)}><span class="lvl baja"></span>
          <div class="row-main"><div class="row-title">${g.concepto}</div><div class="row-meta"><span>${(CATS.find((c) => c.id === g.categoria) || {}).label}</span><span>${g.periodicidad}${g.diaPago ? " · día " + g.diaPago : ""}</span>${g.activo === false && html`<span>Inactivo</span>`}</div></div>
          <div class="row-side"><b class="mono">${$(g.valor)}</b><small class="muted">${g.periodicidad !== "mensual" ? $(num(g.valor) / (per[g.periodicidad] || 1)) + " al mes" : ""}</small></div></div>`) : html`<p class="note">Agrega arriendo, servicios, nómina, software, contador… Con esto la rentabilidad de cada proyecto incluye lo que cuesta tener la oficina.</p>`}</div><//>
        <${L.Panel} title="Por categoría" cls="span-4"><div class="rent-list">${byCat.map((c) => html`<div class="rent-row" key=${c.id}><span>${c.label}</span><${Bar} value=${c.v} max=${total} /><b class="mono">${pct(c.v, total)}%</b></div>`)}</div><//>
      </div>`;
  }

  function Horas() {
    const s = L.useStore();
    const now = new Date();
    const [mes, setMes] = useState(0); // 0 este mes, -1 el anterior…
    const d0 = new Date(now.getFullYear(), now.getMonth() + mes, 1), d1 = new Date(now.getFullYear(), now.getMonth() + mes + 1, 0);
    const desde = L.iso(d0), hasta = L.iso(d1);
    const rows = G().tiemposDe({ desde, hasta });
    const k = 1 + G().recargo() / 100;
    const people = q().staff().filter((u) => u.role !== "pantalla" && u.role !== "maestro");
    const byUser = people.map((u) => { const r = rows.filter((x) => x.user === u.id); const n = r.reduce((a, x) => a + x.normal, 0), e = r.reduce((a, x) => a + x.extra, 0); return { u, n, e, costo: G().costoHoras(r) }; });
    const pids = [...new Set(rows.map((r) => r.proyecto).filter(Boolean))];
    const byProj = pids.map((pid) => { const r = rows.filter((x) => x.proyecto === pid); const n = r.reduce((a, x) => a + x.normal, 0), e = r.reduce((a, x) => a + x.extra, 0); return { pid, n, e, costo: G().costoHoras(r), r: G().rentabilidad(pid) }; }).sort((a, b) => b.n + b.e - a.n - a.e);
    const capacidad = G().horasMes(d0.getFullYear(), d0.getMonth());
    const [ver, setVer] = useState("");
    return html`<div class="toolbar">
        <button type="button" class="btn sm ghost" onClick=${() => setMes(mes - 1)} aria-label="Mes anterior"><${Icon} name="left" /></button>
        <b>${L.cap(L.MES_L[d0.getMonth()])} ${d0.getFullYear()}</b>
        <button type="button" class="btn sm ghost" disabled=${mes >= 0} onClick=${() => setMes(mes + 1)} aria-label="Mes siguiente"><${Icon} name="right" /></button>
        <span class="muted light">Horario: ${G().cfg().inicio} a ${G().cfg().fin} · ${h1(capacidad)} h de oficina en el mes por persona${G().recargo() ? " · hora extra +" + G().recargo() + "%" : " · falta el recargo de hora extra (Ajustes)"}</span>
      </div>
      <div class="grid">
        <${L.Panel} title="Por persona" cls="span-12">
          <div class="h-table"><div class="h-row head"><div>Persona</div><div>En horario</div><div>Extra</div><div>% del mes</div><div>Costo hora</div><div>Costo del mes</div></div>
          ${byUser.map((x) => html`<div class="h-row" key=${x.u.id}>
            <button type="button" class="t link" onClick=${() => setVer(ver === x.u.id ? "" : x.u.id)}><${L.Avatar} id=${x.u.id} /> ${x.u.name}</button>
            <div class="mono">${h1(x.n)} h</div><div class=${L.cx("mono", x.e > 0 && "late")}>${h1(x.e)} h</div>
            <div><${Bar} value=${x.n} max=${capacidad} /><small>${pct(x.n, capacidad)}%</small></div>
            <button type="button" class="mono link" onClick=${() => L.openSheet("g-nomina", x.u.id)}>${G().tarifa(x.u.id, desde) ? $(G().tarifa(x.u.id, desde)) : "Poner salario"}</button>
            <div class="mono">${$(x.costo)}</div>
          </div>
          ${ver === x.u.id && html`<div class="h-detail">${G().tiemposDe({ user: x.u.id, desde, hasta }).sort((a, b) => b.fecha.localeCompare(a.fecha)).map((r) => html`<button type="button" class="cap-item" key=${r.id} onClick=${() => !r.manual && F.tiempo(r.id)}>
              <span class="mono">${r.fecha}</span><span>${pname(r.proyecto)}${r.tarea && q().task(r.tarea) ? " · " + q().task(r.tarea).title : ""}${r.nota ? " · " + r.nota : ""}</span><small>${r.auto ? "automático" : "a mano"}</small><b class="mono">${h1(r.normal)} h${r.extra ? html` <span class="late">+${h1(r.extra)} extra</span>` : ""}</b></button>`)}
            <button type="button" class="btn sm" onClick=${() => F.tiempo(null, { user: x.u.id })}><${Icon} name="plus" size=${12} /> Registrar tiempo a mano</button></div>`}`)}
          </div>
        <//>
        <${L.Panel} title="Por proyecto" cls="span-12">
          <div class="h-table"><div class="h-row head p"><div>Proyecto</div><div>En horario</div><div>Extra</div><div>Costo del equipo</div><div>Horas del presupuesto</div></div>
          ${byProj.map((x) => html`<a class="h-row p" key=${x.pid} href=${"#proyecto/" + x.pid + "/finanzas"}><div class="t">${pname(x.pid)}</div><div class="mono">${h1(x.n)} h</div><div class=${L.cx("mono", x.e > 0 && "late")}>${h1(x.e)} h</div><div class="mono">${$(x.costo)}</div>
            <div>${x.r.horasPresupuesto ? html`<${Bar} value=${x.r.hNormal + x.r.hExtra} max=${x.r.horasPresupuesto} level=${x.r.hNormal + x.r.hExtra > x.r.horasPresupuesto ? "rojo" : "verde"} /><small>${pct(x.r.hNormal + x.r.hExtra, x.r.horasPresupuesto)}% (todo el proyecto)</small>` : html`<small class="muted">Sin presupuesto de horas</small>`}</div></a>`)}
          ${!byProj.length && html`<p class="note">Las horas se cuentan solas mientras cada persona tiene una tarea marcada con «Estoy trabajando en esto» y la app abierta. Fuera del horario, en el almuerzo o el fin de semana cuentan como extra.</p>`}</div>
        <//>
      </div>`;
  }

  function Ajustes() {
    const s = L.useStore();
    const c = G().cfg();
    const [f, setF] = useState(c);
    const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
    const setN = (k) => (e) => setF({ ...f, nomina: { ...f.nomina, [k]: e.target.value } });
    const setL = (lista, i, k) => (e) => setF({ ...f, [lista]: f[lista].map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) });
    const addL = (lista, x) => setF({ ...f, [lista]: [...f[lista], x] });
    const delL = (lista, i) => setF({ ...f, [lista]: f[lista].filter((_, j) => j !== i) });
    const save = async () => {
      const rec = s.ajustes.find((a) => a.clave === "gestion");
      const nomina = Object.fromEntries(Object.entries(f.nomina).map(([k, v]) => [k, typeof v === "boolean" ? v : num(v)]));
      const slug = (t, i) => (String(t || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "item") + (i ? "" : "");
      const retConceptos = f.retConceptos.filter((x) => (x.label || "").trim()).map((x, i) => ({ id: x.id || slug(x.label) + "_" + i, label: x.label.trim(), pct: num(x.pct), uvt: num(x.uvt) }));
      const icaTipos = f.icaTipos.filter((x) => num(x.porMil) > 0).map((x) => ({ id: String(num(x.porMil)), label: "", porMil: num(x.porMil) }));
      const { retenciones: _viejo, ...resto } = f;
      const valor = { ...resto, nomina, retConceptos, icaTipos, uvt: num(f.uvt), iva: num(f.iva), reteIva: num(f.reteIva), recargoExtra: f.recargoExtra === "" || f.recargoExtra === null ? null : num(f.recargoExtra), saldoInicial: num(f.saldoInicial), margenObjetivo: num(f.margenObjetivo) };
      if (await act().save("ajustes", rec ? rec.id : null, { clave: "gestion", valor })) L.toast("Ajustes guardados");
    };
    const people = q().staff().filter((u) => u.role !== "pantalla");
    return html`<div class="grid">
      <${L.Panel} title="Horario de la oficina" cls="span-6">
        <div class="two"><${L.Field} label="Lunes a jueves: entrada" id="ga-i"><input id="ga-i" type="time" value=${f.inicio} onInput=${set("inicio")} /><//><${L.Field} label="Salida" id="ga-f"><input id="ga-f" type="time" value=${f.fin} onInput=${set("fin")} /><//></div>
        <div class="two"><${L.Field} label="Viernes: entrada" id="ga-vi"><input id="ga-vi" type="time" value=${f.viernesInicio} onInput=${set("viernesInicio")} /><//><${L.Field} label="Salida" id="ga-vf"><input id="ga-vf" type="time" value=${f.viernesFin} onInput=${set("viernesFin")} /><//></div>
        <div class="two"><${L.Field} label="Almuerzo lunes a jueves: desde" id="ga-ai"><input id="ga-ai" type="time" value=${f.almuerzoIni} onInput=${set("almuerzoIni")} /><//><${L.Field} label="Hasta" id="ga-af"><input id="ga-af" type="time" value=${f.almuerzoFin} onInput=${set("almuerzoFin")} /><//></div>
        <p class="note">El viernes el almuerzo es de una hora, de 12 a 1 o de 1 a 2, según el turno de cada persona (abajo). El almuerzo lo paga LAP y no se registra; quien almuerce trabajando en el puesto lo marca en el cierre del día.</p>
      <//>
      <${L.Panel} title="Costos" cls="span-6">
        <${L.Field} label="Recargo de la hora extra (%)" id="ga-r" hint="Cuánto más cuesta una hora fuera del horario. Déjalo vacío si aún no lo defines."><input id="ga-r" type="number" min="0" step="1" value=${f.recargoExtra === null ? "" : f.recargoExtra} onInput=${set("recargoExtra")} placeholder="Ej.: 25" /><//>
        <${L.Field} label="Margen objetivo por defecto (%)" id="ga-m"><input id="ga-m" type="number" min="0" max="100" value=${f.margenObjetivo} onInput=${set("margenObjetivo")} /><//>
        <label class="check"><input type="checkbox" checked=${!!f.incluirFijos} onChange=${set("incluirFijos")} /><span><b>Repartir los gastos fijos en los proyectos</b><small>Cada hora trabajada carga su parte del arriendo, los servicios y lo demás (la nómina ya llega por el costo de cada hora).</small></span></label>
      <//>
      <${L.Panel} title="Nómina: prestaciones y aportes de ley (% sobre el salario base)" cls="span-12">
        <div class="ret-grid">
          ${[["smmlv", "Salario mínimo del año", "money"], ["auxilio", "Auxilio de transporte", "money"], ["cesantias", "Cesantías %"], ["intCesantias", "Intereses de cesantías %"], ["prima", "Prima %"], ["vacaciones", "Vacaciones %"],
            ["salud", "Salud (LAP) %"], ["pension", "Pensión (LAP) %"], ["arl", "ARL %"], ["caja", "Caja de compensación %"], ["icbf", "ICBF %"], ["sena", "SENA %"], ["saludEmpleado", "Salud (empleado) %"], ["pensionEmpleado", "Pensión (empleado) %"]]
            .map(([k, label, t]) => html`<${L.Field} key=${k} label=${label + (t === "money" ? " · " + $(f.nomina[k]) : "")} id=${"gn-" + k}><input id=${"gn-" + k} type="number" step=${t === "money" ? "1" : "0.001"} min="0" value=${f.nomina[k]} onInput=${setN(k)} /><//>`)}
        </div>
        <label class="check"><input type="checkbox" checked=${!!f.nomina.exonerada} onChange=${(e) => setF({ ...f, nomina: { ...f.nomina, exonerada: e.target.checked } })} /><span><b>LAP está exonerada de salud, SENA e ICBF</b><small>Para quienes ganan menos de 10 salarios mínimos (art. 114-1 del Estatuto Tributario). Confírmalo con el contador.</small></span></label>
        <p class="note">Valores por defecto de 2026 (decreto 1470 de 2025): mínimo ${$(G().NOMINA.smmlv)} y auxilio ${$(G().NOMINA.auxilio)}. Actualízalos cada enero. El auxilio de transporte se paga a quien gana hasta 2 mínimos.</p>
      <//>
      <${L.Panel} title="Contratos con clientes: IVA y retenciones" cls="span-12">
        <div class="ret-grid">
          <${L.Field} label=${"Valor de la UVT del año · " + $(f.uvt)} id="gr-uvt"><input id="gr-uvt" type="number" step="1" min="0" value=${f.uvt} onInput=${set("uvt")} /><//>
          <${L.Field} label="IVA %" id="gr-iva"><input id="gr-iva" type="number" step="0.01" min="0" value=${f.iva} onInput=${set("iva")} /><//>
          <${L.Field} label="ReteIVA (% del IVA)" id="gr-riva"><input id="gr-riva" type="number" step="0.01" min="0" value=${f.reteIva} onInput=${set("reteIva")} /><//>
        </div>
        <h4 class="ret-h">Retención en la fuente: conceptos</h4>
        <div class="ret-tabla"><div class="ret-fila head"><span>Concepto</span><span>Tarifa %</span><span>Base mínima (UVT)</span><span>Base en pesos</span><span></span></div>
          ${f.retConceptos.map((x, i) => html`<div class="ret-fila" key=${i}><input aria-label="Concepto" value=${x.label} onInput=${setL("retConceptos", i, "label")} />
            <input aria-label="Tarifa" type="number" step="0.01" min="0" value=${x.pct} onInput=${setL("retConceptos", i, "pct")} />
            <input aria-label="Base mínima en UVT" type="number" step="1" min="0" value=${x.uvt} onInput=${setL("retConceptos", i, "uvt")} />
            <span class="mono muted">${num(x.uvt) ? $(num(x.uvt) * num(f.uvt)) : "Sin base"}</span>
            <button type="button" class="btn ghost sm" aria-label="Quitar concepto" onClick=${() => delL("retConceptos", i)}>✕</button></div>`)}
          <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => addL("retConceptos", { id: "", label: "", pct: "", uvt: "" })}>＋ Agregar concepto</button></div>
        <h4 class="ret-h">ReteICA (SHD, Bogotá): tarifas por mil que se ofrecen</h4>
        <div class="ret-tabla"><div class="ret-fila ica head"><span>Tarifa (por mil)</span><span></span><span></span></div>
          ${f.icaTipos.map((x, i) => html`<div class="ret-fila ica" key=${i}><input aria-label="Tarifa por mil" type="number" step="0.01" min="0" value=${x.porMil} onInput=${setL("icaTipos", i, "porMil")} /><span class="muted">por mil</span>
            <button type="button" class="btn ghost sm" aria-label="Quitar tarifa" onClick=${() => delL("icaTipos", i)}>✕</button></div>`)}
          <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => addL("icaTipos", { id: "", label: "", porMil: "" })}>＋ Agregar tarifa</button>
          <p class="hint">En cada contrato también se puede escribir otra tarifa.</p></div>
        <p class="note">La retención en la fuente y el ReteICA van sobre el valor antes de IVA (en obra, costo directo + A + I + U, sin el IVA de la utilidad); el ReteIVA, sobre el IVA. Si un pago es menor que la base mínima del concepto, no se retiene. El ReteICA solo aplica si el cliente está inscrito en Bogotá. Las tarifas y bases vienen con los valores más comunes (UVT 2026: $52.374); confírmalas con el contador.</p>
      <//>
      <${L.Panel} title="Caja" cls="span-6">
        <div class="two"><${L.Field} label="Saldo inicial de caja" id="ga-s"><input id="ga-s" type="number" step="1000" value=${f.saldoInicial} onInput=${set("saldoInicial")} /><//><${L.Field} label="A la fecha" id="ga-sf"><input id="ga-sf" type="date" value=${f.saldoFecha} onInput=${set("saldoFecha")} /><//></div>
      <//>
      <${L.Panel} title="Turno de almuerzo del viernes" cls="span-6">
        <div class="share-list">${people.map((u) => html`<div class="share-row" key=${u.id}><${L.Avatar} id=${u.id} /><span class="share-name"><b>${u.name}</b></span>
          ${u.id === s.me.id || q().isDirector() ? html`<${L.Seg} label=${"Turno de " + u.name} value=${u.almuerzoViernes || "12"} onChange=${(v) => (u.id === s.me.id ? act().saveUser(u.id, { almuerzoViernes: v }) : act().save("users", u.id, { almuerzoViernes: v }))} options=${[{ id: "12", label: "12 a 1" }, { id: "13", label: "1 a 2" }]} />` : html`<span class="tag">${u.almuerzoViernes === "13" ? "1 a 2" : "12 a 1"}</span>`}</div>`)}</div>
        <p class="note">Cada persona elige su turno en su perfil. Dirección también puede cambiarlo aquí.</p>
      <//>
      <div class="span-12 inline"><button type="button" class="btn primary" onClick=${save}>Guardar ajustes</button></div>
    </div>`;
  }

  /* ---------- nómina ---------- */
  const MESES = () => L.MES_L;
  function Nomina() {
    const s = L.useStore();
    const now = new Date();
    const [mes, setMes] = useState(0);
    const d0 = new Date(now.getFullYear(), now.getMonth() + mes, 1);
    const Y = d0.getFullYear(), M = d0.getMonth();
    const people = q().staff().filter((u) => u.role !== "pantalla" && u.role !== "maestro");
    const rows = people.map((u) => ({ u, n: G().nomina(u.id, Y, M), viejo: !G().nomina(u.id, Y, M) && G().tarifa(u.id) }));
    const T = (f) => rows.reduce((a, x) => a + (x.n ? num(f(x.n)) : 0), 0);
    const horas = G().horasMes(Y, M);
    const c = G().cfg();
    return html`<div class="toolbar">
        <button type="button" class="btn sm ghost" onClick=${() => setMes(mes - 1)} aria-label="Mes anterior"><${Icon} name="left" /></button>
        <b>${L.cap(MESES()[M])} ${Y}</b>
        <button type="button" class="btn sm ghost" onClick=${() => setMes(mes + 1)} aria-label="Mes siguiente"><${Icon} name="right" /></button>
        <span class="muted light">${h1(horas)} h de trabajo en el mes (lunes a jueves ${c.inicio}–${c.fin}, viernes ${c.viernesInicio}–${c.viernesFin}, sin almuerzo ni festivos)</span>
      </div>
      <div class="grid">
        <div class="glass metrics span-12 money four" role="list">
          <div class="metric"><b>${$(T((n) => n.salario))}</b><span>Salarios (base + variable)</span></div>
          <div class="metric"><b>${$(T((n) => n.totalPrest + n.auxilio))}</b><span>Prestaciones y auxilio</span></div>
          <div class="metric"><b>${$(T((n) => n.costoMes))}</b><span>Le cuesta a LAP en el mes</span></div>
          <div class="metric"><b>${$(T((n) => n.aPagar))}</b><span>A pagar en el mes</span></div>
        </div>
        <${L.Panel} title="Por persona" cls="span-12">
          <div class="nom-table" role="table">
            <div class="nom-row head" role="row"><div>Persona</div><div>Base</div><div>Variable</div><div>Salario</div><div>Prestaciones y auxilio</div><div>Costo para LAP</div><div>Costo hora</div><div>Descuentos</div><div>A pagar mes</div><div>Quincena</div></div>
            ${rows.map((x) => html`<button type="button" class="nom-row" role="row" key=${x.u.id} onClick=${() => L.openSheet("g-nomina", x.u.id)}>
              <div class="t"><${L.Avatar} id=${x.u.id} /> ${x.u.name}</div>
              ${x.n ? html`<div class="mono">${$(x.n.base)}</div><div class="mono">${$(x.n.variable)}</div><div class="mono">${$(x.n.salario)}</div>
                <div class="mono">${$(x.n.totalPrest + x.n.auxilio)}</div><div class="mono"><b>${$(x.n.costoMes)}</b></div><div class="mono">${$(x.n.valorHora)}</div>
                <div class="mono">${x.n.totalDesc ? "− " + $(x.n.totalDesc) : "—"}</div><div class="mono"><b>${$(x.n.aPagar)}</b></div><div class="mono">${$(x.n.quincena)}</div>`
                : html`<div class="nom-falta">${x.viejo ? `Costo hora fijo ${$(x.viejo)} · pon base y variable para calcularlo solo` : "Falta el salario: toca para ponerlo"}</div>`}
            </button>`)}
          </div>
          <p class="note">Salario = base + variable. Las prestaciones (cesantías, intereses, prima, vacaciones y aportes de ley) se calculan solo sobre la base. El costo para LAP se divide entre las horas de trabajo del mes: así cada mes tiene su costo por hora. A pagar = salario + auxilio de transporte − salud y pensión del empleado − descuentos; la quincena es la mitad.</p>
        <//>
      </div>`;
  }

  function NominaSheet({ id: uid }) {
    const s = L.useStore();
    const rec = G().salarioDe(uid);
    const [f, setF] = useState(() => ({ base: rec ? rec.base || "" : "", variable: rec ? rec.variable || "" : "", descuentos: rec && rec.descuentos ? rec.descuentos.map((d) => ({ ...d })) : [], notas: rec ? rec.notas || "" : "" }));
    const now = new Date();
    const n = G().nomina(uid, now.getFullYear(), now.getMonth(), { base: num(f.base), variable: num(f.variable), descuentos: f.descuentos });
    const setD = (i, k, v) => setF((o) => ({ ...o, descuentos: o.descuentos.map((d, j) => (j === i ? { ...d, [k]: v } : d)) }));
    const save = async () => {
      const descuentos = f.descuentos.filter((d) => num(d.valor)).map((d) => ({ concepto: (d.concepto || "").trim() || "Descuento", valor: num(d.valor) }));
      const anio = new Date().getFullYear();
      const body = { user: uid, base: num(f.base), variable: num(f.variable), descuentos, notas: f.notas, valorHora: n ? Math.round(n.valorHora) : 0, anio };
      // Salario de un año anterior: queda en el historial para costear las horas de ese año.
      if (rec && G().anioSalario(rec) < anio) {
        const ant = G().anioSalario(rec);
        const prev = (rec.historial || []).filter((x) => num(x.anio) !== ant);
        body.historial = [...prev, { anio: ant, base: num(rec.base), variable: num(rec.variable), descuentos: rec.descuentos || [], valorHora: num(rec.valorHora) }];
      }
      if (await act().save("tarifas", rec ? rec.id : null, body)) { L.toast("Salario guardado"); L.closeSheet(); }
    };
    const line = (label, v, cls) => html`<div class=${cls || ""}><span>${label}</span><b class="mono">${v}</b></div>`;
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    return html`<${L.Sheet} title=${"Salario de " + q().name(uid)} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <div class="two">
        <${L.Field} label=${"Salario base" + (f.base ? " · " + $(f.base) : "")} id="n-base"><input id="n-base" type="number" step="1000" min="0" value=${f.base} onInput=${(e) => setF({ ...f, base: e.target.value })} /><//>
        <${L.Field} label=${"Variable" + (f.variable ? " · " + $(f.variable) : "")} id="n-var"><input id="n-var" type="number" step="1000" min="0" value=${f.variable} onInput=${(e) => setF({ ...f, variable: e.target.value })} /><//>
      </div>
      <div class="fld"><span class="lbl">Descuentos</span>
        ${f.descuentos.map((d, i) => html`<div class="desc-row" key=${i}><input aria-label="Concepto del descuento" placeholder="Préstamo, anticipo, libranza…" value=${d.concepto || ""} onInput=${(e) => setD(i, "concepto", e.target.value)} />
          <input aria-label="Valor del descuento" type="number" step="1000" min="0" class="mono" value=${d.valor || ""} onInput=${(e) => setD(i, "valor", e.target.value)} />
          <button type="button" class="btn ghost sm" aria-label="Quitar descuento" onClick=${() => setF({ ...f, descuentos: f.descuentos.filter((_, j) => j !== i) })}>✕</button></div>`)}
        <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => setF({ ...f, descuentos: [...f.descuentos, { concepto: "", valor: "" }] })}>＋ Agregar descuento</button>
      </div>
      ${n ? html`<div class="rent-calc nom-calc">
        ${line("Salario base", $(n.base))}${line("Variable", $(n.variable))}${line("Salario", $(n.salario), "sub")}
        ${n.auxilio ? line("Auxilio de transporte (gana hasta 2 mínimos)", $(n.auxilio)) : ""}
        ${n.prestaciones.filter((p) => p.v).map((p) => line(p.label, $(p.v), "sm"))}
        ${line("Prestaciones y aportes (sobre la base)", $(n.totalPrest), "sub")}
        ${line("Costo mensual para LAP", $(n.costoMes), "tot")}
        ${line(`Costo por hora este mes (${h1(n.horas)} h)`, $(n.valorHora), "tot")}
        ${n.ley.map((p) => line("− " + p.label, $(p.v), "sm"))}
        ${n.descuentos.map((p) => line("− " + p.label, $(p.v), "sm"))}
        ${line("A pagar en el mes", $(n.aPagar), "tot")}
        ${line("Cada quincena", $(n.quincena), "sub")}
      </div>` : html`<p class="note">Escribe el salario base y el variable para ver el cálculo.</p>`}
      <${L.Field} label="Notas" id="n-notas"><textarea id="n-notas" rows="2" value=${f.notas} onInput=${(e) => setF({ ...f, notas: e.target.value })}></textarea><//>
      <p class="hint">Solo lo ven Dirección, Administración y Gestión. Los porcentajes de ley se cambian en Gestión → Ajustes.</p>
    <//>`;
  }

  /* ---------- contrato con el cliente (calculadora) ---------- */
  const ENT = [{ id: "lap", label: "LAP" }, { id: "jc", label: "JC" }];
  const NOMBRE_T = { diseno: "Diseño", obra: "Obra (AIU)", mobiliario: "Mobiliario / Dotación" };
  const TIPOS_C = ["diseno", "obra", "mobiliario"];
  // Plata en la moneda de la parte: COP o USD.
  const $m = (n, moneda) => (moneda === "USD" ? "US$ " + (Number(n) || 0).toLocaleString("es-CO", { maximumFractionDigits: 2 }) : $(n));
  const tituloParte = (p) => p.tipo === "mobiliario" ? "Mobiliario / Dotación" + (p.modo === "comision" ? " (comisión)" : " (AIU)") : NOMBRE_T[p.tipo];
  // Desglose de una parte: el contrato y cada adicional con su IVA y sus retenciones. Se puede minimizar.
  function DesgloseParte({ p, abierto }) {
    if (!p) return null;
    const M = (v) => $m(v, p.moneda);
    const line = (label, v, cls) => html`<div class=${cls || ""}><span>${label}</span><b class="mono">${v}</b></div>`;
    const R = p.r;
    const rets = (x) => x.efectivo ? line("En efectivo: sin IVA ni retenciones", "", "sm")
      : html`${R.concepto ? (x.ret.bajoMinimo ? line("Retención en la fuente: no aplica (" + M(x.ret.base) + " es menos que la base mínima de " + $(x.ret.minimo) + ")", M(0), "sm") : line("− Retención en la fuente: " + R.concepto.label + " " + R.concepto.pct + "% sobre " + M(x.ret.base), M(x.ret.fuente), "sm")) : ""}${x.ret.iva ? line("− ReteIVA " + R.reteIva + "% del IVA", M(x.ret.iva), "sm") : ""}${x.ret.ica ? line("− ReteICA " + G().porMilTxt(R.tipoIca.porMil) + " por mil sobre " + M(x.ret.base), M(x.ret.ica), "sm") : ""}`;
    const bloque = (x, titulo, adicional) => {
      if (p.tipo === "diseno" || x.sinAiu) return html`${line(titulo + (x.sinAiu ? " (sin AIU)" : ""), M(x.sinAiu ? x.cd : x.valor))}${!x.efectivo ? line("IVA (" + R.iva + "%)", M(x.iva), "sm") : ""}${line(adicional ? "Total del adicional" : "Valor total", M(x.total), "sub")}${rets(x)}`;
      if (x.comision) return html`${line(titulo + (adicional ? " · valor" : ""), M(x.cd))}${line("Comisión LAP (" + x.pctComision + "%)", M(x.u), "sm")}${line("Subtotal antes de IVA", M(x.antesIva), "sub")}${!x.efectivo ? line("IVA sobre la comisión (" + R.iva + "%)", M(x.iva), "sm") : ""}${line(adicional ? "Total del adicional" : "Valor total", M(x.total), "sub")}${rets(x)}`;
      const pc = (k) => (adicional && x[k] !== undefined ? " (" + x[k] + "%)" : "");
      return html`${line(titulo + (adicional ? " · costo directo" : ""), M(x.cd))}${line("Administración" + pc("pctAdmin"), M(x.a), "sm")}${line("Imprevistos" + pc("pctImprevistos"), M(x.i), "sm")}${line("Utilidad" + pc("pctUtilidad"), M(x.u), "sm")}
        ${line("Subtotal AIU (antes de IVA)", M(x.antesIva), "sub")}${!x.efectivo ? line("IVA sobre la utilidad (" + R.iva + "%)", M(x.iva), "sm") : ""}${line(adicional ? "Total del adicional" : "Valor total", M(x.total), "sub")}${rets(x)}`;
    };
    const base = p.tipo === "diseno" ? "Valor contratado" : p.tipo === "mobiliario" ? "Valor del mobiliario" : "Costo directo";
    return html`<details class="desglose" open=${!!abierto}><summary>Ver el detalle del cálculo</summary><div class="rent-calc nom-calc">
      ${bloque(p.principal, base)}${line("Monto a recibir", M(p.principal.recibir), p.adicionales.length ? "sub" : "tot")}
      ${p.adicionales.map((a, i) => html`<${L.Fragment} key=${i}>${bloque(a, "Adicional: " + (a.descripcion || i + 1) + (a.efectivo ? " (efectivo)" : ""), true)}${line("A recibir del adicional", M(a.recibir), "sub")}<//>`)}
      ${p.adicionales.length ? html`${line("Total con adicionales", M(p.total), "tot")}${line("Retenciones", "− " + M(p.ret.total), "sm")}${line("Monto a recibir", M(p.recibir), "tot")}` : ""}
      ${p.moneda === "USD" && line(p.trm ? "En pesos (TRM " + $(p.trm) + "): monto a recibir" : "Pon la TRM de referencia para verlo en pesos", p.trm ? $(p.recibir * p.trm) : "", "sm")}</div></details>`;
  }
  const parteVacia = (tipo) => ({ activo: false, entidad: "lap", efectivo: false, moneda: "COP", trm: "", adicionales: [], retenciones: null,
    ...(tipo === "diseno" ? { valor: "" } : { costoDirecto: "", pctAdmin: "", pctImprevistos: "", pctUtilidad: "" }), ...(tipo === "mobiliario" ? { modo: "aiu", pctComision: "" } : {}) });
  // Formulario de una parte: moneda, valores, efectivo, adicionales (con o sin AIU, cada uno puede ser en efectivo) y retenciones.
  function ParteForm({ tipo, part, set, cli }) {
    const upd = (k, v) => set({ ...part, [k]: v });
    const setA = (i, k, v) => set({ ...part, adicionales: part.adicionales.map((a, j) => (j === i ? { ...a, [k]: v } : a)) });
    const sel = G().retencionesDe(part, tipo, cli);
    const setSel = (k, v) => set({ ...part, retenciones: { ...sel, [k]: v } });
    const id = (k) => "cc-" + tipo + "-" + k;
    const usd = part.moneda === "USD";
    const numIn = (k, label, pct) => html`<${L.Field} label=${label + (!pct && part[k] ? " · " + $m(part[k], part.moneda) : "")} id=${id(k)}><input id=${id(k)} type="number" step=${pct ? "0.1" : usd ? "1" : "1000"} min="0" max=${pct ? "100" : null} value=${part[k]} onInput=${(e) => upd(k, e.target.value)} placeholder=${pct ? "%" : ""} /><//>`;
    const comision = tipo === "mobiliario" && part.modo === "comision";
    const conAiu = tipo !== "diseno";
    return html`<div class="parte-form">
      <div class="two"><div class="fld"><span class="lbl">Contratado a</span><${L.Seg} label=${"Empresa de " + NOMBRE_T[tipo]} value=${part.entidad || "lap"} onChange=${(v) => upd("entidad", v)} options=${ENT} /></div>
        <div class="fld"><span class="lbl">Moneda</span><${L.Seg} label="Moneda" value=${usd ? "USD" : "COP"} onChange=${(v) => upd("moneda", v)} options=${[{ id: "COP", label: "Pesos (COP)" }, { id: "USD", label: "Dólares (USD)" }]} /></div></div>
      ${usd && html`<${L.Field} label="TRM de referencia (pesos por dólar)" id=${id("trm")} hint="Cada pago se pasa a pesos con la TRM del día en que se pagó (se escribe en el cobro). Esta se usa para lo que aún no se ha pagado."><input id=${id("trm")} type="number" step="0.01" min="0" value=${part.trm} onInput=${(e) => upd("trm", e.target.value)} placeholder="Ej.: 4.050" /><//>`}
      ${tipo === "mobiliario" && html`<div class="fld"><span class="lbl">Cómo se cobra</span><${L.Seg} label="Cómo se cobra el mobiliario" value=${part.modo || "aiu"} onChange=${(v) => upd("modo", v)} options=${[{ id: "aiu", label: "Con AIU" }, { id: "comision", label: "Con % de comisión" }]} /><span class="hint">LAP recibe todo el dinero y les paga a los proveedores.</span></div>`}
      ${tipo === "diseno" ? numIn("valor", "Valor contratado (antes de IVA)") : comision ? html`${numIn("costoDirecto", "Valor del mobiliario / dotación")}${numIn("pctComision", "Comisión LAP %", true)}`
        : html`${numIn("costoDirecto", tipo === "mobiliario" ? "Valor del mobiliario (costo directo)" : "Costo directo")}<div class="three">${numIn("pctAdmin", "Administración %", true)}${numIn("pctImprevistos", "Imprevistos %", true)}${numIn("pctUtilidad", "Utilidad %", true)}</div>`}
      <label class="check"><input type="checkbox" checked=${!!part.efectivo} onChange=${(e) => upd("efectivo", e.target.checked)} /><span><b>Se paga en efectivo</b><small>Sin IVA ni retenciones sobre este valor.</small></span></label>
      <div class="fld"><span class="lbl">Adicionales${conAiu ? (comision ? " (valor; llevan la misma comisión salvo que se quite)" : " (costo directo; cada uno con o sin AIU)") : ""}</span>
        ${part.adicionales.map((a, i) => html`<div class="adic-box" key=${i}><div class="desc-row adic-row"><input aria-label="Qué se adicionó" placeholder="Qué se adicionó" value=${a.descripcion || ""} onInput=${(e) => setA(i, "descripcion", e.target.value)} />
          <input aria-label=${conAiu ? "Costo directo del adicional" : "Valor del adicional antes de IVA"} type="number" step="1000" min="0" class="mono" placeholder=${conAiu ? "Costo directo" : "Valor sin IVA"} value=${a.valor || ""} onInput=${(e) => setA(i, "valor", e.target.value)} />
          <label class="mini-check" title="Sin IVA ni retenciones"><input type="checkbox" checked=${!!a.efectivo} onChange=${(e) => setA(i, "efectivo", e.target.checked)} /> Efectivo</label>
          <button type="button" class="btn ghost sm" aria-label="Quitar adicional" onClick=${() => set({ ...part, adicionales: part.adicionales.filter((_, j) => j !== i) })}>✕</button></div>
          ${conAiu && html`<div class="adic-aiu"><label class="mini-check"><input type="checkbox" checked=${a.aiu !== false} onChange=${(e) => setA(i, "aiu", e.target.checked)} /> ${comision ? "Cobra comisión" : "Cobra AIU"}</label>
            ${a.aiu !== false && (comision
              ? html`<input aria-label="Comisión del adicional %" type="number" step="0.1" min="0" max="100" class="mono" placeholder=${"Comisión % (" + (part.pctComision || 0) + ")"} value=${a.pctComision ?? ""} onInput=${(e) => setA(i, "pctComision", e.target.value)} />`
              : html`<input aria-label="Administración del adicional %" type="number" step="0.1" min="0" max="100" class="mono" placeholder=${"A % (" + (part.pctAdmin || 0) + ")"} value=${a.pctAdmin ?? ""} onInput=${(e) => setA(i, "pctAdmin", e.target.value)} />
                <input aria-label="Imprevistos del adicional %" type="number" step="0.1" min="0" max="100" class="mono" placeholder=${"I % (" + (part.pctImprevistos || 0) + ")"} value=${a.pctImprevistos ?? ""} onInput=${(e) => setA(i, "pctImprevistos", e.target.value)} />
                <input aria-label="Utilidad del adicional %" type="number" step="0.1" min="0" max="100" class="mono" placeholder=${"U % (" + (part.pctUtilidad || 0) + ")"} value=${a.pctUtilidad ?? ""} onInput=${(e) => setA(i, "pctUtilidad", e.target.value)} />`)}
            ${a.aiu === false && html`<span class="hint">Se cobra el valor + IVA, sin AIU.</span>`}</div>`}</div>`)}
        <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => set({ ...part, adicionales: [...part.adicionales, { descripcion: "", valor: "", fecha: L.todayIso(), efectivo: false, aiu: true }] })}>＋ Agregar adicional</button>
        ${conAiu && part.adicionales.length > 0 && html`<span class="hint">Si dejas los porcentajes del adicional vacíos, se usan los del contrato.</span>`}
      </div>
      <div class="ret-sel"><span class="lbl">Retenciones que aplica ${cli ? cli.nombre : "el cliente"} (${NOMBRE_T[tipo].toLowerCase()})</span>
        <${L.Field} label="Retención en la fuente" id=${id("fuente")}><select id=${id("fuente")} value=${sel.fuente || ""} onChange=${(e) => setSel("fuente", e.target.value)}>
          <option value="">No practica retención en la fuente</option>${G().cfg().retConceptos.map((x) => html`<option key=${x.id} value=${x.id}>${x.label} · ${x.pct}%${num(x.uvt) ? " · desde " + x.uvt + " UVT" : ""}</option>`)}</select><//>
        <label class="check"><input type="checkbox" checked=${!!sel.iva} onChange=${(e) => setSel("iva", e.target.checked)} /><span><b>ReteIVA (${G().cfg().reteIva}% del IVA)</b><small>Solo si el cliente lo practica (grandes contribuyentes, entidades públicas…).</small></span></label>
        <label class="check"><input type="checkbox" checked=${!!sel.ica} onChange=${(e) => setSel("ica", e.target.checked)} /><span><b>ReteICA (SHD)</b><small>Aplica si el cliente está inscrito en Bogotá${cli ? (cli.icaBogota ? ": en el directorio dice que sí." : ": en el directorio dice que no.") : "."}</small></span></label>
        ${sel.ica && html`<div class="ica-tarifa"><${L.Field} label="Tarifa ReteICA" id=${id("ica")}><select id=${id("ica")} value=${G().icaSel(sel)} onChange=${(e) => setSel("icaTipo", e.target.value)}>${G().cfg().icaTipos.map((x) => html`<option key=${x.id} value=${x.id}>${G().porMilTxt(x.porMil)} por mil</option>`)}<option value="otra">Otra (escribirla)</option></select><//>
          ${G().icaSel(sel) === "otra" && html`<${L.Field} label="Tarifa (por mil)" id=${id("icap")}><input id=${id("icap")} type="number" step="0.01" min="0" class="mono" placeholder="Ej.: 11,04" value=${sel.icaPorMil || (sel.icaTipo !== "otra" ? G().tarifaIca(sel) : "") || ""} onInput=${(e) => setSel("icaPorMil", e.target.value)} /><//>`}</div>`}
      </div>
    </div>`;
  }
  function ContratoSheet({ id: pid }) {
    L.useStore();
    const rec = G().finOf(pid);
    const cli = G().clienteDe(pid);
    const [f, setF] = useState(() => {
      const ps = G().partesDe(rec);
      const copia = (x, t) => (x ? { ...parteVacia(t), ...x, activo: true, adicionales: (x.adicionales || []).map((a) => ({ ...a })) } : parteVacia(t));
      const o = { diseno: copia(ps.diseno, "diseno"), obra: copia(ps.obra, "obra"), mobiliario: copia(ps.mobiliario, "mobiliario") };
      if (!o.diseno.activo && !o.obra.activo && !o.mobiliario.activo) o.diseno.activo = true; // contrato nuevo: empieza con diseño marcado
      return o;
    });
    const c = G().contratoCliente({ diseno: f.diseno, obra: f.obra, mobiliario: f.mobiliario, proyecto: pid }, cli);
    const pnum = (v) => (v === "" || v === null || v === undefined ? "" : num(v));
    const limpia = (part, t) => ({
      activo: !!part.activo, entidad: part.entidad || "lap", efectivo: !!part.efectivo, moneda: part.moneda === "USD" ? "USD" : "COP", trm: part.moneda === "USD" ? num(part.trm) : 0,
      retenciones: G().retencionesDe(part, t, cli),
      adicionales: (part.adicionales || []).filter((a) => num(a.valor)).map((a) => ({ descripcion: (a.descripcion || "").trim(), valor: num(a.valor), fecha: a.fecha || L.todayIso(), efectivo: !!a.efectivo,
        ...(t === "diseno" ? {} : { aiu: a.aiu !== false, pctAdmin: pnum(a.pctAdmin), pctImprevistos: pnum(a.pctImprevistos), pctUtilidad: pnum(a.pctUtilidad), pctComision: pnum(a.pctComision) }) })),
      ...(t === "diseno" ? { valor: num(part.valor) } : { costoDirecto: num(part.costoDirecto), pctAdmin: num(part.pctAdmin), pctImprevistos: num(part.pctImprevistos), pctUtilidad: num(part.pctUtilidad) }),
      ...(t === "mobiliario" ? { modo: part.modo === "comision" ? "comision" : "aiu", pctComision: num(part.pctComision) } : {}),
    });
    const save = async () => {
      if (!TIPOS_C.some((t) => f[t].activo)) { L.toast("Marca si se contrató diseño, obra, mobiliario o varios."); return; }
      if (TIPOS_C.some((t) => f[t].activo && f[t].moneda === "USD" && !num(f[t].trm))) { L.toast("Pon la TRM de referencia de lo que está en dólares."); return; }
      const body = { proyecto: pid, diseno: limpia(f.diseno, "diseno"), obra: limpia(f.obra, "obra"), mobiliario: limpia(f.mobiliario, "mobiliario"), tipoContrato: "", valorContrato: c ? Math.round(c.ingreso) : 0 };
      if (await act().save("proyecto_finanzas", rec ? rec.id : null, body)) { L.toast("Contrato guardado"); L.closeSheet(); }
    };
    const footer = html`<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    const TXT = { diseno: "el diseño", obra: "la obra (AIU)", mobiliario: "mobiliario / dotación" };
    const seccion = (t) => html`<section class=${L.cx("parte", f[t].activo && "on")}>
      <label class="check parte-tit"><input type="checkbox" checked=${!!f[t].activo} onChange=${(e) => setF({ ...f, [t]: { ...f[t], activo: e.target.checked } })} /><span><b>Se contrató ${TXT[t]}</b></span></label>
      ${f[t].activo && html`<${ParteForm} tipo=${t} part=${f[t]} cli=${cli} set=${(x) => setF((o) => ({ ...o, [t]: x }))} /><${DesgloseParte} p=${c && c[t]} abierto=${true} />`}
    </section>`;
    return html`<${L.Sheet} title="Contrato con el cliente" onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      ${TIPOS_C.map(seccion)}
      ${c && c.partes.length > 1 && html`<div class="rent-calc nom-calc"><div class="tot"><span>Todo el contrato: monto a recibir${c.conUsd ? " (en pesos)" : ""}</span><b class="mono">${$(c.recibir)}</b></div></div>`}
      <p class="hint">Las tarifas, bases mínimas (UVT) y tipos de cliente se ajustan en Gestión → Ajustes. La rentabilidad del proyecto usa el valor antes de IVA.</p>
    <//>`;
  }

  /* ---------- pestaña Finanzas del proyecto ---------- */
  function FinanzasProyecto({ project }) {
    const s = L.useStore();
    const pid = project.id;
    const fin = q().isFin();
    const f = G().finOf(pid);
    const sem = G().semaforo(pid);
    const cl = sem.cl, r = sem.r;
    const cc = G().contratoCliente(f);
    const pr = G().proveedores(pid);
    const [abierto, setAbierto] = useState("");
    const [buscaProv, setBuscaProv] = useState("");
    const nb = (v) => String(v || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const provs = pr.list.filter((x) => !buscaProv.trim() || nb(x.c.proveedorNombre + " " + x.c.objeto).includes(nb(buscaProv.trim())));
    const k = 1 + G().recargo() / 100;
    const rows = G().tiemposDe({ proyecto: pid });
    const people = [...new Set(rows.map((x) => x.user))].map((u) => { const rr = rows.filter((x) => x.user === u); const n = rr.reduce((a, x) => a + x.normal, 0), e = rr.reduce((a, x) => a + x.extra, 0); return { u, n, e, costo: G().costoHoras(rr) }; }).sort((a, b) => b.n + b.e - a.n - a.e);
    return html`<div class="grid">
      <div class="span-12"><${Semaforo} pid=${pid} /></div>
      ${fin && html`<div class="span-12 toolbar"><span class="muted light">${f ? `Contrato ${$(f.valorContrato)} · ${f.horasPresupuesto ? f.horasPresupuesto + " h presupuestadas" : "sin presupuesto de horas"}` : "Pon el valor del contrato y las horas presupuestadas para medir este proyecto."}</span><span class="spacer"></span>
        <button type="button" class="btn" onClick=${() => F.pfin(pid, f && f.id)}><${Icon} name="edit" /> Datos del proyecto</button>
        <button type="button" class="btn" onClick=${() => L.openSheet("g-import", null, { kind: "presupuesto", proyecto: pid })}>Importar presupuesto</button></div>`}
      ${fin && html`<${L.Panel} title="Contrato con el cliente" cls="span-12" action=${html`<button type="button" class="btn sm primary" onClick=${() => L.openSheet("g-contrato", pid)}><${Icon} name="edit" /> ${cc ? "Editar" : "Calculadora"}</button>`}>
        ${cc ? html`<div class="contrato-partes">${cc.partes.map((p) => html`<div class="contrato-parte" key=${p.tipo}>
            <h4>${tituloParte(p)} · ${p.entidad === "jc" ? "JC" : "LAP"}${p.moneda === "USD" ? html` <span class="tag">USD</span>` : ""}${p.efectivo ? html` <span class="tag">${p.efectivo === p.antesIva ? "en efectivo" : "parte en efectivo"}</span>` : ""}</h4>
            <div class="glass metrics money four" role="list">
              <div class="metric"><b>${$m(p.antesIva, p.moneda)}</b><span>Antes de IVA${p.adicionales.length ? " (con " + L.plural(p.adicionales.length, "adicional", "adicionales") + ")" : ""}</span></div>
              <div class="metric"><b>${$m(p.total, p.moneda)}</b><span>Valor total con IVA</span></div>
              <div class="metric"><b>${$m(p.ret.total, p.moneda)}</b><span>Retenciones</span></div>
              <div class="metric"><b>${$m(p.recibir, p.moneda)}</b><span>Monto a recibir</span></div>
            </div><${DesgloseParte} p=${p} /></div>`)}</div>
          ${cc.partes.length > 1 && html`<div class="rent-calc nom-calc"><div class="tot"><span>Todo el contrato${cc.conUsd ? " (en pesos)" : ""}: antes de IVA ${$(cc.antesIva)} · total ${$(cc.total)}</span><b class="mono">A recibir ${$(cc.recibir)}</b></div></div>`}`
          : html`<p class="note">Marca si se contrató el diseño, la obra, el mobiliario o varios, y a qué empresa (LAP o JC): Cerebro calcula IVA, retenciones y el monto a recibir.</p>`}
      <//>`}
      <${L.Panel} title="Pagos cliente" cls="span-12" action=${fin && html`<button type="button" class="btn sm primary" onClick=${() => L.openTool("cobros", null, { project: pid, tipo: cc && cc.partes.length === 1 ? cc.partes[0].tipo : "" })}><${Icon} name="plus" size=${12} /> Cobro</button>`}>
        ${(Object.keys(cl.porTipo || {}).length ? Object.entries(cl.porTipo) : [["", { moneda: "COP", total: 0, pagado: 0, retenciones: 0, saldo: 0, vencido: 0 }]]).map(([tp, x]) => html`${tp && html`<h4 class="cli-tipo">${NOMBRE_T[tp]}${x.moneda === "USD" ? " · USD" : ""}</h4>`}
        <div class="glass metrics money four" role="list" key=${tp || "todo"}>
          <div class="metric"><b>${$m(x.total, x.moneda)}</b><span>Valor total del contrato</span></div>
          <div class="metric"><b>${$m(x.pagado, x.moneda)}</b><span>Pagado a la fecha</span></div>
          <div class="metric"><b>${$m(x.retenciones, x.moneda)}</b><span>Total retenciones</span></div>
          <div class=${L.cx("metric", x.vencido ? "alert" : x.saldo ? "" : "zero")}><b>${$m(x.saldo, x.moneda)}</b><span>Saldo pendiente${x.vencido ? " · " + $m(x.vencido, x.moneda) + " vencido" : ""}</span></div>
        </div>`)}
        ${Object.keys(cl.porTipo || {}).length > 1 && html`<p class="hint">Total de todo el contrato${cl.conUsd ? " en pesos" : ""}: ${$(cl.total)} · pagado ${$(cl.pagado)} · retenciones ${$(cl.retenciones)} · saldo ${$(cl.saldo)}.</p>`}
        <p class="hint">Saldo pendiente = valor total − retenciones − pagado.</p>
        ${cl.sinTipo && html`<p class="note warn">${L.plural(cl.sinTipo.length, "cobro no dice", "cobros no dicen")} si es de diseño, de obra o de mobiliario: ábrelos y márcalo.</p>`}
        <div class="rows">${cl.cobros.length ? [...cl.cobros].sort((a, b) => (a.fechaEsperada || "").localeCompare(b.fechaEsperada || "")).map((c) => { const mon = (cl.porTipo[c.tipo] || {}).moneda || "COP"; return html`<div class=${L.cx("row", !fin && "static")} key=${c.id} onClick=${fin ? () => L.openTool("cobros", c.id) : null}>
          <span class=${"glyph " + (c.estado === "pagado" ? "fill" : "")} data-s=${c.estado === "pagado" ? "terminado" : c.estado === "facturado" ? "en_curso" : "pendiente"}></span>
          <div class="row-main"><div class="row-title">${c.concepto}</div><div class="row-meta"><span>${c.tipo ? NOMBRE_T[c.tipo].replace(" (AIU)", "") + " · " : ""}${L.labelOf(L.COBRO_ESTADOS, c.estado)}${c.factura ? " · factura " + c.factura : ""}${mon === "USD" && c.estado === "pagado" ? (num(c.trm) ? " · TRM " + $(c.trm) : " · falta la TRM") : ""}</span></div></div>
          <div class="row-side"><b class="mono">${$m(c.valor, mon)}</b><span class=${L.cx("due", c.estado !== "pagado" && c.fechaEsperada && c.fechaEsperada < L.todayIso() && "late")}>${c.estado === "pagado" && c.fechaPago ? "Pagado " + L.fmtShort(c.fechaPago) : c.fechaEsperada ? L.relDay(c.fechaEsperada) : ""}</span></div>
        </div>`; }) : html`<p class="note">Los cobros al cliente por hitos: anticipo, actas de avance, entregas.</p>`}</div>
      <//>
      <${L.Panel} title="Pagos proveedores" cls="span-12" action=${fin && html`<span class="inline"><button type="button" class="btn sm" onClick=${() => L.openSheet("g-contrato-prov", null, { proyecto: pid })}><${Icon} name="plus" size=${12} /> Contrato</button>${pr.list.length > 0 && html`<button type="button" class="btn sm primary" onClick=${() => L.openSheet("g-pago-prov", null, { proyecto: pid })}><${Icon} name="plus" size=${12} /> Pago</button>`}</span>`}>
        <div class="glass metrics money four" role="list">
          <div class="metric"><b>${$(pr.total)}</b><span>Valor total contratado</span></div>
          <div class="metric"><b>${$(pr.pagado)}</b><span>Pagado a la fecha</span></div>
          <div class="metric"><b>${$(pr.retenciones)}</b><span>Total retenciones</span></div>
          <div class=${L.cx("metric", pr.saldo ? "" : "zero")}><b>${$(pr.saldo)}</b><span>Saldo pendiente</span></div>
        </div>
        ${pr.list.length > 1 && html`<div class="prov-buscar"><input type="search" value=${buscaProv} onInput=${(e) => setBuscaProv(e.target.value)} placeholder="Buscar por proveedor u objeto del contrato…" aria-label="Buscar proveedor" />${buscaProv && html`<span class="muted">${L.plural(provs.length, "proveedor", "proveedores")}</span>`}</div>`}
        <div class="prov-table">
          ${provs.length ? html`<div class="prov-row head prov4"><div>Proveedor</div><div>Valor total</div><div>Pagado</div><div>Retenciones</div><div>Saldo</div></div>` : ""}
          ${provs.map((x) => html`<div class="prov-item" key=${x.c.id}>
            <div class="prov-row prov4 static">
              <div class="t"><b>${x.c.proveedorNombre}</b><small>${x.c.objeto}${x.calc.modo === "aiu" ? " · AIU" : x.calc.modo === "iva" ? " · con IVA" : ""}${x.adicionales ? " · adicionales " + $(x.adicionales) : ""}${x.calc.descuentos ? " · descuentos " + $(x.calc.descuentos) : ""}${x.adicionalesPend ? " · " + $(x.adicionalesPend) + " sin aprobar" : ""}${x.c.estado === "terminado" ? " · terminado" : ""}</small></div>
              <div class="mono">${$(x.total)}</div><div class="mono">${$(x.pagado)}</div><div class="mono">${$(x.retenciones)}</div><div class="mono"><b>${$(x.saldo)}</b></div>
            </div>
            <div class="prov-detalles">
              <details class="desglose"><summary>Ver detalle del contrato</summary>
                ${fin && html`<div class="inline wrap"><button type="button" class="btn sm ghost" onClick=${() => L.openSheet("g-contrato-prov", x.c.id, { proyecto: pid })}><${Icon} name="edit" /> Editar contrato, adicionales, descuentos y retenciones</button></div>`}
                <${DesgloseProv} x=${x} /></details>
              <details class="desglose"><summary>Ver detalle de pagos (${x.pagos.length})</summary>
                ${fin && html`<div class="inline wrap"><button type="button" class="btn sm" onClick=${() => L.openSheet("g-pago-prov", null, { proyecto: pid, contrato: x.c.id })}><${Icon} name="plus" size=${12} /> Pago</button></div>`}
                <div class="rows">${x.pagos.length ? [...x.pagos].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "")).map((pg) => html`<div class=${L.cx("row", !fin && "static")} key=${pg.id} onClick=${fin ? () => L.openSheet("g-pago-prov", pg.id, { proyecto: pid }) : null}>
                  <span class="glyph fill" data-s="terminado"></span>
                  <div class="row-main"><div class="row-title">${pg.concepto || (pg.adicional ? "Pago de adicional" : "Pago")}</div><div class="row-meta"><span>${pg.adicional ? "Adicional" : "Contrato"}${pg.factura ? " · " + pg.factura : ""}${pg.notas ? " · " + pg.notas : ""}</span></div></div>
                  <div class="row-side"><b class="mono">${$(pg.valor)}</b><span class="due">${pg.fecha ? "Pagado " + L.fmtShort(pg.fecha) : ""}</span></div></div>`)
                  : html`<p class="note">Aún no hay pagos a este proveedor.</p>`}</div>
                ${x.pagos.length > 0 && html`<p class="hint">Pagado ${$(x.pagado)} de ${$(x.total - x.retenciones)} a pagar (valor total − retenciones). Saldo ${$(x.saldo)}.</p>`}
              </details>
            </div>
          </div>`)}
          ${!pr.list.length && html`<p class="note">El cliente le paga al estudio y el estudio les paga a los proveedores. Crea cada contrato con su valor, adicionales, descuentos y retenciones; después registra sus pagos.</p>`}
          ${pr.list.length > 0 && !provs.length && html`<p class="note">Ningún proveedor coincide con «${buscaProv}».</p>`}
        </div>
      <//>
      <${L.Panel} title="Presupuesto y costos" cls="span-6" action=${html`<a class="btn sm ghost" href="#gestion/presupuesto">Detalle</a>`}>
        ${sem.pre.presupuesto || sem.pre.real ? html`<div class="rent-list">
          <div class="rent-row"><span>Presupuesto</span><${Bar} value=${sem.pre.presupuesto} max=${Math.max(sem.pre.presupuesto, sem.pre.real)} /><b class="mono">${$(sem.pre.presupuesto)}</b></div>
          <div class="rent-row"><span>Gastado</span><${Bar} value=${sem.pre.real} max=${Math.max(sem.pre.presupuesto, sem.pre.real)} level=${sem.dims[2].level} /><b class="mono">${$(sem.pre.real)}</b></div></div>` : html`<p class="note">Importa el presupuesto desde Excel y registra los costos para ver la ejecución.</p>`}
      <//>
      <${L.Panel} title="Rentabilidad" cls="span-6">
        <div class="rent-calc">
          <div><span>Valor total contratado por el cliente (antes de IVA)</span><b class="mono">${$(r.ingresos)}</b></div>
          <div><span>Valor total contratado a proveedores</span><b class="mono">− ${$(r.obra)}</b></div>
          <div><span>Retenciones del cliente</span><b class="mono">− ${$(r.retenciones)}</b></div>
          ${r.retDetalle.map(([t, v]) => html`<div class="sm" key=${t}><span>${t}</span><b class="mono">${$(v)}</b></div>`)}
          <div><span>Horas del equipo${r.hExtra ? ` (incluye ${h1(r.hExtra)} h extra)` : ""}</span><b class="mono">− ${$(r.equipo)}</b></div>
          <div><span>Gastos fijos (la parte de este proyecto)</span><b class="mono">− ${$(r.fijos)}</b></div>
          <div class="tot"><span>Total utilidad</span><b class=${L.cx("mono", r.utilidad < 0 && "late")}>${$(r.utilidad)}${r.margen !== null ? html` <small>(${Math.round(r.margen)}%)</small>` : ""}</b></div>
        </div>
        ${r.conUsd && html`<p class="hint">Lo que está en dólares va en pesos: cada pago con la TRM del día en que se pagó y lo pendiente con la TRM de referencia.${r.sinTrm ? " Falta la TRM de referencia en el contrato." : ""}</p>`}
      <//>
      <${L.Panel} title="Horas del equipo" cls="span-12" action=${html`<span class="tag">${h1(r.hNormal)} h en horario · ${h1(r.hExtra)} h extra${r.horasPresupuesto ? " · de " + r.horasPresupuesto + " h" : ""}</span>`}>
        ${people.length ? html`<div class="h-table">${people.map((x) => html`<div class="h-row p" key=${x.u}><div class="t"><${L.Avatar} id=${x.u} /> ${q().name(x.u)}</div><div class="mono">${h1(x.n)} h</div><div class=${L.cx("mono", x.e > 0 && "late")}>${h1(x.e)} h extra</div><div class="mono">${fin ? $(x.costo) : ""}</div><div></div></div>`)}</div>`
          : html`<p class="note">Las horas se cuentan solas cuando alguien marca una tarea de este proyecto con «Estoy trabajando en esto». Las de después de las 6, antes de las 8:45, en el almuerzo o el fin de semana cuentan como extra y le cuestan más al proyecto.</p>`}
      <//>
    </div>`;
  }

  /* ---------- contratos y pagos a proveedores ---------- */
  // Detalle del contrato con un proveedor: valor, adicionales, descuentos, AIU o IVA, retenciones y saldo.
  function DesgloseProv({ x }) {
    const k = x.calc;
    const line = (label, v, cls) => html`<div class=${cls || ""}><span>${label}</span><b class="mono">${v}</b></div>`;
    return html`<div class="rent-calc nom-calc">
      ${line("Valor del contrato", $(x.valor))}${x.adicionales ? line("+ Adicionales aprobados", $(x.adicionales), "sm") : ""}${x.adicionalesPend ? line("Adicionales sin aprobar (no suman)", $(x.adicionalesPend), "sm") : ""}
      ${(x.c.descuentos || []).filter((d) => num(d.valor)).map((d, i) => html`<div class="sm" key=${i}><span>− Descuento: ${d.descripcion || "sin descripción"}${d.fecha ? " (" + L.fmtShort(d.fecha) + ")" : ""}</span><b class="mono">${$(d.valor)}</b></div>`)}
      ${k.modo === "aiu" ? html`${line(k.descuentos ? "Costo directo (con descuentos)" : "Costo directo", $(k.neto), "sub")}${line("Administración (" + k.aiu.a + "%)", $(k.a), "sm")}${line("Imprevistos (" + k.aiu.i + "%)", $(k.i), "sm")}${line("Utilidad (" + k.aiu.u + "%)", $(k.u), "sm")}` : ""}
      ${line("Subtotal antes de IVA", $(k.base), "sub")}${k.iva ? line(k.modo === "aiu" ? "IVA sobre la utilidad (" + G().cfg().iva + "%)" : "IVA (" + G().cfg().iva + "%)", $(k.iva), "sm") : line(k.modo === "sin" ? "Sin IVA" : "", "", "sm")}${line("Valor total contratado", $(k.total), "sub")}
      ${k.concepto ? (k.bajoMinimo ? line("Retención en la fuente: no aplica (menos que la base mínima de " + $(k.minimo) + ")", "$ 0", "sm") : line("− Retención en la fuente: " + k.concepto.label + " " + k.concepto.pct + "%", $(k.ret.fuente), "sm")) : ""}
      ${k.ret.iva ? line("− ReteIVA " + G().cfg().reteIva + "% del IVA", $(k.ret.iva), "sm") : ""}${k.ret.ica ? line("− ReteICA " + G().porMilTxt(k.tipoIca.porMil) + " por mil", $(k.ret.ica), "sm") : ""}
      ${line("Pagado a la fecha", "− " + $(x.pagado), "sm")}${line("Saldo pendiente", $(x.saldo), "tot")}
    </div>`;
  }
  function ContratoProvSheet({ id, defaults }) {
    const s = L.useStore();
    const rec = id ? s.contratos.find((c) => c.id === id) : null;
    const pid = (rec && rec.proyecto) || (defaults && defaults.proyecto) || "";
    const [f, setF] = useState(() => ({ proveedorNombre: "", objeto: "", capitulo: "", valor: "", fecha: L.todayIso(), estado: "vigente", notas: "", conIva: false, ...(rec || {}),
      retenciones: { fuente: "", iva: false, ica: false, icaTipo: "9.66", icaPorMil: 0, ...((rec && rec.retenciones) || {}) },
      modoImp: rec ? rec.modoImp || (rec.conIva ? "iva" : "sin") : "sin", aiu: { a: "", i: "", u: "", ...((rec && rec.aiu) || {}) }, descuentos: ((rec && rec.descuentos) || []).map((d) => ({ ...d })) }));
    const [ads, setAds] = useState(() => (id ? s.adicionales.filter((a) => a.contrato === id).map((a) => ({ ...a })) : []));
    const [quitados, setQuitados] = useState([]);
    const [err, setErr] = useState("");
    const sel = f.retenciones;
    const setSel = (k, v) => setF((o) => ({ ...o, retenciones: { ...o.retenciones, [k]: v } }));
    const up = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));
    const aprob = sum(ads.filter((a) => a.aprobado), (a) => a.valor);
    const pagado = id ? sum(s.pagosProv.filter((p) => p.contrato === id), (p) => p.valor) : 0;
    const calc = G().calcProv({ ...f, valor: num(f.valor), descuentos: f.descuentos.filter((d) => num(d.valor)) }, aprob);
    const setD = (i, k, v) => setF((o) => ({ ...o, descuentos: o.descuentos.map((d, j) => (j === i ? { ...d, [k]: v } : d)) }));
    const proveedores = s.contactos.filter((c) => c.tipo === "proveedor" || c.tipo === "contratista");
    const save = async () => {
      if (!String(f.proveedorNombre || "").trim()) { setErr("Falta: Proveedor"); return; }
      if (!String(f.objeto || "").trim()) { setErr("Falta: Objeto del contrato"); return; }
      if (!num(f.valor)) { setErr("Falta: Valor del contrato"); return; }
      const nombre = f.proveedorNombre.trim();
      const dir = proveedores.find((c) => (c.empresa || c.nombre || "").trim().toLowerCase() === nombre.toLowerCase());
      const body = { proyecto: pid, proveedorNombre: nombre, ...(dir ? { proveedor: dir.id } : {}), objeto: f.objeto.trim(), capitulo: f.capitulo || "", valor: num(f.valor), fecha: f.fecha || "", estado: f.estado || "vigente",
        notas: f.notas || "", modoImp: f.modoImp, conIva: f.modoImp === "iva", aiu: f.modoImp === "aiu" ? { a: num(f.aiu.a), i: num(f.aiu.i), u: num(f.aiu.u) } : null,
        descuentos: f.descuentos.filter((d) => num(d.valor)).map((d) => ({ descripcion: String(d.descripcion || "").trim(), valor: num(d.valor), fecha: d.fecha || L.todayIso() })), retenciones: { fuente: sel.fuente || "", iva: !!sel.iva, ica: !!sel.ica, icaTipo: sel.icaTipo || "", icaPorMil: num(sel.icaPorMil) } };
      const r = await act().save("contratos", id || null, body);
      if (!r) return;
      for (const a of ads.filter((a0) => String(a0.descripcion || "").trim() && num(a0.valor))) {
        const ab = { contrato: r.id, descripcion: a.descripcion.trim(), valor: num(a.valor), fecha: a.fecha || L.todayIso(), aprobado: !!a.aprobado };
        await act().save("adicionales", a.id || null, ab);
      }
      for (const qid of quitados) await act().remove("adicionales", qid);
      L.toast(id ? "Contrato guardado" : "Contrato creado"); L.closeSheet();
    };
    const remove = async () => { if (await act().remove("contratos", id)) { L.toast("Contrato borrado"); L.closeSheet(); } };
    const line = (label, v, cls) => html`<div class=${cls || ""}><span>${label}</span><b class="mono">${v}</b></div>`;
    const footer = html`${id && html`<${L.DeleteButton} onConfirm=${remove} />`}<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    return html`<${L.Sheet} title=${id ? "Contrato con proveedor" : "Nuevo contrato con proveedor"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <${L.Field} label="Proveedor" id="cp-prov" hint="Escríbelo o elígelo del directorio."><input id="cp-prov" list="cp-provs" value=${f.proveedorNombre} onInput=${up("proveedorNombre")} placeholder="Nelson Carrillo / SDW Drywall SAS" /><datalist id="cp-provs">${proveedores.map((c) => html`<option key=${c.id} value=${c.empresa || c.nombre} />`)}</datalist><//>
      <${L.Field} label="Objeto del contrato" id="cp-obj"><input id="cp-obj" value=${f.objeto} onInput=${up("objeto")} placeholder="Obra civil, carpintería…" /><//>
      <div class="two"><${L.Field} label="Capítulo del presupuesto" id="cp-cap"><input id="cp-cap" value=${f.capitulo} onInput=${up("capitulo")} placeholder="Opcional" /><//>
        <${L.Field} label="Fecha" id="cp-fecha"><input id="cp-fecha" type="date" value=${f.fecha} onInput=${up("fecha")} /><//></div>
      <div class="two"><${L.Field} label=${"Valor del contrato (antes de IVA)" + (f.valor ? " · " + $(f.valor) : "")} id="cp-valor"><input id="cp-valor" type="number" step="1000" min="0" value=${f.valor} onInput=${up("valor")} /><//>
        <${L.Field} label="Estado" id="cp-est"><select id="cp-est" value=${f.estado} onChange=${up("estado")}><option value="vigente">Vigente</option><option value="terminado">Terminado</option></select><//></div>
      <div class="fld"><span class="lbl">El proveedor cobra</span><${L.Seg} label="Cómo cobra el proveedor" value=${f.modoImp} onChange=${(v) => setF((o) => ({ ...o, modoImp: v }))}
        options=${[{ id: "sin", label: "Sin IVA" }, { id: "iva", label: "Con IVA (" + G().cfg().iva + "%)" }, { id: "aiu", label: "Con AIU" }]} />
        <span class="hint">${f.modoImp === "aiu" ? "Administración, imprevistos y utilidad en %, sobre el valor con adicionales y descuentos. El IVA va solo sobre la utilidad." : f.modoImp === "iva" ? "El IVA se suma sobre el valor con adicionales y descuentos." : "No se suma IVA."}</span></div>
      ${f.modoImp === "aiu" && html`<div class="three">${[["a", "Administración %"], ["i", "Imprevistos %"], ["u", "Utilidad %"]].map(([k, lbl]) => html`<${L.Field} key=${k} label=${lbl} id=${"cp-aiu-" + k}><input id=${"cp-aiu-" + k} type="number" step="0.1" min="0" max="100" value=${f.aiu[k]} onInput=${(e) => setF((o) => ({ ...o, aiu: { ...o.aiu, [k]: e.target.value } }))} placeholder="%" /><//>`)}</div>`}
      <div class="fld"><span class="lbl">Adicionales</span>
        ${ads.map((a, i) => html`<div class="desc-row adic-row" key=${a.id || "n" + i}><input aria-label="Qué se adicionó" placeholder="Qué se adicionó" value=${a.descripcion || ""} onInput=${(e) => setAds(ads.map((y, j) => (j === i ? { ...y, descripcion: e.target.value } : y)))} />
          <input aria-label="Valor del adicional" type="number" step="1000" min="0" class="mono" placeholder="Valor sin IVA" value=${a.valor || ""} onInput=${(e) => setAds(ads.map((y, j) => (j === i ? { ...y, valor: e.target.value } : y)))} />
          <label class="mini-check" title="Solo los aprobados suman"><input type="checkbox" checked=${!!a.aprobado} onChange=${(e) => setAds(ads.map((y, j) => (j === i ? { ...y, aprobado: e.target.checked } : y)))} /> Aprobado</label>
          <button type="button" class="btn ghost sm" aria-label="Quitar adicional" onClick=${() => { if (a.id) setQuitados([...quitados, a.id]); setAds(ads.filter((_, j) => j !== i)); }}>✕</button></div>`)}
        <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => setAds([...ads, { descripcion: "", valor: "", fecha: L.todayIso(), aprobado: true }])}>＋ Agregar adicional</button>
        <span class="hint">Solo los adicionales aprobados suman al contrato.</span></div>
      <div class="fld"><span class="lbl">Descuentos</span>
        ${f.descuentos.map((d, i) => html`<div class="desc-row adic-row" key=${i}><input aria-label="Motivo del descuento" placeholder="Motivo: incumplimiento, labor no ejecutada…" value=${d.descripcion || ""} onInput=${(e) => setD(i, "descripcion", e.target.value)} />
          <input aria-label="Valor del descuento" type="number" step="1000" min="0" class="mono" placeholder="Valor" value=${d.valor || ""} onInput=${(e) => setD(i, "valor", e.target.value)} />
          <input aria-label="Fecha del descuento" type="date" value=${d.fecha || ""} onInput=${(e) => setD(i, "fecha", e.target.value)} />
          <button type="button" class="btn ghost sm" aria-label="Quitar descuento" onClick=${() => setF((o) => ({ ...o, descuentos: o.descuentos.filter((_, j) => j !== i) }))}>✕</button></div>`)}
        <button type="button" class="btn ghost sm mas-apoyo" onClick=${() => setF((o) => ({ ...o, descuentos: [...o.descuentos, { descripcion: "", valor: "", fecha: L.todayIso() }] }))}>＋ Agregar descuento</button>
        <span class="hint">Restan del valor del contrato: incumplimientos, labores no ejecutadas, multas…</span></div>
      <div class="ret-sel"><span class="lbl">Retenciones que LAP le practica al proveedor</span>
        <${L.Field} label="Retención en la fuente" id="cp-fuente"><select id="cp-fuente" value=${sel.fuente || ""} onChange=${(e) => setSel("fuente", e.target.value)}>
          <option value="">Sin retención en la fuente</option>${G().cfg().retConceptos.map((x) => html`<option key=${x.id} value=${x.id}>${x.label} · ${x.pct}%${num(x.uvt) ? " · desde " + x.uvt + " UVT" : ""}</option>`)}</select><//>
        <label class="check"><input type="checkbox" checked=${!!sel.iva} disabled=${f.modoImp === "sin"} onChange=${(e) => setSel("iva", e.target.checked)} /><span><b>ReteIVA (${G().cfg().reteIva}% del IVA)</b><small>Solo si el proveedor cobra IVA o AIU.</small></span></label>
        <label class="check"><input type="checkbox" checked=${!!sel.ica} onChange=${(e) => setSel("ica", e.target.checked)} /><span><b>ReteICA (SHD)</b></span></label>
        ${sel.ica && html`<div class="ica-tarifa"><${L.Field} label="Tarifa ReteICA" id="cp-ica"><select id="cp-ica" value=${G().icaSel(sel)} onChange=${(e) => setSel("icaTipo", e.target.value)}>${G().cfg().icaTipos.map((x) => html`<option key=${x.id} value=${x.id}>${G().porMilTxt(x.porMil)} por mil</option>`)}<option value="otra">Otra (escribirla)</option></select><//>
          ${G().icaSel(sel) === "otra" && html`<${L.Field} label="Tarifa (por mil)" id="cp-icap"><input id="cp-icap" type="number" step="0.01" min="0" class="mono" value=${sel.icaPorMil || ""} onInput=${(e) => setSel("icaPorMil", e.target.value)} /><//>`}</div>`}
      </div>
      <div class="glass metrics money four" role="list">
        <div class="metric"><b>${$(calc.total)}</b><span>Valor total contratado</span></div>
        <div class="metric"><b>${$(pagado)}</b><span>Pagado a la fecha</span></div>
        <div class="metric"><b>${$(calc.ret.total)}</b><span>Total retenciones</span></div>
        <div class="metric"><b>${$(Math.max(0, calc.total - calc.ret.total - pagado))}</b><span>Saldo pendiente</span></div>
      </div>
      <div class="rent-calc nom-calc">${calc.descuentos ? line("− Descuentos", $(calc.descuentos), "sm") : ""}${calc.modo === "aiu" ? html`${line("Costo directo", $(calc.neto), "sub")}${line("A + I + U", $(calc.a + calc.i + calc.u), "sm")}` : ""}${line("Subtotal antes de IVA", $(calc.base), "sub")}${calc.iva ? line("IVA", $(calc.iva), "sm") : ""}${line("Valor total", $(calc.total), "sub")}${calc.ret.fuente ? line("− Retención en la fuente", $(calc.ret.fuente), "sm") : ""}${calc.ret.iva ? line("− ReteIVA", $(calc.ret.iva), "sm") : ""}${calc.ret.ica ? line("− ReteICA", $(calc.ret.ica), "sm") : ""}${line("A pagarle en total", $(calc.total - calc.ret.total), "tot")}</div>
      <${L.Field} label="Notas" id="cp-notas"><textarea id="cp-notas" rows="2" value=${f.notas} onInput=${up("notas")}></textarea><//>
      ${err && html`<p class="err">${err}</p>`}
    <//>`;
  }
  function PagoProvSheet({ id, defaults }) {
    const s = L.useStore();
    const rec = id ? s.pagosProv.find((p) => p.id === id) : null;
    const pid = (defaults && defaults.proyecto) || (rec && (s.contratos.find((c) => c.id === rec.contrato) || {}).proyecto) || "";
    const contratos = s.contratos.filter((c) => c.proyecto === pid);
    const [f, setF] = useState(() => ({ contrato: (defaults && defaults.contrato) || (contratos.length === 1 ? contratos[0].id : ""), valor: "", fecha: L.todayIso(), notas: "", concepto: "", factura: "", adicional: false, ...(rec || {}) }));
    const [err, setErr] = useState("");
    const up = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.value }));
    const save = async () => {
      if (!f.contrato) { setErr("Elige a quién se le pagó."); return; }
      if (!num(f.valor)) { setErr("Falta: Valor"); return; }
      if (!f.fecha) { setErr("Falta: Pagado el"); return; }
      const body = { contrato: f.contrato, valor: num(f.valor), fecha: f.fecha, notas: f.notas || "", concepto: f.concepto || "", factura: f.factura || "", adicional: !!f.adicional };
      if (await act().save("pagos_proveedor", id || null, body)) { L.toast("Pago guardado"); L.closeSheet(); }
    };
    const remove = async () => { if (await act().remove("pagos_proveedor", id)) { L.toast("Pago borrado"); L.closeSheet(); } };
    const footer = html`${id && html`<${L.DeleteButton} onConfirm=${remove} />`}<span class="spacer"></span><button type="button" class="btn ghost" onClick=${L.closeSheet}>Cancelar</button><button type="submit" class="btn primary">Guardar</button>`;
    return html`<${L.Sheet} title=${id ? "Pago a proveedor" : "Nuevo pago a proveedor"} onClose=${L.closeSheet} onSubmit=${save} footer=${footer}>
      <${L.Field} label="Pagado a" id="pp-c" hint="Solo salen los proveedores con contrato en este proyecto."><select id="pp-c" value=${f.contrato} onChange=${up("contrato")}><option value="">Elige el proveedor…</option>${contratos.map((c) => html`<option key=${c.id} value=${c.id}>${c.proveedorNombre} · ${c.objeto}</option>`)}</select><//>
      <div class="two"><${L.Field} label=${"Valor" + (f.valor ? " · " + $(f.valor) : "")} id="pp-v"><input id="pp-v" type="number" step="1000" min="0" value=${f.valor} onInput=${up("valor")} /><//>
        <${L.Field} label="Pagado el" id="pp-f"><input id="pp-f" type="date" value=${f.fecha} onInput=${up("fecha")} /><//></div>
      <${L.Field} label="Notas" id="pp-n"><textarea id="pp-n" rows="2" value=${f.notas} onInput=${up("notas")} placeholder="Anticipo, acta de avance #2, transferencia…"></textarea><//>
      <label class="check"><input type="checkbox" checked=${!!f.adicional} onChange=${(e) => setF((o) => ({ ...o, adicional: e.target.checked }))} /><span><b>Es pago de un adicional</b></span></label>
      <${L.Field} label="Factura o comprobante" id="pp-fa"><input id="pp-fa" value=${f.factura} onInput=${up("factura")} placeholder="Opcional" /><//>
      ${err && html`<p class="err">${err}</p>`}
    <//>`;
  }

  // Administración y Gestión no pueden seguir trabajando hasta poner el salario (valor por hora) de todo el equipo.
  // Solo aparece si falta alguno.
  function faltanSalarios() {
    const s = L.state;
    if (s.mode !== "live" || !s.me || s.me.role === "maestro" || s.me.role === "pantalla") return [];
    const mias = s.me.areas || [];
    if (!mias.includes("administracion") && !mias.includes("gestion")) return [];
    if (!s.users || !s.users.length) return [];
    return q().staff().filter((u) => u.role !== "invitado" && (!G().tarifa(u.id) || G().salarioVencido(u.id)));
  }
  function SalariosPendientes() {
    L.useStore();
    const faltan = faltanSalarios();
    return html`<div class="salarios-bloqueo glass">
      ${(() => { const nuevos = faltan.filter((u) => G().salarioVencido(u.id)).length; const anio = new Date().getFullYear(); return nuevos === faltan.length
        ? html`<h2>Salarios de ${anio}</h2><p>Empezó ${anio}: faltan los salarios nuevos de <b>${L.plural(faltan.length, "persona", "personas")}</b>. Por favor ponlos para tener todo en regla. Las horas de ${anio - 1} se siguen costeando con los salarios de ${anio - 1}.</p>`
        : html`<h2>Faltan los valores por hora del equipo</h2><p>Faltan los salarios de <b>${L.plural(faltan.length, "persona", "personas")}</b>. Por favor ponlos para tener todo en regla: con ellos se calcula el valor por hora de cada uno, las horas de cada proyecto y la rentabilidad.</p>`; })()}
      <p class="muted">Cuando estén todos, el Cerebro se habilita de nuevo.</p>
      <div class="rows">${faltan.map((u) => html`<div class="row" key=${u.id}><${L.Avatar} id=${u.id} /><span class="row-body"><b>${u.name}</b><span class="row-meta"><span>${u.cargo || (u.areas || []).map((a) => L.AREA[a] && L.AREA[a].label).filter(Boolean).join(", ")}</span></span></span>
        <button type="button" class="btn sm primary" onClick=${() => L.openSheet("g-nomina", u.id)}>${G().salarioVencido(u.id) ? "Poner salario de " + new Date().getFullYear() : "Poner salario"}</button></div>`)}</div>
    </div>`;
  }
  SalariosPendientes.bloquea = () => faltanSalarios().length > 0;
  L.SalariosPendientes = SalariosPendientes;

  L.EXTRA_SHEETS = { ...(L.EXTRA_SHEETS || {}), "g-form": GForm, "g-import": ImportSheet, "g-nomina": NominaSheet, "g-contrato": ContratoSheet, "g-contrato-prov": ContratoProvSheet, "g-pago-prov": PagoProvSheet };
  Object.assign(L, { Gestion, FinanzasProyecto, Semaforo, Luz, gParseNum: parseNum, gParseDate: parseDate });
})();
