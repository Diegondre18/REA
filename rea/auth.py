"""Inicio de sesión OAuth con Higgsfield (una sola vez) y guardado del token en disco.

Flujo: el SDK de MCP registra este programa como cliente, abre el navegador para que el
usuario inicie sesión, y Higgsfield redirige a un mini servidor local en 127.0.0.1 que
recoge el código. El token queda en ~/.rea/auth.json y se renueva solo.
"""

from __future__ import annotations

import asyncio
import json
import os
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from mcp.client.auth import OAuthClientProvider
from mcp.shared.auth import (
    AuthorizationCodeResult,
    OAuthClientInformationFull,
    OAuthClientMetadata,
    OAuthToken,
)

from .settings import rea_home

CALLBACK_HOST = "127.0.0.1"
CALLBACK_PORT = 53682
REDIRECT_URI = f"http://{CALLBACK_HOST}:{CALLBACK_PORT}/callback"
LOGIN_TIMEOUT_SECONDS = 300


class FileTokenStorage:
    """Guarda token y registro del cliente en un JSON solo legible por el usuario."""

    def __init__(self, path: Path | None = None):
        self.path = Path(path) if path else rea_home() / "auth.json"

    def _read(self) -> dict:
        if not self.path.exists():
            return {}
        try:
            return json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def _write(self, data: dict) -> None:
        self.path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass  # en Windows chmod es limitado; la carpeta ya es del usuario

    async def get_tokens(self) -> OAuthToken | None:
        raw = self._read().get("tokens")
        return OAuthToken.model_validate(raw) if raw else None

    async def set_tokens(self, tokens: OAuthToken) -> None:
        data = self._read()
        data["tokens"] = tokens.model_dump(mode="json", exclude_none=True)
        self._write(data)

    async def get_client_info(self) -> OAuthClientInformationFull | None:
        raw = self._read().get("client_info")
        return OAuthClientInformationFull.model_validate(raw) if raw else None

    async def set_client_info(self, client_info: OAuthClientInformationFull) -> None:
        data = self._read()
        data["client_info"] = client_info.model_dump(mode="json", exclude_none=True)
        self._write(data)

    def has_tokens(self) -> bool:
        return bool(self._read().get("tokens"))

    def clear(self) -> None:
        if self.path.exists():
            self.path.unlink()


class _CallbackServer:
    """Servidor HTTP local de un solo uso que recibe ?code=...&state=... del navegador."""

    def __init__(self) -> None:
        self.result: dict[str, str] = {}
        self.done = threading.Event()
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):  # noqa: N802 (nombre fijado por http.server)
                url = urlparse(self.path)
                if url.path != "/callback":
                    self.send_response(404)
                    self.end_headers()
                    return
                params = {k: v[0] for k, v in parse_qs(url.query).items()}
                outer.result = params
                ok = "code" in params
                body = (
                    "<h2>REALIZE conectado a Higgsfield.</h2><p>Ya puedes cerrar esta ventana y volver a 3ds Max.</p>"
                    if ok
                    else f"<h2>No se pudo iniciar sesión</h2><p>{params.get('error', 'sin código')}</p>"
                )
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(body.encode("utf-8"))
                outer.done.set()

            def log_message(self, *args):  # silencio en la consola
                pass

        self.httpd = HTTPServer((CALLBACK_HOST, CALLBACK_PORT), Handler)
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def start(self) -> None:
        self.thread.start()

    def stop(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()


def build_auth_provider(
    server_url: str,
    storage: FileTokenStorage | None = None,
    interactive: bool = True,
) -> OAuthClientProvider:
    """Crea el proveedor OAuth. Con interactive=False falla si hace falta iniciar sesión."""

    storage = storage or FileTokenStorage()
    server: dict[str, _CallbackServer] = {}

    async def redirect_handler(authorization_url: str) -> None:
        if not interactive:
            raise RuntimeError("No has iniciado sesión en Higgsfield. Pulsa 'Conectar Higgsfield' primero.")
        cb = _CallbackServer()
        cb.start()
        server["cb"] = cb
        print(json.dumps({"event": "status", "msg": "Tu sesión de Higgsfield venció o no existe: inicia sesión en el navegador que se abrió y el proceso continúa solo."}), flush=True)
        print(json.dumps({"event": "login_url", "url": authorization_url}), flush=True)
        webbrowser.open(authorization_url)

    async def callback_handler() -> AuthorizationCodeResult:
        cb = server.get("cb")
        if cb is None:
            raise RuntimeError("El inicio de sesión no se abrió.")
        try:
            got = await asyncio.to_thread(cb.done.wait, LOGIN_TIMEOUT_SECONDS)
            if not got:
                raise RuntimeError("Se agotó el tiempo para iniciar sesión (5 min).")
            params = cb.result
            if "code" not in params:
                raise RuntimeError(f"Higgsfield rechazó el inicio de sesión: {params.get('error', 'sin código')}")
            return AuthorizationCodeResult(code=params["code"], state=params.get("state"), iss=params.get("iss"))
        finally:
            cb.stop()

    metadata = OAuthClientMetadata(
        client_name="REALIZE for 3ds Max",
        redirect_uris=[REDIRECT_URI],
        grant_types=["authorization_code", "refresh_token"],
        response_types=["code"],
        token_endpoint_auth_method="none",
    )
    return OAuthClientProvider(
        server_url=server_url,
        client_metadata=metadata,
        storage=storage,
        redirect_handler=redirect_handler,
        callback_handler=callback_handler,
    )
