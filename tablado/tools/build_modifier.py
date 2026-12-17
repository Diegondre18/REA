# -*- coding: utf-8 -*-
"""Genera tablado_modifier.ms (el modificador de 3ds Max) a partir de una
tabla de parametros, para no escribir a mano decenas de spinners iguales.

    python3 tools/build_modifier.py
"""
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)
import tablado_core as core  # noqa: E402

# Cada rollout: (id, titulo, bloque de parametros, filas)
# Fila: ("spin", nombre, etiqueta, tipo, defecto, min, max, escala_cm)
#       ("check", nombre, etiqueta, defecto)
#       ("ddl", nombre, etiqueta, items, defecto)
#       ("radio", nombre, labels, defecto)
#       ("group", titulo) / ("endgroup",) / ("raw", "maxscript")
# tipo: "wu" (medida, se convierte desde cm al crear), "float", "int"
ROLLOUTS = [
    ("rPattern", "Floor Pattern", "pPattern", [
        ("ddl", "pattern", "Floor Pattern", ["Standard", "Herringbone", "Chevron", "Basket Weave", "Hexagon"], 1),
        ("group", "Pattern options"),
        ("spin", "herringBoards", "Parallel Boards", "int", 1, 1, 10),
        ("spin", "chevronAngle", "Chevron Angle", "float", 45.0, 5.0, 80.0),
        ("spin", "basketBoards", "Sub Boards", "int", 3, 1, 20),
        ("spin", "hexRadius", "Hex Radius", "wu", 15.0, 0.001, 1e6),
        ("endgroup",),
    ]),
    ("rBoard", "Board Size", "pBoard", [
        ("group", "Exact size"),
        ("check", "exactSize", "Use exact size (no random)", True),
        ("spin", "boardLength", "Length", "wu", 180.0, 0.001, 1e6),
        ("spin", "boardWidth", "Width", "wu", 15.0, 0.001, 1e6),
        ("endgroup",),
        ("group", "Random range"),
        ("spin", "lengthMin", "Min Length", "wu", 120.0, 0.0, 1e6),
        ("spin", "lengthSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("spin", "widthMin", "Min Width", "wu", 10.0, 0.0, 1e6),
        ("spin", "widthSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("endgroup",),
        ("group", "Grout and rows"),
        ("spin", "gapLength", "Grout Len", "wu", 0.2, 0.0, 1e6),
        ("spin", "gapWidth", "Grout Wid", "wu", 0.2, 0.0, 1e6),
        ("spin", "rowOffMin", "Min Offset %", "float", 20.0, 0.0, 100.0),
        ("spin", "rowOffMax", "Max Offset %", "float", 80.0, 0.0, 100.0),
        ("endgroup",),
        ("group", "Thickness and bevel"),
        ("check", "doExtrude", "Extrude", True),
        ("spin", "thickness", "Height", "wu", 2.0, 0.0, 1e6),
        ("check", "doBevel", "Bevel", False),
        ("spin", "bevelH", "Bevel Height", "wu", 0.3, 0.0, 1e6),
        ("spin", "bevelOutline", "Outline (0 = H)", "wu", 0.0, 0.0, 1e6),
        ("spin", "bevelSegs", "Segments", "int", 1, 1, 8),
        ("ddl", "bevelEdges", "Bevel Edges", ["All edges", "Long edges only"], 1),
        ("endgroup",),
    ]),
    ("rVar", "Variation Per Board", "pVar", [
        ("spin", "rotMax", "Max Rotation", "float", 0.0, 0.0, 45.0),
        ("spin", "rotMin", "Min Rotation", "float", 0.0, 0.0, 45.0),
        ("spin", "rotSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("raw", "        label sep1 \"\" height:4"),
        ("spin", "shiftXMax", "Max Offset X", "wu", 0.0, 0.0, 1e6),
        ("spin", "shiftXMin", "Min Offset X", "wu", 0.0, 0.0, 1e6),
        ("spin", "shiftXSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("raw", "        label sep2 \"\" height:4"),
        ("spin", "shiftYMax", "Max Offset Y", "wu", 0.0, 0.0, 1e6),
        ("spin", "shiftYMin", "Min Offset Y", "wu", 0.0, 0.0, 1e6),
        ("spin", "shiftYSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("raw", "        label sep3 \"\" height:4"),
        ("spin", "tiltMax", "Max Tilt", "float", 0.0, 0.0, 30.0),
        ("spin", "tiltMin", "Min Tilt", "float", 0.0, 0.0, 30.0),
        ("spin", "tiltSpread", "Spread", "float", 0.5, 0.0, 1.0),
        ("raw", "        label sep4 \"\" height:4"),
        ("spin", "heightVar", "Height Var", "wu", 0.0, 0.0, 1e6),
        ("spin", "matIds", "Material IDs", "int", 1, 1, 999),
    ]),
    ("rGeneral", "General", "pGeneral", [
        ("spin", "patternScale", "Scale %", "float", 100.0, 1.0, 10000.0),
        ("spin", "direction", "Direction", "float", 0.0, -360.0, 360.0),
        ("spin", "boardSeed", "Seed", "int", 12345, 0, 2147483647),
        ("spin", "offsetX", "Offset X", "wu", 0.0, -1e6, 1e6),
        ("spin", "offsetY", "Offset Y", "wu", 0.0, -1e6, 1e6),
        ("spin", "splitAngle", "Split Angle", "float", 60.0, 1.0, 179.0),
        ("check", "flipSide", "Flip side", False),
    ]),
    ("rUV", "UV Settings", "pUV", [
        ("spin", "uvChannel", "UV Channel", "int", 1, 1, 99),
        ("spin", "uvSize", "Map Size", "wu", 200.0, 0.001, 1e6),
        ("check", "flipU", "Random Flip Mapping U", True),
        ("check", "flipV", "Random Flip Mapping V", True),
        ("check", "offU", "Random Offset U", True),
        ("check", "offV", "Random Offset V", True),
    ]),
    ("rWarn", "Warnings", "pWarn", [
        ("spin", "maxBoards", "Max Boards", "int", 20000, 1, 10000000),
    ]),
]

# Orden en el panel Modify (de arriba a abajo)
PANEL_ORDER = ["rPattern", "rBoard", "rGeneral", "rVar", "rUV", "rUpdate", "rAbout", "rWarn"]

UI_ID = {"spin": "sp", "check": "cb", "ddl": "dd", "radio": "rb"}


def ui_name(kind, name):
    return UI_ID[kind] + name[0].upper() + name[1:]


def mxs_val(v):
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, float):
        return repr(v)
    return str(v)


def param_line(row):
    if row[0] in ("group", "endgroup", "raw"):
        return None
    kind, name = row[0], row[1]
    if kind == "spin":
        t = {"wu": "#worldUnits", "float": "#float", "int": "#integer"}[row[3]]
        d = row[4]
        return "        %s type:%s default:%s ui:%s" % (name, t, mxs_val(float(d) if row[3] != "int" else int(d)),
                                                         ui_name(kind, name))
    if kind == "check":
        return "        %s type:#boolean default:%s ui:%s" % (name, mxs_val(row[3]), ui_name(kind, name))
    if kind == "ddl":
        return "        %s type:#integer default:%d ui:%s" % (name, row[4], ui_name(kind, name))
    if kind == "radio":
        return "        %s type:#integer default:%d ui:%s" % (name, row[3], ui_name(kind, name))
    return None


def ui_line(row):
    kind = row[0]
    if kind == "spin":
        _, name, label, t, d, lo, hi = row
        typ = {"wu": "#worldunits", "float": "#float", "int": "#integer"}[t]
        return "        spinner %s \"%s\" type:%s range:[%s,%s,%s] fieldwidth:62 align:#right" % (
            ui_name(kind, name), label, typ, mxs_val(lo), mxs_val(hi), mxs_val(d))
    if kind == "check":
        return "        checkbox %s \"%s\" align:#left" % (ui_name(kind, row[1]), row[2])
    if kind == "ddl":
        items = "#(" + ", ".join('"%s"' % i for i in row[3]) + ")"
        if row[2] == "Floor Pattern":
            return "        dropdownlist %s \"\" items:%s width:150 align:#center" % (ui_name(kind, row[1]), items)
        return "        dropdownlist %s \"%s\" items:%s width:150 align:#center" % (ui_name(kind, row[1]), row[2], items)
    if kind == "radio":
        labels = "#(" + ", ".join('"%s"' % i for i in row[2]) + ")"
        return "        radiobuttons %s labels:%s align:#left" % (ui_name(kind, row[1]), labels)
    if kind == "group":
        return "        group \"%s\"\n        (" % row[1]
    if kind == "endgroup":
        return "        )"
    if kind == "raw":
        return row[1]
    raise ValueError(kind)


def handlers(rows):
    """Arrastrar un spinner = vista previa rapida; soltar = version completa."""
    out = []
    for row in rows:
        if row[0] == "spin":
            sp = ui_name("spin", row[1])
            out.append("        on %s changed val inSpin do (dragging = inSpin)" % sp)
            out.append("        on %s buttonup do (dragging = false; rev += 1)" % sp)
    return out


ENABLE = {
    # rollout: maxscript de su funcion refresh (controles de ese rollout)
    "rPattern": """            local pt = pattern
            spHerringBoards.enabled = (pt == 2)
            spChevronAngle.enabled = (pt == 3)
            spBasketBoards.enabled = (pt == 4)
            spHexRadius.enabled = (pt == 5)
            try (rBoard.refresh()) catch ()""",
    "rBoard": """            local pt = pattern
            local std = (pt == 1)
            local rnd = std and (not exactSize)
            spBoardLength.enabled = (pt != 5)
            spBoardWidth.enabled = (pt == 1 or pt == 2 or pt == 3)
            spLengthMin.enabled = rnd
            spLengthSpread.enabled = rnd
            spWidthMin.enabled = rnd
            spWidthSpread.enabled = rnd
            spRowOffMin.enabled = std
            spRowOffMax.enabled = std
            spGapLength.enabled = (pt != 5)
            spThickness.enabled = doExtrude
            spBevelH.enabled = doBevel and doExtrude
            spBevelOutline.enabled = doBevel and doExtrude
            spBevelSegs.enabled = doBevel and doExtrude
            ddBevelEdges.enabled = doBevel and doExtrude
            cbDoBevel.enabled = doExtrude""",
}


def build():
    lines = []
    w = lines.append
    w("-- Tablado %s - modificador de pisos para 3ds Max 2021+ (scene)" % core.__version__)
    w("-- ARCHIVO GENERADO por tools/build_modifier.py: no editar a mano.")
    w("-- Se carga al iniciar 3ds Max (install_tablado.ms deja un script de arranque).")
    w("")
    w("global TabladoDir = substituteString (trimRight (getFilenamePath (getSourceFileName())) \"\\\\/\") \"\\\\\" \"/\"")
    w("global TabladoMsFile = getSourceFileName()")
    w("global TabladoPy = undefined")
    w("global tabladoStatus = \"\"")
    w("global TabladoVersion = \"%s\"" % core.__version__)
    w("")
    w(HELPERS)
    w("")
    w("plugin simpleMeshMod Tablado")
    w("    name:\"Tablado\"")
    w("    classID:#(0x3a71b0d1, 0x5c2e9f04)")
    w("    category:\"scene\"")
    w("    version:1")
    w("(")
    w("    local dragging = false")
    w("")
    # parametros
    for rid, title, pid, rows in ROLLOUTS:
        w("    parameters %s rollout:%s" % (pid, rid))
        w("    (")
        for row in rows:
            pl = param_line(row)
            if pl:
                w(pl)
        w("    )")
        w("")
    w("    parameters pUpdate rollout:rUpdate")
    w("    (")
    w("        updateMode type:#integer default:1 ui:rbUpdateMode")
    w("        rev type:#integer default:0")
    w("        manualRev type:#integer default:0")
    w("    )")
    w("")
    # rollouts: 3ds Max muestra el primero arriba y los demas en orden INVERSO
    # al de definicion; se definen en el orden que da PANEL_ORDER en el panel.
    by_id = dict((r[0], r) for r in ROLLOUTS)
    for rid in [PANEL_ORDER[0]] + PANEL_ORDER[:0:-1]:
        if rid == "rUpdate":
            w(UPDATE_ROLLOUT)
            w("")
            continue
        if rid == "rAbout":
            w(ABOUT_ROLLOUT)
            w("")
            continue
        rid, title, pid, rows = by_id[rid]
        w("    rollout %s \"%s\"" % (rid, title))
        w("    (")
        for row in rows:
            w(ui_line(row))
        w("")
        w("        fn refresh =")
        w("        (")
        w(ENABLE.get(rid, "            ok"))
        w("        )")
        w("        on %s open do refresh()" % rid)
        for row in rows:
            if row[0] == "check":
                w("        on %s changed state do refresh()" % ui_name("check", row[1]))
            if row[0] == "ddl":
                w("        on %s selected i do refresh()" % ui_name("ddl", row[1]))
        for h in handlers(rows):
            w(h)
        w("    )")
        w("")
    w(BODY)
    w(")")
    text = "\n".join(lines) + "\n"
    return text.replace("\n", "\r\n")


HELPERS = r'''-- Puente con Python (se importa una vez por sesion)
fn tabladoBridge =
(
    if TabladoPy == undefined do
    (
        python.Execute ("import sys\nd = r'" + TabladoDir + "'\nif d not in sys.path: sys.path.insert(0, d)")
        TabladoPy = python.import "tablado_bridge"
    )
    TabladoPy
)

-- Malla de entrada -> listas planas (base 0)
fn tabladoMeshArrays m =
(
    local vs = #()
    local fs = #()
    vs.count = m.numverts * 3
    fs.count = m.numfaces * 3
    for i = 1 to m.numverts do
    (
        local p = getVert m i
        vs[3*i-2] = p.x; vs[3*i-1] = p.y; vs[3*i] = p.z
    )
    for i = 1 to m.numfaces do
    (
        local f = getFace m i
        fs[3*i-2] = (f.x as integer) - 1; fs[3*i-1] = (f.y as integer) - 1; fs[3*i] = (f.z as integer) - 1
    )
    #(vs, fs)
)

-- Escala del nodo y vertical de la escena vista desde el objeto
fn tabladoFrame nd =
(
    if nd == undefined then #(1.0, 1.0, 1.0, 0.0, 0.0, 1.0) else
    (
        local t = nd.objectTransform
        local s = t.scalepart
        local inv = inverse t
        local up = ([0,0,1] * inv) - ([0,0,0] * inv)
        up = normalize [up.x * s.x, up.y * s.y, up.z * s.z]
        #(s.x, s.y, s.z, up.x, up.y, up.z)
    )
)

-- Escribe el piso DENTRO de la malla m (la del modificador), como en el
-- ejemplo oficial de simpleMeshMod. hid = aristas a ocultar (cara*3+arista, base 0)
fn tabladoMakeMesh m vf ff hid mids mvf mff chan =
(
    local nv = vf.count / 3
    local nf = ff.count / 3
    local verts = for i = 1 to nv collect [vf[3*i-2], vf[3*i-1], vf[3*i]]
    local faces = for i = 1 to nf collect [ff[3*i-2] + 1, ff[3*i-1] + 1, ff[3*i] + 1]
    setMesh m vertices:verts faces:faces
    for i = 1 to nf do setFaceMatID m i mids[i]
    for k in hid do
    (
        local f = k / 3
        setEdgeVis m (f + 1) (k - f * 3 + 1) false
    )
    local nmv = mvf.count / 3
    if nmv > 0 do
    (
        meshop.setMapSupport m chan true
        meshop.setNumMapVerts m chan nmv
        meshop.setNumMapFaces m chan nf
        for i = 1 to nmv do meshop.setMapVert m chan i [mvf[3*i-2], mvf[3*i-1], mvf[3*i]]
        for i = 1 to nf do meshop.setMapFace m chan i [mff[3*i-2] + 1, mff[3*i-1] + 1, mff[3*i] + 1]
    )
    if nf > 0 do meshop.autoSmooth m #{1..nf} 35.0
    true
)'''

UPDATE_ROLLOUT = r'''    rollout rUpdate "Update"
    (
        radiobuttons rbUpdateMode labels:#("Always", "Manually") align:#left
        button btUpdate "Update" width:150 align:#center
        label lbStatus "" align:#left width:170 height:44
        on btUpdate pressed do
        (
            try ((tabladoBridge()).forget this) catch ()
            manualRev += 1
            rev += 1
        )
        on rUpdate open do lbStatus.text = tabladoStatus
    )
'''

ABOUT_ROLLOUT = r'''    rollout rAbout "About"
    (
        label lbName "TABLADO" align:#center
        label lbVer "" align:#center
        label lbStudio "@scene.arch  -  scenearch.com" align:#center
        button btUpdatePlugin "Update plugin" width:150 align:#center
        label lbUpd "" align:#left width:170 height:44
        on rAbout open do lbVer.text = ("v" + TabladoVersion)
        on btUpdatePlugin pressed do
        (
            lbUpd.text = "Checking for updates..."
            local msg = "Could not run the update."
            try (msg = (tabladoBridge()).update_plugin()) catch (msg = getCurrentException())
            lbUpd.text = msg
        )
    )'''

BODY = r'''    on create do
    (
        -- las medidas por defecto se dan en cm y se pasan a las unidades de la escena
        local k = units.decodeValue "1cm"
        hexRadius = 15.0 * k
        boardLength = 180.0 * k
        boardWidth = 15.0 * k
        lengthMin = 120.0 * k
        widthMin = 10.0 * k
        gapLength = 0.2 * k
        gapWidth = 0.2 * k
        thickness = 2.0 * k
        bevelH = 0.3 * k
        bevelOutline = 0.0
        shiftXMax = 0.0
        shiftXMin = 0.0
        shiftYMax = 0.0
        shiftYMin = 0.0
        heightVar = 0.0
        offsetX = 0.0
        offsetY = 0.0
        uvSize = 200.0 * k
    )

    on modifyMesh do
    (
        -- el puente escribe las tablas dentro de 'mesh'; si algo falla, la
        -- malla queda como llego y el motivo va al Listener y a rollout Update
        try
        (
            (tabladoBridge()).modify mesh this owningNode dragging
        )
        catch
        (
            tabladoStatus = getCurrentException()
            format "Tablado: %\n" tabladoStatus
        )
        try (rUpdate.lbStatus.text = tabladoStatus) catch ()
    )'''


if __name__ == "__main__":
    text = build()
    path = os.path.join(ROOT, "tablado_modifier.ms")
    with open(path, "w", newline="") as f:
        f.write(text)
    # comprobacion basica: parentesis balanceados fuera de cadenas
    body = re.sub(r'"(\\.|[^"\\])*"', '""', text)
    body = re.sub(r"--[^\r\n]*", "", body)
    assert body.count("(") == body.count(")"), (body.count("("), body.count(")"))
    print("ok: %s (%d lineas)" % (path, text.count("\n")))
