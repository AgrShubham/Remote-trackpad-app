## Summary

<!-- Briefly describe what this PR changes and why. -->

## Verification Checklist

- [ ] Followed [`DESIGN_PRINCIPLES.md`](DESIGN_PRINCIPLES.md) (Matte Monochrome, zero neon glows, zero raw emojis in UI, non-reflowing overlays)
- [ ] `cd mobile && npm run typecheck` passes cleanly
- [ ] `cd server && python -m py_compile server.py server_app.py media_hub.py` passes cleanly
- [ ] Tested on real device / emulator (include screenshots if UI changed; landscape for Gamepad)
