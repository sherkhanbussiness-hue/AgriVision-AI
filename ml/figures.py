"""Editable Matplotlib figures, shared by the notebook and the report."""

import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.ticker import PercentFormatter, StrMethodFormatter
import numpy as np
import seaborn as sns

from ml.data import CLASSES, FEATURES

GREEN, CLAY, INK = "#12674f", "#ad4728", "#153f34"
PAPER = "#fcfaf5"
HEAT = LinearSegmentedColormap.from_list("green", [PAPER, "#92c6ab", INK])
SIGNED = LinearSegmentedColormap.from_list("signed", [CLAY, PAPER, GREEN])


def style():
    sns.set_theme(style="whitegrid", font="DejaVu Sans", rc={
        "axes.spines.right": False, "axes.spines.top": False,
        "axes.edgecolor": "#b2c5bf", "grid.color": "#e2eae6",
        "axes.labelcolor": INK, "text.color": INK,
        "axes.titlesize": 14, "axes.titleweight": "bold", "axes.titlepad": 14,
        "xtick.labelsize": 10, "ytick.labelsize": 10,
    })


def class_balance(info):
    data = sorted(info["clean_class_counts"].items(), key=lambda pair: -pair[1])
    labels, counts = zip(*data)
    fig, ax = plt.subplots(figsize=(9, 4.3), layout="constrained")
    bars = ax.barh(labels, counts, color=GREEN, height=0.63)
    ax.bar_label(bars, labels=[f"{n:,}   ({n / sum(counts):.1%})" for n in counts],
                 padding=6, fontsize=10)
    ax.set(xlim=(0, max(counts) * 1.25), xlabel="Unique beans")
    ax.set_title(f"Variety counts after deduplication   ·   {sum(counts):,} beans", loc="left")
    ax.xaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))
    ax.yaxis.grid(False)
    ax.invert_yaxis()
    return fig


def correlations(train):
    corr = train[FEATURES].corr()
    fig, ax = plt.subplots(figsize=(10.4, 8.4), layout="constrained")
    sns.heatmap(corr, vmin=-1, vmax=1, square=True, cmap=SIGNED, linewidths=0.4,
                cbar_kws={"shrink": 0.75, "label": "Pearson correlation"}, ax=ax)
    ax.set_xticks(np.arange(len(FEATURES)) + 0.5, FEATURES, rotation=55, ha="right")
    ax.set_yticks(np.arange(len(FEATURES)) + 0.5, FEATURES, rotation=0)
    ax.set_title(f"Measurement correlations   ·   {len(train):,} training beans", loc="left")
    return fig


def distributions(train):
    fig, axes = plt.subplots(2, 2, figsize=(11, 7.3), layout="constrained")
    columns = {"Area": "Area (pixels)", "AspectRation": "Aspect ratio",
               "MinorAxisLength": "Minor axis (pixels)", "roundness": "Roundness"}
    for ax, (feature, label) in zip(axes.flat, columns.items()):
        sns.boxplot(data=train, y="Class", x=feature, order=CLASSES, color="#a5d0bb",
                    linewidth=1.1, linecolor=INK, fliersize=1.5, width=0.58, ax=ax)
        ax.set(xlabel=label, ylabel=None)
        ax.yaxis.grid(False)
        if feature == "Area":
            ax.xaxis.set_major_formatter(StrMethodFormatter("{x:,.0f}"))
            ax.locator_params(axis="x", nbins=5)
    fig.suptitle(f"Size and shape by variety   ·   {len(train):,} training beans",
                 fontsize=15, fontweight="bold")
    return fig


def comparison(metrics):
    rows = [metrics["models"][k] for k in metrics["ranking"]]
    fig, ax = plt.subplots(figsize=(9.5, 4.6), layout="constrained")
    y = np.arange(len(rows))
    ax.errorbar([r["cv_mean"] for r in rows], y - 0.12, xerr=[r["cv_std"] for r in rows],
                fmt="o", color=GREEN, capsize=4, label="Validation mean ± one fold SD")
    ax.scatter([r["macro_f1"] for r in rows], y + 0.12, marker="D", s=43,
               facecolors="white", edgecolors=CLAY, linewidths=1.8, label="Test")
    ax.set_yticks(y, [r["name"] for r in rows])
    ax.set_ylim(len(rows) - 0.5, -0.6)
    ax.xaxis.set_major_formatter(PercentFormatter(1, decimals=0))
    ax.set_xlabel("Macro F1")
    ax.set_title("Model ranking by five-fold validation score", loc="left")
    ax.legend(loc="upper left", bbox_to_anchor=(0, -0.21), ncol=2, frameon=False, fontsize=10)
    return fig


def confusion(result):
    matrix = np.array(result["confusion_matrix"])
    share = matrix / matrix.sum(axis=1, keepdims=True)
    fig, ax = plt.subplots(figsize=(9.5, 6), layout="constrained")
    sns.heatmap(share, annot=matrix, fmt="d", cmap=HEAT, vmin=0, vmax=1,
                linewidths=1, linecolor="#d9e3dd", ax=ax, annot_kws={"size": 11},
                cbar_kws={"label": "Share of true variety", "format": PercentFormatter(1)},
                xticklabels=CLASSES, yticklabels=CLASSES)
    ax.set_xticks(np.arange(len(CLASSES)) + 0.5, CLASSES, rotation=35, ha="right")
    ax.tick_params(axis="y", rotation=0)
    ax.set(xlabel="Predicted variety", ylabel="True variety")
    ax.set_title(f"{result['name']}   ·   {matrix.sum():,} test beans", loc="left")
    return fig


def importance(rows):
    fig, ax = plt.subplots(figsize=(9.5, 6.2), layout="constrained")
    ax.errorbar([r["mean_drop"] * 100 for r in rows], np.arange(len(rows)),
                xerr=[r["std_drop"] * 100 for r in rows], fmt="o", capsize=3, color=GREEN)
    ax.set_yticks(np.arange(len(rows)), [r["feature"] for r in rows])
    ax.axvline(0, color=INK, linewidth=1)
    ax.invert_yaxis()
    ax.set_xlabel("Drop in validation macro F1 (percentage points)\nMean ± one SD over five folds and three shuffles per fold")
    ax.set_title("Random Forest permutation importance", loc="left")
    return fig


def save(fig, folder, name):
    folder.mkdir(exist_ok=True, parents=True)
    fig.savefig(folder / f"{name}.png", dpi=180, bbox_inches="tight", facecolor="white")
    plt.close(fig)
