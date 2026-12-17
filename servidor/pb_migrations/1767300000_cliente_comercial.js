/// <reference path="../pb_data/types.d.ts" />
// Clientes: razón social («nombre») y nombre comercial, como lo conoce el estudio (p. ej. «Mejía Villegas»).
migrate((app) => {
  const c = app.findCollectionByNameOrId("contactos");
  if (!c.fields.getByName("comercial")) c.fields.add(new Field({ name: "comercial", type: "text", max: 200 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("contactos");
  c.fields.removeByName("comercial");
  app.save(c);
});
