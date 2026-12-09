import numpy as np
from PIL import Image

from app.severity import estimate_severity

GREEN = (0, 160, 0)
BROWN = (150, 90, 30)


def leaf(brown_rows: int) -> Image.Image:
    arr = np.zeros((400, 400, 3), dtype=np.uint8)
    arr[:] = GREEN
    arr[:brown_rows] = BROWN
    return Image.fromarray(arr)


def test_healthy_class_has_no_severity():
    assert estimate_severity(leaf(80), "Tomato___healthy") is None


def test_low():
    assert estimate_severity(leaf(12), "Tomato___Early_blight") == "low"


def test_moderate():
    assert estimate_severity(leaf(80), "Tomato___Early_blight") == "moderate"


def test_high():
    assert estimate_severity(leaf(200), "Tomato___Early_blight") == "high"


def test_no_leaf_returns_none():
    white = Image.new("RGB", (400, 400), (255, 255, 255))
    assert estimate_severity(white, "Tomato___Early_blight") is None

def test_capital_healthy_has_no_severity():
    assert estimate_severity(leaf(80), "Corn___Healthy") is None
    assert estimate_severity(leaf(80), "Rice_Healthy") is None