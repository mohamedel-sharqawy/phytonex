import hashlib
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
from fastapi.responses import FileResponse, JSONResponse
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
CROP_TYPES = {"corn", "wheat", "potato", "rice"}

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
    user_id: Optional[str] = Query(None),
):
    return HistoryResponse(
        total=database.count_diagnoses(user_id=user_id),
        items=database.list_diagnoses(limit=limit, offset=offset, user_id=user_id),
    )


# ---------- collaboration & research endpoints ----------

CONTACTS_REGISTRY = [
    {"id": "eng_1", "role": "engineer", "name": "م. سارة المنصوري", "title": "مهندسة زراعية — أخصائية أمراض الحبوب والذرة", "region": "الدقهلية — شرق الدلتا", "specialty": "الذرة والقمح", "online": True, "experienceYears": 9},
    {"id": "eng_2", "role": "engineer", "name": "م. كريم الشاذلي", "title": "مهندس استشاري — وقاية البطاطس والخضروات", "region": "البحيرة — النوبارية", "specialty": "البطاطس والآفات الفطرية", "online": True, "experienceYears": 12},
    {"id": "eng_3", "role": "engineer", "name": "م. ندى الهواري", "title": "مهندسة زراعية — خبيرة الأرز وأنظمة الري", "region": "كفر الشيخ", "specialty": "الأرز والتسميد المتوازن", "online": False, "experienceYears": 7},
    {"id": "farmer_1", "role": "farmer", "name": "الحاج محمود عبد السلام", "title": "مزارع — حقول الذرة والقمح", "region": "الدقهلية — المنصورة", "specialty": "الذرة • القمح", "online": True, "farmSize": "14 فدان"},
    {"id": "farmer_2", "role": "farmer", "name": "أحمد سليمان الفقي", "title": "مزارع — مزارع البطاطس", "region": "البحيرة — وادي النطرون", "specialty": "البطاطس", "online": True, "farmSize": "22 فدان"},
    {"id": "farmer_3", "role": "farmer", "name": "طارق المنشاوي", "title": "مزارع — حقول الأرز والقمح", "region": "كفر الشيخ — دسوق", "specialty": "الأرز • القمح", "online": False, "farmSize": "9 فدان"},
    {"id": "res_1", "role": "researcher", "name": "د. طارق زيدان", "title": "باحث رئيسي — الذكاء الاصطناعي وأمراض المحاصيل", "region": "مركز البحوث الزراعية", "specialty": "النمذجة الوبائية والرؤية الحاسوبية", "online": True},
    {"id": "res_2", "role": "researcher", "name": "د. ليلى عبد الرحمن", "title": "باحثة دكتوراه — أمراض النبات والمناعة الوراثية", "region": "معهد بحوث أمراض النبات", "specialty": "الفطريات المقاومة للمحاصيل", "online": True},
]

CROP_NAMES_AR = {"corn": "الذرة", "wheat": "القمح", "potato": "البطاطس", "rice": "الأرز"}


@app.post("/api/v1/research/contribute")
async def research_contribute(
    file: UploadFile = File(...),
    crop_type: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    timestamp: str = Form(...),
    consent_anonymous: str = Form(...),
    consent_no_pii: str = Form(...),
    quality_verified: str = Form(...),
):
    if consent_anonymous.lower() != "true" or consent_no_pii.lower() != "true" or quality_verified.lower() != "true":
        raise AppError(422, "CONSENT_REQUIRED", "All privacy and quality consent flags must be true")
    if file.content_type not in ALLOWED_TYPES:
        raise AppError(400, "INVALID_IMAGE", "Only JPG and PNG images are allowed")
    data = await file.read()
    if len(data) > MAX_FILE_SIZE:
        raise AppError(413, "FILE_TOO_LARGE", "Image is larger than 5 MB")
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError):
        raise AppError(400, "INVALID_IMAGE", "File is not a valid image")
    if min(image.size) < 224:
        raise AppError(422, "LOW_QUALITY", "Image must be at least 224x224 pixels")

    research_dir = UPLOADS_DIR / "research"
    research_dir.mkdir(exist_ok=True)
    img_hash = f"sha256_{uuid.uuid4().hex[:12]}"
    filename = f"{img_hash}.jpg"
    image.save(research_dir / filename, format="JPEG", quality=92)

    record = database.insert_research_record({
        "id": f"ds_{uuid.uuid4().hex[:10]}",
        "crop_type": crop_type,
        "crop_name_ar": CROP_NAMES_AR.get(crop_type, crop_type),
        "predicted_class_ar": "عينة حقلية قيد المراجعة البحثية",
        "image_hash": img_hash,
        "latitude": latitude,
        "longitude": longitude,
        "region_ar": f"منطقة زراعية ({latitude:.2f}°، {longitude:.2f}°)",
        "timestamp": timestamp,
        "dimensions": f"{image.size[0]} × {image.size[1]} بكسل",
        "image_url": f"/uploads/research/{filename}",
    })
    return {
        "status": "accepted",
        "message_ar": "تمت إضافة العينة بنجاح إلى قاعدة البيانات البحثية بهوية مجهولة تماماً.",
        "record": record,
    }


@app.get("/api/v1/research/dataset")
def research_dataset(
    crop_type: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
):
    return database.list_research_records(crop_type=crop_type, search=search)


@app.get("/api/v1/reminders")
def get_reminders(user_id: Optional[str] = Query(None)):
    return database.list_reminders(user_id=user_id)


@app.post("/api/v1/reminders")
async def create_reminder(request: Request):
    body = await request.json()
    cat_labels = {"irrigation": "جدول الري", "treatment": "تسميد ومكافحة", "scan": "فحص متابعة"}
    cat = body.get("category", "irrigation")
    return database.insert_reminder({
        "id": f"rem_{uuid.uuid4().hex[:10]}",
        "user_id": body.get("user_id", "farmer_1"),
        "title": body["title"],
        "category": cat,
        "category_ar": cat_labels.get(cat, "مهمة زراعية"),
        "crop_type": body.get("crop_type", "corn"),
        "due_at": body["due_at"],
        "priority": body.get("priority", "medium"),
        "completed": False,
        "notes": body.get("notes", ""),
    })


@app.patch("/api/v1/reminders/{rem_id}")
async def patch_reminder(rem_id: str, request: Request):
    body = await request.json()
    updated = database.update_reminder(rem_id, body)
    if not updated:
        raise AppError(404, "NOT_FOUND", "Reminder not found")
    return updated


@app.delete("/api/v1/reminders/{rem_id}")
def remove_reminder(rem_id: str):
    return {"deleted": database.delete_reminder(rem_id)}


@app.get("/api/v1/contacts")
def get_contacts(role: str = Query(...)):
    if role == "farmer":
        return [c for c in CONTACTS_REGISTRY if c["role"] == "engineer"]
    if role == "engineer":
        return [c for c in CONTACTS_REGISTRY if c["role"] in ("farmer", "researcher")]
    if role == "researcher":
        return [c for c in CONTACTS_REGISTRY if c["role"] in ("farmer", "engineer")]
    return []


@app.get("/api/v1/messages/{conversation_id}")
def get_messages(conversation_id: str, role: Optional[str] = Query(None)):
    if role == "farmer" and "res_" in conversation_id:
        raise AppError(403, "FORBIDDEN", "Farmers cannot access researcher conversations")
    return database.list_messages(conversation_id)


@app.post("/api/v1/messages")
async def post_message(request: Request):
    body = await request.json()
    sender_role = body.get("sender_role")
    recipient_id = str(body.get("recipient_id", ""))
    if sender_role == "farmer" and recipient_id.startswith("res_"):
        raise AppError(403, "FORBIDDEN", "Farmers cannot message researchers directly")
    sender = next((c for c in CONTACTS_REGISTRY if c["id"] == body.get("sender_id")), None)
    return database.insert_message({
        "id": f"m_{uuid.uuid4().hex[:10]}",
        "conversation_id": body["conversation_id"],
        "sender_id": body["sender_id"],
        "sender_role": sender_role,
        "sender_name": sender["name"] if sender else body.get("sender_name", ""),
        "recipient_id": recipient_id,
        "text": body["text"],
        "scan_attachment": body.get("scan_attachment"),
        "timestamp": body.get("timestamp") or "",
    })


# ---------- research dataset (anonymous contributions) ----------

def _research_record(row: dict) -> dict:
    """Public shape of a research sample. No uploader identity is ever stored."""
    return {
        "id": row["id"],
        "publisher": "مُساهم مجهول",
        "crop_type": row["crop_type"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "timestamp": row["captured_at"] or row["created_at"],
        "image_url": row["image_url"],
        "image_hash": row["image_hash"],
        "dimensions": row["dimensions"],
        "quality_verified": True,
        "consent_anonymous": True,
        "consent_no_pii": True,
        "download_url": f"/api/v1/research/{row['id']}/download",
    }


def _is_true(value: str) -> bool:
    return str(value).strip().lower() in {"true", "1", "yes", "on"}


@app.post("/api/v1/research/contribute")
async def research_contribute(
    file: UploadFile = File(...),
    crop_type: str = Form(...),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    timestamp: Optional[str] = Form(None),
    consent_anonymous: str = Form("false"),
    consent_no_pii: str = Form("false"),
    quality_verified: str = Form("false"),
):
    if not (_is_true(consent_anonymous) and _is_true(consent_no_pii)):
        raise AppError(400, "CONSENT_REQUIRED", "Both consent boxes must be accepted")
    crop_type = crop_type.strip().lower()
    if crop_type not in CROP_TYPES:
        raise AppError(400, "INVALID_CROP", "Unknown crop type")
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

    width, height = image.size
    image.thumbnail((1600, 1600))
    filename = f"research_{uuid.uuid4().hex}.jpg"
    # re-encoding from pixels drops EXIF/GPS metadata
    image.save(UPLOADS_DIR / filename, format="JPEG", quality=90)
    digest = hashlib.sha256((UPLOADS_DIR / filename).read_bytes()).hexdigest()[:10]

    row = database.insert_research_sample(
        crop_type=crop_type,
        latitude=latitude,
        longitude=longitude,
        captured_at=timestamp,
        image_url=f"/uploads/{filename}",
        image_hash=f"sha256_{digest}",
        dimensions=f"{width} × {height} بكسل",
    )
    return {
        "status": "accepted",
        "message_ar": "تمت إضافة العينة بنجاح إلى قاعدة البيانات البحثية بهوية مجهولة تماماً.",
        "record": _research_record(row),
    }


@app.get("/api/v1/research/dataset")
def research_dataset(
    crop_type: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    crop = None if crop_type in (None, "", "all") else crop_type.lower()
    return {
        "total": database.count_research_samples(crop),
        "items": [
            _research_record(r)
            for r in database.list_research_samples(crop, limit=limit, offset=offset)
        ],
    }


@app.get("/api/v1/research/{sample_id}/download")
def research_download(sample_id: int):
    row = database.get_research_sample(sample_id)
    if row is None:
        raise AppError(404, "NOT_FOUND", "Sample not found")
    path = UPLOADS_DIR / Path(row["image_url"]).name
    if not path.is_file():
        raise AppError(404, "NOT_FOUND", "Image file is missing")
    return FileResponse(
        path,
        media_type="image/jpeg",
        filename=f"phytonex_{row['crop_type']}_{row['image_hash']}.jpg",
    )
