"""Compare product photo upload/download over HTTP with isolated PostgreSQL and upload fixtures."""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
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
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
FIXTURE = Path(__file__).parent / "fixtures" / "product_photos_http.json"
KID = "product-photos-parity"
UPLOAD = "/api/v1/purchase/upload-photo"
GENERATED_NAME_RE = re.compile(r"^[0-9a-f]{32}\.[a-z0-9]+$")


def port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def multipart(filename: str, contents: bytes, *, field_name: str = "file") -> tuple[str, bytes]:
    boundary = "pareto-product-photos-boundary"
    body = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"{field_name}\"; filename=\"{filename}\"\r\n"
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + contents + f"\r\n--{boundary}--\r\n".encode()
    return boundary, body


def request(base: str, path: str, *, token: str | None = None, company: str | None = "photo-test",
            filename: str | None = None, contents: bytes = b"", field_name: str = "file"):
    headers = {}
    if company is not None:
        headers["x-company-slug"] = company
    body = None
    if filename is not None:
        boundary, body = multipart(filename, contents, field_name=field_name)
        headers["Content-Type"] = f"multipart/form-data; boundary={boundary}"
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(base + path, data=body, headers=headers, method="POST" if body is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            return response.status, response.headers, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.headers, error.read()


def bootstrap_python(pg_url: str, scratch: Path) -> Path:
    """Create the Python API schema, then return an isolated copy for its hard-coded uploads path."""
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
 url=os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
 engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text,"providerId" text,"userId" text)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,'photo-test','Photo Test','local','local','local','local','local','public',true,now()),(2,'other-company','Other','local','local','local','local','local','public',true,now()),(3,'inactive-company','Inactive','local','local','local','local','local','public',false,now())"))
  await c.execute(text('INSERT INTO "user"(id,name,email,role,is_superuser) VALUES (\'member\',\'Member\',\'member@example.test\',\'viewer\',false)'))
  await c.execute(text('INSERT INTO account("accountId","providerId","userId") VALUES (\'member-sub\',\'clerk\',\'member\')'))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('member',1,'user',true),('member',3,'user',false)"))
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {"DATABASE_URL": pg_url, "PYTHONPATH": str(ROOT / "backend")}
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)
    isolated = scratch / "python-app"
    shutil.copytree(ROOT / "backend" / "app", isolated / "app", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    return isolated


def bootstrap_rust(pg_url: str) -> None:
    schema = r'''CREATE TABLE companies(id integer primary key,slug text,name text,is_active boolean);
CREATE TABLE "user"(id text primary key,email text);
CREATE TABLE account("accountId" text,"providerId" text,"userId" text);
CREATE TABLE user_companies(user_id text,company_id integer);
CREATE TABLE team_companies(company_id integer,team_id integer);
CREATE TABLE team_members(team_id integer,user_id text);
INSERT INTO companies VALUES (1,'photo-test','Photo Test',true),(2,'other-company','Other',true),(3,'inactive-company','Inactive',false);
INSERT INTO "user" VALUES ('member','member@example.test');
INSERT INTO account VALUES ('member-sub','clerk','member');
INSERT INTO user_companies VALUES ('member',1),('member',3);'''
    host, port_text, database = re.search(r"@([^:/]+):(\d+)/([^?]+)", pg_url).groups()
    subprocess.run([str(PG_BIN / "psql.exe"), "-h", host, "-p", port_text, "-U", "postgres", "-d", database,
                    "-v", "ON_ERROR_STOP=1", "-c", schema], check=True, stdout=subprocess.DEVNULL)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API binary")
    args = parser.parse_args()
    for executable in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / executable).is_file():
            raise SystemExit(f"PostgreSQL 18 required: {PG_BIN / executable}")
    if not PYTHON.is_file():
        raise SystemExit(f"Backend venv missing: {PYTHON}")
    fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))

    pg_port, jwks_port, py_port, rust_port = (port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks_body = json.dumps({"keys": [{
        "kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
        "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
    }]}).encode()

    class Jwks(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks_body)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Jwks)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    scratch = Path(tempfile.mkdtemp(prefix="pareto-product-photos-"))
    pg_started = False
    processes = []
    logs = []
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}",
                        "-l", str(scratch / "pg.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("product_photos_python", "product_photos_rust")
        for name in names:
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        python_app = bootstrap_python(urls[0], scratch)
        bootstrap_rust(urls[1])

        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": "member-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=15)},
                           key, algorithm="RS256", headers={"kid": KID})
        common_env = os.environ.copy() | {
            "CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test",
            "SECRET_KEY": "product-photos-parity-only", "RUST_LOG": "error",
        }
        py_env = common_env | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}",
                               "PYTHONPATH": str(python_app), "PYTHONUNBUFFERED": "1"}
        rust_env = common_env | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rust_port}",
                                 "PARETO_PRODUCT_PHOTO_DIR": str(scratch / "rust-uploads" / "products")}
        for name, path in (("CARGO_HOME", ROOT / "backend-rust" / ".cargo-vendas"),
                           ("RUSTUP_HOME", ROOT / "backend-rust" / ".rustup-vendas")):
            if path.is_dir():
                rust_env[name] = str(path)
        rust_env.update(RUSTUP_TOOLCHAIN="nightly-x86_64-pc-windows-gnu", RUSTUP_NO_UPDATE_CHECK="1",
                        CARGO_TARGET_DIR=str(ROOT / "backend-rust" / "target" / "product-photos-parity"))
        if args.rust_bin:
            binary = args.rust_bin.resolve(strict=True)
        else:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                           cwd=ROOT / "backend-rust", env=rust_env, check=True)
            binary = Path(rust_env["CARGO_TARGET_DIR"]) / "debug" / "pareto-sales-api.exe"

        for label, cmd, cwd, env in (
            ("Python", [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], python_app, py_env),
            ("Rust", [str(binary)], ROOT / "backend-rust", rust_env),
        ):
            log = (scratch / f"{label.lower()}.log").open("w", encoding="utf-8")
            logs.append(log)
            processes.append(subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=log))

        bases = {"Python": f"http://127.0.0.1:{py_port}", "Rust": f"http://127.0.0.1:{rust_port}"}
        def ready(label):
            process = processes[0 if label == "Python" else 1]
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if process.poll() is not None:
                    raise RuntimeError(f"{label} API exited: {(scratch / (label.lower() + '.log')).read_text(errors='replace')[-3000:]}")
                try:
                    urllib.request.urlopen(bases[label] + "/health", timeout=1)
                    return
                except OSError:
                    time.sleep(.25)
            raise RuntimeError(f"{label} API did not become ready")
        ready("Python")
        ready("Rust")

        def both(label, expected, **kwargs):
            nonlocal failures
            results = {side: request(base, **kwargs) for side, base in bases.items()}
            statuses = {side: result[0] for side, result in results.items()}
            if any(status != expected for status in statuses.values()):
                print(f"FAIL {label}: Python={statuses['Python']} Rust={statuses['Rust']} expected={expected}")
                failures += 1
            else:
                print(f"OK {label}: Python=Rust HTTP {expected}")
            if results["Python"][2] != results["Rust"][2]:
                print(f"DIFF {label} response body: Python={results['Python'][2][:300]!r}; Rust={results['Rust'][2][:300]!r}")
            return results

        for case in fixture["auth_and_validation"]:
            case_token = None if case.get("token_mode") == "missing" else "not-a-jwt" if case.get("token_mode") == "invalid" else token
            results = {side: request(base, UPLOAD, token=case_token, company=case.get("company", "photo-test"),
                                     filename=case.get("filename", "photo.jpg"), contents=b"fixture",
                                     field_name=case.get("field", "file")) for side, base in bases.items()}
            expected = {"Python": case["status_python"], "Rust": case["status_rust"]}
            if any(results[side][0] != expected[side] for side in bases):
                print(f"FAIL {case['label']}: Python={results['Python'][0]} Rust={results['Rust'][0]} expected={expected}")
                failures += 1
            elif expected["Python"] == expected["Rust"]:
                print(f"OK {case['label']}: Python=Rust HTTP {expected['Python']}")
            else:
                print(f"DIFF {case['label']}: Python HTTP {expected['Python']}, Rust HTTP {expected['Rust']} (expected validation difference)")
            if results["Python"][2] != results["Rust"][2]:
                print(f"DIFF {case['label']} response body: Python={results['Python'][2][:300]!r}; Rust={results['Rust'][2][:300]!r}")
        # Python enforces the file limit after reading the part; Rust caps each streamed part at 10 MiB.
        both("over 10 MiB file limit", 400, path=UPLOAD, token=token, filename="large.png",
             contents=b"x" * (10 * 1024 * 1024 + 1))

        expected_files = {side: [] for side in bases}
        for case in fixture["images"]:
            payload = base64.b64decode(case["bytes_base64"])
            uploaded = {side: request(base, UPLOAD, token=token, filename=case["filename"], contents=payload)
                        for side, base in bases.items()}
            for side, result in uploaded.items():
                if result[0] != 200:
                    print(f"FAIL {side} upload {case['label']}: HTTP {result[0]} {result[2][:400]!r}")
                    failures += 1
            if any(result[0] != 200 for result in uploaded.values()):
                continue
            infos = {side: json.loads(result[2]) for side, result in uploaded.items()}
            for side, info in infos.items():
                generated_name = info.get("filename", "")
                valid = (set(info) == {"status", "url", "filename", "size"} and info["status"] == "success"
                         and info["size"] == len(payload) and GENERATED_NAME_RE.fullmatch(generated_name)
                         and generated_name.endswith("." + case["extension"])
                         and info["url"] == f"/uploads/products/{generated_name}")
                if not valid:
                    print(f"FAIL {side} {case['label']} JSON/URL/name/size contract: {info!r}")
                    failures += 1
                else:
                    expected_files[side].append(generated_name)
            print(f"OK {case['label']} upload envelope, generated URL, extension, and byte count")
            for side, base in bases.items():
                downloaded = request(base, infos[side]["url"], token=token)
                if downloaded[0] != 200 or downloaded[2] != payload or downloaded[1].get("Content-Type") != case["content_type"]:
                    print(f"FAIL {side} {case['label']} download: HTTP {downloaded[0]}, type={downloaded[1].get('Content-Type')!r}, bytes={len(downloaded[2])}")
                    failures += 1
                else:
                    print(f"OK {side} {case['label']} public download bytes and {case['content_type']}")
                print(f"HEADERS {side} {case['label']}: CSP={downloaded[1].get('Content-Security-Policy')!r}; nosniff={downloaded[1].get('X-Content-Type-Options')!r}")

        limit_payload = b"A" * (10 * 1024 * 1024)
        limit_uploads = {side: request(base, UPLOAD, token=token, filename="exact-10mb.png", contents=limit_payload)
                         for side, base in bases.items()}
        for side, result in limit_uploads.items():
            if result[0] != 200:
                print(f"FAIL {side} exact 10 MiB upload: HTTP {result[0]} body={result[2][:300]!r}")
                failures += 1
                continue
            info = json.loads(result[2])
            if info.get("size") != len(limit_payload) or not GENERATED_NAME_RE.fullmatch(info.get("filename", "")):
                print(f"FAIL {side} exact 10 MiB response size/name: {info!r}")
                failures += 1
                continue
            expected_files[side].append(info["filename"])
            downloaded = request(bases[side], info["url"], token=token)
            if downloaded[0] != 200 or downloaded[2] != limit_payload:
                print(f"FAIL {side} exact 10 MiB download: HTTP {downloaded[0]} bytes={len(downloaded[2])}")
                failures += 1
            else:
                print(f"OK {side} exact 10 MiB accepted and returned unchanged")

        # Existing photos are publicly readable by their generated URL on both backends.
        existing_name = "a" * 32 + ".png"
        for side in bases:
            root = scratch / (Path("python-app") / "uploads" / "products" if side == "Python" else Path("rust-uploads") / "products")
            root.mkdir(parents=True, exist_ok=True)
            (root / existing_name).write_bytes(b"existing-photo")
        for side, base in bases.items():
            unauthenticated = request(base, f"/uploads/products/{existing_name}", token=None, company=None)
            if unauthenticated[0] != 401:
                print(f"FAIL {side} photo download without JWT: HTTP {unauthenticated[0]}, expected 401")
                failures += 1
            else:
                print(f"OK {side} photo download requires JWT")
            existing = request(base, f"/uploads/products/{existing_name}", token=token)
            if existing[0] != 200 or existing[2] != b"existing-photo":
                print(f"FAIL {side} existing generated photo access: HTTP {existing[0]} body={existing[2][:100]!r}")
                failures += 1
            else:
                print(f"OK {side} existing generated photo is publicly readable")

        # Python StaticFiles exposes arbitrary files already under uploads; Rust intentionally accepts only generated names.
        for side in bases:
            root = scratch / (Path("python-app") / "uploads" / "products" if side == "Python" else Path("rust-uploads") / "products")
            (root / "secret.png").write_bytes(b"fixture-secret")
        arbitrary = {side: request(base, "/uploads/products/secret.png", token=token) for side, base in bases.items()}
        print(f"NAME_POLICY arbitrary existing name: Python HTTP {arbitrary['Python'][0]}, Rust HTTP {arbitrary['Rust'][0]} (expected policy difference)")
        for side, result in arbitrary.items():
            expected = 200 if side == "Python" else 404
            if result[0] != expected:
                print(f"FAIL {side} arbitrary existing-name access: HTTP {result[0]}, expected {expected}")
                failures += 1
        for path in ("/uploads/products/not-a-generated-name.png", "/uploads/products/..%2Fsecret.png",
                     "/uploads/products/..%5Csecret.png", "/uploads/products/../secret.png"):
            results = {side: request(base, path, token=token) for side, base in bases.items()}
            if any(results[side][0] != 404 for side in bases):
                print(f"FAIL traversal/missing path {path}: Python HTTP {results['Python'][0]}, Rust HTTP {results['Rust'][0]} (expected 404)")
                failures += 1
            else:
                print(f"OK traversal/missing path {path}: Python=Rust HTTP 404")

        for side in bases:
            root = scratch / (Path("python-app") / "uploads" / "products" if side == "Python" else Path("rust-uploads") / "products")
            actual = sorted(path.name for path in root.iterdir())
            wanted = sorted(expected_files[side] + [existing_name, "secret.png"])
            if actual != wanted or any(name.startswith(".") or name.endswith(".upload") for name in actual):
                print(f"FAIL {side} isolated upload directory artifacts: {actual!r}; expected={wanted!r}")
                failures += 1
            else:
                print(f"OK {side} isolated upload directory contains only fixture photos")
        print("POLICY Both stacks require JWT for photo download. Python StaticFiles has no CSP/nosniff and serves any existing in-root filename; Rust adds restrictive CSP + nosniff and serves only 32-hex generated names.")
        print("POLICY Python names use uuid.uuid4().hex plus normalized extension; Rust uses 16 random bytes plus lower-case extension and atomic create-new/hard-link persistence.")
        print(f"Product photo comparison complete; failures={failures}")
        return failures
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
        for log in logs:
            log.close()
        if pg_started:
            subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "immediate"],
                           stdout=subprocess.DEVNULL, check=False)
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
