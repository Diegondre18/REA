/// <reference path="../pb_data/types.d.ts" />
// Fase «Liquidación» entre Obra y Cerrado: el proyecto ya se entregó y se están cerrando cuentas.
migrate((app) => {
  const p = app.findCollectionByNameOrId("proyectos");
  const f = p.fields.getByName("phase");
  f.values = ["anteproyecto", "basico", "ejecucion", "licencia", "obra", "liquidacion", "cerrado"];
  app.save(p);
}, (app) => {
  app.db().newQuery("UPDATE proyectos SET phase = 'cerrado' WHERE phase = 'liquidacion'").execute();
  const p = app.findCollectionByNameOrId("proyectos");
  p.fields.getByName("phase").values = ["anteproyecto", "basico", "ejecucion", "licencia", "obra", "cerrado"];
  app.save(p);
});
