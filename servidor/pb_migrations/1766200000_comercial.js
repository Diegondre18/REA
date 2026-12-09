/// <reference path="../pb_data/types.d.ts" />
// Embudo comercial: prospectos y propuestas de honorarios, hasta ganarse (y volverse proyecto) o perderse (con motivo).
migrate((app) => {
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const VER = "(" + FIN + " || (@request.auth.id != '' && responsable = @request.auth.id))";
  const users = app.findCollectionByNameOrId("users");
  const contactos = app.findCollectionByNameOrId("contactos");
  const proyectos = app.findCollectionByNameOrId("proyectos");
  app.save(new Collection({
    type: "base", name: "oportunidades",
    listRule: VER, viewRule: VER, createRule: FIN, updateRule: VER, deleteRule: FIN,
    fields: [
      { name: "nombre", type: "text", required: true, max: 200 },
      { name: "cliente", type: "relation", collectionId: contactos.id, maxSelect: 1, cascadeDelete: false },
      { name: "clienteNombre", type: "text", max: 200 },
      { name: "contacto", type: "text", max: 300 },
      { name: "origen", type: "select", maxSelect: 1, values: ["referido", "cliente_anterior", "redes", "web", "concurso", "aliado", "otro"] },
      { name: "tipo", type: "select", maxSelect: 1, values: ["diseno", "obra", "ambos"] },
      { name: "ubicacion", type: "text", max: 200 },
      { name: "area", type: "number", min: 0 },
      { name: "etapa", type: "select", required: true, maxSelect: 1, values: ["prospecto", "reunion", "propuesta", "negociacion", "ganada", "perdida"] },
      { name: "valor", type: "number", min: 0 },
      { name: "probabilidad", type: "number", min: 0, max: 100 },
      { name: "fechaEtapa", type: "text", max: 10 },
      { name: "fechaPropuesta", type: "text", max: 10 },
      { name: "fechaCierre", type: "text", max: 10 },
      { name: "motivo", type: "select", maxSelect: 1, values: ["precio", "tiempos", "alcance", "otro_estudio", "sin_respuesta", "desistio", "otro"] },
      { name: "motivoNota", type: "text", max: 1000 },
      { name: "responsable", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "propuesta", type: "json", maxSize: 100000 },
      { name: "numero", type: "number" },
      { name: "proyecto", type: "relation", collectionId: proyectos.id, maxSelect: 1, cascadeDelete: false },
      { name: "notas", type: "text", max: 5000 },
      { name: "by", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
  }));
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("oportunidades")); } catch (e) { /* ya no está */ }
});
