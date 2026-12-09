"""OS desktop session attachment & macOS accessibility check."""

import ctypes
import sys
import threading

_desktop_attached = threading.local()

_user32 = None
if sys.platform == "win32":
    try:
        _user32 = ctypes.windll.user32
    except Exception:
        _user32 = None


def get_user32():
    """Return cached Windows user32 handle if available."""
    return _user32


def ensure_desktop() -> None:
    """Attach the current thread/greenlet to WinSta0\\Default once per thread."""
    if getattr(_desktop_attached, "attached", False):
        return
    if sys.platform == "win32" and _user32:
        try:
            hdesk = _user32.OpenInputDesktop(0, False, 0x01FF)
            if hdesk:
                _user32.SetThreadDesktop(hdesk)
                _desktop_attached.attached = True
                _desktop_attached.hdesk = hdesk
        except Exception:
            pass


def check_macos_accessibility() -> bool:
    """Return True if not macOS, or if macOS Accessibility permission is granted."""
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

