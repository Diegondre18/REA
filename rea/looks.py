"""Looks de referencia de scene: miradas fotográficas que cambian cómo se fotografía un espacio.

Dos familias, de las skills de scene:
  - Exteriores (arch-reference-looks): 12 maneras de fotografiar un edificio.
  - Interiores (interior-reference-looks): 13 maneras de fotografiar un interior.

A diferencia de los presets normales (que mantienen la cámara exacta del render), un look
cambia el punto de vista, la luz y el contexto. Lo que nunca cambia es la arquitectura.
"""

from __future__ import annotations


# Los looks del plugin NO mueven la cámara ni agregan nada: sobre el render fijo cambian solo la luz,
# la hora, el clima, la atmósfera y el tratamiento fotográfico. (Las skills originales refotografían
# el espacio con otra cámara; aquí se conserva solo su "mirada" de luz y color.)

LOCK = ("Turn the first image into a real photograph while keeping it exactly as it is: the same camera position, angle, height, focal length, framing and "
        "crop; the same architecture, furniture, objects, materials, colors of materials and layout. Nothing is added, "
        "removed or moved: no people, plants, curtains, lamps, vehicles, props, windows or openings that are not already "
        "there. Only the light, the atmosphere and the photographic treatment change, as follows:")

# ------------------------------------------------------------------ exteriores
EXTERIOR = {
    "title": "Looks exteriores · scene",
    "prefix": "Ext ",
    "open_refs": " Use the other attached image(s) only as a reference for light, color and mood, never for content.",
    "rules": ("Sunlight, shadows and reflections must be coherent with the existing building and surroundings; existing "
              "street lamps and windows may glow, nothing new is lit. Sky, weather and atmosphere may change; the "
              "building and its context may not."),
    "close": "Photographic treatment of a Fujifilm X100VI, Classic Chrome film simulation, fine natural grain.",
    "avoid": "HDR, oversaturated colors, CGI cleanliness, fake lens flares, added people or objects, changed camera angle",
    # (nombre, luz y tratamiento en inglés, cosas a evitar propias del look)
    "looks": [
        ("01 · Acceso verde", "Soft, slightly hazy daylight under a pale sky; sun patches filtered through the existing "
         "trees; deep, slightly desaturated greens; calm and quiet.", "harsh midday sun"),
        ("02 · Noche de lluvia", "Night after rain: wet ground and surfaces full of reflections, a dark green-blue storm "
         "sky with low clouds, light drizzle in the air; only existing street lamps and some existing windows glow "
         "warm, irregularly.", "neon colors, every window lit, dry ground"),
        ("03 · Fachada frontal de día", "Clean blue sky with high clouds; crisp grazing sunlight that reveals the relief "
         "and texture of the facade; clear, honest daylight.", "flat overcast light"),
        ("04 · Contrapicado", "Strong sun on one face of the building while the other face stays in cool blue shadow, "
         "against a deep blue sky; graphic, high-contrast daylight.", "hazy sky"),
        ("05 · Silueta en la corona", "Low sun just behind the building: a monochrome golden sky, the building reads almost "
         "as a silhouette with a thin rim of light on its edges, golden haze in the distance.", "visible sun disk"),
        ("06 · Detalle dorado", "Very low, grazing golden sun: edges and metal details catch small sharp highlights and "
         "honey-colored lines, while the faces fall into deep warm shadow; amber sky.", "oversized starbursts"),
        ("07 · Vista elevada al atardecer", "Sunset: warm golden light, soft atmospheric haze adding depth to the "
         "background, long warm shadows, gentle glow on the upper parts of the building.", "giant sun disk"),
        ("08 · A lo largo de la fachada", "Soft early-morning light, milky sky, open and cool shadows, quiet and fresh "
         "atmosphere.", "harsh midday sun"),
        ("09 · Encuadrada entre edificios", "Dusk: a low golden sun lights only the upper parts of the building against a "
         "dark slate sky, while the lower parts and the street fall into cool blue shadow.", "evenly lit scene"),
        ("10 · Plaza con gente", "Bright, clear daylight with white clouds, friendly and lively light, natural colors.",
         "added people"),
        ("11 · Skyline en la niebla", "Heavy storm sky with a break of pale golden light on one side; low fog lying in "
         "layers near the ground and the base of the building, the building still clearly readable.", "fog hiding the building"),
        ("12 · Contraluz al atardecer", "Backlit sunset: orange sky turning violet-gray above, the building almost in "
         "silhouette with crisp golden edges, a soft glow and a golden reflection on the ground.", "giant sun disk, lens-flare streaks"),
    ],
}

# ------------------------------------------------------------------ interiores
INTERIOR = {
    "title": "Looks interiores · scene",
    "prefix": "Int ",
    "open_refs": (" Use the other attached image(s) only as a reference for light, color and mood, never for "
                  "architecture, furniture, objects or content."),
    "rules": ("Natural light enters only through the windows, doors or openings already visible in the image, with a "
              "direction coherent with their position. If the look asks for direct sun and no existing opening could let "
              "it in, use soft daylight instead. Only light fixtures that already exist may be on; never add lamps."),
    "close": ("Photographic treatment of a Fujifilm X100VI, editorial interior photography in the restrained style of The "
              "Local Project, natural light, Classic Chrome film simulation with a slightly warm white balance, deep "
              "shadows left unlifted, soft highlight roll-off, natural fine grain."),
    "avoid": ("HDR, oversaturated colors, CGI cleanliness, render-perfect surfaces, lifted shadows, artificial fill "
              "light, fake lens flares, added people, curtains, plants, lamps or objects, changed camera angle"),
    "looks": [
        ("01 · Contemplación", "Calm, diffuse and slightly hazy daylight from the main opening; the exterior bright but "
         "readable; soft contrast, serene and quiet.", "dramatic light"),
        ("02 · Fuga con primer plano", "Low warm afternoon light entering from the side: warm patches of light on a few "
         "surfaces and the rest of the room in warm half-shadow; deep and quiet.", "evenly lit room"),
        ("03 · Mañana dorada", "Low golden morning sun grazing the floor through the existing windows; the exterior softly "
         "overexposed; existing lamps may be on; slight luminous haze, soft contrast, creams and light woods.",
         "harsh contrast, cold white balance"),
        ("04 · Haz de luz", "A single strong beam of sunlight from an existing opening crosses the room and lands on a "
         "surface; everything else falls into deep, near-black shadow; strong chiaroscuro, very legible material texture.",
         "multiple light sources, lifted shadows"),
        ("05 · Gran sala frontal", "Diffuse, even daylight, as if the windows were filtered by sheer fabric (without adding "
         "any curtain); no hard shadows; airy, calm and clean.", "hard shadows"),
        ("06 · Barrido intencional", "Low-key warm amber half-light, nearly monochrome, with a soft dreamy glow around the "
         "light sources and highlights.", "cold light"),
        ("07 · A través del vidrio", "Intimate amber half-light with low side light; a subtle warm reddish cast; quiet and "
         "observational.", "bright even light"),
        ("08 · Marco oscuro", "Golden late-afternoon backlight through the existing exterior openings; glossy floors return "
         "long warm reflections; the areas away from the light stay in deep shadow.", "lit foreground"),
        ("09 · Sombras largas desde arriba", "Hard, low sun through the existing doors and windows casting long diagonal "
         "shadows of the existing frames and columns across the floor; sand and honey tones.", "invented shadows of objects that do not exist"),
        ("10 · Sombra de follaje", "Sunlight filtered by trees outside, entering through the existing windows and casting "
         "soft dappled leaf shadows on the walls and floor; naturally saturated warm woods, warm grays.",
         "trees inside the room, uniform shadow pattern"),
        ("11 · Velo en movimiento", "Soft, creamy backlight, as if daylight were diffused through translucent fabric "
         "(without adding any curtain); creams and sands, gentle and airy.", "hard shadows"),
        ("12 · Elevación serena", "Flat, even overcast daylight, no hard shadows; calm and undramatic, with real "
         "photographic texture rather than render surfaces.", "dramatic light"),
        ("13 · Reflejo al atardecer", "Interior in deep shadow; a very low sunset sun enters through the existing glazing and "
         "lays a long warm glow on the floor; pale golden sky seen through the glass; subtle reflections on the glass.",
         "giant sun disk"),
    ],
}

FAMILIES = [EXTERIOR, INTERIOR]
OLD_PREFIX = "Look "  # nombres de la v0.7 (solo exteriores): "Look 04 · Contrapicado"


def _canonical(name: str | None) -> str | None:
    if name and name.startswith(OLD_PREFIX):
        return EXTERIOR["prefix"] + name[len(OLD_PREFIX):]
    return name


def _find(name: str | None):
    name = _canonical(name)
    for fam in FAMILIES:
        for look in fam["looks"]:
            if fam["prefix"] + look[0] == name:
                return fam, look
    return None, None


def groups() -> list[tuple[str, list[str]]]:
    return [(fam["title"], [fam["prefix"] + look[0] for look in fam["looks"]]) for fam in FAMILIES]


def names() -> list[str]:
    return [n for _, ns in groups() for n in ns]


def is_look(name: str | None) -> bool:
    return _find(name)[0] is not None


def canonical(name: str | None) -> str | None:
    """Nombre actual de un look (acepta los nombres antiguos 'Look NN')."""
    return _canonical(name) if is_look(name) else None


def recipe(name: str) -> str:
    """Texto que se muestra en el cuadro de prompt (editable por el usuario)."""
    _fam, look = _find(name)
    if look is None:
        raise KeyError(name)
    return look[1]


def family_key(name: str | None) -> str | None:
    fam, _ = _find(name)
    return None if fam is None else ("interior" if fam is INTERIOR else "exterior")


def build_prompt(text: str, look_name: str | None, has_refs: bool, aspect: str | None = None) -> str:
    """Prompt de un look con la cámara bloqueada: solo cambian la luz y el tratamiento fotográfico.

    'aspect' se ignora a propósito: cambiar el formato obligaría a recortar o inventar bordes.
    """
    fam, look = _find(look_name)
    fam = fam or EXTERIOR
    extra = look[2] if look else ""
    avoid = fam["avoid"] + (f", {extra}" if extra else "")
    return "\n\n".join([
        LOCK,
        text.strip(),
        fam["rules"] + (fam["open_refs"] if has_refs else ""),
        fam["close"] + f" Avoid: {avoid}.",
        "Same camera, same framing, same scene: only the light and atmosphere change.",
    ])
