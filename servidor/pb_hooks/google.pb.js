/// <reference path="../pb_data/types.d.ts" />
// Google Calendar: rutas de conexión y sincronización de reuniones (ver google-lib.js).
routerAdd("GET", "/api/lap/google", (e) => require(`${__hooks}/google-lib.js`).estado(e), $apis.requireAuth("users"));
routerAdd("POST", "/api/lap/google/config", (e) => require(`${__hooks}/google-lib.js`).guardarConfig(e), $apis.requireAuth("users"));
routerAdd("DELETE", "/api/lap/google/config", (e) => require(`${__hooks}/google-lib.js`).quitarConfig(e), $apis.requireAuth("users"));
routerAdd("POST", "/api/lap/google/conectar", (e) => require(`${__hooks}/google-lib.js`).conectar(e), $apis.requireAuth("users"));
routerAdd("POST", "/api/lap/google/desconectar", (e) => require(`${__hooks}/google-lib.js`).desconectar(e), $apis.requireAuth("users"));
routerAdd("POST", "/api/lap/google/sincronizar", (e) => require(`${__hooks}/google-lib.js`).sincronizar(e), $apis.requireAuth("users"));

// Cada reunión que se crea o cambia va a Google (si quien la agendó conectó su cuenta).
onRecordAfterCreateSuccess((e) => { e.next(); try { require(`${__hooks}/google-lib.js`).subir(e.app, e.record); } catch (err) { console.log("google:", err); } }, "eventos");
onRecordAfterUpdateSuccess((e) => { e.next(); try { require(`${__hooks}/google-lib.js`).subir(e.app, e.record); } catch (err) { console.log("google:", err); } }, "eventos");
onRecordAfterDeleteSuccess((e) => { e.next(); try { require(`${__hooks}/google-lib.js`).borrar(e.app, e.record); } catch (err) { console.log("google:", err); } }, "eventos");

// Cada 5 minutos trae lo que se movió o canceló en Google.
cronAdd("google_traer", "*/5 * * * *", () => { try { require(`${__hooks}/google-lib.js`).traer($app); } catch (err) { console.log("google traer:", err); } });
