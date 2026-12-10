/// <reference path="../pb_data/types.d.ts" />
// ReteICA: la tarifa (por mil) se elige de la lista o se escribe; para los clientes, la escrita va aquí.
migrate((app) => {
  const contactos = app.findCollectionByNameOrId("contactos");
  if (!contactos.fields.getByName("icaPorMil")) contactos.fields.add(new Field({ name: "icaPorMil", type: "number", min: 0 }));
  app.save(contactos);
}, (app) => {
  const contactos = app.findCollectionByNameOrId("contactos");
  contactos.fields.removeByName("icaPorMil");
  app.save(contactos);
});
