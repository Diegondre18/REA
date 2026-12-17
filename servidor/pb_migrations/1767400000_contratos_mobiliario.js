/// <reference path="../pb_data/types.d.ts" />
// Contrato con el cliente: tercera parte (Mobiliario / Dotación), moneda COP o USD por parte y TRM de cada pago.
// Contratos con proveedores: IVA, retenciones y notas en los pagos.
migrate((app) => {
  const pf = app.findCollectionByNameOrId("proyecto_finanzas");
  if (!pf.fields.getByName("mobiliario")) pf.fields.add(new Field({ name: "mobiliario", type: "json", maxSize: 60000 }));
  app.save(pf);
  const cobros = app.findCollectionByNameOrId("cobros");
  const tipo = cobros.fields.getByName("tipo");
  if (tipo && tipo.values.indexOf("mobiliario") < 0) tipo.values = [...tipo.values, "mobiliario"];
  if (!cobros.fields.getByName("trm")) cobros.fields.add(new Field({ name: "trm", type: "number", min: 0 }));
  app.save(cobros);
  const ct = app.findCollectionByNameOrId("contratos");
  if (!ct.fields.getByName("retenciones")) ct.fields.add(new Field({ name: "retenciones", type: "json", maxSize: 4000 }));
  if (!ct.fields.getByName("conIva")) ct.fields.add(new Field({ name: "conIva", type: "bool" }));
  app.save(ct);
  const pp = app.findCollectionByNameOrId("pagos_proveedor");
  if (!pp.fields.getByName("notas")) pp.fields.add(new Field({ name: "notas", type: "text", max: 2000 }));
  app.save(pp);
}, (app) => {
  const pf = app.findCollectionByNameOrId("proyecto_finanzas"); pf.fields.removeByName("mobiliario"); app.save(pf);
  const cobros = app.findCollectionByNameOrId("cobros"); cobros.fields.removeByName("trm");
  const tipo = cobros.fields.getByName("tipo"); if (tipo) tipo.values = tipo.values.filter((v) => v !== "mobiliario"); app.save(cobros);
  const ct = app.findCollectionByNameOrId("contratos"); ct.fields.removeByName("retenciones"); ct.fields.removeByName("conIva"); app.save(ct);
  const pp = app.findCollectionByNameOrId("pagos_proveedor"); pp.fields.removeByName("notas"); app.save(pp);
});
