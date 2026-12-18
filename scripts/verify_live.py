"""Check a local preview or public release against the saved experiment without cookies."""

import argparse
import csv
import io
import json
from pathlib import Path
import re

import httpx

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "backend" / "models"


def saved(name):
    return json.loads((MODELS / f"{name}.json").read_text(encoding="utf-8"))


def csv_upload(features, rows):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=features)
    writer.writeheader()
    writer.writerows(rows)
    return {"file": ("examples.csv", stream.getvalue(), "text/csv")}


def verify(site, api, maintenance=False):
    # Each client starts with no session. Redirects to sign-in pages must fail.
    with httpx.Client(base_url=site, timeout=60, follow_redirects=False) as web:
        for path in ["/", "/predict", "/compare", "/dataset", "/about"]:
            page = web.get(path).raise_for_status()
            assert 'id="root"' in page.text and "AgriVision" in page.text
            print(path, page.status_code)
        script = re.search(r'src="(/assets/[^"]+\.js)"', page.text)
        assert script, "Missing Vite entry script"
        bundle = web.get(script.group(1)).raise_for_status()
        assert api in bundle.text, "Unexpected API base in the deployed JS"
        print("Bundle", script.group(1), "uses", api)

    with httpx.Client(base_url=api + "/api/", headers={"Origin": site}, timeout=70) as client:
        data = {}
        for name in ["health", "metadata", "metrics", "samples"]:
            response = client.get(name).raise_for_status()
            assert response.headers.get("access-control-allow-origin") == site
            data[name] = response.json()
            print(name, response.status_code)
        assert data["metrics"] == saved("metrics")
        assert data["samples"] == saved("samples")
        assert data["health"] == {"status": "ok", "loaded_models": 5,
                                  "winner": data["metrics"]["winner"]}
        meta = data["metadata"]
        for key, value in saved("metadata").items():
            assert meta[key] == value, key
        assert meta["winner"] == data["metrics"]["winner"] == "svm"
        assert list(meta["models"]) == data["metrics"]["ranking"]
        assert len(meta["models"]) == 5 and len(meta["features"]) == 16
        assert meta["limits"] == {"rows": 500, "bytes": 1048576}
        print("Runtime", meta["serving_versions"])
        assert set(meta["serving_versions"]) == {"python", "numpy", "scipy", "scikit-learn", "joblib"}
        for key, value in meta["serving_versions"].items():
            trained = meta["versions"][key]
            assert value == trained, f"{key} was trained with {trained} and is served by {value}"
        for origin, allowed in [(site, True), ("https://untrusted.invalid", False)]:
            preflight = client.options("predict", headers={
                "Origin": origin, "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type"})
            assert preflight.headers.get("access-control-allow-origin") == (origin if allowed else None)
            assert preflight.status_code == (200 if allowed else 400)
        print("CORS passed")

        with (ROOT / "report/results/test_predictions.csv").open(encoding="utf-8") as f:
            expected = {int(r["excel_row"]): r for r in csv.DictReader(f)}
        samples = data["samples"]
        assert len(samples) == len({s["excel_row"] for s in samples}) == 21
        one = next(s for s in samples if s["excel_row"] == 6593)
        result = client.post("predict", json={"features": one["features"]}).raise_for_status()
        assert result.json()["winner"] == meta["winner"]
        assert result.json()["predictions"] == {
            key: expected[one["excel_row"]][key] for key in meta["models"]}
        assert result.json()["prediction"] == expected[one["excel_row"]][meta["winner"]]
        print("predict", result.status_code, result.json()["predictions"])
        zero = {**one["features"], "Area": 0}
        invalid = client.post("predict", json={"features": zero})
        assert invalid.status_code == 422
        print("Invalid measurement", invalid.status_code)
        if maintenance:
            # The original release rejected zero but did not identify the reason.
            rejected = client.post("predict-batch", files=csv_upload(meta["features"], [zero]))
            assert rejected.status_code == 422 and rejected.json()["row"] == 2
            for response in (invalid, rejected):
                assert response.json()["reason"] == "nonpositive"
                assert response.json()["fields"] == ["Area"]
            print("Maintenance validation passed for JSON and CSV")

        files = csv_upload(meta["features"], [sample["features"] for sample in samples])
        batch = client.post("predict-batch", files=files).raise_for_status()
        body = batch.json()
        assert body["winner"] == meta["winner"]
        assert len(samples) == body["count"] == len(body["results"])
        for number, (sample, answer) in enumerate(zip(samples, body["results"]), start=2):
            row = expected[sample["excel_row"]]
            assert answer["row"] == number and row["true_label"] == sample["true_label"]
            assert answer["predictions"] == {key: row[key] for key in meta["models"]}
        print("predict-batch", batch.status_code, len(samples) * len(meta["models"]),
              "predictions matched Cycle 1")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site")
    parser.add_argument("api")
    parser.add_argument("--maintenance", action="store_true",
                        help="Require the updated API's field-specific JSON and CSV errors")
    args = parser.parse_args()
    verify(args.site.rstrip("/"), args.api.rstrip("/"), args.maintenance)
