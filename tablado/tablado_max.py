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

import json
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
               "offset_x", "offset_y", "thickness", "height_var", "uv_size")

# ---------------------------------------------------------------- MAXScript

_MXS = r'''
global tabladoCleanTM
global tabladoGetMesh
global tabladoBuild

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
    #(vs, fs)
)

fn tabladoBuild nm vf ff ev mids mvf mff tm toPoly = (
    local nv = vf.count / 3
    local nf = ff.count / 3
    local verts = for i = 1 to nv collect [vf[3*i-2], vf[3*i-1], vf[3*i]]
    local faces = for i = 1 to nf collect [ff[3*i-2] + 1, ff[3*i-1] + 1, ff[3*i] + 1]
    local m = mesh vertices:verts faces:faces
    for i = 1 to nf do (
        setFaceMatID m i mids[i]
        setEdgeVis m i 1 (ev[3*i-2] == 1)
        setEdgeVis m i 2 (ev[3*i-1] == 1)
        setEdgeVis m i 3 (ev[3*i] == 1)
    )
    local nmv = mvf.count / 3
    meshop.setMapSupport m 1 true
    meshop.setNumMapVerts m 1 nmv
    meshop.setNumMapFaces m 1 nf
    for i = 1 to nmv do meshop.setMapVert m 1 i [mvf[3*i-2], mvf[3*i-1], mvf[3*i]]
    for i = 1 to nf do meshop.setMapFace m 1 i [mff[3*i-2] + 1, mff[3*i-1] + 1, mff[3*i] + 1]
    meshop.autoSmooth m #{1..nf} 30.0
    update m
    m.transform = tm
    m.name = nm
    if toPoly do convertToPoly m
    m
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


def generate(nodes, params, to_poly=True, hide_source=False, copy_material=True, log=None):
    """Genera (o regenera) el piso para cada nodo. Devuelve (creados, errores)."""
    _ensure_mxs()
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
        errors.append("Selecciona una o mas superficies (objetos de geometria).")
        return created, errors

    with pymxs.undo(True, "Tablado"):
        rt.disableSceneRedraw()
        try:
            for i, src in enumerate(sources):
                name = str(src.name)
                if log:
                    log("Procesando %s (%d/%d)..." % (name, i + 1, len(sources)))
                try:
                    node = _generate_one(src, params, to_poly, copy_material)
                    if node is not None:
                        created.append(node)
                        if hide_source:
                            rt.hide(src)
                except core.TabladoError as e:
                    errors.append("%s: %s" % (name, e))
                except Exception as e:
                    traceback.print_exc()
                    errors.append("%s: error inesperado (%s). Detalle en el MAXScript Listener." % (name, e))
        finally:
            rt.enableSceneRedraw()
            rt.redrawViews()
    if created:
        rt.select(created)
    return created, errors


def _generate_one(src, params, to_poly, copy_material):
    tm = rt.tabladoCleanTM(src)
    data = rt.tabladoGetMesh(src, tm)
    vf = list(data[0])
    ff = list(data[1])
    if not ff:
        raise core.TabladoError("la superficie no tiene caras.")
    verts = [(vf[i], vf[i + 1], vf[i + 2]) for i in range(0, len(vf), 3)]
    tris = [(int(ff[i]), int(ff[i + 1]), int(ff[i + 2])) for i in range(0, len(ff), 3)]
    if len(tris) > 60000:
        raise core.TabladoError(
            "la superficie tiene %d triangulos; con mas de 60000 seria muy lento. "
            "Reduce segmentos (ProOptimizer) o divide la superficie." % len(tris))

    res = core.build_floor(verts, tris, params)
    if res.num_faces == 0:
        raise core.TabladoError("no se genero ninguna tabla (revisa tamanos y desplazamientos).")

    old = _results_of(src)
    layer = old[0].layer if old else src.layer
    for n in old:
        rt.delete(n)

    node = rt.tabladoBuild(str(src.name) + "_Tablado", res.verts, res.faces, res.edge_vis,
                           res.mat_ids, res.map_verts, res.map_faces, tm, bool(to_poly))
    try:
        layer.addNode(node)
    except Exception:
        pass
    if copy_material and src.material is not None:
        node.material = src.material
    node.wirecolor = rt.Color(176, 122, 74)
    rt.setAppData(node, APPDATA_SOURCE, str(_handle(src)))
    rt.setAppData(node, APPDATA_PARAMS, json.dumps(params, sort_keys=True))
    print("Tablado: %s -> %d tablas, %d parches, %d caras" % (src.name, res.boards, res.patches, res.num_faces))
    return node


def params_from_node(node):
    txt = rt.getAppData(node, APPDATA_PARAMS)
    if not txt:
        return None
    try:
        return json.loads(txt)
    except ValueError:
        return None


# ---------------------------------------------------------------- interfaz

PATTERN_LABELS = [
    ("standard", "Standard (tablas corridas)"),
    ("herringbone", "Espiga (herringbone)"),
    ("chevron", "Chevron"),
    ("basket", "Cesto (basket weave)"),
    ("hexagon", "Hexagono"),
]

# clave, etiqueta, tipo, minimo, maximo, decimales, patrones donde se muestra (None = todos)
FIELDS = [
    ("Tabla", [
        ("length", "Largo", "len", 0.001, 1e6, 3, None),
        ("length_min", "Largo minimo", "len", 0.0, 1e6, 3, ("standard",)),
        ("width", "Ancho", "len", 0.001, 1e6, 3, ("standard", "herringbone", "chevron")),
        ("basket_boards", "Tablas por bloque", "int", 1, 20, 0, ("basket",)),
        ("hex_radius", "Radio", "len", 0.001, 1e6, 3, ("hexagon",)),
        ("chevron_angle", "Angulo chevron", "float", 5.0, 80.0, 2, ("chevron",)),
        ("gap_length", "Junta en cabezas", "len", 0.0, 1e6, 3, ("standard", "herringbone", "chevron", "basket")),
        ("gap_width", "Junta lateral", "len", 0.0, 1e6, 3, None),
        ("row_offset_min", "Desfase filas min %", "float", 0.0, 100.0, 1, ("standard",)),
        ("row_offset_max", "Desfase filas max %", "float", 0.0, 100.0, 1, ("standard",)),
    ]),
    ("Posicion del patron", [
        ("direction", "Direccion (grados)", "float", -360.0, 360.0, 2, None),
        ("offset_x", "Desplazamiento X", "len", -1e6, 1e6, 3, None),
        ("offset_y", "Desplazamiento Y", "len", -1e6, 1e6, 3, None),
    ]),
    ("Grosor y variacion", [
        ("thickness", "Grosor", "len", 0.0, 1e6, 3, None),
        ("height_var", "Variacion de altura", "len", 0.0, 1e6, 3, None),
        ("rotation_var", "Rotacion aleatoria +/-", "float", 0.0, 45.0, 2, None),
    ]),
    ("Superficie", [
        ("max_angle", "Separar en pliegues de mas de (grados)", "float", 1.0, 179.0, 1, None),
        ("flip", "Invertir lado de la superficie", "bool", 0, 0, 0, None),
    ]),
    ("Mapeo y material", [
        ("uv_size", "Tamano de textura", "len", 0.001, 1e6, 3, None),
        ("uv_random_offset", "Desplazamiento UV aleatorio por tabla", "bool", 0, 0, 0, None),
        ("uv_random_flip", "Volteo UV aleatorio por tabla", "bool", 0, 0, 0, None),
        ("mat_ids", "IDs de material (1..N)", "int", 1, 999, 0, None),
    ]),
    ("General", [
        ("seed", "Semilla", "int", 0, 2147483647, 0, None),
        ("max_boards", "Max. tablas por superficie", "int", 1, 10000000, 0, None),
    ]),
]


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


class TabladoDialog(QtWidgets.QDialog):
    def __init__(self, parent=None):
        super(TabladoDialog, self).__init__(parent)
        self.setWindowTitle("Tablado %s" % core.__version__)
        self.setMinimumWidth(380)
        self.widgets = {}
        self.rows = {}   # clave -> (label, widget, patrones)

        outer = QtWidgets.QVBoxLayout(self)
        scroll = QtWidgets.QScrollArea()
        scroll.setWidgetResizable(True)
        body = QtWidgets.QWidget()
        lay = QtWidgets.QVBoxLayout(body)
        scroll.setWidget(body)
        outer.addWidget(scroll)

        units = _unit_name()
        info = QtWidgets.QLabel("Medidas en unidades de escena%s." % (" (%s)" % units if units else ""))
        info.setWordWrap(True)
        lay.addWidget(info)

        pbox = QtWidgets.QGroupBox("Patron")
        pl = QtWidgets.QVBoxLayout(pbox)
        self.pattern = QtWidgets.QComboBox()
        for key, label in PATTERN_LABELS:
            self.pattern.addItem(label, key)
        self.pattern.currentIndexChanged.connect(self._update_visibility)
        pl.addWidget(self.pattern)
        lay.addWidget(pbox)

        for title, fields in FIELDS:
            box = QtWidgets.QGroupBox(title)
            form = QtWidgets.QFormLayout(box)
            for key, label, kind, lo, hi, dec, pats in fields:
                if kind == "bool":
                    w = QtWidgets.QCheckBox(label)
                    form.addRow(w)
                    lab = None
                else:
                    if kind == "int":
                        w = QtWidgets.QSpinBox()
                        w.setRange(int(lo), int(hi))
                    else:
                        w = QtWidgets.QDoubleSpinBox()
                        w.setDecimals(dec)
                        w.setRange(lo, hi)
                        w.setSingleStep(1.0 if kind != "len" else 0.5)
                    w.setKeyboardTracking(False)
                    lab = QtWidgets.QLabel(label)
                    form.addRow(lab, w)
                self.widgets[key] = (w, kind)
                self.rows[key] = (lab, w, pats)
            lay.addWidget(box)

        obox = QtWidgets.QGroupBox("Resultado")
        ol = QtWidgets.QVBoxLayout(obox)
        self.to_poly = QtWidgets.QCheckBox("Convertir a Editable Poly")
        self.to_poly.setChecked(True)
        self.copy_mat = QtWidgets.QCheckBox("Usar el material de la superficie")
        self.copy_mat.setChecked(True)
        self.hide_src = QtWidgets.QCheckBox("Ocultar la superficie original")
        for w in (self.to_poly, self.copy_mat, self.hide_src):
            ol.addWidget(w)
        lay.addWidget(obox)
        lay.addStretch(1)

        self.status = QtWidgets.QLabel("")
        self.status.setWordWrap(True)
        outer.addWidget(self.status)

        b1 = QtWidgets.QHBoxLayout()
        gen = QtWidgets.QPushButton("Generar / actualizar seleccion")
        gen.setMinimumHeight(32)
        gen.clicked.connect(self.on_generate)
        b1.addWidget(gen)
        outer.addLayout(b1)

        b2 = QtWidgets.QHBoxLayout()
        for text, cb in (("Leer del seleccionado", self.on_load_from_node),
                         ("Guardar preset", self.on_save_preset),
                         ("Cargar preset", self.on_load_preset),
                         ("Valores por defecto", self.on_defaults),
                         ("Recargar", self.on_reload)):
            b = QtWidgets.QPushButton(text)
            b.clicked.connect(cb)
            b2.addWidget(b)
        outer.addLayout(b2)

        self.set_params(default_params())
        self.resize(420, 760)

    # -- valores
    def get_params(self):
        p = {"pattern": self.pattern.currentData()}
        for key, (w, kind) in self.widgets.items():
            if kind == "bool":
                p[key] = bool(w.isChecked())
            elif kind == "int":
                p[key] = int(w.value())
            else:
                p[key] = float(w.value())
        return p

    def set_params(self, p):
        full = default_params()
        full.update(p or {})
        idx = self.pattern.findData(full.get("pattern", "standard"))
        self.pattern.setCurrentIndex(max(0, idx))
        for key, (w, kind) in self.widgets.items():
            v = full.get(key)
            if v is None:
                continue
            if kind == "bool":
                w.setChecked(bool(v))
            elif kind == "int":
                w.setValue(int(v))
            else:
                w.setValue(float(v))
        self._update_visibility()

    def _update_visibility(self, *args):
        pat = self.pattern.currentData()
        for key, (lab, w, pats) in self.rows.items():
            vis = pats is None or pat in pats
            w.setVisible(vis)
            if lab is not None:
                lab.setVisible(vis)
        lab = self.rows["length"][0]
        if lab is not None:
            lab.setText({"standard": "Largo maximo", "basket": "Tamano de bloque"}.get(pat, "Largo"))

    # -- acciones
    def _log(self, text):
        self.status.setText(text)
        QtWidgets.QApplication.processEvents()

    def on_generate(self):
        nodes = list(rt.selection)
        if not nodes:
            self.status.setText("Selecciona una o mas superficies.")
            return
        QtWidgets.QApplication.setOverrideCursor(QtCore.Qt.WaitCursor)
        try:
            created, errors = generate(nodes, self.get_params(),
                                       to_poly=self.to_poly.isChecked(),
                                       hide_source=self.hide_src.isChecked(),
                                       copy_material=self.copy_mat.isChecked(),
                                       log=self._log)
        finally:
            QtWidgets.QApplication.restoreOverrideCursor()
        msg = "%d objeto(s) generado(s)." % len(created)
        if errors:
            msg += "\n" + "\n".join(errors)
            QtWidgets.QMessageBox.warning(self, "Tablado", "\n".join(errors))
        self.status.setText(msg)

    def on_load_from_node(self):
        for n in rt.selection:
            p = params_from_node(n)
            if p:
                self.set_params(p)
                self.status.setText("Valores leidos de %s." % n.name)
                return
        self.status.setText("El objeto seleccionado no es un resultado de Tablado.")

    def on_reload(self):
        """Vuelve a cargar el codigo desde disco (tras actualizar los archivos)
        conservando los valores actuales."""
        import os
        params = self.get_params()
        run = os.path.join(rt.getDir(rt.Name("userScripts")), "Tablado", "tablado_run.py")
        if not os.path.isfile(run):
            self.status.setText("No encuentro %s. Corre el instalador." % run)
            return
        self.close()
        self.deleteLater()
        rt.python.ExecuteFile(run)
        import tablado_max as fresh   # el modulo recien cargado
        if fresh._dialog is not None:
            fresh._dialog.set_params(params)
            fresh._dialog.status.setText("Codigo recargado (version %s)." % fresh.core.__version__)

    def on_defaults(self):
        self.set_params(default_params())

    def on_save_preset(self):
        path, _ = QtWidgets.QFileDialog.getSaveFileName(self, "Guardar preset", "", "Preset Tablado (*.json)")
        if not path:
            return
        p = self.get_params()
        k = _units_per_cm()
        for key in LENGTH_KEYS:
            p[key] = p[key] / k   # los presets se guardan en cm
        p["_units"] = "cm"
        with open(path, "w") as f:
            json.dump(p, f, indent=2, sort_keys=True)
        self.status.setText("Preset guardado.")

    def on_load_preset(self):
        path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Cargar preset", "", "Preset Tablado (*.json)")
        if not path:
            return
        try:
            with open(path) as f:
                p = json.load(f)
        except (IOError, ValueError) as e:
            QtWidgets.QMessageBox.warning(self, "Tablado", "No se pudo leer el preset: %s" % e)
            return
        k = _units_per_cm()
        for key in LENGTH_KEYS:
            if key in p:
                p[key] = float(p[key]) * k
        self.set_params(p)
        self.status.setText("Preset cargado.")


_dialog = None


def show():
    global _dialog
    try:
        if _dialog is not None:
            _dialog.close()
            _dialog.deleteLater()
    except Exception:
        pass
    _dialog = TabladoDialog(_max_main_window())
    _dialog.show()
    return _dialog
