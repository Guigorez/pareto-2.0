"""Rehearse the Pareto bootstrap and Microsoft DDL on disposable PostgreSQL."""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path

from run_task_boards_http_parity import PG_BIN, free_port

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
HEAD = "20261201160000"
PREVIOUS = "20261124150000"
MICROSOFT_SQL = ROOT / "backend-rust/migrations/integrations/20261202_microsoft_oauth.sql"

SEED = """
INSERT INTO companies
    (id, slug, name, erp_server, erp_database, erp_user, erp_password, erp_driver, schema_name, is_active, created_at)
VALUES
    (801, 'migration-one', 'Migration One', 'fixture', 'fixture', 'fixture', '', 'fixture', 'public', true, now()),
    (802, 'migration-two', 'Migration Two', 'fixture', 'fixture', 'fixture', '', 'fixture', 'public', true, now());
INSERT INTO microsoft_integrations
    (company_id, tenant_id, access_token, token_expires_at, is_active, created_at, updated_at)
VALUES (801, 'fixture-tenant', 'fixture-value', now() + interval '1 day', true, now(), now());
INSERT INTO calendar_events
    (company_id, title, start_date, end_date, event_type, external_id, created_at, updated_at)
VALUES
    (801, 'Fixture One', now(), now() + interval '1 hour', 'meeting', 'provider-event-1', now(), now()),
    (802, 'Fixture Two', now(), now() + interval '1 hour', 'meeting', 'provider-event-1', now(), now());
"""


def run(*args, expected_sqlstate=None, capture=True, **kwargs):
    if capture:
        kwargs.setdefault("capture_output", True)
    result = subprocess.run(
        args,
        text=True,
        encoding="utf-8",
        errors="replace",
        **kwargs,
    )
    if expected_sqlstate:
        stderr = result.stderr or ""
        if result.returncode == 0 or expected_sqlstate not in stderr:
            raise RuntimeError(f"Expected SQLSTATE {expected_sqlstate}: {stderr}")
    elif result.returncode:
        raise RuntimeError(result.stderr or result.stdout or f"Command failed ({result.returncode}): {args}")
    return (result.stdout or "").strip()


def pg(command, *args, **kwargs):
    return run(str(PG_BIN / f"{command}.exe"), *args, **kwargs)


def query(url, sql, **kwargs):
    return pg("psql", "-X", url, "-At", "-v", "ON_ERROR_STOP=1",
              "-v", "VERBOSITY=verbose", "-c", sql, **kwargs)


def migration(url, *args):
    env = os.environ | {"DATABASE_URL": url, "ENV": "test", "SECRET_KEY": "local-migration-fixture"}
    run(sys.executable, *args, env=env, cwd=BACKEND)


def install_rust_ddl(url, **kwargs):
    return pg("psql", "-X", url, "--single-transaction", "-v", "ON_ERROR_STOP=1",
              "-v", "VERBOSITY=verbose", "-f", str(MICROSOFT_SQL), **kwargs)


def main():
    port = str(free_port())
    server = f"postgresql://postgres@127.0.0.1:{port}"
    with tempfile.TemporaryDirectory(prefix=".tmp-rust-schema-", dir=Path(__file__).parent) as scratch:
        data = str(Path(scratch) / "data")
        pg("initdb", "-D", data, "-U", "postgres", "--auth=trust")
        postgres_log = Path(scratch) / "postgres.log"
        pg("pg_ctl", "-D", data, "-o", f"-h 127.0.0.1 -p {port}",
           "-l", str(postgres_log), "start",
           capture=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            fresh = f"{server}/schema_fresh"
            previous = f"{server}/schema_previous"
            pg("createdb", "-h", "127.0.0.1", "-p", port, "-U", "postgres", "schema_fresh")
            migration(fresh, "scripts/migrate.py")
            migration(fresh, "scripts/migrate.py")
            assert query(fresh, "SELECT version_num FROM alembic_version") == HEAD
            assert query(fresh, "SELECT to_regclass('companies'), to_regclass('romaneio_items')") == "companies|romaneio_items"
            print("OK clean SQLModel bootstrap, Alembic head and repeated invocation")

            pg("createdb", "-h", "127.0.0.1", "-p", port, "-U", "postgres", "-T", "schema_fresh", "schema_previous")
            migration(previous, "-m", "alembic", "downgrade", PREVIOUS)
            assert query(previous, "SELECT version_num FROM alembic_version") == PREVIOUS
            assert query(previous, "SELECT to_regclass('romaneio_items') IS NULL") == "t"
            query(previous, SEED)
            migration(previous, "scripts/migrate.py")
            assert query(previous, "SELECT version_num FROM alembic_version") == HEAD
            assert query(previous, "SELECT to_regclass('romaneio_items')") == "romaneio_items"
            assert query(previous, "SELECT count(*) FROM companies WHERE id IN (801, 802)") == "2"
            print("OK upgrade from preceding Alembic revision with seeded company data")

            query(previous, """
                INSERT INTO microsoft_integrations
                    (company_id, tenant_id, access_token, token_expires_at, is_active, created_at, updated_at)
                VALUES (801, 'fixture-duplicate', 'fixture-value', now(), true, now(), now())
            """)
            install_rust_ddl(previous, expected_sqlstate="23505")
            assert query(previous, "SELECT count(*) FROM microsoft_integrations WHERE company_id = 801") == "2"
            assert query(previous, "SELECT to_regclass('microsoft_oauth_states') IS NULL") == "t"
            print("OK duplicate legacy integration stops the Rust DDL and rolls back table creation")
            query(previous, "DELETE FROM microsoft_integrations WHERE tenant_id = 'fixture-duplicate'")

            for url in (fresh, previous):
                install_rust_ddl(url)
                install_rust_ddl(url)
                assert query(url, """
                    SELECT count(*) FROM pg_indexes WHERE schemaname = 'public'
                    AND indexname IN ('uq_microsoft_integrations_company', 'uq_calendar_events_company_external')
                    AND indexdef LIKE 'CREATE UNIQUE INDEX%'
                """) == "2"
            assert query(previous, "SELECT count(*) FROM calendar_events WHERE external_id = 'provider-event-1'") == "2"
            assert query(previous, "SELECT count(*) FROM microsoft_integrations WHERE company_id = 801") == "1"
            query(previous, """
                INSERT INTO microsoft_oauth_states (state_hash, company_id, user_id, expires_at)
                VALUES (decode('00', 'hex'), 801, 'fixture-user', now() + interval '1 hour')
            """, expected_sqlstate="23514")
            print("OK repeatable Microsoft DDL, unique indexes, preserved rows and state constraint")
        finally:
            pg("pg_ctl", "-D", data, "-m", "fast", "stop")


if __name__ == "__main__":
    main()
