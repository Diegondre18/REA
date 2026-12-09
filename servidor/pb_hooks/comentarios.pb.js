/// <reference path="../pb_data/types.d.ts" />
// Comentarios en tareas: avisa a quien mencionaron con @ y a los responsables de la tarea.
onRecordAfterCreateSuccess((e) => {
  e.next();
  const lib = require(`${__hooks}/lib.js`);
  const c = e.record;
  try {
    const t = e.app.findRecordById("tareas", c.getString("task"));
    const autor = e.app.findRecordById("users", c.getString("user"));
    const quien = lib.primerNombre(autor);
    const texto = c.getString("texto").replace(/\s+/g, " ").slice(0, 300);
    const ruta = "#tarea/" + t.id;
    const avisados = {};
    avisados[autor.id] = true;
    for (const u of lib.arr(c.getStringSlice("menciones"))) {
      if (avisados[u]) continue;
      avisados[u] = true;
      lib.notificar(e.app, u, "mencion", quien + " te mencionó en «" + t.getString("title") + "»", texto, ruta, { de: autor.id });
    }
    for (const u of lib.arr(t.getStringSlice("assignees"))) {
      if (avisados[u]) continue;
      avisados[u] = true;
      lib.notificar(e.app, u, "comentario", quien + " comentó en «" + t.getString("title") + "»", texto, ruta, { de: autor.id });
    }
  } catch (err) { console.log("comentario:", err.message); }
}, "comentarios");
