import hashlib
import io
import logging
import os
import re
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, Query, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from . import auth, database, model, quality, recommendations, severity
from .errors import AppError
from .plant_filter import check_is_plant
from .schemas import (
    HealthResponse,
    HistoryResponse,
    LoginBody,
    MessageBody,
    PredictResponse,
    ProfilePatch,
    RegisterBody,
    ReminderBody,
    ReminderPatch,
    ReminderProposalBody,
    RoleBody,
    Top3Item,
)

log = logging.getLogger("phytonex")

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(exist_ok=True)
AUDIO_DIR = UPLOADS_DIR / "audio"

MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB
ALLOWED_TYPES = {"image/jpeg", "image/png"}
AUDIO_EXTENSIONS = {
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
    "audio/mp4": ".m4a",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
}
MAX_AUDIO_SIZE = 8 * 1024 * 1024
CROP_TYPES = {"corn", "wheat", "potato", "rice"}

CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",")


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
    if any("file" in err.get("loc", ()) for err in exc.errors()):
        return error_json(400, "INVALID_IMAGE", "Invalid request: a 'file' field is required")
    fields = ", ".join(sorted({str(e["loc"][-1]) for e in exc.errors() if e.get("loc")}))
    return error_json(400, "INVALID_REQUEST", f"Invalid or missing fields: {fields}")


@app.exception_handler(Exception)
async def unexpected_error_handler(request: Request, exc: Exception):
    log.exception("unhandled error")
    return error_json(500, "INTERNAL_ERROR", "Something went wrong on the server")


# ---------- helpers ----------
def split_class_name(class_name: str) -> tuple[str, str]:
    """'Corn___Common_Rust' -> ('Corn', 'Common Rust'); 'Rice_BrownSpot' -> ('Rice', 'Brown Spot')"""
    sep = "___" if "___" in class_name else "_"
    crop, _, disease = class_name.partition(sep)
    disease = disease.replace("_", " ")
    disease = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", disease)  # BrownSpot -> Brown Spot
    return crop.replace("_", " "), disease


def resolve_crop_type(crop_type: Optional[str], plant_id: Optional[str]) -> str:
    selected_crop = crop_type.strip().lower() if crop_type else None
    if selected_crop is None and plant_id:
        selected_crop = next(
            (
                part.strip().lower()
                for part in plant_id.split("|")
                if part.strip().lower() in CROP_TYPES
            ),
            None,
        )
    if selected_crop is None:
        raise AppError(400, "CROP_REQUIRED", "Select a crop before prediction")
    if selected_crop not in CROP_TYPES:
        raise AppError(400, "INVALID_CROP", "Unknown crop type")
    return selected_crop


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
    crop_type: Optional[str] = Form(None),
    plant_id: Optional[str] = Form(None),
    user: dict = Depends(auth.current_user),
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
    selected_crop = resolve_crop_type(crop_type, plant_id)
    image.thumbnail((1280, 1280))  # downscale large images before saving and inference

    # save image with a random name
    filename = f"{uuid.uuid4().hex}.jpg"
    image.save(UPLOADS_DIR / filename, format="JPEG", quality=90)
    image_url = f"/uploads/{filename}"

    # Keep CPU-bound inference from blocking other ASGI requests.
    out = await run_in_threadpool(model.predict, image, selected_crop)
    crop, disease = split_class_name(out.class_name)
    sev = None if out.is_uncertain else severity.estimate_severity(image, out.class_name)
    row = database.insert_diagnosis(
        user_id=user["id"],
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
        image_url=auth.sign_path(row["image_url"]),
        heatmap_url=auth.sign_path(row["heatmap_url"]),
        recommendation=rec,
        quality_warning=row["quality_warning"],
        created_at=row["created_at"],
    )


@app.get("/history", response_model=HistoryResponse)
def history(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(auth.current_user),
):
    """Only the logged-in user's own diagnoses."""
    items = database.list_diagnoses(user["id"], limit=limit, offset=offset)
    for item in items:
        item["image_url"] = auth.sign_path(item["image_url"])
    return HistoryResponse(total=database.count_diagnoses(user["id"]), items=items)


# ---------- research dataset (anonymous contributions) ----------

def _research_record(row: dict, sign: bool = True) -> dict:
    """Public shape of a research sample. No uploader identity is ever stored."""
    return {
        "id": row["id"],
        "publisher": "مُساهم مجهول",
        "crop_type": row["crop_type"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "timestamp": row["captured_at"] or row["created_at"],
        "image_url": auth.sign_path(row["image_url"]) if sign else row["image_url"],
        "image_hash": row["image_hash"],
        "dimensions": row["dimensions"],
        "quality_verified": True,
        "consent_anonymous": True,
        "consent_no_pii": True,
        "download_url": auth.sign_path(f"/api/v1/research/{row['id']}/download"),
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
    user: dict = Depends(auth.require_role("farmer")),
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
    user: dict = Depends(auth.require_role("researcher")),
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
def research_download(
    sample_id: int, exp: Optional[int] = Query(None), sig: Optional[str] = Query(None)
):
    # authorised by the signed link that only the researcher-only dataset endpoint hands out
    if not auth.verify_signature(f"/api/v1/research/{sample_id}/download", exp, sig):
        raise AppError(403, "FORBIDDEN", "Invalid or expired link")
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


# ---------- protected image files ----------

@app.get("/uploads/{filename}")
def get_upload(filename: str, exp: Optional[int] = Query(None), sig: Optional[str] = Query(None)):
    """Images are only served with a short-lived signed link. The API creates that link
    only for users allowed to see the image (owner, chat participants, researchers for
    research samples), so a guessed filename returns 403."""
    if not re.fullmatch(r"[A-Za-z0-9_]+\.jpg", filename):
        raise AppError(404, "NOT_FOUND", "File not found")
    if not auth.verify_signature(f"/uploads/{filename}", exp, sig):
        raise AppError(403, "FORBIDDEN", "Invalid or expired link")
    path = UPLOADS_DIR / filename
    if not path.is_file():
        raise AppError(404, "NOT_FOUND", "File not found")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=300"})


# ---------- accounts, profiles and roles ----------

def _public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "roles": user["roles"],
        "active_role": user["active_role"],
        "region": user["region"],
        "title": user["title"],
        "specialty": user["specialty"],
    }


@app.post("/api/v1/auth/register", status_code=201)
def register(body: RegisterBody):
    email = body.email.strip().lower()
    if database.get_user_by_email(email):
        raise AppError(409, "EMAIL_TAKEN", "An account with this email already exists")
    roles = list(dict.fromkeys(body.roles))  # unique, keeps order; first one is active
    user = database.create_user(
        name=body.name.strip(), email=email, password_hash=auth.hash_password(body.password),
        roles=roles, region=body.region, title=body.title, specialty=body.specialty,
    )
    return {"token": auth.start_session(user["id"]), "user": _public_user(user)}


@app.post("/api/v1/auth/login")
def login(body: LoginBody):
    user = database.get_user_by_email(body.email.strip().lower())
    if user is None or not auth.check_password(body.password, user["password_hash"]):
        raise AppError(401, "INVALID_CREDENTIALS", "Wrong email or password")
    return {"token": auth.start_session(user["id"]), "user": _public_user(user)}


@app.post("/api/v1/auth/logout")
def logout(token: str = Depends(auth.current_token), user: dict = Depends(auth.current_user)):
    auth.end_session(token)
    return {"status": "ok"}


@app.get("/api/v1/me")
def me(user: dict = Depends(auth.current_user)):
    return _public_user(user)


@app.patch("/api/v1/me")
def update_me(body: ProfilePatch, user: dict = Depends(auth.current_user)):
    return _public_user(database.update_user(user["id"], **body.model_dump(exclude_none=True)))


@app.post("/api/v1/me/roles")
def add_role(body: RoleBody, user: dict = Depends(auth.current_user)):
    """Give the account an extra profile (e.g. a farmer who is also an engineer)."""
    return _public_user(database.add_user_role(user["id"], body.role))


@app.post("/api/v1/me/active-role")
def switch_role(body: RoleBody, user: dict = Depends(auth.current_user)):
    """Change which profile the account is using right now."""
    if body.role not in user["roles"]:
        raise AppError(403, "FORBIDDEN", "This account does not have that profile")
    return _public_user(database.update_user(user["id"], active_role=body.role))


# ---------- reminders (private to each user) ----------

CATEGORY_AR = {"irrigation": "جدول الري", "treatment": "تسميد ومكافحة", "scan": "فحص متابعة"}


def _reminder_out(row: dict) -> dict:
    return {
        **row,
        "completed": bool(row["completed"]),
        "approved": bool(row["approved"]),
        "category_ar": CATEGORY_AR.get(row["category"], "مهمة زراعية"),
    }


@app.get("/api/v1/reminders")
def reminders_list(user: dict = Depends(auth.current_user)):
    return [_reminder_out(r) for r in database.list_reminders(user["id"])]


@app.post("/api/v1/reminders", status_code=201)
def reminders_create(body: ReminderBody, user: dict = Depends(auth.current_user)):
    return _reminder_out(database.insert_reminder(user["id"], **body.model_dump()))


@app.post("/api/v1/reminders/proposals", status_code=201)
def reminders_propose(
    body: ReminderProposalBody,
    user: dict = Depends(auth.require_role("engineer")),
):
    farmer = database.get_user(body.recipient_id)
    if farmer is None or "farmer" not in farmer["roles"]:
        raise AppError(404, "NOT_FOUND", "Farmer not found")
    reminder = database.insert_reminder(
        body.recipient_id,
        title=body.title,
        category=body.category,
        crop_type=body.crop_type,
        due_at=body.due_at,
        priority=body.priority,
        notes=body.notes,
        approved=False,
        proposed_by=user["name"],
    )
    return _reminder_out(reminder)


@app.patch("/api/v1/reminders/{reminder_id}")
def reminders_update(reminder_id: int, body: ReminderPatch, user: dict = Depends(auth.current_user)):
    changes = body.model_dump(exclude_none=True)
    if "approved" in changes and (user["active_role"] != "farmer" or not changes["approved"]):
        raise AppError(403, "FORBIDDEN", "Only the reminder's farmer can approve it")
    row = database.update_reminder(user["id"], reminder_id, **changes)
    if row is None:
        raise AppError(404, "NOT_FOUND", "Reminder not found")
    return _reminder_out(row)


@app.delete("/api/v1/reminders/{reminder_id}")
def reminders_delete(reminder_id: int, user: dict = Depends(auth.current_user)):
    if not database.delete_reminder(user["id"], reminder_id):
        raise AppError(404, "NOT_FOUND", "Reminder not found")
    return {"deleted": True}


# ---------- contacts and messages ----------

ROLE_PRIORITY = ("engineer", "farmer", "researcher")


def _conversation_id(a: int, b: int) -> str:
    return f"conv_{min(a, b)}_{max(a, b)}"


@app.get("/api/v1/contacts")
def contacts(user: dict = Depends(auth.current_user)):
    """People the active profile may message (farmers see engineers only, etc.)."""
    allowed = auth.CAN_MESSAGE[user["active_role"]]
    people: dict[int, dict] = {}
    for r in database.list_users_with_role(allowed, user["id"]):
        entry = people.setdefault(r["id"], {**r, "roles": []})
        entry["roles"].append(r["role"])
    out = []
    for p in people.values():
        out.append({
            "id": p["id"], "name": p["name"], "title": p["title"], "region": p["region"],
            "specialty": p["specialty"], "online": auth.is_online(p["last_seen"]),
            "role": next(r for r in ROLE_PRIORITY if r in p["roles"]),
            "conversation_id": _conversation_id(user["id"], p["id"]),
        })
    return out


def _scan_view(diagnosis_id: Optional[int]) -> Optional[dict]:
    d = database.get_diagnosis(diagnosis_id) if diagnosis_id else None
    if d is None:
        return None
    lat = lng = None
    m = re.search(r"\|(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\|", d["plant_id"] or "")
    if m:
        lat, lng = float(m.group(1)), float(m.group(2))
    return {
        "diagnosis_id": d["id"], "crop": d["crop"], "class_name": d["class_name"],
        "confidence": d["confidence"], "severity": d["severity"],
        "latitude": lat, "longitude": lng, "timestamp": d["created_at"],
        "image_url": auth.sign_path(d["image_url"]),
    }


def _message_out(row: dict) -> dict:
    return {
        "id": row["id"], "sender_id": row["sender_id"], "sender_role": row["sender_role"],
        "sender_name": row["sender_name"], "text": row["text"], "timestamp": row["created_at"],
        "scan": _scan_view(row["diagnosis_id"]),
        "audio_url": auth.sign_path(
            f"/api/v1/messages/{row['id']}/audio"
        ) if row.get("audio_path") else None,
    }


def _check_participant(user: dict, conversation_id: str) -> None:
    m = re.fullmatch(r"conv_(\d+)_(\d+)", conversation_id)
    if not m or user["id"] not in (int(m.group(1)), int(m.group(2))):
        raise AppError(403, "FORBIDDEN", "You are not part of this conversation")


@app.get("/api/v1/messages/{conversation_id}")
def messages_list(conversation_id: str, user: dict = Depends(auth.current_user)):
    _check_participant(user, conversation_id)
    return [_message_out(r) for r in database.list_messages(conversation_id)]


@app.post("/api/v1/messages", status_code=201)
def messages_send(body: MessageBody, user: dict = Depends(auth.current_user)):
    other = database.get_user(body.recipient_id)
    if other is None or other["id"] == user["id"]:
        raise AppError(404, "NOT_FOUND", "Recipient not found")
    if not (set(other["roles"]) & auth.CAN_MESSAGE[user["active_role"]]):
        raise AppError(403, "FORBIDDEN", f"A {user['active_role']} cannot message this user")
    if body.diagnosis_id is not None:
        d = database.get_diagnosis(body.diagnosis_id)
        # you can attach your own scan, or forward one that was shared with you
        if d is None or not (d["user_id"] == user["id"]
                             or database.user_has_seen_diagnosis(user["id"], d["id"])):
            raise AppError(403, "FORBIDDEN", "You cannot attach this diagnosis")
    conv = _conversation_id(user["id"], other["id"])
    row = database.insert_message(
        conversation_id=conv, sender_id=user["id"], sender_role=user["active_role"],
        recipient_id=other["id"], text=body.text.strip(), diagnosis_id=body.diagnosis_id, scan=None,
    )
    row["sender_name"] = user["name"]
    return _message_out(row)


@app.post("/api/v1/messages/voice", status_code=201)
async def messages_send_voice(
    recipient_id: int = Form(...),
    audio: UploadFile = File(...),
    text: str = Form(""),
    user: dict = Depends(auth.current_user),
):
    content_type = (audio.content_type or "").split(";", 1)[0].strip().lower()
    extension = AUDIO_EXTENSIONS.get(content_type)
    if extension is None:
        raise AppError(400, "INVALID_AUDIO", "Unsupported audio format")
    if len(text) > 2000:
        raise AppError(400, "INVALID_MESSAGE", "Message text is too long")

    data = await audio.read(MAX_AUDIO_SIZE + 1)
    if not data:
        raise AppError(400, "INVALID_AUDIO", "Audio recording is empty")
    if len(data) > MAX_AUDIO_SIZE:
        raise AppError(413, "FILE_TOO_LARGE", "Audio recording is larger than 8 MB")

    other = database.get_user(recipient_id)
    if other is None or other["id"] == user["id"]:
        raise AppError(404, "NOT_FOUND", "Recipient not found")
    if not (set(other["roles"]) & auth.CAN_MESSAGE[user["active_role"]]):
        raise AppError(403, "FORBIDDEN", f"A {user['active_role']} cannot message this user")

    filename = f"{uuid.uuid4().hex}{extension}"
    audio_path = AUDIO_DIR / filename
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    try:
        audio_path.write_bytes(data)
        conv = _conversation_id(user["id"], other["id"])
        row = database.insert_message(
            conversation_id=conv,
            sender_id=user["id"],
            sender_role=user["active_role"],
            recipient_id=other["id"],
            text=text.strip(),
            diagnosis_id=None,
            scan=None,
            audio_path=filename,
        )
    except Exception:
        audio_path.unlink(missing_ok=True)
        raise

    row["sender_name"] = user["name"]
    return _message_out(row)


@app.get("/api/v1/messages/{message_id}/audio")
def message_audio(
    message_id: int,
    exp: Optional[int] = Query(None),
    sig: Optional[str] = Query(None),
):
    path = f"/api/v1/messages/{message_id}/audio"
    if not auth.verify_signature(path, exp, sig):
        raise AppError(403, "FORBIDDEN", "Invalid or expired link")

    message = database.get_message(message_id)
    if message is None or not message["audio_path"]:
        raise AppError(404, "NOT_FOUND", "Audio message not found")
    filename = message["audio_path"]
    if not re.fullmatch(r"[a-f0-9]{32}\.(webm|ogg|m4a|mp3|wav)", filename):
        raise AppError(404, "NOT_FOUND", "Audio file not found")
    audio_file = AUDIO_DIR / filename
    if not audio_file.is_file():
        raise AppError(404, "NOT_FOUND", "Audio file not found")
    media_type = next(
        content_type for content_type, suffix in AUDIO_EXTENSIONS.items()
        if suffix == audio_file.suffix
    )
    return FileResponse(
        audio_file,
        media_type=media_type,
        content_disposition_type="inline",
    )
