# -*- coding: utf-8 -*-
"""Abre la ventana de Tablado. Lo ejecuta el macroScript 'Tablado'.

El codigo se carga desde la carpeta donde descargaste Tablado (guardada por
el instalador en scripts\\Tablado\\ruta.txt) y se recarga cada vez: para
actualizar basta con reemplazar los archivos de esa carpeta y volver a
abrir la ventana, sin reiniciar 3ds Max.
"""
import importlib
import io
import os
import sys

from pymxs import runtime as rt

_home = os.path.join(rt.getDir(rt.Name("userScripts")), "Tablado")
_dir = _home
try:
    with io.open(os.path.join(_home, "ruta.txt"), encoding="utf-8-sig") as _f:
        _p = _f.read().strip()
    if _p and os.path.isfile(os.path.join(_p, "tablado_max.py")):
        _dir = _p
except (IOError, OSError):
    pass

_dir = os.path.normpath(_dir)
sys.path = [p for p in sys.path if os.path.normpath(p) not in (_dir, os.path.normpath(_home))]
sys.path.insert(0, _dir)

for _m in ("tablado_max", "tablado_core"):
    sys.modules.pop(_m, None)
importlib.invalidate_caches()

import tablado_max  # noqa: E402

print("Tablado: codigo cargado desde %s" % _dir)
tablado_max.show()
