## 2026-09-11T14:05:01Z

You are Worker M2 for the Pareto MCP Viability Study.
Your working directory is: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\worker_m2
Your parent orchestrator is at: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\orchestrator

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

MANDATORY INPUTS (READ ALL CAREFULLY):
1. User Request & Specs: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\ORIGINAL_REQUEST.md
2. Project Architecture: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\orchestrator\PROJECT.md
3. Survey Reports:
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\survey_explorer_1\handoff.md (Workflow, Sales, Mercado Livre)
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\survey_explorer_2\handoff.md (Inventory, Finance, Forecasting, RMA)
   - c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\survey_explorer_3\handoff.md (Architecture, Infra, Security)

YOUR ASSIGNMENT:
Write the complete, highly detailed, production-grade deliverable for Milestone 2:
Target File: c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability\02_technical_deep_dive_core_use_cases.md

CONTENT REQUIREMENTS (R2):
1. **Alteração de Preços com Human-in-the-loop (HITL)**:
   - Complete 2-stage workflow: (a) IA/MCP calculates suggestion using `margin_engine.py:estimate_marketplace_target_price` and `analytics_service.py:get_price_elasticity_proxy`, checks safeguards, creates `ApprovalRequest` snapshot in `task_approval_requests` bound to `OperationalCase` (category `PRICE_MUTATION_PROPOSAL`), emits `price_proposal_created` in outbox; (b) Human supervisor reviews proposal in Pareto ERP and executes `decide_task_approval(decision="approve")`.
   - Formal JSON Schema contracts for Proposal (`PriceProposalPayload`) and Decision (`PriceApprovalPayload`).
   - Safeguards & Circuit Breakers: Minimum markup rate, minimum net margin threshold (e.g. 15%), percentage variation limits (+/- 15%), absolute floor/ceiling guardrails, supply gap gate via `AdsGuidanceService` (preventing discounts when inbound stock is delayed), immutable audit log in `GoalActivityLog` and `audit_events`.
   - External API interaction: Mercado Livre API (`PUT /items/{item_id}`), OAuth auto-refresh with 5-minute buffer, rate limit handling (HTTP 429), gap analysis on missing price mutation method in current codebase.
2. **Manipulação e Consolidação de Planilhas/Relatórios**:
   - Rigorous comparison: Deterministic processing (Python/Pandas/openpyxl inside MCP Tools) vs purely generative LLM. Compare arithmetic precision, context window limits, token costs, formatting quirks, regulatory compliance, and division of labor (Deterministic computes -> LLM explains anomalies).
   - Real Pareto scenarios:
     * Container CBM & ocean freight apportionment (`purchase/math_logic.py`, `PurchaseItem.carton_cbm`, 40HC 68m³ standards, openpyxl packing list generator).
     * Financial reconciliation (`finance/marketplace/processors/base.py`, `MercadoLivreProcessor`, row offset 5, regex BRL currency cleanup, DRE feeding).
     * Dynamic ABC/XYZ curves (`inventory/abc_xyz_service.py`, 80/15/5% revenue share, weekly CV, feeding `forecasting/decision_engine.py` service level mapping AX 98% to CZ 80%).
3. **Orquestração de Workflows Autônomos e Cross-Módulos**:
   - Transactional Outbox integration: `operational_events` table, `WorkflowService.emit_event_in_tx()` atomic guarantee, resumable lease-locking worker (`process_pending_events`), dead-letter queue.
   - Operational Cases & Kanban binding: `OperationalCase` deduplication by SHA-256 hash (`compute_deduplication_hash`), `requires_evidence=True` gate (>= 5 chars factual evidence required to close).
   - Decision Invalidation: `DecisionInvalidator` automatically invalidating downstream recommendations (`forecasting_recommendation`, `ads_budget_allocation`, `purchase_reorder_suggestion`).
   - LLM Provider Independence: Architecture for model agnosticism (OpenRouter, Gemini Flash, Claude Sonnet, Codex, Hermes), avoiding vendor lock-in via standardized MCP protocol and Pydantic DTOs.
