/// <reference path="../pb_data/types.d.ts" />
// Al cumplirse un hito de obra que tiene pago amarrado, se crea el cobro al cliente (pendiente de facturar)
// y se avisa a Administración, Gestión y a quien dirige el proyecto.
onRecordAfterUpdateSuccess((e) => {
  e.next();
  const h = e.record;
  const antes = h.original();
  if (h.getString("estado") !== "cumplido" || antes.getString("estado") === "cumplido" || h.getString("cobro")) return;
  const lib = require(`${__hooks}/lib.js`);
  try {
    const p = e.app.findRecordById("proyectos", h.getString("proyecto"));
    const valor = h.getFloat("pagoValor"); // la app lo calcula al guardar (porcentaje del contrato de obra)
    if (!(valor > 0)) return;
    const c = new Record(e.app.findCollectionByNameOrId("cobros"));
    c.set("project", p.id);
    c.set("concepto", ("Hito de obra: " + h.getString("nombre")).slice(0, 200));
    c.set("valor", valor);
    c.set("estado", "pendiente");
    c.set("fechaEsperada", lib.hoy(0));
    try { c.set("tipo", "obra"); } catch (err) { /* campo opcional */ }
    c.set("notas", "Creado al marcar cumplido el hito el " + lib.fechaCorta(lib.hoy(0)) + ".");
    e.app.save(c);
    h.set("cobro", c.id);
    if (!h.getString("fechaReal")) h.set("fechaReal", lib.hoy(0));
    e.app.saveNoValidate(h);
    const nombreP = (p.getString("code") ? p.getString("code") + " · " : "") + p.getString("name");
    const avisar = {};
    for (const u of e.app.findRecordsByFilter("users", "role = 'director' || areas ~ 'administracion' || areas ~ 'gestion'", "", 50, 0)) avisar[u.id] = true;
    if (p.getString("leader")) avisar[p.getString("leader")] = true;
    for (const uid of Object.keys(avisar)) {
      if (e.auth && uid === e.auth.id) continue;
      lib.notificar(e.app, uid, "cobro", "Hito cumplido en " + nombreP + ": hay que cobrar", "«" + h.getString("nombre") + "» se cumplió. Se creó el cobro por $" + String(Math.round(valor)).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " pendiente de facturar.", "#proyecto/" + p.id + "/finanzas", { de: e.auth ? e.auth.id : "" });
    }
  } catch (err) { console.log("hito:", err.message); }
}, "hitos");
