from dataclasses import dataclass
from typing import Optional

import cv2
import numpy as np
from PIL import Image

MIN_SIDE = 224          # px, smaller than this is rejected
BLUR_REJECT = 10.0      # Laplacian variance, below this: reject (really blurry)
BLUR_WARN = 40.0        # below this: soft warning only
DARK_THRESHOLD = 40     # mean brightness (0-255)
BRIGHT_THRESHOLD = 220


@dataclass
class QualityResult:
    reject: bool
    message: Optional[str] = None   # reason for rejecting
    warning: Optional[str] = None   # soft warning, request still goes through


def check_quality(image: Image.Image) -> QualityResult:
    width, height = image.size
    if min(width, height) < MIN_SIDE:
        return QualityResult(
            reject=True,
            message=f"Image is too small. Use at least {MIN_SIDE}x{MIN_SIDE} pixels.",
        )

    gray = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2GRAY)

    # resize to a fixed size so the blur score does not depend on resolution
    scale = 512 / max(gray.shape)
    if scale < 1:
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

    blur_score = cv2.Laplacian(gray, cv2.CV_64F).var()
    if blur_score < BLUR_REJECT:
        return QualityResult(
            reject=True,
            message="Image is blurry. Hold the camera steady and retake it.",
        )

    warnings = []
    if blur_score < BLUR_WARN:
        warnings.append("Image may be slightly blurry.")

    brightness = float(gray.mean())
    if brightness < DARK_THRESHOLD:
        warnings.append("Image is too dark.")
    elif brightness > BRIGHT_THRESHOLD:
        warnings.append("Image is overexposed.")

    if warnings:
        return QualityResult(
            reject=False,
            warning=" ".join(warnings) + " Results may be less accurate.",
        )
    return QualityResult(reject=False)