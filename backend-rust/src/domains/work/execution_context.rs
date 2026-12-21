//! Execution context, deterministic task checks and proposal application.
use super::{actor_context, focus, has_capability_using, ActorContext};
use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Datelike, NaiveDate, Utc};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{postgres::PgRow, PgConnection, Row};
use std::{collections::HashMap, sync::Arc};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new()
        .route("/api/v1/tasks/:task_id/execution-context", get(context))
        .route(
            "/api/v1/tasks/:task_id/execution-checks",
            axum::routing::post(context),
        )
        .route(
            "/api/v1/tasks/:task_id/proposals/:proposal_id/apply",
            axum::routing::post(apply_proposal),
        )
}

enum Failure {
    Api(crate::ApiError),
    NotFound,
}
impl From<crate::ApiError> for Failure {
    fn from(e: crate::ApiError) -> Self {
        Self::Api(e)
    }
}
impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        match self {
            Self::Api(e) => e.into_response(),
            Self::NotFound => (
                StatusCode::NOT_FOUND,
                Json(json!({"detail":"Task not found"})),
            )
                .into_response(),
        }
    }
}
type Result<T> = std::result::Result<T, Failure>;
fn db<T>(v: std::result::Result<T, sqlx::Error>) -> Result<T> {
    v.map_err(|_| Failure::Api(crate::ApiError::Internal))
}
fn hash(raw: &str) -> String {
    format!("{:x}", Sha256::digest(raw.as_bytes()))
}
fn date(v: Option<String>, fallback: NaiveDate) -> NaiveDate {
    v.and_then(|s| s.parse().ok()).unwrap_or(fallback)
}
fn money(v: rust_decimal::Decimal) -> f64 {
    v.to_string().parse().unwrap_or(0.0)
}

async fn context(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path(task_id): Path<i32>,
) -> Result<Json<Value>> {
    let actor = actor_context(&headers, &state).await?;
    let mut connection = db(state.db.acquire().await)?;
    let task = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *connection)
    .await)?
    .ok_or(Failure::NotFound)?;
    if !focus::visible(&task, &actor.user_id)
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::NotFound);
    }
    context_for_task(&mut connection, &actor, task_id, &task).await
}

async fn context_for_task(
    connection: &mut PgConnection,
    actor: &ActorContext,
    task_id: i32,
    task: &PgRow,
) -> Result<Json<Value>> {
    let task_version: i32 = task.try_get("version").unwrap_or(1);
    let title: String = task.try_get("title").unwrap_or_default();
    let description: Option<String> = task.try_get("description").ok();
    let status: String = task.try_get("status").unwrap_or_default();
    let approval: String = task
        .try_get("approval_state")
        .unwrap_or_else(|_| "not_required".into());
    let requires_evidence: bool = task.try_get("requires_evidence").unwrap_or(false);
    let evidence_text: Option<String> = task.try_get("evidence_text").ok();
    let evidence_url: Option<String> = task.try_get("evidence_url").ok();
    let evidence_protocol: Option<String> = task.try_get("evidence_protocol").ok();
    let plan = db(sqlx::query(
        "SELECT objective FROM task_focus_plans WHERE company_id=$1 AND task_id=$2",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .fetch_optional(&mut *connection)
    .await)?;
    let objective = plan
        .and_then(|r| r.try_get::<String, _>("objective").ok())
        .unwrap_or_else(|| description.unwrap_or_else(|| title.clone()));
    let links = db(sqlx::query("SELECT id,task_id,company_id,resource_type,resource_id,parameters,purpose,created_by,created_at,updated_at FROM task_resource_links WHERE company_id=$1 AND task_id=$2 ORDER BY id")
        .bind(actor.company_id).bind(task_id).fetch_all(&mut *connection).await)?;
    let mut resource_links = Vec::new();
    let mut facts = Vec::new();
    let mut findings = Vec::new();
    let mut fingerprint_parts = Vec::new();
    for link in links {
        let id: i32 = link.try_get("id").unwrap_or_default();
        let kind: String = link.try_get("resource_type").unwrap_or_default();
        let rid: Option<String> = link.try_get("resource_id").ok();
        let raw_params: Option<String> = link.try_get("parameters").ok();
        let params: Value = raw_params
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| json!({}));
        resource_links.push(json!({"id":id,"task_id":task_id,"company_id":actor.company_id,"resource_type":kind,"resource_id":rid,"parameters":params,"purpose":link.try_get::<String,_>("purpose").unwrap_or_else(|_|"verification".into()),"created_by":link.try_get::<String,_>("created_by").unwrap_or_default(),"created_at":link.try_get::<chrono::NaiveDateTime,_>("created_at").ok(),"updated_at":link.try_get::<chrono::NaiveDateTime,_>("updated_at").ok()}));
        let encoded_params = serde_json::to_string(&params)
            .unwrap_or_else(|_| "{}".into())
            .replace(':', ": ")
            .replace(',', ", ");
        fingerprint_parts.push(format!(
            "link:{id}:{kind}:{}:{encoded_params}",
            rid.as_deref().unwrap_or("")
        ));
        let (fact, mut alerts) = match kind.as_str() {
            "financial_period" => financial_period(connection, actor, &params, task_id).await?,
            "financial_posting" => {
                financial_posting(connection, actor, rid.as_deref().unwrap_or(""), task_id).await?
            }
            "purchase_operation" => {
                purchase_operation(connection, actor, rid.as_deref().unwrap_or(""), task_id).await?
            }
            _ => continue,
        };
        if let Some(fp) = fact["fingerprint"].as_str().filter(|s| !s.is_empty()) {
            let key = match kind.as_str() {
                "financial_period" => "period",
                "financial_posting" => "posting",
                "purchase_operation" => "purchase",
                _ => "",
            };
            if !key.is_empty() {
                fingerprint_parts.push(format!("fact:{key}:{fp}"));
            }
        }
        facts.push(fact);
        findings.append(&mut alerts);
    }
    let operational_fingerprint = if fingerprint_parts.is_empty() {
        String::new()
    } else {
        hash(&fingerprint_parts.join("|"))
    };
    let latest_request=db(sqlx::query("SELECT state,snapshot FROM task_approval_requests WHERE company_id=$1 AND task_id=$2 ORDER BY id DESC LIMIT 1")
        .bind(actor.company_id).bind(task_id).fetch_optional(&mut *connection).await)?;
    let mut is_stale = false;
    if let Some(request) = latest_request {
        let req_state: String = request.try_get("state").unwrap_or_default();
        if matches!(req_state.as_str(), "pending" | "approved") {
            let snapshot: String = request.try_get("snapshot").unwrap_or_default();
            let snapshot: Value = serde_json::from_str(&snapshot).unwrap_or_else(|_| json!({}));
            let op = snapshot
                .get("operational_evaluation")
                .cloned()
                .unwrap_or_else(|| json!({}));
            let expected = snapshot
                .get("operational_fingerprint")
                .and_then(Value::as_str)
                .or_else(|| op.get("operational_fingerprint").and_then(Value::as_str));
            if !fingerprint_parts.is_empty() || !op.as_object().is_some_and(|m| m.is_empty()) {
                is_stale = expected.is_none_or(|fp| fp != operational_fingerprint);
            }
        }
    }
    let critical = findings
        .iter()
        .filter(|f| f["severity"] == "critical")
        .count();
    let warning = findings
        .iter()
        .filter(|f| f["severity"] == "warning")
        .count();
    let info = findings.iter().filter(|f| f["severity"] == "info").count();
    let checklist_rows = db(sqlx::query("SELECT id,title,position,required,completed,completed_by,completed_at FROM task_checklist_items WHERE company_id=$1 AND task_id=$2 ORDER BY position,id")
        .bind(actor.company_id).bind(task_id).fetch_all(&mut *connection).await)?;
    let checklist: Vec<Value> = checklist_rows.iter().map(|r| json!({"id":r.try_get::<i32,_>("id").ok(),"title":r.try_get::<String,_>("title").unwrap_or_default(),"position":r.try_get::<i32,_>("position").unwrap_or_default(),"required":r.try_get::<bool,_>("required").unwrap_or(true),"completed":r.try_get::<bool,_>("completed").unwrap_or(false),"completed_by":r.try_get::<Option<String>,_>("completed_by").ok().flatten(),"completed_at":r.try_get::<Option<chrono::NaiveDateTime>,_>("completed_at").ok().flatten()})).collect();
    let pending: Vec<&Value> = checklist
        .iter()
        .filter(|i| i["required"] == true && i["completed"] != true)
        .collect();
    let deps = db(sqlx::query("SELECT t.* FROM task_dependencies d JOIN tasks t ON t.id=d.depends_on_task_id AND t.company_id=d.company_id WHERE d.company_id=$1 AND d.task_id=$2 AND t.archived_at IS NULL")
        .bind(actor.company_id).bind(task_id).fetch_all(&mut *connection).await)?;
    let mut blocked_deps = 0usize;
    let mut hidden_blocked_dep = false;
    for dep in &deps {
        if dep
            .try_get::<String, _>("status")
            .is_ok_and(|s| s != "done")
        {
            if focus::visible(dep, &actor.user_id).unwrap_or(false) {
                blocked_deps += 1
            } else {
                hidden_blocked_dep = true
            }
        }
    }
    let can_edit = focus::editable_using(&mut *connection, actor, task)
        .await
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let can_fin = finance_access(connection, actor).await?;
    let has_restricted = facts.iter().any(|f| f["access_granted"] == false);
    let empty = findings.iter().any(|f| f["code"] == "EMPTY_PERIOD");
    let has_evidence = [
        evidence_text.as_deref(),
        evidence_url.as_deref(),
        evidence_protocol.as_deref(),
    ]
    .iter()
    .any(|v| v.is_some_and(|s| !s.trim().is_empty()));
    let first_critical = findings.iter().find(|f| f["severity"] == "critical");
    let first_warning = findings.iter().find(|f| f["severity"] == "warning");
    let mut action = if matches!(status.as_str(), "done" | "canceled" | "cancelled") {
        json!({"code":"task_closed","title":format!("Tarefa encerrada ({status})"),"is_executable":false,"blocked_reason":format!("A tarefa está com status final '{status}'.")})
    } else if status == "waiting_third_party" {
        json!({"code":"await_third_party","title":"Aguardando terceiros","is_executable":false,"blocked_reason":"A tarefa está aguardando ação de terceiros."})
    } else if status == "blocked" {
        json!({"code":"unblock_task","title":"Desbloquear tarefa","is_executable":can_edit,"blocked_reason":if can_edit {Value::Null}else{json!("Você tem permissão apenas de visualização nesta tarefa.")}})
    } else if let Some(f) = first_critical {
        finding_action(
            "resolve_critical_inconsistency",
            "Resolver pendência crítica",
            f,
            can_fin,
            "Permissão financeira necessária para consultar/resolver o lançamento.",
        )
    } else if let Some(f) = first_warning {
        finding_action(
            "resolve_warning_finding",
            "Conferir achado",
            f,
            can_fin,
            "Permissão financeira necessária para consultar o lançamento.",
        )
    } else if has_restricted {
        json!({"code":"insufficient_access","title":"Acesso aos dados operacionais restrito","is_executable":false,"blocked_reason":"Permissão de acesso financeiro necessária para realizar a conferência."})
    } else if empty && pending.is_empty() {
        json!({"code":"verify_empty_period","title":"Verificar período vinculado","is_executable":true,"navigation_url":findings.iter().find(|f|f["code"]=="EMPTY_PERIOD").and_then(|f|f["deep_link"].as_str()),"blocked_reason":"Nenhum lançamento foi encontrado no período selecionado. Confirme as datas antes da revisão."})
    } else if let Some(item) = pending.first() {
        json!({"code":"complete_checklist_item","title":format!("Cumprir critério: {}",item["title"].as_str().unwrap_or_default()),"is_executable":can_edit,"blocked_reason":if can_edit {Value::Null}else{json!("Você tem permissão apenas de visualização nesta tarefa.")},"parameters":{"checklist_item_id":item["id"]}})
    } else if blocked_deps > 0 || hidden_blocked_dep {
        json!({"code":"blocked_by_dependencies","title":"Aguardando tarefas predecessoras","is_executable":false,"blocked_reason":if hidden_blocked_dep {"Existem tarefas predecessoras pendentes antes da liberação desta etapa.".into()}else{format!("Existem {blocked_deps} tarefa(s) predecessora(s) pendente(s).")}})
    } else if requires_evidence && !has_evidence {
        json!({"code":"register_evidence","title":"Registrar evidência de conclusão","is_executable":can_edit,"blocked_reason":if can_edit {Value::Null}else{json!("Você tem permissão apenas de visualização nesta tarefa.")}})
    } else if approval == "pending" && is_stale {
        json!({"code":"review_stale_recheck","title":"Dados alterados após submissão: reenviar para revisão","is_executable":can_edit,"blocked_reason":"Os dados operacionais mudaram desde o envio da revisão. É necessária nova conferência."})
    } else if approval == "pending" {
        json!({"code":"await_review","title":"Aguardando aprovação do supervisor","is_executable":false,"blocked_reason":"A entrega já foi submetida e aguarda decisão do revisor."})
    } else if approval == "approved" {
        json!({"code":"completed_and_approved","title":"Entrega conferida e aprovada","is_executable":false})
    } else {
        json!({"code":"submit_review","title":"Enviar entrega para revisão do supervisor","is_executable":can_edit,"blocked_reason":if can_edit {Value::Null}else{json!("Você tem permissão apenas de visualização nesta tarefa.")}})
    };
    if let Some(object) = action.as_object_mut() {
        object.entry("blocked_reason").or_insert(Value::Null);
        object.entry("navigation_url").or_insert(Value::Null);
        object.entry("parameters").or_insert(Value::Null);
    }
    let proposals = proposals(task_id, &findings);
    let now = Utc::now();
    let body = json!({"context_version":"4.0-pilot","generated_at":now,"task_id":task_id,"task_version":task_version,"company_id":actor.company_id,"objective":objective,"resource_links":resource_links,"operational_facts":facts,"findings":findings,"proposals":proposals,"pending_summary":{"critical":critical,"warning":warning,"info":info,"total_findings":critical+warning+info},"next_action":action,"checklist":checklist,"evidence_state":{"user_evidence":{"requires_evidence":requires_evidence,"evidence_text":evidence_text,"evidence_url":evidence_url,"evidence_protocol":evidence_protocol,"registered_by":task.try_get::<Option<String>,_>("evidence_registered_by").ok().flatten(),"registered_at":task.try_get::<Option<chrono::NaiveDateTime>,_>("evidence_registered_at").ok().flatten()},"system_observation":{"verified_at":now,"fingerprint":operational_fingerprint,"total_findings":critical+warning+info,"critical_findings":critical,"warning_findings":warning},"review_status":{"approval_state":approval,"requested_by":task.try_get::<Option<String>,_>("approval_requested_by").ok().flatten(),"requested_at":task.try_get::<Option<chrono::NaiveDateTime>,_>("approval_requested_at").ok().flatten(),"decided_by":task.try_get::<Option<String>,_>("approval_decided_by").ok().flatten(),"decided_at":task.try_get::<Option<chrono::NaiveDateTime>,_>("approval_decided_at").ok().flatten(),"approval_reason":task.try_get::<Option<String>,_>("approval_reason").ok().flatten(),"is_stale":is_stale}},"is_stale":is_stale});
    Ok(Json(body))
}

fn finding_action(code: &str, title: &str, f: &Value, allowed: bool, reason: &str) -> Value {
    json!({"code":code,"title":format!("{title}: {}",f["title"].as_str().unwrap_or("")),"is_executable":allowed,"blocked_reason":if allowed {Value::Null}else{json!(reason)},"navigation_url":f["deep_link"],"parameters":{"finding_code":f["code"],"resource_id":f["resource_id"]}})
}
fn finding(
    code: &str,
    severity: &str,
    status: &str,
    title: String,
    message: String,
    kind: &str,
    rid: Option<String>,
    deep: String,
    suggested: &str,
) -> Value {
    json!({"code":code,"severity":severity,"status":status,"title":title,"message":message,"resource_type":kind,"resource_id":rid,"deep_link":deep,"suggested_action":suggested})
}
pub(super) fn proposals(task: i32, findings: &[Value]) -> Vec<Value> {
    let mut out = Vec::new();
    let mut seen = HashMap::new();
    for f in findings {
        let (id,action,title,desc,payload)=match f["code"].as_str().unwrap_or("") {
        "OVERDUE_PENDING"=>(format!("prop-subtask-overdue-{task}"),"create_subtask","Cobrar ou regularizar pendência financeira vencida".to_string(),format!("Criar sub-tarefa de cobrança para regularizar o lançamento vencido em {}.",f["resource_id"].as_str().unwrap_or("período")),json!({"title":format!("Regularizar pendência financeira vencida #{}",f["resource_id"].as_str().unwrap_or(&task.to_string())),"priority":"high"})),
        "MISSING_CATEGORY"=>(format!("prop-checklist-category-{task}"),"add_checklist_item","Classificar lançamento no plano de contas".to_string(),"Adicionar critério obrigatório para preenchimento da categoria contábil antes da conclusão.".into(),json!({"title":"Classificar todos os lançamentos sem categoria no plano de contas","required":true})),
        "OPERATION_PENDING_APPROVAL"=>(format!("prop-subtask-approval-{task}"),"create_subtask","Solicitar aprovação da operação de compras (Carlos / Fernando)".into(),"Criar sub-tarefa para validação formal e assinatura de procurement.".into(),json!({"title":format!("Aprovação formal da operação de importação #{}",f["resource_id"].as_str().unwrap_or(&task.to_string())),"priority":"urgent"})),
        "LANDED_COST_MISSING"=>(format!("prop-checklist-landed-{task}"),"add_checklist_item","Calcular e congelar o landed cost".into(),"Adicionar critério obrigatório para cálculo de impostos e custo nacionalizado dos contêineres.".into(),json!({"title":"Calcular e aprovar o landed cost da importação","required":true})), _=>continue };
        if seen.insert(id.clone(), ()).is_none() {
            out.push(json!({"id":id,"task_id":task,"finding_code":f["code"],"action_type":action,"title":title,"description":desc,"payload":payload,"status":"pending"}));
        }
    }
    out
}

#[derive(serde::Deserialize, Default)]
struct ApplyProposalRequest {
    parameters: Option<Value>,
}

async fn apply_proposal(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Path((task_id, proposal_id)): Path<(i32, String)>,
    Json(request): Json<ApplyProposalRequest>,
) -> Result<Json<Value>> {
    let actor = actor_context(&headers, &state).await?;
    let mut tx = state
        .db
        .begin()
        .await
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    let task = db(sqlx::query(
        "SELECT * FROM tasks WHERE id=$1 AND company_id=$2 AND archived_at IS NULL FOR UPDATE",
    )
    .bind(task_id)
    .bind(actor.company_id)
    .fetch_optional(&mut *tx)
    .await)?
    .ok_or(Failure::NotFound)?;
    if !focus::visible(&task, &actor.user_id)
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::NotFound);
    }
    if !focus::editable_using(&mut *tx, &actor, &task)
        .await
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?
    {
        return Err(Failure::Api(crate::ApiError::Forbidden));
    }

    // The task row lock serializes applications for this task. Activity is the
    // idempotency record, so retries need no client-generated request key.
    if let Some(previous) = db(sqlx::query(
        "SELECT payload FROM task_activity WHERE company_id=$1 AND task_id=$2 AND event_type='execution_proposal_applied' AND payload::jsonb->>'proposal_id'=$3 ORDER BY id LIMIT 1",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .bind(&proposal_id)
    .fetch_optional(&mut *tx)
    .await)? {
        let raw: Option<String> = previous.try_get("payload").ok();
        let payload: Value = raw
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| json!({}));
        let title = payload["proposal_title"].as_str().unwrap_or("Proposta");
        let response = json!({
            "success": true,
            "proposal_id": proposal_id,
            "created_task_id": payload["created_task_id"],
            "created_checklist_id": payload["created_checklist_id"],
            "message": format!("Proposta '{title}' aplicada com sucesso."),
        });
        tx.commit().await.map_err(|_| Failure::Api(crate::ApiError::Internal))?;
        return Ok(Json(response));
    }

    // Regenerate the deterministic findings/proposals from current domain data;
    // a proposal copied from an old execution context is not trusted.
    let fresh = context_for_task(&mut tx, &actor, task_id, &task).await?;
    let proposal = fresh["proposals"]
        .as_array()
        .and_then(|items| items.iter().find(|p| p["id"] == proposal_id))
        .cloned()
        .ok_or(Failure::NotFound)?;
    let parameters = request.parameters.unwrap_or_else(|| json!({}));
    let mut created_task_id = Value::Null;
    let mut created_checklist_id = Value::Null;
    match proposal["action_type"].as_str().unwrap_or("") {
        "create_subtask" => {
            let title = parameters["title"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| proposal["payload"]["title"].as_str())
                .unwrap_or("Sub-tarefa para execução");
            let priority = parameters["priority"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| proposal["payload"]["priority"].as_str())
                .unwrap_or("medium");
            let child = db(sqlx::query_scalar::<_, i32>(
                "INSERT INTO tasks(company_id,title,status,priority,approval_state,visibility_scope,team_id,owner_id,requires_evidence,version,created_at,updated_at) VALUES($1,$2,'todo',$3,'not_required',$4,$5,$6,false,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id",
            )
            .bind(actor.company_id)
            .bind(title)
            .bind(priority)
            .bind(task.try_get::<String, _>("visibility_scope").unwrap_or_else(|_| "general".into()))
            .bind(task.try_get::<Option<String>, _>("team_id").ok().flatten())
            .bind(task.try_get::<Option<String>, _>("owner_id").ok().flatten())
            .fetch_one(&mut *tx)
            .await)?;
            db(sqlx::query(
                "INSERT INTO task_dependencies(company_id,task_id,depends_on_task_id,dependency_type,created_by,created_at) VALUES($1,$2,$3,'blocks',$4,CURRENT_TIMESTAMP)",
            )
            .bind(actor.company_id)
            .bind(task_id)
            .bind(child)
            .bind(&actor.user_id)
            .execute(&mut *tx)
            .await)?;
            created_task_id = json!(child);
        }
        "add_checklist_item" => {
            let title = parameters["title"]
                .as_str()
                .filter(|s| !s.trim().is_empty())
                .or_else(|| proposal["payload"]["title"].as_str())
                .unwrap_or("Critério de validação");
            let required = parameters["required"]
                .as_bool()
                .or_else(|| proposal["payload"]["required"].as_bool())
                .unwrap_or(true);
            let position = fresh["checklist"]
                .as_array()
                .map_or(1, |items| items.len() as i32 + 1);
            let item = db(sqlx::query_scalar::<_, i32>(
                "INSERT INTO task_checklist_items(company_id,task_id,title,position,required,completed,created_at,updated_at) VALUES($1,$2,$3,$4,$5,false,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) RETURNING id",
            )
            .bind(actor.company_id)
            .bind(task_id)
            .bind(title)
            .bind(position)
            .bind(required)
            .fetch_one(&mut *tx)
            .await)?;
            created_checklist_id = json!(item);
        }
        _ => return Err(Failure::NotFound),
    }
    let proposal_title = proposal["title"].as_str().unwrap_or("Proposta");
    let activity = json!({
        "proposal_id": proposal_id,
        "proposal_title": proposal_title,
        "action_type": proposal["action_type"],
        "finding_code": proposal["finding_code"],
        "created_task_id": created_task_id,
        "created_checklist_id": created_checklist_id,
    });
    db(sqlx::query(
        "INSERT INTO task_activity(company_id,task_id,actor_id,event_type,source_client,payload,created_at) VALUES($1,$2,$3,'execution_proposal_applied','web',$4,CURRENT_TIMESTAMP)",
    )
    .bind(actor.company_id)
    .bind(task_id)
    .bind(&actor.user_id)
    .bind(activity.to_string())
    .execute(&mut *tx)
    .await)?;
    tx.commit()
        .await
        .map_err(|_| Failure::Api(crate::ApiError::Internal))?;
    Ok(Json(json!({
        "success": true,
        "proposal_id": proposal_id,
        "created_task_id": created_task_id,
        "created_checklist_id": created_checklist_id,
        "message": format!("Proposta '{proposal_title}' aplicada com sucesso."),
    })))
}

async fn finance_access(connection: &mut PgConnection, a: &ActorContext) -> Result<bool> {
    if a.is_superuser {
        return Ok(true);
    }
    for cap in ["finance.view", "finance.manage"] {
        if has_capability_using(&mut *connection, a, cap, "company", None).await? {
            return Ok(true);
        }
        let teams=db(sqlx::query_scalar::<_,String>("SELECT team_id::text FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active AND (starts_at IS NULL OR starts_at<=CURRENT_TIMESTAMP) AND (ends_at IS NULL OR ends_at>CURRENT_TIMESTAMP)")
            .bind(a.company_id).bind(&a.user_id).fetch_all(&mut *connection).await)?;
        for team in teams {
            if has_capability_using(&mut *connection, a, cap, "team", Some(&team)).await? {
                return Ok(true);
            }
        }
    }
    Ok(false)
}
async fn financial_period(
    connection: &mut PgConnection,
    a: &ActorContext,
    p: &Value,
    task: i32,
) -> Result<(Value, Vec<Value>)> {
    let now = Utc::now();
    let today = now.date_naive();
    if !finance_access(connection, a).await? {
        return Ok((
            json!({"resource_type":"financial_period","queried_at":now,"fingerprint":"","metrics":{},"summary_text":"Acesso restrito aos dados financeiros desta empresa.","access_granted":false,"error":"Permissão 'finance.view' ou 'finance.manage' necessária."}),
            vec![],
        ));
    }
    let start = date(
        p["start_date"].as_str().map(str::to_string),
        today.with_day(1).unwrap_or(today),
    );
    let month_start = today.with_day(1).unwrap_or(today);
    let next_month = if today.month() == 12 {
        month_start
            .with_year(today.year() + 1)
            .and_then(|d| d.with_month(1))
    } else {
        month_start.with_month(today.month() + 1)
    };
    let month_end = next_month.and_then(|d| d.pred_opt()).unwrap_or(today);
    let end = date(p["end_date"].as_str().map(str::to_string), month_end);
    let basis = match p["date_basis"].as_str().unwrap_or("due_date") {
        "payment_date" => "payment_date",
        "competence_date" => "competence_date",
        _ => "due_date",
    };
    let col = match basis {
        "payment_date" => "payment_date",
        "competence_date" => "competence_date",
        _ => "due_date",
    };
    let q=format!("SELECT id,title,amount,status,type,category_id,due_date,competence_date,payment_date,beneficiary FROM financial_postings WHERE company_id=$1 AND {col}>=$2 AND {col}<=$3 ORDER BY due_date,id");
    let rows = db(sqlx::query(&q)
        .bind(a.company_id)
        .bind(start)
        .bind(end)
        .fetch_all(&mut *connection)
        .await)?;
    let total = rows.len();
    let payable: rust_decimal::Decimal = rows
        .iter()
        .filter(|r| r.try_get::<String, _>("type").ok().as_deref() == Some("payable"))
        .filter_map(|r| r.try_get::<rust_decimal::Decimal, _>("amount").ok())
        .sum();
    let receivable: rust_decimal::Decimal = rows
        .iter()
        .filter(|r| r.try_get::<String, _>("type").ok().as_deref() == Some("receivable"))
        .filter_map(|r| r.try_get::<rust_decimal::Decimal, _>("amount").ok())
        .sum();
    let mut raw = String::new();
    let mut fs = Vec::new();
    let mut pending = 0;
    let mut paid = 0;
    let mut overdue = 0;
    for r in rows.iter().take(1000) {
        let id: i32 = r.try_get("id").unwrap_or_default();
        let title: String = r.try_get("title").unwrap_or_default();
        let amount: rust_decimal::Decimal = r.try_get("amount").unwrap_or_default();
        let status: String = r.try_get("status").unwrap_or_default();
        let ty: String = r.try_get("type").unwrap_or_default();
        let cat: Option<i32> = r.try_get("category_id").unwrap_or(None);
        let due: Option<NaiveDate> = r.try_get("due_date").unwrap_or(None);
        let comp: Option<NaiveDate> = r.try_get("competence_date").unwrap_or(None);
        let pay: Option<NaiveDate> = r.try_get("payment_date").unwrap_or(None);
        let beneficiary: Option<String> = r.try_get("beneficiary").unwrap_or(None);
        let cat_s = cat.map(|x| x.to_string()).unwrap_or_else(|| "None".into());
        let due_s = due.map(|x| x.to_string()).unwrap_or_else(|| "None".into());
        let comp_s = comp.map(|x| x.to_string()).unwrap_or_else(|| "None".into());
        let pay_s = pay.map(|x| x.to_string()).unwrap_or_else(|| "None".into());
        if !raw.is_empty() {
            raw.push(';')
        }
        raw.push_str(&format!(
            "{id}:{amount}:{status}:{ty}:{cat_s}:{due_s}:{comp_s}:{pay_s}:{}",
            beneficiary.unwrap_or_default()
        ));
        if status == "pending" {
            pending += 1
        }
        if status == "paid" {
            paid += 1
        }
        if status == "overdue" {
            overdue += 1
        }
        let deep=format!("/financeiro/lancamentos?start_date={start}&end_date={end}&date_basis={basis}&posting_id={id}&from_task_id={task}");
        if cat.is_none() {
            fs.push(finding("MISSING_CATEGORY","warning","confirmed",format!("Lançamento sem categoria: {title}"),format!("Lançamento #{id} ('{title}') no valor de R$ {amount:.2} não possui categoria financeira associada."),"financial_posting",Some(id.to_string()),deep.clone(),"Abrir lançamento no financeiro e selecionar uma categoria."));
        }
        if status == "paid" && pay.is_none() {
            fs.push(finding("MISSING_PAYMENT_DATE","critical","confirmed",format!("Pago sem data de liquidação: {title}"),format!("Lançamento #{id} ('{title}') consta com status 'Pago', mas não tem data de pagamento preenchida."),"financial_posting",Some(id.to_string()),deep.clone(),"Informar a data real de liquidação do pagamento."));
        }
        if status == "pending" && due.is_some_and(|d| d < today) {
            fs.push(finding(
                "OVERDUE_PENDING",
                "warning",
                "confirmed",
                format!("Vencido não baixado: {title}"),
                format!(
                    "Lançamento #{id} ('{title}') venceu em {} e ainda consta como pendente.",
                    due.unwrap_or(today).format("%d/%m/%Y")
                ),
                "financial_posting",
                Some(id.to_string()),
                deep,
                "Confirmar pagamento ou registrar justificativa de atraso.",
            ));
        }
    }
    let sample = &rows[..rows.len().min(1000)];
    let mut peer_counts: HashMap<(String, rust_decimal::Decimal, Option<NaiveDate>), usize> =
        HashMap::new();
    let sample_keys: Vec<(String, rust_decimal::Decimal, Option<NaiveDate>)> = sample
        .iter()
        .map(|r| {
            let ty: String = r.try_get("type").unwrap_or_default();
            let amount: rust_decimal::Decimal = r.try_get("amount").unwrap_or_default();
            let due: Option<NaiveDate> = r.try_get("due_date").unwrap_or(None);
            (ty, amount, due)
        })
        .collect();
    for key in &sample_keys {
        *peer_counts.entry(key.clone()).or_insert(0) += 1;
    }
    for (r, key) in sample.iter().zip(sample_keys.iter()) {
        let peers = peer_counts.get(key).copied().unwrap_or(0);
        if peers > 1 {
            let id: i32 = r.try_get("id").unwrap_or_default();
            let title: String = r.try_get("title").unwrap_or_default();
            let ty = &key.0;
            let amount = key.1;
            let pdate = key
                .2
                .map(|d| d.format("%d/%m/%Y").to_string())
                .unwrap_or_else(|| "s/d".into());
            fs.push(finding("SUSPECTED_DUPLICATE","warning","suspect",format!("Candidato a duplicidade: {title}"),format!("Lançamento #{id} possui mesmo valor (R$ {amount:.2}), tipo ('{ty}') e vencimento ({pdate}) que outros {} registro(s) no mesmo período. Candidato a duplicidade requer verificação manual; nunca exclua sem conferência.",peers-1),"financial_posting",Some(id.to_string()),format!("/financeiro/lancamentos?start_date={start}&end_date={end}&date_basis={basis}&posting_id={id}&from_task_id={task}"),"Conferir comprovantes e confirmar se representam despesas distintas."));
        }
    }
    let fp = hash(&raw);
    let basis_pt = match basis {
        "payment_date" => "pagamento",
        "competence_date" => "competência",
        _ => "vencimento",
    };
    let partial = total > 1000;
    let summary=format!("{total} lançamentos encontrados no período de {} a {} (base: {basis_pt}). A pagar: R$ {payable:.2} | A receber: R$ {receivable:.2}.{}",start.format("%d/%m/%Y"),end.format("%d/%m/%Y"),if partial{" [AVISO: conferência parcial >1.000 lançamentos]"}else{""});
    if partial {
        fs.push(finding("VOLUME_LIMIT_EXCEEDED","warning","confirmed","Limite de amostragem atingido (>1.000 lançamentos)".into(),format!("O período consultado possui {total} lançamentos (acima de 1.000). Os totais e o hash de integridade cobrem todo o período, mas a conferência detalhada exige recortar intervalos menores para aprovação integral."),"financial_period",None,format!("/financeiro/lancamentos?start_date={start}&end_date={end}&date_basis={basis}&from_task_id={task}"),"Refinar o intervalo de datas do vínculo para conferência integral de períodos menores."));
    }
    if total == 0 {
        fs.push(finding("EMPTY_PERIOD","info","insufficient_info","Nenhum registro no recorte".into(),format!("Nenhum lançamento foi encontrado para o período de {} a {} (base temporal: {basis_pt}). Isto indica ausência de lançamentos, e não garantia de regularidade financeira.",start.format("%d/%m/%Y"),end.format("%d/%m/%Y")),"financial_period",None,format!("/financeiro/lancamentos?start_date={start}&end_date={end}&date_basis={basis}&from_task_id={task}"),"Verificar se o período e a base temporal estão corretos ou registrar lançamentos."));
    }
    let order = |code: &str| match code {
        "MISSING_CATEGORY" => 0,
        "MISSING_PAYMENT_DATE" => 1,
        "OVERDUE_PENDING" => 2,
        "SUSPECTED_DUPLICATE" => 3,
        "VOLUME_LIMIT_EXCEEDED" => 4,
        "EMPTY_PERIOD" => 5,
        _ => 6,
    };
    fs.sort_by_key(|f| order(f["code"].as_str().unwrap_or("")));
    Ok((
        json!({"resource_type":"financial_period","queried_at":now,"fingerprint":fp,"metrics":{"start_date":start,"end_date":end,"date_basis":basis,"total_postings":total,"payable_total":money(payable),"receivable_total":money(receivable),"paid_count":paid,"pending_count":pending,"overdue_count":overdue,"is_partial":partial},"summary_text":summary,"access_granted":true,"error":null}),
        fs,
    ))
}

async fn financial_posting(
    connection: &mut PgConnection,
    a: &ActorContext,
    id: &str,
    task: i32,
) -> Result<(Value, Vec<Value>)> {
    let now = Utc::now();
    if !finance_access(connection, a).await? {
        return Ok((
            json!({"resource_type":"financial_posting","queried_at":now,"fingerprint":"","metrics":{},"summary_text":"Acesso restrito aos dados financeiros desta empresa.","access_granted":false,"error":"Permissão 'finance.view' ou 'finance.manage' necessária."}),
            vec![],
        ));
    }
    let Ok(id_num) = id.parse::<i64>() else {
        return Ok((
            json!({"resource_type":"financial_posting","queried_at":now,"fingerprint":"","metrics":{},"summary_text":"Identificador de lançamento inválido.","access_granted":true,"error":format!("ID inválido: {id}")}),
            vec![],
        ));
    };
    let r=db(sqlx::query("SELECT id,title,amount,status,type,category_id,due_date,payment_date,competence_date,beneficiary FROM financial_postings WHERE company_id=$1 AND id=$2").bind(a.company_id).bind(id_num).fetch_optional(&mut *connection).await)?;
    let Some(r) = r else {
        return Ok((
            json!({"resource_type":"financial_posting","queried_at":now,"fingerprint":"","metrics":{},"summary_text":"Lançamento financeiro não encontrado nesta empresa.","access_granted":true,"error":format!("Lançamento #{id_num} não encontrado.")}),
            vec![],
        ));
    };
    let title: String = r.try_get("title").unwrap_or_default();
    let amount: rust_decimal::Decimal = r.try_get("amount").unwrap_or_default();
    let status: String = r.try_get("status").unwrap_or_default();
    let ty: String = r.try_get("type").unwrap_or_default();
    let cat: Option<i32> = r.try_get("category_id").unwrap_or(None);
    let due: Option<NaiveDate> = r.try_get("due_date").unwrap_or(None);
    let pay: Option<NaiveDate> = r.try_get("payment_date").unwrap_or(None);
    let comp: Option<NaiveDate> = r.try_get("competence_date").unwrap_or(None);
    let ben: Option<String> = r.try_get("beneficiary").unwrap_or(None);
    let fp = hash(&format!(
        "{id_num}:{amount}:{status}:{ty}:{}:{}:{}:{}:{}",
        cat.map(|x| x.to_string()).unwrap_or_else(|| "None".into()),
        due.map(|x| x.to_string()).unwrap_or_else(|| "None".into()),
        comp.map(|x| x.to_string()).unwrap_or_else(|| "None".into()),
        pay.map(|x| x.to_string()).unwrap_or_else(|| "None".into()),
        ben.unwrap_or_default()
    ));
    let mut fs = vec![];
    let deep = format!("/financeiro/lancamentos?posting_id={id_num}&from_task_id={task}");
    if cat.is_none() {
        fs.push(finding(
            "MISSING_CATEGORY",
            "warning",
            "confirmed",
            format!("Lançamento sem categoria: {title}"),
            format!("Lançamento #{id_num} não possui categoria financeira atribuída."),
            "financial_posting",
            Some(id_num.to_string()),
            deep.clone(),
            "Classificar categoria no módulo financeiro.",
        ));
    }
    if status == "paid" && pay.is_none() {
        fs.push(finding(
            "MISSING_PAYMENT_DATE",
            "critical",
            "confirmed",
            format!("Pago sem data de liquidação: {title}"),
            format!("Lançamento #{id_num} está marcado como 'paid', mas sem data de pagamento."),
            "financial_posting",
            Some(id_num.to_string()),
            deep,
            "Preencher a data de liquidação do pagamento.",
        ));
    }
    Ok((
        json!({"resource_type":"financial_posting","queried_at":now,"fingerprint":fp,"metrics":{"id":id_num,"title":title,"amount":money(amount),"status":status,"type":ty,"due_date":due,"payment_date":pay},"summary_text":format!("Lançamento #{id_num} ({title}) - R$ {amount:.2} ({status})"),"access_granted":true,"error":null}),
        fs,
    ))
}
async fn purchase_operation(
    connection: &mut PgConnection,
    a: &ActorContext,
    id: &str,
    task: i32,
) -> Result<(Value, Vec<Value>)> {
    let now = Utc::now();
    let mut allowed = a.is_superuser;
    if !allowed {
        let teams=db(sqlx::query_scalar::<_,String>("SELECT team_id::text FROM organization_team_memberships WHERE company_id=$1 AND user_id=$2 AND is_active AND (starts_at IS NULL OR starts_at<=CURRENT_TIMESTAMP) AND (ends_at IS NULL OR ends_at>CURRENT_TIMESTAMP)").bind(a.company_id).bind(&a.user_id).fetch_all(&mut *connection).await)?;
        for cap in ["purchases.view", "purchases.manage", "purchases.approve"] {
            if has_capability_using(&mut *connection, a, cap, "company", None).await? {
                allowed = true;
                break;
            }
            for team in &teams {
                if has_capability_using(&mut *connection, a, cap, "team", Some(team)).await? {
                    allowed = true;
                    break;
                }
            }
            if allowed {
                break;
            }
        }
    }
    if !allowed {
        return Ok((
            json!({"resource_type":"purchase_operation","queried_at":now,"fingerprint":"","metrics":{},"summary_text":"Acesso restrito: você não possui permissão para visualizar dados de compras (purchases.view).","access_granted":false,"error":"UNAUTHORIZED_PURCHASE_ACCESS"}),
            vec![],
        ));
    }
    let Ok(idn) = id.trim().parse::<i64>() else {
        return Ok((
            json!({"resource_type":"purchase_operation","queried_at":now,"fingerprint":"","summary_text":format!("ID de operação inválido: '{id}'."),"access_granted":true,"error":"INVALID_OPERATION_ID"}),
            vec![],
        ));
    };
    let op=db(sqlx::query("SELECT id,name,approval_status,container_type,submitted_by,submitted_at,review_notes,approved_total_fob,approved_total_cif,approved_total_landed_cost,exchange_rate,updated_at FROM purchase_import_operation WHERE company_id=$1 AND id=$2").bind(a.company_id).bind(idn).fetch_optional(&mut *connection).await)?;
    let Some(r) = op else {
        return Ok((
            json!({"resource_type":"purchase_operation","queried_at":now,"fingerprint":"","summary_text":format!("Operação de importação #{idn} não encontrada."),"access_granted":true,"error":"OPERATION_NOT_FOUND"}),
            vec![],
        ));
    };
    let name: String = r.try_get("name").unwrap_or_default();
    let approval: String = r.try_get("approval_status").unwrap_or_default();
    let container: Option<String> = r.try_get("container_type").unwrap_or(None);
    let submitted: Option<String> = r.try_get("submitted_by").unwrap_or(None);
    let submitted_at: Option<chrono::NaiveDateTime> = r.try_get("submitted_at").unwrap_or(None);
    let notes: Option<String> = r.try_get("review_notes").unwrap_or(None);
    let updated: chrono::NaiveDateTime =
        r.try_get("updated_at").unwrap_or_else(|_| now.naive_utc());
    let count: i64 = db(sqlx::query_scalar(
        "SELECT count(*) FROM purchase_order WHERE company_id=$1 AND operation_id=$2",
    )
    .bind(a.company_id)
    .bind(idn)
    .fetch_one(&mut *connection)
    .await)?;
    let deep = format!("/compras/operacoes?operation_id={idn}&from_task_id={task}");
    let mut fs = vec![];
    if approval == "draft" {
        fs.push(finding(
            "OPERATION_DRAFT",
            "info",
            "confirmed",
            "Operação de importação em rascunho".into(),
            format!("A operação '{name}' ainda está em fase de planejamento/rascunho."),
            "purchase_operation",
            Some(idn.to_string()),
            deep.clone(),
            "Finalizar premissas de custo e submeter para revisão.",
        ));
    } else if approval == "in_review" {
        fs.push(finding("OPERATION_PENDING_APPROVAL","warning","confirmed","Operação aguardando aprovação de supervisão".into(),format!("A operação '{name}' foi submetida por {} em {} e aguarda parecer da supervisão (Carlos / Fernando).",submitted.as_deref().unwrap_or("usuário"),submitted_at.map(|v|v.format("%d/%m/%Y").to_string()).unwrap_or_else(||"data recente".into())),"purchase_operation",Some(idn.to_string()),deep.clone(),"Solicitar revisão formal da operação de compras."));
    } else if approval == "changes_requested" {
        fs.push(finding(
            "OPERATION_CHANGES_REQUESTED",
            "critical",
            "confirmed",
            "Ajustes solicitados pelo revisor".into(),
            format!(
                "A operação '{name}' recebeu solicitação de ajustes: {}",
                notes.as_deref().unwrap_or("Consulte as notas de revisão.")
            ),
            "purchase_operation",
            Some(idn.to_string()),
            deep.clone(),
            "Efetuar as correções solicitadas e ressubmeter a operação.",
        ));
    }
    let landed: Option<rust_decimal::Decimal> =
        r.try_get("approved_total_landed_cost").unwrap_or(None);
    if approval == "approved" && landed.is_none() {
        fs.push(finding("LANDED_COST_MISSING","warning","suspect","Custo landed não calculado".into(),"A operação foi aprovada mas não possui o snapshot do custo total de importação (landed cost).".into(),"purchase_operation",Some(idn.to_string()),deep.clone(),"Recalcular e congelar o custo unitário nacionalizado dos produtos."));
    }
    if count == 0 {
        fs.push(finding(
            "OPERATION_NO_CONTAINERS",
            "info",
            "confirmed",
            "Sem contêineres vinculados".into(),
            "Nenhum contêiner ou pedido de compra foi vinculado a esta pasta de operação.".into(),
            "purchase_operation",
            Some(idn.to_string()),
            deep,
            "Adicionar contêineres e vincular itens de catálogo na operação.",
        ));
    }
    let updated_iso = updated.to_string().replace(' ', "T");
    let fp = hash(&format!("op:{idn}:{approval}:{updated_iso}:{count}"));
    Ok((
        json!({"resource_type":"purchase_operation","queried_at":now,"fingerprint":fp,"metrics":{"operation_id":idn,"name":name,"container_type":container,"container_count":count,"approval_status":approval,"submitted_by":submitted,"approved_total_fob":r.try_get::<Option<rust_decimal::Decimal>,_>("approved_total_fob").unwrap_or(None),"approved_total_cif":r.try_get::<Option<rust_decimal::Decimal>,_>("approved_total_cif").unwrap_or(None),"approved_total_landed_cost":landed,"exchange_rate":r.try_get::<Option<f64>,_>("exchange_rate").unwrap_or(None)},"summary_text":format!("Operação '{name}' ({}) • {count} contêiner(es) • Aprovação: {approval}",container.as_deref().unwrap_or("40_hc")),"access_granted":true,"error":null}),
        fs,
    ))
}
