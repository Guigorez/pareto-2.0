"""Compare Python/Rust POST /api/v1/config/recalculate-taxes against isolated PostgreSQL 18 databases."""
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
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
RUST_PROJECT = ROOT / "backend-rust"
BASE_FIXTURE = Path(__file__).with_name("fixtures") / "organization_config_writes.psql"
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
KID = "pareto-recalculate-taxes-parity"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def request(base, token, company, path, method="POST", payload=None, request_id=None):
    headers = {}
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    if company is not None:
        headers["x-company-slug"] = company
    if request_id:
        headers["x-request-id"] = request_id
    data = None if payload is None else json.dumps(payload).encode()
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=10)
    except urllib.error.HTTPError as exc:
        body = exc.read()
        try:
            return exc.code, json.loads(body or b"{}")
        except json.JSONDecodeError:
            return exc.code, body.decode("utf-8", errors="replace")
    with response:
        body = response.read()
        return response.status, json.loads(body) if body else None


def wait_ready(url, process, label):
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} encerrou na inicialização, código={process.returncode}")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} não ficou pronto")


def assert_pair(bases, token, company, path, method="POST", payload=None, request_id=None):
    results = [request(base, token, company, path, method, payload, request_id) for base in bases]
    if results[0][0] != results[1][0]:
        raise AssertionError((company, method, path, results))
    return results


def build_extra_fixture_sql() -> str:
    today = date.today()
    d_0 = today.isoformat()
    d_5 = (today - timedelta(days=5)).isoformat()
    d_10 = (today - timedelta(days=10)).isoformat()
    d_20 = (today - timedelta(days=20)).isoformat()
    d_30 = (today - timedelta(days=30)).isoformat()
    d_31 = (today - timedelta(days=31)).isoformat()

    ml_comm_rules = json.dumps([
        {"minPrice": 0, "maxPrice": 78.99, "percent": 14.0, "fixedFee": 6.0, "pixSubsidyPercent": 1.0, "erpSubsidyPercent": 1.5},
        {"minPrice": 79.0, "maxPrice": None, "percent": 16.5, "fixedFee": 0.0, "pixSubsidyPercent": 0.5, "erpSubsidyPercent": 2.0},
    ])
    # Deliberately unsorted tiers and rows to verify sorting parity.
    ml_freight_rules = json.dumps({
        "priceTiers": [
            {"minPrice": 150.0, "maxPrice": None, "label": "R$150+"},
            {"minPrice": 79.0, "maxPrice": 149.99, "label": "R$79-149,99"},
        ],
        "weightRows": [
            {"minWeightKg": 5.0, "values": [32.65, 39.75]},
            {"minWeightKg": 0.0, "values": [12.35, 20.95]},
        ],
    })

    return f"""
INSERT INTO companies (id, slug, name, erp_server, erp_database, erp_user, erp_password) VALUES
 (3, 'org-empty', 'Empty tenant', 'local', 'local', 'fixture', 'fixture');
INSERT INTO user_companies (user_id, company_id, role) VALUES
 ('admin-user', 3, 'admin');

CREATE TABLE product_profiles (
  id serial PRIMARY KEY,
  company_id integer NOT NULL,
  product_sku varchar NOT NULL,
  display_name varchar,
  image_url varchar,
  weight_kg double precision,
  height_cm double precision,
  width_cm double precision,
  length_cm double precision,
  storage_cost_m2 numeric(14,2),
  units_per_pallet double precision,
  supplier_name varchar,
  supplier_moq double precision,
  supplier_lead_time integer,
  ncm varchar,
  ean varchar,
  qc_score double precision,
  qc_problems varchar,
  notes varchar,
  is_hidden boolean NOT NULL DEFAULT false,
  is_virtual_kit boolean NOT NULL DEFAULT false,
  UNIQUE(company_id, product_sku)
);

CREATE TABLE sales (
  id serial PRIMARY KEY,
  company_id integer NOT NULL,
  erp_order_id integer NOT NULL,
  issue_date date NOT NULL,
  order_hour integer,
  total_value numeric(14,2) NOT NULL DEFAULT 0,
  total_cost numeric(14,2) NOT NULL DEFAULT 0,
  channel varchar NOT NULL,
  status varchar NOT NULL,
  items_count integer NOT NULL DEFAULT 0,
  items text NOT NULL DEFAULT '[]',
  uf varchar,
  city varchar,
  gender varchar,
  freight_value numeric(14,2) NOT NULL DEFAULT 0,
  difal_amount numeric(14,2) DEFAULT 0,
  real_freight numeric(14,2),
  marketplace_order_id varchar,
  consolidated_at timestamp,
  real_ads_cost numeric(14,2),
  ads_consolidated_at timestamp,
  synced_at timestamp DEFAULT now(),
  UNIQUE(company_id, erp_order_id)
);

CREATE TABLE sale_items (
  id serial PRIMARY KEY,
  sale_id integer NOT NULL REFERENCES sales(id),
  company_id integer NOT NULL,
  code varchar,
  name varchar,
  quantity double precision NOT NULL DEFAULT 0,
  price numeric(14,2) NOT NULL DEFAULT 0,
  cost numeric(14,4) NOT NULL DEFAULT 0,
  real_commission numeric(14,2),
  consolidated_at timestamp,
  consolidation_upload_id integer,
  UNIQUE(sale_id, code)
);

-- Company 1 configs
INSERT INTO app_config (company_id, key, value, description) VALUES
 (1, 'marketplace_ML_commission_rules', '{ml_comm_rules}', 'ML commission rules'),
 (1, 'marketplace_ML_freight_rules', '{ml_freight_rules}', 'ML freight rules'),
 (1, 'marketplace_ML_freight', '10.0', 'ML fallback freight'),
 (1, 'marketplace_SHOPEE_commission', '18.0', 'Shopee commission'),
 (1, 'marketplace_SHOPEE_erp_subsidy', '2.0', 'Shopee ERP subsidy'),
 (1, 'marketplace_SHOPEE_freight', '7.5', 'Shopee freight'),
 (1, 'marketplace_AMAZON_commission', '13.0', 'Amazon commission'),
 (1, 'marketplace_AMAZON_freight', '11.0', 'Amazon freight'),
 (1, 'marketplace_TIKTOK_commission', '10.0', 'TikTok commission'),
 (1, 'marketplace_TIKTOK_freight', '6.0', 'TikTok freight'),
 (1, 'tax_percent', '8.5', 'Global tax'),
 (1, 'state_PE_difal', '5.0', 'PE DIFAL'),
 -- Company 2 (Empresa B) configs that MUST remain untouched
 (2, 'commission_percent', '19.5', 'Empresa B commission'),
 (2, 'freight_percent', '9.5', 'Empresa B freight');

-- Product profiles for Company 1 and Company 2
INSERT INTO product_profiles (company_id, product_sku, weight_kg, length_cm, width_cm, height_cm) VALUES
 (1, 'SKU-HEAVY', 1.2, 50.0, 40.0, 30.0),
 (1, 'SKU-LIGHT', 0.8, 10.0, 10.0, 10.0),
 (2, 'SKU-HEAVY', 25.0, 100.0, 100.0, 100.0);

-- Sales for Company 1 (valid + excluded) and Company 2 (isolation) and Company 3 (only excluded/old)
INSERT INTO sales (id, company_id, erp_order_id, issue_date, total_value, channel, status, uf, real_freight) VALUES
 (1, 1, 1001, '{d_0}',  300.00, 'MERCADO LIVRE',     'paid',      'SP', NULL),
 (2, 1, 1002, '{d_5}',  200.00, 'SHOPEE ANIMO SHOP', 'delivered', 'PE', 18.50),
 (3, 1, 1003, '{d_10}', 150.00, 'SHOPEE ANIMO SHOP', 'approved',  'RJ', NULL),
 (4, 1, 1004, '{d_20}', 100.00, 'AMAZON',            'completed', 'PE', NULL),
 (5, 1, 1005, '{d_30}',  20.00, 'TIKTOK SHOP',       'paid',      'MG', 2.00),
 (6, 1, 1006, '{d_0}',  999.00, 'MERCADO LIVRE',     'CANCELADO', 'SP', NULL),
 (7, 1, 1007, '{d_0}',  500.00, 'SHOPEE ANIMO SHOP', 'REFUNDED',  'PE', NULL),
 (8, 1, 1008, '{d_0}',    0.00, 'AMAZON',            'paid',      'SP', NULL),
 (9, 1, 1009, '{d_31}', 800.00, 'MERCADO LIVRE',     'paid',      'SP', NULL),
 (10, 2, 2001, '{d_0}', 5000.00, 'MERCADO LIVRE',    'paid',      'PE', 100.00),
 (11, 3, 3001, '{d_0}', 400.00, 'MERCADO LIVRE',     'CANCELED',  'SP', NULL),
 (12, 3, 3002, '{d_31}', 400.00, 'MERCADO LIVRE',    'paid',      'SP', NULL);

INSERT INTO sale_items (sale_id, company_id, code, name, quantity, price, real_commission) VALUES
 (1, 1, 'SKU-HEAVY', 'Heavy Item', 1, 200.00, NULL),
 (1, 1, 'SKU-LIGHT', 'Light Item', 2,  50.00, NULL),
 (2, 1, 'SKU-NOWEIGHT', 'Consolidated Shopee', 2, 100.00, 31.00),
 (3, 1, 'SKU-NOWEIGHT', 'Estimated Shopee', 1, 150.00, NULL),
 -- Sale 4 intentionally has no sale_items rows (fallback path)
 (5, 1, 'SKU-NOWEIGHT', 'TikTok Small', 1, 20.00, NULL),
 (6, 1, 'SKU-HEAVY', 'Canceled Item', 1, 999.00, NULL),
 (10, 2, 'SKU-HEAVY', 'Company B Item', 1, 5000.00, 100.00);
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa um executável Rust já compilado")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or RUST_PROJECT / "target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Executável Rust não encontrado: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(
            ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
            cwd=RUST_PROJECT,
            check=True,
        )
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 não encontrado: {PG_BIN / exe}")
    if not PYTHON.is_file():
        raise SystemExit(f"Python do backend não encontrado: {PYTHON}")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    other_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": b64(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                    "e": b64(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()
    jwks_port, pg_port = free_port(), free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"

    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *_args):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JWKS)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temp = Path(tempfile.mkdtemp(prefix="pareto-recalc-taxes-parity-"))
    processes = []
    pg_started = False
    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(temp / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(temp / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(temp / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        extra_sql_path = temp / "extra_fixture.sql"
        extra_sql_path.write_text(build_extra_fixture_sql(), encoding="utf-8")

        db_urls = []
        for db in ("recalc_python", "recalc_rust"):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", db],
                check=True,
            )
            url = f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            for sql_file in (BASE_FIXTURE, extra_sql_path):
                subprocess.run(
                    [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-v", "ON_ERROR_STOP=1", "-f", str(sql_file)],
                    check=True,
                    stdout=subprocess.DEVNULL,
                )
            db_urls.append(url)

        now = datetime.now(timezone.utc)
        subjects = ("admin-sub", "config-team-sub", "config-denied-sub", "config-legacy-admin-sub")
        tokens = {
            subject: jwt.encode(
                {"sub": subject, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for subject in subjects
        }
        bad_token = jwt.encode(
            {"sub": "admin-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            other_key,
            algorithm="RS256",
            headers={"kid": KID},
        )

        ports = (free_port(), free_port())
        for runtime, db_url, http_port in zip(("python", "rust"), db_urls, ports):
            env = os.environ.copy() | {
                "DATABASE_URL": db_url,
                "CLERK_ISSUER": issuer,
                "CLERK_JWKS_URL": f"{issuer}/.well-known/jwks.json",
                "ENV": "test",
                "SECRET_KEY": "local-recalc-taxes-parity-only",
                "BIND_ADDR": f"127.0.0.1:{http_port}",
            }
            if runtime == "python":
                env["PYTHONPATH"] = str(ROOT / "backend")
                cmd = [
                    str(PYTHON),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(http_port),
                    "--lifespan",
                    "off",
                ]
                cwd = ROOT / "backend"
            else:
                cmd, cwd = [str(rust_bin)], RUST_PROJECT
            with (temp / f"{runtime}.log").open("w", encoding="utf-8") as log:
                process = subprocess.Popen(cmd, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
            processes.append(process)
            wait_ready(f"http://127.0.0.1:{http_port}/health", process, runtime)

        bases = [f"http://127.0.0.1:{value}" for value in ports]
        path = "/api/v1/config/recalculate-taxes"

        # 1. 401 unauthenticated / invalid token
        unauth = assert_pair(bases, None, "org-directory", path, "POST")
        assert unauth[0][0] == 401, unauth
        invalid_sig = assert_pair(bases, bad_token, "org-directory", path, "POST")
        assert invalid_sig[0][0] == 401, invalid_sig

        # 2. 403 denied / legacy admin without config.manage
        denied = assert_pair(bases, tokens["config-denied-sub"], "org-directory", path, "POST")
        assert denied[0][0] == 403, denied
        legacy_denied = assert_pair(bases, tokens["config-legacy-admin-sub"], "org-directory", path, "POST")
        assert legacy_denied[0][0] == 403, legacy_denied

        # 3. 400 when no valid sales in last 30 days (Company 3: org-empty)
        empty_res = assert_pair(bases, tokens["admin-sub"], "org-empty", path, "POST", request_id="recalc-empty-30d")
        assert empty_res[0][0] == 400, empty_res
        assert empty_res[0][1] == empty_res[1][1], empty_res

        # 4. Rollback on audit failure before first valid write
        failed_res = assert_pair(bases, tokens["admin-sub"], "org-directory", path, "POST", request_id="force-audit-failure")
        assert failed_res[0][0] == 500, failed_res
        cfg_after_fail = assert_pair(bases, tokens["admin-sub"], "org-directory", "/api/v1/config/", "GET")
        assert cfg_after_fail[0][0] == 200
        keys_after_fail = {item["key"] for item in cfg_after_fail[0][1]}
        assert "commission_percent" not in keys_after_fail and "freight_percent" not in keys_after_fail, keys_after_fail

        # 5. First recalculation by a team-scoped config.manage user returns both percentages.
        first_res = assert_pair(bases, tokens["config-team-sub"], "org-directory", path, "POST", request_id="recalc-first-run")
        assert first_res[0][0] == 200, first_res
        assert first_res[0][1] == first_res[1][1], f"JSON divergente no 1o recalculo: {first_res}"
        body1 = first_res[0][1]
        assert body1["success"] is True, body1
        assert body1["freight_percent"] > 0, body1
        assert "TIKTOK SHOP" in body1["weights"] and body1["weights"]["TIKTOK SHOP"] == 2.6, body1

        # 6. Idempotent repeat by a superuser keeps the stored commission and freight unchanged.
        second_res = assert_pair(bases, tokens["admin-sub"], "org-directory", path, "POST", request_id="recalc-second-run")
        assert second_res[0][0] == 200, second_res
        assert second_res[0][1] == second_res[1][1] == body1, (second_res, body1)

        # 7. Verify Empresa B (company 2) remained intact via HTTP
        company_b = assert_pair(bases, tokens["admin-sub"], "org-directory-other", "/api/v1/config/", "GET")
        assert company_b[0][0] == 200
        b_map = {item["key"]: item for item in company_b[0][1]}
        assert b_map["commission_percent"]["value"] == "19.5", b_map
        assert b_map["freight_percent"]["value"] == "9.5", b_map
        assert b_map["existing_setting"]["value"] == "tenant-two", b_map

        # 8. Direct PostgreSQL verification of app_config and audit_events across both DBs
        snapshots = []
        for url in db_urls:
            psql = [str(PG_BIN / "psql.exe"), url, "-X", "-P", "pager=off", "-At", "-F", "|", "-c"]
            app_cfg = subprocess.check_output(
                psql + ["SELECT company_id||'|'||key||'|'||value||'|'||coalesce(description,'<null>') FROM app_config ORDER BY company_id,key"],
                text=True,
            ).splitlines()
            audits = json.loads(
                subprocess.check_output(
                    psql + [
                        "SELECT COALESCE(json_agg(json_build_object("
                        "'company_id',company_id,'actor_type',actor_type,'actor_id',actor_id,"
                        "'actor_name_snapshot',actor_name_snapshot,'action',action,"
                        "'entity_type',entity_type,'entity_id',entity_id,"
                        "'entity_label_snapshot',entity_label_snapshot,'outcome',outcome,"
                        "'changes',changes_json::jsonb,'metadata',metadata_json::jsonb,"
                        "'source_client',source_client,'request_id',request_id"
                        ") ORDER BY id),'[]'::json) FROM audit_events WHERE action='configuration.taxes_recalculated'"
                    ],
                    text=True,
                )
            )
            snapshots.append((app_cfg, audits))

        if snapshots[0] != snapshots[1]:
            print("Snapshot Python:", json.dumps(snapshots[0], ensure_ascii=False, indent=2))
            print("Snapshot Rust:", json.dumps(snapshots[1], ensure_ascii=False, indent=2))
            raise AssertionError("Dados persistidos ou auditoria divergentes entre Python e Rust")

        audits = snapshots[0][1]
        assert len(audits) == 2, audits
        assert audits[0]["changes"]["commission_percent"]["before"] is None
        assert audits[0]["changes"]["commission_percent"]["after"] is not None
        assert audits[1]["changes"]["commission_percent"]["before"] == audits[1]["changes"]["commission_percent"]["after"]
        assert audits[1]["changes"]["freight_percent"]["before"] == audits[1]["changes"]["freight_percent"]["after"]
        # The Python endpoint's temporary SQLModel session autoflushes the
        # commission insert on the following lookup, but drops the final
        # freight write. Keep the Rust parity contract explicit until the
        # Python transaction behavior is corrected in its own scope.
        assert not any(line.startswith("1|freight_percent|") for line in snapshots[0][0]), snapshots[0][0]
        assert audits[0]["changes"]["freight_percent"]["before"] is None
        assert audits[0]["changes"]["freight_percent"]["after"] is None
        assert audits[1]["changes"]["freight_percent"]["before"] is None
        assert audits[1]["changes"]["freight_percent"]["after"] is None
        assert audits[0]["metadata"]["source"] == "weighted_sales_30_days"
        assert audits[0]["metadata"]["weights"] == body1["weights"]
        # Ensure TIKTOK SHOP (2.6% <= 5%) is NOT in description while >5% channels ARE
        comm_row = next(line for line in snapshots[0][0] if line.startswith("1|commission_percent|"))
        assert "TIKTOK" not in comm_row, comm_row
        assert "SHOPEE 45.5%" in comm_row and "MERCADO LIVRE 39.0%" in comm_row and "AMAZON 13.0%" in comm_row, comm_row

        print(f"OK resposta JSON idêntica: {json.dumps(body1, ensure_ascii=False)}")
        print("OK 401/403 (sem token, assinatura inválida, usuário comum, admin legado) + 200 (team config.manage, superuser) + 400 (sem vendas válidas nos últimos 30 dias)")
        print("OK rollback em falha de auditoria, repetição idempotente, isolamento da empresa B intacta e persistência/auditoria idênticas no PostgreSQL 18")
        print("OK Python calcula freight_percent na resposta, mas não o persiste nem o inclui no snapshot de auditoria; Rust espelha esse efeito observado")
        return 0
    finally:
        for process in processes:
            process.terminate()
        for process in processes:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)
        jwks_server.shutdown()
        jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(temp / "data"), "-m", "immediate", "stop"],
                stdout=subprocess.DEVNULL,
            )
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
