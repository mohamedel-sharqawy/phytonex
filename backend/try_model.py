import sys

import keras
import numpy as np
from keras.applications.vgg16 import preprocess_input
from PIL import Image

m = keras.models.load_model("weights/crop_disease_vgg16.keras", compile=False)

img = Image.open(sys.argv[1]).convert("RGB").resize((224, 224), Image.BILINEAR)
x = preprocess_input(np.asarray(img, dtype="float32")[None, ...])

probs = m.predict(x, verbose=0)[0]
print("sum of probs:", round(float(probs.sum()), 4))
for i in np.argsort(probs)[::-1][:3]:
    print(f"index {i}: {probs[i]:.4f}")