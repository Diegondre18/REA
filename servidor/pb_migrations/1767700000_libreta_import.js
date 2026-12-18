/// <reference path="../pb_data/types.d.ts" />
// Libretas importadas de Miro: diagnóstico de la importación (posición y tamaño de cada elemento, sin textos).
migrate((app) => {
  const c = app.findCollectionByNameOrId("libretas");
  if (!c.fields.getByName("importInfo")) c.fields.add(new Field({ name: "importInfo", type: "json", maxSize: 5000000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("libretas"); c.fields.removeByName("importInfo"); app.save(c);
});
