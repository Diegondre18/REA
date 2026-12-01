/// <reference path="../pb_data/types.d.ts" />
// Tamaño de cada tarea (ajuste rápido, normal o grande), razón cuando es para el mismo día, confirmación del ajuste
// rápido por quien lo hace, reclasificación automática y quién la asignó. También el tamaño en el plan.
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const tareas = app.findCollectionByNameOrId("tareas");
  tareas.fields.add(new Field({ name: "tamano", type: "select", maxSelect: 1, values: ["ajuste", "normal", "grande"] }));
  tareas.fields.add(new Field({ name: "urgencia", type: "text", max: 300 }));
  tareas.fields.add(new Field({ name: "confirmacion", type: "select", maxSelect: 1, values: ["pendiente", "ok", "rechazada"] }));
  tareas.fields.add(new Field({ name: "reclasificada", type: "bool" }));
  tareas.fields.add(new Field({ name: "asignadaPor", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false }));
  app.save(tareas);
  const items = app.findCollectionByNameOrId("plan_items");
  items.fields.add(new Field({ name: "tamano", type: "select", maxSelect: 1, values: ["ajuste", "normal", "grande"] }));
  app.save(items);
}, (app) => {
  const items = app.findCollectionByNameOrId("plan_items");
  items.fields.removeByName("tamano");
  app.save(items);
  const tareas = app.findCollectionByNameOrId("tareas");
  for (const n of ["tamano", "urgencia", "confirmacion", "reclasificada", "asignadaPor"]) tareas.fields.removeByName(n);
  app.save(tareas);
});
