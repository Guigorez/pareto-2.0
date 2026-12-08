"""Compare Python/Rust buyer analytics over disposable PostgreSQL 18 with synthetic records."""
from __future__ import annotations

import argparse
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

ROOT = Path(__file__).resolve().parents[2]
FIX = Path(__file__).with_name("fixtures")
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-sales-buyer-parity"


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def call(base: str, token: str | None, path: str, company: str = "parity-fixture"):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(base + path, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"null")


def wait(base: str, process: subprocess.Popen, log: Path):
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-3000:]}")
        try:
            urllib.request.urlopen(base + "/health", timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError("server readiness timeout")


def canon(value):
    if isinstance(value, float):
        return round(value, 6)
    if isinstance(value, list):
        return [canon(item) for item in value]
    if isinstance(value, dict):
        return {key: canon(item) for key, item in value.items()}
    return value


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already-built Rust API executable")
    parser.add_argument("--pg-bin", type=Path, default=PG)
    args = parser.parse_args()
    for executable in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (args.pg_bin / executable).is_file():
            raise SystemExit(f"PostgreSQL 18 binary not found: {args.pg_bin / executable}")
    if not PYTHON.is_file():
        raise SystemExit(f"Backend venv not found: {PYTHON}")

    py_port, rust_port, pg_port, jwks_port = (port() for _ in range(4))
    from cryptography.hazmat.primitives.asymmetric import rsa
    import jwt

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKS)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    issuer = f"http://127.0.0.1:{jwks_port}"
    now = datetime.now(timezone.utc)
    token = jwt.encode({"sub": "parity-sub", "iss": issuer, "iat": now,
                        "exp": now + timedelta(minutes=30)}, key, algorithm="RS256",
                       headers={"kid": KID})

    scratch = Path(tempfile.mkdtemp(prefix="pareto-sales-buyer-"))
    started = False
    processes = []
    logs = []
    try:
        subprocess.run([str(args.pg_bin / "initdb.exe"), "-D", str(scratch / "data"),
                        "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C"],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(args.pg_bin / "pg_ctl.exe"), "-D", str(scratch / "data"),
                        "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "pg.log"), "start"],
                       check=True, stdout=subprocess.DEVNULL)
        started = True
        db_name = "sales_buyer_parity"
        db_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
        subprocess.run([str(args.pg_bin / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port),
                        "-U", "postgres", "-w", db_name], check=True, timeout=15)
        common_env = os.environ.copy()
        common_env["PGCLIENTENCODING"] = "UTF8"
        for fixture in ("sales_dashboard.sql", "sales_buyer_analytics.sql"):
            subprocess.run([str(args.pg_bin / "psql.exe"), db_url, "-v", "ON_ERROR_STOP=1",
                            "-f", str(FIX / fixture)], check=True, stdout=subprocess.DEVNULL,
                           env=common_env)

        common = os.environ.copy()
        common.update(DATABASE_URL=db_url, CLERK_ISSUER=issuer,
                      CLERK_JWKS_URL=issuer + "/.well-known/jwks.json", ENV="test",
                      SECRET_KEY="synthetic-sales-buyer-parity-only",
                      PARETO_PARITY_BEARER=token, PARETO_PARITY_COMPANY="parity-fixture")
        py_env = common | {"BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rust_env = common | {"BIND_ADDR": f"127.0.0.1:{rust_port}"}
        for key_name, path in (("CARGO_HOME", ROOT / ".cargo-vendas"),
                               ("RUSTUP_HOME", ROOT / ".rustup-vendas")):
            if path.is_dir():
                rust_env[key_name] = str(path)
        if args.rust_bin:
            rust_bin = args.rust_bin.resolve()
            if not rust_bin.is_file():
                raise SystemExit(f"Rust executable not found: {rust_bin}")
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                           cwd=ROOT / "backend-rust", env=rust_env, check=True)
            rust_bin = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"

        logs = [(scratch / "python.log").open("w", encoding="utf-8"),
                (scratch / "rust.log").open("w", encoding="utf-8")]
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host",
                                           "127.0.0.1", "--port", str(py_port), "--lifespan", "off"],
                                          cwd=ROOT / "backend", env=py_env, stdout=logs[0], stderr=logs[0]))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=ROOT / "backend-rust", env=rust_env,
                                          stdout=logs[1], stderr=logs[1]))
        py_base, rust_base = f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rust_port}"
        wait(py_base, processes[0], scratch / "python.log")
        wait(rust_base, processes[1], scratch / "rust.log")

        cases = [
            ("buyer profile full fixture", "/api/v1/sales/analytics/buyer-profile?start_date=2026-04-01&end_date=2026-04-30", "parity-fixture"),
            ("buyer profile default current month", "/api/v1/sales/analytics/buyer-profile", "parity-fixture"),
            ("buyer profile animoshop exclusion", "/api/v1/sales/analytics/buyer-profile?start_date=2026-04-01&end_date=2026-04-30&exclude_air_fryer=true", "parity-fixture"),
            ("buyer profile tenant isolation", "/api/v1/sales/analytics/buyer-profile?start_date=2026-04-01&end_date=2026-04-30", "parity-secondary"),
            ("gender product legacy plus normalized", "/api/v1/sales/analytics/gender-product-marketplace?start_date=2026-04-01&end_date=2026-04-30&top_n=20", "parity-fixture"),
            ("gender product default current month", "/api/v1/sales/analytics/gender-product-marketplace", "parity-fixture"),
            ("gender product animoshop exclusion", "/api/v1/sales/analytics/gender-product-marketplace?start_date=2026-04-01&end_date=2026-04-30&top_n=21&exclude_air_fryer=true", "parity-fixture"),
            ("gender product top_n", "/api/v1/sales/analytics/gender-product-marketplace?start_date=2026-04-01&end_date=2026-04-30&top_n=1", "parity-fixture"),
            ("gender product tenant isolation", "/api/v1/sales/analytics/gender-product-marketplace?start_date=2026-04-01&end_date=2026-04-30", "parity-secondary"),
        ]
        failures = 0
        for label, path, company in cases:
            py_status, py_body = call(py_base, token, path, company)
            rust_status, rust_body = call(rust_base, token, path, company)
            if py_status != rust_status or canon(py_body) != canon(rust_body):
                failures += 1
                print(f"DIVERGENT {label}: Python {py_status} {py_body!r}; Rust {rust_status} {rust_body!r}")
            elif py_status == 200:
                if label == "buyer profile full fixture" and (
                    (py_body["total_sales_gender_m"], py_body["total_sales_gender_f"],
                     py_body["total_sales_gender_u"]) != (100.0, 60.0, 40.0)
                    or py_body["avg_freight_national"] != 5.67
                    or py_body["freight_share_national"] != 10.0
                ):
                    failures += 1
                    print(f"DIVERGENT expected buyer profile values: {py_body!r}")
                    continue
                if label == "buyer profile animoshop exclusion" and (
                    (py_body["total_sales_gender_m"], py_body["total_sales_gender_f"],
                     py_body["total_sales_gender_u"]) != (0.0, 0.0, 40.0)
                    or py_body["avg_freight_national"] != 1.0
                ):
                    failures += 1
                    print(f"DIVERGENT expected excluded buyer profile values: {py_body!r}")
                    continue
                if label == "gender product top_n" and (
                    len(py_body) != 1 or py_body[0]["product_name"] != "Legacy Mulher"
                    or py_body[0]["total_qty"] != 3.0
                ):
                    failures += 1
                    print(f"DIVERGENT expected top_n result: {py_body!r}")
                    continue
                if label == "gender product animoshop exclusion" and any(
                    row["product_name"] in {"AirFryer Compacta", "Fritadeira Premium"}
                    for row in py_body
                ):
                    failures += 1
                    print(f"DIVERGENT expected excluded products: {py_body!r}")
                    continue
                print(f"OK {label}: HTTP 200, body igual ({len(py_body) if isinstance(py_body, list) else 'object'})")
            else:
                print(f"OK {label}: erro igual HTTP {py_status}")

        for label, company in (("buyer profile", "parity-fixture"),
                               ("gender product", "parity-fixture")):
            path = "/api/v1/sales/analytics/" + ("buyer-profile" if label == "buyer profile" else "gender-product-marketplace")
            statuses = [call(base, None, path, company)[0] for base in (py_base, rust_base)]
            if statuses != [401, 401]:
                failures += 1
                print(f"DIVERGENT authentication {path}: {statuses}")
            else:
                print(f"OK authentication {path}: HTTP 401")

        for label, path in (
            ("buyer profile denied tenant", "/api/v1/sales/analytics/buyer-profile?start_date=2026-04-01&end_date=2026-04-30"),
            ("gender product denied tenant", "/api/v1/sales/analytics/gender-product-marketplace?start_date=2026-04-01&end_date=2026-04-30"),
        ):
            statuses = [call(base, token, path, "unknown-company")[0] for base in (py_base, rust_base)]
            if statuses != [403, 403]:
                failures += 1
                print(f"DIVERGENT company authorization {label}: {statuses}")
            else:
                print(f"OK company authorization {label}: HTTP 403")
        total = len(cases) + 4
        print(f"Result: {total - failures}/{total} parity checks matched")
        return 1 if failures else 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        for log in logs:
            log.close()
        jwks_server.shutdown()
        jwks_server.server_close()
        if started:
            subprocess.run([str(args.pg_bin / "pg_ctl.exe"), "-D", str(scratch / "data"),
                            "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
