"""Panel REALIZE (scene) dentro de 3ds Max.

Ejecutar en 3ds Max: Scripting > Run Script... > rea_panel.py
(o usar install_rea.ms para crear un botón de barra de herramientas).

El panel solo usa lo que trae 3ds Max (pymxs + PySide). La conexión con Higgsfield
corre en un proceso aparte (python -m rea.worker) para no instalar nada dentro de Max.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

PANEL_FILE = Path(__file__).resolve()  # se guarda ya: en 3ds Max '__file__' es compartido y puede cambiar
REPO_ROOT = PANEL_FILE.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

if str(PANEL_FILE.parent) not in sys.path:
    sys.path.insert(0, str(PANEL_FILE.parent))

# Al reabrir el panel se vuelve a cargar el código de 'rea' (por si se actualizó) sin reiniciar 3ds Max.
for _name in [m for m in sys.modules if m in ("rea", "rea_brand", "rea_region") or m.startswith("rea.")]:
    del sys.modules[_name]

try:  # 3ds Max 2025+ usa PySide6; 2023-2024 usan PySide2
    from PySide6 import QtCore, QtGui, QtWidgets
except ImportError:  # pragma: no cover
    from PySide2 import QtCore, QtGui, QtWidgets

try:
    from pymxs import runtime as rt
except ImportError:  # fuera de 3ds Max (para probar la interfaz)
    rt = None

from rea.presets import PresetStore
import rea_brand as brand
import rea_region
from rea import looks, models_catalog
from rea.framing import live_area
from rea.history import HistoryStore
from rea.pyfind import find_python
from rea.settings import load_settings, rea_home, save_settings

# (clave, texto en el menú)
SOURCES = [
    ("lightmix", "Corona · LightMix"),
    ("corona_beauty", "Corona · Beauty (con post)"),
    ("last", "Último render (V-Ray, Arnold, otros)"),
    ("viewport", "Viewport activo"),
    ("file", "Archivo de imagen..."),
]
RESOLUTIONS = ["1k", "2k", "4k", "8k"]
THINKING = [("minimal", "Rápida"), ("medium", "Normal"), ("high", "Alta")]
# (texto del menú, opciones del worker 'upscale')
# Precios de Topaz confirmados en Higgsfield: ×1 = 2, ×2 = 2, ×4 = 5 créditos.
UPSCALE_OPTIONS = [
    ("×2 · Topaz Standard  —  2 créditos", {"method": "topaz", "scale": 2}),
    ("×4 · Topaz Standard  —  5 créditos", {"method": "topaz", "scale": 4}),
    ("×1 · Topaz (mejora sin agrandar)  —  2 créditos", {"method": "topaz", "scale": 1}),
    ("4K · ByteDance  —  2 créditos", {"method": "bytedance", "resolution": "4k"}),
]
WORKER_TIMEOUT_SECONDS = 20 * 60
CREATE_NO_WINDOW = 0x08000000  # sin ventanas negras de consola en Windows
NO_RESPONSE_SECONDS = 45  # si Python no dice nada en este tiempo, algo está mal
THUMB_W, THUMB_H = 132, 76   # miniaturas del historial
REF_W, REF_H = 72, 50        # miniaturas de referencias
HISTORY_SHOWN = 80            # cuántas se muestran en la franja
QUOTE_MAX_AGE = 3 * 86400     # los precios se vuelven a consultar cada 3 días
PROVIDER_ROLE = QtCore.Qt.UserRole + 1
# Instrucción para regiones sobre el render: que el cambio siga viéndose como el render, no como foto.
STYLE_RENDER = ("Keep the same 3D render look as the rest of the image: the same shading style, material quality, "
                "lighting, sharpness and color, so the change blends with the render. Do not make it look like a photograph.")


# ---------------------------------------------------------------- captura en 3ds Max

def _corona():
    """Interfaz MAXScript de Corona (CoronaRenderer.CoronaFp), o un error claro si no está."""
    try:
        fp = rt.CoronaRenderer.CoronaFp
    except Exception:
        fp = None
    if fp is None:
        raise RuntimeError("No encontré Corona en este 3ds Max. Usa 'Último render' para otros motores.")
    return fp


def capture_corona_beauty(dest: Path) -> Path:
    """Beauty del frame buffer de Corona con tone mapping y post-proceso, sin el sello de render."""
    bmp = _corona().getVfbContent(0, True, False)
    if bmp is None:
        raise RuntimeError("El frame buffer de Corona está vacío. Renderiza primero.")
    return _save_bitmap(bmp, dest)


def capture_corona_lightmix(dest: Path) -> Path:
    """LightMix tal como está en el frame buffer de Corona.

    Se usa 'saveAllElements' (el botón 'Save all' del VFB) en una carpeta temporal y se toma el
    archivo de LightMix: así no hay que adivinar en qué posición del VFB está ese canal.
    """
    fp = _corona()
    try:
        if int(fp.numLightMixChannels()) < 1:
            raise RuntimeError("Este render no tiene LightMix. Agrégalo en Render Setup > Corona > LightMix y renderiza.")
    except RuntimeError:
        raise
    except Exception:
        pass  # versiones sin numLightMixChannels: se intenta igual
    tmp = dest.parent / "corona_elements"
    tmp.mkdir(parents=True, exist_ok=True)
    for old in tmp.glob("*"):
        try:
            old.unlink()
        except OSError:
            pass
    fp.saveAllElements(str(tmp / "realize.png"))
    found = pick_lightmix_file(tmp)
    if found is None:
        raise RuntimeError("Corona no guardó un elemento LightMix. ¿El render ya terminó y tiene LightMix?")
    bmp = rt.openBitMap(str(found))
    try:
        return _save_bitmap(bmp, dest)
    finally:
        rt.close(bmp)


def pick_lightmix_file(folder: Path) -> Path | None:
    """El archivo de LightMix entre los elementos que guardó Corona (el primero si hay varios)."""
    images = sorted(p for p in Path(folder).iterdir() if p.suffix.lower() in (".png", ".jpg", ".jpeg", ".tif", ".tiff", ".exr"))
    matches = [p for p in images if "lightmix" in p.stem.lower().replace("_", "").replace(" ", "")]
    return matches[0] if matches else None


def capture_last_render(dest: Path) -> Path:
    """Guarda la última imagen renderizada (V-Ray, Corona, Arnold, Scanline...)."""
    bmp = rt.getLastRenderedImage(copy=True)
    if bmp is None:
        raise RuntimeError("No hay un render reciente. Haz un render rápido primero.")
    return _save_bitmap(bmp, dest)


def capture_viewport(dest: Path) -> Path:
    """Captura el viewport activo tal como se renderizaría, sin textos ni cuadrícula.

    Esconde un instante los textos del viewport y la cuadrícula, activa Safe Frames (para que
    el encuadre sea el del render), toma la imagen, deja todo como estaba y recorta solo el
    área de render. No toca la línea de tiempo ni el modo de visualización.
    """
    restore = []

    def hide(getter, setter, value):
        try:
            old = getter()
            setter(value)
            restore.append(lambda: setter(old))
        except Exception:
            pass  # si esta versión de Max no tiene la opción, se sigue sin ella

    idx = rt.viewport.activeViewport
    try:
        hide(lambda: rt.ViewportButtonMgr.EnableButtons,
             lambda v: setattr(rt.ViewportButtonMgr, "EnableButtons", v), False)
        hide(lambda: rt.viewport.getGridVisibility(idx),
             lambda v: rt.viewport.setGridVisibility(idx, v), False)
        hide(lambda: rt.displaySafeFrames,
             lambda v: setattr(rt, "displaySafeFrames", v), True)
        rt.completeRedraw()
        bmp = rt.gw.getViewportDib()
    finally:
        for undo in reversed(restore):
            try:
                undo()
            except Exception:
                pass
        try:
            rt.completeRedraw()
        except Exception:
            pass
    if bmp is None:
        raise RuntimeError("No se pudo leer el viewport activo.")
    aspect = float(rt.renderWidth) / float(rt.renderHeight) * float(rt.renderPixelAspect or 1.0)
    x, y, w, h = live_area(int(bmp.width), int(bmp.height), aspect)
    if (w, h) == (int(bmp.width), int(bmp.height)):
        return _save_bitmap(bmp, dest)
    cropped = rt.bitmap(w, h)
    rt.pasteBitmap(bmp, cropped, rt.Box2(x, y, w, h), rt.Point2(0, 0))
    return _save_bitmap(cropped, dest)


def _save_bitmap(bmp, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    out = rt.copy(bmp)
    out.filename = str(dest)
    rt.save(out)
    rt.close(out)
    return dest


# ---------------------------------------------------------------- vista comparativa

class CompareView(QtWidgets.QFrame):
    """Visor tipo frame buffer: compara render e IA por mezcla (opacidad) o por cortina.

    En modo cortina se arrastra la línea sobre la imagen: a la izquierda el render, a la
    derecha la IA. Las imágenes escaladas se guardan en caché para no reescalar la imagen
    completa en cada movimiento (importante con imágenes 4K dentro de 3ds Max).
    """

    MIX, WIPE = "mix", "wipe"

    def __init__(self, parent=None, on_split=None, on_region=None):
        super().__init__(parent)
        self.setObjectName("Canvas")
        self.source_file: str | None = None
        self.result_file: str | None = None
        self.labels = ("RENDER", "IA")
        self.zoom = 1.0                          # 1 = ajustado a la pantalla
        self.center = QtCore.QPointF(0.5, 0.5)   # centro visible, en coordenadas normalizadas de la imagen
        self._pan = None
        self.region_tool = False
        self.region_on = "result"  # "result" (IA) o "source" (render)
        self.region: QtCore.QRectF | None = None  # en coordenadas normalizadas de la imagen (0..1)
        self.on_region = on_region
        self._region_drag = None  # ("new"|"move"|"tl"|"tr"|"bl"|"br", punto inicial, región inicial)
        self.setMinimumSize(320, 240)
        self.setMouseTracking(True)
        self.source: QtGui.QPixmap | None = None
        self.result: QtGui.QPixmap | None = None
        self.mode = self.MIX
        self.mix = 1.0
        self.split = 0.5
        self.on_split = on_split  # se avisa al panel para mover el deslizador
        self._cache_key = None
        self._scaled: tuple = (None, None)
        self._dragging = False

    # -- datos
    def set_images(self, source: str | None = None, result: str | None = None):
        if source:
            self.source = QtGui.QPixmap(source)
            self.source_file = source
        if result:
            self.result = QtGui.QPixmap(result)
            self.result_file = result
        self._cache_key = None
        self.update()

    def clear(self):
        self.labels = ("RENDER", "IA")
        self.reset_zoom()
        self.source = self.result = None
        self.source_file = self.result_file = None
        self._cache_key = None
        self.update()

    # -- herramienta región (sobre el resultado de la IA)
    def set_region_tool(self, on: bool):
        self.region_tool = on
        self.reset_zoom()  # la región se marca sobre la imagen completa
        self._region_drag = None
        self.setCursor(QtCore.Qt.CrossCursor if on else
                       (QtCore.Qt.SplitHCursor if self.mode == self.WIPE else QtCore.Qt.ArrowCursor))
        self.update()

    def set_region(self, rect: QtCore.QRectF | None):
        self.region = rect
        if self.on_region:
            self.on_region(self.region_pixels())
        self.update()

    def region_pixmap(self) -> QtGui.QPixmap | None:
        pix = self.source if self.region_on == "source" else self.result
        return pix if pix is not None and not pix.isNull() else None

    def region_file(self) -> str | None:
        return self.source_file if self.region_on == "source" else self.result_file

    def set_region_on(self, target: str):
        self.region_on = target
        self._cache_key = None
        self.set_region(self.region)  # avisa el nuevo tamaño en píxeles

    def region_pixels(self) -> QtCore.QRect | None:
        """La región en píxeles de la imagen sobre la que se marca (IA o render)."""
        pix = self.region_pixmap()
        if self.region is None or pix is None:
            return None
        w, h = pix.width(), pix.height()
        r = self.region.normalized()
        rect = QtCore.QRect(round(r.x() * w), round(r.y() * h), round(r.width() * w), round(r.height() * h))
        return rect.intersected(QtCore.QRect(0, 0, w, h))

    def _to_norm(self, pos: QtCore.QPointF) -> QtCore.QPointF:
        rect = self._target_rect()
        x = (pos.x() - rect.x()) / max(1, rect.width())
        y = (pos.y() - rect.y()) / max(1, rect.height())
        return QtCore.QPointF(min(1.0, max(0.0, x)), min(1.0, max(0.0, y)))

    def _region_widget_rect(self) -> QtCore.QRectF | None:
        if self.region is None:
            return None
        rect = self._target_rect()
        r = self.region.normalized()
        return QtCore.QRectF(rect.x() + r.x() * rect.width(), rect.y() + r.y() * rect.height(),
                             r.width() * rect.width(), r.height() * rect.height())

    def _region_hit(self, pos: QtCore.QPointF) -> str | None:
        wr = self._region_widget_rect()
        if wr is None:
            return None
        corners = {"tl": wr.topLeft(), "tr": wr.topRight(), "bl": wr.bottomLeft(), "br": wr.bottomRight()}
        for name, c in corners.items():
            if abs(pos.x() - c.x()) <= 9 and abs(pos.y() - c.y()) <= 9:
                return name
        return "move" if wr.contains(pos) else None

    def _region_press(self, pos: QtCore.QPointF):
        hit = self._region_hit(pos)
        start = self._to_norm(pos)
        if hit is None:
            self.region = QtCore.QRectF(start, start)
            hit = "br"
        self._region_drag = (hit, start, QtCore.QRectF(self.region.normalized()))

    def _region_move(self, pos: QtCore.QPointF):
        if not self._region_drag:
            cursor = {"tl": QtCore.Qt.SizeFDiagCursor, "br": QtCore.Qt.SizeFDiagCursor,
                      "tr": QtCore.Qt.SizeBDiagCursor, "bl": QtCore.Qt.SizeBDiagCursor,
                      "move": QtCore.Qt.SizeAllCursor}.get(self._region_hit(pos), QtCore.Qt.CrossCursor)
            self.setCursor(cursor)
            return
        kind, start, orig = self._region_drag
        now = self._to_norm(pos)
        r = QtCore.QRectF(orig)
        if kind == "move":
            dx = min(max(now.x() - start.x(), -orig.left()), 1 - orig.right())
            dy = min(max(now.y() - start.y(), -orig.top()), 1 - orig.bottom())
            r.translate(dx, dy)
        else:
            if "l" in kind:
                r.setLeft(now.x())
            if "r" in kind:
                r.setRight(now.x())
            if "t" in kind:
                r.setTop(now.y())
            if "b" in kind:
                r.setBottom(now.y())
        self.region = r
        self.update()

    def _region_release(self):
        self._region_drag = None
        px = self.region_pixels()
        if px is None or px.width() < 8 or px.height() < 8:
            self.region = None
        else:
            self.region = self.region.normalized()
        if self.on_region:
            self.on_region(self.region_pixels())
        self.update()

    def set_mix(self, value: float):
        self.mix = max(0.0, min(1.0, value))
        self.update()

    def set_split(self, value: float):
        self.split = max(0.0, min(1.0, value))
        self.update()

    def set_mode(self, mode: str):
        self.mode = mode
        self.setCursor(QtCore.Qt.SplitHCursor if mode == self.WIPE else QtCore.Qt.ArrowCursor)
        self.update()

    # -- geometría
    def _base(self):
        for pix in (self.source, self.result):
            if pix is not None and not pix.isNull():
                return pix
        return None

    def _target_rect(self) -> QtCore.QRect:
        base = self._base()
        area = self.contentsRect().adjusted(8, 8, -8, -8)
        if base is None or area.width() <= 0 or area.height() <= 0:
            return area
        size = base.size().scaled(area.size(), QtCore.Qt.KeepAspectRatio)
        x = area.x() + (area.width() - size.width()) // 2
        y = area.y() + (area.height() - size.height()) // 2
        return QtCore.QRect(x, y, size.width(), size.height())

    # -- zoom (rueda), 100% (doble clic) y desplazamiento (botón derecho o rueda presionada)
    def reset_zoom(self):
        self.zoom = 1.0
        self.center = QtCore.QPointF(0.5, 0.5)
        self.update()

    def _view_norm(self) -> QtCore.QRectF:
        """Parte visible de la imagen, en coordenadas normalizadas (0..1)."""
        size = 1.0 / self.zoom
        cx = min(max(self.center.x(), size / 2), 1 - size / 2)
        cy = min(max(self.center.y(), size / 2), 1 - size / 2)
        self.center = QtCore.QPointF(cx, cy)
        return QtCore.QRectF(cx - size / 2, cy - size / 2, size, size)

    def _max_zoom(self, rect: QtCore.QRect) -> float:
        base = self._base()
        if base is None or rect.width() <= 0:
            return 1.0
        return max(1.0, 4.0 * base.width() / rect.width())  # hasta 400% de la imagen real

    def _set_zoom(self, zoom: float, anchor: QtCore.QPointF | None = None):
        rect = self._target_rect()
        zoom = min(max(1.0, zoom), self._max_zoom(rect))
        if anchor is not None and rect.width() > 0:
            v = self._view_norm()
            fx = (anchor.x() - rect.x()) / rect.width()
            fy = (anchor.y() - rect.y()) / rect.height()
            px, py = v.x() + fx * v.width(), v.y() + fy * v.height()  # punto de la imagen bajo el cursor
            size = 1.0 / zoom
            self.center = QtCore.QPointF(px - (fx - 0.5) * size, py - (fy - 0.5) * size)
        self.zoom = zoom
        self.update()

    def wheelEvent(self, event):  # noqa: N802
        if self.region_tool or self._base() is None:
            return
        steps = event.angleDelta().y() / 120.0
        pos = QtCore.QPointF(event.position()) if hasattr(event, "position") else QtCore.QPointF(event.pos())
        self._set_zoom(self.zoom * (1.25 ** steps), pos)

    def mouseDoubleClickEvent(self, event):  # noqa: N802
        if self.region_tool or self._base() is None:
            return
        rect = self._target_rect()
        if self.zoom > 1.01:
            self.reset_zoom()
        else:  # 100%: un píxel de la imagen por píxel de pantalla
            self._set_zoom(self._base().width() / max(1, rect.width()), self._pos(event))

    def _blit(self, painter, rect: QtCore.QRect, pix, scaled):
        """Dibuja una imagen ajustada (caché) o la parte visible si hay zoom."""
        if self.zoom <= 1.001:
            painter.drawPixmap(rect.topLeft(), scaled)
            return
        v = self._view_norm()
        src = QtCore.QRectF(v.x() * pix.width(), v.y() * pix.height(), v.width() * pix.width(), v.height() * pix.height())
        painter.drawPixmap(QtCore.QRectF(rect), pix, src)

    def _draw_zoom_badge(self, painter, rect: QtCore.QRect):
        base = self._base()
        if self.zoom <= 1.001 or base is None:
            return
        pct = round(100 * rect.width() * self.zoom / base.width())
        text = f"{pct}%  ·  doble clic para ajustar"
        painter.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=0.6))
        w = painter.fontMetrics().horizontalAdvance(text) + 16
        box = QtCore.QRectF(rect.right() - w - 10, rect.bottom() - 30, w, 20)
        painter.setPen(QtCore.Qt.NoPen)
        painter.setBrush(QtGui.QColor(26, 26, 26, 200))
        painter.drawRoundedRect(box, 4, 4)
        painter.setPen(QtGui.QColor(brand.WHITE))
        painter.drawText(box, QtCore.Qt.AlignCenter, text)

    def _scaled_pixmaps(self, rect: QtCore.QRect):
        key = (rect.size().width(), rect.size().height(), id(self.source), id(self.result))
        if key != self._cache_key:
            def fit(pix):
                if pix is None or pix.isNull():
                    return None
                return pix.scaled(rect.size(), QtCore.Qt.IgnoreAspectRatio, QtCore.Qt.SmoothTransformation)
            self._scaled = (fit(self.source), fit(self.result))
            self._cache_key = key
        return self._scaled

    # -- dibujo
    def paintEvent(self, event):  # noqa: N802
        super().paintEvent(event)
        painter = QtGui.QPainter(self)
        painter.setRenderHint(QtGui.QPainter.Antialiasing)
        painter.setRenderHint(QtGui.QPainter.SmoothPixmapTransform)
        rect = self._target_rect()
        src, res = self._scaled_pixmaps(rect) if self._base() else (None, None)
        if src is None and res is None:
            painter.setPen(QtGui.QColor(250, 249, 246, 90))
            painter.setFont(brand.inter(9, QtGui.QFont.Light, spacing=1.2))
            painter.drawText(self.contentsRect(), QtCore.Qt.AlignCenter, "Sin imagen todavía")
            painter.end()
            return
        target = src if self.region_on == "source" else res
        if self.region_tool and target is not None:
            painter.drawPixmap(rect.topLeft(), target)
            self._draw_region(painter, rect)
        elif self.mode == self.WIPE and src is not None and res is not None:
            cut = rect.x() + round(rect.width() * self.split)
            self._blit(painter, rect, self.source, src)
            painter.save()
            painter.setClipRect(QtCore.QRect(cut, rect.y(), rect.right() - cut + 1, rect.height()))
            self._blit(painter, rect, self.result, res)
            painter.restore()
            self._draw_wipe_line(painter, rect, cut)
            self._draw_zoom_badge(painter, rect)
        else:
            if src is not None:
                self._blit(painter, rect, self.source, src)
            if res is not None:
                painter.setOpacity(self.mix if src is not None else 1.0)
                self._blit(painter, rect, self.result, res)
                painter.setOpacity(1.0)
            self._draw_zoom_badge(painter, rect)
        painter.end()

    def _draw_region(self, painter, rect):
        wr = self._region_widget_rect()
        if wr is None or wr.width() < 1 or wr.height() < 1:
            painter.setPen(QtGui.QColor(250, 249, 246, 170))
            painter.setFont(brand.inter(9, QtGui.QFont.Light, spacing=0.8))
            painter.fillRect(QtCore.QRect(rect.center().x() - 170, rect.top() + 14, 340, 28), QtGui.QColor(26, 26, 26, 200))
            painter.drawText(QtCore.QRect(rect.center().x() - 170, rect.top() + 14, 340, 28), QtCore.Qt.AlignCenter,
                             "Arrastra sobre la imagen para marcar la región")
            return
        # oscurecer lo que queda afuera
        outside = QtGui.QPainterPath()
        outside.addRect(QtCore.QRectF(rect))
        inside = QtGui.QPainterPath()
        inside.addRect(wr)
        painter.fillPath(outside.subtracted(inside), QtGui.QColor(0, 0, 0, 120))
        pen = QtGui.QPen(QtGui.QColor(brand.ORANGE), 1.5, QtCore.Qt.DashLine)
        painter.setPen(pen)
        painter.setBrush(QtCore.Qt.NoBrush)
        painter.drawRect(wr)
        painter.setPen(QtCore.Qt.NoPen)
        painter.setBrush(QtGui.QColor(brand.ORANGE))
        for c in (wr.topLeft(), wr.topRight(), wr.bottomLeft(), wr.bottomRight()):
            painter.drawRect(QtCore.QRectF(c.x() - 4, c.y() - 4, 8, 8))
        px = self.region_pixels()
        if px is not None:
            text = f"{px.width()} × {px.height()} px"
            painter.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=0.8))
            w = painter.fontMetrics().horizontalAdvance(text) + 14
            tag = QtCore.QRectF(wr.left(), wr.top() - 22 if wr.top() - 22 > rect.top() else wr.top() + 4, w, 18)
            painter.setBrush(QtGui.QColor(brand.ORANGE))
            painter.drawRoundedRect(tag, 3, 3)
            painter.setPen(QtGui.QColor(brand.BLACK))
            painter.drawText(tag, QtCore.Qt.AlignCenter, text)

    def _draw_wipe_line(self, painter, rect, cut):
        orange = QtGui.QColor(brand.ORANGE)
        painter.setPen(QtGui.QPen(orange, 2))
        painter.drawLine(cut, rect.top(), cut, rect.bottom())
        # tirador central
        center = QtCore.QPoint(cut, rect.center().y())
        painter.setBrush(orange)
        painter.setPen(QtCore.Qt.NoPen)
        painter.drawEllipse(center, 11, 11)
        painter.setPen(QtGui.QPen(QtGui.QColor(brand.BLACK), 2))
        for dx in (-4, 4):
            sign = -1 if dx < 0 else 1
            painter.drawLine(center.x() + dx, center.y() - 4, center.x() + dx + 3 * sign, center.y())
            painter.drawLine(center.x() + dx + 3 * sign, center.y(), center.x() + dx, center.y() + 4)
        # etiquetas a cada lado
        painter.setFont(brand.inter(7, QtGui.QFont.DemiBold, spacing=1.6))
        for text, right_side in ((self.labels[0], False), (self.labels[1], True)):
            w = painter.fontMetrics().horizontalAdvance(text) + 16
            x = cut + 10 if right_side else cut - 10 - w
            pill = QtCore.QRect(x, rect.top() + 10, w, 20)
            if not rect.contains(pill):
                continue
            painter.setPen(QtCore.Qt.NoPen)
            painter.setBrush(QtGui.QColor(26, 26, 26, 190))
            painter.drawRoundedRect(pill, 4, 4)
            painter.setPen(QtGui.QColor(brand.WHITE))
            painter.drawText(pill, QtCore.Qt.AlignCenter, text)

    # -- arrastrar la cortina
    def _split_from(self, x: int):
        rect = self._target_rect()
        if rect.width() > 0:
            self.set_split((x - rect.x()) / rect.width())
            if self.on_split:
                self.on_split(self.split)

    @staticmethod
    def _pos(event) -> QtCore.QPointF:
        return QtCore.QPointF(event.position()) if hasattr(event, "position") else QtCore.QPointF(event.pos())

    def mousePressEvent(self, event):  # noqa: N802
        if event.button() in (QtCore.Qt.RightButton, QtCore.Qt.MiddleButton) and self.zoom > 1.001:
            self._pan = (self._pos(event), QtCore.QPointF(self.center))
            self.setCursor(QtCore.Qt.ClosedHandCursor)
            return
        if self.region_tool and event.button() == QtCore.Qt.LeftButton and self.region_pixmap() is not None:
            self._region_press(self._pos(event))
            return
        if self.mode == self.WIPE and event.button() == QtCore.Qt.LeftButton:
            self._dragging = True
            self._split_from(int(event.position().x() if hasattr(event, "position") else event.x()))

    def mouseMoveEvent(self, event):  # noqa: N802
        if self._pan is not None:
            start, center = self._pan
            rect = self._target_rect()
            d = self._pos(event) - start
            size = 1.0 / self.zoom
            self.center = QtCore.QPointF(center.x() - d.x() / max(1, rect.width()) * size,
                                         center.y() - d.y() / max(1, rect.height()) * size)
            self.update()
            return
        if self.region_tool:
            self._region_move(self._pos(event))
            return
        if self._dragging:
            self._split_from(int(event.position().x() if hasattr(event, "position") else event.x()))

    def mouseReleaseEvent(self, event):  # noqa: N802
        if self._pan is not None:
            self._pan = None
            self.setCursor(QtCore.Qt.SplitHCursor if self.mode == self.WIPE else QtCore.Qt.ArrowCursor)
            return
        if self.region_tool and self._region_drag:
            self._region_release()
            return
        self._dragging = False


IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff")


class RefList(QtWidgets.QListWidget):
    """Miniaturas de referencias; acepta imágenes arrastradas desde el Explorador."""

    def __init__(self, on_files, parent=None):
        super().__init__(parent)
        self.on_files = on_files
        self.setAcceptDrops(True)
        self.setDragDropMode(QtWidgets.QAbstractItemView.DropOnly)

    def _paths(self, event):
        md = event.mimeData()
        return [u.toLocalFile() for u in md.urls() if u.isLocalFile() and u.toLocalFile().lower().endswith(IMAGE_EXTS)] if md.hasUrls() else []

    def dragEnterEvent(self, event):  # noqa: N802
        if self._paths(event) or event.mimeData().hasImage():
            event.acceptProposedAction()
        else:
            event.ignore()

    def dragMoveEvent(self, event):  # noqa: N802
        self.dragEnterEvent(event)

    def dropEvent(self, event):  # noqa: N802
        paths = self._paths(event)
        if paths:
            self.on_files(paths)
            event.acceptProposedAction()
        elif event.mimeData().hasImage():
            self.on_files([QtGui.QImage(event.mimeData().imageData())])
            event.acceptProposedAction()


class ModelItemDelegate(QtWidgets.QStyledItemDelegate):
    """Ítem del menú de modelos: nombre a la izquierda y proveedor en gris a la derecha."""

    def paint(self, painter, option, index):
        provider = index.data(PROVIDER_ROLE)
        enabled = bool(index.flags() & QtCore.Qt.ItemIsEnabled)
        painter.save()
        selected = bool(option.state & QtWidgets.QStyle.State_Selected) and enabled
        if selected:
            painter.fillRect(option.rect, QtGui.QColor(brand.ORANGE))
        rect = option.rect.adjusted(12, 0, -12, 0)
        if not enabled:  # encabezado de grupo
            painter.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=1.6, caps=True))
            painter.setPen(QtGui.QColor(brand.ORANGE))
            painter.drawText(rect.adjusted(-4, 4, 0, 0), QtCore.Qt.AlignVCenter | QtCore.Qt.AlignLeft, index.data())
            painter.restore()
            return
        painter.setFont(brand.inter(9))
        painter.setPen(QtGui.QColor(brand.BLACK if selected else brand.WHITE))
        painter.drawText(rect, QtCore.Qt.AlignVCenter | QtCore.Qt.AlignLeft, index.data())
        if provider:
            painter.setFont(brand.inter(8, QtGui.QFont.Light))
            painter.setPen(QtGui.QColor(26, 26, 26, 170) if selected else QtGui.QColor(250, 249, 246, 110))
            painter.drawText(rect, QtCore.Qt.AlignVCenter | QtCore.Qt.AlignRight, provider)
        painter.restore()

    def sizeHint(self, option, index):
        size = super().sizeHint(option, index)
        size.setHeight(26)
        size.setWidth(max(size.width(), 300))
        return size


# ---------------------------------------------------------------- panel principal

class ReaPanel(QtWidgets.QWidget):
    def __init__(self, parent=None):
        super().__init__(parent, QtCore.Qt.Window)
        self.setWindowTitle(f"{brand.PLUGIN_NAME} · scene")
        self.resize(1320, 900)
        self.cfg = load_settings()
        self.presets = PresetStore()
        self.popen: subprocess.Popen | None = None
        self.source_path: Path | None = None
        self.last_result: str | None = None
        self.last_msg = "Listo."
        self.stderr_tail: list[str] = []
        self.log_path = rea_home() / "worker.log"
        self.ticker = QtCore.QTimer(self)
        self.ticker.setInterval(250)
        self.ticker.timeout.connect(self._tick)
        self.history = HistoryStore()
        self._models_age_days = None
        self._models_count = 0
        self._pending_job: dict | None = None
        self._pending_region: dict | None = None
        self._pending_upscale: dict | None = None
        self._build_ui()
        self._reload_presets()
        self._quiet_job = False
        self._quotes = self._load_quotes()
        self._quote_timer = QtCore.QTimer(self)
        self._quote_timer.setSingleShot(True)
        self._quote_timer.setInterval(600)
        self._quote_timer.timeout.connect(self._fetch_quote)
        self._load_models()
        self._apply_model_capabilities()
        self._refresh_history()
        if self.cfg.get("last_balance"):
            self._show_balance(self.cfg["last_balance"], saved_at=self.cfg.get("last_balance_at"))
        self._update_cost()
        self._refs: list[str] = []
        self._add_refs([p for p in self.cfg.get("refs", []) if Path(p).exists()], save=False)

    # -- interfaz
    # -- interfaz: medidas comunes para que todo quede alineado
    H = 30            # alto de controles
    LABEL_W = 84      # ancho de etiquetas de campo
    GAP = 8           # separación base

    def _sized(self, w, height=None, width=None):
        w.setFixedHeight(height or self.H)
        if width:
            w.setFixedWidth(width)
        return w

    def _title(self, text: str) -> QtWidgets.QLabel:
        lbl = QtWidgets.QLabel(text)
        lbl.setObjectName("Muted")
        lbl.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=2.2, caps=True))
        return lbl

    def _section(self, parent_layout, title: str):
        """Título de sección (Inter SemiBold, mayúsculas espaciadas) + tarjeta."""
        parent_layout.addSpacing(10)
        parent_layout.addWidget(self._title(title))
        parent_layout.addSpacing(4)
        card = QtWidgets.QFrame()
        card.setObjectName("Card")
        lay = QtWidgets.QVBoxLayout(card)
        lay.setContentsMargins(12, 12, 12, 12)
        lay.setSpacing(self.GAP)
        parent_layout.addWidget(card)
        return lay

    def _field(self, layout, label: str, widget_or_layout):
        row = QtWidgets.QHBoxLayout()
        row.setSpacing(self.GAP)
        lbl = QtWidgets.QLabel(label)
        lbl.setObjectName("FieldLabel")
        lbl.setFont(brand.inter(8.5, QtGui.QFont.Light, spacing=0.4))
        lbl.setFixedWidth(self.LABEL_W)
        lbl.setFixedHeight(self.H)
        lbl.setAlignment(QtCore.Qt.AlignLeft | QtCore.Qt.AlignVCenter)
        row.addWidget(lbl, 0, QtCore.Qt.AlignTop)
        if isinstance(widget_or_layout, QtWidgets.QLayout):
            row.addLayout(widget_or_layout, 1)
        else:
            row.addWidget(widget_or_layout, 1)
        layout.addLayout(row)

    def _ghost(self, text: str, tip: str = "", width=None, height=None) -> QtWidgets.QPushButton:
        b = QtWidgets.QPushButton(text)
        b.setObjectName("Ghost")
        if tip:
            b.setToolTip(tip)
        return self._sized(b, height, width)

    def _build_ui(self):
        self.setObjectName("Panel")
        self.setFont(brand.inter(9))  # fuente base que heredan todos los controles
        self.setStyleSheet(brand.stylesheet())
        root = QtWidgets.QHBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)
        root.addWidget(self._build_viewer(), 1)
        root.addWidget(self._build_side())
        self._connect()

    # ---- visor (izquierda): imagen, comparación e historial
    def _build_viewer(self) -> QtWidgets.QWidget:
        viewer = QtWidgets.QFrame()
        viewer.setObjectName("Viewer")
        left = QtWidgets.QVBoxLayout(viewer)
        left.setContentsMargins(16, 14, 16, 14)
        left.setSpacing(self.GAP)

        top = QtWidgets.QHBoxLayout()
        top.setSpacing(self.GAP)
        top.addWidget(self._title("Visor"))
        top.addSpacing(6)
        self.mode_group = QtWidgets.QButtonGroup(self)
        self.mode_group.setExclusive(True)
        seg = QtWidgets.QHBoxLayout()
        seg.setSpacing(0)
        for text, mode, obj in (("Mezcla", CompareView.MIX, "SegL"), ("Cortina", CompareView.WIPE, "SegR")):
            b = QtWidgets.QPushButton(text)
            b.setObjectName(obj)
            b.setCheckable(True)
            b.setFont(brand.inter(8, QtGui.QFont.Medium, spacing=0.6))
            b.setProperty("mode", mode)
            b.setToolTip("Mezclar con opacidad" if mode == CompareView.MIX
                         else "Arrastra la línea sobre la imagen: izquierda render, derecha IA")
            self._sized(b, 26, 76)
            self.mode_group.addButton(b)
            seg.addWidget(b)
        top.addLayout(seg)
        self.btn_region = QtWidgets.QPushButton("Región")
        self.btn_region.setObjectName("Tool")
        self.btn_region.setCheckable(True)
        self.btn_region.setFont(brand.inter(8, QtGui.QFont.Medium, spacing=0.6))
        self.btn_region.setToolTip("Marca un rectángulo sobre el resultado de la IA y genera solo esa zona")
        self._sized(self.btn_region, 26, 82)
        top.addSpacing(6)
        top.addWidget(self.btn_region)
        top.addStretch(1)
        self.lbl_file = QtWidgets.QLabel("")
        self.lbl_file.setObjectName("Muted")
        self.lbl_file.setFont(brand.inter(8, QtGui.QFont.Light, spacing=0.4))
        top.addWidget(self.lbl_file)
        left.addLayout(top)

        self.view = CompareView(on_split=self._on_split_dragged, on_region=self._on_region_changed)
        self.view.setMinimumSize(560, 340)
        left.addWidget(self.view, 1)

        mix_row = QtWidgets.QHBoxLayout()
        mix_row.setSpacing(10)
        for text in ("RENDER", None, "IA"):
            if text is None:
                self.sld_mix = QtWidgets.QSlider(QtCore.Qt.Horizontal)
                self.sld_mix.setRange(0, 100)
                self.sld_mix.setValue(100)
                mix_row.addWidget(self.sld_mix, 1)
            else:
                lbl = QtWidgets.QLabel(text)
                lbl.setObjectName("Muted")
                lbl.setFont(brand.inter(7, QtGui.QFont.DemiBold, spacing=1.8))
                lbl.setFixedWidth(46)
                lbl.setAlignment(QtCore.Qt.AlignVCenter | (QtCore.Qt.AlignLeft if text == "RENDER" else QtCore.Qt.AlignRight))
                mix_row.addWidget(lbl)
        left.addLayout(mix_row)

        self.region_bar = QtWidgets.QFrame()
        self.region_bar.setObjectName("RegionBar")
        rb = QtWidgets.QHBoxLayout(self.region_bar)
        rb.setContentsMargins(10, 8, 10, 8)
        rb.setSpacing(self.GAP)
        self.lbl_region = QtWidgets.QLabel("Marca una región")
        self.lbl_region.setFont(brand.inter(8.5, QtGui.QFont.DemiBold))
        self.lbl_region.setFixedWidth(150)
        rb.addWidget(self.lbl_region)
        self.region_target_box = QtWidgets.QWidget()
        tb = QtWidgets.QHBoxLayout(self.region_target_box)
        tb.setContentsMargins(0, 0, 0, 0)
        tb.setSpacing(0)
        on_lbl = QtWidgets.QLabel("Sobre")
        on_lbl.setObjectName("FieldLabel")
        on_lbl.setFont(brand.inter(8, QtGui.QFont.Light))
        tb.addWidget(on_lbl)
        tb.addSpacing(6)
        self.region_target_group = QtWidgets.QButtonGroup(self)
        for text, target, obj in (("IA", "result", "SegL"), ("Render", "source", "SegR")):
            b = QtWidgets.QPushButton(text)
            b.setObjectName(obj)
            b.setCheckable(True)
            b.setProperty("target", target)
            b.setFont(brand.inter(8, QtGui.QFont.Medium))
            self._sized(b, self.H, 64)
            self.region_target_group.addButton(b)
            tb.addWidget(b)
        rb.addWidget(self.region_target_box)
        self.txt_region = self._sized(QtWidgets.QLineEdit())
        self.txt_region.setPlaceholderText("Qué cambiar en esta zona (opcional, en inglés funciona mejor)")
        rb.addWidget(self.txt_region, 1)
        self.btn_region_go = self._sized(QtWidgets.QPushButton("GENERAR REGIÓN"), width=150)
        self.btn_region_go.setObjectName("Primary")
        self.btn_region_go.setFont(brand.inter(8, QtGui.QFont.Bold, spacing=1.6))
        self.btn_region_go.setEnabled(False)
        rb.addWidget(self.btn_region_go)
        self.btn_region_clear = self._ghost("Quitar", "Borrar el rectángulo")
        rb.addWidget(self.btn_region_clear)
        self.region_bar.setVisible(False)
        left.addWidget(self.region_bar)

        # Historial
        left.addSpacing(6)
        hist_head = QtWidgets.QHBoxLayout()
        hist_head.setSpacing(6)
        hist_head.addWidget(self._title("Historial"))
        self.lbl_hist_count = QtWidgets.QLabel("")
        self.lbl_hist_count.setObjectName("Muted")
        self.lbl_hist_count.setFont(brand.inter(8, QtGui.QFont.Light))
        hist_head.addWidget(self.lbl_hist_count)
        hist_head.addStretch(1)
        self.btn_use_source = self._ghost("Usar render", "Volver a generar desde el render original de esta imagen", height=26)
        self.btn_use_result = self._ghost("Iterar sobre IA", "Usar el resultado de la IA como nueva fuente", height=26)
        self.btn_upscale = self._ghost("Escalar ▾", "Agrandar la imagen elegida sin reinventarla (ByteDance o Topaz)", height=26)
        up_menu = QtWidgets.QMenu(self.btn_upscale)
        for text, opts in UPSCALE_OPTIONS:
            act = up_menu.addAction(text)
            act.triggered.connect(lambda _=False, o=opts, t=text: self._history_upscale(o, t))
        self.btn_upscale.setMenu(up_menu)
        self.btn_reuse = self._ghost("Reusar ajustes", "Cargar el modelo, el prompt y la resolución de esta imagen", height=26)
        self.btn_open_item = self._ghost("Abrir", "Abrir la imagen generada", height=26)
        self.btn_remove_item = self._ghost("Quitar", "Quitar del historial (no borra tu imagen)", height=26)
        self.btn_open = self._ghost("Carpeta", "Abrir la carpeta de resultados", height=26)
        self.history_actions = (self.btn_use_source, self.btn_use_result, self.btn_upscale, self.btn_reuse,
                                self.btn_open_item, self.btn_remove_item)
        for b in (*self.history_actions, self.btn_open):
            b.setFont(brand.inter(8))
            hist_head.addWidget(b)
        left.addLayout(hist_head)

        self.history_list = QtWidgets.QListWidget()
        self.history_list.setObjectName("History")
        self.history_list.setViewMode(QtWidgets.QListView.IconMode)
        self.history_list.setFlow(QtWidgets.QListView.LeftToRight)
        self.history_list.setWrapping(False)
        self.history_list.setMovement(QtWidgets.QListView.Static)
        self.history_list.setHorizontalScrollMode(QtWidgets.QAbstractItemView.ScrollPerPixel)
        self.history_list.setVerticalScrollBarPolicy(QtCore.Qt.ScrollBarAlwaysOff)
        self.history_list.setIconSize(QtCore.QSize(THUMB_W, THUMB_H))
        self.history_list.setGridSize(QtCore.QSize(THUMB_W + 14, THUMB_H + 36))
        self.history_list.setSpacing(0)
        self.history_list.setFixedHeight(THUMB_H + 56)
        self.history_list.setFont(brand.inter(7.5, QtGui.QFont.Light))
        left.addWidget(self.history_list)
        return viewer

    # ---- columna de controles (derecha), con scroll si la pantalla es baja
    def _build_side(self) -> QtWidgets.QWidget:
        side = QtWidgets.QFrame()
        side.setObjectName("Side")
        side.setFixedWidth(392)
        side_lay = QtWidgets.QVBoxLayout(side)
        side_lay.setContentsMargins(0, 0, 0, 0)
        side_lay.setSpacing(0)

        scroll = QtWidgets.QScrollArea()
        scroll.setObjectName("SideScroll")
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QtWidgets.QFrame.NoFrame)
        scroll.setHorizontalScrollBarPolicy(QtCore.Qt.ScrollBarAlwaysOff)
        body = QtWidgets.QWidget()
        body.setObjectName("SideBody")
        outer = QtWidgets.QVBoxLayout(body)
        outer.setContentsMargins(18, 16, 18, 8)
        outer.setSpacing(0)
        scroll.setWidget(body)
        side_lay.addWidget(scroll, 1)

        # Encabezado: nombre del plugin + wordmark scene
        head = QtWidgets.QHBoxLayout()
        titles = QtWidgets.QVBoxLayout()
        titles.setSpacing(0)
        name = QtWidgets.QLabel(brand.PLUGIN_NAME)
        name.setFont(brand.inter(24, QtGui.QFont.Black, spacing=-0.6))
        tag = QtWidgets.QLabel(brand.TAGLINE)
        tag.setObjectName("Muted")
        tag.setFont(brand.inter(7, QtGui.QFont.Light, spacing=2.6))
        titles.addWidget(name)
        titles.addWidget(tag)
        head.addLayout(titles, 1)
        mark = QtWidgets.QLabel(brand.wordmark_html())
        mark.setFont(brand.wordmark(19))
        mark.setAlignment(QtCore.Qt.AlignRight | QtCore.Qt.AlignVCenter)
        head.addWidget(mark)
        outer.addLayout(head)
        outer.addSpacing(10)
        divider = QtWidgets.QFrame()
        divider.setObjectName("Divider")
        outer.addWidget(divider)

        # Cuenta
        acc = self._section(outer, "Cuenta Higgsfield")
        bal_row = QtWidgets.QHBoxLayout()
        bal_row.setSpacing(self.GAP)
        bal_text = QtWidgets.QVBoxLayout()
        bal_text.setSpacing(0)
        self.lbl_credits = QtWidgets.QLabel("—")
        self.lbl_credits.setFont(brand.inter(18, QtGui.QFont.Bold, spacing=-0.3))
        self.lbl_credits_caption = QtWidgets.QLabel("créditos disponibles")
        self.lbl_credits_caption.setObjectName("Muted")
        self.lbl_credits_caption.setFont(brand.inter(7.5, QtGui.QFont.Light, spacing=0.6))
        bal_text.addWidget(self.lbl_credits)
        bal_text.addWidget(self.lbl_credits_caption)
        bal_row.addLayout(bal_text, 1)
        self.lbl_plan = QtWidgets.QLabel("")
        self.lbl_plan.setObjectName("Pill")
        self.lbl_plan.setFont(brand.inter(7, QtGui.QFont.DemiBold, spacing=1.6, caps=True))
        self.lbl_plan.setVisible(False)
        bal_row.addWidget(self.lbl_plan, 0, QtCore.Qt.AlignVCenter)
        acc.addLayout(bal_row)
        a = QtWidgets.QHBoxLayout()
        a.setSpacing(self.GAP)
        self.btn_login = self._sized(QtWidgets.QPushButton("Conectar"))
        self.btn_balance = self._sized(QtWidgets.QPushButton("Actualizar saldo"))
        a.addWidget(self.btn_login)
        a.addWidget(self.btn_balance)
        acc.addLayout(a)

        # Fuente
        src = self._section(outer, "Fuente")
        self.cmb_source = self._sized(QtWidgets.QComboBox())
        for key, text in SOURCES:
            self.cmb_source.addItem(text, key)
        idx = self.cmb_source.findData(self.cfg.get("source_kind", "lightmix"))
        self.cmb_source.setCurrentIndex(idx if idx >= 0 else 0)
        self._field(src, "Tomar de", self.cmb_source)
        self.btn_capture = self._sized(QtWidgets.QPushButton("Capturar"))
        src.addWidget(self.btn_capture)
        self.lbl_source = QtWidgets.QLabel("Sin imagen de fuente todavía.")
        self.lbl_source.setObjectName("Muted")
        self.lbl_source.setFont(brand.inter(8, QtGui.QFont.Light))
        self.lbl_source.setWordWrap(True)
        src.addWidget(self.lbl_source)

        # Referencias (objetos, materiales o estilo a copiar)
        refs = self._section(outer, "Referencias")
        self.ref_list = RefList(self._add_refs)
        self.ref_list.setObjectName("Refs")
        self.ref_list.setViewMode(QtWidgets.QListView.IconMode)
        self.ref_list.setFlow(QtWidgets.QListView.LeftToRight)
        self.ref_list.setWrapping(False)
        self.ref_list.setMovement(QtWidgets.QListView.Static)
        self.ref_list.setIconSize(QtCore.QSize(REF_W, REF_H))
        self.ref_list.setGridSize(QtCore.QSize(REF_W + 8, REF_H + 8))
        self.ref_list.setHorizontalScrollMode(QtWidgets.QAbstractItemView.ScrollPerPixel)
        self.ref_list.setVerticalScrollBarPolicy(QtCore.Qt.ScrollBarAlwaysOff)
        self.ref_list.setFixedHeight(REF_H + 22)
        refs.addWidget(self.ref_list)
        self.lbl_refs = QtWidgets.QLabel("")
        self.lbl_refs.setObjectName("Muted")
        self.lbl_refs.setFont(brand.inter(8, QtGui.QFont.Light))
        self.lbl_refs.setWordWrap(True)
        refs.addWidget(self.lbl_refs)
        rrow = QtWidgets.QHBoxLayout()
        rrow.setSpacing(6)
        self.btn_ref_add = self._ghost("Agregar…", "Elegir imágenes de tu PC")
        self.btn_ref_paste = self._ghost("Pegar", "Pegar la imagen copiada o un recorte de pantalla (Ctrl+V). Recorta con Windows + Shift + S")
        self.btn_ref_hist = self._ghost("Del historial", "Usar como referencia la imagen elegida en el historial")
        self.btn_ref_remove = self._ghost("Quitar", "Quitar la referencia seleccionada (o todas si no hay ninguna seleccionada)")
        for b in (self.btn_ref_add, self.btn_ref_paste, self.btn_ref_hist, self.btn_ref_remove):
            b.setFont(brand.inter(8))
            rrow.addWidget(b, 1)
        refs.addLayout(rrow)

        # Generar
        g = self._section(outer, "Generar")
        model_row = QtWidgets.QHBoxLayout()
        model_row.setSpacing(self.GAP)
        self.cmb_model = self._sized(QtWidgets.QComboBox())
        self.cmb_model.setMaxVisibleItems(24)
        self.cmb_model.setSizeAdjustPolicy(QtWidgets.QComboBox.AdjustToMinimumContentsLengthWithIcon)
        self.cmb_model.setMinimumContentsLength(10)
        self.btn_models = self._ghost("↻", "Actualizar la lista de modelos de Higgsfield", width=self.H)
        model_row.addWidget(self.cmb_model, 1)
        model_row.addWidget(self.btn_models)
        self._field(g, "Modelo", model_row)

        preset_row = QtWidgets.QHBoxLayout()
        preset_row.setSpacing(self.GAP)
        self.cmb_preset = self._sized(QtWidgets.QComboBox())
        preset_row.addWidget(self.cmb_preset, 1)
        self._field(g, "Preset", preset_row)
        self.lbl_look_hint = QtWidgets.QLabel("Los looks están escritos para Nano Banana Pro: con otros modelos la escena puede cambiar.")
        self.lbl_look_hint.setWordWrap(True)
        self.lbl_look_hint.setFont(brand.inter(8, QtGui.QFont.Light))
        self.lbl_look_hint.setStyleSheet(f"color: {brand.ORANGE};")
        self.lbl_look_hint.setVisible(False)
        g.addWidget(self.lbl_look_hint)
        prow = QtWidgets.QHBoxLayout()
        prow.setSpacing(self.GAP)
        prow.addSpacing(self.LABEL_W)
        self.btn_new = self._ghost("Nuevo", "Crear un preset con el texto actual")
        self.btn_update = self._ghost("Guardar", "Guardar el texto en el preset elegido")
        self.btn_delete = self._ghost("Borrar", "Borrar el preset elegido")
        for b in (self.btn_new, self.btn_update, self.btn_delete):
            prow.addWidget(b, 1)
        g.addLayout(prow)
        self.txt_prompt = QtWidgets.QPlainTextEdit()
        self.txt_prompt.setFixedHeight(88)
        self.txt_prompt.setPlaceholderText("Describe la luz, la atmósfera y los materiales (en inglés funciona mejor).")
        g.addWidget(self.txt_prompt)

        res_row = QtWidgets.QHBoxLayout()
        res_row.setSpacing(14)
        self.res_group = QtWidgets.QButtonGroup(self)
        for r in RESOLUTIONS:
            rb = QtWidgets.QRadioButton(r.upper())
            rb.setProperty("res", r)
            rb.setChecked(r == self.cfg["resolution"])
            rb.setFixedHeight(self.H)
            self.res_group.addButton(rb)
            res_row.addWidget(rb)
        res_row.addStretch(1)
        self._field(g, "Resolución", res_row)

        self.variants_row = QtWidgets.QWidget()
        vr = QtWidgets.QVBoxLayout(self.variants_row)
        vr.setContentsMargins(0, 0, 0, 0)
        seg = QtWidgets.QHBoxLayout()
        seg.setSpacing(0)
        self.variants_group = QtWidgets.QButtonGroup(self)
        for n in (1, 2, 3, 4):
            b = QtWidgets.QPushButton(str(n))
            b.setObjectName("SegL" if n == 1 else ("SegR" if n == 4 else "SegM"))
            b.setCheckable(True)
            b.setProperty("n", n)
            b.setChecked(n == int(self.cfg.get("variants", 1)))
            self._sized(b, self.H, 44)
            self.variants_group.addButton(b)
            seg.addWidget(b)
        seg.addStretch(1)
        self._field(vr, "Variantes", seg)
        g.addWidget(self.variants_row)

        self.thinking_row = QtWidgets.QWidget()
        tr = QtWidgets.QVBoxLayout(self.thinking_row)
        tr.setContentsMargins(0, 0, 0, 0)
        self.cmb_thinking = self._sized(QtWidgets.QComboBox())
        for key, text in THINKING:
            self.cmb_thinking.addItem(text, key)
        self.cmb_thinking.setToolTip("Cuánto 'piensa' el modelo antes de generar. Alta respeta mejor la escena, tarda un poco más.")
        idx = self.cmb_thinking.findData(self.cfg.get("thinking", "medium"))
        self.cmb_thinking.setCurrentIndex(idx if idx >= 0 else 1)
        self._field(tr, "Precisión", self.cmb_thinking)
        g.addWidget(self.thinking_row)

        out_row = QtWidgets.QHBoxLayout()
        out_row.setSpacing(self.GAP)
        self.txt_out = self._sized(QtWidgets.QLineEdit(self.cfg["output_dir"]))
        self.txt_out.setToolTip(self.cfg["output_dir"])
        self.btn_out = self._ghost("…", "Elegir carpeta de salida", width=self.H)
        out_row.addWidget(self.txt_out, 1)
        out_row.addWidget(self.btn_out)
        self._field(g, "Guardar en", out_row)
        self.txt_name = self._sized(QtWidgets.QLineEdit(self.cfg["base_name"]))
        self._field(g, "Nombre", self.txt_name)

        cost_row = QtWidgets.QHBoxLayout()
        cost_row.setSpacing(self.GAP)
        cost_lbl = QtWidgets.QLabel("Costo")
        cost_lbl.setObjectName("FieldLabel")
        cost_lbl.setFont(brand.inter(8.5, QtGui.QFont.Light, spacing=0.4))
        cost_lbl.setFixedWidth(self.LABEL_W)
        cost_row.addWidget(cost_lbl)
        self.lbl_cost = QtWidgets.QLabel("—")
        self.lbl_cost.setFont(brand.inter(9, QtGui.QFont.DemiBold))
        cost_row.addWidget(self.lbl_cost, 1)
        self.lbl_reach = QtWidgets.QLabel("")
        self.lbl_reach.setObjectName("Muted")
        self.lbl_reach.setFont(brand.inter(8, QtGui.QFont.Light))
        cost_row.addWidget(self.lbl_reach, 0, QtCore.Qt.AlignRight)
        gen_row = QtWidgets.QHBoxLayout()
        gen_row.setSpacing(self.GAP)
        self.btn_generate = self._sized(QtWidgets.QPushButton("GENERAR"), 40)
        self.btn_generate.setObjectName("Primary")
        self.btn_generate.setFont(brand.inter(9.5, QtGui.QFont.Bold, spacing=2.4))
        self.btn_generate.setCursor(QtCore.Qt.PointingHandCursor)
        self.btn_cancel = self._ghost("Cancelar", height=40, width=96)
        self.btn_cancel.setEnabled(False)
        gen_row.addWidget(self.btn_generate, 1)
        gen_row.addWidget(self.btn_cancel)
        outer.addStretch(1)

        # Barra inferior fija (fuera del scroll): estado + firma
        foot_box = QtWidgets.QFrame()
        foot_box.setObjectName("SideFoot")
        fl = QtWidgets.QVBoxLayout(foot_box)
        fl.setContentsMargins(18, 12, 18, 12)
        fl.setSpacing(10)
        # Acción principal siempre visible (no se esconde con el scroll)
        fl.addLayout(cost_row)
        fl.addLayout(gen_row)
        self.lbl_status = QtWidgets.QLabel("Listo.")
        self.lbl_status.setObjectName("Status")
        self.lbl_status.setWordWrap(True)
        self.lbl_status.setFont(brand.inter(8.5))
        self.lbl_status.setMinimumHeight(18)
        fl.addWidget(self.lbl_status)
        divider2 = QtWidgets.QFrame()
        divider2.setObjectName("Divider")
        fl.addWidget(divider2)
        line1 = QtWidgets.QHBoxLayout()
        author = QtWidgets.QLabel(brand.AUTHOR)
        author.setFont(brand.inter(7.5, QtGui.QFont.Medium, spacing=0.4))
        line1.addWidget(author, 1, QtCore.Qt.AlignVCenter)
        small_mark = QtWidgets.QLabel(brand.wordmark_html())
        small_mark.setFont(brand.wordmark(11))
        line1.addWidget(small_mark, 0, QtCore.Qt.AlignVCenter)
        line2 = QtWidgets.QHBoxLayout()
        studio = QtWidgets.QLabel(f"{brand.STUDIO_LINE}  ·  v{brand.VERSION}")
        studio.setObjectName("Muted")
        studio.setFont(brand.inter(7, QtGui.QFont.Light, spacing=1.2))
        line2.addWidget(studio, 1, QtCore.Qt.AlignVCenter)
        self.btn_update_plugin = self._ghost("Actualizar plugin", "Descarga la última versión del plugin y reabre el panel", height=24)
        self.btn_update_plugin.setFont(brand.inter(7.5))
        line2.addWidget(self.btn_update_plugin, 0, QtCore.Qt.AlignVCenter)
        foot = QtWidgets.QVBoxLayout()
        foot.setSpacing(4)
        foot.addLayout(line1)
        foot.addLayout(line2)
        fl.addLayout(foot)
        side_lay.addWidget(foot_box)
        return side

    def _connect(self):
        self.btn_login.clicked.connect(lambda: self._run_worker(["login"]))
        self.btn_balance.clicked.connect(lambda: self._run_worker(["balance"]))
        self.btn_models.clicked.connect(lambda: self._run_worker(["models"]))
        self.btn_capture.clicked.connect(self._capture)
        self.cmb_preset.currentTextChanged.connect(self._load_preset)
        self.btn_new.clicked.connect(self._new_preset)
        self.btn_update.clicked.connect(self._update_preset)
        self.btn_delete.clicked.connect(self._delete_preset)
        self.btn_out.clicked.connect(self._pick_out_dir)
        self.btn_generate.clicked.connect(self._generate)
        self.btn_cancel.clicked.connect(lambda: self._cancel())
        self.sld_mix.valueChanged.connect(self._on_slider)
        self.mode_group.buttonClicked.connect(lambda b: self._set_compare_mode(b.property("mode")))
        self._set_compare_mode(self.cfg.get("compare_mode", CompareView.MIX))
        self.btn_open.clicked.connect(self._open_out_dir)
        self.btn_update_plugin.clicked.connect(self._update_plugin)
        self.history_list.currentItemChanged.connect(lambda *_: self._on_history_selected())
        self.btn_use_source.clicked.connect(lambda: self._history_as_source("source"))
        self.btn_use_result.clicked.connect(lambda: self._history_as_source("result"))
        self.btn_reuse.clicked.connect(self._history_reuse_settings)
        self.btn_open_item.clicked.connect(self._history_open)
        self.btn_remove_item.clicked.connect(self._history_remove)
        self.btn_region.toggled.connect(self._toggle_region_tool)
        self.cmb_model.currentIndexChanged.connect(lambda *_: self._update_look_hint())
        self.btn_ref_add.clicked.connect(self._ref_pick_files)
        self.btn_ref_paste.clicked.connect(self._ref_paste)
        self.btn_ref_hist.clicked.connect(self._ref_from_history)
        self.btn_ref_remove.clicked.connect(self._ref_remove)
        self.cmb_model.currentIndexChanged.connect(lambda *_: self._update_refs_label())
        shortcut_cls = getattr(QtGui, "QShortcut", None) or QtWidgets.QShortcut  # PySide6 / PySide2
        paste = shortcut_cls(QtGui.QKeySequence.Paste, self)
        paste.activated.connect(self._ref_paste)  # los campos de texto siguen pegando texto normalmente
        self.btn_region_go.clicked.connect(self._generate_region)
        self.region_target_group.buttonClicked.connect(lambda b: self._set_region_target(b.property("target")))
        self.btn_region_clear.clicked.connect(lambda: self.view.set_region(None))
        self.txt_region.returnPressed.connect(self._generate_region)
        self.cmb_model.currentIndexChanged.connect(lambda *_: self._update_cost())
        self.res_group.buttonClicked.connect(lambda *_: self._update_cost())
        self.variants_group.buttonClicked.connect(lambda *_: self._on_variants_changed())
        self.cmb_thinking.activated.connect(lambda *_: self._remember_thinking())
        self.cmb_model.currentIndexChanged.connect(lambda *_: self._apply_model_capabilities())

    # -- modelos: menú agrupado, con caché local y actualización automática
    def _models_cache_path(self) -> Path:
        return rea_home() / "models.json"

    def _load_models(self):
        """Llena el menú con la lista guardada (o la básica si aún no se ha descargado)."""
        models = None
        try:
            data = json.loads(self._models_cache_path().read_text(encoding="utf-8"))
            models = data.get("models")
            self._models_age_days = (time.time() - float(data.get("saved", 0))) / 86400
        except (OSError, ValueError, TypeError):
            self._models_age_days = None
        if models and any("roles" not in m or "batch_max" not in m for m in models):
            self._models_age_days = None  # lista de una versión anterior: se actualiza en segundo plano
        self._fill_models(models or models_catalog.FALLBACK)

    def _fill_models(self, models: list[dict]):
        self._models_list = models
        current = self._model_id() or self.cfg.get("model", "nano_banana_pro")
        groups = models_catalog.organize(models)
        cmb = self.cmb_model
        if not isinstance(cmb.itemDelegate(), ModelItemDelegate):
            cmb.setItemDelegate(ModelItemDelegate(cmb))
            cmb.view().setMinimumWidth(360)  # nombre y proveedor sin montarse
        cmb.blockSignals(True)
        cmb.clear()
        heading_font = brand.inter(7.5, QtGui.QFont.DemiBold, spacing=1.6, caps=True)
        for title, items in groups:
            cmb.addItem(title)
            idx = cmb.count() - 1
            item = cmb.model().item(idx)
            item.setEnabled(False)  # encabezado de grupo, no se puede elegir
            item.setFont(heading_font)
            item.setForeground(QtGui.QColor(brand.ORANGE))
            for model_id, text in items:
                name, _, provider = text.partition("  ·  ")
                cmb.addItem(name, model_id)
                cmb.setItemData(cmb.count() - 1, provider, PROVIDER_ROLE)
                cmb.setItemData(cmb.count() - 1, text, QtCore.Qt.ToolTipRole)
        found = cmb.findData(current)
        if found < 0:  # el modelo guardado ya no existe: el primero recomendado
            found = next((i for i in range(cmb.count()) if cmb.itemData(i)), -1)
        cmb.setCurrentIndex(found)
        cmb.blockSignals(False)
        self._models_count = sum(len(items) for _, items in groups)

    def _model_id(self) -> str | None:
        if not hasattr(self, "cmb_model") or self.cmb_model.count() == 0:
            return None
        return self.cmb_model.currentData()

    def _models_stale(self) -> bool:
        return self._models_age_days is None or self._models_age_days > 3

    # -- historial
    def _refresh_history(self, select_id: str | None = None):
        lst = self.history_list
        lst.blockSignals(True)
        lst.clear()
        entries = self.history.entries()
        for e in entries[:HISTORY_SHOWN]:
            item = QtWidgets.QListWidgetItem()
            item.setData(QtCore.Qt.UserRole, e["id"])
            item.setIcon(QtGui.QIcon(self._thumb(e)))
            when = e.get("created", "")[5:16].replace("T", "  ")  # MM-DD  HH:MM
            variant = f"  ·  v{e['variant']}" if e.get("variant") else ""
            if e.get("kind") == "upscale":
                variant = "  ·  escalada"
            elif e.get("kind") == "region":
                variant = "  ·  región"
            item.setText(f"{self._model_short(e.get('model'))}{variant}\n{when}")
            item.setToolTip(
                f"{e.get('model', '')}  ·  {e.get('resolution', '').upper()}\n"
                f"Preset: {e.get('preset') or '—'}\n{Path(e['result']).name}"
            )
            item.setTextAlignment(QtCore.Qt.AlignHCenter | QtCore.Qt.AlignTop)
            lst.addItem(item)
            if e["id"] == select_id:
                lst.setCurrentItem(item)
        lst.blockSignals(False)
        total = len(entries)
        self.lbl_hist_count.setText(f"{total} generaciones" if total != 1 else "1 generación")
        self._update_history_actions()

    def _model_short(self, model_id: str | None) -> str:
        if not model_id:
            return "—"
        idx = self.cmb_model.findData(model_id)
        text = self.cmb_model.itemText(idx).strip() if idx >= 0 else model_id
        return text[:22]

    def _thumb(self, entry: dict) -> QtGui.QPixmap:
        """Miniatura en disco: se crea una vez para no cargar imágenes grandes cada vez."""
        path = self.history.thumb_path(entry["id"])
        pix = QtGui.QPixmap(str(path)) if path.exists() else QtGui.QPixmap()
        if pix.isNull():
            src = entry["result"] if Path(entry["result"]).exists() else entry.get("source", "")
            full = QtGui.QPixmap(src)
            if full.isNull():
                pix = QtGui.QPixmap(THUMB_W, THUMB_H)
                pix.fill(QtGui.QColor(brand.GRAY2))
                return pix
            pix = full.scaled(THUMB_W, THUMB_H, QtCore.Qt.KeepAspectRatioByExpanding, QtCore.Qt.SmoothTransformation)
            pix = pix.copy((pix.width() - THUMB_W) // 2, (pix.height() - THUMB_H) // 2, THUMB_W, THUMB_H)
            pix.save(str(path), "JPG", 85)
        return pix

    def _selected_entry(self) -> dict | None:
        item = self.history_list.currentItem()
        return self.history.get(item.data(QtCore.Qt.UserRole)) if item else None

    def _update_history_actions(self):
        entry = self._selected_entry()
        has = entry is not None
        for b in self.history_actions:
            b.setEnabled(has)
        if has:
            self.btn_use_result.setEnabled(Path(entry["result"]).exists())
            self.btn_upscale.setEnabled(Path(entry["result"]).exists() and not (self._busy_now() and not self._quiet_job))
            self.btn_open_item.setEnabled(Path(entry["result"]).exists())
            self.btn_use_source.setEnabled(Path(entry["source"]).exists())

    def _on_history_selected(self):
        self._update_history_actions()
        entry = self._selected_entry()
        if entry is None:
            return
        self.view.clear()
        src = entry["source"] if Path(entry["source"]).exists() else None
        res = entry["result"] if Path(entry["result"]).exists() else None
        if entry.get("kind") == "region":
            self.view.labels = ("ANTES", "DESPUÉS")
        elif entry.get("kind") == "upscale":
            self.view.labels = ("ORIGINAL", "ESCALADA")
        self.view.set_images(source=src, result=res)
        if res:
            self._show_file_info(res)
            self._status(f"Historial: {Path(res).name}  ·  {self._model_short(entry.get('model'))}")
        else:
            self._status("Esta imagen ya no está en su carpeta (se movió o se borró).")

    def _history_as_source(self, which: str):
        entry = self._selected_entry()
        if entry is None:
            return
        path = Path(entry[which])
        if not path.exists():
            self._status("Ese archivo ya no existe.")
            return
        self._set_source(path, "render original del historial" if which == "source" else "resultado IA del historial (iterar)")

    def _history_upscale(self, opts: dict, label: str):
        entry = self._selected_entry()
        if entry is None or not Path(entry["result"]).exists():
            self._status("Elige en el historial la imagen que quieres escalar.")
            return
        out_dir = self.txt_out.text().strip() or self.cfg["output_dir"]
        Path(out_dir).mkdir(parents=True, exist_ok=True)
        args = ["upscale", "--image", entry["result"], "--method", opts["method"], "--out", out_dir]
        if opts["method"] == "topaz":
            args += ["--scale", str(opts["scale"])]
        else:
            args += ["--resolution", opts.get("resolution", "4k")]
        self._pending_upscale = {"entry": entry, "label": label.split("  —  ")[0],
                                 "credits_before": getattr(self, "_credits", None)}
        self._run_worker(args)
        if not self._busy_now():
            self._pending_upscale = None

    def _finish_upscale(self, ev: dict):
        job, self._pending_upscale = self._pending_upscale or {}, None
        out = ev["path"]
        entry = job.get("entry") or {}
        if ev.get("balance"):
            self._show_balance(ev["balance"])
        cost_note = ""
        before, after = job.get("credits_before"), getattr(self, "_credits", None)
        if before is not None and after is not None and before >= after:
            cost_note = f"  ·  costó {_num(before - after)} créditos"
        pix = QtGui.QPixmap(out)
        size = f"{pix.width()} × {pix.height()} px" if not pix.isNull() else ""
        self.history.add(entry.get("result", out), out, model=entry.get("model"), resolution=entry.get("resolution"),
                         prompt=entry.get("prompt"), preset=f"Escalado {job.get('label', '')}".strip(), kind="upscale")
        self.last_result = out
        self.view.clear()
        self.view.labels = ("ORIGINAL", "ESCALADA")
        self.view.set_images(source=entry.get("result", out), result=out)
        self._show_file_info(out)
        self._refresh_history()
        self.history_list.blockSignals(True)
        self.history_list.setCurrentRow(0)
        self.history_list.blockSignals(False)
        self._update_history_actions()
        self._status(f"Escalada lista: {Path(out).name}  ·  {size}{cost_note}")

    def _history_reuse_settings(self):
        entry = self._selected_entry()
        if entry is None:
            return
        idx = self.cmb_model.findData(entry.get("model"))
        if idx >= 0:
            self.cmb_model.setCurrentIndex(idx)
        preset = entry.get("preset") or ""
        if self.presets.is_look(preset):
            preset = looks.canonical(preset)  # nombres antiguos 'Look NN' -> 'Ext NN'
        if preset in self.presets.names() or self.presets.is_look(preset):
            self.cmb_preset.setCurrentText(preset)
        if entry.get("prompt") is not None:
            self.txt_prompt.setPlainText(entry["prompt"])
        for b in self.res_group.buttons():
            b.setChecked(b.property("res") == entry.get("resolution"))
        if entry.get("refs"):
            self._refs = [r for r in entry["refs"] if Path(r).exists()]
            self._refresh_refs_ui()
        self._status("Ajustes cargados: modelo, preset, prompt, resolución y referencias de esa generación.")

    def _history_open(self):
        entry = self._selected_entry()
        if entry and Path(entry["result"]).exists():
            QtGui.QDesktopServices.openUrl(QtCore.QUrl.fromLocalFile(entry["result"]))

    def _history_remove(self):
        entry = self._selected_entry()
        if entry is None:
            return
        self.history.remove(entry["id"])
        self._refresh_history()
        self._status("Quitado del historial. Tu imagen sigue en su carpeta.")

    def _set_source(self, path: Path, origin: str):
        """Define la imagen de fuente actual y la muestra en el visor."""
        self.source_path = Path(path)
        self.view.clear()
        self.view.set_images(source=str(self.source_path))
        self._show_file_info(str(self.source_path))
        pix = QtGui.QPixmap(str(self.source_path))
        size = f"  ·  {pix.width()} × {pix.height()} px" if not pix.isNull() else ""
        self.lbl_source.setText(f"Fuente actual: {origin}{size}")
        self._status(f"Fuente lista ({origin}). Ya puedes generar.")

    # -- presets (los tuyos + los 12 looks de referencia de scene)
    def _reload_presets(self, select: str | None = None):
        cmb = self.cmb_preset
        if not isinstance(cmb.itemDelegate(), ModelItemDelegate):
            cmb.setItemDelegate(ModelItemDelegate(cmb))
            cmb.view().setMinimumWidth(320)
        current = select or cmb.currentText()
        cmb.blockSignals(True)
        cmb.clear()
        for title, names in [("Mis presets", self.presets.names()), *self.presets.look_groups()]:
            if not names:
                continue
            cmb.addItem(title)
            item = cmb.model().item(cmb.count() - 1)
            item.setEnabled(False)  # encabezado de grupo
            for name in names:
                cmb.addItem(name)
                if self.presets.look_of(name):
                    cmb.setItemData(cmb.count() - 1, "Look: mantiene la arquitectura pero cambia cámara, luz y contexto",
                                    QtCore.Qt.ToolTipRole)
        idx = cmb.findText(current) if current else -1
        if idx < 0 or not (cmb.model().item(idx).flags() & QtCore.Qt.ItemIsEnabled):
            idx = next((i for i in range(cmb.count()) if cmb.model().item(i).flags() & QtCore.Qt.ItemIsEnabled), -1)
        cmb.setCurrentIndex(idx)
        cmb.blockSignals(False)
        self._load_preset(cmb.currentText())

    def _load_preset(self, name: str):
        if name in self.presets.names() or self.presets.is_look(name):
            self.txt_prompt.setPlainText(self.presets.get(name))
            look = self.presets.look_of(name)
            self._show_aspect_for(look)
            if look:
                self._status("Look: la cámara, el encuadre y todo el contenido del render se mantienen; solo cambian "
                             "la luz, la atmósfera y el tratamiento fotográfico.")
        else:
            self._show_aspect_for(None)

    def _show_aspect_for(self, look: str | None):
        self._update_look_hint()
        if hasattr(self, "cmb_thinking"):
            wanted = "high" if look else self.cfg.get("thinking", "medium")
            idx = self.cmb_thinking.findData(wanted)
            if idx >= 0:
                self.cmb_thinking.setCurrentIndex(idx)

    def _update_look_hint(self):
        if hasattr(self, "lbl_look_hint"):
            model = self._model_id() or ""
            self.lbl_look_hint.setVisible(bool(self._current_look()) and not model.startswith("nano_banana"))

    def _current_look(self) -> str | None:
        return self.presets.look_of(self.cmb_preset.currentText())

    def _new_preset(self):
        name, ok = QtWidgets.QInputDialog.getText(self, "Nuevo preset", "Nombre del preset:")
        if ok and name:
            try:
                self.presets.create(name, self.txt_prompt.toPlainText(), look=self._current_look())
                self._reload_presets(select=name.strip())
                self._status(f"Preset '{name.strip()}' creado.")
            except ValueError as exc:
                self._status(str(exc))

    def _update_preset(self):
        name = self.cmb_preset.currentText()
        if not name:
            return
        try:
            self.presets.update(name, self.txt_prompt.toPlainText())
            self._status(f"Preset '{name}' actualizado.")
        except (ValueError, KeyError) as exc:
            self._status(str(exc).strip("'"))

    def _delete_preset(self):
        name = self.cmb_preset.currentText()
        if not name:
            return
        if self.presets.is_look(name):
            self._status("Los looks de fábrica no se pueden borrar.")
            return
        if QtWidgets.QMessageBox.question(self, "Borrar preset", f"¿Borrar '{name}'?") == QtWidgets.QMessageBox.Yes:
            self.presets.delete(name)
            self._reload_presets()

    # -- captura
    def _capture(self) -> bool:
        choice = self.cmb_source.currentData() or "last"
        dest = rea_home() / "capture" / "source.png"
        try:
            if choice == "file":
                path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Elegir imagen", "", "Imágenes (*.png *.jpg *.jpeg)")
                if not path:
                    return False
                self.source_path = Path(path)
            elif rt is None:
                raise RuntimeError("La captura solo funciona dentro de 3ds Max.")
            elif choice == "lightmix":
                self.source_path = capture_corona_lightmix(dest)
            elif choice == "corona_beauty":
                self.source_path = capture_corona_beauty(dest)
            elif choice == "last":
                self.source_path = capture_last_render(dest)
            else:
                self.source_path = capture_viewport(dest)
        except Exception as exc:
            self._status(f"Error al capturar: {exc}")
            return False
        origin = {"file": "archivo " + self.source_path.name, "lightmix": "Corona LightMix",
                  "corona_beauty": "Corona beauty", "last": "último render", "viewport": "viewport"}[choice]
        self.cfg["source_kind"] = choice
        save_settings(self.cfg)
        self._set_source(self.source_path, origin)
        return True

    # -- generar
    def _generate(self):
        if self.source_path is None and not self._capture():
            return
        res = self.res_group.checkedButton().property("res")
        model_id = self._model_id()
        if not model_id:
            self._status("Elige un modelo.")
            return
        self.cfg.update({
            "model": model_id,
            "resolution": res,
            "output_dir": self.txt_out.text().strip(),
            "base_name": self.txt_name.text().strip() or "realize",
        })
        save_settings(self.cfg)
        self._pending_job = {
            "source": str(self.source_path), "model": model_id, "resolution": res,
            "preset": self.cmb_preset.currentText(), "prompt": self.txt_prompt.toPlainText(),
            "refs": list(self._refs),
        }
        self._run_worker([
            "generate", "--image", str(self.source_path),
            "--prompt", self.txt_prompt.toPlainText(),
            "--model", self.cfg["model"], "--resolution", res,
            "--out", self.cfg["output_dir"], "--name", self.cfg["base_name"],
            *self._ref_args(),
            *(["--look", self._current_look()] if self._current_look() else []),
            "--variants", str(self._variants()),
            *(["--thinking", self._thinking()] if self._thinking() else []),
        ])

    # -- proceso worker
    def _python(self) -> str | None:
        """Python del sistema con las dependencias. Se detecta una vez y se guarda en settings."""
        if getattr(self, "_python_ok", None):
            return self._python_ok
        self._status("Buscando tu instalación de Python...")
        QtWidgets.QApplication.processEvents()
        exe = find_python(self.cfg.get("python_exe", ""))
        if exe:
            self._python_ok = exe
            if self.cfg.get("python_exe") != exe:
                self.cfg["python_exe"] = exe
                save_settings(self.cfg)
        return exe

    def _busy_now(self) -> bool:
        return self.popen is not None and self.popen.poll() is None

    def _run_worker(self, args: list[str]):
        """Lanza 'python -m rea.worker' y lee su salida con un temporizador.

        No se usan señales de QProcess ni hilos: dentro de 3ds Max no siempre llegan. El
        worker escribe en archivos y el temporizador (que sí funciona en Max) los lee.
        """
        if self._busy_now():
            if self._quiet_job:
                self._cancel(silent=True)
            else:
                self._status("Espera a que termine la operación actual.")
                return
        python = self._python()
        if not python:
            self._status(
                "No encontré un Python con las dependencias instaladas. En una consola corre: "
                "python -m pip install -r requirements.txt  (dentro de la carpeta REA) y vuelve a intentar."
            )
            return
        env = {k: v for k, v in os.environ.items()
               if k not in ("PYTHONHOME", "PYTHONPATH", "PYTHONSTARTUP", "PYTHONEXECUTABLE")}
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONUNBUFFERED"] = "1"
        run_dir = rea_home() / "run"
        run_dir.mkdir(parents=True, exist_ok=True)
        self.out_path, self.err_path = run_dir / "stdout.txt", run_dir / "stderr.txt"
        self.out_fh = open(self.out_path, "wb")
        self.err_fh = open(self.err_path, "wb")
        self.out_offset = 0
        self.out_buffer = b""
        self.got_event = False
        self.stderr_tail = []
        self.log_path = rea_home() / "worker.log"
        self.run_label = f"{python} -m rea.worker {args[0]}"
        self._log(f"\n=== {QtCore.QDateTime.currentDateTime().toString('yyyy-MM-dd hh:mm:ss')} :: {self.run_label}")
        self._current_cmd = args[0]
        self._quiet_job = args[0] == "quote" or getattr(self, "_quiet_models", False)
        self._quiet_models = False
        kwargs = {"creationflags": CREATE_NO_WINDOW} if os.name == "nt" else {}
        try:
            self.popen = subprocess.Popen(
                [python, "-m", "rea.worker", *args], cwd=str(REPO_ROOT), env=env,
                stdin=subprocess.DEVNULL, stdout=self.out_fh, stderr=self.err_fh, **kwargs,
            )
        except OSError as exc:
            self._close_files()
            self._status(f"No se pudo iniciar Python ('{python}'): {exc}")
            return
        self.started_at = QtCore.QElapsedTimer()
        self.started_at.start()
        if not self._quiet_job:  # lo que corre en segundo plano no bloquea botones ni pisa mensajes
            self._set_busy(True)
            self._status("Trabajando...")
        self.ticker.start()

    def _tick(self):
        """Cada 250 ms: leer lo nuevo del worker, ver si terminó y actualizar el contador."""
        if self.popen is None:
            self.ticker.stop()
            return
        try:
            self._read_output()
            code = self.popen.poll()
            if code is not None:
                self._finish(code)
                return
            secs = self.started_at.elapsed() // 1000
            if self._quiet_job:
                if secs > NO_RESPONSE_SECONDS:
                    self._cancel(silent=True)
                return
            if not self.got_event and secs > NO_RESPONSE_SECONDS:
                self.cfg["python_exe"] = ""
                save_settings(self.cfg)
                self._python_ok = None
                self._cancel(reason=(
                    f"Python no respondió en {NO_RESPONSE_SECONDS} s. Mándame el archivo {self.log_path}"
                ))
                return
            if secs > WORKER_TIMEOUT_SECONDS:
                self._cancel(reason=f"Se canceló: no terminó en {WORKER_TIMEOUT_SECONDS // 60} min.")
                return
            self.lbl_status.setText(f"{self.last_msg}  ({secs} s)")
        except Exception as exc:  # nunca dejar que un error del panel tumbe 3ds Max
            self._cancel(reason=f"Error interno del panel: {exc}")

    def _read_output(self, final: bool = False):
        try:
            with open(self.out_path, "rb") as fh:
                fh.seek(self.out_offset)
                chunk = fh.read()
        except OSError:
            chunk = b""
        self.out_offset += len(chunk)
        self.out_buffer += chunk
        if final:  # al terminar, la última línea puede no traer salto de línea
            lines, self.out_buffer = self.out_buffer.split(b"\n"), b""
        else:
            *lines, self.out_buffer = self.out_buffer.split(b"\n")
        for raw in lines:
            line = raw.decode("utf-8", "replace").strip()
            if not line:
                continue
            self._log(line)
            self.got_event = True
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            self._handle_event(ev)

    def _finish(self, code: int):
        self.ticker.stop()
        self._close_files()
        self._read_output(final=True)
        self.lbl_status.setText(self.last_msg)  # quitar el contador de segundos
        try:
            err = self.err_path.read_text(encoding="utf-8", errors="replace").strip()
        except OSError:
            err = ""
        if err:
            self._log(err)
            self.stderr_tail = [l for l in err.splitlines() if l.strip()][-20:]
        self.popen = None
        if code != 0:
            self._pending_region = None  # una región fallida no debe afectar la siguiente generación
            self._pending_job = None
            self._pending_upscale = None
        quiet, self._quiet_job = self._quiet_job, False
        if quiet:
            QtCore.QTimer.singleShot(100, self._update_cost)  # por si cambiaron modelo/resolución mientras cotizaba
            return
        if code != 0 and not self.lbl_status.text().startswith(("Error", "Cancel", "Se canceló")):
            detail = self.stderr_tail[-1] if self.stderr_tail else f"código {code}"
            self._status(f"Error: {detail}  (detalle en {self.log_path})")
        self._set_busy(False)
        # Con la sesión ya activa, actualizar en silencio la lista de modelos si está vieja.
        if code == 0 and getattr(self, "_current_cmd", "") != "models" and self._models_stale():
            QtCore.QTimer.singleShot(300, self._refresh_models_quietly)

    def _refresh_models_quietly(self):
        if self._busy_now():
            return
        self._quiet_models = True
        keep = self.last_msg
        self._run_worker(["models"])
        self._status(keep)

    def _close_files(self):
        for fh in (getattr(self, "out_fh", None), getattr(self, "err_fh", None)):
            try:
                if fh:
                    fh.close()
            except OSError:
                pass

    def _cancel(self, reason: str = "Cancelado.", silent: bool = False):
        """Mata el proceso sin esperar (nada que pueda bloquear 3ds Max)."""
        self.ticker.stop()
        was_quiet, self._quiet_job = self._quiet_job, False
        if not was_quiet:
            self._pending_region = None
            self._pending_job = None
            self._pending_upscale = None
        popen, self.popen = self.popen, None
        if popen is not None and popen.poll() is None:
            try:
                popen.kill()
            except OSError:
                pass
        self._close_files()
        self._log(f"--- {reason}")
        self._set_busy(False)
        if not (silent or was_quiet):
            self._status(reason)

    def _log(self, text: str):
        try:
            with open(self.log_path, "a", encoding="utf-8") as fh:
                fh.write(text.rstrip("\n") + "\n")
        except OSError:
            pass

    def _handle_event(self, ev: dict):
        kind = ev.get("event")
        if self._quiet_job and kind in ("status", "login_url", "error"):
            if kind == "error" and self._current_cmd == "quote":
                self.lbl_cost.setText("—")
                self.lbl_reach.setText("")
            return  # en segundo plano: no se muestra nada al usuario
        if kind == "status":
            self._status(ev.get("msg", ""))
        elif kind == "login_url":
            self._status("Tu sesión de Higgsfield venció: inicia sesión en el navegador que se abrió. Luego el proceso sigue solo.")
        elif kind == "error":
            self._status(f"Error: {ev.get('msg')}")
        elif kind == "done":
            if "models" in ev:
                try:
                    self._models_cache_path().write_text(
                        json.dumps({"saved": time.time(), "models": ev["models"]}, ensure_ascii=False), encoding="utf-8")
                except OSError:
                    pass
                self._models_age_days = 0
                self._fill_models(ev["models"])
                self._apply_model_capabilities()
                if not self._quiet_job:
                    self._status(f"Lista de modelos actualizada: {self._models_count} modelos disponibles.")
            elif "path" in ev and getattr(self, "_current_cmd", "") == "upscale":
                self._finish_upscale(ev)
            elif "path" in ev and getattr(self, "_current_cmd", "") == "generate":
                if ev.get("balance"):
                    self._show_balance(ev["balance"])
                if self._pending_region:
                    self._finish_region(ev["path"])
                    return
                self.last_result = ev["path"]
                self.view.set_images(result=self.last_result)
                self._show_file_info(self.last_result)
                job, self._pending_job = self._pending_job or {}, None
                try:
                    paths = ev.get("paths") or [self.last_result]
                    for i, path in reversed(list(enumerate(paths, start=1))):  # la variante 1 queda primera
                        meta = {k: v for k, v in job.items() if k != "source"}
                        if len(paths) > 1:
                            meta["variant"] = f"{i}/{len(paths)}"
                        self.history.add(job.get("source", str(self.source_path)), path, **meta)
                    self._refresh_history(select_id=None)
                    self.history_list.blockSignals(True)
                    self.history_list.setCurrentRow(0)
                    self.history_list.blockSignals(False)
                    self._update_history_actions()
                except OSError as exc:
                    self._log(f"No se pudo guardar en el historial: {exc}")
                if self.view.mode == CompareView.MIX:  # en cortina se respeta la posición de la línea
                    self.sld_mix.setValue(100)
                self._status(ev.get("msg", "Listo."))
            elif "quote" in ev:
                q = ev["quote"]
                self._quotes[q["model"]] = {"t": time.time(), "costs": q.get("costs") or {}}
                self._save_quotes()
                self._update_cost()
            elif "balance" in ev:
                self._show_balance(ev["balance"])
                self._status(ev.get("msg") or "Saldo actualizado.")
            else:
                self._status(ev.get("msg", "Listo."))

    def closeEvent(self, event):  # noqa: N802
        # Al cerrar el panel con algo en marcha, se cancela sin bloquear 3ds Max.
        if self._busy_now():
            self._cancel("Cancelado al cerrar el panel.")
        super().closeEvent(event)

    def _show_file_info(self, path: str):
        pix = QtGui.QPixmap(path)
        size = f"  ·  {pix.width()} × {pix.height()} px" if not pix.isNull() else ""
        self.lbl_file.setText(f"{Path(path).name}{size}")

    # -- referencias
    def _refs_dir(self) -> Path:
        d = rea_home() / "refs"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _add_refs(self, items, save: bool = True):
        """Agrega referencias (rutas o imágenes pegadas). Se guarda una copia en ~/.rea/refs."""
        added = 0
        for item in items:
            stamp = time.strftime("%Y%m%d_%H%M%S") + f"_{len(self._refs) + added:02d}"
            if isinstance(item, QtGui.QImage):
                if item.isNull():
                    continue
                dest = self._refs_dir() / f"pegada_{stamp}.png"
                item.save(str(dest))
            else:
                src = Path(item)
                if not src.exists() or src.suffix.lower() not in IMAGE_EXTS:
                    continue
                if self._refs_dir() in src.parents:  # ya es una copia nuestra (al abrir el panel)
                    dest = src
                else:
                    dest = self._refs_dir() / f"{stamp}_{src.name}"
                    shutil.copy2(src, dest)
            if str(dest) not in self._refs:
                self._refs.append(str(dest))
                added += 1
        self._refresh_refs_ui(save)
        if save and added:
            self._status(f"{added} referencia(s) agregada(s).")

    def _refresh_refs_ui(self, save: bool = True):
        self.ref_list.clear()
        for i, path in enumerate(self._refs, start=1):
            pix = QtGui.QPixmap(path)
            if not pix.isNull():
                pix = pix.scaled(REF_W, REF_H, QtCore.Qt.KeepAspectRatioByExpanding, QtCore.Qt.SmoothTransformation)
                pix = pix.copy((pix.width() - REF_W) // 2, (pix.height() - REF_H) // 2, REF_W, REF_H)
            item = QtWidgets.QListWidgetItem(QtGui.QIcon(pix), "")
            item.setData(QtCore.Qt.UserRole, path)
            item.setToolTip(f"Referencia {i} (imagen {i + 1} para la IA)\n{Path(path).name}")
            self.ref_list.addItem(item)
        if save:
            self.cfg["refs"] = list(self._refs)
            save_settings(self.cfg)
        self._update_refs_label()

    def _model_max_images(self, model_id: str | None) -> int | None:
        for m in getattr(self, "_models_list", None) or []:
            if m.get("id") == model_id:
                return m.get("max_images")
        return None

    def _update_refs_label(self):
        if not hasattr(self, "lbl_refs"):
            return
        n = len(getattr(self, "_refs", []))
        limit = self._model_max_images(self._model_id())
        room = None if limit is None else max(0, limit - 1)
        if n == 0:
            text = "Arrastra aquí fotos de un objeto, material o estilo, o pégalas con Ctrl+V."
            if room == 0:
                text = "Este modelo no acepta referencias."
            self.lbl_refs.setStyleSheet("")
        elif room == 0:
            text = f"{n} referencia(s), pero este modelo no acepta referencias: elige otro (p. ej. Nano Banana Pro)."
            self.lbl_refs.setStyleSheet(f"color: {brand.ORANGE};")
        elif room is not None and n > room:
            text = f"{n} referencias: este modelo usa solo las primeras {room}."
            self.lbl_refs.setStyleSheet(f"color: {brand.ORANGE};")
        else:
            extra = f" · este modelo acepta hasta {room}" if room else ""
            text = f"{n} referencia(s) se enviarán con la imagen{extra}."
            self.lbl_refs.setStyleSheet("")
        self.lbl_refs.setText(text)

    def _ref_pick_files(self):
        paths, _ = QtWidgets.QFileDialog.getOpenFileNames(
            self, "Elegir referencias", "", "Imágenes (*.png *.jpg *.jpeg *.webp *.bmp *.tif *.tiff)")
        if paths:
            self._add_refs(paths)

    def _ref_paste(self):
        clip = QtWidgets.QApplication.clipboard()
        md = clip.mimeData()
        if md is not None and md.hasImage():
            self._add_refs([clip.image()])
        elif md is not None and md.hasUrls():
            paths = [u.toLocalFile() for u in md.urls() if u.isLocalFile()]
            if paths:
                self._add_refs(paths)
        else:
            self._status("No hay ninguna imagen copiada. Haz un recorte con Windows + Shift + S y vuelve a pegar.")

    def _ref_from_history(self):
        entry = self._selected_entry()
        if entry is None or not Path(entry["result"]).exists():
            self._status("Elige primero una imagen en el historial.")
            return
        self._add_refs([entry["result"]])

    def _ref_remove(self):
        item = self.ref_list.currentItem()
        if item is not None:
            path = item.data(QtCore.Qt.UserRole)
            self._refs = [r for r in self._refs if r != path]
        else:
            self._refs = []
        self._refresh_refs_ui()

    def _ref_args(self) -> list[str]:
        out = []
        for r in self._refs:
            if Path(r).exists():
                out += ["--ref", r]
        return out

    # -- generación por región
    def _toggle_region_tool(self, on: bool):
        has_result = bool(self.view.result_file and Path(self.view.result_file).exists())
        has_source = bool(self.view.source_file and Path(self.view.source_file).exists())
        if on and not (has_result or has_source):
            self.btn_region.blockSignals(True)
            self.btn_region.setChecked(False)
            self.btn_region.blockSignals(False)
            self._status("Primero captura un render o elige una imagen del historial.")
            return
        if on:
            self.region_target_box.setVisible(has_result and has_source)
            self._set_region_target("result" if has_result else "source", quiet=True)
        self.view.set_region_tool(on)
        self.region_bar.setVisible(on)
        self.sld_mix.setEnabled(not on)
        for b in self.mode_group.buttons():
            b.setEnabled(not on)
        if on:
            self._on_region_changed(self.view.region_pixels())
            self._status("Arrastra sobre la imagen para marcar la región; muévela o ajústala desde las esquinas.")
        else:
            self.view.set_region(None)

    def _set_region_target(self, target: str, quiet: bool = False):
        for b in self.region_target_group.buttons():
            b.setChecked(b.property("target") == target)
        self.view.set_region_on(target)
        if not quiet:
            what = "el render: el cambio mantendrá el look de render" if target == "source" else "el resultado de la IA: el cambio se verá como foto"
            self._status(f"Región sobre {what}.")

    def _on_region_changed(self, px: QtCore.QRect | None):
        if not hasattr(self, "lbl_region"):
            return
        if px is None:
            self.lbl_region.setText("Marca una región")
            self.btn_region_go.setEnabled(False)
            return
        method = "con máscara" if self._model_supports_mask(self._model_id()) else "recorte + contexto"
        self.lbl_region.setText(f"{px.width()} × {px.height()} px")
        self.lbl_region.setToolTip(f"Método: {method}")
        self.btn_region_go.setEnabled(not (self._busy_now() and not self._quiet_job))

    def _model_info(self, model_id: str | None) -> dict:
        for m in getattr(self, "_models_list", None) or []:
            if m.get("id") == model_id:
                return m
        return next((m for m in models_catalog.FALLBACK if m.get("id") == model_id), {})

    def _variants(self) -> int:
        b = self.variants_group.checkedButton() if hasattr(self, "variants_group") else None
        n = int(b.property("n")) if b else 1
        cap = int(self._model_info(self._model_id()).get("batch_max") or 1)
        return max(1, min(n, cap))

    def _thinking(self) -> str | None:
        """Nivel de razonamiento elegido, solo si el modelo lo acepta."""
        return self.cmb_thinking.currentData() if self._model_info(self._model_id()).get("thinking") else None

    def _apply_model_capabilities(self):
        """Muestra solo las opciones que acepta el modelo elegido (8K, variantes, precisión)."""
        if not hasattr(self, "variants_row"):
            return
        info = self._model_info(self._model_id())
        res = [r.lower() for r in info.get("resolutions") or []] or ["1k", "2k", "4k"]
        checked = self.res_group.checkedButton()
        want = checked.property("res") if checked else self.cfg.get("resolution", "2k")
        for b in self.res_group.buttons():
            b.setVisible(b.property("res") in res)
        if want not in res:
            # la resolución elegida no existe en este modelo: la más alta disponible que no pase de la elegida
            lower = [r for r in RESOLUTIONS if r in res and RESOLUTIONS.index(r) <= RESOLUTIONS.index(want)]
            pick = lower[-1] if lower else next(r for r in RESOLUTIONS if r in res)
            for b in self.res_group.buttons():
                b.setChecked(b.property("res") == pick)
        self.variants_row.setVisible(int(info.get("batch_max") or 1) > 1)
        self.thinking_row.setVisible(bool(info.get("thinking")))
        self._update_cost()

    def _on_variants_changed(self):
        b = self.variants_group.checkedButton()
        self.cfg["variants"] = int(b.property("n")) if b else 1
        save_settings(self.cfg)
        self._update_cost()

    def _remember_thinking(self):
        if not self._current_look():  # en los looks se usa 'Alta' sin cambiar tu preferencia
            self.cfg["thinking"] = self.cmb_thinking.currentData()
            save_settings(self.cfg)

    def _model_supports_mask(self, model_id: str | None) -> bool:
        for m in getattr(self, "_models_list", None) or []:
            if m.get("id") == model_id:
                return "mask" in (m.get("roles") or [])
        return False  # sin datos: el recorte funciona con cualquier modelo

    def _generate_region(self):
        region = self.view.region_pixels()
        on_render = self.view.region_on == "source"
        base_path = self.view.region_file()
        model_id = self._model_id()
        if region is None or not base_path or not Path(base_path).exists():
            self._status("Marca primero una región sobre la imagen.")
            return
        if region.width() < rea_region.MIN_REGION_PX or region.height() < rea_region.MIN_REGION_PX:
            self._status("La región es muy pequeña: hazla un poco más grande.")
            return
        if not model_id:
            self._status("Elige un modelo.")
            return
        base = QtGui.QImage(base_path)
        if base.isNull():
            self._status("No se pudo leer la imagen base.")
            return
        work = rea_home() / "region" / time.strftime("%Y%m%d_%H%M%S")
        work.mkdir(parents=True, exist_ok=True)
        text = self.txt_region.text().strip() or self.txt_prompt.toPlainText().strip() or "improve realism and fine detail"
        mode = "mask" if self._model_supports_mask(model_id) else "crop"
        ref_note = (" The additional image(s) after the first are references: reproduce exactly the object, "
                    "material or style they show, adapted to the perspective, scale and lighting of the scene."
                    if self._refs else "")
        args = ["generate", "--no-base", "--model", model_id,
                *(["--thinking", self._thinking()] if self._thinking() else []),
                "--resolution", self.res_group.checkedButton().property("res"),
                "--out", str(work), "--name", "raw"]
        if mode == "mask":
            sent_rect = QtCore.QRect(0, 0, base.width(), base.height())
            image_path = Path(base_path)
            mask_path = work / "mask.png"
            rea_region.make_mask(base.width(), base.height(), region).save(str(mask_path))
            args += ["--mask", str(mask_path)]
            look = (STYLE_RENDER if on_render else "Match the photo's perspective, lighting, color grading and grain.")
            prompt = f"Only change the masked area: {text}.{ref_note} Keep everything outside the mask identical. {look}"
        else:
            sent_rect = rea_region.context_rect(region, base.width(), base.height())
            image_path = work / "crop.png"
            base.copy(sent_rect).save(str(image_path))
            if on_render:
                prompt = (f"The first image is a crop of a 3D architectural render. {text}.{ref_note} Keep the exact "
                          f"perspective and framing. {STYLE_RENDER}")
            else:
                prompt = (f"The first image is a crop of an architectural photograph. {text}.{ref_note} Keep the exact "
                          "perspective, framing, lighting, color grading and grain so it blends seamlessly with the rest of the photo.")
        self._pending_region = {
            "base": base_path, "region": [region.x(), region.y(), region.width(), region.height()],
            "sent": [sent_rect.x(), sent_rect.y(), sent_rect.width(), sent_rect.height()],
            "mode": mode, "model": model_id, "prompt": text, "refs": list(self._refs),
            "on": "render" if on_render else "ia",
            "resolution": self.res_group.checkedButton().property("res"),
        }
        self._run_worker(args[:1] + ["--image", str(image_path), "--prompt", prompt] + args[1:] + self._ref_args())
        if not self._busy_now():
            self._pending_region = None

    def _finish_region(self, raw_path: str):
        job, self._pending_region = self._pending_region, None
        base = QtGui.QImage(job["base"])
        result = QtGui.QImage(raw_path)
        if base.isNull() or result.isNull():
            self._status("No se pudo armar la región (imagen ilegible).")
            return
        region = QtCore.QRect(*job["region"])
        sent = QtCore.QRect(*job["sent"])
        patch = rea_region.patch_from_result(result, sent, region)
        final = rea_region.composite(base, patch, region)
        out_dir = Path(self.txt_out.text().strip() or self.cfg["output_dir"])
        out_dir.mkdir(parents=True, exist_ok=True)
        name = (self.txt_name.text().strip() or "realize") + "_region_" + time.strftime("%Y%m%d_%H%M%S") + ".png"
        out_path = out_dir / name
        if not final.save(str(out_path)):
            self._status(f"No se pudo guardar {out_path}")
            return
        self.history.add(job["base"], out_path, model=job["model"], resolution=job["resolution"],
                         prompt=job["prompt"], preset="Región" if job.get("on") != "render" else "Región (render)",
                         kind="region", region=job["region"], method=job["mode"], on=job.get("on"),
                         refs=job.get("refs") or None)
        self.btn_region.setChecked(False)  # sale de la herramienta y muestra antes / después
        self.last_result = str(out_path)
        self.view.clear()
        self.view.labels = ("ANTES", "DESPUÉS")
        self.view.set_images(source=job["base"], result=str(out_path))
        self._show_file_info(str(out_path))
        self._refresh_history()
        self.history_list.blockSignals(True)
        self.history_list.setCurrentRow(0)
        self.history_list.blockSignals(False)
        self._update_history_actions()
        if job.get("on") == "render":
            # El render corregido queda como fuente: GENERAR lo convierte en foto.
            self.source_path = out_path
            pix = QtGui.QPixmap(str(out_path))
            self.lbl_source.setText(f"Fuente actual: render corregido con región  ·  {pix.width()} × {pix.height()} px")
            self._status(f"Render corregido: {name}. Ya es la fuente: presiona GENERAR para convertirlo en foto.")
        else:
            self._status(f"Región lista: {name}. Compara con Cortina; fuera del rectángulo la imagen no cambió.")

    # -- saldo y costo por generación
    def _show_balance(self, bal, saved_at=None):
        credits = bal.get("credits") if isinstance(bal, dict) else None
        if credits is None:
            return
        self._credits = float(credits)
        self.lbl_credits.setText(_num(self._credits))
        if saved_at is None:
            self.cfg["last_balance"] = bal
            self.cfg["last_balance_at"] = time.time()
            save_settings(self.cfg)
            self.lbl_credits_caption.setText("créditos disponibles")
        else:
            self.lbl_credits_caption.setText("créditos (último saldo conocido)")
        plan = bal.get("subscription_plan_type") if isinstance(bal, dict) else None
        self.lbl_plan.setText(f"Plan {plan}" if plan else "")
        self.lbl_plan.setVisible(bool(plan))
        self._update_cost()

    def _quotes_path(self) -> Path:
        return rea_home() / "quotes.json"

    def _load_quotes(self) -> dict:
        try:
            return json.loads(self._quotes_path().read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def _save_quotes(self):
        try:
            self._quotes_path().write_text(json.dumps(self._quotes), encoding="utf-8")
        except OSError:
            pass

    def _current_cost(self) -> float | None:
        model = self._model_id()
        entry = self._quotes.get(model or "")
        if not entry:
            return None
        costs = entry.get("costs") or {}
        res = self.res_group.checkedButton().property("res") if self.res_group.checkedButton() else None
        if res in costs:
            return costs[res]
        if "base" in costs:  # el modelo no tiene resolución: un solo precio
            return costs["base"]
        return None  # falta el precio de esa resolución (p. ej. 8K en una cotización vieja): se vuelve a cotizar

    def _update_cost(self):
        if not hasattr(self, "lbl_cost"):
            return
        model = self._model_id()
        entry = self._quotes.get(model or "")
        cost = self._current_cost()
        fresh = entry and (time.time() - entry.get("t", 0)) < QUOTE_MAX_AGE and cost is not None
        if cost is None:
            self.lbl_cost.setText("calculando…" if model else "—")
            self.lbl_reach.setText("")
        else:
            n = self._variants()
            total = cost * n
            unit = "crédito" if total == 1 else "créditos"
            self.lbl_cost.setText(f"{_num(total)} {unit}" + (f"  ({n} × {_num(cost)})" if n > 1 else " por imagen"))
            credits = getattr(self, "_credits", None)
            self.lbl_reach.setText(f"te alcanza para ~{_num(credits // total)}" if credits and total else "")
        if model and not fresh:
            self._quote_timer.start()  # cotizar en segundo plano (con una pequeña espera)

    def _fetch_quote(self):
        model = self._model_id()
        if not model:
            return
        if self._busy_now() and not self._quiet_job:
            self._quote_timer.start(1500)  # reintentar cuando termine lo que pidió el usuario
            return
        self._run_worker(["quote", "--model", model])  # si había otra cotización, la reemplaza

    # -- comparación render / IA
    def _set_compare_mode(self, mode: str):
        for b in self.mode_group.buttons():
            b.setChecked(b.property("mode") == mode)
        self.view.set_mode(mode)
        value = self.view.split if mode == CompareView.WIPE else self.view.mix
        self.sld_mix.blockSignals(True)
        self.sld_mix.setValue(round(value * 100))
        self.sld_mix.blockSignals(False)
        if self.cfg.get("compare_mode") != mode:
            self.cfg["compare_mode"] = mode
            save_settings(self.cfg)

    def _on_slider(self, v: int):
        if self.view.mode == CompareView.WIPE:
            self.view.set_split(v / 100.0)
        else:
            self.view.set_mix(v / 100.0)

    def _on_split_dragged(self, split: float):
        self.sld_mix.blockSignals(True)
        self.sld_mix.setValue(round(split * 100))
        self.sld_mix.blockSignals(False)

    # -- utilidades
    def _set_busy(self, busy: bool):
        for w in (self.btn_generate, self.btn_login, self.btn_balance, self.btn_models, self.btn_capture,
                  self.btn_update_plugin, self.btn_region):
            w.setEnabled(not busy)
        self.btn_region_go.setEnabled(not busy and self.view.region_pixels() is not None)
        self.btn_cancel.setEnabled(busy)

    def _status(self, msg: str):
        self.last_msg = msg
        self.lbl_status.setText(msg)
        state = "error" if msg.startswith(("Error", "No se", "Python no")) else ("ok" if msg.startswith("Listo") else "")
        if self.lbl_status.property("state") != state:
            self.lbl_status.setProperty("state", state)
            self.lbl_status.style().unpolish(self.lbl_status)
            self.lbl_status.style().polish(self.lbl_status)

    def _pick_out_dir(self):
        path = QtWidgets.QFileDialog.getExistingDirectory(self, "Carpeta de salida", self.txt_out.text())
        if path:
            self.txt_out.setText(path)

    def _open_out_dir(self):
        Path(self.txt_out.text()).mkdir(parents=True, exist_ok=True)
        QtGui.QDesktopServices.openUrl(QtCore.QUrl.fromLocalFile(self.txt_out.text()))

    # -- actualizar el plugin desde GitHub (git pull) y reabrir el panel
    def _update_plugin(self):
        if not (REPO_ROOT / ".git").exists():
            self._status(
                f"La carpeta {REPO_ROOT} no está conectada a GitHub (se instaló desde un ZIP). "
                "Instálala una vez con 'git clone' para poder actualizar desde aquí."
            )
            return
        if self._busy_now():
            self._status("Espera a que termine la operación actual.")
            return
        self._status("Buscando actualizaciones...")
        QtWidgets.QApplication.processEvents()
        kwargs = {"creationflags": CREATE_NO_WINDOW} if os.name == "nt" else {}
        try:
            res = subprocess.run(
                ["git", "pull", "--ff-only"], cwd=str(REPO_ROOT), capture_output=True,
                stdin=subprocess.DEVNULL, timeout=90, **kwargs,
            )
        except FileNotFoundError:
            self._status("No se encontró Git. Instala 'Git for Windows' (git-scm.com) y vuelve a intentar.")
            return
        except subprocess.TimeoutExpired:
            self._status("GitHub no respondió. Prueba de nuevo o actualiza desde la consola con 'git pull'.")
            return
        out = (res.stdout + res.stderr).decode("utf-8", "replace").strip()
        if res.returncode != 0:
            last = out.splitlines()[-1] if out else f"código {res.returncode}"
            self._status(f"No se pudo actualizar: {last}")
            return
        if "Already up to date" in out or "Ya está actualizado" in out:
            self._status("Ya tienes la última versión.")
            return
        self._status("Actualizado. Reabriendo el panel...")
        QtCore.QTimer.singleShot(300, lambda: _reopen_panel(self))


def _reopen_panel(current=None):
    """Vuelve a ejecutar este archivo: carga el código nuevo y reemplaza el panel abierto."""
    import runpy

    try:
        runpy.run_path(str(PANEL_FILE), run_name="__main__")
    except Exception as exc:  # si falla, avisar en vez de quedarse quieto
        if current is not None:
            try:
                current._status(f"Actualizado, pero no se pudo reabrir solo ({exc}). Ciérralo y ábrelo con el botón REALIZE.")
            except RuntimeError:
                pass


def _num(value: float) -> str:
    """Número a la colombiana con hasta 2 decimales: 2.620,29 · 6,25 · 3 (sin ceros sobrantes)."""
    text = f"{float(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    text = text.rstrip("0").rstrip(",")  # 6,25 · 0,75 · 2,5 · 2.620
    return text


def _short(balance) -> str:
    if isinstance(balance, dict):
        for key in ("credits", "available_credits", "balance"):
            if key in balance:
                return str(balance[key])
    return str(balance)[:120]


def _max_main_window():
    try:
        import qtmax
        return qtmax.GetQMaxMainWindow()
    except ImportError:
        return None


def show():
    # El panel abierto se guarda en 'builtins' para sobrevivir cuando el archivo se vuelve a ejecutar.
    import builtins

    old = getattr(builtins, "_rea_panel", None)
    if old is not None:
        try:
            old.close()
            old.deleteLater()
        except RuntimeError:
            pass  # ya estaba destruido
    panel = ReaPanel(_max_main_window())
    panel.show()
    builtins._rea_panel = panel
    return panel


if __name__ == "__main__":
    if QtWidgets.QApplication.instance() is None:  # ejecución fuera de 3ds Max
        app = QtWidgets.QApplication(sys.argv)
        show()
        app.exec()
    else:
        show()
