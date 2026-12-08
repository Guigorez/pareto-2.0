"""Compare S&OP sheet CRUD HTTP behavior on isolated PostgreSQL 18 databases."""
from __future__ import annotations
import base64, json, os, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
FIX=Path(__file__).with_name("fixtures")
KID="pareto-sop-sheets-parity"

def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def req(base,token,path,method="GET",payload=None,slug="supply-parity"):
    body=None if payload is None else json.dumps(payload).encode()
    headers={"x-company-slug":slug,"x-request-id":"sop-parity-request","Content-Type":"application/json"}
    if token: headers["Authorization"]=f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(base+path,data=body,method=method,headers=headers),timeout=20) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")
def wait(url,p,log):
    end=time.monotonic()+180
    while time.monotonic()<end:
        if p.poll() is not None: raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-4000:]}")
        try: urllib.request.urlopen(url,timeout=2).close(); return
        except OSError: time.sleep(.25)
    raise RuntimeError(f"server readiness timeout: {log.read_text(errors='replace')[-2000:]}")
TIMESTAMP_FIELDS={"created_at","updated_at"}
def equivalent(a,b,path="response"):
    if isinstance(a,dict) and isinstance(b,dict):
        assert a.keys()==b.keys(),f"{path}: keys Python={sorted(a)} Rust={sorted(b)}"
        for key in a: equivalent(a[key],b[key],f"{path}.{key}")
        return
    if isinstance(a,list) and isinstance(b,list):
        assert len(a)==len(b),f"{path}: list lengths Python={len(a)} Rust={len(b)}"
        for i,(x,y) in enumerate(zip(a,b)): equivalent(x,y,f"{path}[{i}]")
        return
    if path.rsplit(".",1)[-1] in TIMESTAMP_FIELDS:
        assert isinstance(a,str) and isinstance(b,str),f"{path}: timestamps must be strings, got {type(a).__name__}/{type(b).__name__}"
        try: datetime.fromisoformat(a.replace("Z","+00:00")); datetime.fromisoformat(b.replace("Z","+00:00"))
        except ValueError as e: raise AssertionError(f"{path}: invalid timestamp: {a!r} / {b!r}") from e
        return
    assert type(a) is type(b) and a==b,f"{path}: Python={a!r} ({type(a).__name__}) Rust={b!r} ({type(b).__name__})"
def main():
    if not PYTHON.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pgp,jp,pyp,rsp=(port() for _ in range(4)); issuer=f"http://127.0.0.1:{jp}"
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    server=ThreadingHTTPServer(("127.0.0.1",jp),JWKS); threading.Thread(target=server.serve_forever,daemon=True).start()
    now=datetime.now(timezone.utc)
    tokens={sub:jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for sub in ("sop-manager-sub","sop-reader-sub")}
    scratch=Path(tempfile.mkdtemp(prefix="pareto-sop-sheets-")); started=False; procs=[]; passed=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pgp}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); started=True
        urls=[]
        for db in ("sop_python","sop_rust"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pgp),"-U","postgres",db],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgp}/{db}"; urls.append(url)
            env=os.environ.copy();env["PGCLIENTENCODING"]="UTF8"
            for f in ("supply_api.psql","sop_sheets.sql"):
                subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(FIX/f)],check=True,stdout=subprocess.DEVNULL,env=env)
        common=os.environ.copy();common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-sop-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{pyp}","PYTHONPATH":str(ROOT/"backend")}
        rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rsp}"}
        if (ROOT/".cargo-vendas").is_dir(): rsenv["CARGO_HOME"]=str(ROOT/".cargo-vendas")
        if (ROOT/".rustup-vendas").is_dir(): rsenv["RUSTUP_HOME"]=str(ROOT/".rustup-vendas")
        subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        pl=(scratch/"py.log").open("w");rl=(scratch/"rs.log").open("w")
        procs=[subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(pyp),"--lifespan","off"],cwd=ROOT/"backend",env=pyenv,stdout=pl,stderr=pl),subprocess.Popen([str(ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe")],cwd=ROOT/"backend-rust",env=rsenv,stdout=rl,stderr=rl)]
        wait(f"http://127.0.0.1:{pyp}/health",procs[0],scratch/"py.log");wait(f"http://127.0.0.1:{rsp}/health",procs[1],scratch/"rs.log")
        bases=(f"http://127.0.0.1:{pyp}",f"http://127.0.0.1:{rsp}"); mgr=tokens["sop-manager-sub"]; reader=tokens["sop-reader-sub"]
        def check(label,path,method="GET",payload=None,token=mgr,slug="supply-parity",status=None):
            nonlocal passed
            a=req(bases[0],token,path,method,payload,slug);b=req(bases[1],token,path,method,payload,slug)
            assert a[0]==b[0],f"{label}: status Python={a[0]} Rust={b[0]} body={a[1]} / {b[1]}"
            if status is not None: assert a[0]==status,f"{label}: expected {status}, got {a[0]} {a[1]}"
            equivalent(a[1],b[1],label)
            passed+=1;print(f"PASS {label}: HTTP {a[0]}");return a[1]
        base="/api/v1/sales/sop"
        check("unauthenticated read",base+"/sheets",token=None,status=401)
        check("unauthorized write",base+"/sheets","POST",{"name":"Blocked","start_year":2026,"start_month":1,"end_year":2026,"end_month":12},token=reader,status=403)
        check("initial sheets",base+"/sheets")
        one=check("create sheet",base+"/sheets","POST",{"name":"Planejamento","start_year":2026,"start_month":2,"end_year":2026,"end_month":11}); sid=one["id"]
        second=check("create second sheet",base+"/sheets","POST",{"name":"Canal B","start_year":2026,"start_month":1,"end_year":2026,"end_month":12})
        target_id=second["id"]
        check("update sheet",f"{base}/sheets/{sid}","PUT",{"name":"Plano atualizado","display_order":4})
        check("add product",f"{base}/sheets/{sid}/products","POST",{"material_id":809})
        check("repeated product is idempotent",f"{base}/sheets/{sid}/products","POST",{"material_id":809})
        check("add another product",f"{base}/sheets/{sid}/products","POST",{"material_id":810})
        check("product ordering",f"{base}/sheets/{sid}/products/reorder","PUT",{"material_ids":[810,809,810]})
        check("list products persists order",f"{base}/sheets/{sid}/products")
        check("available products hide used/hidden",base+f"/available-products?sheet_id={sid}")
        # Python's list_sheet_products omits company ownership validation. Do not issue that
        # request to Python: Rust must reject the foreign sheet without exposing its rows.
        foreign_status,_=req(bases[1],mgr,f"{base}/sheets/1/products",slug="supply-parity-other")
        assert foreign_status==404,f"Rust must reject a foreign sheet product read; got HTTP {foreign_status}"
        passed+=1;print("PASS foreign sheet product read rejected by Rust (Python route intentionally not probed)")
        check("foreign sheet mutation denied",f"{base}/sheets/{sid}","PUT",{"name":"cross-tenant"},slug="supply-parity-other",status=404)
        check("move product",f"{base}/sheets/{sid}/products/810/move","PUT",{"target_sheet_id":target_id})
        existing=check("seed the same product in the target sheet",f"{base}/sheets/{target_id}/products","POST",{"material_id":809})
        check("move duplicate removes source",f"{base}/sheets/{sid}/products/809/move","PUT",{"target_sheet_id":target_id})
        assert check("source state after moves",f"{base}/sheets/{sid}/products")==[]
        target=check("target state after moves",f"{base}/sheets/{target_id}/products")
        assert [p["material_id"] for p in target]==[810,809] and target[1]["id"]==existing["id"]
        check("remove missing product is ok",f"{base}/sheets/{sid}/products/811","DELETE")
        check("remove product",f"{base}/sheets/{target_id}/products/810","DELETE")
        check("add a product to the sheet about to be deleted",f"{base}/sheets/{sid}/products","POST",{"material_id":809})
        check("delete sheet cascades products",f"{base}/sheets/{sid}","DELETE")
        assert [sheet["id"] for sheet in check("deleted sheet is absent",base+"/sheets")]==[target_id]
        check("company two remains isolated",base+"/sheets",slug="supply-parity-other")
        audit_sql="SELECT COALESCE(json_agg(json_build_object('company_id',company_id,'actor_type',actor_type,'actor_id',actor_id,'actor_name_snapshot',actor_name_snapshot,'action',action,'entity_type',entity_type,'entity_id',entity_id,'entity_label_snapshot',entity_label_snapshot,'outcome',outcome,'changes_json',changes_json,'source_client',source_client,'request_id',request_id) ORDER BY id),'[]'::json) FROM audit_events WHERE action LIKE 'sales.sop_sheet%'"
        audits=[]
        for url in urls:
            children=subprocess.run([str(PG/"psql.exe"),url,"-Atc",f"SELECT count(*) FROM sop_sheet_products WHERE sheet_id={sid}"],check=True,capture_output=True,text=True)
            assert children.stdout.strip()=="0","deleting a populated sheet left product rows"
            q=subprocess.run([str(PG/"psql.exe"),url,"-Atc",audit_sql],check=True,capture_output=True,text=True)
            rows=json.loads(q.stdout); assert rows,f"audit rows missing in {url}"
            for row in rows: row["changes_json"]=json.loads(row["changes_json"]) if row["changes_json"] else None
            audits.append(rows)
        assert audits[0]==audits[1],f"audit events differ: Python={audits[0]} Rust={audits[1]}"
        print("PASS matching audit events persisted in both independent databases")
        # Stress duplicate creation on one Rust sheet. The sheet row lock and unique constraint
        # must make concurrent retries return the same product and emit only one audit event.
        concurrency_path=f"{base}/sheets/{target_id}/products"
        with ThreadPoolExecutor(max_workers=12) as pool:
            replies=list(pool.map(lambda _:req(bases[1],mgr,concurrency_path,"POST",{"material_id":812}),range(12)))
        assert all(status==200 for status,_ in replies),f"concurrent idempotent add statuses: {[s for s,_ in replies]}"
        assert len({body["id"] for _,body in replies})==1,"concurrent retries returned different product rows"
        url=urls[1]
        q=subprocess.run([str(PG/"psql.exe"),url,"-Atc",f"SELECT count(*) || ':' || count(DISTINCT id) FROM sop_sheet_products WHERE sheet_id={target_id} AND material_id=812"],check=True,capture_output=True,text=True)
        assert q.stdout.strip()=="1:1",f"concurrent product persistence is not unique: {q.stdout.strip()}"
        q=subprocess.run([str(PG/"psql.exe"),url,"-Atc","SELECT count(*) FROM audit_events WHERE action='sales.sop_sheet_product_added' AND entity_label_snapshot='812'"],check=True,capture_output=True,text=True)
        assert q.stdout.strip()=="1",f"concurrent add emitted unexpected audit count: {q.stdout.strip()}"
        passed+=1;print("PASS 12 concurrent duplicate adds persisted once with one audit event")
        print(f"PASS {passed} HTTP/security/concurrency cases")
    finally:
        for p in procs:
            if p.poll() is None:p.terminate()
        for p in procs:
            try:p.wait(timeout=10)
            except subprocess.TimeoutExpired:p.kill()
        server.shutdown();server.server_close()
        if started:subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        # Keep logs/results available for diagnosis; all databases are under this disposable directory.
        print(f"Local parity artifacts: {scratch}")
if __name__=="__main__":main()
