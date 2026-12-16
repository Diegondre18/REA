/// <reference path="../pb_data/types.d.ts" />
// Importar un tablero de Miro (ver miro-lib.js). La clave de Miro no se guarda.
routerAdd("POST", "/api/lap/miro/importar", (e) => require(`${__hooks}/miro-lib.js`).importar(e), $apis.requireAuth("users"));
