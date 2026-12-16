# -*- coding: utf-8 -*-
"""
Tablado - nucleo geometrico (Python puro, sin dependencias).

Genera tablas de piso sobre superficies planas o curvas:

1. La superficie (malla triangulada, coordenadas locales del objeto) se
   "desdobla" en 2D triangulo por triangulo, conservando las longitudes de
   las aristas. Para superficies desarrollables (un plano que luego se curva,
   rampas, medias canas, segmentos de cilindro) el desdoblado es exacto.
   Donde dos caras forman un angulo mayor que `max_angle` la superficie se
   separa en "parches" independientes, cada uno con su propio eje.
2. El patron (standard, espiga, chevron, cesto, hexagono) se genera en ese
   espacio 2D.
3. Cada tabla se recorta contra cada triangulo del desdoblado. Cada pedazo
   cae dentro de un solo triangulo, asi que se lleva a 3D con coordenadas
   baricentricas: la tabla se pega exactamente a la curva y queda recortada
   en los bordes de la superficie (y en los huecos) sin trabajo extra.
4. Se le da grosor siguiendo la normal suavizada de la superficie.

Compatible con Python 3.7 (3ds Max 2021) en adelante.
"""
from __future__ import division

import math
import random
from collections import deque

__version__ = "0.5.0"

PATTERNS = ("standard", "herringbone", "chevron", "basket", "hexagon")

# Valores por defecto en centimetros. La interfaz de 3ds Max los convierte a
# las unidades de la escena; el nucleo no sabe de unidades.
DEFAULTS = {
    "pattern": "standard",
    "length": 180.0,          # largo de tabla (en standard: largo maximo)
    "length_min": 120.0,      # solo standard: largo minimo (aleatorio entre min y largo)
    "width": 15.0,            # ancho de tabla
    "gap_length": 0.2,        # junta en las cabezas de la tabla
    "gap_width": 0.2,         # junta a lo largo de la tabla
    "row_offset_min": 20.0,   # standard: desfase entre filas, % del largo
    "row_offset_max": 80.0,
    "chevron_angle": 45.0,    # chevron: angulo de la tabla respecto al eje X
    "basket_boards": 3,       # cesto: tablas por bloque
    "hex_radius": 15.0,       # hexagono: radio (centro a vertice)
    "direction": 0.0,         # rotacion del patron, grados
    "offset_x": 0.0,          # desplazamiento del patron
    "offset_y": 0.0,
    "rotation_var": 0.0,      # rotacion aleatoria por tabla, +/- grados
    "thickness": 2.0,         # grosor de tabla
    "height_var": 0.0,        # variacion aleatoria de altura (0..valor)
    "flip": False,            # invertir el lado de la superficie
    "max_angle": 60.0,        # angulo entre caras a partir del cual se separa en parches
    "uv_size": 200.0,         # tamano real que cubre la textura (0..1 en UV)
    "uv_random_offset": True,
    "uv_random_flip": True,
    "mat_ids": 1,             # IDs de material aleatorios 1..N
    "seed": 12345,
    "max_boards": 20000,
    "bevel": False,           # bisel en las aristas superiores de cada tabla
    "bevel_size": 0.3,        # tamano del bisel
    "bevel_segments": 1,      # 1 = chaflan recto, 2+ = redondeado
    "bevel_ends": True,       # True: todas las aristas; False: solo las largas
    # --- ajustes al estilo de los generadores de piso clasicos
    "width_min": 0.0,         # standard: ancho minimo por fila (0 = ancho fijo)
    "length_spread": 0.5,     # reparto entre min y max: 0.5 parejo, menos = cerca del min
    "width_spread": 0.5,
    "herringbone_boards": 1,  # espiga: tablas paralelas por brazo (2 = espiga doble)
    "bevel_outline": 0.0,     # bisel: entrada horizontal (0 = igual a la altura)
    "rot_min": 0.0,           # variacion por tabla (se aplica con signo aleatorio)
    "rot_max": 0.0,           # grados
    "rot_spread": 0.5,
    "shift_x_min": 0.0,       # desplazamiento por tabla a lo largo
    "shift_x_max": 0.0,
    "shift_x_spread": 0.5,
    "shift_y_min": 0.0,       # desplazamiento por tabla a lo ancho
    "shift_y_max": 0.0,
    "shift_y_spread": 0.5,
    "tilt_min": 0.0,          # inclinacion por tabla, grados
    "tilt_max": 0.0,
    "tilt_spread": 0.5,
    "scale": 100.0,           # escala del patron, %
    "uv_flip_u": None,        # None = usar uv_random_flip / uv_random_offset
    "uv_flip_v": None,
    "uv_offset_u": None,
    "uv_offset_v": None,
}

SCALED_KEYS = ("length", "length_min", "width", "width_min", "hex_radius")


class TabladoError(Exception):
    """Error que se muestra tal cual al usuario."""


# ---------------------------------------------------------------- vectores

def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _mul(a, s):
    return (a[0] * s, a[1] * s, a[2] * s)


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _len(a):
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _normalize(a):
    l = _len(a)
    if l < 1e-30:
        return (0.0, 0.0, 1.0)
    return (a[0] / l, a[1] / l, a[2] / l)


def _cross2(a, b):
    return a[0] * b[1] - a[1] * b[0]


def _area2(poly):
    """Area con signo de un poligono 2D (positiva = antihorario)."""
    s = 0.0
    n = len(poly)
    for i in range(n):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % n]
        s += x0 * y1 - x1 * y0
    return 0.5 * s


def _pick(u, lo, hi, spread=0.5):
    """Valor entre lo y hi a partir de u en [0,1). spread 0.5 = parejo;
    menos = mas valores cerca de lo; mas = cerca de hi."""
    if hi <= lo:
        return hi
    e = 2.0 ** ((0.5 - spread) * 4.0)
    return lo + (hi - lo) * (u ** e)


def _vary(rng, lo, hi, spread):
    """Variacion por tabla: magnitud entre lo y hi, con signo aleatorio."""
    lo, hi = abs(lo), abs(hi)
    if hi < lo:
        lo, hi = hi, lo
    u = rng.random()
    sign = -1.0 if rng.random() < 0.5 else 1.0
    if hi <= 0:
        return 0.0
    return sign * _pick(u, lo, hi, spread)


def _rot2(p, c, s):
    return (p[0] * c - p[1] * s, p[0] * s + p[1] * c)


# ---------------------------------------------------------------- parametros

def merge_params(params=None):
    p = dict(DEFAULTS)
    if params:
        for k, v in params.items():
            if k in DEFAULTS:
                p[k] = v
    for k, v in DEFAULTS.items():
        if v is None:
            p[k] = None if p[k] is None else bool(p[k])
        elif isinstance(v, bool):
            p[k] = bool(p[k])
        elif isinstance(v, int):
            p[k] = int(round(float(p[k])))
        elif isinstance(v, float):
            p[k] = float(p[k])
    if p["pattern"] not in PATTERNS:
        raise TabladoError("Unknown pattern: %s" % p["pattern"])
    if p["scale"] <= 0:
        raise TabladoError("Scale must be greater than 0.")
    if p["scale"] != 100.0:
        for k in SCALED_KEYS:
            p[k] = p[k] * p["scale"] / 100.0
    # compatibilidad: rotation_var (+/-) equivale a rot_max
    if p["rotation_var"] > 0 and p["rot_max"] == 0:
        p["rot_max"] = abs(p["rotation_var"])
    for k, old in (("uv_flip_u", "uv_random_flip"), ("uv_flip_v", "uv_random_flip"),
                   ("uv_offset_u", "uv_random_offset"), ("uv_offset_v", "uv_random_offset")):
        if p[k] is None:
            p[k] = p[old]
    for k in ("length_spread", "width_spread", "rot_spread", "shift_x_spread", "shift_y_spread", "tilt_spread"):
        p[k] = max(0.0, min(1.0, p[k]))
    p["herringbone_boards"] = max(1, p["herringbone_boards"])
    if p["length"] <= 0 or p["width"] <= 0:
        raise TabladoError("Board length and width must be greater than 0.")
    if p["gap_length"] < 0 or p["gap_width"] < 0:
        raise TabladoError("Gaps cannot be negative.")
    if p["gap_length"] >= p["length"] or p["gap_width"] >= p["width"]:
        raise TabladoError("The gaps are larger than the board.")
    if p["thickness"] < 0 or p["height_var"] < 0:
        raise TabladoError("Thickness cannot be negative.")
    if p["uv_size"] <= 0:
        raise TabladoError("Texture size must be greater than 0.")
    if p["pattern"] == "chevron" and not (5.0 <= p["chevron_angle"] <= 80.0):
        raise TabladoError("Chevron angle must be between 5 and 80 degrees.")
    if p["pattern"] == "basket" and p["basket_boards"] < 1:
        raise TabladoError("Basket weave needs at least 1 board per block.")
    if p["pattern"] == "hexagon" and p["hex_radius"] <= 0:
        raise TabladoError("Hexagon radius must be greater than 0.")
    p["mat_ids"] = max(1, p["mat_ids"])
    p["max_boards"] = max(1, p["max_boards"])
    if p["bevel_size"] < 0:
        raise TabladoError("Bevel size cannot be negative.")
    p["bevel_segments"] = max(1, min(8, p["bevel_segments"]))
    if p["row_offset_max"] < p["row_offset_min"]:
        p["row_offset_min"], p["row_offset_max"] = p["row_offset_max"], p["row_offset_min"]
    return p


# ---------------------------------------------------------------- desdoblado

class _Patch(object):
    __slots__ = ("faces", "uv", "ids", "normal", "vnormals")

    def __init__(self):
        self.faces = []      # indices de cara (en la lista de triangulos)
        self.uv = []         # por cara: ((x,y),(x,y),(x,y)) antihorario
        self.ids = []        # por cara: (v0,v1,v2) en el mismo orden que uv
        self.normal = []     # por cara: normal 3D orientada
        self.vnormals = {}   # vertice -> normal suavizada dentro del parche


def _frame_u(n, up=(0.0, 0.0, 1.0), ref=(1.0, 0.0, 0.0)):
    """Eje U del parche.

    up  = la vertical de la escena expresada en coordenadas del objeto.
    ref = el eje X del objeto.
    Muros (normal casi horizontal): U horizontal y V = la vertical, asi las
    filas quedan a la misma altura en todos los muros, aunque el objeto este
    rotado. Pisos y techos: U = el eje X del objeto proyectado."""
    if abs(_dot(n, up)) < 0.9:
        return _normalize(_cross(up, n))
    u = _sub(ref, _mul(n, _dot(n, ref)))
    if _len(u) < 1e-6:
        alt = _cross(up, ref)
        u = _sub(alt, _mul(n, _dot(n, alt)))
    return _normalize(u)


def _place(pa, pb, po, A, B, S):
    """Ubica en 2D el vertice po de un triangulo vecino que comparte la arista
    (pa,pb) -> (A,B), del lado opuesto al punto S."""
    e = _sub(pb, pa)
    l2 = _dot(e, e)
    if l2 < 1e-30:
        return None
    t = _dot(_sub(po, pa), e) / l2
    foot = _add(pa, _mul(e, t))
    h = _len(_sub(po, foot))
    ex, ey = B[0] - A[0], B[1] - A[1]
    el = math.hypot(ex, ey)
    if el < 1e-30:
        return None
    px, py = -ey / el, ex / el
    side = _cross2((ex, ey), (S[0] - A[0], S[1] - A[1]))
    sgn = -1.0 if side > 0 else 1.0
    return (A[0] + ex * t + px * h * sgn, A[1] + ey * t + py * h * sgn)


def _orient(verts, ids, uv):
    """Ordena la cara antihoraria en 2D y devuelve su normal 3D coherente."""
    if _area2(uv) < 0:
        ids = (ids[0], ids[2], ids[1])
        uv = (uv[0], uv[2], uv[1])
    p0, p1, p2 = verts[ids[0]], verts[ids[1]], verts[ids[2]]
    n = _normalize(_cross(_sub(p1, p0), _sub(p2, p0)))
    return ids, uv, n


def unfold(verts, tris, max_angle=60.0, flip=False, up=(0.0, 0.0, 1.0), ref=(1.0, 0.0, 0.0)):
    """Desdobla la malla en parches 2D. Devuelve una lista de _Patch."""
    up = _normalize(up)
    ref = _normalize(ref)
    nt = len(tris)
    fn = []
    area = []
    for a, b, c in tris:
        n = _cross(_sub(verts[b], verts[a]), _sub(verts[c], verts[a]))
        l = _len(n)
        area.append(0.5 * l)
        fn.append(_mul(n, 1.0 / l) if l > 0 else (0.0, 0.0, 1.0))

    edge_faces = {}
    for fi, (a, b, c) in enumerate(tris):
        for x, y in ((a, b), (b, c), (c, a)):
            k = (x, y) if x < y else (y, x)
            edge_faces.setdefault(k, []).append(fi)

    cos_lim = math.cos(math.radians(max(0.0, min(179.0, max_angle))))
    # Raices: primero las caras mas "de piso" (normal vertical) y mas grandes.
    order = sorted(range(nt), key=lambda f: (-round(abs(_dot(fn[f], up)), 3), -area[f]))

    patch_of = [-1] * nt
    face_uv = {}
    patches = []
    for root in order:
        if patch_of[root] != -1 or area[root] <= 0:
            continue
        pid = len(patches)
        patch = _Patch()
        n0 = _mul(fn[root], -1.0) if flip else fn[root]
        u = _frame_u(n0, up, ref)
        w = _cross(n0, u)
        ids = tris[root]
        uv = tuple((_dot(verts[v], u), _dot(verts[v], w)) for v in ids)
        ids, uv, nrm = _orient(verts, ids, uv)
        face_uv[root] = (ids, uv, nrm)
        patch_of[root] = pid
        queue = deque([root])
        while queue:
            f = queue.popleft()
            fids, fuv, fnrm = face_uv[f]
            patch.faces.append(f)
            patch.ids.append(fids)
            patch.uv.append(fuv)
            patch.normal.append(fnrm)
            lookup = dict(zip(fids, fuv))
            for i in range(3):
                x, y, z = fids[i], fids[(i + 1) % 3], fids[(i + 2) % 3]
                k = (x, y) if x < y else (y, x)
                nb = edge_faces.get(k, ())
                if len(nb) != 2:
                    continue  # borde abierto o arista no-manifold
                g = nb[0] if nb[1] == f else nb[1]
                if g == f or patch_of[g] != -1 or area[g] <= 0:
                    continue
                tg = tris[g]
                others = [v for v in tg if v != x and v != y]
                if len(others) != 1:
                    continue
                o = others[0]
                O = _place(verts[x], verts[y], verts[o], lookup[x], lookup[y], lookup[z])
                if O is None:
                    continue
                gids, guv, gnrm = _orient(verts, (x, y, o), (lookup[x], lookup[y], O))
                if _dot(fnrm, gnrm) < cos_lim:
                    continue  # pliegue fuerte: la cara ira en otro parche
                face_uv[g] = (gids, guv, gnrm)
                patch_of[g] = pid
                queue.append(g)
        # normales suavizadas por vertice dentro del parche
        acc = {}
        for fi, ids_, n in zip(patch.faces, patch.ids, patch.normal):
            wgt = area[fi]
            for v in ids_:
                s = acc.get(v)
                acc[v] = _add(s, _mul(n, wgt)) if s else _mul(n, wgt)
        patch.vnormals = dict((v, _normalize(s)) for v, s in acc.items())
        patches.append(patch)
    return patches


# ---------------------------------------------------------------- poligonos 2D

def _inset(poly, dists):
    """Encoge un poligono convexo antihorario: cada arista i se mueve hacia
    adentro dists[i]. Devuelve None si colapsa."""
    n = len(poly)
    if not any(d > 0 for d in dists):
        return list(poly)
    lines = []
    for i in range(n):
        a = poly[i]
        b = poly[(i + 1) % n]
        ex, ey = b[0] - a[0], b[1] - a[1]
        l = math.hypot(ex, ey)
        if l < 1e-30:
            return None
        nx, ny = -ey / l, ex / l
        lines.append(((a[0] + nx * dists[i], a[1] + ny * dists[i]), (ex, ey)))
    out = []
    for i in range(n):
        (p, d1) = lines[i - 1]
        (q, d2) = lines[i]
        den = _cross2(d1, d2)
        if abs(den) < 1e-30:
            return None
        t = _cross2((q[0] - p[0], q[1] - p[1]), d2) / den
        out.append((p[0] + d1[0] * t, p[1] + d1[1] * t))
    # Verifica que no se haya dado vuelta
    for i in range(n):
        a0, b0 = poly[i], poly[(i + 1) % n]
        a1, b1 = out[i], out[(i + 1) % n]
        if (b0[0] - a0[0]) * (b1[0] - a1[0]) + (b0[1] - a0[1]) * (b1[1] - a1[1]) <= 0:
            return None
    if _area2(out) <= 0:
        return None
    return out


def _clip_tri(poly, tri):
    """Sutherland-Hodgman: poligono convexo contra triangulo antihorario."""
    out = poly
    for i in range(3):
        if not out:
            return out
        ax, ay = tri[i]
        bx, by = tri[(i + 1) % 3]
        ex, ey = bx - ax, by - ay
        inp = out
        out = []
        m = len(inp)
        for j in range(m):
            P = inp[j]
            Q = inp[(j + 1) % m]
            dp = ex * (P[1] - ay) - ey * (P[0] - ax)
            dq = ex * (Q[1] - ay) - ey * (Q[0] - ax)
            if dp >= 0:
                out.append(P)
                if dq < 0:
                    t = dp / (dp - dq)
                    out.append((P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t))
            elif dq >= 0:
                t = dp / (dp - dq)
                out.append((P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t))
    return out


# ---------------------------------------------------------------- patrones
#
# Cada generador recibe el rectangulo a cubrir (en espacio del patron) y
# devuelve tablas: (poligono_antihorario, centro, angulo_del_largo_rad, clave)
# La clave es estable y se usa para la semilla aleatoria de cada tabla.

def _rect_board(cx, cy, length, width, ang, gl, gw):
    hl = 0.5 * (length - gl)
    hw = 0.5 * (width - gw)
    if hl <= 0 or hw <= 0:
        return None
    c, s = math.cos(ang), math.sin(ang)
    pts = []
    for lx, ly in ((-hl, -hw), (hl, -hw), (hl, hw), (-hl, hw)):
        pts.append((cx + lx * c - ly * s, cy + lx * s + ly * c))
    return pts


def _rng(seed, *key):
    h = seed & 0xFFFFFFFF
    for k in key:
        h = (h * 1000003 + (int(k) & 0xFFFFFFFF) + 0x9E3779B9) & 0xFFFFFFFFFFFF
    return random.Random(h)


def _gen_standard(bb, p):
    xmin, ymin, xmax, ymax = bb
    L = p["length"]
    Lmin = p["length_min"] if 0 < p["length_min"] < L else L
    W = p["width"]
    Wmin = p["width_min"] if 0 < p["width_min"] < W else W
    gl, gw = p["gap_length"], p["gap_width"]
    omin, omax = p["row_offset_min"] / 100.0, p["row_offset_max"] / 100.0
    seed = p["seed"]

    def row_w(r):
        if Wmin >= W:
            return W
        return _pick(_rng(seed, 3, r).random(), Wmin, W, p["width_spread"])

    # filas ancladas en y = 0 (con ancho aleatorio, cada fila arranca donde
    # termina la anterior)
    rows = []
    y, r = 0.0, 0
    while y < ymax + W:
        w = row_w(r)
        if y + w > ymin - W:
            rows.append((r, y, w))
        y += w
        r += 1
    y, r = 0.0, -1
    while y > ymin - W:
        w = row_w(r)
        y -= w
        if y < ymax + W:
            rows.append((r, y, w))
        r -= 1
    r0 = min(q[0] for q in rows)
    r1 = max(q[0] for q in rows)

    def delta(r):
        return _rng(seed, 1, r).uniform(omin, omax) * L

    # desfase acumulado anclado en la fila 0: el patron no salta si cambia
    # el tamano de la superficie
    shifts = {0: 0.0}
    for k in range(1, max(r1, 0) + 1):
        shifts[k] = (shifts[k - 1] + delta(k)) % L
    for k in range(-1, min(r0, 0) - 1, -1):
        shifts[k] = (shifts[k + 1] - delta(k + 1)) % L

    def blen(r, j):
        if Lmin >= L:
            return L
        return _pick(_rng(seed, 2, r, j).random(), Lmin, L, p["length_spread"])

    out = []
    for r, y, w in rows:
        x0 = shifts[r]
        cy = y + w * 0.5
        x = x0
        j = 0
        while x < xmax:
            l = blen(r, j)
            if x + l > xmin:
                b = _rect_board(x + l * 0.5, cy, l, w, 0.0, gl, gw)
                if b:
                    out.append((b, (x + l * 0.5, cy), 0.0, (r, j)))
            x += l
            j += 1
        x = x0
        j = -1
        while x > xmin:
            l = blen(r, j)
            if x - l < xmax:
                b = _rect_board(x - l * 0.5, cy, l, w, 0.0, gl, gw)
                if b:
                    out.append((b, (x - l * 0.5, cy), 0.0, (r, j)))
            x -= l
            j -= 1
    return out


def _gen_herringbone(bb, p):
    # Pareja de brazos: horizontal [0,L]x[0,A] y vertical [0,A]x[A,A+L], con
    # A = n tablas de ancho W (n = tablas paralelas; 1 = espiga simple).
    # Red: v1 = (A, A), v2 = (L, -L).
    xmin, ymin, xmax, ymax = bb
    L, W = p["length"], p["width"]
    n = p["herringbone_boards"]
    A = n * W
    gl, gw = p["gap_length"], p["gap_width"]
    if L <= A:
        raise TabladoError("Herringbone needs a length greater than the width of each arm "
                           "(width x parallel boards).")
    corners = ((xmin, ymin), (xmax, ymin), (xmax, ymax), (xmin, ymax))
    iis = [(x + y) / (2.0 * A) for x, y in corners]
    jjs = [(x - y) / (2.0 * L) for x, y in corners]
    mi = int(math.ceil(L / A)) + 2   # una tabla se aleja hasta L del origen de su pareja
    i0, i1 = int(math.floor(min(iis))) - mi, int(math.ceil(max(iis))) + mi
    j0, j1 = int(math.floor(min(jjs))) - 2, int(math.ceil(max(jjs))) + 2
    out = []
    half = math.pi * 0.5
    m = L + A
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            ox = i * A + j * L
            oy = i * A - j * L
            if not (xmin - m < ox < xmax + m and ymin - m < oy < ymax + m):
                continue
            for k in range(n):
                cx, cy = ox + L * 0.5, oy + (k + 0.5) * W
                b = _rect_board(cx, cy, L, W, 0.0, gl, gw)
                if b:
                    out.append((b, (cx, cy), 0.0, (i, j, 0, k)))
                cx, cy = ox + (k + 0.5) * W, oy + A + L * 0.5
                b = _rect_board(cx, cy, L, W, half, gl, gw)
                if b:
                    out.append((b, (cx, cy), half, (i, j, 1, k)))
    return out


def _gen_chevron(bb, p):
    xmin, ymin, xmax, ymax = bb
    L, W = p["length"], p["width"]
    gl, gw = p["gap_length"], p["gap_width"]
    th = math.radians(p["chevron_angle"])
    C = L * math.cos(th)          # ancho de columna
    h = W / math.cos(th)          # paso vertical
    rise = C * math.tan(th)
    k0, k1 = int(math.floor(xmin / C)) - 1, int(math.ceil(xmax / C)) + 1
    out = []
    for k in range(k0, k1 + 1):
        x0, x1 = k * C, (k + 1) * C
        s = 1.0 if k % 2 == 0 else -1.0
        base = 0.0 if k % 2 == 0 else rise
        j0 = int(math.floor((ymin - base - rise) / h)) - 1
        j1 = int(math.ceil((ymax - base + rise) / h)) + 1
        for j in range(j0, j1 + 1):
            y0 = base + j * h
            poly = [(x0, y0), (x1, y0 + s * rise), (x1, y0 + s * rise + h), (x0, y0 + h)]
            b = _inset(poly, (gw * 0.5 * math.cos(th), gl * 0.5, gw * 0.5 * math.cos(th), gl * 0.5))
            # (la junta medida perpendicular a la tabla; las aristas largas
            # estan inclinadas, por eso el factor cos)
            if b:
                cx = sum(q[0] for q in b) / 4.0
                cy = sum(q[1] for q in b) / 4.0
                out.append((b, (cx, cy), s * th, (k, j)))
    return out


def _gen_basket(bb, p):
    xmin, ymin, xmax, ymax = bb
    S = p["length"]
    n = p["basket_boards"]
    w = S / n
    gl, gw = p["gap_length"], p["gap_width"]
    if gw >= w:
        raise TabladoError("In basket weave the gap is wider than each board (block size / boards per block).")
    a0, a1 = int(math.floor(xmin / S)) - 1, int(math.ceil(xmax / S)) + 1
    b0, b1 = int(math.floor(ymin / S)) - 1, int(math.ceil(ymax / S)) + 1
    half = math.pi * 0.5
    out = []
    for a in range(a0, a1 + 1):
        for bj in range(b0, b1 + 1):
            x, y = a * S, bj * S
            horiz = (a + bj) % 2 == 0
            for t in range(n):
                if horiz:
                    cx, cy, ang = x + S * 0.5, y + (t + 0.5) * w, 0.0
                else:
                    cx, cy, ang = x + (t + 0.5) * w, y + S * 0.5, half
                b = _rect_board(cx, cy, S, w, ang, gl, gw)
                if b:
                    out.append((b, (cx, cy), ang, (a, bj, t)))
    return out


def _gen_hexagon(bb, p):
    xmin, ymin, xmax, ymax = bb
    R = p["hex_radius"]
    g = p["gap_width"] * 0.5
    dx = math.sqrt(3.0) * R
    dy = 1.5 * R
    r0, r1 = int(math.floor(ymin / dy)) - 1, int(math.ceil(ymax / dy)) + 1
    c0, c1 = int(math.floor(xmin / dx)) - 1, int(math.ceil(xmax / dx)) + 1
    base = [(R * math.cos(math.radians(30 + 60 * k)), R * math.sin(math.radians(30 + 60 * k)))
            for k in range(6)]
    out = []
    for r in range(r0, r1 + 1):
        off = dx * 0.5 if r % 2 else 0.0
        for c in range(c0, c1 + 1):
            cx, cy = c * dx + off, r * dy
            poly = [(cx + x, cy + y) for x, y in base]
            b = _inset(poly, (g,) * 6)
            if b:
                out.append((b, (cx, cy), 0.0, (r, c)))
    return out


_GENERATORS = {
    "standard": _gen_standard,
    "herringbone": _gen_herringbone,
    "chevron": _gen_chevron,
    "basket": _gen_basket,
    "hexagon": _gen_hexagon,
}


def _cell_area(p):
    pat = p["pattern"]
    if pat == "standard":
        return 0.5 * (p["length"] + (p["length_min"] if 0 < p["length_min"] < p["length"] else p["length"])) * p["width"]
    if pat in ("herringbone", "chevron"):
        return p["length"] * p["width"]
    if pat == "basket":
        return p["length"] * p["length"] / p["basket_boards"]
    return 2.598 * p["hex_radius"] ** 2


# ---------------------------------------------------------------- construccion

class _Grid(object):
    """Indice espacial 2D de triangulos."""

    def __init__(self, tris2d, bb):
        xmin, ymin, xmax, ymax = bb
        n = max(1, len(tris2d))
        area = max((xmax - xmin) * (ymax - ymin), 1e-12)
        self.cs = max(math.sqrt(area / n) * 1.5, 1e-9)
        self.x0, self.y0 = xmin, ymin
        self.cells = {}
        self.bbs = []
        for i, t in enumerate(tris2d):
            tx0 = min(q[0] for q in t)
            tx1 = max(q[0] for q in t)
            ty0 = min(q[1] for q in t)
            ty1 = max(q[1] for q in t)
            self.bbs.append((tx0, ty0, tx1, ty1))
            for cx in range(self._c(tx0, self.x0), self._c(tx1, self.x0) + 1):
                for cy in range(self._c(ty0, self.y0), self._c(ty1, self.y0) + 1):
                    self.cells.setdefault((cx, cy), []).append(i)

    def _c(self, v, o):
        return int(math.floor((v - o) / self.cs))

    def query(self, bx0, by0, bx1, by1):
        found = set()
        for cx in range(self._c(bx0, self.x0), self._c(bx1, self.x0) + 1):
            for cy in range(self._c(by0, self.y0), self._c(by1, self.y0) + 1):
                lst = self.cells.get((cx, cy))
                if lst:
                    found.update(lst)
        out = []
        for i in found:
            tx0, ty0, tx1, ty1 = self.bbs[i]
            if tx0 <= bx1 and tx1 >= bx0 and ty0 <= by1 and ty1 >= by0:
                out.append(i)
        out.sort()
        return out


class FloorResult(object):
    def __init__(self):
        self.verts = []       # [x,y,z, x,y,z, ...]
        self.faces = []       # [a,b,c, ...] base 0
        self.edge_vis = []    # [1/0 x3 por cara]
        self.mat_ids = []     # por cara, base 1
        self.map_verts = []   # [u,v,0, ...]
        self.map_faces = []   # [a,b,c, ...] base 0
        self.boards = 0
        self.patches = 0

    @property
    def num_verts(self):
        return len(self.verts) // 3

    @property
    def num_faces(self):
        return len(self.faces) // 3


_COS_FLAT = math.cos(math.radians(0.5))


def build_floor(verts, tris, params=None, progress=None, up=(0.0, 0.0, 1.0), ref=(1.0, 0.0, 0.0),
                patches=None):
    """verts: lista de (x,y,z); tris: lista de (a,b,c) base 0.
    up: la vertical de la escena en las coordenadas de verts (por defecto Z).
    patches: resultado de unfold() ya calculado para esta malla (lo reutiliza
    el modo Live mientras se arrastra un valor).
    Devuelve FloorResult en las mismas coordenadas que verts."""
    p = merge_params(params)
    verts = [tuple(float(c) for c in v) for v in verts]
    tris = [tuple(int(i) for i in t) for t in tris]
    nv = len(verts)
    tris = [t for t in tris if len(set(t)) == 3 and all(0 <= i < nv for i in t)]
    if not tris:
        raise TabladoError("The surface has no faces.")

    if patches is None:
        patches = unfold(verts, tris, p["max_angle"], p["flip"], up, ref)
    res = FloorResult()
    res.patches = len(patches)

    dir_r = math.radians(p["direction"])
    dc, ds = math.cos(dir_r), math.sin(dir_r)
    ox, oy = p["offset_x"], p["offset_y"]
    has_rot = p["rot_max"] > 0 or p["rot_min"] > 0
    has_shift = any(p[k] for k in ("shift_x_min", "shift_x_max", "shift_y_min", "shift_y_max"))
    has_tilt = p["tilt_max"] > 0 or p["tilt_min"] > 0
    gen = _GENERATORS[p["pattern"]]
    cell_area = _cell_area(p)

    # Estimacion previa para no colgar 3ds Max con tablas diminutas
    est = 0.0
    for patch in patches:
        for t in patch.uv:
            est += abs(_area2(t))
    if est / cell_area > p["max_boards"] * 1.2:
        raise TabladoError(
            "This would create about %d boards and the limit is %d. Raise 'Max boards' "
            "or use larger boards." % (int(est / cell_area), p["max_boards"]))

    uvs = p["uv_size"]
    for pi, patch in enumerate(patches):
        xs = [q[0] for t in patch.uv for q in t]
        ys = [q[1] for t in patch.uv for q in t]
        pbb = (min(xs), min(ys), max(xs), max(ys))
        diag = math.hypot(pbb[2] - pbb[0], pbb[3] - pbb[1])
        qeps = max(diag, 1.0) * 1e-7
        grid = _Grid(patch.uv, pbb)

        # rectangulo del parche en espacio del patron (inverso de rot+offset)
        pts = []
        for x, y in ((pbb[0], pbb[1]), (pbb[2], pbb[1]), (pbb[2], pbb[3]), (pbb[0], pbb[3])):
            x, y = x - ox, y - oy
            pts.append((x * dc + y * ds, -x * ds + y * dc))
        pat_bb = (min(q[0] for q in pts), min(q[1] for q in pts),
                  max(q[0] for q in pts), max(q[1] for q in pts))

        boards = gen(pat_bb, p)
        for bi, (poly, center, ang, key) in enumerate(boards):
            rng = _rng(p["seed"], 7, pi, *key)
            # al espacio del parche
            poly = [(x * dc - y * ds + ox, x * ds + y * dc + oy) for x, y in poly]
            cx, cy = center
            center = (cx * dc - cy * ds + ox, cx * ds + cy * dc + oy)
            ang = ang + dir_r
            if has_shift:
                sx = _vary(rng, p["shift_x_min"], p["shift_x_max"], p["shift_x_spread"])
                sy = _vary(rng, p["shift_y_min"], p["shift_y_max"], p["shift_y_spread"])
                ca, sa = math.cos(ang), math.sin(ang)
                dx, dy = sx * ca - sy * sa, sx * sa + sy * ca
                poly = [(x + dx, y + dy) for x, y in poly]
                center = (center[0] + dx, center[1] + dy)
            if has_rot:
                a = math.radians(_vary(rng, p["rot_min"], p["rot_max"], p["rot_spread"]))
                c, s = math.cos(a), math.sin(a)
                poly = [(center[0] + (x - center[0]) * c - (y - center[1]) * s,
                         center[1] + (x - center[0]) * s + (y - center[1]) * c) for x, y in poly]
                ang += a
            else:
                rng.random()
            tilt = math.radians(_vary(rng, p["tilt_min"], p["tilt_max"], p["tilt_spread"])) if has_tilt else 0.0
            bx0 = min(q[0] for q in poly)
            bx1 = max(q[0] for q in poly)
            by0 = min(q[1] for q in poly)
            by1 = max(q[1] for q in poly)
            if bx1 < pbb[0] or bx0 > pbb[2] or by1 < pbb[1] or by0 > pbb[3]:
                continue
            regions, bev = _bevel_regions(poly, p, qeps)
            pieces = []
            for ti in grid.query(bx0, by0, bx1, by1):
                for reg in regions:
                    piece = _clip_tri(reg, patch.uv[ti])
                    if len(piece) >= 3 and _area2(piece) > qeps * qeps:
                        pieces.append((ti, piece))
            if not pieces:
                continue
            res.boards += 1
            if res.boards > p["max_boards"]:
                raise TabladoError(
                    "More than %d boards. Raise 'Max boards' or use "
                    "larger boards." % p["max_boards"])
            _emit_board(res, verts, patch, pieces, center, ang, rng, p, qeps, uvs, bev, tilt)
        if progress:
            progress(pi + 1, len(patches))
    return res


def _bevel_regions(poly, p, qeps):
    """Divide la tabla en regiones convexas para el bisel: el centro plano y
    una franja (o varias, si es redondeado) a lo largo de cada arista.
    Devuelve (regiones, bisel) con bisel = (alto, entrada, segmentos, aristas) o None."""
    bh = p["bevel_size"]
    if not p["bevel"] or bh <= 0 or p["thickness"] <= 0:
        return [poly], None
    bh = min(bh, p["thickness"] * 0.95)
    bo = p["bevel_outline"] if p["bevel_outline"] > 0 else bh
    n = len(poly)
    lens = [math.hypot(poly[(i + 1) % n][0] - poly[i][0], poly[(i + 1) % n][1] - poly[i][1]) for i in range(n)]
    longest = max(lens)
    # aristas con bisel: todas, o solo las largas (las cabezas son las cortas)
    on = [1.0 if (p["bevel_ends"] or l > 0.6 * longest) else 0.0 for l in lens]
    segs = p["bevel_segments"]
    for _ in range(4):
        dists = [bo * (1.0 - math.cos(0.5 * math.pi * k / segs)) if segs > 1 else bo * k for k in range(segs + 1)]
        rings = [list(poly)]
        ok = True
        for d in dists[1:]:
            r = _inset(poly, [d * o for o in on])
            if r is None:
                ok = False
                break
            rings.append(r)
        if ok:
            break
        bo *= 0.5   # tabla muy angosta para ese bisel: se reduce
    else:
        return [poly], None
    regions = [rings[-1]]
    for k in range(segs):
        outer, inner = rings[k], rings[k + 1]
        for i in range(n):
            if not on[i]:
                continue
            j = (i + 1) % n
            q = [outer[i], outer[j], inner[j], inner[i]]
            if _area2(q) > qeps * qeps:
                regions.append(q)
    edges = [(poly[i], poly[(i + 1) % n]) for i in range(n) if on[i]]
    return regions, (bh, bo, segs, edges)


def _bevel_drop(P, bev):
    """Cuanto baja la cara superior en el punto P por el bisel (0 en el centro)."""
    bh, bo, segs, edges = bev
    d = bo
    for (a, c) in edges:
        ex, ey = c[0] - a[0], c[1] - a[1]
        l2 = ex * ex + ey * ey
        t = ((P[0] - a[0]) * ex + (P[1] - a[1]) * ey) / l2 if l2 > 0 else 0.0
        t = max(0.0, min(1.0, t))
        dd = math.hypot(P[0] - a[0] - ex * t, P[1] - a[1] - ey * t)
        if dd < d:
            d = dd
    x = 1.0 - d / bo          # 1 en la arista, 0 donde termina el bisel
    if segs == 1:
        return bh * x
    return bh * (1.0 - math.sqrt(max(0.0, 1.0 - x * x)))


def _emit_board(res, verts, patch, pieces, center, ang, rng, p, qeps, uvs, bev=None, tilt=0.0):
    # --- soldar vertices de los pedazos (clave = posicion 2D cuantizada)
    key_idx = {}
    pos2 = []
    pos3 = []
    nrm3 = []
    top = []
    for ti, piece in pieces:
        (A, B, C) = patch.uv[ti]
        ia, ib, ic = patch.ids[ti]
        pa, pb, pc = verts[ia], verts[ib], verts[ic]
        na = patch.vnormals[ia]
        nb = patch.vnormals[ib]
        nc = patch.vnormals[ic]
        den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
        if abs(den) < 1e-30:
            continue
        loop = []
        for P in piece:
            k = (int(round(P[0] / qeps)), int(round(P[1] / qeps)))
            idx = key_idx.get(k)
            if idx is None:
                l1 = ((B[1] - C[1]) * (P[0] - C[0]) + (C[0] - B[0]) * (P[1] - C[1])) / den
                l2 = ((C[1] - A[1]) * (P[0] - C[0]) + (A[0] - C[0]) * (P[1] - C[1])) / den
                l3 = 1.0 - l1 - l2
                q = (pa[0] * l1 + pb[0] * l2 + pc[0] * l3,
                     pa[1] * l1 + pb[1] * l2 + pc[1] * l3,
                     pa[2] * l1 + pb[2] * l2 + pc[2] * l3)
                n = _normalize((na[0] * l1 + nb[0] * l2 + nc[0] * l3,
                                na[1] * l1 + nb[1] * l2 + nc[1] * l3,
                                na[2] * l1 + nb[2] * l2 + nc[2] * l3))
                idx = len(pos2)
                key_idx[k] = idx
                pos2.append(P)
                pos3.append(q)
                nrm3.append(n)
            if not loop or loop[-1] != idx:
                loop.append(idx)
        if len(loop) > 1 and loop[0] == loop[-1]:
            loop.pop()
        if len(loop) < 3:
            continue
        for i in range(1, len(loop) - 1):
            a, b, c = loop[0], loop[i], loop[i + 1]
            if a == b or b == c or a == c:
                continue
            ar = _cross2((pos2[b][0] - pos2[a][0], pos2[b][1] - pos2[a][1]),
                         (pos2[c][0] - pos2[a][0], pos2[c][1] - pos2[a][1]))
            if ar <= qeps * qeps:
                continue
            top.append((a, b, c))
    if not top:
        res.boards -= 1
        return

    nk = len(pos2)
    thick = p["thickness"] + (rng.uniform(0.0, p["height_var"]) if p["height_var"] > 0 else 0.0)
    solid = thick > 0
    mat = rng.randint(1, p["mat_ids"])

    # --- UV de la tabla en su propio eje (la veta sigue la tabla)
    ca, sa = math.cos(-ang), math.sin(-ang)
    offu = rng.uniform(0.0, uvs) if p["uv_offset_u"] else 0.0
    offv = rng.uniform(0.0, uvs) if p["uv_offset_v"] else 0.0
    fu = -1.0 if (p["uv_flip_u"] and rng.random() < 0.5) else 1.0
    fv = -1.0 if (p["uv_flip_v"] and rng.random() < 0.5) else 1.0
    uv = []
    for P in pos2:
        lx, ly = P[0] - center[0], P[1] - center[1]
        lu = lx * ca - ly * sa
        lv = lx * sa + ly * ca
        uv.append(((fu * lu + offu) / uvs, (fv * lv + offv) / uvs))

    vbase = res.num_verts
    mbase = len(res.map_verts) // 3
    # vertices: inferiores (sobre la superficie) y superiores (con grosor)
    for q in pos3:
        res.verts.extend(q)
    if solid:
        tt = math.tan(tilt) if tilt else 0.0
        for P, q, n in zip(pos2, pos3, nrm3):
            h = thick - (_bevel_drop(P, bev) if bev else 0.0)
            if tt:
                # inclinacion: la cara superior gira sobre el eje largo de la tabla
                lv = (P[0] - center[0]) * sa + (P[1] - center[1]) * ca
                h = max(thick * 0.05, h + tt * lv)
            res.verts.extend((q[0] + n[0] * h, q[1] + n[1] * h, q[2] + n[2] * h))
    for u, v in uv:
        res.map_verts.extend((u, v, 0.0))

    B = lambda i: vbase + i
    T = (lambda i: vbase + nk + i) if solid else B
    M = lambda i: mbase + i

    tris = []    # (geo a,b,c), (map a,b,c)
    for a, b, c in top:
        tris.append(((T(a), T(b), T(c)), (M(a), M(b), M(c))))
    if solid:
        for a, b, c in top:
            tris.append(((B(a), B(c), B(b)), (M(a), M(c), M(b))))
        directed = set()
        for a, b, c in top:
            directed.update(((a, b), (b, c), (c, a)))
        mnext = mbase + nk
        for a, b, c in top:
            for i, j in ((a, b), (b, c), (c, a)):
                if (j, i) in directed:
                    continue  # arista interior de la tabla
                # UV del canto: tira pegada al borde
                ua, ub = uv[i], uv[j]
                ex, ey = ub[0] - ua[0], ub[1] - ua[1]
                el = math.hypot(ex, ey) or 1.0
                px, py = ey / el * thick / uvs, -ex / el * thick / uvs
                res.map_verts.extend((ua[0], ua[1], 0.0, ub[0], ub[1], 0.0,
                                      ua[0] + px, ua[1] + py, 0.0, ub[0] + px, ub[1] + py, 0.0))
                mta, mtb, mba, mbb = mnext, mnext + 1, mnext + 2, mnext + 3
                mnext += 4
                tris.append(((B(i), B(j), T(j)), (mba, mbb, mtb)))
                tris.append(((B(i), T(j), T(i)), (mba, mtb, mta)))

    # --- visibilidad de aristas: se ocultan las que separan caras coplanares,
    # asi al convertir a Editable Poly quedan poligonos limpios
    allv = res.verts
    fnorm = []
    for (g, _m) in tris:
        a3 = (allv[3 * g[0]], allv[3 * g[0] + 1], allv[3 * g[0] + 2])
        b3 = (allv[3 * g[1]], allv[3 * g[1] + 1], allv[3 * g[1] + 2])
        c3 = (allv[3 * g[2]], allv[3 * g[2] + 1], allv[3 * g[2] + 2])
        fnorm.append(_normalize(_cross(_sub(b3, a3), _sub(c3, a3))))
    emap = {}
    for fi, (g, _m) in enumerate(tris):
        for e in range(3):
            x, y = g[e], g[(e + 1) % 3]
            k = (x, y) if x < y else (y, x)
            emap.setdefault(k, []).append(fi)
    for fi, (g, m) in enumerate(tris):
        res.faces.extend(g)
        res.map_faces.extend(m)
        res.mat_ids.append(mat)
        for e in range(3):
            x, y = g[e], g[(e + 1) % 3]
            k = (x, y) if x < y else (y, x)
            fl = emap[k]
            vis = 1
            if len(fl) == 2:
                o = fl[0] if fl[1] == fi else fl[1]
                if _dot(fnorm[fi], fnorm[o]) > _COS_FLAT:
                    vis = 0
            res.edge_vis.append(vis)


def to_obj(res, path):
    """Exporta a OBJ (para revisar fuera de 3ds Max)."""
    with open(path, "w") as f:
        for i in range(res.num_verts):
            f.write("v %.6f %.6f %.6f\n" % tuple(res.verts[3 * i:3 * i + 3]))
        nm = len(res.map_verts) // 3
        for i in range(nm):
            f.write("vt %.6f %.6f\n" % tuple(res.map_verts[3 * i:3 * i + 2]))
        for i in range(res.num_faces):
            g = res.faces[3 * i:3 * i + 3]
            m = res.map_faces[3 * i:3 * i + 3]
            f.write("f %d/%d %d/%d %d/%d\n" % (g[0] + 1, m[0] + 1, g[1] + 1, m[1] + 1, g[2] + 1, m[2] + 1))
