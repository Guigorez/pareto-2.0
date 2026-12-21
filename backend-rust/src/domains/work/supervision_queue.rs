//! Read-only supervisory queue endpoint (`GET /api/v1/tasks/supervision-queue`).

use super::{actor_context, ActorContext};
use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{NaiveDate, NaiveDateTime, Utc};
use serde_json::{json, Value};
use sqlx::Row;
use std::sync::Arc;

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/tasks/supervision-queue",
        get(list_supervision_queue),
    )
}

#[derive(Debug)]
struct SupervisionGrant {
    scope: String,
    team_id: Option<String>,
}

impl SupervisionGrant {
    fn allows_task(&self, visibility_scope: &str, task_team_id: Option<&str>) -> bool {
        let target_rank = match visibility_scope {
            "team" => 1,
            "general" => 2,
            _ => return false,
        };
        let grant_rank = match self.scope.as_str() {
            "own" => 0,
            "team" => 1,
            "company" => 2,
            "global" => 3,
            _ => return false,
        };
        if grant_rank < target_rank {
            return false;
        }
        if self.scope == "team" {
            return matches!(
                (task_team_id.filter(|id| !id.is_empty()), self.team_id.as_deref()),
                (Some(expected), Some(granted)) if expected == granted
            );
        }
        true
    }
}

/// Load active `tasks.assign` / `tasks.approve` grants matching Python's `EffectiveAccess`.
async fn load_supervision_grants(
    state: &crate::AppState,
    actor: &ActorContext,
    moment: NaiveDateTime,
) -> Result<Vec<SupervisionGrant>, crate::ApiError> {
    let rows = sqlx::query(
        r#"SELECT ar.default_scope AS scope, NULL::text AS team_id
           FROM user_access_role_assignments ura
           JOIN access_roles ar ON ar.id = ura.role_id
           JOIN access_role_capabilities arc ON arc.role_id = ar.id
           JOIN access_capabilities ac ON ac.id = arc.capability_id
           WHERE ura.company_id = $1
             AND ura.user_id = $2
             AND ura.is_active = TRUE
             AND ar.company_id = $1
             AND ar.is_active = TRUE
             AND (ura.starts_at IS NULL OR ura.starts_at <= $3)
             AND (ura.ends_at IS NULL OR ura.ends_at > $3)
             AND ac.key IN ('tasks.assign', 'tasks.approve')
           UNION ALL
           SELECT r.default_scope AS scope, r.team_id::text AS team_id
           FROM user_responsibility_assignments ura
           JOIN operational_responsibilities r ON r.id = ura.responsibility_id
           JOIN responsibility_capabilities rc ON rc.responsibility_id = r.id
           JOIN access_capabilities ac ON ac.id = rc.capability_id
           WHERE ura.company_id = $1
             AND ura.user_id = $2
             AND ura.is_active = TRUE
             AND r.company_id = $1
             AND r.is_active = TRUE
             AND (ura.starts_at IS NULL OR ura.starts_at <= $3)
             AND (ura.ends_at IS NULL OR ura.ends_at > $3)
             AND ac.key IN ('tasks.assign', 'tasks.approve')
             AND NOT EXISTS (
               SELECT 1
               FROM coverage_assignments ca
               JOIN coverage_plans cp ON cp.id = ca.coverage_plan_id
               WHERE cp.company_id = $1
                 AND cp.absent_user_id = $2
                 AND cp.status = 'active'
                 AND ca.mode = 'replace'
                 AND ca.responsibility_id = r.id
                 AND cp.starts_at <= $3
                 AND cp.ends_at > $3
             )
           UNION ALL
           SELECT r.default_scope AS scope, r.team_id::text AS team_id
           FROM coverage_assignments ca
           JOIN coverage_plans cp ON cp.id = ca.coverage_plan_id
           JOIN operational_responsibilities r ON r.id = ca.responsibility_id
           JOIN responsibility_capabilities rc ON rc.responsibility_id = r.id
           JOIN access_capabilities ac ON ac.id = rc.capability_id
           WHERE cp.company_id = $1
             AND cp.status = 'active'
             AND ca.target_user_id = $2
             AND cp.starts_at <= $3
             AND cp.ends_at > $3
             AND r.is_active = TRUE
             AND NOT (ca.mode = 'read_only' AND ac.action NOT IN ('view', 'view_own', 'view_team', 'view_company'))
             AND ac.key IN ('tasks.assign', 'tasks.approve')
           UNION ALL
           SELECT 'team'::text AS scope, otm.team_id::text AS team_id
           FROM organization_team_memberships otm
           WHERE otm.company_id = $1
             AND otm.user_id = $2
             AND otm.is_active = TRUE
             AND otm.authority_level IN ('supervision', 'management', 'director')
             AND (otm.starts_at IS NULL OR otm.starts_at <= $3)
             AND (otm.ends_at IS NULL OR otm.ends_at > $3)"#,
    )
    .bind(actor.company_id)
    .bind(&actor.user_id)
    .bind(moment)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut grants = Vec::with_capacity(rows.len());
    for row in rows {
        grants.push(SupervisionGrant {
            scope: row
                .try_get("scope")
                .map_err(|_| crate::ApiError::Internal)?,
            team_id: row
                .try_get("team_id")
                .map_err(|_| crate::ApiError::Internal)?,
        });
    }
    Ok(grants)
}

fn is_truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|x| x != 0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(items) => !items.is_empty(),
        Value::Object(map) => !map.is_empty(),
    }
}

fn has_assignee(raw_assignees: Option<&str>) -> bool {
    let Some(raw) = raw_assignees else {
        return false;
    };
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(raw) else {
        return false;
    };
    items.iter().any(|item| {
        item.as_object()
            .and_then(|obj| obj.get("id"))
            .is_some_and(is_truthy)
    })
}

fn urgency_rank(
    approval_state: &str,
    status: &str,
    assigned: bool,
    due_date: Option<NaiveDate>,
    today: NaiveDate,
) -> u8 {
    if approval_state == "pending" {
        0
    } else if status == "blocked" {
        1
    } else if !assigned {
        2
    } else if due_date.is_some_and(|due| due < today) {
        3
    } else {
        4
    }
}

fn normalize_assignees(payload: &mut Value) {
    let Some(assignees) = payload.get_mut("assignees").and_then(Value::as_array_mut) else {
        return;
    };
    for assignee in assignees {
        let Some(object) = assignee.as_object_mut() else {
            continue;
        };
        object.entry("avatar").or_insert(Value::Null);
        object.entry("role").or_insert(Value::Null);
    }
}

async fn list_supervision_queue(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
) -> Result<Response, crate::ApiError> {
    let actor = actor_context(&headers, &state).await?;
    let moment = Utc::now().naive_utc();
    let today = moment.date();

    let grants = if actor.is_superuser {
        Vec::new()
    } else {
        let loaded = load_supervision_grants(&state, &actor, moment).await?;
        if loaded.is_empty() {
            return Ok((
                StatusCode::FORBIDDEN,
                Json(json!({"detail": "Permissão de supervisão necessária."})),
            )
                .into_response());
        }
        loaded
    };

    let rows = sqlx::query(
        r#"SELECT *
           FROM tasks
           WHERE company_id = $1
             AND archived_at IS NULL
             AND visibility_scope IN ('general', 'team')
           ORDER BY due_date ASC NULLS LAST, created_at DESC"#,
    )
    .bind(actor.company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    struct QueueItem {
        urgency: u8,
        due_date: NaiveDate,
        title_key: String,
        payload: Value,
    }

    let mut queue = Vec::new();
    for row in rows {
        let visibility_scope: &str = row
            .try_get("visibility_scope")
            .map_err(|_| crate::ApiError::Internal)?;
        let team_id: Option<&str> = row
            .try_get("team_id")
            .map_err(|_| crate::ApiError::Internal)?;
        if !actor.is_superuser
            && !grants
                .iter()
                .any(|grant| grant.allows_task(visibility_scope, team_id))
        {
            continue;
        }

        let approval_state: &str = row
            .try_get("approval_state")
            .map_err(|_| crate::ApiError::Internal)?;
        let status: &str = row
            .try_get("status")
            .map_err(|_| crate::ApiError::Internal)?;
        let assignees_raw: Option<&str> = row
            .try_get("assignees")
            .map_err(|_| crate::ApiError::Internal)?;
        let due_date: Option<NaiveDate> = row
            .try_get("due_date")
            .map_err(|_| crate::ApiError::Internal)?;

        let assigned = has_assignee(assignees_raw);
        let urgency = urgency_rank(approval_state, status, assigned, due_date, today);
        if urgency >= 4 {
            continue;
        }

        let title: &str = row
            .try_get("title")
            .map_err(|_| crate::ApiError::Internal)?;
        let mut payload = super::tasks::task_response(&row)?;
        normalize_assignees(&mut payload);
        queue.push(QueueItem {
            urgency,
            due_date: due_date.unwrap_or(NaiveDate::MAX),
            title_key: title.to_lowercase(),
            payload,
        });
    }

    queue.sort_by(|left, right| {
        (left.urgency, left.due_date, &left.title_key).cmp(&(
            right.urgency,
            right.due_date,
            &right.title_key,
        ))
    });

    let response: Vec<Value> = queue.into_iter().map(|item| item.payload).collect();
    Ok((StatusCode::OK, Json(response)).into_response())
}
