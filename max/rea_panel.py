"""Panel REA dentro de 3ds Max.

Ejecutar en 3ds Max: Scripting > Run Script... > rea_panel.py
(o usar install_rea.ms para crear un botón de barra de herramientas).

El panel solo usa lo que trae 3ds Max (pymxs + PySide). La conexión con Higgsfield
corre en un proceso aparte (python -m rea.worker) para no instalar nada dentro de Max.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

PANEL_FILE = Path(__file__).resolve()  # se guarda ya: en 3ds Max '__file__' es compartido y puede cambiar
REPO_ROOT = PANEL_FILE.parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

if str(PANEL_FILE.parent) not in sys.path:
    sys.path.insert(0, str(PANEL_FILE.parent))

# Al reabrir el panel se vuelve a cargar el código de 'rea' (por si se actualizó) sin reiniciar 3ds Max.
for _name in [m for m in sys.modules if m in ("rea", "rea_brand") or m.startswith("rea.")]:
    del sys.modules[_name]

try:  # 3ds Max 2025+ usa PySide6; 2023-2024 usan PySide2
    from PySide6 import QtCore, QtGui, QtWidgets
except ImportError:  # pragma: no cover
    from PySide2 import QtCore, QtGui, QtWidgets

try:
    from pymxs import runtime as rt
except ImportError:  # fuera de 3ds Max (para probar la interfaz)
    rt = None

from rea.presets import PresetStore
import rea_brand as brand
from rea.framing import live_area
from rea.pyfind import find_python
from rea.settings import load_settings, rea_home, save_settings

SOURCES = ["Último render (Frame Buffer)", "Viewport activo", "Archivo de imagen..."]
RESOLUTIONS = ["1k", "2k", "4k"]
WORKER_TIMEOUT_SECONDS = 20 * 60
CREATE_NO_WINDOW = 0x08000000  # sin ventanas negras de consola en Windows
NO_RESPONSE_SECONDS = 45  # si Python no dice nada en este tiempo, algo está mal
FALLBACK_MODELS = ["nano_banana_pro", "nano_banana_2", "seedream_v4_5", "seedream_5_5", "flux_2", "gpt_image_2_6"]


# ---------------------------------------------------------------- captura en 3ds Max

def capture_last_render(dest: Path) -> Path:
    """Guarda la última imagen renderizada (V-Ray, Corona, Arnold, Scanline...)."""
    bmp = rt.getLastRenderedImage(copy=True)
    if bmp is None:
        raise RuntimeError("No hay un render reciente. Haz un render rápido primero.")
    return _save_bitmap(bmp, dest)


def capture_viewport(dest: Path) -> Path:
    """Captura el viewport activo tal como se renderizaría, sin textos ni cuadrícula.

    Esconde un instante los textos del viewport y la cuadrícula, activa Safe Frames (para que
    el encuadre sea el del render), toma la imagen, deja todo como estaba y recorta solo el
    área de render. No toca la línea de tiempo ni el modo de visualización.
    """
    restore = []

    def hide(getter, setter, value):
        try:
            old = getter()
            setter(value)
            restore.append(lambda: setter(old))
        except Exception:
            pass  # si esta versión de Max no tiene la opción, se sigue sin ella

    idx = rt.viewport.activeViewport
    try:
        hide(lambda: rt.ViewportButtonMgr.EnableButtons,
             lambda v: setattr(rt.ViewportButtonMgr, "EnableButtons", v), False)
        hide(lambda: rt.viewport.getGridVisibility(idx),
             lambda v: rt.viewport.setGridVisibility(idx, v), False)
        hide(lambda: rt.displaySafeFrames,
             lambda v: setattr(rt, "displaySafeFrames", v), True)
        rt.completeRedraw()
        bmp = rt.gw.getViewportDib()
    finally:
        for undo in reversed(restore):
            try:
                undo()
            except Exception:
                pass
        try:
            rt.completeRedraw()
        except Exception:
            pass
    if bmp is None:
        raise RuntimeError("No se pudo leer el viewport activo.")
    aspect = float(rt.renderWidth) / float(rt.renderHeight) * float(rt.renderPixelAspect or 1.0)
    x, y, w, h = live_area(int(bmp.width), int(bmp.height), aspect)
    if (w, h) == (int(bmp.width), int(bmp.height)):
        return _save_bitmap(bmp, dest)
    cropped = rt.bitmap(w, h)
    rt.pasteBitmap(bmp, cropped, rt.Box2(x, y, w, h), rt.Point2(0, 0))
    return _save_bitmap(cropped, dest)


def _save_bitmap(bmp, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    out = rt.copy(bmp)
    out.filename = str(dest)
    rt.save(out)
    rt.close(out)
    return dest


# ---------------------------------------------------------------- vista comparativa

class CompareView(QtWidgets.QLabel):
    """Muestra la imagen fuente y el resultado IA mezclados con un deslizador de opacidad."""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setMinimumSize(320, 240)
        self.setAlignment(QtCore.Qt.AlignCenter)
        self.setStyleSheet("background:#141414; color:rgba(250,249,246,0.35); border-radius:8px;")
        self.setText("Sin imagen todavía")
        self.source: QtGui.QPixmap | None = None
        self.result: QtGui.QPixmap | None = None
        self.mix = 1.0

    def set_images(self, source: str | None = None, result: str | None = None):
        if source:
            self.source = QtGui.QPixmap(source)
        if result:
            self.result = QtGui.QPixmap(result)
        self._redraw()

    def set_mix(self, value: float):
        self.mix = value
        self._redraw()

    def resizeEvent(self, event):  # noqa: N802
        super().resizeEvent(event)
        self._redraw()

    def _redraw(self):
        base = self.source or self.result
        if base is None or base.isNull():
            return
        size = self.size()
        canvas = QtGui.QPixmap(base.size())
        canvas.fill(QtCore.Qt.black)
        painter = QtGui.QPainter(canvas)
        if self.source:
            painter.drawPixmap(canvas.rect(), self.source)
        if self.result and not self.result.isNull():
            painter.setOpacity(self.mix if self.source else 1.0)
            painter.drawPixmap(canvas.rect(), self.result)
        painter.end()
        self.setPixmap(canvas.scaled(size, QtCore.Qt.KeepAspectRatio, QtCore.Qt.SmoothTransformation))


# ---------------------------------------------------------------- panel principal

class ReaPanel(QtWidgets.QWidget):
    def __init__(self, parent=None):
        super().__init__(parent, QtCore.Qt.Window)
        self.setWindowTitle(f"{brand.PLUGIN_NAME} · scene")
        self.resize(430, 940)
        self.cfg = load_settings()
        self.presets = PresetStore()
        self.popen: subprocess.Popen | None = None
        self.source_path: Path | None = None
        self.last_result: str | None = None
        self.last_msg = "Listo."
        self.stderr_tail: list[str] = []
        self.log_path = rea_home() / "worker.log"
        self.ticker = QtCore.QTimer(self)
        self.ticker.setInterval(250)
        self.ticker.timeout.connect(self._tick)
        self._build_ui()
        self._reload_presets()

    # -- interfaz
    def _section(self, parent_layout, title: str):
        """Título de sección (Inter SemiBold, mayúsculas espaciadas) + tarjeta."""
        lbl = QtWidgets.QLabel(title)
        lbl.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=2.2, caps=True))
        lbl.setObjectName("Muted")
        card = QtWidgets.QFrame()
        card.setObjectName("Card")
        lay = QtWidgets.QVBoxLayout(card)
        lay.setContentsMargins(12, 12, 12, 12)
        lay.setSpacing(8)
        parent_layout.addWidget(lbl)
        parent_layout.addWidget(card)
        return lay

    def _field(self, layout, label: str, widget_or_layout):
        row = QtWidgets.QHBoxLayout()
        row.setSpacing(8)
        lbl = QtWidgets.QLabel(label)
        lbl.setObjectName("FieldLabel")
        lbl.setFont(brand.inter(8.5, QtGui.QFont.Light, spacing=0.6))
        lbl.setFixedWidth(78)
        row.addWidget(lbl)
        if isinstance(widget_or_layout, QtWidgets.QLayout):
            row.addLayout(widget_or_layout, 1)
        else:
            row.addWidget(widget_or_layout, 1)
        layout.addLayout(row)

    def _build_ui(self):
        self.setObjectName("Panel")
        self.setFont(brand.inter(9))  # fuente base que heredan todos los controles
        self.setStyleSheet(brand.stylesheet())
        outer = QtWidgets.QVBoxLayout(self)
        outer.setContentsMargins(16, 14, 16, 10)
        outer.setSpacing(6)

        # Encabezado: nombre del plugin + wordmark scene
        head = QtWidgets.QHBoxLayout()
        titles = QtWidgets.QVBoxLayout()
        titles.setSpacing(0)
        name = QtWidgets.QLabel(brand.PLUGIN_NAME)
        name.setFont(brand.inter(24, QtGui.QFont.Black, spacing=-0.6))
        tag = QtWidgets.QLabel(brand.TAGLINE)
        tag.setObjectName("Muted")
        tag.setFont(brand.inter(7, QtGui.QFont.Light, spacing=2.6))
        titles.addWidget(name)
        titles.addWidget(tag)
        head.addLayout(titles, 1)
        mark = QtWidgets.QLabel("scene")
        mark.setFont(brand.wordmark(20))
        mark.setStyleSheet(f"color: {brand.ORANGE};")
        mark.setAlignment(QtCore.Qt.AlignRight | QtCore.Qt.AlignVCenter)
        head.addWidget(mark)
        outer.addLayout(head)
        divider = QtWidgets.QFrame()
        divider.setObjectName("Divider")
        outer.addWidget(divider)
        outer.addSpacing(4)

        # Cuenta
        acc = self._section(outer, "Cuenta Higgsfield")
        a = QtWidgets.QHBoxLayout()
        self.btn_login = QtWidgets.QPushButton("Conectar")
        self.btn_balance = QtWidgets.QPushButton("Ver créditos")
        a.addWidget(self.btn_login)
        a.addWidget(self.btn_balance)
        acc.addLayout(a)

        # Fuente
        src = self._section(outer, "Fuente")
        self.cmb_source = QtWidgets.QComboBox()
        self.cmb_source.addItems(SOURCES)
        self._field(src, "Tomar de", self.cmb_source)
        self.btn_capture = QtWidgets.QPushButton("Capturar")
        src.addWidget(self.btn_capture)

        # Generar
        g = self._section(outer, "Generar")
        model_row = QtWidgets.QHBoxLayout()
        self.cmb_model = QtWidgets.QComboBox()
        self.cmb_model.setEditable(True)
        self.cmb_model.addItems(FALLBACK_MODELS)
        self.cmb_model.setCurrentText(self.cfg["model"])
        self.btn_models = QtWidgets.QPushButton("↻")
        self.btn_models.setObjectName("Ghost")
        self.btn_models.setToolTip("Cargar la lista de modelos de Higgsfield")
        self.btn_models.setFixedWidth(34)
        model_row.addWidget(self.cmb_model, 1)
        model_row.addWidget(self.btn_models)
        self._field(g, "Modelo", model_row)

        self.cmb_preset = QtWidgets.QComboBox()
        self._field(g, "Preset", self.cmb_preset)
        prow = QtWidgets.QHBoxLayout()
        self.btn_new = QtWidgets.QPushButton("Nuevo")
        self.btn_update = QtWidgets.QPushButton("Guardar")
        self.btn_update.setToolTip("Guardar el texto en el preset elegido")
        self.btn_delete = QtWidgets.QPushButton("Borrar")
        for b in (self.btn_new, self.btn_update, self.btn_delete):
            b.setObjectName("Ghost")
            prow.addWidget(b)
        g.addLayout(prow)
        self.txt_prompt = QtWidgets.QPlainTextEdit()
        self.txt_prompt.setFixedHeight(96)
        self.txt_prompt.setPlaceholderText("Describe la luz, la atmósfera y los materiales (en inglés funciona mejor).")
        g.addWidget(self.txt_prompt)

        res_row = QtWidgets.QHBoxLayout()
        self.res_group = QtWidgets.QButtonGroup(self)
        for r in RESOLUTIONS:
            rb = QtWidgets.QRadioButton(r.upper())
            rb.setProperty("res", r)
            rb.setChecked(r == self.cfg["resolution"])
            self.res_group.addButton(rb)
            res_row.addWidget(rb)
        res_row.addStretch(1)
        self._field(g, "Resolución", res_row)

        out_row = QtWidgets.QHBoxLayout()
        self.txt_out = QtWidgets.QLineEdit(self.cfg["output_dir"])
        self.btn_out = QtWidgets.QPushButton("…")
        self.btn_out.setObjectName("Ghost")
        self.btn_out.setFixedWidth(34)
        out_row.addWidget(self.txt_out, 1)
        out_row.addWidget(self.btn_out)
        self._field(g, "Guardar en", out_row)
        self.txt_name = QtWidgets.QLineEdit(self.cfg["base_name"])
        self._field(g, "Nombre", self.txt_name)

        self.btn_generate = QtWidgets.QPushButton("GENERAR")
        self.btn_generate.setObjectName("Primary")
        self.btn_generate.setFont(brand.inter(9.5, QtGui.QFont.Bold, spacing=2.4))
        self.btn_generate.setCursor(QtCore.Qt.PointingHandCursor)
        self.btn_cancel = QtWidgets.QPushButton("Cancelar")
        self.btn_cancel.setObjectName("Ghost")
        self.btn_cancel.setEnabled(False)
        gen_row = QtWidgets.QHBoxLayout()
        gen_row.addWidget(self.btn_generate, 3)
        gen_row.addWidget(self.btn_cancel, 1)
        g.addSpacing(2)
        g.addLayout(gen_row)

        # Resultado
        res_lbl = QtWidgets.QLabel("Resultado")
        res_lbl.setObjectName("Muted")
        res_lbl.setFont(brand.inter(7.5, QtGui.QFont.DemiBold, spacing=2.2, caps=True))
        outer.addWidget(res_lbl)
        self.view = CompareView()
        outer.addWidget(self.view, 1)
        mix_row = QtWidgets.QHBoxLayout()
        for text in ("RENDER", None, "IA"):
            if text is None:
                self.sld_mix = QtWidgets.QSlider(QtCore.Qt.Horizontal)
                self.sld_mix.setRange(0, 100)
                self.sld_mix.setValue(100)
                mix_row.addWidget(self.sld_mix, 1)
            else:
                lbl = QtWidgets.QLabel(text)
                lbl.setObjectName("Muted")
                lbl.setFont(brand.inter(7, QtGui.QFont.DemiBold, spacing=1.8))
                mix_row.addWidget(lbl)
        outer.addLayout(mix_row)
        bottom = QtWidgets.QHBoxLayout()
        self.btn_open = QtWidgets.QPushButton("Abrir carpeta")
        self.btn_update_plugin = QtWidgets.QPushButton("Actualizar plugin")
        self.btn_update_plugin.setToolTip("Descarga la última versión y reabre el panel")
        for b in (self.btn_open, self.btn_update_plugin):
            b.setObjectName("Ghost")
            bottom.addWidget(b, 1)
        outer.addLayout(bottom)

        self.lbl_status = QtWidgets.QLabel("Listo.")
        self.lbl_status.setObjectName("Status")
        self.lbl_status.setWordWrap(True)
        self.lbl_status.setFont(brand.inter(8.5))
        outer.addWidget(self.lbl_status)

        # Pie: firma del autor y marca
        divider2 = QtWidgets.QFrame()
        divider2.setObjectName("Divider")
        outer.addWidget(divider2)
        foot = QtWidgets.QHBoxLayout()
        credits = QtWidgets.QVBoxLayout()
        credits.setSpacing(0)
        author = QtWidgets.QLabel(brand.AUTHOR)
        author.setFont(brand.inter(7.5, QtGui.QFont.Medium, spacing=0.4))
        studio = QtWidgets.QLabel(f"{brand.STUDIO_LINE}  ·  v{brand.VERSION}")
        studio.setObjectName("Muted")
        studio.setFont(brand.inter(7, QtGui.QFont.Light, spacing=1.2))
        credits.addWidget(author)
        credits.addWidget(studio)
        foot.addLayout(credits, 1)
        small_mark = QtWidgets.QLabel("scene")
        small_mark.setFont(brand.wordmark(11))
        small_mark.setStyleSheet(f"color: {brand.ORANGE};")
        foot.addWidget(small_mark)
        outer.addLayout(foot)

        self.btn_login.clicked.connect(lambda: self._run_worker(["login"]))
        self.btn_balance.clicked.connect(lambda: self._run_worker(["balance"]))
        self.btn_models.clicked.connect(lambda: self._run_worker(["models"]))
        self.btn_capture.clicked.connect(self._capture)
        self.cmb_preset.currentTextChanged.connect(self._load_preset)
        self.btn_new.clicked.connect(self._new_preset)
        self.btn_update.clicked.connect(self._update_preset)
        self.btn_delete.clicked.connect(self._delete_preset)
        self.btn_out.clicked.connect(self._pick_out_dir)
        self.btn_generate.clicked.connect(self._generate)
        self.btn_cancel.clicked.connect(lambda: self._cancel())
        self.sld_mix.valueChanged.connect(lambda v: self.view.set_mix(v / 100.0))
        self.btn_open.clicked.connect(self._open_out_dir)
        self.btn_update_plugin.clicked.connect(self._update_plugin)

    # -- presets
    def _reload_presets(self, select: str | None = None):
        self.cmb_preset.blockSignals(True)
        self.cmb_preset.clear()
        self.cmb_preset.addItems(self.presets.names())
        self.cmb_preset.blockSignals(False)
        if select:
            self.cmb_preset.setCurrentText(select)
        self._load_preset(self.cmb_preset.currentText())

    def _load_preset(self, name: str):
        if name in self.presets.names():
            self.txt_prompt.setPlainText(self.presets.get(name))

    def _new_preset(self):
        name, ok = QtWidgets.QInputDialog.getText(self, "Nuevo preset", "Nombre del preset:")
        if ok and name:
            try:
                self.presets.create(name, self.txt_prompt.toPlainText())
                self._reload_presets(select=name.strip())
            except ValueError as exc:
                self._status(str(exc))

    def _update_preset(self):
        name = self.cmb_preset.currentText()
        if name:
            self.presets.update(name, self.txt_prompt.toPlainText())
            self._status(f"Preset '{name}' actualizado.")

    def _delete_preset(self):
        name = self.cmb_preset.currentText()
        if name and QtWidgets.QMessageBox.question(self, "Borrar preset", f"¿Borrar '{name}'?") == QtWidgets.QMessageBox.Yes:
            self.presets.delete(name)
            self._reload_presets()

    # -- captura
    def _capture(self) -> bool:
        choice = self.cmb_source.currentIndex()
        note = ""
        dest = rea_home() / "capture" / "source.png"
        try:
            if choice == 2:
                path, _ = QtWidgets.QFileDialog.getOpenFileName(self, "Elegir imagen", "", "Imágenes (*.png *.jpg *.jpeg)")
                if not path:
                    return False
                self.source_path = Path(path)
            elif rt is None:
                raise RuntimeError("La captura solo funciona dentro de 3ds Max.")
            elif choice == 0:
                self.source_path = capture_last_render(dest)
            else:
                self.source_path = capture_viewport(dest)
        except Exception as exc:
            self._status(f"Error al capturar: {exc}")
            return False
        self.view.source = None
        self.view.result = None  # el resultado anterior era de otra captura
        self.view.set_images(source=str(self.source_path))
        self._status(f"Imagen lista: {self.source_path.name}{note}")
        return True

    # -- generar
    def _generate(self):
        if self.source_path is None and not self._capture():
            return
        res = self.res_group.checkedButton().property("res")
        self.cfg.update({
            "model": self.cmb_model.currentText().strip(),
            "resolution": res,
            "output_dir": self.txt_out.text().strip(),
            "base_name": self.txt_name.text().strip() or "rea",
        })
        save_settings(self.cfg)
        self._run_worker([
            "generate", "--image", str(self.source_path),
            "--prompt", self.txt_prompt.toPlainText(),
            "--model", self.cfg["model"], "--resolution", res,
            "--out", self.cfg["output_dir"], "--name", self.cfg["base_name"],
        ])

    # -- proceso worker
    def _python(self) -> str | None:
        """Python del sistema con las dependencias. Se detecta una vez y se guarda en settings."""
        if getattr(self, "_python_ok", None):
            return self._python_ok
        self._status("Buscando tu instalación de Python...")
        QtWidgets.QApplication.processEvents()
        exe = find_python(self.cfg.get("python_exe", ""))
        if exe:
            self._python_ok = exe
            if self.cfg.get("python_exe") != exe:
                self.cfg["python_exe"] = exe
                save_settings(self.cfg)
        return exe

    def _busy_now(self) -> bool:
        return self.popen is not None and self.popen.poll() is None

    def _run_worker(self, args: list[str]):
        """Lanza 'python -m rea.worker' y lee su salida con un temporizador.

        No se usan señales de QProcess ni hilos: dentro de 3ds Max no siempre llegan. El
        worker escribe en archivos y el temporizador (que sí funciona en Max) los lee.
        """
        if self._busy_now():
            self._status("Espera a que termine la operación actual.")
            return
        python = self._python()
        if not python:
            self._status(
                "No encontré un Python con las dependencias instaladas. En una consola corre: "
                "python -m pip install -r requirements.txt  (dentro de la carpeta REA) y vuelve a intentar."
            )
            return
        env = {k: v for k, v in os.environ.items()
               if k not in ("PYTHONHOME", "PYTHONPATH", "PYTHONSTARTUP", "PYTHONEXECUTABLE")}
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONUNBUFFERED"] = "1"
        run_dir = rea_home() / "run"
        run_dir.mkdir(parents=True, exist_ok=True)
        self.out_path, self.err_path = run_dir / "stdout.txt", run_dir / "stderr.txt"
        self.out_fh = open(self.out_path, "wb")
        self.err_fh = open(self.err_path, "wb")
        self.out_offset = 0
        self.out_buffer = b""
        self.got_event = False
        self.stderr_tail = []
        self.log_path = rea_home() / "worker.log"
        self.run_label = f"{python} -m rea.worker {args[0]}"
        self._log(f"\n=== {QtCore.QDateTime.currentDateTime().toString('yyyy-MM-dd hh:mm:ss')} :: {self.run_label}")
        kwargs = {"creationflags": CREATE_NO_WINDOW} if os.name == "nt" else {}
        try:
            self.popen = subprocess.Popen(
                [python, "-m", "rea.worker", *args], cwd=str(REPO_ROOT), env=env,
                stdin=subprocess.DEVNULL, stdout=self.out_fh, stderr=self.err_fh, **kwargs,
            )
        except OSError as exc:
            self._close_files()
            self._status(f"No se pudo iniciar Python ('{python}'): {exc}")
            return
        self._set_busy(True)
        self.started_at = QtCore.QElapsedTimer()
        self.started_at.start()
        self._status("Trabajando...")
        self.ticker.start()

    def _tick(self):
        """Cada 250 ms: leer lo nuevo del worker, ver si terminó y actualizar el contador."""
        if self.popen is None:
            self.ticker.stop()
            return
        try:
            self._read_output()
            code = self.popen.poll()
            if code is not None:
                self._finish(code)
                return
            secs = self.started_at.elapsed() // 1000
            if not self.got_event and secs > NO_RESPONSE_SECONDS:
                self.cfg["python_exe"] = ""
                save_settings(self.cfg)
                self._python_ok = None
                self._cancel(reason=(
                    f"Python no respondió en {NO_RESPONSE_SECONDS} s. Mándame el archivo {self.log_path}"
                ))
                return
            if secs > WORKER_TIMEOUT_SECONDS:
                self._cancel(reason=f"Se canceló: no terminó en {WORKER_TIMEOUT_SECONDS // 60} min.")
                return
            self.lbl_status.setText(f"{self.last_msg}  ({secs} s)")
        except Exception as exc:  # nunca dejar que un error del panel tumbe 3ds Max
            self._cancel(reason=f"Error interno del panel: {exc}")

    def _read_output(self, final: bool = False):
        try:
            with open(self.out_path, "rb") as fh:
                fh.seek(self.out_offset)
                chunk = fh.read()
        except OSError:
            chunk = b""
        self.out_offset += len(chunk)
        self.out_buffer += chunk
        if final:  # al terminar, la última línea puede no traer salto de línea
            lines, self.out_buffer = self.out_buffer.split(b"\n"), b""
        else:
            *lines, self.out_buffer = self.out_buffer.split(b"\n")
        for raw in lines:
            line = raw.decode("utf-8", "replace").strip()
            if not line:
                continue
            self._log(line)
            self.got_event = True
            try:
                ev = json.loads(line)
            except ValueError:
                continue
            self._handle_event(ev)

    def _finish(self, code: int):
        self.ticker.stop()
        self._close_files()
        self._read_output(final=True)
        self.lbl_status.setText(self.last_msg)  # quitar el contador de segundos
        try:
            err = self.err_path.read_text(encoding="utf-8", errors="replace").strip()
        except OSError:
            err = ""
        if err:
            self._log(err)
            self.stderr_tail = [l for l in err.splitlines() if l.strip()][-20:]
        self.popen = None
        if code != 0 and not self.lbl_status.text().startswith(("Error", "Cancel", "Se canceló")):
            detail = self.stderr_tail[-1] if self.stderr_tail else f"código {code}"
            self._status(f"Error: {detail}  (detalle en {self.log_path})")
        self._set_busy(False)

    def _close_files(self):
        for fh in (getattr(self, "out_fh", None), getattr(self, "err_fh", None)):
            try:
                if fh:
                    fh.close()
            except OSError:
                pass

    def _cancel(self, reason: str = "Cancelado."):
        """Mata el proceso sin esperar (nada que pueda bloquear 3ds Max)."""
        self.ticker.stop()
        popen, self.popen = self.popen, None
        if popen is not None and popen.poll() is None:
            try:
                popen.kill()
            except OSError:
                pass
        self._close_files()
        self._log(f"--- {reason}")
        self._set_busy(False)
        self._status(reason)

    def _log(self, text: str):
        try:
            with open(self.log_path, "a", encoding="utf-8") as fh:
                fh.write(text.rstrip("\n") + "\n")
        except OSError:
            pass

    def _handle_event(self, ev: dict):
        kind = ev.get("event")
        if kind == "status":
            self._status(ev.get("msg", ""))
        elif kind == "login_url":
            self._status("Inicia sesión en el navegador que se abrió...")
        elif kind == "error":
            self._status(f"Error: {ev.get('msg')}")
        elif kind == "done":
            if "models" in ev:
                current = self.cmb_model.currentText()
                self.cmb_model.clear()
                self.cmb_model.addItems([m["id"] for m in ev["models"] if m.get("id")])
                self.cmb_model.setCurrentText(current)
                self._status(f"{len(ev['models'])} modelos cargados.")
            elif "path" in ev:
                self.last_result = ev["path"]
                self.view.set_images(result=self.last_result)
                self.sld_mix.setValue(100)
                self._status(ev.get("msg", "Listo."))
            elif "balance" in ev:
                self._status(f"{ev.get('msg', '')} Créditos: {_short(ev['balance'])}".strip())
            else:
                self._status(ev.get("msg", "Listo."))

    def closeEvent(self, event):  # noqa: N802
        # Al cerrar el panel con algo en marcha, se cancela sin bloquear 3ds Max.
        if self._busy_now():
            self._cancel("Cancelado al cerrar el panel.")
        super().closeEvent(event)

    # -- utilidades
    def _set_busy(self, busy: bool):
        for w in (self.btn_generate, self.btn_login, self.btn_balance, self.btn_models, self.btn_capture):
            w.setEnabled(not busy)
        self.btn_cancel.setEnabled(busy)

    def _status(self, msg: str):
        self.last_msg = msg
        self.lbl_status.setText(msg)
        state = "error" if msg.startswith(("Error", "No se", "Python no")) else ("ok" if msg.startswith("Listo") else "")
        if self.lbl_status.property("state") != state:
            self.lbl_status.setProperty("state", state)
            self.lbl_status.style().unpolish(self.lbl_status)
            self.lbl_status.style().polish(self.lbl_status)

    def _pick_out_dir(self):
        path = QtWidgets.QFileDialog.getExistingDirectory(self, "Carpeta de salida", self.txt_out.text())
        if path:
            self.txt_out.setText(path)

    def _open_out_dir(self):
        Path(self.txt_out.text()).mkdir(parents=True, exist_ok=True)
        QtGui.QDesktopServices.openUrl(QtCore.QUrl.fromLocalFile(self.txt_out.text()))

    # -- actualizar el plugin desde GitHub (git pull) y reabrir el panel
    def _update_plugin(self):
        if not (REPO_ROOT / ".git").exists():
            self._status(
                f"La carpeta {REPO_ROOT} no está conectada a GitHub (se instaló desde un ZIP). "
                "Instálala una vez con 'git clone' para poder actualizar desde aquí."
            )
            return
        if self._busy_now():
            self._status("Espera a que termine la operación actual.")
            return
        self._status("Buscando actualizaciones...")
        QtWidgets.QApplication.processEvents()
        kwargs = {"creationflags": CREATE_NO_WINDOW} if os.name == "nt" else {}
        try:
            res = subprocess.run(
                ["git", "pull", "--ff-only"], cwd=str(REPO_ROOT), capture_output=True,
                stdin=subprocess.DEVNULL, timeout=90, **kwargs,
            )
        except FileNotFoundError:
            self._status("No se encontró Git. Instala 'Git for Windows' (git-scm.com) y vuelve a intentar.")
            return
        except subprocess.TimeoutExpired:
            self._status("GitHub no respondió. Prueba de nuevo o actualiza desde la consola con 'git pull'.")
            return
        out = (res.stdout + res.stderr).decode("utf-8", "replace").strip()
        if res.returncode != 0:
            last = out.splitlines()[-1] if out else f"código {res.returncode}"
            self._status(f"No se pudo actualizar: {last}")
            return
        if "Already up to date" in out or "Ya está actualizado" in out:
            self._status("Ya tienes la última versión.")
            return
        self._status("Actualizado. Reabriendo el panel...")
        QtCore.QTimer.singleShot(300, lambda: _reopen_panel(self))


def _reopen_panel(current=None):
    """Vuelve a ejecutar este archivo: carga el código nuevo y reemplaza el panel abierto."""
    import runpy

    try:
        runpy.run_path(str(PANEL_FILE), run_name="__main__")
    except Exception as exc:  # si falla, avisar en vez de quedarse quieto
        if current is not None:
            try:
                current._status(f"Actualizado, pero no se pudo reabrir solo ({exc}). Ciérralo y ábrelo con el botón REA.")
            except RuntimeError:
                pass


def _short(balance) -> str:
    if isinstance(balance, dict):
        for key in ("credits", "available_credits", "balance"):
            if key in balance:
                return str(balance[key])
    return str(balance)[:120]


def _max_main_window():
    try:
        import qtmax
        return qtmax.GetQMaxMainWindow()
    except ImportError:
        return None


def show():
    # El panel abierto se guarda en 'builtins' para sobrevivir cuando el archivo se vuelve a ejecutar.
    import builtins

    old = getattr(builtins, "_rea_panel", None)
    if old is not None:
        try:
            old.close()
            old.deleteLater()
        except RuntimeError:
            pass  # ya estaba destruido
    panel = ReaPanel(_max_main_window())
    panel.show()
    builtins._rea_panel = panel
    return panel


if __name__ == "__main__":
    if QtWidgets.QApplication.instance() is None:  # ejecución fuera de 3ds Max
        app = QtWidgets.QApplication(sys.argv)
        show()
        app.exec()
    else:
        show()
