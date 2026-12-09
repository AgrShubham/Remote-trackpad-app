"""Multi-adapter UDP discovery beacon for instant mobile auto-discovery."""

import json
import socket
import time

from rmserver.config import BEACON_PROTOCOL_VERSION, HTTP_PORT, UDP_BEACON_PORT, UDP_INPUT_PORT
from rmserver.system.network import get_all_lan_ips


def _create_broadcast_socket() -> socket.socket:
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    return sock


def run_udp_discovery_beacon(
    port: int = HTTP_PORT,
    beacon_port: int = UDP_BEACON_PORT,
    udp_input_port: int = UDP_INPUT_PORT,
) -> None:
    """Broadcast UDP host announcements across all active LAN interfaces every 1s."""
    sock = _create_broadcast_socket()
    loop_count = 0

    while True:
        try:
            loop_count += 1
            if loop_count % 60 == 0:
                try:
                    sock.close()
                except Exception:
                    pass
                sock = _create_broadcast_socket()

            all_ips = get_all_lan_ips()
            hostname = socket.gethostname()

            for lan_ip in all_ips:
                payload = json.dumps({
                    "app": "RemoteTrackpadPro",
                    "name": hostname,
                    "ip": lan_ip,
                    "all_ips": all_ips,
                    "port": port,
                    "udp_port": udp_input_port,
                    "version": BEACON_PROTOCOL_VERSION,
                }).encode("utf-8")

                try:
                    sock.sendto(payload, ("255.255.255.255", beacon_port))
                except Exception:
                    pass

                parts = lan_ip.split(".")
                if len(parts) == 4 and not lan_ip.startswith("127."):
                    subnet_bcast = ".".join(parts[:3]) + ".255"
                    try:
                        sock.sendto(payload, (subnet_bcast, beacon_port))
                    except Exception:
                        pass
        except Exception:
            try:
                sock.close()
            except Exception:
                pass
            sock = _create_broadcast_socket()

        time.sleep(1.0)

