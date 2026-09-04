"""Econometric Price Elasticity of Demand (PED) Estimation.

Fits a log-log constant elasticity demand model:
    ln(Q_t) = alpha + beta * ln(P_t) + epsilon_t

where beta is the price elasticity of demand:
    beta = (% change in Q) / (% change in P)
"""

from __future__ import annotations

import dataclasses
from typing import Any

import numpy as np

from .series import DemandSeries


@dataclasses.dataclass(frozen=True)
class PriceElasticityResult:
    """Econometric estimation of price elasticity for a given product."""

    sku: str
    elasticity_coefficient: float
    classification: str
    r_squared: float
    sample_size: int
    min_historical_price: float
    max_historical_price: float
    mean_historical_price: float
    optimal_promotional_discount_pct: float
    interpretation: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "sku": self.sku,
            "elasticity_coefficient": round(self.elasticity_coefficient, 3),
            "classification": self.classification,
            "r_squared": round(self.r_squared, 4),
            "sample_size": self.sample_size,
            "min_historical_price": round(self.min_historical_price, 2),
            "max_historical_price": round(self.max_historical_price, 2),
            "mean_historical_price": round(self.mean_historical_price, 2),
            "optimal_promotional_discount_pct": round(
                self.optimal_promotional_discount_pct, 1
            ),
            "interpretation": self.interpretation,
        }


def estimate_price_elasticity(
    series: DemandSeries,
) -> PriceElasticityResult:
    """Estimate price elasticity of demand from historical demand and pricing.

    Uses log-log Ordinary Least Squares (OLS) regression over active weeks
    with positive sales and price variation.
    """
    sku = series.series_id
    prices_raw = (
        series.prices
        if series.prices
        else (
            series.metadata.get("mean_unit_price")
            if series.metadata and "mean_unit_price" in series.metadata
            else ()
        )
    )
    quantities_raw = series.values

    if not prices_raw or len(prices_raw) == 0:
        return _fallback_result(
            sku,
            reason="Nenhum histórico de preços registrado para este SKU.",
        )

    prices = np.asarray(prices_raw, dtype=np.float64)
    quantities = np.asarray(quantities_raw, dtype=np.float64)

    # Filter periods where both quantity and price are positive
    valid_mask = (quantities > 0.0) & (prices > 0.0) & np.isfinite(quantities) & np.isfinite(prices)
    valid_q = quantities[valid_mask]
    valid_p = prices[valid_mask]

    n_samples = int(valid_q.size)
    if n_samples < 5:
        mean_p = float(np.mean(valid_p)) if n_samples > 0 else 0.0
        return _fallback_result(
            sku,
            reason=f"Amostra insuficiente ({n_samples} semanas com vendas). Mínimo requerido: 5.",
            mean_price=mean_p,
            sample_size=n_samples,
        )

    min_p = float(np.min(valid_p))
    max_p = float(np.max(valid_p))
    mean_p = float(np.mean(valid_p))

    # Check for price dispersion
    p_std = float(np.std(valid_p))
    if p_std / (mean_p + 1e-6) < 0.02:
        return PriceElasticityResult(
            sku=sku,
            elasticity_coefficient=-1.0,
            classification="insufficient_variance",
            r_squared=0.0,
            sample_size=n_samples,
            min_historical_price=min_p,
            max_historical_price=max_p,
            mean_historical_price=mean_p,
            optimal_promotional_discount_pct=0.0,
            interpretation=(
                "Preço histórico muito estável (variação < 2%); não há identificação "
                "suficiente para atribuir efeito ao preço. A elasticidade exibida é "
                "apenas uma referência exploratória, não causal. Nenhum desconto é "
                "recomendado automaticamente."
            ),
        )

    # Log-Log Regression: ln(Q) = alpha + beta * ln(P)
    log_q = np.log(valid_q)
    log_p = np.log(valid_p)

    x_mean = float(np.mean(log_p))
    y_mean = float(np.mean(log_q))

    x_dev = log_p - x_mean
    y_dev = log_q - y_mean

    ss_xx = float(np.sum(x_dev**2))
    ss_xy = float(np.sum(x_dev * y_dev))

    if ss_xx <= 1e-9:
        beta = -1.0
        r_squared = 0.0
    else:
        beta = ss_xy / ss_xx
        alpha = y_mean - beta * x_mean
        y_pred = alpha + beta * log_p
        ss_res = float(np.sum((log_q - y_pred) ** 2))
        ss_tot = float(np.sum(y_dev**2))
        r_squared = max(1.0 - (ss_res / (ss_tot + 1e-9)), 0.0) if ss_tot > 1e-9 else 0.0

    # Categorize elasticity
    if beta < -1.2:
        classification = "elastic"
        interpretation = (
            f"Associação histórica compatível com demanda elástica (beta = {beta:.2f}, "
            f"R2 = {r_squared:.2f}). O coeficiente não identifica efeito causal: "
            "sazonalidade, sortimento, canal, mídia e rupturas podem estar misturados. "
            "Valide qualquer desconto com experimento controlado e margem."
        )
        optimal_discount = 0.0
    elif -1.2 <= beta < -0.6:
        classification = "unitary"
        interpretation = (
            f"Associação histórica compatível com elasticidade próxima de unitária "
            f"(beta = {beta:.2f}, R2 = {r_squared:.2f}). Isso não é uma estimativa "
            "causal; valide preço, margem e execução antes de promover."
        )
        optimal_discount = 0.0
    elif -0.6 <= beta < 0.0:
        classification = "inelastic"
        interpretation = (
            f"Associação histórica compatível com demanda inelástica (beta = {beta:.2f}, "
            f"R2 = {r_squared:.2f}). A regressão não prova que preço causou o volume; "
            "avalie margem, concorrência, sazonalidade e estoque em teste controlado."
        )
        optimal_discount = 0.0
    else:
        classification = "neutral"
        interpretation = (
            f"Coeficiente atípico (beta = {beta:.2f} >= 0). O sinal pode refletir "
            "sazonalidade, rupturas, mix ou novos canais e não deve ser interpretado "
            "como efeito causal. Não há recomendação automática de preço."
        )
        optimal_discount = 0.0

    return PriceElasticityResult(
        sku=sku,
        elasticity_coefficient=beta,
        classification=classification,
        r_squared=r_squared,
        sample_size=n_samples,
        min_historical_price=min_p,
        max_historical_price=max_p,
        mean_historical_price=mean_p,
        optimal_promotional_discount_pct=optimal_discount,
        interpretation=interpretation,
    )


def _fallback_result(
    sku: str,
    reason: str,
    mean_price: float = 0.0,
    sample_size: int = 0,
) -> PriceElasticityResult:
    return PriceElasticityResult(
        sku=sku,
        elasticity_coefficient=-1.0,
        classification="insufficient_data",
        r_squared=0.0,
        sample_size=sample_size,
        min_historical_price=mean_price,
        max_historical_price=mean_price,
        mean_historical_price=mean_price,
        optimal_promotional_discount_pct=0.0,
        interpretation=f"Dados insuficientes para estimativa empírica: {reason}",
    )


__all__ = [
    "PriceElasticityResult",
    "estimate_price_elasticity",
]
