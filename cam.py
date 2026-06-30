import time
import json
import threading

import cv2
import numpy as np

import config


class Cam:
    def __init__(self, idx: int) -> None:
        self.cap = cv2.VideoCapture(idx)
        if not self.cap.isOpened():
            raise RuntimeError(f"Não foi possível abrir a câmera no índice {idx}")

        self._update_camera_matrix()

        aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
        params = cv2.aruco.DetectorParameters()
        params.cornerRefinementMethod = cv2.aruco.CORNER_REFINE_SUBPIX
        self._detector = cv2.aruco.ArucoDetector(aruco_dict, params)

        self._lock = threading.Lock()
        self._poses: dict = {}
        self._miss_count: dict = {}
        self._last_frame: bytes | None = None

        self._ws_clients: set = set()
        self._ws_lock = threading.Lock()

        threading.Thread(target=self._loop, daemon=True).start()

    def _update_camera_matrix(self) -> None:
        w = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        if w > 0 and h > 0:
            fx = w * 0.8
            config.CAMERA_MATRIX = np.array([
                [fx,  0, w / 2],
                [0,  fx, h / 2],
                [0,   0,     1],
            ], dtype=np.float64)

    def _estimate_pose(self, corners: np.ndarray, frame_w: int, frame_h: int) -> dict:
        ok, rvec, tvec = cv2.solvePnP(
            config.MARKER_OBJ_POINTS,
            corners,
            config.CAMERA_MATRIX,
            config.DIST_COEFFS,
            flags=cv2.SOLVEPNP_IPPE_SQUARE,
        )
        if ok:
            proj, _ = cv2.projectPoints(
                np.array([[0.0, 0.0, 0.0]]),
                rvec, tvec,
                config.CAMERA_MATRIX,
                config.DIST_COEFFS,
            )
            cx = float(proj[0][0][0]) / frame_w
            cy = float(proj[0][0][1]) / frame_h
        else:
            cx = float(corners[:, 0].mean()) / frame_w
            cy = float(corners[:, 1].mean()) / frame_h

        side_px = float(np.linalg.norm(corners[1] - corners[0]))
        return {
            "cx":   round(cx, 4),
            "cy":   round(cy, 4),
            "size": round(side_px / frame_w, 4),
        }

    def _loop(self) -> None:
        while True:
            ok, frame = self.cap.read() if self.cap.isOpened() else (False, None)
            if not ok:
                with self._lock:
                    self._poses = {}
                    self._miss_count = {}
                    self._last_frame = None
                time.sleep(0.1)
                continue

            fh, fw = frame.shape[:2]
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            corners_list, ids, _ = self._detector.detectMarkers(gray)

            detected: set[int] = set()
            new_poses = dict(self._poses)

            if ids is not None:
                for corner, mid in zip(corners_list, ids.flatten()):
                    mid = int(mid)
                    detected.add(mid)
                    new_poses[mid] = self._estimate_pose(corner[0], fw, fh)

            new_miss: dict[int, int] = {}
            for mid in list(new_poses):
                if mid not in detected:
                    count = self._miss_count.get(mid, 0) + 1
                    new_miss[mid] = count
                    if count >= config.DEBOUNCE_FRAMES:
                        new_poses.pop(mid)
                else:
                    new_miss[mid] = 0

            _, buf = cv2.imencode(".jpg", frame)
            encoded = buf.tobytes()

            with self._lock:
                self._poses = new_poses
                self._miss_count = new_miss
                self._last_frame = encoded

            self._broadcast(json.dumps({
                "detected_ids": list(new_poses.keys()),
                "poses": new_poses,
            }))

            time.sleep(0.03)

    def _broadcast(self, payload: str) -> None:
        with self._ws_lock:
            dead = set()
            for ws in self._ws_clients:
                try:
                    ws.send(payload)
                except Exception:
                    dead.add(ws)
            self._ws_clients -= dead

    # ── API pública ──────────────────────────────────────────────────────────

    def status(self) -> dict:
        with self._lock:
            poses = dict(self._poses)
        return {"detected_ids": list(poses.keys()), "poses": poses}

    def latest_frame(self) -> bytes | None:
        with self._lock:
            return self._last_frame

    def add_ws_client(self, ws) -> None:
        with self._ws_lock:
            self._ws_clients.add(ws)

    def remove_ws_client(self, ws) -> None:
        with self._ws_lock:
            self._ws_clients.discard(ws)
