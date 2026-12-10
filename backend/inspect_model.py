import sys

from app import model_real


if len(sys.argv) != 2:
    raise SystemExit("Usage: python inspect_model.py <crop_type>")

crop_type = sys.argv[1].lower()
model_real.load_model()
loaded_model = model_real._get_model(crop_type)

print("model:", crop_type)
print("input:", loaded_model.input_shape)
print("output:", loaded_model.output_shape)
print("classes:", model_real._classes[crop_type])
