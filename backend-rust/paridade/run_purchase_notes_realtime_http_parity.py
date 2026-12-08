"""Compare purchase notes realtime-session HTTP parity (Python vs Rust) and Rust WebSocket behavior on disposable PostgreSQL 18."""
from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import shutil
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
import websockets
from cryptography.hazmat.primitives.asymmetric import rsa
from websockets.exceptions import InvalidHandshake, InvalidStatus

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(os.environ.get("PARETO_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
RUST_DIR = ROOT / "backend-rust"

COMPANY_ONE = "notes-rt-one"
COMPANY_TWO = "notes-rt-two"
KID = "pareto-purchase-notes-rt-parity"
TEST_SECRET = "purchase-notes-realtime-parity-secret-key-2026"
REALTIME_CHANNEL = "purchase_operation_chat"
ALLOWED_ORIGIN = "http://localhost:3000"


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def http_request(
    base: str,
    token: str | None,
    path: str,
    method: str = "GET",
    payload: dict | None = None,
    company: str = COMPANY_ONE,
):
    raw = None if payload is None else json.dumps(payload).encode("utf-8")
    headers = {
        "x-company-slug": company,
        "Content-Type": "application/json",
        "x-request-id": "purchase-notes-rt-parity",
    }
    if token is not None:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            body = response.read()
            return response.status, json.loads(body) if body else None
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            decoded = json.loads(body) if body else None
        except json.JSONDecodeError:
            decoded = body.decode(errors="replace")
        return error.code, decoded


def wait_ready(url: str, process: subprocess.Popen, label: str, log: Path) -> None:
    deadline = time.monotonic() + 180
    while time.monotonic() < deadline:
        if process.poll() is not None:
            tail = log.read_text(encoding="utf-8", errors="replace")[-5000:] if log.is_file() else ""
            raise RuntimeError(f"{label} exited ({process.returncode}): {tail}")
        try:
            with urllib.request.urlopen(url, timeout=2):
                return
        except OSError:
            time.sleep(0.25)
    raise RuntimeError(f"{label} failed readiness: {url}")


def bootstrap(pg_url: str) -> None:
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata

register_sqlmodel_metadata()

async def main():
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
        await conn.execute(text(
            'CREATE TABLE "user" (id text primary key, name text, nickname text, image text, email text, role text, is_superuser boolean default false)'
        ))
        await conn.execute(text(
            'CREATE TABLE account ("accountId" text, "providerId" text, "userId" text)'
        ))
        await conn.execute(
            text(
                "INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) "
                "VALUES (1,:c1,'Notes RT One','local','local','local','local','local','public',true,now()),"
                "(2,:c2,'Notes RT Two','local','local','local','local','local','public',true,now())"
            ),
            {"c1": os.environ["COMPANY_ONE"], "c2": os.environ["COMPANY_TWO"]},
        )
        await conn.execute(text(
            "INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES "
            "('notes-manager','Notes Manager','manager@example.test','user',false),"
            "('notes-viewer','Notes Viewer','viewer@example.test','user',false),"
            "('notes-ops','Notes Ops','ops@example.test','user',false),"
            "('notes-nocap','Notes NoCap','nocap@example.test','user',false),"
            "('notes-other','Notes Other','other@example.test','user',false)"
        ))
        await conn.execute(text(
            "INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES "
            "('notes-manager-sub','clerk','notes-manager'),"
            "('notes-viewer-sub','clerk','notes-viewer'),"
            "('notes-ops-sub','clerk','notes-ops'),"
            "('notes-nocap-sub','clerk','notes-nocap'),"
            "('notes-other-sub','clerk','notes-other')"
        ))
        await conn.execute(text(
            "INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES "
            "('notes-manager',1,'user',true),"
            "('notes-viewer',1,'user',true),"
            "('notes-ops',1,'user',true),"
            "('notes-nocap',1,'user',true),"
            "('notes-other',2,'user',true)"
        ))
        await conn.execute(text(
            "INSERT INTO access_capabilities(id,key,resource,action,is_sensitive,created_at,updated_at) VALUES "
            "(1,'procurement.notes_manage','procurement','notes_manage',false,now(),now()),"
            "(2,'procurement.view','procurement','view',false,now(),now()),"
            "(3,'procurement.operations_manage','procurement','operations_manage',false,now(),now()),"
            "(4,'tasks.create','tasks','create',false,now(),now())"
        ))
        await conn.execute(text(
            "INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES "
            "(1,1,'notes-manager','Notes Manager','company',true,true,now(),now()),"
            "(2,1,'notes-viewer','Notes Viewer','company',true,true,now(),now()),"
            "(3,1,'notes-ops','Notes Ops','company',true,true,now(),now()),"
            "(4,1,'notes-nocap','Notes NoCap','company',true,true,now(),now()),"
            "(5,2,'notes-other','Notes Other','company',true,true,now(),now())"
        ))
        await conn.execute(text(
            "INSERT INTO access_role_capabilities(role_id,capability_id,created_at) VALUES "
            "(1,1,now()),(1,2,now()),"
            "(2,2,now()),"
            "(3,3,now()),"
            "(4,4,now()),"
            "(5,1,now()),(5,2,now())"
        ))
        await conn.execute(text(
            "INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES "
            "(1,'notes-manager',1,true,now(),now()),"
            "(1,'notes-viewer',2,true,now(),now()),"
            "(1,'notes-ops',3,true,now(),now()),"
            "(1,'notes-nocap',4,true,now(),now()),"
            "(2,'notes-other',5,true,now(),now())"
        ))
    from sqlmodel.ext.asyncio.session import AsyncSession
    from app.modules.purchase.models import ImportOperation

    async with AsyncSession(engine) as session:
        session.add(ImportOperation(id=1, company_id=1, name="Operação RT 1A"))
        session.add(ImportOperation(id=2, company_id=1, name="Operação RT 1B"))
        session.add(ImportOperation(id=3, company_id=2, name="Operação RT 2A"))
        await session.commit()
    await engine.dispose()

asyncio.run(main())
'''
    env = os.environ.copy()
    env.update(
        DATABASE_URL=pg_url,
        COMPANY_ONE=COMPANY_ONE,
        COMPANY_TWO=COMPANY_TWO,
        PYTHONPATH=str(ROOT / "backend"),
    )
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


async def recv_json_timeout(ws, timeout: float = 3.0) -> dict:
    raw = await asyncio.wait_for(ws.recv(), timeout=timeout)
    return json.loads(raw)


async def expect_no_event(ws, timeout: float = 0.25) -> None:
    try:
        raw = await asyncio.wait_for(ws.recv(), timeout=timeout)
    except asyncio.TimeoutError:
        return
    raise AssertionError(f"Unexpected websocket event leaked: {raw!r}")


async def expect_ws_rejected_with_close(
    ws_url: str,
    auth_payload: dict | None,
    expected_code: int,
    label: str,
    *,
    origin: str = ALLOWED_ORIGIN,
) -> None:
    async with websockets.connect(ws_url, origin=origin, open_timeout=5) as ws:
        if auth_payload is not None:
            await ws.send(json.dumps(auth_payload))
        first = await recv_json_timeout(ws, timeout=3.0)
        assert first.get("type") == "connection.error", f"{label}: expected connection.error, got {first}"
        try:
            extra = await asyncio.wait_for(ws.recv(), timeout=3.0)
            raise AssertionError(f"{label}: expected socket close {expected_code}, got extra frame {extra!r}")
        except websockets.exceptions.ConnectionClosed as closed:
            actual_code = closed.rcvd.code if closed.rcvd is not None else None
            assert actual_code == expected_code, (
                f"{label}: expected close code {expected_code}, got {actual_code} (reason={closed.rcvd.reason if closed.rcvd else None!r})"
            )


async def verify_rust_websocket(
    rs_base: str,
    rs_ws_base: str,
    tokens: dict[str, str],
    py_ticket_op1_viewer: str,
    rs_tickets: dict[str, str],
    pg_url_rs: str,
) -> tuple[int, list[str]]:
    failures = 0
    passed: list[str] = []

    def ok(msg: str) -> None:
        passed.append(msg)
        print(f"OK [WS] {msg}")

    def fail(msg: str) -> None:
        nonlocal failures
        failures += 1
        print(f"FAIL [WS] {msg}")

    ws_op1 = f"{rs_ws_base}/api/v1/purchase/operations/1/notes/ws"
    ws_op2 = f"{rs_ws_base}/api/v1/purchase/operations/2/notes/ws"
    ws_op3 = f"{rs_ws_base}/api/v1/purchase/operations/3/notes/ws"

    # 1. Origin validation (missing / disallowed)
    for label, origin_hdr in (("missing origin", None), ("disallowed origin", "https://evil.example")):
        try:
            kwargs = {"open_timeout": 5}
            if origin_hdr is not None:
                kwargs["origin"] = origin_hdr
            async with websockets.connect(ws_op1, **kwargs):
                fail(f"origin rejected ({label}): connection unexpectedly succeeded")
        except InvalidStatus as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code == 403:
                ok(f"origin rejected ({label}): HTTP 403")
            else:
                fail(f"origin rejected ({label}): expected HTTP 403, got {status_code}")
        except InvalidHandshake as exc:
            ok(f"origin rejected ({label}): handshake rejected ({exc})")

    # 2. Ticket rejections (4401)
    now = datetime.now(timezone.utc)
    expired_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": REALTIME_CHANNEL,
            "company_id": 1,
            "resource_id": 1,
            "sub": "notes-manager",
            "clerk_sub": "notes-manager-sub",
            "iat": now - timedelta(seconds=120),
            "exp": now - timedelta(seconds=10),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    wrong_secret_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": REALTIME_CHANNEL,
            "company_id": 1,
            "resource_id": 1,
            "sub": "notes-manager",
            "clerk_sub": "notes-manager-sub",
            "iat": now,
            "exp": now + timedelta(seconds=60),
        },
        "completely-wrong-secret",
        algorithm="HS256",
    )
    wrong_channel_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": "other_channel",
            "company_id": 1,
            "resource_id": 1,
            "sub": "notes-manager",
            "clerk_sub": "notes-manager-sub",
            "iat": now,
            "exp": now + timedelta(seconds=60),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    for label, url, payload, code in (
        ("non-authenticate message", ws_op1, {"type": "ping"}, 4401),
        ("missing ticket field", ws_op1, {"type": "authenticate"}, 4401),
        ("invalid signature ticket", ws_op1, {"type": "authenticate", "ticket": wrong_secret_ticket}, 4401),
        ("expired ticket", ws_op1, {"type": "authenticate", "ticket": expired_ticket}, 4401),
        ("wrong channel ticket", ws_op1, {"type": "authenticate", "ticket": wrong_channel_ticket}, 4401),
        ("ticket for op1 used on op2", ws_op2, {"type": "authenticate", "ticket": rs_tickets["op1_manager"]}, 4401),
    ):
        try:
            await expect_ws_rejected_with_close(url, payload, code, label)
            ok(f"rejected ({label}): close {code}")
        except Exception as exc:
            fail(f"rejected ({label}): {exc}")

    # 3. Authorization & tenant isolation rejections (4403)
    cross_company_claim_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": REALTIME_CHANNEL,
            "company_id": 2,
            "resource_id": 1,
            "sub": "notes-other",
            "clerk_sub": "notes-other-sub",
            "iat": now,
            "exp": now + timedelta(seconds=60),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    foreign_user_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": REALTIME_CHANNEL,
            "company_id": 1,
            "resource_id": 1,
            "sub": "notes-other",
            "clerk_sub": "notes-other-sub",
            "iat": now,
            "exp": now + timedelta(seconds=60),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    nocap_user_ticket = jwt.encode(
        {
            "type": "realtime_ticket",
            "channel": REALTIME_CHANNEL,
            "company_id": 1,
            "resource_id": 1,
            "sub": "notes-nocap",
            "clerk_sub": "notes-nocap-sub",
            "iat": now,
            "exp": now + timedelta(seconds=60),
        },
        TEST_SECRET,
        algorithm="HS256",
    )
    for label, url, payload, code in (
        ("ticket company_id=2 claiming op1", ws_op1, {"type": "authenticate", "ticket": cross_company_claim_ticket}, 4403),
        ("other-company user on company1 op1", ws_op1, {"type": "authenticate", "ticket": foreign_user_ticket}, 4403),
        ("user without procurement capability", ws_op1, {"type": "authenticate", "ticket": nocap_user_ticket}, 4403),
    ):
        try:
            await expect_ws_rejected_with_close(url, payload, code, label)
            ok(f"rejected ({label}): close {code}")
        except Exception as exc:
            fail(f"rejected ({label}): {exc}")

    # 4. Authenticated connections, presence, ping/pong, CRUD realtime events, isolation
    async with (
        websockets.connect(ws_op1, origin=ALLOWED_ORIGIN, open_timeout=5) as ws_a,
        websockets.connect(ws_op2, origin=ALLOWED_ORIGIN, open_timeout=5) as ws_op2_client,
        websockets.connect(ws_op3, origin=ALLOWED_ORIGIN, open_timeout=5) as ws_co2_client,
    ):
        # Connect Client A on (company=1, op=1) using Rust-issued ticket
        await ws_a.send(json.dumps({"type": "authenticate", "ticket": rs_tickets["op1_manager"]}))
        ready_a = await recv_json_timeout(ws_a)
        assert ready_a == {"type": "connection.ready", "operation_id": 1, "online_count": 1}, ready_a
        pres_a1 = await recv_json_timeout(ws_a)
        assert pres_a1 == {"type": "presence.updated", "operation_id": 1, "online_count": 1}, pres_a1
        ok("Client A authenticated on op1 (online_count=1)")

        # Ping/pong
        await ws_a.send(json.dumps({"type": "ping"}))
        pong = await recv_json_timeout(ws_a)
        assert pong.get("type") == "pong" and isinstance(pong.get("server_time"), str), pong
        ok("ping/pong works")

        # Connect Client C on (company=1, op=2) and Client D on (company=2, op=3)
        await ws_op2_client.send(json.dumps({"type": "authenticate", "ticket": rs_tickets["op2_manager"]}))
        ready_op2 = await recv_json_timeout(ws_op2_client)
        assert ready_op2 == {"type": "connection.ready", "operation_id": 2, "online_count": 1}, ready_op2
        pres_op2 = await recv_json_timeout(ws_op2_client)
        assert pres_op2 == {"type": "presence.updated", "operation_id": 2, "online_count": 1}, pres_op2

        await ws_co2_client.send(json.dumps({"type": "authenticate", "ticket": rs_tickets["op3_other"]}))
        ready_co2 = await recv_json_timeout(ws_co2_client)
        assert ready_co2 == {"type": "connection.ready", "operation_id": 3, "online_count": 1}, ready_co2
        pres_co2 = await recv_json_timeout(ws_co2_client)
        assert pres_co2 == {"type": "presence.updated", "operation_id": 3, "online_count": 1}, pres_co2

        await expect_no_event(ws_a)
        ok("presence isolated across op1, op2 and company2/op3")

        # Connect Client B on (company=1, op=1) using a Python-issued HS256 ticket!
        ws_b = await websockets.connect(ws_op1, origin=ALLOWED_ORIGIN, open_timeout=5)
        try:
            await ws_b.send(json.dumps({"type": "authenticate", "ticket": py_ticket_op1_viewer}))
            ready_b = await recv_json_timeout(ws_b)
            assert ready_b == {"type": "connection.ready", "operation_id": 1, "online_count": 2}, ready_b
            pres_b2 = await recv_json_timeout(ws_b)
            assert pres_b2 == {"type": "presence.updated", "operation_id": 1, "online_count": 2}, pres_b2
            pres_a2 = await recv_json_timeout(ws_a)
            assert pres_a2 == {"type": "presence.updated", "operation_id": 1, "online_count": 2}, pres_a2
            await expect_no_event(ws_op2_client)
            await expect_no_event(ws_co2_client)
            ok("Client B authenticated with Python-issued ticket; presence incremented to 2 without cross-room leak")

            # Validation error on create MUST NOT emit realtime event
            bad_status, _ = await asyncio.to_thread(
                http_request,
                rs_base,
                tokens["notes-manager-sub"],
                "/api/v1/purchase/operations/1/notes",
                "POST",
                {"content": "   ", "category": "geral", "mentions": "[]"},
                COMPANY_ONE,
            )
            assert bad_status == 400, bad_status
            await expect_no_event(ws_a)
            await expect_no_event(ws_b)
            ok("failed note validation emitted no realtime event")

            # Create note -> message.created delivered to Client A and B, NOT to op2 or company2/op3
            create_payload = {
                "content": "Realtime parity message",
                "category": "urgente",
                "mentions": "[]",
                "client_id": "rt-parity-msg-1",
            }
            st_create, created = await asyncio.to_thread(
                http_request,
                rs_base,
                tokens["notes-manager-sub"],
                "/api/v1/purchase/operations/1/notes",
                "POST",
                create_payload,
                COMPANY_ONE,
            )
            assert st_create == 200 and created["content"] == "Realtime parity message", (st_create, created)
            ev_a_create = await recv_json_timeout(ws_a)
            ev_b_create = await recv_json_timeout(ws_b)
            for ev in (ev_a_create, ev_b_create):
                assert ev["type"] == "message.created", ev
                assert ev["operation_id"] == 1, ev
                assert ev["message"]["id"] == created["id"], ev
                assert ev["message"]["content"] == "Realtime parity message", ev
                assert ev["message"]["category"] == "urgente", ev
                assert ev["message"]["client_id"] == "rt-parity-msg-1", ev
            await expect_no_event(ws_op2_client)
            await expect_no_event(ws_co2_client)
            ok("message.created delivered to op1 subscribers after commit without leaking to op2/company2")

            # Idempotent retry MUST NOT emit duplicate message.created
            st_retry, retried = await asyncio.to_thread(
                http_request,
                rs_base,
                tokens["notes-manager-sub"],
                "/api/v1/purchase/operations/1/notes",
                "POST",
                create_payload,
                COMPANY_ONE,
            )
            assert st_retry == 200 and retried["id"] == created["id"], (st_retry, retried)
            await expect_no_event(ws_a)
            await expect_no_event(ws_b)
            ok("idempotent note retry emitted no duplicate message.created")

            # Update note -> message.updated delivered to Client A and B, NOT to op2 or company2/op3
            st_upd, updated = await asyncio.to_thread(
                http_request,
                rs_base,
                tokens["notes-manager-sub"],
                f"/api/v1/purchase/operations/1/notes/{created['id']}",
                "PUT",
                {"content": "Realtime parity edited", "category": "logistica", "mentions": "[]"},
                COMPANY_ONE,
            )
            assert st_upd == 200 and updated["content"] == "Realtime parity edited", (st_upd, updated)
            ev_a_upd = await recv_json_timeout(ws_a)
            ev_b_upd = await recv_json_timeout(ws_b)
            for ev in (ev_a_upd, ev_b_upd):
                assert ev["type"] == "message.updated", ev
                assert ev["operation_id"] == 1, ev
                assert ev["message"]["id"] == created["id"], ev
                assert ev["message"]["content"] == "Realtime parity edited", ev
                assert ev["message"]["category"] == "logistica", ev
                assert ev["message"]["edited_at"] is not None, ev
            await expect_no_event(ws_op2_client)
            await expect_no_event(ws_co2_client)
            ok("message.updated delivered to op1 subscribers after commit without leaking to op2/company2")

            # Delete note -> message.deleted delivered to Client A and B, NOT to op2 or company2/op3
            st_del, deleted = await asyncio.to_thread(
                http_request,
                rs_base,
                tokens["notes-manager-sub"],
                f"/api/v1/purchase/operations/1/notes/{created['id']}",
                "DELETE",
                None,
                COMPANY_ONE,
            )
            assert st_del == 200 and deleted == {"ok": True}, (st_del, deleted)
            ev_a_del = await recv_json_timeout(ws_a)
            ev_b_del = await recv_json_timeout(ws_b)
            for ev in (ev_a_del, ev_b_del):
                assert ev == {"type": "message.deleted", "operation_id": 1, "message_id": created["id"]}, ev
            await expect_no_event(ws_op2_client)
            await expect_no_event(ws_co2_client)
            ok("message.deleted delivered to op1 subscribers after commit without leaking to op2/company2")
        finally:
            await ws_b.close()

        # Client B disconnected -> Client A receives presence.updated online_count=1
        pres_a_leave = await recv_json_timeout(ws_a)
        assert pres_a_leave == {"type": "presence.updated", "operation_id": 1, "online_count": 1}, pres_a_leave
        await expect_no_event(ws_op2_client)
        await expect_no_event(ws_co2_client)
        ok("presence decremented to 1 on Client B disconnect without cross-room leak")

        # Cross-operation isolation: create note on op2 -> op2_client receives it, op1 & company2 do NOT
        st_op2, created_op2 = await asyncio.to_thread(
            http_request,
            rs_base,
            tokens["notes-manager-sub"],
            "/api/v1/purchase/operations/2/notes",
            "POST",
            {"content": "Op2 isolated note", "category": "geral", "mentions": "[]"},
            COMPANY_ONE,
        )
        assert st_op2 == 200, (st_op2, created_op2)
        ev_op2 = await recv_json_timeout(ws_op2_client)
        assert ev_op2["type"] == "message.created" and ev_op2["operation_id"] == 2, ev_op2
        await expect_no_event(ws_a)
        await expect_no_event(ws_co2_client)
        ok("op2 message.created isolated from op1 and company2")

        # Cross-company isolation: create note on company 2 op3 -> co2_client receives it, op1 & op2 do NOT
        st_op3, created_op3 = await asyncio.to_thread(
            http_request,
            rs_base,
            tokens["notes-other-sub"],
            "/api/v1/purchase/operations/3/notes",
            "POST",
            {"content": "Company2 isolated note", "category": "geral", "mentions": "[]"},
            COMPANY_TWO,
        )
        assert st_op3 == 200, (st_op3, created_op3)
        ev_op3 = await recv_json_timeout(ws_co2_client)
        assert ev_op3["type"] == "message.created" and ev_op3["operation_id"] == 3, ev_op3
        await expect_no_event(ws_a)
        await expect_no_event(ws_op2_client)
        ok("company2/op3 message.created isolated from company1/op1 and op2")

    # Verify DB state after CRUD + delete on op1
    persisted = subprocess.check_output(
        [
            str(PG_BIN / "psql.exe"),
            pg_url_rs,
            "-At",
            "-c",
            "SELECT "
            "(SELECT count(*) FROM purchase_operation_notes WHERE operation_id=1)::text || '|' || "
            "(SELECT count(*) FROM purchase_operation_notes WHERE operation_id=2)::text || '|' || "
            "(SELECT count(*) FROM purchase_operation_notes WHERE operation_id=3)::text || '|' || "
            "(SELECT count(*) FROM audit_events WHERE entity_type='operation_note')::text",
        ],
        text=True,
    ).strip()
    assert persisted == "0|1|1|5", f"Unexpected DB state: {persisted}"
    ok(f"DB persistence verified ({persisted})")
    return failures, passed


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--reuse-built-binary", action="store_true")
    mode.add_argument("--rust-bin", type=Path, help="Use an already built pareto-sales-api executable")
    args = parser.parse_args()

    if not PYTHON.is_file() or any(
        not (PG_BIN / exe).is_file() for exe in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")
    ):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")

    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    jwks_url = f"{issuer}/.well-known/jwks.json"

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwks = json.dumps(
        {
            "keys": [
                {
                    "kty": "RSA",
                    "use": "sig",
                    "alg": "RS256",
                    "kid": KID,
                    "n": b64url(numbers.n.to_bytes((numbers.n.bit_length() + 7) // 8, "big")),
                    "e": b64url(numbers.e.to_bytes((numbers.e.bit_length() + 7) // 8, "big")),
                }
            ]
        }
    ).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json":
                self.wfile.write(jwks)

        def log_message(self, *_):
            pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), Handler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()

    scratch = Path(tempfile.mkdtemp(prefix="pareto-notes-realtime-parity-"))
    pg_started = False
    processes: list[subprocess.Popen] = []
    py_log_handle = None
    rs_log_handle = None

    try:
        subprocess.run(
            [str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(PG_BIN / "pg_ctl.exe"),
                "-D",
                str(scratch / "data"),
                "-o",
                f"-h 127.0.0.1 -p {pg_port}",
                "-l",
                str(scratch / "postgres.log"),
                "start",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        pg_started = True

        names = ("purchase_notes_rt_py", "purchase_notes_rt_rs")
        for name in names:
            subprocess.run(
                [str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name],
                check=True,
                stdout=subprocess.DEVNULL,
            )
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for url in urls:
            bootstrap(url)

        now = datetime.now(timezone.utc)
        subjects = (
            "notes-manager-sub",
            "notes-viewer-sub",
            "notes-ops-sub",
            "notes-nocap-sub",
            "notes-other-sub",
        )
        tokens = {
            sub: jwt.encode(
                {"sub": sub, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)},
                key,
                algorithm="RS256",
                headers={"kid": KID},
            )
            for sub in subjects
        }

        common_env = os.environ.copy()
        common_env.update(
            CLERK_ISSUER=issuer,
            CLERK_JWKS_URL=jwks_url,
            ENV="test",
            SECRET_KEY=TEST_SECRET,
        )
        py_env = common_env | {
            "DATABASE_URL": urls[0],
            "BIND_ADDR": f"127.0.0.1:{py_port}",
            "PYTHONPATH": str(ROOT / "backend"),
        }
        rs_env = common_env | {
            "DATABASE_URL": urls[1],
            "BIND_ADDR": f"127.0.0.1:{rs_port}",
        }
        for folder, env_var in ((".cargo-vendas", "CARGO_HOME"), (".rustup-vendas", "RUSTUP_HOME")):
            if (ROOT / folder).is_dir():
                rs_env[env_var] = str(ROOT / folder)

        rust_exe = (args.rust_bin or RUST_DIR / "target" / "debug" / "pareto-sales-api.exe").resolve()
        if not (args.reuse_built_binary or args.rust_bin):
            subprocess.run(
                ["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"],
                cwd=RUST_DIR,
                env=rs_env,
                check=True,
            )
        if not rust_exe.is_file():
            raise SystemExit(f"Missing Rust binary: {rust_exe}")

        py_log = scratch / "python.log"
        rs_log = scratch / "rust.log"
        py_log_handle = py_log.open("w", encoding="utf-8")
        rs_log_handle = rs_log.open("w", encoding="utf-8")

        processes.append(
            subprocess.Popen(
                [
                    str(PYTHON),
                    "-m",
                    "uvicorn",
                    "app.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(py_port),
                    "--lifespan",
                    "off",
                    "--log-level",
                    "error",
                ],
                cwd=ROOT / "backend",
                env=py_env,
                stdout=py_log_handle,
                stderr=py_log_handle,
            )
        )
        processes.append(
            subprocess.Popen(
                [str(rust_exe)],
                cwd=RUST_DIR,
                env=rs_env,
                stdout=rs_log_handle,
                stderr=rs_log_handle,
            )
        )

        py_base = f"http://127.0.0.1:{py_port}"
        rs_base = f"http://127.0.0.1:{rs_port}"
        rs_ws_base = f"ws://127.0.0.1:{rs_port}"

        wait_ready(py_base + "/health", processes[0], "Python", py_log)
        wait_ready(rs_base + "/health", processes[1], "Rust", rs_log)

        failures = 0

        def check_both(
            label: str,
            op_id: int,
            token: str | None,
            expected_status: int,
            company: str = COMPANY_ONE,
        ):
            nonlocal failures
            path = f"/api/v1/purchase/operations/{op_id}/notes/realtime-session"
            py_res = http_request(py_base, token, path, "POST", None, company)
            rs_res = http_request(rs_base, token, path, "POST", None, company)
            if py_res[0] != expected_status or rs_res[0] != expected_status:
                print(
                    f"FAIL [HTTP] {label}: expected={expected_status} Python={py_res} Rust={rs_res}"
                )
                failures += 1
            else:
                print(f"OK [HTTP] {label}: both HTTP {expected_status}")
            return py_res, rs_res

        # Part A: HTTP parity for POST .../notes/realtime-session
        check_both("missing auth -> 401", 1, None, 401)
        check_both("invalid JWT -> 401", 1, "not-a-valid-jwt", 401)
        check_both("no procurement capability -> 403", 1, tokens["notes-nocap-sub"], 403)
        check_both("cross-company slug (company1 user on company2) -> 403", 3, tokens["notes-manager-sub"], 403, COMPANY_TWO)
        check_both("cross-company slug (company2 user on company1) -> 403", 1, tokens["notes-other-sub"], 403, COMPANY_ONE)
        check_both("operation from other company -> 404", 3, tokens["notes-manager-sub"], 404, COMPANY_ONE)
        check_both("non-existent operation -> 404", 99999, tokens["notes-manager-sub"], 404, COMPANY_ONE)

        py_mgr, rs_mgr = check_both("authorized procurement.notes_manage -> 200", 1, tokens["notes-manager-sub"], 200)
        py_view, rs_view = check_both("authorized procurement.view -> 200", 1, tokens["notes-viewer-sub"], 200)
        py_ops, rs_ops = check_both("authorized procurement.operations_manage -> 200", 1, tokens["notes-ops-sub"], 200)
        _, rs_op2 = check_both("authorized op2 manager -> 200", 2, tokens["notes-manager-sub"], 200)
        py_other, rs_other = check_both("authorized company2 op3 -> 200", 3, tokens["notes-other-sub"], 200, COMPANY_TWO)

        expected_pairs = [
            ("notes-manager op1", py_mgr[1], rs_mgr[1], 1, 1, "notes-manager"),
            ("notes-viewer op1", py_view[1], rs_view[1], 1, 1, "notes-viewer"),
            ("notes-ops op1", py_ops[1], rs_ops[1], 1, 1, "notes-ops"),
            ("notes-other op3", py_other[1], rs_other[1], 2, 3, "notes-other"),
        ]
        for label, py_body, rs_body, expected_company, expected_op, expected_user in expected_pairs:
            assert isinstance(py_body, dict) and isinstance(rs_body, dict), (label, py_body, rs_body)
            assert set(py_body.keys()) == {"ticket", "expires_in"}, (label, py_body)
            assert set(rs_body.keys()) == {"ticket", "expires_in"}, (label, rs_body)
            assert py_body["expires_in"] == 60 and rs_body["expires_in"] == 60, (label, py_body, rs_body)
            assert "ws_url" not in py_body and "ws_url" not in rs_body

            py_claims = jwt.decode(py_body["ticket"], TEST_SECRET, algorithms=["HS256"])
            rs_claims = jwt.decode(rs_body["ticket"], TEST_SECRET, algorithms=["HS256"])
            for side, claims in (("Python", py_claims), ("Rust", rs_claims)):
                assert claims["type"] == "realtime_ticket", (label, side, claims)
                assert claims["channel"] == REALTIME_CHANNEL, (label, side, claims)
                assert claims["company_id"] == expected_company, (label, side, claims)
                assert claims["resource_id"] == expected_op, (label, side, claims)
                assert claims["sub"] == expected_user, (label, side, claims)
                assert claims["exp"] - claims["iat"] == 60, (label, side, claims)
            assert "clerk_sub" not in py_claims and isinstance(rs_claims.get("clerk_sub"), str)
            print(f"OK [HTTP] {label}: JSON format & HS256 claims match (Rust adds clerk_sub)")

        # Part B: WebSocket tests against Rust
        rs_tickets = {
            "op1_manager": rs_mgr[1]["ticket"],
            "op1_viewer": rs_view[1]["ticket"],
            "op2_manager": rs_op2[1]["ticket"],
            "op3_other": rs_other[1]["ticket"],
        }
        ws_failures, _ = asyncio.run(
            verify_rust_websocket(
                rs_base=rs_base,
                rs_ws_base=rs_ws_base,
                tokens=tokens,
                py_ticket_op1_viewer=py_view[1]["ticket"],
                rs_tickets=rs_tickets,
                pg_url_rs=urls[1],
            )
        )
        failures += ws_failures

        if failures:
            print(f"FAILED: {failures} check(s) failed")
            return 1
        print("ALL PURCHASE NOTES REALTIME HTTP & WEBSOCKET PARITY CHECKS PASSED")
        return 0
    finally:
        for process in processes:
            if process.poll() is None:
                process.terminate()
        for process in processes:
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
        if py_log_handle:
            py_log_handle.close()
        if rs_log_handle:
            rs_log_handle.close()
        if pg_started:
            subprocess.run(
                [str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "immediate", "stop"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        jwks_server.shutdown()
        jwks_server.server_close()
        shutil.rmtree(scratch, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
