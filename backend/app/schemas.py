from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Role = Literal["farmer", "engineer", "researcher"]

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
    class_name: str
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


# ---------- accounts ----------

class RegisterBody(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=128)
    roles: list[Role] = Field(min_length=1)
    region: Optional[str] = None
    title: Optional[str] = None
    specialty: Optional[str] = None


class LoginBody(BaseModel):
    email: str
    password: str


class ProfilePatch(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=80)
    region: Optional[str] = None
    title: Optional[str] = None
    specialty: Optional[str] = None


class RoleBody(BaseModel):
    role: Role


class ReminderBody(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: Literal["irrigation", "treatment", "scan"] = "irrigation"
    crop_type: Literal["corn", "wheat", "potato", "rice"] = "corn"
    due_at: str
    priority: Literal["high", "medium", "low"] = "medium"
    notes: str = ""


class ReminderPatch(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    category: Optional[Literal["irrigation", "treatment", "scan"]] = None
    crop_type: Optional[Literal["corn", "wheat", "potato", "rice"]] = None
    due_at: Optional[str] = None
    priority: Optional[Literal["high", "medium", "low"]] = None
    notes: Optional[str] = None
    completed: Optional[bool] = None
    approved: Optional[bool] = None


class ReminderProposalBody(ReminderBody):
    recipient_id: int


class MessageBody(BaseModel):
    recipient_id: int
    text: str = Field(min_length=1, max_length=2000)
    diagnosis_id: Optional[int] = None
