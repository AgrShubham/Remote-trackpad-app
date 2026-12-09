"""Native Tkinter preview windows for Screen Mirroring and HD Phone Webcam."""

import io
import threading
import time
import urllib.request
import tkinter as tk
from PIL import Image, ImageTk

from rmserver.config import HTTP_PORT, THEME


class NativeMediaViewerManager:
    """Spawns and manages native MJPEG preview windows inside the desktop app."""

    def __init__(self, root_provider):
        self._get_root = root_provider
        self._viewers: dict[str, dict] = {}

    def open(self, channel: str) -> None:
        root = self._get_root()
        if not root:
            return

        existing = self._viewers.get(channel)
        if existing and existing["win"].winfo_exists():
            existing["win"].deiconify()
            existing["win"].lift()
            return

        title = (
            "Remote Trackpad — Screen Mirror"
            if channel == "mirror"
            else "Remote Trackpad — HD Phone Webcam"
        )
        win = tk.Toplevel(root)
        win.title(title)
        win.geometry("900x620")
        win.configure(bg=THEME["bg"])

        state = {
            "running": True,
            "fullscreen": False,
            "topmost": False,
            "photo": None,
            "win": win,
        }
        self._viewers[channel] = state

        topbar = tk.Frame(win, bg=THEME["header"], padx=12, pady=8)
        topbar.pack(fill="x")

        lbl_info = tk.Label(
            topbar,
            text=(
                "Waiting for phone stream..."
                if channel == "mirror"
                else "Waiting for HD webcam stream..."
            ),
            fg=THEME["muted"],
            bg=THEME["header"],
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

        btn_pin = tk.Button(
            topbar,
            text="Pin Top",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=4,
            cursor="hand2",
            command=toggle_topmost,
        )
        btn_pin.pack(side="right", padx=(6, 0))

        btn_full = tk.Button(
            topbar,
            text="Fullscreen",
            bg=THEME["card_alt"],
            fg=THEME["text"],
            font=("Segoe UI", 8, "bold"),
            relief="flat",
            padx=10,
            pady=4,
            cursor="hand2",
            command=toggle_full,
        )
        btn_full.pack(side="right")

        lbl_video = tk.Label(
            win,
            bg=THEME["bg"],
            text="Start streaming from Show on PC on your phone to preview here.",
            fg=THEME["muted"],
            font=("Segoe UI", 11),
        )
        lbl_video.pack(fill="both", expand=True)

        win.bind("<F11>", toggle_full)
        win.bind("<Escape>", lambda e: toggle_full() if state["fullscreen"] else None)

        def on_close():
            state["running"] = False
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", on_close)

        def stream_worker():
            url = f"http://127.0.0.1:{HTTP_PORT}/stream/{channel}.mjpg"
            while state["running"]:
                try:
                    req = urllib.request.urlopen(url, timeout=5)
                    buf = b""
                    while state["running"]:
                        chunk = req.read(32768)
                        if not chunk:
                            break
                        buf += chunk
                        start = buf.find(b"\xff\xd8")
                        end = buf.find(b"\xff\xd9", start + 2) if start != -1 else -1
                        while start != -1 and end != -1:
                            jpg = buf[start : end + 2]
                            buf = buf[end + 2 :]
                            start = buf.find(b"\xff\xd8")
                            end = buf.find(b"\xff\xd9", start + 2) if start != -1 else -1
                            try:
                                img = Image.open(io.BytesIO(jpg))
                                win_w = max(320, win.winfo_width())
                                win_h = max(240, win.winfo_height() - 44)
                                img.thumbnail((win_w, win_h), Image.Resampling.BILINEAR)

                                def _paint(im=img, w=img.width, h=img.height):
                                    if not state["running"]:
                                        return
                                    try:
                                        photo = ImageTk.PhotoImage(im)
                                        state["photo"] = photo
                                        lbl_video.configure(image=photo, text="")
                                        lbl_info.configure(text=f"LIVE · {w}x{h}", fg=THEME["emerald"])
                                    except Exception:
                                        pass

                                win.after(0, _paint)
                            except Exception:
                                pass
                except Exception:
                    time.sleep(0.5)

        threading.Thread(target=stream_worker, daemon=True).start()

