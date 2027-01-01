"""Configuration settings for the PropWorth backend."""

import os
from pathlib import Path


def _get_bool_env(name, default):
    """Read a boolean environment variable."""
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def _get_int_env(name, default):
    """Read an integer environment variable with validation."""
    value = os.getenv(name)
    if value is None:
        return default
    try:
        return int(value.strip())
    except ValueError as exc:
        raise ValueError(f"Environment variable '{name}' must be an integer.") from exc


def _get_origins_env(name, default_origins):
    """Read a comma-separated list of allowed CORS origins."""
    value = os.getenv(name)
    if value is None:
        return list(default_origins)
    return [origin.strip() for origin in value.split(",") if origin.strip()]


class Config:
    """Base configuration holding paths, CORS, and server settings."""

    # Project root directory (D:\PropWorth)
    BASE_DIR = Path(__file__).resolve().parent.parent

    # Existing ML folder, dataset, and saved model artifacts (kept unchanged)
    ML_DIR = BASE_DIR / "ml"
    DATASET_PATH = ML_DIR / "dataset" / "train.csv"
    MODELS_DIR = ML_DIR / "models"
    MODEL_PATH = MODELS_DIR / "xgboost_model.pkl"
    PREPROCESSOR_PATH = MODELS_DIR / "preprocessor.pkl"

    # Currency conversion rate (USD to INR)
    USD_TO_INR_RATE = 93.77

    # Allowed frontend origins for CORS (override via CORS_ORIGINS env var)
    DEFAULT_CORS_ORIGINS = (
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    )
    CORS_ORIGINS = _get_origins_env("CORS_ORIGINS", DEFAULT_CORS_ORIGINS)

    # Flask server settings (configurable via environment variables)
    DEBUG = _get_bool_env("DEBUG", default=True)
    HOST = os.getenv("HOST", "127.0.0.1")
    PORT = _get_int_env("PORT", default=5000)
