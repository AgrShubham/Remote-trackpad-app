"""Windows Defender Firewall helper for Remote Trackpad Pro ports."""

import ctypes
import subprocess
import sys

FIREWALL_RULE_PREFIX = "RemoteTrackpadPro"
REQUIRED_TCP_PORTS = "5000,5003"
REQUIRED_UDP_PORTS = "5001,5002"


def is_windows_firewall_supported() -> bool:
    return sys.platform == "win32"


def build_netsh_commands() -> list[list[str]]:
    return [
        [
            "netsh",
            "advfirewall",
            "firewall",
            "add",
            "rule",
            f"name={FIREWALL_RULE_PREFIX}_TCP",
            "dir=in",
            "action=allow",
            "protocol=TCP",
            f"localport={REQUIRED_TCP_PORTS}",
        ],
        [
            "netsh",
            "advfirewall",
            "firewall",
            "add",
            "rule",
            f"name={FIREWALL_RULE_PREFIX}_UDP",
            "dir=in",
            "action=allow",
            "protocol=UDP",
            f"localport={REQUIRED_UDP_PORTS}",
        ],
    ]


def ensure_firewall_rules() -> tuple[bool, str]:
    """Ensure inbound Windows Firewall rules exist for TCP 5000/5003 and UDP 5001/5002."""
    if not is_windows_firewall_supported():
        return False, "Windows Firewall rules apply only on Windows."

    try:
        is_admin = bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        is_admin = False

    if not is_admin:
        # Trigger elevated UAC prompt for netsh commands
        cmd_str = " && ".join(" ".join(c) for c in build_netsh_commands())
        rc = ctypes.windll.shell32.ShellExecuteW(
            None, "runas", "cmd.exe", f"/c {cmd_str}", None, 0
        )
        if rc > 32:
            return True, "Requested administrator permission to add Windows Firewall rules."
        return False, "Administrator permission was cancelled or denied."

    for cmd in build_netsh_commands():
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            return False, (res.stderr or res.stdout or "netsh failed").strip()
    return True, "Windows Firewall rules added for TCP 5000/5003 and UDP 5001/5002."

