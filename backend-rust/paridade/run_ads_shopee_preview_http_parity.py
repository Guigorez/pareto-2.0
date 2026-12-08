"""Compare Shopee Ads preview and confirmation on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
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
FIXTURES = Path(__file__).with_name("fixtures")
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY = "task-board-parity"
OTHER = "task-board-parity-other"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def b64url(data: bytes) -> str:
    import base64
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def wait_ready(url, process, label, log):
    deadline = time.monotonic() + 120
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"{label} saiu ({process.returncode}): {log.read_text(errors='replace')[-4000:]}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} não iniciou")


def upload(base, token, filename, content, resolution="update", distinct=False, *, confirm_token=None):
    boundary = "pareto-preview-boundary"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            "Content-Type: application/octet-stream\r\n\r\n").encode() + content + f"\r\n--{boundary}--\r\n".encode()
    headers = {
            "x-company-slug": COMPANY,
            "x-request-id": "ads-shopee-preview-parity", "Content-Type": f"multipart/form-data; boundary={boundary}",
        }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    params = {"resolution": resolution, "distinct": str(distinct).lower()}
    path = "/api/v1/ads/upload/shopee"
    if confirm_token is None:
        path += "/preview"
    else:
        params["preview_token"] = confirm_token
    request = urllib.request.Request(f"{base}{path}?{urlencode(params)}", data=body, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.status, json.loads(response.read())
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read())


def rows_csv():
    return ("Período;05/12/2026\n"
            "ID do produto;Nome do Anúncio;Status;Despesas;GMV;Itens vendidos;Pedidos;Impressões;Cliques;Adicionar ao carrinho;ACOS;ROAS;ID da campanha\n"
            "1001;Luminária;Ativo;R$ 12,50;345,00;3;2;1200;35;4;3,62%;27,6;CAMP-CSV\n"
            "1002;Caneca;Ativo;8,25;90,50;1;1;800;22;2;9,1%;10,9;CAMP-CSV\n").encode("utf-8")


def xlsx_bytes():
    rows = [
        ["Período", "05/12/2026"],
        ["ID do produto", "Nome do Anúncio", "Status", "Despesas", "GMV", "Itens vendidos", "Pedidos", "Impressões", "Cliques", "Adicionar ao carrinho", "ACOS", "ROAS", "ID da campanha"],
        ["1001", "Luminária XLSX", "Ativo", "15.25", "410.50", "4", "3", "1400", "42", "5", "3.71%", "26.9", "CAMP-XLSX"],
        ["1002", "Caneca XLSX", "Ativo", "6.75", "75", "1", "1", "700", "18", "2", "9%", "11.1", "CAMP-XLSX"],
    ]
    def col_name(n):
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
    sheet = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
             '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
             + "".join(xml_rows) + "</sheetData></worksheet>")
    workbook = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
                '<sheet name="Ads" sheetId="1" r:id="rId1"/></sheets></workbook>')
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
            'Target="worksheets/sheet1.xml"/></Relationships>')
    out = __import__("io").BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("xl/workbook.xml", workbook)
        archive.writestr("xl/_rels/workbook.xml.rels", rels)
        archive.writestr("xl/worksheets/sheet1.xml", sheet)
    return out.getvalue()


def reconciliation_csv():
    return ("Período;06/12/2026\n"
            "ID do produto;Nome do Anúncio;Status;Despesas;GMV;Itens vendidos;Pedidos;Impressões;Cliques;Adicionar ao carrinho;ID da campanha\n"
            "1001;Luminária segunda campanha;Ativo;5,00;70,00;1;1;500;12;2;CAMP-NEW\n").encode("utf-8")


def summary_projection(value):
    summary = value["summary"]
    return {key: summary.get(key) for key in (
        "report_type", "period_start", "period_end", "date_valid", "can_import",
        "valid_data_rows", "matched_rows_count", "unmapped_rows_count", "aggregate_rows_count",
        "total_spent", "total_gmv", "total_impressions", "total_clicks", "total_orders",
    )}


def match_projection(value):
    return value["matches"]


def parity_projection(value):
    """Compare every preview field except the opaque confirmation token."""
    value = json.loads(json.dumps(value))
    value.get("reconciliation", {}).pop("preview_token", None)
    return value


def difference_paths(left, right, path="$", limit=12):
    if isinstance(left, dict) and isinstance(right, dict):
        paths=[]
        for key in sorted(set(left)|set(right)):
            if key not in left or key not in right:
                paths.append(f"{path}.{key}")
            else:
                paths.extend(difference_paths(left[key],right[key],f"{path}.{key}",limit-len(paths)))
            if len(paths)>=limit: break
        return paths
    if isinstance(left, list) and isinstance(right, list):
        paths=[]
        if len(left)!=len(right): paths.append(f"{path}.length")
        for index,(a,b) in enumerate(zip(left,right)):
            paths.extend(difference_paths(a,b,f"{path}[{index}]",limit-len(paths)))
            if len(paths)>=limit: break
        return paths
    return [] if left==right else [path]


def difference_details(left, right, path="$", limit=12):
    paths=difference_paths(left,right,path,limit)
    def lookup(value, dotted):
        for part in dotted.replace("$.","").split("."):
            if not part: continue
            if "[" in part:
                key,index=part[:-1].split("["); value=value[key][int(index)]
            elif isinstance(value,dict): value=value[part]
        return value
    return [(p,lookup(left,p),lookup(right,p)) for p in paths]


def confirmation_snapshot(url):
    query = """
    SELECT jsonb_build_object(
      'spend', (SELECT coalesce(jsonb_agg(to_jsonb(s) - ARRAY['id','created_at','updated_at','ads_consolidated_at']
        ORDER BY company_id, spend_date, product_sku), '[]') FROM ad_spend s),
      'batches', (SELECT coalesce(jsonb_agg(to_jsonb(b) - ARRAY['id','created_at','changes_json']
        || jsonb_build_object('changes', changes_json::jsonb) ORDER BY id), '[]') FROM ads_import_batches b),
      'contributions', (SELECT coalesce(jsonb_agg(to_jsonb(c) - ARRAY['id','batch_id','ad_spend_id','metrics_json']
        || jsonb_build_object('metrics',c.metrics_json::jsonb,'batch',b.filename,'projection',s.product_sku)
        ORDER BY c.company_id,c.spend_date,c.source_key,c.external_id), '[]') FROM ads_import_contributions c
        JOIN ad_spend s ON s.id=c.ad_spend_id LEFT JOIN ads_import_batches b ON b.id=c.batch_id),
      'audit', (SELECT coalesce(jsonb_agg(jsonb_build_object('company_id',company_id,'actor_id',actor_id,
        'entity_type',entity_type,'label',entity_label_snapshot,'changes',changes_json::jsonb,
        'metadata',metadata_json::jsonb) ORDER BY id), '[]') FROM audit_events WHERE action='sales.ads_csv_uploaded'),
      'sales', (SELECT coalesce(jsonb_agg(jsonb_build_array(id,company_id,real_ads_cost,ads_consolidated_at IS NOT NULL)
        ORDER BY id), '[]') FROM sales WHERE id IN (8350,8351))
    )
    """
    return json.loads(psql(url, query))


def psql(url, statement):
    return subprocess.check_output(
        [str(PG_BIN / "psql.exe"), url, "-XAt", "-v", "ON_ERROR_STOP=1", "-c", statement],
        env=os.environ | {"PGCLIENTENCODING": "UTF8"}, text=True, encoding="utf-8",
    ).strip()


def verify_confirmations(bases, urls, manager, reader, other):
    def snapshots():
        return [confirmation_snapshot(url) for url in urls]

    def preview_tokens(filename, content, resolution="update", distinct=False):
        replies = [upload(base, manager, filename, content, resolution, distinct) for base in bases]
        assert all(status == 200 for status, _ in replies), replies
        tokens = [body["reconciliation"]["preview_token"] for _, body in replies]
        assert all(len(token) == 64 and token == tokens[0] for token in tokens), tokens
        return tokens

    def confirm(label, filename, content, tokens, expected, *, identity=manager, resolution="update", distinct=False):
        replies = [upload(base, identity, filename, content, resolution, distinct, confirm_token=token)
                   for base, token in zip(bases, tokens, strict=True)]
        assert all(status == expected for status, _ in replies), (label, replies)
        if expected == 200:
            results = []
            for url, (_, body) in zip(urls, replies, strict=True):
                batch_id = body.get("batch_id")
                if body["no_changes"]:
                    assert batch_id is None, body
                else:
                    assert isinstance(batch_id, int) and batch_id > 0, body
                    assert psql(url, f"SELECT count(*) FROM ads_import_batches WHERE company_id=1 AND id={batch_id}") == "1", body
                results.append({key: value for key, value in body.items() if key != "batch_id"})
            assert all(result == results[0] for result in results), (label, results)
        print(f"OK confirmação {label}: HTTP {expected}", flush=True)
        return replies[0][1]

    csv, xlsx, merge = rows_csv(), xlsx_bytes(), reconciliation_csv()
    for url in urls:
        psql(url, """INSERT INTO sales(id,company_id,erp_order_id,issue_date,order_hour,total_value,total_cost,
          channel,status,items_count,items,freight_value,difal_amount,real_ads_cost,synced_at)
          VALUES (8350,1,8350,'2026-12-05',10,100,20,'SHOPEE','PAID',1,'[]',0,0,99,now()),
                 (8351,2,8351,'2026-12-05',10,100,20,'SHOPEE','PAID',1,'[]',0,0,33,now());
          INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost)
          VALUES (8350,1,'SKU-SHP-1001','Lamp',1,100,20),(8351,2,'SKU-SHP-1001','Lamp',1,100,20);""")
    baseline = snapshots()
    for identity, status, label in ((None, 401, "sem JWT"), (reader, 403, "sem capacidade"), (other, 403, "outra empresa")):
        confirm(label, "ads.csv", csv, [""] * len(bases), status, identity=identity)
    confirm("token ausente", "ads.csv", csv, [""] * len(bases), 409)
    confirm("resolução inválida", "ads.csv", csv, [""] * len(bases), 422, resolution="invalid")
    multidate = csv.replace(b"05/12/2026", b"05/12/2026 - 06/12/2026")
    for base in bases:
        status, body = upload(base, manager, "range.csv", multidate)
        assert status == 200 and not body["summary"]["date_valid"] and not body["reconciliation"]["preview_token"], (status, body)
    confirm("intervalo de vários dias", "range.csv", multidate, preview_tokens("ads.csv", csv), 409)
    confirm("merge sem confirmação de origem distinta", "merge.csv", merge,
            preview_tokens("merge.csv", merge, "merge"), 400, resolution="merge")
    assert snapshots() == baseline, "Requisições negadas alteraram o banco"

    tokens = preview_tokens("ads.csv", csv)
    for url in urls:
        psql(url, """CREATE FUNCTION reject_ads_confirm_audit() RETURNS trigger LANGUAGE plpgsql AS $$
            BEGIN IF NEW.action='sales.ads_csv_uploaded' THEN RAISE EXCEPTION 'fixture rollback'; END IF;
            RETURN NEW; END $$;
            CREATE TRIGGER reject_ads_confirm_audit BEFORE INSERT ON audit_events
            FOR EACH ROW EXECUTE FUNCTION reject_ads_confirm_audit();""")
    try:
        confirm("rollback após falha de auditoria", "ads.csv", csv, tokens, 500)
        assert snapshots() == baseline, "A falha de auditoria deixou alterações persistidas"
    finally:
        for url in urls:
            psql(url, "DROP TRIGGER reject_ads_confirm_audit ON audit_events; DROP FUNCTION reject_ads_confirm_audit();")

    inserted = confirm("CSV update", "ads.csv", csv, tokens, 200)
    assert (inserted["inserted_count"], inserted["total_spent"], inserted["total_gmv"]) == (2, 20.75, 435.5), inserted
    after_insert = snapshots()
    assert all(state["sales"] == [[8350, 1, 6.25, True], [8351, 2, 33, False]] for state in after_insert), after_insert
    confirm("token que ficou obsoleto", "ads.csv", csv, tokens, 409)
    assert snapshots() == after_insert, "Token obsoleto alterou o banco"
    repeated = confirm("CSV repetido com prévia atualizada", "ads.csv", csv, preview_tokens("ads.csv", csv), 200)
    assert repeated["no_changes"] and repeated["skipped_count"] == 2, repeated
    for before, after in zip(after_insert, snapshots(), strict=True):
        assert {k: v for k, v in after.items() if k != "audit"} == {k: v for k, v in before.items() if k != "audit"}
        assert len(after["audit"]) == len(before["audit"]) + 1

    revised = csv.replace(b"R$ 12,50", b"R$ 10,00")
    updated = confirm("CSV update de origem existente", "revision.csv", revised, preview_tokens("revision.csv", revised), 200)
    assert (updated["inserted_count"], updated["updated_count"], updated["total_spent"]) == (0, 1, 10.0), updated
    for state in snapshots():
        revision = next(row for row in state["contributions"] if row["external_id"] == "1001" and row["spend_date"] == "2026-12-05")
        assert (revision["revision"], revision["metrics"]["spent"], state["sales"][0][2]) == (2, 1000, 5.0), state

    replaced = confirm("XLSX replace", "ads.xlsx", xlsx, preview_tokens("ads.xlsx", xlsx, "replace"), 200, resolution="replace")
    assert (replaced["inserted_count"], replaced["total_spent"], replaced["total_gmv"]) == (2, 22.0, 485.5), replaced
    tokens = preview_tokens("merge.csv", merge, "merge", True)
    for base, token in zip(bases, tokens, strict=True):
        with ThreadPoolExecutor(max_workers=2) as workers:
            results = list(workers.map(
                lambda _: upload(base, manager, "merge.csv", merge, "merge", True, confirm_token=token), range(2),
            ))
        assert sorted(code for code, _ in results) == [200, 409], results
        assert next(body for code, body in results if code == 200)["inserted_count"] == 1, results

    after = snapshots()
    for state in after:
        merged = next(row for row in state["spend"] if row["company_id"] == 1 and row["spend_date"] == "2026-12-06")
        assert (merged["spent"], merged["revenue"], merged["ads_category"]) == (7.0, 80.0, "UNIFICADO"), merged
        assert len(state["batches"]) == 4 and len(state["contributions"]) == 4 and len(state["audit"]) == 5, state
        assert [row for row in state["spend"] if row["company_id"] == 2] == [row for row in baseline[0]["spend"] if row["company_id"] == 2]
    assert all(state == after[0] for state in after), [difference_paths(after[0], state) for state in after]
    print("OK confirmação concorrente, projeções, fontes, lotes, auditoria e isolamento", flush=True)

    for url in urls:
        psql(url, """INSERT INTO ad_spend(company_id,ads_group_id,product_sku,channel,spend_date,marketplace,
          ads_category,import_managed,budget,spent,orders_with_ads,total_orders,impressions,clicks,revenue,
          items_sold,add_to_cart,created_at,updated_at)
          VALUES (1,1,'SKU-SHP-1001','SHOPEE','2026-12-07','SHOPEE','CAMPANHA',false,2,2,0,0,10,2,10,0,0,now(),now()),
                 (1,1,'SKU-SHP-1001','SHOPEE','2026-12-08','SHOPEE','MANUAL',false,2,2,0,0,10,2,10,0,0,now(),now());""")
    manual = merge.replace(b"06/12/2026", b"08/12/2026")
    before_manual = snapshots()
    confirm("proteção do lançamento manual", "manual.csv", manual, preview_tokens("manual.csv", manual, "replace"),
            400, resolution="replace")
    assert snapshots() == before_manual, "O lançamento manual ou seus registros foram alterados"

    legacy = merge.replace(b"06/12/2026", b"07/12/2026")
    legacy_tokens = preview_tokens("legacy.csv", legacy, "merge", True)
    confirm("origem legada comprovada", "legacy.csv", legacy, legacy_tokens, 200, resolution="merge", distinct=True)
    after_legacy = snapshots()
    for state in after_legacy:
        sources = {row["source_key"]: row["metrics"]["spent"] for row in state["contributions"] if row["spend_date"] == "2026-12-07"}
        assert sources == {"SHOPEE:GMV_MAX:default": 200, "SHOPEE:DADOS_GERAIS:CAMP-NEW": 500}, sources
    assert all(state == after_legacy[0] for state in after_legacy), [difference_paths(after_legacy[0], state) for state in after_legacy]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Usa executável Rust já compilado")
    parser.add_argument("--confirm", action="store_true", help="Verifica também a gravação da confirmação")
    args = parser.parse_args()
    if not PYTHON.is_file() or any(not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requer backend/.venv e binários do PostgreSQL 18")
    from run_ads_spend_http_parity import bootstrap

    scratch = Path(tempfile.mkdtemp(prefix="pareto-ads-shopee-preview-"))
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    os.environ.update(TASK_BOARD_COMPANY=COMPANY, TASK_BOARD_OTHER_COMPANY=OTHER)
    processes = []
    pg_started = False
    jwks_server = None
    log = None
    try:
        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        numbers = key.public_key().public_numbers()
        jwks = json.dumps({"keys": [{"kty":"RSA","use":"sig","alg":"RS256","kid":"ads-shopee-preview","n":b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8,"big")),"e":b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8,"big"))}]}).encode()
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
            def log_message(self, *_args): pass
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL)
        pg_started=True
        db_names=("ads_preview_python","ads_preview_rust")
        urls=tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in db_names)
        for name,url in zip(db_names,urls):
            subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
            bootstrap(url)
            subprocess.run([str(PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(FIXTURES/"ads_shopee_preview.psql")],check=True,stdout=subprocess.DEVNULL)
        now=datetime.now(timezone.utc)
        token=jwt.encode({"sub":"board-manager-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":"ads-shopee-preview"})
        reader_token=jwt.encode({"sub":"board-reader-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":"ads-shopee-preview"})
        other_token=jwt.encode({"sub":"other-manager-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":"ads-shopee-preview"})
        common=os.environ.copy()|{"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"ads-shopee-preview-only"}
        py_env=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rust_env=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        rust_bin=(args.rust_bin or ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe").resolve()
        if not args.rust_bin:
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rust_env,check=True)
        if not rust_bin.is_file(): raise SystemExit(f"Executável Rust não encontrado: {rust_bin}")
        log=(scratch/"rust.log").open("w",encoding="utf-8")
        processes.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=py_env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)],cwd=ROOT/"backend-rust",env=rust_env,stdout=log,stderr=log))
        wait_ready(f"http://127.0.0.1:{py_port}/health",processes[0],"Python",scratch/"python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health",processes[1],"Rust",scratch/"rust.log")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        failures=0
        auth_cases=(
            ("JWT ausente", None, COMPANY, 401),
            ("sem capacidade marketing.ads_import", reader_token, COMPANY, 403),
            ("usuário de outra empresa", other_token, COMPANY, 403),
        )
        for label, auth_token, company, expected in auth_cases:
            results=[upload(base,auth_token,"ads.csv",rows_csv()) for base in bases]
            statuses=[r[0] for r in results]
            if statuses != [expected, expected]:
                print(f"DIVERGÊNCIA {label}: Python={results[0]} Rust={results[1]} esperado={expected}"); failures+=1
            else:
                print(f"OK {label}: HTTP {expected} em ambas as APIs")
        before=[]
        query="SELECT coalesce(json_agg(json_build_array(company_id,product_sku,channel,spend_date,budget,spent,orders_with_ads,total_orders,revenue) ORDER BY id),'[]'::json) FROM ad_spend"
        for url in urls: before.append(json.loads(subprocess.check_output([str(PG_BIN/"psql.exe"),url,"-At","-c",query],text=True,encoding="utf-8")))
        for filename,content in (("ads.csv",rows_csv()),("ads.xlsx",xlsx_bytes())):
            responses=[upload(base,token,filename,content) for base in bases]
            if [response[0] for response in responses] != [200,200]:
                print(f"FALHA {filename} status: Python={responses[0]} Rust={responses[1]}");failures+=1
                if responses[1][0] >= 500 and log:
                    log.flush()
                    print("LOG Rust:", (scratch/"rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
                continue
            py_value,rs_value=responses[0][1],responses[1][1]
            if summary_projection(py_value)!=summary_projection(rs_value):
                print(f"DIVERGÊNCIA {filename} summary: Python={summary_projection(py_value)} Rust={summary_projection(rs_value)}");failures+=1
            if parity_projection(py_value)!=parity_projection(rs_value):
                print(f"DIVERGÊNCIA {filename} conteúdo completo (token omitido): {difference_paths(parity_projection(py_value),parity_projection(rs_value))}");failures+=1
            tokens=(py_value.get("reconciliation",{}).get("preview_token"),rs_value.get("reconciliation",{}).get("preview_token"))
            if not all(isinstance(value,str) and len(value)==64 for value in tokens):
                print(f"FALHA {filename}: token de prévia ausente ou formato inesperado: {tokens}");failures+=1
            elif tokens[0]!=tokens[1]:
                print(f"DIVERGÊNCIA {filename} token de prévia: Python={tokens[0]} Rust={tokens[1]}");failures+=1
            else:
                print(f"OK {filename} token de confirmação: digest idêntico")
            if py_value["summary"]["matched_rows_count"]<2 or rs_value["summary"]["matched_rows_count"]<2:
                print(f"FALHA {filename}: esperados pelo menos dois anúncios por base");failures+=1
            else: print(f"OK {filename}: HTTP 200, {rs_value['summary']['matched_rows_count']} anúncios; métricas comparadas")
        reconciliation_results=[]
        for confirmed in (False,True):
            responses=[upload(base,token,"merge.csv",reconciliation_csv(),resolution="merge",distinct=confirmed) for base in bases]
            if [r[0] for r in responses] != [200,200]:
                print(f"FALHA merge distinct={confirmed}: Python={responses[0]} Rust={responses[1]}");failures+=1;continue
            py_value,rs_value=responses[0][1],responses[1][1]
            if parity_projection(py_value)!=parity_projection(rs_value):
                print(f"DIVERGÊNCIA merge distinct={confirmed}: {difference_details(parity_projection(py_value),parity_projection(rs_value))}");failures+=1
            py_recon,rs_recon=py_value["reconciliation"],rs_value["reconciliation"]
            expected_conflict="none" if confirmed else "distinct_confirmation_required"
            if py_recon["conflict_type"]!=expected_conflict or rs_recon["conflict_type"]!=expected_conflict:
                print(f"FALHA reconciliação distinct={confirmed}: Python={py_recon} Rust={rs_recon}");failures+=1
            if py_value["summary"]["can_import"]!=confirmed or rs_value["summary"]["can_import"]!=confirmed:
                print(f"FALHA can_import distinct={confirmed}: Python={py_value['summary']['can_import']} Rust={rs_value['summary']['can_import']}");failures+=1
            if py_recon["preview_token"]!=rs_recon["preview_token"]:
                print(f"DIVERGÊNCIA token merge distinct={confirmed}: Python={py_recon['preview_token']} Rust={rs_recon['preview_token']}");failures+=1
            else:
                print(f"OK reconciliação merge distinct={confirmed}: {expected_conflict}, after={py_recon['rows'][0]['after']}, token idêntico")
        after=[]
        for url in urls: after.append(json.loads(subprocess.check_output([str(PG_BIN/"psql.exe"),url,"-At","-c",query],text=True,encoding="utf-8")))
        for name,old,new in zip(("Python","Rust"),before,after):
            if old!=new: print(f"FALHA gastos mudaram em {name}: antes={old} depois={new}");failures+=1
            else: print(f"OK gastos {name}: ad_spend permaneceu idêntica")
        if args.confirm and not failures:
            try:
                verify_confirmations(bases, urls, token, reader_token, other_token)
            except AssertionError:
                log.flush()
                print("LOG Rust:", (scratch / "rust.log").read_text(encoding="utf-8", errors="replace")[-6000:])
                raise
        return 1 if failures else 0
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        if log: log.close()
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","immediate","stop"],check=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        shutil.rmtree(scratch,ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
