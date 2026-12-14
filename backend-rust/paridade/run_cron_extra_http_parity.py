"""Compare the 5 remaining integration/forecast cron endpoints against Python on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
CRON_SECRET = "synthetic-cron-extra-parity-secret"


def call_cron(base: str, method: str, path: str, secret: str | None):
    headers = {}
    if secret is not None:
        headers["x-cron-secret"] = secret
    req = urllib.request.Request(base + path, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            body = response.read()
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body) if body else None
        except json.JSONDecodeError:
            return error.code, body.decode("utf-8", errors="replace")


def seed_database(pg_url: str) -> None:
    today = date.today()
    point_dates = [today - timedelta(days=30), today - timedelta(days=23)]
    sale_dates = [today - timedelta(days=7 * w) for w in range(1, 9)]
    payload = {
        "today": today.isoformat(),
        "point_dates": [d.isoformat() for d in point_dates],
        "sale_dates": [d.isoformat() for d in sale_dates],
    }
    code = r'''import asyncio, json, os
from datetime import date, datetime, timedelta
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()
data = json.loads(os.environ["CRON_EXTRA_SEED"])

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as c:
        await c.run_sync(SQLModel.metadata.create_all)
        await c.execute(text('CREATE TABLE IF NOT EXISTS "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
        await c.execute(text('CREATE TABLE IF NOT EXISTS account ("accountId" text, "providerId" text, "userId" text)'))

        await c.execute(text(
            "INSERT INTO companies(id, slug, name, erp_server, erp_database, erp_user, erp_password, erp_driver, schema_name, is_active, created_at) VALUES "
            "(1, 'cron-extra-a', 'Cron Extra A', '', '', '', '', '', 'public', true, now()), "
            "(2, 'cron-extra-b', 'Cron Extra B', '', '', '', '', '', 'public', true, now()), "
            "(3, 'cron-extra-inactive', 'Cron Extra Inactive', '', '', '', '', '', 'public', false, now())"
        ))

        await c.execute(text(
            "INSERT INTO sync_runs(id, company_id, sync_type, status, started_at, finished_at, duration_seconds, records_synced, records_updated, records_failed, error_detail, triggered_by, run_metadata) VALUES "
            "(101, 1, 'delta', 'success', '2026-12-01 10:00:00', '2026-12-01 10:00:12', 12.0, 15, 2, 0, NULL, 'scheduler', '{\"target_date\": null}'), "
            "(102, NULL, 'full', 'partial', '2026-12-02 12:30:00.120000', '2026-12-02 12:31:00.250000', 60.13, 30, 0, 1, '{\"cron-extra-b\": \"timeout\"}', 'cron', '{\"months\": 2}'), "
            "(103, 2, 'inventory', 'running', '2026-12-03 08:15:00', NULL, NULL, 0, 0, 0, NULL, 'manual', NULL)"
        ))
        await c.execute(text("SELECT setval(pg_get_serial_sequence('sync_runs', 'id'), 200)"))

        # Inventory for company 1 (out of stock with weekly demand), company 2 (out of stock), company 3 (inactive)
        await c.execute(text(
            "INSERT INTO inventory(company_id, material_id, product_name, sku, quantity, reserved, cost_price, synced_at) VALUES "
            "(1, 501, 'SKU Ruptura A', 'SKU-OUT-A', 0, 0, 10, now()), "
            "(2, 502, 'SKU Ruptura B', 'SKU-OUT-B', 0, 0, 12, now()), "
            "(3, 503, 'SKU Inativo C', 'SKU-INACT-C', 0, 0, 15, now())"
        ))

        # Stale active alert on company 1 (must become resolved) and sentinel alert on company 2
        await c.execute(text(
            "INSERT INTO forecast_alerts(id, company_id, sku, product_name, alert_type, severity, current_stock, inbound_stock, projected_weekly_demand, coverage_days, lead_time_days, financial_impact, revenue_at_risk, capital_at_risk, suggested_action, status, created_at, updated_at) VALUES "
            "(701, 1, 'SKU-OLD-A', 'Old Alert A', 'dead_stock', 'info', 10, 0, 0, 999, 84, 600, 0, 600, 'old', 'active', now(), now()), "
            "(702, 2, 'SKU-SENTINEL-B', 'Sentinel B', 'dead_stock', 'info', 10, 0, 0, 999, 84, 600, 0, 600, 'sentinel', 'active', now(), now()), "
            "(703, 3, 'SKU-INACT-C', 'Inactive C', 'dead_stock', 'info', 10, 0, 0, 999, 84, 600, 0, 600, 'keep', 'active', now(), now())"
        ))
        await c.execute(text("SELECT setval(pg_get_serial_sequence('forecast_alerts', 'id'), 800)"))

        # Historical sales for inventory health & shadow accuracy
        order_id = 1000
        for idx, s_date_str in enumerate(data["sale_dates"]):
            s_date = date.fromisoformat(s_date_str)
            for cid, sku in ((1, "SKU-OUT-A"), (2, "SKU-OUT-B"), (3, "SKU-INACT-C")):
                order_id += 1
                res = await c.execute(text(
                    "INSERT INTO sales(company_id, erp_order_id, issue_date, total_value, total_cost, freight_value, channel, status, items_count, items, synced_at) "
                    "VALUES (:cid, :oid, :dt, 200, 50, 0, 'SHOPEE', 'entregue', 1, '[]', '2026-12-05 14:00:00.500000') RETURNING id"
                ), {"cid": cid, "oid": order_id, "dt": s_date})
                sale_id = res.scalar_one()
                await c.execute(text(
                    "INSERT INTO sale_items(sale_id, company_id, code, name, quantity, price, cost) "
                    "VALUES (:sid, :cid, :sku, :sku, 10, 20, 5)"
                ), {"sid": sale_id, "cid": cid, "sku": sku})

        # Shadow forecast runs + points (company 1 and company 2 overforecasting; company 3 inactive)
        p_dates = [date.fromisoformat(d) for d in data["point_dates"]]
        for cid, sku in ((1, "SKU-SHADOW-A"), (2, "SKU-SHADOW-B"), (3, "SKU-SHADOW-C")):
            res = await c.execute(text(
                "INSERT INTO forecast_runs(company_id, series_id, provider, model_version, frequency, horizon, start_date, end_date, status, created_at) "
                "VALUES (:cid, :sku, 'seasonal_naive', 'fixture-1', 'weekly', 2, :start, :end, 'completed', now()) RETURNING id"
            ), {"cid": cid, "sku": sku, "start": p_dates[0], "end": p_dates[1]})
            run_id = res.scalar_one()
            for pidx, pdt in enumerate(p_dates):
                await c.execute(text(
                    "INSERT INTO forecast_points(run_id, company_id, series_id, period_index, period_date, point_forecast, p10, p50, p90) "
                    "VALUES (:rid, :cid, :sku, :pidx, :pdt, 100, 80, 100, 120)"
                ), {"rid": run_id, "cid": cid, "sku": sku, "pidx": pidx, "pdt": pdt})
                order_id += 1
                s_res = await c.execute(text(
                    "INSERT INTO sales(company_id, erp_order_id, issue_date, total_value, total_cost, freight_value, channel, status, items_count, items, synced_at) "
                    "VALUES (:cid, :oid, :dt, 40, 10, 0, 'SHOPEE', 'entregue', 1, '[]', '2026-12-05 14:00:00.500000') RETURNING id"
                ), {"cid": cid, "oid": order_id, "dt": pdt + timedelta(days=1)})
                sale_id = s_res.scalar_one()
                await c.execute(text(
                    "INSERT INTO sale_items(sale_id, company_id, code, name, quantity, price, cost) "
                    "VALUES (:sid, :cid, :sku, :sku, 20, 2, 0.5)"
                ), {"sid": sale_id, "cid": cid, "sku": sku})

    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy() | {
        "DATABASE_URL": pg_url,
        "PYTHONPATH": str(ROOT / "backend"),
        "CRON_EXTRA_SEED": json.dumps(payload),
    }
    subprocess.run([str(parity.PYTHON), "-c", code], cwd=ROOT / "backend", env=env, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use a prebuilt Rust API executable")
    args = parser.parse_args()

    if not parity.PYTHON.is_file() or any(
        not (PG_BIN / name).is_file()
        for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, py_port, rs_port = (parity.free_port() for _ in range(3))
    scratch = Path(tempfile.mkdtemp(prefix="pareto-cron-extra-parity-"))
    processes: list[subprocess.Popen] = []
    pg_started = False
    failures = 0

    def check(condition: bool, label: str, detail: str = "") -> None:
        nonlocal failures
        if condition:
            print(f"OK {label}")
        else:
            failures += 1
            print(f"FAIL {label}: {detail}")

    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True
        names = ("cron_extra_python", "cron_extra_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", url.rsplit("/", 1)[1]],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            seed_database(url)

        common = os.environ.copy() | {
            "ENV": "test",
            "SECRET_KEY": "synthetic-cron-extra-parity-only",
            "CRON_SECRET": CRON_SECRET,
        }
        pyenv = common | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rsenv = common | {
            "DATABASE_URL": urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }
        for key, directory in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if directory.is_dir():
                rsenv[key] = str(directory)

        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust",
                env=rsenv,
                check=True,
            )
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"

        py_log = (scratch / "python.log").open("w", encoding="utf-8")
        rs_log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen(
            [str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
            cwd=ROOT / "backend",
            env=pyenv,
            stdout=py_log,
            stderr=py_log,
        ))
        processes.append(subprocess.Popen(
            [str(rust_bin)],
            cwd=ROOT / "backend-rust",
            env=rsenv,
            stdout=rs_log,
            stderr=rs_log,
        ))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        # 1. Auth checks on all 5 routes
        routes = [
            ("GET", "/api/v1/cron/sync/runs"),
            ("GET", "/api/v1/cron/sync/status"),
            ("POST", "/api/v1/cron/sync/resync"),
            ("POST", "/api/v1/cron/forecast/inventory-health-audit"),
            ("POST", "/api/v1/cron/forecast/shadow-accuracy-audit"),
        ]
        for method, path in routes:
            for label, secret in (("missing secret", None), ("empty secret", ""), ("invalid secret", "wrong-secret")):
                py_res, rs_res = (call_cron(b, method, path, secret) for b in bases)
                check(
                    py_res[0] == 403 and py_res == rs_res,
                    f"auth {label} {method} {path}",
                    f"Python={py_res} Rust={rs_res}",
                )

        # 2. Validation checks (422)
        invalid_cases = [
            ("GET", "/api/v1/cron/sync/runs?limit=0"),
            ("GET", "/api/v1/cron/sync/runs?limit=101"),
            ("GET", "/api/v1/cron/sync/runs?limit=abc"),
            ("POST", "/api/v1/cron/sync/resync?months=0"),
            ("POST", "/api/v1/cron/sync/resync?months=13"),
            ("POST", "/api/v1/cron/sync/resync?months=abc"),
            ("POST", "/api/v1/cron/forecast/shadow-accuracy-audit?lookback_days=6"),
            ("POST", "/api/v1/cron/forecast/shadow-accuracy-audit?lookback_days=366"),
            ("POST", "/api/v1/cron/forecast/shadow-accuracy-audit?lookback_days=abc"),
        ]
        for method, path in invalid_cases:
            py_res, rs_res = (call_cron(b, method, path, CRON_SECRET) for b in bases)
            check(
                py_res[0] == 422 and rs_res[0] == 422,
                f"validation 422 {method} {path}",
                f"Python={py_res} Rust={rs_res}",
            )

        # 3. GET /api/v1/cron/sync/runs
        for suffix in ("", "?limit=2", "?limit=1"):
            py_res, rs_res = (call_cron(b, "GET", f"/api/v1/cron/sync/runs{suffix}", CRON_SECRET) for b in bases)
            check(
                py_res[0] == 200 and py_res == rs_res,
                f"GET /api/v1/cron/sync/runs{suffix}",
                f"Python={py_res} Rust={rs_res}",
            )

        # 4. GET /api/v1/cron/sync/status
        py_st, rs_st = (call_cron(b, "GET", "/api/v1/cron/sync/status", CRON_SECRET) for b in bases)
        next_ok = False
        if py_st[0] == 200 and rs_st[0] == 200:
            try:
                py_next = datetime.fromisoformat(py_st[1]["next_sync"])
                rs_next = datetime.fromisoformat(rs_st[1]["next_sync"])
                next_ok = abs((py_next - rs_next).total_seconds()) < 60
            except (KeyError, TypeError, ValueError):
                next_ok = False
        check(
            py_st[0] == 200
            and rs_st[0] == 200
            and py_st[1].get("last_sync") == rs_st[1].get("last_sync")
            and py_st[1].get("total_cached_sales") == rs_st[1].get("total_cached_sales")
            and py_st[1].get("status") == rs_st[1].get("status") == "healthy"
            and next_ok,
            "GET /api/v1/cron/sync/status",
            f"Python={py_st} Rust={rs_st}",
        )

        # 5. POST /api/v1/cron/sync/resync
        py_re, rs_re = (call_cron(b, "POST", "/api/v1/cron/sync/resync?months=3", CRON_SECRET) for b in bases)
        expected_resync = {
            "status": "accepted",
            "message": "Ghost-sale re-sync started in background.",
            "months": 3,
        }
        check(
            py_re == (200, expected_resync) and rs_re == (200, expected_resync),
            "POST /api/v1/cron/sync/resync accepted response",
            f"Python={py_re} Rust={rs_re}",
        )

        deadline = time.monotonic() + 20
        reconcile_rows = ["", ""]
        lock_counts = ["", ""]
        while time.monotonic() < deadline:
            reconcile_rows = [
                parity.sql(
                    u,
                    "SELECT sync_type||'|'||status||'|'||records_synced||'|'||records_failed||'|'||triggered_by "
                    "FROM sync_runs WHERE sync_type='reconcile' ORDER BY id DESC LIMIT 1",
                )
                for u in urls
            ]
            lock_counts = [parity.sql(u, "SELECT count(*) FROM sync_locks") for u in urls]
            if all(r == "reconcile|success|0|0|scheduler" for r in reconcile_rows) and all(c == "0" for c in lock_counts):
                break
            time.sleep(0.2)
        check(
            all(r == "reconcile|success|0|0|scheduler" for r in reconcile_rows) and all(c == "0" for c in lock_counts),
            "POST /api/v1/cron/sync/resync persisted sync_runs and released sync_locks",
            f"runs={reconcile_rows} locks={lock_counts}",
        )

        # A scheduled delta must produce the terminal entry polled by the Azure caller.
        before_delta_id = parity.sql(urls[1], "SELECT max(id) FROM sync_runs")
        status, response = call_cron(bases[1], "POST", "/api/v1/cron/sync/all?sync_type=delta", CRON_SECRET)
        check(status == 200 and response.get("status") == "accepted", "scheduled delta accepted", str(response))
        deadline = time.monotonic() + 20
        recorded = ""
        while time.monotonic() < deadline:
            recorded = parity.sql(
                urls[1],
                "SELECT concat_ws('|', status, (run_metadata::json -> 'companies' -> "
                "'cron-extra-a' ->> 'status'), (run_metadata::json -> 'companies' -> "
                "'cron-extra-b' ->> 'status')) FROM sync_runs "
                f"WHERE sync_type='delta' AND id>{int(before_delta_id)} ORDER BY id DESC LIMIT 1",
            )
            if (
                recorded == "success|success|success"
                and parity.sql(urls[1], "SELECT count(*) FROM sync_locks") == "0"
            ):
                break
            time.sleep(0.2)
        check(recorded == "success|success|success", "scheduled delta persisted both company results", recorded)

        # Distributed lock prevents duplicate concurrent reconcile run
        for u in urls:
            parity.sql(
                u,
                "INSERT INTO sync_locks(lock_key, owner, acquired_at, expires_at) "
                "VALUES ('sync_reconcile_recent', 'external-holder', now(), now() + interval '5 minutes')",
            )
        call_cron(bases[0], "POST", "/api/v1/cron/sync/resync?months=1", CRON_SECRET)
        call_cron(bases[1], "POST", "/api/v1/cron/sync/resync?months=1", CRON_SECRET)
        time.sleep(0.6)
        reconcile_counts = [
            parity.sql(u, "SELECT count(*) FROM sync_runs WHERE sync_type='reconcile'")
            for u in urls
        ]
        check(
            reconcile_counts == ["1", "1"],
            "POST /api/v1/cron/sync/resync skips when sync_lock is active",
            f"counts={reconcile_counts}",
        )
        for u in urls:
            parity.sql(u, "DELETE FROM sync_locks WHERE lock_key='sync_reconcile_recent'")

        # 6. Multi-company isolation trigger on company 2 for forecast_alerts
        trigger_sql = """
        CREATE FUNCTION fail_forecast_company_two() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.company_id = 2 THEN
            RAISE EXCEPTION 'synthetic forecast company 2 persistence failure';
          END IF;
          RETURN NEW;
        END;
        $$;
        CREATE TRIGGER fail_forecast_company_two
        BEFORE INSERT OR UPDATE ON forecast_alerts
        FOR EACH ROW EXECUTE FUNCTION fail_forecast_company_two();
        """
        for u in urls:
            subprocess.run(
                [str(PG_BIN / "psql.exe"), u, "-v", "ON_ERROR_STOP=1", "-c", trigger_sql],
                check=True,
                stdout=subprocess.DEVNULL,
            )

        # 7. POST /api/v1/cron/forecast/inventory-health-audit
        py_iha, rs_iha = (call_cron(b, "POST", "/api/v1/cron/forecast/inventory-health-audit", CRON_SECRET) for b in bases)
        expected_iha = {
            "status": "accepted",
            "message": "Auditoria proativa de saude de estoque iniciada em background para todas as empresas.",
        }
        check(
            py_iha == (200, expected_iha) and rs_iha == (200, expected_iha),
            "POST /api/v1/cron/forecast/inventory-health-audit accepted response",
            f"Python={py_iha} Rust={rs_iha}",
        )

        expected_alerts_state = (
            "1|SKU-OLD-A|dead_stock|info|resolved\n"
            "1|SKU-OUT-A|out_of_stock|critical|active\n"
            "2|SKU-SENTINEL-B|dead_stock|info|active\n"
            "3|SKU-INACT-C|dead_stock|info|active"
        )
        deadline = time.monotonic() + 20
        alerts_state = ["", ""]
        while time.monotonic() < deadline:
            alerts_state = [
                parity.sql(
                    u,
                    "SELECT company_id||'|'||sku||'|'||alert_type||'|'||severity||'|'||status "
                    "FROM forecast_alerts ORDER BY company_id, sku",
                )
                for u in urls
            ]
            if all(s == expected_alerts_state for s in alerts_state):
                break
            time.sleep(0.25)
        check(
            alerts_state[0] == expected_alerts_state and alerts_state[1] == expected_alerts_state,
            "POST /api/v1/cron/forecast/inventory-health-audit multi-company effects & failure rollback",
            f"Python={alerts_state[0]!r} Rust={alerts_state[1]!r} expected={expected_alerts_state!r}",
        )

        # 8. POST /api/v1/cron/forecast/shadow-accuracy-audit
        py_saa, rs_saa = (call_cron(b, "POST", "/api/v1/cron/forecast/shadow-accuracy-audit?lookback_days=60", CRON_SECRET) for b in bases)
        expected_saa = {
            "status": "accepted",
            "message": "Auditoria de acuracia e drift de forecasting iniciada em background para todas as empresas.",
        }
        check(
            py_saa == (200, expected_saa) and rs_saa == (200, expected_saa),
            "POST /api/v1/cron/forecast/shadow-accuracy-audit accepted response",
            f"Python={py_saa} Rust={rs_saa}",
        )

        # Company 1 should have actual_value=20 populated on both points AND active forecast_drift alert.
        # Company 2 should be rolled back by the forecast_alerts trigger (actual_value still NULL, no drift alert).
        # Company 3 is inactive and untouched (actual_value still NULL).
        expected_shadow = (
            "1|0|20\n1|1|20\n2|0|\n2|1|\n3|0|\n3|1|"
            "::"
            "1|PORTFOLIO_DRIFT|forecast_drift|critical|active"
        )
        deadline = time.monotonic() + 20
        shadow_state = ["", ""]
        while time.monotonic() < deadline:
            shadow_state = [
                parity.sql(
                    u,
                    "SELECT company_id||'|'||period_index||'|'||COALESCE(actual_value::text,'') "
                    "FROM forecast_points ORDER BY company_id, period_index",
                )
                + "::"
                + parity.sql(
                    u,
                    "SELECT company_id||'|'||sku||'|'||alert_type||'|'||severity||'|'||status "
                    "FROM forecast_alerts WHERE alert_type='forecast_drift' ORDER BY company_id",
                )
                for u in urls
            ]
            if all(s == expected_shadow for s in shadow_state):
                break
            time.sleep(0.25)
        check(
            shadow_state[0] == expected_shadow and shadow_state[1] == expected_shadow,
            "POST /api/v1/cron/forecast/shadow-accuracy-audit multi-company effects & failure isolation",
            f"Python={shadow_state[0]!r} Rust={shadow_state[1]!r} expected={expected_shadow!r}",
        )

        # 9. Verify Rust continues to company 2 even when company 1 fails
        subprocess.run(
            [
                str(PG_BIN / "psql.exe"),
                urls[1],
                "-v",
                "ON_ERROR_STOP=1",
                "-c",
                "DROP TRIGGER fail_forecast_company_two ON forecast_alerts; "
                "DROP FUNCTION fail_forecast_company_two(); "
                "CREATE FUNCTION fail_forecast_company_one() RETURNS trigger LANGUAGE plpgsql AS $$ "
                "BEGIN IF NEW.company_id = 1 THEN RAISE EXCEPTION 'fail c1'; END IF; RETURN NEW; END; $$; "
                "CREATE TRIGGER fail_forecast_company_one BEFORE INSERT OR UPDATE ON forecast_alerts "
                "FOR EACH ROW EXECUTE FUNCTION fail_forecast_company_one();",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        rs_saa2 = call_cron(bases[1], "POST", "/api/v1/cron/forecast/shadow-accuracy-audit?lookback_days=60", CRON_SECRET)
        check(rs_saa2 == (200, expected_saa), "Rust company-1-fails shadow-accuracy-audit trigger", str(rs_saa2))
        deadline = time.monotonic() + 20
        c2_state = ""
        while time.monotonic() < deadline:
            c2_state = parity.sql(
                urls[1],
                "SELECT company_id||'|'||sku||'|'||alert_type||'|'||severity||'|'||status "
                "FROM forecast_alerts WHERE company_id=2 AND alert_type='forecast_drift'",
            )
            if c2_state == "2|PORTFOLIO_DRIFT|forecast_drift|critical|active":
                break
            time.sleep(0.25)
        check(
            c2_state == "2|PORTFOLIO_DRIFT|forecast_drift|critical|active",
            "Rust continues to company 2 after company 1 failure",
            f"c2_state={c2_state!r}",
        )

        print(f"Cron extra HTTP parity failures: {failures}")
        if failures:
            py_log.flush()
            rs_log.flush()
            print("Python log:", (scratch / "python.log").read_text(encoding="utf-8", errors="replace")[-4000:])
            print("Rust log:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-4000:])
        py_log.close()
        rs_log.close()
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"],
                check=False,
                stdout=subprocess.DEVNULL,
            )
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
