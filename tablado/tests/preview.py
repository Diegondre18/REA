# -*- coding: utf-8 -*-
"""Renderiza vistas previas de prueba (requiere matplotlib):

    python3 tests/preview.py
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from mpl_toolkits.mplot3d.art3d import Poly3DCollection  # noqa: E402

import tablado_core as tc  # noqa: E402
import test_core as T  # noqa: E402

PALETTE = ["#b07a4a", "#c58c57", "#9c6a3e", "#d1a070", "#8a5a32", "#bb8550"]


def draw(ax, res, title, elev=28, azim=-60):
    import math
    e, a = math.radians(elev), math.radians(azim)
    view = (math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))
    polys, cols = [], []
    for i in range(res.num_faces):
        f = res.faces[3 * i:3 * i + 3]
        tri = [res.verts[3 * k:3 * k + 3] for k in f]
        n = tc._cross(tc._sub(tri[1], tri[0]), tc._sub(tri[2], tri[0]))
        if tc._dot(n, view) <= 0:
            continue  # cara trasera
        polys.append(tri)
        cols.append(PALETTE[(res.mat_ids[i] - 1) % len(PALETTE)])
    pc = Poly3DCollection(polys, facecolors=cols, edgecolors=cols, linewidths=0.2, shade=True,
                          lightsource=matplotlib.colors.LightSource(azdeg=225, altdeg=55))
    ax.add_collection3d(pc)
    xs, ys, zs = res.verts[0::3], res.verts[1::3], res.verts[2::3]
    mx = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) / 2
    cx, cy, cz = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, (max(zs) + min(zs)) / 2
    ax.set_xlim(cx - mx, cx + mx)
    ax.set_ylim(cy - mx, cy + mx)
    ax.set_zlim(cz - mx, cz + mx)
    ax.set_box_aspect((1, 1, 1))
    ax.view_init(elev=elev, azim=azim)
    ax.set_axis_off()
    ax.set_title(title, fontsize=11)


def main(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    v, t, _ = T.cove(flat=300, radius=60, wall=120, depth=220, curve_segs=20)
    common = dict(thickness=2.0, gap_length=0.4, gap_width=0.4, mat_ids=6, height_var=0.0)
    cases = [
        ("Standard - piso que sube en media cana", dict(common, pattern="standard", length=120, length_min=70, width=14)),
        ("Espiga a 45 grados sobre la curva", dict(common, pattern="herringbone", length=60, width=10, direction=45)),
        ("Chevron", dict(common, pattern="chevron", length=60, width=10, direction=90)),
        ("Hexagono", dict(common, pattern="hexagon", hex_radius=12, gap_width=0.8)),
    ]
    fig = plt.figure(figsize=(14, 11), dpi=110)
    for k, (title, prm) in enumerate(cases):
        res = tc.build_floor(v, t, prm)
        ax = fig.add_subplot(2, 2, k + 1, projection="3d")
        draw(ax, res, "%s\n%d tablas" % (title, res.boards))
    fig.tight_layout()
    p1 = os.path.join(out_dir, "preview_curva.png")
    fig.savefig(p1)

    fig = plt.figure(figsize=(14, 6), dpi=110)
    vv, tt = T.floor_and_wall()
    res = tc.build_floor(vv, tt, dict(common, pattern="standard", length=110, length_min=60, width=14))
    ax = fig.add_subplot(1, 2, 1, projection="3d")
    draw(ax, res, "Piso + muro en un objeto: %d parches" % res.patches, azim=-120)
    vv, tt = T.cylinder_half(radius=100, height=200)
    res = tc.build_floor(vv, tt, dict(common, pattern="standard", length=80, length_min=40, width=10, direction=90))
    ax = fig.add_subplot(1, 2, 2, projection="3d")
    draw(ax, res, "Medio cilindro", elev=20, azim=-75)
    fig.tight_layout()
    p2 = os.path.join(out_dir, "preview_varios.png")
    fig.savefig(p2)
    print(p1)
    print(p2)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), "docs"))
