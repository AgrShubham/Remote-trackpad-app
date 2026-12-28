"""Ultra-low-latency UDP input server (Port 5002) for motion, scroll, and XInput."""

import socket

from rmserver.config import UDP_INPUT_PORT
from rmserver.input.gamepad import XInputGamepadEngine
from rmserver.input.mouse import MouseEngine
from rmserver.network.state import ServerState


def parse_udp_packet(raw_data: bytes):
    """Parse a raw UDP input packet into (cmd, arg1, arg2) or None if invalid."""
    msg = raw_data.decode("utf-8", errors="ignore").strip()
    parts = msg.split()
    if len(parts) < 3:
        return None
    cmd = parts[0]
    if cmd not in ("M", "S", "XL", "XR", "XT"):
        return None
    try:
        v1 = float(parts[1])
        v2 = float(parts[2])
    except ValueError:
        return None
    return cmd, v1, v2


def run_udp_input_server(
    state: ServerState,
    mouse_engine: MouseEngine,
    xinput_engine: XInputGamepadEngine,
    port: int = UDP_INPUT_PORT,
) -> None:
    """Listen on UDP port 5002 and dispatch motion/scroll/XInput commands directly."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    except Exception:
        pass

    try:
        sock.bind(("0.0.0.0", port))
        print(f"  * UDP Motion Engine: Active on port {port} (<1ms direct pipeline)", flush=True)
    except Exception as exc:
        print(f"  * Warning: Failed to bind UDP Motion Engine on port {port}: {exc}", flush=True)
        return

    while True:
        try:
            data, addr = sock.recvfrom(256)
            if not data:
                continue
            if state.require_pin and addr[0] not in state.authorized_ips:
                continue
            state.record_udp_packet()
            if state.inputs_paused:
                continue

            parsed = parse_udp_packet(data)
            if parsed is None:
                continue
            cmd, v1, v2 = parsed
            if cmd == "M":
                mouse_engine.move_delta(v1, v2)
            elif cmd == "S":
                mouse_engine.scroll(v1, v2)
            elif cmd == "XL":
                xinput_engine.set_stick("L", max(-1.0, min(1.0, v1)), max(-1.0, min(1.0, v2)))
            elif cmd == "XR":
                xinput_engine.set_stick("R", max(-1.0, min(1.0, v1)), max(-1.0, min(1.0, v2)))
            elif cmd == "XT":
                xinput_engine.set_triggers(max(0.0, min(1.0, v1)), max(0.0, min(1.0, v2)))
        except Exception:
            pass

