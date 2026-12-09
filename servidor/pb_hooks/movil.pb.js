/// <reference path="../pb_data/types.d.ts" />
// Modo celular para obra: una página liviana que el mismo servidor entrega en /movil/ (en la oficina o por Tailscale).
routerAdd("GET", "/movil", (e) => e.redirect(302, "/movil/"));
routerAdd("GET", "/movil/{path...}", $apis.static($os.dirFS(`${__hooks}/movil`), true));
