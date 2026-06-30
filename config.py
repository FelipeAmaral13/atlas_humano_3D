import os
import numpy as np

CAMERA_INDEX = int(os.environ.get("CAMERA_INDEX", "1"))
MARKER_SIZE_M = float(os.environ.get("MARKER_SIZE_M", "0.08"))
DEBOUNCE_FRAMES = 3

# Estimativa inicial para webcam genérica; sobrescrita com resolução real na init da câmera
_CAM_W, _CAM_H = 640, 480
_FX = _CAM_W * 0.8

CAMERA_MATRIX = np.array([
    [_FX,   0,  _CAM_W / 2],
    [0,   _FX,  _CAM_H / 2],
    [0,     0,            1],
], dtype=np.float64)

DIST_COEFFS = np.zeros((4, 1), dtype=np.float64)

_h = MARKER_SIZE_M / 2
MARKER_OBJ_POINTS = np.array([
    [-_h,  _h, 0],
    [ _h,  _h, 0],
    [ _h, -_h, 0],
    [-_h, -_h, 0],
], dtype=np.float64)

STATIC_EXTENSIONS = {".glb", ".html", ".js", ".css", ".png", ".jpg", ".json"}
