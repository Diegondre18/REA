/// <reference path="../pb_data/types.d.ts" />
// Salarios por año: «anio» dice de qué año es el salario vigente e «historial» guarda los de años anteriores,
// para que las horas de cada año se cuesten con el salario de ese año.
migrate((app) => {
  const c = app.findCollectionByNameOrId("tarifas");
  if (!c.fields.getByName("anio")) c.fields.add(new Field({ name: "anio", type: "number", min: 0 }));
  if (!c.fields.getByName("historial")) c.fields.add(new Field({ name: "historial", type: "json", maxSize: 50000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("tarifas");
  c.fields.removeByName("anio"); c.fields.removeByName("historial");
  app.save(c);
});
