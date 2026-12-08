"""Compare task execution context/checks across Python and Rust on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse, asyncio, base64, json, os, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import asyncpg
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
import run_tasks_crud_http_parity as harness

ROOT=Path(__file__).resolve().parents[2]
FIXTURE=Path(__file__).with_name("fixtures")/"task_execution_context.psql"
COMPANY=harness.COMPANY; OTHER_COMPANY=harness.OTHER_COMPANY; KID="pareto-task-execution-parity"
def port():
    with socket.socket() as s: s.bind(("127.0.0.1",0)); return s.getsockname()[1]


async def apply_with_saturated_pool(database_url, request):
    connection = await asyncpg.connect(database_url)
    try:
        with ThreadPoolExecutor(max_workers=12) as pool:
            async with connection.transaction():
                # Make the first applications occupy all ten pool connections
                # before allowing one of them to reevaluate the proposal.
                await connection.fetchval("SELECT id FROM tasks WHERE id=8901 FOR UPDATE")
                loop = asyncio.get_running_loop()
                requests = [loop.run_in_executor(pool, request) for _ in range(12)]
                deadline = loop.time() + 4
                while True:
                    await connection.execute("SELECT pg_stat_clear_snapshot()")
                    waiting = await connection.fetchval(
                        "SELECT count(*) FROM pg_stat_activity "
                        "WHERE datname=current_database() AND wait_event_type='Lock' "
                        "AND query LIKE 'SELECT * FROM tasks WHERE id=%FOR UPDATE'"
                    )
                    if waiting == 10:
                        break
                    if loop.time() >= deadline:
                        raise AssertionError(f"Expected all 10 pool connections to wait on the task lock, got {waiting}")
                    await asyncio.sleep(0.025)
            return await asyncio.gather(*requests)
    finally:
        await connection.close()


def norm(v,key=""):
    if isinstance(v,dict): return {k:norm(x,k) for k,x in v.items()}
    if isinstance(v,list): return [norm(x) for x in v]
    if (key.endswith("_at") or key in {"generated_at","queried_at","verified_at"}) and v is not None: return "<timestamp>"
    return v
def diff(a,b,path="$ "):
    if type(a)!=type(b): return f"{path}: types {type(a).__name__}/{type(b).__name__}"
    if isinstance(a,dict):
        for k in a:
            if k not in b: continue
            d=diff(a[k],b[k],path+"."+k)
            if d:return d
        if a.keys()!=b.keys(): return f"{path}: keys Python={sorted(a)} Rust={sorted(b)}"
    elif isinstance(a,list):
        if len(a)!=len(b):return f"{path}: lengths {len(a)}/{len(b)}"
        for i,(x,y) in enumerate(zip(a,b)):
            d=diff(x,y,f"{path}[{i}]")
            if d:return d
    elif a!=b:return f"{path}: {a!r} != {b!r}"
    return None
def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument("--rust-bin",type=Path,help="Use an already built Rust API executable"); args=parser.parse_args()
    rust_bin=(args.rust_bin or ROOT/"backend-rust"/"target"/"debug"/"pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file(): parser.error(f"Rust executable not found: {rust_bin}")
    if not harness.PYTHON.is_file() or not all((harness.PG_BIN/n).is_file() for n in ("initdb.exe","pg_ctl.exe","createdb.exe","psql.exe")): raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg,jw,py,rs=(port() for _ in range(4)); issuer=f"http://127.0.0.1:{jw}"; scratch=Path(tempfile.mkdtemp(prefix="pareto-task-execution-parity-")); procs=[]; logs=[]; pg_started=False; server=None; failures=0
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048); nums=key.public_key().public_numbers(); enc=lambda v:base64.urlsafe_b64encode(v).rstrip(b"=").decode()
    jwks=json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":KID,"n":enc(nums.n.to_bytes((nums.n.bit_length()+7)//8,"big")),"e":enc(nums.e.to_bytes((nums.e.bit_length()+7)//8,"big"))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            body=jwks if self.path=="/.well-known/jwks.json" else b""; self.send_response(200 if body else 404); self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(body))); self.end_headers(); self.wfile.write(body)
        def log_message(self,*_): pass
    try:
        server=ThreadingHTTPServer(("127.0.0.1",jw),Handler); threading.Thread(target=server.serve_forever,daemon=True).start()
        subprocess.run([str(harness.PG_BIN/"initdb.exe"),"-D",str(scratch/"data"),"-U","postgres","--auth=trust","--no-locale","-E","UTF8"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(harness.PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-o",f"-h 127.0.0.1 -p {pg}","-l",str(scratch/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL); pg_started=True
        urls=[f"postgresql://postgres@127.0.0.1:{pg}/{n}" for n in ("task_exec_python","task_exec_rust")]
        for url in urls:
            subprocess.run([str(harness.PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg),"-U","postgres",url.rsplit("/",1)[1]],check=True)
            harness.bootstrap(url,"work")
            subprocess.run([str(harness.PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-f",str(FIXTURE)],check=True,stdout=subprocess.DEVNULL)
        now=datetime.now(timezone.utc); tokens={s:jwt.encode({"sub":s,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":KID}) for s in ("manager-sub","reader-sub","other-sub")}
        common=os.environ.copy()|{"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":issuer+"/.well-known/jwks.json","ENV":"test","SECRET_KEY":"fixture-only"}
        envs=[common|{"DATABASE_URL":urls[0],"BIND_ADDR":f"127.0.0.1:{py}","PYTHONPATH":str(ROOT/"backend")},common|{"DATABASE_URL":urls[1],"BIND_ADDR":f"127.0.0.1:{rs}"}]
        cmds=[([str(harness.PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(py),"--lifespan","off","--log-level","critical"],ROOT/"backend"),([str(rust_bin)],ROOT/"backend-rust")]
        for (cmd,cwd),env,label in zip(cmds,envs,("python","rust")):
            log=(scratch/f"{label}.log").open("w",encoding="utf-8"); logs.append(log); procs.append(subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=log))
        bases=[f"http://127.0.0.1:{py}",f"http://127.0.0.1:{rs}"]
        for base,proc in zip(bases,procs):
            until=time.monotonic()+90
            while time.monotonic()<until:
                if proc.poll() is not None: raise RuntimeError(f"API exited: {(scratch/'rust.log').read_text(errors='replace')[-2500:]}")
                try: urllib.request.urlopen(base+"/health",timeout=2).close(); break
                except OSError: time.sleep(.25)
            else: raise RuntimeError(f"API not ready: {base}")
        def req(base,token,path,method="GET",company=COMPANY,body=None):
            headers={"x-company-slug":company};
            if token: headers["Authorization"]="Bearer "+token
            try:
                data=None if body is None else json.dumps(body).encode()
                if data is not None: headers["Content-Type"]="application/json"
                with urllib.request.urlopen(urllib.request.Request(base+path,data=data,headers=headers,method=method),timeout=20) as r: return r.status,json.loads(r.read())
            except urllib.error.HTTPError as e:
                try: return e.code,json.loads(e.read())
                except Exception:return e.code,None
        def both(label,path,method="GET",subject="manager-sub",company=COMPANY,expected=200,compare=True,body=None):
            nonlocal failures
            vals=[req(b,tokens.get(subject),path,method,company,body) for b in bases]; ok=all(x[0]==expected for x in vals)
            if ok and compare and expected==200: ok=norm(vals[0][1])==norm(vals[1][1])
            print(("OK " if ok else "FAIL ")+f"{label}: {vals[0][0]}/{vals[1][0]}")
            if not ok: print("  diferença:",diff(norm(vals[0][1]),norm(vals[1][1])) if expected==200 else json.dumps([x[1] for x in vals],ensure_ascii=False)[:1200]); failures+=1
            return vals
        both("JWT obrigatório","/api/v1/tasks/8901/execution-context",subject="",expected=401,compare=False)
        initial=both("contexto com achados e proposta determinística","/api/v1/tasks/8901/execution-context")
        checked=both("repetição dos checks sem mutação","/api/v1/tasks/8901/execution-checks","POST")
        if all(norm(initial[i][1])==norm(checked[i][1]) for i in range(2)): print("OK GET e POST preservam o mesmo contexto, fatos e IDs de proposta")
        else: print("FAIL GET/POST divergiram no conteúdo do contexto"); failures+=1
        both("estado vazio","/api/v1/tasks/8902/execution-context")
        both("estado de revisão marcada como desatualizada","/api/v1/tasks/8906/execution-context")
        both("referência de outra empresa é ocultada pelo resolver","/api/v1/tasks/8903/execution-context")
        both("permissão de leitura financeira negada sem vazar fatos","/api/v1/tasks/8901/execution-context",subject="reader-sub")
        both("tarefa pessoal invisível","/api/v1/tasks/8904/execution-context",subject="reader-sub",expected=404,compare=False)
        both("isolamento entre empresas","/api/v1/tasks/8901/execution-context",subject="other-sub",company=OTHER_COMPANY,expected=404,compare=False)
        before=[]; after=[]
        for url in urls:
            q="SELECT (SELECT count(*) FROM task_activity WHERE task_id=8901),(SELECT count(*) FROM task_resource_links WHERE task_id=8901),(SELECT count(*) FROM tasks WHERE company_id=1),(SELECT count(*) FROM financial_postings),(SELECT count(*) FROM purchase_import_operation),(SELECT count(*) FROM purchase_order),(SELECT count(*) FROM task_approval_requests)"
            before.append(subprocess.check_output([str(harness.PG_BIN/"psql.exe"),url,"-At","-c",q],text=True).strip())
        repeated=both("leitura repetida permanece estável","/api/v1/tasks/8901/execution-context")
        if all(norm(initial[i][1])==norm(repeated[i][1]) for i in range(2)): print("OK leitura repetida manteve o corpo determinístico")
        else: print("FAIL leitura repetida alterou o contexto"); failures+=1
        for url in urls:
            q="SELECT (SELECT count(*) FROM task_activity WHERE task_id=8901),(SELECT count(*) FROM task_resource_links WHERE task_id=8901),(SELECT count(*) FROM tasks WHERE company_id=1),(SELECT count(*) FROM financial_postings),(SELECT count(*) FROM purchase_import_operation),(SELECT count(*) FROM purchase_order),(SELECT count(*) FROM task_approval_requests)"
            after.append(subprocess.check_output([str(harness.PG_BIN/"psql.exe"),url,"-At","-c",q],text=True).strip())
        if before==after: print("OK rotas GET/POST não mutaram tarefas, vínculos ou atividades")
        else: print("FAIL leitura criou mutações:",before,after); failures+=1
        proposal="prop-subtask-overdue-8901"
        apply_path=f"/api/v1/tasks/8901/proposals/{proposal}/apply"
        body={"parameters":{}}
        def sql_all(statement):
            for url in urls: subprocess.run([str(harness.PG_BIN/"psql.exe"),url,"-v","ON_ERROR_STOP=1","-c",statement],check=True,stdout=subprocess.DEVNULL)
        sql_all("CREATE OR REPLACE FUNCTION reject_proposal_activity() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.event_type='execution_proposal_applied' THEN RAISE EXCEPTION 'fixture rollback'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_proposal_activity BEFORE INSERT ON task_activity FOR EACH ROW EXECUTE FUNCTION reject_proposal_activity()")
        fail_status=[req(b,tokens["manager-sub"],apply_path,"POST",body=body)[0] for b in bases]
        sql_all("DROP TRIGGER reject_proposal_activity ON task_activity; DROP FUNCTION reject_proposal_activity()")
        rollback=[subprocess.check_output([str(harness.PG_BIN/"psql.exe"),url,"-At","-c","SELECT (SELECT count(*) FROM tasks WHERE company_id=1),(SELECT count(*) FROM task_dependencies WHERE task_id=8901),(SELECT count(*) FROM task_activity WHERE task_id=8901 AND event_type='execution_proposal_applied')"],text=True).strip() for url in urls]
        if fail_status==[500,500] and rollback[0]==rollback[1]: print("OK activity failure rolls back task effects in Python and Rust")
        else: print("FAIL rollback/status:",fail_status,rollback); failures+=1
        applied=both("apply proposal with task dependency and activity",apply_path,"POST",compare=True,body=body)
        subtask_id=applied[1][1].get("created_task_id")
        persisted=[subprocess.check_output([str(harness.PG_BIN/"psql.exe"),url,"-At","-c",f"SELECT (SELECT count(*) FROM tasks WHERE id={subtask_id} AND company_id=1),(SELECT count(*) FROM task_dependencies WHERE task_id=8901 AND depends_on_task_id={subtask_id}),(SELECT count(*) FROM task_activity WHERE task_id=8901 AND event_type='execution_proposal_applied' AND payload::jsonb->>'proposal_id'='{proposal}')"],text=True).strip() for url in urls]
        if persisted==["1|1|1","1|1|1"]: print("OK subtask, dependency and activity persisted once in each database")
        else: print("FAIL persisted task effects:",persisted); failures+=1
        replay=[req(b,tokens["manager-sub"],apply_path,"POST",body=body) for b in bases]
        if replay[1][0]==200 and replay[1][1]==applied[1][1]: print("OK Rust retry returns the original result without duplicates; Python legacy differs")
        else: print("FAIL Rust idempotent retry:",replay); failures+=1
        checklist_path="/api/v1/tasks/8901/proposals/prop-checklist-category-8901/apply"
        with ThreadPoolExecutor(max_workers=5) as pool:
            python_concurrent = list(pool.map(lambda _:req(bases[0],tokens["manager-sub"],checklist_path,"POST",body=body),range(5)))
        rust_concurrent = asyncio.run(apply_with_saturated_pool(
            urls[1], lambda:req(bases[1],tokens["manager-sub"],checklist_path,"POST",body=body),
        ))
        counts=[subprocess.check_output([str(harness.PG_BIN/"psql.exe"),url,"-At","-c","SELECT (SELECT count(*) FROM task_checklist_items WHERE task_id=8901),(SELECT count(*) FROM task_activity WHERE task_id=8901 AND event_type='execution_proposal_applied' AND payload::jsonb->>'proposal_id'='prop-checklist-category-8901')"],text=True).strip() for url in urls]
        if counts==["5|5","1|1"] and all(x[0]==200 for x in python_concurrent+rust_concurrent) and all(x==rust_concurrent[0] for x in rust_concurrent): print("OK concurrent effects and activities, Python/Rust counts",counts)
        else: print("FAIL concurrent application:",counts,"Rust statuses:",[x[0] for x in rust_concurrent]); failures+=1
        both("edit permission denied for regular reader",apply_path,"POST",subject="reader-sub",expected=403,compare=False,body=body)
        both("private task visibility denial","/api/v1/tasks/8904/proposals/prop-subtask-overdue-8904/apply","POST",subject="reader-sub",expected=404,compare=False,body=body)
        both("company isolation denial",apply_path,"POST",subject="other-sub",company=OTHER_COMPANY,expected=404,compare=False,body=body)
        sql_all("DELETE FROM task_resource_links WHERE company_id=1 AND task_id=8901")
        stale_path="/api/v1/tasks/8901/proposals/prop-subtask-approval-8901/apply"
        both("proposal from stale context is rejected",stale_path,"POST",expected=404,compare=False,body=body)
        print(f"HTTP task execution parity failures: {failures}"); return int(bool(failures))
    finally:
        for p in procs:
            p.terminate()
            try:p.wait(timeout=10)
            except subprocess.TimeoutExpired:p.kill()
        for l in logs:l.close()
        if pg_started:subprocess.run([str(harness.PG_BIN/"pg_ctl.exe"),"-D",str(scratch/"data"),"-m","fast","stop"],check=False,stdout=subprocess.DEVNULL)
        if server:server.shutdown();server.server_close()
        import shutil;shutil.rmtree(scratch,ignore_errors=True)
if __name__=="__main__": raise SystemExit(main())
