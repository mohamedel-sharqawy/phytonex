"""Cheap colour-based check: does the image look like it contains plant material?

This is a heuristic, NOT a classifier. It catches obvious non-plant photos
(people, rooms, sky, documents). It can still accept green/brown objects that
are not plants, and it may reject a leaf that is almost entirely diseased/dry.
"""
from dataclasses import dataclass
from typing import Union

import cv2
import numpy as np

# OpenCV HSV ranges: H 0-179, S 0-255, V 0-255
MIN_SAT = 40          # ignore grey/white/washed-out pixels
MIN_VAL = 35          # ignore near-black pixels
GREEN_H = (30, 90)    # yellow-green .. green .. blue-green
YELLOW_H = (18, 30)   # yellow / yellow-brown (dry or diseased tissue)

MIN_GREEN_RATIO = 0.12   # enough clearly-green pixels -> accept
MIN_PLANT_RATIO = 0.30   # or enough green+yellow pixels -> accept


@dataclass
class PlantCheck:
    ok: bool
    green_ratio: float
    plant_ratio: float


def check_is_plant(
    image: Union[bytes, np.ndarray],
    min_green: float = MIN_GREEN_RATIO,
    min_plant: float = MIN_PLANT_RATIO,
) -> PlantCheck:
    """`image` is the raw uploaded bytes or a BGR numpy array."""
    if isinstance(image, (bytes, bytearray)):
        arr = np.frombuffer(image, dtype=np.uint8)
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    else:
        bgr = image
    if bgr is None or bgr.size == 0:
        return PlantCheck(False, 0.0, 0.0)

    h, w = bgr.shape[:2]
    scale = 160 / max(h, w)
    if scale < 1:
        bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    hue, sat, val = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    valid = (sat >= MIN_SAT) & (val >= MIN_VAL)

    green = valid & (hue >= GREEN_H[0]) & (hue <= GREEN_H[1])
    yellow = valid & (hue >= YELLOW_H[0]) & (hue < YELLOW_H[1] + 1) & ~green

    total = hue.size
    green_ratio = float(green.sum()) / total
    plant_ratio = float(green.sum() + yellow.sum()) / total
    ok = green_ratio >= min_green or plant_ratio >= min_plant
    return PlantCheck(ok, round(green_ratio, 3), round(plant_ratio, 3))