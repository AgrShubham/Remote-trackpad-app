<div align="center">

# 🖱️ Remote Trackpad Pro
### Transform your Android phone into a low-latency trackpad, Gboard-ergonomic PC keyboard, pro gamepad, screen mirror, HD webcam & studio media remote.

[![GitHub Release](https://img.shields.io/github/v/release/AgrShubham/Remote-trackpad-app?style=for-the-badge&color=14b8a6&logo=github)](https://github.com/AgrShubham/Remote-trackpad-app/releases)
[![Official Website](https://img.shields.io/badge/🌐_Website-remotemousewebsite.vercel.app-18181b?style=for-the-badge)](https://remotemousewebsite.vercel.app)
[![React Native](https://img.shields.io/badge/React_Native-0.76.6-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactnative.dev/)
[![Android SDK](https://img.shields.io/badge/Android-14%2B_%7C_API_34-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://developer.android.com/)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Latency](https://img.shields.io/badge/UDP_Motion_Engine-<1ms_Latency-10b981?style=for-the-badge&logo=fastapi&logoColor=white)](#-dual-channel-network-architecture)
[![License: MIT](https://img.shields.io/badge/License-MIT-f59e0b.svg?style=for-the-badge)](LICENSE)

<br/>

[![Download Windows Server](https://img.shields.io/badge/💻_Download_Windows_Server-RemoteMouseServer.exe-14b8a6?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/RemoteMouseServer.exe)
[![Download Android App](https://img.shields.io/badge/📱_Download_Android_App-app--release.apk-10b981?style=for-the-badge&logo=android&logoColor=white)](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/app-release.apk)
[![Download Android TV Server](https://img.shields.io/badge/📺_Download_Android_TV_Server-android--tv--server.apk-7c3aed?style=for-the-badge&logo=android&logoColor=white)](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/android-tv-server.apk)

<br/>

![Remote Trackpad Pro Hero Banner](assets/play_store_feature_1024x500.png)

<p align="center">
  <a href="#-highlights">Highlights</a> •
  <a href="#-visual-showcase">Visual Showcase</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-core-modules">Core Modules</a> •
  <a href="#-dual-channel-network-architecture">Architecture</a> •
  <a href="#-feature-matrix">Comparison</a> •
  <a href="#-privacy--security">Privacy</a> •
  <a href="#-contributing">Contributing</a>
</p>

</div>

---

## 🌟 Highlights

**Remote Trackpad Pro (v2.0.0)** is an open-source, ultra-low latency wireless peripheral ecosystem for Windows 10/11 and Android TV. Designed for productivity, gaming, presentations, and wireless streaming:

- ⚡ **Sub-Millisecond UDP Motion Engine**: Cursor glides and thumbstick vectors stream over asynchronous UDP (`port 5002`) with `<1ms` LAN latency.
- 📡 **Wi-Fi Radar Auto-Discovery & Redesigned Connection Gate**: Host servers broadcast over `port 5001` for instant 1-tap pairing, alongside a rebuilt theme-synced Connection Gate and Android hardware Back navigation.
- 🖱️ **Precision Multi-Touch Trackpad**: Sub-pixel acceleration, adjustable `1.0×–2.5×` sensitivity, two-finger scroll, tap-to-click, and dedicated Left / Scroll / Right bar.
- ⌨️ **Gboard-Ergonomic Keyboard**: 5-row Android Gboard layout with floating tap & long-press preview bubbles, `?123` / `=\<` symbol pages, hold-repeat Backspace, and a top PC toolbar (`⊞ Fn`, `Esc`, `Tab`, `Ctrl`, `Alt`, `Caps`, `Del`, `📋 Text`).
- 🖥️ **Show on PC (Screen Mirroring & HD Webcam)**: Real-time `MediaProjection` screen mirroring (`540p`/`720p`/`1080p`) and CameraX HD Phone Webcam (`720p`/`1080p`, Front/Back, Torch) with **OBS Virtual Camera / UnityCapture** support for Zoom, Teams, Meet, and OBS.
- 🎮 **3-Way Pro Console Gamepad**: Customizable **Arc**, **Xbox**, and **PlayStation** layouts in landscape mode with unified `ABXY` diamond clustering, analog triggers, and a non-intrusive floating Move & Resize HUD (`0.65×–1.50×`).
- 🎵 **Matte Monochromatic Media, Presentation & Macros**: Studio-grade monochromatic decks for volume/playback, rehearsal countdown timer + slide triggers, and one-tap Windows/Browser/Editing hotkeys.
- 💻 **Matte Monochrome Windows PC Server**: Redesigned desktop control center (`server_app.py`) with live telemetry, pairing & share QR codes, native desktop Mirror/Webcam preview windows, **Start on Windows Boot** (`--minimized` silent tray boot), and 1-click **WhatsApp sharing**.
- 🛡️ **100% Local, Private & System-Themed**: Defaults to your phone's System Theme (**Obsidian Dark** / **Studio Light**), features independent **Mouse & Keyboard Click Sounds**, stores all settings & gamepad layouts locally, and never sends data to the cloud.

---

## 📸 Visual Showcase (v2.0.0)

<div align="center">

### 🏠 Command Hub & 📡 Connection Gate

<table>
  <tr>
    <th align="center" width="50%">🏠 Command Hub Dashboard</th>
    <th align="center" width="50%">📡 Server Connection Gate</th>
  </tr>
  <tr>
    <td align="center">
      <img src="assets/store_screenshots/01_dashboard.png" width="300" alt="Command Hub Dashboard" style="border-radius: 14px;" /><br/>
      <sub>Branded header with official logo, live host status card, and 6 quick-launch Control Decks.</sub>
    </td>
    <td align="center">
      <img src="assets/store_screenshots/10_connection_gate.png" width="300" alt="Server Connection Required" style="border-radius: 14px;" /><br/>
      <sub>Theme-synced Wi-Fi radar scanner with 1-tap connect, manual rescan, and offline mode.</sub>
    </td>
  </tr>
</table>

### 🖱️ Precision Trackpad & ⌨️ Gboard-Ergonomic Keyboard

<table>
  <tr>
    <th align="center" width="50%">🖱️ Precision Multi-Touch Trackpad</th>
    <th align="center" width="50%">⌨️ Gboard-Layout PC Keyboard</th>
  </tr>
  <tr>
    <td align="center">
      <img src="assets/store_screenshots/02_trackpad.png" width="300" alt="Precision Trackpad Screen" style="border-radius: 14px;" /><br/>
      <sub>Floating <b>1.4× Sensitivity ▾</b> pill, dot-matrix glass surface, Left/Scroll/Right bar, and quick text input.</sub>
    </td>
    <td align="center">
      <img src="assets/store_screenshots/05_keyboard.png" width="300" alt="Gboard Keyboard Screen" style="border-radius: 14px;" /><br/>
      <sub>Familiar 5-row Gboard layout with secondary symbol hints, floating bubbles, ?123 layers, and PC Fn toolbar.</sub>
    </td>
  </tr>
</table>

### 🎵 Media Deck & 📊 Slides Presenter (Matte Monochromatic)

<table>
  <tr>
    <th align="center" width="50%">🎵 Studio Media Deck</th>
    <th align="center" width="50%">📊 Slides & Rehearsal Presenter</th>
  </tr>
  <tr>
    <td align="center">
      <img src="assets/store_screenshots/04_media.png" width="300" alt="Studio Media Deck" style="border-radius: 14px;" /><br/>
      <sub>Monochrome volume scrubber, high-contrast Play/Pause disc, ±10s seek, and cinema controls.</sub>
    </td>
    <td align="center">
      <img src="assets/store_screenshots/06_presentation.png" width="300" alt="Presentation Deck" style="border-radius: 14px;" /><br/>
      <sub>Countdown timer with 5m/1m haptic alerts, slideshow shortcuts (F5/B/W/Esc), and giant slide pads.</sub>
    </td>
  </tr>
</table>

### ⚡ Quick Macros & 🖥️ Show on PC (Screen Mirror + Webcam)

<table>
  <tr>
    <th align="center" width="50%">⚡ Quick PC Macros</th>
    <th align="center" width="50%">🖥️ Show on PC (Mirror & Webcam)</th>
  </tr>
  <tr>
    <td align="center">
      <img src="assets/store_screenshots/07_macros.png" width="300" alt="Quick Macros Screen" style="border-radius: 14px;" /><br/>
      <sub>Categorized Windows, Editing, Browser, and System hotkeys with monochrome keycap pills.</sub>
    </td>
    <td align="center">
      <img src="assets/store_screenshots/08_show_on_pc.png" width="300" alt="Show on PC Screen" style="border-radius: 14px;" /><br/>
      <sub>Real-time Screen Mirroring (540p–1080p) and HD Phone Webcam with Virtual Camera status.</sub>
    </td>
  </tr>
</table>

### 🎮 Pro Gamepad & ⚙️ Settings v2.0.0

<table>
  <tr>
    <th align="center" width="50%">🎮 Dual-Stick Landscape Gamepad</th>
    <th align="center" width="50%">⚙️ Monochromatic Settings v2.0.0</th>
  </tr>
  <tr>
    <td align="center">
      <img src="assets/store_screenshots/03_gamepad.png" width="440" alt="Dual-Stick Gamepad" style="border-radius: 14px;" /><br/>
      <sub>Customizable Xbox/PlayStation layouts with analog triggers, rumble, and ambient mouse swipe.</sub>
    </td>
    <td align="center">
      <img src="assets/store_screenshots/09_settings.png" width="300" alt="Settings v2.0.0" style="border-radius: 14px;" /><br/>
      <sub>System/Dark/Light themes, local backup/restore, Show on PC defaults, diagnostics & WhatsApp sharing.</sub>
    </td>
  </tr>
</table>

</div>

---

## 🚀 Quick Start

### Option A: Standalone 1-Click Binary (Zero Setup Required)

No Python, Node.js, or complex runtime dependencies required:

1. **Download Host Server (Windows or Android TV)**:
   - **Windows PC**: Grab **[RemoteMouseServer.exe](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/RemoteMouseServer.exe)**. Double-click to launch in your Windows System Tray.
   - **Android TV**: Grab **[android-tv-server.apk](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/android-tv-server.apk)** or visit the **[Official Downloads Page](https://remotemousewebsite.vercel.app/#downloads)**.
   - *(Optional)* Check **"Start Remote Mouse Server on Windows Boot"** for background readiness.

2. **Download Android Mobile App**:
   - Download **[app-release.apk](https://github.com/AgrShubham/Remote-trackpad-app/releases/download/v2.0.0/app-release.apk)** directly onto your phone.
   - Tap **Install** and open the app.

3. **Auto-Pair & Control**:
   - Connect your phone and PC to the same Wi-Fi network (or phone hotspot).
   - Your PC appears automatically in the app via the Wi-Fi radar scanner—tap **Connect** and enjoy zero-lag desktop control!

---

### Option B: Build from Source (For Developers)

#### 1. Clone the Repository
```bash
git clone https://github.com/AgrShubham/Remote-trackpad-app.git
cd Remote-trackpad-app
```

#### 2. Launch Host Server (Python)
```bash
cd server
pip install -r requirements.txt

# Run the interactive desktop tray server:
python server_app.py

# OR run the headless console worker:
python server.py
```

#### 3. Run Mobile App (React Native)
```bash
cd ../mobile
npm install

# Run on an attached Android device:
npm run android

# OR assemble a production release APK:
cd android && .\gradlew.bat assembleRelease
```

---

## 🧩 Core Modules

### 🖱️ 1. Precision Trackpad
- **Sub-Pixel Motion Tracking**: Movement threshold configured at `0.1px` for microscopic cursor adjustments without deadband jitter.
- **Calmed Natural Ballistics**: Smooth velocity curve prevents cursor fling while retaining rapid desktop traversal:
  $$v_{\text{smooth}} = v_{\text{raw}} \times \left(1.0 + \min(2.5, v_{\text{raw}} \times 0.6)\right)$$
- **Matte Sensitivity Control**: Tap the `1.4× Sensitivity` pill to adjust cursor speed (`1.0×–2.5×`) with instant presets (`Slow`, `Normal`, `Fast`, `Turbo`) and independent **Mouse Click Sounds** feedback.
- **Kinetic Momentum Scrolling**: Natural two-finger glide with kinetic decay ($0.92\times$/frame) upon release.
- **Monolithic Bottom Clickbar**: Dedicated Left, Scroll, and Right zones with crisp tactile haptics and zero focus artifacts.

---

### ⌨️ 2. Gboard-Ergonomic Keyboard
- **5-Row Android Gboard Layout**: Familiar ergonomic spacing with optional **Number Row (`1–0`)**, floating tap & long-press symbol preview bubbles, `?123` and `=\<` symbol layers, and hold-repeat Backspace.
- **Upper Mini-Trackpad**: Inline touch strip above the keys for rapid cursor positioning without leaving the keyboard.
- **Configurable Key Height & Preferences**: Tap the docked **Keyboard Settings (`⚙`)** button to switch between `Compact` (`38px`), `Normal` (`44px`), and `Tall` (`50px`) key heights and toggle independent **Keyboard Click Sounds**.
- **Top PC Utility Ribbon**: Instant access to `Fn`, `Esc`, `Tab`, `Ctrl`, `Alt`, `Caps`, `Del`, and an expandable **Quick Text** drawer for pasting long paragraphs.

---

### 🎮 3. Pro Console Gamepad
- **3-Way Landscape Layout Switcher**:
  - **Arc (Mobile Handheld)**: Ergonomic thumb arcs built specifically for handheld phone gaming.
  - **Xbox (Asymmetric)**: Top-left Left Stick for primary analog movement, bottom-left D-Pad, top-right ABXY diamond, bottom-right Look Stick.
  - **PlayStation (Symmetric)**: Top-left D-Pad, dual side-by-side bottom concentric sticks, top-right action buttons.
- **Matte Monochrome Hardware Controls**: Uniform `1.5px` `matteCircle` borders, curved `LT`/`LB` and `RT`/`RB` corner triggers, and a unified **ABXY diamond** cluster that moves and resizes together.
- **Non-Intrusive Floating Move & Resize HUD**: Tap any control in edit mode to adjust scale (`0.65×–1.50×` slider, `−`/`+` 5% steps, `100%` reset, `↑`/`↓` dock-flip) without reflowing or shifting the stage, persisting `{ x, y, scale }` per layout.
- **Monochrome Gamepad Settings Modal**: Structured `LAYOUT PRESET`, `CUSTOMIZE`, and `INPUT & DISPLAY` sections with live **Inner Deadzone** (`5%–30%`) and **Aim Sensitivity** (`0.5×–2.5×`) tuning.

---

### 🎵 4. Studio Media Deck
- **Monochrome Volume Scrubber**: Full-width draggable volume slider with live percentage badge (`0%–100%`), `−4%` / `+4%` fine-tuning steps, and Mute toggle.
- **High-Contrast Playback Pod**: Inverted circular Play/Pause disc flanked by `Previous Track` and `Next Track` buttons.
- **Video Scrubbing & Cinema Controls**: Dedicated `-10s` / `+10s` seek buttons plus 1-tap `Fullscreen (F)`, `Subtitles (C)`, and `Esc` controls for YouTube, Netflix, VLC, and browser players.

---

### 📊 5. Slides Presenter & ⚡ Quick PC Macros
- **Slides & Rehearsal Presenter**: Built-in rehearsal countdown timer with `5m` and `1m` haptic alerts, giant thumb-friendly Previous/Next slide pads, and slideshow shortcuts (`F5`, `B`, `W`, `Esc`).
- **Quick PC Macros**: Categorized Windows, Editing, Browser, and System hotkeys rendered as clean monochrome keycap pills for 1-tap desktop automation.

---

### 🖥️ 6. Show on PC (Screen Mirroring & HD Webcam)
- **Real-Time Screen Mirroring**: Streams your Android screen over local Wi-Fi via `MediaProjection` (`540p` / `720p` / `1080p`) with low-latency frame delivery.
- **CameraX HD Phone Webcam**: Turns your phone's Front or Back camera (`720p` / `1080p`, with Torch toggle) into a wireless PC webcam.
- **Native Desktop Viewers & Virtual Camera**: Windows Host (`server_app.py`) includes native Tkinter preview windows (`Open Native Mirror Window`, `Open Native Preview`) alongside `VirtualCamFeeder` (`numpy` + `pyvirtualcam` for **OBS Virtual Camera / UnityCapture**, normalized to `16:9` for Zoom, Teams, Meet, and Discord).

---

### 📡 7. Connection Gate, Server Switcher & Windows Host
- **Theme-Synced Wi-Fi Radar**: Discovers local host servers over UDP `port 5001` with a clean `Rescan` spinner pill, `Connect` / `Disconnect` / `Switch` actions, collapsible manual IP entry, and `Continue Offline` mode.
- **Matte Monochrome Windows Host (`RemoteMouseServer.exe`)**: Hardware-inspired desktop tray app displaying live connection telemetry, pairing & share QR codes, **Start on Windows Boot** (`--minimized` silent tray boot), and 1-click WhatsApp sharing.

---

### ⚙️ 8. Settings & Preferences
- **System / Obsidian Dark / Studio Light Theme**: Defaults to your phone's System Theme (`#07080c` Obsidian Dark / `#ffffff` Studio Light) with zero neon clutter.
- **Independent Audio & Haptics**: Separate **Mouse Click Sounds** and **Keyboard Click Sounds** toggles plus `Subtle`, `Medium`, and `Strong` haptic intensity modulation.
- **Local Backup & Diagnostics**: Display Keep-Awake, `Show on PC` quality defaults, 100% local JSON settings backup/restore, connection diagnostics, and UDP engine controls.

---

## ⚡ Dual-Channel Network Architecture

The system uses a **hybrid networking model** to achieve low latency without compromising input reliability:

```mermaid
sequenceDiagram
    autonumber
    participant Phone as 📱 Android Device
    participant LAN as 📶 Local Wi-Fi / Hotspot
    participant Server as 💻 Windows Host Server (Ports 5000, 5001, 5002)
    participant Kernel as 🪟 Windows Kernel (user32.dll)

    Note over Server: Server broadcasts UDP beacon on Port 5001
    Server->>LAN: UDP Beacon: {"app": "RemoteTrackpadPro", "ip": "192.168.1.5", "port": 5000, "udp_port": 5002}
    Phone->>LAN: DiscoveryService listens on UDP 5001
    LAN-->>Phone: Beacon received -> Host card rendered with <1ms tag

    Phone->>Server: WebSocket Handshake (Port 5000 TCP)
    Server-->>Phone: Connected ACK + Ping monitor starts

    rect rgb(15, 23, 42)
        Note over Phone, Kernel: High-Speed UDP Motion Pipeline (<1ms, Zero Head-of-Line Blocking)
        Phone->>Server: UDP Datagram: "M <dx> <dy>" directly to Port 5002
        Server->>Kernel: SendInput(INPUT_MOUSE, dx, dy) [Instant Kernel Injection]
    end

    rect rgb(20, 30, 25)
        Note over Phone, Kernel: Reliable TCP WebSocket Pipeline (Keys, Clicks, Volume, Media)
        Phone->>Server: socket.emit("key", {"name": "w", "action": "press"})
        Server->>Kernel: pynput.keyboard.press("w")
    end
```

### Network Ports Reference

| Port | Protocol | Purpose |
| :---: | :---: | :--- |
| **5000** | TCP (WebSocket / HTTP) | Stateful keyboard keystrokes, mouse clicks, media commands, and Web Trackpad fallback |
| **5001** | UDP (Broadcast) | Automatic Wi-Fi network host discovery beacon |
| **5002** | UDP (Unicast Datagram) | High-speed mouse motion & thumbstick packet streaming (<1ms latency) |
| **5003** | HTTP / WebSocket (Show on PC) | Encrypted local Wi-Fi screen mirroring (`540p`/`720p`/`1080p`) & HD phone webcam stream |
| **8080** | HTTP (Static Server) | Local network APK & Windows binary distribution server |

---

## ⚖️ Feature Matrix

| Capability | Remote Trackpad Pro | Unified Remote | KDE Connect | WiFi Mouse |
| :--- | :---: | :---: | :---: | :---: |
| **100% Free & Open Source** | ✅ **Yes (MIT)** | ❌ Paid / Freemium | ✅ Yes | ❌ Ads & In-App Purchases |
| **Sub-Millisecond UDP Motion Engine** | ✅ **Yes (<1ms)** | ❌ TCP Only | ❌ TCP Only | ❌ High Jitter |
| **Zero-Setup Standalone `.exe`** | ✅ **Yes (Tray App)** | ❌ Heavy Installer | ❌ Complex Daemon | ❌ Heavy Installer |
| **Wi-Fi Radar Auto-Pairing & Switcher** | ✅ **Yes (1-Tap)** | ⚠️ Unreliable | ⚠️ Manual Pairing | ⚠️ Manual IP Required |
| **3 Gamepad Layouts (Arc/Xbox/PS)** | ✅ **All 3 Included** | ❌ Basic | ❌ None | ❌ None |
| **Floating Move/Resize & Deadzone Tuning**| ✅ **Included** | ❌ None | ❌ None | ❌ None |
| **Gboard-Ergonomic 5-Row Keyboard** | ✅ **Mini-Trackpad & Fn Bar** | ❌ Flat Text | ❌ Basic Input | ❌ Flat Text |
| **Screen Mirroring & HD Virtual Webcam** | ✅ **540p–1080p + OBS/Teams** | ❌ None | ❌ None | ❌ None |
| **Matte Monochrome Media & Presenter** | ✅ **Full Suite + Timer** | ⚠️ Basic Volume | ⚠️ Basic Controls | ⚠️ Basic Volume |
| **Independent Sound & Haptic Switches** | ✅ **Mouse/Key + 3 Haptics** | ❌ None | ❌ None | ❌ None |
| **System Dark / Studio Light Theme** | ✅ **Auto System Sync** | ⚠️ Basic | ⚠️ Basic | ❌ Fixed |
| **Screen Keep-Awake Toggle** | ✅ **Built-in** | ❌ No | ❌ No | ❌ No |
| **Zero Cloud Telemetry & 100% Offline** | ✅ **Private LAN Only** | ❌ Cloud Accounts | ✅ Local | ❌ Ad Trackers |

---

## 🔒 Privacy & Security

- **100% Local Network Operation**: All packets stay strictly within your private Wi-Fi network or mobile hotspot.
- **Zero Cloud Traffic**: No user accounts, cloud telemetry, tracking analytics, or external API pings.
- **Driverless Architecture**: Injects standard Windows user-space input events via Win32 `SendInput` APIs without installing unsigned kernel drivers.
- Complete policy details: [PRIVACY_POLICY.md](PRIVACY_POLICY.md).

---

## 🤝 Contributing

Contributions are warmly welcomed! Whether you want to improve trackpad physics, add new gamepad controller profiles, optimize network protocols, or refine the UI:

1. **Fork the Repository**: `https://github.com/AgrShubham/Remote-trackpad-app`
2. **Create a Feature Branch**:
   ```bash
   git checkout -b feature/NewFeature
   ```
3. **Commit Your Changes**:
   ```bash
   git commit -m "feat: add NewFeature"
   ```
4. **Push to Your Branch**:
   ```bash
   git push origin feature/NewFeature
   ```
5. **Open a Pull Request**!

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  <sub>Built with ❤️ by <a href="https://github.com/AgrShubham">Shubham Agrawal</a>. If you find this project helpful, please consider starring ⭐ the repository!</sub>
</div>
