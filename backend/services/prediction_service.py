"""Prediction service for loading ML artifacts and predicting house prices."""

import math
import pickle
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.exceptions import NotFittedError
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.utils.validation import check_is_fitted
from xgboost import XGBRegressor

from config import Config


class PredictionService:
    """Loads, validates, and uses the trained model and preprocessor."""

    def __init__(
        self,
        model_path=Config.MODEL_PATH,
        preprocessor_path=Config.PREPROCESSOR_PATH,
        dataset_path=Config.DATASET_PATH,
        exchange_rate=Config.USD_TO_INR_RATE,
    ):
        self.model_path = Path(model_path)
        self.preprocessor_path = Path(preprocessor_path)
        self.dataset_path = Path(dataset_path)
        self.exchange_rate = exchange_rate
        self.model = None
        self.preprocessor = None
        self.feature_columns = []
        self.valid_neighborhoods = frozenset()
        self._graph_data_cache = None

    @property
    def is_loaded(self):
        """Return True if both ML artifacts are loaded in memory."""
        return self.model is not None and self.preprocessor is not None

    def _load_pickle(self, path, label):
        """Load a single pickle file with clear error handling."""
        if not path.is_file():
            raise FileNotFoundError(f"{label} file not found: {path}")

        try:
            with open(path, "rb") as file:
                return pickle.load(file)
        except (
            pickle.UnpicklingError,
            EOFError,
            ValueError,
            AttributeError,
            ModuleNotFoundError,
        ) as exc:
            raise ValueError(
                f"Invalid or corrupted {label} pickle file '{path}': {exc}"
            ) from exc

    def _validate_model(self, model):
        """Ensure the loaded model is an XGBRegressor."""
        if not isinstance(model, XGBRegressor):
            raise TypeError(
                f"Expected XGBRegressor model, got {type(model).__name__}."
            )

    def _validate_preprocessor(self, preprocessor):
        """Ensure the loaded preprocessor is a fitted ColumnTransformer."""
        if not isinstance(preprocessor, ColumnTransformer):
            raise TypeError(
                "Expected ColumnTransformer preprocessor, "
                f"got {type(preprocessor).__name__}."
            )

        try:
            check_is_fitted(preprocessor)
        except NotFittedError as exc:
            raise ValueError(
                "Loaded ColumnTransformer preprocessor is not fitted."
            ) from exc

    def _extract_neighborhood_categories(self, preprocessor):
        """Read valid Neighborhood categories from the fitted preprocessor."""
        categorical_columns = None
        for name, _, columns in preprocessor.transformers_:
            if name == "categorical":
                categorical_columns = list(columns)
                break

        if categorical_columns is None or "Neighborhood" not in categorical_columns:
            raise ValueError(
                "Could not find 'Neighborhood' column in preprocessor transformers."
            )

        neighborhood_index = categorical_columns.index("Neighborhood")
        categorical_pipeline = preprocessor.named_transformers_["categorical"]
        encoder = categorical_pipeline.named_steps["encoder"]
        return frozenset(encoder.categories_[neighborhood_index].tolist())

    def load_artifacts(self):
        """Load and validate the saved XGBoost model and preprocessor."""
        if self.is_loaded:
            return

        model = self._load_pickle(self.model_path, "model")
        self._validate_model(model)

        preprocessor = self._load_pickle(self.preprocessor_path, "preprocessor")
        self._validate_preprocessor(preprocessor)

        feature_columns = list(preprocessor.feature_names_in_)
        valid_neighborhoods = self._extract_neighborhood_categories(preprocessor)

        self.model = model
        self.preprocessor = preprocessor
        self.feature_columns = feature_columns
        self.valid_neighborhoods = valid_neighborhoods

    def get_artifact_info(self):
        """Return basic metadata about the loaded ML artifacts."""
        if not self.is_loaded:
            raise RuntimeError("ML artifacts have not been loaded yet.")

        return {
            "model_type": type(self.model).__name__,
            "model_feature_count": int(self.model.n_features_in_),
            "preprocessor_type": type(self.preprocessor).__name__,
            "preprocessor_input_feature_count": int(self.preprocessor.n_features_in_),
            "preprocessor_output_feature_count": len(
                self.preprocessor.get_feature_names_out()
            ),
            "neighborhood_count": len(self.valid_neighborhoods),
        }

    def predict(self, input_data):
        """Preprocess input features and return predicted USD and INR prices."""
        if not self.is_loaded:
            raise RuntimeError("ML artifacts have not been loaded yet.")

        # Build a 1-row DataFrame containing all 79 expected input columns
        row = {column: None for column in self.feature_columns}
        row.update(input_data)
        input_df = pd.DataFrame([row], columns=self.feature_columns)

        # Transform features and predict with the loaded XGBoost model
        processed_input = self.preprocessor.transform(input_df)
        predicted_usd = float(self.model.predict(processed_input)[0])

        if not math.isfinite(predicted_usd):
            raise ValueError("Model returned a non-finite prediction.")

        predicted_inr = predicted_usd * self.exchange_rate

        return {
            "predicted_price_usd": round(predicted_usd, 2),
            "predicted_price_inr": round(predicted_inr, 2),
            "exchange_rate": self.exchange_rate,
        }

    def get_graph_data(self):
        """Return cached actual vs. predicted validation prices and metrics."""
        if not self.is_loaded:
            raise RuntimeError("ML artifacts have not been loaded yet.")

        if self._graph_data_cache is not None:
            return self._graph_data_cache

        if not self.dataset_path.is_file():
            raise FileNotFoundError(
                f"Training dataset not found: {self.dataset_path}"
            )

        df = pd.read_csv(self.dataset_path)
        if df.empty:
            raise ValueError("Training dataset is empty.")

        required_columns = {"Id", "SalePrice"}
        missing_columns = required_columns - set(df.columns)
        if missing_columns:
            raise ValueError(
                f"Training dataset is missing required columns: {sorted(missing_columns)}"
            )

        X = df.drop(columns=["SalePrice", "Id"])
        y = df["SalePrice"]

        # Match the exact train-validation split from ml/main.py
        _, X_val, _, y_val = train_test_split(
            X, y, test_size=0.2, random_state=42
        )

        if X_val.empty or y_val.empty:
            raise ValueError("Validation split is empty.")

        X_val_processed = self.preprocessor.transform(X_val)
        y_pred = self.model.predict(X_val_processed)

        actual_values = np.asarray(y_val, dtype=float)
        predicted_values = np.asarray(y_pred, dtype=float)

        if actual_values.shape != predicted_values.shape or actual_values.size == 0:
            raise ValueError("Validation predictions do not match actual values.")

        if not (
            np.all(np.isfinite(actual_values))
            and np.all(np.isfinite(predicted_values))
        ):
            raise ValueError("Validation actual or predicted values are not finite.")

        mae = float(mean_absolute_error(actual_values, predicted_values))
        rmse = float(np.sqrt(mean_squared_error(actual_values, predicted_values)))
        r2 = float(r2_score(actual_values, predicted_values))

        if not (math.isfinite(mae) and math.isfinite(rmse) and math.isfinite(r2)):
            raise ValueError("Calculated evaluation metrics are not finite.")

        graph_data = [
            {
                "actual_price": round(float(actual), 2),
                "predicted_price": round(float(predicted), 2),
            }
            for actual, predicted in zip(actual_values, predicted_values)
        ]

        self._graph_data_cache = {
            "graph_data": graph_data,
            "metrics": {
                "mae": round(mae, 2),
                "rmse": round(rmse, 2),
                "r2_score": round(r2, 4),
            },
        }
        return self._graph_data_cache
