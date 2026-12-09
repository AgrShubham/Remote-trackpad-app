"""WebSocket media hub coordinating Screen Mirroring and HD Phone Webcam streams."""

from gevent.pywsgi import WSGIServer
from geventwebsocket.handler import WebSocketHandler

from rmserver.config import MEDIA_WS_PORT
from rmserver.media.stream import StreamChannel
from rmserver.media.virtual_cam import VirtualCamFeeder


class MediaHub:
    """Coordinates Screen Mirroring and HD Phone Webcam across WebSocket, MJPEG, and Virtual Cam."""

    def __init__(self, media_port: int = MEDIA_WS_PORT):
        self.media_port = media_port
        self.virtual_cam = VirtualCamFeeder()
        self.mirror = StreamChannel("mirror")
        self.webcam = StreamChannel("webcam", on_frame=self.virtual_cam.send_jpeg)

    def _handle_ws_app(self, environ, start_response):
        ws = environ.get("wsgi.websocket")
        path = environ.get("PATH_INFO", "/")
        query = environ.get("QUERY_STRING", "")

        if ws is None:
            start_response("200 OK", [("Content-Type", "text/plain")])
            return [b"Remote Trackpad Pro Media WebSocket Server"]

        channel = None
        if path.startswith("/ws/mirror"):
            channel = self.mirror
        elif path.startswith("/ws/webcam"):
            channel = self.webcam

        if channel is None:
            ws.close()
            return []

        if "role=viewer" in query:
            last_id = 0
            try:
                while not ws.closed:
                    last_id, frame = channel.wait_next_frame(last_id, timeout=1.0)
                    if frame is not None:
                        ws.send(frame, binary=True)
            except Exception:
                pass
            return []

        try:
            while not ws.closed:
                msg = ws.receive()
                if msg is None:
                    break
                if isinstance(msg, (bytes, bytearray)):
                    channel.push_frame(bytes(msg))
        except Exception:
            pass
        finally:
            channel.mark_inactive()
            if channel is self.webcam:
                self.virtual_cam.stop()
        return []

    def start_ws_server(self) -> None:
        server = WSGIServer(
            ("0.0.0.0", self.media_port),
            self._handle_ws_app,
            handler_class=WebSocketHandler,
            log=None,
        )
        server.serve_forever()

    def mjpeg_generator(self, channel_name: str):
        channel = self.mirror if channel_name == "mirror" else self.webcam
        last_id = 0
        while True:
            last_id, frame = channel.wait_next_frame(last_id, timeout=1.5)
            if frame is not None:
                yield (
                    b"--frame\r\n"
                    b"Content-Type: image/jpeg\r\n"
                    b"Content-Length: " + str(len(frame)).encode("ascii") + b"\r\n\r\n"
                    + frame
                    + b"\r\n"
                )

    def get_status(self) -> dict:
        return {
            "media_port": self.media_port,
            "mirror": self.mirror.get_status(),
            "webcam": self.webcam.get_status(),
            "virtual_cam": self.virtual_cam.get_status(),
        }

