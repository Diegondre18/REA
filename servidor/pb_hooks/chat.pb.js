/// <reference path="../pb_data/types.d.ts" />
// Chat interno: valida las conversaciones al crearlas, lleva el último mensaje de cada una y mantiene al día los
// integrantes del grupo de cada proyecto.

// Crear una conversación: quien la crea queda adentro; 1 a 1 con exactamente dos personas; el grupo de un proyecto
// solo lo pide alguien del proyecto (o Dirección), y entran todos los del proyecto y el Director creativo.
onRecordCreateRequest((e) => {
  const lib = require(`${__hooks}/lib.js`);
  const r = e.record, yo = e.auth ? e.auth.id : "";
  let miembros = lib.arr(r.getStringSlice("miembros"));
  if (miembros.indexOf(yo) < 0) miembros.push(yo);
  miembros = miembros.filter((u, i) => u && miembros.indexOf(u) === i);
  const tipo = r.getString("tipo");
  if (tipo === "directo") {
    if (miembros.length !== 2) throw new BadRequestError("Una conversación 1 a 1 es entre dos personas.");
    r.set("clave", miembros.slice().sort().join("_"));
    r.set("nombre", "");
    r.set("proyecto", "");
    r.set("canal", "");
  } else if (tipo === "proyecto") {
    const pid = r.getString("proyecto");
    let p;
    try { p = e.app.findRecordById("proyectos", pid); } catch (err) { throw new BadRequestError("Ese proyecto no existe."); }
    const del = lib.integrantesTodos(e.app, p);
    if (del.indexOf(yo) < 0 && !lib.esDirector(e.auth)) throw new ForbiddenError("Solo alguien del proyecto puede abrir su grupo.");
    miembros = del.indexOf(yo) < 0 ? del.concat([yo]) : del;
    // Canal: minúsculas, sin tildes ni espacios ("Cliente decisiones" → "cliente-decisiones"). Vacío o "general" es el general.
    let canal = String(r.getString("canal") || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
    if (canal === "general") canal = "";
    r.set("canal", canal);
    r.set("clave", "p_" + pid + (canal ? "_" + canal : ""));
    r.set("nombre", p.getString("name"));
  } else {
    r.set("clave", "");
    r.set("proyecto", "");
    r.set("canal", "");
    if (!r.getString("nombre").trim()) throw new BadRequestError("Ponle un nombre al grupo.");
    if (miembros.length < 2) throw new BadRequestError("Agrega al menos a otra persona al grupo.");
  }
  r.set("miembros", miembros);
  r.set("creadoPor", yo);
  e.next();
}, "chats");

// Al cambiar un grupo no se puede quedar vacío; si alguien se sale y no queda nadie, se borra.
onRecordUpdateRequest((e) => {
  const lib = require(`${__hooks}/lib.js`);
  const m = lib.arr(e.record.getStringSlice("miembros"));
  if (!m.length) { e.app.delete(e.record); return e.json(200, { borrado: true }); }
  e.next();
}, "chats");

// Mensaje nuevo: queda como el último de la conversación (para ordenar la lista y saber qué no se ha leído).
onRecordCreateRequest((e) => {
  const r = e.record;
  if (!r.getString("texto").trim() && !r.getString("adjunto") && !r.get("enlace")) throw new BadRequestError("El mensaje está vacío.");
  r.set("editado", false); r.set("borrado", false); r.set("fijado", false); r.set("fijadoPor", ""); r.set("reacciones", null);
  let conArchivo = !!r.getString("adjunto");
  try { conArchivo = conArchivo || r.getUnsavedFiles("adjunto").length > 0; } catch (err) { /* versión sin ese método */ }
  if (!conArchivo) { r.set("voz", false); r.set("duracion", 0); }
  // Solo se puede citar un mensaje de la misma conversación.
  const cita = r.getString("respondeA");
  if (cita) { try { const o = e.app.findRecordById("mensajes", cita); if (o.getString("chat") !== r.getString("chat")) r.set("respondeA", ""); } catch (err) { r.set("respondeA", ""); } }
  // Pedido de aprobación: siempre nace pendiente y solo se le puede pedir a gente de la conversación.
  let ap = null;
  try { const raw = r.getString("aprobacion"); ap = raw && raw !== "null" ? JSON.parse(raw) : null; } catch (err) { ap = null; }
  if (ap && typeof ap === "object" && String(ap.que || "").trim()) {
    let miembros = [];
    try { miembros = e.app.findRecordById("chats", r.getString("chat")).getStringSlice("miembros"); } catch (err) { /* nada */ }
    const autor = r.getString("autor");
    const pedidoA = (Array.isArray(ap.pedidoA) ? ap.pedidoA : []).map(String).filter((u, i, a) => u !== autor && miembros.indexOf(u) >= 0 && a.indexOf(u) === i).slice(0, 30);
    r.set("aprobacion", { que: String(ap.que).trim().slice(0, 300), pedidoA, estado: "pendiente", por: "", at: "", nota: "" });
  } else r.set("aprobacion", null);
  e.next();
  try {
    const c = e.app.findRecordById("chats", r.getString("chat"));
    const txt = r.getBool("voz") ? "🎤 Nota de voz" + (r.getString("texto").trim() ? ": " + r.getString("texto").trim() : "") : r.getString("texto").trim() || (r.getString("adjunto") ? "📎 Archivo" : "🔗 Enlace");
    c.set("ultimo", txt.slice(0, 200));
    c.set("ultimoAt", new Date().toISOString());
    c.set("ultimoAutor", r.getString("autor"));
    e.app.save(c);
  } catch (err) { console.log("chat último:", err); }
}, "mensajes");

// Editar o borrar: al editar queda "editado"; al borrar se quita el texto, el archivo y el enlace.
onRecordUpdateRequest((e) => {
  const r = e.record, antes = r.original();
  if (antes.getBool("borrado")) throw new BadRequestError("Ese mensaje ya se borró.");
  if (r.getBool("borrado")) { r.set("texto", ""); r.set("adjunto", null); r.set("enlace", null); r.set("editado", false); r.set("fijado", false); r.set("reacciones", null); r.set("voz", false); r.set("aprobacion", null); }
  else if (r.getString("texto") !== antes.getString("texto")) r.set("editado", true);
  e.next();
  try {
    const c = e.app.findRecordById("chats", r.getString("chat"));
    const ult = e.app.findRecordsByFilter("mensajes", "chat = {:c}", "-created", 1, 0, { c: c.id });
    if (ult.length && ult[0].id === r.id) { c.set("ultimo", r.getBool("borrado") ? "Mensaje eliminado" : r.getString("texto").slice(0, 200)); e.app.save(c); }
  } catch (err) { console.log("chat editar:", err); }
}, "mensajes");

// El grupo de un proyecto sigue al equipo del proyecto: quien entra al proyecto entra al grupo.
onRecordUpdateRequest((e) => {
  e.next();
  try {
    const lib = require(`${__hooks}/lib.js`);
    const todos = lib.integrantesTodos(e.app, e.record);
    // Todos los canales del proyecto siguen al equipo.
    for (const c of e.app.findRecordsByFilter("chats", "tipo = 'proyecto' && proyecto = {:p}", "", 100, 0, { p: e.record.id })) {
      const actuales = lib.arr(c.getStringSlice("miembros"));
      const nuevos = todos.filter((u) => actuales.indexOf(u) < 0);
      if (nuevos.length || c.getString("nombre") !== e.record.getString("name")) { c.set("miembros", actuales.concat(nuevos)); c.set("nombre", e.record.getString("name")); e.app.save(c); }
    }
  } catch (err) { /* el proyecto no tiene grupo */ }
}, "proyectos");

// Reaccionar a un mensaje (o quitar la reacción) y fijarlo arriba de la conversación: lo puede hacer
// cualquiera de la conversación, así que lo cambia el servidor después de revisar que la persona está en ella.
routerAdd("POST", "/api/lap/chat/reaccion", (e) => {
  const b = e.requestInfo().body || {};
  const emoji = String(b.emoji || "").slice(0, 16);
  if (!emoji) throw new BadRequestError("Falta la reacción.");
  const m = require(`${__hooks}/lib.js`).mensajeDeMiChat(e, b.mensaje);
  let rx = {};
  try { rx = JSON.parse(JSON.stringify(m.get("reacciones") || {})) || {}; } catch (err) { rx = {}; }
  if (typeof rx !== "object" || Array.isArray(rx)) rx = {};
  const yo = e.auth.id;
  const ya = (rx[emoji] || []).indexOf(yo) >= 0;
  // Una reacción por persona: al elegir otra se quita la anterior.
  for (const k of Object.keys(rx)) { rx[k] = (rx[k] || []).filter((u) => u !== yo); if (!rx[k].length) delete rx[k]; }
  if (!ya) { if (Object.keys(rx).length >= 20 && !rx[emoji]) throw new BadRequestError("Demasiadas reacciones distintas."); rx[emoji] = (rx[emoji] || []).concat([yo]); }
  m.set("reacciones", Object.keys(rx).length ? rx : null);
  e.app.save(m);
  return e.json(200, m);
}, $apis.requireAuth("users"));
routerAdd("POST", "/api/lap/chat/fijar", (e) => {
  const b = e.requestInfo().body || {};
  const m = require(`${__hooks}/lib.js`).mensajeDeMiChat(e, b.mensaje);
  const fijar = !!b.fijar;
  if (fijar) {
    const ya = e.app.findRecordsByFilter("mensajes", "chat = {:c} && fijado = true", "", 50, 0, { c: m.getString("chat") });
    if (ya.length >= 10) throw new BadRequestError("Ya hay 10 mensajes fijados en esta conversación. Quita uno primero.");
  }
  m.set("fijado", fijar);
  m.set("fijadoPor", fijar ? e.auth.id : "");
  e.app.save(m);
  return e.json(200, m);
}, $apis.requireAuth("users"));

// Responder un pedido de aprobación: Aprobar o Pedir cambios. Queda en la tarjeta y como respuesta en el chat.
routerAdd("POST", "/api/lap/chat/aprobar", (e) => {
  const b = e.requestInfo().body || {};
  const m = require(`${__hooks}/lib.js`).mensajeDeMiChat(e, b.mensaje);
  let ap = null;
  try { const raw = m.getString("aprobacion"); ap = raw && raw !== "null" ? JSON.parse(raw) : null; } catch (err) { ap = null; }
  if (!ap || !ap.que) throw new BadRequestError("Ese mensaje no pide una aprobación.");
  if (ap.estado !== "pendiente") throw new BadRequestError("Esa aprobación ya se respondió.");
  const yo = e.auth.id;
  if (m.getString("autor") === yo) throw new ForbiddenError("No puedes aprobar tu propio pedido.");
  if ((ap.pedidoA || []).length && ap.pedidoA.indexOf(yo) < 0) throw new ForbiddenError("Esta aprobación se le pidió a otra persona.");
  const estado = b.estado === "aprobado" ? "aprobado" : b.estado === "cambios" ? "cambios" : "";
  if (!estado) throw new BadRequestError("Elige Aprobar o Pedir cambios.");
  const nota = String(b.nota || "").trim().slice(0, 500);
  if (estado === "cambios" && !nota) throw new BadRequestError("Escribe qué cambios pides.");
  ap.estado = estado; ap.por = yo; ap.at = new Date().toISOString(); ap.nota = nota;
  m.set("aprobacion", ap);
  e.app.save(m);
  // La respuesta queda en la conversación, citando el pedido.
  const col = e.app.findCollectionByNameOrId("mensajes");
  const r = new Record(col);
  const txt = (estado === "aprobado" ? "✅ Aprobado" : "✏️ Pide cambios") + ": " + ap.que + (nota ? " — " + nota : "");
  r.set("chat", m.getString("chat")); r.set("autor", yo); r.set("texto", txt.slice(0, 4000)); r.set("respondeA", m.id);
  e.app.save(r);
  try {
    const c = e.app.findRecordById("chats", m.getString("chat"));
    c.set("ultimo", txt.slice(0, 200)); c.set("ultimoAt", new Date().toISOString()); c.set("ultimoAutor", yo);
    e.app.save(c);
  } catch (err) { console.log("chat aprobar:", err); }
  return e.json(200, { mensaje: m, respuesta: r });
}, $apis.requireAuth("users"));
