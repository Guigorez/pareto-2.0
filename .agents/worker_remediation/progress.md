# Progress — Worker Remediation

Last visited: 2026-09-11T14:29:00Z

- [x] Initialized DISPATCH.md and BRIEFING.md
- [x] Inspected Challenger 2 handoff (`.agents/challenger_2/handoff.md`)
- [x] Inspected backend code files referenced (context, company middleware, database, margin calculation)
- [x] Inspected target documents (04, 03, README)
- [x] Applied fixes to `04_verdict_governance_and_adoption_roadmap.md`:
  - Corrected `company_context` import from `app.core.context`
  - Corrected `company_dict` resolution and `company_id = int(company_dict["id"])`
  - Replaced async `compute_item_economics` signature with deterministic `simulate_sku_pricing` adapter
  - Mandated strict `x-company-slug` header validation (`HTTP 400 Bad Request`), disabling silent fallback
  - Mandated connection pool sizing (`pool_size=20, max_overflow=20, pool_timeout=30.0`) in `create_async_engine`
  - Hardened spreadsheet risk matrix entry for GIL contention and OOM, restricting `anyio.to_thread.run_sync` to < 1,000 rows and mandating out-of-process workers for > 5,000 rows
- [x] Applied fixes to `03_tradeoff_matrix_and_alternatives.md`:
  - Replaced non-existent `margin_service.simulate` on line 556 with `simulate_sku_pricing` adapter
  - Added connection pool sizing mitigation (`pool_size=20, max_overflow=20, pool_timeout=30.0`)
  - Added Section 4.5 dedicated to Event Loop blocking, GIL contention, and OOM in spreadsheet processing (< 1,000 vs > 5,000 rows)
  - Updated risk mapping overview diagram
- [x] Applied fixes to `README.md`:
  - Updated architecture overview diagram and benefits with pool sizing (20/20), strict multi-tenant header, and out-of-process spreadsheet workers
  - Added Pilar 5 (Isolamento Multi-Tenant Estrito e Validação Compulsória de Headers)
  - Updated Roadmap Phase 1 deliverables with pool tuning and strict multi-tenant validation
  - Updated Golden Rules (Regra 4 and Regra 5) covering volume limits and multi-tenancy/connection pool discipline
- [x] Executed backend regression tests (`test_workflow_cases_and_events.py`, `test_l1_integration_scenarios.py` - 29 passed) and python import tests
- [ ] Write handoff.md and report to parent orchestrator
