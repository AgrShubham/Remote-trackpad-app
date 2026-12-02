from gevent import monkey
monkey.patch_all()

import os
import socket
import threading
import json
import time
import webbrowser

try:
    import qrcode
except ImportError:
    qrcode = None

from flask import Flask, render_template, Response
from flask_socketio import SocketIO
from pynput.mouse import Controller as MouseController, Button
from pynput.keyboard import Controller as KeyboardController, Key
from media_hub import MediaHub

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
# Explicitly tell Flask where templates and static files are
app = Flask(
    __name__,
    template_folder=os.path.join(BASE_DIR, "templates"),
    static_folder=os.path.join(BASE_DIR, "static"),
)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="gevent")

mouse = MouseController()
keyboard = KeyboardController()

# Map simple string names from client -> pynput Key objects
KEY_MAP = {
    # Basic control keys
    "enter": Key.enter,
    "backspace": Key.backspace,
    "tab": Key.tab,
    "esc": Key.esc,
    "space": Key.space,
    "shift": Key.shift,
    "shift_l": Key.shift_l,
    "shift_r": Key.shift_r,
    "ctrl": Key.ctrl,
    "ctrl_l": Key.ctrl_l,
    "ctrl_r": Key.ctrl_r,
    "alt": Key.alt,
    "alt_l": Key.alt_l,
    "alt_r": Key.alt_r,
    "caps_lock": Key.caps_lock,
    "cmd": Key.cmd,
    "win": Key.cmd,
    "up": Key.up,
    "down": Key.down,
    "left": Key.left,
    "right": Key.right,
    "delete": Key.delete,
    "home": Key.home,
    "end": Key.end,
    "page_up": Key.page_up,
    "page_down": Key.page_down,

    # Function keys F1 - F12
    "f1": Key.f1,
    "f2": Key.f2,
    "f3": Key.f3,
    "f4": Key.f4,
    "f5": Key.f5,
    "f6": Key.f6,
    "f7": Key.f7,
    "f8": Key.f8,
    "f9": Key.f9,
    "f10": Key.f10,
    "f11": Key.f11,
    "f12": Key.f12,
}

# Safely register OS-optional keys (macOS lacks insert, print_screen, scroll_lock, pause)
for _key_name in (
    "insert",
    "print_screen",
    "scroll_lock",
    "pause",
    "media_play_pause",
    "media_next",
    "media_previous",
    "media_volume_up",
    "media_volume_down",
    "media_volume_mute",
):
    _resolved = getattr(Key, _key_name, None)
    if _resolved is not None:
        KEY_MAP[_key_name] = _resolved


# ----------------- Real-Time Server State & Telemetry ----------------- #
from collections import deque
from flask import request, jsonify

inputs_paused = False
active_clients = {}
packet_stats = {
    "total_udp": 0,
    "total_tcp": 0,
    "udp_rate": 0,
    "_last_rate_time": time.time(),
    "_counter": 0,
}
recent_logs = deque(maxlen=100)

def log_event(level: str, msg: str):
    entry = {
        "time": time.strftime("%H:%M:%S"),
        "level": level,
        "msg": msg
    }
    recent_logs.append(entry)

@app.route("/")
def index():
    return render_template("index.html")


media_hub = MediaHub(media_port=5003)


@app.route("/mirror")
def mirror_viewer():
    return render_template(
        "stream_viewer.html",
        mode="mirror",
        title="Screen Mirroring",
        media_port=media_hub.media_port,
    )


@app.route("/webcam")
def webcam_viewer():
    return render_template(
        "stream_viewer.html",
        mode="webcam",
        title="HD Phone Webcam",
        media_port=media_hub.media_port,
    )


@app.route("/stream/<channel_name>.mjpg")
def mjpeg_stream(channel_name):
    if channel_name not in ("mirror", "webcam"):
        return Response("Not found", status=404)
    return Response(
        media_hub.mjpeg_generator(channel_name),
        mimetype="multipart/x-mixed-replace; boundary=frame",
    )


@app.route("/api/media/status", methods=["GET"])
def api_media_status():
    return jsonify(media_hub.get_status())


@app.route("/api/media/probe_vcam", methods=["POST", "GET"])
def api_probe_vcam():
    media_hub.virtual_cam.probe_backend()
    return jsonify(media_hub.virtual_cam.get_status())

@app.route("/api/status", methods=["GET"])
def api_status():
    global packet_stats
    now = time.time()
    elapsed = now - packet_stats["_last_rate_time"]
    if elapsed >= 1.0:
        packet_stats["udp_rate"] = int(packet_stats["_counter"] / elapsed)
        packet_stats["_counter"] = 0
        packet_stats["_last_rate_time"] = now

    clients_list = []
    for sid, c in list(active_clients.items()):
        clients_list.append({
            "sid": sid,
            "ip": c.get("ip", "Unknown"),
            "user_agent": c.get("user_agent", ""),
            "connected_seconds": int(now - c.get("connected_at", now)),
            "ping_ms": c.get("ping_ms", 0),
            "packets": c.get("packets", 0),
        })

    return jsonify({
        "status": "paused" if inputs_paused else "active",
        "inputs_paused": inputs_paused,
        "version": "2.0.0",
        "hostname": socket.gethostname(),
        "all_ips": get_all_lan_ips(),
        "clients": clients_list,
        "client_count": len(clients_list),
        "packet_stats": {
            "total_udp": packet_stats["total_udp"],
            "total_tcp": packet_stats["total_tcp"],
            "rate_per_sec": packet_stats["udp_rate"],
        },
        "logs": list(recent_logs),
        "platform": os.sys.platform if hasattr(os, "sys") else __import__("sys").platform,
        "macos_accessibility": check_macos_accessibility(),
        "media": media_hub.get_status(),
    })

@app.route("/api/pause", methods=["POST"])
def api_pause():
    global inputs_paused
    data = request.get_json(silent=True) or {}
    if "paused" in data:
        inputs_paused = bool(data["paused"])
    else:
        inputs_paused = not inputs_paused
    log_event("SYSTEM", f"Remote inputs {'PAUSED' if inputs_paused else 'RESUMED'}")
    return jsonify({"inputs_paused": inputs_paused})

@app.route("/api/kick", methods=["POST"])
def api_kick():
    data = request.get_json(silent=True) or {}
    sid = data.get("sid")
    if sid and sid in active_clients:
        try:
            from flask_socketio import disconnect
            disconnect(sid=sid)
        except Exception:
            pass
        active_clients.pop(sid, None)
        log_event("KICK", f"Disconnected client SID: {sid[:8]}...")
        return jsonify({"status": "kicked", "sid": sid})
    return jsonify({"status": "not_found"}), 404


# ----------------- Mouse handlers (Native Windows user32 + pynput fallback) ----------------- #

import sys
import ctypes

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_MIDDLEDOWN = 0x0020
MOUSEEVENTF_MIDDLEUP = 0x0040
MOUSEEVENTF_WHEEL = 0x0800
MOUSEEVENTF_HWHEEL = 0x1000

user32 = None
if sys.platform == "win32":
    try:
        user32 = ctypes.windll.user32
    except Exception:
        pass

# SendInput structures for ultra-low latency hardware injection
if user32:
    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [
            ("dx", ctypes.c_long),
            ("dy", ctypes.c_long),
            ("mouseData", ctypes.c_ulong),
            ("dwFlags", ctypes.c_ulong),
            ("time", ctypes.c_ulong),
            ("dwExtraInfo", ctypes.c_void_p),
        ]

    class INPUT_UNION(ctypes.Union):
        _fields_ = [("mi", MOUSEINPUT)]

    class INPUT(ctypes.Structure):
        _fields_ = [
            ("type", ctypes.c_ulong),
            ("u", INPUT_UNION),
        ]

    INPUT_MOUSE = 0


_desktop_attached = threading.local()

def check_macos_accessibility():
    """Return True if not macOS, or if macOS Accessibility permission is granted."""
    import sys
    if sys.platform != "darwin":
        return True
    try:
        app_services = ctypes.cdll.LoadLibrary(
            "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices"
        )
        app_services.AXIsProcessTrusted.restype = ctypes.c_bool
        return bool(app_services.AXIsProcessTrusted())
    except Exception:
        return True


def ensure_desktop():
    """
    Ensure the current thread/greenlet is attached to the active interactive
    desktop (r"WinSta0\Default") so user32.mouse_event / SendInput has permission to inject input.
    Cached per-thread to eliminate repeated kernel handle opens.
    """
    if getattr(_desktop_attached, "attached", False):
        return
    if sys.platform == "win32" and user32:
        try:
            hdesk = user32.OpenInputDesktop(0, False, 0x01FF)
            if hdesk:
                user32.SetThreadDesktop(hdesk)
                _desktop_attached.attached = True
                _desktop_attached.hdesk = hdesk
        except Exception:
            pass



def native_mouse_move(dx, dy):
    ensure_desktop()
    if user32:
        try:
            inp = INPUT()
            inp.type = INPUT_MOUSE
            inp.u.mi.dx = int(dx)
            inp.u.mi.dy = int(dy)
            inp.u.mi.mouseData = 0
            inp.u.mi.dwFlags = MOUSEEVENTF_MOVE
            inp.u.mi.time = 0
            inp.u.mi.dwExtraInfo = None
            if user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) == 1:
                return
        except Exception:
            pass
        try:
            user32.mouse_event(MOUSEEVENTF_MOVE, int(dx), int(dy), 0, 0)
            return
        except Exception:
            pass
    try:
        mouse.move(int(dx), int(dy))
    except Exception as e:
        print("Fallback mouse.move error:", e, flush=True)


def native_mouse_click(button="left", count=1):
    if inputs_paused:
        return
    ensure_desktop()
    if user32:
        try:
            down_flag = MOUSEEVENTF_LEFTDOWN if button == "left" else MOUSEEVENTF_RIGHTDOWN if button == "right" else MOUSEEVENTF_MIDDLEDOWN
            up_flag = MOUSEEVENTF_LEFTUP if button == "left" else MOUSEEVENTF_RIGHTUP if button == "right" else MOUSEEVENTF_MIDDLEUP
            for _ in range(count):
                user32.mouse_event(down_flag, 0, 0, 0, 0)
                user32.mouse_event(up_flag, 0, 0, 0, 0)
            return
        except Exception:
            pass
    try:
        btn = Button.right if button == "right" else Button.middle if button == "middle" else Button.left
        mouse.click(btn, count)
    except Exception as e:
        print("Fallback mouse.click error:", e, flush=True)


def native_mouse_down(button="left"):
    if inputs_paused:
        return
    ensure_desktop()
    if user32:
        try:
            down_flag = MOUSEEVENTF_LEFTDOWN if button == "left" else MOUSEEVENTF_RIGHTDOWN if button == "right" else MOUSEEVENTF_MIDDLEDOWN
            user32.mouse_event(down_flag, 0, 0, 0, 0)
            return
        except Exception:
            pass
    try:
        btn = Button.right if button == "right" else Button.middle if button == "middle" else Button.left
        mouse.press(btn)
    except Exception as e:
        print("Fallback mouse.press error:", e, flush=True)


def native_mouse_up(button="left"):
    if inputs_paused:
        return
    ensure_desktop()
    if user32:
        try:
            up_flag = MOUSEEVENTF_LEFTUP if button == "left" else MOUSEEVENTF_RIGHTUP if button == "right" else MOUSEEVENTF_MIDDLEUP
            user32.mouse_event(up_flag, 0, 0, 0, 0)
            return
        except Exception:
            pass
    try:
        btn = Button.right if button == "right" else Button.middle if button == "middle" else Button.left
        mouse.release(btn)
    except Exception as e:
        print("Fallback mouse.release error:", e, flush=True)


# Subpixel scroll accumulators for Windows smooth wheel physics
scroll_accum_x = 0.0
scroll_accum_y = 0.0

def native_mouse_scroll(dx, dy):
    global scroll_accum_x, scroll_accum_y
    if inputs_paused:
        return
    ensure_desktop()

    # Invert dy so dragging two fingers down (dy > 0) scrolls down (negative WHEEL_DELTA in Windows Win32)
    # Scale factor: 1 touch delta roughly equals 25 wheel delta units
    scroll_accum_y += (-float(dy)) * 25.0
    scroll_accum_x += float(dx) * 25.0

    if user32:
        try:
            # Emit wheel event when accumulated delta has reached threshold (>= 15)
            if abs(scroll_accum_y) >= 15.0:
                step_y = int(scroll_accum_y)
                user32.mouse_event(MOUSEEVENTF_WHEEL, 0, 0, step_y, 0)
                scroll_accum_y -= step_y

            if abs(scroll_accum_x) >= 15.0:
                step_x = int(scroll_accum_x)
                user32.mouse_event(MOUSEEVENTF_HWHEEL, 0, 0, step_x, 0)
                scroll_accum_x -= step_x
            return
        except Exception:
            pass

    try:
        # Fallback to pynput: mouse.scroll(dx, dy)
        import sys
        if sys.platform == "darwin":
            # macOS pynput scroll expects small integer steps; scale smoothly
            mac_y = int(round(scroll_accum_y / 25.0))
            mac_x = int(round(scroll_accum_x / 25.0))
            if mac_y != 0 or mac_x != 0:
                mouse.scroll(mac_x, mac_y)
                scroll_accum_y -= mac_y * 25.0
                scroll_accum_x -= mac_x * 25.0
        else:
            mouse.scroll(int(dx), int(dy))
    except Exception as e:
        print("Fallback mouse.scroll error:", e, flush=True)


# Subpixel precision accumulators with balanced rounding (eliminates deadzone & stickiness)
subpixel_x = 0.0
subpixel_y = 0.0

def process_mouse_delta(raw_dx, raw_dy):
    global subpixel_x, subpixel_y
    if inputs_paused:
        return
    total_x = raw_dx + subpixel_x
    total_y = raw_dy + subpixel_y

    # Round to nearest integer when >= 0.5 to prevent deadzones during slow aiming
    step_x = int(round(total_x)) if abs(total_x) >= 0.5 else 0
    step_y = int(round(total_y)) if abs(total_y) >= 0.5 else 0

    subpixel_x = total_x - step_x
    subpixel_y = total_y - step_y

    if step_x != 0 or step_y != 0:
        native_mouse_move(step_x, step_y)


# ----------------- Ultra-Low Latency UDP Input Server (Port 5002) ----------------- #
def run_udp_input_server(port=5002):
    """
    Dedicated high-priority UDP socket server for ultra-low latency motion streaming.
    Bypasses Gevent, HTTP, and WebSocket layers entirely for <1ms transit.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    except Exception:
        pass

    try:
        sock.bind(("0.0.0.0", port))
        print(f"  * UDP Motion Engine: Active on port {port} (<1ms direct pipeline)", flush=True)
    except Exception as e:
        print(f"  * Warning: Failed to bind UDP Motion Engine on port {port}: {e}", flush=True)
        return

    while True:
        try:
            data, _ = sock.recvfrom(256)
            if not data:
                continue
            packet_stats["total_udp"] += 1
            packet_stats["_counter"] += 1
            if inputs_paused:
                continue

            # Format: 'M <dx> <dy>' for move, 'S <dx> <dy>' for scroll
            msg = data.decode("utf-8", errors="ignore").strip()
            parts = msg.split()
            if not parts:
                continue
            cmd = parts[0]
            if cmd == "M" and len(parts) >= 3:
                dx = float(parts[1])
                dy = float(parts[2])
                process_mouse_delta(dx, dy)
            elif cmd == "S" and len(parts) >= 3:
                dx = float(parts[1])
                dy = float(parts[2])
                native_mouse_scroll(dx, dy)
            elif cmd == "XL" and len(parts) >= 3:
                x = max(-1.0, min(1.0, float(parts[1])))
                y = max(-1.0, min(1.0, float(parts[2])))
                set_xinput_stick("L", x, y)
            elif cmd == "XR" and len(parts) >= 3:
                x = max(-1.0, min(1.0, float(parts[1])))
                y = max(-1.0, min(1.0, float(parts[2])))
                set_xinput_stick("R", x, y)
            elif cmd == "XT" and len(parts) >= 3:
                lt = max(0.0, min(1.0, float(parts[1])))
                rt = max(0.0, min(1.0, float(parts[2])))
                set_xinput_triggers(lt, rt)
        except Exception:
            pass


@socketio.on("connect")
def handle_connect(auth=None):
    from flask import request
    sid = request.sid
    ip = request.remote_addr or "Unknown"
    agent = request.headers.get("User-Agent", "Remote Mouse Client")
    active_clients[sid] = {
        "sid": sid,
        "ip": ip,
        "user_agent": agent,
        "connected_at": time.time(),
        "last_seen": time.time(),
        "ping_ms": 0,
        "packets": 0,
    }
    log_event("CONNECT", f"Client connected: {ip}")
    print(f"\n>>> [CLIENT CONNECTED] SID: {sid} from IP: {ip}", flush=True)

@socketio.on("disconnect")
def handle_disconnect():
    from flask import request
    sid = request.sid
    client = active_clients.pop(sid, None)
    ip = client["ip"] if client else "Unknown"
    log_event("DISCONNECT", f"Client disconnected: {ip}")
    print(f"\n<<< [CLIENT DISCONNECTED] SID: {sid}", flush=True)

@socketio.on("ping_check")
def handle_ping_check():
    from flask import request
    sid = request.sid
    if sid in active_clients:
        active_clients[sid]["last_seen"] = time.time()
    return {"status": "ok", "paused": inputs_paused}


@socketio.on("move")
def handle_move(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        dx = float(data.get("dx", 0))
        dy = float(data.get("dy", 0))
        process_mouse_delta(dx, dy)
    except Exception as e:
        print("Error in move:", e, flush=True)


@socketio.on("click")
def handle_click(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        button_name = data.get("button", "left")
        count = int(data.get("count", 1))
        native_mouse_click(button_name, count)
    except Exception as e:
        print("Error in click:", e, flush=True)


@socketio.on("mouse_down")
def handle_mouse_down(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        button_name = data.get("button", "left")
        native_mouse_down(button_name)
    except Exception as e:
        print("Error in mouse_down:", e, flush=True)


@socketio.on("mouse_up")
def handle_mouse_up(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        button_name = data.get("button", "left")
        native_mouse_up(button_name)
    except Exception as e:
        print("Error in mouse_up:", e, flush=True)


@socketio.on("scroll")
def handle_scroll(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        dx = float(data.get("dx", 0))
        dy = float(data.get("dy", 0))
        if dx != 0 or dy != 0:
            native_mouse_scroll(dx, dy)
    except Exception as e:
        print("Error in scroll:", e, flush=True)



# ----------------- Keyboard handlers ----------------- #

@socketio.on("text")
def handle_text(data):
    """
    Type a full string as if from keyboard.
    """
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    ensure_desktop()
    try:
        text = data.get("text", "")
        if text:
            keyboard.type(text)
    except Exception as e:
        print("Error in text:", e, flush=True)


@socketio.on("key")
def handle_key(data):
    """
    Handle single special keys and media keys.
    data: { "name": "enter" | "media_volume_up" | ..., "action": "tap"|"press"|"release" }
    """
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    ensure_desktop()
    try:
        name = data.get("name")
        if not name:
            return

        name_str = str(name)
        key = KEY_MAP.get(name_str.lower())
        if not key:
            if len(name_str) == 1:
                key = name_str
            else:
                print(f"Unknown key requested: {name}")
                return

        action = data.get("action", "tap")

        if action == "press":
            keyboard.press(key)
        elif action == "release":
            keyboard.release(key)
        else:  # "tap" (default)
            keyboard.press(key)
            keyboard.release(key)
    except Exception as e:
        print("Error in key:", e)


# ----------------- Gamepad handlers ----------------- #

def resolve_gamepad_input(code):
    """
    Resolves input code like 'w', 'space', 'shift', 'mouse_left', etc.
    Returns (type, resolved_obj) where type is 'key' or 'mouse'.
    """
    if not code:
        return None, None
    code_lower = str(code).lower()

    if code_lower in ("mouse_left", "left_click", "mouse1"):
        return "mouse", Button.left
    if code_lower in ("mouse_right", "right_click", "mouse2"):
        return "mouse", Button.right
    if code_lower in ("mouse_middle", "middle_click", "mouse3"):
        return "mouse", Button.middle

    special_keys = {
        "space": Key.space,
        "shift": Key.shift,
        "shift_l": Key.shift_l,
        "ctrl": Key.ctrl,
        "ctrl_l": Key.ctrl_l,
        "alt": Key.alt,
        "tab": Key.tab,
        "esc": Key.esc,
        "enter": Key.enter,
        "up": Key.up,
        "down": Key.down,
        "left": Key.left,
        "right": Key.right,
        "backspace": Key.backspace,
        "caps_lock": Key.caps_lock,
        "delete": Key.delete,
        "page_up": Key.page_up,
        "page_down": Key.page_down,
        "home": Key.home,
        "end": Key.end,
        "f1": Key.f1,
        "f2": Key.f2,
        "f3": Key.f3,
        "f4": Key.f4,
        "f5": Key.f5,
        "f6": Key.f6,
    }
    if code_lower in special_keys:
        return "key", special_keys[code_lower]

    if len(code) == 1:
        return "key", code.lower()

    return None, None


held_gamepad_keys = set()
current_stick_keys = set()

@socketio.on("gamepad_button_down")
def handle_gamepad_button_down(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        input_code = data.get("input")
        in_type, resolved = resolve_gamepad_input(input_code)
        if in_type == "key":
            keyboard.press(resolved)
            held_gamepad_keys.add(resolved)
        elif in_type == "mouse":
            btn_name = "right" if resolved == Button.right else "middle" if resolved == Button.middle else "left"
            native_mouse_down(btn_name)
    except Exception as e:
        print("Error in gamepad_button_down:", e)


@socketio.on("gamepad_button_up")
def handle_gamepad_button_up(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        input_code = data.get("input")
        in_type, resolved = resolve_gamepad_input(input_code)
        if in_type == "key":
            keyboard.release(resolved)
            held_gamepad_keys.discard(resolved)
        elif in_type == "mouse":
            btn_name = "right" if resolved == Button.right else "middle" if resolved == Button.middle else "left"
            native_mouse_up(btn_name)
    except Exception as e:
        print("Error in gamepad_button_up:", e)


@socketio.on("gamepad_stick_sync")
def handle_gamepad_stick_sync(data):
    """
    Syncs active movement keys from analog thumbstick (e.g. ['w', 'd'] or ['a']).
    Releases keys that became inactive and presses newly active keys.
    """
    global current_stick_keys
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    try:
        desired_keys = set(data.get("keys", []))
        to_release = current_stick_keys - desired_keys
        to_press = desired_keys - current_stick_keys

        for k in to_release:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                keyboard.release(resolved)

        for k in to_press:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                keyboard.press(resolved)

        current_stick_keys = desired_keys
    except Exception as e:
        print("Error in gamepad_stick_sync:", e)


@socketio.on("gamepad_release_all")
def handle_gamepad_release_all():
    global current_stick_keys, held_gamepad_keys
    try:
        for k in current_stick_keys:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                keyboard.release(resolved)
        current_stick_keys.clear()

        for k in list(held_gamepad_keys):
            keyboard.release(k)
        held_gamepad_keys.clear()

        native_mouse_up("left")
        native_mouse_up("right")
        release_all_xinput()
    except Exception as e:
        print("Error in gamepad_release_all:", e)


# ----------------- Virtual Xbox 360 (XInput) Engine ----------------- #
try:
    import vgamepad as vg
    _HAS_VGAMEPAD_PKG = True
except Exception:
    vg = None
    _HAS_VGAMEPAD_PKG = False

_xinput_gp = None
_xinput_init_attempted = False
_xinput_lock = threading.Lock()


def get_xinput_gamepad():
    """Lazily initializes ViGEmBus VX360Gamepad if vgamepad and ViGEmBus are installed."""
    global _xinput_gp, _xinput_init_attempted
    if _xinput_gp is not None:
        return _xinput_gp
    if _xinput_init_attempted or not _HAS_VGAMEPAD_PKG:
        return None
    with _xinput_lock:
        if _xinput_gp is not None:
            return _xinput_gp
        if _xinput_init_attempted:
            return None
        _xinput_init_attempted = True
        try:
            _xinput_gp = vg.VX360Gamepad()
            print("  * Virtual Xbox 360 Controller (XInput): Active", flush=True)
        except Exception as e:
            print(f"  * Virtual Xbox 360 Controller unavailable (ViGEmBus required): {e}", flush=True)
            _xinput_gp = None
    return _xinput_gp


def _resolve_xinput_button(btn_name):
    if not _HAS_VGAMEPAD_PKG or not btn_name:
        return None
    b = str(btn_name).upper().strip()
    mapping = {
        "A": vg.XUSB_BUTTON.XUSB_GAMEPAD_A,
        "B": vg.XUSB_BUTTON.XUSB_GAMEPAD_B,
        "X": vg.XUSB_BUTTON.XUSB_GAMEPAD_X,
        "Y": vg.XUSB_BUTTON.XUSB_GAMEPAD_Y,
        "LB": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER,
        "RB": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER,
        "LS": vg.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB,
        "RS": vg.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_THUMB,
        "START": vg.XUSB_BUTTON.XUSB_GAMEPAD_START,
        "SELECT": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,
        "BACK": vg.XUSB_BUTTON.XUSB_GAMEPAD_BACK,
        "UP": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP,
        "DOWN": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN,
        "LEFT": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT,
        "RIGHT": vg.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT,
    }
    return mapping.get(b)


def set_xinput_stick(side, x, y):
    gp = get_xinput_gamepad()
    if gp is None:
        return
    with _xinput_lock:
        if side == "L":
            gp.left_joystick_float(x_value_float=x, y_value_float=-y)
        else:
            gp.right_joystick_float(x_value_float=x, y_value_float=-y)
        gp.update()


def set_xinput_triggers(lt, rt):
    gp = get_xinput_gamepad()
    if gp is None:
        return
    with _xinput_lock:
        gp.left_trigger_float(value_float=lt)
        gp.right_trigger_float(value_float=rt)
        gp.update()


def release_all_xinput():
    gp = _xinput_gp
    if gp is None:
        return
    with _xinput_lock:
        gp.reset()
        gp.update()


@socketio.on("get_xinput_status")
def handle_get_xinput_status():
    gp = get_xinput_gamepad()
    socketio.emit("xinput_status", {"available": gp is not None})


@socketio.on("xinput_button_down")
def handle_xinput_button_down(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    gp = get_xinput_gamepad()
    if gp is None:
        return
    try:
        btn = str(data.get("button", "")).upper().strip()
        with _xinput_lock:
            if btn == "LT":
                gp.left_trigger_float(value_float=1.0)
                gp.update()
            elif btn == "RT":
                gp.right_trigger_float(value_float=1.0)
                gp.update()
            else:
                xbtn = _resolve_xinput_button(btn)
                if xbtn is not None:
                    gp.press_button(button=xbtn)
                    gp.update()
    except Exception as e:
        print("Error in xinput_button_down:", e)


@socketio.on("xinput_button_up")
def handle_xinput_button_up(data):
    if inputs_paused:
        return
    packet_stats["total_tcp"] += 1
    gp = get_xinput_gamepad()
    if gp is None:
        return
    try:
        btn = str(data.get("button", "")).upper().strip()
        with _xinput_lock:
            if btn == "LT":
                gp.left_trigger_float(value_float=0.0)
                gp.update()
            elif btn == "RT":
                gp.right_trigger_float(value_float=0.0)
                gp.update()
            else:
                xbtn = _resolve_xinput_button(btn)
                if xbtn is not None:
                    gp.release_button(button=xbtn)
                    gp.update()
    except Exception as e:
        print("Error in xinput_button_up:", e)


@socketio.on("xinput_stick")
def handle_xinput_stick(data):
    if inputs_paused:
        return
    try:
        side = str(data.get("side", "L")).upper()
        x = max(-1.0, min(1.0, float(data.get("x", 0.0))))
        y = max(-1.0, min(1.0, float(data.get("y", 0.0))))
        set_xinput_stick(side, x, y)
    except Exception as e:
        print("Error in xinput_stick:", e)


@socketio.on("xinput_release_all")
def handle_xinput_release_all():
    release_all_xinput()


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
    url = f"http://127.0.0.1:5000{path}"
    try:
        webbrowser.open(url)
        log_event("SYSTEM", f"Opened {url} on PC browser")
    except Exception as exc:
        log_event("WARN", f"Could not open {url}: {exc}")



def get_all_lan_ips():
    """
    Detect all active IPv4 addresses across local Wi-Fi, Ethernet, Mobile Hotspots,
    and Wi-Fi Direct virtual adapters.
    """
    ips = []
    # 1. Quick probe to outbound public route (detects internet-connected interface)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        probe_ip = s.getsockname()[0]
        if probe_ip and not probe_ip.startswith("127."):
            ips.append(probe_ip)
        s.close()
    except Exception:
        pass

    # 2. Hostname enumeration (discovers multi-homed adapters, e.g. hotspot 192.168.137.1)
    try:
        hostname = socket.gethostname()
        _, _, host_ips = socket.gethostbyname_ex(hostname)
        for hip in host_ips:
            if not hip.startswith("127.") and not hip.startswith("169.254.") and hip not in ips:
                ips.append(hip)
    except Exception:
        pass

    if not ips:
        ips.append("127.0.0.1")
    return ips


def get_lan_ip():
    """
    Returns the primary LAN IP.
    """
    all_ips = get_all_lan_ips()
    return all_ips[0] if all_ips else "127.0.0.1"


def run_udp_discovery_beacon(port=5000, beacon_port=5001, udp_input_port=5002):
    """
    Broadcasts UDP announcements periodically on all active network interfaces
    so mobile apps can auto-discover and auto-reconnect to the host PC instantly
    when network conditions change (Wi-Fi roaming, mobile hotspot switch, sleep/wake).
    """
    sock = None

    def get_broadcast_socket():
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        return s

    sock = get_broadcast_socket()
    loop_count = 0

    while True:
        try:
            loop_count += 1
            # Refresh broadcast socket every 60 seconds to avoid stale adapter handles in Windows
            if loop_count % 60 == 0:
                try:
                    sock.close()
                except Exception:
                    pass
                sock = get_broadcast_socket()

            all_ips = get_all_lan_ips()
            hostname = socket.gethostname()

            for lan_ip in all_ips:
                payload = json.dumps({
                    "app": "RemoteTrackpadPro",
                    "name": hostname,
                    "ip": lan_ip,
                    "all_ips": all_ips,
                    "port": port,
                    "udp_port": udp_input_port,
                    "version": "1.4.0"
                }).encode("utf-8")

                # 1. Global LAN broadcast
                try:
                    sock.sendto(payload, ("255.255.255.255", beacon_port))
                except Exception:
                    pass

                # 2. Subnet directed broadcast (e.g. 192.168.1.255, 192.168.137.255)
                parts = lan_ip.split(".")
                if len(parts) == 4 and not lan_ip.startswith("127."):
                    subnet_bcast = ".".join(parts[:3]) + ".255"
                    try:
                        sock.sendto(payload, (subnet_bcast, beacon_port))
                    except Exception:
                        pass
        except Exception:
            # Recreate socket on error (e.g. network interface was dropped/toggled)
            try:
                sock.close()
            except Exception:
                pass
            sock = get_broadcast_socket()

        # Ultra-responsive 1.0 second beacon interval for instant discovery
        time.sleep(1.0)


def print_startup_banner(lan_ip, port=5000, udp_port=5002):
    import sys
    try:
        if sys.stdout.encoding.lower() != "utf-8":
            sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    url = f"http://{lan_ip}:{port}"
    print("\n" + "=" * 62)
    print("      [REMOTE TRACKPAD & GAMEPAD PRO - HOST SERVER]")
    print("=" * 62)
    print(f"  * Host PC:           {socket.gethostname()}")
    print(f"  * Local IP:          {lan_ip}")
    print(f"  * WebSocket:         {url}")
    print(f"  * UDP Discovery:     Port 5001 (Active Auto-Beacon)")
    print(f"  * UDP Motion Engine: Port {udp_port} (<1ms Direct Hardware Pipeline)")
    print("=" * 62)

    if qrcode:
        try:
            print("\n  * Scan with mobile camera to pair instantly:\n")
            qr = qrcode.QRCode(box_size=1, border=1)
            qr.add_data(url)
            qr.make(fit=True)
            qr.print_ascii(invert=True)
        except Exception:
            pass
    print("=" * 62 + "\n")


def start_server_worker(port=5000, udp_beacon_port=5001, udp_input_port=5002):
    import sys
    if sys.platform == "darwin" and not check_macos_accessibility():
        print(
            "  ! macOS Accessibility permission NOT granted.\n"
            "    Go to: System Settings -> Privacy & Security -> Accessibility\n"
            "    and enable this app / Terminal to control mouse & keyboard.",
            flush=True,
        )
        log_event("WARN", "macOS Accessibility permission not granted")

    lan_ip = get_lan_ip()
    print_startup_banner(lan_ip, port=port, udp_port=udp_input_port)

    # 1. Start UDP Discovery Beacon in background daemon thread
    beacon_thread = threading.Thread(
        target=run_udp_discovery_beacon,
        args=(port, udp_beacon_port, udp_input_port),
        daemon=True
    )
    beacon_thread.start()

    # 2. Start Ultra-Low Latency UDP Motion Engine in background daemon thread
    udp_thread = threading.Thread(
        target=run_udp_input_server,
        args=(udp_input_port,),
        daemon=True
    )
    udp_thread.start()

    # 3. Start Binary Media WebSocket Server (Screen Mirror + HD Webcam) on port 5003
    media_thread = threading.Thread(
        target=media_hub.start_ws_server,
        daemon=True,
    )
    media_thread.start()

    # 4. Start Gevent WebSocket / HTTP Server
    socketio.run(app, host="0.0.0.0", port=port, debug=False, allow_unsafe_werkzeug=True)


if __name__ == "__main__":
    start_server_worker()
