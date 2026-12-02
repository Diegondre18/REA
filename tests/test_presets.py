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
