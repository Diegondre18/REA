-- Instalador de Tablado para 3ds Max 2021+
-- Arrastra este archivo al viewport de 3ds Max (o Scripting > Run Script).
(
    local src = getFilenamePath (getSourceFileName())
    local dst = (getDir #userScripts) + "\\Tablado\\"
    makeDir dst all:true
    local ok = true
    for f in #("tablado_core.py", "tablado_max.py", "tablado_run.py", "Tablado.mcr") do (
        if doesFileExist (dst + f) do deleteFile (dst + f)
        if not (copyFile (src + f) (dst + f)) do (
            ok = false
            format "Tablado: no se pudo copiar %\n" (src + f)
        )
    )
    if ok then (
        fileIn (dst + "Tablado.mcr")
        messageBox ("Tablado instalado en:\n" + dst + "\n\nLo encuentras en Customize > Customize User Interface,\ncategoria \"Tablado\". Arrastralo a una barra de herramientas o asignale un atajo.\n\nSe abrira ahora.") title:"Tablado"
        macros.run "Tablado" "Tablado"
    ) else (
        messageBox "No se pudieron copiar todos los archivos. Revisa el MAXScript Listener." title:"Tablado"
    )
)
