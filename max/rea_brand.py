"""Identidad visual del panel: paleta y tipografías de scene, nombre del plugin y créditos."""

from __future__ import annotations

from pathlib import Path

try:
    from PySide6 import QtGui
except ImportError:  # pragma: no cover
    from PySide2 import QtGui

# --- Nombre y créditos (cambiar aquí) --------------------------------------------------
PLUGIN_NAME = "REALIZE"
TAGLINE = "RENDER  →  PHOTO"
AUTHOR = "Elaborada por Diego Alejandro Herrera"
STUDIO_LINE = "@scene.arch  ·  scenearch.com"
VERSION = "0.11.1"

# --- Paleta de marca (CLAUDE.md §2) -----------------------------------------------------
ORANGE = "#FF551E"
WHITE = "#FAF9F6"
BLACK = "#1A1A1A"
GRAY = "#222222"
GRAY2 = "#2A2A2A"
LINE = "#333333"
MUTED = "rgba(250, 249, 246, 0.55)"
FAINT = "rgba(250, 249, 246, 0.35)"

FONTS_DIR = Path(__file__).resolve().parent / "fonts"
_families: dict[str, str] = {}


def load_fonts() -> None:
    """Registra Syne e Inter UNA sola vez por sesión de 3ds Max.

    El módulo se recarga cada vez que se abre el panel, así que el registro se guarda en
    'builtins' (que sobrevive a la recarga). Registrar fuentes repetidas veces acumula
    copias en la aplicación y vuelve más pesado el texto de toda la interfaz de Max.
    """
    import builtins

    if _families:
        return
    cached = getattr(builtins, "_scene_fonts", None)
    if cached:
        _families.update(cached)
        return
    for key, file in (("syne", "Syne-ExtraBold.ttf"), ("inter", "Inter.ttf")):
        fid = QtGui.QFontDatabase.addApplicationFont(str(FONTS_DIR / file))
        fams = QtGui.QFontDatabase.applicationFontFamilies(fid) if fid >= 0 else []
        _families[key] = fams[0] if fams else "Segoe UI"
    builtins._scene_fonts = dict(_families)


def inter(size: float, weight=None, spacing: float = 0.0, caps: bool = False) -> QtGui.QFont:
    load_fonts()
    f = QtGui.QFont(_families["inter"])
    f.setPointSizeF(size)
    if weight is not None:
        f.setWeight(weight)
    if spacing:
        f.setLetterSpacing(QtGui.QFont.AbsoluteSpacing, spacing)
    if caps:
        f.setCapitalization(QtGui.QFont.AllUppercase)
    return f


def wordmark(size: float) -> QtGui.QFont:
    """Tipografía del logo: Syne ExtraBold (instancia fija, para que salga ancha como el logo) en itálica."""
    load_fonts()
    f = QtGui.QFont(_families["syne"])
    f.setPointSizeF(size)
    f.setItalic(True)
    return f


def wordmark_html() -> str:
    """Logo scene sobre fondo oscuro: la 's' naranja y 'cene' en blanco cálido."""
    return f'<span style="color:{ORANGE};">s</span><span style="color:{WHITE};">cene</span>'


def stylesheet() -> str:
    load_fonts()
    return f"""
    QWidget#Panel {{ background: {BLACK}; }}
    QWidget {{ color: {WHITE}; }}  /* la fuente se pone con setFont: el estilo no debe pisar tamaños */
    QFrame#Viewer {{ background: #141414; }}
    QFrame#Side {{ background: {BLACK}; border-left: 1px solid {GRAY2}; }}
    QFrame#Canvas {{ background: #0E0E0E; border: 1px solid {GRAY}; border-radius: 6px; }}
    QPushButton#SegM {{ background: transparent; color: {MUTED}; border: 1px solid {LINE}; border-right: none; border-radius: 0; }}
    QPushButton#SegM:checked {{ color: {BLACK}; background: {ORANGE}; border-color: {ORANGE}; }}
    QPushButton#SegM:hover:!checked {{ color: {WHITE}; }}
    QPushButton#SegL, QPushButton#SegR {{
        background: transparent; color: {MUTED}; border: 1px solid {LINE}; padding: 3px 12px;
    }}
    QPushButton#SegL {{ border-top-left-radius: 5px; border-bottom-left-radius: 5px; border-right: none; }}
    QPushButton#SegR {{ border-top-right-radius: 5px; border-bottom-right-radius: 5px; }}
    QPushButton#SegL:checked, QPushButton#SegR:checked {{ color: {BLACK}; background: {ORANGE}; border-color: {ORANGE}; }}
    QPushButton#SegL:hover:!checked, QPushButton#SegR:hover:!checked {{ color: {WHITE}; }}
    QScrollArea#SideScroll, QWidget#SideBody {{ background: {BLACK}; border: none; }}
    QFrame#SideFoot {{ background: {BLACK}; border-top: 1px solid {GRAY2}; }}
    QListWidget#History {{
        background: #111111; border: 1px solid {GRAY}; border-radius: 6px; padding: 6px; outline: none;
        color: {MUTED};
    }}
    QListWidget#History::item {{ border: 1px solid transparent; border-radius: 4px; padding: 4px 2px 2px 2px; }}
    QListWidget#History::item:hover {{ border-color: {LINE}; color: {WHITE}; }}
    QListWidget#History::item:selected {{ border-color: {ORANGE}; background: {GRAY}; color: {WHITE}; }}
    QScrollBar:horizontal {{ background: transparent; height: 8px; }}
    QScrollBar::handle:horizontal {{ background: {LINE}; border-radius: 4px; min-width: 24px; }}
    QScrollBar::add-line:horizontal, QScrollBar::sub-line:horizontal {{ width: 0; }}
    QLabel#Pill {{
        color: {ORANGE}; border: 1px solid {ORANGE}; border-radius: 9px; padding: 2px 9px;
    }}
    QFrame#RegionBar {{ background: {GRAY}; border: 1px solid {ORANGE}; border-radius: 6px; }}
    QPushButton#Tool {{ background: transparent; color: {MUTED}; border: 1px solid {LINE}; border-radius: 5px; }}
    QPushButton#Tool:hover {{ color: {WHITE}; border-color: {ORANGE}; }}
    QPushButton#Tool:checked {{ color: {BLACK}; background: {ORANGE}; border-color: {ORANGE}; }}
    QListWidget#Refs {{ background: #141414; border: 1px dashed {LINE}; border-radius: 6px; padding: 3px; outline: none; }}
    QListWidget#Refs::item {{ border: 1px solid transparent; border-radius: 3px; }}
    QListWidget#Refs::item:selected {{ border-color: {ORANGE}; background: transparent; }}
    QPushButton::menu-indicator {{ image: none; width: 0; }}
    QMenu {{ background: {GRAY}; color: {WHITE}; border: 1px solid {LINE}; padding: 4px; }}
    QMenu::item {{ padding: 6px 14px; border-radius: 4px; }}
    QMenu::item:selected {{ background: {ORANGE}; color: {BLACK}; }}
    QFrame#Card {{ background: {GRAY}; border: 1px solid {GRAY2}; border-radius: 8px; }}
    QFrame#Divider {{ background: {GRAY2}; max-height: 1px; min-height: 1px; border: none; }}
    QLabel {{ background: transparent; }}
    QLabel#FieldLabel {{ color: {MUTED}; font-weight: 300; }}
    QLabel#Muted {{ color: {FAINT}; }}
    QLabel#Status {{ color: {MUTED}; padding: 0; }}
    QLabel#Status[state="error"] {{ color: {ORANGE}; }}
    QLabel#Status[state="ok"] {{ color: {WHITE}; }}

    QPushButton {{
        background: {GRAY2}; color: {WHITE}; border: 1px solid {LINE};
        border-radius: 6px; padding: 6px 10px;
    }}
    QPushButton:hover {{ border-color: {ORANGE}; }}
    QPushButton:pressed {{ background: {LINE}; }}
    QPushButton:disabled {{ color: {FAINT}; border-color: {GRAY2}; }}
    QPushButton#Primary {{
        background: {ORANGE}; color: {BLACK}; border: none; font-weight: 700;
        padding: 10px; letter-spacing: 2px;
    }}
    QPushButton#Primary:hover {{ background: #FF6A38; }}
    QPushButton#Primary:disabled {{ background: #5A2E20; color: rgba(26,26,26,0.6); }}
    QPushButton#Ghost {{ background: transparent; border: 1px solid {LINE}; color: {MUTED}; }}
    QPushButton#Ghost:hover {{ color: {WHITE}; border-color: {ORANGE}; }}

    QLineEdit, QPlainTextEdit, QComboBox {{
        background: {GRAY2}; color: {WHITE}; border: 1px solid {LINE};
        border-radius: 6px; padding: 5px 8px; selection-background-color: {ORANGE};
    }}
    QLineEdit:focus, QPlainTextEdit:focus, QComboBox:focus {{ border-color: {ORANGE}; }}
    QComboBox::drop-down {{ border: none; width: 22px; }}
    QComboBox QAbstractItemView {{
        background: {GRAY}; color: {WHITE}; border: 1px solid {LINE};
        selection-background-color: {ORANGE}; selection-color: {BLACK}; outline: none;
    }}

    QRadioButton {{ spacing: 6px; color: {MUTED}; }}
    QRadioButton:checked {{ color: {WHITE}; }}
    QRadioButton::indicator {{ width: 12px; height: 12px; border-radius: 7px; border: 1px solid {LINE}; background: {GRAY2}; }}
    QRadioButton::indicator:checked {{ background: {ORANGE}; border: 1px solid {ORANGE}; }}

    QSlider::groove:horizontal {{ height: 3px; background: {GRAY2}; border-radius: 1px; }}
    QSlider::sub-page:horizontal {{ background: {ORANGE}; border-radius: 1px; }}
    QSlider::handle:horizontal {{ background: {WHITE}; width: 12px; height: 12px; margin: -5px 0; border-radius: 6px; }}
    QSlider::handle:horizontal:hover {{ background: {ORANGE}; }}

    QScrollBar:vertical {{ background: transparent; width: 8px; }}
    QScrollBar::handle:vertical {{ background: {LINE}; border-radius: 4px; min-height: 24px; }}
    QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {{ height: 0; }}
    QToolTip {{ background: {GRAY}; color: {WHITE}; border: 1px solid {LINE}; padding: 4px; }}
    """
