"""Compare GET/PUT task focus plans against Python with disposable PostgreSQL."""
from __future__ import annotations

import argparse
import base64
import json
import os
import socket
import subprocess
import tempfile
import threading
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

import run_tasks_crud_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
PYTHON = harness.PYTHON
PG_BIN = harness.PG_BIN
COMPANY = harness.COMPANY
OTHER_COMPANY = harness.OTHER_COMPANY
KID = "pareto-focus-plan-parity"


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or not all((PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    scratch = Path(tempfile.mkdtemp(prefix="pareto-focus-plan-parity-"))
    processes = []
    pg_started = False
    jwks_server = None
    logs = []
    failures = 0
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    encode = lambda value: base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": encode(numbers.n.to_bytes((numbers.n.bit_length()+7)//8,"big")),
        "e": encode(numbers.e.to_bytes((numbers.e.bit_length()+7)//8,"big"))}]}).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            body = jwks if self.path == "/.well-known/jwks.json" else b""
            self.send_response(200 if body else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        def log_message(self, *_args): pass

    try:
        jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
        threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
        subprocess.run([str(PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--no-locale","-E","UTF8"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL)
        pg_started = True
        urls = [f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in ("focus_plan_python","focus_plan_rust")]
        for url in urls:
            name = url.rsplit("/",1)[1]
            subprocess.run([str(PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",name],check=True)
            harness.bootstrap(url,"work")
            fixture = ROOT/"backend-rust"/"paridade"/"fixtures"/"focus_plan.psql"
            subprocess.run([str(PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(fixture)],check=True,stdout=subprocess.DEVNULL)

        now = datetime.now(timezone.utc)
        tokens = {subject: jwt.encode({"sub":subject,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID})
                  for subject in ("manager-sub","reader-sub","other-sub")}
        common = os.environ.copy() | {"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"fixture-only"}
        py_env = common | {"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py_port}","PYTHONPATH":str(ROOT/"backend")}
        rs_env = common | {"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs_port}"}
        for label, cmd, cwd, env in (("python",[str(PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py_port),"--lifespan","off","--log-level","critical"],ROOT/"backend",py_env),
                                    ("rust",[str(rust_bin)],ROOT/"backend-rust",rs_env)):
            log=(scratch/f"{label}.log").open("w",encoding="utf-8"); logs.append(log)
            processes.append(subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=log))
        bases=(f"http://127.0.0.1:{py_port}",f"http://127.0.0.1:{rs_port}")
        for base, proc in zip(bases,processes):
            deadline=time.monotonic()+90
            while time.monotonic()<deadline:
                if proc.poll() is not None: raise RuntimeError(f"API exited: {(scratch/'rust.log').read_text(errors='replace')[-3000:]}")
                try: urllib.request.urlopen(base+"/health",timeout=2).close(); break
                except OSError: time.sleep(.25)
            else: raise RuntimeError(f"API not ready: {base}")

        def both(label,path,method="GET",payload=None,subject="manager-sub",company=COMPANY,expected=200,compare=True):
            nonlocal failures
            results=[harness.request(base,tokens.get(subject),path,method,payload,company) for base in bases]
            statuses=tuple(x[0] for x in results)
            ok=statuses==(expected,expected)
            if ok and compare and expected==200: ok=harness.matching_body(results[0][1],results[1][1])
            print(("OK " if ok else "FAIL ")+f"{label}: {statuses[0]}/{statuses[1]}")
            if not ok: print("  Python:",results[0][1],"\n  Rust:",results[1][1]); failures+=1
            return results

        plan="/api/v1/tasks/8801/focus-plan"
        both("JWT obrigatÃ³rio",plan,subject="",expected=401,compare=False)
        initial=both("GET cria plano e mantÃ©m objetivo normalizado",plan)
        both("usuÃ¡rio sem acesso recebe 404 no plano pessoal",plan,subject="reader-sub",expected=404,compare=False)
        shared="/api/v1/tasks/8802/focus-plan"
        legacy=both("GET migra critÃ©rios legados para checklist",shared)
        both("leitura do compartilhado sem permissÃ£o de ediÃ§Ã£o",shared,subject="reader-sub")
        both("usuÃ¡rio sem tasks.edit recebe 403 no PUT",shared,"PUT",{"objective":"Tentativa"},subject="reader-sub",expected=403,compare=False)
        payload={"objective":"  Resultado   validado ","next_action":"  Executar   etapa 1 ","completion_criteria":[{"id":"new-criterion","title":" Confirmar   execucao ","completed":True,"required":True}],"evidence":[{"id":"ev-1","title":" Foto final ","note":"  evidÃªncia   ok ","url":"https://example.test/evidencia"}],"source":"manual"}
        updated=both("PUT atualiza plano e checklist",shared,"PUT",payload)
        both("GET retorna alteraÃ§Ãµes persistidas",shared)
        both("outra empresa nÃ£o lÃª plano de empresa 1",shared,subject="other-sub",company=OTHER_COMPANY,expected=404,compare=False)
        second="/api/v1/tasks/8803/focus-plan"
        both("segunda empresa lÃª apenas seu plano",second,subject="other-sub",company=OTHER_COMPANY)
        query="SELECT objective,next_action,evidence::jsonb,source,version,updated_by FROM task_focus_plans WHERE company_id=1 AND task_id=8802"
        persisted=[subprocess.check_output([str(PG_BIN/"psql.exe"),url,"-At","-c",query],text=True).strip() for url in urls]
        checklist_query="SELECT COALESCE(jsonb_agg(jsonb_build_array(title,required,completed,position) ORDER BY position,id),'[]'::jsonb) FROM task_checklist_items WHERE company_id=1 AND task_id=8802"
        checklists=[subprocess.check_output([str(PG_BIN/"psql.exe"),url,"-At","-c",checklist_query],text=True).strip() for url in urls]
        if persisted[0]==persisted[1] and checklists[0]==checklists[1] and "Resultado validado" in persisted[0] and "Confirmar execucao" in checklists[0]: print("OK plano, evidÃªncias e checklist canÃ´nico persistidos igualmente nas duas bases")
        else: print("FAIL persistÃªncia PostgreSQL divergiu:",persisted,checklists); failures+=1
        if not initial or not legacy or not updated: failures+=1
        print(f"HTTP focus-plan parity failures: {failures}")
        return int(bool(failures))
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill()
        for log in logs: log.close()
        if pg_started: subprocess.run([str(PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        if jwks_server: jwks_server.shutdown(); jwks_server.server_close()
        import shutil
        shutil.rmtree(scratch,ignore_errors=True)

if __name__=="__main__": raise SystemExit(main())

