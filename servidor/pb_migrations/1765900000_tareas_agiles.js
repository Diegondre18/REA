/// <reference path="../pb_data/types.d.ts" />
// Tareas ágiles: lista de pasos dentro de cada tarea y comentarios con @menciones.
migrate((app) => {
  const tareas = app.findCollectionByNameOrId("tareas");
  tareas.fields.add(new Field({ name: "checklist", type: "json", maxSize: 20000 }));
  app.save(tareas);
  const users = app.findCollectionByNameOrId("users");
  const AUTH = "@request.auth.id != ''";
  app.save(new Collection({
    type: "base", name: "comentarios",
    listRule: AUTH, viewRule: AUTH,
    createRule: AUTH + " && @request.body.user = @request.auth.id",
    updateRule: "user = @request.auth.id && @request.body.user:isset = false && @request.body.task:isset = false",
    deleteRule: "user = @request.auth.id",
    fields: [
      { name: "task", type: "relation", required: true, collectionId: tareas.id, maxSelect: 1, cascadeDelete: true },
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "texto", type: "text", required: true, max: 4000 },
      { name: "menciones", type: "relation", collectionId: users.id, maxSelect: 30 },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_comentarios_task ON comentarios (task, created)"],
  }));
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("comentarios")); } catch (e) { /* ya no está */ }
  const tareas = app.findCollectionByNameOrId("tareas");
  tareas.fields.removeByName("checklist");
  app.save(tareas);
});
