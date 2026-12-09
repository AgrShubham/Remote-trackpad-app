"""Multi-adapter LAN IP discovery helpers."""

import socket


def get_all_lan_ips() -> list[str]:
    """Return all active non-loopback IPv4 addresses sorted by connection priority."""
    ips: list[str] = []

    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("8.8.8.8", 80))
            primary = s.getsockname()[0]
            if primary and not primary.startswith("127.") and primary not in ips:
                ips.append(primary)
        finally:
            s.close()
    except Exception:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
                if ip not in ips:
                    ips.append(ip)
    except Exception:
        pass

    return ips if ips else ["127.0.0.1"]


def get_lan_ip() -> str:
    """Return the primary local LAN IPv4 address."""
    all_ips = get_all_lan_ips()
    return all_ips[0] if all_ips else "127.0.0.1"

