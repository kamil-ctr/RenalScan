"""Build a stratified train/val/test split from the raw Kaggle CT-KIDNEY dataset.

Source layout (after unzip):
  model/data/CT-KIDNEY-DATASET-Normal-Cyst-Tumor-Stone/CT-KIDNEY-DATASET-Normal-Cyst-Tumor-Stone/<class>/*.jpg

Output layout:
  model/data/split/{train,val,test}/<class>/*.jpg
"""

import random
import shutil
from pathlib import Path

RANDOM_SEED = 42
TRAIN_RATIO = 0.70
VAL_RATIO = 0.15
TEST_RATIO = 0.15

MODEL_DIR = Path(__file__).resolve().parent.parent
RAW_DIR = (
    MODEL_DIR
    / "data"
    / "CT-KIDNEY-DATASET-Normal-Cyst-Tumor-Stone"
    / "CT-KIDNEY-DATASET-Normal-Cyst-Tumor-Stone"
)
SPLIT_DIR = MODEL_DIR / "data" / "split"

CLASSES = ["Normal", "Cyst", "Tumor", "Stone"]


def main() -> None:
    random.seed(RANDOM_SEED)

    if SPLIT_DIR.exists():
        shutil.rmtree(SPLIT_DIR)

    summary = {}
    for cls in CLASSES:
        src_dir = RAW_DIR / cls
        images = sorted(p for p in src_dir.iterdir() if p.is_file())
        random.shuffle(images)

        n = len(images)
        n_train = int(n * TRAIN_RATIO)
        n_val = int(n * VAL_RATIO)

        splits = {
            "train": images[:n_train],
            "val": images[n_train : n_train + n_val],
            "test": images[n_train + n_val :],
        }

        for split_name, files in splits.items():
            out_dir = SPLIT_DIR / split_name / cls
            out_dir.mkdir(parents=True, exist_ok=True)
            for f in files:
                shutil.copy2(f, out_dir / f.name)

        summary[cls] = {k: len(v) for k, v in splits.items()}

    print(f"{'Class':<10} {'Train':>8} {'Val':>8} {'Test':>8} {'Total':>8}")
    for cls, counts in summary.items():
        total = sum(counts.values())
        print(f"{cls:<10} {counts['train']:>8} {counts['val']:>8} {counts['test']:>8} {total:>8}")


if __name__ == "__main__":
    main()
