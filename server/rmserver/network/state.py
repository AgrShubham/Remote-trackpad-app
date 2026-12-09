"""Centralized runtime telemetry, connected clients, and diagnostic log buffer."""

from collections import deque
import time


class ServerState:
    """Holds live server status, connected clients, packet counters, and logs."""

    def __init__(self, max_logs: int = 100):
        self.inputs_paused: bool = False
        self.active_clients: dict[str, dict] = {}
        self.recent_logs: deque[dict] = deque(maxlen=max_logs)
        self.total_udp: int = 0
        self.total_tcp: int = 0
        self.udp_rate: int = 0
        self._last_rate_time: float = time.time()
        self._counter: int = 0

    def log_event(self, level: str, msg: str) -> None:
        self.recent_logs.append({
            "time": time.strftime("%H:%M:%S"),
            "level": level,
            "msg": msg,
        })

    def record_udp_packet(self) -> None:
        self.total_udp += 1
        self._counter += 1

    def record_tcp_packet(self) -> None:
        self.total_tcp += 1

    def compute_udp_rate(self) -> int:
        now = time.time()
        elapsed = now - self._last_rate_time
        if elapsed >= 1.0:
            self.udp_rate = int(self._counter / elapsed)
            self._counter = 0
            self._last_rate_time = now
        return self.udp_rate

    def snapshot_clients(self) -> list[dict]:
        now = time.time()
        return [
            {
                "sid": sid,
                "ip": c.get("ip", "Unknown"),
                "user_agent": c.get("user_agent", ""),
                "connected_seconds": int(now - c.get("connected_at", now)),
                "ping_ms": c.get("ping_ms", 0),
                "packets": c.get("packets", 0),
            }
            for sid, c in list(self.active_clients.items())
        ]

