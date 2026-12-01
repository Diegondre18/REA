/// <reference path="../pb_data/types.d.ts" />
// Carpeta (o enlace) de las fotos finales del proyecto: la revisa el agente Cierre.
migrate((app) => {
  const p = app.findCollectionByNameOrId("proyectos");
  p.fields.add(new Field({ name: "fotosFinales", type: "text", max: 1000 }));
  app.save(p);
}, (app) => {
  const p = app.findCollectionByNameOrId("proyectos");
  p.fields.removeByName("fotosFinales");
  app.save(p);
});
