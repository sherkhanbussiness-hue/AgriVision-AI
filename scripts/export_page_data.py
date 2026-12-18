"""Refresh the public, read-only page data with python -m scripts.export_page_data."""

import asyncio
import json
from pathlib import Path

import httpx

from backend.main import app

OUTPUT = Path(__file__).resolve().parents[1] / "frontend/src/project.json"


def select(record, *keys):
    return {key: record[key] for key in keys}


async def page_data():
    """Read the same FastAPI endpoints locally, without starting a server."""
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                 base_url="http://test/api/") as client:
        meta = (await client.get("metadata")).raise_for_status().json()
        metrics = (await client.get("metrics")).raise_for_status().json()
        samples = (await client.get("samples")).raise_for_status().json()

    # Only package the fields the pages display. Never include submitted measurements.
    metadata = select(meta, "features", "classes", "models", "limits", "train_ranges")
    metadata["audit"] = select(meta["audit"], "rows", "clean_rows", "duplicates",
                               "class_counts", "clean_class_counts")
    metadata["split"] = select(meta["split"], "test_rows")
    scores = select(metrics, "winner", "ranking", "classes")
    scores["models"] = {
        key: select(metrics["models"][key], "name", "cv_mean", "cv_std", "accuracy",
                    "macro_precision", "macro_recall", "macro_f1", "confusion_matrix")
        for key in metrics["ranking"]
    }
    return {"metadata": metadata, "metrics": scores, "samples": [
        select(sample, "excel_row", "true_label", "features") for sample in samples
    ]}


def render():
    return json.dumps(asyncio.run(page_data()), ensure_ascii=False, indent=2) + "\n"


if __name__ == "__main__":
    OUTPUT.write_text(render(), encoding="utf-8", newline="\n")
    print("Updated frontend/src/project.json from the local API.")
