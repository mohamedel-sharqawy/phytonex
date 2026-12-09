import keras
m = keras.models.load_model("weights/crop_disease_vgg16.keras")
v = m.get_layer("vgg16")
print([l.name for l in v.layers[:3]])
print(m.layers[-1].activation)