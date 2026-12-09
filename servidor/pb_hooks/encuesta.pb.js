/// <reference path="../pb_data/types.d.ts" />
// Cuando un proyecto entra en Liquidación o se cierra, a cada persona del equipo le llega la encuesta de cierre:
// qué salió bien, qué no y qué cambiar la próxima vez.
onRecordAfterUpdateSuccess((e) => {
  e.next();
  const p = e.record, antes = p.original();
  const cierra = (r) => r.getString("phase") === "liquidacion" || r.getString("phase") === "cerrado" || r.getString("status") === "cerrado";
  if (!cierra(p) || cierra(antes)) return;
  const lib = require(`${__hooks}/lib.js`);
  try {
    const ids = {};
    for (const k of ["leader", "apoyo"]) if (p.getString(k)) ids[p.getString(k)] = true;
    for (const k of ["apoyos", "members"]) for (const u of p.getStringSlice(k)) ids[u] = true;
    for (const t of e.app.findRecordsByFilter("tareas", "project = {:p}", "", 500, 0, { p: p.id })) for (const u of t.getStringSlice("assignees")) ids[u] = true;
    const nombre = (p.getString("code") ? p.getString("code") + " · " : "") + p.getString("name");
    for (const uid of Object.keys(ids)) {
      try {
        const u = e.app.findRecordById("users", uid);
        if (u.getBool("inactivo") || u.getString("role") === "pantalla") continue;
      } catch (err) { continue; }
      lib.notificar(e.app, uid, "encuesta", "Encuesta de cierre: " + nombre, "El proyecto está cerrando. Cuéntanos en 2 minutos qué salió bien, qué no y qué cambiarías: así no se repiten los errores.", "#proyecto/" + p.id + "/cierre");
    }
  } catch (err) { console.log("encuesta:", err.message); }
}, "proyectos");
