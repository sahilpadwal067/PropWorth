# PropWorth Backend

Flask REST API backend for the PropWorth house price prediction project.

> **Current Phase:** Phase 4 complete — Final testing, health check endpoint, environment-based configuration, restricted CORS, and consistent JSON error handling are implemented.

## Folder Structure

```text
backend/
├── app.py
├── config.py
├── requirements.txt
├── routes/
│   └── prediction.py
├── services/
│   └── prediction_service.py
└── README.md
```

## Existing ML Artifacts

The backend reads existing files inside `../ml/` without moving, copying, or modifying them:

- `ml/models/xgboost_model.pkl` — Tuned `XGBRegressor` model (285 preprocessed features)
- `ml/models/preprocessor.pkl` — Fitted `ColumnTransformer` (79 raw features: 36 numerical + 43 categorical)
- `ml/dataset/train.csv` — Training dataset used once to compute the cached validation graph data (`test_size=0.2`, `random_state=42`)

All paths and `USD_TO_INR_RATE` (`93.77`) are centralized in `config.py`.

## Required Dependencies

Listed in `requirements.txt`:

- `Flask==3.0.3`
- `Flask-CORS==6.0.5`
- `pandas==3.0.3`
- `numpy==2.5.1`
- `xgboost==3.4.1`
- `scikit-learn==1.6.1`

## Setup

1. Navigate to the backend folder:
   ```bash
   cd D:\PropWorth\backend
   ```
2. (Optional) Create and activate a virtual environment:
   ```bash
   python -m venv venv
   venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

## Environment Variables

All settings have sensible local development defaults in `config.py`:

| Variable | Default | Description |
| --- | --- | --- |
| `DEBUG` | `true` | Enables Flask debug mode (`true`/`false`, `1`/`0`, `yes`/`no`, `on`/`off`). Set to `false` in production. |
| `HOST` | `127.0.0.1` | Host interface the Flask server binds to. |
| `PORT` | `5000` | TCP port for the Flask server (must be an integer). |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000` | Comma-separated list of allowed frontend origins for `/api/*`. Set explicitly to your deployed frontend URL in production. |

Example (PowerShell):

```powershell
$env:DEBUG="false"
$env:HOST="127.0.0.1"
$env:PORT="5000"
$env:CORS_ORIGINS="https://your-frontend.example.com"
```

## Starting the Server

From the **project root** (`D:\PropWorth`):

```bash
python backend/app.py
```

Or from inside the **`backend/`** folder:

```bash
cd backend
python app.py
```

By default, the server starts at `http://127.0.0.1:5000`.

## Available API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Reports API health and whether the model and preprocessor are loaded (`503` if unavailable). |
| `POST` | `/api/predict` | Validates 7 house features and returns predicted prices in USD and INR. |
| `GET` | `/api/graph-data` | Returns cached actual vs. predicted validation prices and metrics (`mae`, `rmse`, `r2_score`). |

### 1. `GET /api/health`

**Success Response (`200 OK`):**

```json
{
  "success": true,
  "message": "PropWorth API is running",
  "model_loaded": true,
  "preprocessor_loaded": true
}
```

**Unavailable Response (`503 Service Unavailable`):**

```json
{
  "success": false,
  "message": "PropWorth API is running, but ML artifacts are unavailable",
  "model_loaded": false,
  "preprocessor_loaded": false
}
```

### 2. `POST /api/predict`

**Request (`Content-Type: application/json`):**

```json
{
  "OverallQual": 7,
  "GrLivArea": 1710,
  "BedroomAbvGr": 3,
  "FullBath": 2,
  "GarageCars": 2,
  "YearBuilt": 2003,
  "Neighborhood": "CollgCr"
}
```

**Success Response (`200 OK`):**

```json
{
  "success": true,
  "predicted_price_usd": 181942.94,
  "predicted_price_inr": 17060789.25,
  "exchange_rate": 93.77
}
```

**Validation Error Response (`400 Bad Request`):**

```json
{
  "success": false,
  "error": "Invalid input data.",
  "details": {
    "OverallQual": "OverallQual must be between 1 and 10."
  }
}
```

### 3. `GET /api/graph-data`

**Purpose:** Provides actual vs. predicted house prices on the validation split (`test_size=0.2`, `random_state=42`) along with model evaluation metrics. Computed once and cached in memory.

**Success Response (`200 OK`, first 3 of 292 points shown):**

```json
{
  "success": true,
  "graph_data": [
    {
      "actual_price": 154500.0,
      "predicted_price": 143769.84
    },
    {
      "actual_price": 325000.0,
      "predicted_price": 331862.47
    },
    {
      "actual_price": 115000.0,
      "predicted_price": 107100.01
    }
  ],
  "metrics": {
    "mae": 15047.76,
    "rmse": 24190.24,
    "r2_score": 0.9237
  }
}
```

## Error Handling

All API endpoints and common HTTP errors (`400`, `404`, `405`, `415`, `500`, `503`) return consistent JSON responses with `"success": false` and never expose internal stack traces or exception details. Unexpected errors are logged server-side.
