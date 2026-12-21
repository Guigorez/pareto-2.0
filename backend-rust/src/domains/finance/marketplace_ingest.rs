//! Marketplace upload ingestion for Shopee and Mercado Livre exports.

use axum::{
    extract::{DefaultBodyLimit, Multipart, Path, State},
    http::HeaderMap,
    routing::{delete, post},
    Json, Router,
};
use chrono::{Datelike, NaiveDate};
use quick_xml::{events::Event, Reader as XmlReader};
use rust_decimal::prelude::ToPrimitive;
use rust_decimal::Decimal;
use serde_json::{json, Value};
use std::{
    collections::BTreeMap,
    io::{Cursor, Read},
    path::Path as FsPath,
    sync::Arc,
};
use zip::ZipArchive;

use super::{company, require_capability, ApiResult, FinanceError};
use crate::AppState;

const MAX_SIZE: usize = 20 * 1024 * 1024;
const MAX_XLSX_UNCOMPRESSED: u64 = 64 * 1024 * 1024;
const MAX_XLSX_ENTRY: u64 = 32 * 1024 * 1024;
const MAX_XLSX_ENTRIES: usize = 2_048;
const MAX_XLSX_ROWS: usize = 20_000;
const MAX_XLSX_COLUMNS: usize = 256;
const MAX_XLSX_CELLS: usize = 200_000;
const SHOPEE_DATE_HEADERS: &[&str] = &[
    "Hora do pagamento do pedido",
    "Data de criação do pedido",
    "Data do pedido",
    "Order Paid Time",
    "Order Creation Time",
];
const MONTHS: [&str; 12] = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
];

#[derive(Clone, Debug)]
struct Record {
    marketplace: String,
    order_id: Option<String>,
    product_name: Option<String>,
    sku: Option<String>,
    faturamento: Decimal,
    frete: Decimal,
    comissoes: Decimal,
    lucro_liquido: Decimal,
    count: i32,
    day: Option<i32>,
    month: Option<String>,
    year: Option<i32>,
    company_tag: String,
}

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(
            "/api/v1/finance/marketplace/upload/:marketplace",
            post(upload),
        )
        .route(
            "/api/v1/finance/marketplace/uploads/:upload_id",
            delete(delete_upload),
        )
        .layer(DefaultBodyLimit::max(MAX_SIZE + 128 * 1024))
}

async fn upload(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(marketplace): Path<String>,
    multipart: Multipart,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    require_capability(&headers, &state, company_id, "finance.marketplace_manage").await?;
    if !matches!(marketplace.as_str(), "shopee" | "mercado_livre" | "auto") {
        return Err(FinanceError::BadRequest(
            "Formatos Rust disponíveis: CSV ou XLSX da Shopee ou do Mercado Livre (ou auto)."
                .into(),
        ));
    }
    let (filename, bytes) = receive_file(multipart).await?;
    let ext = FsPath::new(&filename)
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if ext != "csv" && ext != "xlsx" {
        return Err(FinanceError::BadRequest(format!(
            "Formato não interpretado no Rust: '.{ext}'. Use CSV ou XLSX da Shopee ou do Mercado Livre."
        )));
    }

    let (parsed_marketplace, parsed) = if ext == "xlsx" {
        parse_marketplace_xlsx(&bytes, &marketplace)?
    } else {
        parse_marketplace_csv(&bytes, &marketplace)?
    };
    let (slug, company_name) = sqlx::query_as::<_, (String, String)>(
        "SELECT slug,name FROM companies WHERE id=$1 AND is_active=TRUE",
    )
    .bind(company_id)
    .fetch_optional(&state.db)
    .await
    .map_err(|_| FinanceError::Internal)?
    .ok_or(FinanceError::Forbidden)?;
    let records = parsed
        .into_iter()
        .map(|raw| make_record(raw, &slug, &company_name))
        .collect::<Vec<_>>();
    if records.is_empty() {
        return Err(FinanceError::BadRequest(
            "O arquivo não possui linhas válidas após remover cancelamentos e devoluções.".into(),
        ));
    }

    let totals = totals(&records);
    let segregation = segregation(&records);
    let mut tx = state.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let (upload_id, created_at): (i32, chrono::NaiveDateTime) = sqlx::query_as(
        "INSERT INTO marketplace_sales_uploads(company_id,marketplace,original_filename,total_records,total_faturamento,total_frete,total_comissoes,total_lucro_liquido,segregation_summary,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'processed',timezone('UTC',now())) RETURNING id,created_at",
    )
    .bind(company_id)
    .bind(&parsed_marketplace)
    .bind(&filename)
    .bind(records.len() as i32)
    .bind(totals.0)
    .bind(totals.1)
    .bind(totals.2)
    .bind(totals.3)
    .bind(serde_json::to_string(&segregation).map_err(|_| FinanceError::Internal)?)
    .fetch_one(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?;

    for record in &records {
        sqlx::query(
            "INSERT INTO marketplace_sales_records(upload_id,company_id,marketplace,order_id,product_name,sku,faturamento,frete,comissoes,lucro_liquido,contagem_pedidos,dia,mes,ano,empresa_tag,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,timezone('UTC',now()))",
        )
        .bind(upload_id)
        .bind(company_id)
        .bind(&parsed_marketplace)
        .bind(&record.order_id)
        .bind(&record.product_name)
        .bind(&record.sku)
        .bind(record.faturamento)
        .bind(record.frete)
        .bind(record.comissoes)
        .bind(record.lucro_liquido)
        .bind(record.count)
        .bind(record.day)
        .bind(&record.month)
        .bind(record.year)
        .bind(&record.company_tag)
        .execute(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
    }
    tx.commit().await.map_err(|_| FinanceError::Internal)?;

    let response_records = records.iter().map(record_json).collect::<Vec<_>>();
    let created_at = created_at.format("%Y-%m-%dT%H:%M:%S%.f").to_string();
    let marketplace_label = marketplace_label(&parsed_marketplace);
    Ok(Json(json!({
        "upload_id": upload_id,
        "marketplace": parsed_marketplace,
        "marketplace_label": marketplace_label,
        "original_filename": filename,
        "total_records": records.len(),
        "total_faturamento": totals.0,
        "total_frete": totals.1,
        "total_comissoes": totals.2,
        "total_lucro_liquido": totals.3,
        "segregation": segregation,
        "records": response_records,
        "created_at": created_at,
    })))
}

async fn delete_upload(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Path(upload_id): Path<i64>,
) -> ApiResult<Json<Value>> {
    let company_id = company(&headers, &state).await?;
    require_capability(&headers, &state, company_id, "finance.marketplace_manage").await?;
    let mut tx = state.db.begin().await.map_err(|_| FinanceError::Internal)?;
    let filename: Option<String> = sqlx::query_scalar(
        "SELECT original_filename FROM marketplace_sales_uploads WHERE id=$1 AND company_id=$2 FOR UPDATE",
    )
    .bind(upload_id)
    .bind(company_id)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|_| FinanceError::Internal)?;
    let _filename = filename.ok_or(FinanceError::NotFound)?;
    sqlx::query("DELETE FROM marketplace_sales_records WHERE upload_id=$1 AND company_id=$2")
        .bind(upload_id)
        .bind(company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
    sqlx::query("DELETE FROM marketplace_sales_uploads WHERE id=$1 AND company_id=$2")
        .bind(upload_id)
        .bind(company_id)
        .execute(&mut *tx)
        .await
        .map_err(|_| FinanceError::Internal)?;
    tx.commit().await.map_err(|_| FinanceError::Internal)?;
    Ok(Json(json!({"message":"Upload removido com sucesso."})))
}

async fn receive_file(mut multipart: Multipart) -> ApiResult<(String, Vec<u8>)> {
    while let Some(mut field) = multipart
        .next_field()
        .await
        .map_err(|_| FinanceError::BadRequest("multipart inválido".into()))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let filename = field
            .file_name()
            .and_then(|v| FsPath::new(v).file_name())
            .and_then(|v| v.to_str())
            .filter(|v| !v.trim().is_empty())
            .unwrap_or("upload")
            .to_owned();
        let mut bytes = Vec::new();
        while let Some(chunk) = field
            .chunk()
            .await
            .map_err(|_| FinanceError::BadRequest("upload inválido".into()))?
        {
            if bytes.len().saturating_add(chunk.len()) > MAX_SIZE {
                return Err(FinanceError::BadRequest(
                    "Arquivo muito grande. Máximo: 20 MB".into(),
                ));
            }
            bytes.extend_from_slice(&chunk);
        }
        if bytes.is_empty() {
            return Err(FinanceError::BadRequest("Arquivo vazio.".into()));
        }
        return Ok((filename, bytes));
    }
    Err(FinanceError::BadRequest("file field is required".into()))
}

fn read_xlsx_rows(bytes: &[u8]) -> ApiResult<Vec<Vec<String>>> {
    let mut archive = ZipArchive::new(Cursor::new(bytes))
        .map_err(|_| xlsx_error("arquivo XLSX inválido ou corrompido"))?;
    if archive.len() > MAX_XLSX_ENTRIES {
        return Err(xlsx_error("arquivo XLSX possui entradas demais"));
    }
    let mut expanded = 0u64;
    for index in 0..archive.len() {
        let entry = archive
            .by_index(index)
            .map_err(|_| xlsx_error("arquivo XLSX inválido"))?;
        if entry.encrypted() || entry.size() > MAX_XLSX_ENTRY {
            return Err(xlsx_error("conteúdo XLSX excede o limite permitido"));
        }
        expanded = expanded.saturating_add(entry.size());
        if expanded > MAX_XLSX_UNCOMPRESSED {
            return Err(xlsx_error("conteúdo XLSX descompactado excede 64 MB"));
        }
    }

    let workbook = read_xlsx_entry(&mut archive, "xl/workbook.xml")?;
    let relationships = read_xlsx_entry(&mut archive, "xl/_rels/workbook.xml.rels")?;
    let first_sheet_id = first_sheet_relationship(&workbook)?;
    let sheet_path = relationship_target(&relationships, &first_sheet_id)?;
    let shared_strings = if archive
        .file_names()
        .any(|name| name == "xl/sharedStrings.xml")
    {
        parse_shared_strings(&read_xlsx_entry(&mut archive, "xl/sharedStrings.xml")?)?
    } else {
        Vec::new()
    };
    parse_worksheet(
        &read_xlsx_entry(&mut archive, &sheet_path)?,
        &shared_strings,
    )
}

/// Reads an upload as delimited text or the first XLSX worksheet using the
/// same ZIP, expansion, row and cell limits as marketplace ingestion.
pub(crate) fn read_tabular_rows(filename: &str, bytes: &[u8]) -> Result<Vec<Vec<String>>, String> {
    if bytes.is_empty() {
        return Err("Arquivo vazio.".into());
    }
    if bytes.len() > MAX_SIZE {
        return Err("Arquivo muito grande. Máximo: 20 MB".into());
    }
    let xlsx = filename.to_ascii_lowercase().ends_with(".xlsx") || bytes.starts_with(b"PK\x03\x04");
    let rows = if xlsx {
        read_xlsx_rows(bytes).map_err(|e| match e {
            FinanceError::BadRequest(s) => s,
            _ => "Falha ao ler arquivo XLSX.".into(),
        })?
    } else {
        let text = decode_csv(bytes).map_err(|e| match e {
            FinanceError::BadRequest(s) => s,
            _ => "Falha ao decodificar CSV.".into(),
        })?;
        let mut scores = [(',', 0usize), (';', 0), ('|', 0), ('\t', 0)];
        for line in text.lines().filter(|l| !l.trim().is_empty()).take(20) {
            for (delimiter, score) in &mut scores {
                *score += line.matches(*delimiter).count();
            }
        }
        let delimiter = scores
            .into_iter()
            .max_by_key(|(_, n)| *n)
            .filter(|(_, n)| *n > 0)
            .map(|(d, _)| d)
            .unwrap_or(',');
        csv_rows(&text, delimiter).map_err(|e| match e {
            FinanceError::BadRequest(s) => s,
            _ => "Falha ao ler CSV.".into(),
        })?
    };
    if rows.len() > MAX_XLSX_ROWS
        || rows.iter().any(|r| r.len() > MAX_XLSX_COLUMNS)
        || rows.iter().map(Vec::len).sum::<usize>() > MAX_XLSX_CELLS
    {
        return Err("Arquivo excede o limite de linhas ou células.".into());
    }
    Ok(rows
        .into_iter()
        .map(|row| {
            row.into_iter()
                .map(|cell| cell.trim().to_owned())
                .collect::<Vec<_>>()
        })
        .filter(|row| row.iter().any(|v| !v.is_empty()))
        .collect())
}

fn parse_marketplace_xlsx(bytes: &[u8], requested: &str) -> ApiResult<(String, Vec<RawRecord>)> {
    let mut rows = read_xlsx_rows(bytes)?;
    if requested == "shopee"
        || (requested == "auto" && rows.first().is_some_and(|row| is_shopee_header(row)))
    {
        if let Some(column) = rows.first().and_then(|header| shopee_date_column(header)) {
            normalize_excel_dates(&mut rows[1..], column);
        }
        return Ok(("shopee".to_owned(), parse_shopee_rows(&rows)?));
    }
    normalize_ml_excel_dates(&mut rows);
    Ok(("mercado_livre".to_owned(), parse_mercado_livre_rows(rows)?))
}

fn normalize_ml_excel_dates(rows: &mut [Vec<String>]) {
    let Some((header_row, date_column)) =
        rows.iter()
            .take(20)
            .enumerate()
            .find_map(|(row_index, row)| {
                let header = row.iter().position(|value| {
                    ["Data de venda", "Data da venda"]
                        .iter()
                        .any(|alias| value.trim().eq_ignore_ascii_case(alias))
                });
                let has_ml_headers = row.iter().any(|value| {
                    value
                        .trim()
                        .eq_ignore_ascii_case("Receita por produtos (BRL)")
                });
                (has_ml_headers)
                    .then_some(header)
                    .flatten()
                    .map(|column| (row_index, column))
            })
    else {
        return;
    };
    normalize_excel_dates(&mut rows[header_row + 1..], date_column);
}

fn normalize_excel_dates(rows: &mut [Vec<String>], date_column: usize) {
    for row in rows {
        let Some(value) = row.get_mut(date_column) else {
            continue;
        };
        let Ok(serial) = value.parse::<f64>() else {
            continue;
        };
        if serial.is_finite() && serial >= 0.0 && serial <= 2_958_465.0 {
            let days = serial.floor() as i64;
            if let Some(date) = NaiveDate::from_ymd_opt(1899, 12, 30)
                .and_then(|origin| origin.checked_add_signed(chrono::Duration::days(days)))
            {
                *value = date.format("%Y-%m-%d").to_string();
            }
        }
    }
}

fn xlsx_error(message: &str) -> FinanceError {
    FinanceError::BadRequest(format!("XLSX: {message}."))
}

fn read_xlsx_entry(archive: &mut ZipArchive<Cursor<&[u8]>>, name: &str) -> ApiResult<String> {
    let entry = archive
        .by_name(name)
        .map_err(|_| xlsx_error("estrutura de planilha incompleta"))?;
    if entry.encrypted() || entry.size() > MAX_XLSX_ENTRY {
        return Err(xlsx_error("entrada excede 32 MB"));
    }
    let mut bytes = Vec::with_capacity(entry.size() as usize);
    entry
        .take(MAX_XLSX_ENTRY + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| xlsx_error("não foi possível descompactar a planilha"))?;
    if bytes.len() as u64 > MAX_XLSX_ENTRY {
        return Err(xlsx_error("entrada excede 32 MB"));
    }
    String::from_utf8(bytes).map_err(|_| xlsx_error("XML não está em UTF-8"))
}

fn first_sheet_relationship(xml: &str) -> ApiResult<String> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) | Ok(Event::Empty(event))
                if local_name(event.name().as_ref()) == b"sheet" =>
            {
                return xml_attribute(&event, b"id", reader.decoder())?
                    .ok_or_else(|| xlsx_error("primeira aba sem relacionamento"));
            }
            Ok(Event::Eof) => return Err(xlsx_error("workbook sem abas")),
            Err(_) => return Err(xlsx_error("workbook.xml inválido")),
            _ => {}
        }
        buffer.clear();
    }
}

fn relationship_target(xml: &str, id: &str) -> ApiResult<String> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) | Ok(Event::Empty(event))
                if local_name(event.name().as_ref()) == b"Relationship" =>
            {
                let relationship_id = xml_attribute(&event, b"Id", reader.decoder())?;
                if relationship_id.as_deref() == Some(id) {
                    let target = xml_attribute(&event, b"Target", reader.decoder())?
                        .ok_or_else(|| xlsx_error("relacionamento da aba sem destino"))?;
                    let path = normalize_sheet_path(&target)?;
                    return Ok(path);
                }
            }
            Ok(Event::Eof) => return Err(xlsx_error("relacionamento da primeira aba ausente")),
            Err(_) => return Err(xlsx_error("workbook.xml.rels inválido")),
            _ => {}
        }
        buffer.clear();
    }
}

fn normalize_sheet_path(target: &str) -> ApiResult<String> {
    let target = target.replace('\\', "/");
    let joined = if target.starts_with('/') {
        target.trim_start_matches('/').to_owned()
    } else {
        format!("xl/{target}")
    };
    let mut parts = Vec::new();
    for part in joined.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                if parts.pop().is_none() {
                    return Err(xlsx_error("destino de aba inválido"));
                }
            }
            value => parts.push(value),
        }
    }
    let path = parts.join("/");
    if !path.starts_with("xl/worksheets/") || !path.ends_with(".xml") {
        return Err(xlsx_error("destino da primeira aba inválido"));
    }
    Ok(path)
}

fn parse_shared_strings(xml: &str) -> ApiResult<Vec<String>> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    let mut strings = Vec::new();
    let mut in_item = false;
    let mut in_text = false;
    let mut current = String::new();
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => match local_name(event.name().as_ref()) {
                b"si" => {
                    in_item = true;
                    current.clear();
                }
                b"t" if in_item => in_text = true,
                _ => {}
            },
            Ok(Event::End(event)) => match local_name(event.name().as_ref()) {
                b"t" => in_text = false,
                b"si" => {
                    if strings.len() >= MAX_XLSX_CELLS {
                        return Err(xlsx_error("tabela de textos excede o limite"));
                    }
                    strings.push(std::mem::take(&mut current));
                    in_item = false;
                }
                _ => {}
            },
            Ok(Event::Text(event)) if in_text => {
                current.push_str(&decode_xml_text(&event, reader.decoder())?)
            }
            Ok(Event::CData(event)) if in_text => current.push_str(
                &event
                    .decode()
                    .map_err(|_| xlsx_error("texto XML inválido"))?,
            ),
            Ok(Event::Eof) => return Ok(strings),
            Err(_) => return Err(xlsx_error("sharedStrings.xml inválido")),
            _ => {}
        }
        buffer.clear();
    }
}

fn parse_worksheet(xml: &str, shared_strings: &[String]) -> ApiResult<Vec<Vec<String>>> {
    let mut reader = XmlReader::from_str(xml);
    let mut buffer = Vec::new();
    let mut rows: Vec<Vec<String>> = Vec::new();
    let mut current_row: Option<usize> = None;
    let mut current_column: Option<usize> = None;
    let mut cell_type = String::new();
    let mut cell_value = String::new();
    let mut in_value = false;
    let mut cell_count = 0usize;
    loop {
        match reader.read_event_into(&mut buffer) {
            Ok(Event::Start(event)) => match local_name(event.name().as_ref()) {
                b"row" => {
                    let row_number = xml_attribute(&event, b"r", reader.decoder())?
                        .and_then(|v| v.parse::<usize>().ok())
                        .unwrap_or(rows.len() + 1);
                    if row_number == 0 || row_number > MAX_XLSX_ROWS {
                        return Err(xlsx_error("planilha excede 20.000 linhas"));
                    }
                    while rows.len() < row_number {
                        rows.push(Vec::new());
                    }
                    current_row = Some(row_number - 1);
                }
                b"c" if current_row.is_some() => {
                    let reference = xml_attribute(&event, b"r", reader.decoder())?
                        .ok_or_else(|| xlsx_error("célula sem coordenada"))?;
                    let column = cell_reference_column(&reference)?;
                    if column >= MAX_XLSX_COLUMNS {
                        return Err(xlsx_error("planilha excede 256 colunas"));
                    }
                    cell_count += 1;
                    if cell_count > MAX_XLSX_CELLS {
                        return Err(xlsx_error("planilha excede 200.000 células"));
                    }
                    current_column = Some(column);
                    cell_type = xml_attribute(&event, b"t", reader.decoder())?.unwrap_or_default();
                    cell_value.clear();
                }
                b"v" | b"t" if current_column.is_some() => in_value = true,
                _ => {}
            },
            Ok(Event::Empty(event))
                if local_name(event.name().as_ref()) == b"c" && current_row.is_some() =>
            {
                let reference = xml_attribute(&event, b"r", reader.decoder())?
                    .ok_or_else(|| xlsx_error("célula sem coordenada"))?;
                let column = cell_reference_column(&reference)?;
                if column >= MAX_XLSX_COLUMNS {
                    return Err(xlsx_error("planilha excede 256 colunas"));
                }
                cell_count += 1;
                if cell_count > MAX_XLSX_CELLS {
                    return Err(xlsx_error("planilha excede 200.000 células"));
                }
                ensure_cell(&mut rows, current_row.unwrap(), column);
            }
            Ok(Event::Text(event)) if in_value => {
                cell_value.push_str(&decode_xml_text(&event, reader.decoder())?)
            }
            Ok(Event::CData(event)) if in_value => cell_value.push_str(
                &event
                    .decode()
                    .map_err(|_| xlsx_error("texto XML inválido"))?,
            ),
            Ok(Event::End(event)) => match local_name(event.name().as_ref()) {
                b"v" | b"t" => in_value = false,
                b"c" => {
                    if let (Some(row), Some(column)) = (current_row, current_column.take()) {
                        let value = if cell_type == "s" {
                            let index = cell_value
                                .parse::<usize>()
                                .map_err(|_| xlsx_error("índice shared string inválido"))?;
                            shared_strings
                                .get(index)
                                .ok_or_else(|| xlsx_error("índice shared string fora da tabela"))?
                                .clone()
                        } else {
                            cell_value.clone()
                        };
                        ensure_cell(&mut rows, row, column);
                        rows[row][column] = value;
                    }
                }
                b"row" => current_row = None,
                _ => {}
            },
            Ok(Event::Eof) => return Ok(rows),
            Err(_) => return Err(xlsx_error("XML da primeira aba inválido")),
            _ => {}
        }
        buffer.clear();
    }
}

fn ensure_cell(rows: &mut [Vec<String>], row: usize, column: usize) {
    if let Some(values) = rows.get_mut(row) {
        values.resize(values.len().max(column + 1), String::new());
    }
}

fn cell_reference_column(reference: &str) -> ApiResult<usize> {
    let mut column = 0usize;
    let mut saw_letter = false;
    for byte in reference
        .bytes()
        .take_while(|byte| byte.is_ascii_alphabetic())
    {
        saw_letter = true;
        column = column
            .checked_mul(26)
            .and_then(|n| n.checked_add((byte.to_ascii_uppercase() - b'A' + 1) as usize))
            .ok_or_else(|| xlsx_error("coordenada de célula inválida"))?;
    }
    if !saw_letter {
        return Err(xlsx_error("coordenada de célula inválida"));
    }
    Ok(column - 1)
}

fn xml_attribute(
    event: &quick_xml::events::BytesStart<'_>,
    name: &[u8],
    decoder: quick_xml::encoding::Decoder,
) -> ApiResult<Option<String>> {
    for attribute in event.attributes() {
        let attribute = attribute.map_err(|_| xlsx_error("atributo XML inválido"))?;
        if attribute.key.local_name().as_ref() == name {
            return attribute
                .decode_and_unescape_value(decoder)
                .map(|value| Some(value.into_owned()))
                .map_err(|_| xlsx_error("valor de atributo XML inválido"));
        }
    }
    Ok(None)
}

fn decode_xml_text(
    event: &quick_xml::events::BytesText<'_>,
    _decoder: quick_xml::encoding::Decoder,
) -> ApiResult<String> {
    let decoded = event
        .decode()
        .map_err(|_| xlsx_error("texto XML inválido"))?;
    quick_xml::escape::unescape(&decoded)
        .map(|value| value.into_owned())
        .map_err(|_| xlsx_error("entidade XML inválida"))
}

fn local_name(name: &[u8]) -> &[u8] {
    name.rsplit(|byte| *byte == b':').next().unwrap_or(name)
}

#[derive(Debug)]
struct RawRecord {
    marketplace: String,
    order_id: Option<String>,
    product: Option<String>,
    sku: Option<String>,
    status: Option<String>,
    refund: Option<String>,
    total_global: Option<String>,
    subtotal: Option<String>,
    total: Option<String>,
    buyer_shipping: Option<String>,
    shipping_discount: Option<String>,
    shipping_estimate: Option<String>,
    commission: Option<String>,
    service_fee: Option<String>,
    quantity: Option<String>,
    date: Option<String>,
    cancellation: Option<String>,
}

fn parse_marketplace_csv(bytes: &[u8], requested: &str) -> ApiResult<(String, Vec<RawRecord>)> {
    let text = decode_csv(bytes)?;
    let first = text
        .lines()
        .find(|line| !line.trim().is_empty())
        .unwrap_or("");
    let delimiter = [',', ';', '\t']
        .into_iter()
        .max_by_key(|delimiter| first.matches(*delimiter).count())
        .unwrap_or(',');
    let rows = csv_rows(&text, delimiter)?;
    let headers = rows
        .first()
        .ok_or_else(|| FinanceError::BadRequest("CSV sem cabeçalho.".into()))?
        .iter()
        .map(|v| v.trim().trim_start_matches('\u{feff}').to_owned())
        .collect::<Vec<_>>();
    let detected = if is_shopee_header(&headers) {
        "shopee"
    } else if has_any(
        &headers,
        &[
            "Número da venda",
            "Numero da venda",
            "N.º de venda",
            "N.o de venda",
        ],
    ) && has_any(&headers, &["Receita por produtos (BRL)"])
    {
        "mercado_livre"
    } else {
        return Err(FinanceError::BadRequest(
            "Cabeçalho CSV não corresponde a Shopee ou Mercado Livre.".into(),
        ));
    };
    if requested != "auto" && requested != detected {
        return Err(FinanceError::BadRequest(format!(
            "Cabeçalho CSV não corresponde ao marketplace '{requested}'."
        )));
    }
    let parsed = match detected {
        "shopee" => parse_shopee_rows(&rows)?,
        "mercado_livre" => parse_mercado_livre_rows(rows)?,
        _ => unreachable!(),
    };
    Ok((detected.to_owned(), parsed))
}

fn is_shopee_header(headers: &[String]) -> bool {
    has_any(headers, &["ID do pedido", "Order ID"])
        && has_any(
            headers,
            &[
                "Opção de envio",
                "Shipping Option",
                "Status do pedido",
                "Order Status",
            ],
        )
}

fn shopee_date_column(headers: &[String]) -> Option<usize> {
    SHOPEE_DATE_HEADERS.iter().find_map(|name| {
        headers
            .iter()
            .position(|value| value.trim().eq_ignore_ascii_case(name))
    })
}

fn parse_shopee_rows(rows: &[Vec<String>]) -> ApiResult<Vec<RawRecord>> {
    let headers = rows
        .first()
        .ok_or_else(|| FinanceError::BadRequest("Planilha sem cabeçalho.".into()))?
        .iter()
        .map(|v| v.trim().trim_start_matches('\u{feff}').to_owned())
        .collect::<Vec<_>>();
    if !is_shopee_header(&headers) {
        return Err(FinanceError::BadRequest(
            "Cabeçalho não corresponde ao formato Shopee interpretado.".into(),
        ));
    }
    let date_header = shopee_date_column(&headers).map(|index| headers[index].as_str());
    let mut records = Vec::new();
    for values in rows.iter().skip(1) {
        if values.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        let get = |aliases: &[&str]| value_for(&headers, values, aliases);
        let raw = RawRecord {
            marketplace: "shopee".to_owned(),
            order_id: get(&["ID do pedido", "Order ID"]),
            product: get(&["Nome do Produto", "Product Name", "Product"]),
            sku: get(&[
                "Número de referência SKU",
                "SKU Reference No.",
                "Reference No.",
            ]),
            status: get(&["Status do pedido", "Order Status"]),
            refund: get(&[
                "Status da Devolução / Reembolso",
                "Return / Refund Status",
                "Return/Refund Status",
            ]),
            total_global: get(&["Total global"]),
            subtotal: get(&["Subtotal do produto"]),
            total: get(&["Valor Total"]),
            buyer_shipping: get(&["Taxa de envio pagas pelo comprador"]),
            shipping_discount: get(&["Desconto de Frete Aproximado"]),
            shipping_estimate: get(&["Valor estimado do frete"]),
            commission: get(&["Taxa de comissão líquida", "Taxa de comissÃ£o lÃ­quida"]),
            service_fee: get(&["Taxa de serviço líquida", "Taxa de serviÃ§o lÃ­quida"]),
            quantity: get(&["Número de produtos pedidos", "Quantity"]),
            date: date_header.and_then(|header| get(&[header])),
            cancellation: None,
        };
        if cancelled(raw.status.as_deref()) || refunded(raw.refund.as_deref()) {
            continue;
        }
        records.push(raw);
    }
    Ok(records)
}

fn parse_mercado_livre_rows(rows: Vec<Vec<String>>) -> ApiResult<Vec<RawRecord>> {
    let header_row = rows.iter().take(20).position(|row| row.iter().any(|value| value.trim() == "Data de venda" || value.trim() == "Data da venda") && row.iter().any(|value| value.trim() == "Receita por produtos (BRL)")).ok_or_else(|| FinanceError::BadRequest(
        "Cabeçalho não corresponde ao formato Mercado Livre interpretado nas primeiras 20 linhas.".into(),
    ))?;
    let headers = rows
        .get(header_row)
        .ok_or_else(|| FinanceError::BadRequest("CSV sem cabeçalho.".into()))?
        .iter()
        .map(|v| v.trim().trim_start_matches('\u{feff}').to_owned())
        .collect::<Vec<_>>();
    let order_ids = [
        "Número da venda",
        "Numero da venda",
        "N.º de venda",
        "N.o de venda",
    ];
    if !has_any(&headers, &order_ids) || !has_any(&headers, &["Receita por produtos (BRL)"]) {
        return Err(FinanceError::BadRequest(
            "Cabeçalho CSV não corresponde ao formato Mercado Livre interpretado.".into(),
        ));
    }
    let mut records = Vec::new();
    for values in rows.iter().skip(header_row + 1) {
        if values.iter().all(|v| v.trim().is_empty()) {
            continue;
        }
        let get = |aliases: &[&str]| value_for(&headers, values, aliases);
        let status = get(&["Estado"]);
        let revenue = get(&["Receita por produtos (BRL)"]);
        let fee = get(&["Tarifa de venda e impostos (BRL)"]);
        let shipping_revenue = get(&["Receita por envio (BRL)"]);
        let shipping_fee = get(&["Tarifas de envio (BRL)"]);
        let cancellation = get(&["Cancelamentos e reembolsos (BRL)"]);
        let has_financial_data = [
            revenue.as_deref(),
            fee.as_deref(),
            shipping_revenue.as_deref(),
            shipping_fee.as_deref(),
            cancellation.as_deref(),
        ]
        .iter()
        .any(|v| v.is_some());
        if !has_financial_data || cancelled(status.as_deref()) {
            continue;
        }
        records.push(RawRecord {
            marketplace: "mercado_livre".to_owned(),
            order_id: get(&order_ids),
            product: get(&[
                "Título del anuncio",
                "Título do anúncio",
                "Título do produto",
                "Produto",
            ]),
            sku: get(&["SKU", "Código SKU"]),
            status,
            refund: None,
            total_global: None,
            subtotal: revenue,
            total: None,
            buyer_shipping: None,
            shipping_discount: shipping_revenue,
            shipping_estimate: shipping_fee,
            commission: fee,
            service_fee: None,
            quantity: get(&["Unidades"]).or_else(|| Some("1".to_owned())),
            date: get(&["Data de venda", "Data da venda"]),
            cancellation,
        });
    }
    Ok(records)
}

fn marketplace_label(marketplace: &str) -> &'static str {
    match marketplace {
        "mercado_livre" => "Mercado Livre",
        _ => "Shopee",
    }
}

fn decode_csv(bytes: &[u8]) -> ApiResult<String> {
    if let Ok(text) = std::str::from_utf8(bytes) {
        return Ok(text.trim_start_matches('\u{feff}').to_owned());
    }
    // The Python reader tries Latin-1 before CP-1252, so every byte sequence
    // has a deterministic fallback once UTF-8 has been ruled out.
    Ok(bytes.iter().map(|b| char::from(*b)).collect())
}

fn csv_rows(text: &str, delimiter: char) -> ApiResult<Vec<Vec<String>>> {
    let mut rows = Vec::new();
    let mut row = Vec::new();
    let mut field = String::new();
    let mut quoted = false;
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '"' if quoted && chars.peek() == Some(&'"') => {
                field.push('"');
                chars.next();
            }
            '"' => quoted = !quoted,
            c if c == delimiter && !quoted => {
                row.push(std::mem::take(&mut field));
            }
            '\n' if !quoted => {
                row.push(std::mem::take(&mut field).trim_end_matches('\r').to_owned());
                rows.push(std::mem::take(&mut row));
            }
            _ => field.push(ch),
        }
    }
    if quoted {
        return Err(FinanceError::BadRequest(
            "CSV possui aspas não fechadas.".into(),
        ));
    }
    if !field.is_empty() || !row.is_empty() {
        row.push(field.trim_end_matches('\r').to_owned());
        rows.push(row);
    }
    Ok(rows)
}

fn has_any(headers: &[String], names: &[&str]) -> bool {
    headers
        .iter()
        .any(|header| names.iter().any(|n| header.eq_ignore_ascii_case(n)))
}

fn value_for(headers: &[String], values: &[String], aliases: &[&str]) -> Option<String> {
    headers
        .iter()
        .position(|header| aliases.iter().any(|n| header.eq_ignore_ascii_case(n)))
        .and_then(|i| values.get(i))
        .map(|v| v.trim().to_owned())
        .filter(|v| {
            !v.is_empty() && !matches!(v.to_ascii_lowercase().as_str(), "nan" | "none" | "nat")
        })
}

fn cancelled(value: Option<&str>) -> bool {
    let value = value.unwrap_or_default().to_lowercase();
    ["cancel", "devolv", "reembols", "refund", "return"]
        .iter()
        .any(|p| value.contains(p))
}

fn refunded(value: Option<&str>) -> bool {
    let value = value.unwrap_or_default().trim().to_lowercase();
    if value.is_empty() || ["nan", "none", "-", "não", "nao", "no"].contains(&value.as_str()) {
        return false;
    }
    !["cancel", "recus", "rejeit", "reject", "declin", "sem devol"]
        .iter()
        .any(|p| value.contains(p))
}

fn number(value: Option<&str>) -> Decimal {
    let Some(value) = value else {
        return Decimal::ZERO;
    };
    let mut raw = value
        .trim()
        .replace("R$", "")
        .replace(char::is_whitespace, "");
    if raw.contains(',') {
        raw = raw.replace('.', "").replace(',', ".");
    }
    raw.parse::<Decimal>().unwrap_or(Decimal::ZERO)
}

fn make_record(raw: RawRecord, company_slug: &str, company_name: &str) -> Record {
    let is_ml = raw.marketplace == "mercado_livre";
    let shipping_paid = number(raw.buyer_shipping.as_deref());
    let (freight, commissions, revenue, net) = if is_ml {
        let freight = (number(raw.shipping_discount.as_deref())
            + number(raw.shipping_estimate.as_deref()))
        .abs();
        let commissions = number(raw.commission.as_deref()).abs();
        let revenue = number(raw.subtotal.as_deref());
        let net = revenue - commissions - freight - number(raw.cancellation.as_deref()).abs();
        (freight, commissions, revenue, net)
    } else {
        let freight = shipping_paid + number(raw.shipping_discount.as_deref())
            - number(raw.shipping_estimate.as_deref());
        let commissions =
            (number(raw.commission.as_deref()) + number(raw.service_fee.as_deref())).abs();
        let revenue = if raw.total_global.is_some() {
            (number(raw.total_global.as_deref()) - shipping_paid).max(Decimal::ZERO)
        } else if raw.subtotal.is_some() {
            number(raw.subtotal.as_deref())
        } else {
            (number(raw.total.as_deref()) - shipping_paid).max(Decimal::ZERO)
        };
        let net = revenue - commissions - freight;
        (freight, commissions, revenue, net)
    };
    let parsed_date = raw.date.as_deref().and_then(parse_date);
    let is_animo = company_slug.to_lowercase().replace(['-', '_'], "") == "animoshop";
    let product = raw.product.as_deref().unwrap_or_default();
    let lower_product = product.to_lowercase();
    let is_novoon_product = lower_product.contains("airfryer")
        || lower_product.contains("air fryer")
        || ((lower_product.contains("mixer") || lower_product.contains("misturador"))
            && !["bebidas", "portátil", "portatil", "oikos"]
                .iter()
                .any(|v| lower_product.contains(v)));
    let company_tag = if is_animo && is_novoon_product {
        "Novoon na AnimoShop"
    } else if is_animo {
        "AnimoShop"
    } else {
        company_name
    };
    Record {
        marketplace: raw.marketplace,
        order_id: raw.order_id.filter(|s| !s.is_empty()),
        product_name: raw.product.filter(|s| !s.is_empty()),
        sku: raw.sku.filter(|s| !s.is_empty()),
        faturamento: revenue.round_dp(2),
        frete: freight.round_dp(2),
        comissoes: commissions.round_dp(2),
        lucro_liquido: net.round_dp(2),
        count: number(raw.quantity.as_deref())
            .trunc()
            .to_i32()
            .unwrap_or(0),
        day: parsed_date.map(|d| d.day() as i32),
        month: parsed_date.map(|d| MONTHS[d.month0() as usize].to_owned()),
        year: parsed_date.map(|d| d.year()),
        company_tag: company_tag.to_owned(),
    }
}

fn parse_date(raw: &str) -> Option<NaiveDate> {
    let raw = raw.trim();
    for fmt in [
        "%Y-%m-%d",
        "%Y-%m-%d %H:%M:%S",
        "%d/%m/%Y",
        "%d/%m/%Y %H:%M:%S",
        "%m/%d/%Y",
    ] {
        if let Ok(date) = NaiveDate::parse_from_str(raw, fmt) {
            return Some(date);
        }
    }
    None
}

fn totals(records: &[Record]) -> (Decimal, Decimal, Decimal, Decimal) {
    records.iter().fold(
        (Decimal::ZERO, Decimal::ZERO, Decimal::ZERO, Decimal::ZERO),
        |a, r| {
            (
                a.0 + r.faturamento,
                a.1 + r.frete,
                a.2 + r.comissoes,
                a.3 + r.lucro_liquido,
            )
        },
    )
}

fn segregation(records: &[Record]) -> Vec<Value> {
    let mut groups = BTreeMap::<String, Vec<&Record>>::new();
    for record in records {
        groups
            .entry(record.company_tag.clone())
            .or_default()
            .push(record);
    }
    groups.into_iter().map(|(tag, rows)| {
        let sum = totals(&rows.iter().map(|r| (*r).clone()).collect::<Vec<_>>());
        json!({"empresa_tag":tag,"total_records":rows.len(),"total_faturamento":sum.0,"total_frete":sum.1,"total_comissoes":sum.2,"total_lucro_liquido":sum.3})
    }).collect()
}

fn record_json(r: &Record) -> Value {
    json!({"order_id":r.order_id,"product_name":r.product_name,"sku":r.sku,"faturamento":r.faturamento,"frete":r.frete,"comissoes":r.comissoes,"lucro_liquido":r.lucro_liquido,"contagem_pedidos":r.count,"dia":r.day,"mes":r.month,"ano":r.year,"empresa_tag":r.company_tag,"marketplace":r.marketplace})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_shopee_csv_with_financial_metrics_and_filters_cancelled_rows() {
        let bytes = include_bytes!("fixtures/shopee-upload.csv");
        let (_, raw) = parse_marketplace_csv(bytes, "shopee").unwrap();
        assert_eq!(raw.len(), 2);
        let rows = raw
            .into_iter()
            .map(|r| make_record(r, "novoon", "Novoon"))
            .collect::<Vec<_>>();
        assert_eq!(rows[0].order_id.as_deref(), Some("250101ABC"));
        assert_eq!(rows[0].faturamento, Decimal::new(13990, 2));
        assert_eq!(rows[0].frete, Decimal::new(-200, 2));
        assert_eq!(rows[0].comissoes, Decimal::new(1450, 2));
        assert_eq!(rows[0].lucro_liquido, Decimal::new(12740, 2));
        assert_eq!(rows[0].month.as_deref(), Some("Junho"));
        assert_eq!(totals(&rows).0, Decimal::new(25990, 2));
    }

    #[test]
    fn parses_quoted_delimiters_and_latin1() {
        let parsed = csv_rows("pedido;produto\n1;\"Mixer; 2L\"\n", ';').unwrap();
        assert_eq!(parsed[1][1], "Mixer; 2L");
        assert_eq!(decode_csv(&[b'a', b';', 0xe7]).unwrap(), "a;ç");
    }
}
