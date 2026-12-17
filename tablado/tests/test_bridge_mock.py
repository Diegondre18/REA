# -*- coding: utf-8 -*-
"""Prueba tablado_bridge.py (el puente del modificador) con un pymxs simulado.

    python3 tests/test_bridge_mock.py
"""
import os
import sys
import types

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path[:0] = [ROOT, HERE, os.path.join(ROOT, "tools")]

import test_core as T  # noqa: E402
import build_modifier as B  # noqa: E402


class Mesh(object):
    def __init__(self, verts, tris):
        self.verts, self.tris = verts, tris
        self.out = None


def run(mesh, mod, node, fast):
    """Como el modificador: llama al puente y lee la malla ya modificada."""
    m = Mesh(mesh.verts, mesh.tris)
    done = br.modify(m, mod, node, fast)
    return m.out if done else None


class RT(object):
    def __init__(self):
        self.made = []
        self.frame = [1.0, 1.0, 1.0, 0.0, 0.0, 1.0]

    def getHandleByAnim(self, x):
        return id(x) % 100000

    def tabladoMeshArrays(self, m):
        return [[c for v in m.verts for c in v], [i for t in m.tris for i in t]]

    def tabladoFrame(self, nd):
        return list(self.frame)

    def tabladoMakeMesh(self, m, vf, ff, hid, mids, mvf, mff, chan):
        assert len(ff) == 3 * len(mids) and all(0 <= k < len(ff) for k in hid)
        out = {"verts": list(vf), "faces": list(ff), "hidden": list(hid), "uv": len(mvf), "chan": chan}
        m.out = out          # se escribe dentro de la malla del modificador
        self.made.append(out)
        return True

    def copy(self, x):
        return dict(x)


rt = RT()
pm = types.ModuleType("pymxs")
pm.runtime = rt
sys.modules["pymxs"] = pm

import tablado_bridge as br  # noqa: E402


def make_mod(**over):
    """Modificador simulado con los valores por defecto del .ms generado."""
    m = types.SimpleNamespace()
    for rid, title, pid, rows in B.ROLLOUTS:
        for row in rows:
            if row[0] == "spin":
                setattr(m, row[1], row[4])
            elif row[0] == "check":
                setattr(m, row[1], row[3])
            elif row[0] == "ddl":
                setattr(m, row[1], row[4])
    m.updateMode, m.rev, m.manualRev = 1, 0, 0
    for k, v in over.items():
        setattr(m, k, v)
    return m


fails = []


def ok(c, msg):
    print(("  ok    " if c else "  FALLA ") + msg)
    if not c:
        fails.append(msg)


v, t = T.plane(400, 300, 4, 3)
mesh = Mesh(v, t)

mod = make_mod(doBevel=True)
full = run(mesh, mod, None, False)
ok(full is not None and full["uv"] > 0 and full["hidden"], "version completa: UVs y aristas ocultas")
fast = run(mesh, mod, None, True)
ok(fast is not None and fast["uv"] == 0 and not fast["hidden"] and len(fast["faces"]) < len(full["faces"]),
   "vista previa al arrastrar: sin UVs ni bisel (%d vs %d caras)" % (len(fast["faces"]), len(full["faces"])))

# medida exacta vs rango
ex = br.params_of(make_mod())
ok(ex["length_min"] == ex["length"] and ex["width_min"] == 0.0, "exact size: largo y ancho fijos")
rg = br.params_of(make_mod(exactSize=False))
ok(rg["length_min"] == 120.0 and rg["width_min"] == 10.0, "random range: usa Min Length / Min Width")

# escala del nodo: las tablas deben medir lo mismo aunque el objeto este escalado x2 en X
rt.frame = [2.0, 1.0, 1.0, 0.0, 0.0, 1.0]
mod2 = make_mod(gapLength=0.0, gapWidth=0.0, doExtrude=False)
v2 = [(x / 2.0, y, z) for x, y, z in v]   # el objeto tiene la mitad de ancho y escala 2
r2 = run(Mesh(v2, t), mod2, None, False)
rt.frame = [1.0, 1.0, 1.0, 0.0, 0.0, 1.0]
r1 = run(mesh, make_mod(gapLength=0.0, gapWidth=0.0, doExtrude=False), None, False)
xs2 = sorted(set(round(x * 2.0, 4) for x in r2["verts"][0::3]))
xs1 = sorted(set(round(x, 4) for x in r1["verts"][0::3]))
ok(xs1 == xs2, "objeto escalado: mismas juntas que sin escala")

# modo manual: no recalcula hasta pulsar Update
man = make_mod(updateMode=2)
a = run(mesh, man, None, False)
man.offsetX = 37.0
b = run(mesh, man, None, False)
ok(a["verts"] == b["verts"], "Manually: el cambio no se aplica solo")
man.manualRev += 1
c = run(mesh, man, None, False)
ok(c["verts"] != a["verts"], "Manually: Update aplica el cambio")

# errores: devuelve None (se ve la superficie) y deja un mensaje
bad = run(mesh, make_mod(boardWidth=0.0), None, False)
ok(bad is None and "width" in rt.tabladoStatus, "error claro: %s" % rt.tabladoStatus)

# el .ms generado nombra exactamente los parametros que lee el puente
import re  # noqa: E402
ms = open(os.path.join(ROOT, "tablado_modifier.ms")).read()
names = set(re.findall(r'getattr\(mod, "(\w+)"\)|g\("(\w+)"\)', open(os.path.join(ROOT, "tablado_bridge.py")).read()))
names = set(x or y for x, y in names)
declared = set(re.findall(r"^\s+(\w+) type:#", ms, re.M))
ok(names <= declared, "parametros leidos por el puente existen en el modificador (%s)" % sorted(names - declared))

print("\n%d fallas" % len(fails))
sys.exit(1 if fails else 0)
