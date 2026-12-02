import io
import time
import threading
from gevent.event import Event
from gevent.pywsgi import WSGIServer
from geventwebsocket.handler import WebSocketHandler
from PIL import Image

try:
    import numpy as np
except ImportError:
    np = None

try:
    import pyvirtualcam
except ImportError:
    pyvirtualcam = None


class StreamChannel:
    """Thread/greenlet-safe single-slot frame buffer that drops stale frames to keep latency low."""

    def __init__(self, name: str, on_frame=None):
        self.name = name
        self.on_frame = on_frame
        self.latest_frame: bytes | None = None
        self.frame_id: int = 0
        self.active: bool = False
        self.last_frame_at: float = 0.0
        self.fps: float = 0.0
        self._fps_count: int = 0
        self._fps_window_start: float = time.time()
        self._event = Event()

    def push_frame(self, data: bytes):
        if not data:
            return
        now = time.time()
        self.latest_frame = data
        self.frame_id += 1
        self.active = True
        self.last_frame_at = now

        self._fps_count += 1
        elapsed = now - self._fps_window_start
        if elapsed >= 1.0:
            self.fps = round(self._fps_count / elapsed, 1)
            self._fps_count = 0
            self._fps_window_start = now

        self._event.set()
        self._event.clear()

        if self.on_frame:
            self.on_frame(data)

    def mark_inactive(self):
        self.active = False
        self.fps = 0.0
        self._event.set()
        self._event.clear()

    def wait_next_frame(self, last_seen_id: int, timeout: float = 2.0):
        if self.frame_id != last_seen_id and self.latest_frame is not None:
            return self.frame_id, self.latest_frame
        self._event.wait(timeout=timeout)
        if self.frame_id != last_seen_id and self.latest_frame is not None:
            return self.frame_id, self.latest_frame
        return last_seen_id, None

    def get_status(self):
        is_live = self.active and (time.time() - self.last_frame_at < 3.0)
        return {
            "active": is_live,
            "fps": self.fps if is_live else 0.0,
            "frame_id": self.frame_id,
        }


class VirtualCamFeeder:
    """Feeds incoming JPEG frames into a Windows Virtual Camera (OBS Virtual Cam / UnityCapture) if available."""

    def __init__(self):
        self._cam = None
        self._width = 0
        self._height = 0
        self._lock = threading.Lock()
        self._available = False
        self._backend = None
        self._error = None
        self.probe_backend()

    def probe_backend(self):
        if pyvirtualcam is None or np is None:
            self._available = False
            self._backend = None
            self._error = "pyvirtualcam or numpy not installed"
            return False

        try:
            with pyvirtualcam.Camera(width=1280, height=720, fps=30) as cam:
                self._backend = cam.device
                self._available = True
                self._error = None
                return True
        except Exception as exc:
            self._available = False
            self._backend = None
            self._error = str(exc)
            return False

    @staticmethod
    def _fit_to_16_9(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
        """Aspect-fit any portrait or landscape phone frame cleanly into standard 16:9 Virtual Cam dimensions."""
        src_w, src_h = img.size
        if src_w == target_w and src_h == target_h:
            return img
        scale = min(target_w / max(1, src_w), target_h / max(1, src_h))
        fit_w = max(2, int(round(src_w * scale)))
        fit_h = max(2, int(round(src_h * scale)))
        resized = img.resize((fit_w, fit_h), Image.Resampling.BILINEAR)
        canvas = Image.new("RGB", (target_w, target_h), (0, 0, 0))
        canvas.paste(resized, ((target_w - fit_w) // 2, (target_h - fit_h) // 2))
        return canvas

    def send_jpeg(self, jpeg_bytes: bytes):
        if pyvirtualcam is None or np is None:
            return
        try:
            img = Image.open(io.BytesIO(jpeg_bytes)).convert("RGB")
            src_w, src_h = img.size
            # Standardize to 1080p or 720p 16:9 so Zoom / Teams / Meet / Discord always accept the feed
            if src_w >= 1600 or src_h >= 1600:
                target_w, target_h = 1920, 1080
            else:
                target_w, target_h = 1280, 720
            fitted = self._fit_to_16_9(img, target_w, target_h)
            arr = np.asarray(fitted, dtype=np.uint8)
        except Exception:
            return

        with self._lock:
            try:
                if self._cam is None or self._width != target_w or self._height != target_h:
                    self._close_locked()
                    self._cam = pyvirtualcam.Camera(
                        width=target_w,
                        height=target_h,
                        fps=30,
                        fmt=pyvirtualcam.PixelFormat.RGB,
                    )
                    self._width = target_w
                    self._height = target_h
                    self._backend = self._cam.device
                    self._available = True
                    self._error = None
                self._cam.send(arr)
            except Exception as exc:
                self._error = str(exc)
                self._close_locked()

    def _close_locked(self):
        if self._cam is not None:
            try:
                self._cam.close()
            except Exception:
                pass
            self._cam = None
            self._width = 0
            self._height = 0

    def stop(self):
        with self._lock:
            self._close_locked()

    def get_status(self):
        return {
            "available": self._available,
            "active": self._cam is not None,
            "backend": self._backend,
            "resolution": f"{self._width}x{self._height}" if self._cam else None,
            "error": self._error,
        }


class MediaHub:
    """Coordinates Screen Mirroring and HD Phone Webcam streams across WebSocket, MJPEG, and Virtual Cam."""

    def __init__(self, media_port: int = 5003):
        self.media_port = media_port
        self.virtual_cam = VirtualCamFeeder()
        self.mirror = StreamChannel("mirror")
        self.webcam = StreamChannel("webcam", on_frame=self.virtual_cam.send_jpeg)

    def _handle_ws_app(self, environ, start_response):
        ws = environ.get("wsgi.websocket")
        path = environ.get("PATH_INFO", "/")
        query = environ.get("QUERY_STRING", "")

        if ws is None:
            start_response("200 OK", [("Content-Type", "text/plain")])
            return [b"Remote Trackpad Pro Media WebSocket Server"]

        channel = None
        if path.startswith("/ws/mirror"):
            channel = self.mirror
        elif path.startswith("/ws/webcam"):
            channel = self.webcam

        if channel is None:
            ws.close()
            return []

        is_viewer = "role=viewer" in query
        if is_viewer:
            last_id = 0
            try:
                while not ws.closed:
                    last_id, frame = channel.wait_next_frame(last_id, timeout=1.0)
                    if frame is not None:
                        ws.send(frame, binary=True)
            except Exception:
                pass
            return []

        # Publisher (Android phone)
        try:
            while not ws.closed:
                msg = ws.receive()
                if msg is None:
                    break
                if isinstance(msg, (bytes, bytearray)):
                    channel.push_frame(bytes(msg))
        except Exception:
            pass
        finally:
            channel.mark_inactive()
            if channel is self.webcam:
                self.virtual_cam.stop()
        return []

    def start_ws_server(self):
        server = WSGIServer(
            ("0.0.0.0", self.media_port),
            self._handle_ws_app,
            handler_class=WebSocketHandler,
            log=None,
        )
        server.serve_forever()

    def mjpeg_generator(self, channel_name: str):
        channel = self.mirror if channel_name == "mirror" else self.webcam
        last_id = 0
        while True:
            last_id, frame = channel.wait_next_frame(last_id, timeout=1.5)
            if frame is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    b"Content-Length: " + str(len(frame)).encode("ascii") + b"\r\n\r\n"
                    + frame
                    + b"\r\n"
                )

    def get_status(self):
        return {
            "media_port": self.media_port,
            "mirror": self.mirror.get_status(),
            "webcam": self.webcam.get_status(),
            "virtual_cam": self.virtual_cam.get_status(),
        }

