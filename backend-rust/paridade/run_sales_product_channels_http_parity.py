"""Compare product channel analytics HTTP responses against disposable PostgreSQL 18 and local JWKS."""
from __future__ import annotations

import base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
FIX=Path(__file__).with_name("fixtures")
KID="pareto-product-channels-parity"

def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]

def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()

def call(base,token,path,company="parity-fixture"):
    req=urllib.request.Request(base+path,headers={"Authorization":f"Bearer {token}","x-company-slug":company})
    try:
        with urllib.request.urlopen(req,timeout=20) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")

def wait(url,proc,log):
    end=time.monotonic()+180
    while time.monotonic()<end:
        if proc.poll() is not None: raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-3000:]}")
        try: urllib.request.urlopen(url,timeout=2).close(); return
        except OSError: time.sleep(.25)
    raise RuntimeError("server readiness timeout")

def main():
    if not PYTHON.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port,jwks_port,py_port,rs_port=(port() for _ in range(4))
    issuer=f"http://127.0.0.1:{jwks_port}"; key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    server=ThreadingHTTPServer(("127.0.0.1",jwks_port),JWKS); threading.Thread(target=server.serve_forever,daemon=True).start()
    now=datetime.now(timezone.utc); token=jwt.encode({"sub":"parity-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
    scratch=Path(tempfile.mkdtemp(prefix="pareto-product-channels-")); started=False; procs=[]; failures=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); started=True
        urls=[]
        for name in ("channels_python","channels_rust"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pg_port}/{name}"; urls.append(url)
            for fixture in (FIX/"sales_dashboard.sql",FIX/"sales_product_channels.sql"):
                psql_env=os.environ.copy(); psql_env["PGCLIENTENCODING"]="UTF8"
                subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(fixture)],check=True,stdout=subprocess.DEVNULL,env=psql_env)
            tie_and_ads_sql = """
                INSERT INTO ads_product_groups (id,company_id,code,name,channel,status) VALUES
                    (10,1,'ALPHA_GLOBAL','Alpha Global','GLOBAL','active'),
                    (20,1,'CAMP-SHOPEE','Shopee Campaign','SHOPEE','active');
                INSERT INTO ads_product_group_items (company_id,group_id,product_sku,is_primary) VALUES
                    (1,10,'SKU Árvore Teste',true),
                    (1,10,'SKU Árvore Teste Secundário',false),
                    (1,20,'SKU Árvore Teste',true);
                INSERT INTO ad_spend (company_id,product_sku,channel,spend_date,spent) VALUES
                    (1,'SKU Árvore Teste','SHOPEE','2026-04-20',12);
                INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,channel,status,uf,city) VALUES
                    (8810,1,8810,'2026-04-25',40,'PRIMEIRO EMPATE','entregue','SP','Cidade Alfa'),
                    (8811,1,8811,'2026-04-26',80,'SEGUNDO EMPATE','entregue','SP','Cidade Gama'),
                    (8812,1,8812,'2026-04-27',40,'PRIMEIRO EMPATE','entregue','SP','Cidade Beta');
                INSERT INTO sale_items (sale_id,company_id,code,name,quantity,price,cost,real_commission) VALUES
                    (8810,1,'88001','Coração Azul',1,40,12.5,0),
                    (8811,1,'88001','Coração Azul',1,80,12.5,0),
                    (8812,1,'88001','Coração Azul',1,40,12.5,0);
                UPDATE sale_items SET cost=99 WHERE sale_id=8802 AND code='88001';
                INSERT INTO sales (id,company_id,erp_order_id,issue_date,total_value,channel,status,items) VALUES
                    (8813,1,8813,'2026-04-28',100,'LEGACY FALLBACK','entregue',
                     '[{"code":"LEGACY-ONLY","quantity":2,"price":30,"total":60,"cost_price":9}]');
            """
            subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",tie_and_ads_sql],check=True,stdout=subprocess.DEVNULL)
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-product-channels-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        if (ROOT/".cargo-vendas").is_dir(): rsenv["CARGO_HOME"]=str(ROOT/".cargo-vendas")
        if (ROOT/".rustup-vendas").is_dir(): rsenv["RUSTUP_HOME"]=str(ROOT/".rustup-vendas")
        subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
        pylog=(scratch/"py.log").open("w"); rslog=(scratch/"rs.log").open("w")
        procs=[subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","debug"],cwd=ROOT/"backend",env=pyenv,stdout=pylog,stderr=pylog),subprocess.Popen([str(ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe")],cwd=ROOT/"backend-rust",env=rsenv,stdout=rslog,stderr=rslog)]
        wait(f"http://127.0.0.1:{py_port}/health",procs[0],scratch/"py.log"); wait(f"http://127.0.0.1:{rs_port}/health",procs[1],scratch/"rs.log")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        sku=urllib.parse.quote("SKU Árvore Teste",safe="")
        cases=[("multiple channels and date",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30"),
               ("single channel filter",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30&channel=SHOPEE"),
               ("multiple channel filter",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30&channels=SHOPEE,MERCADO%20LIVRE"),
               ("period excludes May",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-05-01&end_date=2026-05-31"),
               ("default current-month dates",f"/api/v1/sales/analytics/product/{sku}/channels"),
               ("legacy item fallback",f"/api/v1/sales/analytics/product/ALL/channels?start_date=2026-04-01&end_date=2026-04-30"),
               ("repeated revenue ties and city ties",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-25&end_date=2026-04-30"),
               ("missing SKU", "/api/v1/sales/analytics/product/ABSENT-SKU/channels?start_date=2026-04-01&end_date=2026-04-30"),
               ("unauthorized company",f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30")]
        for label,path in cases:
            company="parity-no-access" if label=="unauthorized company" else "parity-fixture"
            py=call(bases[0],token,path,company); rs=call(bases[1],token,path,company)
            if py!=rs: print(f"DIFF {label}: Python={py} Rust={rs}"); failures+=1
            elif py[0]!=(403 if label=="unauthorized company" else 200): print(f"FAIL {label}: {py}"); failures+=1
            else: print(f"OK {label}: HTTP {py[0]}")
            if label=="multiple channels and date" and py[0]==200:
                data={item["channel"]:item for item in py[1]}
                if not all(k in data for k in ("SHOPEE","MERCADO LIVRE")) or not all(data["SHOPEE"][k] for k in ("total_revenue","items_sold","commission_amount","freight_amount","tax_amount","logistics_amount","ads_spend","tax_credit","difal","cost","margin_amount")):
                    print(f"FAIL nonzero multi-channel response/shape: {py[1]}"); failures+=1
                if data.get("SHOPEE",{}).get("ads_spend") != 9.0:
                    print(f"FAIL global Ads group selection/member allocation: {py[1]}"); failures+=1
                if data.get("MERCADO LIVRE",{}).get("cost") != 25.0:
                    print(f"FAIL inventory cost must win over sale-item cost fallback: {py[1]}"); failures+=1
            if label=="single channel filter" and py[0]==200 and [x["channel"] for x in py[1]]!=["SHOPEE"]: print(f"FAIL single channel filter: {py[1]}"); failures+=1
            if label=="multiple channel filter" and py[0]==200 and {x["channel"] for x in py[1]}!={"SHOPEE","MERCADO LIVRE"}: print(f"FAIL multiple channel filter: {py[1]}"); failures+=1
            if label=="period excludes May" and py[0]==200 and not py[1]: print(f"FAIL period fixture unexpectedly empty: {py[1]}"); failures+=1
            if label=="legacy item fallback" and py[0]==200:
                legacy={item["channel"]:item for item in py[1]}.get("LEGACY FALLBACK")
                if legacy is None or legacy["total_revenue"] != 100.0 or legacy["cost"] != 18.0:
                    print(f"FAIL legacy JSON item fallback: {py[1]}"); failures+=1
            if label=="repeated revenue ties and city ties" and py[0]==200:
                expected=["PRIMEIRO EMPATE","SEGUNDO EMPATE"]
                for response_name,response in (("Python",py),("Rust",rs)):
                    rows={item["channel"]:item for item in response[1]}
                    tied=[item["channel"] for item in response[1] if item["channel"] in expected]
                    if tied != expected or rows.get("PRIMEIRO EMPATE",{}).get("top_cities") != ["Cidade Alfa - SP","Cidade Beta - SP"]:
                        print(f"FAIL {response_name} first-seen tie ordering: {response[1]}"); failures+=1
                repeat=call(bases[1],token,path)
                if repeat != rs:
                    print(f"FAIL Rust repeated tie result changed: first={rs} second={repeat}"); failures+=1
            if label=="missing SKU" and py[0]==200 and py[1]: print(f"FAIL missing SKU: {py[1]}"); failures+=1
        other=call(bases[0],token,f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30","parity-secondary"); other_rs=call(bases[1],token,f"/api/v1/sales/analytics/product/{sku}/channels?start_date=2026-04-01&end_date=2026-04-30","parity-secondary")
        if other!=other_rs or not other[1] or other[1][0]["total_revenue"]!=999.0: print(f"FAIL second company isolation: Python={other} Rust={other_rs}"); failures+=1
        else: print("OK second company isolation and nonzero value")
        print(f"Product channels HTTP parity failures: {failures}")
        if failures:
            print("PYTHON LOG:", (scratch/"py.log").read_text(errors="replace")[-5000:].encode("utf-8",errors="replace").decode("utf-8"))
            print("RUST LOG:", (scratch/"rs.log").read_text(errors="replace")[-5000:].encode("utf-8",errors="replace").decode("utf-8"))
        return int(bool(failures))
    finally:
        for p in reversed(procs):
            if p.poll() is None: p.terminate(); p.wait(timeout=10)
        server.shutdown()
        if started: subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"stop","-m","fast"],stdout=subprocess.DEVNULL,check=False)
        shutil.rmtree(scratch,ignore_errors=True)

if __name__=="__main__": raise SystemExit(main())
