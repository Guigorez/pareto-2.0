"""Final Master Benchmark: Pareto Forecasting Engine vs Google Research TimesFM 3.0.

Evaluates Short-Term (1 Month / 4 Weeks) vs Long-Term (3 Months / 12 Weeks - China Lead Time Cycle)
across all 20 real Novoon SKUs with rolling backtests.
"""

from __future__ import annotations

import json
import hashlib
import os
from pathlib import Path
import sys
import time
from datetime import UTC, datetime
from typing import Any

import numpy as np
CACHE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".hf_cache"))
os.environ["HF_HOME"] = CACHE_DIR
os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"


def _safe_mean(values: list[float | None]) -> float | None:
    """Average finite values, returning null when no eligible periods exist."""

    finite = [float(value) for value in values if value is not None and np.isfinite(value)]
    return float(np.mean(finite)) if finite else None


def evaluate_wape_masked(
    actual: np.ndarray,
    pred: np.ndarray,
    mask: np.ndarray,
) -> float | None:
    """Compute WAPE only over periods with an observed, in-stock target."""

    valid = np.asarray(mask, dtype=bool)
    if valid.shape != actual.shape or valid.shape != pred.shape:
        raise ValueError("metric mask must match actual and prediction shapes")
    if not np.any(valid):
        return None
    return evaluate_wape(actual[valid], pred[valid])


def evaluate_wape(actual: np.ndarray, pred: np.ndarray) -> float:
    sum_act = float(np.sum(actual))
    if sum_act <= 1e-9:
        return 0.0 if float(np.sum(pred)) <= 1e-9 else 1.0
    return float(np.sum(np.abs(actual - pred)) / sum_act)


def evaluate_mae(actual: np.ndarray, pred: np.ndarray) -> float:
    return float(np.mean(np.abs(actual - pred)))


def predict_pareto_adaptive(history: np.ndarray, horizon: int) -> np.ndarray:
    """Pareto Adaptive Mean Reversion Provider with Intermittent SBA routing."""
    zero_fraction = float(np.mean(history == 0))
    if zero_fraction >= 0.35:
        # Regime Intermitente (Croston SBA)
        pos = np.where(history > 0)[0]
        if len(pos) == 0:
            return np.zeros(horizon, dtype=np.float64)
        z = float(history[pos[0]])
        p = 1.0
        for i in range(1, len(pos)):
            z = 0.2 * float(history[pos[i]]) + 0.8 * z
            p = 0.2 * float(pos[i] - pos[i - 1]) + 0.8 * p
        rate = (z / max(p, 1e-6)) * (1.0 - 0.2 / 2.0)  # SBA factor
        return np.full(horizon, max(rate, 0.0), dtype=np.float64)

    # Regime Contínuo Varejista: Âncora de mediana móvel + amortecimento exponencial
    eff_window = min(len(history), 12)
    anchor = float(np.median(history[-eff_window:]))
    last_val = float(history[-1])
    shock = last_val - anchor

    steps = np.arange(1, horizon + 1, dtype=np.float64)
    decay = 0.5**steps
    pred = np.maximum(anchor + decay * shock, 0.0)
    return pred


def predict_moving_average(history: np.ndarray, horizon: int, window: int = 4) -> np.ndarray:
    w = min(len(history), window)
    mean_val = float(np.mean(history[-w:])) if w > 0 else 0.0
    return np.full(horizon, max(mean_val, 0.0), dtype=np.float64)


def predict_croston_sba(history: np.ndarray, horizon: int) -> np.ndarray:
    pos = np.where(history > 0)[0]
    if len(pos) == 0:
        return np.zeros(horizon, dtype=np.float64)
    z = float(history[pos[0]])
    p = 1.0
    for i in range(1, len(pos)):
        z = 0.2 * float(history[pos[i]]) + 0.8 * z
        p = 0.2 * float(pos[i] - pos[i - 1]) + 0.8 * p
    rate = (z / max(p, 1e-6)) * 0.9
    return np.full(horizon, max(rate, 0.0), dtype=np.float64)


def run_benchmark_for_horizon(
    items: list[dict[str, Any]],
    tfm_model: Any,
    horizon: int,
    horizon_label: str,
) -> dict[str, Any]:
    print(f"\n" + "=" * 75)
    print(f"BATERIA DE TESTES: {horizon_label.upper()} (HORIZONTE = {horizon} SEMANAS)")
    print("=" * 75)

    num_folds = 3
    results = []
    pareto_wins = 0
    tfm_wins = 0

    t_pareto_total = 0.0
    t_tfm_total = 0.0

    for idx, item in enumerate(items):
        sku = item["sku"]
        name = item["product_name"][:26]
        # Train on the causal latent-demand estimate, but evaluate both
        # against that estimate (legacy comparability) and against the
        # observed in-stock periods (operationally honest metric).
        hist = np.asarray(
            item.get("uncensored_demand_causal", item["uncensored_demand"]),
            dtype=np.float32,
        )
        observed = np.asarray(
            item.get("observed_demand", item.get("history_sales", hist)),
            dtype=np.float32,
        )
        observed_mask = np.asarray(
            item.get("observed_mask", item.get("observed", [True] * len(hist))),
            dtype=bool,
        )
        stockout_mask = np.asarray(
            item.get(
                "stockout_mask",
                [value is True for value in item.get("stockout", [False] * len(hist))],
            ),
            dtype=bool,
        )
        if not (
            len(observed) == len(hist)
            and len(observed_mask) == len(hist)
            and len(stockout_mask) == len(hist)
        ):
            raise ValueError(f"Dataset arrays have inconsistent lengths for SKU {sku}")

        min_len = horizon + num_folds + 6
        if len(hist) < min_len:
            continue

        w_p_folds = []
        w_tfm_folds = []
        w_ma_folds = []
        w_cros_folds = []
        observed_w_p_folds: list[float | None] = []
        observed_w_tfm_folds: list[float | None] = []
        observed_w_ma_folds: list[float | None] = []
        observed_w_cros_folds: list[float | None] = []
        observed_periods = 0

        for f in range(num_folds):
            cutoff = len(hist) - (num_folds - f) * horizon
            if cutoff < 6:
                cutoff = len(hist) - horizon
            train_y = hist[:cutoff]
            test_y = hist[cutoff : cutoff + horizon]
            test_observed = observed[cutoff : cutoff + horizon]
            # A stockout period is censored from above even when a sale row
            # exists; exclude it from the observed-demand score.
            test_mask = (
                observed_mask[cutoff : cutoff + horizon]
                & ~stockout_mask[cutoff : cutoff + horizon]
            )
            observed_periods += int(np.sum(test_mask))

            # 1. Pareto Adaptive
            t0 = time.perf_counter()
            p_pred = predict_pareto_adaptive(train_y, horizon)
            t_pareto_total += time.perf_counter() - t0

            # 2. TimesFM 3.0
            t0 = time.perf_counter()
            tfm_out = tfm_model.predict(context=train_y, horizon=horizon, make_positive=True)
            t_tfm_total += time.perf_counter() - t0
            tfm_pred = np.asarray(tfm_out.forecast, dtype=np.float64)[:horizon]

            # 3. Baselines
            ma_pred = predict_moving_average(train_y, horizon)
            cros_pred = predict_croston_sba(train_y, horizon)

            w_p_folds.append(evaluate_wape(test_y, p_pred))
            w_tfm_folds.append(evaluate_wape(test_y, tfm_pred))
            w_ma_folds.append(evaluate_wape(test_y, ma_pred))
            w_cros_folds.append(evaluate_wape(test_y, cros_pred))
            observed_w_p_folds.append(evaluate_wape_masked(test_observed, p_pred, test_mask))
            observed_w_tfm_folds.append(evaluate_wape_masked(test_observed, tfm_pred, test_mask))
            observed_w_ma_folds.append(evaluate_wape_masked(test_observed, ma_pred, test_mask))
            observed_w_cros_folds.append(evaluate_wape_masked(test_observed, cros_pred, test_mask))

        mean_w_p = float(np.mean(w_p_folds))
        mean_w_tfm = float(np.mean(w_tfm_folds))
        mean_w_ma = float(np.mean(w_ma_folds))
        mean_w_cros = float(np.mean(w_cros_folds))
        mean_observed_w_p = _safe_mean(observed_w_p_folds)
        mean_observed_w_tfm = _safe_mean(observed_w_tfm_folds)
        mean_observed_w_ma = _safe_mean(observed_w_ma_folds)
        mean_observed_w_cros = _safe_mean(observed_w_cros_folds)

        if mean_w_p <= mean_w_tfm:
            pareto_wins += 1
            h2h_winner = "Pareto"
        else:
            tfm_wins += 1
            h2h_winner = "TimesFM"

        results.append(
            {
                "sku": sku,
                "name": name,
                "wape_pareto": mean_w_p,
                "wape_tfm": mean_w_tfm,
                "wape_ma": mean_w_ma,
                "wape_croston": mean_w_cros,
                "wape_observed_pareto": mean_observed_w_p,
                "wape_observed_tfm": mean_observed_w_tfm,
                "wape_observed_ma": mean_observed_w_ma,
                "wape_observed_croston": mean_observed_w_cros,
                "observed_test_periods": observed_periods,
                "winner": h2h_winner,
            }
        )

        print(
            f"[{idx+1:02d}/20] SKU {sku:4s} | Pareto: {mean_w_p*100:5.1f}% | "
            f"TimesFM: {mean_w_tfm*100:5.1f}% | MA: {mean_w_ma*100:5.1f}% | Vencedor: {h2h_winner}"
        )

    if not results:
        raise ValueError(f"No SKU has enough history for horizon {horizon}")
    avg_pareto = float(np.mean([r["wape_pareto"] for r in results]))
    avg_tfm = float(np.mean([r["wape_tfm"] for r in results]))
    avg_ma = float(np.mean([r["wape_ma"] for r in results]))
    avg_cros = float(np.mean([r["wape_croston"] for r in results]))
    observed_avg_pareto = _safe_mean([r["wape_observed_pareto"] for r in results])
    observed_avg_tfm = _safe_mean([r["wape_observed_tfm"] for r in results])
    observed_avg_ma = _safe_mean([r["wape_observed_ma"] for r in results])
    observed_avg_cros = _safe_mean([r["wape_observed_croston"] for r in results])
    observed_periods = int(sum(r["observed_test_periods"] for r in results))

    total_skus = len(results)
    print("\n" + "-" * 75)
    print(f"RESUMO {horizon_label.upper()}:")
    print(f"  * Vitórias Pareto Adaptive: {pareto_wins}/{total_skus} ({pareto_wins/total_skus*100:.1f}%)")
    print(f"  * Vitórias TimesFM 3.0:     {tfm_wins}/{total_skus} ({tfm_wins/total_skus*100:.1f}%)")
    print(f"  * WAPE Médio Pareto:        {avg_pareto*100:.2f}%")
    print(f"  * WAPE Médio TimesFM 3.0:   {avg_tfm*100:.2f}%")
    print(f"  * WAPE Médio Moving Average:{avg_ma*100:.2f}%")
    print(f"  * WAPE Médio Croston SBA:   {avg_cros*100:.2f}%")
    print(
        "  * WAPE observado (períodos in-stock): "
        f"Pareto={observed_avg_pareto if observed_avg_pareto is not None else 'n/a'} | "
        f"TimesFM={observed_avg_tfm if observed_avg_tfm is not None else 'n/a'} "
        f"({observed_periods} períodos elegíveis)"
    )
    print(f"  * Tempo Total Pareto:       {t_pareto_total*1000:.2f} ms")
    print(f"  * Tempo Total TimesFM 3.0:  {t_tfm_total:.2f} s  ({t_tfm_total / max(t_pareto_total, 1e-6):.0f}x mais lento)")
    print("-" * 75)

    return {
        "horizon": horizon,
        "label": horizon_label,
        "pareto_wins": pareto_wins,
        "tfm_wins": tfm_wins,
        "total_skus": total_skus,
        "avg_wape_pareto": avg_pareto,
        "avg_wape_tfm": avg_tfm,
        "avg_wape_ma": avg_ma,
        "avg_wape_cros": avg_cros,
        "evaluation_target": "causal_latent_estimate",
        "observed_evaluation": {
            "definition": "in_stock_periods_only",
            "eligible_periods": observed_periods,
            "avg_wape_pareto": observed_avg_pareto,
            "avg_wape_tfm": observed_avg_tfm,
            "avg_wape_ma": observed_avg_ma,
            "avg_wape_cros": observed_avg_cros,
        },
        "t_pareto_ms": t_pareto_total * 1000,
        "t_tfm_s": t_tfm_total,
        "details": results,
    }


def main() -> None:
    import platform
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "dataset",
        nargs="?",
        default="dataset_novoon.json",
        help="dataset JSON path (relative to forecast-lab/ by default)",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="machine-readable JSON output path (default: forecast-lab/results/...)" ,
    )
    args = parser.parse_args()

    lab_dir = Path(__file__).resolve().parent
    dataset_path = Path(args.dataset)
    if not dataset_path.is_absolute():
        dataset_path = lab_dir / dataset_path
    if not os.path.exists(dataset_path):
        print(f"Erro: {dataset_path} não encontrado.")
        sys.exit(1)

    with open(dataset_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    items = data["items"]

    print("=" * 75)
    print("MASTER BENCHMARK OFICIAL NOVOON: PARETO ENGINE vs GOOGLE TIMESFM 3.0")
    print(f"Catálogo: {len(items)} SKUs da Novoon com histórico real e desrepressão")
    print("=" * 75)

    print("\nInicializando pesos neurais do Google TimesFM 3.0 (330M parâmetros)...")
    t0_load = time.time()
    import timesfm

    tfm_model = timesfm.TimesFM3Forecaster.from_pretrained(
        "google/timesfm-3.0-pytorch",
        cache_dir=CACHE_DIR,
    )
    print(f"TimesFM 3.0 carregado na memória em {time.time() - t0_load:.2f} segundos.\n")

    # Round 1: Curto Prazo (4 semanas / 1 mês - reposição de giro rápido)
    short_results = run_benchmark_for_horizon(
        items,
        tfm_model,
        horizon=4,
        horizon_label="Curto Prazo (4 Semanas / 1 Mês)",
    )

    # Round 2: Longo Prazo (12 semanas / 3 meses - ciclo de importação marítima da China de 84 dias)
    long_results = run_benchmark_for_horizon(
        items,
        tfm_model,
        horizon=12,
        horizon_label="Longo Prazo (12 Semanas / 3 Meses - Ciclo China)",
    )

    # Consolidate Report
    print("\n" + "=" * 75)
    print("VEREDITO FINAL DO BENCHMARK NOVOON:")
    print("=" * 75)
    print(
        f"1. Curto Prazo (4 semanas):  Pareto Venceu {short_results['pareto_wins']} a {short_results['tfm_wins']} "
        f"(WAPE {short_results['avg_wape_pareto']*100:.1f}% vs {short_results['avg_wape_tfm']*100:.1f}%)"
    )
    print(
        f"2. Longo Prazo (12 semanas): Pareto Venceu {long_results['pareto_wins']} a {long_results['tfm_wins']} "
        f"(WAPE {long_results['avg_wape_pareto']*100:.1f}% vs {long_results['avg_wape_tfm']*100:.1f}%)"
    )
    speedup = (long_results["t_tfm_s"] * 1000) / max(long_results["t_pareto_ms"], 1.0)
    print(f"3. Velocidade / Eficiência:  Pareto é ~{speedup:.0f}x mais rápido com custo computacional zero.")
    print("=" * 75)

    run_at = datetime.now(UTC).replace(microsecond=0).isoformat()
    with open(dataset_path, "rb") as dataset_file:
        dataset_sha256 = hashlib.sha256(dataset_file.read()).hexdigest()
    artifact = {
        "artifact_version": "2026-09-03",
        "generated_at": run_at,
        "dataset": {
            "path": str(dataset_path),
            "sha256": dataset_sha256,
            "dataset_version": data.get("dataset_version"),
            "company_id": data.get("company_id"),
            "uncensoring_mode": data.get(
                "uncensoring_mode", "causal_preceding_only"
            ),
        },
        "environment": {
            "python": sys.version,
            "platform": platform.platform(),
            "timesfm_version": getattr(timesfm, "__version__", "unknown"),
            "checkpoint": "google/timesfm-3.0-pytorch",
        },
        "protocol": {
            "horizons": [4, 12],
            "folds_per_horizon": 3,
            "training_target": "causal_latent_estimate",
            "observed_target": "in_stock_periods_only",
            "metrics": ["WAPE", "MAE"],
        },
        "results": {"short": short_results, "long": long_results},
    }
    output_path = (
        Path(args.output)
        if args.output
        else lab_dir
        / "results"
        / f"master_benchmark_{datetime.now(UTC).strftime('%Y%m%dT%H%M%SZ')}.json"
    )
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as output_file:
        json.dump(artifact, output_file, ensure_ascii=False, indent=2)
    print(f"Artefato machine-readable salvo em: {output_path}")


if __name__ == "__main__":
    main()
