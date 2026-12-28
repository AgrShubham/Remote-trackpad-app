"""Flask HTTP routes for the web client, MJPEG previews, and telemetry API."""

import socket
import sys
from flask import Flask, Response, jsonify, render_template, request
from flask_socketio import disconnect

from rmserver.config import APP_VERSION
from rmserver.input.desktop import check_macos_accessibility
from rmserver.media.hub import MediaHub
from rmserver.network.state import ServerState
from rmserver.system.network import get_all_lan_ips, get_lan_ip


def register_routes(app: Flask, state: ServerState, media_hub: MediaHub) -> None:
    """Attach all HTTP and REST telemetry routes to the Flask app."""

    @app.route("/")
    def index():
        lan_ip = get_lan_ip()
        return render_template("index.html", lan_ip=lan_ip, port=5000)

    @app.route("/mirror")
    def mirror_viewer():
        return render_template(
            "stream_viewer.html",
            mode="mirror",
            title="Screen Mirror",
            media_port=media_hub.media_port,
        )

    @app.route("/webcam")
    def webcam_viewer():
        return render_template(
            "stream_viewer.html",
            mode="webcam",
            title="HD Phone Webcam",
            media_port=media_hub.media_port,
        )

    @app.route("/stream/<channel_name>.mjpg")
    def mjpeg_stream(channel_name):
        if channel_name not in ("mirror", "webcam"):
            return "Unknown channel", 404
        return Response(
            media_hub.mjpeg_generator(channel_name),
            mimetype="multipart/x-mixed-replace; boundary=frame",
        )

    @app.route("/api/media/status", methods=["GET"])
    def api_media_status():
        return jsonify(media_hub.get_status())

    @app.route("/api/media/probe_vcam", methods=["POST", "GET"])
    def api_probe_vcam():
        media_hub.virtual_cam.probe_backend()
        return jsonify(media_hub.virtual_cam.get_status())

    @app.route("/api/status", methods=["GET"])
    def api_status():
        udp_rate = state.compute_udp_rate()
        clients_list = state.snapshot_clients()
        return jsonify({
            "status": "paused" if state.inputs_paused else "active",
            "inputs_paused": state.inputs_paused,
            "version": APP_VERSION,
            "hostname": socket.gethostname(),
            "all_ips": get_all_lan_ips(),
            "clients": clients_list,
            "client_count": len(clients_list),
            "packet_stats": {
                "total_udp": state.total_udp,
                "total_tcp": state.total_tcp,
                "rate_per_sec": udp_rate,
            },
            "logs": list(state.recent_logs),
            "platform": sys.platform,
            "macos_accessibility": check_macos_accessibility(),
            "media": media_hub.get_status(),
            "require_pin": state.require_pin,
            "pairing_pin": state.pairing_pin if state.require_pin else None,
        })

    @app.route("/api/pause", methods=["POST"])
    def api_pause():
        data = request.get_json(silent=True) or {}
        if "paused" in data:
            state.inputs_paused = bool(data["paused"])
        else:
            state.inputs_paused = not state.inputs_paused
        state.log_event("SYSTEM", f"Remote inputs {'PAUSED' if state.inputs_paused else 'RESUMED'}")
        return jsonify({"inputs_paused": state.inputs_paused})

    @app.route("/api/kick", methods=["POST"])
    def api_kick():
        data = request.get_json(silent=True) or {}
        sid = data.get("sid")
        if sid and sid in state.active_clients:
            try:
                disconnect(sid=sid)
            except Exception:
                pass
            state.active_clients.pop(sid, None)
            state.log_event("KICK", f"Disconnected client SID: {sid[:8]}...")
            return jsonify({"status": "kicked", "sid": sid})
        return jsonify({"status": "not_found"}), 404

    @app.route("/api/pin", methods=["POST"])
    def api_pin():
        data = request.get_json(silent=True) or {}
        if "enabled" in data:
            state.set_pin_required(bool(data["enabled"]))
        if data.get("regenerate"):
            state.regenerate_pin()
        state.log_event(
            "SECURITY",
            f"Pairing PIN {'ENABLED' if state.require_pin else 'DISABLED'}",
        )
        return jsonify({
            "require_pin": state.require_pin,
            "pairing_pin": state.pairing_pin if state.require_pin else None,
        })

