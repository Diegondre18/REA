"""Rutas y ajustes del usuario. Todo vive en ~/.rea (o en REA_HOME si está definido)."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

MCP_URL = "https://mcp.higgsfield.ai/mcp"

DEFAULTS: dict[str, Any] = {
    "mcp_url": MCP_URL,
    # Modelo por defecto: Nano Banana Pro respeta bien la geometría en image-to-image.
    "model": "nano_banana_pro",
    "resolution": "2k",
    # False = pagar con créditos del plan. Nunca se usa la prueba "unlimited" sin pedirlo.
    "use_unlim": False,
    "output_dir": str(Path.home() / "REALIZE_renders"),
    "base_name": "realize",
    # Instrucciones fijas que se anteponen a cada preset para no deformar la escena.
    "base_prompt": (
        "Turn this 3D render into a real architectural photograph. Keep the exact same "
        "camera, framing, perspective, geometry, proportions and composition. Do not add, "
        "remove or move buildings, windows or objects. Only improve materials, lighting, "
        "vegetation and atmosphere so it looks like a real photo."
    ),
    # Python externo que corre el worker (el de 3ds Max no necesita librerías extra).
    "python_exe": "",
}


def rea_home() -> Path:
    home = Path(os.environ.get("REA_HOME") or (Path.home() / ".rea"))
    home.mkdir(parents=True, exist_ok=True)
    return home


def settings_path() -> Path:
    return rea_home() / "settings.json"


def load_settings() -> dict[str, Any]:
    data = dict(DEFAULTS)
    path = settings_path()
    if path.exists():
        try:
            data.update(json.loads(path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass  # archivo dañado: seguimos con los valores por defecto
    return data


def save_settings(data: dict[str, Any]) -> None:
    settings_path().write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
