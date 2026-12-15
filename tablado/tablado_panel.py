# -*- coding: utf-8 -*-
"""Abre la ventana de Tablado dentro de 3ds Max.

Ejecutar en 3ds Max: Scripting > Run Script... > tablado_panel.py
(o usar install_tablado.ms para crear el boton de la barra de herramientas).

Cada vez que se abre vuelve a cargar el codigo desde esta carpeta, asi que
una actualizacion (boton "Actualizar plugin" = git pull) no requiere
reiniciar 3ds Max.
"""
import os
import sys

PANEL_FILE = os.path.abspath(__file__)  # se guarda ya: en 3ds Max '__file__' es compartido y puede cambiar
PANEL_DIR = os.path.dirname(PANEL_FILE)
REPO_ROOT = os.path.dirname(PANEL_DIR)
for _p in (REPO_ROOT, PANEL_DIR):
    if _p in sys.path:
        sys.path.remove(_p)
    sys.path.insert(0, _p)

# Olvidar la version cargada antes para leer los archivos nuevos del disco.
for _name in ("tablado_max", "tablado_core"):
    sys.modules.pop(_name, None)

import tablado_max  # noqa: E402

tablado_max.PANEL_FILE = PANEL_FILE
print("Tablado v%s cargado desde %s" % (tablado_max.core.__version__, PANEL_DIR))
tablado_max.show()
