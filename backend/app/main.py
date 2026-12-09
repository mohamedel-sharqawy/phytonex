import io
import os
import re
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, Form, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError

from . import database, model, quality, recommendations, severity
from .plant_filter import check_is_plant
from .schemas import (
    HealthResponse,
    HistoryResponse,
    PredictResponse,
    Top3Item,
)

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)

MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
ALLOWED_TYPES = {"image/jpeg", "image/png"}

CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status = status
        self.code = code
        self.message = message


@asynccontextmanager
async def lifespan(app: FastAPI):
    database.init_db()
    model.load_model()  # once at startup
    yield


app = FastAPI(title="Phytonex API", version="1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")


# ---------- unified error format ----------

def error_json(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError):
    return error_json(exc.status, exc.code, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    return error_json(400, "INVALID_IMAGE", "Invalid request: a 'file' field is required")


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception):
    return error_json(500, "INTERNAL_ERROR", "Something went wrong on the server")


# ---------- helpers ----------
def split_class_name(class_name: str) -> tuple[str, str]:
    """'Corn___Common_Rust' -> ('Corn', 'Common Rust'); 'Rice_BrownSpot' -> ('Rice', 'Brown Spot')"""
    sep = "___" if "___" in class_name else "_"
    crop, _, disease = class_name.partition(sep)
    disease = disease.replace("_", " ")
    disease = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", disease)  # BrownSpot -> Brown Spot
    return crop.replace("_", " "), disease

# ---------- endpoints ----------

@app.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(
        status="ok",
        model_loaded=model.is_loaded(),
        model_version=model.MODEL_VERSION,
    )


@app.post("/predict", response_model=PredictResponse)
async def predict(
    file: UploadFile = File(...),
    plant_id: Optional[str] = Form(None),
):
    if file.content_type not in ALLOWED_TYPES:
        raise AppError(400, "INVALID_IMAGE", "Only JPG and PNG images are allowed")

    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise AppError(413, "FILE_TOO_LARGE", "Image is larger than 5 MB")

    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        image = ImageOps.exif_transpose(image).convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise AppError(400, "INVALID_IMAGE", "File is not a valid image")

    q = quality.check_quality(image)
    if q.reject:
        raise AppError(422, "LOW_QUALITY", q.message)

    plant = check_is_plant(data)
    if not plant.ok:
        raise AppError(
            422,
            "NOT_A_PLANT",
            "We couldn't find a plant leaf in this image. Take a close, clear photo of a single leaf.",
        )
    image.thumbnail((1280, 1280))  # downscale large images before saving and inference

    # save image with a random name
    filename = f"{uuid.uuid4().hex}.jpg"
    image.save(UPLOADS_DIR / filename, format="JPEG", quality=90)
    image_url = f"/uploads/{filename}"

    # run the model (mock for now)
    out = model.predict(image)
    crop, disease = split_class_name(out.class_name)
    sev = None if out.is_uncertain else severity.estimate_severity(image, out.class_name)
    row = database.insert_diagnosis(
        class_name=out.class_name,
        crop=crop,
        disease=disease,
        confidence=out.confidence,
        is_uncertain=out.is_uncertain,
        image_url=image_url,
        heatmap_url=None,      # Grad-CAM comes later
        severity=sev,        # comes later
        quality_warning=q.warning,  # comes later
        plant_id=plant_id,
    )
    rec = None if out.is_uncertain else recommendations.get_recommendation(out.class_name)

    return PredictResponse(
        id=row["id"],
        crop=crop,
        disease=disease,
        class_name=out.class_name,
        confidence=out.confidence,
        is_uncertain=out.is_uncertain,
        top3=[Top3Item(**t.model_dump()) for t in out.top3],
        severity=row["severity"],
        image_url=row["image_url"],
        heatmap_url=row["heatmap_url"],
        recommendation=rec,
        quality_warning=row["quality_warning"],
        created_at=row["created_at"],
    )


@app.get("/history", response_model=HistoryResponse)
def history(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    return HistoryResponse(
        total=database.count_diagnoses(),
        items=database.list_diagnoses(limit=limit, offset=offset),
    )