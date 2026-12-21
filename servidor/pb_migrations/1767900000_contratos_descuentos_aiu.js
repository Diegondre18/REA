/// <reference path="../pb_data/types.d.ts" />
// Contratos con proveedores: descuentos (incumplimientos, labores no ejecutadas) y cómo cobra el proveedor:
// sin IVA, con IVA o con AIU (administración, imprevistos y utilidad en %, con IVA sobre la utilidad).
migrate((app) => {
  const c = app.findCollectionByNameOrId("contratos");
  if (!c.fields.getByName("descuentos")) c.fields.add(new Field({ name: "descuentos", type: "json", maxSize: 20000 }));
  if (!c.fields.getByName("modoImp")) c.fields.add(new Field({ name: "modoImp", type: "text", max: 10 }));
  if (!c.fields.getByName("aiu")) c.fields.add(new Field({ name: "aiu", type: "json", maxSize: 2000 }));
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("contratos");
  c.fields.removeByName("descuentos"); c.fields.removeByName("modoImp"); c.fields.removeByName("aiu");
  app.save(c);
});
