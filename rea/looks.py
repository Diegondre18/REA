"""Looks de referencia de scene: miradas fotográficas que cambian cómo se fotografía un espacio.

Dos familias, de las skills de scene:
  - Exteriores (arch-reference-looks): 12 maneras de fotografiar un edificio.
  - Interiores (interior-reference-looks): 13 maneras de fotografiar un interior.

A diferencia de los presets normales (que mantienen la cámara exacta del render), un look
cambia el punto de vista, la luz y el contexto. Lo que nunca cambia es la arquitectura.
"""

from __future__ import annotations

FORMATS = ["16:9", "4:3", "3:4", "4:5", "9:16", "1:1"]
FORMAT_WORDS = {"16:9": "16:9 horizontal", "4:3": "4:3 horizontal", "3:4": "3:4 vertical",
                "4:5": "4:5 vertical", "9:16": "9:16 vertical", "1:1": "1:1 square"}

# ------------------------------------------------------------------ exteriores
EXTERIOR = {
    "title": "Looks exteriores · scene",
    "prefix": "Ext ",
    "default_format": "16:9",
    "open": ("Use the first attached image as the exact reference for the building's architecture: keep its "
             "silhouette, proportions, number of levels, rooflines, corners, facade system, materials, openings "
             "and details exactly as they are. The architecture never changes; only the way it is photographed changes."),
    "open_refs": " Use the other attached image(s) only as a reference for light, mood and composition, never for architecture.",
    "context": ("Adapt the sun direction, vegetation species, vehicles, street infrastructure and people to the "
                "building's real location and climate as read from the first image; include nothing that would not "
                "belong there. Viewpoints must be physically possible there."),
    "fidelity": ("Fidelity first: this must be the same building as in the first image, with the same massing, facade, "
                 "materials and details. The recipe above describes only camera, light, weather and life around it; any "
                 "element it mentions that cannot exist around this building is replaced by what plausibly belongs there."),
    "fidelity_tail": "Do not redesign the building.",
    "formats": {
        "16:9": "Place the building on a third and leave lateral air.",
        "4:3": "Place the building on a third and leave lateral air.",
        "3:4": "Fit the whole building vertically.",
        "4:5": "Fit the whole building vertically.",
        "9:16": "Fit the whole building vertically, cropping side context and gaining sky and ground.",
        "1:1": "Central, graphic composition.",
    },
    "close": "Shot on a Fujifilm X100VI with the {lens}, Classic Chrome film simulation, fine natural grain.",
    "avoid": "HDR, oversaturated colors, CGI cleanliness, fake lens flares, posed people looking at camera",
    # (nombre, receta, óptica, cosas a evitar propias del look)
    "looks": [
        ("01 · Acceso verde",
         "Eye-level view from the entrance of a private vehicle or pedestrian drive that curves through dense, "
         "layered vegetation: trees forming a canopy, ferns and grasses, fallen leaves on cobblestones. The building "
         "enters from one edge, cropped at the top and partly hidden by foliage. In the background waits a car "
         "described only by its form and era, nothing recognizable. Soft, slightly hazy daylight, pale sky, sun "
         "patches filtered through the leaves, deep and slightly desaturated greens.",
         "23 mm lens", "manicured golf-course greens, logos on the car"),
        ("02 · Noche de lluvia",
         "Wide, soaked street at night, camera at eye level looking slightly upward. The whole building sits a little "
         "to the right against a dark green-blue storm sky with low clouds. A warm street lamp beside it, red traffic "
         "lights, asphalt full of reflections. Windows lit irregularly. A pedestrian with an umbrella seen from behind, "
         "a cyclist and a car with headlights on, all with slight motion blur; it is still drizzling.",
         "23 mm lens at 1/30 s", "neon-cyberpunk colors, every window lit, dry ground"),
        ("03 · Fachada frontal de día",
         "From the plaza or sidewalk in front of the building, at eye level. The lower third of the building fills the "
         "frame edge to edge, with a strip of clean blue sky and high clouds above. Grazing sunlight reveals the relief "
         "of the facade. At its foot, everyday life without posing: people coming in and out, a cafe, a bicycle, a doorman.",
         "23 mm lens, verticals almost corrected", "wide-angle distortion, empty plaza"),
        ("04 · Contrapicado",
         "Camera almost at ground level at a corner of the base, looking steeply up with strong vertical convergence. "
         "The building's corner points at the camera like a blade. Sun hits one face while the other stays in cool blue "
         "shadow, against a deep blue sky. In the foreground, a stone sidewalk, young trees with stakes, a wayfinding "
         "totem and a couple in colored coats walking below.",
         "28 mm wide conversion lens", "fisheye distortion, curved verticals"),
        ("05 · Silueta en la corona",
         "Telephoto view from a taller neighboring building. The top of the building enters diagonally as an almost "
         "silhouetted mass against a monochrome golden sky, with a thread of light on its edges. A single small human "
         "figure that plausibly belongs there (a maintenance technician, a resident on a terrace) stands in full "
         "silhouette at the edge. Below, landscape or city in layered golden haze. The sun is just out of frame.",
         "70 mm digital teleconverter", "visible sun disk, multiple people, drone-like overhead angle"),
        ("06 · Detalle dorado",
         "Tight fragment of the building's crown or a facade detail against a blurred amber-orange sky. Very low, "
         "grazing sun: metal edges ignite small sharp light stars and honey-colored lines, while the faces fall into "
         "deep warm shadow. Sculptural and monochrome.",
         "70 mm digital teleconverter", "wide context, people, oversized starbursts"),
        ("07 · Vista elevada al atardecer",
         "From a much higher point (a lookout or neighboring building; a drone only if the place allows it), looking down "
         "at the upper third of the building. In the background, water or landscape with a golden reflection path from "
         "the setting sun and overlapping hills or coastlines in warm haze. One pinpoint light star on an edge.",
         "50 mm digital teleconverter", "giant sun disk, tilt-shift miniature look"),
        ("08 · A lo largo de la fachada",
         "From a balcony, loggia or terrace of the building itself, looking along its facade. The right third is the "
         "facade in steep perspective; the left two thirds are the city or landscape toward the water: streets with a "
         "crosswalk, street trees, infrastructure, piers and a hazy coastline. A planter in the foreground corner. Soft "
         "early-morning light, milky sky, open and cool shadows.",
         "23 mm lens", "harsh midday sun, railing blocking the view"),
        ("09 · Encuadrada entre edificios",
         "From a high window of a neighboring building, looking between two dark towers that frame the edges in shadow. "
         "The building sits in the center, its upper parts lit by a low golden sun against a dark slate sky. Below, a "
         "piece of infrastructure crossing horizontally (viaduct, elevated line or bridge), an intersection with a few "
         "cars and tiny pedestrians. The street is already in cool dusk shadow.",
         "50 mm digital teleconverter", "evenly lit frame, bright street"),
        ("10 · Plaza con gente",
         "Low three-quarter view from the plaza at the foot of the building, camera at chest height, gentle perspective, "
         "clear sky with white clouds. Local trees frame one edge. The plaza is alive with ordinary people dressed for "
         "the season, not posing: an electric scooter, two people talking with coffee, a courier, walkers in different "
         "directions. Nobody looks at the camera.",
         "23 mm lens", "crowds, stock-photo poses, matching outfits"),
        ("11 · Skyline en la niebla",
         "Panorama from the opposite shore, at water level. The skyline crosses the frame and the building stands out. "
         "Low fog rising from the water wraps the bases and middles of the buildings in layers; the building rises "
         "clean above it. Heavy storm sky with a break of pale golden light low on one side. In the foreground, choppy "
         "blue-gray water and a distant boat.",
         "50 mm digital teleconverter", "fake fog, uniform haze hiding the building"),
        ("12 · Contraluz al atardecer",
         "Camera in the middle of a street or path aligned with the setting sun. The building, to one side, is an almost "
         "black silhouette with a crisp edge against an orange sky turning violet-gray above. Fine facade elements read "
         "as dark lace with golden edges. The sun sits low in the distance with a soft glow and a few rays through the "
         "haze; the pavement reflects a golden path. A small group of pedestrians walks away toward the sun, in silhouette.",
         "23 mm lens", "giant sun disk, lens-flare streaks"),
    ],
}

# ------------------------------------------------------------------ interiores
INTERIOR = {
    "title": "Looks interiores · scene",
    "prefix": "Int ",
    "default_format": "4:5",
    "open": ("Use the first attached image as the exact reference for the interior: architecture, materials, "
             "furniture, light fixtures and layout. The space never changes; only the way it is photographed changes."),
    "open_refs": (" Use the other attached image(s) only as a reference for light, mood and composition, never for "
                  "architecture, furniture, objects, vegetation or clothing."),
    "context": ("Natural light enters only through openings that exist in the first image (windows, doors, voids, "
                "skylights), with a coherent direction; never invent windows, skylights or trees against the glass. "
                "Only light fixtures that already exist may be on; do not add lamps. The camera stands inside the space "
                "or in a plausible adjoining space (hallway, next room, stair). People belong to the place (resident, "
                "guest, client) in natural neutral clothing or a single deep color, and nobody looks at the camera. "
                "Styling objects stay small and coherent (books, ceramics, a branch in a vase, a cup); never new furniture, "
                "rugs or architectural elements."),
    "fidelity": ("Fidelity first: this must be the same room as in the first image, with the same walls, floor, ceiling, "
                 "openings, materials, furniture and light fixtures in the same positions. The recipe above describes only "
                 "camera, light and mood: any space element it mentions (corridor, panels, stair, mezzanine, curtain, window, "
                 "railing, vessel) is used only if it already exists in the first image; if it does not, ignore that part and "
                 "choose the closest viewpoint that exists in this room."),
    "fidelity_tail": "Do not redesign the room: no new architecture, furniture, openings or materials.",
    "formats": {
        "4:5": "Natural editorial interior format.",
        "3:4": "Natural editorial interior format.",
        "9:16": "Natural editorial interior format, tall and narrow.",
        "4:3": "More wall and more lateral air.",
        "16:9": "More wall and more lateral air.",
        "1:1": "Central, graphic composition.",
    },
    "close": ("Shot on a Fujifilm X100VI with the {lens}. Editorial interior photography in the restrained style of "
              "The Local Project, natural light only, Classic Chrome film simulation with a slightly warm white balance, "
              "deep shadows left unlifted, soft highlight roll-off, natural fine grain."),
    "avoid": ("HDR, oversaturated colors, CGI cleanliness, render-perfect surfaces, lifted shadows, artificial fill "
              "light, fake lens flares, staged showroom styling, posed people looking at camera, added windows or furniture"),
    "looks": [
        ("01 · Contemplación",
         "Camera at chest height, centered behind a figure seated on the floor or on an existing low element, seen from "
         "behind, still, looking toward the main opening. Symmetrical, calm composition. Diffuse, slightly hazy daylight "
         "enters from the front; the exterior stays bright but readable. If there is vegetation outside, it enters at "
         "the top of the frame as a soft green mass.",
         "23 mm lens", "visible face, dramatic light"),
        ("02 · Fuga con primer plano",
         "Camera pressed against an existing foreground element (edge of an island or table, a pendant light, a furniture "
         "corner) cropped by the frame and filling about a third. Deep perspective along the space to the back. Low "
         "afternoon sun enters from the side: warm patches on one surface and a soft leaf shadow on a wall; the rest "
         "stays in warm half-shadow. A natural branch in a vase.",
         "23 mm lens", "everything in focus, evenly lit room"),
        ("03 · Mañana dorada",
         "Three-quarter view toward the large window, camera at eye level. Low, grazing morning sun washes the floor or "
         "rug in gold; the exterior burns softly into greens and whites. An existing lamp is on even though it is day. "
         "A translucent curtain falls at one edge of the frame. Slight luminous haze, soft contrast, creams and light woods.",
         "23 mm lens", "harsh contrast, cold white balance"),
        ("04 · Haz de luz",
         "Close detail, shot from above at about 45 degrees. A single cropped beam of sunlight falls on a surface "
         "(table, counter, floor) and everything else stays in near-black shadow. Inside the beam: hands at work "
         "(drawing, serving, arranging) or a small object (ceramics, a book, material samples). Strong chiaroscuro, "
         "very legible texture of the paper or material.",
         "50 mm digital teleconverter", "multiple light sources, lifted shadows"),
        ("05 · Gran sala frontal",
         "Low camera behind the back of an existing sofa or piece of furniture, which enters dark and out of focus along "
         "the bottom edge. Frontal, almost symmetrical view with one vanishing point, visible ceiling and straight "
         "verticals. Diffuse, even light from a large window filtered by a curtain, no hard shadows. In the background, "
         "a figure dressed in light colors in motion (opening a panel or a door, crossing), with motion blur.",
         "28 mm wide conversion lens at 1/8 s", "frozen motion, converging verticals"),
        ("06 · Barrido intencional",
         "Abstract photograph with intentional camera movement: a vertical sweep during a long exposure. The space turns "
         "into vertical trails of amber, wood and warm light, but one element stays recognizable by its shape (an "
         "opening, a frame, a mirror, a round window). Warm, monochrome half-light.",
         "23 mm lens at 1/4 s", "unreadable abstraction, sharp static image"),
        ("07 · A través del vidrio",
         "From outside the room, through a pane of glass or grazing the edge of a frame. The foreground is out of focus, "
         "with soft horizontal reflections and a warm reddish veil at one edge. Inside, a figure stands by the window "
         "in profile, still, in low side light. The interior is in amber half-light, observational and intimate, like "
         "a stolen photograph. Wide-open aperture.",
         "50 mm digital teleconverter", "sharp foreground, figure looking at camera"),
        ("08 · Marco oscuro",
         "From a hallway or adjoining space in shadow: a door opening frames the scene and its black edges fill about "
         "half the frame. Inside, golden afternoon sun backlights from the exterior opening; the shiny floor returns "
         "long reflections of chair and furniture legs. A barefoot figure crosses with slight motion blur.",
         "50 mm digital teleconverter", "lit hallway, frozen figure"),
        ("09 · Sombras largas desde arriba",
         "Strong high angle from a stair, mezzanine or upper level; if none exists, a high camera at about 2 m angled "
         "slightly down. Hard, low sun enters through existing doors or windows and casts long diagonal shadows of "
         "frames, columns and the figure across a light floor. An existing railing crosses one foreground edge. A small "
         "figure seen from behind at the threshold, looking out. Sand and honey tones.",
         "23 mm lens", "impossible floating camera, invented stair"),
        ("10 · Sombra de follaje",
         "Corridor or passage between tall vertical planes (panels, walls, pivoting doors). Sun filtered by an outdoor "
         "tree casts dappled leaf patterns on walls and wood. A voluminous existing or styling object (a vessel, the "
         "edge of a wall) is cropped in the foreground. In the background, a solitary piece in the light and, if it "
         "exists, the green. Naturally saturated warm woods, concrete or stone in warm grays.",
         "23 mm lens", "trees inside the room, uniform shadow pattern"),
        ("11 · Velo en movimiento",
         "A backlit translucent curtain fills the background. A figure opens it with motion blur; behind the veil, shadows "
         "of vegetation or city can be guessed. The interior is wrapped in diffuse backlight in creams and sands. In the "
         "foreground, a low table with an open book.",
         "23 mm lens at 1/8 s", "frozen motion, opaque curtain"),
        ("12 · Elevación serena",
         "Camera frontal and orthogonal to the main wall, at chest height, with perfectly straight verticals and "
         "horizontals and plenty of wall and ceiling in the frame. Diffuse, even overcast-day light, no hard shadows. "
         "Everyday objects on shelves and tables (books, records, a cup, ceramics). A foreground piece of furniture "
         "cropped at the bottom edge. Flat, calm, undramatic, with real photographic texture rather than render surfaces.",
         "23 mm lens", "perspective distortion, dramatic light"),
        ("13 · Reflejo al atardecer",
         "Interior in deep shadow next to a large window or glass wall facing the landscape or city at sunset. The glass "
         "partly reflects the figure and the horizon. Very low sun hits the floor with a long warm glow. A figure stands "
         "by the glass in warm backlight. Pale golden sky.",
         "23 mm lens", "giant sun disk"),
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


def default_format(name: str | None) -> str:
    fam, _ = _find(name)
    return fam["default_format"] if fam else "16:9"


def family_key(name: str | None) -> str | None:
    fam, _ = _find(name)
    return None if fam is None else ("interior" if fam is INTERIOR else "exterior")


def build_prompt(text: str, look_name: str | None, has_refs: bool, aspect: str | None = None) -> str:
    """Prompt completo: apertura + formato y receta + reglas de contexto + cierre técnico."""
    fam, look = _find(look_name)
    fam = fam or EXTERIOR
    lens, extra = (look[2], look[3]) if look else ("23 mm lens", "")
    body = text.strip()
    if aspect in FORMAT_WORDS:
        body = f"{FORMAT_WORDS[aspect]}. {fam['formats'].get(aspect, '')} {body}".strip()
    else:
        body = f"Keep the aspect ratio of the first image. {body}"
    avoid = fam["avoid"] + (f", {extra}" if extra else "")
    return "\n\n".join([
        fam["open"] + (fam["open_refs"] if has_refs else ""),
        body,
        fam["fidelity"],
        fam["context"],
        fam["close"].format(lens=lens) + f" Avoid: {avoid}. " + fam["fidelity_tail"],
    ])
