"""Verify how pareto-sales-api.exe serves pre-existing legacy /uploads files against disposable PostgreSQL 18."""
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
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RUST_BIN = ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "legacy-uploads-check"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def http_get(base: str, path: str, *, token: str | None = None, company: str | None = "empresa-a"):
    headers = {}
    if company is not None:
        headers["x-company-slug"] = company
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, resp.headers, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.headers, err.read()


def bootstrap_rust_db(pg_url: str) -> None:
    schema = r"""
CREATE TABLE companies (
    id integer primary key,
    slug text,
    name text,
    is_active boolean
);
CREATE TABLE "user" (
    id text primary key,
    name text,
    email text,
    role text
);
CREATE TABLE account (
    "accountId" text,
    "providerId" text,
    "userId" text
);
CREATE TABLE user_companies (
    user_id text,
    company_id integer
);
CREATE TABLE team_companies (
    company_id integer,
    team_id integer
);
CREATE TABLE team_members (
    team_id integer,
    user_id text,
    is_active boolean
);
CREATE TABLE purchase_import_operation (
    id integer primary key,
    company_id integer not null
);
CREATE TABLE purchase_operation_document (
    id serial primary key,
    operation_id integer not null,
    doc_type text not null,
    file_name text not null,
    file_url text not null,
    uploaded_at timestamp without time zone not null default timezone('UTC', now())
);

INSERT INTO companies (id, slug, name, is_active) VALUES
    (1, 'empresa-a', 'Empresa A', true),
    (2, 'empresa-b', 'Empresa B', true);

INSERT INTO "user" (id, name, email, role) VALUES
    ('member-a', 'Member A', 'member-a@example.test', 'viewer');

INSERT INTO account ("accountId", "providerId", "userId") VALUES
    ('member-a-sub', 'clerk', 'member-a');

INSERT INTO user_companies (user_id, company_id) VALUES
    ('member-a', 1);

INSERT INTO purchase_import_operation (id, company_id) VALUES
    (101, 1),
    (202, 2);

INSERT INTO purchase_operation_document (id, operation_id, doc_type, file_name, file_url) VALUES
    (1, 101, 'ci', 'commercial_invoice.pdf', '/api/v1/purchase/operations/documents/file/1771208350_commercial_invoice.pdf'),
    (2, 101, 'nf', 'NFS-e _ Emissor (Cópia 1).PDF', '/api/v1/purchase/operations/documents/file/1774023835_NFS-e _ Emissor (Cópia 1).PDF'),
    (3, 101, 'pl', 'packing_list.xlsx', '/api/v1/purchase/operations/documents/file/1774023900_packing_list.xlsx'),
    (4, 101, 'other', 'doc espaco.pdf', '/api/v1/purchase/operations/documents/file/1774023950_doc%20espaco.pdf'),
    (5, 101, 'other', 'legacy_url.pdf', '/uploads/purchase/1774023999_legacy_url.pdf'),
    (6, 202, 'ci', 'other_tenant.pdf', '/api/v1/purchase/operations/documents/file/1774024000_other_tenant.pdf');
"""
    match = re.search(r"@([^:/]+):(\d+)/([^?]+)", pg_url)
    assert match is not None, pg_url
    host, port_text, database = match.groups()
    subprocess.run(
        [
            str(PG_BIN / "psql.exe"),
            "-h",
            host,
            "-p",
            port_text,
            "-U",
            "postgres",
            "-d",
            database,
            "-v",
            "ON_ERROR_STOP=1",
            "-c",
            schema,
        ],
        check=True,
        stdout=subprocess.DEVNULL,
    )


def seed_legacy_files(runtime_dir: Path) -> dict[str, bytes]:
    products_dir = runtime_dir / "uploads" / "products"
    purchase_dir = runtime_dir / "uploads" / "purchase"
    finance_c1_dir = runtime_dir / "uploads" / "finance" / "1"
    finance_c2_dir = runtime_dir / "uploads" / "finance" / "2"
    finance_root_dir = runtime_dir / "uploads" / "finance"

    for directory in (products_dir, purchase_dir, finance_c1_dir, finance_c2_dir):
        directory.mkdir(parents=True, exist_ok=True)
    (products_dir / "legacy_sub").mkdir(parents=True, exist_ok=True)

    payloads = {
        "prod_uuid_lower": b"\x89PNG\r\n\x1a\nlegacy-uuid-lower",
        "prod_uuid_upper_hex": b"\x89PNG\r\n\x1a\nlegacy-uuid-upper-hex",
        "prod_uuid_svg": b"<svg xmlns='http://www.w3.org/2000/svg'><rect width='10' height='10'/></svg>",
        "prod_non_uuid": b"non-uuid-legacy-photo",
        "prod_upper_ext": b"upper-ext-legacy-photo",
        "prod_subfolder": b"subfolder-legacy-photo",
        "uploads_root": b"root-static-file",
        "doc_ascii": b"%PDF-1.4\n% ascii purchase doc\n%%EOF",
        "doc_spaces_accents": b"%PDF-1.4\n% spaces and accents purchase doc\n%%EOF",
        "doc_xlsx": b"PK\x03\x04legacy-xlsx-bytes",
        "doc_pct_db": b"%PDF-1.4\n% pct encoded in db\n%%EOF",
        "doc_legacy_url": b"%PDF-1.4\n% legacy /uploads/purchase url\n%%EOF",
        "doc_other_tenant": b"%PDF-1.4\n% other tenant secret\n%%EOF",
        "fin_spaces": b"%PDF-1.4\n% finance nfse spaces\n%%EOF",
        "fin_dots": b"%PDF-1.4\n% finance lisalog dots\n%%EOF",
        "fin_upper_jpg": b"\xff\xd8\xff\xe0legacy-boleto-jpg",
        "fin_flat_pre_m2": b"%PDF-1.4\n% pre-M2 flat file without company_id\n%%EOF",
        "fin_other_tenant": b"%PDF-1.4\n% other company finance doc\n%%EOF",
    }

    # uploads/products
    (products_dir / "0093572176d24bd7bbc0314fd6947a6e.png").write_bytes(payloads["prod_uuid_lower"])
    (products_dir / "abcdef0123456789ABCDEF0123456789.png").write_bytes(payloads["prod_uuid_upper_hex"])
    (products_dir / "b0a3abd45d0e4ff8887f9d0ede0db267.svg").write_bytes(payloads["prod_uuid_svg"])
    (products_dir / "produto-legado-01.png").write_bytes(payloads["prod_non_uuid"])
    (products_dir / "11111111111111111111111111111111.PNG").write_bytes(payloads["prod_upper_ext"])
    (products_dir / "legacy_sub" / "22222222222222222222222222222222.png").write_bytes(payloads["prod_subfolder"])
    (runtime_dir / "uploads" / "banner.png").write_bytes(payloads["uploads_root"])

    # uploads/purchase
    (purchase_dir / "1771208350_commercial_invoice.pdf").write_bytes(payloads["doc_ascii"])
    (purchase_dir / "1774023835_NFS-e _ Emissor (Cópia 1).PDF").write_bytes(payloads["doc_spaces_accents"])
    (purchase_dir / "1774023900_packing_list.xlsx").write_bytes(payloads["doc_xlsx"])
    (purchase_dir / "1774023950_doc espaco.pdf").write_bytes(payloads["doc_pct_db"])
    (purchase_dir / "1774023999_legacy_url.pdf").write_bytes(payloads["doc_legacy_url"])
    (purchase_dir / "1774024000_other_tenant.pdf").write_bytes(payloads["doc_other_tenant"])

    # uploads/finance
    (finance_c1_dir / "1774023835_NFS-e _ Emissor Nacional.pdf").write_bytes(payloads["fin_spaces"])
    (finance_c1_dir / "1775504294_2025.15.12 - LisaLog Faturamento - AnimoShop.pdf").write_bytes(payloads["fin_dots"])
    (finance_c1_dir / "1794499954_boleto_scan.JPG").write_bytes(payloads["fin_upper_jpg"])
    (finance_root_dir / "1771208350_ComprovanteMatricula_legacy.pdf").write_bytes(payloads["fin_flat_pre_m2"])
    (finance_c2_dir / "1794499954_other_company.pdf").write_bytes(payloads["fin_other_tenant"])

    return payloads


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--rust-bin",
        type=Path,
        default=DEFAULT_RUST_BIN,
        help="Path to pareto-sales-api.exe (default: target/debug/pareto-sales-api.exe)",
    )
    args = parser.parse_args()

    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 executable missing: {PG_BIN / exe}")

    rust_bin = args.rust_bin.resolve()
    if not rust_bin.is_file():
        raise SystemExit(f"Rust binary not found: {rust_bin}")

    pg_port = free_port()
    jwks_port = free_port()
    rust_port = free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks_body = json.dumps({
        "keys": [{
            "kty": "RSA",
            "use": "sig",
            "alg": "RS256",
            "kid": KID,
            "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
            "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
        }]
    }).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks_body)

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    scratch = Path(tempfile.mkdtemp(prefix="pareto-legacy-uploads-"))
    pg_started = False
    proc = None
    log_handle = None
    failures = 0

    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(scratch / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(scratch / "pg.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_name = "legacy_uploads_rust"
        subprocess.run(
            [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name],
            check=True,
        )
        pg_url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
        bootstrap_rust_db(pg_url)

        runtime_dir = scratch / "runtime"
        payloads = seed_legacy_files(runtime_dir)

        now = datetime.now(timezone.utc)
        token = jwt.encode(
            {"sub": "member-a-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=15)},
            key,
            algorithm="RS256",
            headers={"kid": KID},
        )

        rust_env = os.environ.copy() | {
            "DATABASE_URL": pg_url,
            "BIND_ADDR": f"127.0.0.1:{rust_port}",
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "legacy-uploads-check-only",
            "RUST_LOG": "error",
            "PARETO_PRODUCT_PHOTO_DIR": str(runtime_dir / "uploads" / "products"),
        }

        log_handle = (scratch / "rust.log").open("w", encoding="utf-8")
        proc = subprocess.Popen(
            [str(rust_bin)],
            cwd=runtime_dir,
            env=rust_env,
            stdout=log_handle,
            stderr=log_handle,
        )

        base = f"http://127.0.0.1:{rust_port}"
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if proc.poll() is not None:
                log_handle.flush()
                raise RuntimeError(f"Rust API exited early: {(scratch / 'rust.log').read_text(errors='replace')}")
            try:
                urllib.request.urlopen(base + "/health", timeout=1)
                break
            except OSError:
                time.sleep(0.2)
        else:
            raise RuntimeError("Rust API did not become ready within 30s")

        def check(
            label: str,
            path: str,
            *,
            expected_status: int,
            expected_body: bytes | None = None,
            expected_ct: str | None = None,
            token_value: str | None = token,
            company: str | None = "empresa-a",
            check_csp: bool = False,
        ) -> None:
            nonlocal failures
            status, headers, body = http_get(base, path, token=token_value, company=company)
            ok = status == expected_status
            if ok and expected_body is not None:
                ok = body == expected_body
            if ok and expected_ct is not None:
                ok = headers.get("Content-Type") == expected_ct
            if ok and check_csp:
                ok = (
                    headers.get("X-Content-Type-Options") == "nosniff"
                    and "sandbox" in (headers.get("Content-Security-Policy") or "")
                )
            tag = "OK" if ok else "FAIL"
            if not ok:
                failures += 1
            print(
                f"{tag:4s} | {label:62s} | status={status} (exp={expected_status}) | ct={headers.get('Content-Type')!r}"
            )
            if not ok:
                print(f"     body={body[:200]!r}")

        print(f"Binary: {rust_bin}")
        print(f"Runtime cwd: {runtime_dir}")
        print(f"PARETO_PRODUCT_PHOTO_DIR: {rust_env['PARETO_PRODUCT_PHOTO_DIR']}")
        print("-" * 110)

        # 1. uploads/products
        check(
            "products: legacy uuid4 hex lowercase .png",
            "/uploads/products/0093572176d24bd7bbc0314fd6947a6e.png",
            expected_status=200,
            expected_body=payloads["prod_uuid_lower"],
            expected_ct="image/png",
            check_csp=True,
        )
        check(
            "products: legacy uuid hex uppercase A-F .png",
            "/uploads/products/abcdef0123456789ABCDEF0123456789.png",
            expected_status=200,
            expected_body=payloads["prod_uuid_upper_hex"],
            expected_ct="image/png",
            check_csp=True,
        )
        check(
            "products: legacy uuid4 .svg (sandbox CSP + nosniff)",
            "/uploads/products/b0a3abd45d0e4ff8887f9d0ede0db267.svg",
            expected_status=200,
            expected_body=payloads["prod_uuid_svg"],
            expected_ct="image/svg+xml",
            check_csp=True,
        )
        check(
            "products [RISK]: non-32-hex legacy name rejected (Python=200)",
            "/uploads/products/produto-legado-01.png",
            expected_status=404,
        )
        check(
            "products [RISK]: uppercase .PNG extension rejected (Python=200)",
            "/uploads/products/11111111111111111111111111111111.PNG",
            expected_status=404,
        )
        check(
            "products [RISK]: subfolder under products rejected (Python=200)",
            "/uploads/products/legacy_sub/22222222222222222222222222222222.png",
            expected_status=404,
        )
        check(
            "uploads [RISK]: generic /uploads/ StaticFiles absent (Python=200)",
            "/uploads/banner.png",
            expected_status=404,
        )
        check(
            "products [SEC]: unauthenticated blocked",
            "/uploads/products/0093572176d24bd7bbc0314fd6947a6e.png",
            expected_status=401,
            token_value=None,
            company=None,
        )

        # 2. uploads/purchase
        check(
            "purchase: list operation 101 documents",
            "/api/v1/purchase/operations/101/documents",
            expected_status=200,
        )
        check(
            "purchase: legacy {ts}_{ascii}.pdf",
            "/api/v1/purchase/operations/documents/file/1771208350_commercial_invoice.pdf",
            expected_status=200,
            expected_body=payloads["doc_ascii"],
            expected_ct="application/pdf",
        )
        encoded_doc = urllib.parse.quote("1774023835_NFS-e _ Emissor (Cópia 1).PDF", safe="")
        check(
            "purchase: legacy spaces + accents + parens + .PDF",
            f"/api/v1/purchase/operations/documents/file/{encoded_doc}",
            expected_status=200,
            expected_body=payloads["doc_spaces_accents"],
            expected_ct="application/pdf",
        )
        check(
            "purchase: legacy non-PDF (.xlsx -> application/octet-stream)",
            "/api/v1/purchase/operations/documents/file/1774023900_packing_list.xlsx",
            expected_status=200,
            expected_body=payloads["doc_xlsx"],
            expected_ct="application/octet-stream",
        )
        check(
            "purchase [RISK]: DB file_url with %20 mismatches decoded Path",
            "/api/v1/purchase/operations/documents/file/1774023950_doc%20espaco.pdf",
            expected_status=404,
        )
        check(
            "purchase [RISK]: legacy DB file_url=/uploads/purchase/... rejected",
            "/api/v1/purchase/operations/documents/file/1774023999_legacy_url.pdf",
            expected_status=404,
        )
        check(
            "purchase [RISK]: StaticFiles /uploads/purchase/... absent",
            "/uploads/purchase/1774023999_legacy_url.pdf",
            expected_status=404,
        )
        check(
            "purchase [SEC]: cross-tenant document isolated",
            "/api/v1/purchase/operations/documents/file/1774024000_other_tenant.pdf",
            expected_status=404,
        )

        # 3. uploads/finance
        encoded_fin1 = urllib.parse.quote("1774023835_NFS-e _ Emissor Nacional.pdf", safe="")
        check(
            "finance: legacy {company_id}/{ts}_{spaces}.pdf",
            f"/api/v1/finance/uploads/1/{encoded_fin1}",
            expected_status=200,
            expected_body=payloads["fin_spaces"],
            expected_ct="application/pdf",
        )
        encoded_fin2 = urllib.parse.quote("1775504294_2025.15.12 - LisaLog Faturamento - AnimoShop.pdf", safe="")
        check(
            "finance: legacy {company_id}/{ts}_{dots_and_hyphens}.pdf",
            f"/api/v1/finance/uploads/1/{encoded_fin2}",
            expected_status=200,
            expected_body=payloads["fin_dots"],
            expected_ct="application/pdf",
        )
        check(
            "finance: legacy {company_id}/{ts}_{name}.JPG (uppercase ext)",
            "/api/v1/finance/uploads/1/1794499954_boleto_scan.JPG",
            expected_status=200,
            expected_body=payloads["fin_upper_jpg"],
            expected_ct="image/jpeg",
        )
        check(
            "finance [RISK]: pre-M2 flat file without company_id (StaticFiles)",
            "/uploads/finance/1771208350_ComprovanteMatricula_legacy.pdf",
            expected_status=404,
        )
        check(
            "finance [RISK]: pre-M2 flat file not reachable under /1/",
            "/api/v1/finance/uploads/1/1771208350_ComprovanteMatricula_legacy.pdf",
            expected_status=404,
        )
        check(
            "finance [SEC]: cross-tenant company_id=2 returns 403",
            "/api/v1/finance/uploads/2/1794499954_other_company.pdf",
            expected_status=403,
        )
        check(
            "finance [SEC]: traversal segment blocked",
            "/api/v1/finance/uploads/1/..%2F2%2F1794499954_other_company.pdf",
            expected_status=404,
        )

        print("-" * 110)
        print(f"Legacy uploads verification complete; failures={failures}")
        return int(bool(failures))
    finally:
        if proc is not None:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        if log_handle is not None:
            log_handle.close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "stop", "-m", "immediate"],
                stdout=subprocess.DEVNULL,
                check=False,
            )
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
