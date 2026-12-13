# 🌱 PhytoNex – AI-Powered Plant Health Intelligence

**PhytoNex** is an AI-powered plant health monitoring platform designed to help identify plant diseases, analyze affected areas, assess disease severity, and provide intelligent recommendations to support better plant care.

By combining **Computer Vision, Deep Learning, and Data Analysis**, PhytoNex aims to transform plant health diagnosis into a smarter, faster, and more accessible process.

---

## 🎯 Project Vision

Plant diseases can significantly affect agricultural productivity and plant health. Early detection and proper diagnosis are essential to reducing damage and supporting sustainable agriculture.

PhytoNex aims to provide an intelligent solution that allows users to detect potential plant diseases through images and receive useful insights about plant health.

Our vision is to make AI-powered plant healthcare accessible to everyone, from individual plant owners to agricultural professionals.

## ✨ Key Features

### Core Features

- **Plant Disease Detection:** Identify potential plant diseases using Deep Learning and image classification.
- **Plant Identification:** Recognize plant types from uploaded images.
- **Affected Area Localization:** Highlight regions of the plant image that may be affected by disease.
- **Disease Severity Assessment:** Estimate the severity of detected symptoms.
- **AI-Based Recommendations:** Provide guidance and recommendations based on the diagnosis.
- **Confidence Assessment:** Display prediction confidence and handle uncertain or unsupported cases.

### Future Enhancements

- **Environmental Monitoring:** Analyze environmental factors that may influence plant health.
- **Plant Health History:** Track plant conditions and monitor changes over time.
- **Advanced Disease Segmentation:** Identify affected regions at pixel level.
- **Smart Alerts:** Notify users when potential plant health issues are detected.

## 🧠 AI & Machine Learning

PhytoNex is designed around multiple AI components:

| Component | Purpose |
|---|---|
| Image Classification | Identify plant diseases |
| Object Detection / Localization | Locate affected regions |
| Image Segmentation | Separate healthy and affected areas |
| Explainable AI | Visualize important image regions influencing predictions |
| Uncertainty Detection | Handle low-confidence and unknown predictions |

### Current Classification Models

- EfficientNetB0 with separate crop-specific weights for corn, wheat, potato, and rice.
- U-Net
- DeepLabV3+
- Grad-CAM

Each classifier uses its own class-label list and weights from `backend/weights/EfficientNetB0/`.
U-Net, DeepLabV3+, and Grad-CAM remain potential future components.

## 📊 Datasets

The project may use the following public datasets for model development and evaluation:

- **PlantVillage:** Plant disease classification dataset containing approximately 54,305 images across 38 classes and 14 crop types.
- **PlantDoc:** A dataset containing plant disease images captured in more realistic environmental conditions.
- **PlantSeg:** A dataset designed for plant disease segmentation, containing pixel-level annotations.

Dataset selection and preprocessing will depend on the specific AI tasks being implemented.

## 🛠️ Technology Stack

| Area | Technologies |
|---|---|
| Programming Language | Python |
| Deep Learning | TensorFlow |
| Computer Vision | OpenCV |
| Data Processing | NumPy, Pandas |
| Machine Learning | Scikit-learn |
| Explainable AI | Grad-CAM |
| Backend | FastAPI |
| Frontend | HTML, CSS, JS(React) |
| Database | PostgreSQL |
| Experiment Tracking | MLflow |
| Deployment | Docker |
| Version Control | Git & GitHub |

*These technologies represent the proposed development stack and may evolve during implementation.*

## 🏗️ System Architecture

The proposed workflow:

1. User uploads a plant image.
2. The system validates and preprocesses the image.
3. The AI model analyzes the image.
4. The system predicts the plant type and potential disease.
5. The system estimates disease severity and highlights affected regions when supported.
6. The results are presented through an interactive interface.
7. The user receives relevant plant-care recommendations.

## 📁 Project Structure

```text
phytonex/
├── README.md
├── .gitignore
│
├── backend/                  ← FastAPI (بايثون)
│   ├── app/
│   │   ├── main.py           ← الـ endpoints: /predict و/history و/health
│   │   ├── model.py          ← تحميل النموذج والتنبؤ والمعايرة و"مش متأكد"
│   │   ├── gradcam.py        ← توليد الـ heatmap
│   │   ├── quality.py        ← فحص جودة الصورة + تقدير الـ severity (OpenCV)
│   │   ├── recommendations.py← التوصيات العامة (من غير جرعات)
│   │   ├── database.py       ← SQLite وجدول التشخيصات
│   │   └── schemas.py        ← شكل الـ JSON (Pydantic)
│   ├── weights/EfficientNetB0/ ← أوزان EfficientNetB0 وقوائم التصنيفات لكل محصول
│   ├── tests/
│   │   └── test_api.py
│   ├── requirements.txt
│   └── Dockerfile
│
├── frontend/                 ← React + Vite (جافا سكريبت)
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx
│   │   ├── api.js            ← كل طلبات الـ API في مكان واحد
│   │   ├── components/
│   │   │   ├── UploadCard.jsx
│   │   │   ├── ResultCard.jsx   ← المرض والثقة والـ heatmap والـ severity
│   │   │   └── HistoryList.jsx
│   │   ├── mock/
│   │   │   └── predict.json  ← بيانات ثابتة للشغل قبل جهوزية الباك
│   │   └── styles.css
│   ├── index.html
│   ├── package.json
│   └── .env.example          ← VITE_API_URL
│
├── ml/                       ← شغل الـ AI (نوتبوكات وسكريبتات)
│   ├── notebooks/
│   │   ├── 01_data_exploration.ipynb
│   │   ├── 02_train.ipynb        ← بتشغّله على Kaggle
│   │   └── 03_evaluate_calibrate.ipynb  ← التقييم و cross-dataset والـ threshold
│   ├── train.py              ← نفس التدريب كسكريبت لو احتجتوه
│   └── reports/              ← جداول ورسومات النتايج للعرض
│
└── docs/
├── api_contract.md       ← عقد الـ API اللي اتفقتوا عليه
└── presentation/         ← السلايدات وملف الـ business canvas
```

## 🚀 Development Roadmap

- [ ] Research and dataset collection.
- [ ] Data cleaning and preprocessing.
- [ ] Exploratory Data Analysis (EDA).
- [ ] Build the initial plant disease classification model.
- [ ] Evaluate and optimize model performance.
- [ ] Implement explainability and confidence assessment.
- [ ] Develop the application interface.
- [ ] Integrate the AI model with the backend.
- [ ] Add disease severity assessment and localization.
- [ ] Test and deploy the complete system.

## 📈 Evaluation Metrics

Model performance will be evaluated using appropriate metrics, including:

- Accuracy
- Precision
- Recall
- F1-Score
- Confusion Matrix
- Intersection over Union (IoU) for segmentation tasks

## 🌍 Expected Impact

PhytoNex aims to:

- Support early detection of plant diseases.
- Reduce potential plant damage through timely diagnosis.
- Make plant health information more accessible.
- Support smarter and more sustainable plant care.
- Demonstrate the practical value of Artificial Intelligence in agriculture.

## 👥 Project Status

**Current Stage:** Planning & Development

PhytoNex is currently being developed as an AI-powered plant health intelligence platform. Features and technologies will be progressively implemented and documented as the project evolves.

---

**PhytoNex – Smarter Plant Care Through Artificial Intelligence.** 🌱

## Production Docker deployment

The production stack runs the FastAPI backend and the built React frontend in
separate containers. The backend is not published to the host; the unprivileged
Nginx frontend serves the app and proxies API requests. SQLite data and uploads
are stored in named Docker volumes.

1. Install Docker with the Compose plugin.
2. Copy `.env.example` to `.env` and set `PHYTONEX_SECRET` to a new persistent
   secret (generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`).
   Do not commit `.env`.
3. Place all four `EfficientNetB0_{corn,potato,rice,wheat}.weights.h5` model
   files in `backend/weights/EfficientNetB0/`, or set `MODEL_WEIGHTS_DIR` in
   `.env` to the directory containing those files and their class-label JSON
   files. Model weights are not stored in Git.
4. Start the stack with `docker compose up --build -d` and check it with
   `docker compose ps`.

The app is available at `http://127.0.0.1:8080` by default. For public
production access, place a TLS-terminating reverse proxy in front of this
localhost-only port. Keep the signing secret stable across restarts and
backups; rotating it invalidates existing signed media links. Back up the
`backend_data` and `uploads_data` Docker volumes. Set `CORS_ORIGINS` only when
cross-origin browser access is intentionally required.

Run `docker compose down` to stop the stack without removing persisted data.
`docker compose down -v` permanently removes the database and uploaded files.
