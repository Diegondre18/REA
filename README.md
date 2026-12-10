# REALIZE · Render → Photo

Plugin de **scene** para 3ds Max. Elaborado por **Diego Alejandro Herrera** · @scene.arch · scenearch.com

Plugin para **3ds Max** que toma tu render (o el viewport), le aplica un **preset de prompt** y genera
una **imagen fotorrealista** con el modelo de Higgsfield que elijas, usando los **créditos de tu plan**.

Funciona como Plugin X de Monokolor, pero en lugar de Gemini usa Higgsfield, así que puedes
elegir entre Nano Banana Pro, Seedream, FLUX, GPT Image, Kling y los demás modelos de imagen.

> Estado: **prototipo v0.1**. El flujo está probado con un servidor de prueba y el registro con
> Higgsfield funciona, pero falta la primera generación real desde tu PC (ver "Primera prueba").

## Cómo funciona

```
3ds Max (panel REA, PySide)
   │  captura: último render del Frame Buffer / viewport / archivo
   ▼
python -m rea.worker  (proceso aparte, tu Python del sistema)
   │  MCP + OAuth con tu cuenta Higgsfield  →  https://mcp.higgsfield.ai/mcp
   │  media_upload → media_confirm → generate_image_batch → jobs_wait
   ▼
Imagen descargada en tu carpeta  →  vista comparativa Render ↔ IA en el panel
```

- **Sin IA intermedia:** el plugin llama directo a las herramientas MCP de Higgsfield.
- **Créditos del plan:** cada generación descuenta de tu plan (`use_unlim` siempre en `false`).
- **Inicio de sesión una vez:** se abre el navegador, entras con tu cuenta y listo. El token se
  guarda en `~/.rea/auth.json` y se renueva solo.

## Instalación (Windows)

1. Instala **Python 3.10 o superior** (python.org) y marca "Add Python to PATH".
2. Instala **Git for Windows** (git-scm.com) y descarga el plugin con git, para poder actualizarlo
   desde el propio panel:
   ```bash
   git clone -b claude/wizardly-bardeen-edmu8a https://github.com/Diegondre18/REA.git C:\REA
   ```
   Luego entra a la carpeta (`cd C:\REA`) y sigue con el paso 3.
3. Instala las dependencias del worker:
   ```bash
   pip install -r requirements.txt
   ```
4. En 3ds Max: **Scripting → Run Script…** → `max/install_rea.ms`.
5. **Customize → Customize User Interface → Toolbars**, categoría **REA**, arrastra el botón a una barra.

También puedes abrir el panel directamente con **Scripting → Run Script…** → `max/rea_panel.py`.

Si 3ds Max no encuentra Python, pon la ruta completa en `~/.rea/settings.json`:
```json
{ "python_exe": "C:/Users/TU_USUARIO/AppData/Local/Programs/Python/Python312/python.exe" }
```

## Uso

1. **Conectar Higgsfield** (solo la primera vez): inicia sesión en el navegador.
2. Haz un **render rápido** (puede ser de baja calidad; la IA se encarga del realismo).
3. **Fuente** → "Último render", "Viewport activo" o "Archivo de imagen…" → **Capturar**.
4. Elige **modelo** (↻ carga la lista completa de Higgsfield), **preset** y **resolución**.
5. **Generar con IA**. El resultado se guarda como `nombre_AAAAMMDD_HHMMSS.png`.
6. Mueve el deslizador **Render ↔ IA** para comparar.

### Visor e historial

- **Mezcla / Cortina:** compara render e IA con opacidad o arrastrando una línea sobre la imagen.
- **Historial:** cada generación queda como miniatura bajo el visor (se guarda una copia del render
  de origen en `~/.rea/history`). Al seleccionar una:
  - **Usar render:** vuelve a generar desde ese render original.
  - **Iterar sobre IA:** usa el resultado como nueva fuente para seguir ajustándolo.
  - **Reusar ajustes:** carga su modelo, preset, prompt y resolución.
  - **Quitar:** la saca del historial sin borrar tu imagen.

### Escalar

En el historial, con una imagen elegida, **Escalar ▾**:
- **×2 · Topaz Standard** — 2 créditos (una imagen 2K pasa a 4K).
- **×4 · Topaz Standard** — 5 créditos (2K a 8K).
- **×1 · Topaz** — 2 créditos: mejora nitidez y detalle sin cambiar el tamaño.
- **4K · ByteDance** — 2 créditos.

Al terminar, el panel muestra lo que costó según el saldo antes y después.

La versión escalada se guarda como `nombre_x2.png` / `nombre_4k.png`, entra al historial y se compara
**ORIGINAL / ESCALADA** con la cortina.

### Zoom en el visor

- **Rueda del mouse:** acerca o aleja hacia donde apuntas (hasta 400 %).
- **Doble clic:** alterna entre 100 % (un píxel por píxel) y ajustar a la pantalla.
- **Botón derecho o rueda presionada + arrastrar:** mover la imagen. El botón izquierdo sigue moviendo
  la cortina.

### Región (como el Region render de Corona)

1. Con un resultado de la IA en el visor, activa **Región** y arrastra un rectángulo sobre la imagen
   (se mueve arrastrando desde adentro y se ajusta desde las esquinas).
2. Escribe qué cambiar en esa zona (opcional) y presiona **GENERAR REGIÓN**.
3. Solo esa zona cambia: el plugin pega la región con borde difuminado y fuera del rectángulo la
   imagen queda idéntica. Se guarda como `nombre_region_AAAAMMDD_HHMMSS.png` y en el historial,
   para comparar **ANTES / DESPUÉS** con la cortina.

**Sobre el render o sobre la IA:** si en el visor solo hay un render, la región se marca sobre él;
si hay render y resultado, la barra muestra **Sobre: IA | Render**. Sobre el render, el cambio
mantiene el look de render (no se vuelve foto) y el render corregido queda como fuente: luego
**GENERAR** lo convierte todo en foto con la misma luz.

El método lo elige el plugin: si el modelo acepta máscara (Nano Banana 2 / 2.1, FLUX 3.1,
Ideogram 4.5 / 4.6) manda la imagen completa con máscara; si no, manda solo la región con un margen
de contexto y la pega de vuelta. Una región cuesta lo mismo que una imagen completa.

### Looks de referencia (scene)

El menú de presets trae, además de tus presets, dos grupos de fábrica basados en las skills de scene:
**Looks exteriores** (Ext 01-12) y **Looks interiores** (Int 01-13).

En el plugin un look **no mueve nada**: la cámara, el encuadre y todo el contenido del render quedan
iguales (nada se agrega, quita ni mueve). Solo cambian la luz, la hora, el clima, la atmósfera y el
tratamiento fotográfico (Fujifilm X100VI, Classic Chrome). El sol entra solo por aberturas que ya
existen; si no hay por dónde, se usa luz de día suave. La foto sale en la proporción del render.
Están escritos para **Nano Banana Pro**; con otros modelos el panel avisa que la escena puede cambiar.
Los looks no se borran ni se sobrescriben: con **Nuevo** guardas tu propia versión.

### Referencias

Fotos de un objeto, material o estilo que la IA debe reproducir (por ejemplo, el sofá exacto del
fabricante). Funcionan en la generación completa y en la región.

- **Agregar…:** elegir archivos de tu PC (también puedes arrastrarlos a las miniaturas).
- **Pegar / Ctrl+V:** pegar un recorte de pantalla (Windows + Shift + S) o una imagen copiada.
- **Del historial:** usar la imagen elegida en el historial.
- **Quitar:** la seleccionada, o todas si no hay ninguna seleccionada.

Tu imagen va siempre primero y las referencias después. El panel avisa cuántas acepta cada modelo
(Nano Banana Pro 13, Seedream 5.5 9, Flux Kontext 3; GPT Image 2 ninguna). Para máxima fidelidad:
foto limpia del producto, en 3/4 y fondo neutro, y una región un poco más grande que el objeto.

### Nano Banana 3 (modelo por defecto)

- **Primero en Recomendados** y modelo pensado para los looks. Máscara para regiones ("blanco edita,
  negro preserva"), hasta 14 referencias.
- **8K:** la opción aparece solo con modelos que la tienen.
- **Variantes 1-4:** varias versiones en una sola generación; cada una entra al historial (v1/4…).
  El costo se multiplica por variante.
- **Precisión (Rápida / Normal / Alta):** cuánto razona el modelo antes de generar. Los looks usan
  Alta automáticamente.
- Las filas solo aparecen si el modelo elegido acepta esa opción.

### Modelos

El menú muestra los modelos de imagen de Higgsfield que transforman una imagen de entrada,
agrupados en *Recomendados para arquitectura*, *Fotografía inmobiliaria* y *Otros*. La lista se
actualiza sola cada pocos días (o con el botón ↻).

### Actualizar

Botón **"Actualizar plugin"** del panel: descarga la última versión (`git pull`) y reabre el panel con
el código nuevo, sin reiniciar 3ds Max. Requiere haber instalado con `git clone`.
Los presets, la carpeta de salida y la sesión de Higgsfield se conservan (viven en `~/.rea`).

### Presets

Se guardan en `~/.rea/presets.json` (Nuevo / Actualizar / Borrar desde el panel). Los de fábrica
están en `rea/presets_default.json`. A cada preset se le antepone el `base_prompt` de
`~/.rea/settings.json`, que pide mantener la cámara, la geometría y la composición.

## Desde la terminal (sin 3ds Max)

```bash
python -m rea.worker login
```
```bash
python -m rea.worker balance
```
```bash
python -m rea.worker models
```
```bash
python -m rea.worker generate --image render.png --preset "Exterior - nublado suave" --model nano_banana_pro --resolution 2k
```

## Primera prueba recomendada

1. `python -m rea.worker login` y luego `python -m rea.worker balance` para confirmar la conexión.
2. Una generación en **1K** con un render pequeño, para ver el costo en créditos.
3. Si algo falla, el mensaje de error del panel (o de la terminal) dice en qué paso fue.

## Pruebas

```bash
pip install -r requirements.txt
```
```bash
python -m pytest -q
```

Las pruebas usan un servidor MCP falso que imita a Higgsfield: no gastan créditos ni necesitan cuenta.

## Limitaciones conocidas

- La respuesta exacta de `generate_image_batch` / `jobs_wait` se interpreta de forma flexible; la
  primera generación real confirmará el formato.
- La captura usa `getLastRenderedImage()`, que toma el canal RGB final. Elegir canales concretos de
  V-Ray (por ejemplo, sin post) queda para una siguiente versión.
- El resultado se ve en el panel, no como capa dentro del V-Ray Frame Buffer (siguiente versión).
- Usar el MCP como motor de una app es para **uso personal**. Si se quiere vender, hay que
  confirmar con Higgsfield o pasar a su API oficial.
