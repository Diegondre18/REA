-- Tablado 0.5.2 - modificador de pisos para 3ds Max 2021+ (scene)
-- ARCHIVO GENERADO por tools/build_modifier.py: no editar a mano.
-- Se carga al iniciar 3ds Max (install_tablado.ms deja un script de arranque).

global TabladoDir = substituteString (trimRight (getFilenamePath (getSourceFileName())) "\\/") "\\" "/"
global TabladoMsFile = getSourceFileName()
global TabladoPy = undefined
global tabladoStatus = ""
global TabladoVersion = "0.5.2"

-- Puente con Python (se importa una vez por sesion)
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
)

plugin simpleMeshMod Tablado
    name:"Tablado"
    classID:#(0x3a71b0d1, 0x5c2e9f04)
    category:"scene"
    version:1
(
    local dragging = false

    parameters pPattern rollout:rPattern
    (
        pattern type:#integer default:1 ui:ddPattern
        herringBoards type:#integer default:1 ui:spHerringBoards
        chevronAngle type:#float default:45.0 ui:spChevronAngle
        basketBoards type:#integer default:3 ui:spBasketBoards
        hexRadius type:#worldUnits default:15.0 ui:spHexRadius
    )

    parameters pBoard rollout:rBoard
    (
        exactSize type:#boolean default:true ui:cbExactSize
        boardLength type:#worldUnits default:180.0 ui:spBoardLength
        boardWidth type:#worldUnits default:15.0 ui:spBoardWidth
        lengthMin type:#worldUnits default:120.0 ui:spLengthMin
        lengthSpread type:#float default:0.5 ui:spLengthSpread
        widthMin type:#worldUnits default:10.0 ui:spWidthMin
        widthSpread type:#float default:0.5 ui:spWidthSpread
        gapLength type:#worldUnits default:0.2 ui:spGapLength
        gapWidth type:#worldUnits default:0.2 ui:spGapWidth
        rowOffMin type:#float default:20.0 ui:spRowOffMin
        rowOffMax type:#float default:80.0 ui:spRowOffMax
        doExtrude type:#boolean default:true ui:cbDoExtrude
        thickness type:#worldUnits default:2.0 ui:spThickness
        doBevel type:#boolean default:false ui:cbDoBevel
        bevelH type:#worldUnits default:0.3 ui:spBevelH
        bevelOutline type:#worldUnits default:0.0 ui:spBevelOutline
        bevelSegs type:#integer default:1 ui:spBevelSegs
        bevelEdges type:#integer default:1 ui:ddBevelEdges
    )

    parameters pVar rollout:rVar
    (
        rotMax type:#float default:0.0 ui:spRotMax
        rotMin type:#float default:0.0 ui:spRotMin
        rotSpread type:#float default:0.5 ui:spRotSpread
        shiftXMax type:#worldUnits default:0.0 ui:spShiftXMax
        shiftXMin type:#worldUnits default:0.0 ui:spShiftXMin
        shiftXSpread type:#float default:0.5 ui:spShiftXSpread
        shiftYMax type:#worldUnits default:0.0 ui:spShiftYMax
        shiftYMin type:#worldUnits default:0.0 ui:spShiftYMin
        shiftYSpread type:#float default:0.5 ui:spShiftYSpread
        tiltMax type:#float default:0.0 ui:spTiltMax
        tiltMin type:#float default:0.0 ui:spTiltMin
        tiltSpread type:#float default:0.5 ui:spTiltSpread
        heightVar type:#worldUnits default:0.0 ui:spHeightVar
        matIds type:#integer default:1 ui:spMatIds
    )

    parameters pGeneral rollout:rGeneral
    (
        patternScale type:#float default:100.0 ui:spPatternScale
        direction type:#float default:0.0 ui:spDirection
        boardSeed type:#integer default:12345 ui:spBoardSeed
        offsetX type:#worldUnits default:0.0 ui:spOffsetX
        offsetY type:#worldUnits default:0.0 ui:spOffsetY
        splitAngle type:#float default:60.0 ui:spSplitAngle
        flipSide type:#boolean default:false ui:cbFlipSide
    )

    parameters pUV rollout:rUV
    (
        uvChannel type:#integer default:1 ui:spUvChannel
        uvSize type:#worldUnits default:200.0 ui:spUvSize
        flipU type:#boolean default:true ui:cbFlipU
        flipV type:#boolean default:true ui:cbFlipV
        offU type:#boolean default:true ui:cbOffU
        offV type:#boolean default:true ui:cbOffV
    )

    parameters pWarn rollout:rWarn
    (
        maxBoards type:#integer default:20000 ui:spMaxBoards
    )

    parameters pUpdate rollout:rUpdate
    (
        updateMode type:#integer default:1 ui:rbUpdateMode
        rev type:#integer default:0
        manualRev type:#integer default:0
    )

    rollout rPattern "Floor Pattern"
    (
        dropdownlist ddPattern "" items:#("Standard", "Herringbone", "Chevron", "Basket Weave", "Hexagon") width:150 align:#center
        group "Pattern options"
        (
        spinner spHerringBoards "Parallel Boards" type:#integer range:[1,10,1] fieldwidth:62 align:#right
        spinner spChevronAngle "Chevron Angle" type:#float range:[5.0,80.0,45.0] fieldwidth:62 align:#right
        spinner spBasketBoards "Sub Boards" type:#integer range:[1,20,3] fieldwidth:62 align:#right
        spinner spHexRadius "Hex Radius" type:#worldunits range:[0.001,1000000.0,15.0] fieldwidth:62 align:#right
        )

        fn refresh =
        (
            local pt = pattern
            spHerringBoards.enabled = (pt == 2)
            spChevronAngle.enabled = (pt == 3)
            spBasketBoards.enabled = (pt == 4)
            spHexRadius.enabled = (pt == 5)
            try (rBoard.refresh()) catch ()
        )
        on rPattern open do refresh()
        on ddPattern selected i do refresh()
        on spHerringBoards changed val inSpin do (dragging = inSpin)
        on spHerringBoards buttonup do (dragging = false; rev += 1)
        on spChevronAngle changed val inSpin do (dragging = inSpin)
        on spChevronAngle buttonup do (dragging = false; rev += 1)
        on spBasketBoards changed val inSpin do (dragging = inSpin)
        on spBasketBoards buttonup do (dragging = false; rev += 1)
        on spHexRadius changed val inSpin do (dragging = inSpin)
        on spHexRadius buttonup do (dragging = false; rev += 1)
    )

    rollout rWarn "Warnings"
    (
        spinner spMaxBoards "Max Boards" type:#integer range:[1,10000000,20000] fieldwidth:62 align:#right

        fn refresh =
        (
            ok
        )
        on rWarn open do refresh()
        on spMaxBoards changed val inSpin do (dragging = inSpin)
        on spMaxBoards buttonup do (dragging = false; rev += 1)
    )

    rollout rAbout "About"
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
    )

    rollout rUpdate "Update"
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


    rollout rUV "UV Settings"
    (
        spinner spUvChannel "UV Channel" type:#integer range:[1,99,1] fieldwidth:62 align:#right
        spinner spUvSize "Map Size" type:#worldunits range:[0.001,1000000.0,200.0] fieldwidth:62 align:#right
        checkbox cbFlipU "Random Flip Mapping U" align:#left
        checkbox cbFlipV "Random Flip Mapping V" align:#left
        checkbox cbOffU "Random Offset U" align:#left
        checkbox cbOffV "Random Offset V" align:#left

        fn refresh =
        (
            ok
        )
        on rUV open do refresh()
        on cbFlipU changed state do refresh()
        on cbFlipV changed state do refresh()
        on cbOffU changed state do refresh()
        on cbOffV changed state do refresh()
        on spUvChannel changed val inSpin do (dragging = inSpin)
        on spUvChannel buttonup do (dragging = false; rev += 1)
        on spUvSize changed val inSpin do (dragging = inSpin)
        on spUvSize buttonup do (dragging = false; rev += 1)
    )

    rollout rVar "Variation Per Board"
    (
        spinner spRotMax "Max Rotation" type:#float range:[0.0,45.0,0.0] fieldwidth:62 align:#right
        spinner spRotMin "Min Rotation" type:#float range:[0.0,45.0,0.0] fieldwidth:62 align:#right
        spinner spRotSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        label sep1 "" height:4
        spinner spShiftXMax "Max Offset X" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spShiftXMin "Min Offset X" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spShiftXSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        label sep2 "" height:4
        spinner spShiftYMax "Max Offset Y" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spShiftYMin "Min Offset Y" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spShiftYSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        label sep3 "" height:4
        spinner spTiltMax "Max Tilt" type:#float range:[0.0,30.0,0.0] fieldwidth:62 align:#right
        spinner spTiltMin "Min Tilt" type:#float range:[0.0,30.0,0.0] fieldwidth:62 align:#right
        spinner spTiltSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        label sep4 "" height:4
        spinner spHeightVar "Height Var" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spMatIds "Material IDs" type:#integer range:[1,999,1] fieldwidth:62 align:#right

        fn refresh =
        (
            ok
        )
        on rVar open do refresh()
        on spRotMax changed val inSpin do (dragging = inSpin)
        on spRotMax buttonup do (dragging = false; rev += 1)
        on spRotMin changed val inSpin do (dragging = inSpin)
        on spRotMin buttonup do (dragging = false; rev += 1)
        on spRotSpread changed val inSpin do (dragging = inSpin)
        on spRotSpread buttonup do (dragging = false; rev += 1)
        on spShiftXMax changed val inSpin do (dragging = inSpin)
        on spShiftXMax buttonup do (dragging = false; rev += 1)
        on spShiftXMin changed val inSpin do (dragging = inSpin)
        on spShiftXMin buttonup do (dragging = false; rev += 1)
        on spShiftXSpread changed val inSpin do (dragging = inSpin)
        on spShiftXSpread buttonup do (dragging = false; rev += 1)
        on spShiftYMax changed val inSpin do (dragging = inSpin)
        on spShiftYMax buttonup do (dragging = false; rev += 1)
        on spShiftYMin changed val inSpin do (dragging = inSpin)
        on spShiftYMin buttonup do (dragging = false; rev += 1)
        on spShiftYSpread changed val inSpin do (dragging = inSpin)
        on spShiftYSpread buttonup do (dragging = false; rev += 1)
        on spTiltMax changed val inSpin do (dragging = inSpin)
        on spTiltMax buttonup do (dragging = false; rev += 1)
        on spTiltMin changed val inSpin do (dragging = inSpin)
        on spTiltMin buttonup do (dragging = false; rev += 1)
        on spTiltSpread changed val inSpin do (dragging = inSpin)
        on spTiltSpread buttonup do (dragging = false; rev += 1)
        on spHeightVar changed val inSpin do (dragging = inSpin)
        on spHeightVar buttonup do (dragging = false; rev += 1)
        on spMatIds changed val inSpin do (dragging = inSpin)
        on spMatIds buttonup do (dragging = false; rev += 1)
    )

    rollout rGeneral "General"
    (
        spinner spPatternScale "Scale %" type:#float range:[1.0,10000.0,100.0] fieldwidth:62 align:#right
        spinner spDirection "Direction" type:#float range:[-360.0,360.0,0.0] fieldwidth:62 align:#right
        spinner spBoardSeed "Seed" type:#integer range:[0,2147483647,12345] fieldwidth:62 align:#right
        spinner spOffsetX "Offset X" type:#worldunits range:[-1000000.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spOffsetY "Offset Y" type:#worldunits range:[-1000000.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spSplitAngle "Split Angle" type:#float range:[1.0,179.0,60.0] fieldwidth:62 align:#right
        checkbox cbFlipSide "Flip side" align:#left

        fn refresh =
        (
            ok
        )
        on rGeneral open do refresh()
        on cbFlipSide changed state do refresh()
        on spPatternScale changed val inSpin do (dragging = inSpin)
        on spPatternScale buttonup do (dragging = false; rev += 1)
        on spDirection changed val inSpin do (dragging = inSpin)
        on spDirection buttonup do (dragging = false; rev += 1)
        on spBoardSeed changed val inSpin do (dragging = inSpin)
        on spBoardSeed buttonup do (dragging = false; rev += 1)
        on spOffsetX changed val inSpin do (dragging = inSpin)
        on spOffsetX buttonup do (dragging = false; rev += 1)
        on spOffsetY changed val inSpin do (dragging = inSpin)
        on spOffsetY buttonup do (dragging = false; rev += 1)
        on spSplitAngle changed val inSpin do (dragging = inSpin)
        on spSplitAngle buttonup do (dragging = false; rev += 1)
    )

    rollout rBoard "Board Size"
    (
        group "Exact size"
        (
        checkbox cbExactSize "Use exact size (no random)" align:#left
        spinner spBoardLength "Length" type:#worldunits range:[0.001,1000000.0,180.0] fieldwidth:62 align:#right
        spinner spBoardWidth "Width" type:#worldunits range:[0.001,1000000.0,15.0] fieldwidth:62 align:#right
        )
        group "Random range"
        (
        spinner spLengthMin "Min Length" type:#worldunits range:[0.0,1000000.0,120.0] fieldwidth:62 align:#right
        spinner spLengthSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        spinner spWidthMin "Min Width" type:#worldunits range:[0.0,1000000.0,10.0] fieldwidth:62 align:#right
        spinner spWidthSpread "Spread" type:#float range:[0.0,1.0,0.5] fieldwidth:62 align:#right
        )
        group "Grout and rows"
        (
        spinner spGapLength "Grout Len" type:#worldunits range:[0.0,1000000.0,0.2] fieldwidth:62 align:#right
        spinner spGapWidth "Grout Wid" type:#worldunits range:[0.0,1000000.0,0.2] fieldwidth:62 align:#right
        spinner spRowOffMin "Min Offset %" type:#float range:[0.0,100.0,20.0] fieldwidth:62 align:#right
        spinner spRowOffMax "Max Offset %" type:#float range:[0.0,100.0,80.0] fieldwidth:62 align:#right
        )
        group "Thickness and bevel"
        (
        checkbox cbDoExtrude "Extrude" align:#left
        spinner spThickness "Height" type:#worldunits range:[0.0,1000000.0,2.0] fieldwidth:62 align:#right
        checkbox cbDoBevel "Bevel" align:#left
        spinner spBevelH "Bevel Height" type:#worldunits range:[0.0,1000000.0,0.3] fieldwidth:62 align:#right
        spinner spBevelOutline "Outline (0 = H)" type:#worldunits range:[0.0,1000000.0,0.0] fieldwidth:62 align:#right
        spinner spBevelSegs "Segments" type:#integer range:[1,8,1] fieldwidth:62 align:#right
        dropdownlist ddBevelEdges "Bevel Edges" items:#("All edges", "Long edges only") width:150 align:#center
        )

        fn refresh =
        (
            local pt = pattern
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
            cbDoBevel.enabled = doExtrude
        )
        on rBoard open do refresh()
        on cbExactSize changed state do refresh()
        on cbDoExtrude changed state do refresh()
        on cbDoBevel changed state do refresh()
        on ddBevelEdges selected i do refresh()
        on spBoardLength changed val inSpin do (dragging = inSpin)
        on spBoardLength buttonup do (dragging = false; rev += 1)
        on spBoardWidth changed val inSpin do (dragging = inSpin)
        on spBoardWidth buttonup do (dragging = false; rev += 1)
        on spLengthMin changed val inSpin do (dragging = inSpin)
        on spLengthMin buttonup do (dragging = false; rev += 1)
        on spLengthSpread changed val inSpin do (dragging = inSpin)
        on spLengthSpread buttonup do (dragging = false; rev += 1)
        on spWidthMin changed val inSpin do (dragging = inSpin)
        on spWidthMin buttonup do (dragging = false; rev += 1)
        on spWidthSpread changed val inSpin do (dragging = inSpin)
        on spWidthSpread buttonup do (dragging = false; rev += 1)
        on spGapLength changed val inSpin do (dragging = inSpin)
        on spGapLength buttonup do (dragging = false; rev += 1)
        on spGapWidth changed val inSpin do (dragging = inSpin)
        on spGapWidth buttonup do (dragging = false; rev += 1)
        on spRowOffMin changed val inSpin do (dragging = inSpin)
        on spRowOffMin buttonup do (dragging = false; rev += 1)
        on spRowOffMax changed val inSpin do (dragging = inSpin)
        on spRowOffMax buttonup do (dragging = false; rev += 1)
        on spThickness changed val inSpin do (dragging = inSpin)
        on spThickness buttonup do (dragging = false; rev += 1)
        on spBevelH changed val inSpin do (dragging = inSpin)
        on spBevelH buttonup do (dragging = false; rev += 1)
        on spBevelOutline changed val inSpin do (dragging = inSpin)
        on spBevelOutline buttonup do (dragging = false; rev += 1)
        on spBevelSegs changed val inSpin do (dragging = inSpin)
        on spBevelSegs buttonup do (dragging = false; rev += 1)
    )

    on create do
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
    )
)
