"""Lightweight HTTP client for GUI-to-worker telemetry and control."""

import json
import urllib.request

from rmserver.config import HTTP_PORT


def api_get(path: str, timeout: float = 0.8):
    try:
        req = urllib.request.urlopen(f"http://127.0.0.1:{HTTP_PORT}{path}", timeout=timeout)
        return json.loads(req.read().decode("utf-8"))
    except Exception:
        return None


def api_post(path: str, payload: dict | None = None, timeout: float = 0.8):
    try:
        data = json.dumps(payload or {}).encode("utf-8")
        req = urllib.request.Request(
            f"http://127.0.0.1:{HTTP_PORT}{path}",
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None

