"""Compara os endpoints de gastos Ads Python/Rust em PostgreSQL 18 descartável."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_task_boards_http_parity import (  # noqa: E402
    COMPANY, OTHER_COMPANY, PYTHON, PG_BIN, bootstrap, request, wait_ready,
    free_port, b64url, comparable,
)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa um executável Rust já compilado")
    args = parser.parse_args()
    required = ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requer backend/.venv e binários do PostgreSQL 18")

    rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-spend-parity-"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    os.environ["TASK_BOARD_COMPANY"] = COMPANY
    os.environ["TASK_BOARD_OTHER_COMPANY"] = OTHER_COMPANY
    processes = []
    pg_started = False
    jwks_server = None
    log_handle = None
    failures = 0

    try:
        import threading
        from datetime import datetime, timedelta, timezone
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        import jwt
        from cryptography.hazmat.primitives.asymmetric import rsa

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{
            "kty": "RSA", "use": "sig", "alg": "RS256", "kid": "ads-spend-parity",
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

        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("ads_spend_python", "ads_spend_rust")
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for url in urls:
            bootstrap(url)
            for fixture in ("ads_spend_access.psql", "ads_spend_http.psql"):
                subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(Path(__file__).with_name("fixtures") / fixture)], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        subjects = ("board-manager-sub", "board-reader-sub", "other-manager-sub")
        tokens = {subject: jwt.encode({"sub": subject, "iss": issuer, "iat": now,
            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": "ads-spend-parity"}) for subject in subjects}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "ads-spend-parity-only"}
        python_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        log_handle = (scratch / "rust.log").open("w", encoding="utf-8")
        if not args.rust_bin:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rust_env, check=True)
        if not rust_bin.is_file():
            raise SystemExit(f"Executável Rust não encontrado: {rust_bin}; compile ou passe --rust-bin")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=python_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rust_env, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        path = "/api/v1/ads/spend/batch"

        def both(label, endpoint, method="GET", payload=None, subject="board-manager-sub", company=COMPANY, expected=200, compare_body=True):
            nonlocal failures
            responses = [request(base, tokens.get(subject), endpoint, method, payload, company) for base in bases]
            if [r[0] for r in responses] != [expected, expected]:
                print(f"DIFERENÇA {label}: Python={responses[0]} Rust={responses[1]} esperado={expected}")
                failures += 1
            elif compare_body and expected in (200, 201) and comparable(responses[0][1]) != comparable(responses[1][1]):
                print(f"DIFERENÇA {label} corpo: Python={responses[0][1]} Rust={responses[1][1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {expected}")
            return responses

        both("lote exige autenticação", path, "POST", {"entries": []}, subject="", expected=401, compare_body=False)
        payload = {"entries": [{"ads_group_id": 701, "product_sku": "", "channel": "Mercado Livre", "spend_date": "2026-12-01", "spent": 60, "orders_with_ads": 2, "total_orders": 3}]}
        both("usuário sem capacidade não grava", path, "POST", payload, subject="board-reader-sub", expected=403, compare_body=False)
        created = both("lote cria gasto e aloca custo", path, "POST", payload)
        if created[0][1] and created[0][1][0]["product_sku"] != "SKU-A":
            print(f"FALHA SKU primário do grupo: {created[0][1]}"); failures += 1

        # Uma falha no segundo item precisa desfazer também o primeiro item válido.
        rollback = {"entries": [
            {"product_sku": "ROLLBACK-SKU", "channel": "ML", "spend_date": "2026-12-02", "spent": 7},
            {"product_sku": "LOCKED-SKU", "channel": "ML", "spend_date": "2026-12-03", "spent": 9},
        ]}
        both("registro de importação protegido rejeita lote inteiro", path, "POST", rollback, expected=400, compare_body=False)
        lists = both("rollback não deixou gasto parcial", "/api/v1/ads/spend?start_date=2026-12-02&end_date=2026-12-02")
        if any(row["product_sku"] == "ROLLBACK-SKU" for row in lists[0][1]):
            print(f"FALHA lote deixou linha parcial: {lists[0][1]}"); failures += 1

        both("empresa diferente não exclui registro", "/api/v1/ads/spend/799", "DELETE", subject="other-manager-sub", company=OTHER_COMPANY, expected=404, compare_body=False)
        both("exclusão exige capacidade", "/api/v1/ads/spend/799", "DELETE", subject="board-reader-sub", expected=403, compare_body=False)
        spend_id = created[0][1][0]["id"] if created[0][1] else -1
        both("exclui gasto próprio e audita", f"/api/v1/ads/spend/{spend_id}", "DELETE")
        both("repetir exclusão retorna não encontrado", f"/api/v1/ads/spend/{spend_id}", "DELETE", expected=404, compare_body=False)

        for label, url in zip(("Python", "Rust"), urls):
            query = "SELECT json_build_object('spend', (SELECT json_agg(json_build_array(company_id,product_sku,channel,spend_date,budget,spent) ORDER BY id) FROM ad_spend), 'sales', (SELECT json_agg(json_build_array(id,real_ads_cost) ORDER BY id) FROM sales WHERE company_id=1), 'audits', (SELECT json_agg(json_build_array(company_id,actor_id,action,entity_id,entity_label_snapshot,changes_json::json) ORDER BY id) FROM audit_events WHERE entity_type='ad_spend'))"
            stored = json.loads(subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", query], text=True, encoding="utf-8"))
            expected_costs = [[701, 30], [702, 30], [703, 0], [704, 0]]
            if stored["sales"] != expected_costs:
                print(f"FALHA alocação persistida em {label}: {stored['sales']}"); failures += 1
            if any(row[1] == "ROLLBACK-SKU" for row in (stored["spend"] or [])):
                print(f"FALHA rollback persistido em {label}: {stored['spend']}"); failures += 1
            if len(stored["audits"] or []) != 2:
                print(f"FALHA auditoria persistida em {label}: {stored['audits']}"); failures += 1
            if label == "Python":
                python_stored = stored
            else:
                rust_stored = stored
        if python_stored != rust_stored:
            print(f"DIFERENÇA banco Python/Rust: Python={python_stored} Rust={rust_stored}"); failures += 1
        else:
            print("OK banco: linhas, alocação, rollback e auditoria iguais")
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
        if failures and (scratch / "rust.log").exists():
            print("LOG RUST (final):")
            print((scratch / "rust.log").read_text(errors="replace")[-12000:])
        if log_handle:
            log_handle.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast"], stdout=subprocess.DEVNULL, check=False)
        if jwks_server:
            jwks_server.shutdown()
        shutil.rmtree(scratch, ignore_errors=True)
    print(f"falhas de paridade ADS spend={failures}")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
