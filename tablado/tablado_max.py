# -*- coding: utf-8 -*-
"""
Tablado - integracion con 3ds Max (2021 en adelante).

Selecciona una o varias superficies (planos, planos curvados con Bend/FFD,
Editable Poly, etc.) y pulsa "Generar". Cada superficie se procesa por
separado, en sus propias coordenadas locales, y produce un objeto nuevo
"<nombre>_Tablado". Si seleccionas un resultado y vuelves a generar, se
reconstruye desde su superficie original con los valores actuales.
"""
from __future__ import division

import functools
import json
import math
import os
import subprocess
import traceback

import pymxs
from pymxs import runtime as rt

try:
    from PySide6 import QtCore, QtWidgets
except ImportError:
    from PySide2 import QtCore, QtWidgets

import tablado_core as core

APPDATA_SOURCE = 0x7AB10   # en el resultado: handle de la superficie original
APPDATA_PARAMS = 0x7AB11   # en el resultado: parametros usados (JSON, unidades de escena)

LENGTH_KEYS = ("length", "length_min", "width", "gap_length", "gap_width", "hex_radius",
               "offset_x", "offset_y", "thickness", "height_var", "uv_size", "bevel_size")

# ---------------------------------------------------------------- MAXScript

_MXS = r'''
global tabladoCleanTM
global tabladoGetMesh
global tabladoBuild
global tabladoUpdate

fn tabladoCleanTM obj = (
    -- transformacion del objeto sin escala: las medidas salen reales aunque
    -- la superficie este escalada
    local t = obj.transform
    matrix3 (normalize t.row1) (normalize t.row2) (normalize t.row3) t.row4
)

fn tabladoGetMesh obj tm = (
    local m = snapshotAsMesh obj
    local inv = inverse tm
    local vs = #()
    local fs = #()
    for i = 1 to m.numverts do (
        local p = (getVert m i) * inv
        append vs p.x; append vs p.y; append vs p.z
    )
    for i = 1 to m.numfaces do (
        local f = getFace m i
        append fs ((f.x as integer) - 1); append fs ((f.y as integer) - 1); append fs ((f.z as integer) - 1)
    )
    -- la vertical de la escena (Z del mundo) vista desde el objeto
    local up = normalize (([0,0,1] * inv) - ([0,0,0] * inv))
    #(vs, fs, #(up.x, up.y, up.z))
)

fn tabladoBuild nm vf ff ev mids mvf mff tm toPoly = (
    local nv = vf.count / 3
    local nf = ff.count / 3
    local verts = for i = 1 to nv collect [vf[3*i-2], vf[3*i-1], vf[3*i]]
    local faces = for i = 1 to nf collect [ff[3*i-2] + 1, ff[3*i-1] + 1, ff[3*i] + 1]
    local m = mesh vertices:verts faces:faces
    for i = 1 to nf do setFaceMatID m i mids[i]
    -- ev = solo las aristas a ocultar, como cara*3+arista (base 0): todas las
    -- demas ya nacen visibles. En la vista previa de Live viene vacio.
    for k in ev do (
        local f = k / 3
        setEdgeVis m (f + 1) (k - f * 3 + 1) false
    )
    local nmv = mvf.count / 3
    if nmv > 0 do (
    meshop.setMapSupport m 1 true
    meshop.setNumMapVerts m 1 nmv
    meshop.setNumMapFaces m 1 nf
    for i = 1 to nmv do meshop.setMapVert m 1 i [mvf[3*i-2], mvf[3*i-1], mvf[3*i]]
    for i = 1 to nf do meshop.setMapFace m 1 i [mff[3*i-2] + 1, mff[3*i-1] + 1, mff[3*i] + 1]
    )
    meshop.autoSmooth m #{1..nf} 35.0
    update m
    m.transform = tm
    m.name = nm
    if toPoly do convertToPoly m
    m
)

-- Vista previa de Live: reemplaza la malla del MISMO objeto (sin borrarlo,
-- crearlo ni seleccionarlo, que es lo que vuelve lento el arrastre).
fn tabladoUpdate m vf ff mids = (
    local nv = vf.count / 3
    local nf = ff.count / 3
    local verts = for i = 1 to nv collect [vf[3*i-2], vf[3*i-1], vf[3*i]]
    local faces = for i = 1 to nf collect [ff[3*i-2] + 1, ff[3*i-1] + 1, ff[3*i] + 1]
    setMesh m vertices:verts faces:faces
    for i = 1 to nf do setFaceMatID m i mids[i]
    update m
    ok
)
'''

_mxs_ready = False


def _ensure_mxs():
    global _mxs_ready
    if not _mxs_ready:
        rt.execute(_MXS)
        _mxs_ready = True


# ---------------------------------------------------------------- unidades

def _units_per_cm():
    try:
        return float(rt.units.decodeValue("1cm"))
    except Exception:
        return 1.0


def _unit_name():
    try:
        return str(rt.units.SystemType)
    except Exception:
        return ""


def default_params():
    """DEFAULTS del nucleo (en cm) convertidos a unidades de escena."""
    k = _units_per_cm()
    p = dict(core.DEFAULTS)
    for key in LENGTH_KEYS:
        p[key] = p[key] * k
    return p


# ---------------------------------------------------------------- escena

def _handle(node):
    return int(rt.getHandleByAnim(node))


def _source_of(node):
    """Si node es un resultado de Tablado, devuelve su superficie original."""
    h = rt.getAppData(node, APPDATA_SOURCE)
    if h:
        try:
            src = rt.getAnimByHandle(int(h))
        except Exception:
            src = None
        if src is not None and rt.isValidNode(src):
            return src
    return None


def _results_of(src):
    h = str(_handle(src))
    return [n for n in rt.objects if rt.getAppData(n, APPDATA_SOURCE) == h]


def _is_surface(node):
    try:
        return rt.superClassOf(node) == rt.GeometryClass and rt.canConvertTo(node, rt.TriMeshGeometry)
    except Exception:
        return False


# Cache del modo Live: mientras se arrastra un valor, la superficie se lee y se
# desdobla una sola vez. Se vacia en cada generacion final.
_live_cache = {}


def generate(nodes, params, to_poly=True, hide_source=False, copy_material=True, log=None, preview=False):
    """Genera (o regenera) el piso para cada nodo. Devuelve (creados, errores).

    preview=True (Live, mientras se arrastra): usa la superficie en cache,
    construye una malla rapida y no deja pasos en el historial de deshacer.
    La generacion final (preview=False) rehace todo completo."""
    _ensure_mxs()
    if not preview:
        _live_cache.clear()
    sources = []
    seen = set()
    for n in nodes:
        src = _source_of(n) or n
        if not _is_surface(src):
            continue
        h = _handle(src)
        if h in seen:
            continue
        seen.add(h)
        sources.append(src)

    created = []
    errors = []
    if not sources:
        errors.append("Select one or more surfaces (geometry objects).")
        return created, errors

    with pymxs.undo(not preview, "Tablado"):
        rt.disableSceneRedraw()
        try:
            for i, src in enumerate(sources):
                name = str(src.name)
                if log:
                    log("Processing %s (%d/%d)..." % (name, i + 1, len(sources)))
                try:
                    node = _generate_one(src, params, to_poly, copy_material, preview)
                    if node is not None:
                        created.append(node)
                        if hide_source:
                            rt.hide(src)
                except core.TabladoError as e:
                    errors.append("%s: %s" % (name, e))
                except Exception as e:
                    traceback.print_exc()
                    errors.append("%s: unexpected error (%s). Details in the MAXScript Listener." % (name, e))
        finally:
            rt.enableSceneRedraw()
            rt.redrawViews()
    if created:
        try:
            current = set(_handle(n) for n in rt.selection)
        except Exception:
            current = set()
        if set(_handle(n) for n in created) != current:
            rt.select(created)   # reseleccionar refresca el panel Modify: solo si cambio
    return created, errors


def _read_surface(src):
    tm = rt.tabladoCleanTM(src)
    data = rt.tabladoGetMesh(src, tm)
    vf = list(data[0])
    ff = list(data[1])
    if not ff:
        raise core.TabladoError("the surface has no faces.")
    verts = [(vf[i], vf[i + 1], vf[i + 2]) for i in range(0, len(vf), 3)]
    tris = [(int(ff[i]), int(ff[i + 1]), int(ff[i + 2])) for i in range(0, len(ff), 3)]
    if len(tris) > 60000:
        raise core.TabladoError(
            "the surface has %d triangles; above 60000 it would be very slow. "
            "Reduce segments (ProOptimizer) or split the surface." % len(tris))
    try:
        up = tuple(float(c) for c in data[2])
    except Exception:
        up = (0.0, 0.0, 1.0)
    return {"tm": tm, "verts": verts, "tris": tris, "up": up, "patches": {}, "node": None}


def _generate_one(src, params, to_poly, copy_material, preview=False):
    h = _handle(src)
    entry = _live_cache.get(h) if preview else None
    if entry is None:
        entry = _read_surface(src)
        if preview:
            _live_cache[h] = entry
    pkey = (round(float(params.get("max_angle", 60.0)), 6), bool(params.get("flip", False)))
    patches = entry["patches"].get(pkey)
    if patches is None:
        patches = core.unfold(entry["verts"], entry["tris"], pkey[0], pkey[1], entry["up"])
        entry["patches"][pkey] = patches
    build_params = dict(params, bevel=False) if preview else params   # el bisel vuelve al soltar
    res = core.build_floor(entry["verts"], entry["tris"], build_params, up=entry["up"], patches=patches)
    if res.num_faces == 0:
        raise core.TabladoError("no boards were created (check sizes and offsets).")

    prev = entry.get("node")
    if preview and entry.get("fast") and prev is not None and rt.isValidNode(prev):
        # mismo objeto: solo se cambia su malla
        rt.tabladoUpdate(prev, res.verts, res.faces, res.mat_ids)
        return prev

    if prev is not None and rt.isValidNode(prev):
        old = [prev]
    else:
        old = _results_of(src)
    layer = old[0].layer if old else src.layer
    for n in old:
        rt.delete(n)

    if preview:
        node = rt.tabladoBuild(str(src.name) + "_Tablado", res.verts, res.faces, [], res.mat_ids, [], [],
                               entry["tm"], False)
    else:
        hidden = [i for i, v in enumerate(res.edge_vis) if not v]
        node = rt.tabladoBuild(str(src.name) + "_Tablado", res.verts, res.faces, hidden,
                               res.mat_ids, res.map_verts, res.map_faces, entry["tm"], bool(to_poly))
    try:
        layer.addNode(node)
    except Exception:
        pass
    if copy_material and src.material is not None:
        node.material = src.material
    node.wirecolor = rt.Color(176, 122, 74)
    rt.setAppData(node, APPDATA_SOURCE, str(h))
    rt.setAppData(node, APPDATA_PARAMS, json.dumps(params, sort_keys=True))
    entry["node"] = node
    entry["fast"] = preview
    if not preview:
        print("Tablado: %s -> %d boards, %d patches, %d faces" % (src.name, res.boards, res.patches, res.num_faces))
    return node


def params_from_node(node):
    txt = rt.getAppData(node, APPDATA_PARAMS)
    if not txt:
        return None
    try:
        return json.loads(txt)
    except ValueError:
        return None


# ---------------------------------------------------------------- ventana

def _max_main_window():
    try:
        import qtmax
        return qtmax.GetQMaxMainWindow()
    except Exception:
        pass
    try:
        import MaxPlus  # 3ds Max 2021
        return MaxPlus.GetQMaxMainWindow()
    except Exception:
        return None



def _guarded(fn):
    """Ningun error de un boton debe tumbar 3ds Max: se muestra y se registra."""
    @functools.wraps(fn)
    def wrapper(self, *args, **kwargs):
        # los argumentos posicionales que manda Qt (p. ej. 'checked') se ignoran
        try:
            return fn(self, **kwargs)
        except Exception as exc:
            traceback.print_exc()
            try:
                QtWidgets.QApplication.restoreOverrideCursor()
                self.status.setText("Error: %s (details in the MAXScript Listener)" % exc)
            except RuntimeError:
                pass
    return wrapper


# ---------------------------------------------------------------- interfaz (scene, direccion A)

try:
    from PySide6 import QtGui
except ImportError:
    from PySide2 import QtGui

ORANGE = "#FF551E"
WHITE = "#FAF9F6"
BLACK = "#1A1A1A"
CARD = "#222222"
LINE = "#2E2E2E"
MUTED = "#9A9A9A"
STUDIO = "@SCENE.ARCH  \u00b7  SCENEARCH.COM"

FONTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")


def _fonts():
    """Registra Syne e Inter UNA vez por sesion de 3ds Max (compartido con
    REALIZE: misma clave en builtins). Registrar en cada recarga acumula
    copias y vuelve lento Max."""
    import builtins
    fam = getattr(builtins, "_scene_fonts", None)
    if fam:
        return fam
    fam = {}
    for key, fname in (("syne", "Syne-ExtraBold.ttf"), ("inter", "Inter.ttf")):
        fid = QtGui.QFontDatabase.addApplicationFont(os.path.join(FONTS_DIR, fname))
        names = QtGui.QFontDatabase.applicationFontFamilies(fid) if fid >= 0 else []
        fam[key] = names[0] if names else "Segoe UI"
    builtins._scene_fonts = fam
    return fam


def _inter(pt, weight=None, spacing=0.0, caps=False):
    f = QtGui.QFont(_fonts()["inter"])
    f.setPointSizeF(pt)
    if weight is not None:
        f.setWeight(weight)
    if spacing:
        f.setLetterSpacing(QtGui.QFont.AbsoluteSpacing, spacing)
    if caps:
        f.setCapitalization(QtGui.QFont.AllUppercase)
    return f


def _wordmark(pt):
    f = QtGui.QFont(_fonts()["syne"])
    f.setPointSizeF(pt)
    f.setItalic(True)
    return f


_UNIT_SHORT = {"millimeters": "mm", "centimeters": "cm", "meters": "m", "kilometers": "km",
               "inches": "in", "feet": "ft", "miles": "mi"}


def _unit_suffix():
    return _UNIT_SHORT.get(_unit_name().lower(), "")


_QSS = """
QDialog#Tablado { background: %(black)s; }
QWidget { color: %(white)s; }
QScrollArea, QWidget#Body { background: %(black)s; border: none; }
QFrame#Group { background: %(card)s; border-radius: 12px; }
QWidget#Row { background: transparent; border-top: 1px solid %(line)s; }
QWidget#RowFirst { background: transparent; border: none; }
QLabel#Cap { color: %(muted)s; }
QLabel#CapNew { color: %(orange)s; }
QLabel#Muted, QLabel#Status { color: %(muted)s; }
QAbstractSpinBox#Val { background: transparent; border: none; color: %(white)s;
    selection-background-color: %(orange)s; selection-color: %(black)s; }
QAbstractSpinBox#Val:focus { color: %(orange)s; }
QFrame#Stepper { background: %(line)s; border-radius: 8px; }
QToolButton#Step { background: transparent; border: none; color: %(white)s; }
QToolButton#Step:pressed { color: %(orange)s; }
QPushButton#Seg { background: transparent; border: 1px solid #3A3A3A; border-radius: 8px;
    color: %(muted)s; padding: 4px 10px; }
QPushButton#Seg:checked { border-color: %(orange)s; color: %(white)s; }
QPushButton#Primary { background: %(orange)s; color: %(black)s; border: none; border-radius: 12px; }
QPushButton#Primary:hover { background: #FF6A3A; }
QPushButton#Primary:pressed { background: #E64A15; }
QPushButton#Link { background: transparent; border: none; color: %(orange)s; padding: 4px 2px; }
QPushButton#Link:hover { color: #FF7A4D; }
QMenu { background: %(card)s; color: %(white)s; border: 1px solid %(line)s; padding: 4px; }
QMenu::item { padding: 6px 18px; border-radius: 6px; }
QMenu::item:selected { background: %(orange)s; color: %(black)s; }
QScrollBar:vertical { background: transparent; width: 6px; margin: 2px; }
QScrollBar::handle:vertical { background: #3A3A3A; border-radius: 3px; min-height: 30px; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0; }
QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical { background: none; }
QToolTip { background: %(card)s; color: %(white)s; border: 1px solid %(line)s; }
""" % {"black": BLACK, "white": WHITE, "card": CARD, "line": LINE, "muted": MUTED, "orange": ORANGE}


class Toggle(QtWidgets.QAbstractButton):
    """Interruptor tipo iOS."""

    def __init__(self, parent=None):
        super(Toggle, self).__init__(parent)
        self.setCheckable(True)
        self.setCursor(QtCore.Qt.PointingHandCursor)
        self.setFixedSize(44, 26)

    def sizeHint(self):
        return QtCore.QSize(44, 26)

    def paintEvent(self, event):
        p = QtGui.QPainter(self)
        p.setRenderHint(QtGui.QPainter.Antialiasing)
        p.setPen(QtCore.Qt.NoPen)
        p.setBrush(QtGui.QColor(ORANGE if self.isChecked() else "#3A3A3A"))
        p.drawRoundedRect(QtCore.QRectF(0, 0, 44, 26), 13, 13)
        p.setBrush(QtGui.QColor(WHITE))
        x = 21 if self.isChecked() else 3
        p.drawEllipse(QtCore.QRectF(x, 3, 20, 20))
        p.end()


def _pattern_path(key):
    """Iconos de patron dibujados (26x18), sin depender de SVG."""
    path = QtGui.QPainterPath()

    def poly(*pts):
        path.moveTo(*pts[0])
        for q in pts[1:]:
            path.lineTo(*q)

    if key == "standard":
        path.addRect(1, 1, 24, 16)
        for y in (6.3, 11.6):
            poly((1, y), (25, y))
        for x, y0, y1 in ((10, 1, 6.3), (18, 6.3, 11.6), (6, 11.6, 17), (20, 11.6, 17)):
            poly((x, y0), (x, y1))
    elif key == "herringbone":
        for ox in (0, 6, 12):
            poly((2 + ox, 12), (8 + ox, 6), (11 + ox, 9), (5 + ox, 15), (2 + ox, 12))
    elif key == "chevron":
        for y in (6, 11, 16):
            poly((1, y), (7, y - 4), (13, y), (19, y - 4), (25, y))
    elif key == "basket":
        path.addRect(1, 1, 24, 16)
        for x in (9, 17):
            poly((x, 1), (x, 17))
        for (x0, x1, y) in ((1, 9, 9), (17, 25, 9), (9, 17, 5), (9, 17, 13)):
            poly((x0, y), (x1, y))
    else:  # hexagon: panal de tres
        r = 4.6
        for cx, cy in ((8.6, 5.2), (17.4, 5.2), (13, 12.8)):
            pts = [(cx + r * math.cos(math.radians(30 + 60 * k)), cy + r * math.sin(math.radians(30 + 60 * k)))
                   for k in range(7)]
            poly(*pts)
    return path


class PatternTile(QtWidgets.QAbstractButton):
    def __init__(self, key, label, parent=None):
        super(PatternTile, self).__init__(parent)
        self.key = key
        self.label = label
        self.setCheckable(True)
        self.setCursor(QtCore.Qt.PointingHandCursor)
        self.setMinimumHeight(64)
        self.setSizePolicy(QtWidgets.QSizePolicy.Expanding, QtWidgets.QSizePolicy.Fixed)
        self.setToolTip(label)
        self._path = _pattern_path(key)

    def sizeHint(self):
        return QtCore.QSize(64, 64)

    def paintEvent(self, event):
        p = QtGui.QPainter(self)
        p.setRenderHint(QtGui.QPainter.Antialiasing)
        r = QtCore.QRectF(self.rect()).adjusted(0.75, 0.75, -0.75, -0.75)
        on = self.isChecked()
        p.setBrush(QtGui.QColor(CARD))
        p.setPen(QtGui.QPen(QtGui.QColor(ORANGE if on else CARD), 1.5))
        p.drawRoundedRect(r, 10, 10)
        col = QtGui.QColor(ORANGE if on else MUTED)
        p.save()
        p.translate(r.center().x() - 13, r.top() + 13)
        p.setPen(QtGui.QPen(col, 1.2))
        p.setBrush(QtCore.Qt.NoBrush)
        p.drawPath(self._path)
        p.restore()
        p.setPen(QtGui.QColor(WHITE if on else MUTED))
        p.setFont(_inter(7.5, QtGui.QFont.Medium))
        p.drawText(QtCore.QRectF(r.left(), r.top() + 38, r.width(), 18), QtCore.Qt.AlignHCenter | QtCore.Qt.AlignTop,
                   self.label)
        p.end()


def _gx(ev):
    try:
        return ev.globalPosition().x()   # Qt 6
    except AttributeError:
        return ev.globalPos().x()        # Qt 5


# paso del arrastre (por cada 4 px) segun el campo
_STEPS = {"gap_length": 0.05, "gap_width": 0.05, "bevel_size": 0.05, "thickness": 0.1, "height_var": 0.05,
          "rotation_var": 0.1, "uv_size": 5.0, "hex_radius": 0.5}


_SCRUBBING = [0]   # cuantos valores se estan arrastrando ahora


class _Scrub(QtCore.QObject):
    """Arrastrar un valor con el mouse (izquierda/derecha) lo cambia, como los
    spinners de 3ds Max. Un clic sin arrastrar sigue permitiendo escribir.
    Shift = 10x mas rapido, Alt = 10x mas fino."""

    released = QtCore.Signal()

    def __init__(self, spin):
        super(_Scrub, self).__init__(spin)
        self.spin = spin
        self.start = None
        self.dragging = False
        spin.lineEdit().installEventFilter(self)
        spin.lineEdit().setCursor(QtCore.Qt.SizeHorCursor)

    def eventFilter(self, obj, ev):
        t = ev.type()
        if t == QtCore.QEvent.MouseButtonPress and ev.button() == QtCore.Qt.LeftButton:
            self.start = (_gx(ev), self.spin.value())
            self.dragging = False
            return False
        if t == QtCore.QEvent.MouseMove and self.start is not None and (ev.buttons() & QtCore.Qt.LeftButton):
            dx = _gx(ev) - self.start[0]
            if not self.dragging and abs(dx) > 3:
                self.dragging = True
                _SCRUBBING[0] += 1
            if self.dragging:
                k = 1.0
                mods = ev.modifiers()
                if mods & QtCore.Qt.ShiftModifier:
                    k = 10.0
                elif mods & QtCore.Qt.AltModifier:
                    k = 0.1
                v = self.start[1] + dx * self.spin.singleStep() * 0.25 * k
                if isinstance(self.spin, QtWidgets.QSpinBox):
                    v = int(round(v))
                self.spin.setValue(v)
                return True
        if t == QtCore.QEvent.MouseButtonRelease and self.start is not None:
            was = self.dragging
            self.start = None
            self.dragging = False
            if was:
                _SCRUBBING[0] = max(0, _SCRUBBING[0] - 1)
                self.spin.lineEdit().deselect()
                self.released.emit()
                return True
        return False


class Num(QtWidgets.QDoubleSpinBox):
    """Numero sin ceros sobrantes: 180 cm, 0.3 cm, 12.5°."""

    def __init__(self, parent=None):
        super(Num, self).__init__(parent)
        self._scrub = _Scrub(self)

    def wheelEvent(self, ev):
        if self.hasFocus():
            super(Num, self).wheelEvent(ev)
        else:
            ev.ignore()   # la rueda desplaza el panel, no cambia el valor

    def textFromValue(self, value):
        txt = "%.*f" % (self.decimals(), value)
        if "." in txt:
            txt = txt.rstrip("0").rstrip(".")
        return "0" if txt in ("-0", "") else txt


class Int(QtWidgets.QSpinBox):
    def __init__(self, parent=None):
        super(Int, self).__init__(parent)
        self._scrub = _Scrub(self)

    def wheelEvent(self, ev):
        if self.hasFocus():
            super(Int, self).wheelEvent(ev)
        else:
            ev.ignore()


PATTERNS_UI = [("standard", "Plank"), ("herringbone", "Herring"), ("chevron", "Chevron"),
               ("basket", "Basket"), ("hexagon", "Hex")]


class TabladoDialog(QtWidgets.QDialog):
    def __init__(self, parent=None):
        super(TabladoDialog, self).__init__(parent)
        self.setObjectName("Tablado")
        self.setWindowTitle("Tablado")
        self.setStyleSheet(_QSS)
        self.setFont(_inter(9.5))
        self.setMinimumWidth(360)
        self.unit = _unit_suffix()
        self._loading = False
        self.widgets = {}     # clave -> (widget, tipo)
        self.rows = {}        # clave -> (fila, patrones o None)
        self._groups = []

        outer = QtWidgets.QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)

        # --- cabecera
        head = QtWidgets.QWidget()
        hl = QtWidgets.QHBoxLayout(head)
        hl.setContentsMargins(20, 18, 20, 10)
        titles = QtWidgets.QVBoxLayout()
        titles.setSpacing(2)
        mark = QtWidgets.QLabel('<span style="color:%s">scene</span>' % ORANGE)
        mark.setFont(_wordmark(14))
        title = QtWidgets.QLabel("Tablado")
        title.setFont(_inter(17, QtGui.QFont.DemiBold))
        titles.addWidget(mark)
        titles.addWidget(title)
        hl.addLayout(titles)
        hl.addStretch(1)
        right = QtWidgets.QVBoxLayout()
        right.setSpacing(6)
        live_row = QtWidgets.QHBoxLayout()
        live_row.setSpacing(8)
        live_lab = QtWidgets.QLabel("Live")
        live_lab.setFont(_inter(8.5, QtGui.QFont.Medium))
        self.live = Toggle()
        self.live.setToolTip("Regenerate the selected floors while you change values. While Live is on "
                             "floors stay Editable Mesh; they become Editable Poly when you turn it off.")
        self.live.toggled.connect(self._live_toggled)
        live_row.addStretch(1)
        live_row.addWidget(live_lab)
        live_row.addWidget(self.live)
        right.addLayout(live_row)
        self.sel_label = QtWidgets.QLabel("")
        self.sel_label.setObjectName("Muted")
        self.sel_label.setFont(_inter(8))
        self.sel_label.setAlignment(QtCore.Qt.AlignRight)
        right.addWidget(self.sel_label)
        hl.addLayout(right)
        outer.addWidget(head)

        # --- cuerpo con scroll
        scroll = QtWidgets.QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setHorizontalScrollBarPolicy(QtCore.Qt.ScrollBarAlwaysOff)
        body = QtWidgets.QWidget()
        body.setObjectName("Body")
        self.body = QtWidgets.QVBoxLayout(body)
        self.body.setContentsMargins(16, 8, 16, 16)
        self.body.setSpacing(20)
        scroll.setWidget(body)
        outer.addWidget(scroll, 1)

        # patron
        sec, lay = self._section("Pattern")
        grid = QtWidgets.QHBoxLayout()
        grid.setSpacing(6)
        self.pattern_group = QtWidgets.QButtonGroup(self)
        self.pattern_group.setExclusive(True)
        self.tiles = {}
        for key, label in PATTERNS_UI:
            t = PatternTile(key, label)
            self.pattern_group.addButton(t)
            self.tiles[key] = t
            grid.addWidget(t)
            t.toggled.connect(self._update_visibility)
        lay.addLayout(grid)

        u = self.unit
        g = self._group("Board")
        self._row(g, "length", "Length", self._num("length", 3, 0.001, 1e6, u))
        self._row(g, "length_min", "Min length", self._num("length_min", 3, 0, 1e6, u), ("standard",))
        self._row(g, "width", "Width", self._num("width", 3, 0.001, 1e6, u), ("standard", "herringbone", "chevron"))
        self._row(g, "basket_boards", "Boards per block", self._int("basket_boards", 1, 20), ("basket",))
        self._row(g, "hex_radius", "Radius", self._num("hex_radius", 3, 0.001, 1e6, u), ("hexagon",))
        self._row(g, "chevron_angle", "Angle", self._num("chevron_angle", 1, 5, 80, "\u00b0"), ("chevron",))
        self._row(g, "thickness", "Thickness", self._num("thickness", 3, 0, 1e6, u))
        self._row(g, "gaps", "Gap \u00b7 ends / sides",
                  self._pair(self._num("gap_length", 3, 0, 1e6, ""), self._num("gap_width", 3, 0, 1e6, u)))

        g = self._group("Layout")
        self._row(g, "direction", "Direction", self._num("direction", 2, -360, 360, "\u00b0"))
        self._row(g, "row_offset", "Row offset", self._pair(self._num("row_offset_min", 1, 0, 100, ""),
                                                              self._num("row_offset_max", 1, 0, 100, "%"), "\u2013"),
                  ("standard",))
        self._row(g, "offset", "Offset X / Y", self._pair(self._num("offset_x", 3, -1e6, 1e6, ""),
                                                          self._num("offset_y", 3, -1e6, 1e6, u)))

        g = self._group("Bevel", new=True)
        self._row(g, "bevel", "Bevel edges", self._toggle("bevel"))
        self._row(g, "bevel_size", "Size", self._num("bevel_size", 3, 0, 1e6, u))
        self._row(g, "bevel_segments", "Segments", self._stepper("bevel_segments", 1, 8))
        self._row(g, "bevel_ends", "Apply to", self._segmented("bevel_ends", (("All edges", True), ("Long edges", False))))

        g = self._group("Variation & mapping")
        self._row(g, "rotation_var", "Rotation \u00b1", self._num("rotation_var", 2, 0, 45, "\u00b0"))
        self._row(g, "height_var", "Height", self._num("height_var", 3, 0, 1e6, u))
        self._row(g, "uv_size", "Texture size", self._num("uv_size", 2, 0.001, 1e6, u))
        self._row(g, "uv_random_offset", "Random UV offset", self._toggle("uv_random_offset"))
        self._row(g, "uv_random_flip", "Random UV flip", self._toggle("uv_random_flip"))
        self._row(g, "mat_ids", "Material IDs", self._int("mat_ids", 1, 999))
        self._row(g, "seed", "Seed", self._int("seed", 0, 2147483647))

        g = self._group("Surface & output")
        self._row(g, "max_angle", "Split at folds over", self._num("max_angle", 1, 1, 179, "\u00b0"))
        self._row(g, "flip", "Flip surface side", self._toggle("flip"))
        self.to_poly = Toggle()
        self.to_poly.setChecked(True)
        self._row(g, "_poly", "Editable Poly", self.to_poly)
        self.copy_mat = Toggle()
        self.copy_mat.setChecked(True)
        self._row(g, "_mat", "Use surface material", self.copy_mat)
        self.hide_src = Toggle()
        self._row(g, "_hide", "Hide original surface", self.hide_src)
        self._row(g, "max_boards", "Max boards", self._int("max_boards", 1, 10000000))
        self.body.addStretch(1)

        # --- pie
        foot = QtWidgets.QWidget()
        fl = QtWidgets.QVBoxLayout(foot)
        fl.setContentsMargins(16, 10, 16, 14)
        fl.setSpacing(8)
        self.status = QtWidgets.QLabel("")
        self.status.setObjectName("Status")
        self.status.setWordWrap(True)
        self.status.setFont(_inter(8.5))
        fl.addWidget(self.status)
        gen = QtWidgets.QPushButton("Generate floor")
        gen.setObjectName("Primary")
        gen.setMinimumHeight(48)
        gen.setFont(_inter(10.5, QtGui.QFont.DemiBold))
        gen.setCursor(QtCore.Qt.PointingHandCursor)
        gen.clicked.connect(self.on_generate)
        fl.addWidget(gen)
        links = QtWidgets.QHBoxLayout()
        self.presets_btn = self._link("Presets", self.on_presets_menu)
        links.addWidget(self._link("Load from selected", self.on_load_from_node))
        links.addStretch(1)
        links.addWidget(self.presets_btn)
        links.addStretch(1)
        links.addWidget(self._link("Update plugin", self.on_update_plugin))
        fl.addLayout(links)
        cap = QtWidgets.QLabel("%s  \u00b7  V%s" % (STUDIO, core.__version__))
        cap.setObjectName("Muted")
        cap.setAlignment(QtCore.Qt.AlignCenter)
        cap.setFont(_inter(6.5, QtGui.QFont.Light, 1.6))
        fl.addWidget(cap)
        outer.addWidget(foot)

        self.set_params(default_params())
        self.resize(392, 860)

        # Live: regenera (con una pausa) cuando cambia cualquier valor
        self._live_timer = QtCore.QTimer(self)
        self._live_timer.setSingleShot(True)
        self._live_timer.setInterval(300)
        self._live_timer.timeout.connect(self._live_regenerate)
        self._live_busy = False
        # vista previa mientras se arrastra un valor
        self._preview_pending = False
        self._preview_timer = QtCore.QTimer(self)
        self._preview_timer.setSingleShot(True)
        self._preview_timer.timeout.connect(self._preview_tick)
        for key, (w, kind) in self.widgets.items():
            if kind == "seg":
                for b in w:
                    b.toggled.connect(self._changed)
            elif kind == "bool":
                w.toggled.connect(self._changed)
            else:
                w.valueChanged.connect(self._changed)
                scrub = getattr(w, "_scrub", None)
                if scrub is not None:
                    scrub.released.connect(self._scrub_released)
        for t in self.tiles.values():
            t.toggled.connect(self._changed)
        for t in (self.to_poly, self.copy_mat):
            t.toggled.connect(self._changed)

        self._sel_timer = QtCore.QTimer(self)
        self._sel_timer.timeout.connect(self._refresh_selection)
        self._sel_timer.start(800)
        self._refresh_selection()

    # -- construccion
    def _section(self, title, new=False):
        w = QtWidgets.QWidget()
        lay = QtWidgets.QVBoxLayout(w)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(8)
        cap = QtWidgets.QLabel(title + ("  \u00b7  new" if new else ""))
        cap.setObjectName("CapNew" if new else "Cap")
        cap.setFont(_inter(7, QtGui.QFont.DemiBold, 1.6, caps=True))
        cap.setContentsMargins(16, 0, 0, 0)
        lay.addWidget(cap)
        w.setSizePolicy(QtWidgets.QSizePolicy.Preferred, QtWidgets.QSizePolicy.Maximum)
        self.body.addWidget(w)
        return w, lay

    def _group(self, title, new=False):
        _, lay = self._section(title, new)
        frame = QtWidgets.QFrame()
        frame.setObjectName("Group")
        frame.setSizePolicy(QtWidgets.QSizePolicy.Preferred, QtWidgets.QSizePolicy.Maximum)
        fl = QtWidgets.QVBoxLayout(frame)
        fl.setContentsMargins(0, 0, 0, 0)
        fl.setSpacing(0)
        lay.addWidget(frame)
        self._groups.append(fl)
        return fl

    def _row(self, group, key, label, widget, patterns=None):
        row = QtWidgets.QWidget()
        row.setObjectName("Row")
        row.setAttribute(QtCore.Qt.WA_StyledBackground, True)
        row.setFixedHeight(44)
        rl = QtWidgets.QHBoxLayout(row)
        rl.setContentsMargins(16, 4, 12, 4)
        lab = QtWidgets.QLabel(label)
        lab.setFont(_inter(9.5))
        rl.addWidget(lab)
        rl.addStretch(1)
        rl.addWidget(widget)
        group.addWidget(row)
        self.rows[key] = (row, patterns, group)
        return row

    def _num(self, key, decimals, lo, hi, suffix):
        w = Num()
        w.setObjectName("Val")
        w.setDecimals(decimals)
        w.setRange(lo, hi)
        w.setButtonSymbols(QtWidgets.QAbstractSpinBox.NoButtons)
        w.setAlignment(QtCore.Qt.AlignRight | QtCore.Qt.AlignVCenter)
        w.setKeyboardTracking(False)
        w.setFrame(False)
        w.setFont(_inter(9.5, QtGui.QFont.Medium))
        if suffix:
            w.setSuffix(" " + suffix if suffix not in ("\u00b0", "%") else suffix)
        w.setFixedWidth(96)
        w.setFocusPolicy(QtCore.Qt.StrongFocus)
        w.setSingleStep(_STEPS.get(key, 1.0))
        w.setToolTip("Drag left/right to change (Shift = faster, Alt = finer), or click to type")
        self.widgets[key] = (w, "float")
        return w

    def _int(self, key, lo, hi):
        w = Int()
        w.setObjectName("Val")
        w.setRange(lo, hi)
        w.setButtonSymbols(QtWidgets.QAbstractSpinBox.NoButtons)
        w.setAlignment(QtCore.Qt.AlignRight | QtCore.Qt.AlignVCenter)
        w.setKeyboardTracking(False)
        w.setFrame(False)
        w.setFont(_inter(9.5, QtGui.QFont.Medium))
        w.setFixedWidth(110)
        w.setFocusPolicy(QtCore.Qt.StrongFocus)
        self.widgets[key] = (w, "int")
        return w

    def _pair(self, a, b, sep="/"):
        w = QtWidgets.QWidget()
        l = QtWidgets.QHBoxLayout(w)
        l.setContentsMargins(0, 0, 0, 0)
        l.setSpacing(4)
        a.setFixedWidth(52)
        b.setFixedWidth(72)
        s = QtWidgets.QLabel(sep)
        s.setObjectName("Muted")
        l.addWidget(a)
        l.addWidget(s)
        l.addWidget(b)
        return w

    def _toggle(self, key):
        w = Toggle()
        self.widgets[key] = (w, "bool")
        return w

    def _stepper(self, key, lo, hi):
        frame = QtWidgets.QFrame()
        frame.setObjectName("Stepper")
        l = QtWidgets.QHBoxLayout(frame)
        l.setContentsMargins(0, 0, 0, 0)
        l.setSpacing(0)
        spin = QtWidgets.QSpinBox()
        spin.setObjectName("Val")
        spin.setRange(lo, hi)
        spin.setButtonSymbols(QtWidgets.QAbstractSpinBox.NoButtons)
        spin.setAlignment(QtCore.Qt.AlignCenter)
        spin.setFrame(False)
        spin.setFixedWidth(28)
        spin.setFont(_inter(9.5, QtGui.QFont.Medium))
        for text, delta in (("\u2212", -1), (None, 0), ("+", 1)):
            if text is None:
                l.addWidget(spin)
                continue
            b = QtWidgets.QToolButton()
            b.setObjectName("Step")
            b.setText(text)
            b.setFixedSize(32, 28)
            b.setFont(_inter(11))
            b.setAccessibleName("Fewer" if delta < 0 else "More")
            b.clicked.connect(lambda checked=False, d=delta: spin.setValue(spin.value() + d))
            l.addWidget(b)
        self.widgets[key] = (spin, "int")
        return frame

    def _segmented(self, key, options):
        w = QtWidgets.QWidget()
        l = QtWidgets.QHBoxLayout(w)
        l.setContentsMargins(0, 0, 0, 0)
        l.setSpacing(6)
        grp = QtWidgets.QButtonGroup(w)
        grp.setExclusive(True)
        buttons = []
        for text, value in options:
            b = QtWidgets.QPushButton(text)
            b.setObjectName("Seg")
            b.setCheckable(True)
            b.setFont(_inter(8.5, QtGui.QFont.Medium))
            b.setCursor(QtCore.Qt.PointingHandCursor)
            b.setProperty("value", value)
            grp.addButton(b)
            l.addWidget(b)
            buttons.append(b)
        self.widgets[key] = (buttons, "seg")
        return w

    def _link(self, text, cb):
        b = QtWidgets.QPushButton(text)
        b.setObjectName("Link")
        b.setFont(_inter(8.5))
        b.setCursor(QtCore.Qt.PointingHandCursor)
        b.clicked.connect(cb)
        return b

    # -- valores
    def current_pattern(self):
        for key, t in self.tiles.items():
            if t.isChecked():
                return key
        return "standard"

    def get_params(self):
        p = {"pattern": self.current_pattern()}
        for key, (w, kind) in self.widgets.items():
            if kind == "bool":
                p[key] = bool(w.isChecked())
            elif kind == "int":
                p[key] = int(w.value())
            elif kind == "seg":
                for b in w:
                    if b.isChecked():
                        p[key] = b.property("value")
            else:
                p[key] = float(w.value())
        return p

    def set_params(self, p):
        self._loading = True
        try:
            self._set_params(p)
        finally:
            self._loading = False

    def _set_params(self, p):
        full = default_params()
        full.update(p or {})
        self.tiles.get(full.get("pattern"), self.tiles["standard"]).setChecked(True)
        for key, (w, kind) in self.widgets.items():
            v = full.get(key)
            if v is None:
                continue
            if kind == "bool":
                w.setChecked(bool(v))
            elif kind == "int":
                w.setValue(int(v))
            elif kind == "seg":
                for b in w:
                    b.setChecked(b.property("value") == v)
            else:
                w.setValue(float(v))
        self._update_visibility()

    def _update_visibility(self, *args):
        pat = self.current_pattern()
        for key, (row, pats, group) in self.rows.items():
            row.setVisible(pats is None or pat in pats)
        # sin linea arriba en la primera fila visible de cada grupo
        for group in self._groups:
            first = True
            for i in range(group.count()):
                row = group.itemAt(i).widget()
                if row is None or row.isHidden():
                    continue
                name = "RowFirst" if first else "Row"
                if row.objectName() != name:
                    row.setObjectName(name)
                    row.style().unpolish(row)
                    row.style().polish(row)
                first = False
        lab = self.rows["length"][0].findChild(QtWidgets.QLabel)
        lab.setText({"standard": "Max length", "basket": "Block size"}.get(pat, "Length"))

    def _refresh_selection(self):
        try:
            n = sum(1 for x in rt.selection if _is_surface(x))
            self.sel_label.setText("%d surface%s selected" % (n, "" if n == 1 else "s") if n else "No surface selected")
        except Exception:
            self._sel_timer.stop()

    def _changed(self, *args):
        if not self.live.isChecked() or self._loading:
            return
        if _SCRUBBING[0] > 0:
            # arrastrando: vista previa lo antes posible, sin acumular
            self._preview_pending = True
            if not self._preview_timer.isActive() and not self._live_busy:
                self._preview_timer.start(15)
        else:
            self._live_timer.start()

    def _scrub_released(self):
        if self.live.isChecked():
            self._preview_timer.stop()
            self._preview_pending = False
            self._live_timer.start(120)   # al soltar: la version final completa

    def _preview_tick(self):
        if not self._preview_pending:
            return
        self._preview_pending = False
        self._run_live(preview=True)
        if self._preview_pending and _SCRUBBING[0] > 0:
            self._preview_timer.start(15)

    @_guarded
    def _live_toggled(self, on=None):
        if self.live.isChecked() or not self.to_poly.isChecked():
            return
        # Live apagado: los pisos que quedaron como Editable Mesh pasan a Editable Poly
        done = 0
        for n in list(rt.selection):
            if rt.getAppData(n, APPDATA_SOURCE) and rt.classOf(n) == rt.Editable_Mesh:
                rt.convertToPoly(n)
                done += 1
        if done:
            self.status.setText("%d floor%s converted to Editable Poly." % (done, "" if done == 1 else "s"))

    def _live_regenerate(self):
        self._run_live(preview=False)

    @_guarded
    def _run_live(self, preview):
        if self._live_busy:
            (self._preview_timer if preview else self._live_timer).start()
            return
        nodes = [n for n in rt.selection if _is_surface(n)]
        if not nodes:
            return
        self._live_busy = True
        import time
        t0 = time.time()
        try:
            # con Live activo no se convierte a Editable Poly (era el tiron al soltar)
            created, errors = generate(nodes, self.get_params(), to_poly=False,
                                       hide_source=self.hide_src.isChecked(),
                                       copy_material=self.copy_mat.isChecked(), preview=preview)
        finally:
            self._live_busy = False
        ms = (time.time() - t0) * 1000.0
        if errors:
            self.status.setText("\n".join(errors))
        elif preview:
            self.status.setText("Live preview \u00b7 %d ms per update. Release to finish (bevel and UVs)." % ms)
        else:
            self.status.setText("Live: %d floor%s updated (%d ms). Editable Mesh until Live is off." % (
                len(created), "" if len(created) == 1 else "s", ms))

    # -- acciones
    def _log(self, text):
        self.status.setText(text)
        QtWidgets.QApplication.processEvents()

    @_guarded
    def on_generate(self):
        nodes = list(rt.selection)
        if not nodes:
            self.status.setText("Select one or more surfaces.")
            return
        QtWidgets.QApplication.setOverrideCursor(QtCore.Qt.WaitCursor)
        try:
            created, errors = generate(nodes, self.get_params(), to_poly=self.to_poly.isChecked(),
                                       hide_source=self.hide_src.isChecked(),
                                       copy_material=self.copy_mat.isChecked(), log=self._log)
        finally:
            QtWidgets.QApplication.restoreOverrideCursor()
        msg = "%d floor%s created." % (len(created), "" if len(created) == 1 else "s")
        if errors:
            msg += "\n" + "\n".join(errors)
            QtWidgets.QMessageBox.warning(self, "Tablado", "\n".join(errors))
        self.status.setText(msg)

    @_guarded
    def on_load_from_node(self):
        for n in rt.selection:
            p = params_from_node(n)
            if p:
                self.set_params(p)
                self.status.setText("Settings loaded from %s." % n.name)
                return
        self.status.setText("The selected object is not a Tablado floor.")

    @_guarded
    def on_presets_menu(self):
        m = QtWidgets.QMenu(self)
        m.setFont(_inter(9))
        m.addAction("Save preset\u2026", self.on_save_preset)
        m.addAction("Load preset\u2026", self.on_load_preset)
        m.addSeparator()
        m.addAction("Reset to defaults", self.on_defaults)
        pos = self.presets_btn.mapToGlobal(QtCore.QPoint(0, self.presets_btn.height()))
        (getattr(m, "exec", None) or m.exec_)(pos)

    @_guarded
    def on_update_plugin(self):
        """Igual que REALIZE: git pull en la carpeta clonada y reabrir la ventana
        con el codigo nuevo, sin reiniciar 3ds Max."""
        folder = os.path.dirname(PANEL_FILE or os.path.abspath(__file__))
        self._log("Checking for updates\u2026")
        kwargs = {"creationflags": 0x08000000} if os.name == "nt" else {}  # sin ventana de consola
        try:
            res = subprocess.run(["git", "pull", "--ff-only"], cwd=folder, stdout=subprocess.PIPE,
                                 stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, timeout=90, **kwargs)
        except (IOError, OSError):
            self.status.setText("Git was not found. Install Git for Windows (git-scm.com) and try again.")
            return
        except subprocess.TimeoutExpired:
            self.status.setText("GitHub did not respond. Try again, or run 'git pull' in a console.")
            return
        out = res.stdout.decode("utf-8", "replace").strip()
        if res.returncode != 0:
            if "not a git repository" in out:
                self.status.setText("%s is not linked to GitHub (it was downloaded as a ZIP). "
                                    "Install it once with 'git clone' to update from here." % folder)
            else:
                self.status.setText("Could not update: %s" % (out.splitlines()[-1] if out else res.returncode))
            return
        if "Already up to date" in out or "Ya est" in out:
            self.status.setText("You already have the latest version (v%s)." % core.__version__)
            return
        self._log("Updated. Reopening\u2026")
        import builtins
        builtins._tablado_params = self.get_params()   # conservar los valores en la ventana nueva
        QtCore.QTimer.singleShot(300, lambda: _reopen(self))

    @_guarded
    def on_defaults(self):
        self.set_params(default_params())
        self.status.setText("Defaults restored.")

    @_guarded
    def on_save_preset(self):
        path, _ = QtWidgets.QFileDialog.getSaveFileName(self, "Save preset", "", "Tablado preset (*.json)")
        if not path:
            return
        p = self.get_params()
        k = _units_per_cm()
        for key in LENGTH_KEYS:
            p[key] = p[key] / k   # los presets se guardan en cm
        p["_units"] = "cm"
        with open(path, "w") as f:
            json.dump(p, f, indent=2, sort_keys=True)
        self.status.setText("Preset saved.")

    @_guarded
    def on_load_preset(self):
        path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Load preset", "", "Tablado preset (*.json)")
        if not path:
            return
        try:
            with open(path) as f:
                p = json.load(f)
        except (IOError, ValueError) as e:
            QtWidgets.QMessageBox.warning(self, "Tablado", "Could not read the preset: %s" % e)
            return
        k = _units_per_cm()
        for key in LENGTH_KEYS:
            if key in p:
                p[key] = float(p[key]) * k
        self.set_params(p)
        self.status.setText("Preset loaded.")

    def closeEvent(self, event):
        try:
            self._sel_timer.stop()
            self._live_timer.stop()
            self._preview_timer.stop()
        except (RuntimeError, AttributeError):
            pass
        super(TabladoDialog, self).closeEvent(event)


PANEL_FILE = None   # lo fija tablado_panel.py al abrirse


def _reopen(current=None):
    """Vuelve a ejecutar tablado_panel.py: carga el codigo nuevo y reemplaza la ventana."""
    import runpy
    try:
        runpy.run_path(PANEL_FILE, run_name="__main__")
    except Exception as exc:
        traceback.print_exc()
        if current is not None:
            try:
                current.status.setText("Updated, but the window could not reopen by itself (%s). "
                                       "Close it and open it with the Tablado button." % exc)
            except RuntimeError:
                pass


def show():
    # La ventana abierta se guarda en 'builtins' para sobrevivir cuando el
    # codigo se vuelve a cargar.
    import builtins
    old = getattr(builtins, "_tablado_dialog", None)
    if old is not None:
        try:
            old.close()
            old.deleteLater()
        except RuntimeError:
            pass  # ya estaba destruida
    dlg = TabladoDialog(_max_main_window())
    params = getattr(builtins, "_tablado_params", None)
    if params:
        dlg.set_params(params)
        builtins._tablado_params = None
        dlg.status.setText("Updated to version %s." % core.__version__)
    dlg.show()
    builtins._tablado_dialog = dlg
    return dlg
