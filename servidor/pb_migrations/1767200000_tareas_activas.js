/// <reference path="../pb_data/types.d.ts" />
// Varias tareas a la vez: ▶ Empezar en más de una tarea; el tiempo se reparte entre ellas.
// `taskId` sigue siendo la primera de la lista (para la Oficina, el equipo y versiones anteriores).
migrate((app) => {
  const c = app.findCollectionByNameOrId("users");
  if (!c.fields.getByName("tareasActivas")) c.fields.add(new JSONField({ name: "tareasActivas", maxSize: 4000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("users");
  c.fields.removeByName("tareasActivas");
  app.save(c);
});
