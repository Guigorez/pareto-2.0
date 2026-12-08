"""Compare the five Bot Luneta HTTP routes using disposable PostgreSQL 18 databases."""
from __future__ import annotations

import json
import argparse
import os
import shutil
import subprocess
import tempfile
import threading
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

from run_sales_goals_http_parity import (
    COMPANY, KID, PG_BIN, PYTHON, ROOT, b64url, bootstrap, comparable,
    free_port, request, wait_ready,
)


def main() -> int:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin",type=Path,help="Use an already built Rust API executable")
    args=parser.parse_args()
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": b64url(numbers.n.to_bytes((numbers.n.bit_length()+7)//8, "big")),
        "e": b64url(numbers.e.to_bytes((numbers.e.bit_length()+7)//8, "big"))}]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temp_root = ROOT / ".tmp-vendas"
    temp_root.mkdir(exist_ok=True)
    scratch = Path(tempfile.mkdtemp(prefix="bot-luneta-parity-", dir=temp_root))
    pg_started = False; processes = []; logs = []; failures = 0
    try:
        subprocess.run([str(PG_BIN/"initdb.exe"), "-D", str(scratch/"data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"), "-D", str(scratch/"data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch/"postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL); pg_started = True
        names = ("luneta_python", "luneta_rust")
        for name in names: subprocess.run([str(PG_BIN/"createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls: bootstrap(url)
        now = datetime.now(timezone.utc)
        client_id="luneta-parity-client"; resource_url="http://127.0.0.1/mcp"
        tokens = {sub: jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid":KID}) for sub in ("goal-admin-sub", "goal-manager-sub")}
        tokens["oauth-read"] = jwt.encode({"sub":"goal-reader-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30),"client_id":client_id,"scope":"pareto:read","aud":resource_url}, key, algorithm="RS256", headers={"kid":KID})
        tokens["oauth-write"] = jwt.encode({"sub":"goal-manager-sub","iss":issuer,"iat":now,"exp":now+timedelta(minutes=30),"client_id":client_id,"scope":"pareto:read pareto:write","aud":resource_url}, key, algorithm="RS256", headers={"kid":KID})
        common = os.environ.copy(); common.update(CLERK_ISSUER=issuer, CLERK_JWKS_URL=issuer+"/.well-known/jwks.json", PARETO_MCP_OAUTH_CLIENT_ID=client_id, PARETO_MCP_HTTP_RESOURCE_URL=resource_url, ENV="test", SECRET_KEY="luneta-parity-only")
        pyenv = common | {"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rsenv = common | {"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        cargo_home=ROOT/".cargo-vendas"; rustup_home=ROOT/".rustup-vendas"
        if cargo_home.is_dir(): rsenv["CARGO_HOME"] = str(cargo_home)
        if rustup_home.is_dir(): rsenv["RUSTUP_HOME"] = str(rustup_home)
        if args.rust_bin:
            exe=args.rust_bin if args.rust_bin.is_absolute() else ROOT/args.rust_bin
            if not exe.is_file(): raise FileNotFoundError(f"Rust executable not found: {exe}")
        else:
            subprocess.run(["cargo", "+stable-x86_64-pc-windows-gnu", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT/"backend-rust", env=rsenv, check=True)
            exe=ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe"
        for name, cmd, cwd, env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],ROOT/"backend",pyenv),("rust",[str(exe)],ROOT/"backend-rust",rsenv)):
            log=(scratch/f"{name}.log").open("w",encoding="utf-8"); logs.append(log); processes.append(subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=log))
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python", scratch/"python.log")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust", scratch/"rust.log")
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}"); route="/api/v1/bot-query/luneta"; manager=tokens["goal-manager-sub"]; admin=tokens["goal-admin-sub"]
        fixture=json.loads((ROOT/"backend-rust"/"paridade"/"fixtures"/"bot_luneta_http_parity.json").read_text(encoding="utf-8"))
        def both(label,path,method="GET",payload=None,token=admin,expected=200,company=COMPANY,compare_body=True):
            nonlocal failures
            py=request(bases[0],token,path,method,payload,company); rs=request(bases[1],token,path,method,payload,company)
            if py[0]!=rs[0] or (compare_body and comparable(py[1])!=comparable(rs[1])): print(f"DIFF {label}: Python={py} Rust={rs}"); failures+=1
            elif py[0]!=expected: print(f"FAIL {label}: HTTP {py[0]} expected {expected}: {py[1]}"); failures+=1
            else: print(f"OK {label}: HTTP {py[0]}")
            return py
        both("missing bearer token",route+"/cycles",token=None,expected=401)
        both("explicit tenant required",route+"/cycles",company="",expected=400)
        both("cycles",route+"/cycles")
        both("OAuth read scope",route+"/cycles",token=tokens["oauth-read"])
        both("OAuth read scope blocks goal write",f"{route}/2026/2","POST",{"status":"draft","products":[]},tokens["oauth-read"],403,compare_body=False)
        both("company membership isolation",route+"/cycles",token=tokens["goal-manager-sub"],company="other-goals",expected=403)
        period=f"{route}/{fixture['year']}/{fixture['month']}"; logs_path=period+"/logs"
        both("bounded activity log limit",logs_path+"?limit=101",expected=422,compare_body=False)
        both("bounded activity SKU",logs_path+"?sku="+"X"*121,expected=422,compare_body=False)
        body=fixture["goal"]
        both("goal status validation",period,"POST",{"status":"archived","products":[]},manager,422,compare_body=False)
        both("write goal",period,"POST",body,manager)
        both("read goal and projections",period)
        both("SKU projection filter",period+"?sku=sku-goal")
        both("previous-month context and S&OP preview",period+"?include_context=true&include_sop_preview=true&sheet_id=1")
        both("cycles after write",route+"/cycles")
        both("create activity log",logs_path,"POST",fixture["activity_log"],manager,201)
        both("OAuth write scope",logs_path,"POST",{"description":"oauth parity note"},tokens["oauth-write"],201)
        both("read activity logs",logs_path+"?limit=10")
        both("filter activity logs",logs_path+"?sku=SKU-GOAL")
        for label,url in zip(("Python","Rust"),urls):
            actions=subprocess.run([str(PG_BIN/"psql.exe"),url,"-At","-c","SELECT action || ':' || count(*) FROM audit_events WHERE company_id=1 AND entity_type IN ('smart_goal','goal_activity_log') GROUP BY action ORDER BY action"],check=True,capture_output=True,text=True).stdout.strip().splitlines()
            if set(actions)!={"mcp.luneta.goal_saved:1","mcp.luneta.log_created:2"}: print(f"FAIL audit {label}: {actions}"); failures+=1
        print(f"Bot Luneta HTTP parity failures: {failures}")
        if failures: print("RUST LOG:", (scratch/"rust.log").read_text(errors="replace")[-6000:])
        return int(bool(failures))
    finally:
        for process in reversed(processes):
            if process.poll() is None: process.terminate(); process.wait(timeout=10)
        for log in logs: log.close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        jwks_server.shutdown(); jwks_server.server_close(); shutil.rmtree(scratch,ignore_errors=True)


if __name__ == "__main__": raise SystemExit(main())
