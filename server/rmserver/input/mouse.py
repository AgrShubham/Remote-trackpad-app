"""Native ultra-low-latency mouse movement, click, and smooth scroll engine."""

import ctypes
import sys
from pynput.mouse import Button, Controller as MouseController

from rmserver.input.desktop import ensure_desktop, get_user32

MOUSEEVENTF_MOVE = 0x0001
MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_MIDDLEDOWN = 0x0020
MOUSEEVENTF_MIDDLEUP = 0x0040
MOUSEEVENTF_WHEEL = 0x0800
MOUSEEVENTF_HWHEEL = 0x1000
INPUT_MOUSE = 0

_user32 = get_user32()

if _user32:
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


class MouseEngine:
    """Dispatches pointer deltas, clicks, and subpixel-accumulated wheel events."""

    _DOWN_FLAGS = {
        "left": MOUSEEVENTF_LEFTDOWN,
        "right": MOUSEEVENTF_RIGHTDOWN,
        "middle": MOUSEEVENTF_MIDDLEDOWN,
    }
    _UP_FLAGS = {
        "left": MOUSEEVENTF_LEFTUP,
        "right": MOUSEEVENTF_RIGHTUP,
        "middle": MOUSEEVENTF_MIDDLEUP,
    }
    _PYNPUT_BUTTONS = {
        "left": Button.left,
        "right": Button.right,
        "middle": Button.middle,
    }

    def __init__(self):
        self._controller = MouseController()
        self.subpixel_x = 0.0
        self.subpixel_y = 0.0
        self.scroll_accum_x = 0.0
        self.scroll_accum_y = 0.0

    def move_raw(self, dx: int, dy: int) -> None:
        ensure_desktop()
        if _user32:
            try:
                inp = INPUT()
                inp.type = INPUT_MOUSE
                inp.u.mi.dx = int(dx)
                inp.u.mi.dy = int(dy)
                inp.u.mi.mouseData = 0
                inp.u.mi.dwFlags = MOUSEEVENTF_MOVE
                inp.u.mi.time = 0
                inp.u.mi.dwExtraInfo = None
                if _user32.SendInput(1, ctypes.byref(inp), ctypes.sizeof(INPUT)) == 1:
                    return
            except Exception:
                pass
            try:
                _user32.mouse_event(MOUSEEVENTF_MOVE, int(dx), int(dy), 0, 0)
                return
            except Exception:
                pass
        try:
            self._controller.move(int(dx), int(dy))
        except Exception as exc:
            print("Fallback mouse.move error:", exc, flush=True)

    def move_delta(self, raw_dx: float, raw_dy: float) -> tuple[int, int]:
        """Accumulate subpixel motion deltas and emit integer steps when >= 0.5px."""
        total_x = raw_dx + self.subpixel_x
        total_y = raw_dy + self.subpixel_y

        step_x = int(round(total_x)) if abs(total_x) >= 0.5 else 0
        step_y = int(round(total_y)) if abs(total_y) >= 0.5 else 0

        self.subpixel_x = total_x - step_x
        self.subpixel_y = total_y - step_y

        if step_x != 0 or step_y != 0:
            self.move_raw(step_x, step_y)
        return step_x, step_y

    def click(self, button: str = "left", count: int = 1) -> None:
        ensure_desktop()
        if _user32:
            try:
                down_flag = self._DOWN_FLAGS.get(button, MOUSEEVENTF_LEFTDOWN)
                up_flag = self._UP_FLAGS.get(button, MOUSEEVENTF_LEFTUP)
                for _ in range(count):
                    _user32.mouse_event(down_flag, 0, 0, 0, 0)
                    _user32.mouse_event(up_flag, 0, 0, 0, 0)
                return
            except Exception:
                pass
        try:
            btn = self._PYNPUT_BUTTONS.get(button, Button.left)
            self._controller.click(btn, count)
        except Exception as exc:
            print("Fallback mouse.click error:", exc, flush=True)

    def mouse_down(self, button: str = "left") -> None:
        ensure_desktop()
        if _user32:
            try:
                _user32.mouse_event(self._DOWN_FLAGS.get(button, MOUSEEVENTF_LEFTDOWN), 0, 0, 0, 0)
                return
            except Exception:
                pass
        try:
            self._controller.press(self._PYNPUT_BUTTONS.get(button, Button.left))
        except Exception as exc:
            print("Fallback mouse.press error:", exc, flush=True)

    def mouse_up(self, button: str = "left") -> None:
        ensure_desktop()
        if _user32:
            try:
                _user32.mouse_event(self._UP_FLAGS.get(button, MOUSEEVENTF_LEFTUP), 0, 0, 0, 0)
                return
            except Exception:
                pass
        try:
            self._controller.release(self._PYNPUT_BUTTONS.get(button, Button.left))
        except Exception as exc:
            print("Fallback mouse.release error:", exc, flush=True)

    def scroll(self, dx: float, dy: float) -> None:
        """Accumulate fractional scroll deltas and dispatch native wheel steps."""
        ensure_desktop()
        self.scroll_accum_y += (-float(dy)) * 25.0
        self.scroll_accum_x += float(dx) * 25.0

        if _user32:
            try:
                if abs(self.scroll_accum_y) >= 15.0:
                    step_y = int(self.scroll_accum_y)
                    _user32.mouse_event(MOUSEEVENTF_WHEEL, 0, 0, step_y, 0)
                    self.scroll_accum_y -= step_y

                if abs(self.scroll_accum_x) >= 15.0:
                    step_x = int(self.scroll_accum_x)
                    _user32.mouse_event(MOUSEEVENTF_HWHEEL, 0, 0, step_x, 0)
                    self.scroll_accum_x -= step_x
                return
            except Exception:
                pass

        try:
            if sys.platform == "darwin":
                mac_y = int(round(self.scroll_accum_y / 25.0))
                mac_x = int(round(self.scroll_accum_x / 25.0))
                if mac_y != 0 or mac_x != 0:
                    self._controller.scroll(mac_x, mac_y)
                    self.scroll_accum_y -= mac_y * 25.0
                    self.scroll_accum_x -= mac_x * 25.0
            else:
                self._controller.scroll(int(dx), int(dy))
        except Exception as exc:
            print("Fallback mouse.scroll error:", exc, flush=True)

