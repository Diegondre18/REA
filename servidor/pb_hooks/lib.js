// Funciones compartidas por los hooks del Cerebro. Cada hook las carga con require(`${__hooks}/lib.js`).

// Solo estos correos pueden crear cuenta. Déjalo en "" para aceptar cualquier correo.
const DOMINIO = "laparq.com";
// Diferencia horaria del estudio respecto a UTC (Bogotá = -5). Se usa para saber qué día es "hoy".
const UTC_OFFSET = -5;

function arr(x) {
  const out = [];
  if (!x) return out;
  for (let i = 0; i < x.length; i++) out.push(x[i]);
  return out;
}

function hoy(dias) {
  return new Date(Date.now() + UTC_OFFSET * 3600e3 + (dias || 0) * 864e5).toISOString().slice(0, 10);
}

function diaSemana() {
  return new Date(Date.now() + UTC_OFFSET * 3600e3).getUTCDay();
}

function fechaCorta(iso) {
  const m = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const p = String(iso || "").split("-");
  return p.length === 3 ? Number(p[2]) + " " + m[Number(p[1]) - 1] : "";
}

// Nombre y apellido: en los avisos que nombran a alguien, porque en el estudio hay nombres repetidos.
function nombreCompleto(rec) {
  const n = rec ? String(rec.getString("name") || "").trim() : "";
  return n || "Alguien";
}

function primerNombre(rec) {
  const n = rec ? rec.getString("name") : "";
  return n ? n.split(" ")[0] : "Alguien";
}

// Dirección creativa y perfil maestro tienen los mismos permisos sobre proyectos y planes.
function esDirector(auth) {
  return !!auth && (auth.getString("role") === "director" || auth.getString("role") === "maestro");
}

// Equipo y rol de una persona. La Dirección creativa tiene un solo cupo; el perfil maestro solo lo da otro maestro.
function validarPersona(app, record, auth, nuevo) {
  const areas = arr(record.getStringSlice("areas"));
  let role = record.getString("role") || "miembro";
  const antes = nuevo ? "" : record.original().getString("role");
  const antesAreas = nuevo ? [] : arr(record.original().getStringSlice("areas"));
  const admin = esDirector(auth);
  const maestro = !!auth && auth.getString("role") === "maestro";

  if (nuevo) {
    if (!areas.length) throw new BadRequestError("Elige el equipo al que perteneces.");
    role = areas.indexOf("direccion") >= 0 ? "director" : "miembro";
  } else {
    // Sumarse a Dirección es pedir el rol de director: solo lo asigna dirección o el perfil maestro.
    if (areas.indexOf("direccion") >= 0 && antesAreas.indexOf("direccion") < 0 && role !== "director") {
      if (!admin) throw new BadRequestError("La Dirección creativa la asigna el director o el perfil maestro.");
      role = "director";
    }
    if (role !== antes) {
      if (!admin) throw new BadRequestError("No puedes cambiar tu rol.");
      if ((role === "maestro" || antes === "maestro") && !maestro) throw new BadRequestError("El perfil maestro solo lo asigna otro perfil maestro.");
    }
  }
  if (role === "director" && antes !== "director") {
    const otros = app.findRecordsByFilter("users", "role = 'director' && id != {:id}", "", 1, 0, { id: record.id || "" });
    if (otros.length) {
      throw new BadRequestError("El cupo de Dirección creativa ya lo ocupa " + otros[0].getString("name") + ". Si cambió, pídele al perfil maestro que lo reasigne.");
    }
  }
  // El área Dirección va siempre con el rol de director.
  let finales = areas.filter((a) => a !== "direccion");
  if (role === "director") finales = ["direccion"].concat(finales);
  record.set("role", role);
  record.set("areas", finales);
}

// opts: { de: quien lo provoca, urgente: suena y aparece aunque la persona esté en "No molestar" }.
function notificar(app, userId, kind, title, body, route, opts) {
  if (!userId) return;
  const n = new Record(app.findCollectionByNameOrId("notificaciones"));
  n.set("user", userId);
  n.set("kind", kind);
  n.set("title", String(title).slice(0, 200));
  n.set("body", String(body || "").slice(0, 600));
  n.set("route", route || "");
  n.set("read", false);
  if (opts && opts.de) n.set("de", opts.de);
  if (opts && opts.urgente) n.set("urgente", true);
  app.save(n);
}

// Aviso provocado por una persona. Urgente = suena aunque esté en "No molestar" (cambios de fecha;
// los mensajes directos de Dirección se marcan en toque()).
function aviso(e, userId, kind, title, body, route, urgente) {
  notificar(e.app, userId, kind, title, body, route, { de: e.auth ? e.auth.id : "", urgente: !!urgente });
}

function registrar(app, byId, kind, title, ref, projectId, to) {
  const a = new Record(app.findCollectionByNameOrId("actividad"));
  a.set("by", byId || "");
  a.set("kind", kind);
  a.set("title", String(title || "").slice(0, 200));
  a.set("ref", ref || "");
  a.set("project", projectId || "");
  a.set("to", to || "");
  app.save(a);
}

// Integrantes que deben dar visto bueno: todos menos quienes están a cargo (dirige y apoyo).
// Si se pasa el plan, solo cuentan quienes tienen entregables asignados en ese plan: quien está en el proyecto
// solo para supervisar, o sin tareas previstas, no tiene que dar visto bueno.
function integrantes(project, app, planId) {
  const cargo = aCargo(project);
  let out = arr(project.getStringSlice("members")).filter((m) => cargo.indexOf(m) < 0);
  if (app && planId) {
    // Con el plan: dan visto bueno quienes tienen entregables asignados en él, menos quien lo armó (al crearlo ya
    // lo está aprobando). Quien dirige o es apoyo sin entregables en el plan no tiene que dar visto bueno.
    let autor = "";
    try { autor = app.findRecordById("planes", planId).getString("createdBy"); } catch (e) { /* sin plan */ }
    const con = [];
    for (const it of arr(app.findRecordsByFilter("plan_items", "plan = {:p}", "", 2000, 0, { p: planId }))) for (const u of arr(it.getStringSlice("assignees"))) if (u && u !== autor && con.indexOf(u) < 0) con.push(u);
    out = con;
  }
  return out;
}
// Quien dirige el proyecto y todos sus apoyos (sin el Director creativo).
function aCargo(project) {
  const out = [project.getString("leader"), project.getString("apoyo")].concat(arr(project.getStringSlice("apoyos")));
  return out.filter((u, i) => u && out.indexOf(u) === i);
}
// Un "ajuste rápido" que se le asigna a otra persona queda esperando su confirmación.
function necesitaConfirmar(r, yo) {
  return r.getString("tamano") === "ajuste" && arr(r.getStringSlice("assignees")).some((u) => u && u !== yo);
}
// Todos los del proyecto para su grupo de chat: integrantes, quien dirige, apoyos y el Director creativo.
function integrantesTodos(app, project) {
  const out = arr(project.getStringSlice("members")).concat(aCargo(project));
  try { for (const d of arr(app.findRecordsByFilter("users", "role = 'director'", "", 10, 0))) out.push(d.id); } catch (e) { /* sin director */ }
  return out.filter((u, i) => u && out.indexOf(u) === i);
}
const estaACargo = (project, uid) => !!uid && aCargo(project).indexOf(uid) >= 0;

// A cargo del proyecto: el Director creativo siempre; además quien lo dirige (obligatorio, otra
// persona) y un apoyo opcional. Ambos quedan como integrantes.
function validarCargo(app, record, nuevo) {
  const leader = record.getString("leader"), apoyo = record.getString("apoyo");
  let apoyos = arr(record.getStringSlice("apoyos"));
  const antes = nuevo ? null : record.original();
  const cambio = nuevo || leader !== antes.getString("leader") || apoyo !== antes.getString("apoyo") || apoyos.join(",") !== arr(antes.getStringSlice("apoyos")).join(",");
  if (!cambio) return;
  if (!leader) throw new BadRequestError("Elige quién dirige el proyecto.");
  const rol = (id) => { try { return app.findRecordById("users", id).getString("role"); } catch (err) { return ""; } };
  if (rol(leader) === "director") throw new BadRequestError("El Director creativo ya está a cargo de todos los proyectos. Elige a otra persona para dirigir este proyecto.");
  for (const u of [apoyo].concat(apoyos)) {
    if (!u) continue;
    if (u === leader) throw new BadRequestError("El apoyo debe ser otra persona, no quien dirige el proyecto.");
    if (rol(u) === "director") throw new BadRequestError("El Director creativo ya está a cargo; el apoyo debe ser otra persona.");
  }
  // Sin repetidos; si el primer apoyo está vacío, sube el siguiente.
  apoyos = apoyos.filter((u, i) => u && u !== apoyo && apoyos.indexOf(u) === i);
  if (!apoyo && apoyos.length) { record.set("apoyo", apoyos[0]); apoyos = apoyos.slice(1); }
  record.set("apoyos", apoyos);
  const members = arr(record.getStringSlice("members"));
  for (const u of aCargo(record)) if (members.indexOf(u) < 0) members.push(u);
  record.set("members", members);
}

function cargarPlan(tx, e) {
  const plan = tx.findRecordById("planes", e.request.pathValue("id"));
  const project = tx.findRecordById("proyectos", plan.getString("project"));
  const lider = estaACargo(project, e.auth.id);
  const director = esDirector(e.auth);
  if (!lider && !director) throw new ForbiddenError("Solo quienes están a cargo del proyecto pueden hacer esto.");
  return { plan, project, lider, director };
}

function borrarVistos(tx, planId) {
  const vistos = arr(tx.findRecordsByFilter("vistos", "plan = {:p}", "", 500, 0, { p: planId }));
  for (const v of vistos) tx.delete(v);
}

// borrador → en_aprobacion: pide el visto bueno a los integrantes.
function enviarPlan(e) {
  let out = {};
  e.app.runInTransaction((tx) => {
    const { plan, project } = cargarPlan(tx, e);
    if (plan.getString("status") !== "borrador") throw new BadRequestError("Este plan ya no está en borrador.");
    const items = tx.findRecordsByFilter("plan_items", "plan = {:p}", "", 1, 0, { p: plan.id });
    if (!items.length) throw new BadRequestError("Agrega al menos un entregable antes de enviar el plan.");
    borrarVistos(tx, plan.id);
    plan.set("status", "en_aprobacion");
    plan.set("sentAt", new Date().toISOString());
    tx.save(plan);
    const ruta = "#proyecto/" + project.id + "/plan";
    const revisan = integrantes(project, tx, plan.id);
    for (const m of revisan) {
      notificar(tx, m, "plan_visto", "Da tu visto bueno al plan de " + project.getString("name"),
        nombreCompleto(e.auth) + " envió la versión " + plan.getInt("version") + " del plan de entregables. Revísala y da tu visto bueno.", ruta);
    }
    registrar(tx, e.auth.id, "plan_sent", "Plan v" + plan.getInt("version"), plan.id, project.id);
    out = { id: plan.id, status: "en_aprobacion", pendientes: revisan.length };
  });
  return e.json(200, out);
}

// en_aprobacion → borrador: el líder lo retira para corregirlo; los vistos buenos se reinician.
function retirarPlan(e) {
  let out = {};
  e.app.runInTransaction((tx) => {
    const { plan } = cargarPlan(tx, e);
    if (plan.getString("status") !== "en_aprobacion") throw new BadRequestError("Este plan no está en aprobación.");
    borrarVistos(tx, plan.id);
    plan.set("status", "borrador");
    plan.set("sentAt", "");
    tx.save(plan);
    out = { id: plan.id, status: "borrador" };
  });
  return e.json(200, out);
}

// en_aprobacion → aprobado: exige el visto bueno de todos los integrantes (el director puede aprobar sin esperar)
// y solo entonces pasa cada entregable al cronograma personal de sus responsables.
function aprobarPlan(e) {
  let out = {};
  e.app.runInTransaction((tx) => {
    const { plan, project, director } = cargarPlan(tx, e);
    if (plan.getString("status") !== "en_aprobacion") throw new BadRequestError("Primero envía el plan a visto bueno.");
    const vistos = arr(tx.findRecordsByFilter("vistos", "plan = {:p}", "", 500, 0, { p: plan.id }));
    const ok = {};
    for (const v of vistos) if (v.getString("verdict") === "ok") ok[v.getString("user")] = true;
    const faltan = integrantes(project, tx, plan.id).filter((m) => !ok[m]);
    if (faltan.length && !director) {
      throw new BadRequestError((faltan.length === 1 ? "Falta 1 visto bueno" : "Faltan " + faltan.length + " vistos buenos") + ". El plan se aprueba cuando todos los integrantes lo acepten.");
    }

    out = { ...pasarPlanACronogramas(tx, plan, project, e.auth.id), sinVisto: faltan.length };
  });
  return e.json(200, out);
}

// Un entregable de una versión nueva del plan conserva la clave del anterior. Si la tarea de esa clave ya se
// terminó antes de que empiece el entregable, era otro trabajo: se deja terminada (sin clave de plan) y el
// entregable tiene su propia tarea nueva. Devuelve true si la soltó.
function soltarSiTerminada(tx, t, it) {
  if (!t || t.getString("status") !== "terminado") return false;
  const hecha = String(t.getString("doneAt") || t.getString("updated") || "").slice(0, 10);
  const ini = it.getString("date");
  if (!ini || !hecha || hecha >= ini) return false;
  t.set("planKey", "");
  tx.saveNoValidate(t);
  return true;
}

// Aprueba el plan: cada entregable pasa al cronograma de sus responsables (las tareas que salieron del plan y nadie
// terminó se quitan), el plan anterior queda reemplazado y se avisa a cada quien.
function pasarPlanACronogramas(tx, plan, project, quien) {
  const e = { auth: { id: quien } };
    const items = arr(tx.findRecordsByFilter("plan_items", "plan = {:p}", "date,order", 2000, 0, { p: plan.id }));
    const previas = arr(tx.findRecordsByFilter("tareas", "project = {:pr} && planKey != ''", "", 5000, 0, { pr: project.id }));
    const porKey = {};
    for (const t of previas) porKey[t.getString("planKey")] = t;
    const tareasCol = tx.findCollectionByNameOrId("tareas");
    const vigentes = {};
    const porPersona = {};
    for (const it of items) {
      const key = it.getString("key");
      vigentes[key] = true;
      let t = porKey[key];
      if (soltarSiTerminada(tx, t, it)) t = null;
      if (!t) {
        t = new Record(tareasCol);
        t.set("status", "pendiente");
        t.set("progress", 0);
        t.set("project", project.id);
        t.set("planKey", key);
      }
      t.set("plan", plan.id);
      t.set("title", it.getString("content"));
      t.set("area", it.getString("area"));
      t.set("kind", it.getString("kind"));
      t.set("tamano", it.getString("tamano") || "normal");
      if (!t.getString("asignadaPor")) t.set("asignadaPor", plan.getString("createdBy") || e.auth.id);
      t.set("start", it.getString("date"));
      t.set("due", it.getString("end") || it.getString("date"));
      t.set("assignees", arr(it.getStringSlice("assignees")));
      t.set("meeting", it.getString("meeting"));
      t.set("updatedBy", e.auth.id);
      tx.save(t);
      for (const u of arr(it.getStringSlice("assignees"))) {
        (porPersona[u] = porPersona[u] || []).push(it);
      }
    }
    // Lo que salió del plan y nadie terminó deja de estar en los cronogramas.
    for (const t of previas) {
      if (!vigentes[t.getString("planKey")] && t.getString("status") !== "terminado") tx.delete(t);
    }
    const anteriores = arr(tx.findRecordsByFilter("planes", "project = {:pr} && status = 'aprobado' && id != {:id}", "", 50, 0, { pr: project.id, id: plan.id }));
    for (const p of anteriores) { p.set("status", "reemplazado"); tx.save(p); }

    plan.set("status", "aprobado");
    plan.set("approvedBy", e.auth.id);
    plan.set("approvedAt", new Date().toISOString());
    tx.save(plan);

    const nombre = project.getString("name");
    const avisados = {};
    for (const u in porPersona) {
      const mios = porPersona[u];
      const primero = mios[0];
      const detalle = mios.length === 1
        ? "«" + primero.getString("content") + "» para el " + fechaCorta(primero.getString("end") || primero.getString("date")) + "."
        : "El primero: «" + primero.getString("content") + "», " + fechaCorta(primero.getString("date")) + ".";
      avisados[u] = true;
      if (u === e.auth.id) continue;
      notificar(tx, u, "plan_aprobado", "Plan aprobado: tienes " + mios.length + (mios.length === 1 ? " entregable" : " entregables") + " en " + nombre,
        detalle + " Ya están en tu cronograma.", "#agenda");
      avisados[u] = true;
    }
    for (const m of arr(project.getStringSlice("members"))) {
      if (!avisados[m] && m !== e.auth.id) {
        notificar(tx, m, "plan_aprobado", "Se aprobó el plan de " + nombre, "Versión " + plan.getInt("version") + ". No tienes entregables asignados en este plan.", "#proyecto/" + project.id + "/plan");
      }
    }
    registrar(tx, e.auth.id, "plan_approved", "Plan v" + plan.getInt("version"), plan.id, project.id);
  return { id: plan.id, status: "aprobado", tareas: items.length };
}

// Cuando todos los que deben dar visto bueno lo dieron, el plan se aprueba solo (antes quedaba esperando a que
// quien dirige tocara "Aprobar"). Devuelve true si lo aprobó.
function aprobarSiCompleto(app, planId) {
  let hecho = false;
  try {
    app.runInTransaction((tx) => {
      const plan = tx.findRecordById("planes", planId);
      if (plan.getString("status") !== "en_aprobacion") return;
      const project = tx.findRecordById("proyectos", plan.getString("project"));
      const ok = {};
      for (const v of arr(tx.findRecordsByFilter("vistos", "plan = {:p}", "", 500, 0, { p: plan.id }))) if (v.getString("verdict") === "ok") ok[v.getString("user")] = true;
      if (integrantes(project, tx, plan.id).some((m) => !ok[m])) return;
      const quien = project.getString("leader") || plan.getString("createdBy") || "";
      pasarPlanACronogramas(tx, plan, project, quien);
      hecho = true;
    });
  } catch (err) {
    console.log("aprobar solo:", err);
    // Si no se pudo (por ejemplo, un responsable está de vacaciones en esas fechas), quien dirige lo sabe.
    try {
      const plan = app.findRecordById("planes", planId);
      const project = app.findRecordById("proyectos", plan.getString("project"));
      const quien = project.getString("leader") || plan.getString("createdBy");
      const msg = String((err && err.message) || err || "").replace(/^Error:\s*/, "").slice(0, 300);
      notificar(app, quien, "plan", "El plan de " + project.getString("name") + " no se pudo aprobar", "Todos dieron visto bueno, pero las tareas no se pudieron crear: " + msg + " Corrígelo en el plan y apruébalo.", "#proyecto/" + project.id + "/plan", { urgente: true });
    } catch (e2) {}
  }
  return hecho;
}


// Revisa un plan aprobado y vuelve a pasar al cronograma los entregables que no tienen su tarea o cuyos
// responsables no coinciden. No toca fechas movidas a mano, el avance ni el estado de las tareas que ya existen, ni avisa a nadie.
function repasarPlan(e) {
  // Cada entregable va por separado: si uno falla, los demás igual pasan y se dice cuál falló y por qué.
  const app = e.app;
  const { plan, project } = cargarPlan(app, e);
  if (plan.getString("status") !== "aprobado") throw new BadRequestError("Solo se revisa un plan aprobado.");
  const items = arr(app.findRecordsByFilter("plan_items", "plan = {:p}", "date,order", 2000, 0, { p: plan.id }));
  const previas = arr(app.findRecordsByFilter("tareas", "project = {:pr} && planKey != ''", "", 5000, 0, { pr: project.id }));
  const porKey = {};
  for (const t of previas) porKey[t.getString("planKey")] = t;
  const col = app.findCollectionByNameOrId("tareas");
  let creadas = 0, arregladas = 0;
  const errores = [];
  for (const it of items) {
    try {
      const key = it.getString("key");
      let t = porKey[key];
      const gente = arr(it.getStringSlice("assignees"));
      const due = it.getString("end") || it.getString("date");
      if (t && t.getString("status") === "terminado") {
        const hecha = String(t.getString("doneAt") || t.getString("updated") || "").slice(0, 10);
        if (it.getString("date") && hecha && hecha < it.getString("date")) {
          t.set("planKey", "");
          app.saveNoValidate(t); // la terminada queda igual, solo deja de estar unida al plan
          t = null;
        }
      }
      if (!t) {
        t = new Record(col);
        t.set("status", "pendiente");
        t.set("progress", 0);
        t.set("project", project.id);
        t.set("planKey", key);
        t.set("title", String(it.getString("content") || "Entregable").slice(0, 200));
        t.set("area", it.getString("area"));
        t.set("kind", it.getString("kind"));
        t.set("tamano", it.getString("tamano") || "normal");
        t.set("asignadaPor", plan.getString("createdBy") || e.auth.id);
        t.set("meeting", it.getString("meeting"));
        t.set("start", it.getString("date"));
        t.set("due", due);
        t.set("plan", plan.id);
        t.set("assignees", gente);
        t.set("updatedBy", e.auth.id);
        try { app.save(t); } catch (err) { app.saveNoValidate(t); }
        porKey[key] = t;
        creadas++;
        continue;
      }
      if (arr(t.getStringSlice("assignees")).slice().sort().join(",") === gente.slice().sort().join(",") && t.getString("plan") === plan.id) continue;
      t.set("plan", plan.id);
      t.set("assignees", gente);
      t.set("updatedBy", e.auth.id);
      try { app.save(t); } catch (err) { app.saveNoValidate(t); }
      arregladas++;
    } catch (err) {
      console.log("repasar plan:", it.getString("content"), err);
      errores.push("«" + it.getString("content") + "»: " + String((err && err.message) || err).replace(/^Error:\s*/, "").slice(0, 160));
    }
  }
  return e.json(200, { creadas, arregladas, total: items.length, errores });
}

// Copia un plan aprobado a un borrador nuevo para cambiarlo; vuelve a pedir visto bueno.
function nuevaVersion(e) {
  let out = {};
  e.app.runInTransaction((tx) => {
    const { plan, project } = cargarPlan(tx, e);
    if (plan.getString("status") !== "aprobado") throw new BadRequestError("Solo se crea una versión nueva a partir del plan aprobado.");
    const abiertos = tx.findRecordsByFilter("planes", "project = {:pr} && (status = 'borrador' || status = 'en_aprobacion')", "", 1, 0, { pr: project.id });
    if (abiertos.length) throw new BadRequestError("Ya hay una versión nueva en preparación.");
    const nuevo = new Record(tx.findCollectionByNameOrId("planes"));
    nuevo.set("project", project.id);
    nuevo.set("version", plan.getInt("version") + 1);
    nuevo.set("status", "borrador");
    nuevo.set("notes", plan.getString("notes"));
    nuevo.set("createdBy", e.auth.id);
    tx.save(nuevo);
    const itemsCol = tx.findCollectionByNameOrId("plan_items");
    const items = arr(tx.findRecordsByFilter("plan_items", "plan = {:p}", "date,order", 2000, 0, { p: plan.id }));
    for (const it of items) {
      const c = new Record(itemsCol);
      c.set("plan", nuevo.id);
      for (const f of ["key", "date", "end", "content", "area", "kind", "meeting", "tamano"]) c.set(f, it.getString(f));
      c.set("assignees", arr(it.getStringSlice("assignees")));
      c.set("order", it.getInt("order"));
      tx.save(c);
    }
    out = { id: nuevo.id, status: "borrador", version: nuevo.getInt("version") };
  });
  return e.json(200, out);
}

function avisarVisto(app, visto, auth) {
  const plan = app.findRecordById("planes", visto.getString("plan"));
  const project = app.findRecordById("proyectos", plan.getString("project"));
  // Le llega a quien dirige el proyecto y a sus apoyos.
  const cargo = aCargo(project);
  const avisar = (title, body) => { for (const u of cargo) notificar(app, u, "plan_visto", title, body, ruta); };
  const ruta = "#proyecto/" + project.id + "/plan";
  const quien = nombreCompleto(auth);
  const nombre = project.getString("name");
  if (visto.getString("verdict") !== "ok") {
    avisar(quien + " pide cambios en el plan de " + nombre, visto.getString("comment"));
    return;
  }
  const vistos = arr(app.findRecordsByFilter("vistos", "plan = {:p} && verdict = 'ok'", "", 500, 0, { p: plan.id }));
  const ok = {};
  for (const v of vistos) ok[v.getString("user")] = true;
  const faltan = integrantes(project, app, plan.id).filter((m) => !ok[m]).length;
  if (faltan) avisar(quien + " dio visto bueno al plan de " + nombre, faltan === 1 ? "Falta 1 persona." : "Faltan " + faltan + " personas.");
  else if (aprobarSiCompleto(app, plan.id)) avisar("Plan de " + nombre + " aprobado", "Todos dieron visto bueno: cada entregable ya está en el cronograma de sus responsables.");
  else avisar("Todos dieron visto bueno: ya puedes aprobar el plan de " + nombre, "Al aprobarlo, cada entregable pasa al cronograma de sus responsables.");
}

// Recordatorios de cada mañana: comités sin reporte, reuniones de hoy y tareas por vencer o vencidas.
function recordatorios(app) {
  const viernes = diaSemana() === 5;
  const h = hoy(0);
  const limite = hoy(viernes ? 3 : 2);
  const eventos = arr(app.findRecordsByFilter("eventos", "date >= {:a} && date <= {:b}", "date", 500, 0, { a: h, b: limite }));
  for (const ev of eventos) {
    const asistentes = arr(ev.getStringSlice("attendees"));
    const cuando = ev.getString("date") === h ? "hoy" : "el " + fechaCorta(ev.getString("date"));
    const hora = ev.getString("time") ? " a las " + ev.getString("time") : "";
    if (ev.getString("kind") === "comite") {
      const hechos = {};
      for (const r of arr(app.findRecordsByFilter("reportes", "event = {:e}", "", 200, 0, { e: ev.id }))) hechos[r.getString("user")] = true;
      for (const u of asistentes) {
        if (!hechos[u]) notificar(app, u, "reporte", "Escribe tu avance para el comité: " + ev.getString("title"),
          "Es " + cuando + hora + ". Cuenta qué hiciste, qué sigue y qué te bloquea, para llegar con todo leído.", "#evento/" + ev.id);
      }
    } else if (ev.getString("date") === h) {
      for (const u of asistentes) notificar(app, u, "evento", "Hoy" + hora + ": " + ev.getString("title"), "", "#evento/" + ev.id);
    }
  }
  const manana = hoy(viernes ? 3 : 1);
  const ayer = hoy(-1);
  const tareas = arr(app.findRecordsByFilter("tareas", "status != 'terminado' && due != '' && due <= {:m} && due >= {:y}", "due", 2000, 0, { m: manana, y: ayer }));
  for (const t of tareas) {
    const due = t.getString("due");
    let titulo = "";
    if (due === ayer) titulo = "Se venció ayer: " + t.getString("title");
    else if (due === h) titulo = "Vence hoy: " + t.getString("title");
    else if (due === manana) titulo = "Vence el " + fechaCorta(due) + ": " + t.getString("title");
    if (!titulo) continue;
    for (const u of arr(t.getStringSlice("assignees"))) notificar(app, u, "vence", titulo, "", "#tarea/" + t.id);
  }
  recordatoriosTramites(app);
}

// Licencias: observaciones por responder en los próximos 3 días y licencias que vencen en 30 días.
function recordatoriosTramites(app) {
  const h = hoy(0);
  const tramites = arr(app.findRecordsByFilter("tramites", "estado = 'observaciones' && fechaLimite != '' && fechaLimite <= {:l}", "fechaLimite", 500, 0, { l: hoy(3) }));
  for (const t of tramites) {
    const p = app.findRecordById("proyectos", t.getString("project"));
    const vencido = t.getString("fechaLimite") < h;
    const titulo = (vencido ? "Venció el plazo de observaciones: " : "Responder observaciones antes del " + fechaCorta(t.getString("fechaLimite")) + ": ") + p.getString("name");
    const destino = {};
    for (const u of [t.getString("responsable")].concat(aCargo(p))) if (u) destino[u] = true;
    for (const u in destino) notificar(app, u, "tramite", titulo, t.getString("entidad") + (t.getString("radicado") ? " · radicado " + t.getString("radicado") : ""), "#proyecto/" + p.id + "/licencias");
  }
  // Una sola vez: exactamente a 30 días del vencimiento de la licencia.
  const vencen = arr(app.findRecordsByFilter("tramites", "estado = 'aprobado' && vigenciaHasta = {:d}", "", 500, 0, { d: hoy(30) }));
  for (const t of vencen) {
    const p = app.findRecordById("proyectos", t.getString("project"));
    const destino = {};
    for (const u of [t.getString("responsable")].concat(aCargo(p))) if (u) destino[u] = true;
    for (const u in destino) notificar(app, u, "tramite", "La licencia de " + p.getString("name") + " vence en 30 días", "Vigente hasta el " + fechaCorta(t.getString("vigenciaHasta")) + ".", "#proyecto/" + p.id + "/licencias");
  }
}

function avisarRevision(e, nueva) {
  const r = e.record;
  const t = e.app.findRecordById("tareas", r.getString("task"));
  const yo = e.auth ? e.auth.id : "";
  const titulo = nueva ? "Revisión nueva: " + r.getString("titulo") : "Comentarios en " + r.getString("titulo");
  for (const u of arr(t.getStringSlice("assignees"))) {
    if (u !== yo) aviso(e, u, "revision", titulo, nombreCompleto(e.auth) + " " + (nueva ? "pidió revisar esta imagen." : "dejó comentarios."), "#revision/" + r.id);
  }
}

function limpiar(app) {
  const corte = new Date(Date.now() - 30 * 864e5).toISOString().replace("T", " ");
  for (const col of ["actividad", "notificaciones"]) {
    const viejos = arr(app.findRecordsByFilter(col, "created < {:c}", "", 2000, 0, { c: corte }));
    for (const r of viejos) app.delete(r);
  }
}


// Ausencias: no se asignan tareas que empiecen o se entreguen mientras la persona no está.
const TIPO_AUSENCIA = { vacaciones: "de vacaciones", incapacidad: "incapacitada", permiso: "de permiso", fuera: "fuera de la oficina", otro: "ausente" };
// ¿La ausencia cubre ese momento? true = sí, "parcial" = ese día se va o llega a cierta hora y la tarea
// no tiene hora, false = no. Primer día con horaDesde: desde esa hora; último día con horaHasta: antes de esa hora.
function cubre(a, fecha, hora) {
  const desde = a.getString("desde"), hasta = a.getString("hasta"), hD = a.getString("horaDesde"), hH = a.getString("horaHasta");
  if (!fecha || fecha < desde || fecha > hasta) return false;
  const limiteIni = fecha === desde && hD, limiteFin = fecha === hasta && hH;
  if (!limiteIni && !limiteFin) return true;
  if (!hora) return "parcial";
  if (limiteIni && hora < hD) return false;
  if (limiteFin && hora >= hH) return false;
  return true;
}
const hora12 = (x) => { if (!x) return ""; const p = x.split(":").map(Number); return ((p[0] % 12) || 12) + ":" + String(p[1]).padStart(2, "0") + (p[0] < 12 ? " am" : " pm"); };
function textoAusencia(a) {
  const d = a.getString("desde"), h = a.getString("hasta"), hD = hora12(a.getString("horaDesde")), hH = hora12(a.getString("horaHasta"));
  if (d === h) return "el " + fechaCorta(d) + (hD && hH ? " de " + hD + " a " + hH : hD ? " desde las " + hD : hH ? " hasta las " + hH : "");
  return "del " + fechaCorta(d) + (hD ? " (desde las " + hD + ")" : "") + " al " + fechaCorta(h) + (hH ? " (hasta las " + hH + ")" : "");
}
function conflictoAusencia(app, userIds, start, due, startTime, dueTime) {
  const momentos = [];
  if (start) momentos.push([start, startTime || ""]);
  if (due && !(due === start && (dueTime || "") === (startTime || ""))) momentos.push([due, dueTime || ""]);
  for (const u of arr(userIds)) {
    for (const m of momentos) {
      const as = arr(app.findRecordsByFilter("ausencias", "user = {:u} && desde <= {:d} && hasta >= {:d}", "desde", 20, 0, { u: u, d: m[0] }));
      for (const a of as) {
        if (cubre(a, m[0], m[1]) !== true) continue; // sin hora en un día parcial: solo aviso en la app
        let nombre = "Esa persona";
        try { nombre = app.findRecordById("users", u).getString("name"); } catch (err) { /* sin nombre */ }
        return nombre + " estará " + (TIPO_AUSENCIA[a.getString("tipo")] || "ausente") + " " + textoAusencia(a) +
          ": no se le pueden asignar tareas que empiecen o se entreguen en ese momento. Cambia la fecha u hora, o asígnala a otra persona.";
      }
    }
  }
  return "";
}

// Muñeco de la oficina: el color de la ropa no se repite entre personas.
function validarMuneco(app, record) {
  const leer = (rec) => { try { const t = rec.getString("muneco"); return t ? JSON.parse(t) : null; } catch (err) { return null; } };
  const m = leer(record);
  if (!m || !m.ropa) return;
  const otros = app.findRecordsByFilter("users", "id != {:id}", "", 500, 0, { id: record.id || "" });
  for (const o of otros) {
    const om = leer(o);
    if (om && om.ropa && String(om.ropa).toLowerCase() === String(m.ropa).toLowerCase()) {
      throw new BadRequestError("Ese color de ropa ya lo tiene " + o.getString("name").split(" ")[0] + ". Elige otro.");
    }
  }
}

// Tocar el hombro: un aviso corto a otra persona, que puede responder "Voy", "En 10 min" o "Ahora no".
function cuerpo(e) {
  const info = e.requestInfo();
  return (info && info.body) || {};
}
function toque(e) {
  const b = cuerpo(e);
  const to = String(b.to || "");
  const msg = String(b.mensaje || "").trim().slice(0, 200);
  if (!to || to === e.auth.id) throw new BadRequestError("Elige a quién tocarle el hombro.");
  let dest = null;
  try { dest = e.app.findRecordById("users", to); } catch (err) { throw new BadRequestError("Esa persona ya no está en el equipo."); }
  const hace = new Date(Date.now() - 20000).toISOString().replace("T", " ");
  const prev = e.app.findRecordsByFilter("notificaciones", "user = {:u} && de = {:d} && kind = 'toque' && created > {:t}", "", 1, 0, { u: to, d: e.auth.id, t: hace });
  if (prev.length) throw new BadRequestError("Ya le tocaste el hombro hace un momento. Espera su respuesta.");
  notificar(e.app, to, "toque", nombreCompleto(e.auth) + " te tocó el hombro", msg || "¿Tienes un momento?", "#oficina", { de: e.auth.id, urgente: esDirector(e.auth) });
  return e.json(200, { ok: true, presencia: dest.getString("presencia") || "disponible" });
}
const RESPUESTAS = { voy: " va para allá", "10": " te busca en 10 minutos", no: " ahora no puede" };
function responderToque(e) {
  const b = cuerpo(e);
  const r = String(b.respuesta || "");
  if (!RESPUESTAS[r]) throw new BadRequestError("Respuesta no válida.");
  let n = null;
  try { n = e.app.findRecordById("notificaciones", String(b.notif || "")); } catch (err) { throw new BadRequestError("Ese aviso ya no existe."); }
  if (n.getString("user") !== e.auth.id || n.getString("kind") !== "toque" || !n.getString("de")) throw new ForbiddenError("Ese aviso no es tuyo.");
  if (n.getString("respuesta")) throw new BadRequestError("Ya respondiste.");
  n.set("respuesta", r);
  n.set("read", true);
  e.app.save(n);
  notificar(e.app, n.getString("de"), "toque_resp", nombreCompleto(e.auth) + RESPUESTAS[r], n.getString("body"), "#oficina", { de: e.auth.id, urgente: esDirector(e.auth) });
  return e.json(200, { ok: true });
}

// Lunes por la mañana: a cada persona, un resumen de su semana (vence, en curso, atrasado, reuniones).
// El aviso también llega por Telegram a quien tenga el bot vinculado. A quien dirige Arquitectura o
// Arquitectura Interior le llega además el resumen de su equipo.
function resumenSemana(app) {
  const lunes = hoy(0), domingo = hoy(6);
  const gente = arr(app.findRecordsByFilter("users", "role != 'maestro' && role != 'pantalla'", "", 500, 0));
  const corto = (t, n) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
  const cuenta = {};
  for (const u of gente) {
    const tareas = arr(app.findRecordsByFilter("tareas", "status != 'terminado' && due != '' && assignees ~ {:u} && ((due <= {:d}) || (start != '' && start <= {:d}))", "due", 500, 0, { u: u.id, d: domingo }));
    const atrasadas = tareas.filter((t) => t.getString("due") < lunes);
    const vencen = tareas.filter((t) => t.getString("due") >= lunes && t.getString("due") <= domingo);
    const enCurso = tareas.filter((t) => t.getString("due") > domingo);
    const reuniones = arr(app.findRecordsByFilter("eventos", "attendees ~ {:u} && date >= {:a} && date <= {:b} && kind != 'entrega'", "date,time", 200, 0, { u: u.id, a: lunes, b: domingo }));
    cuenta[u.id] = { vencen: vencen.length, atrasadas: atrasadas.length };
    if (!vencen.length && !atrasadas.length && !reuniones.length && !enCurso.length) continue;
    const partes = [];
    if (vencen.length) partes.push(vencen.length + (vencen.length === 1 ? " entrega" : " entregas"));
    if (enCurso.length) partes.push(enCurso.length + " en curso");
    if (atrasadas.length) partes.push(atrasadas.length + (atrasadas.length === 1 ? " atrasada" : " atrasadas"));
    if (reuniones.length) partes.push(reuniones.length + (reuniones.length === 1 ? " reunión" : " reuniones"));
    const lineas = [];
    for (const t of vencen.slice(0, 5)) lineas.push("• " + fechaCorta(t.getString("due")) + ": " + corto(t.getString("title"), 60));
    for (const t of enCurso.slice(0, 3)) lineas.push("• Sigue: " + corto(t.getString("title"), 60) + " (hasta " + fechaCorta(t.getString("due")) + ")");
    for (const e of reuniones.slice(0, 4)) lineas.push("• " + fechaCorta(e.getString("date")) + (e.getString("time") ? " " + e.getString("time") : "") + ": " + corto(e.getString("title"), 60));
    lineas.push("En Mi semana puedes exportarla como imagen o PDF.");
    notificar(app, u.id, "semana", "Tu semana: " + partes.join(", "), lineas.join("\n"), "#semana");
  }
  // Quien dirige un área recibe el resumen de su equipo.
  let dirs = {};
  try { const r = app.findFirstRecordByFilter("ajustes", "clave = 'areas'"); dirs = (JSON.parse(r.getString("valor") || "{}").directores) || {}; } catch (e) { dirs = {}; }
  const NOMBRE = { arquitectura: "Arquitectura", interior: "Arquitectura Interior" };
  for (const area of Object.keys(NOMBRE)) {
    const dir = dirs[area];
    if (!dir) continue;
    const equipo = gente.filter((u) => u.id !== dir && u.getStringSlice("areas").indexOf(area) >= 0);
    if (!equipo.length) continue;
    let ent = 0, atr = 0;
    const lineas = [];
    for (const u of equipo) {
      const c = cuenta[u.id] || { vencen: 0, atrasadas: 0 };
      ent += c.vencen; atr += c.atrasadas;
      const aus = arr(app.findRecordsByFilter("ausencias", "user = {:u} && desde <= {:b} && hasta >= {:a}", "desde", 5, 0, { u: u.id, a: lunes, b: domingo }));
      lineas.push("• " + u.getString("name").split(" ")[0] + ": " + c.vencen + " entregas" + (c.atrasadas ? ", " + c.atrasadas + " atrasadas" : "") + (aus.length ? " · ausente " + fechaCorta(aus[0].getString("desde")) + " a " + fechaCorta(aus[0].getString("hasta")) : ""));
    }
    notificar(app, dir, "semana", "Semana de " + NOMBRE[area] + ": " + ent + " entregas" + (atr ? ", " + atr + " atrasadas" : ""), lineas.join("\n"), "#area/" + area);
  }
}

// Cumpleaños: a las 8:15 a. m. se avisa al equipo (menos a quien cumple, que lo celebra al abrir la app).
function cumpleanos(app) {
  const md = hoy(0).slice(5);
  const gente = arr(app.findRecordsByFilter("users", "role != 'maestro' && role != 'pantalla'", "", 500, 0));
  for (const c of gente.filter((u) => u.getString("cumple") === md)) {
    const nombre = c.getString("name").split(" ")[0];
    for (const u of gente) if (u.id !== c.id) notificar(app, u.id, "cumple", "Hoy es el cumpleaños de " + nombre, "Pásale a saludar: tiene globos en su puesto de la oficina.", "#oficina", { de: c.id });
  }
}


// ---- festivos de Colombia y días hábiles (misma lógica que app/src/js/core.js) ----
const FIJOS = [["01-01", "Año Nuevo"], ["05-01", "Día del Trabajo"], ["07-20", "Día de la Independencia"], ["08-07", "Batalla de Boyacá"], ["12-08", "Inmaculada Concepción"], ["12-25", "Navidad"]];
const EMILIANI = [["01-06", "Reyes Magos"], ["03-19", "San José"], ["06-29", "San Pedro y San Pablo"], ["08-15", "Asunción de la Virgen"], ["10-12", "Día de la Raza"], ["11-01", "Todos los Santos"], ["11-11", "Independencia de Cartagena"]];
const isoU = (d) => d.toISOString().slice(0, 10);
const masDias = (d, n) => new Date(d.getTime() + n * 864e5);
function pascua(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, mes - 1, dia));
}
const alLunes = (d) => { const w = d.getUTCDay(); return w === 1 ? d : masDias(d, (8 - w) % 7); };
function festivos(y) {
  const out = {};
  for (const x of FIJOS) out[y + "-" + x[0]] = x[1];
  for (const x of EMILIANI) out[isoU(alLunes(new Date(Date.UTC(y, Number(x[0].slice(0, 2)) - 1, Number(x[0].slice(3))))))] = x[1];
  const p = pascua(y);
  out[isoU(masDias(p, -3))] = "Jueves Santo";
  out[isoU(masDias(p, -2))] = "Viernes Santo";
  out[isoU(alLunes(masDias(p, 39)))] = "Ascensión del Señor";
  out[isoU(alLunes(masDias(p, 60)))] = "Corpus Christi";
  out[isoU(alLunes(masDias(p, 68)))] = "Sagrado Corazón";
  return out;
}
function festivo(iso) { return iso ? festivos(Number(String(iso).slice(0, 4)))[String(iso).slice(0, 10)] || "" : ""; }
function esHabil(iso) { const w = new Date(String(iso).slice(0, 10) + "T00:00:00Z").getUTCDay(); return w !== 0 && w !== 6 && !festivo(iso); }
function habiles(desde, hasta) {
  if (!desde || !hasta) return 0;
  let n = 0;
  for (let d = new Date(desde + "T00:00:00Z"), fin = new Date(hasta + "T00:00:00Z"); d <= fin; d = masDias(d, 1)) if (esHabil(isoU(d))) n++;
  return n;
}


// Premio del ranking: cada mañana, si el período en curso no tiene premio, se les recuerda a
// Administración y Dirección (también les llega por Telegram).
function recordarPremio(app) {
  const ps = arr(app.findRecordsByFilter("premios_semana", "premio != ''", "-created", 1, 0));
  const modo = ps.length ? (ps[0].getString("periodo") || "semana") : "semana";
  const hoyIso = hoy(0);
  const dow = diaSemana(); // 0 domingo
  const lunes = hoy(-((dow + 6) % 7));
  const clave = modo === "mes" ? hoyIso.slice(0, 7) : lunes;
  const ya = app.findRecordsByFilter("premios_semana", "periodo = {:p} && clave = {:c} && premio != ''", "", 1, 0, { p: modo, c: clave });
  if (ya.length) return;
  const gente = arr(app.findRecordsByFilter("users", "role = 'director' || areas ~ 'administracion'", "", 100, 0));
  const cuando = modo === "mes" ? "este mes" : "esta semana";
  for (const u of gente) notificar(app, u.id, "premio", "Falta el premio del ranking de " + cuando, "Ponlo en Inicio o en el ranking: el equipo ve por qué compite.", "#inicio");
}

// Un mensaje de una conversación en la que está quien pregunta (para reaccionar o fijar).
function mensajeDeMiChat(e, id) {
  let m;
  try { m = e.app.findRecordById("mensajes", String(id || "")); } catch (err) { throw new NotFoundError("Ese mensaje ya no existe."); }
  const c = e.app.findRecordById("chats", m.getString("chat"));
  if (c.getStringSlice("miembros").indexOf(e.auth.id) < 0) throw new ForbiddenError("No estás en esa conversación.");
  if (m.getBool("borrado")) throw new BadRequestError("Ese mensaje se borró.");
  return m;
}

module.exports = {
  mensajeDeMiChat,
  aCargo, estaACargo, integrantesTodos, necesitaConfirmar,
  validarCargo, cumpleanos, conflictoAusencia, validarMuneco, aviso, toque, responderToque, resumenSemana,
  avisarRevision, validarPersona, avisarVisto, recordatorios, limpiar,
  DOMINIO, arr, hoy, diaSemana, fechaCorta, primerNombre, nombreCompleto, festivos, festivo, esHabil, habiles, recordarPremio, cubre, esDirector, notificar, registrar, integrantes,
  enviarPlan, retirarPlan, aprobarPlan, repasarPlan, repasarPlan, aprobarSiCompleto, nuevaVersion,
};
