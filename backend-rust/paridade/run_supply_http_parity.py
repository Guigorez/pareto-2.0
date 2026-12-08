"""Run supply parity checks on isolated Python/Rust HTTP APIs and PostgreSQL."""
from __future__ import annotations

import base64
import json
import os
import shutil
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


ROOT = Path(__file__).resolve().parents[2]
RUST_PROJECT = Path(os.environ.get("PARETO_RUST_PROJECT", ROOT / "backend-rust"))
FIXTURE = Path(__file__).with_name("fixtures") / "supply_api.psql"
SYNC_GRANTS = Path(__file__).with_name("fixtures") / "supply_sync_grants.psql"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
ISSUER = ""
JWKS_URL = ""
COMPANY = "supply-parity"
OTHER_COMPANY = "supply-parity-other"
KID = "pareto-supply-parity"
IDENTITY_STATUS = {
    "active-sub": {COMPANY: 200, OTHER_COMPANY: 403},
    "inactive-sub": {COMPANY: 200, OTHER_COMPANY: 403},
}


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def jwks_for(key: rsa.RSAPrivateKey) -> dict:
    public = key.public_key().public_numbers()
    return {"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
    }]}


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(base: str, path: str, token: str, method: str = "GET", payload=None,
            company: str = COMPANY):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{base}{path}", data=body, method=method,
        headers={"Authorization": f"Bearer {token}", "x-company-slug": company,
                 "Content-Type": "application/json"},
    )
    try:
        response = urllib.request.urlopen(req, timeout=8)
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"{}")
    with response:
        data = response.read()
        return response.status, json.loads(data) if data else None


def wait_ready(url: str, process: subprocess.Popen, label: str):
    deadline = time.monotonic() + 90
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} encerrou durante a inicialização, código={process.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except (OSError, urllib.error.URLError):
            time.sleep(0.25)
    raise RuntimeError(f"{label} não ficou pronto em 90 segundos")


def main() -> int:
    global ISSUER, JWKS_URL
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    ISSUER = f"http://127.0.0.1:{jwks_port}"
    JWKS_URL = f"{ISSUER}/.well-known/jwks.json"
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 não encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(jwks_for(key)).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            if self.path != "/.well-known/jwks.json":
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    jwks_thread = threading.Thread(target=jwks_server.serve_forever, daemon=True)
    jwks_thread.start()

    pg_data = Path(tempfile.mkdtemp(prefix="pareto-supply-parity-"))
    pg_log = pg_data / "postgres.log"
    rust_log_path = pg_data / "rust-api.log"
    rust_log = None
    pg_started = False
    processes: list[subprocess.Popen] = []
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(pg_data / "data"),
                        "-U", "postgres", "--auth=trust"], check=True,
                       stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"),
                        "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(pg_log), "start"],
                       check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        pg_url = f"postgresql://postgres@127.0.0.1:{pg_port}/pareto_supply_parity"
        subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port),
                        "-U", "postgres", "pareto_supply_parity"], check=True)
        subprocess.run([str(PG_BIN / "psql.exe"), pg_url, "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)], check=True)

        now = datetime.now(timezone.utc)
        tokens = {
            subject: jwt.encode({"sub": subject, "iss": ISSUER, "iat": now,
                                 "exp": now + timedelta(minutes=30)}, key,
                                algorithm="RS256", headers={"kid": KID})
            for subject in ("active-sub", "inactive-sub")
        }
        common = os.environ.copy()
        common.update({"DATABASE_URL": pg_url, "CLERK_ISSUER": ISSUER,
                       "CLERK_JWKS_URL": JWKS_URL, "ENV": "test",
                       "SECRET_KEY": "local-supply-parity-only"})
        python_env = common | {"BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        rust_env = common | {"BIND_ADDR": f"127.0.0.1:{rs_port}",
                             "CARGO_HOME": str(cargo_home), "RUSTUP_HOME": str(rustup_home),
                             "RUSTUP_TOOLCHAIN": "nightly-x86_64-pc-windows-gnu",
                             "PARETO_INVENTORY_SYNC_FIXTURE": "rollback-once"}
        rust_log = rust_log_path.open("w", encoding="utf-8")
        processes.append(subprocess.Popen(
            [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
             "--port", str(py_port), "--lifespan", "off"], cwd=ROOT / "backend", env=python_env))
        processes.append(subprocess.Popen(
            ["cargo", "run", "--locked", "--features", "inventory-sync-fixture", "--bin", "pareto-sales-api"],
            cwd=RUST_PROJECT, env=rust_env, stdout=rust_log, stderr=subprocess.STDOUT))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")

        failures = 0
        for subject, token in tokens.items():
            for company in (COMPANY, OTHER_COMPANY):
                py_base, rs_base = f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"
                expected_status = IDENTITY_STATUS[subject][company]
                py_status, py_body = request(py_base, "/api/v1/inventory/?limit=100", token, company=company)
                rs_status, rs_body = request(rs_base, "/api/v1/inventory/?limit=100", token, company=company)
                if py_status != expected_status or rs_status != expected_status or py_body != rs_body:
                    print(f"FAIL list full body {subject}/{company}: Python={py_status} {py_body} Rust={rs_status} {rs_body}")
                    failures += 1
                elif expected_status == 200:
                    by_id = {row["material_id"]: row for row in py_body}
                    if (len(by_id) != 3 or by_id.get(809, {}).get("cost_price") != 13.5
                            or by_id.get(809, {}).get("sales_period") != 2
                            or by_id.get(809, {}).get("sales_revenue") != 40.0
                            or by_id.get(809, {}).get("transit_qty") != 4):
                        print(f"FAIL list measurable fixture values: {by_id}")
                        failures += 1
                    else:
                        print(f"OK full inventory body and measured enrichment {subject}/{company}")
                else:
                    print(f"OK full inventory body and tenant isolation {subject}/{company}")

                for raw_limit in ("0", "2001", "abc"):
                    path = f"/api/v1/inventory/?limit={raw_limit}"
                    py_error = request(py_base, path, token, company=company)
                    rs_error = request(rs_base, path, token, company=company)
                    expected_limit_status = 422 if expected_status == 200 else expected_status
                    if py_error != rs_error or py_error[0] != expected_limit_status or rs_error[0] != expected_limit_status:
                        print(f"FAIL limit validation body {raw_limit}: Python={py_error} Rust={rs_error}")
                        failures += 1
                    elif expected_limit_status == 422:
                        print(f"OK structured limit validation {raw_limit}: {py_error[1]}")
                    else:
                        print(f"OK tenant denial before limit validation {subject}/{company}: {expected_limit_status}")

                py_analytics = request(py_base, "/api/v1/inventory/analytics", token, company=company)
                rs_analytics = request(rs_base, "/api/v1/inventory/analytics", token, company=company)
                if py_analytics != rs_analytics or py_analytics[0] != expected_status or rs_analytics[0] != expected_status:
                    print(f"FAIL analytics body {subject}/{company}: Python={py_analytics} Rust={rs_analytics}")
                    failures += 1
                elif expected_status == 200:
                    metrics = py_analytics[1]
                    expected_metrics = {
                        "total_invested": 125.0,
                        "opportunity_cost": 2.8,
                        "gmroi.value": 3.55,
                        "aging_breakdown": {"0-30d": 0.0, "31-90d": 60.0,
                                            "91-180d": 0.0, "180d+": 65.0},
                    }
                    actual_metrics = {
                        "total_invested": metrics.get("total_invested"),
                        "opportunity_cost": metrics.get("opportunity_cost"),
                        "gmroi.value": metrics.get("gmroi", {}).get("value"),
                    }
                    if "aging_breakdown" in expected_metrics:
                        actual_metrics["aging_breakdown"] = metrics.get("aging_breakdown")
                    if any(actual_metrics.get(key) != value for key, value in expected_metrics.items()):
                        print(f"FAIL analytics measured fixture values {subject}/{company}: {metrics}")
                        failures += 1
                    else:
                        print(f"OK complete measured analytics body {subject}/{company}: {metrics}")
                elif py_analytics[1] == rs_analytics[1]:
                    print(f"OK analytics tenant denial {subject}/{company}: {expected_status}")
                else:
                    print(f"FAIL analytics status {subject}/{company}: {py_analytics}")
                    failures += 1

                py_sync = request(py_base, "/api/v1/inventory/sync/status", token, company=company)
                rs_sync = request(rs_base, "/api/v1/inventory/sync/status", token, company=company)
                if py_sync != rs_sync or py_sync[0] != expected_status or rs_sync[0] != expected_status:
                    print(f"FAIL inventory sync status parity {subject}/{company}: Python={py_sync} Rust={rs_sync}")
                    failures += 1
                elif expected_status == 200:
                    expected_sync = ({"last_sync": "2026-12-01T12:34:56", "total_items": 3,
                                      "total_value": 125.0, "status": "healthy"}
                                     if company == COMPANY else
                                     {"last_sync": "2026-12-02T09:08:07", "total_items": 1,
                                      "total_value": 99.0, "status": "healthy"})
                    if py_sync[1] != expected_sync:
                        print(f"FAIL inventory sync measured company values {company}: {py_sync[1]}")
                        failures += 1
                    else:
                        print(f"OK inventory sync status parity and tenant totals {subject}/{company}")

                # The fixture intentionally grants no inventory.sync capability.
                # The trigger must reject before creating a queued/audit success.
                py_trigger = request(py_base, "/api/v1/inventory/sync/trigger", token, "POST", {}, company)
                rs_trigger = request(rs_base, "/api/v1/inventory/sync/trigger", token, "POST", {}, company)
                if py_trigger != rs_trigger or py_trigger[0] != 403 or rs_trigger[0] != 403:
                    print(f"FAIL inventory sync trigger authorization {subject}/{company}: Python={py_trigger} Rust={rs_trigger}")
                    failures += 1
                else:
                    print(f"OK inventory sync trigger capability denial {subject}/{company}")

            payload = {"code": f"TEAM-{subject}", "name": "Synthetic team access"}
            py_write, _ = request(f"http://127.0.0.1:{py_port}", "/api/v1/inventory/product-groups",
                                  token, "POST", payload)
            rs_write, _ = request(f"http://127.0.0.1:{rs_port}", "/api/v1/inventory/product-groups",
                                  token, "POST", payload)
            expected = 200 if subject == "active-sub" else 403
            if py_write != expected or rs_write != expected:
                print(f"FAIL team write {subject}: Python={py_write} Rust={rs_write}, expected={expected}")
                failures += 1
            else:
                print(f"OK team capability {subject}: {expected}")
        # The normal parity pass intentionally keeps inventory.sync ungranted.
        # Now grant it to one Clerk subject in each company and exercise the
        # actual Rust HTTP dispatcher against the injected source.
        subprocess.run([str(PG_BIN / "psql.exe"), pg_url, "-v", "ON_ERROR_STOP=1",
                        "-f", str(SYNC_GRANTS)], check=True, stdout=subprocess.DEVNULL)
        sync_token = jwt.encode({"sub": "sync-sub-2", "iss": ISSUER, "iat": now,
                                 "exp": now + timedelta(minutes=30)}, key,
                                algorithm="RS256", headers={"kid": KID})
        rust_base = f"http://127.0.0.1:{rs_port}"
        first = request(rust_base, "/api/v1/inventory/sync/trigger", tokens["active-sub"], "POST", {}, COMPANY)
        collision = request(rust_base, "/api/v1/inventory/sync/trigger", tokens["active-sub"], "POST", {}, COMPANY)
        other_company = request(rust_base, "/api/v1/inventory/sync/trigger", sync_token, "POST", {}, OTHER_COMPANY)
        if first[0] != 202 or collision[0] != 409 or other_company[0] != 202:
            print(f"FAIL sync dispatch/lock/isolation: company1={first}, same-company={collision}, company2={other_company}")
            failures += 1
        elif any(marker in json.dumps(value).lower() for value in (first, collision, other_company)
                 for marker in ("fixture-user-", "fixture-password-")):
            print("FAIL sync HTTP response exposed an ERP fixture credential marker")
            failures += 1
        else:
            print("OK authorized HTTP dispatch, same-company lock, separate-company dispatch, and credential-free responses")

        def wait_sync(token: str, company: str, previous: str | None = None):
            deadline = time.monotonic() + 12
            latest = None
            while time.monotonic() < deadline:
                result = request(rust_base, "/api/v1/inventory/sync/status", token, company=company)
                if result[0] == 200:
                    latest = result[1]
                    if latest.get("last_sync") and latest["last_sync"] != previous:
                        return latest
                time.sleep(0.2)
            return latest

        before_company1 = "2026-12-01T12:34:56"
        company2_status = wait_sync(sync_token, OTHER_COMPANY, "2026-12-02T09:08:07")
        time.sleep(0.2)
        failed_company1_status = request(rust_base, "/api/v1/inventory/sync/status", tokens["active-sub"], company=COMPANY)
        baseline_rows = request(rust_base, "/api/v1/inventory/?limit=100", tokens["active-sub"], company=COMPANY)
        baseline_by_id = {row["material_id"]: row for row in (baseline_rows[1] if baseline_rows[0] == 200 else [])}
        if (company2_status is None or company2_status.get("last_sync") == "2026-12-02T09:08:07"
                or failed_company1_status[1].get("last_sync") != before_company1
                or baseline_by_id.get(809, {}).get("quantity") != 5.0
                or 812 in baseline_by_id):
            print(f"FAIL tenant-separated worker or rollback: company2={company2_status}, company1={failed_company1_status}, rows={baseline_by_id}")
            failures += 1
        else:
            print("OK company 2 sync isolated; company 1 partial write and snapshot rolled back after invalid fixture row")

        retry = request(rust_base, "/api/v1/inventory/sync/trigger", tokens["active-sub"], "POST", {}, COMPANY)
        synced_status = wait_sync(tokens["active-sub"], COMPANY, before_company1)
        synced_rows_response = request(rust_base, "/api/v1/inventory/?limit=100", tokens["active-sub"], company=COMPANY)
        synced_by_id = {row["material_id"]: row for row in (synced_rows_response[1] if synced_rows_response[0] == 200 else [])}
        sku809 = request(rust_base, "/api/v1/inventory/product-profiles/SKU-809/detail", tokens["active-sub"], company=COMPANY)
        sku812 = request(rust_base, "/api/v1/inventory/product-profiles/SKU-812/detail", tokens["active-sub"], company=COMPANY)
        item_history = request(rust_base, "/api/v1/inventory/product-profiles/SKU-809/history", tokens["active-sub"], company=COMPANY)
        snapshot_counts = subprocess.run(
            [str(PG_BIN / "psql.exe"), pg_url, "-At", "-c",
             "SELECT (SELECT count(*) FROM inventory_history WHERE company_id=1 AND snapshot_date=CURRENT_DATE), (SELECT count(*) FROM inventory_item_history WHERE company_id=1 AND snapshot_date=CURRENT_DATE);"],
            check=True, capture_output=True, text=True).stdout.strip()
        if (retry[0] != 202 or synced_status is None
                or synced_status.get("total_value") != 109.5
                or synced_by_id.get(809, {}).get("quantity") != 7.0
                or synced_by_id.get(809, {}).get("reserved") != 2.0
                or synced_by_id.get(809, {}).get("cost_price") != 13.5
                or synced_by_id.get(810, {}).get("quantity") != 0.0
                or synced_by_id.get(810, {}).get("reserved") != 0.0
                or synced_by_id.get(812, {}).get("quantity") != 3.0
                or sku809[0] != 200 or sku809[1].get("weight_kg") != 99.0
                or sku809[1].get("height_cm") != 10.0
                or sku812[0] != 200 or sku812[1].get("weight_kg") != 2.5
                or item_history[0] != 200 or len(item_history[1]) != 1
                or snapshot_counts != "1|3"):
            print(f"FAIL successful retry/upsert/zeroing/snapshot/dimensions: retry={retry}, status={synced_status}, rows={synced_by_id}, SKU809={sku809}, SKU812={sku812}, history={item_history}, snapshot_counts={snapshot_counts}")
            failures += 1
        else:
            print("OK retry released lock; inventory updated and zeroed, repeatable snapshots and dimension backfill preserve manual values")
        repeat = request(rust_base, "/api/v1/inventory/sync/trigger", tokens["active-sub"], "POST", {}, COMPANY)
        repeated_status = wait_sync(tokens["active-sub"], COMPANY, synced_status.get("last_sync") if synced_status else None)
        repeated_item_history = request(rust_base, "/api/v1/inventory/product-profiles/SKU-809/history", tokens["active-sub"], company=COMPANY)
        repeated_snapshot_counts = subprocess.run(
            [str(PG_BIN / "psql.exe"), pg_url, "-At", "-c",
             "SELECT (SELECT count(*) FROM inventory_history WHERE company_id=1 AND snapshot_date=CURRENT_DATE), (SELECT count(*) FROM inventory_item_history WHERE company_id=1 AND snapshot_date=CURRENT_DATE);"],
            check=True, capture_output=True, text=True).stdout.strip()
        if (repeat[0] != 202 or repeated_status is None
                or repeated_snapshot_counts != "1|3"
                or repeated_item_history[0] != 200 or len(repeated_item_history[1]) != 1):
            print(f"FAIL repeated snapshot idempotency: response={repeat}, status={repeated_status}, history={repeated_item_history}, counts={repeated_snapshot_counts}")
            failures += 1
        else:
            print("OK repeat sync updates the daily snapshots in place without duplicate rows")
        rust_log.flush()
        log_text = rust_log_path.read_text(encoding="utf-8", errors="replace")
        if "fixture-password-company-one" in log_text or "fixture-password-company-two" in log_text:
            print("FAIL Rust logs exposed ERP fixture credentials")
            failures += 1
        else:
            print("OK Rust API logs contain no ERP fixture passwords")
        print(f"Supply API parity: {failures} failures")
        return 1 if failures else 0
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
        if rust_log is not None:
            rust_log.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(pg_data / "data"),
                            "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(pg_data, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
