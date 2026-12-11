/// <reference path="../pb_data/types.d.ts" />
// Google Calendar: la configuración de la app de Google (solo el servidor la ve), la cuenta de Google de cada
// persona (tokens solo en el servidor) y, en cada reunión, su evento en Google.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  app.save(new Collection({
    type: "base", name: "google_config",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "clientId", type: "text", max: 300 },
      { name: "clientSecret", type: "text", max: 300 },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  }));
  app.save(new Collection({
    type: "base", name: "google_cuentas",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "email", type: "text", max: 200 },
      { name: "refresh", type: "text", max: 2000 },
      { name: "access", type: "text", max: 4000 },
      { name: "expira", type: "number" },
      { name: "pullAt", type: "text", max: 40 },
      { name: "error", type: "text", max: 300 },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_google_cuentas_user ON google_cuentas (user)"],
  }));
  const ev = app.findCollectionByNameOrId("eventos");
  ev.fields.add(new TextField({ name: "gId", max: 300 }));
  ev.fields.add(new TextField({ name: "gOwner", max: 30 }));
  ev.fields.add(new TextField({ name: "gHash", max: 64 }));
  ev.fields.add(new TextField({ name: "gEstado", max: 300 }));
  app.save(ev);
}, (app) => {
  for (const c of ["google_cuentas", "google_config"]) { try { app.delete(app.findCollectionByNameOrId(c)); } catch (e) { /* ya no está */ } }
  const ev = app.findCollectionByNameOrId("eventos");
  for (const f of ["gId", "gOwner", "gHash", "gEstado"]) ev.fields.removeByName(f);
  app.save(ev);
});
