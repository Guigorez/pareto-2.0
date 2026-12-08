"""Compare GET /api/v1/tasks/redistribution-suggestions across Python and Rust on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import base64
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

import run_tasks_crud_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
COMPANY = harness.COMPANY
OTHER_COMPANY = harness.OTHER_COMPANY
KID = "pareto-task-redistribution-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def norm(value, key: str = ""):
    if isinstance(value, dict):
        return {k: norm(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [norm(item) for item in value]
    if key == "generated_at" and value is not None:
        datetime.fromisoformat(value)
        return "<timestamp>"
    return value


def diff(a, b, path: str = "$"):
    if type(a) != type(b):
        return f"{path}: types {type(a).__name__}/{type(b).__name__}"
    if isinstance(a, dict):
        for k in a:
            if k not in b:
                continue
            d = diff(a[k], b[k], f"{path}.{k}")
            if d:
                return d
        if a.keys() != b.keys():
            return f"{path}: keys Python={sorted(a)} Rust={sorted(b)}"
    elif isinstance(a, list):
        if len(a) != len(b):
            return f"{path}: lengths {len(a)}/{len(b)}"
        for i, (x, y) in enumerate(zip(a, b)):
            d = diff(x, y, f"{path}[{i}]")
            if d:
                return d
    elif a != b:
        return f"{path}: {a!r} != {b!r}"
    return None


def seed_redistribution_fixture(database_url: str) -> dict[str, int]:
    """Seed teams, grants, coverages, workloads, and actionable/balanced tasks."""
    today = datetime.now(timezone.utc).date()
    script = r'''import asyncio, json, os
from datetime import date, datetime, timedelta, timezone
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    today = date.fromisoformat(os.environ["FIXTURE_TODAY"])
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    engine = create_async_engine(url)
    async with engine.begin() as c:
        # Additional users & accounts
        users = [
            ("alice", "Alice", None, "alice@example.test"),
            ("bruno", "Bruno", "https://img.example.test/bruno.png", "bruno@example.test"),
            ("carla", "Carla", None, "carla@example.test"),
            ("diego", "", None, "diego@example.test"),
            ("lead-ops", "Lead Ops", None, "lead-ops@example.test"),
            ("cov-fin", "Coverage Fin", None, "cov-fin@example.test"),
            ("replaced-fin", "Replaced Fin", None, "replaced-fin@example.test"),
            ("readonly-cov", "ReadOnly Cov", None, "readonly-cov@example.test"),
            ("own-assign", "Own Assign", None, "own-assign@example.test"),
            ("company2-only", "Company Two User", None, "c2@example.test"),
        ]
        for uid, name, image, email in users:
            await c.execute(
                text('INSERT INTO "user"(id,name,image,email,role,is_superuser) VALUES (:id,:name,:img,:email,\'user\',false)'),
                {"id": uid, "name": name, "img": image, "email": email},
            )
            await c.execute(
                text('INSERT INTO account("accountId","providerId","userId") VALUES (:sub,\'clerk\',:uid)'),
                {"sub": f"{uid}-sub", "uid": uid},
            )

        for uid in ("alice", "bruno", "carla", "diego", "lead-ops", "cov-fin", "replaced-fin", "readonly-cov", "own-assign"):
            await c.execute(
                text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (:uid,1,'user',true)"),
                {"uid": uid},
            )
        await c.execute(
            text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('company2-only',2,'user',true)")
        )

        # Teams (legacy teams + team_companies + organization_team_memberships)
        await c.execute(text("INSERT INTO teams(id,name,description,created_at) VALUES (10,'Operacoes','Ops',now()),(20,'Financeiro','Fin',now()),(30,'Empresa2','C2',now())"))
        await c.execute(text("INSERT INTO team_companies(team_id,company_id,role) VALUES (10,1,'user'),(20,1,'user'),(30,2,'user')"))

        # Team memberships:
        # Team 10: task-manager, task-reader, alice, lead-ops (supervision), bruno (legacy team_members)
        # Team 20: carla, diego
        await c.execute(
            text(
                """INSERT INTO organization_team_memberships(company_id,team_id,user_id,membership_role,authority_level,is_active,created_at,updated_at)
                   VALUES
                   (1,10,'task-manager','member','execution',true,now(),now()),
                   (1,10,'task-reader','member','execution',true,now(),now()),
                   (1,10,'alice','member','execution',true,now(),now()),
                   (1,10,'lead-ops','lead','supervision',true,now(),now()),
                   (1,20,'carla','member','execution',true,now(),now()),
                   (1,20,'diego','member','execution',true,now(),now()),
                   (2,30,'company2-only','lead','supervision',true,now(),now())"""
            )
        )
        await c.execute(text("INSERT INTO team_members(id,team_id,user_id) VALUES (501,10,'bruno')"))

        # Own-scoped tasks.assign role -> should get 403 on redistribution-suggestions
        await c.execute(
            text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (10,1,'own-assign-role','Own Assign','own',false,true,now(),now())")
        )
        await c.execute(
            text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 10, id, now() FROM access_capabilities WHERE key='tasks.assign'")
        )
        await c.execute(
            text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'own-assign',10,true,now(),now())")
        )

        # Responsibility for Team 20 assigned to replaced-fin, replaced by cov-fin, plus read_only to readonly-cov
        await c.execute(
            text("INSERT INTO operational_responsibilities(id,company_id,slug,name,team_id,default_scope,is_sensitive,is_active,created_at,updated_at) VALUES (201,1,'fin-assign','Distribuicao Fin',20,'team',false,true,now(),now())")
        )
        await c.execute(
            text("INSERT INTO responsibility_capabilities(responsibility_id,capability_id,created_at) SELECT 201, id, now() FROM access_capabilities WHERE key='tasks.assign'")
        )
        await c.execute(
            text("INSERT INTO user_responsibility_assignments(company_id,user_id,responsibility_id,assignment_kind,is_active,created_at,updated_at) VALUES (1,'replaced-fin',201,'permanent',true,now(),now())")
        )
        starts = now - timedelta(hours=1)
        ends = now + timedelta(days=2)
        await c.execute(
            text(
                """INSERT INTO coverage_plans(id,company_id,absent_user_id,starts_at,ends_at,status,reason,created_by,created_at,updated_at)
                   VALUES
                   (301,1,'replaced-fin',:starts,:ends,'active','Ferias','task-manager',now(),now()),
                   (302,1,'carla',:starts,:ends,'active','Apoio leitura','task-manager',now(),now())"""
            ),
            {"starts": starts, "ends": ends},
        )
        await c.execute(
            text(
                """INSERT INTO coverage_assignments(id,coverage_plan_id,responsibility_id,source_user_id,target_user_id,mode,created_at)
                   VALUES
                   (401,301,201,'replaced-fin','cov-fin','replace',now()),
                   (402,302,201,'carla','readonly-cov','read_only',now())"""
            )
        )

        # Tasks in Company 1
        tasks_c1 = [
            # Alice heavily overloaded + duplicate assignee id test on 9001
            (9001, 1, "Desembaraco atrasado", "in_progress", "general", None, None, today - timedelta(days=3), json.dumps([{"id": "alice", "name": "Alice"}, {"id": "alice", "name": "Alice"}]), None),
            (9002, 1, "Conferir fatura vencida", "todo", "team", None, "10", today - timedelta(days=2), json.dumps([{"id": "alice", "name": "Alice"}]), None),
            # Personal task for Alice counts in workload (due_soon), NEVER appears in suggestions
            (9003, 1, "Tarefa pessoal Alice", "todo", "personal", "alice", None, today + timedelta(days=1), json.dumps([{"id": "alice", "name": "Alice"}]), None),
            # Bruno has 1 due_soon task (not overdue, has assignee -> not actionable)
            (9004, 1, "Conferir estoque Bruno", "todo", "team", None, "10", today + timedelta(days=3), json.dumps([{"id": "bruno", "name": "Bruno"}]), None),
            # Done and archived tasks must be ignored for workload & suggestions
            (9005, 1, "Concluida antiga", "done", "general", None, None, today - timedelta(days=10), json.dumps([{"id": "bruno", "name": "Bruno"}]), None),
            (9006, 1, "Arquivada antiga", "todo", "general", None, None, today - timedelta(days=10), "[]", now),
            # Carla has 1 future task (>3 days)
            (9007, 1, "Planejamento futuro Carla", "planned", "team", None, "20", today + timedelta(days=10), json.dumps([{"id": "carla", "name": "Carla"}]), None),
            # Unowned + overdue in Team 10
            (9008, 1, "Aprovar embarque urgente", "todo", "team", None, "10", today - timedelta(days=1), "[]", None),
            # Unowned due soon in general
            (9009, 1, "Conferir checklist geral", "inbox", "general", None, None, today + timedelta(days=2), "[]", None),
            # Unowned no due_date in Team 20
            (9010, 1, "Revisar notas sem prazo", "backlog", "team", None, "20", None, None, None),
        ]
        # Tasks in Company 2: strictly balanced (assigned, future due_date or done) -> empty suggestions!
        tasks_c2 = [
            (9101, 2, "Rotina em dia C2", "in_progress", "team", None, "30", today + timedelta(days=5), json.dumps([{"id": "company2-only", "name": "Company Two User"}]), None),
            (9102, 2, "Sem dono concluida C2", "done", "general", None, None, today - timedelta(days=4), "[]", None),
        ]
        for row in tasks_c1 + tasks_c2:
            tid, cid, title, status, scope, owner_id, team_id, due_date, assignees, archived_at = row
            await c.execute(
                text(
                    """INSERT INTO tasks(id,company_id,title,status,priority,approval_state,visibility_scope,owner_id,team_id,due_date,assignees,archived_at,requires_evidence,version,created_at,updated_at)
                       VALUES (:id,:cid,:title,:status,'medium','not_required',:scope,:owner_id,:team_id,:due_date,:assignees,:archived_at,false,1,now(),now())"""
                ),
                {
                    "id": tid,
                    "cid": cid,
                    "title": title,
                    "status": status,
                    "scope": scope,
                    "owner_id": owner_id,
                    "team_id": team_id,
                    "due_date": due_date,
                    "assignees": assignees,
                    "archived_at": archived_at,
                },
            )
    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy() | {
        "DATABASE_URL": database_url,
        "FIXTURE_TODAY": today.isoformat(),
        "PYTHONPATH": str(ROOT / "backend"),
    }
    subprocess.run([str(harness.PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)
    return {"team10_task": 9008, "general_task": 9009, "team20_task": 9010}


def db_snapshot(url: str) -> str:
    query = (
        "SELECT "
        "(SELECT count(*) FROM tasks),"
        "(SELECT count(*) FROM task_assignees),"
        "(SELECT count(*) FROM task_activity),"
        "(SELECT count(*) FROM user_companies),"
        "(SELECT count(*) FROM organization_team_memberships),"
        "(SELECT count(*) FROM coverage_plans),"
        "(SELECT count(*) FROM coverage_assignments)"
    )
    return subprocess.check_output(
        [str(harness.PG_BIN / "psql.exe"), url, "-At", "-c", query],
        text=True,
    ).strip()


def audit_count(url: str) -> int:
    return int(
        subprocess.check_output(
            [str(harness.PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM audit_events"],
            text=True,
        ).strip()
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rust-bin",
        type=Path,
        help="Use an already built Rust API executable",
    )
    args = parser.parse_args()
    rust_bin = (
        args.rust_bin
        or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
    ).resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not harness.PYTHON.is_file() or not all(
        (harness.PG_BIN / name).is_file()
        for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg, jw, py, rs = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jw}"
    temp_dir = tempfile.TemporaryDirectory(prefix="pareto-task-redistribution-parity-")
    scratch = Path(temp_dir.name)
    procs = []
    logs = []
    pg_started = False
    server = None
    failures = 0

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    nums = key.public_key().public_numbers()
    enc = lambda v: base64.urlsafe_b64encode(v).rstrip(b"=").decode()
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": enc(nums.n.to_bytes((nums.n.bit_length() + 7) // 8, "big")),
                    "e": enc(nums.e.to_bytes((nums.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b""
            self.send_response(200 if body else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    try:
        server = ThreadingHTTPServer(("127.0.0.1", jw), Handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()

        subprocess.run(
            [
                str(harness.PG_BIN / "initdb.exe"),
                "-D",
                str(scratch / "data"),
                "-U",
                "postgres",
                "--auth=trust",
                "--no-locale",
                "-E",
                "UTF8",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(harness.PG_BIN / "pg_ctl.exe"),
                "-D",
                str(scratch / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg}",
                "-l",
                str(scratch / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        urls = [
            f"postgresql://postgres@127.0.0.1:{pg}/{name}"
            for name in ("task_redist_python", "task_redist_rust")
        ]
        for url in urls:
            subprocess.run(
                [
                    str(harness.PG_BIN / "createdb.exe"),
                    "-h",
                    "127.0.0.1",
                    "-p",
                    str(pg),
                    "-U",
                    "postgres",
                    url.rsplit("/", 1)[1],
                ],
                check=True,
            )
            harness.bootstrap(url, "work")
            seed_redistribution_fixture(url)

        now = datetime.now(timezone.utc)
        subjects = (
            "manager-sub",
            "reader-sub",
            "other-sub",
            "lead-ops-sub",
            "cov-fin-sub",
            "replaced-fin-sub",
            "readonly-cov-sub",
            "own-assign-sub",
            "company2-only-sub",
        )
        tokens = {
            sub: jwt.encode(
                {
                    "sub": sub,
                    "iss": issuer,
                    "iat": now,
                    "exp": now + timedelta(minutes=30),
                },
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for sub in subjects
        }

        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "fixture-only",
        }
        envs = [
            common
            | {
                "DATABASE_URL": urls[0],
                "BIND_ADDR": f"127.0.0.1:{py}",
                "PYTHONPATH": str(ROOT / "backend"),
            },
            common
            | {
                "DATABASE_URL": urls[1],
                "BIND_ADDR": f"127.0.0.1:{rs}",
            },
        ]
        cmds = [
            (
                [
                    str(harness.PYTHON),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(py),
                    "--lifespan",
                    "off",
                    "--log-level",
                    "critical",
                ],
                ROOT / "backend",
            ),
            ([str(rust_bin)], ROOT / "backend-rust"),
        ]
        for (cmd, cwd), env, label in zip(cmds, envs, ("python", "rust")):
            log = (scratch / f"{label}.log").open("w", encoding="utf-8")
            logs.append(log)
            procs.append(subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=log))

        bases = [f"http://127.0.0.1:{py}", f"http://127.0.0.1:{rs}"]
        for base, proc, label in zip(bases, procs, ("python", "rust")):
            until = time.monotonic() + 90
            while time.monotonic() < until:
                if proc.poll() is not None:
                    raise RuntimeError(
                        f"{label} API exited: {(scratch / f'{label}.log').read_text(errors='replace')[-2500:]}"
                    )
                try:
                    urllib.request.urlopen(base + "/health", timeout=2).close()
                    break
                except OSError:
                    time.sleep(0.25)
            else:
                raise RuntimeError(f"API not ready: {base}")

        def req(base: str, token: str | None, path: str, company: str = COMPANY):
            headers = {"x-company-slug": company}
            if token:
                headers["Authorization"] = f"Bearer {token}"
            try:
                with urllib.request.urlopen(
                    urllib.request.Request(base + path, headers=headers, method="GET"),
                    timeout=20,
                ) as resp:
                    return resp.status, json.loads(resp.read())
            except urllib.error.HTTPError as err:
                try:
                    return err.code, json.loads(err.read())
                except Exception:
                    return err.code, None

        def both(
            label: str,
            path: str,
            subject: str = "manager-sub",
            company: str = COMPANY,
            expected: int = 200,
            compare: bool = True,
        ):
            nonlocal failures
            vals = [req(b, tokens.get(subject), path, company) for b in bases]
            ok = all(x[0] == expected for x in vals)
            if ok and compare and expected == 200:
                ok = norm(vals[0][1]) == norm(vals[1][1])
            print(("OK " if ok else "FAIL ") + f"{label}: {vals[0][0]}/{vals[1][0]}")
            if not ok:
                detail = (
                    diff(norm(vals[0][1]), norm(vals[1][1]))
                    if expected == 200
                    else json.dumps([x[1] for x in vals], ensure_ascii=False)[:1200]
                )
                print("  diferença:", detail)
                failures += 1
            return vals

        before = [db_snapshot(url) for url in urls]

        # 1. Auth & Permissions (401 / 403)
        both("JWT obrigatório (401)", "/api/v1/tasks/redistribution-suggestions", subject="", expected=401, compare=False)
        both("usuário sem tasks.assign negado (403)", "/api/v1/tasks/redistribution-suggestions", subject="reader-sub", expected=403, compare=False)
        both("grant scope=own insuficiente para distribuição (403)", "/api/v1/tasks/redistribution-suggestions", subject="own-assign-sub", expected=403, compare=False)
        both("cobertura read_only não concede tasks.assign (403)", "/api/v1/tasks/redistribution-suggestions", subject="readonly-cov-sub", expected=403, compare=False)
        both("responsabilidade substituída por cobertura mode=replace perde acesso (403)", "/api/v1/tasks/redistribution-suggestions", subject="replaced-fin-sub", expected=403, compare=False)

        # 2. Query validation (422)
        both("task_id<=0 rejeitado (422)", "/api/v1/tasks/redistribution-suggestions?task_id=0", expected=422, compare=False)
        both("limit=0 rejeitado (422)", "/api/v1/tasks/redistribution-suggestions?limit=0", expected=422, compare=False)
        both("limit=101 rejeitado (422)", "/api/v1/tasks/redistribution-suggestions?limit=101", expected=422, compare=False)

        # 3. Workload overload, deduplication, ordering, max 3 candidates, reasons
        full = both("cenário com sobrecarga, deduplicação e ranking global", "/api/v1/tasks/redistribution-suggestions")
        if full[0][0] == 200 and full[1][0] == 200:
            items = full[1][1]
            ids = [x["task_id"] for x in items]
            reasons = [x["reason"] for x in items]
            expected_ids = [9001, 9002, 9008, 9009, 9010]
            expected_reasons = ["Atrasada", "Atrasada", "Sem responsável e Atrasada", "Sem responsável", "Sem responsável"]
            c9001 = items[0]["candidates"] if items else []
            if (
                ids == expected_ids
                and reasons == expected_reasons
                and len(c9001) == 3
                and all(c["user_id"] != "alice" for c in c9001)
            ):
                print("OK ordenação por urgência/prazo, motivos, exclusão do responsável atual e limite 3 candidatos")
            else:
                print("FAIL invariantes do cenário completo:", ids, reasons, c9001)
                failures += 1

        # 4. Filters (team_id, task_id, limit, nonexistent team)
        team10 = both("filtro team_id=10 (inclui membro legado e otm)", "/api/v1/tasks/redistribution-suggestions?team_id=10")
        team20 = both("filtro team_id=20 (valida fallback Usuário e scores)", "/api/v1/tasks/redistribution-suggestions?team_id=20")
        if team20[1][0] == 200:
            c20 = team20[1][1][0]["candidates"]
            if [(c["user_id"], c["name"], c["workload_score"]) for c in c20] == [("diego", "Usuário", 0), ("carla", "Carla", 1)]:
                print("OK fallback Usuário e ordenação por workload_score na equipe 20")
            else:
                print("FAIL candidatos da equipe 20:", c20)
                failures += 1
        both("filtro task_id=9008", "/api/v1/tasks/redistribution-suggestions?task_id=9008")
        both("filtro limit=2", "/api/v1/tasks/redistribution-suggestions?limit=2")
        empty_team = both("equipe sem membros retorna lista vazia", "/api/v1/tasks/redistribution-suggestions?team_id=999")
        if empty_team[0][1] != [] or empty_team[1][1] != []:
            print("FAIL equipe inexistente não retornou []")
            failures += 1

        # 5. Scoped permissions (team authority & active coverage)
        lead_res = both("autoridade de equipe vê apenas tarefas da equipe 10", "/api/v1/tasks/redistribution-suggestions", subject="lead-ops-sub")
        if [x["task_id"] for x in lead_res[1][1]] != [9002, 9008]:
            print("FAIL lead-ops-sub vazou tarefas fora da equipe 10:", lead_res[1][1])
            failures += 1
        both("autoridade da equipe 10 filtrando equipe 20 retorna vazio", "/api/v1/tasks/redistribution-suggestions?team_id=20", subject="lead-ops-sub")

        cov_res = both("cobertura ativa mode=replace recebe escopo da equipe 20", "/api/v1/tasks/redistribution-suggestions", subject="cov-fin-sub")
        if [x["task_id"] for x in cov_res[1][1]] != [9010]:
            print("FAIL cov-fin-sub não viu exatamente tarefa 9010:", cov_res[1][1])
            failures += 1

        # 6. Balanced / empty tenant & two-company isolation
        balanced = both("cenário balanceado na empresa 2 retorna vazio sem vazamento", "/api/v1/tasks/redistribution-suggestions", subject="company2-only-sub", company=OTHER_COMPANY)
        if balanced[0][1] != [] or balanced[1][1] != []:
            print("FAIL empresa 2 balanceada não retornou []:", balanced)
            failures += 1
        audits_before_403 = [audit_count(url) for url in urls]
        both("isolamento empresa 1 -> empresa 2 negado (403)", "/api/v1/tasks/redistribution-suggestions", subject="manager-sub", company=OTHER_COMPANY, expected=403, compare=False)
        both("isolamento empresa 2 -> empresa 1 negado (403)", "/api/v1/tasks/redistribution-suggestions", subject="company2-only-sub", company=COMPANY, expected=403, compare=False)

        # 7. Zero DB mutations
        after = [db_snapshot(url) for url in urls]
        audits_after = [audit_count(url) for url in urls]
        if before == after and audits_after[1] == 0:
            print(f"OK zero mutações nas tabelas de domínio em Python e Rust (audit_events: Python={audits_after[0]} de 403 middleware, Rust={audits_after[1]})")
        else:
            print("FAIL mutações detectadas no banco:", before, after, audits_before_403, audits_after)
            failures += 1

        print(f"HTTP task redistribution suggestions parity failures: {failures}")
        return int(bool(failures))
    finally:
        for proc in procs:
            proc.terminate()
        for proc in procs:
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        for log in logs:
            log.close()
        if server is not None:
            server.shutdown()
            server.server_close()
        if pg_started:
            subprocess.run(
                [str(harness.PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "immediate"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        temp_dir.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
