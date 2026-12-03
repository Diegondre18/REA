"""Encuentra el Python del sistema que tiene instaladas las dependencias del worker.

En Windows, 3ds Max puede no ver el Python recién instalado (si Max ya estaba abierto) y
'python' termina apuntando al atajo de la Microsoft Store (carpeta WindowsApps), que nunca
responde. Aquí se buscan instalaciones reales y se comprueba que tengan 'mcp'.
"""

from __future__ import annotations

import glob
import os
import re
import subprocess
from pathlib import Path
from typing import Callable, Iterable

CREATE_NO_WINDOW = 0x08000000  # para no mostrar consolas negras desde 3ds Max


def _version_key(path: str) -> tuple[int, ...]:
    m = re.search(r"Python(\d)(\d+)", path, re.IGNORECASE)
    return (int(m.group(1)), int(m.group(2))) if m else (0, 0)


def windows_candidates(env: dict[str, str] | None = None, globber: Callable[[str], list[str]] = glob.glob) -> list[str]:
    env = dict(os.environ if env is None else env)
    found: list[str] = []
    patterns = [
        os.path.join(env.get("LOCALAPPDATA", ""), "Programs", "Python", "Python3*", "python.exe"),
        os.path.join(env.get("ProgramFiles", r"C:\Program Files"), "Python3*", "python.exe"),
        os.path.join(env.get("ProgramFiles(x86)", r"C:\Program Files (x86)"), "Python3*", "python.exe"),
        r"C:\Python3*\python.exe",
    ]
    for pattern in patterns:
        found.extend(sorted(globber(pattern), key=_version_key, reverse=True))
    # Lo que haya en el PATH, menos el atajo de la Microsoft Store y el Python de Autodesk.
    for folder in env.get("PATH", "").split(os.pathsep):
        exe = os.path.join(folder, "python.exe")
        low = folder.lower()
        if "windowsapps" in low or "autodesk" in low:
            continue
        if os.path.isfile(exe):
            found.append(exe)
    unique: list[str] = []
    for exe in found:
        key = os.path.normcase(os.path.abspath(exe))
        if key not in {os.path.normcase(os.path.abspath(u)) for u in unique}:
            unique.append(exe)
    return unique


def has_worker_deps(exe: str, timeout: float = 20) -> bool:
    kwargs = {"creationflags": CREATE_NO_WINDOW} if os.name == "nt" else {}
    env = {k: v for k, v in os.environ.items() if k not in ("PYTHONHOME", "PYTHONPATH")}
    try:
        proc = subprocess.run(
            [exe, "-c", "import mcp, httpx2"], capture_output=True, timeout=timeout, env=env, **kwargs
        )
        return proc.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def find_python(
    configured: str = "",
    candidates: Iterable[str] | None = None,
    check: Callable[[str], bool] = has_worker_deps,
) -> str | None:
    """Devuelve el primer Python válido: el configurado (si sirve) o uno detectado."""
    if configured and Path(configured).exists() and check(configured):
        return configured
    if candidates is None:
        candidates = windows_candidates() if os.name == "nt" else ["python3"]
    for exe in candidates:
        if check(exe):
            return exe
    return None
