"""One prediction per fitted pipeline on the common holdout."""

from itertools import combinations
from time import perf_counter

import joblib
import numpy as np
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix


def evaluate(models, results, x_test, y_test, classes, directory):
    """Use each single prediction vector for every score and matrix."""
    directory.mkdir(exist_ok=True, parents=True)
    predictions = {}
    for key, pipeline in models.items():
        start = perf_counter()
        predicted = pipeline.predict(x_test)
        seconds = perf_counter() - start
        predictions[key] = predicted
        report = classification_report(y_test, predicted, labels=classes,
                                       output_dict=True, zero_division=0)
        matrix = confusion_matrix(y_test, predicted, labels=classes)
        macro = report["macro avg"]
        path = directory / f"{key}.joblib"
        joblib.dump(pipeline, path, compress=3)
        results[key].update({
            "accuracy": report["accuracy"],
            "macro_precision": macro["precision"], "macro_recall": macro["recall"],
            "macro_f1": macro["f1-score"],
            "per_class": {label: report[label] for label in classes},
            "confusion_matrix": matrix.tolist(),
            "predict_seconds": seconds,
            "model_bytes": path.stat().st_size,
        })
    return predictions


def most_confused(result, labels):
    """Count both directions for each unordered pair of distinct varieties."""
    matrix = np.asarray(result["confusion_matrix"])
    pairs = combinations(range(len(labels)), 2)
    i, j = max(pairs, key=lambda pair: matrix[pair] + matrix[pair[::-1]])
    return labels[i], labels[j], int(matrix[i, j]), int(matrix[j, i])


def tables(metrics):
    """Present every table in the order fixed by validation."""
    frame = pd.DataFrame([metrics["models"][key] for key in metrics["ranking"]])
    frame = frame.set_index("name")
    cv = frame[["cv_mean", "cv_std", "train_macro_f1"]].copy()
    cv["train_minus_cv"] = cv.train_macro_f1 - cv.cv_mean
    test = frame[["accuracy", "macro_precision", "macro_recall", "macro_f1"]]
    cost = frame[["search_and_refit_seconds", "train_seconds", "predict_seconds", "model_bytes"]]
    return cv, test, cost
