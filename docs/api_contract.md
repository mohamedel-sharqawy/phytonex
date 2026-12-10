# Phytonex API Contract (v1)

Base URL (local): `http://localhost:8000`

---

## 1) GET /health

Check that the server is running.

**Response 200**

```json
{ "status": "ok", "model_loaded": true, "model_version": "mock-0.1" }
```

---

## 2) POST /predict

Upload a leaf image and get a diagnosis.

**Request**: `multipart/form-data`
| field | type | required | notes |
|----------|--------|----------|------------------------------------|
| file | image | yes | jpg / jpeg / png, max 5 MB |
| plant_id | string | no | optional, to track a specific plant|

**Response 200**

```json
{
  "id": 12,
  "crop": "Tomato",
  "disease": "Early blight",
  "class_name": "Tomato___Early_blight",
  "confidence": 0.93,
  "is_uncertain": false,
  "top3": [
    { "class_name": "Tomato___Early_blight", "confidence": 0.93 },
    { "class_name": "Tomato___Late_blight", "confidence": 0.04 },
    { "class_name": "Tomato___healthy", "confidence": 0.01 }
  ],
  "severity": "moderate",
  "image_url": "/uploads/3f9a1c.jpg",
  "heatmap_url": "/uploads/3f9a1c_cam.jpg",
  "recommendation": {
    "summary": "short text",
    "actions": ["step 1", "step 2"]
  },
  "quality_warning": null,
  "created_at": "2026-12-08T10:30:00Z"
}
```

**Field notes**

- `confidence`: number from 0 to 1.
- `is_uncertain`: true when confidence is below the threshold. In that case the frontend shows "not sure" instead of a firm diagnosis.
- `severity`: one of `"low" | "moderate" | "high" | null`.
- `heatmap_url`: may be `null` until Grad-CAM is added.
- `quality_warning`: `null` or a message such as "Image is blurry, retake it".
- `recommendation`: `null` if there is nothing for this class.

---

## 3) GET /history

List previous diagnoses, newest first.

**Query params**: `limit` (default 20, max 100), `offset` (default 0)

**Response 200**

```json
{
  "total": 1,
  "items": [
    {
      "id": 12,
      "crop": "Tomato",
      "disease": "Early blight",
      "confidence": 0.93,
      "is_uncertain": false,
      "severity": "moderate",
      "image_url": "/uploads/3f9a1c.jpg",
      "created_at": "2026-12-08T10:30:00Z"
    }
  ]
}
```

---

## Errors

All errors use the same shape:

```json
{ "error": { "code": "INVALID_IMAGE", "message": "Human readable text" } }
```

| HTTP | code           | when                                |
| ---- | -------------- | ----------------------------------- |
| 400  | INVALID_IMAGE  | not an image, corrupted, wrong type |
| 413  | FILE_TOO_LARGE | larger than 5 MB                    |
| 422  | LOW_QUALITY    | image too small or too blurry       |
| 500  | INTERNAL_ERROR | anything unexpected                 |

---

## Class names

Format: `Crop___Disease` (three underscores between crop and disease).
The final list comes from `classes.json` delivered by the ML side. Until then the mock model uses a few sample classes.

---

# Accounts, roles and access control (v1.1)

All endpoints except `/health`, `/api/v1/auth/*` and signed file links need
`Authorization: Bearer <token>` (returned by register/login). Errors keep the same shape
and add `401 UNAUTHORIZED`, `401 INVALID_CREDENTIALS`, `403 FORBIDDEN`, `409 EMAIL_TAKEN`,
`400 INVALID_REQUEST`, `404 NOT_FOUND`.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/v1/auth/register` `{name,email,password(8+),roles[],region?,title?,specialty?}` | public | create account; first role in `roles` is active. Returns `{token,user}` |
| `POST /api/v1/auth/login` `{email,password}` | public | returns `{token,user}` |
| `POST /api/v1/auth/logout` | any | ends the session |
| `GET /api/v1/me`, `PATCH /api/v1/me` | any | read / edit profile (name, region, title, specialty) |
| `POST /api/v1/me/roles` `{role}` | any | add another profile (farmer / engineer / researcher) to the same account |
| `POST /api/v1/me/active-role` `{role}` | any | switch the profile in use (must be one the account has) |
| `POST /predict`, `GET /history` | any | a diagnosis belongs to the user who made it; history returns only the caller's own |
| `POST /api/v1/research/contribute` | farmer | anonymous sample (no user id is stored) |
| `GET /api/v1/research/dataset` | researcher | list anonymous samples |
| `GET/POST/PATCH/DELETE /api/v1/reminders` | any | private to each user |
| `GET /api/v1/contacts` | any | people the active profile may message: farmer→engineers, engineer→farmers+researchers, researcher→farmers+engineers |
| `GET /api/v1/messages/{conversation_id}` | participants | conversation id is `conv_<lowId>_<highId>` (given by `/contacts`) |
| `POST /api/v1/messages` `{recipient_id,text,diagnosis_id?}` | any | `diagnosis_id` may be your own scan, or one that was shared with you (so an engineer can forward a case to a researcher) |

## Images

`/uploads/<file>.jpg` is no longer public. Every `image_url`, `heatmap_url` and
`download_url` the API returns is a **signed, expiring link** (`?exp=..&sig=..`, valid
about 1 hour) that is only issued to users allowed to see that image:

- a diagnosis image → its owner, and people it was attached to in a chat
- a research sample → researchers (and the farmer who just contributed it)

A bare or tampered URL returns `403`. Set `PHYTONEX_SECRET` in production so links stay
valid across server restarts (otherwise a random key is generated at startup).

Demo accounts for local testing: `python backend/seed_demo.py` (password `demo12345`).
