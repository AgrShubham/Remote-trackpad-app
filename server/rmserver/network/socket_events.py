"""Flask-SocketIO event handlers for mouse, keyboard, gamepad, XInput, and media."""

import time
import webbrowser
from flask import request
from flask_socketio import SocketIO

from rmserver.config import HTTP_PORT
from rmserver.input.gamepad import KeyboardGamepadEngine, XInputGamepadEngine
from rmserver.input.keyboard import KeyboardEngine
from rmserver.input.mouse import MouseEngine
from rmserver.media.hub import MediaHub
from rmserver.network.state import ServerState


def register_socket_events(
    socketio: SocketIO,
    state: ServerState,
    mouse_engine: MouseEngine,
    keyboard_engine: KeyboardEngine,
    kb_gamepad: KeyboardGamepadEngine,
    xinput_gamepad: XInputGamepadEngine,
    media_hub: MediaHub,
) -> None:
    """Register all Socket.IO event handlers on the SocketIO instance."""

    @socketio.on("connect")
    def handle_connect(auth=None):
        sid = request.sid
        ip = request.remote_addr or "Unknown"
        if state.require_pin:
            pin = auth.get("pin") if isinstance(auth, dict) else None
            if not pin:
                pin = request.args.get("pin")
            if not state.verify_pin(pin):
                state.log_event("AUTH_REJECT", f"Rejected unauthorized client: {ip}")
                return False
            state.authorized_ips.add(ip)

        agent = request.headers.get("User-Agent", "Remote Mouse Client")
        state.active_clients[sid] = {
            "sid": sid,
            "ip": ip,
            "user_agent": agent,
            "connected_at": time.time(),
            "last_seen": time.time(),
            "ping_ms": 0,
            "packets": 0,
        }
        state.log_event("CONNECT", f"Client connected: {ip}")
        print(f"\n>>> [CLIENT CONNECTED] SID: {sid} from IP: {ip}", flush=True)

    @socketio.on("disconnect")
    def handle_disconnect():
        sid = request.sid
        client = state.active_clients.pop(sid, None)
        ip = client["ip"] if client else "Unknown"
        if ip != "Unknown" and not any(c.get("ip") == ip for c in state.active_clients.values()):
            state.authorized_ips.discard(ip)
        state.log_event("DISCONNECT", f"Client disconnected: {ip}")
        print(f"\n<<< [CLIENT DISCONNECTED] SID: {sid}", flush=True)

    @socketio.on("ping_check")
    def handle_ping_check():
        sid = request.sid
        if sid in state.active_clients:
            state.active_clients[sid]["last_seen"] = time.time()
        return {"status": "ok", "paused": state.inputs_paused}

    @socketio.on("move")
    def handle_move(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            mouse_engine.move_delta(float(data.get("dx", 0)), float(data.get("dy", 0)))
        except Exception as exc:
            print("Error in move:", exc, flush=True)

    @socketio.on("click")
    def handle_click(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            mouse_engine.click(data.get("button", "left"), int(data.get("count", 1)))
        except Exception as exc:
            print("Error in click:", exc, flush=True)

    @socketio.on("mouse_down")
    def handle_mouse_down(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            mouse_engine.mouse_down(data.get("button", "left"))
        except Exception as exc:
            print("Error in mouse_down:", exc, flush=True)

    @socketio.on("mouse_up")
    def handle_mouse_up(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            mouse_engine.mouse_up(data.get("button", "left"))
        except Exception as exc:
            print("Error in mouse_up:", exc, flush=True)

    @socketio.on("scroll")
    def handle_scroll(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            dx = float(data.get("dx", 0))
            dy = float(data.get("dy", 0))
            if dx != 0 or dy != 0:
                mouse_engine.scroll(dx, dy)
        except Exception as exc:
            print("Error in scroll:", exc, flush=True)

    @socketio.on("text")
    def handle_text(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            keyboard_engine.type_text(data.get("text", ""))
        except Exception as exc:
            print("Error in text:", exc, flush=True)

    @socketio.on("key")
    def handle_key(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            keyboard_engine.send_key(data.get("name"), data.get("action", "tap"))
        except Exception as exc:
            print("Error in key:", exc)

    @socketio.on("gamepad_button_down")
    def handle_gamepad_button_down(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            kb_gamepad.button_down(data.get("input"))
        except Exception as exc:
            print("Error in gamepad_button_down:", exc)

    @socketio.on("gamepad_button_up")
    def handle_gamepad_button_up(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            kb_gamepad.button_up(data.get("input"))
        except Exception as exc:
            print("Error in gamepad_button_up:", exc)

    @socketio.on("gamepad_stick_sync")
    def handle_gamepad_stick_sync(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            kb_gamepad.sync_stick(data.get("keys", []))
        except Exception as exc:
            print("Error in gamepad_stick_sync:", exc)

    @socketio.on("gamepad_release_all")
    def handle_gamepad_release_all():
        try:
            kb_gamepad.release_all()
            xinput_gamepad.release_all()
        except Exception as exc:
            print("Error in gamepad_release_all:", exc)

    @socketio.on("get_xinput_status")
    def handle_get_xinput_status():
        gp = xinput_gamepad.get_gamepad()
        socketio.emit("xinput_status", {"available": gp is not None})

    @socketio.on("xinput_button_down")
    def handle_xinput_button_down(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            xinput_gamepad.button_down(data.get("button", ""))
        except Exception as exc:
            print("Error in xinput_button_down:", exc)

    @socketio.on("xinput_button_up")
    def handle_xinput_button_up(data):
        if state.inputs_paused:
            return
        state.record_tcp_packet()
        try:
            xinput_gamepad.button_up(data.get("button", ""))
        except Exception as exc:
            print("Error in xinput_button_up:", exc)

    @socketio.on("xinput_stick")
    def handle_xinput_stick(data):
        if state.inputs_paused:
            return
        try:
            side = str(data.get("side", "L")).upper()
            x = max(-1.0, min(1.0, float(data.get("x", 0.0))))
            y = max(-1.0, min(1.0, float(data.get("y", 0.0))))
            xinput_gamepad.set_stick(side, x, y)
        except Exception as exc:
            print("Error in xinput_stick:", exc)

    @socketio.on("xinput_release_all")
    def handle_xinput_release_all():
        xinput_gamepad.release_all()

    @socketio.on("get_media_status")
    def handle_get_media_status():
        socketio.emit("media_status", media_hub.get_status())

    @socketio.on("open_pc_url")
    def handle_open_pc_url(data=None):
        path = "/"
        if isinstance(data, dict):
            req_path = str(data.get("path", "/"))
            if req_path in ("/", "/mirror", "/webcam"):
                path = req_path
        url = f"http://127.0.0.1:{HTTP_PORT}{path}"
        try:
            webbrowser.open(url)
            state.log_event("SYSTEM", f"Opened {url} on PC browser")
        except Exception as exc:
            state.log_event("WARN", f"Could not open {url}: {exc}")

