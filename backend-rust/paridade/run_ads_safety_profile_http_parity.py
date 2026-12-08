"""Compare ADS safety-profile reads and rebuilds on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_safety_profile.psql"
BASE_FIXTURES = [
    ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_analytics.psql",
    ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_snapshots.psql",
    FIXTURE,
]
GENERATED = {"id", "last_calculated_at", "created_at", "updated_at"}


def comparable(result):
    status, body = result
    if isinstance(body, list):
        body = [{key: value for key, value in row.items() if key not in GENERATED} for row in body]
    return status, body


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="use a prebuilt Rust API")
    args = parser.parse_args()
    if not parity.PYTHON.is_file() or any(not path.is_file() for path in BASE_FIXTURES) or any(
        not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (parity.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    kid = "pareto-ads-safety-profile"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": kid,
        "n": parity.b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": parity.b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big"))}]}).encode()

    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    import threading

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(body)
        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-safety-profile-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("ads_profile_python", "ads_profile_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", url.rsplit("/", 1)[1]], check=True)
            parity.bootstrap(url)
            for fixture in BASE_FIXTURES:
                subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)], check=True, stdout=subprocess.DEVNULL)
            setup = r'''INSERT INTO "user"(id,name,email,role,is_superuser) VALUES
('profile-operator','Operator','operator@example.test','member',false),
('profile-denied','Denied','denied@example.test','member',false);
INSERT INTO account("accountId","providerId","userId") VALUES
('profile-operator-sub','clerk','profile-operator'),('profile-denied-sub','clerk','profile-denied');
INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES
('profile-operator',1,'member',false),('profile-operator',2,'member',false),
('profile-denied',1,'member',false);
INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at)
VALUES ('marketing.ads_safety_manage','marketing','ads_safety_manage',true,now(),now())
ON CONFLICT(key) DO NOTHING;
INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at)
VALUES (41,1,'ads-profile-operator','ADS Profile Operator','company',false,true,now(),now());
INSERT INTO access_role_capabilities(role_id,capability_id,created_at)
SELECT 41,id,now() FROM access_capabilities WHERE key='marketing.ads_safety_manage';
INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
VALUES (1,'profile-operator',41,true,now(),now());'''
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c", setup], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "ads-parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid})
        operator = jwt.encode({"sub": "profile-operator-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid})
        denied = jwt.encode({"sub": "profile-denied-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid})
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test", SECRET_KEY="ads-profile-parity-only")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        for key_name, directory in (("CARGO_HOME", ROOT / ".cargo-vendas"), ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if directory.is_dir():
                rsenv[key_name] = str(directory)
        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        rust_log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=rust_log, stderr=rust_log))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")

        checks = [
            ("GET cached profile", token, "ads-parity", "/api/v1/ads/safety-profile?window_days=7", "GET", 200),
            ("POST calculates inclusive window", operator, "ads-parity", "/api/v1/ads/safety-profile/rebuild?end_date=2026-01-07&window_days=7", "POST", 200),
            ("GET persisted profile", token, "ads-parity", "/api/v1/ads/safety-profile?window_days=7", "GET", 200),
            ("GET filters SKU and channel", token, "ads-parity", "/api/v1/ads/safety-profile?window_days=7&product_sku=SKU-ADS-A&channel=GLOBAL", "GET", 200),
            ("GET tenant isolation", token, "ads-parity-other", "/api/v1/ads/safety-profile?window_days=90", "GET", 200),
            ("GET refresh rebuilds", operator, "ads-parity", "/api/v1/ads/safety-profile?window_days=7&refresh=true&end_date=2026-01-07", "GET", 200),
            ("POST tenant capability scope", operator, "ads-parity-other", "/api/v1/ads/safety-profile/rebuild?end_date=2026-01-07&window_days=7", "POST", 403),
            ("POST capability required", denied, "ads-parity", "/api/v1/ads/safety-profile/rebuild?end_date=2026-01-07&window_days=7", "POST", 403),
            ("GET unauthenticated", None, "ads-parity", "/api/v1/ads/safety-profile?window_days=7", "GET", 401),
            ("GET validates window", token, "ads-parity", "/api/v1/ads/safety-profile?window_days=6", "GET", 422),
        ]
        failures = 0
        for label, credential, company, path, method, expected in checks:
            if label == "GET refresh rebuilds":
                for url in urls:
                    parity.sql(url, "UPDATE sales SET status='entregue' WHERE company_id=1 AND id=4")
            results = [parity.request(base, credential, path, company, method) for base in bases]
            left, right = map(comparable, results)
            same_success_body = expected >= 400 or left[1] == right[1]
            if left[0] != expected or right[0] != expected or not same_success_body:
                print(f"FAIL {label}: Python={left}, Rust={right}, expected={expected}")
                failures += 1
                continue
            if label == "GET cached profile":
                by_sku = {row["product_sku"]: row for row in left[1]}
                if by_sku.get("SKU-ADS-B", {}).get("suggested_buffer_percent") != 99:
                    print(f"FAIL {label}: stale persisted profile was not returned: {left[1]}")
                    failures += 1
                    continue
            if label == "POST calculates inclusive window":
                by_sku = {row["product_sku"]: row for row in left[1]}
                actual = {
                    sku: (row["cancel_rate_orders"], row["cancel_rate_revenue"], row["suggested_buffer_percent"])
                    for sku, row in by_sku.items()
                }
                expected_values = {
                    "SKU-ADS-A": (33.33, 23.08, 33.33),
                    "SKU-ADS-B": (50.0, 33.33, 50.0),
                }
                persisted = [
                    parity.sql(url, "SELECT product_sku||'|'||to_char(cancel_rate_orders,'FM999999990.00')||'|'||to_char(cancel_rate_revenue,'FM999999990.00')||'|'||to_char(suggested_buffer_percent,'FM999999990.00') FROM ads_safety_profile WHERE company_id=1 AND window_days=7 ORDER BY product_sku").splitlines()
                    for url in urls
                ]
                expected_persisted = ["SKU-ADS-A|33.33|23.08|33.33", "SKU-ADS-B|50.00|33.33|50.00"]
                if actual != expected_values or any(rows != expected_persisted for rows in persisted):
                    print(f"FAIL {label}: response={actual}, persisted={persisted}")
                    failures += 1
                    continue
                print(f"OK persisted rebuild values match in independent databases: {persisted[0]}")
            if label == "GET persisted profile":
                by_sku = {row["product_sku"]: row for row in left[1]}
                if by_sku.get("SKU-ADS-A", {}).get("suggested_buffer_percent") != 33.33:
                    print(f"FAIL {label}: rebuilt nonzero value was not persisted: {left[1]}")
                    failures += 1
                    continue
            if label == "GET refresh rebuilds":
                by_sku = {row["product_sku"]: row for row in left[1]}
                actual = {
                    sku: (row["cancel_rate_orders"], row["cancel_rate_revenue"], row["suggested_buffer_percent"])
                    for sku, row in by_sku.items()
                }
                expected_values = {
                    "SKU-ADS-A": (0.0, 0.0, 0.0),
                    "SKU-ADS-B": (50.0, 33.33, 50.0),
                }
                persisted = [
                    parity.sql(url, "SELECT product_sku||'|'||to_char(cancel_rate_orders,'FM999999990.00')||'|'||to_char(cancel_rate_revenue,'FM999999990.00')||'|'||to_char(suggested_buffer_percent,'FM999999990.00') FROM ads_safety_profile WHERE company_id=1 AND window_days=7 ORDER BY product_sku").splitlines()
                    for url in urls
                ]
                expected_persisted = ["SKU-ADS-A|0.00|0.00|0.00", "SKU-ADS-B|50.00|33.33|50.00"]
                if actual != expected_values or any(rows != expected_persisted for rows in persisted):
                    print(f"FAIL {label}: response={actual}, persisted={persisted}")
                    failures += 1
                    continue
                print(f"OK refresh updated persisted values in independent databases: {persisted[0]}")
            print(f"OK {label}: HTTP {left[0]}, rows={len(left[1]) if isinstance(left[1], list) else 'n/a'}")

        for url in urls:
            rows = parity.sql(url, "SELECT company_id,count(*) FROM ads_safety_profile GROUP BY company_id ORDER BY company_id")
            if rows != "1|3":
                print(f"FAIL persisted tenant profiles: {rows!r}")
                failures += 1
        print(f"Ads safety-profile HTTP parity failures: {failures}")
        if failures:
            print("Rust log:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
        rust_log.close()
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
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
