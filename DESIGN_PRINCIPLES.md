# Design Principles & UI/UX Specification

> **Purpose:** This document defines the exact visual, ergonomic, architectural, and UX standards for **Remote Trackpad Pro** (Mobile App, Windows/TV Host Servers, Website, and Marketing Assets). Any AI agent or developer working on this codebase **must** read and follow these principles strictly before designing or modifying any screen, modal, component, or asset.

---

## 1. Core Philosophy: Anti-AI, Hardware-Inspired, Monochrome First

We intentionally reject generic "AI-generated" UI aesthetics. The product should feel like a **precision hardware peripheral** (inspired by Teenage Engineering, Linear, Apple, and native Google/Android Studio tools)—clean, matte, tactile, and completely free of visual noise.

### Strictly Forbidden ("AI Slop" Anti-Patterns)
- **No neon glows or gradients:** Never use glowing cyan/teal/purple borders, neon `box-shadow` auras, top accent strips on modals, or pulsing radar rings around logos.
- **No multi-color icon boxes:** Never assign random blue, purple, teal, or rainbow backgrounds to different cards on the same screen.
- **No emoji icons in production UI:** Never use `🔒`, `🖥️`, `🔄`, `🕒`, `✎`, `⚙`, `📱`, `📋`, `🔦`, or `🌙` inside buttons, headers, tiles, or notices. Use crisp monochrome SVG icons (`1.7–2.0px` stroke) or clean text.
- **No fake or dummy controls:** Every button, toggle, slider, and action row must be wired to real, persisted functionality. Never ship placeholder UI.
- **No circuit-board or sci-fi marketing art:** Banners, videos, and website showcases must use real app screenshots, real icons, and clean studio compositions.

---

## 2. Color System & Theme Discipline

The entire ecosystem uses a **Matte Monochromatic Palette** that defaults to the user's **System Theme** (`ThemeMode = 'system'`, supporting both **Obsidian Dark** and **Studio Light**).

### Token Reference

| Role | Obsidian Dark | Studio Light | Usage |
| :--- | :--- | :--- | :--- |
| **Canvas / Page Background** | `#07080c` / `#1e1e20` | `#ffffff` / `#f4f4f5` | Screen & splash backdrop |
| **Elevated Surface (Cards / Modals)** | `#121215` | `#ffffff` | Cards, bottom sheets, dialogs |
| **Interactive Tile / Input** | `#1b1b20` | `#f4f4f5` | Nested rows, chips, icon wells |
| **Primary Ink** | `#f8fafc` | `#18181b` | Headings, labels, active SVG strokes |
| **Secondary Ink** | `#a1a1aa` | `#52525b` | Subtitles, hints, section headers |
| **Subtle Hairline Border** | `rgba(255, 255, 255, 0.10)` | `rgba(24, 24, 27, 0.10)` | Card & row borders |
| **Strong Hairline Border** | `rgba(255, 255, 255, 0.18)` | `rgba(24, 24, 27, 0.18)` | Focused cards, pill outlines |
| **Primary CTA / Active Pill Bg** | `#ffffff` | `#18181b` | Primary buttons, selected chips |
| **Primary CTA / Active Pill Ink** | `#111114` | `#ffffff` | Text/icons inside active pills |

### Semantic Color Rules (Use Sparingly)
- **Connected / Live Status (`#22c55e` / `#10b981`):** Allowed *only* as a small status dot (`6–8px`) or compact `LIVE` indicator text.
- **Destructive / Stop (`#ef4444`):** Allowed *only* for irreversible or stop actions (`Disconnect`, `Stop Mirroring`, `Stop HD Webcam`, `Back to Control Hub` exit row) with subtle tinted fill (`rgba(239, 68, 68, 0.12)`).

---

## 3. Typography, Iconography & Copy Discipline

- **Font Hierarchy:**
  - **Sans-serif (`Inter` / system UI):** Titles (`700` weight, tight tracking `-0.3`), body (`400–600`), pill labels (`700`).
  - **Monospace (`JetBrains Mono` / `monospace`):** Reserved strictly for IP addresses, port numbers (`5000`, `5002`, `5003`), percentages, FPS/latency readouts, and technical badges.
- **Section Headers:** Uppercase, `10.5px`, `fontWeight: '700'`, `letterSpacing: 0.9`, secondary ink (e.g., `LAYOUT PRESET`, `CUSTOMIZE`, `DETECTED DEVICES (1)`).
- **Iconography:** Crisp vector SVGs (`react-native-svg`) with `strokeWidth` between `1.7` and `2.0`, `strokeLinecap="round"`, `strokeLinejoin="round"`, colored exclusively with `inkPrimary` or `inkSecondary`.
- **Copy Economy:** Keep text concise and scannable. Never stack redundant category tags, multi-line descriptions, and spec pills inside visual showcase cards when the screenshot speaks for itself.

---

## 4. Layout, Spatial Ergonomics & Consistency

### Uniform Control Sizing
All interactive elements within a surface must share consistent geometry:
- **Modal / Sheet Containers:** `borderRadius: 22`, `borderWidth: 1`, `padding: 20`, `maxWidth: 400–430`.
- **Action Rows:** `height: 44`, `borderRadius: 12`, `borderWidth: 1`, `paddingHorizontal: 14`, label on left, status pill or chevron (`›`) on right.
- **Primary Pill Buttons:** `height: 40–42`, `borderRadius: 999` (full pill).
- **Header Action Pills (`Rescan`, `Save`, `Reset`):** `height: 28–32`, `borderRadius: 999`, `paddingHorizontal: 12`.

### Overflow & Clipping Prevention
- Whenever a row pairs a label with a right-aligned button (e.g., `DETECTED DEVICES (1)` + `Rescan`), the label **must** have `flex: 1, flexShrink: 1, numberOfLines={1}` so the button is never pushed outside the card boundary.
- IP addresses and hostnames must use `minWidth: 0, flex: 1, numberOfLines={1}`.

### Non-Intrusive Overlays (Never Reflow the Stage)
- Entering an edit or overlay mode (such as **Gamepad Move & Resize**) must **never** shrink or shift the underlying stage (`styles.stage`).
- Use a constant-height spacer where the normal header sits, and float a **single compact `position: 'absolute'` HUD** (`maxWidth: 410`) in an empty dead zone (top-center or bottom-center with a 1-tap `↑`/`↓` dock-flip toggle).
- **Logical Control Grouping:** Multi-part clusters (`ABXY` diamond, `DPAD`, `LS_STICK`, `RS_STICK`) must move and resize as single unified components, not scattered individual buttons.

---

## 5. Screen-Specific Standards

### Splash Screen (`SplashScreen.tsx`)
- Native-minimal startup: solid theme background (`#07080c` dark / `#ffffff` light) displaying **only the centered app logo** (`108×108`, `borderRadius: 26`) with a brief fade/scale-in and clean fade-out (~1.0–1.2s total).
- Zero text, zero taglines, zero progress bars, zero glows.

### Connection Gate & Server Switcher (`ConnectionGateModal.tsx`, `ServerSwitcherDrawer.tsx`)
- Matte monochrome card/sheet matching the Dashboard behind it.
- Clean `Rescan` pill with inline spinner feedback when scanning.
- Clear `Connect` / `Disconnect` / `Switch` pills, collapsible manual IP entry, and `Continue Offline` escape hatch.

### Trackpad & Keyboard (`TrackpadScreen.tsx`, `KeyboardScreen.tsx`)
- **Gboard Ergonomics:** 5-row layout with optional Number Row (`1–0`), Long-Press Symbol Hints, Upper Mini-Trackpad, and configurable Key Height (`Compact` `38px` / `Normal` `44px` / `Tall` `50px`).
- **Gboard Settings Button:** Gear icon (`⚙`) docked in the top keyboard utility ribbon opening a matte monochrome preferences modal synced with `SettingsService`.
- **Independent Sound & Haptic Switches:** Separate `Mouse Click Sounds` (`mouseSoundEnabled`) and `Keyboard Click Sounds` (`keyboardSoundEnabled`) in Settings, wired to `AudioService` and persisted via `AsyncStorage`.

### Gamepad (`GamepadScreen.tsx`)
- **Orientation:** **Always showcase Gamepad in Landscape mode** across screenshots, READMEs, website carousels, and videos—never portrait.
- **Button Consistency:** Uniform `matteCircle` borders (`1.5px`), consistent `fontWeight: '700'`, unified `ABXY` diamond component, and matte monochrome Settings modal (`LAYOUT PRESET`, `CUSTOMIZE`, `INPUT & DISPLAY`).
- **Move & Resize:** Tapping any control selects it in the floating HUD (`0.65×`–`1.50×` slider + `−`/`+` 5% steps + `100%` reset), persisting `{ x, y, scale }` per layout key.

### Show on PC & Windows Host Server (`ShowOnPcScreen.tsx`, `server/`)
- **Native Desktop First:** Windows server (`RemoteMouseServer.exe`) provides native desktop Tkinter preview windows (`Open Native Mirror Window`, `Open Native Preview`) in addition to browser URLs.
- **Native Virtual Webcam:** `VirtualCamFeeder` (`media_hub.py`) bundles `numpy` + `pyvirtualcam` (`OBS Virtual Camera` / `UnityCapture`) and normalizes phone frames to standard `16:9` (`1280×720` or `1920×1080`) so Zoom, Microsoft Teams, Google Meet, and Discord use the phone camera natively without stretching.

### Media, Presentation, Macros & Settings
- Strict matte monochromatic surfaces, high-contrast primary controls (e.g., inverted Play/Pause disc, thumb-friendly Prev/Next triggers), and 100% local on-device storage with JSON backup/restore.

---

## 6. Website & Marketing Asset Standards (`remote_mouse_website`)

- **Aesthetic:** Editorial monochrome (`#ffffff` / `#090a0f` with `.obsidian-surface` `#07080c` showcase cards), `Inter` + `JetBrains Mono`, subtle interactive `DotMatrixCanvas`.
- **Hero Carousel (`HeroCarousel.tsx`):** Visual-first, auto-moving 3D perspective coverflow (`translate3d`, `rotateY`, `scale`). Keep text minimal—show the device screen inside an adaptive bezel (portrait for vertical screens, **landscape** for Gamepad) with only the screen name underneath and minimal dots.
- **Demo Video:** Deterministic 1080p60 rendering with zero glitches, natural male voiceover (`en-US-AndrewNeural`), and consistent device bezels—never robotic TTS or choppy screen captures.
- **Banners (`og-banner.jpg`, `play_store_feature_1024x500.png`):** Clean obsidian dot-matrix studio composition featuring the real app icon and real `v2.0.0` screenshots.

---

## 7. Pre-Ship Verification Checklist for AI Agents

Before considering any UI or release task complete, verify:
1. **Monochrome Check:** Are there any leftover neon/teal/blue/purple glows, colored icon boxes, or raw emojis? If yes, replace them.
2. **Overflow & Reflow Check:** Do all headers (`Rescan`, long IPs) fit within their cards without clipping? Does toggling Edit/Overlay modes leave underlying controls unshifted?
3. **Persistence Check:** Are all new settings/layouts saved to `SettingsService` / `AsyncStorage` and restored on restart?
4. **Build & Type Check:** Did `npx tsc --noEmit` (mobile), `npm run build` (website), `py_compile` / `pyinstaller` (server), and `./gradlew.bat assembleRelease` pass cleanly?
5. **Visual Check:** Were modified screens/assets visually inspected (via emulator screenshot, headless browser, or rendered image inspection)?
6. **Sync Check:** Are `README.md` files, `assets/store_screenshots/`, website `public/screenshots/`, and GitHub Release assets all updated together?

