//! Read-only supervisory workload redistribution suggestions.

use super::actor_context;
use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use chrono::{Duration, NaiveDate, NaiveDateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::Row;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};

pub(super) fn router() -> Router<Arc<crate::AppState>> {
    Router::new().route(
        "/api/v1/tasks/redistribution-suggestions",
        get(list_redistribution_suggestions),
    )
}

#[derive(Deserialize)]
struct RedistributionQuery {
    task_id: Option<i32>,
    team_id: Option<String>,
    limit: Option<i64>,
}

#[derive(Clone, Debug)]
struct AssignGrant {
    scope: String,
    team_id: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
struct CandidateWorkload {
    user_id: String,
    name: String,
    avatar: Option<String>,
    active_tasks: i64,
    overdue_tasks: i64,
    due_soon_tasks: i64,
    workload_score: i64,
}

#[derive(Debug)]
struct ActiveTask {
    id: i32,
    title: String,
    team_id: Option<String>,
    visibility_scope: String,
    due_date: Option<NaiveDate>,
    assigned_ids: HashSet<String>,
}

#[derive(Serialize)]
struct RedistributionSuggestion {
    task_id: i32,
    task_title: String,
    team_id: Option<String>,
    reason: &'static str,
    candidates: Vec<CandidateWorkload>,
    generated_at: NaiveDateTime,
}

fn forbidden_distribution() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail": "Permissão de distribuição necessária."})),
    )
        .into_response()
}

fn unprocessable(detail: &str) -> Response {
    (
        StatusCode::UNPROCESSABLE_ENTITY,
        Json(json!({"detail": detail})),
    )
        .into_response()
}

fn parse_assignee_ids(raw: Option<&str>) -> HashSet<String> {
    let mut ids = HashSet::new();
    let Some(raw) = raw else {
        return ids;
    };
    let Ok(Value::Array(items)) = serde_json::from_str::<Value>(raw) else {
        return ids;
    };
    for item in items {
        let Some(obj) = item.as_object() else {
            continue;
        };
        match obj.get("id") {
            Some(Value::String(s)) if !s.is_empty() => {
                ids.insert(s.clone());
            }
            Some(Value::Number(n)) if n.to_string() != "0" => {
                ids.insert(n.to_string());
            }
            Some(Value::Bool(true)) => {
                ids.insert("True".to_owned());
            }
            _ => {}
        }
    }
    ids
}

fn grants_allow_task(
    grants: &[AssignGrant],
    visibility_scope: &str,
    task_team_id: Option<&str>,
) -> bool {
    let target_scope = match visibility_scope {
        "team" => "team",
        "general" => "company",
        _ => return false,
    };
    grants.iter().any(|grant| match grant.scope.as_str() {
        "global" | "company" => true,
        "team" => {
            target_scope == "team"
                && task_team_id.is_some_and(|t| !t.is_empty())
                && grant.team_id.as_deref() == task_team_id
        }
        _ => false,
    })
}

async fn load_assign_grants(
    db: &sqlx::PgPool,
    company_id: i64,
    user_id: &str,
    now: NaiveDateTime,
) -> Result<Vec<AssignGrant>, crate::ApiError> {
    let rows = sqlx::query(
        r#"SELECT r.default_scope AS scope, NULL::text AS team_id
           FROM user_access_role_assignments a
           JOIN access_roles r ON r.id = a.role_id AND r.company_id = a.company_id
           JOIN access_role_capabilities rc ON rc.role_id = r.id
           JOIN access_capabilities c ON c.id = rc.capability_id
           WHERE a.company_id = $1 AND a.user_id = $2 AND a.is_active = TRUE
             AND r.company_id = $1 AND r.is_active = TRUE AND c.key = 'tasks.assign'
             AND (a.starts_at IS NULL OR a.starts_at <= $3)
             AND (a.ends_at IS NULL OR a.ends_at > $3)
           UNION ALL
           SELECT r.default_scope AS scope, r.team_id::text AS team_id
           FROM user_responsibility_assignments a
           JOIN operational_responsibilities r ON r.id = a.responsibility_id AND r.company_id = a.company_id
           JOIN responsibility_capabilities rc ON rc.responsibility_id = r.id
           JOIN access_capabilities c ON c.id = rc.capability_id
           WHERE a.company_id = $1 AND a.user_id = $2 AND a.is_active = TRUE
             AND r.company_id = $1 AND r.is_active = TRUE AND c.key = 'tasks.assign'
             AND (a.starts_at IS NULL OR a.starts_at <= $3)
             AND (a.ends_at IS NULL OR a.ends_at > $3)
             AND NOT EXISTS (
                 SELECT 1 FROM coverage_plans cp
                 JOIN coverage_assignments ca ON ca.coverage_plan_id = cp.id
                 WHERE cp.company_id = $1 AND cp.absent_user_id = $2
                   AND cp.status = 'active' AND ca.mode = 'replace'
                   AND cp.starts_at <= $3 AND cp.ends_at > $3
                   AND ca.responsibility_id = r.id
             )
           UNION ALL
           SELECT r.default_scope AS scope, r.team_id::text AS team_id
           FROM coverage_plans cp
           JOIN coverage_assignments ca ON ca.coverage_plan_id = cp.id
           JOIN operational_responsibilities r ON r.id = ca.responsibility_id
           JOIN responsibility_capabilities rc ON rc.responsibility_id = r.id
           JOIN access_capabilities c ON c.id = rc.capability_id
           WHERE cp.company_id = $1 AND cp.status = 'active' AND ca.target_user_id = $2
             AND cp.starts_at <= $3 AND cp.ends_at > $3
             AND r.is_active = TRUE AND c.key = 'tasks.assign'
             AND NOT (ca.mode = 'read_only' AND c.action NOT IN ('view', 'view_own', 'view_team', 'view_company'))
           UNION ALL
           SELECT 'team'::text AS scope, team_id::text AS team_id
           FROM organization_team_memberships
           WHERE company_id = $1 AND user_id = $2 AND is_active = TRUE
             AND authority_level IN ('supervision', 'management', 'director')
             AND (starts_at IS NULL OR starts_at <= $3)
             AND (ends_at IS NULL OR ends_at > $3)"#,
    )
    .bind(company_id)
    .bind(user_id)
    .bind(now)
    .fetch_all(db)
    .await
    .map_err(|_| crate::ApiError::Internal)?;

    let mut grants = Vec::with_capacity(rows.len());
    for row in rows {
        grants.push(AssignGrant {
            scope: row.try_get("scope").map_err(|_| crate::ApiError::Internal)?,
            team_id: row
                .try_get("team_id")
                .map_err(|_| crate::ApiError::Internal)?,
        });
    }
    Ok(grants)
}

async fn list_redistribution_suggestions(
    State(state): State<Arc<crate::AppState>>,
    headers: HeaderMap,
    Query(query): Query<RedistributionQuery>,
) -> Result<Json<Vec<RedistributionSuggestion>>, Response> {
    let actor = actor_context(&headers, &state)
        .await
        .map_err(IntoResponse::into_response)?;

    if query.task_id.is_some_and(|id| id <= 0) {
        return Err(unprocessable("task_id must be greater than 0"));
    }
    let limit = query.limit.unwrap_or(50);
    if !(1..=100).contains(&limit) {
        return Err(unprocessable("limit must be between 1 and 100"));
    }

    let now = Utc::now().naive_utc();
    let grants = if actor.is_superuser {
        Vec::new()
    } else {
        load_assign_grants(&state.db, actor.company_id, &actor.user_id, now)
            .await
            .map_err(IntoResponse::into_response)?
    };

    let can_assign_shared_work = actor.is_superuser
        || grants
            .iter()
            .any(|g| matches!(g.scope.as_str(), "company" | "team" | "global"));
    if !can_assign_shared_work {
        return Err(forbidden_distribution());
    }

    let candidate_team_id = query.team_id.as_deref().filter(|s| !s.is_empty());
    let candidate_rows = sqlx::query(
        r#"SELECT DISTINCT
               u.id,
               COALESCE(NULLIF(u.name, ''), 'Usuário') AS name,
               u.image AS avatar
           FROM "user" AS u
           JOIN user_companies AS uc ON uc.user_id = u.id
           WHERE uc.company_id = $1
             AND (
               $2::text IS NULL
               OR EXISTS (
                   SELECT 1
                   FROM organization_team_memberships AS otm
                   WHERE otm.user_id = u.id
                     AND otm.company_id = $1
                     AND otm.team_id::text = $2
                     AND otm.is_active = TRUE
                     AND (otm.starts_at IS NULL OR otm.starts_at <= CURRENT_TIMESTAMP)
                     AND (otm.ends_at IS NULL OR otm.ends_at > CURRENT_TIMESTAMP)
               )
               OR EXISTS (
                   SELECT 1
                   FROM team_members AS tm
                   JOIN team_companies AS tc ON tc.team_id = tm.team_id
                   WHERE tm.user_id = u.id
                     AND tm.team_id::text = $2
                     AND tc.company_id = $1
               )
             )
           ORDER BY name"#,
    )
    .bind(actor.company_id)
    .bind(candidate_team_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal.into_response())?;

    if candidate_rows.is_empty() {
        return Ok(Json(Vec::new()));
    }

    let mut candidates = Vec::with_capacity(candidate_rows.len());
    let mut candidate_index = HashMap::with_capacity(candidate_rows.len());
    for row in candidate_rows {
        let user_id: String = row
            .try_get("id")
            .map_err(|_| crate::ApiError::Internal.into_response())?;
        let name: String = row
            .try_get("name")
            .map_err(|_| crate::ApiError::Internal.into_response())?;
        let avatar: Option<String> = row
            .try_get("avatar")
            .map_err(|_| crate::ApiError::Internal.into_response())?;
        let idx = candidates.len();
        candidate_index.insert(user_id.clone(), idx);
        candidates.push(CandidateWorkload {
            user_id,
            name,
            avatar,
            active_tasks: 0,
            overdue_tasks: 0,
            due_soon_tasks: 0,
            workload_score: 0,
        });
    }

    let task_rows = sqlx::query(
        r#"SELECT id, title, team_id, visibility_scope, due_date, assignees
           FROM tasks
           WHERE company_id = $1
             AND archived_at IS NULL
             AND status NOT IN ('done', 'canceled')"#,
    )
    .bind(actor.company_id)
    .fetch_all(&state.db)
    .await
    .map_err(|_| crate::ApiError::Internal.into_response())?;

    let today = now.date();
    let due_soon_limit = today + Duration::days(3);
    let mut active_tasks = Vec::with_capacity(task_rows.len());
    for row in task_rows {
        let assignees_raw: Option<String> = row
            .try_get("assignees")
            .map_err(|_| crate::ApiError::Internal.into_response())?;
        let assigned_ids = parse_assignee_ids(assignees_raw.as_deref());
        let due_date: Option<NaiveDate> = row
            .try_get("due_date")
            .map_err(|_| crate::ApiError::Internal.into_response())?;

        for assignee_id in &assigned_ids {
            let Some(&idx) = candidate_index.get(assignee_id) else {
                continue;
            };
            let workload = &mut candidates[idx];
            workload.active_tasks += 1;
            if let Some(due) = due_date {
                if due < today {
                    workload.overdue_tasks += 1;
                } else if due <= due_soon_limit {
                    workload.due_soon_tasks += 1;
                }
            }
        }

        active_tasks.push(ActiveTask {
            id: row
                .try_get("id")
                .map_err(|_| crate::ApiError::Internal.into_response())?,
            title: row
                .try_get("title")
                .map_err(|_| crate::ApiError::Internal.into_response())?,
            team_id: row
                .try_get("team_id")
                .map_err(|_| crate::ApiError::Internal.into_response())?,
            visibility_scope: row
                .try_get("visibility_scope")
                .map_err(|_| crate::ApiError::Internal.into_response())?,
            due_date,
            assigned_ids,
        });
    }

    for workload in &mut candidates {
        workload.workload_score =
            workload.active_tasks + workload.overdue_tasks * 2 + workload.due_soon_tasks;
    }

    let mut actionable: Vec<(ActiveTask, &'static str)> = Vec::new();
    for task in active_tasks {
        if query.task_id.is_some_and(|tid| tid != task.id) {
            continue;
        }
        if let Some(filter_team) = query.team_id.as_deref() {
            if task.team_id.as_deref() != Some(filter_team) {
                continue;
            }
        }
        if !matches!(task.visibility_scope.as_str(), "general" | "team") {
            continue;
        }
        if !actor.is_superuser
            && !grants_allow_task(&grants, &task.visibility_scope, task.team_id.as_deref())
        {
            continue;
        }
        let unowned = task.assigned_ids.is_empty();
        let overdue = task.due_date.is_some_and(|due| due < today);
        let reason = match (unowned, overdue) {
            (true, true) => "Sem responsável e Atrasada",
            (true, false) => "Sem responsável",
            (false, true) => "Atrasada",
            (false, false) => continue,
        };
        actionable.push((task, reason));
    }

    actionable.sort_by(|(a, _), (b, _)| {
        let a_overdue = u8::from(!a.due_date.is_some_and(|d| d < today));
        let b_overdue = u8::from(!b.due_date.is_some_and(|d| d < today));
        a_overdue
            .cmp(&b_overdue)
            .then_with(|| {
                a.due_date
                    .unwrap_or(NaiveDate::MAX)
                    .cmp(&b.due_date.unwrap_or(NaiveDate::MAX))
            })
            .then_with(|| a.title.to_lowercase().cmp(&b.title.to_lowercase()))
    });

    let generated_at = Utc::now().naive_utc();
    let mut suggestions = Vec::new();
    for (task, reason) in actionable.into_iter().take(limit as usize) {
        let mut ranked: Vec<CandidateWorkload> = candidates
            .iter()
            .filter(|c| !task.assigned_ids.contains(&c.user_id))
            .cloned()
            .collect();
        ranked.sort_by(|a, b| {
            a.workload_score
                .cmp(&b.workload_score)
                .then_with(|| a.active_tasks.cmp(&b.active_tasks))
                .then_with(|| a.overdue_tasks.cmp(&b.overdue_tasks))
                .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        ranked.truncate(3);

        suggestions.push(RedistributionSuggestion {
            task_id: task.id,
            task_title: task.title,
            team_id: task.team_id,
            reason,
            candidates: ranked,
            generated_at,
        });
    }

    Ok(Json(suggestions))
}
