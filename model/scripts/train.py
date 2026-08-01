"""Train and evaluate a CT kidney scan classifier (Normal / Cyst / Tumor / Stone).

Usage:
    python train.py --model cnn --epochs 20
    python train.py --model effnet --epochs 15 --finetune-epochs 8
    python train.py --model both

Outputs (per model):
    model/saved_models/<model>.pt        - best checkpoint (state_dict)
    model/saved_models/label_map.json    - class name <-> index mapping (written once)
    model/reports/<model>_curves.png     - loss/accuracy training curves
    model/reports/<model>_confusion.png  - test-set confusion matrix
    model/reports/<model>_metrics.json   - full metrics report from the test set
"""

import argparse
import json
import time
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import seaborn as sns
import torch
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    roc_auc_score,
)
from torch import nn, optim
from torch.utils.data import DataLoader
from torchvision import datasets, transforms

from model_def import (
    IMAGE_SIZE,
    NORMALIZE_MEAN,
    NORMALIZE_STD,
    SimpleCNN,
    build_efficientnet,
    unfreeze_efficientnet,
)

MODEL_DIR = Path(__file__).resolve().parent.parent
SPLIT_DIR = MODEL_DIR / "data" / "split"
SAVED_MODELS_DIR = MODEL_DIR / "saved_models"
REPORTS_DIR = MODEL_DIR / "reports"
SAVED_MODELS_DIR.mkdir(exist_ok=True)
REPORTS_DIR.mkdir(exist_ok=True)


def get_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def build_dataloaders(batch_size: int):
    train_tf = transforms.Compose(
        [
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.RandomHorizontalFlip(),
            transforms.RandomRotation(15),
            transforms.ColorJitter(brightness=0.15, contrast=0.15),
            transforms.ToTensor(),
            transforms.Normalize(NORMALIZE_MEAN, NORMALIZE_STD),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize((IMAGE_SIZE, IMAGE_SIZE)),
            transforms.ToTensor(),
            transforms.Normalize(NORMALIZE_MEAN, NORMALIZE_STD),
        ]
    )

    train_ds = datasets.ImageFolder(SPLIT_DIR / "train", transform=train_tf)
    val_ds = datasets.ImageFolder(SPLIT_DIR / "val", transform=eval_tf)
    test_ds = datasets.ImageFolder(SPLIT_DIR / "test", transform=eval_tf)

    # num_workers=0 outperforms multi-worker loading here: macOS's spawn-based
    # multiprocessing start method makes worker startup overhead dominate for
    # a dataset this size.
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False, num_workers=0)
    test_loader = DataLoader(test_ds, batch_size=batch_size, shuffle=False, num_workers=0)

    return train_loader, val_loader, test_loader, train_ds


def compute_class_weights(train_ds: datasets.ImageFolder, device: torch.device) -> torch.Tensor:
    counts = np.bincount([label for _, label in train_ds.samples])
    weights = counts.sum() / (len(counts) * counts)
    return torch.tensor(weights, dtype=torch.float32, device=device)


def run_epoch(model, loader, criterion, optimizer, device, train: bool):
    model.train() if train else model.eval()
    total_loss, correct, total = 0.0, 0, 0

    with torch.set_grad_enabled(train):
        for images, labels in loader:
            images, labels = images.to(device), labels.to(device)
            if train:
                optimizer.zero_grad()

            outputs = model(images)
            loss = criterion(outputs, labels)

            if train:
                loss.backward()
                optimizer.step()

            total_loss += loss.item() * images.size(0)
            preds = outputs.argmax(dim=1)
            correct += (preds == labels).sum().item()
            total += images.size(0)

    return total_loss / total, correct / total


def train_model(
    model,
    model_name: str,
    train_loader,
    val_loader,
    device,
    class_weights,
    epochs: int,
    lr: float,
    patience: int,
):
    criterion = nn.CrossEntropyLoss(weight=class_weights)
    trainable_params = [p for p in model.parameters() if p.requires_grad]
    optimizer = optim.Adam(trainable_params, lr=lr)
    scheduler = optim.lr_scheduler.ReduceLROnPlateau(optimizer, mode="max", factor=0.5, patience=2)

    history = {"train_loss": [], "train_acc": [], "val_loss": [], "val_acc": []}
    best_val_acc = 0.0
    epochs_without_improvement = 0
    best_path = SAVED_MODELS_DIR / f"{model_name}_best.pt"

    for epoch in range(1, epochs + 1):
        t0 = time.time()
        train_loss, train_acc = run_epoch(model, train_loader, criterion, optimizer, device, train=True)
        val_loss, val_acc = run_epoch(model, val_loader, criterion, optimizer, device, train=False)
        scheduler.step(val_acc)

        history["train_loss"].append(train_loss)
        history["train_acc"].append(train_acc)
        history["val_loss"].append(val_loss)
        history["val_acc"].append(val_acc)

        elapsed = time.time() - t0
        print(
            f"[{model_name}] epoch {epoch}/{epochs} "
            f"train_loss={train_loss:.4f} train_acc={train_acc:.4f} "
            f"val_loss={val_loss:.4f} val_acc={val_acc:.4f} ({elapsed:.1f}s)",
            flush=True,
        )

        if val_acc > best_val_acc:
            best_val_acc = val_acc
            epochs_without_improvement = 0
            torch.save(model.state_dict(), best_path)
        else:
            epochs_without_improvement += 1
            if epochs_without_improvement >= patience:
                print(f"[{model_name}] early stopping at epoch {epoch}", flush=True)
                break

    model.load_state_dict(torch.load(best_path, map_location=device))
    return model, history, best_val_acc


@torch.no_grad()
def evaluate_on_test(model, test_loader, device, class_names):
    model.eval()
    all_labels, all_preds, all_probs = [], [], []

    for images, labels in test_loader:
        images = images.to(device)
        outputs = model(images)
        probs = torch.softmax(outputs, dim=1).cpu().numpy()
        preds = outputs.argmax(dim=1).cpu().numpy()

        all_labels.extend(labels.numpy().tolist())
        all_preds.extend(preds.tolist())
        all_probs.extend(probs.tolist())

    all_labels = np.array(all_labels)
    all_preds = np.array(all_preds)
    all_probs = np.array(all_probs)

    report = classification_report(
        all_labels, all_preds, target_names=class_names, output_dict=True, zero_division=0
    )
    cm = confusion_matrix(all_labels, all_preds)

    roc_auc_per_class = {}
    for idx, name in enumerate(class_names):
        binary_labels = (all_labels == idx).astype(int)
        try:
            roc_auc_per_class[name] = roc_auc_score(binary_labels, all_probs[:, idx])
        except ValueError:
            roc_auc_per_class[name] = None

    metrics = {
        "accuracy": report["accuracy"],
        "precision_macro": report["macro avg"]["precision"],
        "recall_macro": report["macro avg"]["recall"],
        "f1_macro": report["macro avg"]["f1-score"],
        "precision_weighted": report["weighted avg"]["precision"],
        "recall_weighted": report["weighted avg"]["recall"],
        "f1_weighted": report["weighted avg"]["f1-score"],
        "per_class": {
            name: {
                "precision": report[name]["precision"],
                "recall": report[name]["recall"],
                "f1": report[name]["f1-score"],
                "support": report[name]["support"],
                "roc_auc": roc_auc_per_class[name],
            }
            for name in class_names
        },
        "confusion_matrix": cm.tolist(),
        "class_names": class_names,
    }
    return metrics


def plot_curves(history: dict, model_name: str):
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.5))

    axes[0].plot(history["train_loss"], label="train")
    axes[0].plot(history["val_loss"], label="val")
    axes[0].set_title(f"{model_name} - Loss")
    axes[0].set_xlabel("epoch")
    axes[0].legend()

    axes[1].plot(history["train_acc"], label="train")
    axes[1].plot(history["val_acc"], label="val")
    axes[1].set_title(f"{model_name} - Accuracy")
    axes[1].set_xlabel("epoch")
    axes[1].legend()

    fig.tight_layout()
    fig.savefig(REPORTS_DIR / f"{model_name}_curves.png", dpi=150)
    plt.close(fig)


def plot_confusion(cm, class_names, model_name: str):
    fig, ax = plt.subplots(figsize=(5.5, 5))
    sns.heatmap(cm, annot=True, fmt="d", cmap="Blues", xticklabels=class_names, yticklabels=class_names, ax=ax)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("Actual")
    ax.set_title(f"{model_name} - Confusion Matrix (test set)")
    fig.tight_layout()
    fig.savefig(REPORTS_DIR / f"{model_name}_confusion.png", dpi=150)
    plt.close(fig)


def run_single_model(kind: str, args, device, train_loader, val_loader, test_loader, train_ds):
    class_names = train_ds.classes
    class_weights = compute_class_weights(train_ds, device)

    if kind == "cnn":
        model = SimpleCNN(num_classes=len(class_names)).to(device)
        model, history, best_val_acc = train_model(
            model, "cnn", train_loader, val_loader, device, class_weights,
            epochs=args.epochs, lr=args.lr, patience=args.patience,
        )
    else:
        model = build_efficientnet(num_classes=len(class_names), freeze_backbone=True).to(device)
        model, history, best_val_acc = train_model(
            model, "effnet", train_loader, val_loader, device, class_weights,
            epochs=args.epochs, lr=args.lr, patience=args.patience,
        )

        # Phase 2: unfreeze last blocks and fine-tune at a lower LR.
        unfreeze_efficientnet(model, num_blocks_from_end=2)
        model, ft_history, ft_best_val_acc = train_model(
            model, "effnet_finetuned", train_loader, val_loader, device, class_weights,
            epochs=args.finetune_epochs, lr=args.lr / 10, patience=args.patience,
        )
        for key in history:
            history[key].extend(ft_history[key])
        best_val_acc = max(best_val_acc, ft_best_val_acc)

    metrics = evaluate_on_test(model, test_loader, device, class_names)
    metrics["best_val_accuracy"] = best_val_acc
    metrics["model"] = kind

    torch.save(model.state_dict(), SAVED_MODELS_DIR / f"{kind}.pt")
    plot_curves(history, kind)
    plot_confusion(np.array(metrics["confusion_matrix"]), class_names, kind)

    with open(REPORTS_DIR / f"{kind}_metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)

    with open(REPORTS_DIR / f"{kind}_history.json", "w") as f:
        json.dump(history, f, indent=2)

    print(f"[{kind}] test accuracy={metrics['accuracy']:.4f} f1_macro={metrics['f1_macro']:.4f}", flush=True)
    return metrics


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", choices=["cnn", "effnet", "both"], default="both")
    parser.add_argument("--epochs", type=int, default=20)
    parser.add_argument("--finetune-epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--patience", type=int, default=5)
    args = parser.parse_args()

    device = get_device()
    print(f"Using device: {device}", flush=True)

    train_loader, val_loader, test_loader, train_ds = build_dataloaders(args.batch_size)

    label_map = {cls: idx for cls, idx in train_ds.class_to_idx.items()}
    with open(SAVED_MODELS_DIR / "label_map.json", "w") as f:
        json.dump(label_map, f, indent=2)

    results = {}
    kinds = ["cnn", "effnet"] if args.model == "both" else [args.model]
    for kind in kinds:
        results[kind] = run_single_model(kind, args, device, train_loader, val_loader, test_loader, train_ds)

    if len(results) > 1:
        best_kind = max(results, key=lambda k: results[k]["accuracy"])
        print(f"Best model: {best_kind} (test accuracy={results[best_kind]['accuracy']:.4f})", flush=True)
        with open(SAVED_MODELS_DIR / "best_model_info.json", "w") as f:
            json.dump({"best_model": best_kind, "test_accuracy": results[best_kind]["accuracy"]}, f, indent=2)


if __name__ == "__main__":
    main()
