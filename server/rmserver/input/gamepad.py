"""Keyboard-mapped Gamepad and Virtual Xbox 360 (XInput/ViGEmBus) engines."""

import threading
from pynput.keyboard import Key
from pynput.mouse import Button

from rmserver.input.keyboard import KeyboardEngine
from rmserver.input.mouse import MouseEngine

try:
    import vgamepad as vg
    _HAS_VGAMEPAD_PKG = True
except Exception:
    vg = None
    _HAS_VGAMEPAD_PKG = False

_GAMEPAD_SPECIAL_KEYS = {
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

_MOUSE_BUTTON_MAP = {
    "mouse_left": Button.left,
    "left_click": Button.left,
    "mouse1": Button.left,
    "mouse_right": Button.right,
    "right_click": Button.right,
    "mouse2": Button.right,
    "mouse_middle": Button.middle,
    "middle_click": Button.middle,
    "mouse3": Button.middle,
}


def resolve_gamepad_input(code):
    """Resolve input code ('w', 'space', 'mouse_left') -> ('key'|'mouse', obj)."""
    if not code:
        return None, None
    code_lower = str(code).lower()

    if code_lower in _MOUSE_BUTTON_MAP:
        return "mouse", _MOUSE_BUTTON_MAP[code_lower]
    if code_lower in _GAMEPAD_SPECIAL_KEYS:
        return "key", _GAMEPAD_SPECIAL_KEYS[code_lower]
    if len(code) == 1:
        return "key", code.lower()
    return None, None


class KeyboardGamepadEngine:
    """Manages held keyboard/mouse bindings for mapped gamepad mode."""

    def __init__(self, keyboard_engine: KeyboardEngine, mouse_engine: MouseEngine):
        self._kb = keyboard_engine
        self._mouse = mouse_engine
        self.held_keys: set = set()
        self.stick_keys: set = set()

    @staticmethod
    def _btn_name(btn) -> str:
        if btn == Button.right:
            return "right"
        if btn == Button.middle:
            return "middle"
        return "left"

    def button_down(self, input_code: str) -> None:
        in_type, resolved = resolve_gamepad_input(input_code)
        if in_type == "key":
            self._kb.controller.press(resolved)
            self.held_keys.add(resolved)
        elif in_type == "mouse":
            self._mouse.mouse_down(self._btn_name(resolved))

    def button_up(self, input_code: str) -> None:
        in_type, resolved = resolve_gamepad_input(input_code)
        if in_type == "key":
            self._kb.controller.release(resolved)
            self.held_keys.discard(resolved)
        elif in_type == "mouse":
            self._mouse.mouse_up(self._btn_name(resolved))

    def sync_stick(self, keys: list[str]) -> None:
        desired = set(keys)
        for k in self.stick_keys - desired:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                self._kb.controller.release(resolved)
        for k in desired - self.stick_keys:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                self._kb.controller.press(resolved)
        self.stick_keys = desired

    def release_all(self) -> None:
        for k in self.stick_keys:
            in_type, resolved = resolve_gamepad_input(k)
            if in_type == "key":
                self._kb.controller.release(resolved)
        self.stick_keys.clear()

        for k in list(self.held_keys):
            self._kb.controller.release(k)
        self.held_keys.clear()

        self._mouse.mouse_up("left")
        self._mouse.mouse_up("right")


class XInputGamepadEngine:
    """Lazy ViGEmBus VX360Gamepad wrapper for native Xbox 360 controller emulation."""

    def __init__(self):
        self._gp = None
        self._init_attempted = False
        self._lock = threading.Lock()

    def get_gamepad(self):
        if self._gp is not None:
            return self._gp
        if self._init_attempted or not _HAS_VGAMEPAD_PKG:
            return None
        with self._lock:
            if self._gp is not None or self._init_attempted:
                return self._gp
            self._init_attempted = True
            try:
                self._gp = vg.VX360Gamepad()
                print("  * Virtual Xbox 360 Controller (XInput): Active", flush=True)
            except Exception as exc:
                print(f"  * Virtual Xbox 360 Controller unavailable (ViGEmBus required): {exc}", flush=True)
                self._gp = None
        return self._gp

    @staticmethod
    def _resolve_button(btn_name: str):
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

    def set_stick(self, side: str, x: float, y: float) -> None:
        gp = self.get_gamepad()
        if gp is None:
            return
        with self._lock:
            if side == "L":
                gp.left_joystick_float(x_value_float=x, y_value_float=-y)
            else:
                gp.right_joystick_float(x_value_float=x, y_value_float=-y)
            gp.update()

    def set_triggers(self, lt: float, rt: float) -> None:
        gp = self.get_gamepad()
        if gp is None:
            return
        with self._lock:
            gp.left_trigger_float(value_float=lt)
            gp.right_trigger_float(value_float=rt)
            gp.update()

    def button_down(self, btn_name: str) -> None:
        gp = self.get_gamepad()
        if gp is None:
            return
        btn = str(btn_name).upper().strip()
        with self._lock:
            if btn == "LT":
                gp.left_trigger_float(value_float=1.0)
                gp.update()
            elif btn == "RT":
                gp.right_trigger_float(value_float=1.0)
                gp.update()
            else:
                xbtn = self._resolve_button(btn)
                if xbtn is not None:
                    gp.press_button(button=xbtn)
                    gp.update()

    def button_up(self, btn_name: str) -> None:
        gp = self.get_gamepad()
        if gp is None:
            return
        btn = str(btn_name).upper().strip()
        with self._lock:
            if btn == "LT":
                gp.left_trigger_float(value_float=0.0)
                gp.update()
            elif btn == "RT":
                gp.right_trigger_float(value_float=0.0)
                gp.update()
            else:
                xbtn = self._resolve_button(btn)
                if xbtn is not None:
                    gp.release_button(button=xbtn)
                    gp.update()

    def release_all(self) -> None:
        gp = self._gp
        if gp is None:
            return
        with self._lock:
            gp.reset()
            gp.update()

