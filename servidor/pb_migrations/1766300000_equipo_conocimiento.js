/// <reference path="../pb_data/types.d.ts" />
// Bloque 8: base de conocimiento de LAP, encuesta de cierre de proyecto y onboarding de personas nuevas.
migrate((app) => {
  const AUTH = "@request.auth.id != ''";
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const users = app.findCollectionByNameOrId("users");
  const proyectos = app.findCollectionByNameOrId("proyectos");
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];

  // Normas, detalles constructivos, proveedores recomendados, lecciones aprendidas… Todos leen y aportan.
  app.save(new Collection({
    type: "base", name: "conocimiento",
    listRule: AUTH, viewRule: AUTH,
    createRule: AUTH + " && @request.body.by = @request.auth.id",
    updateRule: "(by = @request.auth.id || " + FIN + ") && @request.body.by:isset = false",
    deleteRule: "by = @request.auth.id || " + FIN,
    fields: [
      { name: "titulo", type: "text", required: true, max: 200 },
      { name: "categoria", type: "select", required: true, maxSelect: 1, values: ["normas", "detalles", "proveedores", "lecciones", "procesos", "dibujo", "software", "otro"] },
      { name: "contenido", type: "text", max: 30000 },
      { name: "etiquetas", type: "text", max: 300 },
      { name: "ruta", type: "text", max: 1000 },
      { name: "enlace", type: "text", max: 1000 },
      { name: "proyecto", type: "relation", collectionId: proyectos.id, maxSelect: 1, cascadeDelete: false },
      { name: "fijado", type: "bool" },
      { name: "by", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      ...stamps,
    ],
  }));

  // Una respuesta por persona y proyecto. La ve quien la escribe, quien dirige el proyecto y Gestión.
  const VER = "user = @request.auth.id || proyecto.leader = @request.auth.id || " + FIN;
  app.save(new Collection({
    type: "base", name: "encuestas_cierre",
    listRule: VER, viewRule: VER,
    createRule: AUTH + " && @request.body.user = @request.auth.id",
    updateRule: "user = @request.auth.id && @request.body.user:isset = false",
    deleteRule: "user = @request.auth.id || " + ADMIN,
    fields: [
      { name: "proyecto", type: "relation", required: true, collectionId: proyectos.id, maxSelect: 1, cascadeDelete: true },
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "nota", type: "number", min: 1, max: 5 },
      { name: "cliente", type: "number", min: 1, max: 5 },
      { name: "bien", type: "text", max: 3000 },
      { name: "mal", type: "text", max: 3000 },
      { name: "mejorar", type: "text", max: 3000 },
      ...stamps,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_encuesta_unica ON encuestas_cierre (proyecto, user)"],
  }));

  // Lista guiada de la primera semana. El registro con plantilla = true guarda los pasos de LAP;
  // los demás son el avance de cada persona nueva.
  app.save(new Collection({
    type: "base", name: "onboarding",
    listRule: "plantilla = true || user = @request.auth.id || " + FIN,
    viewRule: "plantilla = true || user = @request.auth.id || " + FIN,
    createRule: FIN, deleteRule: FIN,
    updateRule: "(user = @request.auth.id && @request.body.user:isset = false && @request.body.plantilla:isset = false) || " + FIN,
    fields: [
      { name: "plantilla", type: "bool" },
      { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "pasos", type: "json", maxSize: 200000 },
      { name: "padrino", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "inicio", type: "text", max: 10 },
      { name: "completado", type: "text", max: 10 },
      { name: "by", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      ...stamps,
    ],
  }));
}, (app) => {
  for (const c of ["onboarding", "encuestas_cierre", "conocimiento"]) {
    try { app.delete(app.findCollectionByNameOrId(c)); } catch (e) { /* ya no está */ }
  }
});
