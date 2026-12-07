from __future__ import annotations

import json
from pathlib import Path

from rea.history import HistoryStore
from rea.models_catalog import organize

DATA = Path("/root/.claude/projects/-home-user-REA/605e4328-de15-5533-bda5-0d1bf2ef6a73/tool-results/toolu_01TCpfjtU5GaY2ffMT7pSzHd.txt")


def _models():
    # lista real de Higgsfield si está disponible; si no, una muestra representativa
    if DATA.exists():
        items = json.loads(DATA.read_text())["items"]
        return [{"id": m["id"], "name": m.get("name"), "provider": m.get("provider_name"),
                 "required": [p["name"] for p in m.get("parameters") or [] if p.get("required") == "required"]}
                for m in items]
    return [
        {"id": "nano_banana_pro", "name": "Nano Banana Pro", "provider": "Google", "required": []},
        {"id": "seedream_5_5", "name": "Seedream 5.5", "provider": "Bytedance", "required": []},
        {"id": "grok_image", "name": "Grok Image", "provider": "xAI", "required": []},
        {"id": "ms_image", "name": "DTC Ads", "provider": "Higgsfield", "required": ["style_id"]},
        {"id": "topaz_image", "name": "Topaz", "provider": "", "required": ["output_width"]},
        {"id": "realtor_studio_still", "name": "Property Studio still", "provider": "Higgsfield", "required": []},
        {"id": "realtor_studio_still_5_5", "name": "Property Studio still", "provider": "Higgsfield", "required": []},
    ]


def test_organize_groups_and_filters():
    groups = organize(_models())
    titles = [g for g, _ in groups]
    assert titles[0] == "Recomendados para arquitectura"
    ids = [i for _, items in groups for i, _ in items]
    assert ids[0] == "nano_banana_pro"
    assert "ms_image" not in ids and "topaz_image" not in ids      # piden datos extra / no aplican
    assert len(ids) == len(set(ids))                                 # sin repetidos
    labels = dict(i for _, items in groups for i in items)
    # nombres repetidos se distinguen con el id
    assert labels["realtor_studio_still_5_5"] != labels["realtor_studio_still"]


def test_history_add_list_remove(tmp_path):
    src = tmp_path / "capture.png"
    src.write_bytes(b"render-1")
    res = tmp_path / "out" / "r1.png"
    res.parent.mkdir()
    res.write_bytes(b"ia-1")
    h = HistoryStore(tmp_path / "hist")
    e1 = h.add(src, res, model="nano_banana_pro", preset="Interior", prompt="p", resolution="2k")
    src.write_bytes(b"render-2")                     # la captura se sobrescribe...
    e2 = h.add(src, res, model="seedream_5_5")
    assert Path(e1["source"]).read_bytes() == b"render-1"   # ...pero el historial guardó su copia
    assert [e["id"] for e in HistoryStore(tmp_path / "hist").entries()] == [e2["id"], e1["id"]]
    h.remove(e1["id"])
    assert not Path(e1["source"]).exists()
    assert res.exists()                              # nunca se borra el resultado del usuario
    assert [e["id"] for e in h.entries()] == [e2["id"]]
