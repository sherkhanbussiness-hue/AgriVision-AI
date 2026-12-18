"""Read the unmodified UCI workbook, audit it, then partition unique rows."""

from hashlib import sha256
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml.models import SEED

ROOT = Path(__file__).resolve().parents[1]
WORKBOOK = ROOT / "data" / "Dry_Bean_Dataset.xlsx"
CLASSES = ["BARBUNYA", "BOMBAY", "CALI", "DERMASON", "HOROZ", "SEKER", "SIRA"]
# Keep the original spelling and case so spreadsheet headers work in the API.
FEATURES = [
    "Area", "Perimeter", "MajorAxisLength", "MinorAxisLength", "AspectRation",
    "Eccentricity", "ConvexArea", "EquivDiameter", "Extent", "Solidity",
    "roundness", "Compactness", "ShapeFactor1", "ShapeFactor2", "ShapeFactor3",
    "ShapeFactor4",
]


def counts(frame):
    return frame["Class"].value_counts().reindex(CLASSES, fill_value=0).to_dict()


def audit(raw):
    if raw.shape != (13611, 17) or raw.columns.tolist() != FEATURES + ["Class"]:
        raise ValueError("Expected the original UCI 602 workbook with 16 features and Class.")
    if raw.isna().any().any() or set(raw["Class"]) != set(CLASSES):
        raise ValueError("Missing values or unexpected variety labels.")
    if not all(pd.api.types.is_numeric_dtype(raw[f]) for f in FEATURES):
        raise ValueError("All measurements must be numeric.")
    x = raw[FEATURES].to_numpy(dtype=float)
    if not np.isfinite(x).all() or (x <= 0).any():
        raise ValueError("Measurements must be finite and positive.")
    return {
        "rows": len(raw), "columns": raw.shape[1],
        "dtypes": raw.dtypes.astype(str).to_dict(),
        "missing": int(raw.isna().sum().sum()),
        "nonfinite": int((~np.isfinite(x)).sum()),
        "duplicates": int(raw.duplicated().sum()),
        "class_counts": counts(raw),
        "duplicates_by_class": counts(raw.loc[raw.duplicated()]),
    }


def load_data():
    raw = pd.read_excel(WORKBOOK, engine="openpyxl")
    info = audit(raw)
    print(f"Raw shape {raw.shape} | missing {info['missing']} | exact duplicates "
          f"{info['duplicates']}", flush=True)
    clean = raw.drop_duplicates(keep="first")
    if clean.duplicated(subset=FEATURES).any():
        raise ValueError("The same measurements have conflicting labels.")
    info["clean_rows"] = len(clean)
    info["clean_class_counts"] = counts(clean)
    info["sha256"] = sha256(WORKBOOK.read_bytes()).hexdigest()
    print(f"Unique rows {len(clean):,}", flush=True)
    return clean, info


def split_data(clean):
    return train_test_split(clean, stratify=clean["Class"], test_size=0.20,
                            random_state=SEED)


def arrays(frame):
    # The deployment only needs NumPy arrays. Keep Class separate throughout.
    return frame[FEATURES].to_numpy(dtype=float), frame["Class"].to_numpy(dtype=str)
