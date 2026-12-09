"""Unit tests for the structured rmserver package."""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from rmserver.config import HTTP_PORT, MEDIA_WS_PORT, THEME, UDP_BEACON_PORT, UDP_INPUT_PORT
from rmserver.input.gamepad import resolve_gamepad_input
from rmserver.input.mouse import MouseEngine
from rmserver.network.state import ServerState
from rmserver.network.udp_input import parse_udp_packet
from rmserver.system.autostart import build_startup_command, is_auto_start_enabled, set_auto_start
from rmserver.system.firewall import build_netsh_commands


class TestServerCore(unittest.TestCase):
    def test_ports_and_theme_tokens(self):
        self.assertEqual((HTTP_PORT, UDP_BEACON_PORT, UDP_INPUT_PORT, MEDIA_WS_PORT), (5000, 5001, 5002, 5003))
        self.assertEqual(THEME["bg"], "#07080c")
        self.assertEqual(THEME["pill_bg"], "#ffffff")

    def test_udp_packet_parser(self):
        self.assertEqual(parse_udp_packet(b"M 1.5 -2.25"), ("M", 1.5, -2.25))
        self.assertEqual(parse_udp_packet(b"S 0 3.0"), ("S", 0.0, 3.0))
        self.assertEqual(parse_udp_packet(b"XL -0.5 0.75"), ("XL", -0.5, 0.75))
        self.assertIsNone(parse_udp_packet(b"INVALID 1 2"))
        self.assertIsNone(parse_udp_packet(b"M bad 2"))
        self.assertIsNone(parse_udp_packet(b"M 1"))

    def test_subpixel_mouse_accumulator(self):
        engine = MouseEngine()
        calls = []
        engine.move_raw = lambda dx, dy: calls.append((dx, dy))
        self.assertEqual(engine.move_delta(0.3, 0.3), (0, 0))
        self.assertEqual(engine.move_delta(0.3, 0.3), (1, 1))
        self.assertEqual(calls, [(1, 1)])
        self.assertAlmostEqual(engine.subpixel_x, -0.4, places=5)

    def test_gamepad_input_resolution(self):
        kind, _ = resolve_gamepad_input("mouse_left")
        self.assertEqual(kind, "mouse")
        kind, val = resolve_gamepad_input("W")
        self.assertEqual((kind, val), ("key", "w"))
        self.assertEqual(resolve_gamepad_input("unknown_multi_char"), (None, None))

    def test_server_state_telemetry(self):
        state = ServerState(max_logs=3)
        for i in range(5):
            state.log_event("INFO", f"msg-{i}")
        self.assertEqual(len(state.recent_logs), 3)
        state.record_udp_packet()
        state.record_tcp_packet()
        self.assertEqual((state.total_udp, state.total_tcp), (1, 1))

    def test_autostart_command_and_registry_roundtrip(self):
        self.assertIn("--tray", build_startup_command())
        if sys.platform == "win32":
            orig = is_auto_start_enabled()
            try:
                self.assertTrue(set_auto_start(True))
                self.assertTrue(is_auto_start_enabled())
                self.assertTrue(set_auto_start(False))
                self.assertFalse(is_auto_start_enabled())
            finally:
                set_auto_start(orig)


    def test_firewall_netsh_commands(self):
        cmds = build_netsh_commands()
        self.assertEqual(len(cmds), 2)
        self.assertIn("protocol=TCP", cmds[0])
        self.assertIn("localport=5000,5003", cmds[0])
        self.assertIn("protocol=UDP", cmds[1])
        self.assertIn("localport=5001,5002", cmds[1])


if __name__ == "__main__":
    unittest.main()

