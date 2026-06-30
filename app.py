import os
import time
import threading

from flask import Flask, jsonify, send_from_directory, Response
from flask_sock import Sock

import config
from cam import Cam

STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

app = Flask(__name__, static_folder=STATIC_DIR)
sock = Sock(app)

_cam: Cam | None = None
_cam_lock = threading.Lock()


def get_cam() -> Cam:
    global _cam
    with _cam_lock:
        if _cam is None:
            _cam = Cam(config.CAMERA_INDEX)
    return _cam


# ── Rotas ────────────────────────────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory(STATIC_DIR, "index.html")


@app.route("/<path:filename>")
def static_files(filename: str):
    ext = os.path.splitext(filename)[1].lower()
    if ext not in config.STATIC_EXTENSIONS:
        return jsonify({"error": "Not found"}), 404
    return send_from_directory(STATIC_DIR, filename)


@app.route("/status")
def status():
    return jsonify(get_cam().status())


@sock.route("/ws")
def ws_detection(ws):
    cam = get_cam()
    cam.add_ws_client(ws)
    try:
        while True:
            if ws.receive(timeout=30) is None:
                break
    except Exception:
        pass
    finally:
        cam.remove_ws_client(ws)


@app.route("/video_feed")
def video_feed():
    def generate():
        cam = get_cam()
        while True:
            frame = cam.latest_frame()
            if frame is None:
                time.sleep(0.03)
                continue
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + frame + b"\r\n"
            )
            time.sleep(0.03)

    return Response(generate(), mimetype="multipart/x-mixed-replace; boundary=frame")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
