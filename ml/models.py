"""All search choices live here. This module never sees the test split."""

from time import perf_counter

import numpy as np
from joblib import parallel_config
from sklearn.base import clone
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import f1_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold
from sklearn.naive_bayes import GaussianNB
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from sklearn.tree import DecisionTreeClassifier

SEED = 42
FOLDS = 5
NAMES = {
    "knn": "KNN",
    "naive_bayes": "Gaussian Naive Bayes",
    "decision_tree": "Decision Tree",
    "random_forest": "Random Forest",
    "svm": "SVM",
}


def candidates():
    """Return a fresh pipeline and search space for each family."""
    def scaled(model):
        return Pipeline([("scale", StandardScaler()), ("model", model)])

    tree = DecisionTreeClassifier(random_state=SEED)
    forest = RandomForestClassifier(random_state=SEED, n_jobs=1)
    return {
        "knn": (scaled(KNeighborsClassifier(algorithm="kd_tree")), {
            "model__n_neighbors": [5, 11, 21],
            "model__weights": ["uniform", "distance"],
            "model__metric": ["euclidean", "manhattan"],
        }),
        "naive_bayes": (scaled(GaussianNB()), {
            "model__var_smoothing": [1e-11, 1e-9, 1e-7, 1e-5, 1e-3, 1e-2],
        }),
        "decision_tree": (Pipeline([("model", tree)]), {
            "model__max_depth": [6, 10, 14, None],
            "model__min_samples_leaf": [1, 5, 15],
            "model__criterion": ["gini", "entropy"],
        }),
        "random_forest": (Pipeline([("model", forest)]), {
            "model__n_estimators": [80, 160],
            "model__max_depth": [12, None],
            "model__min_samples_leaf": [1, 3],
        }),
        "svm": (scaled(SVC()), [
            {"model__kernel": ["rbf"], "model__C": [1, 10, 50],
             "model__gamma": ["scale", 0.01, 0.1]},
            # A linear kernel does not use gamma.
            {"model__kernel": ["linear"], "model__C": [1, 10]},
        ]),
    }


def make_folds(x, y):
    splitter = StratifiedKFold(n_splits=FOLDS, shuffle=True, random_state=SEED)
    return list(splitter.split(x, y))


def tune(x, y, folds, jobs=3):
    """Select by mean validation macro F1 and refit on the entire training set."""
    models, results, trials = {}, {}, []
    for key, (pipeline, grid) in candidates().items():
        start = perf_counter()
        search = GridSearchCV(pipeline, grid, scoring="f1_macro", cv=folds,
                              n_jobs=jobs, refit=True, error_score="raise")
        with parallel_config(backend="threading"):
            search.fit(x, y)
        elapsed = perf_counter() - start
        cv = search.cv_results_
        for i, params in enumerate(cv["params"]):
            trial = {
                "model": key,
                "params": {k.removeprefix("model__"): v for k, v in params.items()},
                "fold_scores": [float(cv[f"split{j}_test_score"][i]) for j in range(len(folds))],
                "cv_mean": float(cv["mean_test_score"][i]),
                "cv_std": float(cv["std_test_score"][i]),
            }
            trials.append(trial)
            if i == search.best_index_:
                best = trial
        models[key] = search.best_estimator_
        train_f1 = f1_score(y, models[key].predict(x), average="macro")
        results[key] = {
            "name": NAMES[key], "best_params": best["params"],
            "fold_scores": best["fold_scores"], "cv_mean": best["cv_mean"],
            "cv_std": best["cv_std"], "train_macro_f1": float(train_f1),
            "search_and_refit_seconds": elapsed, "train_seconds": search.refit_time_,
        }
        print(f"{NAMES[key]:22}  CV {best['cv_mean']:.5f}  SD {best['cv_std']:.5f}"
              f"  training {train_f1:.5f}", flush=True)
    ranking = sorted(results, key=lambda k: results[k]["cv_mean"], reverse=True)
    print("Selected before testing:", NAMES[ranking[0]], flush=True)
    return models, results, ranking, trials


def forest_importance(forest, x, y, features, folds, jobs=3):
    """Shuffle each feature on validation rows only, three times per fold."""
    drops = []
    for i, (fit, valid) in enumerate(folds):
        fitted = clone(forest).fit(x[fit], y[fit])
        with parallel_config(backend="threading"):
            shuffled = permutation_importance(
                fitted, x[valid], y[valid], scoring="f1_macro",
                n_repeats=3, random_state=SEED + i, n_jobs=jobs,
            )
        drops.append(shuffled.importances)
    values = np.concatenate(drops, axis=1)
    rows = [
        {"feature": name, "mean_drop": float(row.mean()), "std_drop": float(row.std())}
        for name, row in zip(features, values)
    ]
    return sorted(rows, key=lambda row: row["mean_drop"], reverse=True)
