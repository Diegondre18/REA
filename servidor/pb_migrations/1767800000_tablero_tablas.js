/// <reference path="../pb_data/types.d.ts" />
// Tablero: tablas editables (filas, columnas, texto e imagen en cada celda). Las imágenes de las celdas van en «archivos».
migrate((app) => {
  const c = app.findCollectionByNameOrId("libreta_items");
  const tipo = c.fields.getByName("tipo");
  if (tipo.values.indexOf("tabla") < 0) tipo.values = [...tipo.values, "tabla"];
  if (!c.fields.getByName("archivos")) c.fields.add(new Field({ name: "archivos", type: "file", maxSelect: 500, maxSize: 15 * 1024 * 1024,
    mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"], thumbs: ["480x0"] }));
  app.save(c);
}, (app) => {
  app.db().newQuery("DELETE FROM libreta_items WHERE tipo = 'tabla'").execute();
  const c = app.findCollectionByNameOrId("libreta_items");
  const tipo = c.fields.getByName("tipo"); tipo.values = tipo.values.filter((v) => v !== "tabla");
  c.fields.removeByName("archivos");
  app.save(c);
});
