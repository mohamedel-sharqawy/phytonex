import sys

from PIL import Image

from app import model_real


if len(sys.argv) != 3:
    raise SystemExit("Usage: python try_model.py <image_path> <crop_type>")

image_path, crop_type = sys.argv[1:]
model_real.load_model()
result = model_real.predict(Image.open(image_path), crop_type.lower())

print("class:", result.class_name)
print("confidence:", round(result.confidence, 4))
for item in result.top3:
    print(f"{item.class_name}: {item.confidence:.4f}")
