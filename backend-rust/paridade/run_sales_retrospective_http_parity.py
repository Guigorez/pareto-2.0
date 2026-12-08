"""End-to-end Python/Rust retrospective parity with disposable PostgreSQL and local JWKS."""
from __future__ import annotations

import base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from run_dre_http_parity import bootstrap as bootstrap_dre

ROOT=Path(__file__).resolve().parents[2]
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY="dre-parity"
KID="pareto-retrospective-parity"

def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def call(base,token,path,company=COMPANY):
    req=urllib.request.Request(base+path,headers={"Authorization":f"Bearer {token}","x-company-slug":company})
    try:
        with urllib.request.urlopen(req,timeout=30) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")
def wait(url,proc,label,log):
    deadline=time.monotonic()+180
    while time.monotonic()<deadline:
        if proc.poll() is not None: raise RuntimeError(f"{label} exited: {log.read_text(errors='replace')[-5000:]}")
        try: urllib.request.urlopen(url,timeout=2).close();return
        except OSError: time.sleep(.25)
    raise RuntimeError(f"{label} readiness timeout")
def differences(a,b,path="$",limit=40):
    def summary(value):
        if isinstance(value, list): return f"<list length={len(value)}>"
        if isinstance(value, dict): return f"<object keys={len(value)}>"
        return value
    if type(a) in (int,float) and type(b) in (int,float): return [] if a==b else [(path,a,b)]
    if type(a) is not type(b): return [(path,a,b)]
    if isinstance(a,dict):
        out=[]
        for k in sorted(set(a)|set(b)):
            if k not in a or k not in b: out.append((f"{path}.{k}",summary(a.get(k,"<missing>")),summary(b.get(k,"<missing>"))))
            else: out.extend(differences(a[k],b[k],f"{path}.{k}",limit))
            if len(out)>=limit: break
        return out
    if isinstance(a,list):
        out=[]
        if len(a)!=len(b): out.append((f"{path}.length",len(a),len(b)))
        if path.endswith(".heatmap.matrix"):
            mismatches=[]
            for i,(x,y) in enumerate(zip(a,b)):
                for diff in differences(x,y,f"{path}[{i}]",limit):
                    mismatches.append(diff[0])
            if mismatches:
                out.append((f"{path}.field_differences",len(mismatches),mismatches[:3]))
            return out
        for i,(x,y) in enumerate(zip(a,b)):
            out.extend(differences(x,y,f"{path}[{i}]",limit))
            if len(out)>=limit: break
        return out
    return [] if a==b else [(path,a,b)]

def bootstrap(urls):
    for url in urls:
        bootstrap_dre(url)
    script=r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'); engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.execute(text("UPDATE sales SET order_hour=20,real_ads_cost=100,total_value=1300 WHERE company_id=1 AND erp_order_id=9001"))
  await c.execute(text("DELETE FROM sale_items WHERE company_id=1 AND sale_id=(SELECT id FROM sales WHERE company_id=1 AND erp_order_id=9001)"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-A','Produto A',2,300,100 FROM sales WHERE company_id=1 AND erp_order_id=9001"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-B','Produto B',1,550,100 FROM sales WHERE company_id=1 AND erp_order_id=9001"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-C','Produto C',1,150,60 FROM sales WHERE company_id=1 AND erp_order_id=9001"))
  await c.execute(text("INSERT INTO sales(company_id,erp_order_id,issue_date,total_value,total_cost,channel,status,items_count,items,uf,freight_value,difal_amount,order_hour) VALUES (1,9010,'2026-07-12',100,40,'SHOPEE','Faturado',1,'[]','SP',5,1,10),(1,9020,'2025-12-20',330,130,'Loja Virtual','Faturado',1,'[]','RJ',8,2,NULL),(1,9030,'2026-01-08',500,200,'MERCADO LIVRE','Faturado',1,'[]','RJ',8,2,NULL)"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-B','Produto B',1,100,20 FROM sales WHERE company_id=1 AND erp_order_id=9010"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-YEAR','Produto virada',1,330,130 FROM sales WHERE company_id=1 AND erp_order_id=9020"))
  await c.execute(text("INSERT INTO sale_items(sale_id,company_id,code,name,quantity,price,cost) SELECT id,1,'SKU-YEAR','Produto virada',1,500,200 FROM sales WHERE company_id=1 AND erp_order_id=9030"))
  await c.execute(text("INSERT INTO ad_spend(company_id,product_sku,channel,spend_date,spent,budget,ads_category,import_managed,orders_with_ads,total_orders,impressions,clicks,revenue,items_sold,add_to_cart,created_at,updated_at) VALUES (1,'SKU-A','SHOPEE','2026-08-10',50,60,'DIARIO',false,2,5,0,0,0,0,0,now(),now())"))
  await c.execute(text("INSERT INTO refunds(company_id,order_id,customer_name,request_date,amount,reason,status) VALUES (1,'R-1','Cliente','2026-08-11 12:00:00',20,'Defeito','APPROVED'),(1,'R-2','Cliente','2026-08-12 12:00:00',10,'Defeito','PENDING')"))
  await c.execute(text("INSERT INTO smart_goals(company_id,year,month,target_revenue,target_orders,target_items,status,created_at,updated_at) VALUES (1,2026,8,800,10,20,'active',now(),now()),(1,2026,1,450,2,2,'active',now(),now())"))
  await c.execute(text("INSERT INTO mercado_livre_orders(company_id,ml_order_id,date_created,status,total_amount,total_shipping_cost,buyer_shipping_cost) VALUES (1,77001,'2026-01-08 21:45:00','paid',500,0,0)"))
 await engine.dispose()
asyncio.run(main())'''
    for url in urls:
        env=os.environ.copy();env.update(DATABASE_URL=url,PYTHONPATH=str(ROOT/"backend"));subprocess.run([str(PYTHON),"-c",script],cwd=ROOT/"backend",env=env,check=True)
    schema_script=r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://'); engine=create_async_engine(url)
 async with engine.connect() as c:
  rows=(await c.execute(text("SELECT table_name,column_name,data_type,udt_name FROM information_schema.columns WHERE table_schema='public' AND (table_name,column_name) IN (('sales','id'),('sales','items'),('ad_spend','spent'),('ad_spend','spend_date')) ORDER BY table_name,column_name"))).all()
  print('Retrospective PostgreSQL column types:', '; '.join(f'{r.table_name}.{r.column_name}={r.data_type} ({r.udt_name})' for r in rows))
 await engine.dispose()
asyncio.run(main())'''
    for url in urls:
        env=os.environ.copy();env.update(DATABASE_URL=url,PYTHONPATH=str(ROOT/"backend"));subprocess.run([str(PYTHON),"-c",schema_script],cwd=ROOT/"backend",env=env,check=True)

def main():
    if not PYTHON.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe")): raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port,jwks_port,py_port,rs_port=(port() for _ in range(4));issuer=f"http://127.0.0.1:{jwks_port}";key=rsa.generate_private_key(public_exponent=65537,key_size=2048);pub=key.public_key().public_numbers();jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404);self.send_header("Content-Type","application/json");self.end_headers();self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),JWKS);threading.Thread(target=jwks_server.serve_forever,daemon=True).start();scratch=Path(tempfile.mkdtemp(prefix="pareto-retrospective-parity-"));started=False;procs=[];failures=0;logs=[]
    now=datetime.now(timezone.utc);tokens={sub:jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for sub in ("dre-admin-sub","dre-viewer-sub")}
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL);started=True
        dbs=("pareto_retrospective_python","pareto_retrospective_rust");urls=[]
        for db in dbs: subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",db],check=True);urls.append(f"postgresql://postgres@127.0.0.1:{pg_port}/{db}")
        bootstrap(urls)
        common=os.environ.copy();common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-retrospective-parity")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")};rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        for keyname in (".cargo-vendas",".rustup-vendas"):
            if (ROOT/keyname).is_dir():rsenv["CARGO_HOME" if "cargo" in keyname else "RUSTUP_HOME"]=str(ROOT/keyname)
        subprocess.run(["cargo","build","--quiet","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        for name in ("python.log","rust.log"):logs.append((scratch/name).open("w",encoding="utf8"))
        procs=[subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=logs[0],stderr=logs[0]),subprocess.Popen([str(ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe")],cwd=ROOT/"backend-rust",env=rsenv,stdout=logs[1],stderr=logs[1])]
        wait(f"http://127.0.0.1:{py_port}/health",procs[0],"Python",scratch/"python.log");wait(f"http://127.0.0.1:{rs_port}/health",procs[1],"Rust",scratch/"rust.log");bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        cases=[("August metrics and complete retrospective","/api/v1/sales/analytics/retrospective?year=2026&month=8",tokens["dre-admin-sub"],COMPANY,200),("January rollover and ML timestamp priority","/api/v1/sales/analytics/retrospective?year=2026&month=1",tokens["dre-admin-sub"],COMPANY,200),("empty month","/api/v1/sales/analytics/retrospective?year=2024&month=2",tokens["dre-admin-sub"],COMPANY,200),("other authorized tenant","/api/v1/sales/analytics/retrospective?year=2026&month=8",tokens["dre-viewer-sub"],"dre-parity-other",200),("tenant denial","/api/v1/sales/analytics/retrospective?year=2026&month=8",tokens["dre-viewer-sub"],"dre-parity-no-access",403),("invalid month","/api/v1/sales/analytics/retrospective?year=2026&month=13",tokens["dre-admin-sub"],COMPANY,400)]
        results={}
        cases.append(("Home request with the default period","/api/v1/sales/analytics/retrospective",tokens["dre-admin-sub"],COMPANY,200))
        for label,path,token,company,expected in cases:
            py=call(bases[0],token,path,company);rs=call(bases[1],token,path,company);diff=differences(py[1],rs[1])
            if label == "invalid month":
                if py[0]!=500 or rs[0]!=400: print(f"DIFF {label}: expected legacy HTTP 500 / explicit Rust HTTP 400; got {py[0]}/{rs[0]}");failures+=1
                else: print("EXPECTED DIFFERENCE invalid month: Python HTTP 500 (legacy validation failure), Rust HTTP 400 (explicit validation)")
            elif py[0]!=expected or rs[0]!=expected or diff: print(f"DIFF {label}: HTTP {py[0]}/{rs[0]} {diff[:8]}");failures+=1
            else: print(f"OK {label}: HTTP {expected}")
            results[label]=py
        august=results["August metrics and complete retrospective"][1]
        if august and august.get("summary",{}).get("total_revenue")!=1300: print("FAIL August revenue fixture",august.get("summary"));failures+=1
        if august and (len(august.get("podium",[]))!=4 or august["podium"][0].get("sku")!="SKU-A" or august["podium"][-1].get("sku")!="SKU-B"): print("FAIL SKU podium fixture",august.get("podium"));failures+=1
        if august: print("MEASURED August podium:", [(item.get("sku"),item.get("metric_label"),item.get("metric_value")) for item in august.get("podium",[])])
        if august and (august.get("ads",{}).get("total_spend")!=50 or august.get("ads",{}).get("attributed_revenue")!=1300): print("FAIL Ads fixture",august.get("ads"));failures+=1
        if august: print("MEASURED August Ads:", august.get("ads"))
        if august and (august.get("post_sales",{}).get("total_refunds_count")!=2 or august["post_sales"].get("top_reason")!="Defeito"): print("FAIL refund fixture",august.get("post_sales"));failures+=1
        jan=results["January rollover and ML timestamp priority"][1]
        if jan and (jan.get("period",{}).get("start_date")!="2026-01-01" or jan.get("summary",{}).get("previous_month_revenue")!=330 or jan.get("heatmap",{}).get("peak_slot",{}).get("hour")!=21): print("FAIL year rollover/hour-priority fixture",jan.get("period"),jan.get("summary"),jan.get("heatmap",{}).get("peak_slot"));failures+=1
        empty=results["empty month"][1]
        if empty and (empty.get("summary",{}).get("total_orders")!=0 or empty.get("podium") or empty.get("heatmap",{}).get("dayparting_insight") is None): print("FAIL empty-period assertions",empty.get("summary"));failures+=1
        print(f"Retrospective HTTP parity failures: {failures}")
        if failures:
            py_lines=(scratch/"python.log").read_text(errors="replace").splitlines()
            rs_lines=(scratch/"rust.log").read_text(errors="replace").splitlines()
            print("Python diagnostic:",[line.strip() for line in py_lines if "ValueError:" in line][-3:])
            print("Rust diagnostics:",[line.strip() for line in rs_lines if "retrospective" in line][-8:])
        return int(bool(failures))
    finally:
        for p in reversed(procs):
            if p.poll() is None:p.terminate();p.wait(timeout=10)
        for f in logs:f.close()
        jwks_server.shutdown()
        if started:subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"stop","-m","fast"],stdout=subprocess.DEVNULL,check=False)
        shutil.rmtree(scratch,ignore_errors=True)

if __name__=="__main__":raise SystemExit(main())
