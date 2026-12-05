# Contributing to Remote Trackpad Pro

Thank you for your interest in contributing to **Remote Trackpad Pro**! Please review these guidelines before opening an issue or submitting a pull request.

## Design & Architecture Standards

Before modifying any screen, modal, component, or marketing asset, read [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md). All UI changes must follow the **Matte Monochrome** design system (Obsidian Dark & Studio Light), avoid neon glows or raw emojis in production UI, and preserve non-reflowing overlays.

## Local Development Setup

### 1. PC Host Server (`server/`)
```bash
cd server
pip install -r requirements.txt
python server_app.py   # Desktop tray app
# or
python server.py       # Headless server
```

### 2. Mobile App (`mobile/`)
```bash
cd mobile
npm install
npm run android        # Run on connected Android device/emulator
```

## Verification Before Opening a PR

Run these checks locally before pushing:

```bash
# Mobile TypeScript check
cd mobile && npm run typecheck

# Server Python syntax check
cd server && python -m py_compile server.py server_app.py media_hub.py
```

## Commit & Pull Request Conventions

- Use **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
- Keep PRs focused on a single feature or bug fix.
- Include screenshots (portrait for vertical screens, **landscape** for Gamepad) when modifying UI components.
