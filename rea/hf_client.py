"""Cliente de Higgsfield por MCP, sin IA de por medio.

Llama directamente a las mismas herramientas que usa Claude:
  media_upload -> PUT del archivo -> media_confirm -> generate_image_batch -> jobs_wait
Cada generación se paga con los créditos del plan de la cuenta conectada.
"""

from __future__ import annotations

import asyncio
import json
import mimetypes
import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, AsyncIterator, Callable

import httpx2
from mcp.client.client import Client

UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
DONE_STATES = {"completed", "succeeded", "success", "done", "finished"}
FAIL_STATES = {"failed", "error", "nsfw", "ip_detected", "cancelled", "canceled", "rejected"}
IMAGE_EXT_RE = re.compile(r"\.(png|jpe?g|webp)(\?|$)", re.IGNORECASE)

StatusFn = Callable[[str], None]


class HiggsfieldError(RuntimeError):
    pass


def tool_payload(result: Any) -> Any:
    """Devuelve el contenido útil de una respuesta MCP (JSON estructurado o texto)."""
    if getattr(result, "is_error", False) or getattr(result, "isError", False):
        raise HiggsfieldError(_result_text(result) or "Higgsfield devolvió un error.")
    structured = getattr(result, "structured_content", None) or getattr(result, "structuredContent", None)
    if structured:
        # Algunos servidores envuelven la respuesta como {"result": "<json en texto>"}.
        if isinstance(structured, dict) and set(structured) == {"result"}:
            return _maybe_json(structured["result"])
        return structured
    return _maybe_json(_result_text(result))


def _maybe_json(value: Any) -> Any:
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return value
    return value


def _result_text(result: Any) -> str:
    parts = []
    for block in getattr(result, "content", None) or []:
        if getattr(block, "type", None) == "text":
            parts.append(block.text)
    return "\n".join(parts).strip()


def _walk(obj: Any):
    """Recorre recursivamente dicts y listas."""
    yield obj
    if isinstance(obj, dict):
        for v in obj.values():
            yield from _walk(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from _walk(v)


def find_job_ids(payload: Any) -> list[str]:
    ids: list[str] = []
    for node in _walk(payload):
        if isinstance(node, dict):
            for key in ("job_id", "id"):
                val = node.get(key)
                if isinstance(val, str) and UUID_RE.match(val) and val not in ids:
                    ids.append(val)
                    break
    return ids


def find_job_state(payload: Any, job_id: str) -> tuple[str | None, str | None, str | None]:
    """Busca (estado, url_resultado, error) del trabajo dentro de la respuesta de jobs_wait."""
    for node in _walk(payload):
        if isinstance(node, dict) and (node.get("job_id") == job_id or node.get("id") == job_id):
            status = str(node.get("status") or node.get("state") or "").lower() or None
            url = _first_image_url(node)
            error = node.get("error") or node.get("fail_reason")
            return status, url, (str(error) if error else None)
    return None, None, None


def _first_image_url(node: Any) -> str | None:
    preferred = ("result_url", "image_url", "url", "raw_url", "min_url")
    if isinstance(node, dict):
        for key in preferred:
            val = node.get(key)
            if isinstance(val, str) and val.startswith("http"):
                return val
    for sub in _walk(node):
        if isinstance(sub, str) and sub.startswith("http") and IMAGE_EXT_RE.search(sub):
            return sub
    return None


def pick_media_role(model_info: dict) -> str:
    roles: list[str] = []
    for media in model_info.get("medias") or []:
        roles.extend(media.get("roles") or [])
    for preferred in ("image_references", "image"):
        if preferred in roles:
            return preferred
    if roles:
        return roles[0]
    raise HiggsfieldError(f"El modelo {model_info.get('id')} no acepta imágenes de referencia.")


def nearest_aspect_ratio(width: int, height: int, options: list[str]) -> str | None:
    """'auto' si el modelo lo admite; si no, la proporción más parecida a la imagen."""
    if not options:
        return None
    if "auto" in options:
        return "auto"
    target = width / height
    best, best_diff = None, float("inf")
    for opt in options:
        try:
            w, h = (float(x) for x in opt.split(":"))
        except ValueError:
            continue
        diff = abs(w / h - target)
        if diff < best_diff:
            best, best_diff = opt, diff
    return best


def max_images(model_info: dict) -> int:
    """Cuántas imágenes (principal + referencias) acepta el modelo en su rol de imagen."""
    role = pick_media_role(model_info)
    for media in model_info.get("medias") or []:
        if role not in (media.get("roles") or []):
            continue
        if isinstance(media.get("max"), int):
            return media["max"]
        found = re.search(rf"{re.escape(role)}[^|]*?(?:max|at most)\s*(\d+)", media.get("description") or "", re.I)
        if found:
            return int(found.group(1))
        if role == "image_references" or "array" in (media.get("description") or ""):
            return 4  # acepta varias aunque no diga cuántas
    return 1


def supports_mask(model_info: dict) -> bool:
    return any("mask" in (m.get("roles") or []) for m in model_info.get("medias") or [])


def choose_aspect(aspect: str, options: list[str]) -> str | None:
    """El formato pedido (p. ej. '4:5') si el modelo lo tiene; si no, el más parecido (nunca 'auto')."""
    if not options:
        return None
    if aspect in options:
        return aspect
    try:
        w, h = (float(x) for x in aspect.split(":"))
    except ValueError:
        return None
    return nearest_aspect_ratio(round(w * 1000), round(h * 1000), [o for o in options if o != "auto"])


def model_params(model_info: dict, resolution: str | None) -> dict[str, Any]:
    """Aplica la resolución elegida solo si el modelo la admite (cada modelo usa su nombre)."""
    out: dict[str, Any] = {}
    if not resolution:
        return out
    for p in model_info.get("parameters") or []:
        if p.get("name") in ("resolution", "quality") and resolution in (p.get("options") or []):
            out[p["name"]] = resolution
            break
    return out


class HiggsfieldClient:
    def __init__(self, mcp_client: Client, http: httpx2.AsyncClient | None = None, status: StatusFn | None = None):
        self.mcp = mcp_client
        self.http = http or httpx2.AsyncClient(timeout=120)
        self.status = status or (lambda msg: None)

    async def call(self, tool: str, args: dict[str, Any]) -> Any:
        return tool_payload(await self.mcp.call_tool(tool, args))

    async def balance(self) -> Any:
        return await self.call("balance", {})

    async def estimate(self, model_id: str, resolution: str | None = None, info: dict | None = None) -> float | None:
        """Créditos que cuesta una imagen con ese modelo y resolución. No genera nada."""
        info = info or await self.get_model(model_id)
        params = {"model": model_id, "use_unlim": False, **model_params(info, resolution)}
        payload = await self.call("estimate_image_cost", {
            "params": params, "context": "Show per-generation cost in the REALIZE 3ds Max plugin.",
        })
        cost = payload.get("cost") if isinstance(payload, dict) else None
        value = (cost or {}).get("credits_exact", (cost or {}).get("credits"))
        return float(value) if value is not None else None

    async def quote_all(self, model_id: str) -> dict[str, float | None]:
        """Costo por resolución del modelo (o 'base' si el modelo no tiene resolución)."""
        info = await self.get_model(model_id)
        options = next((p.get("options") for p in info.get("parameters") or []
                        if p.get("name") in ("resolution", "quality")), None) or []
        wanted = [r for r in ("1k", "2k", "4k") if r in options]
        if not wanted:
            return {"base": await self.estimate(model_id, None, info)}
        return {r: await self.estimate(model_id, r, info) for r in wanted}

    async def list_image_models(self) -> list[dict]:
        models: list[dict] = []
        after: str | None = None
        while True:
            args: dict[str, Any] = {"action": "list", "type": "image", "input": "image", "limit": 100}
            if after:
                args["after"] = after
            page = await self.call("models_explore", args)
            models.extend(page.get("items") or [])
            after = page.get("next_page_token")
            if not page.get("has_more") or not after:
                return models

    async def get_model(self, model_id: str) -> dict:
        info = await self.call("models_explore", {"action": "get", "model_id": model_id})
        if isinstance(info, dict) and "items" in info:  # algunas respuestas vienen envueltas
            info = next((m for m in info["items"] if m.get("id") == model_id), info["items"][0])
        return info

    async def upload_image(self, path: Path) -> str:
        path = Path(path)
        content_type = mimetypes.guess_type(path.name)[0] or "image/png"
        self.status("Subiendo imagen a Higgsfield...")
        up = await self.call("media_upload", {"filename": path.name, "content_type": content_type})
        slot = (up.get("uploads") or [up])[0]
        resp = await self.http.put(slot["upload_url"], content=path.read_bytes(), headers={"Content-Type": content_type})
        if resp.status_code != 200:
            raise HiggsfieldError(f"La subida falló (HTTP {resp.status_code}).")
        await self.call("media_confirm", {"type": "image", "media_id": slot["media_id"]})
        return slot["media_id"]

    async def submit(self, params: dict[str, Any]) -> str:
        self.status("Enviando a generar...")
        payload = await self.call("generate_image_batch", {
            "context": "3ds Max render to photoreal image (REALIZE plugin).",
            "requests": [{"index": 0, "params": params}],
        })
        if isinstance(payload, dict) and payload.get("unlim_choice"):
            raise HiggsfieldError("Higgsfield pide elegir entre créditos o generaciones ilimitadas; ajusta 'use_unlim'.")
        ids = find_job_ids(payload)
        if not ids:
            raise HiggsfieldError(f"No llegó un id de trabajo. Respuesta: {str(payload)[:400]}")
        return ids[0]

    async def wait(self, job_id: str, max_seconds: int = 900) -> str:
        elapsed = 0
        while elapsed < max_seconds:
            payload = await self.call("jobs_wait", {"jobs": [{"index": 0, "job_id": job_id}], "timeout_seconds": 15})
            status, url, error = find_job_state(payload, job_id)
            if status in FAIL_STATES:
                raise HiggsfieldError(f"La generación falló ({status}): {error or 'sin detalle'}")
            if status in DONE_STATES or (url and status is None):
                if not url:
                    raise HiggsfieldError("El trabajo terminó pero no trae URL de imagen.")
                return url
            self.status(f"Generando... ({status or 'en cola'})")
            poll = payload.get("poll_after_seconds", 0) if isinstance(payload, dict) else 0
            if poll:
                await asyncio.sleep(min(float(poll), 15))
            elapsed += 15 + int(poll or 0)
        raise HiggsfieldError("Se agotó el tiempo de espera de la generación.")

    async def download(self, url: str, dest: Path) -> Path:
        resp = await self.http.get(url, follow_redirects=True)
        resp.raise_for_status()
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(resp.content)
        return dest

    async def render(
        self,
        image: Path,
        model_id: str,
        prompt: str,
        dest: Path,
        resolution: str | None = None,
        size: tuple[int, int] | None = None,
        use_unlim: bool = False,
        mask: Path | None = None,
        refs: list[Path] | None = None,
        aspect: str | None = None,
    ) -> Path:
        """Flujo completo: subir, generar, esperar y descargar.

        Con 'mask' (región en blanco sobre negro) se pide editar solo esa zona, si el modelo
        acepta máscara; si no la acepta, se ignora y el panel recorta la región.
        """
        info = await self.get_model(model_id)
        media_id = await self.upload_image(image)
        params: dict[str, Any] = {
            "model": model_id,
            "prompt": prompt,
            "medias": [{"role": pick_media_role(info), "value": media_id}],
            "use_unlim": use_unlim,
            **model_params(info, resolution),
        }
        refs = [Path(r) for r in refs or [] if Path(r).exists()]
        if refs:
            room = max_images(info) - 1
            if room <= 0:
                self.status("Este modelo solo acepta una imagen: se generará sin las referencias.")
            else:
                if len(refs) > room:
                    self.status(f"Este modelo acepta {room} referencia(s): se usan las primeras {room}.")
                role = pick_media_role(info)
                for i, ref in enumerate(refs[:room], start=1):
                    self.status(f"Subiendo referencia {i} de {min(len(refs), room)}...")
                    params["medias"].append({"role": role, "value": await self.upload_image(ref)})
        if mask is not None and supports_mask(info):
            self.status("Subiendo máscara de la región...")
            mask_id = await self.upload_image(mask)
            params["medias"].append({"role": "mask", "value": mask_id})
            if any(p.get("name") == "is_inpaint" for p in info.get("parameters") or []):
                params["is_inpaint"] = True
        if aspect:  # formato elegido (looks): manda sobre la proporción de la imagen
            ratio = choose_aspect(aspect, info.get("aspect_ratios") or [])
            if ratio:
                params["aspect_ratio"] = ratio
        elif size:
            ratio = nearest_aspect_ratio(size[0], size[1], info.get("aspect_ratios") or [])
            if ratio:
                params["aspect_ratio"] = ratio
        job_id = await self.submit(params)
        self.status(f"Trabajo {job_id[:8]} en marcha...")
        url = await self.wait(job_id)
        self.status("Descargando resultado...")
        suffix = Path(url.split("?")[0]).suffix or ".png"
        return await self.download(url, dest.with_suffix(suffix))


@asynccontextmanager
async def connect(server_url: str, interactive: bool = True, status: StatusFn | None = None) -> AsyncIterator[HiggsfieldClient]:
    """Abre la conexión MCP autenticada con Higgsfield."""
    from mcp.client.streamable_http import streamable_http_client

    from .auth import build_auth_provider

    auth = build_auth_provider(server_url, interactive=interactive)
    async with httpx2.AsyncClient(auth=auth, timeout=httpx2.Timeout(60, read=300)) as mcp_http, \
            httpx2.AsyncClient(timeout=300) as plain_http:
        async with Client(streamable_http_client(server_url, http_client=mcp_http)) as mcp_client:
            yield HiggsfieldClient(mcp_client, http=plain_http, status=status)
