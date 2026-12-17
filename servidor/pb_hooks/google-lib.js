// Google Calendar: conexión de cada persona; reuniones del Cerebro → Google y reuniones de Google → Cerebro.
// Los tokens y la clave de la app de Google viven solo aquí, en el servidor.
const TZ = "America/Bogota"; // Colombia no tiene horario de verano: siempre UTC-5
const CAL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

function cfg(app) {
  try { return app.findFirstRecordByFilter("google_config", "id != ''"); } catch (e) { return null; }
}
function cuentaDe(app, uid) {
  if (!uid) return null;
  try { return app.findFirstRecordByFilter("google_cuentas", "user = {:u}", { u: uid }); } catch (e) { return null; }
}
function form(o) { return Object.keys(o).filter((k) => o[k] !== undefined && o[k] !== "").map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(o[k])).join("&"); }
function tokenPost(params) {
  const res = $http.send({ url: "https://oauth2.googleapis.com/token", method: "POST", body: form(params), headers: { "content-type": "application/x-www-form-urlencoded" }, timeout: 20 });
  const j = res.json || {};
  if (res.statusCode !== 200) throw new Error(j.error_description || j.error || ("Google respondió " + res.statusCode));
  return j;
}
// Token de acceso vigente (lo renueva con el de larga duración si ya venció).
function acceso(app, c) {
  if (c.getString("access") && c.getInt("expira") > Date.now() + 60000) return c.getString("access");
  const g = cfg(app);
  if (!g || !g.getString("clientId")) throw new Error("Google Calendar no está configurado.");
  let j;
  try { j = tokenPost({ client_id: g.getString("clientId"), client_secret: g.getString("clientSecret"), refresh_token: c.getString("refresh"), grant_type: "refresh_token" }); }
  catch (err) { c.set("error", ("Hay que volver a conectar Google: " + err.message).slice(0, 300)); app.save(c); throw err; }
  c.set("access", j.access_token); c.set("expira", Date.now() + (Number(j.expires_in) || 3600) * 1000); c.set("error", "");
  app.save(c);
  return j.access_token;
}
function api(app, c, method, url, body) {
  const res = $http.send({ url, method, body: body ? JSON.stringify(body) : "", headers: { authorization: "Bearer " + acceso(app, c), "content-type": "application/json" }, timeout: 25 });
  if (res.statusCode === 204 || res.statusCode === 410) return {};
  const j = res.json || {};
  if (res.statusCode < 200 || res.statusCode >= 300) {
    const err = new Error((j.error && j.error.message) || ("Google respondió " + res.statusCode));
    err.status = res.statusCode;
    throw err;
  }
  return j;
}

/* ---------- fechas ---------- */
const pad = (n) => String(n).padStart(2, "0");
function masMinutos(fecha, hora, min) {
  const [y, m, d] = fecha.split("-").map(Number); const [H, M] = hora.split(":").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, H, M) + min * 60000);
  return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()) + "T" + pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()) + ":00";
}
function diaSiguiente(fecha) { return masMinutos(fecha, "00:00", 1440).slice(0, 10); }
// Un instante de Google → fecha y hora en Colombia.
function aColombia(dt) {
  const t = new Date(new Date(dt).getTime() - 5 * 3600000);
  return { date: t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()), time: pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()) };
}

/* ---------- reunión → Google ---------- */
const mira = (r) => [r.getString("title"), r.getString("date"), r.getString("time"), r.getInt("duration"), r.getStringSlice("attendees").slice().sort().join(","), r.getString("place"), r.getString("agenda")].join("|");
function huella(r) { return $security.sha256(mira(r)).slice(0, 40); }
function cuerpo(app, r, conMeet) {
  const correos = [];
  for (const u of r.getStringSlice("attendees")) { try { const x = app.findRecordById("users", u); if (x.getString("email")) correos.push({ email: x.getString("email") }); } catch (e) { /* ya no está */ } }
  const fecha = r.getString("date"), hora = r.getString("time"), dur = r.getInt("duration") || 60;
  let proyecto = "";
  if (r.getString("project")) { try { const p = app.findRecordById("proyectos", r.getString("project")); proyecto = (p.getString("code") ? p.getString("code") + " · " : "") + p.getString("name"); } catch (e) { /* nada */ } }
  const desc = [proyecto && "Proyecto: " + proyecto, r.getString("agenda"), "Agendada desde LAP Cerebro."].filter(Boolean).join("\n\n");
  const b = {
    summary: r.getString("title"), description: desc, location: r.getString("place") || undefined, attendees: correos,
    start: hora ? { dateTime: fecha + "T" + hora + ":00", timeZone: TZ } : { date: fecha },
    end: hora ? { dateTime: masMinutos(fecha, hora, dur), timeZone: TZ } : { date: diaSiguiente(fecha) },
    extendedProperties: { private: { lapId: r.id } },
    reminders: { useDefault: true },
  };
  if (conMeet) b.conferenceData = { createRequest: { requestId: r.id + "-" + Date.now(), conferenceSolutionKey: { type: "hangoutsMeet" } } };
  return b;
}
const aplica = (r) => r.getString("kind") !== "entrega" && !!r.getString("date");
// Lleva la reunión a Google (crea o actualiza). Nunca lanza: deja el problema escrito en la reunión.
function subir(app, r) {
  if (!aplica(r)) return;
  const h = huella(r);
  if (r.getString("gHash") === h) return; // ya se llevó (o se intentó llevar) así como está
  const org = r.getString("gOrg");
  if (org === "no") { // vino de Google y la organiza otra persona: Google no deja cambiarla desde aquí
    r.set("gHash", h); r.set("gEstado", "La organiza otra persona en Google: los cambios hechos aquí no llegan a Google.");
    try { app.save(r); } catch (e) { /* nada */ }
    return;
  }
  const dueno = r.getString("gOwner") || r.getString("createdBy");
  const c = cuentaDe(app, dueno);
  if (!c) {
    if (!r.getString("gId") && r.getString("gEstado") === "") { r.set("gEstado", "Quien la agendó no ha conectado su Google Calendar."); app.save(r); }
    return;
  }
  try {
    let j;
    if (r.getString("gId") && org === "si") { // vino de Google: solo se tocan título, hora y lugar (no invitados ni descripción)
      const b = cuerpo(app, r, false);
      j = api(app, c, "PATCH", CAL + "/" + encodeURIComponent(r.getString("gId")) + "?sendUpdates=all", { summary: b.summary, start: b.start, end: b.end, location: b.location || "" });
    } else if (r.getString("gId")) j = api(app, c, "PATCH", CAL + "/" + encodeURIComponent(r.getString("gId")) + "?sendUpdates=all&conferenceDataVersion=1", cuerpo(app, r, false));
    else j = api(app, c, "POST", CAL + "?sendUpdates=all&conferenceDataVersion=1", cuerpo(app, r, !r.getString("meetUrl")));
    r.set("gId", j.id || r.getString("gId")); r.set("gOwner", dueno);
    if (j.iCalUID && !r.getString("gUid")) r.set("gUid", uid(j)); r.set("gHash", h); r.set("gEstado", "");
    if (!r.getString("meetUrl") && j.hangoutLink) r.set("meetUrl", j.hangoutLink);
    app.save(r);
  } catch (err) {
    // Si en Google ya no existe, se crea de nuevo la próxima vez.
    if (err.status === 404 || err.status === 410) r.set("gId", "");
    r.set("gHash", h); // no se reintenta sola hasta que la reunión cambie o se pida «Enviar mis próximas reuniones»
    r.set("gEstado", ("No se pudo llevar a Google: " + err.message).slice(0, 300));
    try { app.save(r); } catch (e2) { /* nada */ }
    console.log("google subir:", err);
  }
}
function borrar(app, r) {
  if (!r.getString("gId") || r.getString("gOrg") === "no") return;
  const c = cuentaDe(app, r.getString("gOwner") || r.getString("createdBy"));
  if (!c) return;
  try { api(app, c, "DELETE", CAL + "/" + encodeURIComponent(r.getString("gId")) + "?sendUpdates=all"); } catch (err) { console.log("google borrar:", err); }
}

/* ---------- Google → Cerebro ---------- */
// Las reuniones de Google entran al Cerebro (las cuentas @laparq.com son solo de trabajo).
// Cada 5 minutos: lo que cambió. Una vez al día (y al conectar): todo lo de hoy a 90 días.
const uid = (it) => (it.iCalUID || it.id) + "|" + ((it.originalStartTime && (it.originalStartTime.dateTime || it.originalStartTime.date)) || (it.start && (it.start.dateTime || it.start.date)) || "");
const SALTA = ["workingLocation", "outOfOffice", "focusTime", "birthday", "fromGmail"];
function textoPlano(h) {
  return String(h || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n").trim();
}
function enlaceDe(it) {
  if (it.hangoutLink) return it.hangoutLink;
  const ep = it.conferenceData && it.conferenceData.entryPoints;
  if (ep) for (const x of ep) if (x.entryPointType === "video" && x.uri) return x.uri;
  const m = (String(it.location || "") + " " + textoPlano(it.description)).match(/https?:\/\/[^\s<>"]*(zoom\.us|teams\.microsoft\.com|teams\.live\.com|meet\.google\.com|webex\.com|whereby\.com|jit\.si)[^\s<>"]*/i);
  return m ? m[0] : "";
}
function buscar(app, it) {
  try { return app.findFirstRecordByFilter("eventos", "gId = {:g} || gUid = {:u}", { g: it.id, u: uid(it) }); } catch (e) { return null; }
}
function usuariosPorCorreo(app) {
  const m = {};
  for (const u of app.findRecordsByFilter("users", "id != ''", "", 500, 0)) if (u.getString("email")) m[u.getString("email").toLowerCase()] = u.id;
  return m;
}
function proyectoDe(app, titulo) {
  const t = String(titulo || "").toUpperCase();
  if (!t) return "";
  try {
    for (const p of app.findRecordsByFilter("proyectos", "code != ''", "", 500, 0)) {
      const c = p.getString("code").toUpperCase();
      if (c && new RegExp("(^|[^A-Z0-9])" + c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^A-Z0-9]|$)").test(t)) return p.id;
    }
  } catch (e) { /* nada */ }
  return "";
}
function fechasDe(r, it) {
  if (it.start && it.start.dateTime) {
    const a = aColombia(it.start.dateTime); r.set("date", a.date); r.set("time", a.time);
    if (it.end && it.end.dateTime) r.set("duration", Math.max(5, Math.min(1440, Math.round((new Date(it.end.dateTime) - new Date(it.start.dateTime)) / 60000))));
  } else if (it.start && it.start.date) { r.set("date", it.start.date); r.set("time", ""); }
}
function quitarAsistente(app, r, u) {
  const a = r.getStringSlice("attendees").filter((x) => x !== u);
  if (a.length === r.getStringSlice("attendees").length) return;
  r.set("attendees", a); r.set("gHash", huella(r)); app.save(r);
}
function aplicarDeGoogle(app, c, it, correos) {
  const yo = c.getString("user");
  // Reunión que nació en el Cerebro y se agendó desde este calendario
  const lapId = it.extendedProperties && it.extendedProperties.private && it.extendedProperties.private.lapId;
  let r = null;
  if (lapId) { try { r = app.findRecordById("eventos", lapId); } catch (e) { r = null; } if (r && r.getString("gId") !== it.id) r = null; }
  if (!r) r = buscar(app, it);
  const mia = r && r.getString("gOwner") === yo;
  const yoRechace = (it.attendees || []).some((a) => a.self && a.responseStatus === "declined");

  if (it.status === "cancelled") {
    if (!r) return;
    if (mia || (it.organizer && it.organizer.self)) { r.set("gId", ""); app.delete(r); }
    else if (r.getString("gOrg")) quitarAsistente(app, r, yo);
    return;
  }
  if (SALTA.includes(it.eventType)) return;
  if (!it.start) return;

  if (r && !mia) {
    // Ya está en el Cerebro (la trajo u organizó otra persona del equipo): solo me sumo como asistente
    if (it.organizer && it.organizer.self && r.getString("gOrg") === "no") { r.set("gOwner", yo); r.set("gOrg", "si"); r.set("gId", it.id); }
    else if (yoRechace) { if (r.getString("gOrg")) quitarAsistente(app, r, yo); return; }
    else if (r.getStringSlice("attendees").includes(yo)) return;
    else r.set("attendees", r.getStringSlice("attendees").concat([yo]));
    if (!r.getString("gUid")) r.set("gUid", uid(it));
    r.set("gHash", huella(r)); app.save(r);
    return;
  }
  if (!r && yoRechace) return;

  const nueva = !r;
  if (nueva) {
    r = new Record(app.findCollectionByNameOrId("eventos"));
    r.set("gOwner", yo); r.set("gOrg", it.organizer && it.organizer.self ? "si" : "no");
    const orgId = it.organizer && it.organizer.email ? correos[String(it.organizer.email).toLowerCase()] : "";
    r.set("createdBy", orgId || yo);
    r.set("project", proyectoDe(app, it.summary));
  }
  r.set("gId", it.id); if (!r.getString("gUid")) r.set("gUid", uid(it));
  // Reunión repetitiva de Google: todas sus ocurrencias comparten la misma serie («g…»).
  if (it.recurringEventId && !r.getString("serie")) r.set("serie", "g" + $security.md5(String(it.recurringEventId)).slice(0, 18));
  if (it.summary || nueva) r.set("title", String(it.summary || "(Sin título)").slice(0, 200));
  fechasDe(r, it);
  if (it.location !== undefined || nueva) r.set("place", String(it.location || "").slice(0, 300));
  const enlace = enlaceDe(it);
  if (enlace && (r.getString("gOrg") || !r.getString("meetUrl"))) r.set("meetUrl", enlace.slice(0, 500));
  if (r.getString("gOrg")) { // vino de Google: invitados y descripción mandan desde allá
    const ids = [yo];
    const oe = String((it.organizer && it.organizer.email) || "").toLowerCase();
    let externos = !!oe && !correos[oe] && !/@laparq\.com$/.test(oe) && !/calendar\.google\.com$/.test(oe);
    for (const a of it.attendees || []) {
      if (a.resource) continue;
      const e = String(a.email || "").toLowerCase();
      if (correos[e]) { if (a.responseStatus !== "declined" && !ids.includes(correos[e])) ids.push(correos[e]); }
      else if (e && !/@laparq\.com$/.test(e)) externos = true;
    }
    r.set("attendees", ids);
    if (nueva) r.set("kind", externos ? "cliente" : "interna");
    r.set("agenda", textoPlano(it.description).slice(0, 5000));
  }
  r.set("gHash", huella(r)); r.set("gEstado", ""); // así no se vuelve a mandar a Google lo que vino de allá
  app.save(r);
}
function listar(app, c, params, cada) {
  let token = "", vueltas = 0;
  do {
    const j = api(app, c, "GET", CAL + "?" + form(Object.assign({ singleEvents: "true", showDeleted: "true", maxResults: "250", pageToken: token }, params)));
    for (const it of j.items || []) { try { cada(it); } catch (err) { console.log("google traer evento:", err); } }
    token = j.nextPageToken || "";
  } while (token && ++vueltas < 20);
}
function ventana() {
  const lib = require(`${__hooks}/lib.js`);
  return { timeMin: lib.hoy(-1) + "T00:00:00-05:00", timeMax: lib.hoy(90) + "T23:59:59-05:00" };
}
function traerCuenta(app, c, completo) {
  const ahora = new Date().toISOString();
  const correos = usuariosPorCorreo(app);
  const v = ventana();
  const viejo = !c.getString("importAt") || Date.now() - new Date(c.getString("importAt")).getTime() > 24 * 3600000;
  if (completo || viejo) {
    listar(app, c, v, (it) => aplicarDeGoogle(app, c, it, correos));
    c.set("importAt", ahora);
  } else {
    const desde = c.getString("pullAt") || new Date(Date.now() - 3600000).toISOString();
    listar(app, c, Object.assign({ updatedMin: desde }, v), (it) => aplicarDeGoogle(app, c, it, correos));
  }
  c.set("pullAt", ahora); c.set("error", ""); app.save(c);
}
function traer(app) {
  const cuentas = app.findRecordsByFilter("google_cuentas", "refresh != ''", "", 200, 0);
  for (const c of cuentas) { try { traerCuenta(app, c, false); } catch (err) { console.log("google traer:", err); } }
}

/* ---------- rutas ---------- */
function estado(e) {
  const lib = require(`${__hooks}/lib.js`);
  const g = cfg(e.app), c = cuentaDe(e.app, e.auth.id);
  return e.json(200, { configurado: !!(g && g.getString("clientId")), clientId: g ? g.getString("clientId") : "", puedeConfigurar: lib.esDirector(e.auth), conectado: !!c, email: c ? c.getString("email") : "", error: c ? c.getString("error") : "" });
}
function guardarConfig(e) {
  const lib = require(`${__hooks}/lib.js`);
  if (!lib.esDirector(e.auth)) throw new ForbiddenError("Solo Dirección configura Google Calendar.");
  const b = e.requestInfo().body || {};
  let j; try { j = typeof b.json === "string" ? JSON.parse(b.json) : b.json; } catch (err) { throw new BadRequestError("Ese archivo no es el JSON que descargaste de Google."); }
  const k = j && (j.installed || j.web || j);
  const id = String((k && k.client_id) || "").trim(), sec = String((k && k.client_secret) || "").trim();
  if (!/\.apps\.googleusercontent\.com$/.test(id) || !sec) throw new BadRequestError("Ese archivo no es el JSON del cliente OAuth (Desktop app) de Google.");
  let g = cfg(e.app);
  if (!g) g = new Record(e.app.findCollectionByNameOrId("google_config"));
  g.set("clientId", id); g.set("clientSecret", sec);
  e.app.save(g);
  return e.json(200, { ok: true });
}
function quitarConfig(e) {
  const lib = require(`${__hooks}/lib.js`);
  if (!lib.esDirector(e.auth)) throw new ForbiddenError("Solo Dirección configura Google Calendar.");
  const g = cfg(e.app); if (g) e.app.delete(g);
  return e.json(200, { ok: true });
}
function conectar(e) {
  const g = cfg(e.app);
  if (!g) throw new BadRequestError("Dirección todavía no ha configurado Google Calendar.");
  const b = e.requestInfo().body || {};
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(String(b.redirect || ""))) throw new BadRequestError("Respuesta de Google inválida.");
  let j;
  try { j = tokenPost({ code: String(b.code || ""), client_id: g.getString("clientId"), client_secret: g.getString("clientSecret"), redirect_uri: b.redirect, grant_type: "authorization_code", code_verifier: String(b.verifier || "") }); }
  catch (err) { throw new BadRequestError("Google no aceptó el permiso: " + err.message); }
  if (!j.refresh_token) throw new BadRequestError("Google no entregó el permiso permanente. Vuelve a intentarlo.");
  let email = "";
  try { const r = $http.send({ url: "https://openidconnect.googleapis.com/v1/userinfo", method: "GET", headers: { authorization: "Bearer " + j.access_token }, timeout: 15 }); email = (r.json || {}).email || ""; } catch (err) { /* sin correo */ }
  let c = cuentaDe(e.app, e.auth.id);
  if (!c) { c = new Record(e.app.findCollectionByNameOrId("google_cuentas")); c.set("user", e.auth.id); }
  c.set("email", email); c.set("refresh", j.refresh_token); c.set("access", j.access_token); c.set("expira", Date.now() + (Number(j.expires_in) || 3600) * 1000);
  c.set("pullAt", new Date().toISOString()); c.set("error", "");
  e.app.save(c);
  let traidas = true;
  try { traerCuenta(e.app, c, true); } catch (err) { traidas = false; console.log("google importar:", err); }
  return e.json(200, { ok: true, email, traidas });
}
function desconectar(e) {
  const c = cuentaDe(e.app, e.auth.id);
  if (c) {
    try { $http.send({ url: "https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(c.getString("refresh")), method: "POST", timeout: 15 }); } catch (err) { /* igual se borra */ }
    e.app.delete(c);
  }
  return e.json(200, { ok: true });
}
// Lleva a Google las próximas reuniones que agendé y aún no están allá.
function sincronizar(e) {
  const lib = require(`${__hooks}/lib.js`);
  if (!cuentaDe(e.app, e.auth.id)) throw new BadRequestError("Primero conecta tu Google Calendar.");
  const evs = e.app.findRecordsByFilter("eventos", "createdBy = {:u} && date >= {:h} && kind != 'entrega' && gId = ''", "date", 200, 0, { u: e.auth.id, h: lib.hoy() });
  let n = 0;
  for (const r of evs) { r.set("gEstado", ""); r.set("gHash", ""); subir(e.app, r); if (r.getString("gId")) n++; }
  try { traerCuenta(e.app, cuentaDe(e.app, e.auth.id), true); } catch (err) { console.log("google importar:", err); }
  return e.json(200, { ok: true, enviadas: n, total: evs.length });
}

module.exports = { aplicarDeGoogle, usuariosPorCorreo, subir, borrar, traer, estado, guardarConfig, quitarConfig, conectar, desconectar, sincronizar, aplica };
