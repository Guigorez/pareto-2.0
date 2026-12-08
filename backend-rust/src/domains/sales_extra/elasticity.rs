//! Weekly price elasticity proxy used by the Sales analytics page.
//!
//! This mirrors `AnalyticsService.get_price_elasticity_proxy`: every sale in
//! the tenant/date window contributes, including cancelled or unusual records,
//! and empty weeks remain in the output series.

use axum::{
    Json, Router,
    extract::{Query, State},
    http::HeaderMap,
    routing::get,
};
use chrono::{Datelike, Duration, Local, NaiveDate};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::Row;
use std::{collections::BTreeMap, sync::Arc};

use crate::{AppState, authorized_company};

pub(crate) fn router() -> Router<Arc<AppState>> {
    Router::new().route("/api/v1/sales/analytics/elasticity", get(elasticity))
}

#[derive(Deserialize)]
struct Params {
    end_date: Option<NaiveDate>,
    #[serde(default = "default_weeks")]
    weeks: i32,
}

fn default_weeks() -> i32 {
    8
}

#[derive(Default)]
struct Week {
    revenue: f64,
    orders: i64,
    items: i64,
}

fn python_round(value: f64, digits: i32) -> f64 {
    // Formatting to a fixed number of decimal places uses the float's actual
    // binary value and avoids multiplication making values such as 0.15 appear
    // to be exact halfway cases when Python rounds them to one digit.
    format!("{value:.precision$}", precision = digits as usize)
        .parse()
        .unwrap_or(value)
}

fn percent_change(current: f64, previous: f64) -> f64 {
    if previous == 0.0 {
        0.0
    } else {
        ((current - previous) / previous) * 100.0
    }
}

fn correlation(xs: &[f64], ys: &[f64]) -> f64 {
    if xs.len() < 2 {
        return 0.0;
    }
    let mean_x = xs.iter().sum::<f64>() / xs.len() as f64;
    let mean_y = ys.iter().sum::<f64>() / ys.len() as f64;
    let numerator = xs
        .iter()
        .zip(ys)
        .map(|(x, y)| (x - mean_x) * (y - mean_y))
        .sum::<f64>();
    let variance_x = xs.iter().map(|x| (x - mean_x).powi(2)).sum::<f64>();
    let variance_y = ys.iter().map(|y| (y - mean_y).powi(2)).sum::<f64>();
    if variance_x == 0.0 || variance_y == 0.0 {
        0.0
    } else {
        numerator / (variance_x.sqrt() * variance_y.sqrt())
    }
}

async fn elasticity(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(params): Query<Params>,
) -> Result<Json<Value>, crate::ApiError> {
    let company_id = authorized_company(&headers, &state).await?;
    let end_date = params.end_date.unwrap_or_else(|| Local::now().date_naive());

    // The source computes Monday of the first requested week as:
    // end_date - timedelta(weeks=weeks - 1, days=end_date.weekday()).
    let start_date = end_date
        .checked_sub_signed(Duration::weeks(i64::from(params.weeks) - 1))
        .and_then(|date| {
            date.checked_sub_signed(Duration::days(i64::from(
                end_date.weekday().num_days_from_monday(),
            )))
        })
        .ok_or(crate::ApiError::Internal)?;

    let rows = sqlx::query(
        "SELECT issue_date, total_value::float8 AS total_value, items_count FROM sales WHERE company_id=$1 AND issue_date >= $2 AND issue_date <= $3 ORDER BY issue_date, id",
    )
    .bind(company_id)
    .bind(start_date)
    .bind(end_date)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut weekly: BTreeMap<NaiveDate, Week> = BTreeMap::new();
    for row in rows {
        let issue_date: NaiveDate = row
            .try_get("issue_date")
            .map_err(|_| crate::ApiError::Internal)?;
        let week_start = issue_date
            .checked_sub_signed(Duration::days(i64::from(
                issue_date.weekday().num_days_from_monday(),
            )))
            .ok_or(crate::ApiError::Internal)?;
        let revenue: f64 = row
            .try_get("total_value")
            .map_err(|_| crate::ApiError::Internal)?;
        let items: Option<i32> = row
            .try_get("items_count")
            .map_err(|_| crate::ApiError::Internal)?;
        let data = weekly.entry(week_start).or_default();
        data.revenue += revenue;
        data.orders += 1;
        data.items += i64::from(items.unwrap_or_default());
    }

    let mut series = Vec::new();
    let mut current = start_date;
    while current <= end_date {
        let data = weekly.get(&current);
        let revenue = data.map_or(0.0, |week| week.revenue);
        let orders = data.map_or(0, |week| week.orders);
        let items = data.map_or(0, |week| week.items);
        let avg_ticket = if orders > 0 {
            revenue / orders as f64
        } else {
            0.0
        };
        series.push(json!({
            "week_start": current,
            "revenue": python_round(revenue, 2),
            "orders": orders,
            "items": items,
            "avg_ticket": python_round(avg_ticket, 2),
        }));
        current = current
            .checked_add_signed(Duration::days(7))
            .ok_or(crate::ApiError::Internal)?;
    }

    let mut ticket_change = 0.0;
    let mut volume_change = 0.0;
    if series.len() >= 2 {
        let previous_ticket = series[series.len() - 2]["avg_ticket"]
            .as_f64()
            .unwrap_or(0.0);
        let current_ticket = series[series.len() - 1]["avg_ticket"]
            .as_f64()
            .unwrap_or(0.0);
        let previous_items = series[series.len() - 2]["items"].as_i64().unwrap_or(0) as f64;
        let current_items = series[series.len() - 1]["items"].as_i64().unwrap_or(0) as f64;
        ticket_change = percent_change(current_ticket, previous_ticket);
        volume_change = percent_change(current_items, previous_items);
    }

    let paired: Vec<(f64, f64)> = series
        .iter()
        .filter_map(|point| {
            let ticket = point["avg_ticket"].as_f64()?;
            if ticket > 0.0 {
                Some((ticket, point["items"].as_i64()? as f64))
            } else {
                None
            }
        })
        .collect();
    let ticket_series: Vec<f64> = paired.iter().map(|pair| pair.0).collect();
    let volume_series: Vec<f64> = paired.iter().map(|pair| pair.1).collect();
    let corr = correlation(&ticket_series, &volume_series);
    let interpretation = if corr <= -0.3 {
        "Sensivel a preco"
    } else if corr >= 0.3 {
        "Demanda premium"
    } else {
        "Neutro"
    };

    Ok(Json(json!({
        "series": series,
        "summary": {
            "ticket_change_percent": python_round(ticket_change, 1),
            "volume_change_percent": python_round(volume_change, 1),
            "correlation": python_round(corr, 2),
            "interpretation": interpretation,
        }
    })))
}
