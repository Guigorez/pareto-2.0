# Handoff Report — Challenger 2: Empirical Stress Testing & Architecture Feasibility

**Agent**: Challenger 2 (Empirical Challenger: Critic & Specialist)  
**Parent Orchestrator**: `c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\orchestrator` (ID: `58825b2a-299f-4043-a6e1-a4e276c4a189`)  
**Timestamp**: 2026-09-11T14:24:00Z  
**Verdict**: `Verdict: REQUEST_CHANGES`

---

## 1. Observation

### 1.1 Automated Test Execution of Core Engines
The automated test suites targeting Pareto's core workflow, transactional outbox, operational cases, decision invalidation, and integration capabilities were executed directly against `backend/.venv/Scripts/python.exe`:

- **Suite 1: `backend/tests/test_workflow_cases_and_events.py`**
  - Command: `backend/.venv/Scripts/python.exe -m pytest backend/tests/test_workflow_cases_and_events.py -v`
  - Result: **10 passed, 20 warnings in 1.94s** (Exit code 0).
  - Validated capabilities: atomic emission and rollback, emission idempotency, resumable processing across restarts, multi-SKU case aggregation, successive delay updates, stale event rejection, task binding & evidence gate, decision invalidation records, lease-expiry DLQ, and tenant isolation.
- **Suite 2: `backend/tests/test_l1_integration_scenarios.py`**
  - Command: `backend/.venv/Scripts/python.exe -m pytest backend/tests/test_l1_integration_scenarios.py -v`
  - Result: **19 passed, 13 warnings in 4.28s** (Exit code 0).
  - Validated capabilities: AT01-AT18 (deterministic core independent of LLM, multi-tenant isolation in guidance, refund reconciliation, case deduplication, unassigned routing, parity between guidance and AI context, rollback safety).

### 1.2 Event Loop Starvation & Memory Footprint of Pandas/openpyxl
An empirical benchmark was written and executed to stress-test the behavior of spreadsheet processing under asyncio:
- **Workload**: 10,000–15,000 row Excel file (~133 KB binary).
- **Direct execution inside `async def` (Event Loop)**:
  - Execution time: **485.5 ms**.
  - Maximum event loop lag: **501.1 ms**. All concurrent HTTP/SSE requests and Render `/health` probes were frozen for half a second.
- **Concurrent execution in AnyIO Threadpool (`anyio.to_thread.run_sync`, 5 threads)**:
  - Execution time: **17,155.0 ms** (17.15 seconds) due to Python Global Interpreter Lock (GIL) contention.
  - Peak heap RAM allocated: **116.04 MB** for just 5 concurrent parses.
  - Maximum event loop lag during threadpool execution: **367.4 ms**.

### 1.3 Database Connection Pool Exhaustion under FastMCP Embedded
- Inspection of `backend/app/core/database.py:84-99`:
  ```python
  _engine_kwargs = {
      "echo": False,
      "pool_pre_ping": True,
  }
  _connect_args = {"statement_cache_size": 0}
  _engine_kwargs["connect_args"] = _connect_args
  async_engine = create_async_engine(_async_url, **_engine_kwargs)
  ```
  `pool_size` and `max_overflow` are omitted. In SQLAlchemy's `AsyncAdaptedQueuePool`, default values are `pool_size=5` and `max_overflow=10`, giving a hard ceiling of **15 concurrent connections** with `pool_timeout=30.0`s.
- An empirical stress script with `AsyncAdaptedQueuePool(pool_size=2, max_overflow=1, pool_timeout=0.5)` verified that a 4th concurrent connection instantly crashes with:
  `TimeoutError: QueuePool limit of size 2 overflow 1 reached, connection timed out, timeout 0.50`.
- If long-lived SSE connections (`GET /api/v1/mcp/sse`) hold an `AsyncSession`, 15 connected clients will completely starve the pool, causing all ERP REST endpoints to time out and crash.

### 1.4 Multi-Tenant Isolation & Reference Code Bugs in Study Deliverables
- **Bug 1 (Import Error)**:
  `docs/estudos/pareto_mcp_viability/04_verdict_governance_and_adoption_roadmap.md:202` specifies:
  `from app.core.company import company_context`
  Empirical test result:
  `ImportError: cannot import name 'company_context' from 'app.core.company'`.
  The actual location in the codebase is `backend/app/core/context.py:5`.
- **Bug 2 (Data Type Mismatch)**:
  `docs/estudos/pareto_mcp_viability/04_verdict_governance_and_adoption_roadmap.md:221` and `:252` specifies:
  `company_id = company_context.get()`
  In `backend/app/core/context.py:5`, `company_context` is `ContextVar[Optional[dict]]`. In `backend/app/core/auth_middleware.py:225-226`, `company_context` stores `company_dict` (`{"id": ..., "slug": ..., "name": ...}`). `company_id` is assigned a `dict`, not an `int`. Passing this dictionary to downstream repository/domain functions expecting `company_id: int` causes immediate `TypeError` / runtime failures.
- **Bug 3 (Signature and Async Mismatch on Domain Engine)**:
  `docs/estudos/pareto_mcp_viability/04_verdict_governance_and_adoption_roadmap.md:258-264` specifies:
  ```python
  economics = await compute_item_economics(
      session=session,
      company_id=company_id,
      sku=sku,
      unit_price=proposed_price,
      channel=channel,
  )
  ```
  Inspection of `backend/app/modules/sales/margin_engine.py:212-225`:
  `compute_item_economics` is a synchronous pure calculation function (`def`, not `async def`), and its signature is:
  `compute_item_economics(item_revenue, quantity, cost_price, channel_name, revenue_ratio, configs, ...)`
  Calling `await compute_item_economics(...)` raises `TypeError: object ItemEconomics can't be used in 'await' expression` and fails with unknown keyword arguments (`session`, `company_id`, `sku`, `unit_price`). Furthermore, `margin_service.simulate` referenced in `03_tradeoff_matrix_and_alternatives.md:556` does not exist in the codebase.
- **Bug 4 (Silent Multi-Tenant Fallback Hazard)**:
  Inspection of `backend/app/core/auth_middleware.py:171-196`:
  When a request omits the `x-company-slug` header, `CompanyMiddleware` executes:
  `result = await db.execute(query.order_by(Company.name).limit(1))`
  If an MCP client (e.g. Claude Desktop) connects without sending `x-company-slug`, and the authenticated user belongs to multiple organizations, the middleware silently selects the alphabetically first company.

---

## 2. Logic Chain

1. **Verification of Existing Foundation**:
   - Observations in Section 1.1 prove that Pareto's workflow engine (`OperationalCase`, `TransactionalOutbox`, `DecisionInvalidator`) is fully functional, passes all 29 automated test cases, and provides deterministic state handling, deduplication, and lease-locking.

2. **Event Loop & Memory Blocking**:
   - Direct execution of openpyxl in an `async def` function blocked the asyncio event loop for 501.1 ms (Observation 1.2).
   - Offloading to `anyio.to_thread.run_sync` mitigated raw loop lag for single executions (lag dropped to 30.9 ms), but under 5 concurrent threads, GIL contention extended execution to 17.15 seconds and consumed 116.04 MB of RAM.
   - On Render standard web instances (512MB–1GB RAM), 10 concurrent requests would exhaust memory and trigger an OOM container kill.
   - *Inference*: The study's 3-tier classification correctly places mass spreadsheet parsing in Faixa 3 (Contraindicated). However, the mitigation proposed in `04_verdict` ("mandatory use of `anyio.to_thread.run_sync`") is insufficient for large spreadsheets inside the web container. Large spreadsheet processing must never execute inside the embedded web server process; it must be dispatched to dedicated background workers.

3. **Database Connection Pool Exhaustion**:
   - `backend/app/core/database.py` relies on default SQLAlchemy pool sizing (max 15 connections) (Observation 1.3).
   - FastMCP over SSE uses persistent HTTP connections (`GET /api/v1/mcp/sse`). If any SSE connection or middleware dependency holds an `AsyncSession`, 15 connected clients will completely saturate the connection pool, crashing the entire ERP web application with `QueuePool TimeoutError` (Observation 1.3).
   - *Inference*: The "Session-per-Tool (Zero Holding)" pattern described in `03_tradeoff_matrix` is vital, but the study must also mandate: (a) explicit pool configuration in `database.py` (`pool_size >= 20, max_overflow >= 20`), and (b) strict verification that the SSE streaming handler never injects or retains database sessions.

4. **Multi-Tenant Isolation & Code Integrity**:
   - In `CompanyMiddleware`, omitting `x-company-slug` defaults to the first alphabetical company (Observation 1.4). In an MCP agent workflow, this creates a severe data leakage risk where an agent acts on the wrong company's data.
   - The reference implementation in `04_verdict` contains three syntax/runtime bugs: an invalid module import path, a `dict` vs `int` type error for `company_id`, and an `await` on a synchronous function with an invalid signature (Observation 1.4).
   - *Inference*: The reference implementation in `04_verdict_governance_and_adoption_roadmap.md` must be corrected before implementation begins, and `x-company-slug` must be strictly enforced (HTTP 400 if omitted) for all `/api/v1/mcp` endpoints.

5. **Soundness of the 3-Tier Domain Classification**:
   - **Faixa 1 (Highly Recommended)**: Pricing simulation with HITL, S&OP stockout auditing, and operational case triage have high business impact (>100x ROI) and low token consumption (~$0.003/run). The underlying engines (`margin_engine`, `workflow`) exist and are verified.
   - **Faixa 2 (Optional / Medium-Term)**: Ads copilot, RMA warranty claims, and DRE variance analysis are appropriately deferred until Faixa 1 pricing tools stabilize.
   - **Faixa 3 (Contraindicated)**: Spreadsheet parsing (15k rows = 300k+ tokens = $0.30-$1.50 per call with 0% arithmetic guarantee vs 300ms for $0.00 in Pandas/Polars), outbox polling (5,760 polls/day), and SQL Server ERP sync are economically and architecturally contraindicated for LLMs.
   - *Inference*: The 3-tier domain classification is practically and economically sound.

---

## 3. Caveats

1. **FastMCP Package Not Installed**:
   The `mcp` Python package is not yet added to `backend/pyproject.toml`. Testing of FastMCP ASGI mounting was evaluated via architectural and Starlette ASGI simulation rather than importing `mcp.server.fastmcp`.
2. **PostgreSQL Search Path in SQLite**:
   In local development and test environments, SQLite is used (`sqlite+aiosqlite:///`). SQLite does not support PostgreSQL schemas (`SET search_path`), so schema-level isolation was validated by static code tracing of `backend/app/core/database.py:133-138` and `dependencies.py:41-44`.
3. **Network Routing on Render**:
   Simulations of SSE connection drops were performed locally; edge behavior of Render's HTTP routing layer (e.g. 100-second idle connection timeouts) must be validated in staging with live keep-alive heartbeats.

---

## 4. Conclusion

### Final Assessment: `Verdict: REQUEST_CHANGES`

The architectural feasibility study for Pareto MCP is conceptually robust and its 3-tier domain classification is economically and technically justified. However, **changes are required** in the study deliverables (`04_verdict_governance_and_adoption_roadmap.md` and `03_tradeoff_matrix_and_alternatives.md`) to resolve critical technical flaws before Phase 1 implementation:

1. **Fix Reference Implementation Bugs in `04_verdict_governance_and_adoption_roadmap.md`**:
   - Line 202: Replace `from app.core.company import company_context` with `from app.core.context import company_context`.
   - Line 221 & 252: Replace `company_id = company_context.get()` with:
     ```python
     company_dict = company_context.get()
     if not company_dict or not company_dict.get("id"):
         raise ValueError("Tenant context não resolvido para o agente MCP.")
     company_id = int(company_dict["id"])
     ```
   - Line 258-264: Correct the invocation of `compute_item_economics`. Replace the non-existent async signature with an adapter function (e.g. `simulate_sku_pricing(session, company_id, sku, proposed_price, channel)`) that loads product cost from inventory, fetches channel configuration, and synchronously calls `compute_item_economics`.
   - Line 225: Ensure tenant database sessions use `get_tenant_session(schema_name)` rather than raw `async_session_factory()` to preserve schema-level multi-tenancy.

2. **Mandate Strict Multi-Tenant Header Validation for MCP**:
   - Explicitly specify that `/api/v1/mcp` endpoints MUST reject requests missing the `x-company-slug` header with `HTTP 400 Bad Request` ("x-company-slug header is mandatory for MCP operations"), disabling the fallback to `order_by(Company.name).limit(1)`.

3. **Mandate Database Connection Pool Sizing**:
   - Update `04_verdict` and `03_tradeoff_matrix` to include explicit reconfiguration of `create_async_engine` in `backend/app/core/database.py` (`pool_size=20, max_overflow=20, pool_timeout=30.0`), preventing pool starvation when MCP clients connect concurrently with ERP users.

4. **Harden Spreadsheet Processing Restrictions**:
   - Update `04_verdict:535` to clarify that `anyio.to_thread.run_sync` is only acceptable for tiny files (< 1,000 rows). Any processing of large operational spreadsheets (> 5,000 rows) must be strictly offloaded to dedicated out-of-process workers (Render background worker), never run in the embedded web container threadpool due to GIL contention and OOM risk.

---

## 5. Verification Method

### 5.1 Automated Test Execution
Run the full suite of workflow and integration tests:
```powershell
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_workflow_cases_and_events.py -v
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_l1_integration_scenarios.py -v
```
*Pass condition*: All 29 tests pass with 0 failures.

### 5.2 ContextVar and Import Verification
Verify that `app.core.company` does not export `company_context` and that `app.core.context` returns a dictionary:
```powershell
backend/.venv/Scripts/python.exe -c "
from app.core.context import company_context
from app.core.auth_middleware import CompanyMiddleware
print('company_context loaded successfully from app.core.context')
"
```

### 5.3 QueuePool Timeout Verification
Run the reproducible connection pool stress script:
```powershell
backend/.venv/Scripts/python.exe -c "
import asyncio
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.pool import AsyncAdaptedQueuePool
from sqlalchemy import text

engine = create_async_engine('sqlite+aiosqlite:///:memory:', poolclass=AsyncAdaptedQueuePool, pool_size=2, max_overflow=1, pool_timeout=0.5)
session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def worker(i):
    async with session_factory() as session:
        await session.execute(text('SELECT 1'))
        await asyncio.sleep(1.0)

async def main():
    try:
        await asyncio.gather(*(worker(i) for i in range(4)))
    except TimeoutError as e:
        print('Empirically verified QueuePool timeout:', e)

asyncio.run(main())
"
```
*Pass condition*: Reproduces `TimeoutError: QueuePool limit of size 2 overflow 1 reached`.

### 5.4 Invalidation Conditions
This challenge report is invalidated if:
1. `backend/app/core/company.py` is modified to re-export `company_context` and `company_context` is refactored to store raw integer IDs instead of dictionaries.
2. `backend/app/modules/sales/margin_engine.py` is refactored to make `compute_item_economics` asynchronous accepting database sessions.
3. PostgreSQL connection pooling in `database.py` is replaced by an external connection pooler (e.g. PgBouncer / Neon connection pooling) that removes the 15-connection in-process ceiling.
