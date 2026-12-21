use crate::{authenticate, authorized_company, AppState};
use axum::{
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use sqlx::Row;

/// Capability resolution against the current Better Auth schema: the
/// `"user"` table has no `role` column, so authority comes from explicit
/// superuser identity plus active grants and coverage assignments.
const CAPABILITY_QUERY: &str = r#"
    SELECT
      EXISTS (
        SELECT 1
        FROM user_access_role_assignments ura
        JOIN access_roles ar
          ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active
        JOIN access_role_capabilities arc ON arc.role_id=ar.id
        JOIN access_capabilities ac ON ac.id=arc.capability_id AND ac.key=$3
        WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND ar.default_scope IN ('company','global')
      )
      OR EXISTS (
        SELECT 1
        FROM user_responsibility_assignments ura
        JOIN operational_responsibilities r
          ON r.id=ura.responsibility_id AND r.company_id=ura.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active
          AND (ura.starts_at IS NULL OR ura.starts_at<=now())
          AND (ura.ends_at IS NULL OR ura.ends_at>now())
          AND (r.default_scope IN ('company','global')
            OR (r.default_scope='team' AND r.team_id IS NOT NULL))
          AND NOT EXISTS (
            SELECT 1 FROM coverage_plans cp
            JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
            WHERE cp.company_id=$1 AND cp.absent_user_id=$2 AND cp.status='active'
              AND ca.mode='replace' AND ca.responsibility_id=r.id
              AND cp.starts_at<=now() AND cp.ends_at>now()
          )
      )
      OR EXISTS (
        SELECT 1
        FROM coverage_plans cp
        JOIN coverage_assignments ca ON ca.coverage_plan_id=cp.id
        JOIN operational_responsibilities r
          ON r.id=ca.responsibility_id AND r.company_id=cp.company_id AND r.is_active
        JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id
        JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3
        WHERE cp.company_id=$1 AND ca.target_user_id=$2 AND cp.status='active'
          AND cp.starts_at<=now() AND cp.ends_at>now()
          AND NOT (
            ca.mode='read_only'
            AND ac.action NOT IN ('view','view_own','view_team','view_company')
          )
          AND (r.default_scope IN ('company','global')
            OR (r.default_scope='team' AND r.team_id IS NOT NULL))
      ) AS allowed
"#;

async fn context_with_email(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<(i64, String, Option<String>), Response> {
    let subject = authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let company = authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let rows=sqlx::query(r#"SELECT u.id AS user_id,u.email AS email FROM "account" a JOIN "user" u ON a."userId"=u.id WHERE a."accountId"=$1 AND a."providerId"='clerk'"#).bind(&subject).fetch_all(&state.db).await.map_err(|_|internal())?;
    let (user, email) = if rows.len() == 1 {
        (
            rows[0]
                .try_get::<String, _>("user_id")
                .map_err(|_| internal())?,
            rows[0]
                .try_get::<Option<String>, _>("email")
                .map_err(|_| internal())?,
        )
    } else if rows.is_empty() {
        let row = sqlx::query(r#"SELECT id,email FROM "user" WHERE id=$1"#)
            .bind(&subject)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| internal())?
            .ok_or_else(forbidden)?;
        (
            row.try_get::<String, _>("id").map_err(|_| internal())?,
            row.try_get::<Option<String>, _>("email")
                .map_err(|_| internal())?,
        )
    } else {
        return Err(forbidden());
    };
    Ok((company, user, email))
}

pub(super) async fn context(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<(i64, String), Response> {
    let (company, user, _) = context_with_email(headers, state).await?;
    Ok((company, user))
}

pub(super) async fn require(
    headers: &HeaderMap,
    state: &AppState,
    capability: &str,
) -> Result<(i64, String), Response> {
    let (company, user, email) = context_with_email(headers, state).await?;
    if crate::is_explicit_superuser_email(email.as_deref()) {
        return Ok((company, user));
    }
    let allowed = sqlx::query_scalar::<_, bool>(CAPABILITY_QUERY)
        .bind(company)
        .bind(&user)
        .bind(capability)
        .fetch_one(&state.db)
        .await
        .map_err(|_| internal())?;
    if allowed {
        Ok((company, user))
    } else {
        Err(forbidden())
    }
}
pub(super) fn internal() -> Response {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({"detail":"internal server error"})),
    )
        .into_response()
}
pub(super) fn forbidden() -> Response {
    (
        StatusCode::FORBIDDEN,
        Json(json!({"detail":"company access denied"})),
    )
        .into_response()
}
pub(super) fn bad_request(message: &str) -> Response {
    (StatusCode::BAD_REQUEST, Json(json!({"detail":message}))).into_response()
}
pub(super) fn not_found(message: &str) -> Response {
    (StatusCode::NOT_FOUND, Json(json!({"detail":message}))).into_response()
}

#[cfg(test)]
mod tests {
    use super::CAPABILITY_QUERY;

    #[test]
    fn capability_query_uses_existing_better_auth_schema() {
        assert!(!CAPABILITY_QUERY.contains("u.role"));
        assert!(!CAPABILITY_QUERY.contains("\"user\".role"));
        assert!(CAPABILITY_QUERY.contains("user_access_role_assignments"));
        assert!(CAPABILITY_QUERY.contains("user_responsibility_assignments"));
        assert!(CAPABILITY_QUERY.contains("coverage_assignments"));
        assert!(CAPABILITY_QUERY.contains("access_capabilities"));
        assert!(CAPABILITY_QUERY.contains("ac.key=$3"));
    }

    #[test]
    fn explicit_superuser_email_is_respected() {
        assert!(crate::is_explicit_superuser_email(Some(
            "guilherme.andrade@animoshop.com.br"
        )));
        assert!(crate::is_explicit_superuser_email(Some(
            "caio.nunes@animoshop.com.br"
        )));
        assert!(!crate::is_explicit_superuser_email(Some(
            "admin@animoshop.com.br"
        )));
        assert!(!crate::is_explicit_superuser_email(None));
    }
}
