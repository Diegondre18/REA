// Agentes del estudio: muñequitos que revisan los datos con reglas fijas, sin inteligencia artificial
// ni servicios externos. Todo corre en este PC con lo que ya está sincronizado; no consumen nada.
(() => {
  "use strict";
  const L = LAP;
  const { html, hooks, q, Panel, Empty, Seg, Avatar, Icon } = L;
  const { useState } = hooks;

  const AGENTS = [
    { id: "vigia", name: "Vigía", job: "Fechas de entrega y tareas bloqueadas", color: "#0057ff", prop: "clock",
      intro: "Reviso que nada se pase de fecha y aviso cuando una tarea espera por otra." },
    { id: "agenda", name: "Agenda", job: "Reuniones, actas y avances de comité", color: "#e08a00", prop: "calendar",
      intro: "Miro las reuniones que vienen y lo que falta para llegar listos." },
    { id: "plan", name: "Plan", job: "Planes de entregables y vistos buenos", color: "#7c4dff", prop: "plan",
      intro: "Sigo los planes: quién debe dar visto bueno, qué falta aprobar y qué proyecto no tiene plan." },
    { id: "equipo", name: "Equipo", job: "Carga de trabajo y ausencias", color: "#16a34a", prop: "users",
      intro: "Cuido que nadie esté sobrecargado y que no haya entregas para quien no está." },
    { id: "tramites", name: "Trámites", job: "Licencias, planos y revisiones de imagen", color: "#0e9aa7", prop: "flag",
      intro: "Vigilo plazos de curaduría, vigencias, planos en revisión y comentarios sin resolver." },
    { id: "cuentas", name: "Cuentas", job: "Cobros vencidos y por facturar", color: "#3d3d3d", prop: "grid", fin: true,
      intro: "Llevo los cobros vencidos y lo que toca facturar pronto." },
    { id: "gestion", name: "Gestión", job: "Presupuesto, costos, horas, proveedores y caja", color: "#b0601e", prop: "coin", fin: true,
      intro: "Comparo lo presupuestado con lo gastado, cuento las horas (y las extra) de cada proyecto, reviso lo que se debe a proveedores y aviso si la caja se pone en rojo." },
    { id: "cliente", name: "Cliente", job: "Relación con cada cliente", color: "#d6336c", prop: "chat",
      intro: "Cuido que ningún cliente se quede sin noticias: reuniones, compromisos que le hicimos, envíos sin respuesta y sus datos en el directorio." },
    { id: "obra", name: "Obra", job: "Visitas, fotos, actas y avance de obra", color: "#c2410c", prop: "helmet",
      intro: "Sigo las obras: que alguien vaya, que haya fotos de la semana, que los compromisos del acta se cumplan y que el avance vaya con el tiempo." },
    { id: "ritmo", name: "Ritmo", job: "Bienestar y desgaste del equipo", color: "#5c7cfa", prop: "heart", dir: true,
      intro: "Solo para Dirección: aviso si alguien acumula horas extra, recibe muchas entregas exprés, no toma pausas o lleva mucho sin vacaciones." },
    { id: "archivo", name: "Archivo", job: "Carpetas, rutas y contratos en orden", color: "#6b7280", prop: "folder",
      intro: "Reviso que cada proyecto tenga su carpeta, que lo entregado tenga ruta y que los contratos estén en la calculadora." },
    { id: "calendario", name: "Calendario", job: "Puentes, festivos y vacaciones", color: "#74b816", prop: "sun",
      intro: "Miro el calendario que viene: entregas justo después de un puente, vacaciones que se cruzan en la misma área y entregas de quien sale antes." },
    { id: "cierre", name: "Cierre", job: "Lista de cierre de cada proyecto", color: "#364fc7", prop: "check",
      intro: "Cuando un proyecto se cierra o pasa su entrega final, reviso que no quede nada suelto: cobros, tareas, rutas, licencias, documentos del cliente y fotos finales." },
  ];
  const AGENT = Object.fromEntries(AGENTS.map((a) => [a.id, a]));
  const LEVELS = { alta: 0, media: 1, info: 2 };

  const days = (a, b) => L.diff(L.parse(a), L.parse(b));
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const leaderOf = (pid) => { const p = q.project(pid); return p ? p.leader : ""; };
  const pname = (pid) => { const p = q.project(pid); return p ? (p.code ? p.code + " · " : "") + p.name : ""; };
  const minutes = (hhmm) => { const [h, m] = String(hhmm || "").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

  // Reglas: cada una devuelve hallazgos { key, agent, level, title, detail, who, project, go }.
  function run() {
    const s = L.state;
    if (!s.me) return [];
    const t = L.todayIso();
    const plus = (n) => L.iso(L.addDays(L.today(), n));
    const out = [];
    const add = (agent, level, key, title, detail, who, project, go) => out.push({ agent, level, key: agent + ":" + key, title, detail, who: uniq(who || []), project: project || "", go: go || "" });
    const open = s.tareas.filter((x) => x.status !== "terminado");

    /* Vigía: atrasos, entregas de hoy sin empezar y dependencias */
    for (const x of open) {
      const go = "#tarea/" + x.id;
      if (x.due && x.due < t) {
        const n = days(x.due, t);
        add("vigia", n > 3 ? "alta" : "media", "late" + x.id, `«${x.title}» va ${L.plural(n, "día", "días")} atrasada`, [pname(x.project), "Era para el " + L.fmtShort(x.due)].filter(Boolean).join(" · "), [...(x.assignees || []), leaderOf(x.project)], x.project, go);
      } else if (x.due && x.due <= plus(1) && x.status === "pendiente") {
        add("vigia", "media", "start" + x.id, `«${x.title}» se entrega ${x.due === t ? "hoy" : "mañana"} y no ha empezado`, pname(x.project), x.assignees, x.project, go);
      }
      for (const d of x.dependsOn || []) {
        const dep = q.task(d);
        if (!dep || dep.status === "terminado") continue;
        if (dep.due && x.due && dep.due > x.due) add("vigia", "alta", "dep" + x.id + d, `«${x.title}» depende de algo que se entrega después`, `«${dep.title}» es para el ${L.fmtShort(dep.due)} y esta para el ${L.fmtShort(x.due)}.`, [...(x.assignees || []), ...(dep.assignees || []), leaderOf(x.project)], x.project, go);
        else if (x.start && x.start <= t) add("vigia", "media", "blk" + x.id + d, `«${x.title}» está esperando a «${dep.title}»`, `Debía arrancar el ${L.fmtShort(x.start)}. ${dep.assignees && dep.assignees.length ? "La tiene " + dep.assignees.map((a) => q.first(a)).join(", ") + "." : ""}`, [...(x.assignees || []), ...(dep.assignees || [])], x.project, "#tarea/" + dep.id);
      }
    }

    /* Agenda: reuniones con cliente sin contenido listo, actas pendientes y avances de comité */
    for (const ev of s.eventos) {
      const go = "#evento/" + ev.id;
      const lead = leaderOf(ev.project);
      if (ev.kind === "cliente" && ev.date >= t && ev.date <= plus(7)) {
        const content = s.tareas.filter((x) => x.meeting === ev.id);
        const missing = content.filter((x) => x.status !== "terminado");
        const n = days(t, ev.date);
        if (missing.length && n <= 3) add("agenda", n <= 1 ? "alta" : "media", "cont" + ev.id, `${L.cap(L.relDay(ev.date))}: «${ev.title}» con ${L.plural(missing.length, "contenido pendiente", "contenidos pendientes")}`, missing.slice(0, 3).map((x) => x.title).join(", ") + (missing.length > 3 ? "…" : ""), [lead, ...missing.flatMap((x) => x.assignees || [])], ev.project, go);
        else if (!content.length) add("agenda", "info", "empty" + ev.id, `«${ev.title}» no tiene contenido asignado`, `${L.cap(L.relDay(ev.date))}. Liga las tareas que se van a mostrar para saber si llegan listas.`, [lead], ev.project, go);
      }
      if (ev.date < t && ev.date >= plus(-10) && !String(ev.acta || "").trim()) add("agenda", "info", "acta" + ev.id, `«${ev.title}» no tiene acta`, `Fue el ${L.fmtShort(ev.date)}. Anotar decisiones y compromisos evita que se pierdan.`, [lead, ev.createdBy], ev.project, go);
      if (ev.kind === "comite" && ev.date >= t && ev.date <= plus(3)) {
        const faltan = (ev.attendees || []).filter((a) => !s.reportes.some((r) => r.event === ev.id && r.user === a));
        for (const a of faltan) add("agenda", ev.date === t ? "alta" : "media", "rep" + ev.id + a, `${q.first(a) === "Tú" ? "Te falta" : q.first(a) + " no ha escrito"} el avance para «${ev.title}»`, L.cap(L.relDay(ev.date)) + (ev.time ? " · " + ev.time : ""), [a], ev.project, go);
      }
    }

    /* Plan: vistos buenos, aprobaciones y proyectos sin plan */
    for (const p of s.proyectos.filter((x) => x.status === "activo")) {
      const go = "#proyecto/" + p.id + "/plan";
      const openPlan = q.openPlan(p.id);
      // A cargo: el Director creativo siempre está; además debe haber otra persona que dirija el proyecto.
      const lead = q.user(p.leader);
      if (!lead || lead.role === "director") add("plan", "media", "cargo" + p.id, `${pname(p.id)} necesita quién lo dirija`, "El Director creativo ya está a cargo de todos; elige a la directora o director del proyecto (y un apoyo si hace falta).", (s.users.filter((u) => u.role === "director" || u.role === "maestro")).map((u) => u.id), p.id, "#proyecto/" + p.id);
      if (!openPlan && !q.approvedPlan(p.id)) add("plan", "info", "none" + p.id, `${pname(p.id)} no tiene plan de entregables`, "Sin plan aprobado, nadie tiene sus entregas en el cronograma.", [p.leader], p.id, go);
      if (openPlan && openPlan.status === "en_aprobacion") {
        const vistos = q.planVistos(openPlan.id);
        const rev = q.reviewers(p, openPlan.id);
        const faltan = rev.filter((m) => !vistos.some((v) => v.user === m));
        const cambios = vistos.filter((v) => v.verdict === "cambios");
        for (const m of faltan) add("plan", "media", "visto" + openPlan.id + m, `${q.first(m) === "Tú" ? "Falta tu" : "Falta el de " + q.first(m) + ","} visto bueno al plan de ${p.name}`, "El plan no pasa a los cronogramas hasta que todos lo revisen.", [m], p.id, go);
        if (cambios.length) add("plan", "media", "cambios" + openPlan.id, `Piden cambios al plan de ${p.name}`, cambios.map((v) => q.first(v.user) + (v.comment ? ": " + v.comment : "")).join(" · "), [p.leader], p.id, go);
        if (!faltan.length && !cambios.length) add("plan", "alta", "aprobar" + openPlan.id, `El plan de ${p.name} ya tiene todos los vistos buenos`, "Solo falta aprobarlo para que pase al cronograma de cada responsable.", [p.leader], p.id, go);
      }
      if (openPlan && openPlan.status === "borrador") {
        const sin = q.planItems(openPlan.id).filter((i) => !(i.assignees || []).length).length;
        if (sin) add("plan", "info", "sinresp" + openPlan.id, `El borrador del plan de ${p.name} tiene ${L.plural(sin, "entregable", "entregables")} sin responsable`, "Asigna quién está al mando de cada uno antes de enviarlo.", [p.leader], p.id, go);
      }
    }

    /* Equipo: premio del ranking sin definir (lo ponen Administración y Dirección) */
    if (L.premioActual && !(L.premioActual() || {}).premio) {
      const resp = q.staff().filter((u) => u.role === "director" || (u.areas || []).includes("administracion")).map((u) => u.id);
      const cuando = L.premioModo && L.premioModo() === "mes" ? "este mes" : "esta semana";
      add("equipo", "alta", "premio", `Falta el premio del ranking de ${cuando}`, "Ponlo en Inicio o en el ranking: el equipo ve por qué compite.", resp, "", "#inicio");
    }

    /* Equipo: "ajustes rápidos" que no lo eran y entregas para el mismo día (este mes) */
    {
      const mes = L.todayIso().slice(0, 7);
      const dirs = q.staff().filter((u) => u.role === "director").map((u) => u.id);
      const delMes = s.tareas.filter((t) => String(t.updated || t.created || "").slice(0, 7) === mes || String(t.created || "").slice(0, 7) === mes);
      const porProy = {};
      for (const t of delMes.filter((x) => x.reclasificada || x.confirmacion === "rechazada")) (porProy[t.project || ""] = porProy[t.project || ""] || []).push(t);
      for (const [pid, l] of Object.entries(porProy)) {
        if (l.length < 2) continue;
        const p = q.project(pid);
        add("equipo", "media", "ajustes" + pid + mes, `${L.plural(l.length, "«ajuste rápido» no lo era", "«ajustes rápidos» no lo eran")}${p ? " en " + p.name : ""} este mes`,
          "Se marcaron como ajuste pero tardaron más de un día o quien los hacía dijo que eran más grandes: " + l.slice(0, 3).map((t) => "«" + t.title + "»").join(", ") + ".", [...dirs, p && p.leader].filter(Boolean), pid, p ? "#proyecto/" + pid : "#equipo");
      }
      const expres = s.tareas.filter((t) => String(t.created || "").slice(0, 7) === mes && t.urgencia && t.due === String(t.created || "").slice(0, 10));
      const porQuien = {};
      for (const t of expres) if (t.asignadaPor) (porQuien[t.asignadaPor] = porQuien[t.asignadaPor] || []).push(t);
      for (const [uid, l] of Object.entries(porQuien)) {
        if (l.length < 3) continue;
        add("equipo", "media", "expres" + uid + mes, `${q.name(uid)} ha pedido ${l.length} entregas para el mismo día este mes`, "Motivos: " + l.slice(0, 3).map((t) => "«" + t.urgencia + "»").join(" · "), dirs, "", "#gestion/resumen");
      }
    }

    /* Equipo: sobrecarga y entregas para quien está ausente */
    const weekEnd = L.iso(L.addDays(L.monday(L.today()), 6));
    for (const u of q.staff()) {
      const mine = open.filter((x) => (x.assignees || []).includes(u.id));
      const week = mine.filter((x) => x.due && x.due <= weekEnd);
      if (week.length >= 7) add("equipo", "media", "load" + u.id, `${q.first(u.id) === "Tú" ? "Tienes" : q.first(u.id) + " tiene"} ${week.length} entregas esta semana`, "Puede ser buen momento para repartir algunas.", [u.id], "", "#equipo");
      for (const a of s.ausencias.filter((x) => x.user === u.id && x.hasta >= t)) {
        const clash = mine.filter((x) => x.due && x.due >= a.desde && x.due <= a.hasta);
        if (clash.length) add("equipo", "alta", "aus" + a.id, `${q.first(u.id) === "Tú" ? "Tienes" : q.first(u.id) + " tiene"} ${L.plural(clash.length, "entrega", "entregas")} mientras está ${L.labelOf(L.AUSENCIA_TIPOS, a.tipo).toLowerCase() === "vacaciones" ? "de vacaciones" : "ausente"}`, clash.slice(0, 3).map((x) => x.title + " (" + L.fmtShort(x.due) + ")").join(", "), [u.id, ...clash.map((x) => leaderOf(x.project))], clash[0].project, "#tarea/" + clash[0].id);
      }
    }

    /* Trámites: curaduría, vigencias, planos y revisiones de imagen */
    for (const tr of s.tramites) {
      const go = "#proyecto/" + tr.project + "/licencias";
      if (tr.estado === "observaciones" && tr.fechaLimite && tr.fechaLimite <= plus(5)) {
        const n = days(t, tr.fechaLimite);
        add("tramites", n <= 2 ? "alta" : "media", "obs" + tr.id, n < 0 ? `Se venció el plazo para responder observaciones de ${pname(tr.project)}` : `Quedan ${L.plural(n, "día", "días")} para responder observaciones de ${pname(tr.project)}`, (tr.entidad || "Curaduría") + (tr.radicado ? " · radicado " + tr.radicado : ""), [tr.responsable, leaderOf(tr.project)], tr.project, go);
      }
      if (tr.estado === "aprobado" && tr.vigenciaHasta && tr.vigenciaHasta >= t && tr.vigenciaHasta <= plus(60)) add("tramites", "info", "vig" + tr.id, `La licencia de ${pname(tr.project)} vence el ${L.fmtShort(tr.vigenciaHasta)}`, "Si la obra no termina antes, toca pedir prórroga a tiempo.", [tr.responsable, leaderOf(tr.project)], tr.project, go);
    }
    for (const pl of s.planos.filter((x) => x.estado === "para_revision" && x.updated && days(x.updated.slice(0, 10), t) >= 5)) add("tramites", "info", "plano" + pl.id, `${pl.codigo} lleva ${days(pl.updated.slice(0, 10), t)} días esperando revisión`, pname(pl.project), [leaderOf(pl.project)], pl.project, "#proyecto/" + pl.project + "/planos");
    for (const r of s.revisiones.filter((x) => x.estado === "abierta")) {
      const pending = (r.pins || []).filter((p) => !p.resolved && p.at && days(p.at.slice(0, 10), t) >= 3);
      if (pending.length) { const task = q.task(r.task); add("tramites", "media", "rev" + r.id, `${L.plural(pending.length, "comentario", "comentarios")} sin resolver en «${r.titulo}»`, "Llevan más de 3 días en la revisión de imagen.", task ? task.assignees : [r.by], r.project, "#revision/" + r.id); }
    }

    /* Cuentas: solo Dirección y Administración */
    if (q.isFin()) {
      const fin = q.staff().filter((u) => u.role === "director" || (u.areas || []).some((a) => a === "administracion" || a === "gestion")).map((u) => u.id);
      for (const c of s.cobros.filter((x) => x.estado !== "pagado" && x.fechaEsperada)) {
        const go = "#proyecto/" + c.project + "/finanzas";
        if (c.fechaEsperada < t) add("cuentas", days(c.fechaEsperada, t) > 15 ? "alta" : "media", "venc" + c.id, `Cobro vencido: ${c.concepto} · ${L.money(c.valor)}`, `${pname(c.project)} · esperado el ${L.fmtShort(c.fechaEsperada)}${c.estado === "facturado" ? " · ya facturado" : " · sin facturar"}`, fin, c.project, go);
        else if (c.fechaEsperada <= plus(7) && c.estado === "pendiente") add("cuentas", "info", "prox" + c.id, `Toca facturar ${c.concepto} · ${L.money(c.valor)}`, `${pname(c.project)} · ${L.relDay(c.fechaEsperada)}`, fin, c.project, go);
      }
    }
    /* Gestión: reglas en gestion.js (presupuesto, costos, horas, proveedores, caja) */
    if (q.isFin() && L.gestionFindings) {
      const finIds = q.staff().filter((u) => u.role === "director" || (u.areas || []).some((a) => a === "administracion" || a === "gestion")).map((u) => u.id);
      for (const f of L.gestionFindings()) add("gestion", f.level, f.key, f.title, f.detail, [...finIds, ...(f.who || [])], f.project, f.go);
    }
    /* ---------- agentes nuevos (2.40) ---------- */
    const activos = s.proyectos.filter((p) => p.status === "activo" && !p.sample);
    const dirIds = q.staff().filter((u) => u.role === "director").map((u) => u.id);
    const finIds = q.staff().filter((u) => u.role === "director" || (u.areas || []).some((a) => a === "administracion" || a === "gestion")).map((u) => u.id);
    const cargo = (p) => [p.leader, ...q.apoyosDe(p)];
    const ENTREGABLE = (x) => !!x.plan || ["render", "modelado", "planos"].includes(x.kind);
    const maxIso = (arr) => arr.filter(Boolean).sort().pop() || "";

    /* Cliente: reuniones, compromisos con el cliente, envíos sin respuesta y datos del directorio */
    for (const p of activos.filter((x) => x.phase !== "cerrado")) {
      const go = "#proyecto/" + p.id;
      const evs = s.eventos.filter((e) => e.project === p.id && e.kind === "cliente");
      const ultima = maxIso(evs.filter((e) => e.date <= t).map((e) => e.date));
      const proxima = evs.some((e) => e.date > t);
      const desde = ultima || String(p.start || p.created || "").slice(0, 10);
      if (!proxima && desde && days(desde, t) > 21) {
        const sem = Math.floor(days(desde, t) / 7);
        add("cliente", sem >= 5 ? "media" : "info", "reu" + p.id, ultima ? `Hace ${sem} semanas no hay reunión con el cliente de ${pname(p.id)}` : `${pname(p.id)} no tiene reuniones con el cliente`,
          (p.client ? p.client + " · " : "") + "Agenda una revisión o una llamada corta para mostrar el avance.", cargo(p), p.id, go);
      }
      const comp = evs.flatMap((e) => q.fromOrigin("evento:" + e.id)).filter((x) => x.status !== "terminado" && x.due && x.due < t);
      if (comp.length) add("cliente", "media", "comp" + p.id, `${L.plural(comp.length, "compromiso con el cliente atrasado", "compromisos con el cliente atrasados")} en ${pname(p.id)}`,
        comp.slice(0, 3).map((x) => "«" + x.title + "»").join(", ") + ". Salieron de reuniones con el cliente.", [...cargo(p), ...comp.flatMap((x) => x.assignees || [])], p.id, go);
      const env = s.envios.filter((e) => e.project === p.id && e.proposito === "aprobacion" && e.fecha && days(e.fecha, t) >= 10 && days(e.fecha, t) <= 60);
      for (const e of env) {
        const despues = evs.some((ev) => ev.date >= e.fecha && ev.date <= t) || s.envios.some((o) => o.project === p.id && o.id !== e.id && o.fecha > e.fecha);
        if (!despues) add("cliente", "info", "env" + e.id, `¿${e.destinatario || "El cliente"} ya aprobó lo enviado el ${L.fmtShort(e.fecha)}?`, `${pname(p.id)} · ${(e.items || []).length ? L.plural((e.items || []).length, "plano", "planos") + " para aprobación" : "Envío para aprobación"}, sin reunión ni envío después.`, [...cargo(p), e.by], p.id, "#proyecto/" + p.id + "/planos");
      }
      const cli = p.cliente && s.contactos.find((c) => c.id === p.cliente);
      if (!cli) add("cliente", "info", "sincli" + p.id, `${pname(p.id)} no tiene el cliente del directorio`, p.client ? "Dice «" + p.client + "»: elígelo o créalo en el directorio." : "Elígelo en los datos del proyecto.", cargo(p), p.id, go);
      else {
        const falta = [!cli.identificacion && "CC o NIT", !cli.carpeta && "carpeta de documentos (RUT)"].filter(Boolean);
        if (falta.length) add("cliente", "info", "datos" + cli.id, `A ${L.nombreCliente(cli)} le falta ${falta.join(" y ")}`, "Se necesita para facturar y para el contrato. Complétalo en el directorio.", [...cargo(p), ...finIds], p.id, "#directorio");
      }
    }

    /* Obra: visitas, fotos de la semana, actas, adicionales del proveedor y avance contra el tiempo */
    for (const p of activos.filter((x) => x.phase === "obra")) {
      const go = "#proyecto/" + p.id + "/obra";
      const actas = s.actas.filter((a) => a.proyecto === p.id);
      const vis = s.visitas.filter((v) => v.project === p.id);
      const ultVisita = maxIso([...vis.map((v) => v.fecha), ...actas.map((a) => a.fecha)].filter((f) => f <= t));
      const inicio = String(p.start || p.created || "").slice(0, 10);
      if ((ultVisita && days(ultVisita, t) > 14) || (!ultVisita && inicio && days(inicio, t) > 14))
        add("obra", "media", "vis" + p.id, ultVisita ? `Hace ${days(ultVisita, t)} días nadie visita la obra de ${pname(p.id)}` : `La obra de ${pname(p.id)} no tiene visitas registradas`, "Programa una visita y deja el acta con las fotos.", cargo(p), p.id, go);
      const fotos = [...s.fotosObra.filter((f) => f.proyecto === p.id).map((f) => f.fecha || String(f.created || "").slice(0, 10)), ...actas.filter((a) => (a.fotos || []).length).map((a) => a.fecha)];
      const ultFoto = maxIso(fotos);
      if (!ultFoto || days(ultFoto, t) > 7) add("obra", "info", "fotos" + p.id, `No hay fotos de esta semana de la obra de ${pname(p.id)}`, ultFoto ? "Las últimas son del " + L.fmtShort(ultFoto) + "." : "Súbelas desde la app o por Telegram.", cargo(p), p.id, go);
      for (const a of actas) {
        if (a.estado === "borrador" && a.fecha && days(a.fecha, t) > 3) add("obra", "info", "borr" + a.id, `El acta ${a.numero || ""} de ${pname(p.id)} sigue en borrador`, "Es del " + L.fmtShort(a.fecha) + ". Ciérrala para que los compromisos queden firmes.", [a.by, ...cargo(p)], p.id, go);
        for (const c of a.compromisos || []) {
          if (c.hecho || c.tarea || !c.fecha || c.fecha >= t) continue;
          const n = days(c.fecha, t);
          add("obra", n > 7 ? "alta" : "media", "comp" + a.id + c.id, `Compromiso de obra vencido: «${c.texto}»`, `${pname(p.id)} · acta ${a.numero || ""} · ${c.respNombre || (c.resp ? q.name(c.resp) : "sin responsable")} · era para el ${L.fmtShort(c.fecha)}`, [c.resp, ...cargo(p)], p.id, go);
        }
      }
      for (const c of s.contratos.filter((x) => x.proyecto === p.id)) {
        for (const ad of s.adicionales.filter((x) => x.contrato === c.id && !x.aprobado && x.fecha && days(x.fecha, t) > 7))
          add("obra", "media", "adic" + ad.id, `Adicional de ${c.proveedorNombre} lleva ${days(ad.fecha, t)} días sin respuesta`, `${pname(p.id)} · ${ad.descripcion}${q.canSeeMoney(p) ? " · " + L.money(ad.valor) : ""}. Apruébalo o recházalo para no frenar la obra.`, cargo(p), p.id, "#proyecto/" + p.id + "/finanzas");
      }
      // Avance de la última acta o visita contra el tiempo transcurrido de la obra.
      const conAvance = [...actas.filter((a) => a.avance != null && a.avance !== 0).map((a) => ({ f: a.fecha, v: a.avance })), ...vis.filter((v) => v.avance).map((v) => ({ f: v.fecha, v: v.avance }))].sort((a, b) => (a.f < b.f ? -1 : 1));
      if (conAvance.length && p.start && p.end && p.end > p.start) {
        const av = conAvance[conAvance.length - 1].v;
        const tiempo = Math.min(100, Math.max(0, (days(p.start, t) / days(p.start, p.end)) * 100));
        if (tiempo - av >= 15) add("obra", tiempo - av >= 30 ? "alta" : "media", "avance" + p.id, `La obra de ${pname(p.id)} va ${Math.round(av)}% y el tiempo ${Math.round(tiempo)}%`, "Revisa el cronograma con el contratista; la entrega es el " + L.fmtShort(p.end) + ".", cargo(p), p.id, go);
      }
      if (q.canSeeMoney(p) && L.G) for (const c of L.G.presupuestoDe(p.id).capitulos) {
        if (c.presupuesto && c.real >= c.presupuesto * 0.9 && c.real <= c.presupuesto * 1.05) add("obra", "info", "cap" + p.id + c.capitulo, `El capítulo «${c.capitulo}» ya va en ${Math.round((c.real / c.presupuesto) * 100)}%`, `${pname(p.id)} · ${L.money(c.real)} de ${L.money(c.presupuesto)}. Ojo con lo que falta de ese capítulo.`, cargo(p), p.id, "#proyecto/" + p.id + "/finanzas");
      }
    }

    /* Ritmo: solo Dirección (horas extra seguidas, exprés recibidas, pausas, vacaciones) */
    if (q.isDirector()) {
      const lunes = L.monday(L.today());
      const semanas = [1, 2, 3, 4].map((k) => { const a = L.addDays(lunes, -7 * k); return [L.iso(a), L.iso(L.addDays(a, 6))]; });
      const hace = (n) => L.iso(L.addDays(L.today(), -n));
      for (const u of q.staff().filter((x) => x.role !== "pantalla" && x.role !== "maestro")) {
        const go = "#equipo";
        const mis = s.tiempos.filter((x) => x.user === u.id);
        const extraSem = semanas.map(([a, b]) => mis.filter((x) => x.fecha >= a && x.fecha <= b).reduce((m, x) => m + (Number(x.extra) || 0), 0));
        const conExtra = extraSem.filter((m) => m >= 180).length;
        if (conExtra >= 3) add("ritmo", conExtra === 4 ? "alta" : "media", "extra" + u.id + L.iso(lunes), `${q.name(u.id)} lleva ${conExtra} de las últimas 4 semanas con horas extra`, `${Math.round(extraSem.reduce((a, b) => a + b, 0) / 60)} h extra en el mes. Habla con la persona y revisa su carga.`, dirIds, "", go);
        const exp = s.tareas.filter((x) => x.urgencia && (x.assignees || []).includes(u.id) && String(x.created || "").slice(0, 10) >= hace(30));
        if (exp.length >= 4) add("ritmo", "media", "expr" + u.id + L.iso(lunes), `${q.name(u.id)} recibió ${exp.length} entregas exprés en 30 días`, "Pidieron: " + uniq(exp.map((x) => x.asignadaPor)).map((x) => q.first(x)).join(", ") + ". Puede estar apagando incendios todo el tiempo.", dirIds, "", go);
        const activo = mis.some((x) => x.fecha >= hace(14));
        const pausas = s.bienestar.filter((b) => b.user === u.id && b.fecha >= hace(14)).reduce((m, b) => m + (Number(b.pausas) || 0), 0);
        if (activo && !pausas) add("ritmo", "info", "pausas" + u.id + L.iso(lunes), `${q.name(u.id)} no ha hecho pausas activas en dos semanas`, "Una invitación directa suele funcionar mejor que el aviso.", dirIds, "", go);
        const alta = String(u.created || "").slice(0, 10);
        if (alta && days(alta, t) > 182) {
          const vac = s.ausencias.filter((a) => a.user === u.id && a.tipo === "vacaciones");
          const futura = vac.some((a) => a.desde >= t);
          const ultima = maxIso(vac.filter((a) => a.hasta < t).map((a) => a.hasta));
          const meses = Math.floor(days(ultima || alta, t) / 30.4);
          if (!futura && (ultima ? meses >= 12 : true)) add("ritmo", meses >= 12 ? "media" : "info", "vac" + u.id, ultima ? `${q.name(u.id)} lleva ${meses} meses sin vacaciones` : `${q.name(u.id)} no tiene vacaciones registradas (está en Cerebro hace ${meses} meses)`, "Conviene planearlas con tiempo para repartir sus entregas.", dirIds, "", go);
        }
      }
    }

    /* Archivo: carpetas, rutas de lo entregado y contratos en la calculadora */
    for (const p of activos) {
      const go = "#proyecto/" + p.id;
      if (!String(p.folder || "").trim()) add("archivo", "media", "folder" + p.id, `${pname(p.id)} no tiene carpeta`, "Ponla en los datos del proyecto para que todos abran los archivos desde la app.", cargo(p), p.id, go);
      const sinRuta = s.tareas.filter((x) => x.project === p.id && x.status === "terminado" && ENTREGABLE(x) && !String(x.path || "").trim() && (x.doneAt || x.updated || "").slice(0, 10) >= plus(-45));
      if (sinRuta.length) add("archivo", "info", "ruta" + p.id, `${L.plural(sinRuta.length, "entregable terminado", "entregables terminados")} sin ruta en ${pname(p.id)}`, sinRuta.slice(0, 3).map((x) => "«" + x.title + "»").join(", ") + ". Sin ruta nadie encuentra la versión final.", [...cargo(p), ...sinRuta.flatMap((x) => x.assignees || [])], p.id, go);
      if (q.isFin() && L.G) {
        const f = s.pfin.find((x) => x.proyecto === p.id);
        const pt = L.G.partesDe(f);
        const conValor = (pt.diseno && Number(pt.diseno.valor)) || (pt.obra && Number(pt.obra.costoDirecto));
        if (!conValor) add("archivo", "info", "contrato" + p.id, `${pname(p.id)} no tiene el contrato en la calculadora`, "Sin el valor de diseño u obra no hay rentabilidad, cobros ni retenciones.", finIds, p.id, "#proyecto/" + p.id + "/finanzas");
      }
    }

    /* Calendario: entregas después de un puente, vacaciones cruzadas en la misma área y entregas de quien sale */
    {
      const lim = plus(21);
      const trasPuente = (d) => { let k = L.addDays(L.parse(d), -1), fest = ""; for (let i = 0; i < 4 && !L.esHabil(L.iso(k)); i++) { fest = fest || L.festivo(L.iso(k)); k = L.addDays(k, -1); } return fest; };
      for (const x of open.filter((y) => y.due && y.due > t && y.due <= lim && (y.assignees || []).length && L.esHabil(y.due))) {
        const fest = trasPuente(x.due);
        if (fest) add("calendario", "info", "puente" + x.id, `«${x.title}» se entrega justo después del puente (${fest})`, `${pname(x.project) ? pname(x.project) + " · " : ""}${L.cap(L.relDay(x.due))}. Déjala lista antes del festivo: el puente se come los días.`, [...(x.assignees || []), leaderOf(x.project)], x.project, "#tarea/" + x.id);
      }
      for (const ev of s.eventos.filter((e) => (e.kind === "entrega" || e.kind === "cliente") && e.date > t && e.date <= lim && L.esHabil(e.date))) {
        const fest = trasPuente(ev.date);
        if (fest) add("calendario", "info", "puenteev" + ev.id, `«${ev.title}» cae justo después del puente (${fest})`, L.cap(L.relDay(ev.date)) + ". Todo lo que se muestra debe estar listo antes del festivo.", [leaderOf(ev.project), ev.createdBy], ev.project, "#evento/" + ev.id);
      }
      const vac = s.ausencias.filter((a) => a.tipo === "vacaciones" && a.hasta >= t && a.desde <= plus(90));
      for (let i = 0; i < vac.length; i++) for (let j = i + 1; j < vac.length; j++) {
        const a = vac[i], b = vac[j];
        if (a.user === b.user || a.desde > b.hasta || b.desde > a.hasta) continue;
        const ua = q.user(a.user), ub = q.user(b.user);
        const areas = ((ua && ua.areas) || []).filter((x) => ((ub && ub.areas) || []).includes(x));
        if (!areas.length) continue;
        const desde = a.desde > b.desde ? a.desde : b.desde, hasta = a.hasta < b.hasta ? a.hasta : b.hasta;
        add("calendario", "media", "cruce" + [a.id, b.id].sort().join(""), `${q.first(a.user)} y ${q.first(b.user)} (${L.labelOf(L.AREAS, areas[0])}) salen de vacaciones a la vez`, `Del ${L.fmtShort(desde)} al ${L.fmtShort(hasta)}. Revisa quién cubre el área.`, [...dirIds, a.user, b.user], "", "#equipo");
      }
      for (const a of vac.filter((x) => x.desde > t && x.desde <= lim)) {
        const vuelta = L.iso(L.addDays(L.parse(a.hasta), 7));
        const tras = open.filter((x) => (x.assignees || []).includes(a.user) && x.due && x.due > a.hasta && x.due <= vuelta);
        if (tras.length) add("calendario", "media", "sale" + a.id, `${q.first(a.user) === "Tú" ? "Sales" : q.first(a.user) + " sale"} de vacaciones el ${L.fmtShort(a.desde)} y ${q.first(a.user) === "Tú" ? "tienes" : "tiene"} ${L.plural(tras.length, "entrega", "entregas")} apenas regresa`, tras.slice(0, 3).map((x) => "«" + x.title + "» (" + L.fmtShort(x.due) + ")").join(", ") + `. Regresa el ${L.fmtShort(L.iso(L.addDays(L.parse(a.hasta), 1)))}: adelanta o reasigna antes de que salga.`, [a.user, ...dirIds, ...tras.map((x) => leaderOf(x.project))], "", "#equipo");
      }
    }

    /* Cierre: lista de cierre de proyectos cerrados o con la entrega final pasada, y su resumen */
    for (const p of s.proyectos.filter((x) => !x.sample && (x.status === "cerrado" || x.phase === "cerrado" || x.phase === "liquidacion" || (x.status === "activo" && x.end && x.end < t)))) {
      const cerrado = p.status === "cerrado" || p.phase === "cerrado";
      const cuando = cerrado ? String(p.updated || "").slice(0, 10) : p.end;
      if (cuando && days(cuando, t) > 180) continue;
      const go = "#proyecto/" + p.id;
      const falta = [];
      const abiertas = s.tareas.filter((x) => x.project === p.id && x.status !== "terminado").length;
      if (abiertas) falta.push(L.plural(abiertas, "tarea abierta", "tareas abiertas"));
      if (q.canSeeMoney(p)) { const c = s.cobros.filter((x) => x.project === p.id && x.estado !== "pagado"); if (c.length) falta.push(L.plural(c.length, "cobro sin pagar", "cobros sin pagar") + " (" + L.money(c.reduce((m, x) => m + (Number(x.valor) || 0), 0)) + ")"); }
      const sinRuta = s.tareas.filter((x) => x.project === p.id && x.status === "terminado" && ENTREGABLE(x) && !String(x.path || "").trim()).length;
      if (sinRuta) falta.push(L.plural(sinRuta, "entregable sin ruta", "entregables sin ruta"));
      const lic = s.tramites.filter((x) => x.project === p.id && x.estado === "aprobado" && !x.vigenciaHasta).length;
      if (lic) falta.push(L.plural(lic, "licencia sin vigencia", "licencias sin vigencia"));
      const cli = p.cliente && s.contactos.find((c) => c.id === p.cliente);
      if (!cli || !cli.carpeta) falta.push("documentos del cliente");
      if (!String(p.fotosFinales || "").trim()) falta.push("fotos finales");
      if (falta.length) add("cierre", cerrado ? "media" : "info", "lista" + p.id, cerrado ? `Cierre de ${pname(p.id)}: ${L.plural(falta.length, "cosa pendiente", "cosas pendientes")}` : `${pname(p.id)} pasó su entrega final (${L.fmtShort(p.end)})`,
        (cerrado ? "Falta: " : "Si ya terminó, ciérralo. Para cerrar falta: ") + falta.join(" · ") + ".", cargo(p), p.id, go);
      // Resumen para Dirección y Administración: duración, horas y margen.
      if (cerrado && q.isFin() && L.G && cuando && days(cuando, t) <= 60) {
        const r = L.G.semaforo(p.id).r || {};
        const real = p.start && cuando ? Math.round(days(p.start, cuando) / 7) : null;
        const plan = p.start && p.end ? Math.round(days(p.start, p.end) / 7) : null;
        const h = (r.hNormal || 0) + (r.hExtra || 0);
        const partes = [real !== null && `duró ${real} semanas${plan !== null ? " (planeadas " + plan + ")" : ""}`, h && `${Math.round(h)} h${r.horasPresupuesto ? " de " + Math.round(r.horasPresupuesto) + " presupuestadas" : ""}`, h > 0 && r.margen != null && `margen final ${Math.round(r.margen)}%`].filter(Boolean);
        if (partes.length) add("cierre", "info", "resumen" + p.id, `Resumen de cierre de ${pname(p.id)}`, L.cap(partes.join(" · ")) + ".", finIds, p.id, "#proyecto/" + p.id + "/finanzas");
      }
    }

    return out.sort((a, b) => LEVELS[a.level] - LEVELS[b.level]);
  }

  // Lo que le toca a la persona: lo suyo, y lo de los proyectos que lidera. Dirección ve todo con "Todo el estudio".
  const relevant = (f, me) => f.who.includes(me) || (f.project && (leaderOf(f.project) === me || q.apoyosDe(q.project(f.project)).includes(me)));
  function mine() { const me = L.state.me && L.state.me.id; return run().filter((f) => relevant(f, me)); }
  function counts(list) { const c = {}; for (const f of list) { c[f.agent] = c[f.agent] || { total: 0, alta: 0 }; c[f.agent].total++; if (f.level === "alta") c[f.agent].alta++; } return c; }
  const visibleAgents = () => AGENTS.filter((a) => (!a.fin || q.isFin()) && (!a.dir || q.isDirector()));

  /* ---------- muñequito: figura propia, hecha con formas simples ---------- */
  const PROP_PATHS = { coin: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM9.8 5.6C9.4 5.2 8.8 5 8 5c-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.9 0-1.6-.3-2-.8M8 4v1M8 11v1", clock: "M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM8 5v3l2 1.5", calendar: "M2.5 4h11v9.5h-11zM2.5 6.5h11M5.5 2.5v3M10.5 2.5v3", plan: "M3 3.5h10M3 8h10M3 12.5h6", users: "M5.5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM1.5 13c0-2.2 1.8-4 4-4s4 1.8 4 4M11 7a1.8 1.8 0 1 0 0-3.6M12 9c1.6.4 2.5 1.9 2.5 4", flag: "M3.5 14V2.5M3.5 3h8l-1.5 3 1.5 3h-8", grid: "M2.5 2.5h4.5v4.5h-4.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5h-4.5zM9 9h4.5v4.5H9z",
    chat: "M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z", helmet: "M2 12h12M3.5 12v-2a4.5 4.5 0 0 1 9 0v2M8 5.5v2.5",
    heart: "M8 13.5S2.5 10 2.5 6.3A2.8 2.8 0 0 1 8 5a2.8 2.8 0 0 1 5.5 1.3C13.5 10 8 13.5 8 13.5z", folder: "M2 4.5h4.5l1.5 1.5h6v7H2z",
    sun: "M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4",
    check: "M2.5 2.5h11v11h-11zM5 8l2 2 4-4" };
  // Dibujada con el origen en los pies; sirve en la página y dentro de la oficina isométrica.
  function AgentShape({ agent, mood = "ok", bob = true }) {
    const c = agent.color;
    return html`<g class=${L.cx("agent-shape", bob && "bob")}>
      <ellipse cx="0" cy="0" rx="13" ry="5" class="agent-shadow" />
      <rect x="-11" y="-30" width="22" height="26" rx="9" fill=${c} />
      <rect x="-7" y="-25" width="14" height="9" rx="4" class="agent-visor" />
      <circle cx="-3" cy="-20.5" r="1.6" class="agent-eye" /><circle cx="3" cy="-20.5" r="1.6" class="agent-eye" />
      ${mood === "alert" ? html`<path d="M-3 -12 h6" class="agent-mouth" />` : html`<path d="M-3 -13 q3 2.4 6 0" class="agent-mouth" />`}
      <line x1="0" y1="-30" x2="0" y2="-36" stroke=${c} stroke-width="1.6" />
      <g transform="translate(-7,-50) scale(0.875)"><rect x="0" y="0" width="16" height="16" rx="5" fill=${c} /><path d=${PROP_PATHS[agent.prop]} class="agent-prop" /></g>
    </g>`;
  }
  const AgentBadge = ({ agent, count, alta, size = 64 }) => html`<svg class="agent-svg" width=${size} height=${size * 1.05} viewBox="-26 -56 52 60" aria-hidden="true">
    <${AgentShape} agent=${agent} mood=${alta ? "alert" : "ok"} />
    ${count > 0 && html`<g transform="translate(14,-50)"><circle r="8" class=${alta ? "agent-count alta" : "agent-count"} /><text y="3.5" text-anchor="middle" class="agent-count-t">${count > 9 ? "9+" : count}</text></g>`}
  </svg>`;

  /* ---------- página de agentes ---------- */
  function Agentes({ id }) {
    const s = L.useStore();
    const me = s.me.id;
    const [scope, setScope] = useState("mio");
    const all = run();
    const list = scope === "todo" && (q.isDirector() || q.isFin()) ? all : all.filter((f) => relevant(f, me));
    const agents = visibleAgents();
    const sel = id && AGENT[id] ? id : "";
    const c = counts(list);
    const shown = sel ? list.filter((f) => f.agent === sel) : list;
    const open = (f) => { if (f.go.startsWith("#tarea/")) L.openTask(f.go.slice(7)); else L.go(f.go); };
    return html`
      <${L.PageHead} title="Agentes" sub="Muñequitos que revisan el estudio con reglas fijas. No usan inteligencia artificial ni internet: corren en este PC con los datos que ya tienes.">
        ${(q.isDirector() || q.isFin()) && html`<${Seg} label="Alcance" value=${scope} onChange=${setScope} options=${[{ id: "mio", label: "Lo mío" }, { id: "todo", label: "Todo el estudio" }]} />`}
      <//>
      <div class="agents-row">
        ${agents.map((a) => html`<a key=${a.id} class=${L.cx("glass agent-card", sel === a.id && "on")} href=${sel === a.id ? "#agentes" : "#agentes/" + a.id} aria-current=${sel === a.id ? "page" : null}>
          <${AgentBadge} agent=${a} count=${(c[a.id] || {}).total || 0} alta=${(c[a.id] || {}).alta || 0} />
          <b>${a.name}</b><small>${a.job}</small>
        </a>`)}
      </div>
      ${sel && html`<p class="agent-intro"><b>${AGENT[sel].name}:</b> ${AGENT[sel].intro}</p>`}
      ${shown.length ? html`<div class="glass panel"><div class="rows">${shown.map((f) => html`
        <div class="row finding" key=${f.key} tabindex="0" onClick=${() => open(f)} onKeyDown=${(e) => { if (e.key === "Enter") open(f); }}>
          <span class=${"lvl " + f.level} title=${f.level === "alta" ? "Urgente" : f.level === "media" ? "Importante" : "Para tener en cuenta"}></span>
          <svg class="agent-mini" width="26" height="28" viewBox="-16 -54 32 56" aria-hidden="true"><${AgentShape} agent=${AGENT[f.agent]} bob=${false} /></svg>
          <div class="row-main"><div class="row-title">${f.title}</div><div class="row-meta">${f.detail && html`<span>${f.detail}</span>`}</div></div>
          <div class="row-side">${f.who.length > 0 && html`<${L.Faces} ids=${f.who.filter((w) => q.user(w))} max=${3} />`}<${Icon} name="right" /></div>
        </div>`)}</div></div>`
        : html`<div class="glass"><${Empty} title=${sel ? AGENT[sel].name + " no encontró nada" : "Todo en orden"} text=${scope === "mio" ? "Nada pendiente para ti. Los agentes vuelven a revisar cada vez que algo cambia." : "Nada pendiente en el estudio."} /></div>`}`;
  }

  // Tira para Inicio: lo más urgente de los agentes.
  function AgentStrip() {
    L.useStore();
    const list = mine();
    if (!list.length) return null;
    const top = list.filter((f) => f.level !== "info").slice(0, 3);
    const c = counts(list);
    return html`<a class="glass agent-strip span-12" href="#agentes">
      <div class="agent-faces">${visibleAgents().filter((a) => c[a.id]).map((a) => html`<svg key=${a.id} width="30" height="32" viewBox="-16 -54 32 56" aria-hidden="true"><${AgentShape} agent=${a} bob=${false} mood=${c[a.id].alta ? "alert" : "ok"} /></svg>`)}</div>
      <div class="row-main"><div class="row-title">Los agentes encontraron ${L.plural(list.length, "cosa", "cosas")} para ti</div>
        <div class="row-meta">${(top.length ? top : list.slice(0, 2)).map((f) => html`<span key=${f.key}>${f.title}</span>`)}</div></div>
      <span class="link">Ver todo</span>
    </a>`;
  }

  Object.assign(L, { AGENTS, AGENT, agentFindings: run, myFindings: mine, agentCounts: counts, visibleAgents, AgentShape, AgentBadge, Agentes, AgentStrip });
})();
