/// <reference path="../pb_data/types.d.ts" />
// Clave de Miro guardada en el servidor (una sola fila). Sin reglas: nadie la lee desde la app.
migrate((app) => {
  app.save(new Collection({
    type: "base", name: "miro_config",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "token", type: "text", max: 2000 },
      { name: "por", type: "text", max: 40 },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  }));
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("miro_config")); } catch (e) { /* no estaba */ }
});
