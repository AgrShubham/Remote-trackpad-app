# Binary Verification & Code Signing Policy

**Remote Trackpad Pro** distributes standalone binaries (`RemoteMouseServer.exe`, `app-release.apk`, and `android-tv-server.apk`) via [GitHub Releases](https://github.com/AgrShubham/Remote-trackpad-app/releases).

## Verifying Official Release Artifacts

1. **Download Only from Official Releases:** Grab binaries exclusively from `https://github.com/AgrShubham/Remote-trackpad-app/releases` or links on `https://remotemousewebsite.vercel.app`.
2. **Verify Checksums (When Published):** Compare the SHA-256 hash of downloaded binaries before execution:
   ```powershell
   # Windows PowerShell
   Get-FileHash .\RemoteMouseServer.exe -Algorithm SHA256
   ```
   ```bash
   # Linux / macOS
   sha256sum app-release.apk
   ```
3. **Verify Source-to-Binary Reproducibility:**
   - **Windows Host Server (`server/`):** Packaged directly from `server/server_app.py` with PyInstaller (`--onefile --noconsole`) without external network loaders or kernel drivers.
   - **Android Mobile App (`mobile/`):** Built from `mobile/android/` via `./gradlew assembleRelease` and verified on every push/PR by GitHub Actions (`tsc --noEmit`).

## Windows SmartScreen Notice
Because open-source independent releases are not signed with a paid commercial EV Authenticode certificate, Windows Defender SmartScreen may display an "Unknown Publisher" prompt on first launch of `RemoteMouseServer.exe`. You can inspect the full Python source in `server/` or build the `.exe` locally following [`server/README.md`](server/README.md).
