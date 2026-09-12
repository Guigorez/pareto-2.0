## 2026-09-11T14:05:01Z

You are Worker M1 for the Pareto MCP Viability Study.
Your working directory is: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\worker_m1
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
Write the complete, highly detailed, production-grade deliverable for Milestone 1:
Target File: c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability\01_pareto_diagnosis_and_mcp_mapping.md

CONTENT REQUIREMENTS (R1):
1. Diagnóstico do Pareto:
   - Deep architectural diagnosis of Pareto across all 7 core modules (`sales`, `mercado_livre`, `inventory`, `finance`, `workflow`, `rma`, `forecasting`) plus supporting engines (`purchase`, `tasks`, `reports`, `audit`).
   - Cite real models, tables, columns, services, and file paths from `backend/app/modules/`.
2. Catálogo Estruturado MCP:
   - **MCP Resources** (read-only/streaming context): Define all key resources (e.g. `pareto://inventory/stock-position`, `pareto://inventory/abc-xyz-matrix`, `pareto://finance/dre/monthly-statement`, `pareto://sales/elasticity/{company_id}/{sku}`, `pareto://sales/margin-analysis/{company_id}`, `pareto://workflow/cases/{company_id}`, `pareto://forecasting/predictions/{sku}`, `pareto://rma/tickets/active`). Include URI pattern, description, MIME type, backend source, and formal JSON Schema (draft-07).
   - **MCP Tools** (strict executable functions): Define all key tools (e.g. `simulate_price_impact`, `submit_price_proposal_for_approval`, `workflow_emit_outbox_event`, `workflow_resolve_case`, `inventory_simulate_availability_trajectory`, `finance_reconcile_marketplace_statement`, `finance_simulate_landed_cost`, `forecasting_run_demand_prediction`). Include tool name, description, side-effect guarantees, input JSON Schema, output JSON Schema, and backend service binding.
   - **MCP Prompts** (standardized templates): Define standardized prompt templates (e.g. `financial_pricing_audit`, `operational_case_triage`, `finance_dre_variance_investigation`, `forecasting_s_and_op_audit_briefing`, `rma_supplier_quality_claim_letter`). Include arguments, prompt text, anti-hallucination / zero-math constraints, and evidence citation requirements.

Write the file directly using write_to_file. Update progress.md in your working directory.
When completed, write your handoff.md and send_message back to parent orchestrator.
