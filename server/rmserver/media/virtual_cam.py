"""Optional Virtual Camera bridge (OBS Virtual Camera / UnityCapture via pyvirtualcam)."""

import io
import threading
from PIL import Image

try:
    import numpy as np
    import pyvirtualcam
    _HAS_VIRTUALCAM = True
except Exception:
    np = None
    pyvirtualcam = None
    _HAS_VIRTUALCAM = False


class VirtualCamFeeder:
    """Feeds normalized 16:9 HD phone webcam frames into a system virtual camera."""

    def __init__(self):
        self._cam = None
        self._width = 0
        self._height = 0
        self._lock = threading.Lock()
        self.available = False
        self.backend_name: str | None = None
        self.last_error: str | None = None
        self.probe_backend()

    def probe_backend(self) -> bool:
        if not _HAS_VIRTUALCAM:
            self.available = False
            self.last_error = "pyvirtualcam or numpy not installed"
            return False
        try:
            with pyvirtualcam.Camera(width=1280, height=720, fps=30) as cam:
                self.backend_name = cam.backend
                self.available = True
                self.last_error = None
                return True
        except Exception as exc:
            self.available = False
            self.last_error = str(exc)
            return False

    @staticmethod
    def _fit_to_16_9(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
        """Fit any portrait/landscape phone frame into 16:9 canvas with matte letterbox."""
        if img.width == target_w and img.height == target_h:
            return img
        scale = min(target_w / img.width, target_h / img.height)
        new_w = max(2, int(round(img.width * scale)))
        new_h = max(2, int(round(img.height * scale)))
        resized = img.resize((new_w, new_h), Image.Resampling.BILINEAR)
        canvas = Image.new("RGB", (target_w, target_h), (10, 11, 15))
        canvas.paste(resized, ((target_w - new_w) // 2, (target_h - new_h) // 2))
        return canvas

    def send_jpeg(self, jpeg_bytes: bytes) -> None:
        if not _HAS_VIRTUALCAM:
            return
        try:
            img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
            target_w, target_h = (1920, 1080) if max(img.width, img.height) >= 1600 else (1280, 720)
            img = self._fit_to_16_9(img, target_w, target_h)
            frame_rgb = np.asarray(img, dtype=np.uint8)
        except Exception:
            return

        with self._lock:
            try:
                if self._cam is None or self._width != target_w or self._height != target_h:
                    self._close_locked()
                    self._cam = pyvirtualcam.Camera(width=target_w, height=target_h, fps=30)
                    self._width = target_w
                    self._height = target_h
                    self.available = True
                    self.backend_name = self._cam.backend
                    self.last_error = None
                self._cam.send(frame_rgb)
            except Exception as exc:
                self.last_error = str(exc)
                self.available = False
                self._close_locked()

    def _close_locked(self) -> None:
        if self._cam is not None:
            try:
                self._cam.close()
            except Exception:
                pass
            self._cam = None
            self._width = 0
            self._height = 0

    def stop(self) -> None:
        with self._lock:
            self._close_locked()

    def get_status(self) -> dict:
        return {
            "available": self.available,
            "active": self._cam is not None,
            "backend": self.backend_name,
            "resolution": f"{self._width}x{self._height}" if self._cam else None,
            "error": self.last_error,
        }

