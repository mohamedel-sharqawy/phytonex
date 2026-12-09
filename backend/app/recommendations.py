import json
from functools import lru_cache
from pathlib import Path
from typing import Optional

from .schemas import Recommendation

DATA_PATH = Path(__file__).resolve().parent / "data" / "recommendations.json"


@lru_cache(maxsize=1)
def _load() -> dict:
    try:
        with open(DATA_PATH, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def get_recommendation(class_name: str) -> Optional[Recommendation]:
    item = _load().get(class_name)
    if not item or not item.get("reviewed", False):
        return None  # drafts are not shown until someone reviews them
    en, ar = item.get("en", {}), item.get("ar", {})
    return Recommendation(
        summary=en.get("summary", ""),
        actions=en.get("actions", []),
        summary_ar=ar.get("summary"),
        actions_ar=ar.get("actions", []),
        sources=item.get("sources", []),
    )