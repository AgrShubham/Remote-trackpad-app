<div align="center">
  <img src="../assets/play_store_feature_1024x500.png" alt="Remote Trackpad Pro Banner" width="760" />
</div>

# Remote Trackpad Pro — PC Host Server

Structured, modular PC host server and system tray application for **Remote Trackpad Pro**.

---

## Architecture (`rmserver/`)

```text
server/
├── server_app.py              # Desktop GUI & Tray entrypoint (--tray / --worker)
├── server.py                  # Headless CLI worker shim
├── media_hub.py               # MediaHub compatibility shim
├── RemoteMouseServer.spec     # PyInstaller build specification
├── rmserver/
│   ├── config.py              # Ports (5000–5003), paths, Obsidian Dark theme tokens
│   ├── system/                # Single-instance mutex, multi-adapter LAN IP, auto-start
│   ├── input/                 # Win32 SendInput/pynput mouse, keyboard, ViGEm/XInput gamepad
│   ├── media/                 # WebSocket media hub (5003), MJPEG streams, VirtualCamFeeder
│   ├── network/               # ServerState, UDP beacon (5001), UDP input (5002), Flask/SocketIO, worker
│   └── ui/                    # Matte Obsidian Dark ControlDashboard, TrayHost, native viewers
└── tests/
    └── test_server_core.py    # Unit tests for config, UDP parser, subpixel math, state, auto-start
```

---

## Quick Start

### 1. Install Dependencies
```bash
pip install -r requirements.txt
```

### 2. Run the Server
- **Desktop System Tray & Control Dashboard**:
  ```bash
  python server_app.py
  ```
- **Silent Tray Launch (Windows Startup)**:
  ```bash
  python server_app.py --tray
  ```
- **Headless Worker**:
  ```bash
  python server.py
  ```

### 3. Run Unit Tests
```bash
python -m unittest discover -s tests -v
```

### 4. Build Standalone Windows Executable (`RemoteMouseServer.exe`)
```bash
pyinstaller --clean --noconfirm RemoteMouseServer.spec
```
Outputs standalone `dist/RemoteMouseServer.exe` (no Python installation required on target PC).
