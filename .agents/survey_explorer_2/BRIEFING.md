# BRIEFING — 2026-09-11T14:02:00Z

## Mission
Deep read-only investigation of backend modules (inventory, finance, forecasting, rma) for the Pareto MCP Viability Study.

## 🔒 My Identity
- Archetype: explorer
- Roles: investigator, analyst, synthesist
- Working directory: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\survey_explorer_2
- Original parent: 58825b2a-299f-4043-a6e1-a4e276c4a189
- Milestone: Pareto MCP Viability Study - Survey Explorer 2

## 🔒 Key Constraints
- Read-only investigation — do NOT implement
- Focus modules: `inventory`, `finance`, `forecasting`, `rma` in `backend/app/modules/`
- Inspect CBM of containers, financial reconciliation, ABC curves computation/storage
- Assess practical trade-offs: deterministic processing (Python/Pandas/openpyxl as MCP tools) vs generative LLM for tabular data/spreadsheets
- Categorize domain entities/services into MCP Resources, MCP Tools, MCP Prompts with exact file paths, class names, functions, and candidate schemas
- Keep progress.md updated as heartbeat
- Write self-contained handoff.md and notify parent via send_message

## Current Parent
- Conversation ID: 58825b2a-299f-4043-a6e1-a4e276c4a189
- Updated: 2026-09-11T13:58:13Z

## Investigation State
- **Explored paths**:
  - `backend/app/modules/inventory/`: `models.py`, `schemas.py`, `repository.py`, `router.py`, `abc_xyz_service.py`, `availability/` (`contracts.py`, `engine.py`, `service.py`), `product_profile_service.py`
  - `backend/app/modules/finance/`: `models.py`, `services.py`, `dre_service.py`, `dre_schemas.py`, `router.py`, `marketplace/` (`models.py`, `processors/base.py`, `processors/mercado_livre.py`, `services.py`), `lisalog/`
  - `backend/app/modules/forecasting/`: `models.py`, `schemas.py`, `engine.py`, `decision_engine.py`, `providers/timesfm.py`, `providers/base.py`, `accuracy_monitor.py`, `backtesting.py`
  - `backend/app/modules/rma/`: `models.py`, `schemas.py`, `router.py`
  - Cross-module bridges: `purchase/math_logic.py` (CBM formulas & container landed cost), `reports/xlsx_service.py` (Excel packing list & CBM), `refunds/models.py`
- **Key findings**:
  - Container CBM is computed from carton dimensions (`L*W*H / 1e6 * carton_quantity`) and used directly to allocate ocean freight in landed cost calculation; 40HC container baseline is 68.0 m³.
  - ABC curves are dynamically computed on-the-fly in `ABCXYZService` over cumulative revenue (80/15/5%) and demand variability CV (X < 50%, Y 50-100%, Z > 100%), dynamically driving safety stock service levels in forecasting (AX=98% down to CZ=80%).
  - Financial reconciliation uses high-performance Pandas + openpyxl stream processors (`MercadoLivreProcessor`, `ShopeeProcessor`, etc.) with regex date/currency cleaners, reconciling actual marketplace receipts with ERP sales and general ledger postings.
  - Tabular processing must remain strictly deterministic (Python/Pandas as MCP Tools); generative LLM processing over raw spreadsheets risks arithmetic hallucination, token exhaustion, and non-deterministic financial auditing.
- **Unexplored areas**: All core requirements for modules 1-4 inspected and analyzed.

## Key Decisions Made
- Fully analyzed and confirmed architecture for CBM, reconciliation, and ABC/XYZ curves.
- Formulated precise MCP mappings (Resources, Tools, Prompts) with explicit JSON schemas for inventory, finance, forecasting, and RMA.

## Artifact Index
- .agents/survey_explorer_2/DISPATCH.md — dispatch record
- .agents/survey_explorer_2/BRIEFING.md — working memory
- .agents/survey_explorer_2/progress.md — liveness heartbeat
- .agents/survey_explorer_2/handoff.md — final 5-component handoff report
