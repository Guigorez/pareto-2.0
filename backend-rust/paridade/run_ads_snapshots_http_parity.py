"""Compare daily Ads snapshot reads and reprocessing against disposable PostgreSQL 18."""
from __future__ import annotations

import base64
import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
import run_ads_analytics_http_parity as parity  # noqa: E402

PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_snapshots.psql"
ADS_FIXTURE = ROOT / "backend-rust" / "paridade" / "fixtures" / "ads_analytics.psql"
GENERATED_FIELDS = {"id", "created_at", "updated_at", "last_reprocessed_at"}


def comparable(result):
    status, body = result
    if isinstance(body, list):
        body = [comparable_item(item) for item in body]
    return status, body


def comparable_item(item):
    return {key: value for key, value in item.items() if key not in GENERATED_FIELDS}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="use a prebuilt Rust API")
    args = parser.parse_args()
    if not parity.PYTHON.is_file() or not FIXTURE.is_file() or any(not (PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rs_port = (parity.free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    kid = "pareto-ads-snapshots-parity"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    enc = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": kid,
        "n": enc(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": enc(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big"))}]}).encode()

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
    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-snapshots-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        db_names = ("ads_snapshots_python", "ads_snapshots_rust")
        for name in db_names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for url in urls:
            parity.bootstrap(url)
            for fixture in (ADS_FIXTURE, FIXTURE):
                subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)], check=True, stdout=subprocess.DEVNULL)
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c",
                'INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'ads-snapshots-member\',\'Member\',\'member@example.test\',\'member\',false); INSERT INTO account("accountId","providerId","userId") VALUES (\'ads-snapshots-member-sub\',\'clerk\',\'ads-snapshots-member\'); INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES (\'ads-snapshots-member\',1,\'member\',false);'], check=True, stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "ads-parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid})
        member = jwt.encode({"sub": "ads-snapshots-member-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": kid})
        common = os.environ.copy()
        common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test", SECRET_KEY="ads-snapshots-parity-only")
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rsenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        cargo_home, rustup_home = ROOT / ".cargo-vendas", ROOT / ".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        if args.rust_bin:
            rust_bin = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", env=rsenv, check=True)
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
        log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(subprocess.Popen([str(parity.PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=ROOT / "backend", env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rsenv, stdout=log, stderr=log))
        parity.wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        parity.wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        checks = [
            ("GET builds missing snapshots", token, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07", 200),
            ("GET returns cached snapshots", token, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07", 200),
            ("GET refresh rebuilds snapshots", token, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07&refresh=true", 200),
            ("GET filters SKU", token, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07&product_sku=SKU-ADS-A", 200),
            ("GET filters channel", token, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07&channel=SHOPEE", 200),
            ("GET tenant isolation", token, "ads-parity-other", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07", 200),
            ("POST reprocess filtered range", token, "ads-parity", "/api/v1/ads/reprocess/range?start_date=2026-01-06&end_date=2026-01-07&product_sku=SKU-ADS-A", 200),
            ("POST inverted dates", token, "ads-parity", "/api/v1/ads/reprocess/range?start_date=2026-01-07&end_date=2026-01-06", 400),
            ("GET unauthenticated", None, "ads-parity", "/api/v1/ads/snapshots/daily?start_date=2026-01-05&end_date=2026-01-07", 401),
            ("POST capability required", member, "ads-parity", "/api/v1/ads/reprocess/range?start_date=2026-01-06&end_date=2026-01-07", 403),
        ]
        failures = 0
        snapshot_origins = {}
        snapshot_updates = {}
        for label, credential, company, path, expected_status in checks:
            method = label.split()[0]
            results = [parity.request(base, credential, path, company, method) for base in bases]
            left, right = map(comparable, results)
            for backend, (status, rows) in enumerate(results):
                if status != 200 or not isinstance(rows, list):
                    continue
                for row in rows:
                    key = (backend, company, row["snapshot_date"], row["product_sku"], row["channel"])
                    try:
                        created, updated, reprocessed = (
                            datetime.fromisoformat(row[field])
                            for field in ("created_at", "updated_at", "last_reprocessed_at")
                        )
                    except (KeyError, TypeError, ValueError):
                        print(f"FAIL {label}: missing or invalid snapshot timestamps for {key}")
                        failures += 1
                        continue
                    current = (row["id"], created)
                    original = snapshot_origins.setdefault(key, current)
                    previous = snapshot_updates.get(key, updated)
                    if (not isinstance(row["id"], int) or row["id"] <= 0 or original != current
                            or updated < previous or updated < created or reprocessed != updated):
                        print(f"FAIL {label}: invalid snapshot identity or timestamp history for {key}")
                        failures += 1
                    if label == "GET returns cached snapshots" and updated != previous:
                        print(f"FAIL {label}: cached read rewrote the snapshot for {key}")
                        failures += 1
                    if label in ("GET refresh rebuilds snapshots", "POST reprocess filtered range") and updated <= previous:
                        print(f"FAIL {label}: refresh did not advance updated_at for {key}")
                        failures += 1
                    snapshot_updates[key] = updated
            if left[0] != expected_status or right[0] != expected_status or (expected_status != 401 and left != right):
                print(f"DIFF {label}: Python HTTP {left[0]} Rust HTTP {right[0]}, expected {expected_status}. {parity.first_difference(left[1], right[1])}")
                failures += 1
            elif expected_status == 200 and isinstance(left[1], list) and path.endswith("end_date=2026-01-07") and not left[1]:
                print(f"FAIL {label}: expected snapshot rows")
                failures += 1
            else:
                size = len(left[1]) if isinstance(left[1], list) else "n/a"
                print(f"OK {label}: HTTP {left[0]}, rows={size}")
        for url in urls:
            persisted = parity.sql(url, "SELECT company_id,count(*) FROM ads_daily_snapshots GROUP BY company_id ORDER BY company_id")
            if persisted != "1|4\n2|2":
                print(f"FAIL persisted snapshots: {persisted!r}")
                failures += 1
        print(f"Ads daily snapshot HTTP parity failures: {failures}")
        if failures:
            print("Rust log:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
        log.close()
        return int(bool(failures))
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
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
