"""HTTP parity for S&OP targets on disposable PostgreSQL 18 databases."""
from __future__ import annotations
import base64, importlib.util, json, os, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY="sales-goals-parity"; KID="pareto-sop-targets-parity"
GOALS=Path(__file__).with_name("run_sales_goals_http_parity.py")
BASE="/api/v1/sales/sop"; TARGETS=BASE+"/targets"; BATCH=BASE+"/batch-adjust-targets"

def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def request(base,token,path,method="GET",body=None,slug=COMPANY):
    headers={"x-company-slug":slug,"x-request-id":"sop-targets-parity","Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),method=method,headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=25) as r:return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:return e.code,json.loads(e.read() or b"null")
def wait(url,p,log):
    end=time.monotonic()+180
    while time.monotonic()<end:
        if p.poll() is not None:raise RuntimeError(log.read_text(errors="replace")[-4000:])
        try: urllib.request.urlopen(url,timeout=2).close();return
        except OSError:time.sleep(.25)
    raise RuntimeError("server readiness timeout")
def sql(url,query):
    return subprocess.check_output([str(PG/"psql.exe"),url,"-Atc",query],text=True).strip()
def main():
    if not PYTHON.is_file() or any(not (PG/x).is_file() for x in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pgp,jp,pyp,rsp=(port() for _ in range(4));issuer=f"http://127.0.0.1:{jp}"
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048);pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path=="/.well-known/jwks.json" else 404);self.send_header("Content-Type","application/json");self.end_headers();self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_):pass
    jwks_server=ThreadingHTTPServer(("127.0.0.1",jp),Handler);threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
    now=datetime.now(timezone.utc);tokens={s:jwt.encode({"sub":s,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for s in ("goal-admin-sub","goal-manager-sub","goal-reader-sub")}
    scratch=Path(tempfile.mkdtemp(prefix="pareto-sop-targets-"));started=False;procs=[];passed=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pgp}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL);started=True
        urls=[]
        spec=importlib.util.spec_from_file_location("goal_setup",GOALS);setup=importlib.util.module_from_spec(spec);spec.loader.exec_module(setup)
        for name in ("targets_python","targets_rust"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pgp),"-U","postgres",name],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pgp}/{name}";setup.bootstrap(url);urls.append(url)
        # Make both bases identical and seed tie-rounding, empty, and matrix-visible periods.
        seed="INSERT INTO sop_targets(company_id,material_id,year,month,target_qty,target_price,planned_purchase_qty,created_at,updated_at) VALUES (1,7001,2027,1,1,20,2,now(),now()),(1,7001,2027,2,3,21,3,now(),now()),(1,7001,2027,3,5,22,4,now(),now()),(1,7001,2027,4,7,23,5,now(),now()),(1,7001,2027,5,9,24,6,now(),now()),(2,7001,2027,2,999,20,0,now(),now()) ON CONFLICT(company_id,material_id,year,month) DO NOTHING"
        for url in urls:subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",seed],check=True,stdout=subprocess.DEVNULL)
        for url in urls:subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c","INSERT INTO sop_sheets(id,company_id,name,start_year,start_month,end_year,end_month,display_order,created_at,updated_at) VALUES (3,1,'Empty targets sheet',2026,1,2026,12,3,now(),now())"],check=True,stdout=subprocess.DEVNULL)
        for url in urls:
            grant="INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('sales.sop_manage','sales','sop_manage',false,now(),now()) ON CONFLICT(key) DO NOTHING; INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 1,id,now() FROM access_capabilities WHERE key='sales.sop_manage' ON CONFLICT DO NOTHING; INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('goal-manager',2,'user',false); INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (3,2,'goal-manager-other','Goal Manager Other','company',true,true,now(),now()); INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (2,'goal-manager',3,true,now(),now()); INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT 3,id,now() FROM access_capabilities WHERE key='sales.sop_manage'"
            subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",grant],check=True,stdout=subprocess.DEVNULL)
        common=os.environ.copy();common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="sop-targets-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{pyp}","PYTHONPATH":str(ROOT/"backend")};rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rsp}"}
        for v,k in ((ROOT/".cargo-vendas","CARGO_HOME"),(ROOT/".rustup-vendas","RUSTUP_HOME")):
            if v.is_dir():rsenv[k]=str(v)
        subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        pl=(scratch/"py.log").open("w");rl=(scratch/"rs.log").open("w")
        procs=[subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(pyp),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=pl,stderr=pl),subprocess.Popen([str(ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe")],cwd=ROOT/"backend-rust",env=rsenv,stdout=rl,stderr=rl)]
        wait(f"http://127.0.0.1:{pyp}/health",procs[0],scratch/"py.log");wait(f"http://127.0.0.1:{rsp}/health",procs[1],scratch/"rs.log")
        bases=(f"http://127.0.0.1:{pyp}",f"http://127.0.0.1:{rsp}");admin=tokens["goal-manager-sub"]
        def check(label,path,method="POST",body=None,token=admin,slug=COMPANY,expected=200):
            nonlocal passed
            a=request(bases[0],token,path,method,body,slug);b=request(bases[1],token,path,method,body,slug)
            assert a[0]==b[0] and a[0]==expected,f"{label}: Python={a} Rust={b} expected={expected}"
            if expected < 400: assert a[1]==b[1],f"{label}: response mismatch Python={a[1]} Rust={b[1]}"
            passed+=1;print(f"PASS {label} HTTP {a[0]}");return a[1]
        check("missing JWT",TARGETS,body={"updates":[]},token=None,expected=401)
        check("insufficient capability",TARGETS,body={"updates":[]},token=tokens["goal-reader-sub"],expected=403)
        check("partial update leaves omitted fields unchanged",TARGETS,body={"updates":[{"material_id":7001,"year":2027,"month":2,"target_qty":3}]})
        check("create target with omitted fields",TARGETS,body={"updates":[{"material_id":7001,"year":2027,"month":6,"target_price":31.25}]})
        check("empty save",TARGETS,body={"updates":[]})
        check("batch ties-to-even and explicit material",BATCH,body={"sheet_id":1,"percent_adjustment":50,"start_year":2027,"start_month":1,"end_year":2027,"end_month":5,"material_ids":[7001]})
        check("empty period is audited",BATCH,body={"sheet_id":1,"percent_adjustment":25,"start_year":2030,"start_month":1,"end_year":2030,"end_month":1,"material_ids":[7001]})
        check("unbounded end period",BATCH,body={"sheet_id":1,"percent_adjustment":0,"start_year":2027,"start_month":6})
        check("empty sheet returns zero without audit",BATCH,body={"sheet_id":3,"percent_adjustment":10,"start_year":2026,"start_month":1})
        assert sql(urls[1],"SELECT count(*) FROM audit_events WHERE action='sales.sop_targets_batch_adjusted'")=="3","empty sheet unexpectedly emitted audit"
        foreign=request(bases[1],admin,BATCH,"POST",{"sheet_id":1,"percent_adjustment":10,"start_year":2026,"start_month":1},"other-goals")
        assert foreign[0]==404,f"Rust must reject another company's sheet: {foreign}"
        assert sql(urls[1],"SELECT count(*) FROM audit_events WHERE action='sales.sop_targets_batch_adjusted'")=="3","foreign sheet request must not write audit"
        passed+=1;print("PASS foreign company's sheet denied by Rust with HTTP 404")
        absent=request(bases[1],admin,BATCH,"POST",{"sheet_id":99999,"percent_adjustment":10,"start_year":2026,"start_month":1})
        assert absent[0]==404,f"Rust must reject missing sheet: {absent}"
        passed+=1;print("PASS absent sheet rejected with HTTP 404")
        # Matrix read after saved targets: compare both read implementations without changing its module.
        q=f"{BASE}/matrix?sheet_id=1&start_year=2027&start_month=1&end_year=2027&end_month=6"
        a=request(bases[0],admin,q,"GET");b=request(bases[1],admin,q,"GET")
        assert a[0]==b[0]==200 and a[1]==b[1],f"matrix after target save differs: {a} / {b}"
        matrix_row=next((r for r in a[1].get("rows",[]) if r.get("material_id")==7001),None)
        assert matrix_row is not None,"saved material absent from matrix"
        feb=next((m for m in matrix_row.get("months",[]) if m.get("year")==2027 and m.get("month")==2),None)
        assert feb and feb.get("target_qty")==4 and feb.get("target_price")==21,"matrix does not expose adjusted quantity with preserved price"
        passed+=1;print("PASS matrix read reflects saved target values")
        check("negative adjustment clamps quantities at zero",BATCH,body={"sheet_id":1,"percent_adjustment":-150,"start_year":2027,"start_month":1,"end_year":2027,"end_month":5,"material_ids":[7001]})
        # Repeat same key in a single body, then stress simultaneous first inserts on Rust.
        check("repeated key in one save",TARGETS,body={"updates":[{"material_id":7001,"year":2027,"month":7,"target_qty":3},{"material_id":7001,"year":2027,"month":7,"target_price":42}]})
        check("negative target value remains compatible",TARGETS,body={"updates":[{"material_id":7001,"year":2027,"month":8,"target_qty":-2}]})
        expected="0|20.00|2;0|21.00|3;0|22.00|4;0|23.00|5;0|24.00|6;0|31.25|0;3|42.00|0;-2|0.00|0"
        actual=sql(urls[1],"SELECT string_agg(target_qty||'|'||to_char(target_price,'FM999999990.00')||'|'||planned_purchase_qty,';' ORDER BY month) FROM sop_targets WHERE company_id=1 AND material_id=7001 AND year=2027 AND month BETWEEN 1 AND 8")
        assert actual==expected,f"target fields were not updated as expected: {actual}"
        assert sql(urls[1],"SELECT count(*) FROM sop_targets WHERE company_id=2 AND material_id=7001 AND year=2027 AND month=2 AND target_qty=999")=="1","writes crossed company boundary"
        assert sql(urls[1],"SELECT count(*) FROM audit_events WHERE action='sales.sop_targets_updated' AND actor_id='goal-manager'")=="5","user identity was not attributed correctly"
        passed+=1;print("PASS persisted quantity/price/purchase effects, tenant isolation, and actor identity")
        with ThreadPoolExecutor(max_workers=12) as pool:
            replies=list(pool.map(lambda i:request(bases[1],admin,TARGETS,"POST",{"updates":[{"material_id":7999,"year":2027,"month":1,"target_qty":i+1}] }),range(12)))
        assert all(s==200 and b=={"status":"ok"} for s,b in replies),f"concurrent statuses/bodies: {replies}"
        assert sql(urls[1],"SELECT count(*) FROM sop_targets WHERE company_id=1 AND material_id=7999 AND year=2027 AND month=1")=="1"
        assert int(sql(urls[1],"SELECT count(*) FROM audit_events WHERE action='sales.sop_targets_updated'"))>=12
        passed+=1;print("PASS 12 concurrent writes to one new key persist one row")
        for url in urls:
            rows=json.loads(sql(url,"SELECT COALESCE(json_agg(json_build_object('actor_type',actor_type,'actor_id',actor_id,'actor_name_snapshot',actor_name_snapshot,'action',action,'entity_type',entity_type,'entity_id',entity_id,'outcome',outcome,'changes_json',changes_json,'source_client',source_client,'request_id',request_id) ORDER BY id),'[]'::json) FROM audit_events WHERE action LIKE 'sales.sop_targets%' AND changes_json NOT LIKE '%7999%'") or "[]")
            for row in rows:row["changes_json"]=json.loads(row["changes_json"]) if row["changes_json"] else None
            if url==urls[0]: audits=rows
            else: assert rows==audits,f"audit mismatch Python/Rust: {audits} / {rows}"
        passed+=1;print("PASS audit records match across implementations")
        # Two sheets in the same company can reference the same target row.
        sql(urls[1], "INSERT INTO sop_sheet_products(sheet_id,material_id,initial_stock,display_order,created_at) VALUES (3,7001,0,1,now()); UPDATE sop_targets SET target_qty=10 WHERE company_id=1 AND material_id=7001 AND year=2027 AND month=6")
        def increase(sheet_id):
            return request(bases[1],admin,BATCH,"POST",{"sheet_id":sheet_id,"percent_adjustment":10,"start_year":2027,"start_month":6,"end_year":2027,"end_month":6})
        with ThreadPoolExecutor(max_workers=8) as pool:
            replies=list(pool.map(increase,[1,3]*4))
        assert all(s==200 and b=={"status":"ok","updated_count":1} for s,b in replies), replies
        expected_qty=10
        for _ in replies:
            expected_qty=round(expected_qty*1.1)
        assert sql(urls[1],"SELECT target_qty FROM sop_targets WHERE company_id=1 AND material_id=7001 AND year=2027 AND month=6")==str(expected_qty)
        passed+=1;print("PASS 8 simultaneous adjustments across two sheets preserve every increase")
        print(f"PASS {passed} HTTP/persistence/audit cases")
    finally:
        for p in procs:
            if p.poll() is None:p.terminate()
        for p in procs:
            try:p.wait(timeout=10)
            except subprocess.TimeoutExpired:p.kill()
        jwks_server.shutdown();jwks_server.server_close()
        if started:subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        print(f"Disposable parity artifacts: {scratch}")
if __name__=="__main__":main()
