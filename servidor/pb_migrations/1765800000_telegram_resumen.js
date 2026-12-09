/// <reference path="../pb_data/types.d.ts" />
// Resumen de la mañana por Telegram: cada quien puede apagarlo (sinResumen).
migrate((app) => {
  const c = app.findCollectionByNameOrId("telegram");
  c.fields.add(new Field({ name: "sinResumen", type: "bool" }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("telegram");
  c.fields.removeByName("sinResumen");
  app.save(c);
});
