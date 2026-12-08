"""Run HTTP parity for GET /api/v1/sales/ and top-products on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse, base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
FIX=Path(__file__).with_name("fixtures")
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"
PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
KID="pareto-sales-listings-parity"

def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def call(base,token,path,company="parity-fixture"):
    headers = {"x-company-slug": company}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req=urllib.request.Request(base+path,headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=20) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")
def wait(base,proc,log):
    end=time.monotonic()+120
    while time.monotonic()<end:
        if proc.poll() is not None: raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-3000:]}")
        try: urllib.request.urlopen(base+"/health",timeout=2).close(); return
        except OSError: time.sleep(.25)
    raise RuntimeError("server readiness timeout")
def canon(value):
    if isinstance(value,float): return round(value,6)
    if isinstance(value,list): return [canon(v) for v in value]
    if isinstance(value,dict): return {k:canon(v) for k,v in value.items()}
    return value

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--rust-bin",type=Path,help="Use an already-built Rust API executable")
    ap.add_argument("--python-port",type=int,default=0); ap.add_argument("--rust-port",type=int,default=0)
    ap.add_argument("--pg-bin",type=Path,default=PG)
    args=ap.parse_args()
    for exe in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe"):
        if not (args.pg_bin/exe).is_file(): raise SystemExit(f"PostgreSQL 18 binary not found: {args.pg_bin/exe}")
    if not PYTHON.is_file(): raise SystemExit(f"Backend venv not found: {PYTHON}")
    py_port=args.python_port or port(); rs_port=args.rust_port or port(); pg_port=port(); jwks_port=port()
    from cryptography.hazmat.primitives.asymmetric import rsa
    import jwt
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    jwks_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),JWKS); threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
    issuer=f"http://127.0.0.1:{jwks_port}"; now=datetime.now(timezone.utc)
    token=jwt.encode({"sub":"parity-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
    scratch=Path(tempfile.mkdtemp(prefix="pareto-sales-listings-")); started=False; procs=[]; logs=[]
    try:
        pg=args.pg_bin
        subprocess.run([str(pg/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(pg/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); started=True
        db_name = "sales_listings_parity"
        dburl = f"postgresql://postgres@127.0.0.1:{pg_port}/{db_name}"
        subprocess.run(
            [str(pg / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", "-w", db_name],
            check=True, timeout=15,
        )
        env=os.environ.copy(); env["PGCLIENTENCODING"]="UTF8"
        for file in ("sales_dashboard.sql","sales_listings.sql"):
            subprocess.run([str(pg/"psql.exe"),dburl,"-v","ON_ERROR_STOP=1","-f",str(FIX/file)],check=True,stdout=subprocess.DEVNULL,env=env)
        common=os.environ.copy(); common.update(DATABASE_URL=dburl,CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-sales-listings-parity-only",PARETO_PARITY_BEARER=token,PARETO_PARITY_COMPANY="parity-fixture")
        pyenv=common|{"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rsenv=common|{"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        for key,path in (("CARGO_HOME",ROOT/".cargo-vendas"),("RUSTUP_HOME",ROOT/".rustup-vendas")):
            if path.is_dir(): rsenv[key]=str(path)
        if args.rust_bin:
            rust_bin=args.rust_bin.resolve()
            if not rust_bin.is_file(): raise SystemExit(f"Rust executable not found: {rust_bin}")
        else:
            subprocess.run(["cargo","build","--locked","--offline","--bin","pareto-sales-api"],cwd=ROOT/"backend-rust",env=rsenv,check=True)
            rust_bin=ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe"
        logs.append((scratch/"python.log").open("w", encoding="utf-8"))
        logs.append((scratch/"rust.log").open("w", encoding="utf-8"))
        procs.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off"],cwd=ROOT/"backend",env=pyenv,stdout=logs[0],stderr=logs[0]))
        procs.append(subprocess.Popen([str(rust_bin)],cwd=ROOT/"backend-rust",env=rsenv,stdout=logs[1],stderr=logs[1]))
        pybase=f"http://127.0.0.1:{py_port}"; rsbase=f"http://127.0.0.1:{rs_port}"
        wait(pybase,procs[0],scratch/"python.log"); wait(rsbase,procs[1],scratch/"rust.log")
        cases=[
          ("sales paginadas e ordenadas", "/api/v1/sales/?start_date=2026-04-10&end_date=2026-04-12&offset=0&limit=2", "parity-fixture"),
          ("sales offset", "/api/v1/sales/?start_date=2026-04-10&end_date=2026-04-12&offset=1&limit=2", "parity-fixture"),
          ("sales sem resultados", "/api/v1/sales/?start_date=2026-05-01&end_date=2026-05-31", "parity-fixture"),
          ("sales empresa isolada", "/api/v1/sales/?start_date=2026-04-10&end_date=2026-04-12", "parity-secondary"),
          ("top products data, canal e filtro", "/api/v1/sales/analytics/top-products?start_date=2026-04-01&end_date=2026-04-30&top_n=5&product_search=alfa&channel=SHOPEE", "parity-fixture"),
          ("top products canal plural", "/api/v1/sales/analytics/top-products?start_date=2026-04-01&end_date=2026-04-30&channels=SHOPEE,MERCADO%20LIVRE", "parity-fixture"),
          ("top products sem resultados", "/api/v1/sales/analytics/top-products?start_date=2026-05-01&end_date=2026-05-31", "parity-fixture"),
          ("top products empresa isolada", "/api/v1/sales/analytics/top-products?start_date=2026-04-01&end_date=2026-04-30", "parity-secondary"),
          ("top products custos reais e Ads sem duplicar gasto", "/api/v1/sales/analytics/top-products?start_date=2026-06-01&end_date=2026-06-30", "parity-fixture"),
          ("top products rateio de Ads em grupo", "/api/v1/sales/analytics/top-products?start_date=2026-07-01&end_date=2026-07-31", "parity-fixture"),
        ]
        failures=0
        for label,path,company in cases:
            ps,pb=call(pybase,token,path,company); rs,rb=call(rsbase,token,path,company)
            expect_rows = "sem resultados" not in label
            if (ps != 200 or rs != 200 or not isinstance(pb, list) or not isinstance(rb, list)
                    or canon(pb) != canon(rb) or bool(pb) != expect_rows):
                failures+=1; print(f"DIVERGENTE {label}: Python {ps} {repr(pb)[:1500]}; Rust {rs} {repr(rb)[:1500]}")
            elif "Ads sem duplicar" in label and (
                pb[0]["orders_count"], pb[0]["total_revenue"], pb[0]["margin_percent"], pb[0]["acos"]
            ) != (2, 150, 61.7, 4.0):
                failures += 1
                print(f"DIVERGENTE valores esperados {label}: {pb[0]!r}")
            elif "Ads em grupo" in label and {row["product_sku"]: row["acos"] for row in pb} != {"SKU-E": 12.5, "SKU-F": 50.0}:
                failures += 1
                print(f"DIVERGENTE rateio esperado de Ads: {pb!r}")
            else: print(f"OK {label} HTTP {ps}: {len(pb)} itens")
        protected_paths = ("/api/v1/sales/", "/api/v1/sales/analytics/top-products")
        for path in protected_paths:
            statuses = [call(base, None, path)[0] for base in (pybase, rsbase)]
            if statuses != [401, 401]:
                failures += 1
                print(f"DIVERGENTE autenticação {path}: {statuses}")
            else:
                print(f"OK autenticação {path}: HTTP 401")
        total = len(cases) + len(protected_paths)
        print(f"Resultado: {total-failures}/{total} comparações iguais")
        return 1 if failures else 0
    finally:
        for proc in procs:
            if proc.poll() is None: proc.terminate()
            try: proc.wait(timeout=8)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait()
        for log in logs:
            log.close()
        jwks_server.shutdown(); jwks_server.server_close()
        if started: subprocess.run([str(args.pg_bin/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        shutil.rmtree(scratch,ignore_errors=True)

if __name__=="__main__": raise SystemExit(main())
