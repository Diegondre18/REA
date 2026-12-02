"""Presets de prompt: guardar, actualizar, cargar y borrar (como New/Update/Load/Delete)."""

from __future__ import annotations

import json
from pathlib import Path

from .settings import rea_home

DEFAULT_PRESETS_FILE = Path(__file__).with_name("presets_default.json")


class PresetStore:
    """Guarda los presets en un JSON {nombre: texto}. La primera vez copia los de fábrica."""

    def __init__(self, path: Path | None = None):
        self.path = Path(path) if path else rea_home() / "presets.json"
        self._presets: dict[str, str] = {}
        self.reload()

    def reload(self) -> None:
        if self.path.exists():
            self._presets = json.loads(self.path.read_text(encoding="utf-8"))
        else:
            self._presets = json.loads(DEFAULT_PRESETS_FILE.read_text(encoding="utf-8"))
            self._save()

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self._presets, indent=2, ensure_ascii=False), encoding="utf-8")

    def names(self) -> list[str]:
        return list(self._presets)

    def get(self, name: str) -> str:
        return self._presets[name]

    def create(self, name: str, text: str) -> None:
        name = name.strip()
        if not name:
            raise ValueError("El preset necesita un nombre.")
        if name in self._presets:
            raise ValueError(f"Ya existe un preset llamado '{name}'.")
        self._presets[name] = text
        self._save()

    def update(self, name: str, text: str) -> None:
        if name not in self._presets:
            raise KeyError(name)
        self._presets[name] = text
        self._save()

    def delete(self, name: str) -> None:
        del self._presets[name]
        self._save()


def build_prompt(base_prompt: str, preset_text: str) -> str:
    """Une las instrucciones fijas de fidelidad con el texto del preset."""
    parts = [p.strip() for p in (base_prompt, preset_text) if p and p.strip()]
    return "\n\n".join(parts)
