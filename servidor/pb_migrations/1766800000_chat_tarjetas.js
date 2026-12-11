/// <reference path="../pb_data/types.d.ts" />
// Chat: tarjetas de aprobación dentro de la conversación. Quien pide la aprobación la crea con el
// mensaje; solo el servidor (ruta /api/lap/chat/aprobar) cambia su estado.
migrate((app) => {
  const m = app.findCollectionByNameOrId("mensajes");
  m.fields.add(new JSONField({ name: "aprobacion", maxSize: 6000 }));
  m.updateRule = "autor = @request.auth.id && @request.body.chat:isset = false && @request.body.autor:isset = false && @request.body.reacciones:isset = false && @request.body.fijado:isset = false && @request.body.fijadoPor:isset = false && @request.body.voz:isset = false && @request.body.aprobacion:isset = false";
  app.save(m);
}, (app) => {
  const m = app.findCollectionByNameOrId("mensajes");
  m.fields.removeByName("aprobacion");
  m.updateRule = "autor = @request.auth.id && @request.body.chat:isset = false && @request.body.autor:isset = false && @request.body.reacciones:isset = false && @request.body.fijado:isset = false && @request.body.fijadoPor:isset = false && @request.body.voz:isset = false";
  app.save(m);
});
