"""Compare member writes using two disposable PostgreSQL 18 databases and synthetic local JWT/JWKS.

Intentional contract differences observed here: the Python create handler writes a global
user row without a company binding; Rust creates that row with an ordinary user binding
only in the selected company. A retry for an already-linked email is 400 in Python and
idempotent 200 in Rust. Existing unlinked or other-company email collisions are 400/409
and never create a new binding. The legacy explicit superuser can update users outside
the selected company; Rust hides those records with 404. Both handlers accept role_id
without assigning it, and both audit avatar presence without persisting the raw image.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import run_organization_config_writes_http_parity as harness

ROOT = Path(__file__).resolve().parents[2]
FIXTURE = Path(__file__).with_name("fixtures") / "organization_members_write.psql"


def scalar(url: str, sql: str) -> str:
    return subprocess.check_output(
        [str(harness.PG_BIN / "psql.exe"), url, "-X", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql],
        text=True,
    ).strip()


def run_cases(bases, urls, tokens):
    def call(index, method, path, payload=None, identity="admin", company="org-directory"):
        return harness.request(bases[index], tokens.get(identity), company, path, method, payload)

    create = "/api/v1/members/"
    assert call(0, "POST", create, {"email":"new@animoshop.com.br","full_name":"New Person"}, identity=None)[0] == 401
    assert call(0, "POST", create, {"email":"denied@animoshop.com.br","full_name":"Denied"}, "common")[0] == 403
    for index, label in enumerate(("Python", "Rust")):
        role_request = call(index, "POST", create, {"email":"role@animoshop.com.br","full_name":"Role","role_id":1})
        assert role_request[0] == 200 and role_request[1]["role_id"] is None, (label, role_request)
        assert scalar(urls[index], "SELECT count(*) FROM user_access_role_assignments WHERE user_id=(SELECT id FROM \"user\" WHERE email='role@animoshop.com.br')") == "0"
        denied_role = call(index, "POST", create, {"email":"no-role@animoshop.com.br","full_name":"No Role","role_id":1}, "legacy-admin")
        assert denied_role[0] == 403, (label, denied_role)
        assert scalar(urls[index], "SELECT count(*) FROM \"user\" WHERE email='no-role@animoshop.com.br'") == "0"

    for email in ("foreign@animoshop.com.br", "unlinked@animoshop.com.br"):
        python = call(0, "POST", create, {"email":email,"full_name":"Collision"})
        rust = call(1, "POST", create, {"email":email,"full_name":"Collision"})
        assert python[0] == 400 and rust[0] == 409, (email, python, rust)
    domain_rejection = [call(i, "POST", create, {"email":"outside@example.com","full_name":"Outside"}) for i in range(2)]
    assert all(result[0] == 400 for result in domain_rejection), domain_rejection
    assert scalar(urls[0], "SELECT count(*) FROM user_companies WHERE user_id='foreign-company-user' AND company_id=1") == "0"
    assert scalar(urls[1], "SELECT count(*) FROM user_companies WHERE user_id='foreign-company-user' AND company_id=1") == "0"
    assert scalar(urls[0], "SELECT count(*) FROM user_companies WHERE user_id='unlinked-user' AND company_id=1") == "0"
    assert scalar(urls[1], "SELECT count(*) FROM user_companies WHERE user_id='unlinked-user' AND company_id=1") == "0"
    team_duplicate = [call(i, "POST", create, {"email":"team-only@animoshop.com.br","full_name":"Do not overwrite"}) for i in range(2)]
    assert team_duplicate[0][0] == 400 and team_duplicate[1][0] == 200, team_duplicate
    assert team_duplicate[1][1]["id"] == "team-only-user" and team_duplicate[1][1]["full_name"] == "Team Only Member", team_duplicate
    assert scalar(urls[1], "SELECT count(*) FROM user_companies WHERE user_id='team-only-user' AND company_id=1") == "0"
    assert scalar(urls[1], "SELECT count(*) FROM audit_events WHERE entity_id='team-only-user' AND action='member.created'") == "0"

    created = [call(i, "POST", create, {"email":"new@animoshop.com.br","full_name":"New Person","role_id":None,"company_id":2}) for i in range(2)]
    assert all(result[0] == 200 for result in created), created
    assert all(result[1]["email"] == "new@animoshop.com.br" and result[1]["role_id"] is None for result in created), created
    duplicate = [call(i, "POST", create, {"email":"new@animoshop.com.br","full_name":"Changed by retry"}) for i in range(2)]
    assert duplicate[0][0] == 400 and duplicate[1][0] == 200 and duplicate[1][1]["id"] == created[1][1]["id"], duplicate
    assert duplicate[1][1]["full_name"] == "New Person", duplicate
    for i, label in enumerate(("Python", "Rust")):
        assert scalar(urls[i], "SELECT count(*) FROM \"user\" WHERE lower(email)='new@animoshop.com.br'") == "1"
        assert scalar(urls[i], "SELECT count(*) FROM audit_events WHERE action='member.created' AND changes_json::jsonb->>'email'='new@animoshop.com.br'") == "1"
        assert scalar(urls[i], "SELECT count(*) FROM audit_events WHERE action='member.created' AND entity_id='" + created[i][1]["id"] + "' AND company_id=1 AND actor_id='admin-user'") == "1"
    assert scalar(urls[0], "SELECT count(*) FROM user_companies uc JOIN \"user\" u ON u.id=uc.user_id WHERE lower(u.email)='new@animoshop.com.br' AND uc.company_id=1") == "0"
    assert scalar(urls[1], "SELECT count(*) FROM user_companies uc JOIN \"user\" u ON u.id=uc.user_id WHERE lower(u.email)='new@animoshop.com.br' AND uc.company_id=1 AND uc.role='user'") == "1"
    assert scalar(urls[1], "SELECT count(*) FROM user_companies uc JOIN \"user\" u ON u.id=uc.user_id WHERE lower(u.email)='new@animoshop.com.br' AND uc.company_id=2") == "0"
    print("OK create: company/admin authorization, role guard, repeat handling; Rust creates one ordinary company binding, Python legacy creates none")

    failed_create = [call(i, "POST", create, {"email":"auditfail@animoshop.com.br","full_name":"ROLLBACK_AUDIT_MARKER"}) for i in range(2)]
    assert all(result[0] == 500 for result in failed_create), failed_create
    for i in range(2):
        assert scalar(urls[i], "SELECT count(*) FROM \"user\" WHERE email='auditfail@animoshop.com.br'") == "0"
        assert scalar(urls[i], "SELECT count(*) FROM audit_events WHERE entity_type='member' AND changes_json LIKE '%ROLLBACK_AUDIT_MARKER%'") == "0"
    print("OK create audit failure: both databases rolled back user and audit writes")

    secret = "avatar_raw_fixture_secret"
    profile = {"full_name":"Directory Admin Updated","nickname":"DAdmin","avatar_base64":secret}
    for i in range(2):
        result = call(i, "PUT", "/api/v1/members/admin-user", profile)
        assert result == (200, {"message":"Member updated"}), result
        audit = scalar(urls[i], "SELECT COALESCE(changes_json,'') FROM audit_events WHERE entity_type='member' AND action='member.updated' AND entity_id='admin-user' ORDER BY id DESC LIMIT 1")
        assert secret not in audit and '"after_present":true' in audit, (i, audit)
        assert scalar(urls[i], "SELECT image FROM \"user\" WHERE id='admin-user'") == secret
    email_collision = [call(i, "PUT", "/api/v1/members/admin-user", {"email":"foreign@animoshop.com.br"}) for i in range(2)]
    assert email_collision[0][0] == 500 and email_collision[1][0] == 409, email_collision
    assert all(scalar(urls[i], "SELECT email FROM \"user\" WHERE id='admin-user'") == "guilherme.andrade@animoshop.com.br" for i in range(2))
    failed_update = [call(i, "PUT", "/api/v1/members/admin-user", {"full_name":"ROLLBACK_AUDIT_MARKER"}) for i in range(2)]
    assert all(result[0] == 500 for result in failed_update), failed_update
    for i in range(2):
        assert scalar(urls[i], "SELECT name FROM \"user\" WHERE id='admin-user'") == "Directory Admin Updated"
    print("OK self profile: fields updated, raw avatar omitted from audit, duplicate email rejected; audit failure rolled back both updates")

    in_scope_update = [call(i, "PUT", "/api/v1/members/team-only-user", {"full_name":"Team Member Updated"}) for i in range(2)]
    assert all(result == (200, {"message":"Member updated"}) for result in in_scope_update), in_scope_update
    for i in range(2):
        assert scalar(urls[i], "SELECT name FROM \"user\" WHERE id='team-only-user'") == "Team Member Updated"
        assert scalar(urls[i], "SELECT count(*) FROM audit_events WHERE action='member.updated' AND entity_id='team-only-user' AND company_id=1 AND actor_id='admin-user'") == "1"
    print("OK selected-company member: explicit superuser updates a team-visible member and both APIs audit the change")

    foreign_update = [call(i, "PUT", "/api/v1/members/foreign-company-user", {"full_name":"Cross tenant"}) for i in range(2)]
    assert foreign_update[0][0] == 200 and foreign_update[1][0] == 404, foreign_update
    assert scalar(urls[0], "SELECT name FROM \"user\" WHERE id='foreign-company-user'") == "Cross tenant"
    assert scalar(urls[1], "SELECT name FROM \"user\" WHERE id='foreign-company-user'") == "Foreign Company Member"
    print("OK selected-company boundary: Python legacy superuser can update an external member; Rust refuses it with 404")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already-built Rust API executable")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust/target/debug/pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not args.rust_bin:
        subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
    for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"):
        if not (harness.PG_BIN / exe).is_file():
            raise SystemExit(f"PostgreSQL 18 not found: {harness.PG_BIN / exe}")
    if not harness.PYTHON.is_file():
        raise SystemExit(f"Backend Python not found: {harness.PYTHON}")

    import jwt
    from datetime import datetime, timedelta, timezone
    from cryptography.hazmat.primitives.asymmetric import rsa
    import base64
    import socket
    import tempfile
    import threading
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

    def free_port():
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            return sock.getsockname()[1]
    def b64(data):
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    kid = "pareto-members-parity"
    jwks = json.dumps({"keys":[{"kty":"RSA","use":"sig","alg":"RS256","kid":kid,
        "n":b64(numbers.n.to_bytes((numbers.n.bit_length()+7)//8,"big")),
        "e":b64(numbers.e.to_bytes((numbers.e.bit_length()+7)//8,"big"))}]}).encode()
    jwks_port, pg_port = free_port(), free_port()
    issuer = f"http://127.0.0.1:{jwks_port}"
    class JWKS(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200); self.send_header("Content-Type","application/json")
            self.send_header("Content-Length",str(len(jwks))); self.end_headers(); self.wfile.write(jwks)
        def log_message(self,*_args): pass
    jwks_server = ThreadingHTTPServer(("127.0.0.1",jwks_port),JWKS)
    threading.Thread(target=jwks_server.serve_forever,daemon=True).start()
    temp = Path(tempfile.mkdtemp(prefix="pareto-members-parity-"))
    processes=[]; pg_started=False
    try:
        subprocess.run([str(harness.PG_BIN/"initdb.exe"),"-D",str(temp/"data"),"-U","postgres","--auth=trust"],check=True,stdout=subprocess.DEVNULL)
        subprocess.run([str(harness.PG_BIN/"pg_ctl.exe"),"-D",str(temp/"data"),"-o",f"-h 127.0.0.1 -p {pg_port}","-l",str(temp/"postgres.log"),"start"],check=True,stdout=subprocess.DEVNULL)
        pg_started=True; urls=[]
        for db in ("members_python","members_rust"):
            subprocess.run([str(harness.PG_BIN/"createdb.exe"),"-h","127.0.0.1","-p",str(pg_port),"-U","postgres",db],check=True)
            url=f"postgresql://postgres@127.0.0.1:{pg_port}/{db}"
            subprocess.run([str(harness.PG_BIN/"psql.exe"),url,"-X","-P","pager=off","-v","ON_ERROR_STOP=1","-f",str(FIXTURE)],check=True,stdout=subprocess.DEVNULL)
            urls.append(url)
        now=datetime.now(timezone.utc)
        identities={"admin":"admin-sub","common":"config-denied-sub","legacy-admin":"config-legacy-admin-sub"}
        tokens={name:jwt.encode({"sub":sub,"iss":issuer,"iat":now,"exp":now+timedelta(minutes=30)},key,algorithm="RS256",headers={"kid":kid}) for name,sub in identities.items()}
        ports=(free_port(),free_port())
        for runtime,url,http_port in zip(("python","rust"),urls,ports):
            env=os.environ.copy() | {"DATABASE_URL":url,"CLERK_ISSUER":issuer,"CLERK_JWKS_URL":f"{issuer}/.well-known/jwks.json","ENV":"test","SECRET_KEY":"local-members-parity-only","BIND_ADDR":f"127.0.0.1:{http_port}"}
            if runtime=="python":
                env["PYTHONPATH"]=str(ROOT/"backend")
                cmd=[str(harness.PYTHON),"-m","uvicorn","app.main:app","--host","127.0.0.1","--port",str(http_port),"--lifespan","off"]
                cwd=ROOT/"backend"
            else: cmd,cwd=[str(rust_bin)],ROOT/"backend-rust"
            with (temp/f"{runtime}.log").open("w",encoding="utf-8") as log:
                process=subprocess.Popen(cmd,cwd=cwd,env=env,stdout=log,stderr=subprocess.STDOUT)
            processes.append(process)
            harness.wait_ready(f"http://127.0.0.1:{http_port}/health",process,runtime)
        run_cases([f"http://127.0.0.1:{p}" for p in ports],urls,tokens)
        print(f"Fixtures and server logs: {temp}")
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=8)
            except subprocess.TimeoutExpired: process.kill()
        if pg_started:
            subprocess.run([str(harness.PG_BIN/"pg_ctl.exe"),"-D",str(temp/"data"),"-m","immediate","stop"],stdout=subprocess.DEVNULL)
        jwks_server.shutdown(); jwks_server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
