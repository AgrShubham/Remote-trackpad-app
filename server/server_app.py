# ==============================================================================
# Remote Mouse & Gamepad Pro - Dedicated Windows Host Server & System Tray App
# ==============================================================================
import sys
import os

# If invoked as background worker, execute pure server without GUI imports
if "--worker" in sys.argv:
    from server import start_server_worker
    start_server_worker()
    sys.exit(0)

# ==============================================================================
# GUI & System Tray Host (Runs without gevent monkey-patching for native Win32 loops)
# ==============================================================================
import subprocess
import atexit
import socket
import threading
import time
import ctypes
import webbrowser
import json
import io
import urllib.request
import urllib.parse

if sys.platform == "win32":
    import winreg
else:
    winreg = None
    import fcntl
    import signal

from PIL import Image, ImageDraw, ImageTk
import pystray
import qrcode
import tkinter as tk
from tkinter import ttk, messagebox, scrolledtext, filedialog

# Resolve base path whether running as script or PyInstaller frozen bundle
if getattr(sys, 'frozen', False):
    BASE_DIR = sys._MEIPASS
    APP_EXE_PATH = sys.executable
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
    APP_EXE_PATH = os.path.abspath(__file__)

TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")
STATIC_DIR = os.path.join(BASE_DIR, "static")

# ----------------- Single Instance Named Mutex ----------------- #
mutex_handle = None

def acquire_single_instance_mutex():
    global mutex_handle
    if sys.platform == "win32":
        try:
            ERROR_ALREADY_EXISTS = 183
            mutex_name = "Global\\RemoteMouseProServer_SingleInstanceMutex"
            mutex_handle = ctypes.windll.kernel32.CreateMutexW(None, False, mutex_name)
            if ctypes.windll.kernel32.GetLastError() == ERROR_ALREADY_EXISTS:
                return False
        except Exception:
            pass
    else:
        try:
            lock_path = "/tmp/remote_mouse_pro_server.lock"
            mutex_handle = open(lock_path, "w")
            fcntl.flock(mutex_handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            mutex_handle.write(str(os.getpid()))
            mutex_handle.flush()
        except Exception:
            return False
    return True

# ----------------- Subprocess Worker Management ----------------- #
worker_proc = None
watchdog_active = True

def kill_port_process(port=5000):
    """Find and kill any stale process holding the given TCP port."""
    my_pid = os.getpid()
    if sys.platform == "win32":
        try:
            res = subprocess.run(["netstat", "-ano"], capture_output=True, text=True)
            killed = []
            for line in res.stdout.splitlines():
                if f":{port}" in line and "LISTENING" in line:
                    parts = line.strip().split()
                    if len(parts) >= 5:
                        pid = int(parts[-1])
                        if pid != my_pid and pid > 0 and pid not in killed:
                            subprocess.run(["taskkill", "/F", "/PID", str(pid)], capture_output=True)
                            killed.append(pid)
        except Exception as e:
            print("Error freeing port:", e)
    else:
        try:
            res = subprocess.run(["lsof", "-ti", f"tcp:{port}"], capture_output=True, text=True)
            for pid_str in res.stdout.splitlines():
                pid_str = pid_str.strip()
                if pid_str.isdigit():
                    pid = int(pid_str)
                    if pid != my_pid and pid > 0:
                        os.kill(pid, signal.SIGKILL)
        except Exception as e:
            print("Error freeing port on POSIX:", e)

def start_worker_process():
    global worker_proc
    kill_port_process(5000)
    time.sleep(0.3)

    if getattr(sys, 'frozen', False):
        cmd = [sys.executable, "--worker"]
    else:
        cmd = [sys.executable, os.path.abspath(__file__), "--worker"]

    creationflags = 0x08000000 if sys.platform == "win32" else 0  # CREATE_NO_WINDOW
    try:
        worker_proc = subprocess.Popen(cmd, creationflags=creationflags)
    except Exception as e:
        print("Failed to spawn background server worker:", e)

def watchdog_loop():
    """Background watchdog that restarts the server worker if it ever exits unexpectedly."""
    global worker_proc, watchdog_active
    while watchdog_active:
        time.sleep(3.0)
        if not watchdog_active:
            break
        if worker_proc is not None and worker_proc.poll() is not None:
            print("Background server worker exited unexpectedly. Auto-restarting...", flush=True)
            start_worker_process()

def cleanup_worker():
    global worker_proc, watchdog_active
    watchdog_active = False
    if worker_proc and worker_proc.poll() is None:
        try:
            worker_proc.terminate()
            worker_proc.wait(timeout=2)
        except Exception:
            try:
                worker_proc.kill()
            except Exception:
                pass
        worker_proc = None

atexit.register(cleanup_worker)

# ----------------- Network Helper ----------------- #
def get_all_lan_ips():
    ips = []
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        if ip and not ip.startswith("127."):
            ips.append(ip)
        s.close()
    except Exception:
        pass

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
    ips = get_all_lan_ips()
    return ips[0] if ips else "127.0.0.1"

# ----------------- IPC REST Helpers ----------------- #
def api_get(endpoint):
    try:
        url = f"http://127.0.0.1:5000{endpoint}"
        req = urllib.request.Request(url, headers={"User-Agent": "RemoteMouseServerGUI"})
        with urllib.request.urlopen(req, timeout=0.8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

def api_post(endpoint, payload=None):
    try:
        url = f"http://127.0.0.1:5000{endpoint}"
        data = json.dumps(payload or {}).encode("utf-8")
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", "User-Agent": "RemoteMouseServerGUI"})
        with urllib.request.urlopen(req, timeout=0.8) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

# ----------------- Startup Helper (Windows Registry / macOS LaunchAgent) ----------------- #
REG_RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
REG_APP_NAME = "RemoteMouseProServer"
MAC_PLIST_PATH = os.path.expanduser("~/Library/LaunchAgents/com.remotemousepro.server.plist")

def is_auto_start_enabled():
    if sys.platform == "win32" and winreg:
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_RUN_KEY, 0, winreg.KEY_READ) as key:
                val, _ = winreg.QueryValueEx(key, REG_APP_NAME)
                return bool(val)
        except Exception:
            return False
    elif sys.platform == "darwin":
        return os.path.exists(MAC_PLIST_PATH)
    return False

def set_auto_start(enabled: bool):
    if sys.platform == "win32" and winreg:
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
                if enabled:
                    if getattr(sys, "frozen", False):
                        cmd = f'"{APP_EXE_PATH}" --tray'
                    else:
                        py_dir = os.path.dirname(sys.executable)
                        pythonw = os.path.join(py_dir, "pythonw.exe")
                        py_exe = pythonw if os.path.exists(pythonw) else sys.executable
                        cmd = f'"{py_exe}" "{APP_EXE_PATH}" --tray'
                    winreg.SetValueEx(key, REG_APP_NAME, 0, winreg.REG_SZ, cmd)
                else:
                    try:
                        winreg.DeleteValue(key, REG_APP_NAME)
                    except FileNotFoundError:
                        pass
            return True
        except Exception as e:
            print("Failed to update auto start registry:", e)
            return False
    elif sys.platform == "darwin":
        try:
            if enabled:
                os.makedirs(os.path.dirname(MAC_PLIST_PATH), exist_ok=True)
                prog_args = (
                    f"<string>{APP_EXE_PATH}</string>"
                    if getattr(sys, "frozen", False)
                    else f"<string>{sys.executable}</string>\n        <string>{APP_EXE_PATH}</string>"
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
            else:
                if os.path.exists(MAC_PLIST_PATH):
                    os.remove(MAC_PLIST_PATH)
            return True
        except Exception as e:
            print("Failed to update macOS LaunchAgent:", e)
            return False
    return False

# ----------------- Tray Icon Generator ----------------- #
def create_tray_icon_image(paused=False):
    """Generate a clean 64x64 icon for the system tray."""
    img = Image.new("RGBA", (64, 64), color=(0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    body_outline = "#ef4444" if paused else "#3b82f6"
    dot_color = "#ef4444" if paused else "#4ade80"

    # Rounded trackpad body
    draw.rounded_rectangle([6, 8, 58, 56], radius=12, fill="#12141c", outline=body_outline, width=3)
    # Top divider
    draw.line([6, 26, 58, 26], fill="#26293a", width=2)
    # Center mouse dividing line
    draw.line([32, 8, 32, 26], fill=body_outline, width=2)
    # Status center dot
    draw.ellipse([28, 38, 36, 46], fill=dot_color)
    return img

# ==============================================================================
# Modernized Control Dashboard GUI
# ==============================================================================
OFFICIAL_WEBSITE_URL = "https://remotemousewebsite.vercel.app"
OFFICIAL_DOWNLOADS_URL = "https://remotemousewebsite.vercel.app/#downloads"

THEME = {
    "bg": "#07080c",
    "header": "#121215",
    "card": "#121215",
    "card_alt": "#1b1b20",
    "border": "#27272e",
    "border_strong": "#3f3f46",
    "pill_bg": "#ffffff",
    "pill_fg": "#111114",
    "accent": "#ffffff",
    "accent_hover": "#e4e4e7",
    "accent_soft": "#1b1b20",
    "text": "#f8fafc",
    "muted": "#a1a1aa",
    "emerald": "#22c55e",
    "amber": "#f59e0b",
    "crimson": "#ef4444",
}


class ControlDashboard:
    def __init__(self, lan_ip, port=5000):
        self.lan_ip = lan_ip
        self.port = port
        self.selected_ip = lan_ip
        self.hostname = socket.gethostname()
        self.root = None
        self.active_tab = "overview"
        self.is_paused = False
        self.known_client_count = 0
        self.known_client_ips = set()
        self.poll_active = True
        self.qr_photo = None
        self.share_qr_photo = None
        self.share_qr_pil = None
        self.logo_photo = None

    def show(self):
        if self.root is not None:
            try:
                self.root.deiconify()
                self.root.lift()
                self.root.focus_force()
                return
            except Exception:
                self.root = None

        self.root = tk.Tk()
        self.root.title("Remote Trackpad Pro — PC Server")
        self.root.geometry("580x760")
        self.root.minsize(540, 700)
        self.root.configure(bg=THEME["bg"])

        ico_path = os.path.join(BASE_DIR, "app_icon.ico")
        if sys.platform == "win32" and os.path.exists(ico_path):
            try:
                self.root.iconbitmap(ico_path)
            except Exception:
                pass

        self.create_header()
        self.create_tabs_navigation()

        self.content_frame = tk.Frame(self.root, bg=THEME["bg"])
        self.content_frame.pack(fill="both", expand=True, padx=16, pady=8)

        self.tab_overview = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_clients = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_media = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_share = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_network = tk.Frame(self.content_frame, bg=THEME["bg"])

        self.build_overview_tab()
        self.build_clients_tab()
        self.build_media_tab()
        self.build_share_tab()
        self.build_network_tab()

        self.switch_tab("overview")
        self.create_bottom_bar()
        self.poll_telemetry()

        self.root.protocol("WM_DELETE_WINDOW", self.hide)
        self.root.mainloop()

    def _load_header_logo(self):
        png_path = os.path.join(BASE_DIR, "app_icon.png")
        if not os.path.exists(png_path):
            return None
        try:
            img = Image.open(png_path).convert("RGBA").resize((34, 34), Image.LANCZOS)
            return ImageTk.PhotoImage(img)
        except Exception:
            return None

    # ----------------- UI Builders ----------------- #
    def create_header(self):
        self.header_frame = tk.Frame(self.root, bg=THEME["header"], pady=12, padx=16, highlightthickness=1, highlightbackground=THEME["border"])
        self.header_frame.pack(fill="x")

        left_col = tk.Frame(self.header_frame, bg=THEME["header"])
        left_col.pack(side="left")

        brand_row = tk.Frame(left_col, bg=THEME["header"])
        brand_row.pack(anchor="w")

        self.logo_photo = self._load_header_logo()
        if self.logo_photo:
            tk.Label(brand_row, image=self.logo_photo, bg=THEME["header"]).pack(side="left", padx=(0, 10))

        title_stack = tk.Frame(brand_row, bg=THEME["header"])
        title_stack.pack(side="left")

        top_title = tk.Frame(title_stack, bg=THEME["header"])
        top_title.pack(anchor="w")

        tk.Label(
            top_title,
            text="Remote Trackpad Pro",
            fg=THEME["text"],
            bg=THEME["header"],
            font=("Segoe UI", 12, "bold"),
        ).pack(side="left")

        tk.Label(
            top_title,
            text=" PC HOST ",
            fg=THEME["muted"],
            bg=THEME["card_alt"],
            font=("Consolas", 8, "bold"),
            padx=5,
            pady=1,
        ).pack(side="left", padx=(8, 0))

        status_row = tk.Frame(title_stack, bg=THEME["header"])
        status_row.pack(anchor="w", pady=(2, 0))

        self.dot_canvas = tk.Canvas(status_row, width=10, height=10, bg=THEME["header"], highlightthickness=0)
        self.status_dot = self.dot_canvas.create_oval(1, 1, 9, 9, fill=THEME["emerald"], outline=THEME["emerald"])
        self.dot_canvas.pack(side="left", padx=(0, 6))

        self.lbl_server_status = tk.Label(
            status_row,
            text=f"{self.hostname} · Broadcasting on Wi-Fi",
            fg=THEME["muted"],
            bg=THEME["header"],
            font=("Segoe UI", 9),
        )
        self.lbl_server_status.pack(side="left")

        self.btn_master_pause = tk.Button(
            self.header_frame,
            text="Pause Inputs",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            activebackground=THEME["border"],
            activeforeground="#ffffff",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=self.toggle_master_pause,
        )
        self.btn_master_pause.pack(side="right")

    def create_tabs_navigation(self):
        nav_frame = tk.Frame(self.root, bg=THEME["bg"], pady=8, padx=16)
        nav_frame.pack(fill="x")

        self.tab_buttons = {}
        tabs = [
            ("overview", "Overview"),
            ("clients", "Devices (0)"),
            ("media", "Show on PC"),
            ("share", "Share & Web"),
            ("network", "Network & Logs"),
        ]

        for tab_id, label in tabs:
            btn = tk.Button(
                nav_frame,
                text=label,
                bg=THEME["card"],
                fg=THEME["muted"],
                activebackground=THEME["card_alt"],
                activeforeground="#ffffff",
                font=("Segoe UI", 8, "bold"),
                relief="flat",
                padx=11,
                pady=6,
                cursor="hand2",
                command=lambda t=tab_id: self.switch_tab(t),
            )
            btn.pack(side="left", padx=(0, 6))
            self.tab_buttons[tab_id] = btn

    def switch_tab(self, tab_id):
        self.active_tab = tab_id
        for tid, btn in self.tab_buttons.items():
            if tid == tab_id:
                btn.configure(bg=THEME["pill_bg"], fg=THEME["pill_fg"])
            else:
                btn.configure(bg=THEME["card"], fg=THEME["muted"])

        for frame in [
            self.tab_overview,
            self.tab_clients,
            self.tab_media,
            self.tab_share,
            self.tab_network,
        ]:
            frame.pack_forget()

        mapping = {
            "overview": self.tab_overview,
            "clients": self.tab_clients,
            "media": self.tab_media,
            "share": self.tab_share,
            "network": self.tab_network,
        }
        mapping[tab_id].pack(fill="both", expand=True)

    # ----------------- Tab 1: Overview ----------------- #
    def build_overview_tab(self):
        # 1. Telemetry Stats Strip
        stats_frame = tk.Frame(
            self.tab_overview,
            bg=THEME["card"],
            padx=12,
            pady=10,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        stats_frame.pack(fill="x", pady=(0, 10))

        self.lbl_telemetry_clients = tk.Label(
            stats_frame, text="Connected: 0", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 9, "bold")
        )
        self.lbl_telemetry_clients.pack(side="left", padx=6)

        self.lbl_telemetry_rate = tk.Label(
            stats_frame, text="0 pkts/s", fg=THEME["muted"], bg=THEME["card"], font=("Consolas", 9, "bold")
        )
        self.lbl_telemetry_rate.pack(side="left", padx=10)

        tk.Label(
            stats_frame,
            text="TCP 5000 · UDP 5002 · WS 5003",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 8),
        ).pack(side="right", padx=4)

        # 2. PC Pairing QR Code Card
        qr_card = tk.Frame(
            self.tab_overview,
            bg=THEME["card"],
            padx=16,
            pady=14,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        qr_card.pack(fill="both", expand=True, pady=(0, 10))

        tk.Label(
            qr_card,
            text="Pair Your Phone with This PC",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 11, "bold"),
        ).pack(pady=(0, 2))

        tk.Label(
            qr_card,
            text="Open Remote Trackpad Pro on your phone (auto-connects on same Wi-Fi) or scan below",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        ).pack(pady=(0, 8))

        self.qr_label = tk.Label(qr_card, bg="#ffffff", relief="flat")
        self.qr_label.pack(pady=4)
        self.render_qr(self.selected_ip)

        url_row = tk.Frame(qr_card, bg=THEME["card"])
        url_row.pack(pady=(8, 2))

        self.lbl_pairing_url = tk.Label(
            url_row,
            text=f"http://{self.selected_ip}:{self.port}",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Consolas", 10, "bold"),
            cursor="hand2",
        )
        self.lbl_pairing_url.pack(side="left", padx=(0, 8))
        self.lbl_pairing_url.bind("<Button-1>", lambda e: self.copy_ip_to_clipboard())

        tk.Button(
            url_row,
            text="Copy URL",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            activebackground=THEME["border"],
            activeforeground="#ffffff",
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=4,
            cursor="hand2",
            command=self.copy_ip_to_clipboard,
        ).pack(side="left")

        self.lbl_copy_toast = tk.Label(qr_card, text="", fg=THEME["muted"], bg=THEME["card"], font=("Segoe UI", 8))
        self.lbl_copy_toast.pack(pady=(2, 0))

        # 3. Quick Launch Strip (Show on PC + Share)
        quick_strip = tk.Frame(
            self.tab_overview,
            bg=THEME["card"],
            padx=12,
            pady=10,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        quick_strip.pack(fill="x")

        tk.Button(
            quick_strip,
            text="Native Mirror",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=lambda: self.open_native_viewer("mirror"),
        ).pack(side="left", expand=True, fill="x", padx=(0, 4))

        tk.Button(
            quick_strip,
            text="Native Webcam",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=lambda: self.open_native_viewer("webcam"),
        ).pack(side="left", expand=True, fill="x", padx=4)

        tk.Button(
            quick_strip,
            text="Share WhatsApp",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=self.share_via_whatsapp,
        ).pack(side="left", expand=True, fill="x", padx=(4, 0))

        # 4. Windows Startup Toggle Card
        startup_card = tk.Frame(
            self.tab_overview,
            bg=THEME["card"],
            padx=12,
            pady=10,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        startup_card.pack(fill="x", pady=(10, 0))

        startup_info = tk.Frame(startup_card, bg=THEME["card"])
        startup_info.pack(side="left", fill="x", expand=True)

        tk.Label(
            startup_info,
            text="Auto-Start on Windows Startup",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 9, "bold"),
        ).pack(anchor="w")

        self.lbl_autostart_overview_status = tk.Label(
            startup_info,
            text="",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        )
        self.lbl_autostart_overview_status.pack(anchor="w", pady=(1, 0))

        self.btn_autostart_overview = tk.Button(
            startup_card,
            text="Enable",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=14,
            pady=5,
            cursor="hand2",
            command=self.toggle_autostart_button,
        )
        self.btn_autostart_overview.pack(side="right", padx=(10, 0))
        self.refresh_autostart_ui()

    def render_qr(self, ip):
        pair_url = f"http://{ip}:{self.port}"
        qr = qrcode.QRCode(box_size=4, border=2)
        qr.add_data(pair_url)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="#16161a", back_color="#ffffff")
        self.qr_photo = ImageTk.PhotoImage(qr_img)
        self.qr_label.configure(image=self.qr_photo)
        if hasattr(self, "lbl_pairing_url"):
            self.lbl_pairing_url.configure(text=pair_url)

    def copy_ip_to_clipboard(self):
        pair_url = f"http://{self.selected_ip}:{self.port}"
        self.root.clipboard_clear()
        self.root.clipboard_append(pair_url)
        self.lbl_copy_toast.configure(text="Copied PC connection URL to clipboard.")
        self.root.after(2500, lambda: self.lbl_copy_toast.configure(text=""))

    # ----------------- Tab 2: Connected Devices ----------------- #
    def build_clients_tab(self):
        header_row = tk.Frame(self.tab_clients, bg=THEME["card"], padx=12, pady=8, highlightthickness=1, highlightbackground=THEME["border"])
        header_row.pack(fill="x", pady=(0, 8))

        tk.Label(
            header_row,
            text="Active Phone & Tablet Connections",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 9, "bold"),
        ).pack(side="left")

        self.clients_container = tk.Frame(self.tab_clients, bg=THEME["bg"])
        self.clients_container.pack(fill="both", expand=True)
        self.render_clients_list([])

    def render_clients_list(self, clients):
        for widget in self.clients_container.winfo_children():
            widget.destroy()

        if not clients:
            empty_box = tk.Frame(
                self.clients_container,
                bg=THEME["card"],
                padx=20,
                pady=30,
                highlightthickness=1,
                highlightbackground=THEME["border"],
            )
            empty_box.pack(fill="x", pady=16)
            tk.Label(
                empty_box,
                text="No Devices Currently Connected",
                fg=THEME["text"],
                bg=THEME["card"],
                font=("Segoe UI", 11, "bold"),
            ).pack(pady=(0, 4))
            tk.Label(
                empty_box,
                text="Open Remote Trackpad Pro on your phone to connect automatically,\nor scan the pairing QR code on the Overview tab.",
                fg=THEME["muted"],
                bg=THEME["card"],
                font=("Segoe UI", 9),
                justify="center",
            ).pack()
            return

        for c in clients:
            item = tk.Frame(
                self.clients_container,
                bg=THEME["card"],
                padx=14,
                pady=10,
                highlightthickness=1,
                highlightbackground=THEME["border"],
            )
            item.pack(fill="x", pady=4)

            left = tk.Frame(item, bg=THEME["card"])
            left.pack(side="left")

            tk.Label(
                left,
                text=c.get("ip", "Unknown"),
                fg=THEME["text"],
                bg=THEME["card"],
                font=("Consolas", 10, "bold"),
            ).pack(anchor="w")
            dur = c.get("connected_seconds", 0)
            mins, secs = divmod(dur, 60)
            time_str = f"{mins}m {secs}s" if mins > 0 else f"{secs}s"
            tk.Label(
                left,
                text=f"Connected: {time_str} · Packets: {c.get('packets', 0)}",
                fg=THEME["muted"],
                bg=THEME["card"],
                font=("Segoe UI", 8),
            ).pack(anchor="w")

            tk.Button(
                item,
                text="Disconnect",
                bg="#2c161a",
                fg="#ef4444",
                activebackground="#451a20",
                activeforeground="#ffffff",
                font=("Segoe UI", 8, "bold"),
                relief="flat",
                padx=10,
                pady=4,
                cursor="hand2",
                command=lambda sid=c.get("sid"): self.kick_client(sid),
            ).pack(side="right")

    def kick_client(self, sid):
        if sid:
            api_post("/api/kick", {"sid": sid})

    # ----------------- Tab 3: Show on PC & Drivers ----------------- #
    def build_media_tab(self):
        # Screen Mirroring Card
        mirror_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        mirror_card.pack(fill="x", pady=(0, 10))

        m_top = tk.Frame(mirror_card, bg=THEME["card"])
        m_top.pack(fill="x")
        tk.Label(m_top, text="Screen Mirroring Receiver", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 10, "bold")).pack(side="left")
        self.lbl_mirror_status = tk.Label(m_top, text="Waiting for Phone", fg=THEME["muted"], bg=THEME["card"], font=("Segoe UI", 8, "bold"))
        self.lbl_mirror_status.pack(side="right")

        tk.Label(
            mirror_card,
            text=f"Stream URL: http://{self.selected_ip}:{self.port}/mirror (WS Port 5003)",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 8),
        ).pack(anchor="w", pady=(4, 8))

        mirror_btns = tk.Frame(mirror_card, bg=THEME["card"])
        mirror_btns.pack(anchor="w")

        tk.Button(
            mirror_btns,
            text="Open Native Mirror Window",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=lambda: self.open_native_viewer("mirror"),
        ).pack(side="left", padx=(0, 8))

        tk.Button(
            mirror_btns,
            text="Browser ↗",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=lambda: webbrowser.open(f"http://127.0.0.1:{self.port}/mirror"),
        ).pack(side="left")

        # HD Phone Webcam Card
        cam_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        cam_card.pack(fill="x", pady=(0, 10))

        c_top = tk.Frame(cam_card, bg=THEME["card"])
        c_top.pack(fill="x")
        tk.Label(c_top, text="HD Phone Webcam & Virtual Camera", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 10, "bold")).pack(side="left")
        self.lbl_webcam_status = tk.Label(c_top, text="Waiting for Phone", fg=THEME["muted"], bg=THEME["card"], font=("Segoe UI", 8, "bold"))
        self.lbl_webcam_status.pack(side="right")

        self.lbl_vcam_driver = tk.Label(
            cam_card,
            text="Checking Virtual Camera driver (OBS Virtual Cam / UnityCapture)...",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        )
        self.lbl_vcam_driver.pack(anchor="w", pady=(4, 8))

        cam_btns = tk.Frame(cam_card, bg=THEME["card"])
        cam_btns.pack(anchor="w")
        tk.Button(
            cam_btns,
            text="Open Native Preview",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=lambda: self.open_native_viewer("webcam"),
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            cam_btns,
            text="Re-Check Driver",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=self.reprobe_virtual_cam,
        ).pack(side="left", padx=(0, 6))

        tk.Button(
            cam_btns,
            text="Get OBS Virtual Cam ↗",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=6,
            cursor="hand2",
            command=lambda: webbrowser.open("https://obsproject.com/download"),
        ).pack(side="left")

        # Gamepad XInput Card
        gp_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        gp_card.pack(fill="x")
        tk.Label(gp_card, text="Pro Gamepad & Input Pipeline", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 10, "bold")).pack(anchor="w")
        tk.Label(
            gp_card,
            text="Supports Xbox 360 XInput (via ViGEmBus) with automatic keyboard/mouse fallback.",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        ).pack(anchor="w", pady=(4, 0))

    # ----------------- Tab 4: Share & Website ----------------- #
    def build_share_tab(self):
        # 1. Official Website Card
        web_card = tk.Frame(
            self.tab_share,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        web_card.pack(fill="x", pady=(0, 10))

        tk.Label(web_card, text="Official Website & Downloads", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 10, "bold")).pack(anchor="w")
        tk.Label(
            web_card,
            text=OFFICIAL_WEBSITE_URL,
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 9, "bold"),
        ).pack(anchor="w", pady=(3, 8))

        web_btns = tk.Frame(web_card, bg=THEME["card"])
        web_btns.pack(fill="x")

        tk.Button(
            web_btns,
            text="Visit Website ↗",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=lambda: webbrowser.open(OFFICIAL_WEBSITE_URL),
        ).pack(side="left", padx=(0, 8))

        tk.Button(
            web_btns,
            text="Copy Website Link",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=self.copy_website_url,
        ).pack(side="left")

        # 2. Share via QR Code Card
        share_qr_card = tk.Frame(
            self.tab_share,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        share_qr_card.pack(fill="both", expand=True, pady=(0, 10))

        tk.Label(
            share_qr_card,
            text="Share App via QR Code",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 10, "bold"),
        ).pack(pady=(0, 2))
        tk.Label(
            share_qr_card,
            text="Friends can scan this QR code to download Remote Trackpad Pro",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        ).pack(pady=(0, 8))

        qr = qrcode.QRCode(box_size=4, border=2)
        qr.add_data(OFFICIAL_DOWNLOADS_URL)
        qr.make(fit=True)
        self.share_qr_pil = qr.make_image(fill_color="#111114", back_color="#ffffff")
        self.share_qr_photo = ImageTk.PhotoImage(self.share_qr_pil)

        tk.Label(share_qr_card, image=self.share_qr_photo, bg="#ffffff").pack(pady=4)

        qr_actions = tk.Frame(share_qr_card, bg=THEME["card"])
        qr_actions.pack(pady=(8, 2))

        tk.Button(
            qr_actions,
            text="Save QR as PNG",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=5,
            cursor="hand2",
            command=self.save_share_qr,
        ).pack(side="left", padx=(0, 8))

        tk.Button(
            qr_actions,
            text="Share via WhatsApp",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=12,
            pady=5,
            cursor="hand2",
            command=self.share_via_whatsapp,
        ).pack(side="left", padx=(0, 8))

        tk.Button(
            qr_actions,
            text="Copy Invite",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=5,
            cursor="hand2",
            command=self.copy_invite_message,
        ).pack(side="left")

        self.lbl_share_toast = tk.Label(share_qr_card, text="", fg=THEME["muted"], bg=THEME["card"], font=("Segoe UI", 8))
        self.lbl_share_toast.pack(pady=(4, 0))

    def copy_website_url(self):
        self.root.clipboard_clear()
        self.root.clipboard_append(OFFICIAL_WEBSITE_URL)
        if hasattr(self, "lbl_share_toast"):
            self.lbl_share_toast.configure(text="Website link copied to clipboard.")
            self.root.after(2500, lambda: self.lbl_share_toast.configure(text=""))

    def copy_invite_message(self):
        msg = (
            "Check out Remote Trackpad Pro — turn your phone into an ultra-low-latency "
            "PC trackpad, Gboard keyboard, pro gamepad, screen mirror & HD webcam! "
            f"Download here: {OFFICIAL_WEBSITE_URL}"
        )
        self.root.clipboard_clear()
        self.root.clipboard_append(msg)
        if hasattr(self, "lbl_share_toast"):
            self.lbl_share_toast.configure(text="Invite message copied. Paste anywhere to share.")
            self.root.after(2500, lambda: self.lbl_share_toast.configure(text=""))

    def share_via_whatsapp(self):
        msg = (
            "Check out Remote Trackpad Pro — turn your phone into an ultra-low-latency "
            "PC trackpad, Gboard keyboard, pro gamepad, screen mirror & HD webcam! "
            f"Download here: {OFFICIAL_WEBSITE_URL}"
        )
        wa_url = f"https://wa.me/?text={urllib.parse.quote(msg)}"
        webbrowser.open(wa_url)

    def save_share_qr(self):
        if not self.share_qr_pil:
            return
        path = filedialog.asksaveasfilename(
            defaultextension=".png",
            filetypes=[("PNG Image", "*.png")],
            initialfile="RemoteTrackpadPro_QR.png",
            title="Save App Download QR Code",
        )
        if path:
            try:
                self.share_qr_pil.save(path)
                self.lbl_share_toast.configure(text=f"Saved QR code to {os.path.basename(path)}")
                self.root.after(3000, lambda: self.lbl_share_toast.configure(text=""))
            except Exception as exc:
                messagebox.showerror("Save QR Error", str(exc))

    # ----------------- Tab 5: Network & Logs ----------------- #
    def build_network_tab(self):
        tk.Label(
            self.tab_network,
            text="Local Network Adapters (Multi-Adapter Engine)",
            fg=THEME["text"],
            bg=THEME["bg"],
            font=("Segoe UI", 10, "bold"),
        ).pack(anchor="w", pady=(0, 6))

        self.adapters_container = tk.Frame(self.tab_network, bg=THEME["bg"])
        self.adapters_container.pack(fill="x", pady=(0, 8))
        self.render_adapters_list()

        # Startup + Ports
        settings_box = tk.Frame(
            self.tab_network,
            bg=THEME["card"],
            padx=12,
            pady=8,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        settings_box.pack(fill="x", pady=(0, 8))

        startup_row = tk.Frame(settings_box, bg=THEME["card"])
        startup_row.pack(fill="x")

        startup_text_col = tk.Frame(startup_row, bg=THEME["card"])
        startup_text_col.pack(side="left", fill="x", expand=True)

        tk.Label(
            startup_text_col,
            text="Start Remote Trackpad Pro Server on Windows Boot",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 9, "bold"),
        ).pack(anchor="w")

        self.lbl_autostart_network_status = tk.Label(
            startup_text_col,
            text="",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
        )
        self.lbl_autostart_network_status.pack(anchor="w")

        self.btn_autostart_network = tk.Button(
            startup_row,
            text="Enable",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=14,
            pady=5,
            cursor="hand2",
            command=self.toggle_autostart_button,
        )
        self.btn_autostart_network.pack(side="right", padx=(10, 0))
        self.refresh_autostart_ui()

        tk.Label(
            settings_box,
            text="Ports Active: TCP 5000 (Web/WS) · UDP 5001 (Discovery) · UDP 5002 (Input) · WS 5003 (Media)",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 8),
        ).pack(anchor="w", pady=(4, 0))

        log_header = tk.Frame(self.tab_network, bg=THEME["bg"])
        log_header.pack(fill="x", pady=(4, 4))

        tk.Label(log_header, text="DIAGNOSTIC LOG CONSOLE", fg=THEME["muted"], bg=THEME["bg"], font=("Segoe UI", 8, "bold")).pack(side="left")

        tk.Button(
            log_header,
            text="Copy Log",
            bg=THEME["card"],
            fg=THEME["muted"],
            font=("Segoe UI", 8),
            relief="flat",
            padx=8,
            pady=2,
            cursor="hand2",
            command=self.copy_logs,
        ).pack(side="right")

        self.log_text = scrolledtext.ScrolledText(
            self.tab_network,
            bg="#101014",
            fg="#d4d4d8",
            insertbackground="#ffffff",
            font=("Consolas", 8),
            height=9,
            relief="flat",
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        self.log_text.pack(fill="both", expand=True)

    def render_adapters_list(self):
        for widget in self.adapters_container.winfo_children():
            widget.destroy()

        ips = get_all_lan_ips()
        for ip in ips:
            card = tk.Frame(
                self.adapters_container,
                bg=THEME["card"],
                padx=12,
                pady=8,
                highlightthickness=1,
                highlightbackground=THEME["border"],
            )
            card.pack(fill="x", pady=2)

            is_selected = ip == self.selected_ip
            adapter_type = "Windows Mobile Hotspot" if ip.startswith("192.168.137.") else "Wi-Fi / Ethernet Adapter"

            left = tk.Frame(card, bg=THEME["card"])
            left.pack(side="left")
            tk.Label(left, text=f"{ip}  ({adapter_type})", fg=THEME["text"], bg=THEME["card"], font=("Consolas", 9, "bold")).pack(anchor="w")

            if is_selected:
                tk.Label(card, text="Active for QR", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 8, "bold")).pack(side="right")
            else:
                tk.Button(
                    card,
                    text="Use for QR",
                    bg=THEME["card_alt"],
                    fg=THEME["text"],
                    font=("Segoe UI", 8, "bold"),
                    relief="flat",
                    padx=8,
                    pady=3,
                    cursor="hand2",
                    command=lambda target_ip=ip: self.select_adapter(target_ip),
                ).pack(side="right")

    def select_adapter(self, ip):
        self.selected_ip = ip
        self.render_qr(ip)
        self.render_adapters_list()

    def append_log(self, time_str, level, msg):
        if hasattr(self, "log_text"):
            self.log_text.insert(tk.END, f"[{time_str}] [{level:^10}] {msg}\n")
            self.log_text.see(tk.END)

    def copy_logs(self):
        if hasattr(self, "log_text"):
            content = self.log_text.get("1.0", tk.END)
            self.root.clipboard_clear()
            self.root.clipboard_append(content)

    def reprobe_virtual_cam(self):
        def _worker():
            try:
                req = urllib.request.Request(f"http://127.0.0.1:{self.port}/api/media/probe_vcam")
                with urllib.request.urlopen(req, timeout=3.0) as resp:
                    vcam = json.loads(resp.read().decode("utf-8"))
                def _ui():
                    if hasattr(self, "lbl_vcam_driver"):
                        if vcam.get("available"):
                            self.lbl_vcam_driver.configure(
                                text=f"Virtual Camera Ready: {vcam.get('backend') or 'OBS Virtual Camera'} (Select in Zoom/Teams/Meet)",
                                fg=THEME["emerald"],
                            )
                        else:
                            err = vcam.get("error") or "No Virtual Camera driver detected"
                            self.lbl_vcam_driver.configure(
                                text=f"{err} — Install OBS Studio (includes OBS Virtual Camera)",
                                fg=THEME["muted"],
                            )
                self.root.after(0, _ui)
            except Exception:
                pass
        threading.Thread(target=_worker, daemon=True).start()

    def open_native_viewer(self, channel: str):
        if not hasattr(self, "_native_viewers"):
            self._native_viewers = {}

        existing = self._native_viewers.get(channel)
        if existing and existing["win"].winfo_exists():
            existing["win"].deiconify()
            existing["win"].lift()
            return

        title = "Remote Trackpad — Screen Mirror" if channel == "mirror" else "Remote Trackpad — HD Phone Webcam"
        win = tk.Toplevel(self.root)
        win.title(title)
        win.geometry("900x620")
        win.configure(bg="#090a0f")

        state = {"running": True, "fullscreen": False, "topmost": False, "photo": None, "win": win}
        self._native_viewers[channel] = state

        topbar = tk.Frame(win, bg="#121215", padx=12, pady=8)
        topbar.pack(fill="x")

        lbl_info = tk.Label(
            topbar,
            text="Waiting for phone stream..." if channel == "mirror" else "Waiting for HD webcam stream...",
            fg="#a1a1aa",
            bg="#121215",
            font=("Segoe UI", 9, "bold"),
        )
        lbl_info.pack(side="left")

        def toggle_topmost():
            state["topmost"] = not state["topmost"]
            win.attributes("-topmost", state["topmost"])
            btn_pin.configure(text="Pinned" if state["topmost"] else "Pin Top")

        def toggle_full(_e=None):
            state["fullscreen"] = not state["fullscreen"]
            win.attributes("-fullscreen", state["fullscreen"])
            btn_full.configure(text="Exit Full" if state["fullscreen"] else "Fullscreen")

        btn_full = tk.Button(
            topbar, text="Fullscreen", bg="#1b1b20", fg="#f8fafc",
            font=("Segoe UI", 8, "bold"), relief="flat", padx=10, pady=4,
            cursor="hand2", command=toggle_full,
        )
        btn_full.pack(side="right", padx=(6, 0))

        btn_pin = tk.Button(
            topbar, text="Pin Top", bg="#1b1b20", fg="#f8fafc",
            font=("Segoe UI", 8, "bold"), relief="flat", padx=10, pady=4,
            cursor="hand2", command=toggle_topmost,
        )
        btn_pin.pack(side="right")

        win.bind("<F11>", toggle_full)
        win.bind("<Escape>", lambda _e: state["fullscreen"] and toggle_full())

        stage = tk.Label(win, bg="#07080c", text="Start streaming from Show on PC on your phone", fg="#71717a", font=("Segoe UI", 11))
        stage.pack(fill="both", expand=True)

        def on_close():
            state["running"] = False
            self._native_viewers.pop(channel, None)
            win.destroy()

        win.protocol("WM_DELETE_WINDOW", on_close)

        def stream_loop():
            url = f"http://127.0.0.1:{self.port}/stream/{channel}.mjpg"
            while state["running"]:
                try:
                    with urllib.request.urlopen(url, timeout=5.0) as resp:
                        buf = bytearray()
                        while state["running"]:
                            chunk = resp.read(16384)
                            if not chunk:
                                break
                            buf.extend(chunk)
                            soi = buf.find(b"\xff\xd8")
                            if soi == -1:
                                if len(buf) > 131072:
                                    buf.clear()
                                continue
                            eoi = buf.find(b"\xff\xd9", soi + 2)
                            if eoi == -1:
                                continue
                            jpg = bytes(buf[soi : eoi + 2])
                            del buf[: eoi + 2]

                            try:
                                img = Image.open(io.BytesIO(jpg)).convert("RGB")
                                sw, sh = img.size
                                ww = max(320, stage.winfo_width())
                                wh = max(240, stage.winfo_height())
                                scale = min(ww / max(1, sw), wh / max(1, sh))
                                nw, nh = max(2, int(sw * scale)), max(2, int(sh * scale))
                                img = img.resize((nw, nh), Image.Resampling.BILINEAR)

                                def _paint(pil_img=img, w_src=sw, h_src=sh):
                                    if not state["running"] or not win.winfo_exists():
                                        return
                                    photo = ImageTk.PhotoImage(pil_img)
                                    state["photo"] = photo
                                    stage.configure(image=photo, text="")
                                    lbl_info.configure(text=f"LIVE · {w_src}×{h_src}", fg="#10b981")

                                self.root.after(0, _paint)
                            except Exception:
                                pass
                except Exception:
                    if state["running"]:
                        time.sleep(0.6)

        threading.Thread(target=stream_loop, daemon=True).start()

    # ----------------- Bottom Action Bar ----------------- #
    def create_bottom_bar(self):
        bottom_bar = tk.Frame(self.root, bg=THEME["bg"], padx=16, pady=10)
        bottom_bar.pack(fill="x")

        tk.Button(
            bottom_bar,
            text="Open Web Portal",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=lambda: webbrowser.open(f"http://{self.selected_ip}:{self.port}"),
        ).pack(side="left", expand=True, fill="x", padx=(0, 4))

        tk.Button(
            bottom_bar,
            text="Hide to Tray",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=self.hide,
        ).pack(side="right", expand=True, fill="x", padx=(4, 0))

    # ----------------- Telemetry Poller & Master Switch ----------------- #
    def poll_telemetry(self):
        if not self.root:
            return

        try:
            status = api_get("/api/status")
            if status:
                is_paused = status.get("inputs_paused", False)
                self.set_pause_ui_state(is_paused)

                client_count = status.get("client_count", 0)
                rate = status.get("packet_stats", {}).get("rate_per_sec", 0)

                self.lbl_telemetry_clients.configure(text=f"Connected: {client_count}")
                self.lbl_telemetry_rate.configure(text=f"{rate} pkts/s")
                self.tab_buttons["clients"].configure(text=f"Devices ({client_count})")

                media = status.get("media", {})
                mirror = media.get("mirror", {})
                webcam = media.get("webcam", {})
                vcam = media.get("virtual_cam", {})

                if hasattr(self, "lbl_mirror_status"):
                    if mirror.get("active"):
                        self.lbl_mirror_status.configure(text=f"LIVE · {mirror.get('fps', 0)} FPS", fg=THEME["emerald"])
                    else:
                        self.lbl_mirror_status.configure(text="Waiting for Phone", fg=THEME["muted"])

                if hasattr(self, "lbl_webcam_status"):
                    if webcam.get("active"):
                        self.lbl_webcam_status.configure(text=f"LIVE · {webcam.get('fps', 0)} FPS", fg=THEME["emerald"])
                    else:
                        self.lbl_webcam_status.configure(text="Waiting for Phone", fg=THEME["muted"])

                if hasattr(self, "lbl_vcam_driver"):
                    if vcam.get("available"):
                        self.lbl_vcam_driver.configure(
                            text=f"Virtual Camera Ready: {vcam.get('backend') or 'OBS / UnityCapture'} (Zoom & Teams ready)",
                            fg=THEME["emerald"],
                        )
                    else:
                        self.lbl_vcam_driver.configure(
                            text="Browser Preview Mode — Install OBS Virtual Camera for Zoom/Teams",
                            fg=THEME["muted"],
                        )

                clients = status.get("clients", [])
                current_ips = {c.get("ip") for c in clients if c.get("ip")}
                new_ips = current_ips - self.known_client_ips
                if new_ips and tray_icon:
                    for nip in new_ips:
                        try:
                            tray_icon.notify(f"Remote device connected from {nip}", "Remote Trackpad Pro")
                        except Exception:
                            pass

                self.known_client_ips = current_ips
                self.known_client_count = client_count

                if tray_icon:
                    try:
                        tray_icon.title = f"Remote Trackpad Pro: {client_count} device{'s' if client_count != 1 else ''} connected"
                    except Exception:
                        pass

                if self.active_tab == "clients":
                    self.render_clients_list(clients)

                logs = status.get("logs", [])
                if hasattr(self, "log_text") and logs:
                    current_len = int(self.log_text.index("end-1c").split(".")[0])
                    if current_len <= len(logs) + 1:
                        self.log_text.delete("1.0", tk.END)
                        for l in logs:
                            self.append_log(l.get("time", ""), l.get("level", "INFO"), l.get("msg", ""))
        except Exception:
            pass

        if self.poll_active and self.root:
            self.root.after(1000, self.poll_telemetry)

    def set_pause_ui_state(self, paused: bool):
        self.is_paused = paused
        if paused:
            self.dot_canvas.itemconfig(self.status_dot, fill=THEME["crimson"], outline=THEME["crimson"])
            self.lbl_server_status.configure(text=f"{self.hostname} · Inputs PAUSED", fg=THEME["crimson"])
            self.btn_master_pause.configure(text="Resume Inputs", bg="#2c161a", fg="#ef4444", activebackground="#451a20")
        else:
            self.dot_canvas.itemconfig(self.status_dot, fill=THEME["emerald"], outline=THEME["emerald"])
            self.lbl_server_status.configure(text=f"{self.hostname} · Broadcasting on Wi-Fi", fg=THEME["muted"])
            self.btn_master_pause.configure(text="Pause Inputs", bg=THEME["card_alt"], fg=THEME["text"], activebackground=THEME["border"])

    def toggle_master_pause(self):
        api_post("/api/pause", {"paused": not self.is_paused})
        self.set_pause_ui_state(not self.is_paused)

    def refresh_autostart_ui(self):
        enabled = is_auto_start_enabled()
        status_text = (
            "Enabled · Launches silently in system tray on Windows boot"
            if enabled
            else "Disabled · Manual launch only"
        )
        btn_text = "Disable" if enabled else "Enable"
        btn_bg = THEME["card_alt"] if enabled else THEME["pill_bg"]
        btn_fg = THEME["text"] if enabled else THEME["pill_fg"]
        btn_active_bg = THEME["border"] if enabled else "#e4e4e7"
        btn_active_fg = "#ffffff" if enabled else THEME["pill_fg"]

        if hasattr(self, "lbl_autostart_overview_status"):
            self.lbl_autostart_overview_status.configure(text=status_text)
        if hasattr(self, "btn_autostart_overview"):
            self.btn_autostart_overview.configure(
                text=btn_text,
                bg=btn_bg,
                fg=btn_fg,
                activebackground=btn_active_bg,
                activeforeground=btn_active_fg,
            )
        if hasattr(self, "lbl_autostart_network_status"):
            self.lbl_autostart_network_status.configure(text=status_text)
        if hasattr(self, "btn_autostart_network"):
            self.btn_autostart_network.configure(
                text=btn_text,
                bg=btn_bg,
                fg=btn_fg,
                activebackground=btn_active_bg,
                activeforeground=btn_active_fg,
            )

    def toggle_autostart_button(self):
        target_state = not is_auto_start_enabled()
        success = set_auto_start(target_state)
        if not success:
            messagebox.showerror("Error", "Could not update Windows Startup registry.")
            return
        self.refresh_autostart_ui()

    def hide(self):
        if self.root:
            self.root.withdraw()


# ==============================================================================
# System Tray Host
# ==============================================================================
dashboard = None
tray_icon = None

def on_tray_open(icon, item):
    global dashboard
    if dashboard:
        threading.Thread(target=dashboard.show, daemon=True).start()

def on_tray_web(icon, item):
    ip = get_lan_ip()
    webbrowser.open(f"http://{ip}:5000")

def on_tray_pause_toggle(icon, item):
    api_post("/api/pause")

def on_tray_autostart_toggle(icon, item):
    new_state = not is_auto_start_enabled()
    set_auto_start(new_state)
    if dashboard and dashboard.root:
        try:
            dashboard.root.after(0, dashboard.refresh_autostart_ui)
        except Exception:
            pass

def on_tray_exit(icon, item):
    global tray_icon
    cleanup_worker()
    if tray_icon:
        tray_icon.stop()
    os._exit(0)

def setup_system_tray(lan_ip, port=5000):
    global tray_icon
    icon_image = create_tray_icon_image()

    menu = pystray.Menu(
        pystray.MenuItem("Remote Mouse Pro (Server Active)", None, enabled=False),
        pystray.MenuItem(f"Host IP: {lan_ip}:{port}", None, enabled=False),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Open Control Dashboard", on_tray_open, default=True),
        pystray.MenuItem("Open Web Trackpad in Browser", on_tray_web),
        pystray.MenuItem("Pause / Resume Remote Inputs", on_tray_pause_toggle),
        pystray.MenuItem(
            "Start on Login" if sys.platform == "darwin" else "Start on Windows Boot",
            on_tray_autostart_toggle,
            checked=lambda item: is_auto_start_enabled()
        ),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Exit Server", on_tray_exit)
    )

    tray_icon = pystray.Icon("RemoteMousePro", icon_image, "Remote Mouse & Gamepad Pro", menu)
    if sys.platform == "darwin":
        # macOS AppKit requires UI/Tkinter on main thread; run pystray detached
        tray_icon.run_detached()
    else:
        tray_icon.run()

# ----------------- Main Launcher ----------------- #
def main():
    global dashboard

    # 1. Enforce Single-Instance Mutex
    if not acquire_single_instance_mutex():
        root = tk.Tk()
        root.withdraw()
        messagebox.showinfo(
            "Remote Mouse Server",
            "Remote Mouse Server is already running in your System Tray / Menu Bar."
        )
        sys.exit(0)

    lan_ip = get_lan_ip()
    port = 5000

    # 2. Spawn isolated background server worker (Pure Gevent, Zero GUI interference)
    start_worker_process()

    # 3. Start background watchdog to auto-restart worker if ever terminated
    threading.Thread(target=watchdog_loop, daemon=True).start()

    dashboard = ControlDashboard(lan_ip, port)

    start_minimized = ("--tray" in sys.argv) or ("--minimized" in sys.argv)

    if sys.platform == "darwin":
        # macOS: start detached menu bar tray, then run Tkinter on main thread
        setup_system_tray(lan_ip, port)
        dashboard.show()
    else:
        # Windows: pop up dashboard in thread (unless started with --tray on boot) and run tray loop on main thread
        if not start_minimized:
            threading.Thread(target=dashboard.show, daemon=True).start()
        setup_system_tray(lan_ip, port)

if __name__ == "__main__":
    main()
