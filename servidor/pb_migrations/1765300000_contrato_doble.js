/// <reference path="../pb_data/types.d.ts" />
// Contrato con el cliente por diseño Y por obra a la vez (cada uno con su empresa, adicionales y retenciones, y la
// opción de pago en efectivo, sin IVA ni retenciones), y cobros marcados como de diseño o de obra.
migrate((app) => {
  const pf = app.findCollectionByNameOrId("proyecto_finanzas");
  pf.fields.add(new Field({ name: "diseno", type: "json", maxSize: 60000 }));
  pf.fields.add(new Field({ name: "obra", type: "json", maxSize: 60000 }));
  app.save(pf);
  // Lo que ya estaba (un solo tipo) pasa a su parte.
  for (const r of app.findRecordsByFilter("proyecto_finanzas", "tipoContrato != ''", "", 5000, 0)) {
    let ret = null, ad = [];
    try { ret = JSON.parse(r.getString("retenciones") || "null"); } catch (e) { ret = null; }
    try { ad = JSON.parse(r.getString("adicionalesCliente") || "[]") || []; } catch (e) { ad = []; }
    const base = { activo: true, entidad: r.getString("entidad") || "lap", adicionales: ad, retenciones: ret };
    if (r.getString("tipoContrato") === "obra") {
      r.set("obra", { ...base, costoDirecto: r.getFloat("costoDirecto"), pctAdmin: r.getFloat("pctAdmin"), pctImprevistos: r.getFloat("pctImprevistos"), pctUtilidad: r.getFloat("pctUtilidad") });
    } else {
      r.set("diseno", { ...base, valor: r.getFloat("valorDiseno") });
    }
    app.save(r);
  }
  const cobros = app.findCollectionByNameOrId("cobros");
  cobros.fields.add(new Field({ name: "tipo", type: "select", maxSelect: 1, values: ["diseno", "obra"] }));
  app.save(cobros);
}, (app) => {
  const cobros = app.findCollectionByNameOrId("cobros");
  cobros.fields.removeByName("tipo");
  app.save(cobros);
  const pf = app.findCollectionByNameOrId("proyecto_finanzas");
  pf.fields.removeByName("diseno"); pf.fields.removeByName("obra");
  app.save(pf);
});
