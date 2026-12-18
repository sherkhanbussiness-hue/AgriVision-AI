"""Check the experiment against the source workbook and the saved predictions."""

from collections import Counter
from hashlib import sha256
from importlib.metadata import version
import json

import joblib
import numpy as np
import pandas as pd
import pytest
from sklearn.model_selection import ParameterGrid
from sklearn.preprocessing import StandardScaler

from ml.data import ROOT, CLASSES, FEATURES, WORKBOOK, arrays, audit, load_data, split_data
from ml.models import NAMES, candidates, make_folds

MODELS = ROOT / "backend/models"
DETAILS = ROOT / "report/results"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def data():
    clean, info = load_data()
    train, test = split_data(clean)
    return train, test, info


def test_source_and_split(data):
    train, test, info = data
    assert sha256(WORKBOOK.read_bytes()).hexdigest() == (
        "a9efa69741c6c5d95167c962a13da23a456f7e940402a5add12639790e01f714"
    )
    assert info["rows"] == 13611 and info["duplicates"] == 68
    assert info["duplicates_by_class"]["HOROZ"] == 68
    assert info["missing"] == info["nonfinite"] == 0
    assert (len(train), len(test)) == (10834, 2709)
    assert not train.index.intersection(test.index).size
    assert not pd.concat([train, test]).duplicated(FEATURES).any()
    assert "Class" not in FEATURES
    proportions = test.Class.value_counts() / pd.Series(info["clean_class_counts"])
    assert (proportions.sub(0.2).abs() < 0.001).all()


def test_audit_rejects_bad_measurements():
    raw = pd.read_excel(WORKBOOK)
    with pytest.raises(ValueError, match="Missing"):
        audit(raw.assign(Area=raw.Area.mask(raw.index == 0)))
    with pytest.raises(ValueError, match="positive"):
        audit(raw.assign(Area=-raw.Area))
    with pytest.raises(ValueError, match="numeric"):
        audit(raw.assign(Area=raw.Area.astype(str)))


def test_validation_uses_training_only(data):
    train, test, _ = data
    folds = make_folds(*arrays(train))
    seen = []
    assert len(folds) == 5
    for fit, val in folds:
        assert set(fit).isdisjoint(val)
        assert len(fit) + len(val) == len(train)
        assert set(train.index[val]).isdisjoint(test.index)
        assert set(train.iloc[val].Class) == set(CLASSES)
        seen.extend(val)
    assert sorted(seen) == list(range(len(train)))


def test_training_metadata(data):
    train, test, info = data
    meta = read(MODELS / "metadata.json")
    assert meta["audit"] == info and meta["features"] == FEATURES
    assert meta["classes"] == CLASSES
    for name, installed in meta["versions"].items():
        if name != "python":
            assert version(name) == installed
    for name in FEATURES:
        assert meta["train_ranges"][name] == {"min": train[name].min(), "max": train[name].max()}
    assert meta["split"]["test_counts"] == test.Class.value_counts().to_dict()


def test_grid_and_winner():
    trials = read(DETAILS / "grid_search.json")
    metrics = read(MODELS / "metrics.json")
    for key, (_, grid) in candidates().items():
        rows = [r for r in trials if r["model"] == key]
        assert len(rows) == len(ParameterGrid(grid))
        for r in rows:
            assert len(r["fold_scores"]) == 5
            assert r["cv_mean"] == pytest.approx(np.mean(r["fold_scores"]))
            assert r["cv_std"] == pytest.approx(np.std(r["fold_scores"]))
        best = max(rows, key=lambda r: r["cv_mean"])
        result = metrics["models"][key]
        assert result["best_params"] == best["params"]
        assert result["fold_scores"] == best["fold_scores"]
        assert result["cv_mean"] == best["cv_mean"] and result["cv_std"] == best["cv_std"]
    order = sorted(NAMES, key=lambda k: metrics["models"][k]["cv_mean"], reverse=True)
    assert order == metrics["ranking"] and order[0] == metrics["winner"]
    assert {r["feature"] for r in metrics["forest_importance"]} == set(FEATURES)


@pytest.mark.parametrize("key", NAMES)
def test_saved_pipeline(data, key):
    train, _, _ = data
    path = MODELS / f"{key}.joblib"
    model = joblib.load(path)
    result = read(MODELS / "metrics.json")["models"][key]
    assert path.stat().st_size == result["model_bytes"]
    assert model.n_features_in_ == 16 and list(model.classes_) == CLASSES
    assert result["train_seconds"] > 0 and result["predict_seconds"] > 0
    for name, value in result["best_params"].items():
        assert model.get_params()["model__" + name] == value
    if key in {"knn", "naive_bayes", "svm"}:
        scale = model.named_steps["scale"]
        assert isinstance(scale, StandardScaler) and scale.n_samples_seen_ == len(train)
        np.testing.assert_allclose(scale.mean_, train[FEATURES].mean().to_numpy())
    else:
        assert "scale" not in model.named_steps


@pytest.mark.parametrize("key", NAMES)
def test_recompute_metrics_from_predictions(data, key):
    """Rebuild each confusion table and scores without scikit-learn scoring."""
    _, test, _ = data
    predictions = pd.read_csv(DETAILS / "test_predictions.csv")
    np.testing.assert_array_equal(predictions.excel_row, test.index + 2)
    np.testing.assert_array_equal(predictions.true_label, test.Class)
    metrics = read(MODELS / "metrics.json")
    assert metrics["classes"] == CLASSES
    result = metrics["models"][key]
    matrix = pd.crosstab(predictions.true_label, predictions[key]).loc[CLASSES, CLASSES].to_numpy()
    np.testing.assert_array_equal(matrix, result["confusion_matrix"])
    tp = matrix.diagonal()
    support = matrix.sum(axis=1)
    precision = tp / matrix.sum(axis=0)
    recall = tp / support
    f1 = 2 * tp / (support + matrix.sum(axis=0))
    assert result["accuracy"] == pytest.approx(tp.sum() / len(test))
    assert result["macro_precision"] == pytest.approx(precision.mean())
    assert result["macro_recall"] == pytest.approx(recall.mean())
    assert result["macro_f1"] == pytest.approx(f1.mean())
    for i, label in enumerate(CLASSES):
        assert result["per_class"][label] == pytest.approx({
            "precision": precision[i], "recall": recall[i], "f1-score": f1[i],
            "support": support[i],
        })


def test_real_samples(data):
    _, test, _ = data
    samples = read(MODELS / "samples.json")
    assert Counter(r["true_label"] for r in samples) == {k: 3 for k in CLASSES}
    assert len({r["excel_row"] for r in samples}) == len(samples)
    for row in samples:
        original = test.loc[row["excel_row"] - 2]
        assert row["true_label"] == original.Class
        assert list(row["features"]) == FEATURES
        assert row["features"] == original[FEATURES].to_dict()
