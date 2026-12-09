import json
import os
from pathlib import Path

import numpy as np
from PIL import Image

from .schemas import ModelOutput, Top3Item

MODEL_VERSION = "vgg16-1.0"
UNCERTAIN_THRESHOLD = 0.60
IMG_SIZE = (224, 224)

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = Path(os.getenv("MODEL_PATH", BASE_DIR / "weights" / "crop_disease_vgg16.keras"))
CLASSES_PATH = BASE_DIR / "weights" / "classes.json"

_model = None
_classes: list[str] = []


def load_model() -> None:
    global _model, _classes
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"Model weights not found at {MODEL_PATH}. Put the trained .keras file there "
            "(or set MODEL_PATH), or run with USE_MOCK_MODEL=1 to use the mock model."
        )
    import keras
    _model = keras.models.load_model(str(MODEL_PATH), compile=False)
    _classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
    if len(_classes) != _model.output_shape[-1]:
        raise RuntimeError(
            f"classes.json has {len(_classes)} classes, "
            f"model outputs {_model.output_shape[-1]}"
        )


def is_loaded() -> bool:
    return _model is not None


def _preprocess(image: Image.Image) -> np.ndarray:
    from keras.applications.vgg16 import preprocess_input
    img = image.convert("RGB").resize(IMG_SIZE, Image.BILINEAR)
    x = np.asarray(img, dtype="float32")[None, ...]
    return preprocess_input(x)


def predict(image: Image.Image) -> ModelOutput:
    if _model is None:
        raise RuntimeError("Model is not loaded")
    probs = _model.predict(_preprocess(image), verbose=0)[0]
    order = np.argsort(probs)[::-1][:3]
    top3 = [
        Top3Item(class_name=_classes[i], confidence=float(probs[i]))
        for i in order
    ]
    return ModelOutput(
        class_name=top3[0].class_name,
        confidence=top3[0].confidence,
        is_uncertain=top3[0].confidence < UNCERTAIN_THRESHOLD,
        top3=top3,
        heatmap_path=None,
    )