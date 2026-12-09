from typing import Optional

import cv2
import numpy as np
from PIL import Image

# OpenCV HSV: H in 0-179, S and V in 0-255
GREEN_H = (35, 85)
DISEASED_H = (5, 34)   # yellow / brown tones
MIN_S = 40
MIN_V = 40

LOW_MAX = 0.10         # diseased share of leaf area
MODERATE_MAX = 0.30
MIN_LEAF_SHARE = 0.05  # below this we cannot tell where the leaf is


def estimate_severity(image: Image.Image, class_name: str) -> Optional[str]:
    """Rough severity from the share of yellow/brown pixels inside the leaf."""
    if class_name.lower().endswith("healthy"):
        return None

    arr = np.array(image.convert("RGB"))
    scale = 400 / max(arr.shape[:2])
    if scale < 1:
        arr = cv2.resize(arr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(arr, cv2.COLOR_RGB2HSV)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    colored = (s >= MIN_S) & (v >= MIN_V)

    green = colored & (h >= GREEN_H[0]) & (h <= GREEN_H[1])
    diseased = colored & (h >= DISEASED_H[0]) & (h <= DISEASED_H[1])

    leaf_area = int(green.sum() + diseased.sum())
    if leaf_area < MIN_LEAF_SHARE * h.size:
        return None

    ratio = diseased.sum() / leaf_area
    if ratio < LOW_MAX:
        return "low"
    if ratio < MODERATE_MAX:
        return "moderate"
    return "high"