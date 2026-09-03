"""Autoregressive Ridge regression provider with optional exogenous covariates."""

from __future__ import annotations

from typing import ClassVar

import numpy as np

from ..schemas import ForecastRequest, ForecastResult
from .base import ForecastProvider
from .statistical import _result_from_base


class RidgeARXProvider(ForecastProvider):
    """Autoregressive Ridge regression (ARX) supporting lag features and price covariates."""

    name: ClassVar[str] = "ridge_arx"
    version: ClassVar[str] = "1.0.0"

    def __init__(
        self,
        lags: tuple[int, ...] = (1, 2, 4),
        alpha: float = 1.0,
    ) -> None:
        if any(lag < 1 for lag in lags):
            raise ValueError("all lags must be >= 1")
        if alpha < 0:
            raise ValueError("alpha must be non-negative")
        self.lags = tuple(sorted(set(lags)))
        self.alpha = float(alpha)

    def forecast(self, request: ForecastRequest) -> ForecastResult:
        history = np.asarray(request.target, dtype=np.float64)
        if history.size == 0:
            raise ValueError("history cannot be empty")

        # Determine effective lags based on history size
        active_lags = [lag for lag in self.lags if lag < history.size]
        if not active_lags:
            active_lags = [1] if history.size > 1 else []

        # Include seasonal lag if provided and history allows
        seasonal_period = request.seasonal_period
        if (
            seasonal_period
            and seasonal_period > 0
            and seasonal_period < (history.size - 2)
        ):
            if seasonal_period not in active_lags:
                active_lags.append(seasonal_period)
                active_lags.sort()

        # Check for past_covariates (mapping of name -> sequence of size == history.size)
        past_arrays: list[np.ndarray] = []
        if request.past_covariates:
            for vals in request.past_covariates.values():
                arr = np.asarray(vals, dtype=np.float64)
                if arr.size == history.size:
                    past_arrays.append(arr)

        has_past_cov = bool(past_arrays)
        past_matrix = np.column_stack(past_arrays) if has_past_cov else None
        n_past_covs = past_matrix.shape[1] if past_matrix is not None else 0

        # Check for future_covariates (mapping of name -> sequence of size == history.size + horizon)
        fut_arrays: list[np.ndarray] = []
        expected_fut_len = history.size + request.horizon
        if request.future_covariates:
            for vals in request.future_covariates.values():
                arr = np.asarray(vals, dtype=np.float64)
                if arr.size == expected_fut_len:
                    fut_arrays.append(arr)

        has_fut_cov = bool(fut_arrays)
        fut_matrix = np.column_stack(fut_arrays) if has_fut_cov else None
        n_fut_covs = fut_matrix.shape[1] if fut_matrix is not None else 0

        n_total_covs = n_past_covs + n_fut_covs
        has_covariates = n_total_covs > 0

        max_lag = max(active_lags) if active_lags else 0
        min_samples = max_lag + 2
        if history.size < min_samples or not active_lags:
            mean_val = float(np.mean(history[-min(history.size, 4) :]))
            point_forecast = np.full(request.horizon, mean_val, dtype=np.float64)
            residuals = history - mean_val
            return _result_from_base(
                request,
                self,
                point_forecast,
                residuals,
                history,
                metadata={
                    "model": "ridge_arx_fallback_mean",
                    "active_lags": active_lags,
                    "history_size": history.size,
                },
            )

        n_train = history.size - max_lag
        p_features = 1 + len(active_lags) + n_total_covs
        x_mat = np.zeros((n_train, p_features), dtype=np.float64)
        y_vec = np.zeros(n_train, dtype=np.float64)

        for i in range(n_train):
            t = max_lag + i
            row = [1.0]
            for lag in active_lags:
                row.append(history[t - lag])
            if past_matrix is not None:
                for c in range(n_past_covs):
                    row.append(past_matrix[t - 1, c])
            if fut_matrix is not None:
                for c in range(n_fut_covs):
                    row.append(fut_matrix[t, c])
            x_mat[i] = row
            y_vec[i] = history[t]

        # Closed-form regularized OLS: beta = (X^T X + alpha * I)^(-1) X^T Y
        xt_x = x_mat.T @ x_mat
        reg_matrix = xt_x + self.alpha * np.eye(p_features)
        try:
            beta = np.linalg.solve(reg_matrix, x_mat.T @ y_vec)
        except np.linalg.LinAlgError:
            beta = np.linalg.lstsq(x_mat, y_vec, rcond=None)[0]

        in_sample_pred = x_mat @ beta
        residuals = y_vec - in_sample_pred

        # Recursive multi-step projection
        point_forecast = np.zeros(request.horizon, dtype=np.float64)
        current_history = list(history)
        last_past_cov = past_matrix[-1, :] if past_matrix is not None else None

        for h in range(request.horizon):
            features = [1.0]
            for lag in active_lags:
                features.append(current_history[-lag])
            if last_past_cov is not None:
                for c in range(n_past_covs):
                    features.append(last_past_cov[c])
            if fut_matrix is not None:
                for c in range(n_fut_covs):
                    features.append(fut_matrix[history.size + h, c])
            pred_val = max(0.0, float(np.dot(features, beta)))
            point_forecast[h] = pred_val
            current_history.append(pred_val)

        return _result_from_base(
            request,
            self,
            point_forecast,
            residuals,
            history,
            metadata={
                "model": "ridge_arx",
                "active_lags": list(active_lags),
                "has_covariates": has_covariates,
                "n_past_covariates": n_past_covs,
                "n_future_covariates": n_fut_covs,
                "alpha": self.alpha,
                "training_samples": n_train,
            },
        )


__all__ = ["RidgeARXProvider"]
