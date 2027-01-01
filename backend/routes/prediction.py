"""Prediction REST API routes for PropWorth."""

import math
from datetime import datetime

from flask import Blueprint, current_app, jsonify, request
from werkzeug.exceptions import BadRequest

prediction_bp = Blueprint("prediction", __name__, url_prefix="/api")

REQUIRED_FIELDS = (
    "OverallQual",
    "GrLivArea",
    "BedroomAbvGr",
    "FullBath",
    "GarageCars",
    "YearBuilt",
    "Neighborhood",
)


def _validate_integer_field(field_name, value, min_value, max_value):
    """Validate that a field is a finite integer within [min_value, max_value]."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None, f"{field_name} must be an integer."
    if value < min_value or value > max_value:
        return None, f"{field_name} must be between {min_value} and {max_value}."
    return value, None


def _validate_positive_number(field_name, value):
    """Validate that a field is a finite number greater than 0."""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None, f"{field_name} must be a valid number."
    if not math.isfinite(value):
        return None, f"{field_name} must be a finite number."
    if value <= 0:
        return None, f"{field_name} must be greater than 0."
    return float(value), None


def validate_prediction_input(payload, valid_neighborhoods):
    """Validate incoming JSON payload for POST /api/predict.

    Returns a tuple of (cleaned_data, errors).
    """
    errors = {}
    cleaned = {}
    current_year = datetime.now().year

    # Reject unexpected extra fields
    unexpected_fields = sorted(set(payload.keys()) - set(REQUIRED_FIELDS))
    for field in unexpected_fields:
        errors[field] = f"Unexpected field '{field}' is not allowed."

    # Check missing and null values first
    for field in REQUIRED_FIELDS:
        if field not in payload:
            errors[field] = f"{field} is required."
        elif payload[field] is None:
            errors[field] = f"{field} cannot be null."

    # Integer field rules: (min_value, max_value)
    integer_rules = {
        "OverallQual": (1, 10),
        "BedroomAbvGr": (0, 20),
        "FullBath": (0, 10),
        "GarageCars": (0, 10),
        "YearBuilt": (1800, current_year),
    }

    for field, (min_val, max_val) in integer_rules.items():
        if field in errors:
            continue
        value, error = _validate_integer_field(field, payload[field], min_val, max_val)
        if error:
            errors[field] = error
        else:
            cleaned[field] = value

    # GrLivArea must be a finite number > 0
    if "GrLivArea" not in errors:
        value, error = _validate_positive_number("GrLivArea", payload["GrLivArea"])
        if error:
            errors["GrLivArea"] = error
        else:
            cleaned["GrLivArea"] = value

    # Neighborhood must be a non-empty string matching a known category
    if "Neighborhood" not in errors:
        raw_neighborhood = payload["Neighborhood"]
        if not isinstance(raw_neighborhood, str):
            errors["Neighborhood"] = "Neighborhood must be a string."
        else:
            neighborhood = raw_neighborhood.strip()
            if not neighborhood:
                errors["Neighborhood"] = "Neighborhood cannot be empty."
            elif neighborhood not in valid_neighborhoods:
                errors["Neighborhood"] = (
                    f"Unknown neighborhood '{neighborhood}'. "
                    "Please provide a valid training dataset category."
                )
            else:
                cleaned["Neighborhood"] = neighborhood

    return cleaned, errors


def _artifacts_unavailable_response():
    """Return a consistent HTTP 503 response when ML artifacts are not ready."""
    return (
        jsonify(
            {
                "success": False,
                "error": "ML artifacts are unavailable.",
            }
        ),
        503,
    )


@prediction_bp.route("/health", methods=["GET"])
def health_check():
    """Return API health status and whether ML artifacts are loaded."""
    prediction_service = current_app.extensions.get("prediction_service")
    model_loaded = (
        prediction_service is not None and prediction_service.model is not None
    )
    preprocessor_loaded = (
        prediction_service is not None
        and prediction_service.preprocessor is not None
    )

    if not (model_loaded and preprocessor_loaded):
        return (
            jsonify(
                {
                    "success": False,
                    "message": "PropWorth API is running, but ML artifacts are unavailable",
                    "model_loaded": model_loaded,
                    "preprocessor_loaded": preprocessor_loaded,
                }
            ),
            503,
        )

    return (
        jsonify(
            {
                "success": True,
                "message": "PropWorth API is running",
                "model_loaded": model_loaded,
                "preprocessor_loaded": preprocessor_loaded,
            }
        ),
        200,
    )


@prediction_bp.route("/predict", methods=["POST"])
def predict():
    """Predict house price in USD and INR from seven validated features."""
    if not request.is_json:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unsupported content type. Request must be application/json.",
                }
            ),
            415,
        )

    try:
        payload = request.get_json()
    except BadRequest:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Malformed JSON in request body.",
                }
            ),
            400,
        )

    if not isinstance(payload, dict):
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Request body must be a JSON object.",
                }
            ),
            400,
        )

    prediction_service = current_app.extensions.get("prediction_service")
    if prediction_service is None or not prediction_service.is_loaded:
        return _artifacts_unavailable_response()

    cleaned_data, errors = validate_prediction_input(
        payload, prediction_service.valid_neighborhoods
    )

    if errors:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Invalid input data.",
                    "details": errors,
                }
            ),
            400,
        )

    try:
        result = prediction_service.predict(cleaned_data)
    except Exception:
        current_app.logger.exception("Unexpected error during house price prediction.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "An unexpected error occurred while generating the prediction.",
                }
            ),
            500,
        )

    return jsonify({"success": True, **result}), 200


@prediction_bp.route("/graph-data", methods=["GET"])
def graph_data():
    """Return cached actual vs. predicted validation prices and metrics."""
    prediction_service = current_app.extensions.get("prediction_service")
    if prediction_service is None or not prediction_service.is_loaded:
        return _artifacts_unavailable_response()

    try:
        result = prediction_service.get_graph_data()
    except Exception:
        current_app.logger.exception("Unexpected error while generating graph data.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "An unexpected error occurred while generating graph data.",
                }
            ),
            500,
        )

    return jsonify({"success": True, **result}), 200
