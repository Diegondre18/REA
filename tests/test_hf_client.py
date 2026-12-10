"""Prueba el flujo completo contra un servidor MCP falso que imita a Higgsfield (sin gastar créditos)."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx2
import pytest
from mcp.client.client import Client
from mcp.server.mcpserver import MCPServer

from rea import hf_client
from rea.hf_client import (
    HiggsfieldClient,
    HiggsfieldError,
    find_job_ids,
    find_job_state,
    model_params,
    nearest_aspect_ratio,
    pick_media_role,
)

MEDIA_ID = "606582b5-5d1a-497c-b8b3-285a3cebee41"
JOB_ID = "11111111-2222-4333-8444-555555555555"
RESULT_URL = "https://cdn.example.com/out/result.png"

MODEL = {
    "id": "nano_banana_pro",
    "parameters": [{"name": "resolution", "options": ["1k", "2k", "4k"]}],
    "medias": [{"roles": ["image_references"]}],
    "aspect_ratios": ["1:1", "3:2", "2:3", "16:9", "9:16"],
}


def make_fake_server(calls: list, fail_job: bool = False, polls_before_done: int = 1, model: dict | None = None,
                     n_results: int = 1) -> MCPServer:
    model = model or MODEL
    server = MCPServer("fake-higgsfield")
    state = {"polls": 0}

    @server.tool()
    def models_explore(action: str, model_id: str = "", type: str = "", input: str = "", limit: int = 20, after: str = "") -> str:
        calls.append(("models_explore", action))
        if action == "get":
            return json.dumps(model)
        return json.dumps({"items": [model], "has_more": False})

    @server.tool()
    def media_upload(filename: str, content_type: str = "") -> str:
        calls.append(("media_upload", filename))
        return json.dumps({"uploads": [{"upload_url": "https://upload.example.com/put", "media_id": MEDIA_ID}]})

    @server.tool()
    def media_confirm(type: str, media_id: str) -> str:
        calls.append(("media_confirm", media_id))
        return json.dumps({"confirmed": [media_id]})

    @server.tool()
    def generate_image_batch(requests: list, context: str = "") -> str:
        calls.append(("generate_image_batch", requests))
        return json.dumps({"jobs": [{"index": 0, "job_id": JOB_ID, "status": "queued"}]})

    @server.tool()
    def jobs_wait(jobs: list, timeout_seconds: int = 15) -> str:
        calls.append(("jobs_wait", jobs[0]["job_id"]))
        state["polls"] += 1
        if fail_job:
            return json.dumps({"all_terminal": True, "jobs": [{"index": 0, "job_id": JOB_ID, "status": "nsfw", "error": "contenido bloqueado"}]})
        if state["polls"] <= polls_before_done:
            return json.dumps({"all_terminal": False, "poll_after_seconds": 0, "jobs": [{"index": 0, "job_id": JOB_ID, "status": "in_progress"}]})
        results = [{"url": RESULT_URL.replace("result.png", f"result_{i}.png"),
                    "thumbnail_url": RESULT_URL.replace("result.png", f"thumb_{i}.png"),
                    "min_url": RESULT_URL.replace("result.png", f"min_{i}.png")} for i in range(n_results)]
        if n_results == 1:
            results = [{"url": RESULT_URL}]
        return json.dumps({"all_terminal": True, "jobs": [{"index": 0, "job_id": JOB_ID, "status": "completed", "results": results}]})

    @server.tool()
    def estimate_image_cost(params: dict, context: str = "") -> str:
        calls.append(("estimate_image_cost", params))
        price = {"1k": 1.0, "2k": 2.0, "4k": 3.5}.get(params.get("resolution"), 1.5)
        return json.dumps({"cost": {"credits": price, "credits_exact": price}, "quote_ref": "quote:x"})

    @server.tool()
    def balance() -> str:
        return json.dumps({"credits": 1234, "plan": "ultra"})

    return server


def fake_http(seen: list) -> httpx2.AsyncClient:
    def handler(request: httpx2.Request) -> httpx2.Response:
        seen.append((request.method, str(request.url)))
        if request.method == "PUT":
            return httpx2.Response(200)
        return httpx2.Response(200, content=b"\x89PNG fake")

    return httpx2.AsyncClient(transport=httpx2.MockTransport(handler))


def run_render(tmp_path: Path, **server_kwargs):
    calls: list = []
    seen: list = []
    src = tmp_path / "render.png"
    src.write_bytes(b"\x89PNG source")

    async def go():
        async with Client(make_fake_server(calls, **server_kwargs)) as mcp_client:
            hf = HiggsfieldClient(mcp_client, http=fake_http(seen))
            try:
                return await hf.render(
                    image=src, model_id="nano_banana_pro", prompt="foto real",
                    dest=tmp_path / "out" / "rea_1.png", resolution="2k", size=(1200, 1600),
                )
            except HiggsfieldError as exc:  # se devuelve para que el cliente MCP no lo agrupe al cerrar
                return exc

    result = asyncio.run(go())
    if isinstance(result, HiggsfieldError):
        raise result
    return result, calls, seen


def test_full_render_flow(tmp_path):
    result, calls, seen = run_render(tmp_path)

    assert result == [tmp_path / "out" / "rea_1.png"]
    assert result[0].read_bytes() == b"\x89PNG fake"
    names = [c[0] for c in calls]
    assert names == ["models_explore", "media_upload", "media_confirm", "generate_image_batch", "jobs_wait", "jobs_wait"]
    assert seen[0] == ("PUT", "https://upload.example.com/put")
    assert seen[1] == ("GET", RESULT_URL)

    params = calls[3][1][0]["params"]
    assert params["model"] == "nano_banana_pro"
    assert params["medias"] == [{"role": "image_references", "value": MEDIA_ID}]
    assert params["resolution"] == "2k"
    assert params["aspect_ratio"] == "2:3"  # 1200x1600 -> la proporción más cercana
    assert params["use_unlim"] is False      # siempre créditos del plan, nunca prueba gratis


def test_failed_job_raises(tmp_path):
    with pytest.raises(HiggsfieldError, match="nsfw"):
        run_render(tmp_path, fail_job=True)


def test_balance_and_models():
    async def go():
        async with Client(make_fake_server([])) as mcp_client:
            hf = HiggsfieldClient(mcp_client, http=fake_http([]))
            return await hf.balance(), await hf.list_image_models()

    bal, models = asyncio.run(go())
    assert bal["plan"] == "ultra"
    assert models[0]["id"] == "nano_banana_pro"


def test_parsers():
    assert find_job_ids({"jobs": [{"job_id": JOB_ID}]}) == [JOB_ID]
    assert find_job_state({"jobs": [{"job_id": JOB_ID, "status": "completed", "result": {"image_url": RESULT_URL}}]}, JOB_ID) == ("completed", RESULT_URL, None)
    assert nearest_aspect_ratio(1920, 1080, ["1:1", "16:9", "4:3"]) == "16:9"
    assert nearest_aspect_ratio(1920, 1080, ["auto", "1:1"]) == "auto"
    assert pick_media_role({"medias": [{"roles": ["image"]}]}) == "image"
    assert model_params({"parameters": [{"name": "quality", "options": ["1.5k", "2k"]}]}, "2k") == {"quality": "2k"}
    assert model_params(MODEL, "8k") == {}


def test_error_result_is_raised():
    class Fake:
        is_error = True
        content = [type("T", (), {"type": "text", "text": "Out of credits"})()]

    with pytest.raises(HiggsfieldError, match="Out of credits"):
        hf_client.tool_payload(Fake())


def test_quote_all_per_resolution():
    calls: list = []

    async def go():
        async with Client(make_fake_server(calls)) as mcp_client:
            hf = HiggsfieldClient(mcp_client, http=fake_http([]))
            return await hf.quote_all("nano_banana_pro")

    costs = asyncio.run(go())
    assert costs == {"1k": 1.0, "2k": 2.0, "4k": 3.5}
    sent = [c[1] for c in calls if c[0] == "estimate_image_cost"]
    assert all(p["use_unlim"] is False and p["model"] == "nano_banana_pro" for p in sent)


def _render_with_refs(tmp_path, model_info, n_refs):
    calls: list = []
    server = make_fake_server(calls, model=model_info)

    src = tmp_path / "scene.png"
    src.write_bytes(b"\x89PNG scene")
    refs = []
    for i in range(n_refs):
        r = tmp_path / f"ref{i}.png"
        r.write_bytes(b"\x89PNG ref")
        refs.append(r)

    async def go():
        async with Client(server) as mcp_client:
            hf = HiggsfieldClient(mcp_client, http=fake_http([]))
            await hf.render(image=src, model_id=model_info["id"], prompt="p", dest=tmp_path / "o.png", refs=refs)

    asyncio.run(go())
    gen = [c for c in calls if c[0] == "generate_image_batch"][0][1][0]["params"]
    uploads = [c[1] for c in calls if c[0] == "media_upload"]
    return gen, uploads


def test_references_go_after_main_image(tmp_path):
    model = {"id": "seedream_5_5", "parameters": [],
             "medias": [{"roles": ["image_references"], "description": "image_references — refs. At most 10. (array, max 10)"}]}
    gen, uploads = _render_with_refs(tmp_path, model, 2)
    assert uploads == ["scene.png", "ref0.png", "ref1.png"]          # primero la escena
    assert [m["role"] for m in gen["medias"]] == ["image_references"] * 3


def test_references_respect_model_limit_and_single_image_models(tmp_path):
    two = {"id": "x", "parameters": [], "medias": [{"roles": ["image_references"], "description": "image_references (array, max 2)"}]}
    gen, _ = _render_with_refs(tmp_path, two, 3)
    assert len(gen["medias"]) == 2                                   # escena + 1 referencia
    single = {"id": "gpt_image_2", "parameters": [], "medias": [{"roles": ["image"]}]}
    gen, uploads = _render_with_refs(tmp_path, single, 2)
    assert len(gen["medias"]) == 1 and uploads == ["scene.png"]      # sin referencias


def test_variants_and_thinking(tmp_path):
    model = {"id": "nano_banana_3", "medias": [{"roles": ["image_references", "mask"], "description": "(array, max 14)"}],
             "parameters": [{"name": "resolution", "options": ["1k", "2k", "4k", "8k"]},
                            {"name": "batch_size", "min": 1, "max": 4},
                            {"name": "thinking_level", "options": ["minimal", "medium", "high"]}],
             "aspect_ratios": ["auto", "16:9"]}
    calls: list = []
    src = tmp_path / "s.png"
    src.write_bytes(b"\x89PNG")

    async def go():
        async with Client(make_fake_server(calls, model=model, n_results=3)) as mcp_client:
            hf = HiggsfieldClient(mcp_client, http=fake_http([]))
            return await hf.render(image=src, model_id="nano_banana_3", prompt="p", dest=tmp_path / "o" / "r.png",
                                   resolution="8k", variants=3, thinking="high")

    paths = asyncio.run(go())
    params = [c for c in calls if c[0] == "generate_image_batch"][0][1][0]["params"]
    assert params["batch_size"] == 3 and params["thinking_level"] == "high" and params["resolution"] == "8k"
    assert [p.name for p in paths] == ["r_v1.png", "r_v2.png", "r_v3.png"]     # sin miniaturas repetidas


def test_options_ignored_when_model_lacks_them(tmp_path):
    calls: list = []
    src = tmp_path / "s.png"
    src.write_bytes(b"\x89PNG")

    async def go():
        async with Client(make_fake_server(calls)) as mcp_client:  # MODEL: sin batch ni thinking
            hf = HiggsfieldClient(mcp_client, http=fake_http([]))
            return await hf.render(image=src, model_id="nano_banana_pro", prompt="p", dest=tmp_path / "r.png",
                                   variants=4, thinking="high")

    paths = asyncio.run(go())
    params = [c for c in calls if c[0] == "generate_image_batch"][0][1][0]["params"]
    assert "batch_size" not in params and "thinking_level" not in params and len(paths) == 1


def test_upscale_topaz_and_bytedance(tmp_path):
    src = tmp_path / "img.png"
    src.write_bytes(b"\x89PNG")
    for method, expected in (("topaz", {"model": "topaz_image", "output_width": 4096, "output_height": 2304,
                                         "variant": "Standard V2"}),
                             ("bytedance", {"model": "bytedance_image_upscale", "resolution": "4k"})):
        calls: list = []

        async def go():
            async with Client(make_fake_server(calls)) as mcp_client:
                hf = HiggsfieldClient(mcp_client, http=fake_http([]))
                return await hf.upscale(src, method, tmp_path / f"out_{method}.png", (2048, 1152), scale=2)

        out = asyncio.run(go())
        params = [c for c in calls if c[0] == "generate_image_batch"][0][1][0]["params"]
        for k, v in expected.items():
            assert params[k] == v, (method, k)
        assert params["medias"][0]["role"] == "image_references" and params["use_unlim"] is False
        assert out.exists()
