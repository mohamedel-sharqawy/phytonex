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
