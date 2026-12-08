"""Compare bot-query core and operational cases through Python and Rust HTTP APIs."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_task_boards_http_parity import (  # noqa: E402
    COMPANY, OTHER_COMPANY, PG_BIN, PYTHON, b64url, bootstrap, free_port, request, wait_ready,
)

KID = "bot-query-core-cases-parity"

def comparable(value):
    if isinstance(value, dict):
        return {key: comparable(item) for key, item in value.items() if key not in {"created_at", "updated_at", "resolved_at"}}
    if isinstance(value, list):
        return [comparable(item) for item in value]
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True, help="Prebuilt Rust API executable")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve(strict=True)
    if not PYTHON.is_file() or any(not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-query-core-cases-", dir="D:/"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_args): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    pg_started = False
    processes: list[subprocess.Popen] = []
    logs = []
    failures = 0

    def check(label: str, condition: bool, detail=""):
        nonlocal failures
        print(("OK " if condition else "FAIL ") + label + (f": {detail}" if detail and not condition else ""))
        if not condition: failures += 1

    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("bot_query_python", "bot_query_rust")
        for name in names: subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        os.environ["TASK_BOARD_COMPANY"], os.environ["TASK_BOARD_OTHER_COMPANY"] = COMPANY, OTHER_COMPANY
        for url in urls:
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(Path(__file__).with_name("fixtures") / "bot_query_core_cases_http.psql")], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        def token(subject, *, client=None, scope=None):
            claims = {"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}
            if client: claims["client_id"] = client
            if scope is not None: claims["scope"] = scope
            return jwt.encode(claims, key, algorithm="RS256", headers={"kid": KID})
        user_token = token("board-manager-sub")
        oauth_read = token("board-manager-sub", client="bot-query-parity", scope="pareto:read")
        oauth_write = token("board-manager-sub", client="bot-query-parity", scope="pareto:write")
        oauth_no_scope = token("board-manager-sub", client="bot-query-parity")

        env = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "PARETO_MCP_OAUTH_CLIENT_ID": "bot-query-parity", "ENV": "test"}
        py_env = env | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rs_env = env | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        log_path = scratch / "rust.log"
        rust_log = log_path.open("w", encoding="utf-8")
        logs.append(rust_log)
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=py_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin),], cwd=ROOT / "backend-rust", env=rs_env, stdout=rust_log, stderr=rust_log))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", log_path)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        def both(label, path, method="GET", payload=None, token_value=user_token, expected=200):
            nonlocal failures
            answers = [request(base, token_value, path, method, payload) for base in bases]
            check(label + " status", all(answer[0] == expected for answer in answers), str([answer[0] for answer in answers]))
            if expected < 400 and answers[0][0] == answers[1][0] == expected:
                if label in {"companies", "case listing", "case create", "case dedupe", "case resolve"}:
                    check(label + " payload excluding timestamps", comparable(answers[0][1]) == comparable(answers[1][1]), f"Python={answers[0][1]} Rust={answers[1][1]}")
            return answers

        both("companies", "/api/v1/bot-query/companies", token_value=user_token)
        both("companies OAuth read", "/api/v1/bot-query/companies", token_value=oauth_read)
        both("OAuth scope required", "/api/v1/bot-query/companies", token_value=oauth_no_scope, expected=403)
        both("query missing auth", "/api/v1/bot-query?start_date=2026-12-01&end_date=2026-12-03", token_value=None, expected=401)
        core = both("query aggregate", "/api/v1/bot-query?start_date=2026-12-01&end_date=2026-12-03", token_value=user_token)
        if all(item[0] == 200 for item in core):
            py, rs = core[0][1], core[1][1]
            for key_path in (("sales", "revenue"), ("ads", "spend"), ("inventory", "rows")):
                a = py
                b = rs
                for field in key_path: a, b = a[field], b[field]
                check("query " + ".".join(key_path), a == b, f"Python={a!r}, Rust={b!r}")
            attributed = [answer["ads"].get("pareto_attributed_revenue") for answer in (py, rs)]
            check("query Ads attributed revenue", attributed == [100.0, 100.0], str(attributed))
        both("case listing", "/api/v1/bot-query/cases", token_value=user_token)
        case_payload = {"category":"STOCKOUT_RISK","cause_identifier":"sku:8123:fixture","title":"Fixture stock risk","description":"Synthetic parity fixture","severity":"HIGH","affected_skus":["BQ-8123"]}
        created = both("case create", "/api/v1/bot-query/cases", "POST", case_payload, user_token, 201)
        created_id = created[0][1].get("case", {}).get("case_id") if created[0][0] == 201 else None
        deduped = both("case dedupe", "/api/v1/bot-query/cases", "POST", case_payload | {"description":"Second fixture update"}, user_token, 201)
        if created_id:
            both("case resolve", f"/api/v1/bot-query/cases/{created_id}/resolve", "POST", {"resolution_evidence":"Verified synthetic fixture evidence"}, user_token, 200)
            listed = both("resolved case visible", "/api/v1/bot-query/cases?status=RESOLVED", token_value=user_token)
            for label, (status, body) in zip(("Python", "Rust"), listed):
                cases = body.get("cases", []) if status == 200 else []
                check(f"{label} resolved list contains exactly the resolved case",
                      [(case["case_id"], case["status"]) for case in cases] == [(created_id, "RESOLVED")])
        both("OAuth write scope required", "/api/v1/bot-query/cases", "POST", case_payload, oauth_read, 403)
        check("company membership enforced", request(bases[0], token("other-manager-sub"), "/api/v1/bot-query/cases", company=COMPANY)[0] == 403 and request(bases[1], token("other-manager-sub"), "/api/v1/bot-query/cases", company=COMPANY)[0] == 403)
        proposed_payload = case_payload | {"cause_identifier":"sku:8123:approval-fixture","submit_task_for_approval":True}
        proposed = both("OAuth write creates approval request", "/api/v1/bot-query/cases", "POST", proposed_payload, oauth_write, 201)
        if all(item[0] == 201 for item in proposed):
            check("approval request state", all(item[1].get("approval_state") == "pending" for item in proposed), str([item[1].get("approval_state") for item in proposed]))
            proposed_id = proposed[0][1]["case"]["case_id"]
            both("pending approval prevents resolution", f"/api/v1/bot-query/cases/{proposed_id}/resolve", "POST", {"resolution_evidence":"Must wait for manager decision"}, user_token, 409)

        def scalar(url, sql):
            return subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", sql], check=True, capture_output=True, text=True).stdout.strip()
        for label, url in zip(("Python", "Rust"), urls):
            resolved_state = scalar(url, "SELECT oc.status||':'||oc.last_processed_version||':'||oc.resolution_evidence||':'||t.status||':'||t.version||':'||t.priority||':'||(t.description LIKE '%Second fixture update%')||':'||t.evidence_text FROM operational_cases oc JOIN tasks t ON t.id=oc.task_id WHERE oc.case_id LIKE 'case:1:stockout_risk:%' ORDER BY oc.id LIMIT 1")
            audit_state = scalar(url, "SELECT count(*) FILTER (WHERE action='mcp.case.upserted')||':'||count(*) FILTER (WHERE action='mcp.case.resolved') FROM audit_events WHERE entity_type='operational_case' AND entity_id LIKE 'case:1:stockout_risk:%'")
            approval_state = scalar(url, "SELECT t.approval_state||':'||(SELECT count(*) FROM task_approval_requests ar WHERE ar.company_id=1 AND ar.task_id=t.id AND ar.state='pending') FROM operational_cases oc JOIN tasks t ON t.id=oc.task_id WHERE oc.cause_identifier='sku:8123:approval-fixture'")
            print(f"DB {label}: resolved_case={resolved_state}; case_audit(upsert:resolve)={audit_state}; approval={approval_state}")
            check(f"{label} transactional case/task effects", resolved_state.startswith("RESOLVED:2:Verified synthetic fixture evidence:done:3:urgent:true:Verified synthetic fixture evidence"))
            check(f"{label} case audit effects", audit_state == "3:1")
            check(f"{label} approval side effects", approval_state == "pending:1")
        print(f"Bot-query core/cases HTTP parity failures: {failures}")
        if failures: print("RUST LOG:", log_path.read_text(encoding="utf-8", errors="replace")[-5000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        for log in logs: log.close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
