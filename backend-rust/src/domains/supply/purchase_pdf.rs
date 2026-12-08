//! Import cost extraction from purchase closing PDFs.

use axum::{
    extract::{DefaultBodyLimit, Multipart, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::post,
    Json, Router,
};
use serde_json::{json, Value};
use std::sync::Arc;

use crate::{authenticate, authorized_actor, AppState};

const MAX_BODY: usize = 100 * 1024 * 1024;

pub(super) fn router() -> Router<Arc<AppState>> {
    Router::new().route(
        "/api/v1/purchase/operations/extract-pdf",
        post(extract_pdf).layer(DefaultBodyLimit::max(MAX_BODY)),
    )
}

fn error(status: StatusCode, detail: impl Into<String>) -> Response {
    (status, Json(json!({"detail": detail.into()}))).into_response()
}

async fn extract_pdf(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> Response {
    let actor = match authorized_actor(&headers, &state).await {
        Ok(actor) => actor,
        Err(err) => return err.into_response(),
    };
    let subject = match authenticate(&headers, &state).await {
        Ok(subject) => subject,
        Err(err) => return err.into_response(),
    };
    if !actor.is_superuser {
        if let Err(err) = super::require_capability(
            &state.db,
            actor.company_id,
            &subject,
            "procurement.operations_manage",
        )
        .await
        {
            if err.status() == StatusCode::FORBIDDEN {
                return error(
                    StatusCode::FORBIDDEN,
                    "Permissão necessária: procurement.operations_manage.",
                );
            }
            return err;
        }
    }

    let mut filename = None;
    let mut bytes = Vec::new();
    loop {
        let field = match multipart.next_field().await {
            Ok(Some(field)) => field,
            Ok(None) => break,
            Err(_) => return error(StatusCode::BAD_REQUEST, "multipart inválido"),
        };
        if field.name() != Some("file") {
            continue;
        }
        filename = field.file_name().map(str::to_owned);
        match field.bytes().await {
            Ok(contents) => bytes = contents.to_vec(),
            Err(_) => return error(StatusCode::BAD_REQUEST, "Não foi possível ler o arquivo."),
        }
        break;
    }

    let Some(filename) = filename else {
        return error(StatusCode::BAD_REQUEST, "O campo file é obrigatório.");
    };
    if !filename.to_ascii_lowercase().ends_with(".pdf") {
        return error(StatusCode::BAD_REQUEST, "O arquivo deve ser um PDF");
    }
    if bytes.is_empty() {
        return error(StatusCode::BAD_REQUEST, "O arquivo PDF está vazio.");
    }

    let parsed = match tokio::task::spawn_blocking(move || {
        boleto_extractor_rust::extrair_fechamento_pdf(&bytes)
    })
    .await
    {
        Ok(parsed) => parsed,
        Err(_) => {
            return error(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Erro na extração do PDF.",
            )
        }
    };
    if !parsed.sucesso {
        return error(
            StatusCode::UNPROCESSABLE_ENTITY,
            "Não foi possível extrair custos ou identificadores de fechamento deste PDF.",
        );
    }

    let data: Value = json!({
        "ii_value": parsed.ii_value,
        "ipi_value": parsed.ipi_value,
        "pis_value": parsed.pis_value,
        "cofins_value": parsed.cofins_value,
        "icms_value": parsed.icms_value,
        "freight_value": parsed.freight_value,
        "insurance_value": parsed.insurance_value,
        "storage_fee": parsed.storage_fee,
        "freight_agent_fee": parsed.freight_agent_fee,
        "customs_broker_fee": parsed.customs_broker_fee,
        "merchant_marine_tax": parsed.merchant_marine_tax,
        "siscomex_value": parsed.siscomex_value,
        "li_licensing_fee": parsed.li_licensing_fee,
        "exchange_rate": parsed.exchange_rate,
        "thc_value": parsed.thc_value,
        "process_number": parsed.process_number,
        "di_number": parsed.di_number,
        "invoice_number": parsed.invoice_number,
        "ship_name": parsed.ship_name,
        "closing_date": parsed.closing_date,
        "importer": parsed.importer,
        "page_found": parsed.page_found,
    });
    Json(json!({"status": "success", "data": data})).into_response()
}
