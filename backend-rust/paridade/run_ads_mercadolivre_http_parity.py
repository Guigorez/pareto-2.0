"""Compare Mercado Livre Ads preview and upload confirmation on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import io
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import zipfile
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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_ads_spend_http_parity import bootstrap  # noqa: E402


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(data: bytes) -> str:
    import base64

    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path) -> None:
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if process.poll() is not None:
            details = log.read_text(errors="replace")[-4000:] if log.is_file() else ""
            raise RuntimeError(f"{label} exited ({process.returncode}): {details}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} did not start in time")


def psql(url: str, statement: str) -> str:
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-XAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        text=True,
        encoding="utf-8",
    ).strip()


def upload_ml(
    base: str,
    token: str | None,
    filename: str,
    content: bytes,
    *,
    confirm: bool = False,
    spend_date: str | None = None,
    replace_policy: str | None = None,
    company: str = COMPANY,
):
    boundary = "pareto-ml-ads-parity-boundary"
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        "Content-Type: application/octet-stream\r\n\r\n"
    ).encode() + content + f"\r\n--{boundary}--\r\n".encode()
    headers = {
        "x-company-slug": company,
        "x-request-id": "ads-ml-import-parity",
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"

    params: dict[str, str] = {}
    if spend_date is not None:
        params["spend_date"] = spend_date
    if confirm and replace_policy is not None:
        params["replace_policy"] = replace_policy

    path = "/api/v1/ads/upload/mercadolivre" + ("" if confirm else "/preview")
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
            return error.code, raw.decode("utf-8", errors="replace")


def sample_ml_csv() -> bytes:
    return (
        "\ufeff,,,,,,,,,,,\n"
        ",Confira em detalhes o desempenho dos seus anúncios patrocinados,,,,,,,,,,\n"
        ",Publicidade,,,,,Informações do relatório de publicidade,,,,,\n"
        ",,,,,,Período,,,,,23 novembro 2026 - 23 novembro 2026 \n"
        '"     CPC \n     (Custo por clique)",,,"É o custo médio de cada clique recebido no seu anúncio patrocinado."\n'
        'Desde,Até,Campanha,Título do anúncio patrocinado,Código do anúncio,Status,Impressões,Cliques,"Receita\n(Moeda local)","Investimento\n(Moeda local)",ACOS,ROAS,Vendas diretas,Vendas indiretas,"Vendas por publicidade\n(Diretas + Indiretas)","Receita por vendas diretas\n(Moeda Local)",Receita por vendas indiretas\n'
        '23-nov-2026,23-nov-2026,Campanha A,"Air Fryer 4,5l Preta 127v",MLB6465613092,Ativo,17966,27,0,"4,59",-,-,0,0,0,0,0\n'
        "23-nov-2026,23-nov-2026,Campanha A,Air Fryer 8l Desativada,MLB4534204107,Desativada,0,0,0,0,-,-,0,0,0,0,0\n"
        '23-nov-2026,23-nov-2026,Campanha A,Fritadeira Air Fryer 2.5L,MLB7844770118,Ativo,86181,106,"198,90","19,08",9.59,10.43,1,0,1,"198,90",0\n'
        '23-nov-2026,23-nov-2026,Campanha B,Mini Air Fryer 2l 220v,MLB4524560579,Ativo,89840,146,"1265,20","27,25",2.15,46.43,8,0,8,"1265,20",0\n'
        '23-nov-2026,23-nov-2026,Campanha B,Mini Air Fryer 2l 127v,MLB4519108927,Ativo,35863,31,"347,80","6,59",1.89,52.78,2,0,2,"347,80",0\n'
        '23-nov-2026,23-nov-2026,,Total,-,Ativo,229850,310,"1811,90","57,51",-,-,11,0,11,"1811,90",0\n'
    ).encode("utf-8")


def semicolon_csv_no_date() -> bytes:
    return (
        "Glossário;Texto, com, muitas, vírgulas, para, testar, fallback, de, delimitador\n"
        "Campanha;Título do anúncio patrocinado;Código do anúncio;Status;Impressões;Cliques;Receita (Moeda local);Investimento (Moeda local);Vendas por publicidade\n"
        "Teste Manual;Air Fryer 2.5L;MLB-7844770118;Ativo;1000;20;198,90;19,08;1\n"
    ).encode("utf-8")


def build_xlsx(sheets: list[list[list[str]]]) -> bytes:
    def col_name(n: int) -> str:
        out = ""
        while n:
            n, rem = divmod(n - 1, 26)
            out = chr(65 + rem) + out
        return out

    out = io.BytesIO()
    rels_entries = []
    wb_sheets = []
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        for idx, rows in enumerate(sheets, start=1):
            xml_rows = []
            for ri, row in enumerate(rows, 1):
                cells = []
                for ci, value in enumerate(row, 1):
                    ref = f"{col_name(ci)}{ri}"
                    cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(value))}</t></is></c>')
                xml_rows.append(f'<row r="{ri}">{"".join(cells)}</row>')
            sheet_xml = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
                + "".join(xml_rows)
                + "</sheetData></worksheet>"
            )
            archive.writestr(f"xl/worksheets/sheet{idx}.xml", sheet_xml)
            wb_sheets.append(f'<sheet name="Sheet{idx}" sheetId="{idx}" r:id="rId{idx}"/>')
            rels_entries.append(
                f'<Relationship Id="rId{idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
                f'Target="worksheets/sheet{idx}.xml"/>'
            )

        workbook = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
            + "".join(wb_sheets)
            + "</sheets></workbook>"
        )
        rels = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(rels_entries)
            + "</Relationships>"
        )
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", rels)
    return out.getvalue()


def multisheet_xlsx_updated() -> bytes:
    return build_xlsx([
        [
            ["Publicidade", "Informações do relatório de publicidade"],
            ["Tipo de relatório", "Relatório de anúncios"],
            ["Período", "23 novembro 2026 - 23 novembro 2026"],
        ],
        [
            [
                "Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio",
                "Status", "Impressões", "Cliques", "Receita\n(Moeda local)",
                "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)",
            ],
            [
                "23-nov-2026", "23-nov-2026", "Campanha A", "Air Fryer 2.5L",
                "MLB7844770118", "Ativo", "95000", "140", "397.80", "28.50", "2",
            ],
        ],
        [["Glossário", "Tabela auxiliar sem cabeçalho"]],
    ])


def multiday_xlsx() -> bytes:
    return build_xlsx([[
        ["Período", "01 novembro 2026 - 23 novembro 2026"],
        [
            "Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio",
            "Status", "Impressões", "Cliques", "Receita (Moeda local)",
            "Investimento (Moeda local)", "Vendas por publicidade",
        ],
        ["01-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1000", "20", "198.9", "19.08", "1"],
    ]])


def difference_paths(left, right, path="$", limit=12):
    if isinstance(left, dict) and isinstance(right, dict):
        paths = []
        for key in sorted(set(left) | set(right)):
            if key not in left or key not in right:
                paths.append(f"{path}.{key}")
            else:
                paths.extend(difference_paths(left[key], right[key], f"{path}.{key}", limit - len(paths)))
            if len(paths) >= limit:
                break
        return paths
    if isinstance(left, list) and isinstance(right, list):
        paths = []
        if len(left) != len(right):
            paths.append(f"{path}.length({len(left)}!={len(right)})")
        for index, (a, b) in enumerate(zip(left, right)):
            paths.extend(difference_paths(a, b, f"{path}[{index}]", limit - len(paths)))
            if len(paths) >= limit:
                break
        return paths
    return [] if left == right else [f"{path}({left!r}!={right!r})"]


def db_snapshot(url: str) -> dict:
    query = """
    SELECT jsonb_build_object(
      'spend', (
        SELECT coalesce(jsonb_agg(to_jsonb(s) - ARRAY['id','ads_group_id','created_at','updated_at','ads_consolidated_at']
          ORDER BY company_id, spend_date, channel, product_sku), '[]')
        FROM ad_spend s
      ),
      'groups', (
        SELECT coalesce(jsonb_agg(to_jsonb(g) - ARRAY['id','created_at','updated_at']
          ORDER BY company_id, channel, code), '[]')
        FROM ads_product_groups g
      ),
      'group_items', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'company_id', i.company_id,
            'group_code', g.code,
            'product_sku', i.product_sku,
            'is_primary', i.is_primary,
            'allocation_weight', i.allocation_weight
          ) ORDER BY i.company_id, g.code, i.product_sku), '[]')
        FROM ads_product_group_items i
        JOIN ads_product_groups g ON g.id = i.group_id
      ),
      'sales', (
        SELECT coalesce(jsonb_agg(jsonb_build_array(id, company_id, real_ads_cost, ads_consolidated_at IS NOT NULL)
          ORDER BY id), '[]')
        FROM sales WHERE id IN (9101, 9102, 9103)
      ),
      'audit', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
            'company_id', company_id,
            'actor_id', actor_id,
            'action', action,
            'entity_type', entity_type,
            'label', entity_label_snapshot,
            'changes', changes_json::jsonb,
            'metadata', metadata_json::jsonb
          ) ORDER BY id), '[]')
        FROM audit_events
        WHERE action IN ('sales.ads_file_previewed', 'sales.ads_csv_uploaded')
      )
    )
    """
    return json.loads(psql(url, query))


def seed_ml_fixtures(url: str) -> None:
    psql(
        url,
        """
        INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at)
        VALUES ('marketing.ads_import','marketing','ads_import',false,now(),now())
        ON CONFLICT(key) DO NOTHING;

        INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at)
        VALUES (9921,1,'ml-ads-import-manager','ML Ads Import Manager','company',true,true,now(),now()),
               (9922,2,'ml-ads-import-other','ML Ads Import Other','company',true,true,now(),now())
        ON CONFLICT(company_id,slug) DO NOTHING;

        INSERT INTO access_role_capabilities(role_id,capability_id,created_at)
        SELECT r.id,c.id,now()
        FROM access_roles r CROSS JOIN access_capabilities c
        WHERE r.slug IN ('ml-ads-import-manager','ml-ads-import-other')
          AND c.key='marketing.ads_import'
        ON CONFLICT DO NOTHING;

        INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
        SELECT 1,'board-manager',r.id,true,now(),now()
        FROM access_roles r WHERE r.company_id=1 AND r.slug='ml-ads-import-manager'
        ON CONFLICT DO NOTHING;

        INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at)
        SELECT 2,'other-manager',r.id,true,now(),now()
        FROM access_roles r WHERE r.company_id=2 AND r.slug='ml-ads-import-other'
        ON CONFLICT DO NOTHING;

        INSERT INTO product_profiles(company_id,product_sku,ml_product_id,is_hidden,is_virtual_kit,tax_credit,tags,created_at,updated_at)
        VALUES (1,'AF-25L-127V','MLB-7844770118',false,false,0,'[]',now(),now()),
               (2,'OTHER-ML-9999','MLB9999999999',false,false,0,'[]',now(),now());

        INSERT INTO ads_product_groups(id,company_id,code,name,channel,marketplace,allocation_rule,ml_product_id,status,created_at,updated_at)
        VALUES (901,1,'GRP-MINI-2L','Mini Air Fryer 2L','ML','ML','equal_split','MLB4524560579, MLB4519108927','active',now(),now()),
               (902,2,'GRP-OTHER-ML','Other ML Group','ML','ML','equal_split','MLB9999999999','active',now(),now());
        SELECT setval(pg_get_serial_sequence('ads_product_groups', 'id'), 1000, true);

        INSERT INTO ads_product_group_items(company_id,group_id,product_sku,is_primary,allocation_weight,created_at,updated_at)
        VALUES (1,901,'MINI-2L-220V',true,1.0,now(),now()),
               (1,901,'MINI-2L-127V',false,1.0,now(),now()),
               (2,902,'OTHER-ML-9999',true,1.0,now(),now());

        INSERT INTO sales(id,company_id,erp_order_id,issue_date,order_hour,total_value,total_cost,
          channel,status,items_count,items,freight_value,difal_amount,real_ads_cost,synced_at)
        VALUES (9101,1,9101,'2026-11-23',10,198.90,50,'MERCADO LIVRE','APPROVED',1,'[]',0,0,77,now()),
               (9102,1,9102,'2026-11-23',11,201.10,50,'MERCADO','APPROVED',1,'[]',0,0,88,now()),
               (9103,2,9103,'2026-11-23',10,198.90,50,'MERCADO LIVRE','APPROVED',1,'[]',0,0,44,now());
        INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost)
        VALUES (9101,1,'AF-25L-127V','Air Fryer 2.5L',1,198.90,50),
               (9102,1,'AF-25L-127V','Air Fryer 2.5L',1,201.10,50),
               (9103,2,'AF-25L-127V','Air Fryer 2.5L',1,198.90,50);

        INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,
          ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,
          items_sold,add_to_cart,created_at,updated_at)
        VALUES (1,NULL,'AF-25L-127V','ML','2026-11-24','ML','MANUAL',false,0,10,1,0,100,5,50,0,0,now(),now()),
               (1,NULL,'AF-25L-127V','ML','2026-11-25','ML','DIARIO',true,0,10,1,0,100,5,50,0,0,now(),now()),
               (2,902,'OTHER-ML-9999','ML','2026-11-23','ML','DIARIO',false,0,5,1,0,50,2,25,0,0,now(),now());
        """,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa executável Rust já compilado")
    args = parser.parse_args()

    required = ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in required):
        raise SystemExit("Requer backend/.venv e binários do PostgreSQL 18")

    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-ml-parity-"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    os.environ.update(TASK_BOARD_COMPANY=COMPANY, TASK_BOARD_OTHER_COMPANY=OTHER)

    processes: list[subprocess.Popen] = []
    pg_started = False
    jwks_server = None
    rust_log = None
    py_log = None
    failures = 0

    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({
            "keys": [{
                "kty": "RSA",
                "use": "sig",
                "alg": "RS256",
                "kid": "ads-ml-parity",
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
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(scratch / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(scratch / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        pg_started = True

        db_names = ("ads_ml_python", "ads_ml_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for name, url in zip(db_names, urls, strict=True):
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name],
                check=True,
            )
            bootstrap(url)
            seed_ml_fixtures(url)

        now = datetime.now(timezone.utc)
        manager = jwt.encode(
            {"sub": "board-manager-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-ml-parity"},
        )
        expired = jwt.encode(
            {"sub": "board-manager-sub", "iss": issuer, "iat": now - timedelta(minutes=10), "exp": now - timedelta(minutes=5)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-ml-parity"},
        )
        reader = jwt.encode(
            {"sub": "board-reader-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-ml-parity"},
        )
        other = jwt.encode(
            {"sub": "other-manager-sub", "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
            key,
            algorithm="RS256",
            headers={"kid": "ads-ml-parity"},
        )

        common = os.environ.copy() | {
            "CLERK_ISSUER": issuer,
            "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json",
            "ENV": "test",
            "SECRET_KEY": "ads-ml-parity-only",
        }
        py_env = common | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rust_env = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
        if not args.rust_bin:
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=ROOT / "backend-rust",
                env=rust_env,
                check=True,
            )
        if not rust_bin.is_file():
            raise SystemExit(f"Executável Rust não encontrado: {rust_bin}")

        py_log = (scratch / "python.log").open("w", encoding="utf-8")
        rust_log = (scratch / "rust.log").open("w", encoding="utf-8")
        processes.append(
            subprocess.Popen(
                [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"],
                cwd=ROOT / "backend",
                env=py_env,
                stdout=py_log,
                stderr=py_log,
            )
        )
        processes.append(
            subprocess.Popen(
                [str(rust_bin)],
                cwd=ROOT / "backend-rust",
                env=rust_env,
                stdout=rust_log,
                stderr=rust_log,
            )
        )
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch / "python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch / "rust.log")

        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        csv_bytes = sample_ml_csv()
        semi_bytes = semicolon_csv_no_date()
        xlsx_v2 = multisheet_xlsx_updated()
        multi_xlsx = multiday_xlsx()

        def snapshots():
            return [db_snapshot(u) for u in urls]

        def check_both(label: str, expected_status: int, fn, *, compare_body: bool = True):
            nonlocal failures
            replies = [fn(base) for base in bases]
            statuses = [r[0] for r in replies]
            if statuses != [expected_status, expected_status]:
                print(f"DIVERGÊNCIA {label} status: Python={replies[0]} Rust={replies[1]} esperado={expected_status}")
                failures += 1
                return replies
            if compare_body and expected_status == 200:
                diffs = difference_paths(replies[0][1], replies[1][1])
                if diffs:
                    print(f"DIVERGÊNCIA {label} corpo: {diffs}")
                    failures += 1
                    return replies
            print(f"OK {label}: HTTP {expected_status}")
            return replies

        baseline = snapshots()

        # 1. Auth & permissions (401 / 403) + zero DB mutation
        for label, tok, expected in (
            ("preview sem JWT", None, 401),
            ("preview JWT malformado", "invalid-token", 401),
            ("preview JWT expirado", expired, 401),
            ("preview sem capacidade", reader, 403),
            ("preview outra empresa", other, 403),
        ):
            check_both(
                label,
                expected,
                lambda b, t=tok: upload_ml(b, t, "ml.csv", csv_bytes),
                compare_body=False,
            )
        for label, tok, expected in (
            ("confirm sem JWT", None, 401),
            ("confirm JWT malformado", "invalid-token", 401),
            ("confirm JWT expirado", expired, 401),
            ("confirm sem capacidade", reader, 403),
            ("confirm outra empresa", other, 403),
        ):
            check_both(
                label,
                expected,
                lambda b, t=tok: upload_ml(b, t, "ml.csv", csv_bytes, confirm=True, replace_policy="upsert"),
                compare_body=False,
            )
        assert snapshots() == baseline, "Requisições negadas alteraram o banco"

        # 2. Extension / validation errors (400)
        check_both(
            "rejeita .xls legado",
            400,
            lambda b: upload_ml(b, manager, "ml.xls", b"dummy"),
            compare_body=False,
        )
        check_both(
            "rejeita cabeçalho inválido",
            400,
            lambda b: upload_ml(b, manager, "bad.csv", b"col1,col2\n1,2\n"),
            compare_body=False,
        )
        check_both(
            "rejeita CSV sem coluna de receita com gasto > 0",
            400,
            lambda b: upload_ml(
                b,
                manager,
                "norev.csv",
                (
                    "Período,23 novembro 2026\n"
                    "Código do anúncio,Título do anúncio patrocinado,Investimento (Moeda local)\n"
                    "MLB7844770118,Air Fryer,10.00\n"
                ).encode("utf-8"),
            ),
            compare_body=False,
        )

        # 3. Previews without ad_spend mutation
        check_both(
            "preview CSV ML completo (BOM + multi-linha + multi-MLB + totalizador)",
            200,
            lambda b: upload_ml(b, manager, "ml_2026_11_23.csv", csv_bytes),
        )
        check_both(
            "preview CSV ponto-e-vírgula com glossário e spend_date manual",
            200,
            lambda b: upload_ml(b, manager, "ml_manual.csv", semi_bytes, spend_date="2026-11-26"),
        )
        check_both(
            "preview XLSX multi-aba",
            200,
            lambda b: upload_ml(b, manager, "ml_multisheet.xlsx", xlsx_v2),
        )
        multi_replies = check_both(
            "preview XLSX multi-dia bloqueado para importação",
            200,
            lambda b: upload_ml(b, manager, "ml_multiday.xlsx", multi_xlsx),
        )
        assert all(not r[1]["summary"]["date_valid"] and not r[1]["summary"]["can_import"] for r in multi_replies)

        # Verify previews did NOT touch ad_spend, groups or sales, and recorded preview audits
        after_previews = snapshots()
        for idx, state in enumerate(after_previews):
            for key_name in ("spend", "groups", "group_items", "sales"):
                assert state[key_name] == baseline[idx][key_name], f"Preview mutou {key_name}"
            assert len(state["audit"]) == 4, state["audit"]
            assert all(ev["action"] == "sales.ads_file_previewed" for ev in state["audit"])
        assert after_previews[0] == after_previews[1], difference_paths(after_previews[0], after_previews[1])
        print("OK previews sem mutação de gastos e auditoria idêntica", flush=True)

        # 4. Blocking confirm on multi-day and unmapped-only reports
        check_both(
            "confirm multi-dia bloqueado",
            400,
            lambda b: upload_ml(b, manager, "ml_multiday.xlsx", multi_xlsx, confirm=True, replace_policy="upsert"),
            compare_body=False,
        )
        unmapped_csv = (
            "Período,23 novembro 2026\n"
            "Código do anúncio,Título do anúncio patrocinado,Receita (Moeda local),Investimento (Moeda local)\n"
            "MLB0000000001,Sem Vinculo,100,10\n"
        ).encode("utf-8")
        check_both(
            "confirm apenas não mapeados bloqueado",
            400,
            lambda b: upload_ml(b, manager, "unmapped.csv", unmapped_csv, confirm=True, replace_policy="upsert"),
            compare_body=False,
        )

        # 5. Rollback on audit trigger failure
        before_rollback = snapshots()
        for url in urls:
            psql(
                url,
                """
                CREATE FUNCTION reject_ml_ads_upload_audit() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                    IF NEW.action='sales.ads_csv_uploaded' THEN
                        RAISE EXCEPTION 'fixture rollback';
                    END IF;
                    RETURN NEW;
                END $$;
                CREATE TRIGGER reject_ml_ads_upload_audit BEFORE INSERT ON audit_events
                FOR EACH ROW EXECUTE FUNCTION reject_ml_ads_upload_audit();
                """,
            )
        try:
            check_both(
                "rollback completo após falha de auditoria",
                500,
                lambda b: upload_ml(b, manager, "ml_2026_11_23.csv", csv_bytes, confirm=True, replace_policy="upsert"),
                compare_body=False,
            )
            assert snapshots() == before_rollback, "Falha de auditoria persistiu alterações parciais"
        finally:
            for url in urls:
                psql(
                    url,
                    "DROP TRIGGER reject_ml_ads_upload_audit ON audit_events; DROP FUNCTION reject_ml_ads_upload_audit();",
                )

        # 6. Confirm CSV (upsert) + group creation + sales cost allocation + isolation
        confirm_csv = check_both(
            "confirm CSV (upsert) grava ad_spend, cria grupo MLB e rateia em vendas",
            200,
            lambda b: upload_ml(b, manager, "ml_2026_11_23.csv", csv_bytes, confirm=True, replace_policy="upsert"),
        )
        assert confirm_csv[0][1]["inserted_count"] == 2, confirm_csv[0][1]
        after_csv = snapshots()
        assert after_csv[0] == after_csv[1], difference_paths(after_csv[0], after_csv[1])
        # Sales 9101 gets 19.08 (1 order with ads), 9102 reset to 0.0, company 2 sale 9103 untouched (44.0)
        assert after_csv[0]["sales"] == [[9101, 1, 19.08, True], [9102, 1, 0, False], [9103, 2, 44, False]], after_csv[0]["sales"]
        # Company 2 spend untouched
        assert [s for s in after_csv[0]["spend"] if s["company_id"] == 2] == [
            s for s in baseline[0]["spend"] if s["company_id"] == 2
        ]
        print("OK confirmação CSV, rateio em vendas e isolamento por empresa idênticos", flush=True)

        # 7. Preview identical -> action == identical; preview incremental XLSX -> action == update
        ident_preview = check_both(
            "preview CSV repetido detecta identical",
            200,
            lambda b: upload_ml(b, manager, "ml_2026_11_23.csv", csv_bytes),
        )
        assert all(m["action"] == "identical" for m in ident_preview[0][1]["matches"])

        upd_preview = check_both(
            "preview XLSX incremental detecta update + before_after_preview",
            200,
            lambda b: upload_ml(b, manager, "ml_multisheet_v2.xlsx", xlsx_v2),
        )
        assert upd_preview[0][1]["matches"][0]["action"] == "update"
        assert upd_preview[0][1]["summary"]["before_after_preview"][0]["diff"]["spent"] == 9.42

        # 8. Confirm incremental XLSX update -> updates ad_spend and re-allocates across 2 sales (28.50 / 2 = 14.25)
        upd_confirm = check_both(
            "confirm XLSX incremental atualiza ad_spend e recalcula rateio",
            200,
            lambda b: upload_ml(b, manager, "ml_multisheet_v2.xlsx", xlsx_v2, confirm=True, replace_policy="upsert"),
        )
        assert upd_confirm[0][1]["updated_count"] == 1
        after_upd = snapshots()
        assert after_upd[0] == after_upd[1], difference_paths(after_upd[0], after_upd[1])
        assert after_upd[0]["sales"] == [[9101, 1, 14.25, True], [9102, 1, 14.25, True], [9103, 2, 44, False]], after_upd[0]["sales"]

        # 9. Regressive overwrite blocked (CSV has lower spent 19.08 < 28.50)
        before_blocked = snapshots()
        check_both(
            "preview regressivo sinaliza bloqueio",
            200,
            lambda b: upload_ml(b, manager, "ml_regressivo.csv", csv_bytes),
        )
        check_both(
            "confirm regressivo bloqueado (400)",
            400,
            lambda b: upload_ml(b, manager, "ml_regressivo.csv", csv_bytes, confirm=True, replace_policy="upsert"),
            compare_body=False,
        )

        # 10. Manual collision protection (2026-11-24 has MANUAL)
        check_both(
            "preview colisão MANUAL detectada",
            200,
            lambda b: upload_ml(b, manager, "ml_manual.csv", semi_bytes, spend_date="2026-11-24"),
        )
        check_both(
            "confirm colisão MANUAL bloqueada (400)",
            400,
            lambda b: upload_ml(b, manager, "ml_manual.csv", semi_bytes, confirm=True, spend_date="2026-11-24", replace_policy="upsert"),
            compare_body=False,
        )

        # 11. import_managed protection (2026-11-25 has import_managed=true)
        check_both(
            "confirm protegido contra overwrite de import_managed=true (400)",
            400,
            lambda b: upload_ml(b, manager, "ml_managed.csv", semi_bytes, confirm=True, spend_date="2026-11-25", replace_policy="upsert"),
            compare_body=False,
        )

        after_blocked = snapshots()
        for idx in (0, 1):
            for key_name in ("spend", "groups", "group_items", "sales"):
                assert after_blocked[idx][key_name] == before_blocked[idx][key_name], f"Bloqueio alterou {key_name}"

        # 12. Manual spend_date confirm (2026-11-26)
        check_both(
            "confirm CSV com spend_date manual (2026-11-26)",
            200,
            lambda b: upload_ml(b, manager, "ml_manual_ok.csv", semi_bytes, confirm=True, spend_date="2026-11-26", replace_policy="upsert"),
        )
        final_snaps = snapshots()
        assert final_snaps[0] == final_snaps[1], difference_paths(final_snaps[0], final_snaps[1])
        print("OK paridade completa Python vs Rust (HTTP + DB snapshots)", flush=True)
        print(
            "NOTA: Python ML (/ads/upload/mercadolivre*) suporta apenas replace_policy=upsert "
            "(não implementa preview_token, reconciliation update/merge/replace nem ads_import_batches).",
            flush=True,
        )
        return 1 if failures else 0
    finally:
        for process in processes:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        if py_log:
            py_log.close()
        if rust_log:
            rust_log.close()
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
