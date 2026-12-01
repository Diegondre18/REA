/// <reference path="../pb_data/types.d.ts" />
// Tamaño de las tareas: quién la asignó, confirmación del "ajuste rápido" por quien lo hace y reclasificación
// automática del ajuste que tardó más de un día hábil.


onRecordCreateRequest((e) => {
  const lib = require(`${__hooks}/lib.js`);
  const r = e.record;
  // Solo una persona del equipo queda como quien la asignó (no la cuenta de administración del servidor).
  const yo = e.auth && e.auth.collection().name === "users" ? e.auth.id : "";
  if (!r.getString("asignadaPor") && yo) r.set("asignadaPor", yo);
  r.set("reclasificada", false);
  r.set("confirmacion", lib.necesitaConfirmar(r, yo) ? "pendiente" : "");
  e.next();
  if (r.getString("confirmacion") !== "pendiente") return;
  try {
    for (const u of lib.arr(r.getStringSlice("assignees"))) {
      if (u !== yo) lib.aviso(e, u, "ajuste", lib.nombreCompleto(e.auth) + " te asignó un ajuste rápido: " + r.getString("title"),
        "¿De verdad es un ajuste rápido? Confírmalo o di que es más grande para que la entrega quede en una fecha realista.", "#tarea/" + r.id);
    }
  } catch (err) { console.log("aviso ajuste:", err); }
}, "tareas");

onRecordUpdateRequest((e) => {
  const lib = require(`${__hooks}/lib.js`);
  const r = e.record, o = r.original(), yo = e.auth && e.auth.collection().name === "users" ? e.auth.id : "";
  // Si alguien la cambia a ajuste rápido (o le cambia la persona), vuelve a pedir confirmación.
  const cambioTam = r.getString("tamano") !== o.getString("tamano");
  const cambioGente = lib.arr(r.getStringSlice("assignees")).join(",") !== lib.arr(o.getStringSlice("assignees")).join(",");
  if ((cambioTam || cambioGente) && r.getString("confirmacion") === o.getString("confirmacion")) r.set("confirmacion", lib.necesitaConfirmar(r, yo) ? "pendiente" : "");
  // Al terminar: un "ajuste rápido" que tardó más de un día hábil se reclasifica como normal.
  let reclasifico = false;
  if (r.getString("status") === "terminado" && o.getString("status") !== "terminado" && r.getString("tamano") === "ajuste") {
    const ini = r.getString("start") || String(o.getString("created")).slice(0, 10);
    const fin = r.getString("doneAt") || lib.hoy(0);
    if (lib.habiles(ini, fin) > 1) { r.set("tamano", "normal"); r.set("reclasificada", true); reclasifico = true; }
  }
  e.next();
  try {
    const quien = r.getString("asignadaPor");
    const conf = r.getString("confirmacion"), antes = o.getString("confirmacion");
    if (conf !== antes && quien && quien !== yo) {
      if (conf === "rechazada") lib.aviso(e, quien, "ajuste", lib.nombreCompleto(e.auth) + " dice que no es un ajuste rápido: " + r.getString("title"),
        "Pasó a tarea normal y la entrega quedó el " + lib.fechaCorta(r.getString("due")) + ", que es lo que suele tardar.", "#tarea/" + r.id);
      else if (conf === "ok") lib.aviso(e, quien, "ajuste", lib.nombreCompleto(e.auth) + " confirmó el ajuste rápido: " + r.getString("title"), "", "#tarea/" + r.id);
    }
    if (reclasifico && quien) lib.aviso(e, quien, "ajuste", "«" + r.getString("title") + "» no era un ajuste rápido", "Tardó más de un día hábil: quedó como tarea normal.", "#tarea/" + r.id);
  } catch (err) { console.log("aviso ajuste:", err); }
}, "tareas");
