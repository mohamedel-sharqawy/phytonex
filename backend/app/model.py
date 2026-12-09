import os

if os.getenv("USE_MOCK_MODEL", "0") == "1":
    from .model_mock import *  # noqa: F401,F403
else:
    from .model_real import *  # noqa: F401,F403