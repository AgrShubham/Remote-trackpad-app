"""OS-level system utilities: single-instance lock, network discovery, and auto-start."""

from rmserver.system.autostart import is_auto_start_enabled, set_auto_start
from rmserver.system.firewall import build_netsh_commands, ensure_firewall_rules
from rmserver.system.instance import acquire_single_instance_mutex
from rmserver.system.network import get_all_lan_ips, get_lan_ip

__all__ = [
    "acquire_single_instance_mutex",
    "build_netsh_commands",
    "ensure_firewall_rules",
    "get_all_lan_ips",
    "get_lan_ip",
    "is_auto_start_enabled",
    "set_auto_start",
]

