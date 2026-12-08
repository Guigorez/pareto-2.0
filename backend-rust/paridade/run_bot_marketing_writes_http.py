"""Run bot-query Ads write authorization, state, audit and rollback checks on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_task_boards_http_parity import (  # noqa: E402
    COMPANY, OTHER_COMPANY, PG_BIN, PYTHON, b64url, free_port, request, wait_ready,
)


def bootstrap_marketing_pair(database_url: str):
    """Create the shared app schema plus identical users and company memberships."""
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
    url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
    engine=create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        await conn.execute(text('CREATE TABLE "user" (id text PRIMARY KEY, name text, nickname text, image text, email text, role text, is_superuser boolean NOT NULL DEFAULT false)'))
        await conn.execute(text('CREATE TABLE account ("accountId" text NOT NULL, "providerId" text NOT NULL, "userId" text NOT NULL)'))
        await conn.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Bot parity','local','local','local','local','local','public',true,now()),(2,:other,'Other bot parity','local','local','local','local','local','public',true,now())"), {'slug':os.environ['TASK_BOARD_COMPANY'],'other':os.environ['TASK_BOARD_OTHER_COMPANY']})
        await conn.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'board-manager\',\'Board Manager\',\'board-manager@example.test\',\'user\',false),(\'board-reader\',\'Board Reader\',\'board-reader@example.test\',\'user\',false),(\'other-manager\',\'Other Manager\',\'other-manager@example.test\',\'user\',false)'))
        await conn.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (\'board-manager-sub\',\'clerk\',\'board-manager\'),(\'board-reader-sub\',\'clerk\',\'board-reader\'),(\'other-manager-sub\',\'clerk\',\'other-manager\')'))
        await conn.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('board-manager',1,'user',true),('board-reader',1,'user',false),('other-manager',2,'user',true)"))
    await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {
        "DATABASE_URL": database_url,
        "TASK_BOARD_COMPANY": COMPANY,
        "TASK_BOARD_OTHER_COMPANY": OTHER_COMPANY,
        "PYTHONPATH": str(ROOT / "backend"),
    }
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def comparable(value):
    if isinstance(value, dict):
        return {
            key: comparable(item)
            for key, item in value.items()
            if key not in {"created_at", "updated_at", "last_reprocessed_at", "last_calculated_at"}
        }
    if isinstance(value, list):
        return [comparable(item) for item in value]
    return value


def scalar(sql_url: str, query: str) -> str:
    return subprocess.check_output([str(PG_BIN / "psql.exe"), sql_url, "-At", "-c", query], text=True).strip()


def wait_python(url: str, process: subprocess.Popen, log: Path):
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"Python exited ({process.returncode}): {log.read_text(errors='replace')[-4000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except (OSError, urllib.error.HTTPError):
            time.sleep(0.25)
    raise RuntimeError(f"Python did not become ready: {log.read_text(errors='replace')[-4000:]}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True, help="Prebuilt Rust API executable; this runner never builds")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve(strict=True)
    required = ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    if any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requer binários PostgreSQL 18")

    if not PYTHON.is_file():
        raise SystemExit(f"Requer ambiente Python backend/.venv: {PYTHON}")
    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-marketing-writes-"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    os.environ["TASK_BOARD_COMPANY"] = COMPANY
    os.environ["TASK_BOARD_OTHER_COMPANY"] = OTHER_COMPANY
    pg_started = False
    server = None
    processes: list[subprocess.Popen] = []
    logs = []
    failures = 0

    def check(label: str, ok: bool, detail: str = ""):
        nonlocal failures
        if ok:
            print(f"OK {label}")
        else:
            failures += 1
            print(f"FALHA {label}: {detail}")

    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{
            "kty": "RSA", "use": "sig", "alg": "RS256", "kid": "bot-marketing-writes",
            "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
            "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
        }]}).encode()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(jwks)))
                self.end_headers()
                if self.path == "/.well-known/jwks.json":
                    self.wfile.write(jwks)
            def log_message(self, *_args):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("bot_marketing_writes_python", "bot_marketing_writes_rust")
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        db_urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        fixture = Path(__file__).with_name("fixtures") / "bot_marketing_writes_http.psql"
        for db_url in db_urls:
            bootstrap_marketing_pair(db_url)
            subprocess.run([str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        def token(subject: str, scope: str | None = "pareto:write"):
            claims = {"sub": subject, "iss": issuer, "client_id": "bot-marketing-writes", "iat": now, "exp": now + timedelta(minutes=30)}
            if scope is not None:
                claims["scope"] = scope
            return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "bot-marketing-writes"})
        tokens = {
            "manager": token("board-manager-sub"),
            "reader": token("board-reader-sub"),
            "read-only": token("board-manager-sub", "pareto:read"),
            "empty-scope": token("board-manager-sub", ""),
            "missing-scope": token("board-manager-sub", None),
        }
        common_env = os.environ.copy() | {
            "CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "PARETO_MCP_OAUTH_CLIENT_ID": "bot-marketing-writes", "ENV": "test",
        }
        python_env = common_env | {"DATABASE_URL": db_urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common_env | {"DATABASE_URL": db_urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        py_log = (scratch / "python.log").open("w", encoding="utf-8")
        rs_log = (scratch / "rust.log").open("w", encoding="utf-8")
        logs.extend((py_log, rs_log))
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=python_env, stdout=py_log, stderr=py_log))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rust_env, stdout=rs_log, stderr=rs_log))
        wait_python(f"http://127.0.0.1:{py_port}/health", processes[0], scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def both(label, path, method="POST", payload=None, token_name="manager", company=COMPANY, expected=None):
            nonlocal failures
            responses = [request(base, tokens.get(token_name), path, method, payload, company) for base in bases]
            status_equal = responses[0][0] == responses[1][0]
            body_equal = responses[0][0] not in (200, 201) or comparable(responses[0][1]) == comparable(responses[1][1])
            if not status_equal or not body_equal:
                failures += 1
                print(f"DIVERGÊNCIA {label}: Python={responses[0]} Rust={responses[1]}")
            elif expected is not None and responses[0][0] != expected:
                failures += 1
                print(f"FALHA {label}: HTTP {responses[0][0]} esperado={expected}, body={responses[0][1]}")
            else:
                print(f"OK {label}: HTTP {responses[0][0]}")
            return responses

        def diff_probe(label, path, method="POST", payload=None, token_name="manager", company=COMPANY, py_expected=None, rs_expected=None):
            nonlocal failures
            responses = [request(base, tokens.get(token_name), path, method, payload, company) for base in bases]
            ok = responses[0][0] == py_expected and responses[1][0] == rs_expected
            if ok:
                print(f"DIFF-DOC {label}: Python={responses[0][0]} Rust={responses[1][0]}")
            else:
                failures += 1
                print(f"FALHA {label}: esperado Python={py_expected} Rust={rs_expected}, obtido Python={responses[0]} Rust={responses[1]}")
            return responses

        route = "/api/v1/bot-query/marketing/spend"
        print("POST/DELETE /api/v1/bot-query/marketing/spend")
        no_token = [request(base, None, route, "POST", {"entries": []}) for base in bases]
        check("missing token matches", no_token[0][0] == no_token[1][0] == 401, str(no_token))
        both("scope vazio sem pareto:write", route, payload={"entries": []}, token_name="empty-scope", expected=403)
        both("scope somente leitura", route, payload={"entries": []}, token_name="read-only", expected=403)
        diff_probe("scope ausente (OAuth sem claim scope)", route, payload={"entries": []}, token_name="missing-scope", py_expected=403, rs_expected=401)
        payload = {"mode": "daily", "entries": [{"product_sku": "BOT-WRITE-SKU", "channel": "Mercado Livre", "spend_date": "2026-12-02", "budget": 21, "spent": 9, "orders_with_ads": 1, "total_orders": 2}]}
        created = both("escrita diária autorizada", route, payload=payload, expected=200)
        both("repetição idempotente do gasto", route, payload=payload, expected=200)
        spend_id = created[0][1]["records"][0]["id"] if created[0][0] == 200 and created[0][1] and created[0][1].get("records") else None

        reprocess_route = "/api/v1/bot-query/marketing/reprocess"
        print("POST /api/v1/bot-query/marketing/reprocess")
        trigger_sql = "CREATE OR REPLACE FUNCTION fail_bot_reprocess_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='mcp.marketing.reprocessed' THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_bot_reprocess_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_bot_reprocess_audit();"
        for db_url in db_urls:
            subprocess.run([str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-c", trigger_sql], check=True, stdout=subprocess.DEVNULL)
        before = [scalar(db_url, "SELECT count(*) FROM ads_daily_snapshots WHERE company_id=1") + ":" + scalar(db_url, "SELECT count(*) FROM ads_safety_profile WHERE company_id=1") for db_url in db_urls]
        rollback = both("reprocess e rollback em falha de auditoria", reprocess_route, payload={"start_date": "2026-12-01", "end_date": "2026-12-03"}, expected=500)
        after = [scalar(db_url, "SELECT count(*) FROM ads_daily_snapshots WHERE company_id=1") + ":" + scalar(db_url, "SELECT count(*) FROM ads_safety_profile WHERE company_id=1") for db_url in db_urls]
        check("rollback restaura snapshots e perfis", before == after, f"before={before}, after={after}, http={[r[0] for r in rollback]}")
        for db_url in db_urls:
            subprocess.run([str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-c", "DROP TRIGGER fail_bot_reprocess_audit ON audit_events; DROP FUNCTION fail_bot_reprocess_audit();"], check=True, stdout=subprocess.DEVNULL)
        reprocessed = both("reprocess autorizado com snapshot", reprocess_route, payload={"start_date": "2026-12-01", "end_date": "2026-12-03"}, expected=200)
        check("reprocess gerou 1 snapshot igual em ambas", reprocessed[0][0] == 200 and reprocessed[0][1].get("snapshots_count") == 1, str(reprocessed[0]))

        both("gasto de outra empresa oculto", route + "?spend_id=9911", "DELETE", expected=404)
        if spend_id:
            both("exclusão de gasto próprio", route + f"?spend_id={spend_id}", "DELETE", expected=200)
        managed_seed_sql = "INSERT INTO ad_spend(id,company_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES (9912,1,'BOT-MANAGED-SKU','ML','2026-12-02','ML','DIARIO',true,15,8,0,0,0,0,0,0,0,now(),now()) ON CONFLICT (id) DO NOTHING;"
        for db_url in db_urls:
            subprocess.run([str(PG_BIN / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1", "-c", managed_seed_sql], check=True, stdout=subprocess.DEVNULL)
        both("exclusão de gasto import_managed bloqueada sem confirmação", route + "?spend_id=9912", "DELETE", expected=400)
        both("exclusão de gasto import_managed confirmada", route + "?spend_id=9912&confirm_import_managed=true", "DELETE", expected=200)
        week_del_payload = {"mode": "daily", "entries": [
            {"product_sku": "BOT-WEEK-DEL", "channel": "Mercado Livre", "spend_date": "2026-12-07", "budget": 10, "spent": 4},
            {"product_sku": "BOT-WEEK-DEL", "channel": "Mercado Livre", "spend_date": "2026-12-08", "budget": 12, "spent": 5},
        ]}
        both("escrita de 2 dias para delete semanal", route, payload=week_del_payload, expected=200)
        both("exclusão semanal por SKU/canal/semana", route + "?product_sku=BOT-WEEK-DEL&channel=Mercado%20Livre&week_start_date=2026-12-07", "DELETE", expected=200)
        both("empresa sem vínculo rejeitada", route, payload=payload, company=OTHER_COMPANY, expected=403)

        group_route = "/api/v1/bot-query/marketing/groups"
        print("POST /api/v1/bot-query/marketing/groups")
        group_payload = {"action": "create_group", "payload": {"code": "BOT-WRITE", "name": "Bot Write", "channel": "ML"}}
        group = both("criação de grupo autorizada", group_route, payload=group_payload, expected=200)
        both("grupo duplicado rejeitado", group_route, payload=group_payload, expected=400)
        group_id = group[0][1].get("data", {}).get("id") if group[0][0] == 200 and group[0][1] else None
        if group_id:
            both("regra de alocação inválida rejeitada", group_route, payload={"action": "update_group", "group_id": group_id, "payload": {"allocation_rule": "revenue_share"}}, expected=400)
            both("atualização de grupo", group_route, payload={"action": "update_group", "group_id": group_id, "payload": {"name": "Bot Write Updated", "notes": "Atualizado", "allocation_rule": "by_revenue"}}, expected=200)
            item1 = both("adição de item primário", group_route, payload={"action": "add_item", "group_id": group_id, "payload": {"product_sku": "BOT-SKU-1", "allocation_weight": 0.6, "is_primary": True}}, expected=200)
            item2 = both("adição de segundo item primário limpa anterior", group_route, payload={"action": "add_item", "group_id": group_id, "payload": {"product_sku": "BOT-SKU-2", "allocation_weight": 0.4, "is_primary": True}}, expected=200)
            item1_id = item1[0][1].get("data", {}).get("id") if item1[0][0] == 200 and item1[0][1] else None
            item2_id = item2[0][1].get("data", {}).get("id") if item2[0][0] == 200 and item2[0][1] else None
            if item1_id:
                both("atualização de item do grupo", group_route, payload={"action": "update_item", "item_id": item1_id, "payload": {"allocation_weight": 0.7, "is_primary": True}}, expected=200)
            if item2_id:
                both("exclusão de item do grupo", group_route, payload={"action": "delete_item", "item_id": item2_id}, expected=200)
            both("exclusão de grupo", group_route, payload={"action": "delete_group", "group_id": group_id}, expected=200)
            both("exclusão de grupo inexistente retorna 404", group_route, payload={"action": "delete_group", "group_id": group_id}, expected=404)

        audit_query = "SELECT jsonb_agg(jsonb_build_object('company_id',company_id,'actor_type',actor_type,'actor_id',actor_id,'action',action,'entity_type',entity_type,'entity_label',entity_label_snapshot,'source_client',source_client,'request_id',request_id,'changes',changes_json::jsonb) ORDER BY id)::text FROM audit_events WHERE source_client='mcp' AND action LIKE 'mcp.marketing.%'"
        audits = [scalar(db_url, audit_query) for db_url in db_urls]
        check("auditoria de gastos, grupos e reprocessamento coincide", audits[0] == audits[1], f"Python={audits[0]} Rust={audits[1]}")
        counts = [scalar(db_url, "SELECT action || '=' || count(*) FROM audit_events WHERE source_client='mcp' AND action LIKE 'mcp.marketing.%' GROUP BY action ORDER BY action") for db_url in db_urls]
        print(f"AUDIT_COUNTS Python={counts[0]!r} Rust={counts[1]!r}")
        row_counts = [scalar(db_url, "SELECT count(*) FROM ad_spend WHERE company_id=1") for db_url in db_urls]
        check("repetição deixa mesma contagem de gastos", row_counts[0] == row_counts[1], f"Python={row_counts[0]}, Rust={row_counts[1]}")

        # Documented divergences run last so shared contract/audit comparisons stay isolated:
        # 1) Python weekly upsert fails (500) because AdSpendWeeklyCreate omits weekly_budget/weekly_spent;
        #    Rust implements the 7-day split (200) and audits mcp.marketing.spend_upserted.
        weekly_payload = {"mode": "weekly", "weekly_entry": {"product_sku": "BOT-WEEKLY-PARITY", "channel": "ML", "week_start_date": "2026-12-14", "weekly_budget": 70, "weekly_spent": 35}}
        weekly_res = diff_probe("escrita semanal (Python AdSpendWeeklyCreate sem weekly_budget/spent vs Rust 7 dias)", route, payload=weekly_payload, py_expected=500, rs_expected=200)
        rust_weekly = weekly_res[1][1] or {}
        check("Rust weekly cria 7 dias com divisão por 7", rust_weekly.get("count") == 7 and all(r.get("budget") == 10.0 and r.get("spent") == 5.0 for r in rust_weekly.get("records", [])), str(rust_weekly))
        # 2) Python _resolve_mcp_actor permits company members without explicit RBAC capability;
        #    Rust enforces marketing.ads_* capabilities (403) without mutating DB.
        rust_before_denied = scalar(db_urls[1], "SELECT count(*) FROM ad_spend WHERE company_id=1") + ":" + scalar(db_urls[1], "SELECT count(*) FROM ads_product_groups WHERE company_id=1")
        diff_probe("leitor sem capability escreve gasto", route, payload=payload, token_name="reader", py_expected=200, rs_expected=403)
        diff_probe("leitor sem capability cria grupo", group_route, payload={"action": "create_group", "payload": {"code": "READER-GROUP", "name": "Reader Group"}}, token_name="reader", py_expected=200, rs_expected=403)
        diff_probe("leitor sem capability reprocessa", reprocess_route, payload={"start_date": "2026-12-01", "end_date": "2026-12-03"}, token_name="reader", py_expected=200, rs_expected=403)
        rust_after_denied = scalar(db_urls[1], "SELECT count(*) FROM ad_spend WHERE company_id=1") + ":" + scalar(db_urls[1], "SELECT count(*) FROM ads_product_groups WHERE company_id=1")
        check("Rust não muta banco em negativas 403", rust_before_denied == rust_after_denied, f"before={rust_before_denied} after={rust_after_denied}")
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
        for log in logs:
            log.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast"], stdout=subprocess.DEVNULL, check=False)
        if server:
            server.shutdown()
            server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)
    print(f"falhas bot-query marketing writes={failures}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
