/// <reference path="../pb_data/types.d.ts" />
// Chat: cada proyecto puede tener varios canales (general, obra, cliente-decisiones, render…).
// El canal general es el grupo del proyecto de siempre (clave p_<proyecto>); los demás van en p_<proyecto>_<canal>.
migrate((app) => {
  const c = app.findCollectionByNameOrId("chats");
  if (!c.fields.getByName("canal")) c.fields.add(new Field({ name: "canal", type: "text", max: 40 }));
  const MIO = "miembros.id ?= @request.auth.id";
  c.updateRule = MIO + " && @request.body.creadoPor:isset = false && @request.body.tipo:isset = false && @request.body.clave:isset = false && @request.body.proyecto:isset = false && @request.body.canal:isset = false && (tipo != 'directo' || @request.body.miembros:isset = false) && (tipo != 'proyecto' || @request.body.miembros:isset = false)";
  // Un grupo lo borra quien lo creó; un canal de proyecto (no el general), quien lo creó o Dirección.
  c.deleteRule = "(creadoPor = @request.auth.id && (tipo = 'grupo' || (tipo = 'proyecto' && canal != ''))) || (tipo = 'proyecto' && canal != '' && (@request.auth.role = 'director' || @request.auth.role = 'maestro') && " + MIO + ")";
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("chats");
  app.db().newQuery("DELETE FROM chats WHERE tipo = 'proyecto' AND canal != ''").execute();
  c.fields.removeByName("canal");
  const MIO = "miembros.id ?= @request.auth.id";
  c.updateRule = MIO + " && @request.body.creadoPor:isset = false && @request.body.tipo:isset = false && @request.body.clave:isset = false && @request.body.proyecto:isset = false && (tipo != 'directo' || @request.body.miembros:isset = false)";
  c.deleteRule = "creadoPor = @request.auth.id && tipo = 'grupo'";
  app.save(c);
});
