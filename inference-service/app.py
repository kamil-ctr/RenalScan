"""FastAPI inference microservice for the CT kidney scan classifier.

Loads the best trained model once at startup and exposes a single
POST /predict endpoint that the Node/Express backend calls with a
multipart image upload. See README.md for why this is a separate
microservice rather than shelling out to Python per-request.
"""

import io
import json
import sys
from pathlib import Path

import torch
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from torchvision import transforms

MODEL_DIR = Path(__file__).resolve().parent.parent / "model"
SCRIPTS_DIR = MODEL_DIR / "scripts"
SAVED_MODELS_DIR = MODEL_DIR / "saved_models"
sys.path.insert(0, str(SCRIPTS_DIR))

from model_def import (  # noqa: E402
    IMAGE_SIZE,
    NORMALIZE_MEAN,
    NORMALIZE_STD,
    SimpleCNN,
    build_efficientnet,
)

app = FastAPI(title="Kidney CT Scan Inference Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

_state = {}


def get_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def load_model():
    with open(SAVED_MODELS_DIR / "label_map.json") as f:
        label_map = json.load(f)
    idx_to_class = {v: k for k, v in label_map.items()}
    num_classes = len(label_map)

    best_info_path = SAVED_MODELS_DIR / "best_model_info.json"
    if best_info_path.exists():
        with open(best_info_path) as f:
            best_kind = json.load(f)["best_model"]
    else:
        best_kind = "effnet" if (SAVED_MODELS_DIR / "effnet.pt").exists() else "cnn"

    device = get_device()
    if best_kind == "cnn":
        model = SimpleCNN(num_classes=num_classes)
    else:
        model = build_efficientnet(num_classes=num_classes, freeze_backbone=False)

    state_dict = torch.load(SAVED_MODELS_DIR / f"{best_kind}.pt", map_location=device)
    model.load_state_dict(state_dict)
    model.to(device)
    model.eval()

    transform = transforms.Compose(
        [
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(NORMALIZE_MEAN, NORMALIZE_STD),
        ]
    )

    _state["model"] = model
    _state["device"] = device
    _state["transform"] = transform
    _state["idx_to_class"] = idx_to_class
    _state["model_name"] = best_kind


@app.on_event("startup")
def startup_event():
    load_model()


@app.get("/health")
def health():
    return {"status": "ok", "model_name": _state.get("model_name")}


@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    if file.content_type not in {"image/jpeg", "image/png", "image/jpg"}:
        raise HTTPException(status_code=400, detail="Only JPEG and PNG images are supported")

    raw = await file.read()
    try:
        image = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Could not read image: {exc}") from exc

    model = _state["model"]
    device = _state["device"]
    transform = _state["transform"]
    idx_to_class = _state["idx_to_class"]

    tensor = transform(image).unsqueeze(0).to(device)
    with torch.no_grad():
        logits = model(tensor)
        probs = torch.softmax(logits, dim=1).squeeze(0).cpu().tolist()

    probabilities = {idx_to_class[i]: probs[i] for i in range(len(probs))}
    predicted_idx = max(range(len(probs)), key=lambda i: probs[i])

    return {
        "predicted_class": idx_to_class[predicted_idx],
        "confidence": probs[predicted_idx],
        "probabilities": probabilities,
        "model_name": _state["model_name"],
    }
