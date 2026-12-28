"""Obsidian Dark Control Dashboard UI for Remote Trackpad Pro PC Server."""

import os
import socket
import sys
import threading
import tkinter as tk
from tkinter import filedialog, messagebox, scrolledtext
import urllib.parse
import webbrowser
from PIL import Image, ImageTk
import qrcode

from rmserver.config import (
    APP_VERSION,
    BASE_DIR,
    DOWNLOAD_URL,
    HTTP_PORT,
    OFFICIAL_WEBSITE_URL,
    THEME,
)
from rmserver.system.autostart import is_auto_start_enabled, set_auto_start
from rmserver.system.firewall import ensure_firewall_rules
from rmserver.system.network import get_all_lan_ips
from rmserver.ui.api_client import api_get, api_post
from rmserver.ui.viewers import NativeMediaViewerManager


class ControlDashboard:
    """Main desktop control dashboard with Overview, Devices, Media, Share, and Network tabs."""

    def __init__(self, lan_ip: str, port: int = HTTP_PORT):
        self.lan_ip = lan_ip
        self.port = port
        self.all_ips = get_all_lan_ips()
        self.selected_ip = lan_ip
        self.hostname = socket.gethostname()

        self.root: tk.Tk | None = None
        self.tray_host = None
        self.is_paused = False
        self.last_client_ips: set[str] = set()
        self.last_log_count = 0
        self.poll_active = True

        self.qr_photo = None
        self.share_qr_photo = None
        self.share_qr_pil = None
        self.logo_photo = None
        self.viewer_mgr = NativeMediaViewerManager(lambda: self.root)

        self.tabs: dict[str, tuple[tk.Button, tk.Frame]] = {}
        self.active_tab = "overview"

    def show(self) -> None:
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
        self.root.geometry("580x780")
        self.root.minsize(540, 720)
        self.root.configure(bg=THEME["bg"])

        ico_path = os.path.join(BASE_DIR, "app_icon.ico")
        if sys.platform == "win32" and os.path.exists(ico_path):
            try:
                self.root.iconbitmap(ico_path)
            except Exception:
                pass

        self._create_header()
        self._create_tabs_navigation()

        self.content_frame = tk.Frame(self.root, bg=THEME["bg"])
        self.content_frame.pack(fill="both", expand=True, padx=16, pady=8)

        self.tab_overview = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_clients = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_media = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_share = tk.Frame(self.content_frame, bg=THEME["bg"])
        self.tab_network = tk.Frame(self.content_frame, bg=THEME["bg"])

        self._build_overview_tab()
        self._build_clients_tab()
        self._build_media_tab()
        self._build_share_tab()
        self._build_network_tab()

        self.switch_tab("overview")
        self._create_bottom_bar()
        self.poll_telemetry()

        self.root.protocol("WM_DELETE_WINDOW", self.hide)
        self.root.mainloop()

    def _load_header_logo(self):
        png_path = os.path.join(BASE_DIR, "app_icon.png")
        if os.path.exists(png_path):
            try:
                img = Image.open(png_path).convert("RGBA").resize((36, 36), Image.Resampling.LANCZOS)
                self.logo_photo = ImageTk.PhotoImage(img)
                return self.logo_photo
            except Exception:
                pass
        return None

    def _create_header(self) -> None:
        header = tk.Frame(self.root, bg=THEME["header"], pady=12, padx=16)
        header.pack(fill="x")

        tk.Frame(self.root, bg=THEME["border"], height=1).pack(fill="x")

        left_box = tk.Frame(header, bg=THEME["header"])
        left_box.pack(side="left", fill="x", expand=True)

        logo = self._load_header_logo()
        if logo:
            tk.Label(left_box, image=logo, bg=THEME["header"]).pack(side="left", padx=(0, 10))

        title_col = tk.Frame(left_box, bg=THEME["header"])
        title_col.pack(side="left")

        title_row = tk.Frame(title_col, bg=THEME["header"])
        title_row.pack(anchor="w")

        tk.Label(
            title_row,
            text="Remote Trackpad Pro",
            fg=THEME["text"],
            bg=THEME["header"],
            font=("Segoe UI", 13, "bold"),
        ).pack(side="left")

        tk.Label(
            title_row,
            text=f"v{APP_VERSION}",
            fg=THEME["muted"],
            bg=THEME["card_alt"],
            font=("Consolas", 8, "bold"),
            padx=6,
            pady=1,
        ).pack(side="left", padx=(8, 0))

        status_row = tk.Frame(title_col, bg=THEME["header"])
        status_row.pack(anchor="w", pady=(2, 0))

        self.dot_canvas = tk.Canvas(
            status_row, width=10, height=10, bg=THEME["header"], highlightthickness=0
        )
        self.dot_canvas.pack(side="left", padx=(0, 6))
        self.status_dot = self.dot_canvas.create_oval(
            2, 2, 8, 8, fill=THEME["emerald"], outline=THEME["emerald"]
        )

        self.lbl_server_status = tk.Label(
            status_row,
            text=f"{self.hostname} · Broadcasting on Wi-Fi",
            fg=THEME["muted"],
            bg=THEME["header"],
            font=("Segoe UI", 9),
        )
        self.lbl_server_status.pack(side="left")

        self.btn_master_pause = tk.Button(
            header,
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

        self.require_pin = False
        self.pairing_pin: str | None = None
        self.btn_pin_toggle = tk.Button(
            header,
            text="PIN: Off",
            bg=THEME["card_alt"],
            fg=THEME["muted"],
            activebackground=THEME["border"],
            activeforeground="#ffffff",
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=6,
            cursor="hand2",
            command=self.toggle_pin_lock,
        )
        self.btn_pin_toggle.pack(side="right", padx=(0, 8))

    def _create_tabs_navigation(self) -> None:
        nav_bar = tk.Frame(self.root, bg=THEME["bg"], padx=16, pady=8)
        nav_bar.pack(fill="x")

        tab_specs = [
            ("overview", "Overview"),
            ("clients", "Devices"),
            ("media", "Show on PC"),
            ("share", "Share App"),
            ("network", "Network & Logs"),
        ]

        for key, label in tab_specs:
            btn = tk.Button(
                nav_bar,
                text=label,
                bg=THEME["card"],
                fg=THEME["muted"],
                activebackground=THEME["card_alt"],
                activeforeground="#ffffff",
                font=("Segoe UI", 8, "bold"),
                relief="flat",
                padx=8,
                pady=6,
                cursor="hand2",
                command=lambda k=key: self.switch_tab(k),
            )
            btn.pack(side="left", expand=True, fill="x", padx=2)
            self.tabs[key] = (btn, None)

    def switch_tab(self, tab_key: str) -> None:
        self.active_tab = tab_key
        tab_frames = {
            "overview": self.tab_overview,
            "clients": self.tab_clients,
            "media": self.tab_media,
            "share": self.tab_share,
            "network": self.tab_network,
        }
        for key, frame in tab_frames.items():
            btn, _ = self.tabs[key]
            if key == tab_key:
                frame.pack(fill="both", expand=True)
                btn.configure(bg=THEME["pill_bg"], fg=THEME["pill_fg"])
            else:
                frame.pack_forget()
                btn.configure(bg=THEME["card"], fg=THEME["muted"])

    # ----------------- Tab 1: Overview ----------------- #
    def _build_overview_tab(self) -> None:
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

        qr_card = tk.Frame(
            self.tab_overview,
            bg=THEME["card"],
            padx=16,
            pady=12,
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
        self.render_qr(self.selected_ip)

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
            command=lambda: self.viewer_mgr.open("mirror"),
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
            command=lambda: self.viewer_mgr.open("webcam"),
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

    def render_qr(self, ip: str) -> None:
        pair_url = f"http://{ip}:{self.port}"
        qr = qrcode.QRCode(box_size=4, border=2)
        qr.add_data(pair_url)
        qr.make(fit=True)
        qr_img = qr.make_image(fill_color="#16161a", back_color="#ffffff")
        self.qr_photo = ImageTk.PhotoImage(qr_img)
        self.qr_label.configure(image=self.qr_photo)
        if hasattr(self, "lbl_pairing_url"):
            self.lbl_pairing_url.configure(text=pair_url)

    def copy_ip_to_clipboard(self) -> None:
        pair_url = f"http://{self.selected_ip}:{self.port}"
        self.root.clipboard_clear()
        self.root.clipboard_append(pair_url)
        self.lbl_copy_toast.configure(text="Copied PC connection URL to clipboard.")
        self.root.after(2500, lambda: self.lbl_copy_toast.configure(text=""))

    # ----------------- Tab 2: Connected Devices ----------------- #
    def _build_clients_tab(self) -> None:
        header_row = tk.Frame(
            self.tab_clients,
            bg=THEME["card"],
            padx=12,
            pady=8,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        header_row.pack(fill="x", pady=(0, 8))

        tk.Label(
            header_row,
            text="Active Mobile & Web Clients",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 10, "bold"),
        ).pack(side="left")

        self.lbl_client_badge = tk.Label(
            header_row,
            text="0 online",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 9, "bold"),
        )
        self.lbl_client_badge.pack(side="right")

        self.clients_list_frame = tk.Frame(self.tab_clients, bg=THEME["bg"])
        self.clients_list_frame.pack(fill="both", expand=True)
        self._render_clients_list([])

    def _render_clients_list(self, clients: list[dict]) -> None:
        for widget in self.clients_list_frame.winfo_children():
            widget.destroy()

        if not clients:
            empty = tk.Frame(
                self.clients_list_frame,
                bg=THEME["card"],
                padx=20,
                pady=40,
                highlightthickness=1,
                highlightbackground=THEME["border"],
            )
            empty.pack(fill="both", expand=True)
            tk.Label(
                empty, text="No Devices Connected", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 11, "bold")
            ).pack(pady=(12, 4))
            tk.Label(
                empty,
                text="Open Remote Trackpad Pro on your phone or scan the QR code\non the Overview tab to pair over local Wi-Fi.",
                fg=THEME["muted"],
                bg=THEME["card"],
                font=("Segoe UI", 9),
                justify="center",
            ).pack()
            return

        for client in clients:
            row = tk.Frame(
                self.clients_list_frame,
                bg=THEME["card"],
                padx=14,
                pady=10,
                highlightthickness=1,
                highlightbackground=THEME["border"],
            )
            row.pack(fill="x", pady=(0, 8))

            info_col = tk.Frame(row, bg=THEME["card"])
            info_col.pack(side="left", fill="x", expand=True)

            ua = client.get("user_agent", "Mobile Device")
            label = "Android / Mobile Client" if "okhttp" in ua.lower() or "react" in ua.lower() else "Web Browser Client"
            if "okhttp" not in ua.lower() and "react" not in ua.lower():
                label = ua[:32] + ("..." if len(ua) > 32 else "")

            tk.Label(info_col, text=label, fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 10, "bold")).pack(
                anchor="w"
            )
            secs = client.get("connected_seconds", 0)
            tk.Label(
                info_col,
                text=f"IP: {client.get('ip')}  ·  Connected {secs // 60}m {secs % 60}s",
                fg=THEME["muted"],
                bg=THEME["card"],
                font=("Consolas", 8),
            ).pack(anchor="w")

            tk.Button(
                row,
                text="Disconnect",
                bg="#2c161a",
                fg=THEME["crimson"],
                activebackground="#451a20",
                activeforeground="#ffffff",
                font=("Segoe UI", 8, "bold"),
                relief="flat",
                padx=10,
                pady=5,
                cursor="hand2",
                command=lambda s=client.get("sid"): self.kick_client(s),
            ).pack(side="right")

    def kick_client(self, sid: str) -> None:
        api_post("/api/kick", {"sid": sid})

    # ----------------- Tab 3: Show on PC (Mirror & HD Webcam) ----------------- #
    def _build_media_tab(self) -> None:
        mirror_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        mirror_card.pack(fill="x", pady=(0, 10))

        m_head = tk.Frame(mirror_card, bg=THEME["card"])
        m_head.pack(fill="x")
        tk.Label(
            m_head, text="Phone Screen Mirroring", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 11, "bold")
        ).pack(side="left")
        self.lbl_mirror_status = tk.Label(
            m_head, text="READY", fg=THEME["muted"], bg=THEME["card_alt"], font=("Consolas", 8, "bold"), padx=8, pady=2
        )
        self.lbl_mirror_status.pack(side="right")

        tk.Label(
            mirror_card,
            text="Stream your phone display to this PC over local Wi-Fi (Zero Cloud, WS Port 5003).",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
            wraplength=480,
            justify="left",
        ).pack(anchor="w", pady=(6, 10))

        m_btns = tk.Frame(mirror_card, bg=THEME["card"])
        m_btns.pack(fill="x")
        tk.Button(
            m_btns,
            text="Open Native Mirror Window",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=lambda: self.viewer_mgr.open("mirror"),
        ).pack(side="left", expand=True, fill="x", padx=(0, 6))

        tk.Button(
            m_btns,
            text="Open in Browser",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=lambda: webbrowser.open(f"http://127.0.0.1:{self.port}/mirror"),
        ).pack(side="right", expand=True, fill="x", padx=(6, 0))

        cam_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        cam_card.pack(fill="x", pady=(0, 10))

        c_head = tk.Frame(cam_card, bg=THEME["card"])
        c_head.pack(fill="x")
        tk.Label(
            c_head, text="HD Phone Webcam (Meetings & OBS)", fg=THEME["text"], bg=THEME["card"], font=("Segoe UI", 11, "bold")
        ).pack(side="left")
        self.lbl_webcam_status = tk.Label(
            c_head, text="READY", fg=THEME["muted"], bg=THEME["card_alt"], font=("Consolas", 8, "bold"), padx=8, pady=2
        )
        self.lbl_webcam_status.pack(side="right")

        self.lbl_vcam_driver = tk.Label(
            cam_card,
            text="Checking Virtual Camera driver...",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
            wraplength=480,
            justify="left",
        )
        self.lbl_vcam_driver.pack(anchor="w", pady=(6, 10))

        c_btns = tk.Frame(cam_card, bg=THEME["card"])
        c_btns.pack(fill="x")
        tk.Button(
            c_btns,
            text="Open Native Preview",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=lambda: self.viewer_mgr.open("webcam"),
        ).pack(side="left", expand=True, fill="x", padx=(0, 4))

        tk.Button(
            c_btns,
            text="Browser View",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=10,
            pady=7,
            cursor="hand2",
            command=lambda: webbrowser.open(f"http://127.0.0.1:{self.port}/webcam"),
        ).pack(side="left", expand=True, fill="x", padx=4)

        tk.Button(
            c_btns,
            text="Re-Check OBS Cam",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=10,
            pady=7,
            cursor="hand2",
            command=self.probe_vcam_driver,
        ).pack(side="right", expand=True, fill="x", padx=(4, 0))

        guide_card = tk.Frame(
            self.tab_media,
            bg=THEME["card"],
            padx=14,
            pady=12,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        guide_card.pack(fill="x")
        tk.Label(
            guide_card,
            text="HOW TO USE IN ZOOM, TEAMS, GOOGLE MEET & DISCORD",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8, "bold"),
        ).pack(anchor="w", pady=(0, 4))
        tk.Label(
            guide_card,
            text=(
                "1. Install OBS Studio (includes OBS Virtual Camera) once on this PC.\n"
                "2. In Remote Trackpad Pro on your phone, open Show on PC -> Start HD Phone Webcam.\n"
                "3. In Zoom / Teams / Meet, select 'OBS Virtual Camera' as your camera source."
            ),
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
            justify="left",
        ).pack(anchor="w")

        self.root.after(400, self.probe_vcam_driver)

    def probe_vcam_driver(self) -> None:
        def _worker():
            vcam = api_post("/api/media/probe_vcam") or {}

            def _ui():
                if not hasattr(self, "lbl_vcam_driver"):
                    return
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

            if self.root:
                self.root.after(0, _ui)

        threading.Thread(target=_worker, daemon=True).start()

    # ----------------- Tab 4: Share App ----------------- #
    def _build_share_tab(self) -> None:
        card = tk.Frame(
            self.tab_share,
            bg=THEME["card"],
            padx=16,
            pady=16,
            highlightthickness=1,
            highlightbackground=THEME["border"],
        )
        card.pack(fill="both", expand=True)

        tk.Label(
            card,
            text="Share Remote Trackpad Pro",
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Segoe UI", 12, "bold"),
        ).pack(pady=(0, 4))

        tk.Label(
            card,
            text="Friends can scan this QR code or open the link below to download\nthe Android APK & Windows Server directly from the official site.",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Segoe UI", 8),
            justify="center",
        ).pack(pady=(0, 10))

        qr = qrcode.QRCode(box_size=4, border=2)
        qr.add_data(DOWNLOAD_URL)
        qr.make(fit=True)
        self.share_qr_pil = qr.make_image(fill_color="#16161a", back_color="#ffffff").convert("RGB")
        self.share_qr_photo = ImageTk.PhotoImage(self.share_qr_pil)

        tk.Label(card, image=self.share_qr_photo, bg="#ffffff", relief="flat").pack(pady=6)

        lbl_url = tk.Label(
            card,
            text=OFFICIAL_WEBSITE_URL,
            fg=THEME["text"],
            bg=THEME["card"],
            font=("Consolas", 9, "bold"),
            cursor="hand2",
        )
        lbl_url.pack(pady=(6, 12))
        lbl_url.bind("<Button-1>", lambda e: webbrowser.open(OFFICIAL_WEBSITE_URL))

        btn_grid = tk.Frame(card, bg=THEME["card"])
        btn_grid.pack(fill="x", pady=4)

        tk.Button(
            btn_grid,
            text="Open Website",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=8,
            cursor="hand2",
            command=lambda: webbrowser.open(OFFICIAL_WEBSITE_URL),
        ).pack(side="left", expand=True, fill="x", padx=(0, 4))

        tk.Button(
            btn_grid,
            text="Copy Link",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=8,
            cursor="hand2",
            command=self.copy_website_url,
        ).pack(side="left", expand=True, fill="x", padx=4)

        tk.Button(
            btn_grid,
            text="Share WhatsApp",
            bg=THEME["pill_bg"],
            fg=THEME["pill_fg"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=8,
            cursor="hand2",
            command=self.share_via_whatsapp,
        ).pack(side="right", expand=True, fill="x", padx=(4, 0))

        btn_row2 = tk.Frame(card, bg=THEME["card"])
        btn_row2.pack(fill="x", pady=(8, 0))

        tk.Button(
            btn_row2,
            text="Copy Full Invite Message",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=self.copy_invite_message,
        ).pack(side="left", expand=True, fill="x", padx=(0, 4))

        tk.Button(
            btn_row2,
            text="Save QR Code PNG",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 9, "bold"),
            relief="flat",
            padx=12,
            pady=7,
            cursor="hand2",
            command=self.save_share_qr,
        ).pack(side="right", expand=True, fill="x", padx=(4, 0))

        self.lbl_share_toast = tk.Label(card, text="", fg=THEME["muted"], bg=THEME["card"], font=("Segoe UI", 8))
        self.lbl_share_toast.pack(pady=(8, 0))

    def copy_website_url(self) -> None:
        self.root.clipboard_clear()
        self.root.clipboard_append(OFFICIAL_WEBSITE_URL)
        if hasattr(self, "lbl_share_toast"):
            self.lbl_share_toast.configure(text="Website link copied to clipboard.")
            self.root.after(2500, lambda: self.lbl_share_toast.configure(text=""))

    def copy_invite_message(self) -> None:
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

    def share_via_whatsapp(self) -> None:
        msg = (
            "Check out Remote Trackpad Pro — turn your phone into an ultra-low-latency "
            "PC trackpad, Gboard keyboard, pro gamepad, screen mirror & HD webcam! "
            f"Download here: {OFFICIAL_WEBSITE_URL}"
        )
        webbrowser.open(f"https://wa.me/?text={urllib.parse.quote(msg)}")

    def save_share_qr(self) -> None:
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
    def _build_network_tab(self) -> None:
        tk.Label(
            self.tab_network,
            text="Local Network Adapters (Multi-Adapter Engine)",
            fg=THEME["text"],
            bg=THEME["bg"],
            font=("Segoe UI", 10, "bold"),
        ).pack(anchor="w", pady=(0, 6))

        self.adapters_container = tk.Frame(self.tab_network, bg=THEME["bg"])
        self.adapters_container.pack(fill="x", pady=(0, 8))
        self._render_adapters_list()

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

        ports_row = tk.Frame(settings_box, bg=THEME["card"])
        ports_row.pack(fill="x", pady=(6, 0))

        tk.Label(
            ports_row,
            text="Ports: TCP 5000 · UDP 5001 · UDP 5002 · WS 5003",
            fg=THEME["muted"],
            bg=THEME["card"],
            font=("Consolas", 8),
        ).pack(side="left")

        tk.Button(
            ports_row,
            text="Allow Firewall Ports",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=3,
            cursor="hand2",
            command=self.configure_firewall_ports,
        ).pack(side="right")

        log_header = tk.Frame(self.tab_network, bg=THEME["bg"])
        log_header.pack(fill="x", pady=(4, 4))

        tk.Label(
            log_header, text="DIAGNOSTIC LOG CONSOLE", fg=THEME["muted"], bg=THEME["bg"], font=("Segoe UI", 8, "bold")
        ).pack(side="left")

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
            relief="flat",
            height=11,
            state="disabled",
        )
        self.log_text.pack(fill="both", expand=True)

    def _render_adapters_list(self) -> None:
        for widget in self.adapters_container.winfo_children():
            widget.destroy()

        for ip in self.all_ips:
            is_selected = ip == self.selected_ip
            row = tk.Frame(
                self.adapters_container,
                bg=THEME["card_alt"] if is_selected else THEME["card"],
                padx=12,
                pady=6,
                highlightthickness=1,
                highlightbackground=THEME["border_strong"] if is_selected else THEME["border"],
            )
            row.pack(fill="x", pady=(0, 4))

            tk.Label(
                row,
                text=f"{ip}:{self.port}",
                fg=THEME["text"],
                bg=row["bg"],
                font=("Consolas", 9, "bold"),
            ).pack(side="left")

            btn_text = "Active QR" if is_selected else "Use for QR"
            btn_bg = THEME["pill_bg"] if is_selected else THEME["card_alt"]
            btn_fg = THEME["pill_fg"] if is_selected else THEME["muted"]
            tk.Button(
                row,
                text=btn_text,
                bg=btn_bg,
                fg=btn_fg,
                font=("Segoe UI", 8, "bold"),
                relief="flat",
                padx=8,
                pady=2,
                cursor="hand2",
                command=lambda target_ip=ip: self.select_qr_ip(target_ip),
            ).pack(side="right")

    def select_qr_ip(self, ip: str) -> None:
        self.selected_ip = ip
        self.render_qr(ip)
        self._render_adapters_list()

    def copy_logs(self) -> None:
        self.log_text.configure(state="normal")
        content = self.log_text.get("1.0", tk.END)
        self.log_text.configure(state="disabled")
        self.root.clipboard_clear()
        self.root.clipboard_append(content)

    def append_log(self, time_str: str, level: str, msg: str) -> None:
        self.log_text.configure(state="normal")
        self.log_text.insert(tk.END, f"[{time_str}] [{level}] {msg}\n")
        self.log_text.see(tk.END)
        self.log_text.configure(state="disabled")

    # ----------------- Bottom Action Bar ----------------- #
    def _create_bottom_bar(self) -> None:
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

    # ----------------- Telemetry Poller & Controls ----------------- #
    def poll_telemetry(self) -> None:
        if not self.root:
            return

        try:
            status = api_get("/api/status")
            if status:
                self._set_pause_ui_state(status.get("inputs_paused", False))
                self._set_pin_ui_state(
                    bool(status.get("require_pin", False)),
                    status.get("pairing_pin"),
                )

                client_count = status.get("client_count", 0)
                rate = status.get("packet_stats", {}).get("rate_per_sec", 0)
                self.lbl_telemetry_clients.configure(text=f"Connected: {client_count}")
                self.lbl_telemetry_rate.configure(text=f"{rate} pkts/s")
                self.lbl_client_badge.configure(text=f"{client_count} online")

                media = status.get("media", {})
                mirror_s = media.get("mirror", {})
                webcam_s = media.get("webcam", {})
                if hasattr(self, "lbl_mirror_status"):
                    if mirror_s.get("active"):
                        self.lbl_mirror_status.configure(
                            text=f"LIVE · {mirror_s.get('fps', 0)} FPS", fg=THEME["emerald"]
                        )
                    else:
                        self.lbl_mirror_status.configure(text="READY", fg=THEME["muted"])

                if hasattr(self, "lbl_webcam_status"):
                    if webcam_s.get("active"):
                        self.lbl_webcam_status.configure(
                            text=f"LIVE · {webcam_s.get('fps', 0)} FPS", fg=THEME["emerald"]
                        )
                    else:
                        self.lbl_webcam_status.configure(text="READY", fg=THEME["muted"])

                new_ips = status.get("all_ips", [])
                if new_ips and new_ips != self.all_ips:
                    self.all_ips = new_ips
                    if self.selected_ip not in self.all_ips:
                        self.selected_ip = self.all_ips[0]
                        self.render_qr(self.selected_ip)
                    self._render_adapters_list()

                clients = status.get("clients", [])
                current_ips = {c.get("ip") for c in clients}
                added_ips = current_ips - self.last_client_ips
                tray = self.tray_host.icon if self.tray_host else None
                if added_ips and tray:
                    for nip in added_ips:
                        try:
                            tray.notify(f"Remote device connected from {nip}", "Remote Trackpad Pro")
                        except Exception:
                            pass
                self.last_client_ips = current_ips

                if tray:
                    try:
                        tray.title = (
                            f"Remote Trackpad Pro: {client_count} device{'s' if client_count != 1 else ''} connected"
                        )
                    except Exception:
                        pass

                self._render_clients_list(clients)

                logs = status.get("logs", [])
                if len(logs) != self.last_log_count:
                    self.last_log_count = len(logs)
                    self.log_text.configure(state="normal")
                    self.log_text.delete("1.0", tk.END)
                    for entry in logs:
                        self.log_text.insert(
                            tk.END, f"[{entry.get('time', '')}] [{entry.get('level', 'INFO')}] {entry.get('msg', '')}\n"
                        )
                    self.log_text.see(tk.END)
                    self.log_text.configure(state="disabled")
        except Exception:
            pass

        if self.poll_active and self.root:
            self.root.after(1000, self.poll_telemetry)

    def _set_pause_ui_state(self, paused: bool) -> None:
        self.is_paused = paused
        if paused:
            self.dot_canvas.itemconfig(self.status_dot, fill=THEME["crimson"], outline=THEME["crimson"])
            self.lbl_server_status.configure(text=f"{self.hostname} · Inputs PAUSED", fg=THEME["crimson"])
            self.btn_master_pause.configure(text="Resume Inputs", bg="#2c161a", fg=THEME["crimson"], activebackground="#451a20")
        else:
            self.dot_canvas.itemconfig(self.status_dot, fill=THEME["emerald"], outline=THEME["emerald"])
            self.lbl_server_status.configure(text=f"{self.hostname} · Broadcasting on Wi-Fi", fg=THEME["muted"])
            self.btn_master_pause.configure(text="Pause Inputs", bg=THEME["card_alt"], fg=THEME["text"], activebackground=THEME["border"])

    def toggle_master_pause(self) -> None:
        api_post("/api/pause", {"paused": not self.is_paused})
        self._set_pause_ui_state(not self.is_paused)

    def _set_pin_ui_state(self, enabled: bool, pin: str | None) -> None:
        self.require_pin = enabled
        self.pairing_pin = pin
        if enabled and pin:
            self.btn_pin_toggle.configure(
                text=f"PIN: {pin}",
                bg="#132a24",
                fg=THEME["emerald"],
                activebackground="#1b3a32",
            )
        else:
            self.btn_pin_toggle.configure(
                text="PIN: Off",
                bg=THEME["card_alt"],
                fg=THEME["muted"],
                activebackground=THEME["border"],
            )

    def toggle_pin_lock(self) -> None:
        next_enabled = not self.require_pin
        res = api_post("/api/pin", {"enabled": next_enabled, "regenerate": next_enabled})
        if res:
            self._set_pin_ui_state(bool(res.get("require_pin", False)), res.get("pairing_pin"))
        else:
            self._set_pin_ui_state(next_enabled, None)

    def refresh_autostart_ui(self) -> None:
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

    def toggle_autostart_button(self) -> None:
        target_state = not is_auto_start_enabled()
        if not set_auto_start(target_state):
            messagebox.showerror("Error", "Could not update Windows Startup registry.")
            return
        self.refresh_autostart_ui()

    def configure_firewall_ports(self) -> None:
        ok, msg = ensure_firewall_rules()
        if ok:
            messagebox.showinfo("Windows Firewall", msg)
        else:
            messagebox.showerror("Windows Firewall", msg)

    def hide(self) -> None:
        if self.root:
            self.root.withdraw()

