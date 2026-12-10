import hashlib
import json
import random
from pathlib import Path
from typing import Optional

from PIL import Image

from .schemas import ModelOutput, Top3Item

MODEL_VERSION = "mock-efficientnetb0-0.2"
UNCERTAIN_THRESHOLD = 0.60
CLASSES_PATH = (
    Path(__file__).resolve().parent.parent
    / "weights"
    / "EfficientNetB0"
    / "classes.json"
)
CROP_TYPES = ("corn", "wheat", "potato", "rice")

_loaded = False
_classes: dict[str, list[str]] = {}


def load_model() -> None:
    """Load the same class labels and ordering used by the real model."""
    global _loaded, _classes
    classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
    if not isinstance(classes, dict):
        raise RuntimeError(f"Expected a crop-to-classes mapping in {CLASSES_PATH}")
    for crop in CROP_TYPES:
        labels = classes.get(crop)
        if not isinstance(labels, list) or len(labels) < 3:
            raise RuntimeError(f"Invalid class labels for {crop} in {CLASSES_PATH}")
        if len(labels) != len(set(labels)):
            raise RuntimeError(f"Duplicate class labels for {crop} in {CLASSES_PATH}")
    _classes = {crop: classes[crop] for crop in CROP_TYPES}
    _loaded = True


def is_loaded() -> bool:
    return _loaded


def predict(image: Image.Image, crop_type: str) -> ModelOutput:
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

    if crop_type not in _classes:
        raise ValueError(f"Unsupported crop type: {crop_type}")
    classes = _classes[crop_type]
    names = rng.sample(classes, min(3, len(classes)))
    top_conf = round(rng.uniform(0.35, 0.98), 4)
    rest = 1.0 - top_conf
    other_conf = rest / (len(classes) - 1)
    top3 = [Top3Item(class_name=names[0], confidence=top_conf)]
    top3.extend(
        Top3Item(class_name=name, confidence=other_conf)
        for name in names[1:]
    )

    return ModelOutput(
        class_name=names[0],
        confidence=top_conf,
        is_uncertain=top_conf < UNCERTAIN_THRESHOLD,
        top3=top3,
        heatmap_path=None,
    )