# Tablado

Generador de pisos de tablas para **3ds Max 2021 en adelante**, escrito en Python.
Funciona sobre superficies **planas y curvas**: un piso que sube en media caña a un muro,
una rampa, un plano doblado con Bend o FFD, un segmento de cilindro, etc. También
procesa **varios objetos a la vez**, cada uno en su propia orientación.

![Pisos sobre una media caña](docs/preview_curva.png)
![Piso y muro en un mismo objeto, y medio cilindro](docs/preview_varios.png)

## Instalación (una sola vez)

1. Descarga y descomprime la carpeta `tablado` en un lugar fijo, por ejemplo
   `Documentos\Tablado`. No la ejecutes desde dentro del ZIP.
2. Arrastra `instalar_tablado.ms` al viewport de 3ds Max (o *Scripting > Run Script*).
3. La ventana se abre. Para tenerla a mano: *Customize > Customize User Interface*,
   categoría **Tablado**, y arrastra el botón a una barra o asígnale un atajo.

3ds Max lee el código directamente desde esa carpeta (el instalador solo guarda la ruta).

## Actualizar sin reiniciar 3ds Max

1. Reemplaza los archivos de la carpeta con la versión nueva (o haz *Pull* en GitHub Desktop).
2. En la ventana de Tablado pulsa **Recargar**, o ciérrala y vuelve a abrirla.

El código se vuelve a cargar cada vez que abres la ventana. Solo hay que repetir el
instalador si mueves la carpeta a otro lugar.

## Uso

1. Selecciona una o varias superficies (Plane, Editable Poly, un plano con Bend…).
2. Ajusta los valores y pulsa **Generar / actualizar selección**.
3. Se crea `<nombre>_Tablado` por cada superficie, con el mismo pivote.
4. Para cambiar algo: selecciona el resultado (o la superficie), cambia valores y
   vuelve a generar: el resultado anterior se reemplaza. **Leer del seleccionado**
   carga en la ventana los valores con los que se hizo un resultado.

Todo se puede deshacer con Ctrl+Z.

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
- La dirección del patrón parte del eje X local del objeto (en muros, de la horizontal).
  Rota el pivote o usa **Dirección** para girarla.
- Para que la tabla siga bien la curva, la superficie necesita segmentos en la curva
  (como en cualquier modificador de deformación).

### Límites conocidos
- Superficies con doble curvatura (domos, esferas) no se pueden desdoblar sin
  deformación: funciona, pero pueden aparecer pequeñas aberturas entre tablas.
- Superficies que se cierran sobre sí mismas (un cilindro completo) pueden repetir
  tablas en la costura.
- Los vértices de la superficie deben estar soldados; si no, cada cara queda como pieza aparte.
- Aún no hace bisel en las tablas: usa un modificador Chamfer sobre el resultado.
- No es un modificador "vivo": se regenera con el botón.

## Archivos
| Archivo | Qué es |
|---|---|
| `tablado_core.py` | Geometría (Python puro, sin 3ds Max) |
| `tablado_max.py` | Ventana e integración con 3ds Max |
| `tablado_run.py`, `Tablado.mcr` | Lanzador y botón |
| `instalar_tablado.ms` | Instalador |
| `tests/` | Pruebas que corren fuera de 3ds Max (`python3 tests/test_core.py`) |
