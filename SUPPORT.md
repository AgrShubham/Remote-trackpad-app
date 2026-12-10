# Getting Support

Thank you for using **Remote Trackpad Pro**! If you need help installing, pairing, or troubleshooting, please use the channels below:

## 1. Check Documentation First
- **Quick Start & Ports Reference (`5000`, `5001`, `5002`, `5003`):** See [`README.md`](README.md).
- **Privacy & Local LAN Architecture:** See [`PRIVACY_POLICY.md`](PRIVACY_POLICY.md) and [`SECURITY.md`](SECURITY.md).

## 2. Common Troubleshooting
- **PC not appearing in Wi-Fi Radar:** Ensure both devices are on the same Wi-Fi/hotspot subnet and allow `RemoteMouseServer.exe` through Windows Defender Firewall for UDP ports `5001` and `5002` and TCP port `5000` (plus `5003` for Show on PC).
- **Virtual Webcam not visible in Zoom/Teams:** Install OBS Studio (OBS Virtual Camera) or UnityCapture so `pyvirtualcam` can register the `16:9` virtual camera feed.

## 3. Report Bugs or Request Features
- **Bug Reports & Feature Requests:** Open an issue using our structured templates under [GitHub Issues](https://github.com/AgrShubham/Remote-trackpad-app/issues/new/choose).
- **Security Vulnerabilities:** Do **not** open a public issue; report privately via [`SECURITY.md`](SECURITY.md).
