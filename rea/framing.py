"""Cálculos de encuadre (sin dependencias de 3ds Max, para poder probarlos)."""

from __future__ import annotations


def live_area(view_w: int, view_h: int, render_aspect: float) -> tuple[int, int, int, int]:
    """Rectángulo (x, y, ancho, alto) del área de render dentro del viewport.

    Con Safe Frames activos, 3ds Max dibuja la imagen del render centrada con la proporción
    de salida y rellena el resto con barras. Este rectángulo es justo lo que se renderiza.
    """
    if view_w <= 0 or view_h <= 0 or render_aspect <= 0:
        return 0, 0, max(view_w, 0), max(view_h, 0)
    if view_w / view_h > render_aspect:  # viewport más ancho: barras a los lados
        h = view_h
        w = min(view_w, round(view_h * render_aspect))
    else:  # viewport más alto: barras arriba y abajo
        w = view_w
        h = min(view_h, round(view_w / render_aspect))
    return (view_w - w) // 2, (view_h - h) // 2, w, h
