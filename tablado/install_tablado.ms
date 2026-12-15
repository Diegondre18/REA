-- Instala el boton "Tablado" en 3ds Max (mismo metodo que REALIZE).
-- Uso: Scripting > Run Script... > install_tablado.ms  (una vez; volver a correrlo actualiza el boton)
-- Luego: Customize > Customize User Interface > Toolbars > categoria "Tablado" > arrastra "Tablado".
(
    local panelPath = pathConfig.appendPath (getFilenamePath (getThisScriptFilename())) "tablado_panel.py"
    panelPath = substituteString panelPath "\\" "/"
    local code = "macroScript Tablado_Panel category:\"Tablado\" buttonText:\"Tablado\" tooltip:\"Tablado - pisos sobre superficies planas y curvas\" (\n" + \
                 "    python.ExecuteFile @\"" + panelPath + "\"\n" + \
                 ")\n"
    execute code
    format "Tablado instalado. Script del panel: %\n" panelPath
    messageBox "Tablado instalado.\nPara el boton: Customize > Customize User Interface > Toolbars > categoria Tablado > Tablado." title:"Tablado"
    macros.run "Tablado" "Tablado_Panel"
)
