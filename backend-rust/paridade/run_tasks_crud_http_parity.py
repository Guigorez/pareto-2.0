"""Compare task CRUD and task-tag HTTP contracts against disposable PostgreSQL databases."""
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
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

ROOT = Path(__file__).resolve().parents[2]
PYTHON = ROOT / "backend" / ".venv" / "Scripts" / "python.exe"
PG_BIN = Path(r"C:\Program Files\PostgreSQL\18\bin")
COMPANY = "tasks-crud-parity"
OTHER_COMPANY = "tasks-crud-parity-other"
KID = "pareto-tasks-crud-parity"
RUST_TASK_FIELDS = {
    "requires_evidence": False,
    "waiting_third_party_since": None,
    "waiting_third_party_entity": None,
    "evidence_text": None,
    "evidence_url": None,
    "evidence_protocol": None,
    "evidence_registered_by": None,
    "evidence_registered_at": None,
}


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def request(base, token, path, method="GET", payload=None, company=COMPANY, content_type="application/json"):
    raw = payload if isinstance(payload, bytes) else None if payload is None else json.dumps(payload).encode()
    headers = {"x-company-slug": company, "x-request-id": "tasks-crud-parity"}
    if raw is not None:
        headers["Content-Type"] = content_type
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=raw, method=method, headers=headers)
    try:
        response = urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as error:
        body = error.read()
        try:
            return error.code, json.loads(body) if body else None
        except json.JSONDecodeError:
            return error.code, body.decode(errors="replace")
    with response:
        body = response.read()
        is_json = response.headers.get_content_type() == "application/json"
        return response.status, (json.loads(body) if is_json else body) if body else None


def comparable(value):
    if isinstance(value, dict):
        normalized = {k: comparable(v) for k, v in value.items()}
        for field in ("created_at", "updated_at", "edit_lock_at", "completed_at"):
            if value.get(field) is not None:
                datetime.fromisoformat(value[field])
                normalized[field] = "<timestamp>"
        return normalized
    if isinstance(value, list):
        return [comparable(item) for item in value]
    return value


def matching_body(python, rust):
    if isinstance(python, list):
        return isinstance(rust, list) and len(python) == len(rust) and all(
            matching_body(left, right) for left, right in zip(python, rust)
        )
    if isinstance(python, dict) and "visibility_scope" in python and isinstance(rust, dict):
        rust_common = dict(rust)
        for field, default in RUST_TASK_FIELDS.items():
            if field not in rust_common or rust_common.pop(field) is not default:
                return False
        return comparable(python) == comparable(rust_common)
    return comparable(python) == comparable(rust)


def bootstrap(database_url, fixture_area):
    script = r'''import asyncio, os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel
from app.core.database import register_sqlmodel_metadata
register_sqlmodel_metadata()
async def main():
 url=os.environ['DATABASE_URL'].replace('postgresql://','postgresql+asyncpg://')
 engine=create_async_engine(url)
 async with engine.begin() as c:
  await c.run_sync(SQLModel.metadata.create_all)
  await c.execute(text('CREATE TABLE "user" (id text PRIMARY KEY,name text,nickname text,image text,email text,role text,is_superuser boolean NOT NULL DEFAULT false)'))
  await c.execute(text('CREATE TABLE account ("accountId" text NOT NULL,"providerId" text NOT NULL,"userId" text NOT NULL)'))
  await c.execute(text("INSERT INTO companies(id,slug,name,erp_server,erp_database,erp_user,erp_password,erp_driver,schema_name,is_active,created_at) VALUES (1,:slug,'Task fixture','local','local','local','local','local','public',true,now()),(2,:other,'Other task fixture','local','local','local','local','local','public',true,now())"),{'slug':os.environ['TASK_COMPANY'],'other':os.environ['TASK_OTHER']})
  await c.execute(text("INSERT INTO \"user\"(id,name,email,role,is_superuser) VALUES ('task-manager','Task Manager','manager@example.test','user',false),('task-reader','Task Reader','reader@example.test','user',false),('other-manager','Other Manager','other@example.test','user',false)"))
  await c.execute(text("INSERT INTO account(\"accountId\",\"providerId\",\"userId\") VALUES ('manager-sub','clerk','task-manager'),('reader-sub','clerk','task-reader'),('other-sub','clerk','other-manager')"))
  await c.execute(text("INSERT INTO user_companies(user_id,company_id,role,is_default) VALUES ('task-manager',1,'user',true),('task-reader',1,'user',false),('other-manager',1,'user',false),('other-manager',2,'user',true)"))
  keys=['tasks.create','tasks.edit','tasks.assign','tasks.tags_manage','tasks.boards_manage','tasks.calendar_manage']
  for key in keys: await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES (:k,'tasks',:a,false,now(),now())"),{'k':key,'a':key.split('.')[1]})
  await c.execute(text("INSERT INTO access_roles(id,company_id,slug,name,default_scope,is_system,is_active,created_at,updated_at) VALUES (1,1,'task-manager','Task Manager','global',true,true,now(),now()),(2,2,'other-manager','Other Manager','global',true,true,now(),now())"))
  await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key=ANY(:keys)"),{'keys':keys})
  await c.execute(text("INSERT INTO user_access_role_assignments(company_id,user_id,role_id,is_active,created_at,updated_at) VALUES (1,'task-manager',1,true,now(),now()),(1,'other-manager',1,true,now(),now()),(2,'other-manager',2,true,now(),now())"))
  if os.environ['PARETO_PARITY_AREA']=='purchase':
   from app.modules.purchase.models import ImportOperation
   await c.execute(ImportOperation.__table__.insert(), [{'id':301,'company_id':1,'name':'Document fixture A'},{'id':302,'company_id':2,'name':'Document fixture B'}])
   await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.documents_manage','procurement','documents_manage',false,now(),now())"))
   await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='procurement.documents_manage'"))
  if os.environ['PARETO_PARITY_AREA']=='purchase-review':
   from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
   await c.execute(ImportOperation.__table__.insert().values(id=301,company_id=1,name='Review fixture',exchange_rate=5.4))
   await c.execute(PurchaseOrder.__table__.insert().values(id=401,company_id=1,operation_id=301,name='Container A',total_cif=120,final_total_cost=900))
   await c.execute(PurchaseItem.__table__.insert().values(id=501,company_id=1,operation_id=301,order_id=401,product_name='Fixture item',ncm_code='8516.79.20',quantity=2,unit_fob=30,total_fob=0))
   await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('procurement.operations_manage','procurement','operations_manage',false,now(),now())"))
   await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='procurement.operations_manage'"))
  if os.environ['PARETO_PARITY_AREA']=='ads':
   await c.execute(text("INSERT INTO access_capabilities(key,resource,action,is_sensitive,created_at,updated_at) VALUES ('marketing.ads_groups_manage','marketing','ads_groups_manage',false,now(),now())"))
   await c.execute(text("INSERT INTO access_role_capabilities(role_id,capability_id,created_at) SELECT r.id,c.id,now() FROM access_roles r CROSS JOIN access_capabilities c WHERE c.key='marketing.ads_groups_manage'"))
 await engine.dispose()
asyncio.run(main())'''
    env = os.environ.copy() | {"DATABASE_URL": database_url, "TASK_COMPANY": COMPANY, "TASK_OTHER": OTHER_COMPANY, "PYTHONPATH": str(ROOT / "backend"), "PARETO_PARITY_AREA": fixture_area}
    subprocess.run([str(PYTHON), "-c", script], cwd=ROOT / "backend", env=env, check=True)


def verify_task_details(both, task_path):
    task_ids = []
    for title in ("Checklist task", "Prerequisite task"):
        created = both(title, task_path, "POST", {"title": title}, expected=201)
        if any(status != 201 for status, _ in created):
            return
        task_ids.append(tuple(result["id"] for _, result in created))
    task, prerequisite = task_ids
    task_urls = tuple(f"{task_path}/{id}" for id in task)
    checklist = tuple(f"{url}/checklist" for url in task_urls)
    dependencies = tuple(f"{url}/dependencies" for url in task_urls)
    both("read empty checklist", checklist)
    both("checklist hidden across companies", checklist, subject="other-sub", company=OTHER_COMPANY, expected=404)
    both("reader cannot add checklist item", checklist, "POST", {"title": "Denied"}, subject="reader-sub", expected=403, body=False)
    added = both("add checklist item", checklist, "POST", {"title": "  Conferir estoque  ", "expected_version": 1}, expected=201)
    if all(status == 201 for status, _ in added):
        item = tuple(f"{url}/{result['id']}" for url, (_, result) in zip(checklist, added))
        both("read added checklist item", checklist)
        both("stale checklist edit", item, "PATCH", {"completed": True, "expected_version": 1}, expected=409)
        both("complete checklist item", item, "PATCH", {"completed": True, "expected_version": 2})
        both("remove checklist item", tuple(f"{url}?expected_version=3" for url in item), "DELETE", expected=204)
        both("read checklist after removal", checklist)
    both("read empty dependencies", dependencies)
    both("dependencies hidden across companies", dependencies, subject="other-sub", company=OTHER_COMPANY, expected=404)
    both("reject self dependency", dependencies, "POST", tuple({"depends_on_task_id": id} for id in task), expected=400)
    dep = both("add prerequisite", dependencies, "POST", tuple({"depends_on_task_id": id} for id in prerequisite), expected=201)
    if all(status == 201 for status, _ in dep):
        both("read prerequisite", dependencies)
        reverse = tuple(f"{task_path}/{id}/dependencies" for id in prerequisite)
        both("reject dependency cycle", reverse, "POST", tuple({"depends_on_task_id": id} for id in task), expected=400)
        dep_urls = tuple(f"{url}/{result['id']}" for url, (_, result) in zip(dependencies, dep))
        both("remove prerequisite", dep_urls, "DELETE", expected=204)
        both("read dependencies after removal", dependencies)
    checked = both("add mandatory completion criterion", checklist, "POST", {"title": "Conferir saldo"}, expected=201)
    if any(status != 201 for status, _ in checked):
        return
    gated = both("completion blocked by required checklist item", task_urls, "PUT", {"status": "done"}, expected=409)
    if any(status != 409 for status, _ in gated):
        return
    item_urls = tuple(f"{url}/{result['id']}" for url, (_, result) in zip(checklist, checked))
    both("complete mandatory criterion", item_urls, "PATCH", {"completed": True})
    both("add prerequisite for completion gate", dependencies, "POST", tuple({"depends_on_task_id": id} for id in prerequisite), expected=201)
    gated = both("completion blocked by unfinished prerequisite", task_urls, "PUT", {"status": "done"}, expected=409)
    if all(status == 409 for status, _ in gated):
        prerequisite_urls = tuple(f"{task_path}/{id}" for id in prerequisite)
        both("finish prerequisite", prerequisite_urls, "PUT", {"status": "done"})
        both("finish task after both gates are satisfied", task_urls, "PUT", {"status": "done"})


def verify_home_preferences(both, database_urls, bases, tokens):
    path = "/api/v1/home/preferences"
    both("preferences require authentication", path, subject="", expected=401, body=False)
    initial = both("default layout", path, subject="other-sub")
    for status, body in initial:
        assert status == 200 and body["version"] == 1 and body["preset"] == "default", body
        assert len(body["widgets"]) == 6 and body["updated_at"] is None, body

    custom = {
        "version": 2,
        "preset": "custom",
        "widgets": [
            {"id": "sales_mtd", "order": 0, "size": "full", "visible": True, "settings": {"filtro": "ação"}},
            {"id": "finance_dre", "order": 1, "size": None, "visible": False},
        ],
    }
    both("save a layout for the active company", path, "PUT", custom, subject="other-sub")
    observed = both("load layout with Unicode settings", path, subject="other-sub")
    for status, body in observed:
        assert status == 200 and body["version"] == 2, body
        assert body["widgets"][0] == custom["widgets"][0] and body["widgets"][1]["size"] is None, body
    for subject, company in (("reader-sub", COMPANY), ("other-sub", OTHER_COMPANY)):
        isolated = both("saved layout is isolated by user and company", path, subject=subject, company=company)
        assert all(status == 200 and body["updated_at"] is None for status, body in isolated)
    both("reject duplicate widget IDs", path, "PUT", {"widgets": [custom["widgets"][0]] * 2}, subject="other-sub", expected=422, body=False)
    both("reject empty layout", path, "PUT", {"widgets": []}, subject="other-sub", expected=422, body=False)
    both("reject negative position", path, "PUT", {"widgets": [{"id": "my_day", "order": -1}]}, subject="other-sub", expected=422, body=False)
    both("reject overlong preset", path, "PUT", {**custom, "preset": "x" * 65}, subject="other-sub", expected=422, body=False)
    both("invalid writes leave layout intact", path, subject="other-sub")

    for base in bases:
        with ThreadPoolExecutor(max_workers=8) as workers:
            outcomes = list(workers.map(
                lambda order: request(base, tokens["other-sub"], path, "PUT", {
                    "widgets": [{"id": "operations", "order": order}]
                }),
                range(8),
            ))
        assert all(status == 200 for status, _ in outcomes), outcomes
    print("OK eight concurrent writes per backend")

    for db in database_urls:
        def sql(query):
            return subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-v", "ON_ERROR_STOP=1", "-At", "-c", query], text=True).strip()
        scope = "user_id='other-manager' AND company_id=1 AND dashboard_key='home'"
        written = sql(f"SELECT count(*) FROM user_dashboard_preferences WHERE {scope}")
        assert written == "1", written
        sql(f"UPDATE user_dashboard_preferences SET layout='{{' WHERE {scope}")
    restored = both("recover corrupt legacy layout", path, subject="other-sub")
    assert all(status == 200 and body["updated_at"] is None for status, body in restored)
    both("save second company layout", path, "PUT", custom, subject="other-sub", company=OTHER_COMPANY)
    reset = both("reset only active company's layout", path + "/reset", "POST", subject="other-sub")
    assert all(status == 200 and body["version"] == 1 and body["updated_at"] is None for status, body in reset)
    remained = both("other company retained its layout", path, subject="other-sub", company=OTHER_COMPANY)
    assert all(status == 200 and body["version"] == 2 and body["updated_at"] for status, body in remained)


def verify_purchase_documents(both, database_urls, bases, tokens):
    operation = "/api/v1/purchase/operations/301/documents"
    files = "/api/v1/purchase/operations/documents"
    data = b"%PDF-1.4\n% Pareto local test fixture\n%%EOF"
    boundary = "pareto-fixture-documents"
    multipart = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="invoice.pdf"\r\n'
        "Content-Type: application/pdf\r\n\r\n"
    ).encode() + data + f"\r\n--{boundary}--\r\n".encode()
    content_type = f"multipart/form-data; boundary={boundary}"
    upload_path = operation + "/upload?doc_type=ci"
    both("list empty operation documents", operation)
    both("operation documents isolated by company", operation, subject="other-sub", company=OTHER_COMPANY, expected=404)
    for base in bases:
        denied = request(base, tokens["reader-sub"], upload_path, "POST", multipart, content_type=content_type)
        assert denied[0] == 403, denied
        status, document = request(base, tokens["manager-sub"], upload_path, "POST", multipart, content_type=content_type)
        assert status == 200, (status, document)
        assert document["operation_id"] == 301 and document["file_name"] == "invoice.pdf" and document["doc_type"] == "ci", document
        datetime.fromisoformat(document["uploaded_at"])
        assert request(base, tokens["manager-sub"], operation) == (200, [document])
        url = document["file_url"]
        assert url.startswith(files + "/file/"), url
        assert request(base, tokens["manager-sub"], url) == (200, data)
        assert request(base, tokens["other-sub"], url, company=OTHER_COMPANY)[0] == 404
        document_path = f'{files}/{document["id"]}'
        assert request(base, tokens["reader-sub"], document_path, "DELETE")[0] == 403
        assert request(base, tokens["other-sub"], document_path, "DELETE", company=OTHER_COMPANY)[0] == 404
        assert request(base, tokens["manager-sub"], document_path, "DELETE") == (200, {"ok": True})
        assert request(base, tokens["manager-sub"], url)[0] == 404
        assert request(base, tokens["manager-sub"], operation) == (200, [])
    for db in database_urls:
        query = "SELECT action FROM audit_events WHERE entity_type='operation_document' ORDER BY id"
        audit = subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).splitlines()
        assert audit == ["purchase.operation_document_uploaded", "purchase.operation_document_deleted"], audit
    print("OK document upload, read, delete, permissions and two persisted audit events per API")


def verify_ads_groups(both, database_urls):
    groups = "/api/v1/ads/groups"
    payload = {"code": "PARITY-BUNDLE", "name": "Fixture de anúncios", "channel": "GLOBAL"}
    both("read empty Ads groups", groups)
    both("Ads writes require capability", groups, "POST", payload, subject="reader-sub", expected=403, body=False)
    created = both("create Ads group", groups, "POST", payload)
    if any(status != 200 for status, _ in created):
        return
    group_urls = tuple(f"{groups}/{body['id']}" for _, body in created)
    item_lists = tuple(f"{url}/items" for url in group_urls)
    both("read Ads group", groups + "?channel=GLOBAL")
    both("other company cannot see Ads groups", groups, subject="other-sub", company=OTHER_COMPANY)
    both("reject duplicate group", groups, "POST", payload, expected=400, body=False)
    both("edit group name and notes", group_urls, "PATCH", {"name": "Fixture atualizada", "notes": "Ação local"})
    item = both("add a product to group", item_lists, "POST", {"product_sku": "SKU-A", "is_primary": True})
    if all(status == 200 for status, _ in item):
        item_urls = tuple(f"{groups}/items/{body['id']}" for _, body in item)
        both("list group items", item_lists)
        both("edit allocation weight", item_urls, "PATCH", {"allocation_weight": 12.5})
        both("remove group item", item_urls, "DELETE")
    both("delete Ads group", group_urls, "DELETE")
    both("removed Ads group is absent", groups)
    query = """
        SELECT jsonb_build_array(company_id,actor_id,action,entity_type,entity_id,entity_label_snapshot,changes_json::jsonb)
        FROM audit_events WHERE entity_type IN ('ads_product_group','ads_product_group_item') ORDER BY id
    """
    audits = [
        subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).splitlines()
        for db in database_urls
    ]
    snapshots = [[json.loads(line) for line in rows] for rows in audits]
    assert snapshots[0] == snapshots[1] and len(snapshots[0]) == 6, snapshots
    print("OK six persisted Ads audit events with matching snapshots")


def verify_focus_session(both, database_urls):
    tasks = "/api/v1/tasks"
    local_date = "2026-12-04"
    create = both("create a task for focus", tasks + "/tasks", "POST", {"title": "Revisar inventário"}, expected=201)
    if any(status != 201 for status, _ in create):
        return
    ids = tuple(body["id"] for _, body in create)
    task_urls = tuple(f"{tasks}/tasks/{id}/checklist" for id in ids)
    criteria = both("register a mandatory criterion", task_urls, "POST", {"title": "Conferir documento"}, expected=201)
    if any(status != 201 for status, _ in criteria):
        return
    payload = tuple({"task_id": id, "local_date": local_date} for id in ids)
    started = both("start focus session", tasks + "/focus/start", "POST", payload, body=False)
    for task_id, (status, body) in zip(ids, started):
        assert status == 200 and body["active_session"]["task_id"] == task_id, (status, body)
    state = both("My Day sees the active focus session", f"{tasks}/my-day?date={local_date}", body=False)
    for task_id, (status, body) in zip(ids, state):
        assert status == 200 and body["active_session"]["task_id"] == task_id, (status, body)
    other = both("company boundary isolates the active session", f"{tasks}/my-day?date={local_date}",
                 subject="other-sub", company=OTHER_COMPANY, body=False)
    assert all(status == 200 and body["active_session"] is None for status, body in other), other
    both("incomplete checklist blocks focus completion", tasks + "/focus/complete", "POST", payload, expected=409, body=False)
    paused = both("pause focus persists the session end", tasks + "/focus/pause", "POST", {"local_date": local_date}, body=False)
    assert all(status == 200 and body["active_session"] is None for status, body in paused), paused
    item_urls = tuple(f"{url}/{body['id']}" for url, (_, body) in zip(task_urls, criteria))
    both("complete the criterion", item_urls, "PATCH", {"completed": True})
    both("restart focus session", tasks + "/focus/start", "POST", payload, body=False)
    completed = both("complete focused task", tasks + "/focus/complete", "POST", payload, body=False)
    for task_id, (status, body) in zip(ids, completed):
        assert status == 200 and body["active_session"] is None, (status, body)
        assert any(item["task_id"] == task_id for item in body["completed_items"]), body
    for db, task_id in zip(database_urls, ids):
        query = f"SELECT status,(SELECT count(*) FROM focus_sessions WHERE task_id={task_id} AND ended_at IS NOT NULL) FROM tasks WHERE id={task_id}"
        persisted = subprocess.check_output([str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True).strip()
        assert persisted == "done|2", persisted
    print("OK task status and two ended sessions persisted in both databases")


def verify_calendar_events(both, database_urls):
    events = "/api/v1/tasks/events"
    payload = {
        "title": "Reunião de planejamento",
        "start_date": "2026-12-08T14:00:00",
        "end_date": "2026-12-08T14:00:00",
        "description": "Revisar compras",
        "event_type": "meeting",
        "color": "#334455",
        "platform": "teams",
    }
    both("calendar requires authentication", events, "POST", payload, subject=None, expected=401, body=False)
    both("calendar create requires capability", events, "POST", payload, subject="reader-sub", expected=403)
    created = both("create calendar event with adjusted duration", events, "POST", payload, expected=201)
    assert all(status == 201 and item["end_date"] == "2026-12-08T15:00:00" for status, item in created), created
    paths = tuple(f"{events}/{item['id']}" for _, item in created)
    both("read calendar event", paths)
    both("list calendar events", events)
    for label, query, includes_event in (
        ("calendar range includes events within the window", "start=2026-12-08T13:00:00&end=2026-12-08T15:00:00", True),
        ("calendar range excludes events that only overlap", "start=2026-12-08T14:30:00&end=2026-12-08T18:00:00", False),
    ):
        _, (_, rust_events) = both(label, f"{events}?{query}", expected=(500, 200), body=False)
        assert [item["id"] for item in rust_events] == ([created[1][1]["id"]] if includes_event else []), rust_events
    empty = both("another company has an empty calendar", events, subject="other-sub", company=OTHER_COMPANY)
    assert all(status == 200 and items == [] for status, items in empty), empty
    both("read-only user can read calendar event", paths, subject="reader-sub")
    changes = {
        "start_date": "2026-12-08T16:00:00",
        "description": None,
        "color": None,
        "meet_url": "https://example.test/sala?token=fixture-only",
    }
    both("calendar update requires capability", paths, "PUT", changes, subject="reader-sub", expected=403)
    both("calendar delete requires capability", paths, "DELETE", subject="reader-sub", expected=403)
    for method in ("GET", "PUT", "DELETE"):
        both(f"calendar {method} is scoped to company", paths, method, changes if method == "PUT" else None,
             subject="other-sub", company=OTHER_COMPANY, expected=404)
    updated = both("partially update event and clear nullable fields", paths, "PUT", changes)
    for status, item in updated:
        assert status == 200 and item["end_date"] == "2026-12-08T17:00:00", updated
        assert item["description"] is None and item["color"] is None and item["platform"] == "teams", item
        assert item["meet_url"] == changes["meet_url"], item
    both("read the updated calendar event", paths)
    both("delete calendar event", paths, "DELETE", expected=204)
    both("deleted calendar event is absent", paths, expected=404)
    empty = both("calendar list is empty after deletion", events)
    assert all(status == 200 and items == [] for status, items in empty), empty
    query = """
        SELECT jsonb_build_array(company_id, actor_id, actor_name_snapshot, action, entity_id,
            entity_label_snapshot, changes_json::jsonb)
        FROM audit_events WHERE entity_type='calendar_event' ORDER BY id
    """
    snapshots = [
        [json.loads(line) for line in subprocess.check_output(
            [str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True, encoding="utf-8",
            env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        ).splitlines()]
        for db in database_urls
    ]
    assert snapshots[0] == snapshots[1] and len(snapshots[0]) == 3, snapshots
    redacted_url = snapshots[1][1][-1]["requested"]["meet_url"]
    assert redacted_url == "https://example.test/sala?token=[REDACTED]", redacted_url
    print("OK three matching persisted calendar audit events and token redaction")


def verify_purchase_review(both, database_urls):
    operation = "/api/v1/purchase/operations/301"
    submit, decide = operation + "/submit-review", operation + "/decide"
    notes = {"notes": "Revisão de frete"}
    both("review requires authentication", submit, "POST", notes, subject=None, expected=401, body=False)
    both("review requires operation capability", submit, "POST", notes, subject="reader-sub", expected=403)
    both("other company cannot submit operation", submit, "POST", notes, subject="other-sub",
         company=OTHER_COMPANY, expected=404)

    def check(label, url, payload, expected_fields, subject="manager-sub"):
        result = both(label, url, "POST", payload, subject=subject, body=False)
        for (status, item), db in zip(result, database_urls):
            assert status == 200 and item["id"] == 301, (label, status)
            persisted = json.loads(subprocess.check_output([
                str(PG_BIN / "psql.exe"), db, "-At", "-c",
                "SELECT to_jsonb(o) FROM purchase_import_operation o WHERE company_id=1 AND id=301",
            ], text=True, encoding="utf-8", env=os.environ | {"PGCLIENTENCODING": "UTF8"}))
            actual = {field: persisted[field] for field in expected_fields}
            assert actual == expected_fields, (label, actual, expected_fields)

    check("submit operation for review", submit, notes, {"approval_status": "in_review", "submitted_by": "task-manager"})
    both("prevent duplicate submission", submit, "POST", notes, expected=409)
    both("prevent submitter self-approval", decide, "POST", {"decision": "approve"}, expected=403)
    check("request adjustments", decide, {"decision": "changes_requested"},
          {"approval_status": "changes_requested", "reviewed_by": "other-manager"}, subject="other-sub")
    check("resubmit operation", submit, notes, {"approval_status": "in_review"})
    check("approve and capture purchase totals", decide, {"decision": "approve"}, {
        "approval_status": "approved", "reviewed_by": "other-manager", "approved_total_fob": 60,
        "approved_total_cif": 120, "approved_total_landed_cost": 900, "approved_exchange_rate": 5.4,
    }, subject="other-sub")
    check("reopen approved operation", decide, {"decision": "reopen"},
          {"approval_status": "draft", "review_decision": "reopened"}, subject="other-sub")
    query = """
        SELECT jsonb_build_array(company_id, actor_id, action, entity_id, entity_label_snapshot, changes_json::jsonb)
        FROM audit_events WHERE entity_type='import_operation' ORDER BY id
    """
    snapshots = [
        [json.loads(line) for line in subprocess.check_output(
            [str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True, encoding="utf-8",
            env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        ).splitlines()]
        for db in database_urls
    ]
    assert snapshots[0] == snapshots[1] and len(snapshots[0]) == 5, snapshots
    print("OK five matching audit events and values from purchase review snapshots")


def verify_resource_links(both, database_urls):
    def links_for_task(title, scope="general"):
        created = both("create task for links", "/api/v1/tasks/tasks", "POST",
                       {"title": title, "visibility_scope": scope}, expected=201)
        assert all(status == 201 for status, _ in created), created
        return tuple(f"/api/v1/tasks/{item['id']}/resource-links" for _, item in created)

    shared = links_for_task("Conferir recursos")
    private = links_for_task("Conferência privada", "private")
    period = {
        "resource_type": " Financial_Period ",
        "parameters": {
            "start_date": " 2026-12-01 ", "end_date": "2026-12-31",
            "date_basis": " PAYMENT_DATE ", "count": 2, "checked": True,
            "ignore_null": None, "ignore_nested": {"inner": 1},
        },
        "purpose": "",
    }
    both("resource links require authentication", shared, subject=None, expected=401, body=False)
    both("private task links are hidden from other members", private, subject="reader-sub", expected=404)
    both("task link list is company scoped", shared, subject="other-sub", company=OTHER_COMPANY, expected=404)
    both("readers cannot attach links to shared tasks", shared, "POST", period, subject="reader-sub", expected=403)
    both("invalid resource type", shared, "POST", {"resource_type": "external"}, expected=400)
    both("missing financial period date", shared, "POST", {"resource_type": "financial_period"}, expected=400)
    both("inverted financial period", shared, "POST", {
        "resource_type": "financial_period",
        "parameters": {"start_date": "2026-12-31", "end_date": "2026-12-01"},
    }, expected=400)
    both("posting requires a numeric resource ID", shared, "POST",
         {"resource_type": "financial_posting", "resource_id": "SKU"}, expected=400)
    creations = [
        both("attach a normalized financial period", shared, "POST", period),
        both("attach a financial posting", shared, "POST", {"resource_type": "financial_posting", "resource_id": " 23 "}),
        both("attach a purchase operation", shared, "POST", {"resource_type": "purchase_operation", "resource_id": "42"}),
    ]
    for status, link in creations[0]:
        assert status == 200 and link["purpose"] == "verification" and link["parameters"] == {
            "start_date": "2026-12-01", "end_date": "2026-12-31", "date_basis": "payment_date", "count": 2, "checked": True,
        }, (status, link)
    listed = both("read links in creation order", shared, subject="reader-sub")
    for side, (status, links) in enumerate(listed):
        assert status == 200 and [item["id"] for item in links] == [creation[side][1]["id"] for creation in creations]
    first = tuple(f"{path}/{item['id']}" for path, (_, item) in zip(shared, creations[0]))
    other_tasks = tuple(f"{path}/{item['id']}" for path, (_, item) in zip(private, creations[0]))
    both("readers cannot remove links", first, "DELETE", subject="reader-sub", expected=403)
    both("cannot remove a link through an unrelated task", other_tasks, "DELETE", expected=404)
    for creation in creations:
        paths = tuple(f"{path}/{item['id']}" for path, (_, item) in zip(shared, creation))
        both("remove attached resource", paths, "DELETE")
    both("removed link returns not found", first, "DELETE", expected=404)
    empty = both("all removed links are absent", shared)
    assert all(status == 200 and links == [] for status, links in empty), empty

    query = """
        SELECT jsonb_build_array(company_id, task_id, actor_id, event_type, source_client, payload::jsonb)
        FROM task_activity WHERE event_type IN ('resource_link_added','resource_link_removed') ORDER BY id
    """
    records = [
        [json.loads(line) for line in subprocess.check_output(
            [str(PG_BIN / "psql.exe"), db, "-At", "-c", query], text=True, encoding="utf-8",
            env=os.environ | {"PGCLIENTENCODING": "UTF8"},
        ).splitlines()]
        for db in database_urls
    ]
    assert records[0] == records[1] and len(records[0]) == 6, records
    print("OK six matching persisted task activity records")


def verify_task_directory(both, _database_urls):
    path = "/api/v1/tasks"

    def ids(results, expected):
        for status, rows in results:
            assert status == 200 and [row["id"] for row in rows] == expected, (status, rows, expected)

    both("assignee directory requires login", path + "/assignees", subject=None, expected=401, body=False)
    both("assignee directory requires a grant", path + "/assignees", subject="reader-sub", expected=403)
    ids(both("company assignment directory", path + "/assignees"),
        ["company-supervisor", "legacy-member", "other-manager", "task-manager", "task-reader", "team-lead", "team-worker"])
    ids(both("filter assignees by team membership", path + "/assignees?team_id=11"),
        ["legacy-member", "team-lead", "team-worker"])
    ids(both("team manager can read assignees for their team", path + "/assignees?team_id=11", subject="team-lead-sub"),
        ["legacy-member", "team-lead", "team-worker"])
    both("team manager cannot assign company-wide", path + "/assignees", subject="team-lead-sub", expected=403)
    both("team manager cannot assign for a different team", path + "/assignees?team_id=13", subject="team-lead-sub", expected=403)
    ids(both("second company assignee list", path + "/assignees", subject="other-sub", company=OTHER_COMPANY),
        ["other-company-user", "other-manager"])
    ids(both("company responsibilities exclude inactive rows", path + "/responsibilities", subject="reader-sub"),
        [101, 102, 103])
    ids(both("team responsibilities include company-wide definitions", path + "/responsibilities?team_id=11"),
        [101, 102])
    ids(both("unrecognized responsibility team yields empty results", path + "/responsibilities?team_id=bogus"), [])
    ids(both("second company responsibilities", path + "/responsibilities", subject="other-sub", company=OTHER_COMPANY), [105])

    for label, query, company, subject, expected in (
        ("company supervisors from current schema", "", COMPANY, "reader-sub", ["company-supervisor", "team-lead"]),
        ("team supervisors from current schema", "?team_id=11", COMPANY, "reader-sub", ["team-lead"]),
        ("second company supervisors", "?team_id=12", OTHER_COMPANY, "other-sub", ["other-company-user"]),
    ):
        _, rust = both(label, path + "/supervisors" + query, subject=subject, company=company,
                       expected=(500, 200), body=False)
        ids([rust], expected)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rust-bin", type=Path, help="Use an already built Rust API executable")
    area = parser.add_mutually_exclusive_group()
    area.add_argument("--home-preferences", action="store_true", help="Use this fixture to verify Home preferences")
    area.add_argument("--purchase-documents", action="store_true", help="Use temporary storage to verify purchase documents")
    area.add_argument("--ads-groups", action="store_true", help="Verify the Ads groups and their items")
    area.add_argument("--focus", action="store_true", help="Verify My Day and focus through JWT-authenticated HTTP")
    area.add_argument("--calendar-events", action="store_true", help="Verify calendar event detail and mutations")
    area.add_argument("--purchase-review", action="store_true", help="Verify the purchase operation approval workflow")
    area.add_argument("--resource-links", action="store_true", help="Verify operational resource links on tasks")
    area.add_argument("--task-directory", action="store_true", help="Verify the task editor directory")
    args = parser.parse_args()
    rust_bin = (args.rust_bin or ROOT / "backend-rust" / "target" / "debug" / "pareto-sales-api.exe").resolve()
    if args.rust_bin and not rust_bin.is_file():
        parser.error(f"Rust executable not found: {rust_bin}")
    if not PYTHON.is_file() or not all((PG_BIN / name).is_file() for name in ("initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe")):
        raise SystemExit("Requires backend/.venv and PostgreSQL 18 binaries")
    pg_port, jwks_port, py_port, rs_port = (free_port() for _ in range(4))
    issuer = f"http://127.0.0.1:{jwks_port}"
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    n = key.public_key().public_numbers()
    enc = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    jwks = json.dumps({"keys": [{"kty": "RSA", "use": "sig", "alg": "RS256", "kid": KID,
        "n": enc(n.n.to_bytes((n.n.bit_length()+7)//8,"big")), "e": enc(n.e.to_bytes((n.e.bit_length()+7)//8,"big"))}]}).encode()

    class JwksHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200 if self.path == "/.well-known/jwks.json" else 404)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(jwks)))
            self.end_headers()
            if self.path == "/.well-known/jwks.json": self.wfile.write(jwks)
        def log_message(self, *_): pass

    jwks_server = ThreadingHTTPServer(("127.0.0.1", jwks_port), JwksHandler)
    threading.Thread(target=jwks_server.serve_forever, daemon=True).start()
    temporary = tempfile.TemporaryDirectory(prefix="pareto-tasks-crud-parity-")
    scratch = Path(temporary.name)
    processes = []
    log = None
    pg_started = False
    failures = 0
    try:
        subprocess.run([str(PG_BIN / "initdb.exe"), "-D", str(scratch / "data"), "-U", "postgres", "--auth=trust"], check=True, stdout=subprocess.DEVNULL)
        subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-o", f"-h 127.0.0.1 -p {pg_port}", "-l", str(scratch / "postgres.log"), "start"], check=True, stdout=subprocess.DEVNULL)
        pg_started = True
        names = ("tasks_python", "tasks_rust")
        urls = tuple(f"postgresql://postgres@127.0.0.1:{pg_port}/{name}" for name in names)
        for name, url in zip(names, urls):
            subprocess.run([str(PG_BIN / "createdb.exe"), "-h", "127.0.0.1", "-p", str(pg_port), "-U", "postgres", name], check=True)
            fixture_area = "work"
            if args.purchase_documents:
                fixture_area = "purchase"
            elif args.purchase_review:
                fixture_area = "purchase-review"
            elif args.ads_groups:
                fixture_area = "ads"
            bootstrap(url, fixture_area)
            if args.task_directory:
                fixture = Path(__file__).with_name("fixtures") / "task_directory.sql"
                subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-f", str(fixture)],
                               check=True, stdout=subprocess.DEVNULL)
        now = datetime.now(timezone.utc)
        subjects = ("manager-sub", "reader-sub", "other-sub", "team-lead-sub") if args.task_directory else ("manager-sub", "reader-sub", "other-sub")
        tokens = {s: jwt.encode({"sub": s, "iss": issuer, "iat": now, "exp": now + timedelta(minutes=30)}, key, algorithm="RS256", headers={"kid": KID}) for s in subjects}
        common = os.environ.copy() | {"CLERK_ISSUER": issuer, "CLERK_JWKS_URL": issuer + "/.well-known/jwks.json", "ENV": "test", "SECRET_KEY": "fixture-only"}
        pyenv = common | {"DATABASE_URL": urls[0], "BIND_ADDR": f"127.0.0.1:{py_port}", "PYTHONPATH": str(ROOT / "backend")}
        rustenv = common | {"DATABASE_URL": urls[1], "BIND_ADDR": f"127.0.0.1:{rs_port}"}
        log_path = scratch / "rust.log"
        log = log_path.open("w", encoding="utf8")
        if not args.rust_bin:
            subprocess.run(["cargo", "build", "--locked", "--offline", "--bin", "pareto-sales-api"], cwd=ROOT / "backend-rust", check=True)
        python_dir, rust_dir = ROOT / "backend", ROOT / "backend-rust"
        if args.purchase_documents:
            python_dir, rust_dir = scratch / "python", scratch / "rust"
            python_dir.mkdir()
            rust_dir.mkdir()
        processes.append(subprocess.Popen([str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(py_port), "--lifespan", "off", "--log-level", "critical"], cwd=python_dir, env=pyenv, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
        processes.append(subprocess.Popen([str(rust_bin)], cwd=rust_dir, env=rustenv, stdout=log, stderr=log))
        def wait_ready(url, process, label):
            for _ in range(240):
                if process.poll() is not None: raise RuntimeError(f"{label} exited: {log_path.read_text(encoding='utf8', errors='replace')[-4000:]}")
                try:
                    urllib.request.urlopen(url, timeout=2).close(); return
                except OSError: time.sleep(.25)
            raise RuntimeError(f"{label} not ready")
        wait_ready(f"http://127.0.0.1:{py_port}/health", processes[0], "Python")
        wait_ready(f"http://127.0.0.1:{rs_port}/health", processes[1], "Rust")
        bases = (f"http://127.0.0.1:{py_port}", f"http://127.0.0.1:{rs_port}")
        def both(label, path, method="GET", payload=None, subject="manager-sub", expected=200, company=COMPANY, body=True):
            nonlocal failures
            paths = (path, path) if isinstance(path, str) else path
            payloads = payload if isinstance(payload, tuple) else (payload, payload)
            res = [request(base, tokens.get(subject), url, method, data, company) for base, url, data in zip(bases, paths, payloads)]
            expected_statuses = (expected, expected) if isinstance(expected, int) else expected
            ok = (res[0][0], res[1][0]) == expected_statuses
            if body and ok and expected_statuses[0] == expected_statuses[1]:
                ok = ok and matching_body(res[0][1], res[1][1])
            print(("OK " if ok else "FAIL ") + f"{label}: {res[0][0]}/{res[1][0]}")
            if not ok:
                print("  Python:", res[0][1]); print("  Rust:", res[1][1]); failures += 1
            return res

        if args.ads_groups or args.focus or args.calendar_events or args.purchase_review or args.resource_links or args.task_directory:
            if args.task_directory:
                verify = verify_task_directory
            elif args.resource_links:
                verify = verify_resource_links
            elif args.purchase_review:
                verify = verify_purchase_review
            elif args.calendar_events:
                verify = verify_calendar_events
            else:
                verify = verify_ads_groups if args.ads_groups else verify_focus_session
            verify(both, urls)
            print(f"HTTP parity failures: {failures}")
            return int(bool(failures))

        if args.home_preferences or args.purchase_documents:
            verify = verify_home_preferences if args.home_preferences else verify_purchase_documents
            verify(both, urls, bases, tokens)
            print(f"HTTP parity failures: {failures}")
            return int(bool(failures))

        tag_path = "/api/v1/tasks/tags"
        task_path = "/api/v1/tasks/tasks"
        both("unauthenticated tags rejected (error text differs)", tag_path, subject="", expected=401, body=False)
        both("reader cannot create tag (error text differs)", tag_path, "POST", {"title":"Blocked"}, subject="reader-sub", expected=403, body=False)
        both("tag created and normalized", tag_path, "POST", {"title":"  Follow   Up ","color":"#AABBCC"}, expected=201)
        both("duplicate tag rejected", tag_path, "POST", {"title":"follow up","color":"#aabbcc"}, expected=400, body=False)
        both("tag list isolated by company", tag_path, subject="other-sub", company=OTHER_COMPANY)
        both("tag list returns created tag", tag_path)
        both("Rust-only task-list alias", "/api/v1/tasks", expected=(404, 200))
        both("frontend task-list route", task_path)
        payload = {"title":"CRUD sample","priority":"high","tags":[" Alpha ","alpha","Beta"],"subtasks":[],"assignees":[]}
        created = both("create task through frontend route", task_path, "POST", payload, expected=201)
        if any(status != 201 or not isinstance(result, dict) or "id" not in result for status, result in created):
            return 1
        task_urls = tuple(f"{task_path}/{result['id']}" for _, result in created)
        both("list created task", task_path)
        both("reader cannot update shared task", task_urls, "PUT", {"title":"denied"}, subject="reader-sub", expected=403, body=False)
        both("partial task update and tag normalization", task_urls, "PUT", {"title":"Renamed","tags":[" x ","X","Y"],"expected_version":1})
        both("edit lock blocks another authorized editor", task_urls, "PUT", {"title":"Locked","expected_version":2}, subject="other-sub", expected=423)
        both("edit lock blocks archive by another editor", task_urls, "DELETE", subject="other-sub", expected=423)
        both("stale version rejected", task_urls, "PUT", {"title":"stale","expected_version":1}, expected=409, body=False)
        both("second company cannot read task", task_urls, company=OTHER_COMPANY, subject="other-sub", expected=404)
        both("archive task with DELETE", task_urls, "DELETE", expected=204)
        both("archived task omitted from list", task_path)
        failure_trigger = "CREATE FUNCTION fail_task_crud_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action IN ('task.created','task.tag_created') THEN RAISE EXCEPTION 'fixture audit failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_task_crud_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION fail_task_crud_audit();"
        for url in urls:
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-v", "ON_ERROR_STOP=1", "-c", failure_trigger], check=True, capture_output=True, text=True)
        failed_task = [request(base, tokens["manager-sub"], task_path, "POST", {"title":"Audit failure"}) for base in bases]
        failed_tag = [request(base, tokens["manager-sub"], tag_path, "POST", {"title":"Audit failure"}) for base in bases]
        print(f"AUDIT FAILURE HTTP task create: Python={failed_task[0][0]} Rust={failed_task[1][0]}; tag create: Python={failed_tag[0][0]} Rust={failed_tag[1][0]}")
        if any(tuple(status for status, _ in result) != (201, 500) for result in (failed_task, failed_tag)):
            failures += 1
        for label, url in zip(("Python", "Rust"), urls):
            persisted = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT (SELECT count(*) FROM tasks WHERE title='Audit failure') || ':' || (SELECT count(*) FROM task_tags WHERE title='Audit failure')"], check=True, capture_output=True, text=True).stdout.strip()
            print(f"AUDIT FAILURE persisted {label} task:tag = {persisted}")
            if persisted != "0:0":
                failures += 1
            subprocess.run([str(PG_BIN / "psql.exe"), url, "-c", "DROP TRIGGER fail_task_crud_audit ON audit_events; DROP FUNCTION fail_task_crud_audit()"], check=True, capture_output=True, text=True)
        for url in urls:
            persisted = subprocess.run([str(PG_BIN / "psql.exe"), url, "-At", "-c", "SELECT count(*) FROM audit_events WHERE entity_type IN ('task','task_tag') AND action IN ('task.created','task.updated','task.archived','task.tag_created')"], check=True, capture_output=True, text=True).stdout.strip()
            print(f"AUDIT {url.rsplit('/',1)[-1]}: {persisted} relevant events")
            if persisted != "4":
                failures += 1
        verify_task_details(both, task_path)
        both("whitespace-only title differs", task_path, "POST", {"title":"  "}, expected=(201, 400))
        print(f"Task CRUD/tag/checklist/dependency HTTP parity failures: {failures}")
        return int(bool(failures))
    finally:
        for process in processes:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
        if log is not None:
            log.close()
        if pg_started: subprocess.run([str(PG_BIN / "pg_ctl.exe"), "-D", str(scratch / "data"), "-m", "fast", "stop"], check=False, stdout=subprocess.DEVNULL)
        jwks_server.shutdown()
        jwks_server.server_close()
        temporary.cleanup()


if __name__ == "__main__":
    raise SystemExit(main())
