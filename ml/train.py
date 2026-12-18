"""Run with python ml/train.py from the project root."""

import argparse
from importlib.metadata import version
import json
from pathlib import Path
import platform
import sys

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pandas as pd

from ml import figures
from ml.data import ROOT, CLASSES, FEATURES, arrays, counts, load_data, split_data
from ml.evaluate import evaluate, tables
from ml.models import FOLDS, SEED, forest_importance, make_folds, tune


def write_json(path, data):
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def metadata(info, train, test):
    packages = ["numpy", "pandas", "scikit-learn", "scipy", "joblib", "threadpoolctl",
                "narwhals", "openpyxl", "matplotlib", "seaborn"]
    return {
        "dataset": "UCI Dry Bean", "doi": "10.24432/C50S4B", "audit": info,
        "features": FEATURES, "classes": CLASSES,
        "versions": {"python": platform.python_version(), **{p: version(p) for p in packages}},
        "train_ranges": {
            f: {"min": float(train[f].min()), "max": float(train[f].max())} for f in FEATURES
        },
        "split": {"seed": SEED, "stratified": True, "test_fraction": 0.2,
                  "train_rows": len(train), "test_rows": len(test),
                  "train_counts": counts(train), "test_counts": counts(test)},
    }


def export(output, meta, metrics, test, predictions, trials):
    """Keep the large audit files outside the future Vercel backend."""
    directory = output / "backend" / "models"
    write_json(directory / "metadata.json", meta)
    write_json(directory / "metrics.json", metrics)
    details = output / "report" / "results"
    write_json(details / "grid_search.json", trials)
    rows = pd.DataFrame({"excel_row": test.index + 2, "true_label": test["Class"], **predictions})
    rows.to_csv(details / "test_predictions.csv", index=False, lineterminator="\n")
    sample = test.groupby("Class", sort=True).sample(n=3, random_state=SEED)
    examples = [{"excel_row": int(i + 2), "true_label": row["Class"],
                 "features": {f: float(row[f]) for f in FEATURES}}
                for i, row in sample.iterrows()]
    write_json(directory / "samples.json", examples)


def run(output=ROOT, jobs=3):
    figures.style()
    folder = output / "report" / "figures"
    clean, info = load_data()
    train, test = split_data(clean)
    print(f"Training {len(train):,} | test {len(test):,}")
    figures.save(figures.class_balance(info), folder, "class_balance")
    figures.save(figures.correlations(train), folder, "correlations")
    figures.save(figures.distributions(train), folder, "feature_distributions")

    x, y = arrays(train)
    folds = make_folds(x, y)
    models, results, ranking, trials = tune(x, y, folds, jobs)
    importance = forest_importance(models["random_forest"], x, y, FEATURES, folds, jobs)
    metrics = {"selection_metric": "f1_macro", "folds": FOLDS, "seed": SEED,
               "winner": ranking[0], "ranking": ranking, "classes": CLASSES,
               "models": results, "forest_importance": importance}

    # Only now expose the holdout to the selected pipelines.
    predictions = evaluate(models, results, *arrays(test), CLASSES, output / "backend" / "models")
    export(output, metadata(info, train, test), metrics, test, predictions, trials)
    figures.save(figures.comparison(metrics), folder, "comparison")
    figures.save(figures.importance(importance), folder, "forest_importance")
    for key, result in results.items():
        figures.save(figures.confusion(result), folder, f"confusion_{key}")
    for frame in tables(metrics):
        print(frame.round(6).to_string())
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT, help="Root of generated files")
    parser.add_argument("--jobs", type=int, default=3, help="Concurrent grid evaluations")
    args = parser.parse_args()
    run(args.output, args.jobs)
