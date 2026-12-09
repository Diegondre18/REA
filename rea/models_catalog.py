"""Organiza los modelos de imagen de Higgsfield para el menú del plugin.

Solo se muestran modelos que transforman una imagen de entrada en otra imagen y que no
piden datos extra. Los recomendados para arquitectura van primero.
"""

from __future__ import annotations

from typing import Iterable

# Recomendados para convertir un render en fotografía de arquitectura (en este orden).
RECOMMENDED = [
    "nano_banana_3",
    "nano_banana_pro",
    "seedream_5_5",
    "nano_banana_2_1",
    "flux_kontext",
    "flux_3_1_image",
    "gpt_image_2_6",
    "seedream_v5_pro",
    "kling_image_4_0",
]

# Pensados para fotografía inmobiliaria.
REAL_ESTATE = ["realtor_studio_render_still", "realtor_studio_still_5_5", "realtor_studio_still"]

# Herramientas que no convierten render en foto, o retratos/anuncios.
EXCLUDED = {
    "ms_image", "marketing_studio_image", "marketing_studio_2_image", "nano_banana_2_shots",
    "flux_2_pro_outpaint", "outpaint", "image_background_remover", "image_decompose",
    "image_command", "bytedance_image_upscale", "topaz_image", "topaz_image_generative",
    "ideogram_vector", "cinematic_studio_image", "3d_jutsu_angles", "soul_2", "soul_v2",
    "soul_cinema_studio",
}

# Nombres más claros que los que trae la API.
NAME_OVERRIDES = {
    "realtor_studio_render_still": "Property Studio · Room Picture",
    "realtor_studio_still_5_5": "Property Studio · Still 5.5",
    "realtor_studio_still": "Property Studio · Still",
    "image_auto": "Auto (Higgsfield elige)",
}

# Nombres para cuando aún no se ha descargado la lista (primer uso, sin conexión).
FALLBACK = [
    {"id": "nano_banana_3", "name": "Nano Banana 3", "provider": "Google", "roles": ["image_references", "mask"],
     "max_images": 14, "resolutions": ["1k", "2k", "4k", "8k"], "batch_max": 4, "thinking": ["minimal", "medium", "high"]},
    {"id": "nano_banana_pro", "name": "Nano Banana Pro", "provider": "Google"},
    {"id": "seedream_5_5", "name": "Seedream 5.5", "provider": "Bytedance"},
    {"id": "nano_banana_2_1", "name": "Nano Banana 2.1", "provider": "Google"},
    {"id": "flux_kontext", "name": "Flux Kontext", "provider": "Black Forest Labs"},
    {"id": "flux_3_1_image", "name": "FLUX 3.1 Image", "provider": "Black Forest Labs"},
    {"id": "gpt_image_2_6", "name": "GPT Image 2.6", "provider": "OpenAI"},
    {"id": "seedream_v5_pro", "name": "Seedream 5.0 Pro", "provider": "Bytedance"},
    {"id": "kling_image_4_0", "name": "Kling Image 4.0", "provider": "Kling"},
]


# Proveedores abreviados para que el nombre quepa en el menú.
PROVIDER_SHORT = {"Black Forest Labs": "Black Forest Labs"}


def usable(model: dict) -> bool:
    if model.get("id") in EXCLUDED:
        return False
    if model.get("required"):  # pide parámetros que el panel no sabe llenar
        return False
    return True


def label(model: dict, duplicates: set[str]) -> str:
    name = model.get("name") or model.get("id")
    if name in duplicates or name == model.get("id"):
        name = f"{name} ({model.get('id')})"
    provider = model.get("provider") or model.get("provider_name")
    provider = PROVIDER_SHORT.get(provider, provider)
    return f"{name}  ·  {provider}" if provider else name


def organize(models: Iterable[dict]) -> list[tuple[str, list[tuple[str, str]]]]:
    """Devuelve [(grupo, [(id, etiqueta), ...]), ...] listo para el menú."""
    pool = {}
    for m in models:
        if m.get("id") and usable(m):
            m = dict(m)
            m["name"] = NAME_OVERRIDES.get(m["id"], m.get("name"))
            pool[m["id"]] = m
    names = [m.get("name") for m in pool.values()]
    duplicates = {n for n in names if n and names.count(n) > 1}

    groups: list[tuple[str, list[tuple[str, str]]]] = []
    used: set[str] = set()
    for title, ids in (("Recomendados para arquitectura", RECOMMENDED), ("Fotografía inmobiliaria", REAL_ESTATE)):
        items = [(i, label(pool[i], duplicates)) for i in ids if i in pool]
        used.update(i for i, _ in items)
        if items:
            groups.append((title, items))
    rest = sorted(
        (m for i, m in pool.items() if i not in used),
        key=lambda m: ((m.get("provider") or m.get("provider_name") or "zzz").lower(), (m.get("name") or "").lower()),
    )
    if rest:
        groups.append(("Otros modelos", [(m["id"], label(m, duplicates)) for m in rest]))
    return groups
