//! Expanding-window rolling-origin backtests matching Python's forecasting contract.

use serde_json::{json, Value};

use super::engine::{self, ForecastInput};

pub(super) fn rolling_backtest(
    provider: &str,
    values: &[f64],
    horizon: usize,
    min_train_size: usize,
    step: usize,
    quantiles: &[f64],
    series_id: &str,
    frequency: &str,
) -> Result<Value, String> {
    if values.is_empty() || values.iter().any(|value| value.is_infinite()) {
        return Err("values must be non-empty and contain no infinite values".into());
    }
    if horizon == 0 {
        return Err("horizon must be a positive integer".into());
    }
    if step == 0 {
        return Err("step must be a positive integer".into());
    }
    if min_train_size == 0 {
        return Err("min_train_size must be greater than zero".into());
    }
    let required = min_train_size.saturating_add(horizon);
    if values.len() < required {
        return Err(format!(
            "not enough observations for one backtest fold: need at least {required}, received {}",
            values.len()
        ));
    }

    let mut folds = Vec::new();
    let last_origin = values.len() - horizon;
    let mut origin = min_train_size;
    while origin <= last_origin {
        let train = &values[..origin];
        let output = engine::forecast(
            provider,
            ForecastInput {
                history: train,
                horizon,
                quantiles,
                frequency,
                seasonal_period: None,
            },
        )?;
        let actual = &values[origin..origin + horizon];
        let metrics = evaluate(
            actual,
            &output.point,
            &output.quantile_rows,
            quantiles,
            train,
        );
        let forecast = json!({
            "provider": provider,
            "model_version": "1.0.0",
            "series_id": series_id,
            "horizon": horizon,
            "point_forecast": output.point,
            "quantiles": super::quantile_map(quantiles, &output.quantile_rows),
            "metadata": output.metadata,
        });
        folds.push(json!({
            "origin": origin,
            "actual": actual,
            "forecast": forecast,
            "metrics": metrics,
        }));
        origin = match origin.checked_add(step) {
            Some(next) => next,
            None => break,
        };
    }
    if folds.is_empty() {
        return Err("backtest configuration produced no folds".into());
    }

    let metric_names = ["bias", "mase", "p10_p90_coverage", "pinball_loss", "wape"];
    let mut aggregate = serde_json::Map::new();
    for name in metric_names {
        let values = folds
            .iter()
            .filter_map(|fold| fold["metrics"][name].as_f64())
            .collect::<Vec<_>>();
        let mean = (!values.is_empty()).then(|| values.iter().sum::<f64>() / values.len() as f64);
        aggregate.insert(name.into(), json!(mean));
    }
    Ok(json!({
        "provider": provider,
        "horizon": horizon,
        "fold_count": folds.len(),
        "aggregate_metrics": Value::Object(aggregate),
        "folds": folds,
    }))
}

fn evaluate(
    actual: &[f64],
    point: &[f64],
    quantile_rows: &[Vec<f64>],
    levels: &[f64],
    insample: &[f64],
) -> Value {
    let denominator = actual.iter().map(|value| value.abs()).sum::<f64>();
    let absolute_error = actual
        .iter()
        .zip(point)
        .map(|(observed, predicted)| (observed - predicted).abs())
        .sum::<f64>();
    let signed_error = actual
        .iter()
        .zip(point)
        .map(|(observed, predicted)| predicted - observed)
        .sum::<f64>();
    let wape = (denominator > 1e-12).then_some(absolute_error / denominator);
    let bias = (denominator > 1e-12).then_some(signed_error / denominator);
    let scale = if insample.len() > 1 {
        insample
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).abs())
            .sum::<f64>()
            / (insample.len() - 1) as f64
    } else {
        0.0
    };
    let mean_error = absolute_error / actual.len() as f64;
    let mase = if insample.len() <= 1 {
        None
    } else if scale <= 1e-12 {
        (mean_error <= 1e-12).then_some(0.0)
    } else {
        Some(mean_error / scale)
    };

    let pinball_loss = if actual.is_empty() || levels.is_empty() {
        None
    } else {
        let loss = actual
            .iter()
            .zip(quantile_rows)
            .flat_map(|(observed, row)| {
                row.iter().zip(levels).map(move |(predicted, level)| {
                    let error = observed - predicted;
                    (level * error).max((level - 1.0) * error)
                })
            })
            .sum::<f64>();
        Some(loss / (actual.len() * levels.len()) as f64)
    };
    let lower = levels.iter().position(|level| (*level - 0.1).abs() < 1e-12);
    let upper = levels.iter().position(|level| (*level - 0.9).abs() < 1e-12);
    let coverage = lower.zip(upper).map(|(lower, upper)| {
        actual
            .iter()
            .zip(quantile_rows)
            .filter(|(observed, row)| **observed >= row[lower] && **observed <= row[upper])
            .count() as f64
            / actual.len() as f64
    });
    json!({
        "wape": wape,
        "mase": mase,
        "bias": bias,
        "pinball_loss": pinball_loss,
        "p10_p90_coverage": coverage,
    })
}
