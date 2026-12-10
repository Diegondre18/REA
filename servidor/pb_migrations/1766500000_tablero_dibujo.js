/// <reference path="../pb_data/types.d.ts" />
// Tablero libre: trazos a mano alzada, líneas, flechas, formas, iconos y anotaciones.
// La geometría y el estilo de cada uno van en «forma» (json).
const NUEVOS = ["trazo", "linea", "flecha", "forma", "icono", "anotacion"];
migrate((app) => {
  const c = app.findCollectionByNameOrId("libreta_items");
  const tipo = c.fields.getByName("tipo");
  tipo.values = [...tipo.values.filter((v) => !NUEVOS.includes(v)), ...NUEVOS];
  if (!c.fields.getByName("forma")) c.fields.add(new Field({ name: "forma", type: "json", maxSize: 400000 }));
  app.save(c);
}, (app) => {
  app.db().newQuery("DELETE FROM libreta_items WHERE tipo IN ('trazo','linea','flecha','forma','icono','anotacion')").execute();
  const c = app.findCollectionByNameOrId("libreta_items");
  const tipo = c.fields.getByName("tipo");
  tipo.values = tipo.values.filter((v) => !NUEVOS.includes(v));
  c.fields.removeByName("forma");
  app.save(c);
});
