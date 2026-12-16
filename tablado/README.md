# Tablado

Modificador de pisos de tablas para **3ds Max 2021 en adelante** (scene · @scene.arch).
Funciona sobre superficies **planas y curvas** (un plano que luego se curva, rampas, medias cañas,
muros en L, segmentos de cilindro) y como cualquier modificador: se aplica sobre la superficie,
sus parámetros están en el panel Modify y se actualiza en vivo al mover los spinners.

![Pisos sobre una media caña](docs/preview_curva.png)

## Instalación (Windows, una sola vez)

Mismo método que REALIZE: se descarga con git para poder actualizarlo desde el propio modificador.

1. Instala **Git for Windows** (git-scm.com) si no lo tienes.
2. En una consola (`cmd`):
   ```bash
   git clone --single-branch -b claude/eager-cray-wwff18 https://github.com/Diegondre18/REA.git %USERPROFILE%\Downloads\Tablado
   ```
3. En 3ds Max: **Scripting → Run Script…** → `Downloads\Tablado\tablado\install_tablado.ms`.

El instalador carga el modificador, deja un script de arranque para que esté disponible en cada
sesión de 3ds Max y crea el botón **Tablado** (categoría *Tablado* en *Customize User Interface*),
que agrega el modificador a lo seleccionado.

## Uso

1. Selecciona una superficie (Plane, Editable Poly, un plano con Bend…).
2. Agrega **Tablado** desde la Modifier List (o con el botón de la barra).
3. Ajusta los rollouts; el piso se actualiza al mover cada spinner.

Mientras arrastras un spinner se ve una versión rápida (sin bisel ni UVs); al soltar se construye
la versión completa. Si una escena es pesada, cambia **Update** a *Manually* y usa el botón *Update*.

### Rollouts (al estilo de Floor Generator)
- **Floor Pattern:** Standard, Herringbone (con *Parallel Boards* para espiga doble o triple),
  Chevron, Basket Weave, Hexagon.
- **Board Size:**
  - *Exact size:* largo y ancho exactos de cada tabla (activado por defecto).
  - *Random range:* con *Use exact size* apagado, el largo va de *Min Length* a *Length* y el ancho
    de *Min Width* a *Width*, por fila. *Spread* 0.5 = parejo; menos = más tablas cerca del mínimo;
    más = cerca del máximo.
  - Grout (juntas) en cabezas y costados, desfase entre filas (%), Extrude (alto) y Bevel
    (alto, *Outline* = entrada horizontal, segmentos: 1 = chaflán, 2+ = redondeado; todas las
    aristas o solo las largas).
- **Variation Per Board:** rotación, desplazamiento X/Y e inclinación (*tilt*) con mínimo, máximo
  y *Spread*, variación de altura e IDs de material aleatorios.
- **General:** Scale %, Direction, Seed, Offset X/Y, *Split Angle* (a partir de qué ángulo entre
  caras se separan las piezas) y *Flip side*.
- **UV Settings:** canal, tamaño del mapa y volteo/desplazamiento aleatorio en U y V.
- **Warnings:** máximo de tablas (evita colgar 3ds Max con tablas diminutas).
- **Update / About:** Always o Manually, estado, versión y **Update plugin**.

### Curvas, muros y esquinas
- La superficie se desdobla en plano conservando las medidas, se dibuja el patrón y cada tabla se
  pega a la curva. Las tablas se recortan solas en bordes y huecos.
- En muros las tablas van horizontales y las filas usan la vertical real de la escena: coinciden
  de un muro a otro aunque el objeto esté rotado. En pisos la dirección parte del eje X local.
- Donde dos caras forman más de *Split Angle* (60°), cada parte lleva su propia dirección. Súbelo a
  100° para que las tablas den la vuelta a una esquina.
- El tamaño de las tablas no cambia si el objeto está escalado.

## Actualizar (sin reiniciar 3ds Max)

En el modificador, rollout **About → Update plugin**. Hace `git pull` y recarga el modificador;
vuelve a seleccionar el objeto para refrescar el panel.

## Límites conocidos
- Superficies con doble curvatura (domos) no se desdoblan sin deformación: pueden quedar aberturas pequeñas.
- Superficies cerradas sobre sí mismas (cilindro completo) pueden repetir tablas en la costura.
- Los vértices de la superficie deben estar soldados.

## Archivos
| Archivo | Qué es |
|---|---|
| `tablado_core.py` | Geometría (Python puro, sin 3ds Max) |
| `tablado_bridge.py` | Puente entre el modificador y el núcleo |
| `tablado_modifier.ms` | El modificador (generado por `tools/build_modifier.py`) |
| `install_tablado.ms` | Instalador |
| `tablado_panel.py` | Puente desde la versión anterior (ventana) |
| `tests/` | Pruebas fuera de 3ds Max: `python3 tests/test_core.py`, `python3 tests/test_bridge_mock.py` |
