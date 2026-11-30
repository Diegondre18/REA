/// <reference path="../pb_data/types.d.ts" />
// Chat interno: conversaciones 1 a 1, grupos que crea cada quien y el grupo de un proyecto (se crea solo cuando
// alguien del proyecto lo pide). Cada conversación y sus mensajes solo los ven sus integrantes: nadie más, ni
// Dirección. Los mensajes se pueden editar y borrar (quedan como "mensaje eliminado").
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  const proyectos = app.findCollectionByNameOrId("proyectos");
  const MIO = "miembros.id ?= @request.auth.id";
  const chats = new Collection({
    type: "base", name: "chats",
    listRule: MIO, viewRule: MIO,
    createRule: "@request.auth.id != '' && @request.body.creadoPor = @request.auth.id",
    // Se puede cambiar el nombre y los integrantes de un grupo; una conversación 1 a 1 no cambia de integrantes.
    updateRule: MIO + " && @request.body.creadoPor:isset = false && @request.body.tipo:isset = false && @request.body.clave:isset = false && @request.body.proyecto:isset = false && (tipo != 'directo' || @request.body.miembros:isset = false)",
    deleteRule: "creadoPor = @request.auth.id && tipo = 'grupo'",
    fields: [
      { name: "tipo", type: "select", required: true, maxSelect: 1, values: ["directo", "grupo", "proyecto"] },
      { name: "nombre", type: "text", max: 120 },
      { name: "miembros", type: "relation", collectionId: users.id, maxSelect: 200, cascadeDelete: false },
      { name: "proyecto", type: "relation", collectionId: proyectos.id, maxSelect: 1, cascadeDelete: true },
      { name: "creadoPor", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "clave", type: "text", max: 60 }, // "a_b" en 1 a 1 y "p_<proyecto>" en el del proyecto: evita duplicados
      { name: "ultimo", type: "text", max: 200 },
      { name: "ultimoAt", type: "text", max: 40 },
      { name: "ultimoAutor", type: "text", max: 20 },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_chats_clave ON chats (clave) WHERE clave != ''"],
  });
  app.save(chats);
  const DEL_CHAT = "chat.miembros.id ?= @request.auth.id";
  app.save(new Collection({
    type: "base", name: "mensajes",
    listRule: DEL_CHAT, viewRule: DEL_CHAT,
    createRule: DEL_CHAT + " && @request.body.autor = @request.auth.id",
    updateRule: "autor = @request.auth.id && @request.body.chat:isset = false && @request.body.autor:isset = false",
    deleteRule: null,
    fields: [
      { name: "chat", type: "relation", required: true, collectionId: chats.id, maxSelect: 1, cascadeDelete: true },
      { name: "autor", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "texto", type: "text", max: 4000 },
      { name: "adjunto", type: "file", maxSelect: 1, maxSize: 25 * 1024 * 1024, protected: true },
      { name: "enlace", type: "json", maxSize: 2000 }, // { tipo: "tarea" | "proyecto" | "evento", id }
      { name: "editado", type: "bool" },
      { name: "borrado", type: "bool" },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_mensajes_chat ON mensajes (chat, created)"],
  }));
  app.save(new Collection({
    type: "base", name: "chat_lecturas",
    listRule: DEL_CHAT, viewRule: DEL_CHAT,
    createRule: "@request.body.user = @request.auth.id && " + DEL_CHAT,
    updateRule: "user = @request.auth.id && @request.body.user:isset = false && @request.body.chat:isset = false",
    deleteRule: "user = @request.auth.id",
    fields: [
      { name: "chat", type: "relation", required: true, collectionId: chats.id, maxSelect: 1, cascadeDelete: true },
      { name: "user", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "at", type: "text", max: 40 },        // hasta cuándo leyó
      { name: "escribe", type: "text", max: 40 },   // última vez que estaba escribiendo
    ],
    indexes: ["CREATE UNIQUE INDEX idx_chat_lecturas ON chat_lecturas (chat, user)"],
  }));
}, (app) => {
  for (const n of ["chat_lecturas", "mensajes", "chats"]) { try { app.delete(app.findCollectionByNameOrId(n)); } catch (e) { /* ya no está */ } }
});
