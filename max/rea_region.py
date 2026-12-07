"""Generación por región (como el Region render de Corona), con Qt solamente.

Dos métodos, elegidos según el modelo:
  - 'mask': se manda la imagen completa + una máscara blanca en la región (modelos que la aceptan).
  - 'crop': se manda solo la región con un margen de contexto y luego se pega de vuelta.

En ambos casos el resultado final se arma pegando SOLO la región (con borde difuminado) sobre
la imagen base: fuera del rectángulo la imagen queda idéntica, píxel por píxel.
"""

from __future__ import annotations

try:
    from PySide6 import QtCore, QtGui
except ImportError:  # pragma: no cover
    from PySide2 import QtCore, QtGui

CONTEXT_MARGIN = 0.35   # margen de contexto alrededor de la región (modo recorte), proporción del lado
MIN_REGION_PX = 24      # regiones más pequeñas no tienen sentido


def clamp_rect(rect: QtCore.QRect, width: int, height: int) -> QtCore.QRect:
    return rect.intersected(QtCore.QRect(0, 0, width, height))


def context_rect(region: QtCore.QRect, width: int, height: int, margin: float = CONTEXT_MARGIN) -> QtCore.QRect:
    """La región ampliada con contexto alrededor, sin salirse de la imagen."""
    mx = round(region.width() * margin)
    my = round(region.height() * margin)
    grown = region.adjusted(-mx, -my, mx, my)
    return clamp_rect(grown, width, height)


def make_mask(width: int, height: int, region: QtCore.QRect) -> QtGui.QImage:
    """Máscara a tamaño completo: blanco = zona a cambiar, negro = no tocar."""
    mask = QtGui.QImage(width, height, QtGui.QImage.Format_RGB32)
    mask.fill(QtGui.QColor("black"))
    p = QtGui.QPainter(mask)
    p.fillRect(region, QtGui.QColor("white"))
    p.end()
    return mask


def feather_px(region: QtCore.QRect, ratio: float = 0.06) -> int:
    return max(4, min(64, round(min(region.width(), region.height()) * ratio)))


def patch_from_result(result: QtGui.QImage, source_rect: QtCore.QRect, region: QtCore.QRect) -> QtGui.QImage:
    """Saca del resultado de la IA la parte que corresponde a la región.

    'result' es la IA de lo que se mandó (la imagen completa en modo máscara, o el recorte
    con contexto en modo recorte); 'source_rect' es qué parte de la base se mandó.
    """
    scaled = result.scaled(source_rect.size(), QtCore.Qt.IgnoreAspectRatio, QtCore.Qt.SmoothTransformation)
    local = region.translated(-source_rect.topLeft())
    return scaled.copy(local)


def composite(base: QtGui.QImage, patch: QtGui.QImage, region: QtCore.QRect, feather: int | None = None) -> QtGui.QImage:
    """Pega 'patch' en 'region' sobre 'base' con un borde difuminado hacia adentro."""
    feather = feather_px(region) if feather is None else feather
    out = base.convertToFormat(QtGui.QImage.Format_ARGB32)
    piece = patch.convertToFormat(QtGui.QImage.Format_ARGB32_Premultiplied)
    if piece.size() != region.size():
        piece = piece.scaled(region.size(), QtCore.Qt.IgnoreAspectRatio, QtCore.Qt.SmoothTransformation)
    # Máscara de opacidad: 0 en el borde de la región, 1 a 'feather' px hacia adentro.
    alpha = QtGui.QImage(region.size(), QtGui.QImage.Format_ARGB32_Premultiplied)
    alpha.fill(QtCore.Qt.transparent)
    p = QtGui.QPainter(alpha)
    p.setPen(QtCore.Qt.NoPen)
    steps = max(1, feather)
    for i in range(steps):
        a = (i + 1) / steps
        p.setBrush(QtGui.QColor(0, 0, 0, round(255 * a)))
        p.setCompositionMode(QtGui.QPainter.CompositionMode_Source)
        r = QtCore.QRect(i, i, region.width() - 2 * i, region.height() - 2 * i)
        if r.width() <= 0 or r.height() <= 0:
            break
        p.drawRect(r)
    p.end()
    p = QtGui.QPainter(piece)
    p.setCompositionMode(QtGui.QPainter.CompositionMode_DestinationIn)
    p.drawImage(0, 0, alpha)
    p.end()
    p = QtGui.QPainter(out)
    p.drawImage(region.topLeft(), piece)
    p.end()
    return out
