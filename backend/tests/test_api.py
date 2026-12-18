"""Run from the repository root with python -m pytest -q backend/tests."""

import csv
from pathlib import Path

import httpx
import pytest

from backend import main

pytestmark = pytest.mark.anyio
ROOT = Path(__file__).resolve().parents[2]
EXAMPLE = main.samples[0]["features"]
HEADER = ",".join(main.features)
ROW = ",".join(str(EXAMPLE[f]) for f in main.features)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as api:
        yield api


def reference():
    # Cycle 1 checked these independent notebook and CLI predictions for equality.
    with (ROOT / "report/results/test_predictions.csv").open(encoding="utf-8") as f:
        return {int(row["excel_row"]): row for row in csv.DictReader(f)}


async def upload(client, text, name="samples.csv"):
    return await client.post("/api/predict-batch", files={"file": (name, text, "text/csv")})


async def test_endpoints(client):
    assert (await client.get("/api/health")).json() == {
        "status": "ok", "loaded_models": 5, "winner": main.metrics["winner"]}
    meta = (await client.get("/api/metadata")).json()
    for name, installed in meta["serving_versions"].items():
        trained = meta["versions"][name]
        if name == "python":
            assert installed.split(".")[:2] == trained.split(".")[:2]
        else:
            assert installed == trained
    assert len(meta["features"]) == 16 and len(meta["classes"]) == 7
    assert meta["train_ranges"] == main.metadata["train_ranges"]
    assert (await client.get("/api/metrics")).json() == main.metrics
    assert (await client.get("/api/samples")).json() == main.samples
    assert (await client.get("/openapi.json")).status_code == 200


async def test_notebook_parity_and_no_reloading(client, monkeypatch):
    def fail(*args, **kwargs):
        pytest.fail("A request attempted to load or train a model")

    monkeypatch.setattr(main.joblib, "load", fail)
    for pipeline in main.models.values():
        monkeypatch.setattr(pipeline, "fit", fail)
    expected = reference()
    for sample in main.samples:
        response = await client.post("/api/predict", json={"features": sample["features"]})
        assert response.status_code == 200
        result = response.json()
        row = expected[sample["excel_row"]]
        assert row["true_label"] == sample["true_label"]
        assert result["predictions"] == {k: row[k] for k in main.models}
        assert result["prediction"] == row[main.winner]
        assert result["winner"] == result["selected_model"] == main.winner


async def test_model_override(client):
    data = {"features": EXAMPLE, "model": "knn"}
    result = (await client.post("/api/predict", json=data)).json()
    assert result["selected_model"] == "knn" and result["winner"] == main.winner
    assert result["prediction"] == result["predictions"]["knn"]
    assert len(result["predictions"]) == 5
    data["model"] = "unavailable"
    assert (await client.post("/api/predict", json=data)).status_code == 422


@pytest.mark.parametrize("value", [0, -1, True, None, "50000", "NaN", [], 1e90])
async def test_input_validation(client, value):
    data = {"features": {**EXAMPLE, "Area": value}}
    response = await client.post("/api/predict", json=data)
    assert response.status_code == 422 and "Area" in response.json()["fields"]


async def test_missing_extra_and_nonfinite(client):
    missing = EXAMPLE.copy()
    missing.pop("Area")
    for bean in (missing, {**EXAMPLE, "Class": "SIRA"}):
        response = await client.post("/api/predict", json={"features": bean})
        assert response.status_code == 422
        if "Area" not in bean:
            assert response.json()["reason"] == "missing"
    for body in ('{"features":{"Area":NaN}}', '{"features":{"Area":1e400}}', '{invalid'):
        response = await client.post("/api/predict", content=body,
                                     headers={"content-type": "application/json"})
        assert response.status_code == 422 and response.json()["detail"]
        if "Area" in body:
            assert response.json()["reason"] == "nonfinite"


async def test_range_warning_is_nonblocking(client):
    for value in (1, 300000):
        response = await client.post("/api/predict", json={"features": {**EXAMPLE, "Area": value}})
        assert response.status_code == 200
        result = response.json()
        assert len(result["predictions"]) == 5
        assert result["warnings"] == [{"feature": "Area", "value": value,
                                       **main.metadata["train_ranges"]["Area"]}]


async def test_exact_bounds_and_real_warnings_in_both_formats(client):
    # Change just one measurement of the real BARBUNYA example per request.
    assert main.samples[0]["excel_row"] == 3317
    cases = [(name, limit, []) for name, bounds in main.metadata["train_ranges"].items()
             for limit in (bounds["min"], bounds["max"])]
    assert len(cases) == 32
    for name, value in [("MajorAxisLength", 726.3735), ("Area", 20419)]:
        cases.append((name, value, [{"feature": name, "value": value,
                                    **main.metadata["train_ranges"][name]}]))
    rows = [HEADER]
    singles = []
    for name, value, warnings in cases:
        bean = {**EXAMPLE, name: value}
        rows.append(",".join(str(bean[f]) for f in main.features))
        response = await client.post("/api/predict", json={"features": bean})
        assert response.status_code == 200
        result = response.json()
        assert result["warnings"] == warnings, (name, value)
        assert len(result["predictions"]) == 5
        singles.append(result)
    batch = await upload(client, "\n".join(rows))
    assert batch.status_code == 200
    for row, single in zip(batch.json()["results"], singles, strict=True):
        assert row["warnings"] == single["warnings"]
        assert row["predictions"] == single["predictions"]


@pytest.mark.parametrize("value, reason, advice", [
    (1e39, "too_large", "too large"),
    (0, "nonpositive", "greater than zero"),
])
@pytest.mark.parametrize("batch", [False, True], ids=["json", "csv"])
async def test_measurement_advice(client, batch, value, reason, advice):
    bean = {**EXAMPLE, "Area": value}
    if batch:
        row = ",".join(str(bean[f]) for f in main.features)
        response = await upload(client, f"{HEADER}\n{row}")
    else:
        response = await client.post("/api/predict", json={"features": bean})
    assert response.status_code == 422
    error = response.json()
    assert advice in error["detail"].lower()
    assert "Area" in error["detail"] and error["fields"] == ["Area"]
    assert error["reason"] == reason
    assert error.get("row") == (2 if batch else None)
    if reason == "too_large":
        assert "units" in error["detail"] and "exponent" in error["detail"]
        assert "1e+39" not in response.text


async def test_oversized_cell_rejects_whole_batch_before_inference(client, monkeypatch):
    def unexpected(*args):
        pytest.fail("Invalid batches must never reach the models")

    monkeypatch.setattr(main, "classify", unexpected)
    cells = ROW.split(",")
    cells[main.features.index("ShapeFactor2")] = "1e39"
    response = await upload(client, f"{HEADER}\n{ROW}\n{','.join(cells)}")
    assert response.status_code == 422
    error = response.json()
    assert "Row 3: ShapeFactor2" in error["detail"]
    assert error["row"] == 3 and error["fields"] == ["ShapeFactor2"]
    assert error["reason"] == "too_large" and "results" not in error


async def test_csv_order_bom_and_parity(client):
    header = list(reversed(main.features))
    rows = [",".join(str(s["features"][f]) for f in header) for s in main.samples]
    response = await upload(client, "\ufeff" + ",".join(header) + "\r\n" + "\r\n".join(rows))
    assert response.status_code == 200
    body = response.json()
    assert body["winner"] == main.winner and body["count"] == 21
    expected = reference()
    for i, (result, sample) in enumerate(zip(body["results"], main.samples), 2):
        row = expected[sample["excel_row"]]
        assert result["row"] == i
        assert result["predictions"] == {k: row[k] for k in main.models}


@pytest.mark.parametrize("content", [
    "", HEADER, "wrong\n1", HEADER.replace("Area,", "Perimeter,", 1) + "\n" + ROW,
    HEADER + "\n1,2", HEADER + "\n" + ROW + ",5", b"\xff\xfe",
    HEADER + '\n"unclosed',
])
async def test_bad_csv(client, content):
    response = await upload(client, content)
    assert response.status_code == 422 and response.json()["detail"]


@pytest.mark.parametrize("value, reason", [
    ("", "missing"), ("oops", "nonnumeric"), ("0", "nonpositive"),
    ("-5", "nonpositive"), ("NaN", "nonfinite"), ("Infinity", "nonfinite"),
])
async def test_csv_identifies_bad_row_and_column(client, value, reason):
    bad = value + "," + ROW.split(",", 1)[1]
    response = await upload(client, f"{HEADER}\n{ROW}\n{bad}")
    assert response.status_code == 422
    assert "Row 3: Area" in response.json()["detail"]
    assert response.json()["reason"] == reason


async def test_csv_limits(client):
    assert (await upload(client, ROW, "data.xlsx")).status_code == 415
    assert (await upload(client, b"x" * (main.MAX_BYTES + 1))).status_code == 413
    assert (await upload(client, b"x" * (main.MAX_BYTES + 20000))).status_code == 413
    text = HEADER + ("\n" + ROW) * main.MAX_ROWS
    assert (await upload(client, text)).json()["count"] == main.MAX_ROWS
    assert (await upload(client, text + "\n" + ROW)).status_code == 413
    assert (await client.post("/api/predict-batch")).status_code == 422


async def test_cors(client):
    for origin, allowed in [("http://localhost:5173", True), ("https://untrusted.invalid", False)]:
        response = await client.options("/api/predict", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST"})
        assert (response.headers.get("access-control-allow-origin") == origin) == allowed


async def test_private_files_and_request_limit(client):
    assert (await client.get("/")).json() == main.health()
    for path in ("/models/svm.joblib", "/main.py", "/requirements.txt"):
        assert (await client.get(path)).status_code == 404
    response = await client.post("/api/predict", content=b" " * 32769)
    assert response.status_code == 413


async def test_preflight_exact_match(client):
    for allowed in main.origins:
        for origin in (allowed, allowed + ".example.org"):
            response = await client.options("/api/predict-batch", headers={
                "Origin": origin, "Access-Control-Request-Method": "POST"})
            assert (response.status_code == 200) == (origin == allowed)
