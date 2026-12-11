// Google Calendar: conexión de cada persona y reuniones del Cerebro → Google (y lo que se mueva en Google → Cerebro).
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
  const dueno = r.getString("gOwner") || r.getString("createdBy");
  const c = cuentaDe(app, dueno);
  if (!c) {
    if (!r.getString("gId") && r.getString("gEstado") === "") { r.set("gEstado", "Quien la agendó no ha conectado su Google Calendar."); app.save(r); }
    return;
  }
  try {
    let j;
    if (r.getString("gId")) j = api(app, c, "PATCH", CAL + "/" + encodeURIComponent(r.getString("gId")) + "?sendUpdates=all&conferenceDataVersion=1", cuerpo(app, r, false));
    else j = api(app, c, "POST", CAL + "?sendUpdates=all&conferenceDataVersion=1", cuerpo(app, r, !r.getString("meetUrl")));
    r.set("gId", j.id || r.getString("gId")); r.set("gOwner", dueno); r.set("gHash", h); r.set("gEstado", "");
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
  if (!r.getString("gId")) return;
  const c = cuentaDe(app, r.getString("gOwner") || r.getString("createdBy"));
  if (!c) return;
  try { api(app, c, "DELETE", CAL + "/" + encodeURIComponent(r.getString("gId")) + "?sendUpdates=all"); } catch (err) { console.log("google borrar:", err); }
}

/* ---------- Google → Cerebro: lo que se mueva o cancele en Google ---------- */
function traer(app) {
  const cuentas = app.findRecordsByFilter("google_cuentas", "refresh != ''", "", 200, 0);
  for (const c of cuentas) {
    const desde = c.getString("pullAt") || new Date(Date.now() - 3600000).toISOString();
    const ahora = new Date().toISOString();
    try {
      let token = "", vueltas = 0;
      do {
        const j = api(app, c, "GET", CAL + "?" + form({ updatedMin: desde, showDeleted: "true", maxResults: "250", pageToken: token }));
        for (const it of j.items || []) {
          const lapId = it.extendedProperties && it.extendedProperties.private && it.extendedProperties.private.lapId;
          if (!lapId) continue;
          let r; try { r = app.findRecordById("eventos", lapId); } catch (e) { continue; }
          if (r.getString("gId") !== it.id) continue;
          if (it.status === "cancelled") { r.set("gId", ""); app.delete(r); continue; }
          if (it.summary) r.set("title", String(it.summary).slice(0, 200));
          if (it.start && it.start.dateTime) {
            const a = aColombia(it.start.dateTime); r.set("date", a.date); r.set("time", a.time);
            if (it.end && it.end.dateTime) r.set("duration", Math.max(5, Math.min(1440, Math.round((new Date(it.end.dateTime) - new Date(it.start.dateTime)) / 60000))));
          } else if (it.start && it.start.date) { r.set("date", it.start.date); r.set("time", ""); }
          if (it.location !== undefined) r.set("place", String(it.location || "").slice(0, 300));
          if (!r.getString("meetUrl") && it.hangoutLink) r.set("meetUrl", it.hangoutLink);
          r.set("gHash", huella(r)); // así no se vuelve a mandar a Google lo que vino de allá
          app.save(r);
        }
        token = j.nextPageToken || "";
      } while (token && ++vueltas < 10);
      c.set("pullAt", ahora); c.set("error", ""); app.save(c);
    } catch (err) { console.log("google traer:", err); }
  }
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
  return e.json(200, { ok: true, email });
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
  return e.json(200, { ok: true, enviadas: n, total: evs.length });
}

module.exports = { subir, borrar, traer, estado, guardarConfig, quitarConfig, conectar, desconectar, sincronizar, aplica };
