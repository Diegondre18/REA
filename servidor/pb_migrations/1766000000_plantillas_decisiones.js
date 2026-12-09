/// <reference path="../pb_data/types.d.ts" />
// Plantillas de proyecto (las llena Gestión en la app) y bitácora de decisiones del cliente.
migrate((app) => {
  const AUTH = "@request.auth.id != ''";
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const users = app.findCollectionByNameOrId("users");
  const proyectos = app.findCollectionByNameOrId("proyectos");
  const eventos = app.findCollectionByNameOrId("eventos");
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];
  app.save(new Collection({
    type: "base", name: "plantillas",
    listRule: AUTH, viewRule: AUTH, createRule: FIN, updateRule: FIN, deleteRule: FIN,
    fields: [
      { name: "nombre", type: "text", required: true, max: 120 },
      { name: "descripcion", type: "text", max: 1000 },
      // [{ fase, contenido, area, kind, desde, hasta }] · desde/hasta en días desde el inicio del proyecto
      { name: "items", type: "json", maxSize: 200000 },
      { name: "activa", type: "bool" },
      { name: "by", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      ...stamps,
    ],
  }));
  app.save(new Collection({
    type: "base", name: "decisiones",
    listRule: AUTH, viewRule: AUTH,
    createRule: AUTH + " && @request.body.by = @request.auth.id",
    updateRule: "(by = @request.auth.id || " + ADMIN + ") && @request.body.by:isset = false",
    deleteRule: "by = @request.auth.id || " + ADMIN,
    fields: [
      { name: "project", type: "relation", required: true, collectionId: proyectos.id, maxSelect: 1, cascadeDelete: true },
      { name: "fecha", type: "text", required: true, max: 10 },
      { name: "tema", type: "text", max: 120 },
      { name: "decision", type: "text", required: true, max: 3000 },
      { name: "fuente", type: "select", maxSelect: 1, values: ["reunion", "correo", "whatsapp", "llamada", "visita", "otro"] },
      { name: "referencia", type: "text", max: 500 },
      { name: "aprobo", type: "text", max: 200 },
      { name: "evento", type: "relation", collectionId: eventos.id, maxSelect: 1, cascadeDelete: false },
      { name: "by", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_decisiones_project ON decisiones (project, fecha)"],
  }));
}, (app) => {
  for (const c of ["plantillas", "decisiones"]) { try { app.delete(app.findCollectionByNameOrId(c)); } catch (e) { /* ya no está */ } }
});
