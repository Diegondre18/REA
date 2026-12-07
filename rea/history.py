"""Historial de generaciones: cada entrada guarda una copia del render de origen.

La copia permite volver a trabajar sobre un render aunque después se capture otro (la
captura siempre se escribe en el mismo archivo). El resultado de la IA no se copia: se
guarda la ruta del archivo que quedó en la carpeta de salida del usuario.
"""

from __future__ import annotations

import json
import shutil
import uuid
from datetime import datetime
from pathlib import Path

from .settings import rea_home

MAX_ENTRIES = 300


class HistoryStore:
    def __init__(self, root: Path | None = None):
        self.root = Path(root) if root else rea_home() / "history"
        self.sources = self.root / "sources"
        self.thumbs = self.root / "thumbs"
        self.index = self.root / "index.json"
        for folder in (self.root, self.sources, self.thumbs):
            folder.mkdir(parents=True, exist_ok=True)
        self._entries: list[dict] = self._load()

    # -- persistencia
    def _load(self) -> list[dict]:
        if not self.index.exists():
            return []
        try:
            data = json.loads(self.index.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []
        except (OSError, ValueError):
            return []

    def _save(self) -> None:
        tmp = self.index.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._entries, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.index)

    # -- operaciones
    def entries(self) -> list[dict]:
        """Más reciente primero."""
        return list(self._entries)

    def get(self, entry_id: str) -> dict | None:
        return next((e for e in self._entries if e["id"] == entry_id), None)

    def add(self, source: str | Path, result: str | Path, **meta) -> dict:
        entry_id = datetime.now().strftime("%Y%m%d_%H%M%S_") + uuid.uuid4().hex[:6]
        source = Path(source)
        kept = self.sources / f"{entry_id}{source.suffix.lower() or '.png'}"
        if source.exists():
            shutil.copy2(source, kept)
        entry = {
            "id": entry_id,
            "created": datetime.now().isoformat(timespec="seconds"),
            "source": str(kept),
            "result": str(Path(result)),
            **{k: v for k, v in meta.items() if v is not None},
        }
        self._entries.insert(0, entry)
        for old in self._entries[MAX_ENTRIES:]:
            self._delete_files(old)
        self._entries = self._entries[:MAX_ENTRIES]
        self._save()
        return entry

    def remove(self, entry_id: str) -> None:
        """Quita la entrada y su copia del render. El resultado del usuario no se borra."""
        entry = self.get(entry_id)
        if entry is None:
            return
        self._delete_files(entry)
        self._entries = [e for e in self._entries if e["id"] != entry_id]
        self._save()

    def thumb_path(self, entry_id: str) -> Path:
        return self.thumbs / f"{entry_id}.jpg"

    def _delete_files(self, entry: dict) -> None:
        for path in (Path(entry.get("source", "")), self.thumb_path(entry["id"])):
            try:
                if path.is_file() and self.root in path.parents:
                    path.unlink()
            except OSError:
                pass
