import hashlib
import random
from typing import Optional

from PIL import Image

from .schemas import ModelOutput, Top3Item

MODEL_VERSION = "mock-0.1"
UNCERTAIN_THRESHOLD = 0.60

# Sample classes only. The real list will come from classes.json (ML side).
MOCK_CLASSES = [
    "Tomato___Early_blight",
    "Tomato___Late_blight",
    "Tomato___healthy",
    "Potato___Early_blight",
    "Potato___healthy",
    "Corn___Common_rust",
    "Corn___healthy",
    "Apple___Apple_scab",
    "Apple___healthy",
    "Grape___Black_rot",
]

_loaded = False


def load_model() -> None:
    """Called once at server startup. The real version will load weights here."""
    global _loaded
    _loaded = True


def is_loaded() -> bool:
    return _loaded


def predict(image: Image.Image) -> ModelOutput:
    """
    Takes a PIL image and returns a ModelOutput.
    The mock is deterministic: the same image always gives the same result,
    which makes testing easier.
    """
    if not _loaded:
        raise RuntimeError("Model is not loaded")

    small = image.convert("RGB").resize((32, 32))
    seed = int(hashlib.md5(small.tobytes()).hexdigest(), 16)
    rng = random.Random(seed)

    names = rng.sample(MOCK_CLASSES, 3)
    top_conf = round(rng.uniform(0.35, 0.98), 4)
    rest = 1.0 - top_conf
    second = round(rest * rng.uniform(0.5, 0.8), 4)
    third = round(rest - second, 4)

    top3 = [
        Top3Item(class_name=names[0], confidence=top_conf),
        Top3Item(class_name=names[1], confidence=second),
        Top3Item(class_name=names[2], confidence=third),
    ]

    return ModelOutput(
        class_name=names[0],
        confidence=top_conf,
        is_uncertain=top_conf < UNCERTAIN_THRESHOLD,
        top3=top3,
        heatmap_path=None,
    )