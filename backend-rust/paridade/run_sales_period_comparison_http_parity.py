"""Compare the standalone sales period-comparison route on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse, base64, json, os, shutil, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT=Path(__file__).resolve().parents[2]; PG=Path(r"C:\Program Files\PostgreSQL\18\bin"); PYTHON=ROOT/"backend"/".venv"/"Scripts"/"python.exe"; FIX=Path(__file__).with_name("fixtures"); KID="pareto-sales-period-comparison"
def port():
    with socket.socket() as s:s.bind(("127.0.0.1",0));return s.getsockname()[1]
def b64(v):return base64.urlsafe_b64encode(v).rstrip(b"=").decode()
def call(base,token,path,company="parity-fixture"):
    req=urllib.request.Request(base+path,headers={"Authorization":f"Bearer {token}","x-company-slug":company})
    try:
        with urllib.request.urlopen(req,timeout=30) as r:return r.status,json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:return e.code,json.loads(e.read() or b"null")
def wait(url,p,log):
    until=time.monotonic()+180
    while time.monotonic()<until:
        if p.poll() is not None:raise RuntimeError(f"server exited: {log.read_text(errors='replace')[-3000:]}")
        try:urllib.request.urlopen(url,timeout=2).close();return
        except OSError:time.sleep(.25)
    raise RuntimeError("readiness timeout")
def main():
    ap=argparse.ArgumentParser();ap.add_argument("--rust-bin",type=Path,required=True);args=ap.parse_args()
    if not PYTHON.is_file() or not args.rust_bin.is_file() or any(not (PG/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")):raise SystemExit("Requires backend/.venv, --rust-bin, and PostgreSQL 18 binaries")
    pgp,jp,pyp,rsp=(port() for _ in range(4));issuer=f"http://127.0.0.1:{jp}";key=rsa.generate_private_key(public_exponent=65537,key_size=2048);pub=key.public_key().public_numbers();jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":b64(pub.n.to_bytes((pub.n.bit_length()+7)//8,"big")),"e":b64(pub.e.to_bytes((pub.e.bit_length()+7)//8,"big"))}]}).encode()
    class J(BaseHTTPRequestHandler):
        def do_GET(self):self.send_response(200);self.send_header("Content-Type","application/json");self.end_headers();self.wfile.write(jwks)
        def log_message(self,*_):pass
    js=ThreadingHTTPServer(("127.0.0.1",jp),J);threading.Thread(target=js.serve_forever,daemon=True).start();now=datetime.now(timezone.utc);token=jwt.encode({"sub":"parity-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
    temp=Path(tempfile.mkdtemp(prefix="pareto-period-comparison-"));started=False;procs=[];fails=0
    try:
        subprocess.run([str(PG/"initdb.exe"),"-D",str(temp/"data"),"-U","postgres","--auth=trust","--encoding=UTF8","--locale=C"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(temp/"data"),"-o",f"-h 127.0.0.1 -p {pgp}","-l",str(temp/"pg.log"),"start"],check=True,stdout=subprocess.DEVNULL);started=True
        urls=[]
        for name in ("period_py","period_rs"):
            subprocess.run([str(PG/"createdb.exe"),"-h","127.0.0.1","-p",str(pgp),"-U","postgres",name],check=True);url=f"postgresql://postgres@127.0.0.1:{pgp}/{name}";urls.append(url);env=os.environ.copy();env["PGCLIENTENCODING"]="UTF8";subprocess.run([str(PG/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(FIX/"sales_dashboard.sql")],check=True,stdout=subprocess.DEVNULL,env=env)
        common=os.environ.copy();common.update(CLERK_ISSUER=issuer,CLERK_JWKS_URL=issuer+"/.well-known/jwks.json",ENV="test",SECRET_KEY="period-comparison-fixture")
        pyenv=common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{pyp}","PYTHONPATH":str(ROOT/"backend")};rsenv=common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rsp}"}
        for k,v in (("CARGO_HOME",ROOT/".cargo-vendas"),("RUSTUP_HOME",ROOT/".rustup-vendas")):
            if v.is_dir():rsenv[k]=str(v)
        pylog=(temp/"py.log").open("w");rslog=(temp/"rs.log").open("w");procs.append(subprocess.Popen([str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(pyp),"--lifespan","off","--log-level","critical"],cwd=ROOT/"backend",env=pyenv,stdout=pylog,stderr=pylog));procs.append(subprocess.Popen([str(args.rust_bin.resolve())],cwd=ROOT/"backend-rust",env=rsenv,stdout=rslog,stderr=rslog));wait(f"http://127.0.0.1:{pyp}/health",procs[0],temp/"py.log");wait(f"http://127.0.0.1:{rsp}/health",procs[1],temp/"rs.log")
        base="/api/v1/sales/analytics/period-comparison";cases=[("default month",base+"?start_date=2026-04-01&end_date=2026-04-30&previous_start=2026-03-01&previous_end=2026-03-31", "parity-fixture"),("empty periods",base+"?start_date=2020-01-01&end_date=2020-01-02&previous_start=2019-12-30&previous_end=2019-12-31","parity-fixture"),("inverted dates",base+"?start_date=2026-04-30&end_date=2026-04-01&previous_start=2026-03-31&previous_end=2026-03-01","parity-fixture"),("channel and SKU filters",base+"?start_date=2026-04-01&end_date=2026-04-30&previous_start=2026-03-01&previous_end=2026-03-31&channels=SHOPEE,MERCADO%20LIVRE&product_search=Alfa","parity-fixture"),("second company",base+"?start_date=2026-04-01&end_date=2026-04-30&previous_start=2026-03-01&previous_end=2026-03-31","parity-secondary")]
        for label,path,company in cases:
            py=call(f"http://127.0.0.1:{pyp}",token,path,company);rs=call(f"http://127.0.0.1:{rsp}",token,path,company)
            if py[0]!=rs[0] or py[1]!=rs[1]:print(f"DIFF {label}: Python={py} Rust={rs}");fails+=1
            else:print(f"OK {label}: HTTP {py[0]}")
        zero=call(f"http://127.0.0.1:{rsp}",token,base+"?start_date=2026-04-01&end_date=2026-04-30&previous_start=2020-01-01&previous_end=2020-01-01")
        if zero[0]!=200 or zero[1].get("total_revenue_growth_percent") is not None:print(f"FAIL zero divisor handling: {zero}");fails+=1
        print(f"Period comparison HTTP parity failures: {fails}");return int(bool(fails))
    finally:
        for p in reversed(procs):
            if p.poll() is None:p.terminate();p.wait(timeout=10)
        if started:subprocess.run([str(PG/"pg_ctl.exe"),"-D",str(temp/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        js.shutdown();js.server_close();shutil.rmtree(temp,ignore_errors=True)
if __name__=="__main__":raise SystemExit(main())
