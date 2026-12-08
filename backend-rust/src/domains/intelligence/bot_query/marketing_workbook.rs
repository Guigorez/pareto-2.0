use chrono::{Datelike, NaiveDate};
use rust_xlsxwriter::{
    Color, ConditionalFormatFormula, DataValidation, Format, FormatAlign, Formula, Workbook,
};
use serde_json::Value;
use std::collections::BTreeMap;

use crate::ApiError;

const CURRENCY: &str = "\"R$\" #,##0.00";
const PERCENT: &str = "0.0%";
const WEEKDAYS: [&str; 7] = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];
const WEEKDAYS_FULL: [&str; 7] = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
];
const MONTHS: [&str; 12] = [
    "JANEIRO",
    "FEVEREIRO",
    "MARÇO",
    "ABRIL",
    "MAIO",
    "JUNHO",
    "JULHO",
    "AGOSTO",
    "SETEMBRO",
    "OUTUBRO",
    "NOVEMBRO",
    "DEZEMBRO",
];

#[derive(Clone)]
struct ExportRow {
    raw: Value,
    days: BTreeMap<NaiveDate, Value>,
    spent: f64,
    ads_revenue: f64,
    total_revenue: f64,
    ads_orders: i64,
    orders: i64,
}

impl ExportRow {
    fn title(&self) -> &str {
        self.raw["product_name"]
            .as_str()
            .filter(|s| !s.is_empty())
            .or_else(|| self.raw["group_code"].as_str().filter(|s| !s.is_empty()))
            .or_else(|| self.raw["product_sku"].as_str())
            .unwrap_or("")
    }
    fn channel(&self) -> &str {
        self.raw["marketplace"]
            .as_str()
            .or(self.raw["channel"].as_str())
            .unwrap_or("-")
    }
    fn value(&self, key: &str) -> f64 {
        self.raw[key].as_f64().unwrap_or(0.0)
    }
    fn integer(&self, key: &str) -> i64 {
        self.raw[key].as_i64().unwrap_or(0)
    }
}

fn consolidated(rows: &[Value]) -> Vec<ExportRow> {
    let mut result: Vec<ExportRow> = Vec::new();
    for row in rows {
        let sku = row["product_sku"].as_str().unwrap_or("");
        let group = row["ads_group_id"].as_i64().unwrap_or(0);
        let channel = row["marketplace"]
            .as_str()
            .or(row["channel"].as_str())
            .unwrap_or("GLOBAL");
        let category = row["ads_category"].as_str().unwrap_or("DIARIO");
        let index = result.iter().position(|entry| {
            entry.raw["product_sku"].as_str().unwrap_or("") == sku
                && entry.raw["ads_group_id"].as_i64().unwrap_or(0) == group
                && entry.channel() == channel
                && entry.raw["ads_category"].as_str().unwrap_or("DIARIO") == category
        });
        let idx = index.unwrap_or_else(|| {
            let mut base = row.clone();
            base["weekly_spent"] = Value::from(0.0);
            base["weekly_revenue"] = Value::from(0.0);
            base["weekly_total_sales_revenue"] = Value::from(0.0);
            base["total_orders_with_ads"] = Value::from(0);
            base["total_orders"] = Value::from(0);
            result.push(ExportRow {
                raw: base,
                days: BTreeMap::new(),
                spent: 0.0,
                ads_revenue: 0.0,
                total_revenue: 0.0,
                ads_orders: 0,
                orders: 0,
            });
            result.len() - 1
        });
        let entry = &mut result[idx];
        entry.spent += row["weekly_spent"].as_f64().unwrap_or(0.0);
        entry.ads_revenue += row["weekly_revenue"].as_f64().unwrap_or(0.0);
        entry.total_revenue += row["weekly_total_sales_revenue"].as_f64().unwrap_or(0.0);
        entry.ads_orders += row["total_orders_with_ads"].as_i64().unwrap_or(0);
        entry.orders += row["total_orders"].as_i64().unwrap_or(0);
        if let Some(days) = row["days"].as_array() {
            for day in days {
                if let Some(date) = day["date"]
                    .as_str()
                    .and_then(|s| NaiveDate::parse_from_str(s, "%Y-%m-%d").ok())
                {
                    entry.days.entry(date).or_insert_with(|| day.clone());
                }
            }
        }
    }
    for entry in &mut result {
        entry.spent = entry
            .days
            .values()
            .map(|d| d["spent"].as_f64().unwrap_or(0.0))
            .sum();
        entry.ads_revenue = entry
            .days
            .values()
            .map(|d| d["revenue"].as_f64().unwrap_or(0.0))
            .sum();
        entry.total_revenue = entry
            .days
            .values()
            .map(|d| d["total_sales_revenue"].as_f64().unwrap_or(0.0))
            .sum();
        entry.ads_orders = entry
            .days
            .values()
            .map(|d| d["orders_with_ads"].as_i64().unwrap_or(0))
            .sum();
        entry.orders = entry
            .days
            .values()
            .map(|d| d["total_orders"].as_i64().unwrap_or(0))
            .sum();
        entry.raw["weekly_spent"] = Value::from(round(entry.spent, 2));
        entry.raw["weekly_revenue"] = Value::from(round(entry.ads_revenue, 2));
        entry.raw["weekly_total_sales_revenue"] = Value::from(round(entry.total_revenue, 2));
        entry.raw["total_orders_with_ads"] = Value::from(entry.ads_orders);
        entry.raw["total_orders"] = Value::from(entry.orders);
        entry.raw["weekly_acos"] = if entry.ads_revenue > 0.0 {
            Value::from(round(entry.spent / entry.ads_revenue * 100.0, 1))
        } else {
            Value::Null
        };
        entry.raw["weekly_tacos"] = if entry.total_revenue > 0.0 {
            Value::from(round(entry.spent / entry.total_revenue * 100.0, 1))
        } else {
            Value::Null
        };
    }
    result.sort_by(|a, b| {
        (
            a.title().to_lowercase(),
            a.channel().to_lowercase(),
            a.raw["product_sku"].as_str().unwrap_or("").to_owned(),
        )
            .cmp(&(
                b.title().to_lowercase(),
                b.channel().to_lowercase(),
                b.raw["product_sku"].as_str().unwrap_or("").to_owned(),
            ))
    });
    result
}

fn round(n: f64, digits: i32) -> f64 {
    let p = 10_f64.powi(digits);
    (n * p).round_ties_even() / p
}
fn excel_col(mut col: u32) -> String {
    let mut out = String::new();
    loop {
        let rem = (col % 26) as u8;
        out.insert(0, (b'A' + rem) as char);
        if col < 26 {
            break;
        }
        col = col / 26 - 1;
    }
    out
}
fn write_str(ws: &mut rust_xlsxwriter::Worksheet, r: u32, c: u16, s: &str) -> Result<(), ApiError> {
    ws.write_string(r, c, s).map_err(|_| ApiError::Internal)?;
    Ok(())
}
fn write_num(
    ws: &mut rust_xlsxwriter::Worksheet,
    r: u32,
    c: u16,
    n: f64,
    fmt: Option<&Format>,
) -> Result<(), ApiError> {
    match fmt {
        Some(f) => {
            ws.write_number_with_format(r, c, n, f)
                .map_err(|_| ApiError::Internal)?;
        }
        None => {
            ws.write_number(r, c, n).map_err(|_| ApiError::Internal)?;
        }
    };
    Ok(())
}
fn write_formula(
    ws: &mut rust_xlsxwriter::Worksheet,
    r: u32,
    c: u16,
    f: &str,
    fmt: Option<&Format>,
) -> Result<(), ApiError> {
    match fmt {
        Some(x) => {
            ws.write_formula_with_format(r, c, f, x)
                .map_err(|_| ApiError::Internal)?;
        }
        None => {
            ws.write_formula(r, c, f).map_err(|_| ApiError::Internal)?;
        }
    };
    Ok(())
}
fn day_short(d: NaiveDate) -> String {
    format!(
        "{} {:02}/{:02}",
        WEEKDAYS[d.weekday().num_days_from_sunday() as usize],
        d.day(),
        d.month()
    )
}
fn day_long(d: NaiveDate) -> String {
    format!(
        "{} {:02}/{:02}",
        WEEKDAYS_FULL[d.weekday().num_days_from_sunday() as usize],
        d.day(),
        d.month()
    )
}
fn dates(start: NaiveDate, end: NaiveDate) -> Vec<NaiveDate> {
    let mut out = Vec::new();
    let mut d = start;
    while d <= end && out.len() < 366 {
        out.push(d);
        d += chrono::Duration::days(1);
    }
    out
}
fn label(code: &str) -> &str {
    match code {
        "ML" => "Mercado Livre",
        "SHOPEE" => "Shopee",
        "TIKTOK" => "TikTok",
        "AMAZON" => "Amazon",
        "MAGALU" => "Magalu",
        "SITE" => "Site",
        _ => "Global",
    }
}
fn style(bg: Color, fg: Color, size: f64) -> Format {
    Format::new()
        .set_background_color(bg)
        .set_font_color(fg)
        .set_bold()
        .set_font_size(size)
}
fn currency() -> Format {
    Format::new().set_num_format(CURRENCY)
}
fn percent() -> Format {
    Format::new().set_num_format(PERCENT)
}

pub(super) fn build(
    active_raw: &[Value],
    month_raw: &[Value],
    start: NaiveDate,
    end: NaiveDate,
    month_start: NaiveDate,
    month_end: NaiveDate,
) -> Result<Vec<u8>, ApiError> {
    let active = consolidated(active_raw);
    let month = consolidated(month_raw);
    let period_dates = dates(start, end);
    let month_dates = dates(month_start, month_end);
    let day_options: Vec<String> = period_dates.iter().map(|d| day_long(*d)).collect();
    let mut wb = Workbook::new();
    let dark = style(Color::RGB(0x0F172A), Color::White, 11.0);
    let summary = style(Color::RGB(0xE2E8F0), Color::RGB(0x0F172A), 11.0);
    let selector = style(Color::RGB(0xDBEAFE), Color::RGB(0x1D4ED8), 12.0);
    let title_fmt = Format::new().set_bold().set_font_size(14.0);
    let sub = Format::new().set_bold().set_font_size(9.0);
    let center = Format::new().set_align(FormatAlign::Center);
    let money = currency();
    let pct = percent();
    let end_data_col = excel_col(1 + period_dates.len() as u32 * 7);
    let list_start_row = active.len().max(1) as u32 + 3;
    let list_end_row = list_start_row + day_options.len() as u32 - 1;
    {
        let mut dados = wb.add_worksheet();
        dados.set_name("Dados").map_err(|_| ApiError::Internal)?;
        for (i, text) in day_options.iter().enumerate() {
            write_str(&mut dados, 0, (2 + i * 7) as u16, text)?;
        }
        for (i, text) in day_options.iter().enumerate() {
            write_str(&mut dados, list_start_row + i as u32, 0, text)?;
        }
        for (idx, row) in active.iter().enumerate() {
            let r = idx as u32 + 1;
            write_str(&mut dados, r, 0, row.title())?;
            write_str(&mut dados, r, 1, row.channel())?;
            for (i, date) in period_dates.iter().enumerate() {
                let c = (2 + i * 7) as u16;
                if let Some(d) = row.days.get(date) {
                    write_num(&mut dados, r, c, d["spent"].as_f64().unwrap_or(0.0), None)?;
                    write_num(
                        &mut dados,
                        r,
                        c + 1,
                        d["orders_with_ads"].as_i64().unwrap_or(0) as f64,
                        None,
                    )?;
                    write_num(
                        &mut dados,
                        r,
                        c + 2,
                        d["total_orders"].as_i64().unwrap_or(0) as f64,
                        None,
                    )?;
                    for (off, key) in [(3, "acos"), (4, "tacos")] {
                        if let Some(v) = d[key].as_f64() {
                            write_num(&mut dados, r, c + off, v / 100.0, None)?;
                        } else {
                            write_str(&mut dados, r, c + off, "--")?;
                        }
                    }
                    write_num(
                        &mut dados,
                        r,
                        c + 5,
                        d["revenue"].as_f64().unwrap_or(0.0),
                        None,
                    )?;
                    write_num(
                        &mut dados,
                        r,
                        c + 6,
                        d["total_sales_revenue"].as_f64().unwrap_or(0.0),
                        None,
                    )?;
                } else {
                    for (off, v) in [(0, 0.0), (5, 0.0), (6, 0.0)] {
                        write_num(&mut dados, r, c + off, v, None)?;
                    }
                    for off in [1, 2] {
                        write_num(&mut dados, r, c + off, 0.0, None)?;
                    }
                    for off in [3, 4] {
                        write_str(&mut dados, r, c + off, "--")?;
                    }
                }
            }
        }
    }

    let sheets = ["Geral", "Shopee", "Mercado Livre", "TikTok"];
    for name in sheets {
        let items: Vec<(usize, &ExportRow)> = active
            .iter()
            .enumerate()
            .filter(|(_, row)| match name {
                "Shopee" => row.channel() == "SHOPEE",
                "Mercado Livre" => row.channel() == "ML",
                "TikTok" => row.channel() == "TIKTOK",
                _ => true,
            })
            .collect();
        let ws = wb.add_worksheet();
        ws.set_name(name).map_err(|_| ApiError::Internal)?;
        if name == "Geral" {
            ws.set_active(true);
        }
        match name {
            "Shopee" => {
                ws.set_tab_color(Color::RGB(0xEE4D2D));
            }
            "Mercado Livre" => {
                ws.set_tab_color(Color::RGB(0xFACC15));
            }
            "TikTok" => {
                ws.set_tab_color(Color::RGB(0x111827));
            }
            _ => {}
        }
        if items.is_empty() {
            write_str(ws, 0, 0, "Sem dados para este canal no período.")?;
            ws.set_column_width(0, 40.0)
                .map_err(|_| ApiError::Internal)?;
            continue;
        }
        write_str(ws, 0, 0, "🔽 SELECIONE O DIA:")?;
        ws.write_string_with_format(0, 0, "🔽 SELECIONE O DIA:", &title_fmt)
            .map_err(|_| ApiError::Internal)?;
        if let Some(first) = day_options.first() {
            ws.write_string_with_format(0, 1, first, &selector)
                .map_err(|_| ApiError::Internal)?;
        }
        if !day_options.is_empty() {
            let formula = format!("=Dados!$A${}:$A${}", list_start_row + 1, list_end_row + 1);
            let dv = DataValidation::new()
                .allow_list_formula(Formula::new(&formula))
                .ignore_blank(false)
                .set_error_title("Dia inválido")
                .map_err(|_| ApiError::Internal)?
                .set_error_message("Selecione um dia da lista.")
                .map_err(|_| ApiError::Internal)?;
            ws.add_data_validation(0, 1, 0, 1, &dv)
                .map_err(|_| ApiError::Internal)?;
        }
        let weekly_col = 8;
        let is_week = start.weekday().num_days_from_monday() == 0 && (end - start).num_days() == 6;
        let summary_title = if is_week {
            "📊 RESUMO SEMANAL"
        } else {
            "📊 RESUMO DO PERÍODO"
        };
        ws.write_string_with_format(0, weekly_col, summary_title, &title_fmt)
            .map_err(|_| ApiError::Internal)?;
        let headers = [
            "Produto",
            "Canal",
            "Gasto",
            "Vendas ADS",
            "Vendas Total",
            "ACOS",
            "TACOS",
        ];
        let wh = [
            "Produto",
            "Canal",
            "Gasto Total",
            "Vendas ADS",
            "Vendas Totais",
            "ACOS Médio",
            "TACOS Médio",
        ];
        for (c, h) in headers.iter().enumerate() {
            ws.write_string_with_format(2, c as u16, *h, &dark)
                .map_err(|_| ApiError::Internal)?;
        }
        for (c, h) in wh.iter().enumerate() {
            ws.write_string_with_format(2, (weekly_col as usize + c) as u16, *h, &dark)
                .map_err(|_| ApiError::Internal)?;
        }
        ws.set_column_hidden(49).map_err(|_| ApiError::Internal)?;
        ws.set_column_hidden(50).map_err(|_| ApiError::Internal)?;
        let mut total_spent = 0.0;
        let mut total_ads_orders = 0_i64;
        let mut total_orders = 0_i64;
        let mut total_ads_rev = 0.0;
        let mut total_rev = 0.0;
        for (i, (original, row)) in items.iter().enumerate() {
            let r = 3 + i as u32;
            let title = row.title();
            let channel = row.channel();
            write_str(ws, r, 0, title)?;
            write_str(ws, r, 1, channel)?;
            let match_formula = format!("MATCH($B$1, Dados!$C$1:${}$1, 0)", end_data_col);
            let data_row = original + 2;
            for (col, offset, fmt) in [
                (2, 0, Some(&money)),
                (3, 1, None),
                (4, 2, None),
                (5, 3, Some(&pct)),
                (6, 4, Some(&pct)),
                (49, 5, None),
                (50, 6, None),
            ] {
                let formula = format!(
                    "=OFFSET(Dados!$B{}, 0, {} + {})",
                    data_row, match_formula, offset
                );
                write_formula(ws, r, col, &formula, fmt)?;
            }
            let wc = 8;
            write_str(ws, r, wc as u16, title)?;
            write_str(ws, r, (wc + 1) as u16, channel)?;
            write_num(
                ws,
                r,
                (wc + 2) as u16,
                row.value("weekly_spent"),
                Some(&money),
            )?;
            write_num(
                ws,
                r,
                (wc + 3) as u16,
                row.integer("total_orders_with_ads") as f64,
                None,
            )?;
            write_num(
                ws,
                r,
                (wc + 4) as u16,
                row.integer("total_orders") as f64,
                None,
            )?;
            for (off, key) in [(5, "weekly_acos"), (6, "weekly_tacos")] {
                let v = row.raw[key].as_f64();
                write_str(
                    ws,
                    r,
                    (wc + off) as u16,
                    &v.map(|x| format!("{x:.1}%")).unwrap_or_else(|| "--".into()),
                )?;
            }
            total_spent += row.value("weekly_spent");
            total_ads_orders += row.integer("total_orders_with_ads");
            total_orders += row.integer("total_orders");
            total_ads_rev += row.value("weekly_revenue");
            total_rev += row.value("weekly_total_sales_revenue");
        }
        let sum = 3 + items.len() as u32;
        let green = Format::new()
            .set_background_color(Color::RGB(0x86EFAC))
            .set_font_color(Color::RGB(0x000000));
        let yellow = Format::new()
            .set_background_color(Color::RGB(0xFDE68A))
            .set_font_color(Color::RGB(0x000000));
        let red = Format::new()
            .set_background_color(Color::RGB(0xFCA5A5))
            .set_font_color(Color::RGB(0x000000));
        for (col, letter, low, high) in [(5, "F", 0.05, 0.07), (6, "G", 0.03, 0.05)] {
            let last_data_row = sum - 1;
            for (formula, format) in [
                (
                    format!("=AND(ISNUMBER({letter}4), {letter}4>=0, {letter}4<{low})"),
                    &green,
                ),
                (
                    format!("=AND(ISNUMBER({letter}4), {letter}4>={low}, {letter}4<{high})"),
                    &yellow,
                ),
                (
                    format!("=AND(ISNUMBER({letter}4), {letter}4>={high})"),
                    &red,
                ),
            ] {
                let rule = ConditionalFormatFormula::new()
                    .set_rule(Formula::new(&formula))
                    .set_format(format.clone());
                ws.add_conditional_format(3, col, last_data_row, col, &rule)
                    .map_err(|_| ApiError::Internal)?;
            }
        }
        write_str(ws, sum, 0, "TOTAL DO DIA")?;
        for (col, formula, fmt) in [
            (2, format!("=SUM(C4:C{})", sum), Some(&money)),
            (3, format!("=SUM(D4:D{})", sum), None),
            (4, format!("=SUM(E4:E{})", sum), None),
            (
                5,
                format!(
                    "=IF(SUM(AX4:AX{})>0, SUM(C4:C{})/SUM(AX4:AX{}), \"--\")",
                    sum, sum, sum
                ),
                Some(&pct),
            ),
            (
                6,
                format!(
                    "=IF(SUM(AY4:AY{})>0, SUM(C4:C{})/SUM(AY4:AY{}), \"--\")",
                    sum, sum, sum
                ),
                Some(&pct),
            ),
        ] {
            write_formula(ws, sum, col, &formula, fmt)?;
        }
        let weekly_title = if is_week {
            "TOTAL DA SEMANA"
        } else {
            "TOTAL DO PERÍODO"
        };
        write_str(ws, sum, 8, weekly_title)?;
        write_num(ws, sum, 10, total_spent, Some(&money))?;
        write_num(ws, sum, 11, total_ads_orders as f64, None)?;
        write_num(ws, sum, 12, total_orders as f64, None)?;
        for (col, value) in [
            (
                13,
                if total_ads_rev > 0.0 {
                    format!("{:.1}%", total_spent / total_ads_rev * 100.0)
                } else {
                    "--".into()
                },
            ),
            (
                14,
                if total_rev > 0.0 {
                    format!("{:.1}%", total_spent / total_rev * 100.0)
                } else {
                    "--".into()
                },
            ),
        ] {
            write_str(ws, sum, col, &value)?;
        }
        let det_row = sum + 3;
        let detail = if is_week {
            "📊 DETALHAMENTO DA SEMANA"
        } else {
            "📊 DETALHAMENTO DIÁRIO DO PERÍODO"
        };
        ws.write_string_with_format(det_row, 0, detail, &title_fmt)
            .map_err(|_| ApiError::Internal)?;
        let mut cursor = det_row + 2;
        for chunk in items.chunks(3) {
            if cursor > det_row + 2 {
                cursor += 2;
            }
            write_str(ws, cursor, 0, "Dia")?;
            cursor += 1;
            for (i, (_, row)) in chunk.iter().enumerate() {
                let c = 1 + (i as u16) * 5;
                let head = format!("{} — {}", row.title(), label(row.channel()));
                ws.merge_range(cursor - 1, c, cursor - 1, c + 4, &head, &center)
                    .map_err(|_| ApiError::Internal)?;
            }
            for (i, _) in chunk.iter().enumerate() {
                for (j, h) in ["Gasto", "Vendas por Ads", "Vendas Totais", "ACOS", "TACOS"]
                    .iter()
                    .enumerate()
                {
                    write_str(ws, cursor, 1 + i as u16 * 5 + j as u16, h)?;
                }
            }
            cursor += 1;
            for date in &period_dates {
                write_str(ws, cursor, 0, &day_short(*date))?;
                for (i, (_, row)) in chunk.iter().enumerate() {
                    let c = 1 + i as u16 * 5;
                    if let Some(d) = row.days.get(date) {
                        write_num(
                            ws,
                            cursor,
                            c,
                            d["spent"].as_f64().unwrap_or(0.0),
                            Some(&money),
                        )?;
                        write_num(
                            ws,
                            cursor,
                            c + 1,
                            d["orders_with_ads"].as_i64().unwrap_or(0) as f64,
                            None,
                        )?;
                        write_num(
                            ws,
                            cursor,
                            c + 2,
                            d["total_orders"].as_i64().unwrap_or(0) as f64,
                            None,
                        )?;
                        for (off, key) in [(3, "acos"), (4, "tacos")] {
                            let v = d[key]
                                .as_f64()
                                .map(|v| format!("{v:.1}%"))
                                .unwrap_or_else(|| "--".into());
                            write_str(ws, cursor, c + off, &v)?;
                        }
                    }
                }
                cursor += 1;
            }
        }
        for c in 0..16 {
            ws.set_column_width(c, 16.0)
                .map_err(|_| ApiError::Internal)?;
        }
        ws.set_column_width(0, 28.0)
            .map_err(|_| ApiError::Internal)?;
        ws.set_column_width(8, 28.0)
            .map_err(|_| ApiError::Internal)?;
    }
    build_month_sheets(
        &mut wb,
        &month,
        &month_dates,
        month_start,
        month_end,
        &money,
        &pct,
        &title_fmt,
        &summary,
        &sub,
    )?;
    wb.worksheet_from_name("Dados")
        .map_err(|_| ApiError::Internal)?
        .set_hidden(true);
    wb.save_to_buffer().map_err(|_| ApiError::Internal)
}

fn build_month_sheets(
    wb: &mut Workbook,
    month: &[ExportRow],
    dates: &[NaiveDate],
    month_start: NaiveDate,
    month_end: NaiveDate,
    money: &Format,
    pct: &Format,
    title: &Format,
    summary: &Format,
    sub: &Format,
) -> Result<(), ApiError> {
    let month_label = format!(
        "{} DE {}",
        MONTHS[(month_start.month() - 1) as usize],
        month_start.year()
    );
    let mut channels: Vec<(&str, Vec<&ExportRow>)> = vec![
        ("ML", Vec::new()),
        ("SHOPEE", Vec::new()),
        ("TIKTOK", Vec::new()),
    ];
    for row in month {
        let code = row.channel();
        if let Some((_, items)) = channels.iter_mut().find(|(name, _)| *name == code) {
            items.push(row);
        } else {
            channels.push((code, vec![row]));
        }
    }
    for (sheet_idx, name) in ["Mês - Por Canal", "Mês - Por Produto"].iter().enumerate() {
        let ws = wb.add_worksheet();
        ws.set_name(*name).map_err(|_| ApiError::Internal)?;
        ws.set_tab_color(Color::RGB(if sheet_idx == 0 { 0x2563EB } else { 0x0D9488 }));
        let banner = if sheet_idx == 0 {
            "📊 MÊS ATUAL POR CANAL"
        } else {
            "📊 MÊS ATUAL POR PRODUTO"
        };
        let text = format!(
            "{banner} — {} ({:02}/{:02} a {:02}/{:02})",
            month_label,
            month_start.day(),
            month_start.month(),
            month_end.day(),
            month_end.month()
        );
        ws.write_string_with_format(0, 0, &text, title)
            .map_err(|_| ApiError::Internal)?;
        let mut cursor = 2;
        if sheet_idx == 0 {
            let mut blocks = Vec::new();
            for (code, rows) in &channels {
                let mut days: BTreeMap<NaiveDate, [f64; 5]> = BTreeMap::new();
                let mut totals = [0.0; 5];
                for r in rows {
                    totals[0] += r.spent;
                    totals[1] += r.ads_orders as f64;
                    totals[2] += r.orders as f64;
                    totals[3] += r.ads_revenue;
                    totals[4] += r.total_revenue;
                    for (d, v) in &r.days {
                        let x = days.entry(*d).or_insert([0.0; 5]);
                        x[0] += v["spent"].as_f64().unwrap_or(0.0);
                        x[1] += v["orders_with_ads"].as_i64().unwrap_or(0) as f64;
                        x[2] += v["total_orders"].as_i64().unwrap_or(0) as f64;
                        x[3] += v["revenue"].as_f64().unwrap_or(0.0);
                        x[4] += v["total_sales_revenue"].as_f64().unwrap_or(0.0);
                    }
                }
                blocks.push((label(code).to_string(), code.to_string(), days, totals));
            }
            write_strip(ws, cursor, dates, &blocks, money, pct, summary, sub)?;
        } else if month.is_empty() {
            write_str(ws, 2, 0, "Sem dados no mês atual.")?;
        } else {
            let mut products: BTreeMap<String, Vec<&ExportRow>> = BTreeMap::new();
            for row in month {
                products
                    .entry(row.title().to_owned())
                    .or_default()
                    .push(row);
            }
            for (product, rows) in products {
                let mut sorted = rows;
                sorted.sort_by_key(|r| match r.channel() {
                    "SHOPEE" => 0,
                    "TIKTOK" => 1,
                    "ML" => 2,
                    _ => 99,
                });
                let mut blocks = Vec::new();
                for r in sorted {
                    let mut days = BTreeMap::new();
                    for (d, v) in &r.days {
                        let mut item = [0.0; 5];
                        item[0] = v["spent"].as_f64().unwrap_or(0.0);
                        item[1] = v["orders_with_ads"].as_i64().unwrap_or(0) as f64;
                        item[2] = v["total_orders"].as_i64().unwrap_or(0) as f64;
                        item[3] = v["revenue"].as_f64().unwrap_or(0.0);
                        item[4] = v["total_sales_revenue"].as_f64().unwrap_or(0.0);
                        days.insert(*d, item);
                    }
                    blocks.push((
                        format!("{} — {}", product, label(r.channel())),
                        r.channel().to_owned(),
                        days,
                        [
                            r.spent,
                            r.ads_orders as f64,
                            r.orders as f64,
                            r.ads_revenue,
                            r.total_revenue,
                        ],
                    ));
                }
                cursor = write_strip(ws, cursor, dates, &blocks, money, pct, summary, sub)? + 2;
            }
        }
        for c in 0..16 {
            ws.set_column_width(c, 16.0)
                .map_err(|_| ApiError::Internal)?;
        }
        ws.set_column_width(0, 22.0)
            .map_err(|_| ApiError::Internal)?;
    }
    Ok(())
}

fn write_strip(
    ws: &mut rust_xlsxwriter::Worksheet,
    start: u32,
    dates: &[NaiveDate],
    blocks: &[(String, String, BTreeMap<NaiveDate, [f64; 5]>, [f64; 5])],
    money: &Format,
    pct: &Format,
    summary: &Format,
    sub: &Format,
) -> Result<u32, ApiError> {
    let mut r = start;
    write_str(ws, r, 0, "Dia")?;
    for (i, (header, _, _, _)) in blocks.iter().enumerate() {
        let c = 1 + i as u16 * 5;
        ws.merge_range(r, c, r, c + 4, header, summary)
            .map_err(|_| ApiError::Internal)?;
    }
    r += 1;
    for (i, _) in blocks.iter().enumerate() {
        for (j, h) in ["Gasto", "Vendas por Ads", "Vendas Totais", "ACOS", "TACOS"]
            .iter()
            .enumerate()
        {
            ws.write_string_with_format(r, 1 + i as u16 * 5 + j as u16, *h, sub)
                .map_err(|_| ApiError::Internal)?;
        }
    }
    r += 1;
    let data_start = r;
    for (idx, d) in dates.iter().enumerate() {
        write_str(ws, r, 0, &day_short(*d))?;
        for (i, (_, _, days, _)) in blocks.iter().enumerate() {
            let c = 1 + i as u16 * 5;
            let v = days.get(d).copied().unwrap_or([0.0; 5]);
            write_num(ws, r, c, v[0], Some(money))?;
            write_num(ws, r, c + 1, v[1], None)?;
            write_num(ws, r, c + 2, v[2], None)?;
            for (off, denom) in [(3, v[3]), (4, v[4])] {
                if denom > 0.0 {
                    write_num(ws, r, c + off, v[0] / denom, Some(pct))?;
                } else {
                    write_str(ws, r, c + off, "--")?;
                }
            }
        }
        let _ = idx;
        r += 1;
    }
    let data_end = r - 1;
    write_str(ws, r, 0, "TOTAL DO MÊS")?;
    for (i, (_, _, _, totals)) in blocks.iter().enumerate() {
        let c = 1 + i as u16 * 5;
        let col = excel_col(c as u32);
        let ads = excel_col(c as u32 + 1);
        let orders = excel_col(c as u32 + 2);
        write_formula(
            ws,
            r,
            c,
            &format!("=SUM({col}{}:{col}{})", data_start + 1, data_end + 1),
            Some(money),
        )?;
        write_formula(
            ws,
            r,
            c + 1,
            &format!("=SUM({ads}{}:{ads}{})", data_start + 1, data_end + 1),
            None,
        )?;
        write_formula(
            ws,
            r,
            c + 2,
            &format!("=SUM({orders}{}:{orders}{})", data_start + 1, data_end + 1),
            None,
        )?;
        if totals[3] > 0.0 {
            write_num(ws, r, c + 3, totals[0] / totals[3], Some(pct))?;
        } else {
            write_str(ws, r, c + 3, "--")?;
        }
        if totals[4] > 0.0 {
            write_num(ws, r, c + 4, totals[0] / totals[4], Some(pct))?;
        } else {
            write_str(ws, r, c + 4, "--")?;
        }
    }
    Ok(r + 1)
}
