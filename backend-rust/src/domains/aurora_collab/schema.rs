//! Idempotent schema for the Aurora collaboration surface.
//!
//! Every table carries `company_id` as its first isolation key and every handler
//! predicate in `handlers.rs` filters by it, so a channel, message, task, event or
//! snapshot can never leak across companies even when its numeric id is guessed.
//!
//! `ensure()` is called once during integration startup and records a process
//! wide readiness flag; `seed_default_channels()` runs on the first company
//! access because the default channels are per company. A module whose schema
//! was never verified, or whose verification failed, answers 503 instead of
//! pretending the workspace is empty.

use std::{
    collections::HashSet,
    sync::{
        atomic::{AtomicBool, Ordering},
        OnceLock, RwLock,
    },
};

use sqlx::PgPool;

/// Default channel set created for a company on first access.
pub(super) const DEFAULT_CHANNELS: [(&str, &str, &str, &str); 6] = [
    (
        "geral",
        "Geral",
        "geral",
        "Canal principal da empresa: avisos, dÃºvidas e alinhamentos do dia.",
    ),
    (
        "comercial",
        "Comercial",
        "comercial",
        "Vendas, catÃ¡logo, precificaÃ§Ã£o e marketplaces.",
    ),
    (
        "importacoes",
        "ImportaÃ§Ãµes",
        "importacoes",
        "Compras internacionais, custos e prazos de importaÃ§Ã£o.",
    ),
    (
        "operacoes",
        "OperaÃ§Ãµes",
        "operacoes",
        "Rupturas, logÃ­stica, expediÃ§Ã£o e atendimento operacional.",
    ),
    (
        "financeiro",
        "Financeiro",
        "financeiro",
        "DRE, boletos, conciliaÃ§Ã£o e repasses.",
    ),
    (
        "sop",
        "SOP",
        "sop",
        "Procedimentos e padrÃµes operacionais da empresa.",
    ),
];

/// One statement per entry: sqlx prepares each statement, so multi-statement
/// strings would be rejected by Postgres.
const STATEMENTS: &[&str] = &[
    r#"CREATE TABLE IF NOT EXISTS aurora_channels (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        slug TEXT NOT NULL,
        name TEXT NOT NULL,
        sector TEXT NOT NULL DEFAULT 'geral',
        description TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (company_id, slug)
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_channels_company_idx
        ON aurora_channels (company_id, id)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_channel_reads (
        company_id BIGINT NOT NULL,
        channel_id BIGINT NOT NULL REFERENCES aurora_channels (id) ON DELETE CASCADE,
        user_id TEXT NOT NULL,
        last_message_id BIGINT NOT NULL,
        PRIMARY KEY (company_id, channel_id, user_id)
    )"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_messages (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        channel_id BIGINT NOT NULL REFERENCES aurora_channels (id) ON DELETE CASCADE,
        parent_id BIGINT REFERENCES aurora_messages (id) ON DELETE CASCADE,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        body TEXT NOT NULL,
        reactions_json TEXT NOT NULL DEFAULT '[]',
        pinned BOOLEAN NOT NULL DEFAULT FALSE,
        linked_entity_type TEXT,
        linked_entity_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_messages_channel_idx
        ON aurora_messages (company_id, channel_id, id DESC)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_messages_thread_idx
        ON aurora_messages (company_id, parent_id, id)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_messages_pinned_idx
        ON aurora_messages (company_id, channel_id) WHERE pinned"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_docs (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        channel_id BIGINT NOT NULL REFERENCES aurora_channels (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        content_md TEXT NOT NULL DEFAULT '',
        updated_by TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_docs_channel_idx
        ON aurora_docs (company_id, channel_id, updated_at DESC)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_tasks (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'todo',
        priority TEXT NOT NULL DEFAULT 'medium',
        assignee_name TEXT,
        due_date DATE,
        source_type TEXT,
        source_id TEXT,
        my_day_date DATE,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    // Older rows can still have their only copy of the details on the device.
    "ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS details_saved BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS due_time TEXT",
    "ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS area_label TEXT",
    "ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS steps TEXT[] NOT NULL DEFAULT '{}'",
    "ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS checked INTEGER[] NOT NULL DEFAULT '{}'",
    r#"CREATE INDEX IF NOT EXISTS aurora_tasks_company_status_idx
        ON aurora_tasks (company_id, status, id DESC)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_tasks_my_day_idx
        ON aurora_tasks (company_id, my_day_date, id)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_tasks_source_idx
        ON aurora_tasks (company_id, source_type, source_id)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_events (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        start_at TIMESTAMPTZ NOT NULL,
        end_at TIMESTAMPTZ NOT NULL,
        all_day BOOLEAN NOT NULL DEFAULT FALSE,
        category TEXT NOT NULL DEFAULT 'geral',
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_events_range_idx
        ON aurora_events (company_id, start_at, end_at)"#,
    r#"CREATE TABLE IF NOT EXISTS aurora_chart_snapshots (
        id BIGSERIAL PRIMARY KEY,
        company_id INTEGER NOT NULL,
        channel_id BIGINT REFERENCES aurora_channels (id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        chart_type TEXT NOT NULL DEFAULT 'line',
        filters_json TEXT NOT NULL DEFAULT '{}',
        frozen_metrics_json TEXT NOT NULL DEFAULT '{}',
        decision_note TEXT NOT NULL DEFAULT '',
        owner_name TEXT NOT NULL DEFAULT '',
        review_date DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_chart_snapshots_company_idx
        ON aurora_chart_snapshots (company_id, id DESC)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_chart_snapshots_channel_idx
        ON aurora_chart_snapshots (company_id, channel_id, id DESC)"#,
    r#"CREATE INDEX IF NOT EXISTS aurora_chart_snapshots_review_idx
        ON aurora_chart_snapshots (company_id, review_date)"#,
];

/// Result of the one startup verification run. `Unverified` is treated as a
/// failure too: a caller that mounted the router without calling `ensure` must
/// never see a missing schema rendered as an empty workspace.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) enum SchemaStatus {
    Unverified,
    Ready,
    Failed(String),
}

impl SchemaStatus {
    /// `None` when the module may serve requests, otherwise the cause to expose
    /// in the 503 body and in the startup log.
    pub(super) fn unavailable_reason(&self, module: &str) -> Option<String> {
        match self {
            Self::Ready => None,
            Self::Unverified => Some(format!(
                "{module} schema was not verified at startup (ensure_schema did not run)"
            )),
            Self::Failed(cause) => Some(format!(
                "{module} schema could not be created or verified: {cause}"
            )),
        }
    }
}

static SCHEMA_STATUS: OnceLock<RwLock<SchemaStatus>> = OnceLock::new();
static SCHEMA_READY: AtomicBool = AtomicBool::new(false);

fn status_cell() -> &'static RwLock<SchemaStatus> {
    SCHEMA_STATUS.get_or_init(|| RwLock::new(SchemaStatus::Unverified))
}

fn mark_ready() {
    let mut status = status_cell()
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *status = SchemaStatus::Ready;
    SCHEMA_READY.store(true, Ordering::Release);
}

fn mark_failed(cause: impl Into<String>) {
    SCHEMA_READY.store(false, Ordering::Release);
    let mut status = status_cell()
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *status = SchemaStatus::Failed(cause.into());
}

/// `None` when every table and index this module needs is ready.
pub(super) fn unavailable_reason(module: &str) -> Option<String> {
    if SCHEMA_READY.load(Ordering::Acquire) {
        return None;
    }
    let status = status_cell()
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .clone();
    status.unavailable_reason(module)
}

/// Create every table and index and record the outcome. Safe to run on every
/// boot: the statements are idempotent and the status is process wide.
pub(super) async fn ensure(pool: &PgPool) -> Result<(), sqlx::Error> {
    for &statement in STATEMENTS {
        if let Err(error) = sqlx::query(statement).execute(pool).await {
            let label = statement.lines().next().map(str::trim).unwrap_or("DDL");
            mark_failed(format!("{label}: {error}"));
            return Err(error);
        }
    }
    mark_ready();
    Ok(())
}

static SEEDED_COMPANIES: OnceLock<RwLock<HashSet<i64>>> = OnceLock::new();

fn seeded_companies() -> &'static RwLock<HashSet<i64>> {
    SEEDED_COMPANIES.get_or_init(|| RwLock::new(HashSet::new()))
}

const SEED_DEFAULT_CHANNELS_SQL: &str = "INSERT INTO aurora_channels \
    (company_id, slug, name, sector, description) VALUES \
    ($1, $2, $3, $4, $5), \
    ($1, $6, $7, $8, $9), \
    ($1, $10, $11, $12, $13), \
    ($1, $14, $15, $16, $17), \
    ($1, $18, $19, $20, $21), \
    ($1, $22, $23, $24, $25) \
    ON CONFLICT (company_id, slug) DO NOTHING";

/// Seed the six default channels for one company. The first successful seed is
/// remembered per company so later reads skip the statement entirely.
pub(super) async fn seed_default_channels(
    pool: &PgPool,
    company_id: i64,
) -> Result<(), sqlx::Error> {
    if seeded_companies()
        .read()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .contains(&company_id)
    {
        return Ok(());
    }

    let mut query = sqlx::query(SEED_DEFAULT_CHANNELS_SQL).bind(company_id);
    for (slug, name, sector, description) in DEFAULT_CHANNELS {
        query = query.bind(slug).bind(name).bind(sector).bind(description);
    }
    query.execute(pool).await?;

    seeded_companies()
        .write()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
        .insert(company_id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_channels_cover_the_six_expected_sectors() {
        assert_eq!(DEFAULT_CHANNELS.len(), 6);
        let slugs = DEFAULT_CHANNELS
            .iter()
            .map(|(slug, _, _, _)| *slug)
            .collect::<Vec<_>>();
        assert_eq!(
            slugs,
            [
                "geral",
                "comercial",
                "importacoes",
                "operacoes",
                "financeiro",
                "sop"
            ]
        );
    }

    #[test]
    fn every_statement_is_single_and_idempotent() {
        for &statement in STATEMENTS {
            assert!(
                statement
                    .trim_start()
                    .starts_with("CREATE TABLE IF NOT EXISTS")
                    || statement
                        .trim_start()
                        .starts_with("CREATE INDEX IF NOT EXISTS")
                    || statement.starts_with("ALTER TABLE aurora_tasks ADD COLUMN IF NOT EXISTS "),
                "unexpected statement: {statement}"
            );
            assert_eq!(
                statement.matches(';').count(),
                0,
                "sqlx prepares one statement at a time: {statement}"
            );
        }
    }

    #[test]
    fn every_aurora_table_is_company_scoped() {
        for &statement in STATEMENTS {
            if statement.contains("CREATE TABLE IF NOT EXISTS") {
                assert!(
                    statement.contains("company_id"),
                    "table without company_id: {statement}"
                );
            }
        }
    }

    #[test]
    fn schema_status_makes_every_non_ready_state_explicit() {
        assert_eq!(
            SchemaStatus::Ready.unavailable_reason("aurora_collab"),
            None
        );

        let unverified = SchemaStatus::Unverified
            .unavailable_reason("aurora_collab")
            .expect("unverified schema must be unavailable");
        assert!(unverified.contains("aurora_collab"));
        assert!(unverified.contains("not verified"));

        let failed = SchemaStatus::Failed("CREATE TABLE aurora_docs: permission denied".into())
            .unavailable_reason("aurora_collab")
            .expect("failed schema must be unavailable");
        assert!(failed.contains("aurora_collab"));
        assert!(failed.contains("permission denied"));
    }
}
