use crate::{authenticate, authorized_company, AppState};
use axum::{
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use sqlx::Row;
pub(super) async fn context(
    headers: &HeaderMap,
    state: &AppState,
) -> Result<(i64, String), Response> {
    let subject = authenticate(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let company = authorized_company(headers, state)
        .await
        .map_err(IntoResponse::into_response)?;
    let rows=sqlx::query(r#"SELECT u.id AS user_id FROM "account" a JOIN "user" u ON a."userId"=u.id WHERE a."accountId"=$1 AND a."providerId"='clerk'"#).bind(&subject).fetch_all(&state.db).await.map_err(|_|internal())?;
    let user = if rows.len() == 1 {
        rows[0]
            .try_get::<String, _>("user_id")
            .map_err(|_| internal())?
    } else if rows.is_empty() {
        sqlx::query(r#"SELECT id FROM "user" WHERE id=$1"#)
            .bind(&subject)
            .fetch_optional(&state.db)
            .await
            .map_err(|_| internal())?
            .ok_or_else(forbidden)?
            .try_get::<String, _>("id")
            .map_err(|_| internal())?
    } else {
        return Err(forbidden());
    };
    Ok((company, user))
}
pub(super) async fn require(
    headers: &HeaderMap,
    state: &AppState,
    capability: &str,
) -> Result<(i64, String), Response> {
    let (company, user) = context(headers, state).await?;
    let allowed:bool=sqlx::query_scalar(r#"SELECT EXISTS(SELECT 1 FROM user_access_role_assignments ura JOIN access_roles ar ON ar.id=ura.role_id AND ar.company_id=ura.company_id AND ar.is_active JOIN access_role_capabilities arc ON arc.role_id=ar.id JOIN access_capabilities ac ON ac.id=arc.capability_id AND ac.key=$3 WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active AND (ura.starts_at IS NULL OR ura.starts_at<=NOW()) AND (ura.ends_at IS NULL OR ura.ends_at>NOW())) OR EXISTS(SELECT 1 FROM user_responsibility_assignments ura JOIN operational_responsibilities r ON r.id=ura.responsibility_id AND r.company_id=ura.company_id AND r.is_active JOIN responsibility_capabilities rc ON rc.responsibility_id=r.id JOIN access_capabilities ac ON ac.id=rc.capability_id AND ac.key=$3 WHERE ura.company_id=$1 AND ura.user_id=$2 AND ura.is_active AND (ura.starts_at IS NULL OR ura.starts_at<=NOW()) AND (ura.ends_at IS NULL OR ura.ends_at>NOW()))"#).bind(company).bind(&user).bind(capability).fetch_one(&state.db).await.map_err(|_|internal())?;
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
