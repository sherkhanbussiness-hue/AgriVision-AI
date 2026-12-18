"""Serve the Cycle 1 models. Launch from backend/ with python -m uvicorn main:app."""

import csv
from importlib.metadata import version
import io
import json
import os
from pathlib import Path
import platform
import re
from typing import Annotated

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, create_model

MODEL_DIR = Path(__file__).resolve().parent / "models"
MAX_ROWS = 500
MAX_BYTES = 1024 * 1024


def read_json(name):
    return json.loads((MODEL_DIR / name).read_text(encoding="utf-8"))


# One initialization per worker, using only the project's trusted files.
metadata = read_json("metadata.json")
metrics = read_json("metrics.json")
samples = read_json("samples.json")
features = metadata["features"]
winner = metrics["winner"]
runtime = {"python": platform.python_version(), "numpy": np.__version__,
           "scikit-learn": version("scikit-learn"), "scipy": version("scipy"),
           "joblib": joblib.__version__}
for package, installed in runtime.items():
    expected = metadata["versions"][package]
    # Vercel manages security patches within the selected Python minor release.
    if package == "python":
        installed, expected = installed.rsplit(".", 1)[0], expected.rsplit(".", 1)[0]
    if installed != expected:
        raise RuntimeError(f"Serving environment differs from training for {package}")
models = {key: joblib.load(MODEL_DIR / f"{key}.joblib") for key in metrics["ranking"]}
for key, model in models.items():
    if model.n_features_in_ != len(features) or list(model.classes_) != metadata["classes"]:
        raise RuntimeError(f"Pipeline does not match metadata: {key}")

# Use the saved order and names, including the original UCI spelling AspectRation.
# Tree estimators convert to float32, so reject numbers that would overflow.
Measurement = Annotated[float, Field(strict=True, gt=0, le=float(np.finfo(np.float32).max),
                                     allow_inf_nan=False)]
Bean = create_model("Bean", __config__=ConfigDict(extra="forbid"),
                    **{name: (Measurement, ...) for name in features})


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    features: Bean
    model: str | None = None


class RequestLimit:
    """Cap incoming bytes, including chunked requests, before form decoding."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        # Leave room for multipart headers, then check file size separately.
        limit = MAX_BYTES + 16384 if scope["path"] == "/api/predict-batch" else 32768
        body = bytearray()
        async for chunk in Request(scope, receive).stream():
            if len(body) + len(chunk) > limit:
                response = JSONResponse({"detail": "Request exceeds the size limit."}, 413)
                return await response(scope, receive, send)
            body.extend(chunk)

        async def buffered_receive():
            nonlocal body
            if body is None:
                return await receive()
            payload, body = bytes(body), None
            return {"type": "http.request", "body": payload, "more_body": False}

        await self.app(scope, buffered_receive, send)


app = FastAPI(title="AgriVision AI", version="1.0.0")
app.add_middleware(RequestLimit)
origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
frontend = os.getenv("FRONTEND_ORIGIN", "").strip().rstrip("/")
if frontend:
    if not re.fullmatch(r"https://[a-zA-Z0-9.-]+(:[0-9]+)?", frontend):
        raise RuntimeError("FRONTEND_ORIGIN must be one HTTPS origin without a path")
    origins.append(frontend)
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"])


# Translate validation types into stable reasons shared by JSON and CSV clients.
MEASUREMENT_ERRORS = {
    "less_than_equal": ("too_large", "is too large. Check the units and exponent."),
    "greater_than": ("nonpositive", "must be greater than zero."),
    "finite_number": ("nonfinite", "must be finite."),
    "float_type": ("nonnumeric", "must be a number."),
    "missing": ("missing", "is required."),
}


def invalid_cell(row, field, kind):
    """Use the same validation handler for CSV cells, without including raw input."""
    return RequestValidationError([{"loc": ("body", "file", row, field), "type": kind}])


@app.exception_handler(RequestValidationError)
async def invalid_request(request, exc):
    # Never echo inputs such as invalid JSON NaN values in a JSON response.
    errors = exc.errors()
    fields = [str(e["loc"][-1])[:64] for e in errors[:16] if e["loc"]]
    first = errors[0]
    loc = first["loc"]
    cell = len(loc) == 4 and loc[:2] == ("body", "file")
    measurement = cell or loc[:-1] == ("body", "features")
    advice = MEASUREMENT_ERRORS.get(first["type"])
    if measurement and loc[-1] in features and advice:
        reason, message = advice
        detail = f"{loc[-1]} {message}"
        body = {"fields": fields, "reason": reason, "detail": detail}
        if cell:
            body["row"] = loc[2]
            body["detail"] = f"Row {loc[2]}: {detail}"
        return JSONResponse(body, status_code=422)

    if request.url.path.endswith("predict-batch"):
        detail = "Attach a CSV file using the file field."
    elif any(e["type"] == "json_invalid" for e in errors):
        detail = "Send valid JSON."
    elif "model" in fields:
        detail = "Use a model ID from the metadata."
    else:
        detail = "Provide exactly the 16 measurements as positive, finite numbers."
    return JSONResponse({"detail": detail, "fields": fields}, status_code=422)


@app.get("/", include_in_schema=False)
@app.get("/api/health")
def health():
    return {"status": "ok", "loaded_models": len(models), "winner": winner}


@app.get("/api/metadata")
def get_metadata():
    return {**metadata, "winner": winner, "serving_versions": runtime,
            "models": {k: metrics["models"][k]["name"] for k in models},
            "limits": {"rows": MAX_ROWS, "bytes": MAX_BYTES}}


@app.get("/api/metrics")
def get_metrics():
    return metrics


@app.get("/api/samples")
def get_samples():
    return samples


def classify(beans):
    """Predict all rows together. Never pass a true class or row number to a model."""
    matrix = np.array([[getattr(bean, name) for name in features] for bean in beans])
    answers = {key: model.predict(matrix).tolist() for key, model in models.items()}
    rows = []
    for i, values in enumerate(matrix):
        warnings = []
        for name, value in zip(features, values):
            bounds = metadata["train_ranges"][name]
            if not bounds["min"] <= value <= bounds["max"]:
                warnings.append({"feature": name, "value": float(value), **bounds})
        rows.append({"predictions": {k: labels[i] for k, labels in answers.items()},
                     "warnings": warnings})
    return rows


@app.post("/api/predict")
def predict(request: PredictionRequest):
    selected = winner if request.model is None else request.model
    if selected not in models:
        raise HTTPException(422, "Choose a model ID from /api/metadata.")
    result = classify([request.features])[0]
    return {"winner": winner, "selected_model": selected,
            "prediction": result["predictions"][selected], **result}


def parse_csv(content):
    try:
        reader = csv.reader(io.StringIO(content.decode("utf-8-sig"), newline=""), strict=True)
        header = next(reader, [])
        if len(header) != len(features) or set(header) != set(features):
            raise HTTPException(422, "CSV headers must match the 16 feature names exactly.")
        beans = []
        for number, row in enumerate(reader, start=2):
            if len(beans) >= MAX_ROWS:
                raise HTTPException(413, f"Upload at most {MAX_ROWS} data rows.")
            if len(row) != len(features):
                raise HTTPException(422, f"Row {number} must have 16 values.")
            values = {}
            for name, value in zip(header, row):
                if not value.strip():
                    raise invalid_cell(number, name, "missing")
                try:
                    values[name] = float(value)
                except ValueError:
                    raise invalid_cell(number, name, "float_type") from None
            try:
                beans.append(Bean.model_validate(values))
            except ValidationError as exc:
                first = exc.errors()[0]
                raise invalid_cell(number, first["loc"][0], first["type"]) from None
    except (UnicodeDecodeError, csv.Error):
        raise HTTPException(422, "Use a valid UTF-8, comma-separated CSV file.") from None
    if not beans:
        raise HTTPException(422, "Include at least one data row.")
    return beans


@app.post("/api/predict-batch")
def predict_batch(file: UploadFile):
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(415, "Choose a .csv file.")
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "CSV files must be at most 1 MiB.")
    results = classify(parse_csv(content))
    return {"winner": winner, "count": len(results),
            "results": [{"row": i, **item} for i, item in enumerate(results, start=2)]}
