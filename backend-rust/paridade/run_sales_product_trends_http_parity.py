"""Compare product-trends HTTP responses against Python on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse, base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]; PG=Path(r"C:\Program Files\PostgreSQL\18\bin")
PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"; FIX=Path(__file__).with_name("fixtures")
KID="pareto-product-trends-parity"
def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]
def b64(v): return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def request(base,token,path,company="parity-fixture"):
    req=urllib.request.Request(base+path,headers={"Authorization":f"Bearer {token}","x-company-slug":company})
    try:
        with urllib.request.urlopen(req,timeout=25) as r: return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b"null")
def wait(url,proc,log):
    end=time.monotonic()+180
    while time.monotonic()<end:
        if proc.poll() is not None: raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-3000:]}")
        try: urllib.request.urlopen(url,timeout=2).close(); return
        except OSError: time.sleep(.25)
    raise RuntimeError("server readiness timeout")
def equal(a,b,path="$"):
    if isinstance(a,dict) and isinstance(b,dict):
        if a.keys()!=b.keys(): return f"{path} keys differ: {a.keys()} vs {b.keys()}"
        for k in a:
            issue=equal(a[k],b[k],f"{path}.{k}")
            if issue:return issue
    elif isinstance(a,list) and isinstance(b,list):
        if len(a)!=len(b): return f"{path} lengths differ: {len(a)} vs {len(b)}"
        for i,(x,y) in enumerate(zip(a,b)):
            issue=equal(x,y,f"{path}[{i}]")
            if issue:return issue
    elif isinstance(a,(int,float)) and isinstance(b,(int,float)):
        if abs(a-b)>1e-6:return f"{path}: {a} != {b}"
    elif a!=b:return f"{path}: {a!r} != {b!r}"
    return None
def main():
    parser=argparse.ArgumentParser(); parser.add_argument("--rust-bin",required=True,type=Path,help="prebuilt pareto-sales-api executable; runner does not rebuild"); args=parser.parse_args()
    binary=args.rust_bin.resolve()
    if not PYTHON.is_file() or not binary.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")):
        raise SystemExit("Requires backend/.venv, --rust-bin and PostgreSQL 18 binaries")
    pg_port,jwks_port,py_port,rs_port=(port() for _ in range(4)); issuer=f"http://127.0.0.1:{jwks_port}"
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048); pub=key.public_key().public_numbers()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self): self.send_response(200 if self.path=="/.well-known/jwks.json" else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(jwks if self.path=="/.well-known/jwks.json" else b"{}")
        def log_message(self,*_): pass
    issuer_server=ThreadingHTTPServer(("127.0.0.1",jwks_port),JWKS); threading.Thread(target=issuer_server.serve_forever,daemon=True).start()
    now=datetime.now(timezone.utc); token=jwt.encode({"sub":"parity-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
    scratch=Path(tempfile.mkdtemp(prefix="pareto-product-trends-")); started=False; procs=[]; failures=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL); started=True
        urls=[]
        for name in ("trends_python","trends_rust"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True); url=f"postgresql://postgres@127.0.0.1:{pg_port}/{name}"; urls.append(url)
            env=os.environ.copy(); env["PGCLIENTENCODING"]="UTF8"
            for fixture in (FIX/"sales_dashboard.sql",FIX/"sales_product_trends.sql.fixture"):
                subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(fixture)],check=True,stdout=subprocess.DEVNULL,env=env)
        common=os.environ.copy(); common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="local-product-trends-parity-only")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}; rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        pylog=(scratch/"py.log").open("w"); rslog=(scratch/"rs.log").open("w")
        procs=[subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","warning"],cwd=ROOT/"backend",env=pyenv,stdout=pylog,stderr=pylog),subprocess.Popen([str(binary)],cwd=ROOT/"backend-rust",env=rsenv,stdout=rslog,stderr=rslog)]
        wait(f"http://127.0.0.1:{py_port}/health",procs[0],scratch/"py.log"); wait(f"http://127.0.0.1:{rs_port}/health",procs[1],scratch/"rs.log")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        cases=[("default top eight","?start_date=2026-04-01&end_date=2026-04-30"),("top limit and same-length prior window","?top_n=2&start_date=2026-04-01&end_date=2026-04-30"),("empty range","?start_date=2026-06-01&end_date=2026-06-30"),("legacy JSON item fallback","?top_n=20&start_date=2026-04-01&end_date=2026-04-30"),("negative top_n semantics","?top_n=-1&start_date=2026-04-01&end_date=2026-04-30"),("default dates",""),("partial date default","?start_date=2026-04-01")]
        for label,query in cases:
            path="/api/v1/sales/analytics/product-trends"+query; py=request(bases[0],token,path); rs=request(bases[1],token,path)
            issue=equal(py[1],rs[1]) if py[0]==rs[0]==200 else f"HTTP {py[0]} vs {rs[0]}"
            if issue: print(f"FAIL {label}: {issue}"); failures+=1
            else: print(f"OK {label}: HTTP 200, {len(py[1])} products")
        path="/api/v1/sales/analytics/product-trends?start_date=2026-04-01&end_date=2026-04-30"
        # Select the second company with the same authorized JWT and confirm no primary-company rows leak.
        other, other_rs = (request(base, token, path, "parity-secondary") for base in bases)
        issue = equal(other[1], other_rs[1]) if other[0] == other_rs[0] == 200 else f"HTTP {other[0]}/{other_rs[0]}"
        expected = {"Trend Secondary": 777.0, "Empresa Secundaria": 999.0}
        actual = {row["product_name"]: row["current_revenue"] for row in other[1]} if other[0] == 200 else {}
        if issue or actual != expected:
            print(f"FAIL company scope: {issue or actual}")
            failures += 1
        else:
            print("OK company scope: both secondary company products and no primary company rows")
        print(f"Product trends HTTP parity failures: {failures}")
        if failures: print("PYTHON LOG:",(scratch/"py.log").read_text(errors="replace")[-4000:]); print("RUST LOG:",(scratch/"rs.log").read_text(errors="replace")[-4000:])
        return int(bool(failures))
    finally:
        for p in reversed(procs):
            if p.poll() is None:p.terminate();p.wait(timeout=10)
        issuer_server.shutdown()
        if started:subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(scratch/"data"),"stop","-m","fast"],stdout=subprocess.DEVNULL,check=False)
        shutil.rmtree(scratch,ignore_errors=True)
if __name__=="__main__": raise SystemExit(main())
