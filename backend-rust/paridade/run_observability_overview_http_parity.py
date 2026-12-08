"""Run isolated HTTP parity checks for GET /api/v1/observability/overview.

Requires PostgreSQL 18 in the standard Windows install path, backend/.venv,
and a Rust toolchain. Uses two disposable PostgreSQL 18 databases and local
JWT/JWKS servers.
"""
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

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa


ROOT = Path(__file__).resolve().parents[2]
RUST_PROJECT = ROOT / "backend-rust"
FIXTURE = Path(__file__).with_name("fixtures") / "observability_overview.psql"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-observability-parity"
PRIMARY_COMPANY = "org-directory"
SECONDARY_COMPANY = "org-directory-other"

EXTRA_SQL = """
INSERT INTO "user" (id, email, name)
VALUES ('c1-admin-user', 'c1-admin@example.invalid', 'Company 1 Only Admin');
INSERT INTO account ("accountId", "providerId", "userId")
VALUES ('c1-admin-sub', 'clerk', 'c1-admin-user');
INSERT INTO user_companies (user_id, company_id, role)
VALUES ('c1-admin-user', 1, 'admin');
"""


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def jwks_for(key: rsa.RSAPrivateKey) -> dict:
    public = key.public_key().public_numbers()
    return {
        "keys": [
            {
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": KID,
                "n": b64url(public.n.to_bytes((public.n.bit_length() + 7) // 8, "big")),
                "e": b64url(public.e.to_bytes((public.e.bit_length() + 7) // 8, "big")),
            }
        ]
    }


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(
    base: str,
    path: str,
    token: str | None = None,
    company: str | None = None,
    method: str = "GET",
    payload: dict | None = None,
):
    headers: dict[str, str] = {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    raw = None if payload is None else json.dumps(payload).encode()
    if raw is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{base}{path}", method=method, data=raw, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as error:
        raw_err = error.read()
        try:
            parsed = json.loads(raw_err) if raw_err else None
        except json.JSONDecodeError:
            parsed = raw_err.decode("utf-8", errors="replace")
        return error.code, parsed
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url: str, process: subprocess.Popen, label: str) -> None:
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} exited during startup, code={process.returncode}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except (OSError, urllib.error.URLError):
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not become ready within 300s")


def parse_utc_iso(value: str) -> datetime:
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    assert dt.tzinfo is not None, f"timestamp missing timezone: {value}"
    assert dt.utcoffset() == timedelta(0), f"timestamp not UTC: {value}"
    return dt


def assert_empty_overview(payload: dict, runtime: str, company: str) -> None:
    expected_keys = {
        "generated_at",
        "window_seconds",
        "sample_limit_per_route",
        "scope",
        "storage",
        "sampled_requests",
        "sampled_errors",
        "sampled_client_errors",
        "routes",
    }
    assert set(payload.keys()) == expected_keys, (runtime, company, payload.keys())
    parse_utc_iso(payload["generated_at"])
    assert payload["window_seconds"] == 900, (runtime, company, payload)
    assert payload["sample_limit_per_route"] == 60, (runtime, company, payload)
    assert payload["scope"] == "active_company", (runtime, company, payload)
    assert payload["storage"] == "process_local_memory", (runtime, company, payload)
    assert payload["sampled_requests"] == 0, (runtime, company, payload)
    assert payload["sampled_errors"] == 0, (runtime, company, payload)
    assert payload["sampled_client_errors"] == 0, (runtime, company, payload)
    assert payload["routes"] == [], (runtime, company, payload)


def assert_route_shape_and_order(routes: list[dict], runtime: str, started_at: datetime) -> None:
    expected_keys = {
        "method",
        "path",
        "samples",
        "errors",
        "client_errors",
        "error_rate",
        "p50_ms",
        "p95_ms",
        "last_status",
        "last_seen",
    }
    sort_keys = []
    for route in routes:
        assert set(route.keys()) == expected_keys, (runtime, route.keys())
        assert isinstance(route["p50_ms"], (int, float)) and route["p50_ms"] >= 0.0, (runtime, route)
        assert isinstance(route["p95_ms"], (int, float)) and route["p95_ms"] >= route["p50_ms"], (runtime, route)
        last_seen = parse_utc_iso(route["last_seen"])
        assert last_seen >= started_at - timedelta(seconds=5), (runtime, route, started_at)
        sort_keys.append((route["p95_ms"] or 0.0, route["errors"]))
    assert sort_keys == sorted(sort_keys, reverse=True), (runtime, sort_keys)


def assert_snapshots_match(py_body: dict, rs_body: dict, company: str, started_at: datetime) -> None:
    for field in (
        "window_seconds",
        "sample_limit_per_route",
        "scope",
        "storage",
        "sampled_requests",
        "sampled_errors",
        "sampled_client_errors",
    ):
        assert py_body[field] == rs_body[field], (company, field, py_body[field], rs_body[field])

    parse_utc_iso(py_body["generated_at"])
    parse_utc_iso(rs_body["generated_at"])
    assert_route_shape_and_order(py_body["routes"], "python", started_at)
    assert_route_shape_and_order(rs_body["routes"], "rust", started_at)

    # FastAPI mounts these routers below /api/v1 and exposes route templates
    # relative to their sub-router. Axum reports the full matched path. Map
    # only the known Python mount-relative templates before comparing.
    python_mount_paths = {
        "/overview": "/api/v1/organization/overview",
        "/functions": "/api/v1/organization/functions",
        "/roles": "/api/v1/organization/roles",
        "/me": "/api/v1/members/me",
    }
    py_map = {
        (r["method"], python_mount_paths.get(r["path"], r["path"])): r
        for r in py_body["routes"]
    }
    rs_map = {(r["method"], r["path"]): r for r in rs_body["routes"]}
    assert py_map.keys() == rs_map.keys(), (company, py_map.keys(), rs_map.keys())
    for key in py_map:
        for field in ("samples", "errors", "client_errors", "error_rate", "last_status"):
            assert py_map[key][field] == rs_map[key][field], (
                company,
                key,
                field,
                py_map[key][field],
                rs_map[key][field],
            )

        # These values are process-local measurements. Assert their contracts
        # independently; Python/Rust request duration, scheduling, and clock
        # samples are not expected to be numerically equal.
        for runtime, route in (("python", py_map[key]), ("rust", rs_map[key])):
            assert route["p50_ms"] is None or route["p50_ms"] >= 0.0, (runtime, key, route)
            assert route["p95_ms"] is None or route["p95_ms"] >= 0.0, (runtime, key, route)
            if route["p50_ms"] is not None and route["p95_ms"] is not None:
                assert route["p95_ms"] >= route["p50_ms"], (runtime, key, route)
            last_seen = parse_utc_iso(route["last_seen"])
            assert started_at - timedelta(seconds=5) <= last_seen <= datetime.now(timezone.utc) + timedelta(seconds=5), (
                runtime,
                key,
                route["last_seen"],
            )


def run_parity_checks(bases: tuple[str, str], tokens: dict[str, str]) -> None:
    overview_path = "/api/v1/observability/overview"
    started_at = datetime.now(timezone.utc)

    # 1. Auth errors (401 and 403) before any valid traffic
    for runtime, base in zip(("python", "rust"), bases):
        st_missing, _ = request(base, overview_path, token=None, company=PRIMARY_COMPANY)
        assert st_missing == 401, (runtime, st_missing)

        st_bad_tok, _ = request(base, overview_path, token="not-a-valid-jwt", company=PRIMARY_COMPANY)
        assert st_bad_tok == 401, (runtime, st_bad_tok)

        st_bad_iss, _ = request(base, overview_path, token=tokens["wrong_issuer"], company=PRIMARY_COMPANY)
        assert st_bad_iss == 401, (runtime, st_bad_iss)

        st_common, _ = request(base, overview_path, token=tokens["common"], company=PRIMARY_COMPANY)
        assert st_common == 403, (runtime, st_common)

        st_wrong_co, _ = request(base, overview_path, token=tokens["c1_admin"], company=SECONDARY_COMPANY)
        assert st_wrong_co == 403, (runtime, st_wrong_co)

        st_unknown_co, _ = request(base, overview_path, token=tokens["admin"], company="missing-company")
        assert st_unknown_co == 403, (runtime, st_unknown_co)

        st_oauth, _ = request(base, overview_path, token=tokens["oauth"], company=PRIMARY_COMPANY)
        assert st_oauth == 403, (runtime, st_oauth)
    print("OK 401/403 authorization parity on GET /api/v1/observability/overview")

    # 2. Initial empty snapshots on both companies (and verify 401/403 + overview calls were not recorded)
    for runtime, base in zip(("python", "rust"), bases):
        for company in (PRIMARY_COMPANY, SECONDARY_COMPANY):
            status, body = request(base, overview_path, token=tokens["admin"], company=company)
            assert status == 200, (runtime, company, status, body)
            assert_empty_overview(body, runtime, company)
    print("OK initial empty snapshot parity on both companies (overview/401/403 excluded)")

    # 3. Generate identical traffic on Python and Rust
    for runtime, base in zip(("python", "rust"), bases):
        # Non-/api/ and /api/v1/health routes must not appear in company metrics
        assert request(base, "/")[0] == 200
        assert request(base, "/health")[0] == 200
        assert request(base, "/api/v1/health", token=tokens["admin"], company=PRIMARY_COMPANY)[0] == 200

        # Company 1 traffic
        assert request(base, "/api/v1/organization/overview", tokens["admin"], PRIMARY_COMPANY)[0] == 200
        assert request(base, "/api/v1/organization/overview", tokens["admin"], PRIMARY_COMPANY)[0] == 200
        assert request(base, "/api/v1/organization/functions", tokens["admin"], PRIMARY_COMPANY)[0] == 200
        assert request(base, "/api/v1/organization/functions", tokens["common"], PRIMARY_COMPANY)[0] == 403
        assert (
            request(
                base,
                "/api/v1/organization/functions",
                tokens["admin"],
                PRIMARY_COMPANY,
                method="POST",
                payload={"slug": f"obs-test-{runtime}", "name": "Obs Test"},
            )[0]
            == 201
        )
        assert request(base, "/api/v1/members/me", tokens["common"], PRIMARY_COMPANY)[0] == 200

        # Route normalization cases (404s so both engines exercise normalize_path)
        assert request(base, "/api/v1/nonexistent-num/12345", tokens["admin"], PRIMARY_COMPANY)[0] == 404
        assert request(base, "/api/v1/nonexistent-num/67890", tokens["admin"], PRIMARY_COMPANY)[0] == 404
        assert request(base, "/api/v1/nonexistent-email/alice@example.com/roles", tokens["admin"], PRIMARY_COMPANY)[0] == 404
        assert request(base, "/api/v1/nonexistent-uuid/550e8400-e29b-41d4-a716-446655440000/detail", tokens["admin"], PRIMARY_COMPANY)[0] == 404
        assert request(base, "/api/v1/nonexistent-long/abcdefghijklmnopqrstuvwxyz123456", tokens["admin"], PRIMARY_COMPANY)[0] == 404
        assert request(base, "/api/v1/nonexistent-qs/99?foo=bar&baz=1", tokens["admin"], PRIMARY_COMPANY)[0] == 404

        # Unauthorized probe against Company 2 must NOT be attributed to Company 2
        assert request(base, "/api/v1/organization/functions", tokens["c1_admin"], SECONDARY_COMPANY)[0] == 403

        # Company 2 traffic
        assert request(base, "/api/v1/organization/roles", tokens["admin"], SECONDARY_COMPANY)[0] == 200
        assert request(base, "/api/v1/organization/roles", tokens["common"], SECONDARY_COMPANY)[0] == 403
        assert request(base, "/api/v1/members/me", tokens["admin"], SECONDARY_COMPANY)[0] == 200
    print("OK generated mixed authenticated traffic across both companies")

    # 4. Snapshot parity and strict company isolation
    py_c1_st, py_c1 = request(bases[0], overview_path, tokens["admin"], PRIMARY_COMPANY)
    rs_c1_st, rs_c1 = request(bases[1], overview_path, tokens["admin"], PRIMARY_COMPANY)
    assert py_c1_st == 200 and rs_c1_st == 200, (py_c1_st, rs_c1_st)
    assert_snapshots_match(py_c1, rs_c1, PRIMARY_COMPANY, started_at)

    expected_c1_routes = {
        ("GET", "/api/v1/organization/overview"): (2, 0, 0, 200),
        ("GET", "/api/v1/organization/functions"): (2, 0, 1, 403),
        ("POST", "/api/v1/organization/functions"): (1, 0, 0, 201),
        ("GET", "/api/v1/members/me"): (1, 0, 0, 200),
        ("GET", "/api/v1/nonexistent-num/{id}"): (2, 0, 2, 404),
        ("GET", "/api/v1/nonexistent-email/{id}/roles"): (1, 0, 1, 404),
        ("GET", "/api/v1/nonexistent-uuid/{id}/detail"): (1, 0, 1, 404),
        ("GET", "/api/v1/nonexistent-long/{id}"): (1, 0, 1, 404),
        ("GET", "/api/v1/nonexistent-qs/{id}"): (1, 0, 1, 404),
    }
    assert rs_c1["sampled_requests"] == 12, rs_c1
    assert rs_c1["sampled_errors"] == 0, rs_c1
    assert rs_c1["sampled_client_errors"] == 7, rs_c1
    c1_map = {(r["method"], r["path"]): r for r in rs_c1["routes"]}
    assert set(c1_map.keys()) == set(expected_c1_routes.keys()), c1_map.keys()
    for key, (samples, errors, client_errors, last_status) in expected_c1_routes.items():
        r = c1_map[key]
        assert (r["samples"], r["errors"], r["client_errors"], r["last_status"]) == (
            samples,
            errors,
            client_errors,
            last_status,
        ), (key, r)
    assert ("GET", "/api/v1/organization/roles") not in c1_map
    assert ("GET", "/api/v1/observability/overview") not in c1_map
    assert ("GET", "/health") not in c1_map
    assert ("GET", "/api/v1/health") not in c1_map
    print("OK Company 1 counts, status codes, route normalization and exclusions parity")

    py_c2_st, py_c2 = request(bases[0], overview_path, tokens["admin"], SECONDARY_COMPANY)
    rs_c2_st, rs_c2 = request(bases[1], overview_path, tokens["admin"], SECONDARY_COMPANY)
    assert py_c2_st == 200 and rs_c2_st == 200, (py_c2_st, rs_c2_st)
    assert_snapshots_match(py_c2, rs_c2, SECONDARY_COMPANY, started_at)

    expected_c2_routes = {
        ("GET", "/api/v1/organization/roles"): (2, 0, 1, 403),
        ("GET", "/api/v1/members/me"): (1, 0, 0, 200),
    }
    assert rs_c2["sampled_requests"] == 3, rs_c2
    assert rs_c2["sampled_errors"] == 0, rs_c2
    assert rs_c2["sampled_client_errors"] == 1, rs_c2
    c2_map = {(r["method"], r["path"]): r for r in rs_c2["routes"]}
    assert set(c2_map.keys()) == set(expected_c2_routes.keys()), c2_map.keys()
    for key, (samples, errors, client_errors, last_status) in expected_c2_routes.items():
        r = c2_map[key]
        assert (r["samples"], r["errors"], r["client_errors"], r["last_status"]) == (
            samples,
            errors,
            client_errors,
            last_status,
        ), (key, r)
    assert ("GET", "/api/v1/organization/functions") not in c2_map
    assert ("GET", "/api/v1/organization/overview") not in c2_map
    assert ("GET", "/api/v1/observability/overview") not in c2_map
    print("OK Company 2 isolation and unauthorized probe exclusion parity")

    # 5. Re-fetching overview does not self-record
    for runtime, base in zip(("python", "rust"), bases):
        st2, body2 = request(base, overview_path, tokens["admin"], SECONDARY_COMPANY)
        assert st2 == 200 and body2["sampled_requests"] == 3, (runtime, st2, body2)
    print("OK repeated overview calls do not self-record")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST_PROJECT / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(
            ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
            cwd=RUST_PROJECT,
            check=True,
        )

    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 not found: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Backend Python not found: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps(jwks_for(key)).encode()
    jwks_port, pg_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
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

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    temp_dir = Path(tempfile.mkdtemp(prefix="pareto-observability-parity-"))
    processes: list[subprocess.Popen] = []
    pg_started = False
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(temp_dir / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(temp_dir / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(temp_dir / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_urls = []
        for db_name in ("obs_parity_python", "obs_parity_rust"):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db_name],
                check=True,
            )
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
            subprocess.run(
                [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-v", "ON_ERROR_STOP=1", "-f", str(FIXTURE)],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            subprocess.run(
                [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-v", "ON_ERROR_STOP=1", "-c", EXTRA_SQL],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        tokens = {
            "admin": jwt.encode(
                {"sub": "admin-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            ),
            "common": jwt.encode(
                {"sub": "common-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            ),
            "c1_admin": jwt.encode(
                {"sub": "c1-admin-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            ),
            "wrong_issuer": jwt.encode(
                {"sub": "admin-sub", "iss": "https://untrusted.invalid", "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            ),
            "oauth": jwt.encode(
                {
                    "sub": "admin-sub",
                    "iss": issuer,
                    "iat": now,
                    "exp": now + timedelta(minutes=30),
                    "client_id": "mcp-client",
                    "scope": "pareto:read",
                },
                key,
                algorithm="RS256",
                headers={"kid": KID},
            ),
        }

        base_env = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": jwks_url,
            "ENV": "test",
            "SECRET_KEY": "local-observability-parity-only",
        }
        py_env = base_env | {
            "DATABASE_URL": db_urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rs_env = base_env | {
            "DATABASE_URL": db_urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }

        with (temp_dir / "python.log").open("w", encoding="utf-8") as py_log:
            processes.append(
                subprocess.Popen(
                    [
                        str(PYTHON),
                        "-m",
                        "uvicorn",
                        "app.main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        str(py_port),
                        "--lifespan",
                        "off",
                    ],
                    cwd=ROOT / "backend",
                    env=py_env,
                    stdout=py_log,
                    stderr=subprocess.STDOUT,
                )
            )
        with (temp_dir / "rust.log").open("w", encoding="utf-8") as rs_log:
            processes.append(
                subprocess.Popen(
                    [str(rust_bin)],
                    cwd=RUST_PROJECT,
                    env=rs_env,
                    stdout=rs_log,
                    stderr=subprocess.STDOUT,
                )
            )

        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        run_parity_checks(bases, tokens)
        print("Observability overview HTTP parity passed 100%")
        return 0
    finally:
        for proc in processes:
            if proc.poll() is None:
                proc.terminate()
        for proc in processes:
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(temp_dir / "data"), "stop", "-m", "immediate"],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        jwks_server.shutdown()
        shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
