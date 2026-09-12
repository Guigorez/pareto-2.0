# Project: Pareto MCP Viability Study

## Architecture
- Target Deliverable Directory: `docs/estudos/pareto_mcp_viability/`
- Architecture Paradigm: FastMCP embedded within FastAPI backend (`backend/app/main.py`), sharing PostgreSQL database session (`AsyncSession`), tenant context (`CompanyMiddleware`), and existing domain models in `backend/app/modules/`.
- Document Structure:
  1. `01_pareto_diagnosis_and_mcp_mapping.md`: Full diagnosis across 7 modules, MCP Resources/Tools/Prompts catalog and JSON schemas.
  2. `02_technical_deep_dive_core_use_cases.md`: Deep-dive into HITL price changes, deterministic spreadsheet/report manipulation, and cross-module workflow engine orchestration.
  3. `03_tradeoff_matrix_and_alternatives.md`: Trade-off matrix (MCP vs Direct Function Calling vs Event/Workers) across Security, Decoupling, Cost, Latency, Maturity.
  4. `04_verdict_governance_and_adoption_roadmap.md`: Strategic ROI verdict, FastMCP architecture spec, RBAC/governance matrix, and phased adoption roadmap.
  5. `README.md`: Executive summary, master index, and 3-tier domain recommendation table.

## Feature Inventory
| # | Feature / Requirement | Description | Milestone | Source |
|---|-----------------------|-------------|-----------|--------|
| 1 | R1: Module Diagnosis & Entity Mapping | Map entities/services in sales, mercado_livre, inventory, finance, workflow, rma, forecasting | M1 | ORIGINAL_REQUEST § R1, Survey Explorers |
| 2 | R1: MCP Resource Specifications | Define read-only/streaming context resources with JSON schemas | M1 | ORIGINAL_REQUEST § R1 |
| 3 | R1: MCP Tool Specifications | Define strict executable functions with JSON schemas and side-effect guarantees | M1 | ORIGINAL_REQUEST § R1 |
| 4 | R1: MCP Prompt Templates | Define standardized analytical prompt templates | M1 | ORIGINAL_REQUEST § R1 |
| 5 | R2: Human-in-the-Loop Price Changes | 2-stage workflow: proposal generation -> human review/approval before mutation calls | M2 | ORIGINAL_REQUEST § R2.1 |
| 6 | R2: Safeguards & Circuit Breakers | Minimum markup, percent variation limits, supply gap check, immutable audit log | M2 | ORIGINAL_REQUEST § R2.1 |
| 7 | R2: Deterministic Spreadsheet vs Generative LLM | Compare Python/Pandas/openpyxl MCP tools vs LLM generation for CBM, reconciliation, ABC | M2 | ORIGINAL_REQUEST § R2.2 |
| 8 | R2: Cross-Module Outbox Orchestration | Integration with Transactional Outbox, OperationalCase, DecisionInvalidator, provider independence | M2 | ORIGINAL_REQUEST § R2.3 |
| 9 | R3: Trade-off Comparison Matrix | MCP vs Direct Function Calling vs Background Workers across 5 evaluation pillars | M3 | ORIGINAL_REQUEST § R3 |
| 10 | R3: Risk & Architectural Alternatives | Evaluate security, credential isolation, latency, token costs, maintenance, governance | M3 | ORIGINAL_REQUEST § R3 |
| 11 | R4: Conclusive Verdict & ROI | Strategic assessment: where MCP brings high ROI vs where it adds needless complexity | M4 | ORIGINAL_REQUEST § R4 |
| 12 | R4: Architecture Specification | Embedded FastMCP in FastAPI vs standalone container specification | M4 | ORIGINAL_REQUEST § R4 |
| 13 | R4: Governance, RBAC & Roadmap | Agent identity, capability guards, audit trail, 3-phase rollout roadmap | M4 | ORIGINAL_REQUEST § R4 |
| 14 | Master Consolidation & Synthesis | Consolidated executive study, 3-tier domain table, cross-references | M5 | Acceptance Criteria |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | R1: Diagnosis & MCP Mapping | `01_pareto_diagnosis_and_mcp_mapping.md` | Survey complete | DONE |
| M2 | R2: Technical Deep-Dive Core Use Cases | `02_technical_deep_dive_core_use_cases.md` | Survey complete | DONE |
| M3 | R3: Trade-off Matrix & Alternatives | `03_tradeoff_matrix_and_alternatives.md` | M1, M2 | DONE |
| M4 | R4: Verdict, Governance & Roadmap | `04_verdict_governance_and_adoption_roadmap.md` | M1, M2, M3 | DONE |
| M5 | Master Consolidation & Executive Summary | `README.md` | M1, M2, M3, M4 | DONE |

## Interface Contracts
### M1 ↔ M2 Contract
- M1 provides canonical naming and schemas for `simulate_price_impact`, `submit_price_proposal_for_approval`, `workflow_emit_outbox_event`, `inventory://stock-position`, and `finance://dre/monthly-statement`.
- M2 references these exact tool and resource signatures in the HITL pricing and outbox orchestration flows.

### M2 ↔ M3 Contract
- M2 establishes empirical architectural constraints (e.g., token consumption of 15k row settlements, latency of iterative pricing solver, lease locking in outbox).
- M3 utilizes these empirical metrics in the trade-off matrix contrasting MCP against direct function calling and background queues.

### M3 ↔ M4 Contract
- M3 provides the risk evaluations and architectural alternatives.
- M4 translates them into the concrete 3-tier domain verdict (Highly Recommended, Optional, Contraindicated) and FastMCP architecture specification.

## Code Layout
Target files in `docs/estudos/pareto_mcp_viability/`:
- `01_pareto_diagnosis_and_mcp_mapping.md`: M1
- `02_technical_deep_dive_core_use_cases.md`: M2
- `03_tradeoff_matrix_and_alternatives.md`: M3
- `04_verdict_governance_and_adoption_roadmap.md`: M4
- `README.md`: M5
