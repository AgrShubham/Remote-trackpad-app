"""Single-frame buffered stream channel with FPS tracking and subscriber wakeup."""

import time
from gevent.event import Event


class StreamChannel:
    """Thread/greenlet-safe single-frame buffer for a live JPEG stream."""

    def __init__(self, name: str, on_frame=None):
        self.name = name
        self.on_frame = on_frame
        self.latest_frame: bytes | None = None
        self.frame_id = 0
        self.active = False
        self.fps = 0.0
        self.last_frame_ts = 0.0
        self._fps_count = 0
        self._fps_window_start = time.time()
        self._event = Event()

    def push_frame(self, data: bytes) -> None:
        now = time.time()
        self.latest_frame = data
        self.frame_id += 1
        self.active = True
        self.last_frame_ts = now

        self._fps_count += 1
        elapsed = now - self._fps_window_start
        if elapsed >= 1.0:
            self.fps = round(self._fps_count / elapsed, 1)
            self._fps_count = 0
            self._fps_window_start = now

        self._event.set()
        self._event.clear()

        if self.on_frame is not None:
            try:
                self.on_frame(data)
            except Exception:
                pass

    def mark_inactive(self) -> None:
        self.active = False
        self.fps = 0.0
        self._event.set()
        self._event.clear()

    def wait_next_frame(self, last_seen_id: int, timeout: float = 2.0):
        if self.frame_id > last_seen_id and self.latest_frame is not None:
            return self.frame_id, self.latest_frame
        self._event.wait(timeout=timeout)
        if self.frame_id > last_seen_id and self.latest_frame is not None:
            return self.frame_id, self.latest_frame
        return last_seen_id, None

    def get_status(self) -> dict:
        is_recent = self.active and (time.time() - self.last_frame_ts < 3.5)
        return {
            "active": is_recent,
            "fps": self.fps if is_recent else 0.0,
            "frame_id": self.frame_id,
        }

