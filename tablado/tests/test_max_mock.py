# -*- coding: utf-8 -*-
"""Prueba la capa tablado_max.py con un pymxs simulado (fuera de 3ds Max)."""
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import test_core as T  # noqa: E402


class Node(object):
    def __init__(self, name, verts=None, tris=None):
        self.name = name
        self.verts, self.tris = verts, tris
        self.material = None
        self.layer = types.SimpleNamespace(addNode=lambda n: None)
        self.appdata = {}
        self.wirecolor = None


class RT(object):
    GeometryClass = "geo"
    TriMeshGeometry = "tri"

    def __init__(self):
        self.objects = []
        self.built = []
        self.units = types.SimpleNamespace(decodeValue=lambda s: 1.0, SystemType="centimeters")

    def execute(self, s):
        assert "tabladoBuild" in s

    def superClassOf(self, n):
        return "geo"

    def canConvertTo(self, n, c):
        return n.verts is not None

    def getHandleByAnim(self, n):
        return id(n) % 100000

    def getAnimByHandle(self, h):
        for n in self.objects:
            if id(n) % 100000 == h:
                return n

    def isValidNode(self, n):
        return n in self.objects

    def getAppData(self, n, k):
        return n.appdata.get(k)

    def setAppData(self, n, k, v):
        n.appdata[k] = v

    def tabladoCleanTM(self, n):
        return "tm"

    def tabladoGetMesh(self, n, tm):
        return [[c for v in n.verts for c in v], [i for t in n.tris for i in t]]

    def tabladoBuild(self, nm, vf, ff, ev, mids, mvf, mff, tm, toPoly):
        assert len(ff) == 3 * len(mids)
        assert all(0 <= k < len(ff) for k in ev)   # aristas a ocultar, cara*3+arista
        assert len(mff) in (0, len(ff))   # sin UVs en la vista previa
        assert max(ff) < len(vf) // 3 and (not mff or max(mff) < len(mvf) // 3)
        n = Node(nm)
        self.objects.append(n)
        self.built.append(n)
        return n

    def tabladoUpdate(self, n, vf, ff, mids):
        assert len(ff) == 3 * len(mids)
        self.updates = getattr(self, "updates", 0) + 1
        return True

    @property
    def selection(self):
        return getattr(self, "_sel", [])

    def delete(self, n):
        self.objects.remove(n)

    def hide(self, n):
        pass

    def select(self, l):
        self._sel = list(l)
        self.selects = getattr(self, "selects", 0) + 1

    def disableSceneRedraw(self):
        pass

    def enableSceneRedraw(self):
        pass

    def redrawViews(self):
        pass

    def Color(self, r, g, b):
        return (r, g, b)


rt = RT()
pymxs = types.ModuleType("pymxs")
pymxs.runtime = rt


class _Undo(object):
    def __init__(self, *a):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


pymxs.undo = _Undo
sys.modules["pymxs"] = pymxs
from unittest import mock  # noqa: E402
qt = types.ModuleType("PySide2")
for _sub in ("QtCore", "QtWidgets", "QtGui"):
    setattr(qt, _sub, mock.MagicMock())
    sys.modules["PySide2." + _sub] = getattr(qt, _sub)
sys.modules["PySide2"] = qt
sys.modules.setdefault("PySide6", None)   # fuerza el camino PySide2 simulado

import tablado_max as tm  # noqa: E402

v, t, _ = T.cove()
a = Node("Piso", v, t)
v2, t2 = T.two_loose_planes()
b = Node("Planos", v2, t2)
rt.objects += [a, b]
p = tm.default_params()

created, errors = tm.generate([a, b], p)
assert not errors, errors
assert len(created) == 2 and [n.name for n in created] == ["Piso_Tablado", "Planos_Tablado"]
# regenerar desde el resultado reemplaza el anterior
r = created[0]
created2, errors = tm.generate([r], dict(p, pattern="herringbone", direction=45.0))
assert not errors, errors
assert r not in rt.objects and created2[0] in rt.objects
assert tm.params_from_node(created2[0])["pattern"] == "herringbone"
assert len([n for n in rt.objects if n.name == "Piso_Tablado"]) == 1
# error claro con valores invalidos
_, errors = tm.generate([a], dict(p, width=0.0))
assert errors and "width" in errors[0], errors
# Live: la primera vista previa crea el objeto, las siguientes solo cambian su malla
before = len(rt.built)
sel0 = getattr(rt, "selects", 0)
c1, e1 = tm.generate([a], dict(p, offset_x=5.0), preview=True)
c2, e2 = tm.generate(c1, dict(p, offset_x=10.0), preview=True)
c3, e3 = tm.generate(c2, dict(p, offset_x=15.0), preview=True)
assert not (e1 or e2 or e3), (e1, e2, e3)
assert len(rt.built) == before + 1 and rt.updates == 2, (len(rt.built) - before, rt.updates)
assert c1[0] is c2[0] is c3[0]
assert rt.selects == sel0 + 1, "no debe reseleccionar en cada cuadro"
# al soltar: version completa que reemplaza la vista previa
c4, e4 = tm.generate(c3, dict(p, offset_x=15.0))
assert not e4 and c4[0] is not c3[0] and c3[0] not in rt.objects
assert len([n for n in rt.objects if n.name == "Piso_Tablado"]) == 1
print("ok: capa de 3ds Max (simulada)")
