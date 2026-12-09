"""Gevent worker engine and subprocess supervisor for clean GUI/network isolation."""

import os
import subprocess
import sys
import threading
import time

from rmserver.config import APP_EXE_PATH, HTTP_PORT, MEDIA_WS_PORT, STATIC_DIR, TEMPLATES_DIR, UDP_BEACON_PORT, UDP_INPUT_PORT


def run_worker(
    port: int = HTTP_PORT,
    udp_beacon_port: int = UDP_BEACON_PORT,
    udp_input_port: int = UDP_INPUT_PORT,
    media_port: int = MEDIA_WS_PORT,
) -> None:
    """Run the pure-gevent networking, input, media, and discovery worker."""
    from gevent import monkey
    monkey.patch_all()

    from flask import Flask
    from flask_socketio import SocketIO

    from rmserver.input.gamepad import KeyboardGamepadEngine, XInputGamepadEngine
    from rmserver.input.keyboard import KeyboardEngine
    from rmserver.input.mouse import MouseEngine
    from rmserver.media.hub import MediaHub
    from rmserver.network.discovery import run_udp_discovery_beacon
    from rmserver.network.routes import register_routes
    from rmserver.network.socket_events import register_socket_events
    from rmserver.network.state import ServerState
    from rmserver.network.udp_input import run_udp_input_server
    from rmserver.system.network import get_lan_ip

    app = Flask(__name__, template_folder=TEMPLATES_DIR, static_folder=STATIC_DIR)
    socketio = SocketIO(app, cors_allowed_origins="*", async_mode="gevent")

    state = ServerState()
    mouse_engine = MouseEngine()
    keyboard_engine = KeyboardEngine()
    kb_gamepad = KeyboardGamepadEngine(keyboard_engine, mouse_engine)
    xinput_gamepad = XInputGamepadEngine()
    media_hub = MediaHub(media_port=media_port)

    register_routes(app, state, media_hub)
    register_socket_events(
        socketio,
        state,
        mouse_engine,
        keyboard_engine,
        kb_gamepad,
        xinput_gamepad,
        media_hub,
    )

    lan_ip = get_lan_ip()
    print(f"Remote Trackpad Pro Worker active on http://{lan_ip}:{port}", flush=True)

    threading.Thread(target=media_hub.start_ws_server, daemon=True).start()
    threading.Thread(
        target=run_udp_input_server,
        args=(state, mouse_engine, xinput_gamepad, udp_input_port),
        daemon=True,
    ).start()
    threading.Thread(
        target=run_udp_discovery_beacon,
        args=(port, udp_beacon_port, udp_input_port),
        daemon=True,
    ).start()

    socketio.run(app, host="0.0.0.0", port=port, debug=False, use_reloader=False)


class WorkerSupervisor:
    """Manages the isolated background worker subprocess with automatic restart."""

    def __init__(self):
        self.proc: subprocess.Popen | None = None
        self.active = True

    def start(self) -> None:
        if getattr(sys, "frozen", False):
            cmd = [APP_EXE_PATH, "--worker"]
        else:
            cmd = [sys.executable, APP_EXE_PATH, "--worker"]

        kwargs: dict = {}
        if sys.platform == "win32":
            startupinfo = subprocess.STARTUPINFO()
            startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
            kwargs["startupinfo"] = startupinfo
            kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW

        try:
            self.proc = subprocess.Popen(cmd, **kwargs)
        except Exception as exc:
            print("Failed to spawn worker process:", exc)

    def stop(self) -> None:
        self.active = False
        if self.proc:
            try:
                self.proc.terminate()
                self.proc.wait(timeout=2)
            except Exception:
                try:
                    self.proc.kill()
                except Exception:
                    pass
            self.proc = None

    def start_watchdog(self) -> None:
        def _loop():
            while self.active:
                time.sleep(3)
                if not self.active:
                    break
                if self.proc and self.proc.poll() is not None:
                    print("Server worker terminated unexpectedly. Auto-restarting...")
                    self.start()

        threading.Thread(target=_loop, daemon=True).start()

