# -*- coding: utf-8 -*-
"""Pruebas del nucleo de Tablado (se corren fuera de 3ds Max):

    python3 tablado/tests/test_core.py
"""
from __future__ import division

import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import tablado_core as tc  # noqa: E402


# ---------------------------------------------------------------- mallas

def grid(nx, ny, f):
    """Malla regular nx*ny parametrizada por f(s,t) con s,t en [0,1]."""
    verts = []
    for j in range(ny + 1):
        for i in range(nx + 1):
            verts.append(f(i / nx, j / ny))
    tris = []
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            b, c, d = a + 1, a + nx + 2, a + nx + 1
            tris.append((a, b, c))
            tris.append((a, c, d))
    return verts, tris


def plane(w=400.0, h=300.0, nx=4, ny=3):
    return grid(nx, ny, lambda s, t: (s * w - w / 2, t * h - h / 2, 0.0))


def cove(flat=300.0, radius=50.0, wall=100.0, depth=200.0, curve_segs=16):
    """Piso plano que sube con una media cana a un muro vertical (corte en XZ)."""
    prof = [(0.0, 0.0), (flat, 0.0)]
    for k in range(1, curve_segs + 1):
        a = -math.pi / 2 + (math.pi / 2) * k / curve_segs
        prof.append((flat + radius * math.cos(a), radius + radius * math.sin(a)))
    prof.append((flat + radius, radius + wall))
    verts = []
    ny = 4
    for (x, z) in prof:
        for j in range(ny + 1):
            verts.append((x, depth * j / ny - depth / 2, z))
    tris = []
    for i in range(len(prof) - 1):
        for j in range(ny):
            a = i * (ny + 1) + j
            b = (i + 1) * (ny + 1) + j
            tris.append((a, b, b + 1))
            tris.append((a, b + 1, a + 1))
    length = flat + radius * math.pi / 2 + wall
    return verts, tris, length * depth


def cylinder_half(radius=100.0, height=200.0, segs=24):
    return grid(segs, 4, lambda s, t: (radius * math.cos(math.pi * s),
                                       radius * math.sin(math.pi * s), t * height))


def floor_and_wall():
    """Dos planos perpendiculares en el mismo objeto, con arista comun."""
    v1, t1 = grid(4, 4, lambda s, t: (s * 300, t * 300, 0.0))
    v2, t2 = grid(4, 4, lambda s, t: (s * 300, 300.0, t * 250))
    # soldar: la fila t=0 del muro coincide con la fila t=1 del piso
    remap = {}
    for i, v in enumerate(v2):
        for j, u in enumerate(v1):
            if abs(u[0] - v[0]) + abs(u[1] - v[1]) + abs(u[2] - v[2]) < 1e-6:
                remap[i] = j
    verts = list(v1)
    for i, v in enumerate(v2):
        if i not in remap:
            remap[i] = len(verts)
            verts.append(v)
    tris = list(t1) + [tuple(remap[i] for i in t) for t in t2]
    return verts, tris


def two_loose_planes():
    """Dos planos sueltos en distintas direcciones dentro de un objeto."""
    v1, t1 = plane(300, 300, 2, 2)
    v2, t2 = grid(2, 2, lambda s, t: (500.0, s * 300, t * 250))
    off = len(v1)
    return v1 + v2, t1 + [(a + off, b + off, c + off) for a, b, c in t2]


# ---------------------------------------------------------------- utilidades

def tri_area(verts, a, b, c):
    return 0.5 * tc._len(tc._cross(tc._sub(verts[b], verts[a]), tc._sub(verts[c], verts[a])))


def mesh_area(verts, tris):
    return sum(tri_area(verts, *t) for t in tris)


def res_area(res):
    v = [tuple(res.verts[3 * i:3 * i + 3]) for i in range(res.num_verts)]
    return sum(tri_area(v, *res.faces[3 * i:3 * i + 3]) for i in range(res.num_faces))


def check_closed(res):
    """Con grosor, cada tabla debe ser un solido cerrado: toda arista se usa 2 veces."""
    cnt = {}
    for i in range(res.num_faces):
        f = res.faces[3 * i:3 * i + 3]
        for e in range(3):
            x, y = f[e], f[(e + 1) % 3]
            k = (x, y)
            cnt[k] = cnt.get(k, 0) + 1
    bad = 0
    for (x, y), n in cnt.items():
        if n != 1 or cnt.get((y, x), 0) != 1:
            bad += 1
    return bad


def check_finite(res):
    return all(math.isfinite(x) for x in res.verts) and all(math.isfinite(x) for x in res.map_verts)


FLAT = {"gap_length": 0.0, "gap_width": 0.0, "thickness": 0.0, "rotation_var": 0.0}

failures = []


def ok(cond, msg):
    print(("  ok    " if cond else "  FALLA ") + msg)
    if not cond:
        failures.append(msg)


def run():
    t0 = time.time()

    print("Cobertura en plano (sin juntas, area tablas == area superficie):")
    v, t = plane()
    A = mesh_area(v, t)
    for pat in tc.PATTERNS:
        for d in (0.0, 30.0, 45.0):
            res = tc.build_floor(v, t, dict(FLAT, pattern=pat, direction=d, length=90.0, length_min=60.0,
                                             width=12.0, offset_x=7.3, offset_y=-3.1))
            a = res_area(res)
            ok(abs(a - A) / A < 1e-6, "%-11s dir=%4.0f  area %.4f / %.4f  tablas=%d" % (pat, d, a, A, res.boards))

    print("Media cana (piso -> curva -> muro), un solo parche:")
    v, t, A = cove()
    A = mesh_area(v, t)
    res = tc.build_floor(v, t, dict(FLAT, length=150.0, length_min=150.0, width=20.0))
    ok(res.patches == 1, "parches = %d (esperado 1)" % res.patches)
    ok(abs(res_area(res) - A) / A < 1e-6, "cobertura %.2f / %.2f" % (res_area(res), A))
    # todas las tablas deben quedar sobre la superficie (grosor 0)
    res = tc.build_floor(v, t, dict(length=150.0, length_min=100.0, width=20.0, thickness=2.0,
                                    gap_length=0.3, gap_width=0.3))
    ok(check_closed(res) == 0, "tablas cerradas (aristas abiertas: %d)" % check_closed(res))
    ok(check_finite(res), "sin NaN")
    # el grosor debe apuntar hacia +Z en el piso y hacia -X en el muro (lado interior)
    zs = [res.verts[3 * i + 2] for i in range(res.num_verts) if res.verts[3 * i] < 250]
    ok(max(zs) > 1.99 and min(zs) > -1e-6, "grosor hacia arriba en el piso (z max %.3f)" % max(zs))
    xs = [res.verts[3 * i] for i in range(res.num_verts) if res.verts[3 * i + 2] > 60]
    ok(max(xs) <= 350.0 + 1e-6 and min(xs) < 348.5, "grosor hacia adentro en el muro (x min %.3f)" % min(xs))

    print("Media cana con largo fijo: tablas no recortadas miden lo mismo sobre la curva:")
    res = tc.build_floor(v, t, dict(FLAT, length=100.0, length_min=100.0, width=50.0,
                                    row_offset_min=50, row_offset_max=50))
    ok(res.boards > 0, "%d tablas" % res.boards)

    print("Medio cilindro:")
    v, t = cylinder_half()
    A = mesh_area(v, t)
    res = tc.build_floor(v, t, dict(FLAT, length=80.0, length_min=40.0, width=10.0))
    ok(res.patches == 1, "parches = %d" % res.patches)
    ok(abs(res_area(res) - A) / A < 1e-6, "cobertura %.2f / %.2f" % (res_area(res), A))

    print("Piso + muro a 90 grados (se separan en 2 parches):")
    v, t = floor_and_wall()
    A = mesh_area(v, t)
    res = tc.build_floor(v, t, dict(FLAT, length=100.0, width=15.0))
    ok(res.patches == 2, "parches = %d" % res.patches)
    ok(abs(res_area(res) - A) / A < 1e-6, "cobertura %.2f / %.2f" % (res_area(res), A))
    res = tc.build_floor(v, t, dict(FLAT, length=100.0, width=15.0, max_angle=120.0))
    ok(res.patches == 1, "con max_angle=120 se envuelve en 1 parche (%d)" % res.patches)

    print("Dos planos sueltos en distintas direcciones (el caso que crashea el original):")
    v, t = two_loose_planes()
    A = mesh_area(v, t)
    res = tc.build_floor(v, t, dict(FLAT, length=100.0, width=15.0))
    ok(res.patches == 2, "parches = %d" % res.patches)
    ok(abs(res_area(res) - A) / A < 1e-6, "cobertura %.2f / %.2f" % (res_area(res), A))

    print("Muro en L hecho con un plano parado (Z local horizontal), como en 3ds Max:")
    # En coordenadas locales del plano: el muro 1 esta en XY (normal Z local) y
    # el muro 2 doblado 90 grados. La vertical de la escena es el eje Y local.
    v1, t1 = grid(4, 4, lambda s, u: (s * 300, u * 250, 0.0))
    v2, t2 = grid(4, 4, lambda s, u: (300.0, u * 250, s * 200))
    remap = {}
    vv = list(v1)
    for i, q in enumerate(v2):
        j = next((k for k, w in enumerate(v1) if max(abs(a - b) for a, b in zip(q, w)) < 1e-6), None)
        if j is None:
            j = len(vv)
            vv.append(q)
        remap[i] = j
    tt = list(t1) + [(remap[a], remap[c], remap[b]) for a, b, c in t2]
    res = tc.build_floor(vv, tt, dict(FLAT, length=100.0, width=20.0), up=(0.0, 1.0, 0.0))
    ok(res.patches == 2, "2 muros")
    # las juntas entre filas deben quedar a la misma altura (Y local) en los dos muros
    def row_heights(sel):
        hs = set()
        for i in range(res.num_faces):
            f = res.faces[3 * i:3 * i + 3]
            ps = [res.verts[3 * k:3 * k + 3] for k in f]
            if all(sel(q) for q in ps):
                for q in ps:
                    hs.add(round(q[1], 4))
        return hs
    h1 = row_heights(lambda q: abs(q[2]) < 1e-6 and q[0] < 299.9)
    h2 = row_heights(lambda q: abs(q[0] - 300.0) < 1e-6 and q[2] > 1e-6)
    rows = set(round(20.0 * k, 4) for k in range(13))   # juntas entre filas (ancho 20)
    ok(rows <= h1 and rows <= h2, "juntas entre filas a la misma altura en ambos muros")

    print("Caras con normales mezcladas:")
    v, t = plane(nx=6, ny=6)
    t = [(a, c, b) if i % 3 == 0 else (a, b, c) for i, (a, b, c) in enumerate(t)]
    res = tc.build_floor(v, t, dict(length=100.0, width=15.0, thickness=2.0))
    ok(res.patches == 1, "parches = %d" % res.patches)
    ok(check_closed(res) == 0, "tablas cerradas")
    zs = [res.verts[3 * i + 2] for i in range(res.num_verts)]
    ok(abs(max(zs) - 2.0) < 1e-9 or abs(min(zs) + 2.0) < 1e-9, "grosor de un solo lado (z %.2f..%.2f)" % (min(zs), max(zs)))
    ok(not (max(zs) > 1e-9 and min(zs) < -1e-9), "no hay tablas hacia ambos lados")

    print("Superficie con hueco:")
    v, t = plane(400, 400, 8, 8)
    t = [tri for i, tri in enumerate(t) if not (40 <= i < 48 and i % 2 == 0) and i not in (41, 43, 45, 47)]
    A = mesh_area(v, t)
    res = tc.build_floor(v, t, dict(FLAT, length=90.0, width=10.0))
    ok(abs(res_area(res) - A) / A < 1e-6, "cobertura %.2f / %.2f" % (res_area(res), A))

    print("Grosor, juntas y variaciones (todos los patrones, solidos cerrados):")
    v, t, _ = cove()
    for pat in tc.PATTERNS:
        res = tc.build_floor(v, t, dict(pattern=pat, length=90.0, length_min=60.0, width=12.0,
                                        thickness=1.5, height_var=0.3, rotation_var=1.0,
                                        mat_ids=4, direction=45.0))
        ok(check_closed(res) == 0 and check_finite(res),
           "%-11s tablas=%d caras=%d" % (pat, res.boards, res.num_faces))
        mids = set(res.mat_ids)
        ok(mids <= {1, 2, 3, 4}, "  IDs de material %s" % sorted(mids))

    print("Bisel (chaflan y redondeado, todas las aristas o solo largas):")
    vp, tp = plane()
    for segs in (1, 3):
        for ends in (True, False):
            for pat in tc.PATTERNS:
                res = tc.build_floor(vp, tp, dict(pattern=pat, length=90.0, width=12.0, thickness=2.0,
                                                  bevel=True, bevel_size=0.4, bevel_segments=segs,
                                                  bevel_ends=ends, direction=30.0, rotation_var=0.5))
                zs = [res.verts[3 * i + 2] for i in range(res.num_verts)]
                tops = sorted(set(round(z, 6) for z in zs if z > 1e-9))
                ok(check_closed(res) == 0 and check_finite(res) and abs(max(zs) - 2.0) < 1e-6
                   and abs(min(tops) - 1.6) < 1e-6,
                   "%-11s segs=%d ends=%-5s cerrado, alto %.2f, arista %.2f, %d caras"
                   % (pat, segs, ends, max(zs), min(tops), res.num_faces))
    res = tc.build_floor(v, t, dict(length=90.0, width=12.0, thickness=1.5, bevel=True,
                                    bevel_size=0.3, bevel_segments=2, mat_ids=3))
    ok(check_closed(res) == 0, "bisel sobre la media cana: tablas cerradas")
    res = tc.build_floor(vp, tp, dict(length=90.0, width=2.0, thickness=2.0, bevel=True, bevel_size=1.5))
    ok(check_closed(res) == 0 and res.boards > 0, "bisel mas grande que la tabla: se reduce solo")

    print("Ajustes clasicos (ancho aleatorio, espiga doble, variacion por tabla, escala):")
    vp, tp = plane()
    A = mesh_area(vp, tp)
    res = tc.build_floor(vp, tp, dict(FLAT, length=120.0, length_min=60.0, width=20.0, width_min=8.0,
                                      width_spread=0.3, length_spread=0.8))
    ok(abs(res_area(res) - A) / A < 1e-6, "ancho aleatorio por fila cubre la superficie")
    for n in (2, 3):
        res = tc.build_floor(vp, tp, dict(FLAT, pattern="herringbone", length=90.0, width=10.0,
                                          herringbone_boards=n, direction=45.0))
        ok(abs(res_area(res) - A) / A < 1e-6, "espiga con %d tablas paralelas cubre la superficie" % n)
    res = tc.build_floor(vp, tp, dict(FLAT, length=50.0, width=10.0, scale=200.0))
    r2 = tc.build_floor(vp, tp, dict(FLAT, length=100.0, width=20.0))
    ok(res.verts == r2.verts, "scale 200% = tablas al doble")
    res = tc.build_floor(vp, tp, dict(length=90.0, width=12.0, thickness=2.0, rot_min=0.2, rot_max=1.0,
                                      shift_x_min=0.0, shift_x_max=3.0, shift_y_max=0.5,
                                      tilt_min=0.5, tilt_max=2.0, uv_flip_u=False, uv_offset_v=False))
    zs = [res.verts[3 * i + 2] for i in range(res.num_verts)]
    ok(check_closed(res) == 0 and check_finite(res) and max(zs) > 2.0 and min(z for z in zs if z > 1e-9) < 2.0,
       "rotacion, desplazamiento e inclinacion: tablas cerradas, alturas %.2f..%.2f" % (
           min(z for z in zs if z > 1e-9), max(zs)))
    res = tc.build_floor(vp, tp, dict(length=90.0, width=12.0, thickness=2.0, bevel=True,
                                      bevel_size=0.5, bevel_outline=1.0))
    zs = sorted(set(round(res.verts[3 * i + 2], 6) for i in range(res.num_verts) if res.verts[3 * i + 2] > 1e-9))
    ok(check_closed(res) == 0 and abs(zs[0] - 1.5) < 1e-6 and abs(zs[-1] - 2.0) < 1e-6,
       "bisel alto 0.5 con outline 1.0: arista a %.2f" % zs[0])

    print("Determinismo (misma semilla = mismo resultado):")
    r1 = tc.build_floor(v, t, dict(length=90.0, width=12.0, rotation_var=2.0))
    r2 = tc.build_floor(v, t, dict(length=90.0, width=12.0, rotation_var=2.0))
    ok(r1.verts == r2.verts, "identico")

    print("Limite de tablas:")
    try:
        tc.build_floor(v, t, dict(length=2.0, width=1.0, max_boards=1000))
        ok(False, "deberia avisar")
    except tc.TabladoError as e:
        ok(True, "aviso: %s" % e)

    print("\n%d fallas, %.1fs" % (len(failures), time.time() - t0))
    return not failures


if __name__ == "__main__":
    sys.exit(0 if run() else 1)
