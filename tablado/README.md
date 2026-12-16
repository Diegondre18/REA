# Tablado

Generador de pisos de tablas para **3ds Max 2021 en adelante**, escrito en Python.
Funciona sobre superficies **planas y curvas**: un piso que sube en media caña a un muro,
una rampa, un plano doblado con Bend o FFD, un segmento de cilindro, etc. También
procesa **varios objetos a la vez**, cada uno en su propia orientación.

![Pisos sobre una media caña](docs/preview_curva.png)
![Piso y muro en un mismo objeto, y medio cilindro](docs/preview_varios.png)

## Instalación (Windows, una sola vez)

Mismo método que REALIZE: se descarga con git para poder actualizar desde la propia ventana.

1. Necesitas **Git for Windows** (git-scm.com); si ya instalaste REALIZE, ya lo tienes.
2. En una consola (`cmd`):
   ```bash
   git clone -b claude/eager-cray-wwff18 https://github.com/Diegondre18/REA.git %USERPROFILE%\Downloads\Tablado
   ```
3. En 3ds Max: **Scripting → Run Script…** → `Downloads\Tablado\tablado\install_tablado.ms`.
4. **Customize → Customize User Interface → Toolbars**, categoría **Tablado**, arrastra el botón a una barra.

También puedes abrir la ventana directamente con **Scripting → Run Script…** → `tablado_panel.py`.

## Actualizar (sin reiniciar 3ds Max)

En la ventana de Tablado pulsa **Actualizar plugin** (abajo a la derecha). Hace `git pull`,
vuelve a cargar el código y reabre la ventana conservando tus valores. La versión aparece
al pie de la ventana. Solo hay que volver a correr `install_tablado.ms` si mueves la carpeta.

## Uso

1. Selecciona una o varias superficies (Plane, Editable Poly, un plano con Bend…).
2. Ajusta los valores y pulsa **Generar / actualizar selección**.
3. Se crea `<nombre>_Tablado` por cada superficie, con el mismo pivote.
4. Para cambiar algo: selecciona el resultado (o la superficie), cambia valores y
   vuelve a generar: el resultado anterior se reemplaza. **Leer del seleccionado**
   carga en la ventana los valores con los que se hizo un resultado.

Todo se puede deshacer con Ctrl+Z.

### Interfaz
Ventana en inglés con la marca scene (dirección A: grupos tipo iOS, tema oscuro). Las tipografías Inter y
Syne van en `fonts/` (licencia OFL) y se registran una sola vez por sesión, compartidas con REALIZE.

### Bisel
**Bevel edges** baja las aristas superiores de cada tabla: 1 segmento = chaflán recto, 2 o más =
redondeado. *All edges* incluye las cabezas; *Long edges* solo los costados largos. Si el bisel es
más grande que la tabla, se reduce solo. Las tablas cortadas contra el borde de la superficie quedan
sin bisel en ese corte, como un piso real contra el muro.

### Patrones
Standard (tablas corridas con largo y desfase aleatorios), espiga, chevron, cesto y hexágono.

### Cómo trabaja con curvas
La superficie se "desdobla" en plano conservando las medidas, se dibuja el patrón y
cada tabla se vuelve a pegar sobre la superficie siguiendo su curvatura. Las tablas se
recortan solas en los bordes y en los huecos. El grosor sigue la normal de la superficie.

- Donde dos caras forman un ángulo mayor que **Separar en pliegues de más de** (60° por
  defecto), la superficie se trata como piezas separadas, cada una con su propia dirección
  (por ejemplo piso + muro en un mismo objeto). Una curva suave con suficientes segmentos
  se mantiene continua. Sube el valor si quieres que las tablas "doblen" una esquina.
- Las tablas van del lado hacia donde apuntan las normales. Si salen al revés, activa
  **Invertir lado de la superficie** (o voltea las normales).
- En muros las tablas van horizontales y las filas usan la vertical real de la escena, así coinciden
  en altura de un muro a otro aunque el objeto esté rotado (por ejemplo un Plane parado como muro).
  En pisos la dirección parte del eje X local del objeto. Gíralas con **Direction**.
- **Mover el patrón:** arrastra cualquier valor a izquierda/derecha (Shift = más rápido, Alt = más fino)
  o haz clic para escribirlo. Con **Live** activado, los pisos seleccionados se regeneran al soltar.
- Para que la tabla siga bien la curva, la superficie necesita segmentos en la curva
  (como en cualquier modificador de deformación).

### Límites conocidos
- Superficies con doble curvatura (domos, esferas) no se pueden desdoblar sin
  deformación: funciona, pero pueden aparecer pequeñas aberturas entre tablas.
- Superficies que se cierran sobre sí mismas (un cilindro completo) pueden repetir
  tablas en la costura.
- Los vértices de la superficie deben estar soldados; si no, cada cara queda como pieza aparte.
- No es un modificador "vivo": se regenera con el botón.

## Archivos
| Archivo | Qué es |
|---|---|
| `tablado_core.py` | Geometría (Python puro, sin 3ds Max) |
| `tablado_max.py` | Ventana e integración con 3ds Max |
| `fonts/` | Inter y Syne (OFL) |
| `tablado_panel.py` | Abre la ventana (recarga el código cada vez) |
| `install_tablado.ms` | Crea el botón en 3ds Max |
| `tests/` | Pruebas que corren fuera de 3ds Max (`python3 tests/test_core.py`) |
