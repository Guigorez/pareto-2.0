## 2026-09-11T14:23:35Z

You are Worker Remediation for the Pareto MCP Viability Study.
Your working directory is: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\worker_remediation
Your parent orchestrator is at: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\orchestrator

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

MANDATORY INPUTS (READ CAREFULLY):
1. Challenger 2 Handoff Report with exact code issues:
   c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\challenger_2\handoff.md
2. Target Files to update:
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability\04_verdict_governance_and_adoption_roadmap.md
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability\03_tradeoff_matrix_and_alternatives.md
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability\README.md

YOUR ASSIGNMENT:
Apply the exact, verified technical fixes identified by Challenger 2:
1. In `04_verdict_governance_and_adoption_roadmap.md`:
   - Fix line 202 import: `from app.core.context import company_context` (NOT `from app.core.company import company_context`).
   - Fix lines 221 and 252: `company_context.get()` returns a `dict` (`{"id": ..., "slug": ..., "name": ...}`). Correct to:
     ```python
     company_dict = company_context.get()
     if not company_dict or not company_dict.get("id"):
         raise ValueError("Tenant context não resolvido para o agente MCP.")
     company_id = int(company_dict["id"])
     ```
   - Fix lines 258-264: `compute_item_economics` is a synchronous pure calculation function taking numeric kwargs (`item_revenue`, `quantity`, `cost_price`, `channel_name`, etc.), NOT an async function taking session/company_id/sku. Specify the proper adapter service function `simulate_sku_pricing(session, company_id, sku, proposed_price, channel)` that loads product cost from inventory, fetches channel configuration, and synchronously calls `compute_item_economics`.
   - Mandate strict multi-tenant validation for MCP: specify that `/api/v1/mcp` endpoints MUST strictly require the `x-company-slug` header and return `HTTP 400 Bad Request` if omitted, completely disabling the silent fallback to `order_by(Company.name).limit(1)` in `CompanyMiddleware`.
   - Mandate explicit connection pool tuning: specify that `backend/app/core/database.py` must configure `create_async_engine` with `pool_size=20, max_overflow=20, pool_timeout=30.0` to eliminate pool starvation risk.
   - Harden spreadsheet processing restrictions on line 535: state explicitly that `anyio.to_thread.run_sync` is only acceptable for tiny files (< 1,000 rows). Large operational spreadsheets (> 5,000 rows) must be strictly offloaded to dedicated out-of-process workers (Render background worker), never run in the embedded web container threadpool due to GIL contention and OOM risk.
2. In `03_tradeoff_matrix_and_alternatives.md`:
   - Synchronize the database connection pool sizing (`pool_size=20, max_overflow=20`) and the GIL/OOM threadpool restriction for large spreadsheets.
   - Fix line 556: replace any non-existent reference like `margin_service.simulate` with the proper service invocation.
3. In `README.md`:
   - Ensure the architecture overview and golden rules reflect the strict multi-tenant header mandate, the connection pool configuration, and the out-of-process worker requirement for large spreadsheets.
