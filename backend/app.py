"""Entry point for the PropWorth Flask backend."""

import sys
from pathlib import Path

from flask import Flask, jsonify
from flask_cors import CORS

# Ensure backend modules can be imported when launched from the project root
BACKEND_DIR = Path(__file__).resolve().parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import Config
from routes.prediction import prediction_bp
from services.prediction_service import PredictionService


def _register_error_handlers(app):
    """Register consistent JSON error handlers for common HTTP errors."""

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({"success": False, "error": "Endpoint not found."}), 404

    @app.errorhandler(405)
    def method_not_allowed(_error):
        return jsonify({"success": False, "error": "Method not allowed."}), 405

    @app.errorhandler(500)
    def internal_server_error(_error):
        app.logger.error("Unhandled internal server error.")
        return (
            jsonify(
                {
                    "success": False,
                    "error": "An internal server error occurred.",
                }
            ),
            500,
        )


def create_app(config_class=Config):
    """Create and configure the Flask application."""
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Enable CORS for API routes using configured frontend origins
    CORS(app, resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}})

    # Load and keep ML artifacts available for reuse across the app
    prediction_service = PredictionService(
        model_path=app.config["MODEL_PATH"],
        preprocessor_path=app.config["PREPROCESSOR_PATH"],
        dataset_path=app.config["DATASET_PATH"],
        exchange_rate=app.config["USD_TO_INR_RATE"],
    )
    try:
        prediction_service.load_artifacts()
    except Exception:
        app.logger.exception("Failed to load ML artifacts during startup.")

    app.extensions["prediction_service"] = prediction_service

    # Register blueprints and JSON error handlers
    app.register_blueprint(prediction_bp)
    _register_error_handlers(app)

    return app


app = create_app()


if __name__ == "__main__":
    app.run(
        host=app.config["HOST"],
        port=app.config["PORT"],
        debug=app.config["DEBUG"],
    )
