/// <reference path="../pb_data/types.d.ts" />
// Directores de área (Arquitectura y Arquitectura Interior): los eligen Dirección, Gestión o Administración.
migrate((app) => {
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const c = app.findCollectionByNameOrId("ajustes");
  c.createRule = ADMIN + " || (" + FIN + " && (@request.body.clave = 'gestion' || @request.body.clave = 'areas'))";
  c.updateRule = ADMIN + " || (" + FIN + " && (clave = 'gestion' || clave = 'areas'))";
  app.save(c);
}, (app) => {
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const c = app.findCollectionByNameOrId("ajustes");
  c.createRule = ADMIN + " || (" + FIN + " && @request.body.clave = 'gestion')";
  c.updateRule = ADMIN + " || (" + FIN + " && clave = 'gestion')";
  app.save(c);
});
