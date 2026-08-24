# RenalScan AI — Kidney Disease CT Scan Prediction System

A full-stack application that classifies axial kidney CT scans into four categories
— **Normal**, **Cyst**, **Tumor**, **Stone** — using a PyTorch image classifier, a
Node.js/Express REST API, MongoDB for storage, and a React frontend.

> This is a research/educational prototype. It is **not** a certified medical device
> and must not be used for real clinical diagnosis.

## Architecture

```mermaid
flowchart LR
    subgraph Client
        FE["React (Vite) frontend<br/>auth, upload, results, history"]
    end

    subgraph API["Node.js / Express backend"]
        Auth["Auth (JWT)"]
        Patients["Patient profiles"]
        Scans["Scan upload (multer)"]
        Predictions["Predictions + history"]
        Mongo[(MongoDB via Mongoose)]
    end

    subgraph ML["Python inference microservice (FastAPI)"]
        Model["Trained PyTorch model<br/>(custom CNN or fine-tuned EfficientNetB0)"]
    end

    FE -- "REST (JWT)" --> API
    Scans --> Mongo
    Patients --> Mongo
    Predictions --> Mongo
    Predictions -- "multipart image, HTTP" --> ML
    ML -- "class + confidence" --> Predictions
```

**Why a separate FastAPI microservice instead of `python-shell`:** the model only
needs to be loaded into memory once at process startup, not once per prediction
request. A `python-shell`-based approach re-spawns (or at least re-initializes) a
Python process per call, which is slow and wasteful for a several-hundred-megabyte
PyTorch model. A small FastAPI service keeps the model resident in memory, gives a
clean process boundary between the Node and Python runtimes, and can be scaled or
deployed independently of the Node API.

## Project structure

```
kidney-disease-prediction-system/
├── model/                  # Training pipeline, dataset, saved weights, reports
│   ├── scripts/             # prepare_data.py, model_def.py, train.py
│   ├── saved_models/        # best_model_info.json, label_map.json, cnn.pt, effnet.pt
│   ├── reports/              # metrics JSON, confusion matrices, training curves
│   └── data/                 # Kaggle dataset (gitignored — download instructions below)
├── inference-service/       # FastAPI microservice serving the trained model
├── backend/                 # Express REST API + MongoDB/Mongoose
└── frontend/                # React (Vite) SPA
```

## Dataset

[CT KIDNEY DATASET: Normal-Cyst-Tumor and Stone](https://www.kaggle.com/datasets/nazmul0087/ct-kidney-dataset-normal-cyst-tumor-and-stone)
— 12,446 axial CT images across 4 classes (Normal: 5,077, Cyst: 3,709, Tumor: 2,283,
Stone: 1,377). Split 70/15/15 into train/val/test, stratified per class.

To download it yourself:

```bash
pip install kaggle
mkdir -p ~/.kaggle
# Place your Kaggle API token at ~/.kaggle/kaggle.json or ~/.kaggle/access_token
cd model/data
kaggle datasets download -d nazmul0087/ct-kidney-dataset-normal-cyst-tumor-and-stone -p .
unzip ct-kidney-dataset-normal-cyst-tumor-and-stone.zip
```

## Setup

### 1. Model / inference service

```bash
cd model
python3 -m venv venv
source venv/bin/activate
pip install torch torchvision scikit-learn matplotlib seaborn pillow

python scripts/prepare_data.py          # builds model/data/split/{train,val,test}
python scripts/train.py --model both    # trains CNN + EfficientNetB0, ~2-3 hours on Apple Silicon

cd ../inference-service
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8001
```

The service exposes `GET /health` and `POST /predict` (multipart `file` field).

### 2. Backend

```bash
cd backend
cp .env.example .env   # edit JWT_SECRET, MONGO_URI, ports as needed
npm install
npm run dev             # http://localhost:5050
npm test                # Jest + Supertest, uses an in-memory MongoDB
```

Requires a running MongoDB instance (`brew install mongodb-community@7.0 && brew services start mongodb-community@7.0` on macOS).

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev              # http://localhost:5183
```

### Ports used in this setup

| Service              | Port | Note                                          |
|----------------------|------|------------------------------------------------|
| MongoDB              | 27017 | default                                        |
| Inference (FastAPI)  | 8001  | 8000 is often taken by other local services   |
| Backend (Express)    | 5050  | 5000 collides with macOS AirPlay Receiver     |
| Frontend (Vite)      | 5183  | pinned in `vite.config.js` to avoid conflicts |

## API overview

| Method | Route                          | Description                          |
|--------|---------------------------------|---------------------------------------|
| POST   | `/api/auth/register`           | Create account + patient profile      |
| POST   | `/api/auth/login`              | Log in, returns JWT                   |
| GET    | `/api/auth/me`                 | Current user                          |
| GET    | `/api/patients/me`             | Own patient profile                   |
| PUT    | `/api/patients/me`              | Update own patient profile            |
| POST   | `/api/scans/upload`            | Upload a CT scan image (multipart)    |
| POST   | `/api/predictions/scan/:scanId` | Run prediction on an uploaded scan    |
| GET    | `/api/predictions/history`     | List own prediction history           |
| GET    | `/api/predictions/:id`         | Get one prediction                    |

## Model results

Real results from an actual training run on an Apple M1 (MPS), evaluated on the
held-out test split (1,874 images):

| Model | Test Accuracy | F1 (macro) |
|---|---|---|
| Custom CNN (from scratch) | 81.45% | 0.777 |
| **EfficientNetB0 (fine-tuned)** — selected | **91.66%** | **0.982** |

EfficientNetB0 (ImageNet-pretrained, fine-tuned) is the model actually served by
the inference microservice. See [RESULTS.md](./RESULTS.md) for full per-class
precision/recall/F1/ROC-AUC, confusion matrices, and training curves.

## Security & production notes

- Passwords hashed with bcrypt (12 rounds); JWTs signed with a server-side secret.
- `helmet`, per-route `express-rate-limit`, and `express-mongo-sanitize` on the API.
- Multer restricts uploads to JPEG/PNG and a configurable max size.
- Input validation via `express-validator` on all mutating routes.
- Real secrets are never committed — see `.env.example` files.

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/00-login.jpg) Login | ![Register](docs/screenshots/01-register.jpg) Register |
| ![Upload with a real CT scan preview](docs/screenshots/02-upload.jpg) Upload (real CT scan preview) | ![Prediction result](docs/screenshots/04-results.jpg) Prediction result (real inference: Tumor, 100% confidence) |
| ![Empty history state](docs/screenshots/03-history-empty.jpg) History (empty state) | ![Populated history](docs/screenshots/05-history.jpg) History (with real predictions) |
