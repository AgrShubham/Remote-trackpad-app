"""Centralized configuration, paths, ports, and Obsidian Dark theme tokens."""

import os
import sys

APP_NAME = "Remote Trackpad Pro"
APP_VERSION = "2.0.0"
BEACON_PROTOCOL_VERSION = "1.4.0"

OFFICIAL_WEBSITE_URL = "https://agrshubham.github.io/Remote-trackpad-app/"
DOWNLOAD_URL = f"{OFFICIAL_WEBSITE_URL}#download"

HTTP_PORT = 5000
UDP_BEACON_PORT = 5001
UDP_INPUT_PORT = 5002
MEDIA_WS_PORT = 5003

REG_RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
REG_APP_NAME = "RemoteMouseProServer"
MAC_PLIST_PATH = os.path.expanduser("~/Library/LaunchAgents/com.remotemousepro.server.plist")
MUTEX_NAME = "Global\\RemoteMouseProServer_SingleInstanceMutex"


def get_base_dir() -> str:
    """Return directory containing bundled assets (templates, static, icons)."""
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return sys._MEIPASS
    # rmserver/config.py -> server/
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def get_app_executable_path() -> str:
    """Return path to the running executable (frozen .exe or server_app.py)."""
    if getattr(sys, "frozen", False):
        return sys.executable
    return os.path.join(get_base_dir(), "server_app.py")


BASE_DIR = get_base_dir()
APP_EXE_PATH = get_app_executable_path()
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR = os.path.join(BASE_DIR, "static")

# Matte Monochromatic Obsidian Dark tokens (per DESIGN_PRINCIPLES.md)
THEME = {
    "bg": "#07080c",
    "header": "#121215",
    "card": "#121215",
    "card_alt": "#1b1b20",
    "border": "#27272e",
    "border_strong": "#3f3f46",
    "pill_bg": "#ffffff",
    "pill_fg": "#111114",
    "text": "#f8fafc",
    "muted": "#a1a1aa",
    "emerald": "#22c55e",
    "crimson": "#ef4444",
}

