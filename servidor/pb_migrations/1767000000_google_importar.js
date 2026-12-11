/// <reference path="../pb_data/types.d.ts" />
// Google Calendar → Cerebro: las reuniones que ya están en Google también entran al Cerebro.
// gUid: identificador común de la reunión en los calendarios de todos los invitados (evita duplicados).
// gOrg: "" = nació en el Cerebro · "si" = vino de Google y la organiza quien la trajo · "no" = vino de Google y la organiza otra persona.
migrate((app) => {
  const ev = app.findCollectionByNameOrId("eventos");
  ev.fields.add(new TextField({ name: "gUid", max: 400 }));
  ev.fields.add(new TextField({ name: "gOrg", max: 4 }));
  app.save(ev);
  const gc = app.findCollectionByNameOrId("google_cuentas");
  gc.fields.add(new TextField({ name: "importAt", max: 40 }));
  app.save(gc);
}, (app) => {
  const ev = app.findCollectionByNameOrId("eventos");
  for (const f of ["gUid", "gOrg"]) ev.fields.removeByName(f);
  app.save(ev);
  const gc = app.findCollectionByNameOrId("google_cuentas");
  gc.fields.removeByName("importAt");
  app.save(gc);
});
