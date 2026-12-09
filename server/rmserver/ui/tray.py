"""System tray icon host and menu actions."""

import os
import threading
import webbrowser
from PIL import Image, ImageDraw
import pystray

from rmserver.config import BASE_DIR, HTTP_PORT
from rmserver.system.autostart import is_auto_start_enabled, set_auto_start
from rmserver.system.network import get_lan_ip
from rmserver.ui.api_client import api_post


def create_tray_icon_image(paused: bool = False) -> Image.Image:
    """Load the official app icon or generate a crisp fallback tray icon."""
    png_path = os.path.join(BASE_DIR, "app_icon.png")
    if os.path.exists(png_path):
        try:
            return Image.open(png_path).convert("RGBA").resize((64, 64), Image.Resampling.LANCZOS)
        except Exception:
            pass

    size = 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    bg_color = (239, 68, 68, 255) if paused else (24, 24, 27, 255)
    draw.rounded_rectangle([(2, 2), (size - 3, size - 3)], radius=16, fill=bg_color)
    cursor_poly = [(22, 16), (22, 46), (30, 38), (38, 49), (42, 46), (34, 35), (44, 35)]
    draw.polygon(cursor_poly, fill=(255, 255, 255, 255))
    return img


class SystemTrayHost:
    """Manages the OS system tray icon and its context menu actions."""

    def __init__(self, dashboard, supervisor):
        self.dashboard = dashboard
        self.supervisor = supervisor
        self.icon: pystray.Icon | None = None

    def _on_open(self, _icon, _item):
        threading.Thread(target=self.dashboard.show, daemon=True).start()

    def _on_web(self, _icon, _item):
        webbrowser.open(f"http://{get_lan_ip()}:{HTTP_PORT}")

    def _on_pause_toggle(self, _icon, _item):
        api_post("/api/pause")

    def _on_autostart_toggle(self, _icon, _item):
        set_auto_start(not is_auto_start_enabled())
        if self.dashboard and self.dashboard.root:
            try:
                self.dashboard.root.after(0, self.dashboard.refresh_autostart_ui)
            except Exception:
                pass

    def _on_exit(self, _icon, _item):
        self.supervisor.stop()
        if self.icon:
            self.icon.stop()
        os._exit(0)

    def run(self, lan_ip: str, port: int = HTTP_PORT, detached: bool = False) -> None:
        menu = pystray.Menu(
            pystray.MenuItem("Remote Mouse Pro (Server Active)", None, enabled=False),
            pystray.MenuItem(f"Host IP: {lan_ip}:{port}", None, enabled=False),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Open Control Dashboard", self._on_open, default=True),
            pystray.MenuItem("Open Web Trackpad in Browser", self._on_web),
            pystray.MenuItem("Pause / Resume Remote Inputs", self._on_pause_toggle),
            pystray.MenuItem(
                "Auto-Start on Windows Startup",
                self._on_autostart_toggle,
                checked=lambda _item: is_auto_start_enabled(),
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Exit Server", self._on_exit),
        )
        self.icon = pystray.Icon("RemoteMousePro", create_tray_icon_image(), "Remote Mouse & Gamepad Pro", menu)
        if detached:
            self.icon.run_detached()
        else:
            self.icon.run()

