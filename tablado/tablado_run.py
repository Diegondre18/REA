# -*- coding: utf-8 -*-
"""Abre la ventana de Tablado. Lo ejecuta el macroScript 'Tablado'."""
import importlib
import os
import sys

from pymxs import runtime as rt

_dir = os.path.join(rt.getDir(rt.Name("userScripts")), "Tablado")
if _dir not in sys.path:
    sys.path.insert(0, _dir)

import tablado_core  # noqa: E402
import tablado_max  # noqa: E402

importlib.reload(tablado_core)
importlib.reload(tablado_max)
tablado_max.show()
