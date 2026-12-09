from __future__ import annotations

import pytest

from rea.presets import PresetStore, build_prompt
from rea.worker import image_size


def test_defaults_are_copied_on_first_use(tmp_path):
    store = PresetStore(tmp_path / "presets.json")
    assert "Exterior - nublado suave" in store.names()
    assert (tmp_path / "presets.json").exists()


def test_crud(tmp_path):
    store = PresetStore(tmp_path / "presets.json")
    store.create("Mi preset", "lluvia ligera")
    assert PresetStore(tmp_path / "presets.json").get("Mi preset") == "lluvia ligera"
    store.update("Mi preset", "lluvia fuerte")
    assert store.get("Mi preset") == "lluvia fuerte"
    with pytest.raises(ValueError):
        store.create("Mi preset", "duplicado")
    store.delete("Mi preset")
    assert "Mi preset" not in PresetStore(tmp_path / "presets.json").names()


def test_build_prompt():
    assert build_prompt("Keep geometry.", "  sunset ") == "Keep geometry.\n\nsunset"
    assert build_prompt("Keep geometry.", "") == "Keep geometry."


def test_image_size_png_and_jpeg(tmp_path):
    png = tmp_path / "a.png"
    png.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00\x00\x00\rIHDR" + (1200).to_bytes(4, "big") + (1600).to_bytes(4, "big") + b"\x08\x02\x00\x00\x00")
    assert image_size(png) == (1200, 1600)

    jpg = tmp_path / "a.jpg"
    sof = b"\xff\xc0\x00\x11\x08" + (1080).to_bytes(2, "big") + (1920).to_bytes(2, "big") + b"\x03" + b"\x00" * 9
    jpg.write_bytes(b"\xff\xd8" + b"\xff\xe0\x00\x04\x00\x00" + sof)
    assert image_size(jpg) == (1920, 1080)


def test_live_area():
    from rea.framing import live_area

    # viewport ancho con render 16:9 -> barras a los lados
    assert live_area(1920, 800, 16 / 9) == (249, 0, 1422, 800)
    # viewport con barras arriba y abajo (como la captura del usuario)
    assert live_area(1000, 1000, 2.0) == (0, 250, 1000, 500)
    # misma proporción -> sin recorte
    assert live_area(1600, 900, 16 / 9) == (0, 0, 1600, 900)


def test_root_cause_unwraps_groups_without_builtin_type():
    """En Python 3.10 el grupo de errores no es BaseExceptionGroup: igual hay que desenvolverlo."""
    from rea.hf_client import HiggsfieldError
    from rea.worker import _friendly

    class FakeGroup(Exception):  # imita exceptiongroup.ExceptionGroup del backport
        def __init__(self, msg, excs):
            super().__init__(msg)
            self.exceptions = excs

    inner = HiggsfieldError("La generación falló (nsfw): bloqueado")
    nested = FakeGroup("unhandled errors in a TaskGroup", [FakeGroup("x", [inner])])
    assert _friendly(nested) == "La generación falló (nsfw): bloqueado"
    assert _friendly(FakeGroup("g", [ValueError("malo")])) == "ValueError: malo"


def test_looks_are_read_only_and_copies_keep_look_mode(tmp_path):
    from rea import looks

    store = PresetStore(tmp_path / "presets.json")
    look = looks.names()[3]
    assert look not in store.names() and look in store.look_names()
    assert "blade" in store.get(look)
    with pytest.raises(ValueError):
        store.update(look, "x")
    with pytest.raises(ValueError):
        store.delete(look)
    store.create("Mi contrapicado", "mi versión", look=look)
    again = PresetStore(tmp_path / "presets.json")
    assert again.get("Mi contrapicado") == "mi versión"
    assert again.look_of("Mi contrapicado") == look
    assert again.look_of("Exterior - nublado suave") is None
    prompt = looks.build_prompt("mi versión", look, has_refs=False)
    assert "never changes" in prompt and "fisheye" in prompt and "photorealistic" not in prompt.lower()


def test_look_families_formats_and_old_names():
    from rea import looks
    from rea.hf_client import choose_aspect

    titles = [t for t, _ in looks.groups()]
    assert titles == ["Looks exteriores · scene", "Looks interiores · scene"]
    assert len(looks.names()) == 25
    assert looks.canonical("Look 12 · Contraluz al atardecer") == "Ext 12 · Contraluz al atardecer"
    assert looks.default_format("Int 01 · Contemplación") == "4:5"
    p = looks.build_prompt(looks.recipe("Int 04 · Haz de luz"), "Int 04 · Haz de luz", has_refs=True, aspect="1:1")
    assert "1:1 square" in p and "never invent windows" in p and "The Local Project" in p
    assert "never for architecture, furniture" in p                    # referencia solo para luz
    for banned in ("photorealistic", "ultra realistic", "8k", "masterpiece"):
        assert banned not in p.lower()
    assert choose_aspect("4:5", ["auto", "1:1", "4:5"]) == "4:5"
    assert choose_aspect("4:5", ["auto", "1:1", "3:4", "16:9"]) == "3:4"   # el más parecido, nunca 'auto'


def test_looks_carry_fidelity_rules():
    from rea import looks

    for name in looks.names():
        p = looks.build_prompt(looks.recipe(name), name, has_refs=False, aspect="4:5")
        assert "Fidelity first" in p and p.rstrip().endswith(("no new architecture, furniture, openings or materials.",
                                                              "Do not redesign the building."))
    p = looks.build_prompt(looks.recipe("Int 10 · Sombra de follaje"), "Int 10 · Sombra de follaje", False, "4:5")
    assert "only if it already exists in the first image" in p
