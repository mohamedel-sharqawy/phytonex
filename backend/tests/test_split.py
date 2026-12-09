import os
os.environ["USE_MOCK_MODEL"] = "1"

import pytest

from app.main import split_class_name


@pytest.mark.parametrize("name, expected", [
    ("Corn___Common_Rust", ("Corn", "Common Rust")),
    ("Potato___Early_Blight", ("Potato", "Early Blight")),
    ("Rice_BrownSpot", ("Rice", "Brown Spot")),
    ("Wheat_CommonRootRot", ("Wheat", "Common Root Rot")),
    ("Wheat_Healthy", ("Wheat", "Healthy")),
    ("Tomato___healthy", ("Tomato", "healthy")),
])
def test_split_class_name(name, expected):
    assert split_class_name(name) == expected