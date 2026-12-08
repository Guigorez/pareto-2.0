"""Compare Sales analytics elasticity over isolated PostgreSQL 18 databases."""
from __future__ import annotations

import argparse
import base64
import json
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
FIXTURES = Path(__file__).with_name("fixtures")
DEFAULT_PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
DEFAULT_PG = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-sales-elasticity-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def canonical(value):
    if isinstance(value, float):
        return round(value, 8)
    if isinstance(value, list):
        return [canonical(item) for item in value]
    if isinstance(value, dict):
        return {key: canonical(item) for key, item in value.items()}
    return value


def request(base: str, token: str, path: str, company: str):
    req = urllib.request.Request(
        base + path,
        headers={"Authorization": f"Bearer {token}", "x-company-slug": company},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"null")


def wait_for_server(base: str, process: subprocess.Popen, log_path: Path) -> None:
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"server exited: {log_path.read_text(errors='replace')[-3000:]}")
        try:
            urllib.request.urlopen(base + "/health", timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"server readiness timeout: {base}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, required=True, help="Previously built pareto-sales-api executable")
    parser.add_argument("--python-bin", type=Path, default=DEFAULT_PYTHON)
    parser.add_argument("--pg-bin", type=Path, default=DEFAULT_PG, help="PostgreSQL 18 bin directory")
    args = parser.parse_args()

    if not args.rust_bin.is_file():
        parser.error(f"Rust executable not found: {args.rust_bin}")
    if not args.python_bin.is_file():
        parser.error(f"Backend Python executable not found: {args.python_bin}")
    for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (args.pg_bin / name).is_file():
            parser.error(f"PostgreSQL 18 executable not found: {args.pg_bin / name}")

    from cryptography.hazmat.primitives.asymmetric import rsa
    import jwt

    pg_port, jwks_port, python_port, rust_port = (free_port() for _ in range(4))
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
        "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class JWKSHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b"{}"
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKSHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    issuer = f"http://127.0.0.1:{jwks_port}"
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": "parity-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
        key,
        algorithm="RS256",
        headers={"kid": KID},
    )

    scratch = Path(tempfile.mkdtemp(prefix="pareto-sales-elasticity-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    failures = 0
    try:
        pg = args.pg_bin
        subprocess.run([
            str(pg / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres",
            "--auth=trust", "--encoding=UTF8", "--locale=C",
        ], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([
            str(pg / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o",
            f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "pg.log"), "start",
        ], check=True, stdout=subprocess.DEVNULL)
        pg_started = True

        urls = []
        for db_name in ("elasticity_python", "elasticity_rust"):
            subprocess.run([
                str(pg / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port),
                "-U", "postgres", db_name,
            ], check=True, stdout=subprocess.DEVNULL)
            database_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            urls.append(database_url)
            env = dict(__import__("os").environ, PGCLIENTENCODING="UTF8")
            for fixture in (FIXTURES / "sales_dashboard.sql", FIXTURES / "sales_elasticity.sql"):
                subprocess.run([
                    str(pg / "psql.exe"), database_url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture),
                ], check=True, stdout=subprocess.DEVNULL, env=env)

        common = {
            **__import__("os").environ,
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "local-sales-elasticity-parity-only",
        }
        python_env = dict(common, DATABASE_URL=urls[0], BIND_ADDR=f"127.0.0.1:{python_port}", PYTHONPATH=str(ROOT / "backend"))
        rust_env = dict(common, DATABASE_URL=urls[1], BIND_ADDR=f"127.0.0.1:{rust_port}")
        py_log = (scratch / "python.log").open("w")
        rs_log = (scratch / "rust.log").open("w")
        processes = [
            subprocess.Popen([
                str(args.python_bin), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
                "--port", str(python_port), "--lifespan", "off", "--log-level", "debug",
            ], cwd=ROOT / "backend", env=python_env, stdout=py_log, stderr=py_log),
            subprocess.Popen([str(args.rust_bin)], cwd=ROOT / "backend-rust", env=rust_env, stdout=rs_log, stderr=rs_log),
        ]
        python_base = f"http://127.0.0.1:{python_port}"
        rust_base = f"http://127.0.0.1:{rust_port}"
        wait_for_server(python_base, processes[0], scratch / "python.log")
        wait_for_server(rust_base, processes[1], scratch / "rust.log")

        endpoint = "/api/v1/sales/analytics/elasticity"
        cases = [
            ("full eight-week series includes outlier/cancelled and excludes boundaries", "parity-elasticity", endpoint + "?end_date=2026-06-03&weeks=8", 200),
            ("custom three-week period and weekly aggregation", "parity-elasticity", endpoint + "?end_date=2026-05-20&weeks=3", 200),
            ("single insufficient-data period", "parity-elasticity", endpoint + "?end_date=2026-05-10&weeks=1", 200),
            ("empty final period remains in series", "parity-elasticity", endpoint + "?end_date=2026-05-10&weeks=2", 200),
            ("zero weeks produces empty series", "parity-elasticity", endpoint + "?end_date=2026-05-20&weeks=0", 200),
            ("other tenant has isolated aggregates", "parity-elasticity-secondary", endpoint + "?end_date=2026-06-03&weeks=8", 200),
            ("company without access", "parity-no-access", endpoint + "?end_date=2026-06-03&weeks=8", 403),
        ]
        for label, company, path, expected_status in cases:
            python_result = request(python_base, token, path, company)
            rust_result = request(rust_base, token, path, company)
            equal = canonical(python_result) == canonical(rust_result)
            passed = equal and python_result[0] == expected_status
            print(f"{'PASS' if passed else 'FAIL'} {label}")
            print("  Python:", json.dumps(python_result, ensure_ascii=False, sort_keys=True))
            print("  Rust:  ", json.dumps(rust_result, ensure_ascii=False, sort_keys=True))
            if not passed:
                failures += 1
            if label.startswith("full eight-week") and python_result[0] == 200:
                series = python_result[1]["series"]
                by_week = {point["week_start"]: point for point in series}
                if len(series) != 8 or by_week.get("2026-04-20", {}).get("revenue") != 10100.0:
                    print("FAIL full-series fixture assertions: expected eight weeks and the unfiltered 10100.0 outlier week")
                    failures += 1
                elif by_week.get("2026-05-04", {}).get("orders") != 0:
                    print("FAIL full-series fixture assertion: expected the empty 2026-05-04 week")
                    failures += 1
                else:
                    print("PASS fixture assertions: full series, outlier, empty week, and date boundaries")

        print(f"Sales elasticity HTTP parity failures: {failures}")
        if failures:
            print("PYTHON LOG:", (scratch / "python.log").read_text(errors="replace")[-5000:])
            print("RUST LOG:", (scratch / "rust.log").read_text(errors="replace")[-5000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=10)
        jwks_server.shutdown()
        if pg_started:
            subprocess.run([
                str(args.pg_bin / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "fast",
            ], stdout=subprocess.DEVNULL, check=False)
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
