-- Instala un botón "REA" en 3ds Max.
-- Uso: Scripting > Run Script... > install_rea.ms  (una sola vez)
-- Luego: Customize > Customize User Interface > Toolbars > categoría "REA" > arrastra "REA Render a Foto".

(
    local panelPath = pathConfig.appendPath (getFilenamePath (getThisScriptFilename())) "rea_panel.py"
    panelPath = substituteString panelPath "\\" "/"
    local code = "macroScript REA_Panel category:\"REA\" buttonText:\"REA\" tooltip:\"REA Render a Foto\" (\n" + \
                 "    python.ExecuteFile @\"" + panelPath + "\"\n" + \
                 ")\n"
    execute code
    format "REA instalado. Script del panel: %\n" panelPath
    messageBox "REA instalado.\nAgrega el boton desde Customize > Customize User Interface > categoria REA." title:"REA"
)
