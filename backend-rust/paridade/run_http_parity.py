"""Run the sales dashboard parity fixture against local Python and Rust servers."""
from __future__ import annotations

import base64
import argparse
import json
import os
import subprocess
import sys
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
FIXTURE = Path(__file__).with_name("fixtures") / "sales_dashboard.json"
COMPARE = Path(__file__).with_name("compare.py")
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
DEFAULT_DATABASE_URL = "postgresql://postgres@127.0.0.1:56439/pareto_sales_parity"
COMPANY = "parity-fixture"
KID = "pareto-dashboard-parity"


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def local_jwks(private_key: rsa.RSAPrivateKey) -> dict:
    public = private_key.public_key().public_numbers()
    modulus = public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")
    exponent = public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")
    return {
        "keys": [{
            "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
            "n": b64url(modulus), "e": b64url(exponent),
        }]
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--python-only", action="store_true",
        help="check fixture expectations against Python without launching Rust",
    )
    parser.add_argument("--database-url", default=os.getenv("PARETO_PARITY_DATABASE_URL", DEFAULT_DATABASE_URL))
    parser.add_argument("--python-port", type=int, default=8787)
    parser.add_argument("--rust-port", type=int, default=8788)
    parser.add_argument("--jwks-port", type=int, default=18790)
    args = parser.parse_args()
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {PYTHON}")
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(local_jwks(key)).encode("utf-8")
    issuer = f"http://127.0.0.1:{args.jwks_port}"
    jwks_url = f"{issuer}/.well-known/jwks.json"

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

    jwks_server = ThreadingHTTPServer(("127.0.0.1", args.jwks_port), JwksHandler)
    jwks_thread = threading.Thread(target=jwks_server.serve_forever, daemon=True)
    jwks_thread.start()
    with urllib.request.urlopen(jwks_url, timeout=5) as response:
        published_jwks = json.load(response)
    published_kids = [key.get("kid") for key in published_jwks.get("keys", [])]
    if KID not in published_kids:
        raise RuntimeError(f"JWKS local publicou kids inesperados: {published_kids!r}")
    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {"sub": "parity-sub", "iss": issuer, "iat": now,
         "exp": now + timedelta(minutes=30)},
        key,
        algorithm="RS256",
        headers={"kid": KID},
    )

    common = os.environ.copy()
    common.update({
        "DATABASE_URL": args.database_url,
        "CLERK_ISSUER": issuer,
        "CLERK_JWKS_URL": jwks_url,
        "ENV": "test",
        "SECRET_KEY": "local-dashboard-parity-only",
        "PARETO_PARITY_BEARER": token,
        "PARETO_PARITY_COMPANY": COMPANY,
    })
    os.environ.update({
        "PARETO_PARITY_BEARER": token,
        "PARETO_PARITY_COMPANY": COMPANY,
    })
    python_env = common.copy()
    python_env["BIND_ADDR"] = f"127.0.0.1:{args.python_port}"
    python_env["PYTHONPATH"] = str(ROOT / "backend")
    rust_env = common.copy()
    rust_env["BIND_ADDR"] = f"127.0.0.1:{args.rust_port}"
    cargo_home = ROOT / ".cargo-vendas"
    rustup_home = ROOT / ".rustup-vendas"
    if cargo_home.is_dir():
        rust_env["CARGO_HOME"] = str(cargo_home)
    if rustup_home.is_dir():
        rust_env["RUSTUP_HOME"] = str(rustup_home)

    python_process = rust_process = None
    try:
        python_process = subprocess.Popen(
            [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
             "--port", str(args.python_port), "--lifespan", "off"],
            cwd=ROOT / "backend", env=python_env,
        )
        if not args.python_only:
            rust_process = subprocess.Popen(
                ["cargo", "run", "--locked", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust", env=rust_env,
            )
        servers = [(f"http://127.0.0.1:{args.python_port}/health", python_process, "Python")]
        if rust_process is not None:
            servers.append((f"http://127.0.0.1:{args.rust_port}/health", rust_process, "Rust"))
        for url, process, label in servers:
            deadline = time.monotonic() + 90
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"servidor {label} encerrou antes de ficar pronto")
                try:
                    with urllib.request.urlopen(url, timeout=2):
                        break
                except (OSError, urllib.error.URLError):
                    time.sleep(0.25)
            else:
                raise RuntimeError(f"servidor {label} não ficou pronto em 90 segundos")

        if args.python_only:
            from compare import _assertions, request

            cases = json.loads(FIXTURE.read_text(encoding="utf-8"))
            failures = 0
            for case in cases:
                response = request(f"http://127.0.0.1:{args.python_port}", case)
                issues = []
                if response["status"] != case["expected_status"]:
                    issues.append(f"status={response['status']}")
                issues.extend(_assertions(response["body"], case, "Python"))
                if issues:
                    failures += 1
                    print(f"DIVERGENTE Python {case['name']}: {'; '.join(issues)}")
                else:
                    print(f"Python OK {case['name']}")
            print(f"Python: {len(cases)-failures}/{len(cases)} expectativas aprovadas")
            return 1 if failures else 0

        result = subprocess.run(
            [str(PYTHON), str(COMPARE), str(FIXTURE), "--python", f"http://127.0.0.1:{args.python_port}",
             "--rust", f"http://127.0.0.1:{args.rust_port}"],
            cwd=ROOT, env=common, check=False,
        )
        return result.returncode
    finally:
        for process in (rust_process, python_process):
            if process is not None and process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=8)
                except subprocess.TimeoutExpired:
                    process.kill()
        jwks_server.shutdown()
        jwks_server.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
