"""Keyboard text typing, special keys, and media key injection."""

from pynput.keyboard import Controller as KeyboardController, Key

from rmserver.input.desktop import ensure_desktop

KEY_MAP = {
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

for _opt_key in (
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
    _resolved = getattr(Key, _opt_key, None)
    if _resolved is not None:
        KEY_MAP[_opt_key] = _resolved


class KeyboardEngine:
    """Injects Unicode text strings and special/media key presses."""

    def __init__(self):
        self.controller = KeyboardController()

    def type_text(self, text: str) -> None:
        if not text:
            return
        ensure_desktop()
        self.controller.type(text)

    def send_key(self, name: str, action: str = "tap") -> None:
        if not name:
            return
        ensure_desktop()
        name_str = str(name)
        key = KEY_MAP.get(name_str.lower())
        if not key:
            if len(name_str) == 1:
                key = name_str
            else:
                print(f"Unknown key requested: {name}")
                return

        if action == "press":
            self.controller.press(key)
        elif action == "release":
            self.controller.release(key)
        else:
            self.controller.press(key)
            self.controller.release(key)

