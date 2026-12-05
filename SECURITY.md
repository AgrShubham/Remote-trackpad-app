# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `v2.0.x` | ✅ Yes |
| `< v2.0.0` | ❌ No — please upgrade to `v2.0.0` |

## Security Architecture

- **100% Local LAN Operation:** All UDP (`5001`, `5002`), WebSocket (`5000`), and `Show on PC` (`5003`) traffic stays strictly on your local Wi-Fi network or mobile hotspot. No user accounts or cloud servers are used.
- **Driverless User-Space Input:** Windows input injection uses standard Win32 `SendInput` APIs without installing unsigned kernel drivers.

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, report security issues privately via email to **shubhamagrawal.code@gmail.com** with:
1. A clear description of the vulnerability and affected component (`mobile/`, `server/`, or `android-tv-server/`).
2. Steps to reproduce or a minimal proof of concept.
3. Any suggested mitigation, if known.

You will receive an acknowledgment within **48 hours** and status updates as a fix is prepared and released.
