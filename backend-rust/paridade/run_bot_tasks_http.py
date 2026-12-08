"""Compare Bot task HTTP routes against Python and Rust on disposable PostgreSQL 18."""
from __future__ import annotations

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
    PG_BIN, PYTHON, b64url, bootstrap, comparable, free_port, request, wait_ready,
)

COMPANY = "bot-tasks-http"
OTHER_COMPANY = "bot-tasks-http-other"
CLIENT_ID = "bot-tasks-http-client"


def main() -> int:
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True,
                        help="Prebuilt Rust API executable; no build is run")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve(strict=True)
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit("Requires PostgreSQL 18 binaries")
    if not PYTHON.is_file():
        raise SystemExit("Requires backend/.venv Python for the reference API")

    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-tasks-", dir=ROOT))
    pg_port, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    db_names = ("bot_tasks_python", "bot_tasks_rust")
    urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
    os.environ["TASK_BOARD_COMPANY"] = COMPANY
    os.environ["TASK_BOARD_OTHER_COMPANY"] = OTHER_COMPANY
    pg_started = False
    processes: list[subprocess.Popen] = []
    logs = []
    server = None
    failures = 0
    divergences = 0

    def check(label: str, ok: bool, detail=""):
        nonlocal failures
        print(("OK " if ok else "FALHA ") + label + (f": {detail}" if not ok else ""))
        failures += not ok

    def psql(url: str, sql: str) -> str:
        return subprocess.check_output(
            [str(PG_BIN / "psql.exe"), url, "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
            text=True,
        ).strip()

    def parity_value(value, key=None):
        if isinstance(value, dict):
            return {name: parity_value(item, name) for name, item in value.items()
                    if not name.endswith("_at") and name not in {
                        "waiting_third_party_entity", "waiting_third_party_since"}}
        if isinstance(value, list):
            if key == "tasks":
                value = sorted(value, key=lambda item: item.get("id", 0))
            if key == "subtasks":
                return [{name: item.get(name) for name in ("title", "completed")}
                        for item in value]
            return [parity_value(item) for item in value]
        return value

    def summary(response):
        status, body = response
        if isinstance(body, dict) and "tasks" in body:
            return {"http": status, "count": body.get("count"),
                    "tasks": [(item.get("id"), item.get("title"), item.get("visibility_scope"),
                               item.get("team_id"), item.get("version"))
                              for item in body.get("tasks", [])]}
        if isinstance(body, dict) and isinstance(body.get("task"), dict):
            task = body["task"]
            return {"http": status, "task": {key: task.get(key) for key in
                    ("id", "title", "status", "version", "approval_state", "visibility_scope",
                     "team_id", "requires_evidence", "evidence_text")},
                    "submitted_for_approval": body.get("submitted_for_approval")}
        return {"http": status, "body": body}

    def seed(url: str):
        subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c",
            "UPDATE companies SET slug='bot-tasks-http',name='Bot tasks' WHERE id=1; "
            "UPDATE companies SET slug='bot-tasks-http-other',name='Other Bot tasks' WHERE id=2; "
            "INSERT INTO teams(id,name,created_at) VALUES(21,'Blue',now()),(22,'Green',now()) ON CONFLICT(id) DO NOTHING; "
            "INSERT INTO team_companies(team_id,company_id,role) VALUES(21,1,'user'),(22,1,'user') ON CONFLICT DO NOTHING; "
            "INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES "
            "('bot-task-user','Bot task user','bot-task@example.test','user',false),"
            "('bot-task-writer','Bot writer','bot-writer@example.test','user',false),"
            "('bot-task-reader','Bot reader','bot-reader@example.test','user',false) ON CONFLICT(id) DO NOTHING; "
            "INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES "
            "('bot-task-user-sub','clerk','bot-task-user'),('bot-task-writer-sub','clerk','bot-task-writer'),"
            "('bot-task-reader-sub','clerk','bot-task-reader') ON CONFLICT DO NOTHING; "
            "INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES "
            "('bot-task-user',1,'user',true),('bot-task-writer',1,'user',false),('bot-task-reader',1,'user',false) ON CONFLICT DO NOTHING;",
            ], check=True, stdout=subprocess.DEVNULL)
        env = os.environ.copy() | {"TASK_BOARD_COMPANY": COMPANY,
                                   "TASK_BOARD_OTHER_COMPANY": OTHER_COMPANY}
        subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f",
            str(Path(__file__).with_name("fixtures") / "bot_tasks_http.psql")],
            check=True, stdout=subprocess.DEVNULL, env=env)

    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256",
            "kid": CLIENT_ID,
            "n": b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8, "big")),
            "e": b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8, "big"))}]}).encode()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            def log_message(self, *_args):
                pass

        server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"),
                        "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o",
                        f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"),
                        "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        for name, url in zip(db_names, urls):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p",
                            str(pg_port), "-U", "postgres", name], check=True)
            bootstrap(url)
            seed(url)
        # Confirm both SQLModel schemas and task fixtures begin from equivalent state.
        baseline_sql = "SELECT jsonb_build_object('companies',(SELECT count(*) FROM companies),'tasks',(SELECT jsonb_agg(jsonb_build_array(id,company_id,title,status,version) ORDER BY id) FROM tasks),'teams',(SELECT count(*) FROM teams))::text"
        snapshots = [psql(url, baseline_sql) for url in urls]
        check("bases start with equivalent SQLModel fixture", snapshots[0] == snapshots[1], str(snapshots))

        now = datetime.now(timezone.utc)
        def token(subject, scope="pareto:read pareto:write"):
            return jwt.encode({"sub": subject, "iss": issuer, "client_id": CLIENT_ID,
                "scope": scope, "iat": now, "exp": now + timedelta(minutes=30)}, key,
                algorithm="RS256", headers={"kid": CLIENT_ID})
        tokens = {"user": token("bot-task-user-sub"), "writer": token("bot-task-writer-sub"),
            "reader": token("bot-task-reader-sub"), "read-only": token("bot-task-user-sub", "pareto:read"),
            "write-only": token("bot-task-user-sub", "pareto:write")}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "PARETO_MCP_OAUTH_CLIENT_ID": CLIENT_ID, "ENV": "test",
            "TASK_BOARD_COMPANY": COMPANY, "TASK_BOARD_OTHER_COMPANY": OTHER_COMPANY}
        py_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}",
                           "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        for name, env in (("python", py_env), ("rust", rust_env)):
            handle = (scratch / f"{name}.log").open("w", encoding="utf-8")
            logs.append(handle)
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app",
            "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off",
            "--log-level", "critical"], cwd=ROOT / "backend", env=py_env,
            stdout=logs[0], stderr=logs[0]))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust",
            env=rust_env, stdout=logs[1], stderr=logs[1]))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rust_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}")
        route = "/api/v1/bot-query/tasks"

        def both(label, path, method="GET", payload=None, actor="user", expected=None, company=COMPANY):
            nonlocal failures, divergences
            responses = [request(base, tokens.get(actor), path, method, payload, company) for base in bases]
            left, right = responses
            same_status = left[0] == right[0]
            body_compare = (left[0] not in (200, 201) or
                            parity_value(left[1]) == parity_value(right[1]))
            if not same_status or not body_compare:
                divergences += 1
                print(f"REGRA-DIVERGENTE {label}: Python={summary(left)} Rust={summary(right)}")
            else:
                print(f"PARIDADE {label}: HTTP {left[0]}")
            if expected is not None:
                check(f"{label} atende resultado esperado em ambas", all(r[0] == expected for r in responses), str(responses))
            return responses

        both("GET exige escopo read", route, actor="write-only", expected=403)
        both("POST exige escopo write", route, "POST", {"title": "Denied"}, "read-only", 403)
        both("request anônimo é negado", route, actor=None, expected=401)
        listed = both("escopo e visibilidade geral/team/personal/tenant", route, expected=200)
        for label, (_, body) in zip(("Python", "Rust"), listed):
            titles = {item["title"] for item in (body or {}).get("tasks", [])}
            check(f"lista {label} mantém fronteiras de tenant e usuário",
                {"Bot company task", "Bot blue team", "Bot personal own"}.issubset(titles)
                and not ({"Bot personal other", "Bot other tenant"} & titles), str(titles))
            print(f"ESTADO-MEDIDO lista {label}: Green visible={'Bot green team' in titles}; titles={sorted(titles)}")
        both("filtro scope=team e team_id", route + "?scope=team&team_id=21", expected=200)
        both("filtro de scope inválido", route + "?scope=bogus")
        both("capacidade de equipe permite editar Blue", route + "/9923", "PATCH",
             {"title": "Blue updated", "expected_version": 1}, expected=200)
        both("capacidade impede editar Green", route + "/9924", "PATCH", {"title": "Green denied"})
        both("conflito de versão é informado", route + "/9923", "PATCH",
             {"title": "Stale", "expected_version": 1}, expected=409)
        both("tarefa pessoal de outro usuário fica oculta", route + "/9922", "PATCH",
             {"title": "Nope"}, expected=404)

        created = both("criação com checklist e aprovação pendente", route, "POST", {
            "title": "Bot created", "visibility_scope": "general",
            "checklist_items": ["First", "Second"], "requires_evidence": True,
            "submit_for_approval": True}, actor="writer", expected=201)
        task_ids = [((response or {}).get("task") or {}).get("id") for _, response in created]
        task_id = task_ids[0]
        check("IDs de criação coincidem", task_ids[0] is not None and task_ids[0] == task_ids[1], str(task_ids))
        for label, (_, body) in zip(("Python", "Rust"), created):
            task = (body or {}).get("task", {})
            check(f"aprovação {label} fica pendente atomicamente",
                  task.get("approval_state") == "pending" and body.get("submitted_for_approval") is True, str(body))
        if task_id is not None:
            both("evidence-review enquanto aprovação pendente", route + f"/{task_id}/evidence-review",
                 "POST", {"evidence_text": "Proof", "submit_for_review": True}, "writer", 409)
        both("evidência obrigatória bloqueia conclusão", route + "/9925", "PATCH",
             {"status": "done", "expected_version": 1}, "writer", 409)
        evidence = both("registro de evidência sem nova revisão", route + "/9925/evidence-review", "POST",
                        {"evidence_text": "proof", "evidence_url": "https://example.test/item"},
                        "writer", 200)
        for label, (_, body) in zip(("Python", "Rust"), evidence):
            check(f"evidência {label} persistida", (body or {}).get("task", {}).get("evidence_text") == "proof", str(body))
        completed = both("evidência permite conclusão", route + "/9925", "PATCH",
                         {"status": "done", "expected_version": 2}, "writer", expected=200)
        for label, (_, body) in zip(("Python", "Rust"), completed):
            check(f"conclusão {label} avançou versão", (body or {}).get("task", {}).get("version") == 3, str(body))

        # Trigger an audit error independently in each database and compare rollback state.
        for url in urls:
            psql(url, "CREATE OR REPLACE FUNCTION fail_bot_task_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='mcp.task.updated' THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_bot_task_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_bot_task_audit();")
        before = [psql(url, "SELECT title||':'||version FROM tasks WHERE id=9925") for url in urls]
        before_activity = [psql(url, "SELECT count(*) FROM task_activity WHERE task_id=9925") for url in urls]
        rolled = both("falha de auditoria aciona rollback", route + "/9925", "PATCH",
                      {"title": "Should rollback", "comment": "should rollback"}, "writer")
        after = [psql(url, "SELECT title||':'||version FROM tasks WHERE id=9925") for url in urls]
        after_activity = [psql(url, "SELECT count(*) FROM task_activity WHERE task_id=9925") for url in urls]
        check("falha de auditoria preserva task e activity nos dois bancos",
              all(r[0] == 500 for r in rolled) and before == after and before_activity == after_activity,
              str({"http": rolled, "task": (before, after), "activity": (before_activity, after_activity)}))
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
        for handle in logs:
            handle.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"),
                            "stop", "-m", "fast"], stdout=subprocess.DEVNULL, check=False)
        if server:
            server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)
    print(f"divergências Bot tasks={divergences}; falhas de aceite={failures}")
    return 1 if failures or divergences else 0


if __name__ == "__main__":
    raise SystemExit(main())
