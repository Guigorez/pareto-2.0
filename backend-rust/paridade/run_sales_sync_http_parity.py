"""Compare sales sync reads, or exercise the Rust trigger with a synthetic source."""
from __future__ import annotations
import argparse
import base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]; PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"; PG=Path(r"C:\Program Files\PostgreSQL\18\bin"); FIX=Path(__file__).with_name("fixtures"); KID="pareto-sales-sync-parity"
def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def call(base, token, path, company="parity-fixture", method="GET"):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req=urllib.request.Request(base+path,headers=headers,method=method)
    try:
        with urllib.request.urlopen(req,timeout=20) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")
def wait(url,proc,log):
    end=time.monotonic()+180
    while time.monotonic()<end:
        if proc.poll() is not None: raise RuntimeError(log.read_text(errors="replace")[-3000:])
        try: urllib.request.urlopen(url,timeout=2).close(); return
        except OSError: time.sleep(.25)
    raise RuntimeError("readiness timeout")

def verify_trigger(python_base, rust_base, db, tokens):
    from run_tasks_crud_http_parity import COMPANY, OTHER_COMPANY

    query = "/api/v1/sync/resync-range?start_date=2026-11-01&end_date=2026-11-30"
    invalid = "/api/v1/sync/resync-range?start_date=2026-11-30&end_date=2026-11-01"
    for base in (python_base, rust_base):
        assert call(base, None, query, COMPANY, "POST")[0] == 401
        assert call(base, tokens["reader-sub"], query, COMPANY, "POST")[0] == 403
        assert call(base, tokens["manager-sub"], invalid, COMPANY, "POST")[0] == 400
    assert call(rust_base, tokens["manager-sub"], query, OTHER_COMPANY, "POST")[0] == 403
    status, existing = call(rust_base, tokens["manager-sub"], query, COMPANY, "POST")
    assert status == 200 and existing["job_id"] == "already-active", (status, existing)
    subprocess.run([str(PG/"psql.exe"), db, "-v", "ON_ERROR_STOP=1", "-c",
                    "UPDATE system_jobs SET status='completed' WHERE id='already-active'"],
                   check=True, stdout=subprocess.DEVNULL)

    def start(token, company):
        status, queued = call(rust_base, token, query, company, "POST")
        assert status == 200 and queued["status"] == "queued" and queued["start_date"] == "2026-11-01", (status, queued)
        job_id = queued["job_id"]
        for _ in range(120):
            status, detail = call(rust_base, token, "/api/v1/sync/jobs/" + job_id, company)
            assert status == 200 and detail["status"] != "failed", (status, detail)
            if detail["status"] == "completed":
                assert detail["progress"] == 100, detail
                return job_id
            time.sleep(.1)
        raise AssertionError("Rust sales sync worker did not finish")

    first = start(tokens["manager-sub"], COMPANY)
    again = start(tokens["manager-sub"], COMPANY)
    other = start(tokens["other-sub"], OTHER_COMPANY)
    assert len({first, again, other}) == 3
    assert call(rust_base, tokens["other-sub"], "/api/v1/sync/jobs/" + first, OTHER_COMPANY)[0] == 404
    persisted = subprocess.check_output([
        str(PG/"psql.exe"), db, "-At", "-c",
        "SELECT s.company_id,count(i.id),sum(i.quantity),sum(s.total_value) FROM sales s "
        "JOIN sale_items i ON i.sale_id=s.id AND i.company_id=s.company_id "
        "WHERE s.erp_order_id=981230 GROUP BY s.company_id ORDER BY s.company_id",
    ], text=True).splitlines()
    assert persisted == ["1|1|2|50.00", "2|1|2|50.00"], persisted

    cron_path = "/api/v1/cron/sync/sales"
    assert call(rust_base, None, cron_path, method="POST")[0] == 403
    status, body = call_cron(rust_base, "wrong-secret", cron_path)
    assert status == 403 and "Invalid" in body.get("detail", ""), (status, body)
    status, body = call_cron(rust_base, "cron-fixture-secret", cron_path + "?sync_type=invalid")
    assert status == 400 and body.get("detail") == "sync_type must be 'delta' or 'full'", (status, body)
    status, body = call_cron(rust_base, "cron-fixture-secret", cron_path)
    assert status == 200 and body["status"] == "accepted" and body["sync_type"] == "delta" and body["queued_companies"] == 2, (status, body)
    for _ in range(120):
        result = subprocess.check_output([str(PG/"psql.exe"), db, "-At", "-c",
            "SELECT count(*) FROM system_jobs WHERE job_type='sales_sync' AND status='completed'"], text=True).strip()
        if int(result) >= 5: break
        time.sleep(.1)
    else: raise AssertionError("Cron sales sync workers did not complete")
    persisted = subprocess.check_output([
        str(PG/"psql.exe"), db, "-At", "-c",
        "SELECT company_id,count(*) FROM sales WHERE erp_order_id=981230 GROUP BY company_id ORDER BY company_id",
    ], text=True).splitlines()
    assert persisted == ["1|1", "2|1"], persisted
    print("OK sales sync and cron authorization, job reuse, retries, tenant isolation and persisted sales")

    inventory_path = "/api/v1/cron/sync/inventory"
    all_path = "/api/v1/cron/sync/all"
    for path in (inventory_path, all_path):
        assert call(rust_base, None, path, method="POST")[0] == 403
        assert call_cron(rust_base, "wrong-secret", path)[0] == 403
    assert call_cron(rust_base, "cron-fixture-secret", all_path + "?sync_type=invalid")[0] == 400
    status, body = call_cron(rust_base, "cron-fixture-secret", inventory_path)
    assert (status, body) == (200, {"status": "accepted", "message": "Inventory sync started in background."})
    for _ in range(120):
        result = subprocess.check_output([str(PG/"psql.exe"), db, "-At", "-c",
            "SELECT company_id,total_items_count FROM inventory_history ORDER BY company_id"], text=True).splitlines()
        if result == ["1|2", "2|1"]:
            break
        time.sleep(.1)
    else:
        raise AssertionError(f"Scheduled inventory sync failed or crossed company scope: {result}")
    status, body = call_cron(rust_base, "cron-fixture-secret", all_path + "?sync_type=full")
    assert (status, body) == (200, {"status": "accepted", "sync_type": "full",
        "message": "Full sync (sales full + inventory) started in background."})
    for _ in range(120):
        result = subprocess.check_output([str(PG/"psql.exe"), db, "-At", "-c",
            """SELECT count(*) FROM inventory_history h WHERE h.company_id IN (1,2)
               AND h.synced_at > (SELECT max(j.completed_at) FROM system_jobs j
                   WHERE j.job_type='sales_sync' AND j.status='completed')"""], text=True).strip()
        if result == "2":
            break
        time.sleep(.1)
    else:
        raise AssertionError("Combined cron did not refresh both inventory snapshots after sales completed")
    print("OK inventory cron and combined cron, both companies, inventory after sales, no duplicate snapshots")

def verify_historical(python_base, rust_base, db, tokens):
    from run_tasks_crud_http_parity import COMPANY, OTHER_COMPANY

    completed_before = int(subprocess.check_output([
        str(PG/"psql.exe"), db, "-At", "-c",
        "SELECT count(*) FROM system_jobs WHERE company_id=1 AND job_type='sales_sync' AND status='completed'",
    ], text=True).strip())

    bulk = "/api/v1/sales/sync/bulk?start_year=2026&end_year=2026"
    year = "/api/v1/sales/sync/2026"
    invalid = "/api/v1/sales/sync/bulk?start_year=2027&end_year=2026"
    for path in (bulk, year, invalid):
        assert call(python_base, None, path, COMPANY, "POST")[0] == 401
        assert call(rust_base, None, path, COMPANY, "POST")[0] == 401
        assert call(python_base, tokens["reader-sub"], path, COMPANY, "POST")[0] == 403
        assert call(rust_base, tokens["reader-sub"], path, COMPANY, "POST")[0] == 403
    assert call(rust_base, tokens["manager-sub"], bulk, OTHER_COMPANY, "POST")[0] == 403

    py_invalid = call(python_base, tokens["manager-sub"], invalid, COMPANY, "POST")
    rs_invalid = call(rust_base, tokens["manager-sub"], invalid, COMPANY, "POST")
    assert py_invalid == rs_invalid == (200, {"error": "start_year deve ser menor ou igual a end_year"}), (py_invalid, rs_invalid)

    def wait_latest_job():
        for _ in range(150):
            row = subprocess.check_output([
                str(PG/"psql.exe"), db, "-At", "-F", "|", "-c",
                "SELECT status,params,result,error_message FROM system_jobs "
                "WHERE company_id=1 AND job_type='sales_sync' ORDER BY created_at DESC LIMIT 1",
            ], text=True).strip()
            fields = row.split("|") if row else []
            if fields and fields[0] in ("completed", "failed"):
                assert fields[0] == "completed", row
                assert '"start_date":"2026-01-01"' in fields[1] and '"end_date":"2026-12-31"' in fields[1], row
                return
            time.sleep(.1)
        raise AssertionError("Historical Rust sales sync did not finish")

    py_bulk = call(python_base, tokens["manager-sub"], bulk, COMPANY, "POST")
    rs_bulk = call(rust_base, tokens["manager-sub"], bulk, COMPANY, "POST")
    assert py_bulk == rs_bulk and py_bulk[0] == 200, (py_bulk, rs_bulk)
    assert py_bulk[1] == {
        "message": "Sincronização em background (High-Performance) iniciada para os anos: [2026]",
        "years": [2026],
        "note": "Acompanhe os logs para verificar o progresso.",
        "deprecated": True,
        "deprecated_message": "Use POST /sales/sync/resync-range?start_date=YYYY-01-01&end_date=YYYY-12-31 para sincronização por intervalo de datas.",
    }, py_bulk
    wait_latest_job()

    for path in (bulk, year):
        py, rs = (call(base, tokens["manager-sub"], path, COMPANY, "POST") for base in (python_base, rust_base))
        assert py == rs and py[0] == 200, (path, py, rs)
        if path == year:
            assert py[1] == {
                "message": "Sincronização de vendas de 2026 iniciada em background.",
                "deprecated": True,
                "deprecated_message": "Use POST /sales/sync/resync-range?start_date=2026-01-01&end_date=2026-12-31 em vez deste endpoint.",
            }, py
        wait_latest_job()
    counts = subprocess.check_output([
        str(PG/"psql.exe"), db, "-At", "-c",
        "SELECT (SELECT count(*) FROM sales WHERE company_id=1 AND erp_order_id=981230),"
        "(SELECT count(*) FROM sale_items i JOIN sales s ON s.id=i.sale_id "
        "WHERE s.company_id=1 AND s.erp_order_id=981230),"
        "(SELECT count(*) FROM system_jobs WHERE company_id=1 AND job_type='sales_sync' AND status='completed')",
    ], text=True).strip()
    assert counts == f"1|1|{completed_before + 3}", counts
    print("OK historical sales sync response parity, capability, tenant isolation, annual dates, queue retries and idempotent persistence")

def call_cron(base, secret, path):
    req = urllib.request.Request(base + path, headers={"x-cron-secret": secret}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return response.status, json.loads(response.read() or b"null")
    except urllib.error.HTTPError as error:
        return error.code, json.loads(error.read() or b"null")

def verify_reconcile_recent(python_base, rust_base, db, tokens):
    from run_tasks_crud_http_parity import COMPANY, OTHER_COMPANY

    path = "/api/v1/sync/reconcile-recent"
    manager = tokens["manager-sub"]
    for base in (python_base, rust_base):
        assert call(base, None, path, COMPANY, "POST")[0] == 401
        assert call(base, tokens["reader-sub"], path, COMPANY, "POST")[0] == 403
        assert call(base, manager, path, OTHER_COMPANY, "POST")[0] == 403
        for value in ("6", "366", "invalid"):
            assert call(base, manager, path + "?lookback_days=" + value, COMPANY, "POST")[0] == 422

    accepted = [call(base, manager, path, COMPANY, "POST") for base in (python_base, rust_base)]
    py_status, py_body = accepted[0]
    rs_status, rs_body = accepted[1]
    assert py_status == rs_status == 200, accepted
    assert {k: v for k, v in py_body.items() if k != "job_id"} == {
        k: v for k, v in rs_body.items() if k != "job_id"
    }, accepted
    assert rs_body["status"] == "queued" and rs_body["include_cancellations"] is True
    assert rs_body["lookback_days"] == 60

    job_id = rs_body["job_id"]
    for _ in range(120):
        status, detail = call(rust_base, manager, "/api/v1/sync/jobs/" + job_id, COMPANY)
        assert status == 200 and detail["status"] != "failed", (status, detail)
        if detail["status"] == "completed":
            assert detail["progress"] == 100, detail
            break
        time.sleep(.1)
    else:
        raise AssertionError("Rust reconciliation worker did not finish")
    assert call(rust_base, tokens["other-sub"], "/api/v1/sync/jobs/" + job_id, OTHER_COMPANY)[0] == 404

    summary = subprocess.check_output([
        str(PG / "psql.exe"), db, "-At", "-c",
        "SELECT d.total_revenue,d.total_orders,d.total_items "
        "FROM daily_summary d JOIN sales s "
        "ON s.company_id=d.company_id AND s.issue_date=d.summary_date "
        "WHERE s.company_id=1 AND s.erp_order_id=981230",
    ], text=True).strip()
    assert summary == "50.00|1|1", summary
    print("OK recent reconciliation HTTP contract, cancellation flag, job isolation and Rust daily summary")


def python_server_command(port_number, synthetic_source):
    args = ["app.main:app", "--host", "127.0.0.1", "--port", str(port_number), "--lifespan", "off"]
    if not synthetic_source:
        return [str(PYTHON), "-m", "uvicorn", *args]

    # This suite checks Python's HTTP contract while the Rust worker processes
    # fixture orders. Neither process connects to an ERP.
    startup = """import uvicorn
from app.core import sync_engine
async def synthetic_sync(*args, **kwargs):
    return None
sync_engine.sync_sales_range = synthetic_sync
uvicorn.main()
"""
    return [str(PYTHON), "-c", startup, *args]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    parser.add_argument("--trigger", action="store_true", help="Validate the Rust triggers with sales and inventory fixtures")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")): raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pgp,jp,pyp,rsp=(port() for _ in range(4)); issuer=f"http://127.0.0.1:{jp}"; key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    server=ThreadingHTTPServer(("127.0.0.1",jp),Handler); threading.Thread(target=server.serve_forever,daemon=True).start()
    now=datetime.now(timezone.utc)
    tokens = {sub: jwt.encode({"sub": sub, "iss": issuer, "iat": now, "exp": now+timedelta(minutes=30)},
                             key, algorithm="RS256", headers={"kid": KID})
              for sub in ("parity-sub", "manager-sub", "reader-sub", "other-sub")}
    token = tokens["parity-sub"]
    scratch=Path(tempfile.mkdtemp(prefix="pareto-sales-sync-parity-")); started=False; procs=[]; failures=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pgp}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); started=True
        urls=[]
        for db in ("sales_sync_py","sales_sync_rs"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pgp),"-U","postgres",db],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgp}/{db}"; urls.append(url)
            if args.trigger:
                from run_tasks_crud_http_parity import bootstrap
                bootstrap(url, "work")
                files = ("sales_sync_trigger.sql",)
            else:
                files = ("sales_dashboard.sql", "sales_sync.sql")
            for f in files: subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(FIX/f)],check=True,stdout=subprocess.DEVNULL)
        common=os.environ.copy()|{"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"sales-sync-parity-local-only"}
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{pyp}","PYTHONPATH":str(ROOT/"backend")}; rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rsp}"}
        if args.trigger:
            rsenv.update(PARETO_SALES_SYNC_FIXTURE="1", PARETO_INVENTORY_SYNC_FIXTURE="success", CRON_SECRET="cron-fixture-secret")
        for keyname in (".cargo-vendas",".rustup-vendas"):
            if (ROOT/keyname).is_dir(): rsenv["CARGO_HOME" if keyname==".cargo-vendas" else "RUSTUP_HOME"]=str(ROOT/keyname)
        if not args.rust_bin:
            feature_args = ["--features", "sales-sync-fixture,inventory-sync-fixture"] if args.trigger else []
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api",*feature_args],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        with (scratch/"py.log").open("w", encoding="utf8") as pylog, (scratch/"rs.log").open("w", encoding="utf8") as rslog:
            procs.append(subprocess.Popen(python_server_command(pyp, args.trigger),cwd=ROOT/"backend",env=pyenv,stdout=pylog,stderr=pylog))
            procs.append(subprocess.Popen([str(rust_bin)],cwd=ROOT/"backend-rust",env=rsenv,stdout=rslog,stderr=rslog))
        wait(f"http://127.0.0.1:{pyp}/health",procs[0],scratch/"py.log"); wait(f"http://127.0.0.1:{rsp}/health",procs[1],scratch/"rs.log"); bases=(f"http://127.0.0.1:{pyp}",f"http://127.0.0.1:{rsp}")
        if args.trigger:
            try:
                verify_trigger(*bases, urls[1], tokens)
                verify_historical(*bases, urls[1], tokens)
                verify_reconcile_recent(*bases, urls[1], tokens)
            except AssertionError:
                print((scratch / "rs.log").read_text(encoding="utf-8", errors="replace")[-4000:])
                raise
            return 0
        for path in ("/api/v1/sync/status","/api/v1/sync/jobs?limit=2","/api/v1/sync/jobs/sync-fixture-complete","/api/v1/sync/jobs/not-found","/api/v1/sync/next"):
            py,rs=(call(b,token,path) for b in bases)
            if path.endswith("/next"):
                try: same=py[0]==rs[0] and abs((datetime.fromisoformat(py[1]["next_sync"])-datetime.fromisoformat(rs[1]["next_sync"])).total_seconds())<60 and abs(py[1]["in_minutes"]-rs[1]["in_minutes"])<=1
                except (KeyError, TypeError, ValueError): same=False
            elif path.endswith("/status"):
                same=py[0]==rs[0] and all(py[1].get(k)==rs[1].get(k) for k in ("last_sync","total_cached_sales","status"))
            else: same=py==rs
            if not same: print(f"DIFF {path}: Python={py} Rust={rs}"); failures+=1
            else: print(f"OK {path} HTTP {py[0]}")
        for company in ("parity-secondary","parity-no-access"):
            py,rs=(call(b,token,"/api/v1/sync/jobs?limit=20",company) for b in bases)
            if py!=rs or (company=="parity-secondary" and (not py[1] or any(x["company_id"]!=2 for x in py[1]))) or (company=="parity-no-access" and py[0]!=rs[0]): print(f"FAIL tenant {company}: {py} {rs}"); failures+=1
            else: print(f"OK tenant isolation {company}: HTTP {py[0]}")
        print(f"Sales sync HTTP parity failures: {failures}"); return int(bool(failures))
    finally:
        for p in reversed(procs):
            if p.poll() is None: p.terminate(); p.wait(timeout=10)
        server.shutdown(); server.server_close()
        if started: subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"stop","-m","fast"],stdout=subprocess.DEVNULL,check=False)
        shutil.rmtree(scratch,ignore_errors=True)
if __name__=="__main__": raise SystemExit(main())
