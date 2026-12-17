# -*- coding: utf-8 -*-
"""
Tablado - puente entre el modificador (tablado_modifier.ms) y el nucleo.

El modificador llama a modify() desde su handler `on modifyMesh`: aqui se
leen sus parametros y la malla que le llega, se calcula el piso con
tablado_core y se devuelve una TriMesh nueva.

Mientras se arrastra un spinner (fast=True) se construye una version rapida
(sin bisel, UVs ni aristas ocultas). Al soltar, el modificador pide la
version completa. La superficie desdoblada se guarda en cache mientras la
malla de entrada no cambie.
"""
from __future__ import division

import os
import subprocess
import sys
import traceback

from pymxs import runtime as rt

import tablado_core as core

PATTERNS = ("standard", "herringbone", "chevron", "basket", "hexagon")
HERE = os.path.dirname(os.path.abspath(__file__))

_cache = {}   # handle del modificador -> datos


def _status(msg):
    try:
        rt.tabladoStatus = msg
    except Exception:
        pass


def params_of(mod):
    """Parametros del modificador -> parametros del nucleo."""
    g = lambda name: getattr(mod, name)
    exact = bool(g("exactSize"))
    p = {
        "pattern": PATTERNS[max(0, min(len(PATTERNS) - 1, int(g("pattern")) - 1))],
        "length": float(g("boardLength")),
        "width": float(g("boardWidth")),
        "length_min": float(g("boardLength")) if exact else float(g("lengthMin")),
        "width_min": 0.0 if exact else float(g("widthMin")),
        "length_spread": float(g("lengthSpread")),
        "width_spread": float(g("widthSpread")),
        "gap_length": float(g("gapLength")),
        "gap_width": float(g("gapWidth")),
        "row_offset_min": float(g("rowOffMin")),
        "row_offset_max": float(g("rowOffMax")),
        "herringbone_boards": int(g("herringBoards")),
        "chevron_angle": float(g("chevronAngle")),
        "basket_boards": int(g("basketBoards")),
        "hex_radius": float(g("hexRadius")),
        "thickness": float(g("thickness")) if bool(g("doExtrude")) else 0.0,
        "bevel": bool(g("doBevel")),
        "bevel_size": float(g("bevelH")),
        "bevel_outline": float(g("bevelOutline")),
        "bevel_segments": int(g("bevelSegs")),
        "bevel_ends": int(g("bevelEdges")) == 1,
        "rot_min": float(g("rotMin")), "rot_max": float(g("rotMax")), "rot_spread": float(g("rotSpread")),
        "shift_x_min": float(g("shiftXMin")), "shift_x_max": float(g("shiftXMax")),
        "shift_x_spread": float(g("shiftXSpread")),
        "shift_y_min": float(g("shiftYMin")), "shift_y_max": float(g("shiftYMax")),
        "shift_y_spread": float(g("shiftYSpread")),
        "tilt_min": float(g("tiltMin")), "tilt_max": float(g("tiltMax")), "tilt_spread": float(g("tiltSpread")),
        "height_var": float(g("heightVar")),
        "mat_ids": int(g("matIds")),
        "scale": float(g("patternScale")),
        "direction": float(g("direction")),
        "seed": int(g("boardSeed")),
        "offset_x": float(g("offsetX")),
        "offset_y": float(g("offsetY")),
        "max_angle": float(g("splitAngle")),
        "flip": bool(g("flipSide")),
        "uv_size": float(g("uvSize")),
        "uv_flip_u": bool(g("flipU")), "uv_flip_v": bool(g("flipV")),
        "uv_offset_u": bool(g("offU")), "uv_offset_v": bool(g("offV")),
        "max_boards": int(g("maxBoards")),
    }
    return p


def modify(mesh, mod, node, fast=False):
    """Escribe el piso dentro de `mesh` (la TriMesh del modificador).
    Devuelve True si lo hizo; con False la malla queda como llego."""
    try:
        return _modify(mesh, mod, node, bool(fast))
    except core.TabladoError as e:
        _status(str(e))
        print("Tablado: %s" % e)
        return False
    except Exception as e:
        traceback.print_exc()
        _status("Error: %s (details in the MAXScript Listener)" % e)
        print("Tablado: error %s" % e)
        return False


def _modify(mesh, mod, node, fast):
    key = int(rt.getHandleByAnim(mod))
    entry = _cache.setdefault(key, {})

    manual = int(getattr(mod, "updateMode")) == 2
    manual_rev = int(getattr(mod, "manualRev"))
    if manual and entry.get("result") is not None and entry.get("manual_rev") == manual_rev:
        rt.tabladoMakeMesh(mesh, *entry["result"])
        return True

    data = rt.tabladoMeshArrays(mesh)
    vf = list(data[0])
    ff = list(data[1])
    if not ff:
        _status("The surface has no faces.")
        print("Tablado: the surface has no faces.")
        return False
    fr = list(rt.tabladoFrame(node))
    sx, sy, sz = (fr[0] or 1.0), (fr[1] or 1.0), (fr[2] or 1.0)
    up = (fr[3], fr[4], fr[5])

    mkey = (len(vf), len(ff), hash(tuple(vf)), hash(tuple(ff)), sx, sy, sz)
    if entry.get("mesh_key") != mkey:
        verts = [(vf[i] * sx, vf[i + 1] * sy, vf[i + 2] * sz) for i in range(0, len(vf), 3)]
        tris = [(int(ff[i]), int(ff[i + 1]), int(ff[i + 2])) for i in range(0, len(ff), 3)]
        if len(tris) > 60000:
            raise core.TabladoError("The surface has %d triangles; above 60000 it would be very slow. "
                                    "Reduce segments or split the surface." % len(tris))
        entry.update(mesh_key=mkey, verts=verts, tris=tris, patches={})

    p = params_of(mod)
    if fast:
        p["bevel"] = False
    pkey = (round(p["max_angle"], 6), p["flip"], tuple(round(c, 6) for c in up))
    patches = entry["patches"].get(pkey)
    if patches is None:
        patches = core.unfold(entry["verts"], entry["tris"], p["max_angle"], p["flip"], up)
        entry["patches"][pkey] = patches

    res = core.build_floor(entry["verts"], entry["tris"], p, up=up, patches=patches)
    if res.num_faces == 0:
        _status("No boards were created (check sizes and offsets).")
        print("Tablado: no boards were created (check sizes and offsets).")
        return False

    # de vuelta a las coordenadas del objeto (se quita la escala del nodo)
    v = res.verts
    if (sx, sy, sz) != (1.0, 1.0, 1.0):
        v = list(v)
        v[0::3] = [x / sx for x in v[0::3]]
        v[1::3] = [y / sy for y in v[1::3]]
        v[2::3] = [z / sz for z in v[2::3]]

    if fast:
        rt.tabladoMakeMesh(mesh, v, res.faces, [], res.mat_ids, [], [], 1)
        _status("Preview \u00b7 %d boards. Release to finish." % res.boards)
        return True
    hidden = [i for i, vis in enumerate(res.edge_vis) if not vis]
    args = (v, res.faces, hidden, res.mat_ids, res.map_verts, res.map_faces, int(getattr(mod, "uvChannel")))
    rt.tabladoMakeMesh(mesh, *args)
    msg = "%d boards \u00b7 %d patches \u00b7 %d faces" % (res.boards, res.patches, res.num_faces)
    _status(msg)
    print("Tablado: " + msg)
    entry["result"] = args if manual else None
    entry["manual_rev"] = manual_rev
    return True


def forget(mod):
    """Vacia la cache de un modificador (boton Update)."""
    try:
        _cache.pop(int(rt.getHandleByAnim(mod)), None)
    except Exception:
        pass


# ---------------------------------------------------------------- actualizar

def update_plugin():
    """git pull en la carpeta clonada y recarga el modificador sin reiniciar Max.
    Devuelve el mensaje para el usuario."""
    kwargs = {"creationflags": 0x08000000} if os.name == "nt" else {}   # sin ventana de consola
    try:
        res = subprocess.run(["git", "pull", "--ff-only"], cwd=HERE, stdout=subprocess.PIPE,
                             stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, timeout=90, **kwargs)
    except (IOError, OSError):
        return "Git was not found. Install Git for Windows (git-scm.com) and try again."
    except subprocess.TimeoutExpired:
        return "GitHub did not respond. Try again, or run 'git pull' in a console."
    out = res.stdout.decode("utf-8", "replace").strip()
    if res.returncode != 0:
        if "not a git repository" in out:
            return "This folder is not linked to GitHub. Install Tablado with 'git clone' to update from here."
        return "Could not update: %s" % (out.splitlines()[-1] if out else res.returncode)
    if "Already up to date" in out or "Ya est" in out:
        return "You already have the latest version (v%s)." % core.__version__
    _reload_later()
    return "Updated. The modifier reloads in a moment; reselect the object to refresh the panel."


def _reload_later():
    """Recarga despues de que termine el clic del boton (redefinir el
    modificador desde su propio rollout no es seguro)."""
    def go():
        for name in ("tablado_bridge", "tablado_core"):
            sys.modules.pop(name, None)
        _cache.clear()
        rt.fileIn(os.path.join(HERE, "tablado_modifier.ms"))
    try:
        try:
            from PySide6 import QtCore
        except ImportError:
            from PySide2 import QtCore
        QtCore.QTimer.singleShot(300, go)
    except Exception:
        go()
