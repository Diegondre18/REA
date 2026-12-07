"""Looks de referencia (skill 'arch-reference-looks' de scene): 12 maneras de fotografiar un edificio.

A diferencia de los presets normales (que mantienen la cámara exacta del render), un look
cambia el punto de vista, la luz y el contexto. Lo que nunca cambia es la arquitectura.
"""

from __future__ import annotations

LOOK_PREFIX = "Look "

# (nombre, receta en inglés, óptica, cosas a evitar propias del look)
LOOKS: list[tuple[str, str, str, str]] = [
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
]

OPEN = (
    "Use the first attached image as the exact reference for the building's architecture: keep its silhouette, "
    "proportions, number of levels, rooflines, corners, facade system, materials, openings and details exactly as "
    "they are. The architecture never changes; only the way it is photographed changes."
)
OPEN_REFS = " Use the other attached image(s) only as a reference for light, mood and composition, never for architecture."
CONTEXT = (
    "Adapt the sun direction, vegetation species, vehicles, street infrastructure and people to the building's real "
    "location and climate as read from the first image; include nothing that would not belong there. Keep the aspect "
    "ratio of the first image."
)
BASE_AVOID = "HDR, oversaturated colors, CGI cleanliness, fake lens flares, posed people looking at camera"


def names() -> list[str]:
    return [LOOK_PREFIX + name for name, *_ in LOOKS]


def recipe(name: str) -> str:
    """Texto que se muestra en el cuadro de prompt (editable por el usuario)."""
    for look_name, text, *_ in LOOKS:
        if LOOK_PREFIX + look_name == name:
            return text
    raise KeyError(name)


def build_prompt(text: str, look_name: str | None, has_refs: bool) -> str:
    """Prompt completo de un look: apertura + receta + contexto + cierre técnico."""
    lens, extra = "23 mm lens", ""
    for n, _t, ln, ex in LOOKS:
        if look_name and LOOK_PREFIX + n == look_name:
            lens, extra = ln, ex
    avoid = BASE_AVOID + (f", {extra}" if extra else "")
    return "\n\n".join([
        OPEN + (OPEN_REFS if has_refs else ""),
        text.strip(),
        CONTEXT,
        f"Shot on a Fujifilm X100VI with the {lens}, Classic Chrome film simulation, fine natural grain. Avoid: {avoid}.",
    ])
