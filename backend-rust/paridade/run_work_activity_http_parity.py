"""HTTP parity for the Work activity endpoints on disposable PostgreSQL 18."""
from __future__ import annotations
import argparse
import base64, json, os, socket, subprocess, tempfile, threading, time, urllib.error, urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
import run_tasks_crud_http_parity as harness

ROOT=Path(__file__).resolve().parents[2]; PG=harness.PG_BIN; PYTHON=harness.PYTHON
FIXTURE=Path(__file__).with_name('fixtures')/'work_activity.psql'; COMPANY='tasks-crud-parity'; OTHER='tasks-crud-parity-other'; KID='work-activity-fixture'
def port():
    with socket.socket() as s: s.bind(('127.0.0.1',0)); return s.getsockname()[1]
def request(base, token, path, company=COMPANY):
    req=urllib.request.Request(base+path,headers={'Authorization':'Bearer '+token,'x-company-slug':company})
    try:
        with urllib.request.urlopen(req,timeout=20) as r: return r.status,json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code,json.loads(e.read())
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, default=ROOT/"backend-rust/target/debug/pareto-sales-api.exe")
    args = parser.parse_args()
    rust_bin = args.rust_bin.resolve()
    if not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    ports=[port() for _ in range(5)]; pg,jwks,py,rs,_=ports; issuer=f'http://127.0.0.1:{jwks}'
    temporary=tempfile.TemporaryDirectory(prefix='pareto-work-activity-')
    scratch=Path(temporary.name); started=False; servers=[]; procs=[]
    key=rsa.generate_private_key(public_exponent=65537,key_size=2048); nums=key.public_key().public_numbers()
    enc=lambda b:base64.urlsafe_b64encode(b).rstrip(b'=').decode()
    data=json.dumps({'keys':[{'kty':'RSA','use':'sig','alg':'RS256','kid':KID,'n':enc(nums.n.to_bytes((nums.n.bit_length()+7)//8,'big')),'e':enc(nums.e.to_bytes((nums.e.bit_length()+7)//8,'big'))}]}).encode()
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path=='/.well-known/jwks.json' else 404); self.send_header('Content-Type','application/json'); self.end_headers()
            if self.path=='/.well-known/jwks.json': self.wfile.write(data)
        def log_message(self,*a): pass
    try:
        servers.append(ThreadingHTTPServer(('127.0.0.1',jwks),Handler)); threading.Thread(target=servers[0].serve_forever,daemon=True).start()
        subprocess.run([str(PG/'initdb.exe'),'-D',str(scratch/'pg'),'-U','postgres','--auth=trust','--no-locale','-E','UTF8'],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(PG/'pg_ctl.exe'),'-D',str(scratch/'pg'),'-o',f'-h 127.0.0.1 -p {pg}','-l',str(scratch/'pg.log'),'start'],check=True,stdout=subprocess.DEVNULL); started=True
        urls=[f'postgresql://postgres@127.0.0.1:{pg}/{n}' for n in ('work_activity_python','work_activity_rust')]
        for name,url in zip(('work_activity_python','work_activity_rust'),urls):
            subprocess.run([str(PG/'createdb.exe'),'-h','127.0.0.1','-p',str(pg),'-U','postgres',name],check=True)
            harness.bootstrap(url,'work')
            subprocess.run([str(PG/'psql.exe'),url,'-v','ON_ERROR_STOP=1','-f',str(FIXTURE)],check=True,stdout=subprocess.DEVNULL)
        now=datetime.now(timezone.utc)
        tokens = {
            sub: jwt.encode({'sub':sub,'iss':issuer,'iat':now,'exp':now+timedelta(minutes=20)},key,algorithm='RS256',headers={'kid':KID})
            for sub in ('manager-sub', 'other-sub', 'reader-sub')
        }
        token = tokens['manager-sub']
        common=os.environ|{'CLERK_ISSUER':issuer,'CLERK_JWKS_URL':issuer+'/.well-known/jwks.json','ENV':'test','SECRET_KEY':'work-activity-fixture'}
        for py_mode,db,urlport in [(True,urls[0],py),(False,urls[1],rs)]:
            env=common|{'DATABASE_URL':db,'BIND_ADDR':f'127.0.0.1:{urlport}'}
            if py_mode: env['PYTHONPATH']=str(ROOT/'backend')
            with (scratch/f'{urlport}.log').open('w', encoding='utf-8') as log:
                procs.append(subprocess.Popen([str(PYTHON),'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(urlport),'--lifespan','off','--log-level','critical'] if py_mode else [str(rust_bin)],cwd=ROOT/'backend' if py_mode else ROOT/'backend-rust',env=env,stdout=log,stderr=log))
        bases=[f'http://127.0.0.1:{py}',f'http://127.0.0.1:{rs}']
        for base,proc in zip(bases,procs):
            for _ in range(180):
                if proc.poll() is not None: raise RuntimeError(f'API exited: {(scratch/f"{rs if proc is procs[1] else py}.log").read_text(errors="replace")[-2000:]}')
                try: urllib.request.urlopen(base+'/health',timeout=1).close(); break
                except OSError: time.sleep(.25)
            else:
                raise RuntimeError("Work activity API readiness timeout")
        cases = [
            ('/api/v1/tasks/activity?limit=10', COMPANY, 200, 'manager-sub'),
            ('/api/v1/tasks/activity?limit=1&event_type=task_status_changed', COMPANY, 200, 'manager-sub'),
            ('/api/v1/tasks/activity?event_type=missing', COMPANY, 200, 'manager-sub'),
            ('/api/v1/tasks/activity?event_type=', COMPANY, 200, 'manager-sub'),
            ('/api/v1/tasks/901/activity?limit=2', COMPANY, 200, 'manager-sub'),
            ('/api/v1/tasks/902/activity', COMPANY, 404, 'manager-sub'),
            ('/api/v1/tasks/902/activity', COMPANY, 200, 'reader-sub'),
            ('/api/v1/tasks/903/activity', COMPANY, 404, 'manager-sub'),
            ('/api/v1/tasks/904/activity', COMPANY, 404, 'manager-sub'),
            ('/api/v1/tasks/901/activity', OTHER, 403, 'manager-sub'),
            ('/api/v1/tasks/901/activity', OTHER, 404, 'other-sub'),
        ]
        for path, company, expected, subject in cases:
            pair=[request(base,tokens[subject],path,company) for base in bases]
            assert pair[0][0]==pair[1][0]==expected,(path,pair)
            assert pair[0][1]==pair[1][1],(path,pair)
        assert request(bases[0],token,cases[0][0])[1], 'Expected populated activity feed'
        assert len(request(bases[0],token,'/api/v1/tasks/activity?limit=1&event_type=task_status_changed')[1])==1
        print('Work activity HTTP parity passed: feed/filter/order/limit, visible task, private/tenant isolation, non-empty response')
    finally:
        for p in procs: p.terminate()
        for p in procs:
            try:p.wait(timeout=5)
            except subprocess.TimeoutExpired:p.kill()
        for server in servers: server.shutdown(); server.server_close()
        if started: subprocess.run([str(PG/'pg_ctl.exe'),'-D',str(scratch/'pg'),'stop','-m','fast'],check=False,stdout=subprocess.DEVNULL)
        temporary.cleanup()
if __name__=='__main__': main()
