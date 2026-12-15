-- Instalador de Tablado para 3ds Max 2021+
-- Arrastra este archivo al viewport de 3ds Max (o Scripting > Run Script).
--
-- No copia el codigo: 3ds Max lo lee directamente desde esta carpeta.
-- Para actualizar, reemplaza los archivos de esta carpeta y vuelve a abrir
-- la ventana de Tablado (o pulsa "Recargar"). No hace falta reiniciar Max.
-- Solo vuelve a correr este instalador si mueves la carpeta.
(
    local src = getFilenamePath (getSourceFileName())
    if not (doesFileExist (src + "tablado_max.py")) then (
        messageBox ("No encuentro tablado_max.py junto al instalador.\nDescomprime toda la carpeta tablado antes de instalar.") title:"Tablado"
    ) else if (matchPattern src pattern:"*\\Temp\\*") then (
        messageBox ("Parece que estas corriendo el instalador desde dentro del ZIP.\nDescomprime la carpeta en un lugar fijo (por ejemplo Documentos\\Tablado) y vuelve a arrastrar el instalador.") title:"Tablado"
    ) else (
        local dst = (getDir #userScripts) + "\\Tablado\\"
        makeDir dst all:true
        local ok = true
        for f in #("tablado_run.py", "Tablado.mcr") do (
            if doesFileExist (dst + f) do deleteFile (dst + f)
            if not (copyFile (src + f) (dst + f)) do (
                ok = false
                format "Tablado: no se pudo copiar %\n" (src + f)
            )
        )
        -- copias viejas de una instalacion anterior: ya no se usan
        for f in #("tablado_core.py", "tablado_max.py") do (
            if doesFileExist (dst + f) do deleteFile (dst + f)
        )
        local fs = createFile (dst + "ruta.txt") encoding:#utf8 writeBOM:false
        format "%" (trimRight src "\\") to:fs
        close fs
        if ok then (
            fileIn (dst + "Tablado.mcr")
            messageBox ("Tablado instalado.\nCodigo en: " + src + "\n\nPara actualizar: reemplaza los archivos de esa carpeta y vuelve a abrir Tablado. No hace falta reiniciar 3ds Max.\n\nEl boton esta en Customize > Customize User Interface, categoria \"Tablado\".") title:"Tablado"
            macros.run "Tablado" "Tablado"
        ) else (
            messageBox "No se pudieron copiar todos los archivos. Revisa el MAXScript Listener." title:"Tablado"
        )
    )
)
