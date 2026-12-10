import json
import os
import threading
from pathlib import Path

import numpy as np
from PIL import Image

from .schemas import ModelOutput, Top3Item

MODEL_VERSION = "efficientnetb0-crop-specific-1.0"
UNCERTAIN_THRESHOLD = 0.60
IMG_SIZE = (224, 224)
CROP_TYPES = ("corn", "wheat", "potato", "rice")

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = Path(os.getenv("MODEL_DIR", BASE_DIR / "weights" / "EfficientNetB0"))
CLASSES_PATH = MODEL_DIR / "classes.json"

_models: dict[str, object] = {}
_classes: dict[str, list[str]] = {}
_load_lock = threading.Lock()
_loaded = False


def load_model() -> None:
    global _classes, _loaded
    classes = json.loads(CLASSES_PATH.read_text(encoding="utf-8"))
    if not isinstance(classes, dict):
        raise RuntimeError(f"Expected a crop-to-classes mapping in {CLASSES_PATH}")

    validated_classes: dict[str, list[str]] = {}
    for crop in CROP_TYPES:
        labels = classes.get(crop)
        classes_path = MODEL_DIR / f"EfficientNetB0_{crop}_classes.json"
        weights_path = MODEL_DIR / f"EfficientNetB0_{crop}.weights.h5"
        if not isinstance(labels, list) or not labels:
            raise RuntimeError(f"Missing class labels for {crop} in {CLASSES_PATH}")
        if len(labels) != len(set(labels)):
            raise RuntimeError(f"Duplicate class labels for {crop} in {CLASSES_PATH}")
        if not classes_path.is_file():
            raise FileNotFoundError(f"Class labels not found at {classes_path}")
        if not weights_path.is_file():
            raise FileNotFoundError(f"Model weights not found at {weights_path}")
        crop_labels = json.loads(classes_path.read_text(encoding="utf-8"))
        if crop_labels != labels:
            raise RuntimeError(
                f"Class labels in {classes_path} do not match {CLASSES_PATH}"
            )
        validated_classes[crop] = labels

    _classes = validated_classes
    _loaded = True


def is_loaded() -> bool:
    return _loaded


def _build_model(crop_type: str):
    import keras

    backbone = keras.applications.EfficientNetB0(
        include_top=False,
        weights=None,
        input_shape=(*IMG_SIZE, 3),
    )
    inputs = keras.layers.Input(shape=(*IMG_SIZE, 3))
    x = backbone(inputs, training=False)
    x = keras.layers.GlobalAveragePooling2D()(x)
    x = keras.layers.Dropout(0.3)(x)
    outputs = keras.layers.Dense(len(_classes[crop_type]), activation="softmax")(x)
    model = keras.Model(inputs, outputs)
    weights_path = MODEL_DIR / f"EfficientNetB0_{crop_type}.weights.h5"
    model.load_weights(str(weights_path))
    if model.output_shape[-1] != len(_classes[crop_type]):
        raise RuntimeError(
            f"{weights_path} outputs {model.output_shape[-1]} classes, "
            f"but {len(_classes[crop_type])} labels are configured"
        )
    return model


def _get_model(crop_type: str):
    if not _loaded:
        raise RuntimeError("Model is not loaded")
    if crop_type not in _classes:
        raise ValueError(f"Unsupported crop type: {crop_type}")

    if crop_type not in _models:
        with _load_lock:
            if crop_type not in _models:
                _models[crop_type] = _build_model(crop_type)
    return _models[crop_type]


def _preprocess(image: Image.Image) -> np.ndarray:
    img = image.convert("RGB").resize(IMG_SIZE, Image.BILINEAR)
    return np.asarray(img, dtype="float32")[None, ...]


def predict(image: Image.Image, crop_type: str) -> ModelOutput:
    model = _get_model(crop_type)
    classes = _classes[crop_type]
    probs = model.predict(_preprocess(image), verbose=0)[0]
    order = np.argsort(probs)[::-1][:3]
    top3 = [
        Top3Item(class_name=classes[i], confidence=float(probs[i]))
        for i in order
    ]
    return ModelOutput(
        class_name=top3[0].class_name,
        confidence=top3[0].confidence,
        is_uncertain=top3[0].confidence < UNCERTAIN_THRESHOLD,
        top3=top3,
        heatmap_path=None,
    )
