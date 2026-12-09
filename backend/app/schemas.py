from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Severity = Literal["low", "moderate", "high"]


class Top3Item(BaseModel):
    class_name: str
    confidence: float = Field(ge=0, le=1)

class Recommendation(BaseModel):
    summary: str
    actions: list[str] = []
    summary_ar: Optional[str] = None
    actions_ar: list[str] = []
    sources: list[str] = []


class ModelOutput(BaseModel):
    """What model.predict() returns. Internal, not sent to the client as is."""
    class_name: str
    confidence: float = Field(ge=0, le=1)
    is_uncertain: bool
    top3: list[Top3Item]
    heatmap_path: Optional[str] = None


class PredictResponse(BaseModel):
    id: int
    crop: str
    disease: str
    class_name: str
    confidence: float = Field(ge=0, le=1)
    is_uncertain: bool
    top3: list[Top3Item]
    severity: Optional[Severity] = None
    image_url: str
    heatmap_url: Optional[str] = None
    recommendation: Optional[Recommendation] = None
    quality_warning: Optional[str] = None
    created_at: datetime


class HistoryItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    crop: str
    disease: str
    confidence: float
    is_uncertain: bool
    severity: Optional[Severity] = None
    image_url: str
    created_at: datetime


class HistoryResponse(BaseModel):
    total: int
    items: list[HistoryItem]


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_version: str


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail