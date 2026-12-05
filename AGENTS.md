# AI Agent & Contributor Instructions

1. **Mandatory UI/UX Contract:** Read [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) before creating or modifying any UI component, screen, modal, server window, or asset.
2. **Theme & Visual Rules:** Enforce the Matte Monochrome palette (System-synced Obsidian Dark / Studio Light), zero neon glows/gradients, zero raw emojis in production UI, and non-reflowing floating overlays.
3. **Verification:**
   - Mobile: `cd mobile && npm run typecheck` (`tsc --noEmit`)
   - Server: `cd server && python -m py_compile server.py server_app.py media_hub.py`
4. **Asset & Doc Sync:** Keep `README.md`, `assets/store_screenshots/`, and release notes aligned with shipped `v2.0.0+` behavior.
