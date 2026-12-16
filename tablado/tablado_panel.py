# -*- coding: utf-8 -*-
"""Puente de version: Tablado ahora es un modificador.

La ventana anterior (hasta la v0.4) abria este archivo al actualizarse. Ahora
este archivo cierra esa ventana y corre install_tablado.ms, que carga el
modificador y cambia el boton de la barra para que lo agregue a la seleccion.
"""
import builtins
import os

from pymxs import runtime as rt

HERE = os.path.dirname(os.path.abspath(__file__))

_old = getattr(builtins, "_tablado_dialog", None)
if _old is not None:
    try:
        _old.close()
        _old.deleteLater()
    except RuntimeError:
        pass
    builtins._tablado_dialog = None

rt.fileIn(os.path.join(HERE, "install_tablado.ms"))
