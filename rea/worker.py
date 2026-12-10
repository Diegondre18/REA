"""Proceso aparte que habla con Higgsfield. 3ds Max lo lanza y lee su salida.

Cada línea de stdout es un JSON: {"event": "status"|"done"|"error"|..., ...}

Uso:
  python -m rea.worker login
  python -m rea.worker logout
  python -m rea.worker balance
  python -m rea.worker models
  python -m rea.worker generate --image render.png --preset "Exterior - nublado suave" [--prompt "..."]
                                [--model nano_banana_pro] [--resolution 2k] [--out carpeta] [--name base]
"""

from __future__ import annotations

import argparse
import asyncio
import traceback
import json
import sys
from datetime import datetime
from pathlib import Path

from . import hf_client, looks
from .auth import FileTokenStorage
from .presets import PresetStore, build_prompt
from .settings import load_settings


def emit(event: str, **data) -> None:
    print(json.dumps({"event": event, **data}, ensure_ascii=False), flush=True)


def image_size(path: Path) -> tuple[int, int] | None:
    """Lee ancho y alto de un PNG o JPEG sin depender de librerías externas."""
    data = path.read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")
    if data[:2] == b"\xff\xd8":
        i = 2
        while i < len(data) - 9:
            if data[i] != 0xFF:
                i += 1
                continue
            marker = data[i + 1]
            if marker in (0xC0, 0xC1, 0xC2):
                return int.from_bytes(data[i + 7:i + 9], "big"), int.from_bytes(data[i + 5:i + 7], "big")
            i += 2 + int.from_bytes(data[i + 2:i + 4], "big")
    return None


def output_path(out_dir: str, base_name: str) -> Path:
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return Path(out_dir) / f"{base_name}_{stamp}.png"


async def run(args: argparse.Namespace) -> int:
    cfg = load_settings()
    url = cfg["mcp_url"]
    status = lambda msg: emit("status", msg=msg)  # noqa: E731

    if args.cmd == "logout":
        FileTokenStorage().clear()
        emit("done", msg="Sesión cerrada.")
        return 0

    if args.cmd == "generate" and not Path(args.image).exists():
        raise hf_client.HiggsfieldError(f"No existe la imagen {args.image}")

    # Si la sesión de Higgsfield venció y no se pudo renovar sola, se abre el navegador para
    # volver a entrar en cualquier comando (antes solo en 'login', y generar fallaba).
    interactive = args.cmd != "quote"  # cotizar va en segundo plano: nunca abre el navegador
    status("Conectando con Higgsfield...")
    async with hf_client.connect(url, interactive=interactive, status=status) as hf:
        if args.cmd == "login":
            emit("done", msg="Conectado a Higgsfield.", balance=await hf.balance())
        elif args.cmd == "balance":
            emit("done", balance=await hf.balance())
        elif args.cmd == "upscale":
            image = Path(args.image)
            if not image.exists():
                raise hf_client.HiggsfieldError(f"No existe la imagen {image}")
            tag = f"x{args.scale}" if args.method == "topaz" else args.resolution
            dest = Path(args.out or image.parent) / f"{image.stem}_{tag}.png"
            result = await hf.upscale(image, args.method, dest, image_size(image), scale=args.scale,
                                      resolution=args.resolution)
            try:
                bal = await hf.balance()
            except Exception:
                bal = None
            emit("done", path=str(result), paths=[str(result)], msg=f"Escalada: {result.name}", balance=bal)
        elif args.cmd == "quote":
            emit("done", quote={"model": args.model, "costs": await hf.quote_all(args.model)})
        elif args.cmd == "models":
            models = await hf.list_image_models()
            emit("done", models=[
                {"id": m.get("id"), "name": m.get("name"), "provider": m.get("provider_name"),
                 "aspect_ratios": m.get("aspect_ratios"), "purpose": m.get("purpose"),
                 "required": [p.get("name") for p in m.get("parameters") or [] if p.get("required") == "required"],
                 "roles": sorted({r for md in m.get("medias") or [] for r in md.get("roles") or []}),
                 "max_images": hf_client.max_images(m),
                 "resolutions": hf_client.resolutions(m),
                 "batch_max": hf_client.batch_max(m),
                 "thinking": hf_client.thinking_levels(m)}
                for m in models
            ])
        elif args.cmd == "generate":
            image = Path(args.image)
            preset_text = args.prompt
            if preset_text is None and args.preset:
                preset_text = PresetStore().get(args.preset)
            if args.look:
                # Look de referencia: cambia la mirada (cámara, luz, contexto), nunca la arquitectura.
                prompt = looks.build_prompt(preset_text or "", args.look, has_refs=bool(args.ref), aspect=args.aspect)
            else:
                prompt = (preset_text or "").strip() if args.no_base else build_prompt(cfg["base_prompt"], preset_text or "")
            if args.ref and not args.no_base and not args.look:
                prompt += ("\n\nImage 1 is the scene to transform. The additional images are references: reproduce "
                           "the objects, materials or style they show as faithfully as possible, adapted to the "
                           "perspective, scale and lighting of image 1. Keep the camera and composition of image 1.")
            dest = output_path(args.out or cfg["output_dir"], args.name or cfg["base_name"])
            results = await hf.render(
                image=image,
                model_id=args.model or cfg["model"],
                prompt=prompt,
                dest=dest,
                resolution=args.resolution or cfg["resolution"],
                size=image_size(image),
                use_unlim=bool(cfg.get("use_unlim", False)),
                mask=Path(args.mask) if args.mask else None,
                refs=[Path(r) for r in args.ref or []],
                aspect=args.aspect,
                variants=max(1, min(4, args.variants or 1)),
                thinking=args.thinking,
            )
            try:
                bal = await hf.balance()  # saldo actualizado tras descontar la generación
            except Exception:
                bal = None
            msg = f"Listo: {results[0].name}" if len(results) == 1 else f"{len(results)} variantes listas"
            emit("done", path=str(results[0]), paths=[str(r) for r in results], msg=msg, balance=bal)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="rea.worker")
    sub = parser.add_subparsers(dest="cmd", required=True)
    for name in ("login", "logout", "balance", "models"):
        sub.add_parser(name)
    up = sub.add_parser("upscale")
    up.add_argument("--image", required=True)
    up.add_argument("--method", choices=["bytedance", "topaz"], default="bytedance")
    up.add_argument("--scale", type=int, choices=[1, 2, 4], default=2, help="Solo Topaz: ×1 (mejora), ×2 o ×4.")
    up.add_argument("--resolution", choices=["2k", "4k"], default="4k", help="Solo ByteDance.")
    up.add_argument("--out")
    quote = sub.add_parser("quote")
    quote.add_argument("--model", required=True)
    gen = sub.add_parser("generate")
    gen.add_argument("--image", required=True)
    gen.add_argument("--preset")
    gen.add_argument("--prompt", help="Texto libre; si se da, reemplaza al preset.")
    gen.add_argument("--model")
    gen.add_argument("--resolution")
    gen.add_argument("--out")
    gen.add_argument("--name")
    gen.add_argument("--mask", help="Máscara de región (blanco = zona a editar).")
    gen.add_argument("--ref", action="append", help="Imagen de referencia (se puede repetir).")
    gen.add_argument("--look", help="Nombre del look de referencia (usa su instrucción base, no la de mantener cámara).")
    gen.add_argument("--variants", type=int, default=1, help="Cuántas variantes (1-4) si el modelo lo permite.")
    gen.add_argument("--thinking", choices=["minimal", "medium", "high"], help="Nivel de razonamiento si el modelo lo permite.")
    gen.add_argument("--aspect", help="Formato de salida, p. ej. 16:9, 4:5, 1:1 (si no, la proporción de la imagen).")
    gen.add_argument("--no-base", action="store_true", help="Usar el prompt tal cual, sin las instrucciones fijas.")
    args = parser.parse_args(argv)
    try:
        return asyncio.run(run(args))
    except Exception as exc:  # cualquier fallo se reporta como evento para el panel
        traceback.print_exc()  # detalle completo al registro (stderr -> ~/.rea/worker.log)
        emit("error", msg=_friendly(exc))
        return 1


def root_cause(exc: BaseException) -> BaseException:
    """Saca el error real de los grupos de errores de anyio.

    En Python 3.11+ son BaseExceptionGroup; en 3.10 vienen del paquete 'exceptiongroup',
    que no es la misma clase. Por eso se reconocen por su atributo 'exceptions'.
    """
    seen = 0
    while seen < 20:
        inner = getattr(exc, "exceptions", None)
        if not inner:
            break
        exc = inner[0]
        seen += 1
    return exc


def _friendly(exc: BaseException) -> str:
    exc = root_cause(exc)
    if isinstance(exc, hf_client.HiggsfieldError):
        return str(exc)
    return f"{type(exc).__name__}: {exc}"


if __name__ == "__main__":
    sys.exit(main())
