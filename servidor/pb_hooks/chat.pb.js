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
  } else if (tipo === "proyecto") {
    const pid = r.getString("proyecto");
    let p;
    try { p = e.app.findRecordById("proyectos", pid); } catch (err) { throw new BadRequestError("Ese proyecto no existe."); }
    const del = lib.integrantesTodos(e.app, p);
    if (del.indexOf(yo) < 0 && !lib.esDirector(e.auth)) throw new ForbiddenError("Solo alguien del proyecto puede abrir su grupo.");
    miembros = del.indexOf(yo) < 0 ? del.concat([yo]) : del;
    r.set("clave", "p_" + pid);
    r.set("nombre", p.getString("name"));
  } else {
    r.set("clave", "");
    r.set("proyecto", "");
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
  r.set("editado", false); r.set("borrado", false);
  e.next();
  try {
    const c = e.app.findRecordById("chats", r.getString("chat"));
    const txt = r.getString("texto").trim() || (r.getString("adjunto") ? "📎 Archivo" : "🔗 Enlace");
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
  if (r.getBool("borrado")) { r.set("texto", ""); r.set("adjunto", null); r.set("enlace", null); r.set("editado", false); }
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
    const c = e.app.findFirstRecordByFilter("chats", "clave = {:k}", { k: "p_" + e.record.id });
    const actuales = lib.arr(c.getStringSlice("miembros"));
    const nuevos = lib.integrantesTodos(e.app, e.record).filter((u) => actuales.indexOf(u) < 0);
    if (nuevos.length) { c.set("miembros", actuales.concat(nuevos)); c.set("nombre", e.record.getString("name")); e.app.save(c); }
  } catch (err) { /* el proyecto no tiene grupo */ }
}, "proyectos");
