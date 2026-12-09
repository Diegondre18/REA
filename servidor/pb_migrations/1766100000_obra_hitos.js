/// <reference path="../pb_data/types.d.ts" />
// Obra: hitos del cronograma (con el cobro que dispara cada uno) y cotizaciones de proveedores para comparar.
migrate((app) => {
  const ADMIN = "(@request.auth.role = 'director' || @request.auth.role = 'maestro')";
  const FIN = "(" + ADMIN + " || @request.auth.areas ~ 'administracion' || @request.auth.areas ~ 'gestion')";
  const LEADS = "proyecto.leader = @request.auth.id || proyecto.apoyo = @request.auth.id";
  const VER = "(" + FIN + " || " + LEADS + ")";
  const AUTH = "@request.auth.id != ''";
  const proyectos = app.findCollectionByNameOrId("proyectos");
  const users = app.findCollectionByNameOrId("users");
  const contactos = app.findCollectionByNameOrId("contactos");
  const cobros = app.findCollectionByNameOrId("cobros");
  const proyecto = { name: "proyecto", type: "relation", required: true, collectionId: proyectos.id, maxSelect: 1, cascadeDelete: true };
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];
  // El equipo ve los hitos; los manejan quienes están a cargo y Gestión. El valor del cobro solo se muestra a quien ve finanzas.
  app.save(new Collection({
    type: "base", name: "hitos",
    listRule: AUTH, viewRule: AUTH, createRule: VER, updateRule: VER, deleteRule: VER,
    fields: [
      proyecto,
      { name: "nombre", type: "text", required: true, max: 200 },
      { name: "inicio", type: "text", max: 10 },
      { name: "fecha", type: "text", required: true, max: 10 },
      { name: "peso", type: "number", min: 0, max: 100 },
      { name: "estado", type: "select", required: true, maxSelect: 1, values: ["pendiente", "en_curso", "cumplido"] },
      { name: "fechaReal", type: "text", max: 10 },
      { name: "pagoPct", type: "number", min: 0, max: 100 },
      { name: "pagoValor", type: "number", min: 0 },
      { name: "cobro", type: "relation", collectionId: cobros.id, maxSelect: 1, cascadeDelete: false },
      { name: "orden", type: "number" },
      { name: "notas", type: "text", max: 1000 },
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_hitos_proyecto ON hitos (proyecto, fecha)"],
  }));
  app.save(new Collection({
    type: "base", name: "cotizaciones",
    listRule: VER, viewRule: VER, createRule: VER, updateRule: VER, deleteRule: VER,
    fields: [
      proyecto,
      { name: "grupo", type: "text", required: true, max: 200 }, // qué se cotiza: "Carpintería de cocina"
      { name: "capitulo", type: "text", max: 200 },
      { name: "proveedor", type: "relation", collectionId: contactos.id, maxSelect: 1, cascadeDelete: false },
      { name: "proveedorNombre", type: "text", required: true, max: 200 },
      { name: "valor", type: "number", required: true, min: 0 },
      { name: "iva", type: "bool" },
      { name: "plazo", type: "number", min: 0 },
      { name: "fecha", type: "text", max: 10 },
      { name: "validez", type: "text", max: 10 },
      { name: "incluye", type: "text", max: 2000 },
      { name: "ruta", type: "text", max: 1000 },
      { name: "estado", type: "select", maxSelect: 1, values: ["recibida", "elegida", "descartada"] },
      { name: "by", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_cotiz_proyecto ON cotizaciones (proyecto, grupo)"],
  }));
}, (app) => {
  for (const c of ["hitos", "cotizaciones"]) { try { app.delete(app.findCollectionByNameOrId(c)); } catch (e) { /* ya no está */ } }
});
