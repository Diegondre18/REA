"""Pruebas del pegado por región (usa Qt sin pantalla)."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
QtGui = pytest.importorskip("PySide6.QtGui")
from PySide6 import QtCore, QtWidgets  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "max"))
import rea_region as rr  # noqa: E402

app = QtWidgets.QApplication.instance() or QtWidgets.QApplication([])


def solid(w, h, color):
    img = QtGui.QImage(w, h, QtGui.QImage.Format_ARGB32)
    img.fill(QtGui.QColor(color))
    return img


def test_outside_region_is_untouched_and_inside_is_replaced():
    base = solid(400, 300, "#204060")
    region = QtCore.QRect(100, 80, 160, 120)
    out = rr.composite(base, solid(160, 120, "#ff0000"), region, feather=8)
    # fuera: idéntico
    for x, y in [(0, 0), (99, 150), (261, 150), (150, 79), (150, 201), (399, 299)]:
        assert out.pixelColor(x, y).name() == "#204060", (x, y)
    # centro: reemplazado
    assert out.pixelColor(180, 140).name() == "#ff0000"
    # borde: mezcla (difuminado)
    edge = out.pixelColor(101, 140)
    assert edge.name() not in ("#ff0000", "#204060")


def test_context_rect_and_patch_alignment():
    region = QtCore.QRect(100, 100, 200, 100)
    ctx = rr.context_rect(region, 1000, 600)
    assert ctx.contains(region) and ctx != region
    assert rr.context_rect(QtCore.QRect(0, 0, 100, 100), 1000, 600).topLeft() == QtCore.QPoint(0, 0)  # no se sale
    # la IA devuelve el recorte a otra escala: el parche debe ser la región exacta
    result = solid(ctx.width() * 2, ctx.height() * 2, "#00ff00")
    patch = rr.patch_from_result(result, ctx, region)
    assert patch.size() == region.size()


def test_mask_is_white_inside():
    m = rr.make_mask(300, 200, QtCore.QRect(50, 50, 100, 60))
    assert m.pixelColor(60, 60).name() == "#ffffff"
    assert m.pixelColor(10, 10).name() == "#000000"
