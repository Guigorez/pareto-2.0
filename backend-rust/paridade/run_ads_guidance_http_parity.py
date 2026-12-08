"""Compare ADS guidance endpoints against Python on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "seed_ads_guidance.py"


def normalized(result):
    status, body = result
    if status != 200:
        return status, None
    def signal(row):
        datetime.fromisoformat(row["generated_at"])
        return dict(row, generated_at="<generated>")
    if isinstance(body, list):
        priority = {"DECIDE": 0, "INVESTIGATE": 1, "MONITOR": 2}
        states = [priority[row["state"]] for row in body]
        assert states == sorted(states), states
        # The reference query has no ordering within a priority group.
        body = sorted((signal(row) for row in body), key=lambda row: (priority[row["state"]], row["sku"]))
    elif isinstance(body, dict):
        body = signal(body)
    return status, body


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="use a prebuilt API")
    args = parser.parse_args()
    if not parity.PYTHON.is_file() or not FIXTURE.is_file() or any(
        not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (parity.free_port() for _ in range(4))
    parity.ISSUER = f"http://127.0.0.1:{jwks_port}"
    jwks_url = parity.ISSUER + "/.well-known/jwks.json"
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": "ads-guidance-parity",
        "n": parity.b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": parity.b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class Handler(parity.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)
        def log_message(self, *_):
            pass

    jwks_server = parity.ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    import threading
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    import tempfile
    import shutil
    scratch_dir = Path(tempfile.mkdtemp(prefix="pareto-ads-guidance-parity-"))
    pg_started = False
    processes = []
    log_handle = None
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch_dir / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch_dir / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch_dir / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("ads_guidance_python", "ads_guidance_rust")
        for name in names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        analytics_fixture = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_analytics.psql"
        for url in urls:
            parity.bootstrap(url)
            parity.sql(url, """INSERT INTO \"user\"(id,name,email,role,is_superuser)
                VALUES ('ads-guidance-limited','Limited member','ads-guidance-limited@example.test','member',false);
                INSERT INTO account(\"accountId\",\"providerId\",\"userId\")
                VALUES ('ads-guidance-limited-sub','clerk','ads-guidance-limited');
                INSERT INTO user_companies(user_id,company_id,role,is_default)
                VALUES ('ads-guidance-limited',1,'member',true);""")
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(analytics_fixture)], check=True, stdout=subprocess.DEVNULL)
            fixture_env = os.environ.copy() | {"DATABASE_URL": url, "PYTHONPATH": str(ROOT / "backend")}
            subprocess.run([str(parity.PYTHON), str(FIXTURE)], cwd=ROOT / "backend", env=fixture_env, check=True)

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "ads-parity-sub", "iss": parity.ISSUER, "iat": now,
                            "exp": now + timedelta(minutes=30)}, key, algorithm="RS256",
                           headers={"kid": "ads-guidance-parity"})
        limited_token = jwt.encode({"sub": "ads-guidance-limited-sub", "iss": parity.ISSUER, "iat": now,
                                    "exp": now + timedelta(minutes=30)}, key, algorithm="RS256",
                                   headers={"kid": "ads-guidance-parity"})
        common = os.environ.copy()
        common.update(CLERK_ISSUER=parity.ISSUER, CLERK_JWKS_URL=jwks_url,
                      ENV="test", SECRET_KEY="ads-guidance-parity-only")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        for name, path in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if path.is_dir():
                rsenv[name] = str(path)
        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        log_handle = (scratch_dir / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log_handle, stderr=log_handle))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch_dir / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch_dir / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        cases = (
            ("list by company", token, "ads-parity", "/api/v1/ads/guidance", 200),
            ("SKU list filter and context", token, "ads-parity", "/api/v1/ads/guidance?product_sku=SKU-GAP&channel=SHOPEE&period=2026-12", 200),
            ("SKU detail route", token, "ads-parity", "/api/v1/ads/guidance/SKU-CASE?channel=ML&period=2026-12", 200),
            ("same SKU remains tenant-scoped", token, "ads-parity-other", "/api/v1/ads/guidance/SKU-SHARED", 200),
            ("company membership is required", limited_token, "ads-parity-other", "/api/v1/ads/guidance", 403),
            ("anonymous is denied", None, "ads-parity", "/api/v1/ads/guidance", 401),
        )
        for label, credential, company, path, expected in cases:
            py, rust = (parity.request(base, credential, path, company) for base in bases)
            left, right = normalized(py), normalized(rust)
            if left != right or left[0] != expected:
                print(f"DIFF {label}: statuses {left[0]}/{right[0]}, {parity.first_difference(left[1], right[1])}")
                failures += 1
                continue
            body = left[1]
            detail = path.startswith("/api/v1/ads/guidance/")
            if expected == 200 and not isinstance(body, dict if detail else list):
                print(f"FAIL {label}: unexpected response shape")
                failures += 1
                continue
            rows = [body] if detail else body
            if label == "SKU list filter and context" and (
                len(rows) != 1 or rows[0]["state"] != "DECIDE" or rows[0]["action_type"] != "MODERATE_BUDGET"
                or rows[0]["supply_gap"]["supply_gap_days"] != 15 or rows[0]["channel"] != "SHOPEE"
                or rows[0]["period"] != "2026-12"
            ):
                print(f"FAIL {label}: expected a 15-day gap and preserved context, got {rows}")
                failures += 1
                continue
            if label == "SKU detail route" and (
                len(rows) != 1 or rows[0]["state"] != "MONITOR" or rows[0]["action_type"] != "MONITOR_CASE"
                or rows[0]["linked_case_id"] != "case:1:import_delay:8203" or rows[0]["linked_task_id"] != 8201
            ):
                print(f"FAIL {label}: case/task link was not preserved: {rows}")
                failures += 1
                continue
            if label == "same SKU remains tenant-scoped" and (len(rows) != 1 or rows[0]["company_id"] != 2 or rows[0]["supply_gap"]["current_stock"] != 900):
                print(f"FAIL {label}: tenant data was mixed: {rows}")
                failures += 1
                continue
            print(f"OK {label}: HTTP {expected}")
        all_rows = parity.request(bases[1], token, "/api/v1/ads/guidance", "ads-parity")
        by_sku = {row["sku"]: row for row in all_rows[1]} if all_rows[0] == 200 else {}
        expected = {
            "SKU-GAP": ("DECIDE", "MODERATE_BUDGET"), "SKU-SAFE": ("MONITOR", "MAINTAIN"),
            "SKU-ZERO": ("INVESTIGATE", "REQUEST_REVIEW"), "SKU-CASE": ("MONITOR", "MONITOR_CASE"),
        }
        for sku, pair in expected.items():
            if sku not in by_sku or (by_sku[sku]["state"], by_sku[sku]["action_type"]) != pair:
                print(f"FAIL scenario {sku}: got {by_sku.get(sku)}")
                failures += 1
            else:
                print(f"OK scenario {sku}: {pair[0]}/{pair[1]}")
        invalidated = by_sku.get("SKU-INVALIDATED")
        if not invalidated or not invalidated["is_invalidated"] or invalidated["invalidation_reason"] != "Chegada adiada por atraso aduaneiro." or invalidated["gate_gf"]["status"] != "PENDING" or invalidated["gate_gr"]["status"] != "PENDING":
            print(f"FAIL invalidation/governance gates: {invalidated}")
            failures += 1
        else:
            print("OK invalidation and GF/GR pending gates")
        print(f"ADS guidance HTTP parity failures: {failures}")
        if failures:
            print("RUST LOG:", (scratch_dir / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                try: process.wait(timeout=10)
                except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch_dir / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        if log_handle:
            log_handle.close()
        shutil.rmtree(scratch_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
