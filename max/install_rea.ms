-- Instala el botón "REALIZE" (scene) en 3ds Max.
-- Uso: Scripting > Run Script... > install_rea.ms  (una vez; volver a correrlo actualiza el botón)
-- Luego: Customize > Customize User Interface > Toolbars > categoría "REA" > arrastra "REALIZE".
-- El id interno (REA_Panel, categoría "REA") no cambia, para que los botones ya creados sigan funcionando.

(
    local panelPath = pathConfig.appendPath (getFilenamePath (getThisScriptFilename())) "rea_panel.py"
    panelPath = substituteString panelPath "\\" "/"
    local code = "macroScript REA_Panel category:\"REA\" buttonText:\"REALIZE\" tooltip:\"REALIZE - Render to Photo (scene)\" (\n" + \
                 "    python.ExecuteFile @\"" + panelPath + "\"\n" + \
                 ")\n"
    execute code
    format "REALIZE instalado. Script del panel: %\n" panelPath
    messageBox "REALIZE instalado.\nSi aun no tienes el boton: Customize > Customize User Interface > Toolbars > categoria REA > REALIZE." title:"REALIZE - scene"
)
