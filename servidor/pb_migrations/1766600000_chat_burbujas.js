/// <reference path="../pb_data/types.d.ts" />
// Chat: responder citando, reacciones, mensajes fijados y notas de voz.
migrate((app) => {
  const m = app.findCollectionByNameOrId("mensajes");
  if (!m.fields.getByName("respondeA")) m.fields.add(new Field({ name: "respondeA", type: "relation", collectionId: m.id, maxSelect: 1, cascadeDelete: false }));
  if (!m.fields.getByName("reacciones")) m.fields.add(new Field({ name: "reacciones", type: "json", maxSize: 20000 })); // { "👍": [uid, …] }
  if (!m.fields.getByName("fijado")) m.fields.add(new Field({ name: "fijado", type: "bool" }));
  if (!m.fields.getByName("fijadoPor")) m.fields.add(new Field({ name: "fijadoPor", type: "text", max: 20 }));
  if (!m.fields.getByName("voz")) m.fields.add(new Field({ name: "voz", type: "bool" }));
  if (!m.fields.getByName("duracion")) m.fields.add(new Field({ name: "duracion", type: "number", min: 0 }));
  // Reacciones y fijados los cambia el servidor (cualquiera de la conversación); el autor no puede tocarlos a mano.
  m.updateRule = "autor = @request.auth.id && @request.body.chat:isset = false && @request.body.autor:isset = false && @request.body.reacciones:isset = false && @request.body.fijado:isset = false && @request.body.fijadoPor:isset = false && @request.body.voz:isset = false";
  app.save(m);
}, (app) => {
  const m = app.findCollectionByNameOrId("mensajes");
  for (const n of ["respondeA", "reacciones", "fijado", "fijadoPor", "voz", "duracion"]) m.fields.removeByName(n);
  m.updateRule = "autor = @request.auth.id && @request.body.chat:isset = false && @request.body.autor:isset = false";
  app.save(m);
});
