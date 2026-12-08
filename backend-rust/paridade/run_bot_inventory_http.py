"""Compare Bot Inventory HTTP behavior between Python and Rust on isolated PostgreSQL 18 databases."""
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
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY = "task-board-parity"
OTHER_COMPANY = "task-board-parity-other"
KID = "bot-inventory-parity"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_task_boards_http_parity import (  # noqa: E402
    b64url, bootstrap, free_port, request, wait_ready,
)


def comparable(value):
    if isinstance(value, dict):
        return {key: comparable(item) for key, item in value.items() if key not in {"created_at", "updated_at"}}
    if isinstance(value, list):
        return [comparable(item) for item in value]
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True, help="Prebuilt Rust API executable; this runner never builds")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve(strict=True)
    required = ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    temp_root = Path("D:/")
    scratch = Path(tempfile.mkdtemp(prefix="pareto-bot-inventory-parity-", dir=temp_root))
    pg_port, jwks_port, py_port, rust_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks_url = issuer + "/.well-known/jwks.json"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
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
    pg_started = False
    processes: list[subprocess.Popen] = []
    log_handle = None
    rust_log = scratch / "rust.log"
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("bot_inventory_python", "bot_inventory_rust")
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for url in urls:
            bootstrap(url)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(Path(__file__).with_name("fixtures") / "bot_inventory_http.psql")], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        def token(subject, scope="pareto:read pareto:write"):
            return jwt.encode({"sub": subject, "iss": issuer, "client_id": "bot-inventory", "scope": scope,
                               "iat": now, "exp": now + timedelta(minutes=30)}, key,
                              algorithm="RS256", headers={"kid": KID})
        tokens = {"manager": token("board-manager-sub"), "reader": token("board-reader-sub"),
                  "other": token("other-manager-sub"), "oauth_read": token("board-manager-sub", "pareto:read"),
                  "oauth_write": token("board-manager-sub", "pareto:write")}
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=jwks_url, ENV="test", SECRET_KEY="bot-inventory-parity")
        python_env = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rust_env["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rust_env["RUSTUP_HOME"] = str(rustup_home)
        rust_env["RUSTUP_TOOLCHAIN"] = "stable-x86_64-pc-windows-gnu"
        log_handle = rust_log.open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=python_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rust_env, stdout=log_handle, stderr=log_handle))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rust_port}/health", processes[1], "Rust", rust_log)
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}")

        def both(label, path, method="GET", payload=None, subject="manager", expected=200, company=COMPANY):
            nonlocal failures
            responses = [request(base, tokens.get(subject) if subject else None, path, method, payload, company) for base in bases]
            py_response, rust_response = responses
            if py_response[0] != rust_response[0]:
                print(f"DIFF {label} status: Python={py_response[0]} Rust={rust_response[0]}")
                failures += 1
            elif py_response[0] in (200, 201) and comparable(py_response[1]) != comparable(rust_response[1]):
                print(f"DIFF {label} body: Python={py_response[1]} Rust={rust_response[1]}")
                failures += 1
            elif py_response[0] != expected:
                print(f"FAIL {label}: HTTP {py_response[0]} expected {expected}: Python={py_response[1]} Rust={rust_response[1]}")
                failures += 1
            else:
                print(f"OK {label}: Python=Rust HTTP {expected}")
            return responses

        catalog = "/api/v1/bot-query/inventory/catalog"
        product = "/api/v1/bot-query/inventory/product"
        movement = "/api/v1/bot-query/inventory/movements"
        both("catalog requires bearer token", catalog, subject="", expected=401)
        both("catalog requires explicit company", catalog, company="", expected=400)
        both("OAuth read scope permits catalog", catalog, subject="oauth_read")
        both("OAuth write-only token cannot read", catalog, subject="oauth_write", expected=403)
        other = both("second company catalog", catalog + "?search=BOT-INV", subject="other", company=OTHER_COMPANY)[0][1]
        if {item["product_sku"] for item in other.get("items", [])} != {"BOT-INV-OTHER"}:
            print(f"FAIL tenant catalog content: {other}"); failures += 1
        default = both("catalog excludes hidden and other company", catalog + "?search=BOT-INV&limit=10")[0][1]
        if {item["product_sku"] for item in default.get("items", [])} != {"BOT-INV-01"}:
            print(f"FAIL default catalog content: {default}"); failures += 1
        hidden = both("include_hidden reveals hidden product", catalog + "?search=BOT-INV-HIDDEN&include_hidden=true")[0][1]
        if not any(item["product_sku"] == "BOT-INV-HIDDEN" for item in hidden["items"]):
            print(f"FAIL hidden item absent: {hidden}"); failures += 1
        visible = both("catalog returns enriched profile", catalog + "?search=BOT-INV-01")[0][1]
        if not visible["items"] or visible["items"][0]["display_name"] != "Inventory fixture display":
            print(f"FAIL catalog profile: {visible}"); failures += 1
        detail = both("product detail by SKU", product + "?sku=BOT-INV-01")[0][1]
        if detail.get("quantity") != 10:
            print(f"FAIL detail stock: {detail}"); failures += 1
        both("missing product returns 404", product + "?sku=NOT-HERE", expected=404)

        denied_payload = {"sku": "BOT-INV-01", "changes": {"notes": "denied"}}
        both("reader cannot update product", product, "PATCH", denied_payload, subject="reader", expected=403)
        both("OAuth read-only token cannot update", product, "PATCH", denied_payload, subject="oauth_read", expected=403)
        both("cross-tenant catalog rejected", catalog, company=OTHER_COMPANY, expected=403)
        for label, url in zip(("Python", "Rust"), urls):
            state = subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT coalesce(notes,'<null>') || ':' || (SELECT count(*) FROM audit_events WHERE company_id=1 AND source_client='mcp' AND action IN ('inventory.product_profile_updated','inventory.stock_movement_created')) FROM product_profiles WHERE company_id=1 AND product_sku='BOT-INV-01'"], text=True).strip()
            if state != "<null>:0":
                print(f"FAIL denied requests mutated {label} database: {state}"); failures += 1
            else:
                print(f"OK denied requests left {label} database unchanged")

        update = {"sku": "BOT-INV-01", "changes": {"display_name": "Updated display", "cost_price": 15.25, "is_hidden": False}}
        updated = both("manager updates profile with capability", product, "PATCH", update)[0][1]
        if updated.get("display_name") != "Updated display" or updated.get("cost_price") != 15.25:
            print(f"FAIL persisted update response: {updated}"); failures += 1
        both("empty profile update rejected", product, "PATCH", {"sku": "BOT-INV-01", "changes": {}}, expected=422)

        payload = {"sku": "BOT-INV-01", "quantity": 2, "unit_cost": 20, "idempotency_key": "bot-inventory-entry-0001"}
        first = both("stock movement created", movement, "POST", payload, expected=201)[0][1]
        replay = both("movement replay is idempotent", movement, "POST", payload, expected=201)[0][1]
        if replay != first:
            print(f"FAIL replay response changed: first={first} replay={replay}"); failures += 1
        expected_cost = (15.25 * 10 + 20 * 2) / 12
        if first.get("quantity") != 12 or abs(first.get("cost_price", 0) - expected_cost) >= 0.0001:
            print(f"FAIL weighted cost/balance: {first}"); failures += 1
        both("idempotency conflict rejected", movement, "POST", payload | {"quantity": 3}, expected=409)
        both("invalid movement quantity rejected", movement, "POST", payload | {"idempotency_key": "bot-inventory-entry-0002", "quantity": 0}, expected=422)
        persisted = both("detail after replay and conflict", product + "?sku=BOT-INV-01")[0][1]
        rounded_cost = round(first["cost_price"], 4)
        if persisted.get("quantity") != 12 or persisted.get("cost_price") != rounded_cost:
            print(f"FAIL replay/conflict changed stock: {persisted}; expected cost={rounded_cost}"); failures += 1

        for label, url in zip(("Python", "Rust"), urls):
            audit = subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM audit_events WHERE company_id=1 AND source_client='mcp' AND action IN ('inventory.product_profile_updated','inventory.stock_movement_created')"], text=True).strip()
            state = subprocess.check_output([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT quantity::numeric(20,4) || ':' || cost_price::numeric(20,4) FROM inventory WHERE company_id=1 AND sku='BOT-INV-01'"], text=True).strip()
            if audit != "2":
                print(f"FAIL {label} audit count expected 2, got {audit}"); failures += 1
            else:
                print(f"OK {label} profile/movement writes audited")
            if state != f"12.0000:{rounded_cost:.4f}":
                print(f"FAIL {label} persisted NUMERIC(4): {state}"); failures += 1
            else:
                print(f"OK {label} persisted stock/cost: {state}")

        print(f"Bot Inventory HTTP parity failures: {failures}")
        if failures:
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        return int(bool(failures))
    except Exception:
        if rust_log.exists():
            print("RUST LOG:", rust_log.read_text(encoding="utf-8", errors="replace")[-6000:])
        raise
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        if log_handle:
            log_handle.close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
