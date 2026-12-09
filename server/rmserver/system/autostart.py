"""Cross-platform auto-start management (Windows Registry & macOS LaunchAgent)."""

import os
import sys

from rmserver.config import APP_EXE_PATH, MAC_PLIST_PATH, REG_APP_NAME, REG_RUN_KEY

if sys.platform == "win32":
    import winreg
else:
    winreg = None


def build_startup_command() -> str:
    """Build the command stored in Windows Registry Run key with silent --tray flag."""
    if getattr(sys, "frozen", False):
        return f'"{APP_EXE_PATH}" --tray'
    py_dir = os.path.dirname(sys.executable)
    pythonw = os.path.join(py_dir, "pythonw.exe")
    py_exe = pythonw if os.path.exists(pythonw) else sys.executable
    return f'"{py_exe}" "{APP_EXE_PATH}" --tray'


def is_auto_start_enabled() -> bool:
    """Return True if auto-start is currently registered on this OS."""
    if sys.platform == "win32" and winreg:
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_RUN_KEY, 0, winreg.KEY_READ) as key:
                val, _ = winreg.QueryValueEx(key, REG_APP_NAME)
                return bool(val)
        except Exception:
            return False
    if sys.platform == "darwin":
        return os.path.exists(MAC_PLIST_PATH)
    return False


def set_auto_start(enabled: bool) -> bool:
    """Enable or disable auto-start on OS login."""
    if sys.platform == "win32" and winreg:
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
                if enabled:
                    winreg.SetValueEx(key, REG_APP_NAME, 0, winreg.REG_SZ, build_startup_command())
                else:
                    try:
                        winreg.DeleteValue(key, REG_APP_NAME)
                    except FileNotFoundError:
                        pass
            return True
        except Exception as exc:
            print("Failed to update auto start registry:", exc)
            return False

    if sys.platform == "darwin":
        try:
            if enabled:
                os.makedirs(os.path.dirname(MAC_PLIST_PATH), exist_ok=True)
                prog_args = (
                    f"<string>{APP_EXE_PATH}</string>\n        <string>--tray</string>"
                    if getattr(sys, "frozen", False)
                    else f"<string>{sys.executable}</string>\n        <string>{APP_EXE_PATH}</string>\n        <string>--tray</string>"
                )
                plist_content = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.remotemousepro.server</string>
    <key>ProgramArguments</key>
    <array>
        {prog_args}
    </array>
    <key>RunAtLoad</key>
    <true/>
</dict>
</plist>
"""
                with open(MAC_PLIST_PATH, "w", encoding="utf-8") as f:
                    f.write(plist_content)
            elif os.path.exists(MAC_PLIST_PATH):
                os.remove(MAC_PLIST_PATH)
            return True
        except Exception as exc:
            print("Failed to update macOS LaunchAgent:", exc)
            return False

    return False

