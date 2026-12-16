-- Instala Tablado como MODIFICADOR en 3ds Max 2021+ (mismo metodo que REALIZE:
-- carpeta clonada con git, se actualiza con el boton "Update plugin").
-- Uso: Scripting > Run Script... > install_tablado.ms (una vez; volver a correrlo no hace dano).
(
    local dir = getFilenamePath (getThisScriptFilename())
    local ms = pathConfig.appendPath dir "tablado_modifier.ms"
    if not (doesFileExist ms) then
    (
        messageBox ("No encuentro tablado_modifier.ms en:\n" + dir) title:"Tablado"
    )
    else
    (
        -- cerrar la ventana vieja de Tablado si estaba abierta
        try (python.Execute "import builtins\nd = getattr(builtins, '_tablado_dialog', None)\nif d is not None:\n    try:\n        d.close()\n    except Exception:\n        pass\n    builtins._tablado_dialog = None") catch ()

        fileIn ms

        -- script de arranque: el modificador se carga en cada sesion de 3ds Max
        local startup = pathConfig.appendPath (getDir #userStartupScripts) "tablado_load.ms"
        local q = "\""
        local fs = createFile startup
        format "%\n" "-- Tablado: carga el modificador al iniciar 3ds Max (lo escribe install_tablado.ms)" to:fs
        format "%\n" "(" to:fs
        format "%\n" ("    local f = @" + q + ms + q) to:fs
        format "%\n" "    if doesFileExist f do fileIn f" to:fs
        format "%\n" ")" to:fs
        close fs

        -- boton de la barra: agrega el modificador a la seleccion
        local code = "macroScript Tablado_Panel category:\"Tablado\" buttonText:\"Tablado\" tooltip:\"Add the Tablado floor modifier\" (\n" + \
                     "    on isEnabled return selection.count > 0\n" + \
                     "    on execute do (\n" + \
                     "        max modify mode\n" + \
                     "        modPanel.addModToSelection (Tablado()) ui:on\n" + \
                     "    )\n" + \
                     ")\n"
        execute code

        format "Tablado instalado. Modificador: %\n" ms
        messageBox ("Tablado is now a MODIFIER.\n\nSelect a surface and add 'Tablado' from the Modifier List, " + \
                    "or use the Tablado toolbar button (Customize > Customize User Interface > Toolbars > Tablado).\n\n" + \
                    "It loads automatically every time 3ds Max starts.") title:"Tablado"
    )
)
