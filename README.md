# AgriVision AI

[Open the live app](https://agrivision-beans.vercel.app) · [Try a prediction](https://agrivision-beans.vercel.app/predict) · [Compare models](https://agrivision-beans.vercel.app/compare) · [Read the notebook](notebooks/agrivision.ipynb)

AgriVision AI predicts a dry bean's variety from 16 measurements. Try a real example, enter measurements or upload a CSV. The English and Urdu interface shows all five predictions, flags unusual measurements and lets you explore a confusion matrix. It accepts numeric measurements extracted from images. It cannot classify photos.

![Four classifiers predict HOROZ while Decision Tree predicts SIRA](docs/prediction.jpg)

## What the models learned

The [UCI Dry Bean dataset](https://doi.org/10.24432/C50S4B) contains 13,611 observations across seven varieties. Removing 68 repeated records before the split left 10,834 training beans and 2,709 test beans. The experiment used stratified sampling with seed 42. KNN, Gaussian Naive Bayes and SVM fit their scalers inside each pipeline.

Mean macro F1 across five stratified training folds determined the ranking. Each variety contributes equally. The RBF SVM won, then correctly classified 2,502 test beans. It confused DERMASON and SIRA in 94 of its 207 mistakes.

| Classifier | Validation macro F1 | Test accuracy | Test macro F1 |
| --- | ---: | ---: | ---: |
| SVM | 94.38% | 92.36% | 93.47% |
| KNN | 93.74% | 91.92% | 93.09% |
| Random Forest | 93.61% | 91.47% | 92.72% |
| Decision Tree | 92.42% | 90.81% | 91.95% |
| Gaussian Naive Bayes | 90.68% | 89.74% | 90.76% |

Explore the [full metrics](backend/models/metrics.json), [holdout predictions](report/results/test_predictions.csv), [charts](report/figures/) and [Urdu mobile view](docs/urdu-matrix.jpg).

## Try a demonstration

1. On **Predict**, select HOROZ, Excel row 6593. Four models return HOROZ. Decision Tree returns SIRA.
2. Choose SIRA, row 7737. All five models predict SEKER. Even unanimous predictions can be wrong.
3. Choose **CSV upload** and download the example. Keep the 16 original headers, including `AspectRation`. Use a UTF-8 CSV containing at most 500 data rows and 1 MiB. The results include the source row, every prediction and any flagged measurements.

## Run locally

Use Python 3.12.16, uv 0.13.17, Node.js 24.20.0 and npm 11.19.0. Run the following in PowerShell from the repository root. Only load model files from a trusted copy of this repository.

```powershell
uv venv --python 3.12.16 .venv
uv pip install -r requirements.txt -r backend/requirements-dev.txt
uv pip check
npm.cmd --prefix frontend ci
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
```

Start the API in one terminal.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Start the frontend in another terminal and open [the local site](http://127.0.0.1:5173).

```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1
```

The saved pipelines are loaded once per worker. Running the app does not require downloading the workbook or retraining. The [FastAPI entry point](backend/main.py) serves health, metadata, metrics, samples, single prediction and CSV prediction under `/api/`.

The pages open without waiting for the prediction server. The frontend includes the read-only fields it needs from the metadata, metrics and samples endpoints. Both prediction buttons still call FastAPI. To refresh [the generated page data](frontend/src/project.json) after changing the experiment, samples or upload limits, run `& .\.venv\Scripts\python.exe -m scripts.export_page_data` from the repository root. The [exporter](scripts/export_page_data.py) calls the local app directly, so it works without a running server. Run the tests and rebuild the frontend with the updated file.

## Verify and reproduce

The [downloader](scripts/download_data.py) checks the UCI archive and Excel workbook against the [recorded hashes](data/README.md). The original workbook stays local. Download it before running the Python tests or the notebook.

```powershell
$py = '.\.venv\Scripts\python.exe'
& $py scripts/download_data.py
& $py -m pytest -q
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
```

To repeat the experiment separately, run `& $py ml/train.py --output tmp/reproduction --jobs 3` or execute the [notebook](notebooks/agrivision.ipynb) in the project environment. Compare results with the saved metrics before replacing any models.

## Deploy with Vercel

Use two projects connected to this repository. Keep the origins in each project's environment settings.

| Root | Framework | Configuration |
| --- | --- | --- |
| `backend/` | FastAPI | Set `FRONTEND_ORIGIN` to the frontend's exact HTTPS origin. |
| `frontend/` | Vite | Set `VITE_API_URL` to the API origin without the `/api` suffix. Rebuild after edits. |

The frontend uses the current origin when the variable is empty. The example file points to a local development server. Browser configuration is public. Never put credentials in a `VITE_` variable, repository file, notebook or screenshot. This application does not require an API key.

With the two public origins set in your shell as `$site` and `$api`, run `& $py scripts/verify_live.py $site $api` to check the routes, runtime, origin policy and 105 predictions. Add `--maintenance` for the updated field-specific JSON and CSV errors.

## Attribution

M. Köklü and İ. A. Özkan, [Dry Bean](https://doi.org/10.24432/C50S4B), UCI Machine Learning Repository, 2020, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The trained classifiers, analysis, sample records and predictions use this dataset. See the [original study](https://doi.org/10.1016/j.compag.2020.105507) for the researchers' experiment. The bean photograph comes from the project overview.
