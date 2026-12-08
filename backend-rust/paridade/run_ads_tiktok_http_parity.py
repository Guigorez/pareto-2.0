"""Compare TikTok Ads import preview and confirmation on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import base64
import io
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
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlencode
from xml.sax.saxutils import escape

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY = "task-board-parity"
OTHER = "task-board-parity-other"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path) -> None:
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if process.poll() is not None:
            detail = log.read_text(errors="replace")[-4000:] if log.is_file() else ""
            raise RuntimeError(f"{label} saiu ({process.returncode}): {detail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} não iniciou")


def upload(
    base: str,
    token: str | None,
    filename: str,
    content: bytes,
    *,
    confirm: bool = False,
    spend_date: str | None = None,
    resolution: str | None = None,
    distinct: bool | None = None,
    preview_token: str | None = None,
    replace_policy: str | None = None,
    company: str = COMPANY,
):
    boundary = "pareto-tiktok-parity-boundary"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8") + content + f"\r\n--{boundary}--\r\n".encode("utf-8")
    headers = {
        "x-company-slug": company,
        "x-request-id": "ads-tiktok-import-parity",
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    params: dict[str, str] = {}
    if spend_date is not None:
        params["spend_date"] = spend_date
    if resolution is not None:
        params["resolution"] = resolution
    if distinct is not None:
        params["distinct"] = str(distinct).lower()
    if preview_token is not None:
        params["preview_token"] = preview_token
    if replace_policy is not None:
        params["replace_policy"] = replace_policy
    path = "/api/v1/ads/upload/tiktok" + ("" if confirm else "/preview")
    url = f"{base}{path}" + (f"?{urlencode(params)}" if params else "")
    request = urllib.request.Request(url, data=body, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        raw = error.read()
        try:
            return error.code, json.loads(raw)
        except json.JSONDecodeError:
            return error.code, {"raw": raw.decode("utf-8", errors="replace")}


def tiktok_csv_day1() -> bytes:
    return (
        "Nome do produto,ID do produto,Impulsionamento dos criativos ativo,Custo,Pedidos de SKU,Custo por pedido,Receita bruta,ROI,Moeda\n"
        "Air Fryer 12L TikTok,1738256861360391805,0,40.00,2,20.00,400.00,10.00,BRL\n"
        "Mini Air Fryer 2L,1737787665317463677,0,18.00,1,18.00,270.00,15.00,BRL\n"
        "Unmapped TikTok Item,9999999999999999999,0,12.50,0,0.00,0.00,0.00,BRL\n"
        "Total,-,0,70.50,3,23.50,670.00,9.50,BRL\n"
    ).encode("utf-8")


def tiktok_xlsx_bytes(rows: list[list[str]]) -> bytes:
    def col_name(n: int) -> str:
        out = ""
        while n:
            n, rem = divmod(n - 1, 26)
            out = chr(65 + rem) + out
        return out

    xml_rows = []
    for ri, row in enumerate(rows, 1):
        cells = []
        for ci, value in enumerate(row, 1):
            ref = f"{col_name(ci)}{ri}"
            cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(value))}</t></is></c>')
        xml_rows.append(f'<row r="{ri}">{"".join(cells)}</row>')
    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
        + "".join(xml_rows)
        + "</sheetData></worksheet>"
    )
    workbook = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
        '<sheet name="TikTokAds" sheetId="1" r:id="rId1"/></sheets></workbook>'
    )
    rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        'Target="worksheets/sheet1.xml"/></Relationships>'
    )
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", rels)
        archive.writestr("xl/worksheets/sheet1.xml", sheet)
    return out.getvalue()


def tiktok_day2_xlsx() -> bytes:
    return tiktok_xlsx_bytes([
        ["Nome do produto", "ID do produto", "Custo", "Pedidos de SKU", "Receita bruta", "ROI"],
        ["Air Fryer 12L TikTok", "1738256861360391805", "30.00", "2", "360.00", "12.00"],
        ["Mini Air Fryer 2L", "1737787665317463677", "10.00", "1", "150.00", "15.00"],
    ])


def tiktok_campaign_csv(cost: str = "45.00", rev: str = "180.00", orders: str = "1", campaign: str = "CAMP-TT-2") -> bytes:
    return (
        "Nome do produto,ID do produto,Custo,Pedidos de SKU,Receita bruta,ROI,ID da campanha\n"
        f"Air Fryer 12L TikTok,1738256861360391805,{cost},{orders},{rev},12.00,{campaign}\n"
    ).encode("utf-8")


def psql(url: str, statement: str) -> str:
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-XAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        text=True,
        encoding="utf-8",
    ).strip()


def setup_tiktok_fixture(url: str) -> None:
    psql(
        url,
        """
        UPDATE "user" SET role='admin' WHERE id='board-manager';
        UPDATE user_companies SET role='admin' WHERE user_id='board-manager' AND company_id=1;
        INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at)
        VALUES ('marketing.ads_import','marketing','ads_import',false,now(),now())
        ON CONFLICT(key) DO NOTHING;
        INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at)
        VALUES (9921,1,'ads-import-manager','Ads Import Manager','company',true,true,now(),now())
        ON CONFLICT(company_id,slug) DO NOTHING;
        INSERT INTO access_role_capabilities(role_id,capability_id,created_at)
        SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c
        WHERE r.company_id=1 AND r.slug='ads-import-manager' AND c.key='marketing.ads_import'
        ON CONFLICT DO NOTHING;
        INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
        SELECT 1,'board-manager',r.id,true,now(),now() FROM access_roles r
        WHERE r.company_id=1 AND r.slug='ads-import-manager'
        ON CONFLICT DO NOTHING;

        INSERT INTO product_profiles(company_id,product_sku,tiktok_product_id,is_hidden,is_virtual_kit,tax_credit,tags,created_at,updated_at)
        VALUES (1,'SKU-TT-1001','1738256861360391805',false,false,0,'[]',now(),now()),
               (2,'OTHER-TT-9001','9001900190019001900',false,false,0,'[]',now(),now());

        -- Legacy group mapping without ProductProfile row for Mini Air Fryer 2L
        INSERT INTO ads_product_groups(id,company_id,code,name,channel,marketplace,allocation_rule,tiktok_product_id,status,created_at,updated_at)
        VALUES (601,1,'GRP-TT-1001','Air Fryer 12L','TIKTOK','TIKTOK','equal_split','1738256861360391805','active',now(),now()),
               (602,1,'GRP-TT-MINI','Mini Air Fryer 2L','TIKTOK','TIKTOK','equal_split','1737787665317463677','active',now(),now()),
               (603,2,'GRP-TT-OTHER','Other TikTok 9001','TIKTOK','TIKTOK','equal_split','9001900190019001900','active',now(),now());
        INSERT INTO ads_product_group_items(company_id,group_id,product_sku,is_primary,created_at,updated_at)
        VALUES (1,601,'SKU-TT-1001',true,now(),now()),
               (1,602,'SKU-TT-MINI',true,now(),now()),
               (2,603,'OTHER-TT-9001',true,now(),now());

        INSERT INTO sales(id,company_id,erp_order_id,issue_date,order_hour,total_value,total_cost,
          channel,status,items_count,items,freight_value,difal_amount,real_ads_cost,synced_at)
        VALUES (9101,1,9101,'2026-12-05',10,200,50,'TIKTOK NOVOON','PAID',1,'[]',0,0,99,now()),
               (9102,1,9102,'2026-12-05',11,200,50,'TIKTOK','PAID',1,'[]',0,0,99,now()),
               (9103,1,9103,'2026-12-05',12,150,40,'SHOPEE','PAID',1,'[]',0,0,77,now()),
               (9104,2,9104,'2026-12-05',10,200,50,'TIKTOK','PAID',1,'[]',0,0,33,now()),
               (9105,1,9105,'2026-12-06',10,180,45,'TIKTOK','PAID',1,'[]',0,0,88,now()),
               (9106,1,9106,'2026-12-06',11,180,45,'TIKTOK NOVOON','PAID',1,'[]',0,0,88,now());
        INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost)
        VALUES (9101,1,'SKU-TT-1001','Air Fryer 12L',1,200,50),
               (9102,1,'SKU-TT-1001','Air Fryer 12L',1,200,50),
               (9103,1,'SKU-TT-1001','Air Fryer 12L',1,150,40),
               (9104,2,'SKU-TT-1001','Air Fryer 12L',1,200,50),
               (9105,1,'SKU-TT-1001','Air Fryer 12L',1,180,45),
               (9106,1,'SKU-TT-1001','Air Fryer 12L',1,180,45);

        INSERT INTO ad_spend(company_id,product_sku,channel,spend_date,marketplace,ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at)
        VALUES (2,'OTHER-TT-9001','TIKTOK','2026-12-04','TIKTOK','DIARIO',false,10,5,1,1,100,10,50,1,0,now(),now());
        """,
    )


def db_snapshot(url: str) -> dict:
    query = """
    SELECT jsonb_build_object(
      'spend', (SELECT coalesce(jsonb_agg(to_jsonb(s) - ARRAY['id','created_at','updated_at','ads_consolidated_at']
        ORDER BY company_id, spend_date, channel, product_sku), '[]') FROM ad_spend s),
      'batches', (SELECT coalesce(jsonb_agg(to_jsonb(b) - ARRAY['id','created_at','changes_json']
        || jsonb_build_object('changes', changes_json::jsonb) ORDER BY id), '[]') FROM ads_import_batches b),
      'contributions', (SELECT coalesce(jsonb_agg(to_jsonb(c) - ARRAY['id','batch_id','ad_spend_id','metrics_json']
        || jsonb_build_object('metrics',c.metrics_json::jsonb,'batch',b.filename,'projection',s.product_sku)
        ORDER BY c.company_id,c.spend_date,c.source_key,c.external_id), '[]')
        FROM ads_import_contributions c
        JOIN ad_spend s ON s.id=c.ad_spend_id
        LEFT JOIN ads_import_batches b ON b.id=c.batch_id),
      'audit', (SELECT coalesce(jsonb_agg(jsonb_build_object('company_id',company_id,'actor_id',actor_id,
        'action',action,'entity_type',entity_type,'label',entity_label_snapshot,
        'changes',changes_json::jsonb,'metadata',metadata_json::jsonb) ORDER BY id), '[]')
        FROM audit_events WHERE action IN ('sales.ads_file_previewed','sales.ads_csv_uploaded')),
      'sales', (SELECT coalesce(jsonb_agg(jsonb_build_array(id,company_id,real_ads_cost,ads_consolidated_at IS NOT NULL)
        ORDER BY id), '[]') FROM sales WHERE id BETWEEN 9101 AND 9106)
    )
    """
    return json.loads(psql(url, query))


def summary_core(body: dict) -> dict:
    s = body["summary"]
    keys = (
        "filename",
        "format",
        "report_type",
        "period_start",
        "period_end",
        "date_source",
        "is_multi_day",
        "date_valid",
        "can_import",
        "total_file_rows",
        "valid_data_rows",
        "matched_rows_count",
        "unmapped_rows_count",
        "aggregate_rows_count",
        "total_spent",
        "total_gmv",
        "total_impressions",
        "total_clicks",
        "total_orders",
        "has_manual_collision",
    )
    return {k: s.get(k) for k in keys}


def matches_core(body: dict) -> list[dict]:
    keys = (
        "tiktok_product_id",
        "ad_name",
        "product_sku",
        "group_id",
        "spent",
        "gmv",
        "impressions",
        "clicks",
        "orders",
        "items_sold",
        "add_to_cart",
        "category",
        "status",
        "platform_roas",
    )
    return [{k: item.get(k) for k in keys} for item in body["matches"]]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa executável Rust já compilado")
    args = parser.parse_args()
    if not PYTHON.is_file() or any(
        not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requer backend/.venv e binários do PostgreSQL 18")

    from run_ads_spend_http_parity import bootstrap

    tmp_parent = ROOT / ".tmp-vendas"
    scratch = Path(
        tempfile.mkdtemp(
            prefix="pareto-ads-tiktok-parity-",
            dir=str(tmp_parent) if tmp_parent.is_dir() else None,
        )
    )
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    os.environ.update(TASK_BOARD_COMPANY=COMPANY, TASK_BOARD_OTHER_COMPANY=OTHER)
    processes: list[subprocess.Popen] = []
    pg_started = False
    jwks_server = None
    log = None
    failures = 0

    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({
            "keys": [{
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": "ads-tiktok-parity",
                "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
            }]
        }).encode()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                if self.path == "/.well-known/jwks.json":
                    self.wfile.write(jwks)

            def log_message(self, *_args):
                pass

        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_names = ("ads_tiktok_python", "ads_tiktok_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for name, url in zip(db_names, urls):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name],
                check=True,
            )
            bootstrap(url)
            setup_tiktok_fixture(url)

        now = datetime.now(timezone.utc)
        manager_jwt = jwt.encode(
            {"sub": "board-manager-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-tiktok-parity"},
        )
        reader_jwt = jwt.encode(
            {"sub": "board-reader-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-tiktok-parity"},
        )
        other_jwt = jwt.encode(
            {"sub": "other-manager-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-tiktok-parity"},
        )

        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "ads-tiktok-parity-only",
        }
        py_env = common | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rs_env = common | {
            "DATABASE_URL": urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }
        rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
        if not args.rust_bin:
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust",
                env=rs_env,
                check=True,
            )
        if not rust_bin.is_file():
            raise SystemExit(f"Executável Rust não encontrado: {rust_bin}")

        log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(
            subprocess.Popen(
                [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
                cwd=ROOT / "backend",
                env=py_env,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        )
        processes.append(
            subprocess.Popen(
                [str(rust_bin)],
                cwd=ROOT / "backend-rust",
                env=rs_env,
                stdout=log,
                stderr=log,
            )
        )
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")

        py_base, rs_base = f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}"
        bases = (py_base, rs_base)
        py_url, rs_url = urls

        day1_name = "Product_data_2026-12-05_-_2026-12-05_-_Campaign_1878331700154385.csv"
        day1_csv = tiktok_csv_day1()
        day2_xlsx = tiktok_day2_xlsx()

        # 1. Auth & capability checks on preview and confirm
        for is_confirm in (False, True):
            kind_lbl = "confirm" if is_confirm else "preview"
            for label, tok, expected in (
                (f"{kind_lbl} sem JWT", None, 401),
                (f"{kind_lbl} sem capacidade marketing.ads_import", reader_jwt, 403),
                (f"{kind_lbl} usuário de outra empresa", other_jwt, 403),
            ):
                res = [upload(b, tok, day1_name, day1_csv, confirm=is_confirm) for b in bases]
                if [r[0] for r in res] != [expected, expected]:
                    print(f"DIVERGÊNCIA {label}: Python={res[0]} Rust={res[1]} esperado={expected}")
                    failures += 1
                else:
                    print(f"OK {label}: HTTP {expected} em ambas as APIs")

        # 2. Invalid extension (.xls), invalid spend_date (422), and missing revenue column (400)
        for label, fname, content, sd_arg, expected_code in (
            ("extensão legada .xls", "tiktok_2026-12-05.xls", b"legacy", None, 400),
            ("spend_date inválido", day1_name, day1_csv, "not-a-date", 422),
            (
                "sem coluna de receita com custo positivo",
                day1_name,
                b"Nome do produto,ID do produto,Custo,Pedidos de SKU,Coluna Extra\nAir Fryer,1738256861360391805,25.00,1,100.00\n",
                None,
                400,
            ),
        ):
            res = [upload(b, manager_jwt, fname, content, spend_date=sd_arg) for b in bases]
            if [r[0] for r in res] != [expected_code, expected_code]:
                print(f"DIVERGÊNCIA {label}: Python={res[0]} Rust={res[1]}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {expected_code} em ambas as APIs")

        # 3. Preview CSV (filename date) & XLSX (manual spend_date) + no-date & multi-day
        baseline_snaps = [db_snapshot(u) for u in urls]
        preview_cases = [
            ("preview CSV com data no nome", day1_name, day1_csv, None),
            ("preview XLSX sem data (bloqueado)", "tiktok_export.xlsx", day2_xlsx, None),
            ("preview XLSX com data manual", "tiktok_export.xlsx", day2_xlsx, "2026-12-06"),
            (
                "preview arquivo multi-dia",
                "Product_data_2026-12-05_-_2026-12-06_-_Campaign_1878331700154385.csv",
                day1_csv,
                None,
            ),
        ]
        for label, fname, content, sd in preview_cases:
            res = [upload(b, manager_jwt, fname, content, spend_date=sd) for b in bases]
            if [r[0] for r in res] != [200, 200]:
                print(f"FALHA {label}: Python={res[0]} Rust={res[1]}")
                failures += 1
                continue
            py_body, rs_body = res[0][1], res[1][1]
            if summary_core(py_body) != summary_core(rs_body):
                print(f"DIVERGÊNCIA {label} summary: Python={summary_core(py_body)} Rust={summary_core(rs_body)}")
                failures += 1
            elif matches_core(py_body) != matches_core(rs_body):
                print(f"DIVERGÊNCIA {label} matches: Python={matches_core(py_body)} Rust={matches_core(rs_body)}")
                failures += 1
            elif py_body["unmapped_products"] != rs_body["unmapped_products"]:
                print(f"DIVERGÊNCIA {label} unmapped: Python={py_body['unmapped_products']} Rust={rs_body['unmapped_products']}")
                failures += 1
            elif py_body["aggregate_rows"] != rs_body["aggregate_rows"]:
                print(f"DIVERGÊNCIA {label} aggregates: Python={py_body['aggregate_rows']} Rust={rs_body['aggregate_rows']}")
                failures += 1
            else:
                print(
                    f"OK {label}: HTTP 200, date_source={rs_body['summary']['date_source']}, "
                    f"can_import={rs_body['summary']['can_import']}, matched={rs_body['summary']['matched_rows_count']}"
                )

        # Verify previews did NOT mutate ad_spend / batches / contributions / sales
        after_preview_snaps = [db_snapshot(u) for u in urls]
        for lbl, before_s, after_s in zip(("Python", "Rust"), baseline_snaps, after_preview_snaps):
            for k in ("spend", "batches", "contributions", "sales"):
                if before_s[k] != after_s[k]:
                    print(f"FALHA preview mutou {k} em {lbl}: antes={before_s[k]} depois={after_s[k]}")
                    failures += 1
        if len(after_preview_snaps[0]["audit"]) != len(baseline_snaps[0]["audit"]) + 4 or len(after_preview_snaps[1]["audit"]) != len(baseline_snaps[1]["audit"]) + 4:
            print("FALHA auditoria de preview não registrou os 4 eventos esperados")
            failures += 1
        else:
            print("OK previews sem mutação de gastos/vendas e 4 eventos de auditoria em ambas as APIs")

        # 4. Token & reconciliation validation in Rust (and documented difference vs Python legacy upsert)
        rs_prev = upload(rs_base, manager_jwt, day1_name, day1_csv, resolution="update")
        assert rs_prev[0] == 200, rs_prev
        day1_token = rs_prev[1]["reconciliation"]["preview_token"]
        assert isinstance(day1_token, str) and len(day1_token) == 64, rs_prev[1]

        for label, tok, res_arg, expected in (
            ("confirm Rust sem token", None, "update", 409),
            ("confirm Rust token vazio", "", "update", 409),
            ("confirm Rust token inválido", "0" * 64, "update", 409),
            ("confirm Rust resolução inválida", day1_token, "invalid", 422),
        ):
            code, body = upload(
                rs_base,
                manager_jwt,
                day1_name,
                day1_csv,
                confirm=True,
                resolution=res_arg,
                preview_token=tok,
            )
            if code != expected:
                print(f"FALHA {label}: HTTP {code} ({body}) esperado={expected}")
                failures += 1
            else:
                print(f"OK {label}: HTTP {expected}")

        # 5. Rollback on audit failure in both Python and Rust
        before_rb = [db_snapshot(u) for u in urls]
        for u in urls:
            psql(
                u,
                """CREATE FUNCTION reject_tt_confirm_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                   BEGIN IF NEW.action='sales.ads_csv_uploaded' THEN RAISE EXCEPTION 'fixture rollback'; END IF;
                   RETURN NEW; END $$;
                   CREATE TRIGGER reject_tt_confirm_audit BEFORE INSERT ON audit_events
                   FOR EACH ROW EXECUTE FUNCTION reject_tt_confirm_audit();""",
            )
        try:
            py_rb = upload(py_base, manager_jwt, day1_name, day1_csv, confirm=True, replace_policy="upsert")
            rs_rb = upload(
                rs_base,
                manager_jwt,
                day1_name,
                day1_csv,
                confirm=True,
                resolution="update",
                preview_token=day1_token,
            )
            if [py_rb[0], rs_rb[0]] != [500, 500]:
                print(f"FALHA rollback auditoria: Python={py_rb} Rust={rs_rb}")
                failures += 1
            elif [db_snapshot(u) for u in urls] != before_rb:
                print("FALHA rollback deixou alterações persistidas!")
                failures += 1
            else:
                print("OK rollback atômico após falha de auditoria em Python e Rust (HTTP 500)")
        finally:
            for u in urls:
                psql(u, "DROP TRIGGER reject_tt_confirm_audit ON audit_events; DROP FUNCTION reject_tt_confirm_audit();")

        # 6. First CSV confirmation: Python (upsert) vs Rust (update + token)
        py_conf1 = upload(py_base, manager_jwt, day1_name, day1_csv, confirm=True, replace_policy="upsert")
        rs_conf1 = upload(
            rs_base,
            manager_jwt,
            day1_name,
            day1_csv,
            confirm=True,
            resolution="update",
            preview_token=day1_token,
        )
        if [py_conf1[0], rs_conf1[0]] != [200, 200]:
            print(f"FALHA confirmação CSV dia 1: Python={py_conf1} Rust={rs_conf1}")
            failures += 1
        else:
            py_b, rs_b = py_conf1[1], rs_conf1[1]
            # Python's legacy AdsUploadService echoes summary.total_spent (70.50 incl. unmapped),
            # whereas Rust reports the persisted operations total (58.00).
            assert (py_b["inserted_count"], py_b["total_spent"], py_b["total_gmv"]) == (2, 70.5, 670.0), py_b
            assert (rs_b["inserted_count"], rs_b["total_spent"], rs_b["total_gmv"]) == (2, 58.0, 670.0), rs_b
            assert isinstance(rs_b.get("batch_id"), int) and rs_b["batch_id"] > 0, rs_b
            py_snap1, rs_snap1 = db_snapshot(py_url), db_snapshot(rs_url)
            # Both must allocate real_ads_cost = 40 / 2 = 20.0 on sales 9101 & 9102 (TIKTOK NOVOON + TIKTOK),
            # leaving 9103 (SHOPEE), 9104 (company 2), and 9105/9106 (2026-12-06) untouched.
            expected_sales1 = [
                [9101, 1, 20.0, True],
                [9102, 1, 20.0, True],
                [9103, 1, 77, False],
                [9104, 2, 33, False],
                [9105, 1, 88, False],
                [9106, 1, 88, False],
            ]
            assert py_snap1["sales"] == expected_sales1 and rs_snap1["sales"] == expected_sales1, (py_snap1["sales"], rs_snap1["sales"])
            assert len(rs_snap1["batches"]) == 1 and len(rs_snap1["contributions"]) == 2, rs_snap1
            print("OK confirmação CSV dia 1: ad_spend, rateio em sales (incluindo TIKTOK NOVOON) e isolamento")

        # 7. Stale token rejection + Idempotent repeat in Rust
        stale_code, _ = upload(
            rs_base,
            manager_jwt,
            day1_name,
            day1_csv,
            confirm=True,
            resolution="update",
            preview_token=day1_token,
        )
        assert stale_code == 409, stale_code
        snap_before_rep = db_snapshot(rs_url)
        rep_prev = upload(rs_base, manager_jwt, day1_name, day1_csv, resolution="update")
        assert rep_prev[0] == 200 and rep_prev[1]["summary"]["no_changes"] is True, rep_prev
        rep_conf = upload(
            rs_base,
            manager_jwt,
            day1_name,
            day1_csv,
            confirm=True,
            resolution="update",
            preview_token=rep_prev[1]["reconciliation"]["preview_token"],
        )
        assert rep_conf[0] == 200 and rep_conf[1]["no_changes"] is True and rep_conf[1]["batch_id"] is None, rep_conf
        snap_after_rep = db_snapshot(rs_url)
        assert {k: v for k, v in snap_after_rep.items() if k != "audit"} == {k: v for k, v in snap_before_rep.items() if k != "audit"}
        print("OK token obsoleto (409) e repetição idempotente sem novo lote em Rust")

        # 8. Update of existing origin (higher metrics) in both Python & Rust
        revised_csv = day1_csv.replace(b"40.00,2,20.00,400.00", b"50.00,2,25.00,520.00")
        rs_upd_prev = upload(rs_base, manager_jwt, day1_name, revised_csv, resolution="update")
        assert rs_upd_prev[0] == 200 and rs_upd_prev[1]["summary"]["can_import"] is True, rs_upd_prev
        py_upd = upload(py_base, manager_jwt, day1_name, revised_csv, confirm=True, replace_policy="upsert")
        rs_upd = upload(
            rs_base,
            manager_jwt,
            day1_name,
            revised_csv,
            confirm=True,
            resolution="update",
            preview_token=rs_upd_prev[1]["reconciliation"]["preview_token"],
        )
        assert [py_upd[0], rs_upd[0]] == [200, 200], (py_upd, rs_upd)
        assert rs_upd[1]["updated_count"] == 1 and rs_upd[1]["updated_skus"] == ["SKU-TT-1001"], rs_upd[1]
        py_snap2, rs_snap2 = db_snapshot(py_url), db_snapshot(rs_url)
        assert py_snap2["sales"][0][2] == 25.0 and rs_snap2["sales"][0][2] == 25.0
        rev_contrib = next(c for c in rs_snap2["contributions"] if c["external_id"] == "1738256861360391805" and c["spend_date"] == "2026-12-05")
        assert rev_contrib["revision"] == 2 and rev_contrib["metrics"]["spent"] == 5000, rev_contrib
        print("OK update de origem existente: revisão=2 e rateio atualizado para R$ 25,00/pedido em ambas as APIs")

        # 9. XLSX confirmation with manual spend_date + replace mode + merge distinct & concurrent race
        rs_d2_prev = upload(rs_base, manager_jwt, "tiktok_export.xlsx", day2_xlsx, spend_date="2026-12-06", resolution="replace")
        assert rs_d2_prev[0] == 200, rs_d2_prev
        py_d2 = upload(py_base, manager_jwt, "tiktok_export.xlsx", day2_xlsx, confirm=True, spend_date="2026-12-06", replace_policy="upsert")
        rs_d2 = upload(
            rs_base,
            manager_jwt,
            "tiktok_export.xlsx",
            day2_xlsx,
            confirm=True,
            spend_date="2026-12-06",
            resolution="replace",
            preview_token=rs_d2_prev[1]["reconciliation"]["preview_token"],
        )
        assert [py_d2[0], rs_d2[0]] == [200, 200], (py_d2, rs_d2)
        assert db_snapshot(py_url)["sales"][4][2] == 15.0 and db_snapshot(rs_url)["sales"][4][2] == 15.0
        print("OK XLSX com spend_date manual e replace em ambas as APIs (rateio dia 06 = R$ 15,00)")

        # Merge distinct sources on 2026-12-06 in Rust + concurrency
        camp_csv = tiktok_campaign_csv()
        upd_cross = upload(rs_base, manager_jwt, "camp.csv", camp_csv, spend_date="2026-12-06", resolution="update")
        assert upd_cross[0] == 200 and upd_cross[1]["reconciliation"]["conflict_type"] == "cross_source", upd_cross[1]
        merge_unconfirmed = upload(rs_base, manager_jwt, "camp.csv", camp_csv, spend_date="2026-12-06", resolution="merge", distinct=False)
        assert merge_unconfirmed[0] == 200 and merge_unconfirmed[1]["reconciliation"]["conflict_type"] == "distinct_confirmation_required", merge_unconfirmed[1]
        bad_merge = upload(
            rs_base,
            manager_jwt,
            "camp.csv",
            camp_csv,
            confirm=True,
            spend_date="2026-12-06",
            resolution="merge",
            distinct=False,
            preview_token=merge_unconfirmed[1]["reconciliation"]["preview_token"],
        )
        assert bad_merge[0] == 400, bad_merge

        merge_ok = upload(rs_base, manager_jwt, "camp.csv", camp_csv, spend_date="2026-12-06", resolution="merge", distinct=True)
        assert merge_ok[0] == 200 and merge_ok[1]["summary"]["can_import"] is True, merge_ok[1]
        merge_tok = merge_ok[1]["reconciliation"]["preview_token"]
        with ThreadPoolExecutor(max_workers=2) as pool:
            race = list(
                pool.map(
                    lambda _: upload(
                        rs_base,
                        manager_jwt,
                        "camp.csv",
                        camp_csv,
                        confirm=True,
                        spend_date="2026-12-06",
                        resolution="merge",
                        distinct=True,
                        preview_token=merge_tok,
                    ),
                    range(2),
                )
            )
        assert sorted(code for code, _ in race) == [200, 409], race
        rs_snap_merged = db_snapshot(rs_url)
        merged_row = next(s for s in rs_snap_merged["spend"] if s["company_id"] == 1 and s["spend_date"] == "2026-12-06" and s["product_sku"] == "SKU-TT-1001")
        assert (merged_row["spent"], merged_row["revenue"], merged_row["ads_category"]) == (75.0, 540.0, "UNIFICADO"), merged_row
        # After merge: spent=75, orders=3 -> 75 / 3 = 25.0 across 2 matching sales (9105, 9106)
        assert rs_snap_merged["sales"][4][2] == 25.0 and rs_snap_merged["sales"][5][2] == 25.0
        print("OK merge com fontes distintas, concorrência [200, 409] e categoria UNIFICADO em Rust")

        # 10. Manual spend protection (2026-12-08) in both Python & Rust
        for u in urls:
            psql(
                u,
                """INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,
                   ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,
                   items_sold,add_to_cart,created_at,updated_at)
                   VALUES (1,601,'SKU-TT-1001','TIKTOK','2026-12-08','TIKTOK','MANUAL',false,5,5,1,1,10,2,50,1,0,now(),now()),
                          (1,601,'SKU-TT-1001','TIKTOK','2026-12-07','TIKTOK','DIARIO',false,2,2,0,0,10,2,10,0,0,now(),now());""",
            )
        before_manual = [db_snapshot(u) for u in urls]
        rs_man_prev = upload(rs_base, manager_jwt, "manual.csv", camp_csv, spend_date="2026-12-08", resolution="replace")
        assert rs_man_prev[0] == 200 and rs_man_prev[1]["summary"]["has_manual_collision"] is True and rs_man_prev[1]["summary"]["can_import"] is False
        py_man_conf = upload(py_base, manager_jwt, "manual.csv", camp_csv, confirm=True, spend_date="2026-12-08", replace_policy="upsert")
        rs_man_conf = upload(
            rs_base,
            manager_jwt,
            "manual.csv",
            camp_csv,
            confirm=True,
            spend_date="2026-12-08",
            resolution="replace",
            preview_token=rs_man_prev[1]["reconciliation"]["preview_token"],
        )
        assert [py_man_conf[0], rs_man_conf[0]] == [400, 400], (py_man_conf, rs_man_conf)
        after_manual = [db_snapshot(u) for u in urls]
        for index, (before, after) in enumerate(zip(before_manual, after_manual)):
            for key in ("spend", "batches", "contributions", "sales"):
                assert before[key] == after[key], f"Colisão manual alterou {key}! antes={before[key]} depois={after[key]}"
            expected_audits = 0 if index == 0 else 1  # Python was only asked to confirm; Rust also ran the preview.
            assert len(after["audit"]) == len(before["audit"]) + expected_audits, "Auditoria inesperada na colisão manual"
        print("OK proteção de lançamento manual (HTTP 400 e zero alterações) em Python e Rust")

        # 11. Legacy proven source preservation (2026-12-07) in Rust
        leg_prev = upload(rs_base, manager_jwt, "legacy.csv", camp_csv, spend_date="2026-12-07", resolution="merge", distinct=True)
        assert leg_prev[0] == 200 and leg_prev[1]["summary"]["can_import"] is True, leg_prev[1]
        leg_conf = upload(
            rs_base,
            manager_jwt,
            "legacy.csv",
            camp_csv,
            confirm=True,
            spend_date="2026-12-07",
            resolution="merge",
            distinct=True,
            preview_token=leg_prev[1]["reconciliation"]["preview_token"],
        )
        assert leg_conf[0] == 200, leg_conf
        leg_snap = db_snapshot(rs_url)
        leg_sources = {c["source_key"]: c["metrics"]["spent"] for c in leg_snap["contributions"] if c["spend_date"] == "2026-12-07"}
        assert leg_sources == {"TIKTOK:TIKTOK_PRODUCT:default": 200, "TIKTOK:TIKTOK_PRODUCT:CAMP-TT-2": 4500}, leg_sources
        assert [s for s in leg_snap["spend"] if s["company_id"] == 2] == [s for s in baseline_snaps[1]["spend"] if s["company_id"] == 2]
        print("OK preservação de origem legada comprovada e isolamento da empresa 2")

        print(f"Paridade TikTok Ads finalizada com {failures} falhas")
        return 1 if failures else 0
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        if log:
            log.close()
        if jwks_server:
            jwks_server.shutdown()
            jwks_server.server_close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"],
                check=False,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
