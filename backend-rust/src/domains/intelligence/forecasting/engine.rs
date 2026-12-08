//! Dependency-free local forecasting providers ported from Python.

use serde_json::{json, Value};

pub(super) struct ForecastInput<'a> {
    pub history: &'a [f64],
    pub horizon: usize,
    pub quantiles: &'a [f64],
    pub frequency: &'a str,
    pub seasonal_period: Option<usize>,
}

pub(super) struct ForecastOutput {
    pub point: Vec<f64>,
    pub quantile_rows: Vec<Vec<f64>>,
    pub metadata: Value,
}

pub(super) fn forecast(provider: &str, input: ForecastInput<'_>) -> Result<ForecastOutput, String> {
    let history = input.history;
    if history.is_empty() {
        return Err("target must contain at least one finite observation".into());
    }
    let (base, residuals, metadata) = match provider {
        "moving_average" => {
            let window = 4usize;
            let effective = window.min(history.len());
            let value = history[history.len() - effective..].iter().sum::<f64>() / effective as f64;
            let base = vec![value; input.horizon];
            let residuals = (1..history.len())
                .map(|i| {
                    let from = i.saturating_sub(window);
                    let mean = history[from..i].iter().sum::<f64>() / (i - from) as f64;
                    history[i] - mean
                })
                .collect::<Vec<_>>();
            (
                base,
                residuals,
                json!({"history_length":history.len(),"window":window,"effective_window":effective}),
            )
        }
        "seasonal_naive" => {
            let inferred = input
                .seasonal_period
                .unwrap_or_else(|| match input.frequency {
                    "D" => 7,
                    "W" if history.len() >= 104 => 52,
                    "W" if history.len() >= 26 => 13,
                    "W" if history.len() >= 8 => 4,
                    "W" => 4.min(history.len()).max(1),
                    "M" if history.len() >= 24 => 12,
                    "M" => 3.min(history.len()).max(1),
                    _ => 7,
                });
            let period = inferred.min(history.len()).max(1);
            let pattern = &history[history.len() - period..];
            let base = (0..input.horizon).map(|i| pattern[i % period]).collect();
            let residuals = if history.len() > period {
                (period..history.len())
                    .map(|i| history[i] - history[i - period])
                    .collect()
            } else {
                Vec::new()
            };
            (
                base,
                residuals,
                json!({"history_length":history.len(),"seasonal_periods":inferred,"effective_period":period}),
            )
        }
        "croston_sba" => {
            let alpha = 0.1;
            let clean = history.iter().map(|v| v.max(0.0)).collect::<Vec<_>>();
            let positives = clean
                .iter()
                .enumerate()
                .filter(|(_, value)| **value > 0.0)
                .collect::<Vec<_>>();
            let negative_count = history.iter().filter(|v| **v < 0.0).count();
            if positives.is_empty() {
                (
                    vec![0.0; input.horizon],
                    clean.clone(),
                    json!({"history_length":history.len(),"alpha":alpha,"fit_status":"no_positive_demand","positive_periods":0,"negative_values_clamped":negative_count}),
                )
            } else {
                let (first, first_value) = positives[0];
                let mut size = *first_value;
                let mut interval = (first + 1) as f64;
                let mut last = first;
                let mut fitted = vec![0.0; clean.len()];
                for i in first + 1..clean.len() {
                    fitted[i] = (1.0 - alpha / 2.0) * size / interval;
                    let observed = clean[i];
                    if observed > 0.0 {
                        let gap = (i - last) as f64;
                        size += alpha * (observed - size);
                        interval += alpha * (gap - interval);
                        last = i;
                    }
                }
                let level = (1.0 - alpha / 2.0) * size / interval.max(1e-12);
                let residuals = clean[first + 1..]
                    .iter()
                    .enumerate()
                    .map(|(offset, v)| v - fitted[first + 1 + offset])
                    .collect();
                (
                    vec![level.max(0.0); input.horizon],
                    residuals,
                    json!({"history_length":history.len(),"alpha":alpha,"fit_status":"fitted","positive_periods":positives.len(),"negative_values_clamped":negative_count,"last_positive_period":last,"estimated_demand_size":size,"estimated_interval":interval}),
                )
            }
        }
        _ => {
            return Err(format!(
                "forecast provider {provider:?} is unavailable in this Rust runtime"
            ))
        }
    };

    let offsets = residual_offsets(&residuals, input.quantiles, history);
    let point = base.iter().map(|value| value.max(0.0)).collect::<Vec<_>>();
    let quantile_rows = base
        .iter()
        .map(|value| {
            offsets
                .iter()
                .map(|offset| (value + offset).max(0.0))
                .collect()
        })
        .collect();
    Ok(ForecastOutput {
        point,
        quantile_rows,
        metadata,
    })
}

fn residual_offsets(residuals: &[f64], levels: &[f64], history: &[f64]) -> Vec<f64> {
    let mut finite = residuals
        .iter()
        .copied()
        .filter(|v| v.is_finite())
        .collect::<Vec<_>>();
    finite.sort_by(f64::total_cmp);
    let scale = if history.len() <= 1 {
        history[0].abs() * 0.2
    } else {
        let mean = history.iter().sum::<f64>() / history.len() as f64;
        let std =
            (history.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / history.len() as f64).sqrt();
        if std > 1e-9 {
            std
        } else {
            history.iter().map(|v| v.abs()).sum::<f64>() / history.len() as f64 * 0.1
        }
    };
    let mut values = levels
        .iter()
        .map(|level| {
            if finite.len() >= 2 {
                let h = (finite.len() - 1) as f64 * level;
                let lo = h.floor() as usize;
                let hi = h.ceil() as usize;
                finite[lo] + (finite[hi] - finite[lo]) * (h - lo as f64)
            } else {
                normal_z(*level) * scale
            }
        })
        .collect::<Vec<_>>();
    for i in 1..values.len() {
        values[i] = values[i].max(values[i - 1]);
    }
    values
}

fn normal_z(level: f64) -> f64 {
    // Keep the Python provider contract: custom levels use a zero offset when
    // residuals are insufficient for an empirical distribution.
    for (q, z) in [
        (0.1, -1.2815515655446004),
        (0.2, -0.8416212335729143),
        (0.3, -0.5244005127080409),
        (0.4, -0.2533471031357997),
        (0.5, 0.0),
        (0.6, 0.2533471031357997),
        (0.7, 0.5244005127080409),
        (0.8, 0.8416212335729143),
        (0.9, 1.2815515655446004),
    ] {
        if (level - q).abs() < 1e-12 {
            return z;
        }
    }
    0.0
}
