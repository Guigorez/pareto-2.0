-- Isolated, additive DDL for the disposable backend-rust integration fixture.
-- Adoption prerequisites for the shared application database:
--   1. Confirm the existing Microsoft and calendar tables match the legacy schema.
--   2. Resolve duplicate microsoft_integrations.company_id rows and duplicate
--      (company_id, external_id) calendar rows before creating the unique indexes.
--   3. Apply this SQL through the coordinated production migration system only
--      after review; this file has NOT been applied to any real database.

CREATE TABLE IF NOT EXISTS microsoft_oauth_states (
    state_hash BYTEA PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    user_email TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ NULL,
    CONSTRAINT microsoft_oauth_states_hash_size CHECK (octet_length(state_hash) = 32),
    CONSTRAINT microsoft_oauth_states_expiry CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS ix_microsoft_oauth_states_expiry
    ON microsoft_oauth_states (expires_at);

CREATE UNIQUE INDEX IF NOT EXISTS uq_microsoft_integrations_company
    ON microsoft_integrations (company_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_calendar_events_company_external
    ON calendar_events (company_id, external_id)
    WHERE external_id IS NOT NULL;
