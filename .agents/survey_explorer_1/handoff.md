# Handoff Report — Survey Explorer 1: Workflow, Sales & Mercado Livre

**Author**: Survey Explorer 1  
**Date**: 2026-09-11  
**Mission**: Deep investigation of Pareto backend modules (`workflow`, `sales`, `mercado_livre`) for the Pareto MCP Viability Study, establishing concrete domain mappings, Human-in-the-loop price change protocols, safety guardrails, and MCP schemas.

---

## 1. Observation

Direct code inspections, verbatim signatures, database schemas, and tool execution traces across the Pareto repository:

### 1.1 Module `workflow/` (`backend/app/modules/workflow/`)
- **`models.py`**:
  - `OperationalEvent` (`operational_events` table, lines 19-44):
    - Columns: `id` (int PK), `event_id` (str UUID, unique index), `company_id` (int FK to companies), `event_type` (str, index), `aggregate_type` (str, index), `aggregate_id` (str, index), `aggregate_version` (int), `idempotency_key` (str, unique index), `payload` (JSON dict), `processing_state` (str, index: `PENDING`, `CLAIMED`, `PROCESSED`, `FAILED`, `DEAD_LETTER`), `retry_count` (int, default 0), `locked_until` (datetime index), `last_error` (Text), `occurred_at`, `created_at`, `updated_at`.
  - `OperationalCase` (`operational_cases` table, lines 46-80):
    - Columns: `id` (int PK), `case_id` (str URN e.g. `case:1:import_delay:op_104`, unique index), `company_id` (int FK), `deduplication_hash` (str SHA-256), `cause_identifier` (str index), `category` (str index: `IMPORT_DELAY`, `STOCKOUT_RISK`, `HIGH_REFUND_SURGE`, `ADS_OVERSPEND`), `title`, `description`, `severity` (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), `status` (`OPEN`, `IN_ANALYSIS`, `ACTION_PROPOSED`, `WAITING_EVIDENCE`, `RESOLVED`, `DISMISSED`), `affected_entities` (JSON list of dicts), `assignee_user_id` (nullable str), `assignee_user_name` (nullable str), `task_id` (int FK to `tasks.id`), `last_processed_version` (int), `resolution_evidence` (Text), `resolved_at`, `resolved_by`, `created_at`, `updated_at`.
  - `DecisionInvalidation` (`decision_invalidations` table, lines 81-94):
    - Columns: `id` (int PK), `company_id` (int FK), `decision_type` (str: `forecasting_recommendation`, `ads_budget_allocation`, `purchase_reorder_suggestion`), `decision_id` (nullable str), `sku` (str index), `cause_case_id` (str index), `invalidation_reason` (Text), `invalidated_at`, `created_at`.
- **`contracts.py`**:
  - `OperationalCaseContract.compute_deduplication_hash(company_id, category, cause_identifier)` (line 94): SHA-256 of `{company_id}:{category.upper().strip()}:{cause_identifier.strip()}`.
  - Enums: `CaseCategory`, `CaseStatus`, `EventProcessingState`.
  - Dataclasses: `AffectedEntity`, `OperationalCaseContract`, `PersistentDomainEvent`.
- **`invalidation.py`**:
  - `DecisionInvalidator.invalidate_for_case(db, company_id, cause_case_id, affected_skus, reason, decision_types)` (lines 24-64): Atomically records `DecisionInvalidation` records for each SKU.
  - `DecisionInvalidator.list_invalidations_for_sku(db, company_id, sku)` (lines 66-82).
  - `DecisionInvalidator.is_sku_invalidated_since(db, company_id, sku, since)` (lines 84-101).
- **`service.py`**:
  - `WorkflowService.emit_event_in_tx(db, company_id, event_type, aggregate_type, aggregate_id, aggregate_version, payload, idempotency_key, occurred_at)` (lines 44-91): Checks duplicate `idempotency_key` (returning existing event if found), adds new event to session, flushes in caller transaction.
  - `WorkflowService.process_pending_events(db, company_id, batch_size=10, lease_seconds=60)` (lines 93-165): Selects unclaimed events where `processing_state in (PENDING, FAILED)` and `locked_until is null or locked_until < now` and `retry_count < 5`. Applies lease lock with `EventProcessingState.CLAIMED`. Dispatches via `_dispatch_event`. Increments `retry_count`, sets `DEAD_LETTER` on 5 failures.
  - `WorkflowService._handle_import_eta_changed` (lines 175-363): Deduplicates active case via hash, merges affected entities, updates or creates Kanban `Task` with `requires_evidence=True`, calls `DecisionInvalidator.invalidate_for_case`.
  - `WorkflowService.resolve_case(db, company_id, case_id, resolved_by, resolution_evidence)` (lines 398-454): Enforces `len(resolution_evidence.strip()) >= 5` (explicitly rejects read/ack as resolution). Sets case to `RESOLVED` and marks linked `Task` as `done` with registered evidence.
  - `WorkflowService.dismiss_case(db, company_id, case_id, dismissed_by, dismissal_reason)` (lines 456-493): Cancels linked `Task` and marks case `DISMISSED` with justification.
- **Related Task & Workflow Approval Binding**:
  - `backend/app/modules/tasks/workflow_models.py`:
    - `ApprovalRequest` (`task_approval_requests` table, lines 12-35): Contains `task_id`, `submitted_task_version`, `state` (`pending`, `approved`, `reopened`), `requested_by`, `requested_at`, `snapshot` (immutable JSON Text payload).
    - `ApprovalDecision` (`task_approval_decisions` table, lines 37-56): Contains `task_id`, `request_id`, `decision` (`approve`, `changes_requested`, `reopen`), `decided_by`, `reason`, `evaluated_task_version`, `snapshot`, `created_at`.
  - `backend/app/modules/tasks/service.py`:
    - `decide_task_approval(db, task_id, company_id, decision, reason, actor_id, ...)` (lines 1570-1650): Verifies supervisory permissions, verifies that submitter != decider (`approval_request.requested_by == actor_id` raises `PermissionError`), verifies version pinning (`task.version == approval_request.submitted_task_version`), records `ApprovalDecision`.

### 1.2 Module `sales/` (`backend/app/modules/sales/`)
- **`models.py`**:
  - `Sale` (`sales` table, lines 10-50): `erp_order_id`, `issue_date`, `total_value`, `total_cost`, `channel`, `status`, `items` (JSON), `freight_value`, `difal_amount`, `real_freight`, `real_ads_cost`, `marketplace_order_id`.
  - `SaleItem` (`sale_items` table, lines 52-86): `sale_id`, `code` (material_id), `name`, `quantity`, `price`, `cost`, `real_commission`, `consolidated_at`.
  - `GoalActivityLog` (`goal_activity_logs` table, lines 156-176): `goal_id`, `period`, `sku`, `product_name`, `week_number`, `action_type` (`price_change`, `margin_change`, `volume_change`, `tag_change`, `sop_import`, `ai_suggestion`), `old_value`, `new_value`, `author`, `description`, `created_at`.
  - `SmartGoal` & `GoalProduct` (lines 113-154): `weekly_config` stores weekly volume and target price per week (`[{"week": 1, "volume": 50, "price": 100.0}]`).
  - `AdSpend`, `AdsDailySnapshot`, `AdsProductGroup`, `AdsProductGroupItem`.
- **`margin_engine.py`**:
  - `resolve_commission_rule(price, channel_name, configs)` (lines 64-106): Matches channel and price to dynamic rules bracket (`minPrice`, `maxPrice`, `percent`, `fixedFee`, `pixSubsidyPercent`).
  - `resolve_commission(unit_price, quantity, channel_name, configs, real_commission)` (lines 108-135): Returns calculated commission using rate + fixed fee + pix subsidy, or real commission if consolidated.
  - `resolve_freight`, `resolve_logistics`, `resolve_taxes`, `resolve_difal` (lines 137-191).
  - `ItemEconomics` dataclass (lines 193-210): `unit_price`, `quantity`, `total_revenue`, `total_cost`, `commission`, `freight`, `taxes`, `logistics`, `difal`, `tax_credit`, `ads`, `profit`, `margin_pct`, `acos`, `tacos`.
  - `compute_item_economics(...)` (lines 212-280): Calculates exact item economics with formula: `profit = revenue - total_cost - (commission + freight + taxes + logistics) - ads + tax_credit`, `margin_pct = (profit / revenue) * 100`.
  - `estimate_marketplace_target_price(...)` (lines 283-325): Iterative fixed-point solver (up to 8 iterations) calculating the equilibrium target price:
    $$\text{next\_guess} = \frac{\text{fixed\_unit\_costs} + \text{fixed\_fee}}{1.0 - (\text{commission}\% + \text{pix\_subsidy}\% + \text{freight}\% + \text{tax}\% + \text{logistics}\% + \text{ads}\% + \text{target\_margin}\%)}$$
- **`margin_service.py`**:
  - `MarginAnalyticsService.calculate_margin_analysis(session, start_date, end_date, company_id, exclude_air_fryer)` (lines 21-217):
    - Computes real CIF from `PurchaseItem.unit_final_cost` and inventory replacement cost from `Inventory.cost_price`.
    - Computes `avg_sale_price`, `avg_cif_cost`, `margin_brl`, `margin_percent`, `volume_sold`, `total_revenue`.
    - Classifies products into BCG Matrix quadrants: `Stars` (high volume, high margin), `Cash Cows` (low volume, high margin), `Question Marks` (high volume, low margin), `Dogs` (low volume, low margin).
- **`analytics_service.py`**:
  - `AnalyticsService.get_price_elasticity_proxy(session, end_date, company_id, weeks=8)` (lines 1464-1540):
    - Computes Pearson correlation between weekly average ticket and item volume.
    - Classifies elasticity: `corr <= -0.3` -> "Sensível a preço" (elastic demand), `corr >= 0.3` -> "Demanda premium" (inelastic demand), else "Neutro".
- **`ads_guidance/service.py`**:
  - `AdsGuidanceService.get_guidance_for_sku_async(db, company_id, sku, ...)` (lines 46-245):
    - Queries `Inventory` (available = physical - reserved), calculates run rate / sales velocity.
    - Scans `PurchaseItem` and in-flight `ImportOperation` to find next inbound shipment arrival date.
    - Computes supply gap: `if days_until_inbound > days_until_stockout: has_supply_gap = True`.
    - Cross-references `OperationalCase` and `DecisionInvalidation` to halt promotions if a supply gap or operational delay exists.

### 1.3 Module `mercado_livre/` (`backend/app/modules/mercado_livre/`)
- **`models.py`**:
  - `MercadoLivreAuth` (`mercado_livre_auth` table, lines 7-24): `company_id` (unique FK), `ml_user_id`, `access_token`, `refresh_token`, `expires_at`, `created_at`, `updated_at`.
  - `MercadoLivreOrder` (`mercado_livre_orders` table, lines 26-46): `ml_order_id`, `date_created`, `status`, `total_amount`, `total_shipping_cost`, `buyer_shipping_cost`, `raw_data`.
  - `MercadoLivreOrderItem` (`mercado_livre_order_items` table, lines 48-65): `order_id` (FK), `ml_item_id`, `title`, `quantity`, `unit_price`, `full_unit_price`, `sale_fee`.
- **`services.py`**:
  - `MercadoLivreService`:
    - `get_valid_access_token(company_id)` (lines 99-112): Proactively refreshes token with 5-minute expiration buffer via `refresh_token()`.
    - `get_user_info(company_id)` (lines 114-126): Calls `GET /users/me`.
    - `get_sales_orders(company_id)` (lines 128-144): Calls `GET /orders/search?seller={seller_id}`.
    - `get_product_ads_campaigns(company_id)` (lines 145-161): Calls `GET /advertising/advertisers/{advertiser_id}/product_ads/campaigns`.
- **`sync.py`**:
  - `MercadoLivreSyncService.sync_orders_and_commissions(company_id)` (lines 11-102): Syncs orders, calls `GET /shipments/{shipping_id}` for seller shipping cost, persists items with `sale_fee`.
- **Missing Mutation Service**:
  - Currently, there is NO price update mutation endpoint or method in `mercado_livre/services.py` or `router.py`.
  - To execute price updates, Mercado Livre requires `PUT https://api.mercadolibre.com/items/{item_id}` with payload `{"price": <number>}` authenticated with the Bearer token.
  - Rate limits: Mercado Livre imposes strict rate limits (~180-300 req/min per application/seller, returning `HTTP 429 Too Many Requests` with `X-RateLimit-Reset`).

### 1.4 Test Suite Verification Trace
- Executed `backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v`:
  - 10 passed in 1.93s.
  - Verified: atomic outbox emission & rollback, emission idempotency, resumable processing across restarts, case deduplication, task binding with evidence gate, decision invalidation records, lease expiry recovery, dead-letter queue, and tenant isolation.
- Executed `backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -v`:
  - 19 passed in 3.97s.
  - Verified: supply gap detection, forecast contract integrity, refund reconciliation, multi-tenant isolation, case and task lifecycle states, unassigned routing without fake assignment, and deterministic core independence from LLMs (`test_at17_deterministic_core_independent_of_llm`).

---

## 2. Logic Chain

1. **Transactional Outbox Engine**:
   - `WorkflowService.emit_event_in_tx` writes `OperationalEvent` in the caller's DB transaction.
   - Any failure rolls back both the business state mutation and the outbox event atomically.
   - The outbox worker (`process_pending_events`) leases unclaimed events using a time-bounded lease lock (`locked_until = now + lease_seconds`), ensuring crash recovery and preventing dual processing across worker instances.
   - Idempotency is enforced by `idempotency_key` unique indexing per company.

2. **Deduplicated Operational Cases and Kanban Task Binding**:
   - Multiple events stemming from the same root incident are hashed via `compute_deduplication_hash(company_id, category, cause_identifier)`.
   - Existing active cases are updated (merging affected entities and appending notes) rather than creating duplicate ticket noise.
   - A Kanban `Task` is bound with `requires_evidence=True`.
   - `WorkflowService.resolve_case` strictly blocks resolution unless non-empty, factual evidence (>= 5 chars) is supplied. Simple read acknowledgments or automated bot pings cannot close a case.

3. **Human-in-the-Loop Price Mutation Architecture**:
   - Because price mutations directly impact revenue, marketplace listing standing, and legal consumer pricing, autonomous agents MUST NOT perform direct `PUT` mutations to Mercado Livre.
   - Instead, the workflow must follow a 2-stage lifecycle:
     - **Stage 1 (Deterministic Proposal Generation)**:
       Agent/tool evaluates demand elasticity (`AnalyticsService.get_price_elasticity_proxy`), unit CIF cost (`PurchaseItem.unit_final_cost` / `Inventory.cost_price`), and runs the iterative solver (`margin_engine.estimate_marketplace_target_price`).
       It simulates margin and tests safeguards (markup circuit breaker, percent variation limit, supply gap check).
       If valid, it creates an `ApprovalRequest` snapshot in `task_approval_requests` bound to a new or existing `OperationalCase` (category `PRICE_MUTATION_PROPOSAL`) and emits `OperationalEvent(event_type="price_proposal_created")` in the outbox.
     - **Stage 2 (Human Supervisory Approval & Execution)**:
       Supervisor reviews the proposal snapshot in the Pareto ERP UI.
       Supervisor executes `decide_task_approval(decision="approve")`.
       The backend records an immutable `ApprovalDecision` and emits an outbox event `OperationalEvent(event_type="price_change_approved")`.
       The background Outbox Worker claims the event, retrieves an authenticated token via `MercadoLivreService.get_valid_access_token()`, and calls `PUT https://api.mercadolibre.com/items/{item_id}`.
       On HTTP 200, it updates Pareto's internal `GoalProduct.weekly_config`, appends an entry to `GoalActivityLog`, and resolves the `OperationalCase` with the API response audit trace.

4. **Safety Circuit Breakers & Invalidation Gates**:
   - *Minimum Markup / Margin Circuit Breaker*: If the proposed price yields `margin_pct < MIN_MARGIN_THRESHOLD` (e.g., 15.0%) or `proposed_price < cost_price * (1 + MIN_MARKUP_RATE)`, proposal creation is aborted.
   - *Velocity / Percent Variation Band*: Absolute change must not exceed `MAX_PRICE_DELTA_PCT` (e.g. +/-15%) in a single cycle. Absolute floor and ceiling guardrails (e.g., 0.5x to 2.0x 30-day average) prevent hallucinated decimal shift errors (e.g., selling a R$ 150 item for R$ 15).
   - *Supply Gap Gate*: If `AdsGuidanceService` indicates a supply gap (incoming shipment delayed, days until inbound > days until stockout) or `DecisionInvalidator.is_sku_invalidated_since` is true, promotional price discounts are hard-blocked to avoid accelerating stockout.

5. **MCP Layer Role**:
   - MCP must act as an authenticated, schema-validated bridge between LLM interfaces and Pareto's deterministic core.
   - MCP Resources provide read-only views of domain state (elasticity reports, sales summaries, margin analyses, active cases).
   - MCP Tools provide deterministic actions that validate payloads, compute margins, submit approval requests, and emit outbox events.
   - MCP Prompts enforce strict analytical guidelines (zero-math qualitative reasoning, audit requirement, evidence citation).

---

## 3. Caveats

1. **Mercado Livre Price Mutation API Status**:
   - The current `mercado_livre` module contains OAuth, order sync, and shipping fee retrieval, but does NOT yet contain the `update_item_price` method. This method must be added to `MercadoLivreService` before external mutations can take place.
2. **Bling Integration**:
   - The Pareto repository currently has no active Bling API integration in `backend/app/modules/` (only a legacy reference in an alembic migration). If Bling sync is required, a dedicated client adhering to Bling v3 API must be authored.
3. **SKU to ML Item ID Mapping**:
   - The `sale_items` table references `code` (material_id / SKU), whereas Mercado Livre uses `ml_item_id` (e.g. `MLB1234567890`). A robust mapping table (`marketplace_listing_items`) or listing sync service must link canonical SKUs to specific Mercado Livre listing IDs.
4. **Sync Execution Context**:
   - In `WorkflowService.emit_event_in_tx`, an active `AsyncSession` is required. MCP servers running as standalone processes must connect to the database via async session factories with tenant-scoped authentication.

---

## 4. Conclusion

Integrating an MCP ecosystem with Pareto is highly viable and creates immediate, high-leverage business value for **Decision Support, Margin Simulation, and Assisted Price Governance**, provided that the system strictly adheres to the established Pareto architecture:

1. **Deterministic Processing vs LLM Generation**:
   All financial formulas (CMV, CIF, commission brackets, freight, taxes, elasticity correlation, margin solving) must remain inside Python services (`margin_engine.py`, `analytics_service.py`, `margin_service.py`). The LLM/MCP layer must NEVER calculate prices from raw numbers, but rather invoke deterministic simulation tools and provide qualitative strategy reasoning.

2. **Mandatory Human-in-the-Loop for Mutations**:
   Direct API writes to external marketplaces (Mercado Livre) from LLMs or MCP tools are strictly prohibited. The MCP tool must only generate and submit an `ApprovalRequest` and `OperationalCase`. Only a human supervisor approving the task in the ERP triggers the Transactional Outbox worker to call the external Mercado Livre API.

3. **Complete Outbox and Evidence Integrity**:
   All agent-initiated workflows must emit atomic events into `operational_events` and link to `operational_cases` with `requires_evidence=True`. Closing cases requires non-empty, auditable evidence and appends to `GoalActivityLog`.

---

## 5. Concrete MCP Catalog & Schemas (Resources, Tools, Prompts)

### 5.1 MCP Resources (Read-Only Context & Streaming)

#### Resource 1: `pareto://sales/elasticity/{company_id}/{sku}`
- **Description**: Returns historical price elasticity, correlation between price and volume, and demand sensitivity classification for a given SKU.
- **MIME Type**: `application/json`
- **JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PriceElasticityResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "sku": { "type": "string" },
    "weeks_analyzed": { "type": "integer" },
    "correlation": { "type": "number" },
    "interpretation": { "type": "string", "enum": ["Sensivel a preco", "Demanda premium", "Neutro"] },
    "ticket_change_percent": { "type": "number" },
    "volume_change_percent": { "type": "number" },
    "series": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "week_start": { "type": "string", "format": "date" },
          "revenue": { "type": "number" },
          "orders": { "type": "integer" },
          "items": { "type": "integer" },
          "avg_ticket": { "type": "number" }
        },
        "required": ["week_start", "revenue", "orders", "items", "avg_ticket"]
      }
    }
  },
  "required": ["company_id", "sku", "correlation", "interpretation", "series"]
}
```

#### Resource 2: `pareto://sales/margin-analysis/{company_id}`
- **Description**: Returns product-level profitability analysis, CIF costs, average sale price, margin BRL/%, and BCG Matrix quadrant (`Stars`, `Cash Cows`, `Question Marks`, `Dogs`).
- **MIME Type**: `application/json`
- **JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "MarginAnalysisResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "period": { "type": "string" },
    "products": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "sku": { "type": ["string", "null"] },
          "product_name": { "type": "string" },
          "avg_cif_cost": { "type": "number" },
          "avg_sale_price": { "type": "number" },
          "margin_brl": { "type": "number" },
          "margin_percent": { "type": "number" },
          "volume_sold": { "type": "integer" },
          "total_revenue": { "type": "number" },
          "category_quadrant": { "type": "string", "enum": ["Stars", "Cash Cows", "Question Marks", "Dogs"] }
        },
        "required": ["product_name", "avg_cif_cost", "avg_sale_price", "margin_percent", "volume_sold", "category_quadrant"]
      }
    }
  },
  "required": ["company_id", "products"]
}
```

#### Resource 3: `pareto://workflow/cases/{company_id}?status={status}`
- **Description**: Lists active operational cases, root causes, severity, affected entities, and bound Kanban tasks.
- **MIME Type**: `application/json`
- **JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "OperationalCasesResource",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "cases": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "case_id": { "type": "string" },
          "deduplication_hash": { "type": "string" },
          "category": { "type": "string" },
          "title": { "type": "string" },
          "severity": { "type": "string", "enum": ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
          "status": { "type": "string" },
          "affected_entities": { "type": "array", "items": { "type": "object" } },
          "task_id": { "type": ["integer", "null"] },
          "created_at": { "type": "string", "format": "date-time" }
        },
        "required": ["case_id", "category", "title", "severity", "status"]
      }
    }
  },
  "required": ["company_id", "cases"]
}
```

### 5.2 MCP Tools (Deterministic Functions with Strict Validation)

#### Tool 1: `simulate_price_impact`
- **Description**: Deterministically simulates item economics, commission, freight, taxes, logistics, and net margin % for a given SKU and proposed unit price on a specific channel, without making any database or external mutations.
- **Input JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SimulatePriceImpactInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer", "description": "Pareto tenant ID" },
    "sku": { "type": "string", "description": "Product canonical SKU or material code" },
    "channel": { "type": "string", "default": "MERCADO LIVRE", "description": "Sales channel name" },
    "proposed_price": { "type": "number", "minimum": 0.01, "description": "Proposed unit selling price in BRL" },
    "target_volume": { "type": "integer", "default": 30, "minimum": 1, "description": "Projected sales volume for simulation" },
    "ads_spend_budget": { "type": "number", "default": 0.0, "minimum": 0.0, "description": "Projected monthly ADS budget in BRL" }
  },
  "required": ["company_id", "sku", "proposed_price"]
}
```
- **Output JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SimulatePriceImpactOutput",
  "type": "object",
  "properties": {
    "sku": { "type": "string" },
    "unit_price": { "type": "number" },
    "unit_cost": { "type": "number" },
    "gross_revenue": { "type": "number" },
    "commission": { "type": "number" },
    "freight": { "type": "number" },
    "taxes": { "type": "number" },
    "logistics": { "type": "number" },
    "ads_spend": { "type": "number" },
    "net_profit": { "type": "number" },
    "margin_percent": { "type": "number" },
    "circuit_breaker_triggered": { "type": "boolean" },
    "circuit_breaker_reason": { "type": ["string", "null"] }
  },
  "required": ["sku", "unit_price", "unit_cost", "net_profit", "margin_percent", "circuit_breaker_triggered"]
}
```

#### Tool 2: `submit_price_proposal_for_approval`
- **Description**: Submits a formal Human-in-the-loop price change proposal into Pareto ERP. Validates circuit breakers (minimum margin, price variation bounds, supply gaps), creates an `ApprovalRequest` snapshot, binds to a Kanban task / operational case, and atomically emits an outbox event.
- **Input JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SubmitPriceProposalInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer", "description": "Pareto tenant ID" },
    "sku": { "type": "string", "description": "Canonical product SKU" },
    "marketplace": { "type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON"], "default": "MERCADO LIVRE" },
    "current_price": { "type": "number", "description": "Current active price in BRL" },
    "proposed_price": { "type": "number", "description": "Proposed new price in BRL" },
    "justification": { "type": "string", "minLength": 10, "description": "Detailed economic justification citing elasticity, margin, or competition" },
    "requested_by": { "type": "string", "default": "Guilhermina Megatron (MCP Agent)" }
  },
  "required": ["company_id", "sku", "current_price", "proposed_price", "justification"]
}
```
- **Output JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "SubmitPriceProposalOutput",
  "type": "object",
  "properties": {
    "success": { "type": "boolean" },
    "status": { "type": "string", "enum": ["PENDING_HUMAN_APPROVAL", "BLOCKED_BY_SAFEGUARD"] },
    "proposal_id": { "type": "string" },
    "task_id": { "type": ["integer", "null"] },
    "outbox_event_id": { "type": ["string", "null"] },
    "message": { "type": "string" }
  },
  "required": ["success", "status", "message"]
}
```

#### Tool 3: `workflow_emit_outbox_event`
- **Description**: Emits an atomic domain event into Pareto's Transactional Outbox table (`operational_events`) with strict idempotency keying and payload verification.
- **Input JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowEmitOutboxEventInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "event_type": { "type": "string" },
    "aggregate_type": { "type": "string" },
    "aggregate_id": { "type": "string" },
    "aggregate_version": { "type": "integer", "default": 1 },
    "idempotency_key": { "type": "string" },
    "payload": { "type": "object" }
  },
  "required": ["company_id", "event_type", "aggregate_type", "aggregate_id", "idempotency_key", "payload"]
}
```

#### Tool 4: `workflow_resolve_case`
- **Description**: Closes an active operational case with mandatory factual evidence audit. Rejects closing on mere reading/acknowledgment.
- **Input JSON Schema**:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "WorkflowResolveCaseInput",
  "type": "object",
  "properties": {
    "company_id": { "type": "integer" },
    "case_id": { "type": "string" },
    "resolved_by": { "type": "string" },
    "resolution_evidence": { "type": "string", "minLength": 5 }
  },
  "required": ["company_id", "case_id", "resolved_by", "resolution_evidence"]
}
```

### 5.3 MCP Prompts (Standardized Analytical Guidance Templates)

#### Prompt 1: `financial_pricing_audit`
- **Description**: Guides an LLM through a disciplined audit of proposed pricing changes against Pareto\'s deterministic economics, requiring explicit citation of elasticity, CMV, CIF, and marketplace commission brackets.
- **Template Content**:
```markdown
You are the Pareto Financial Pricing Auditor.
Your objective is to evaluate whether a proposed price change for SKU {{sku}} on channel {{channel}} is economically sound, compliant with safety guardrails, and justifiable.

Input Data Available:
- Current Price: R$ {{current_price}}
- Proposed Price: R$ {{proposed_price}}
- Unit Replacement Cost (CMV/CIF): R$ {{unit_cost}}
- Supply Gap Status: {{supply_gap_status}}
- Demand Elasticity: {{elasticity_interpretation}} (Correlation: {{elasticity_correlation}})
- Simulated Margin: {{simulated_margin_percent}}%

Audit Checklist:
1. Zero-Math Rule: Do not recalculate commission or net profit using internal mental arithmetic; refer strictly to the verified metrics from `simulate_price_impact`.
2. Guardrail Check:
   - Is margin_percent >= 15.0%?
   - Is the price variation within +/- 15% of current price?
   - If a supply gap is active (impending stockout), reject any price decrease that accelerates volume depletion.
3. Strategic Verdict:
   - Provide a concise assessment (Stars/Cash Cows/Question Marks/Dogs).
   - Formulate recommendation: APPROVE_FOR_HUMAN_REVIEW or REJECT_WITH_REASON.
```

#### Prompt 2: `operational_case_triage`
- **Description**: Guides an LLM to analyze an operational disruption (delay, stockout, refund spike), assess impacted entities, and draft structured remediation actions for Kanban binding.
- **Template Content**:
```markdown
You are the Pareto Operational Workflow Triager.
Analyze the incident reported in Operational Case {{case_id}} (Category: {{category}}, Severity: {{severity}}).

Context:
{{case_description}}
Affected Entities: {{affected_entities}}

Instructions:
1. Identify the single root cause and all downstream consequences.
2. Cross-reference with inventory and marketing: determine if ads should be moderated or paused for affected SKUs.
3. Check DecisionInvalidation history for affected SKUs.
4. Propose concrete operational actions with verifiable resolution criteria (remember: cases cannot be closed without factual evidence).
```

---

## 6. Verification Method

To independently verify all observations and conclusions documented in this report:

1. **Verify Workflow Engine Tests**:
   ```bash
   backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v
   ```
   Confirm all 10 tests pass, validating Transactional Outbox atomicity, idempotency, lease claiming, case deduplication, task binding, evidence gates, and decision invalidation.

2. **Verify Integration Scenarios & Deterministic Core**:
   ```bash
   backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance" -v
   ```
   Confirm tests pass, verifying that Pareto\'s business logic operates deterministically without depending on LLM execution.

3. **Inspect Key Source Files**:
   - Outbox models & contracts: `backend/app/modules/workflow/models.py` & `contracts.py`
   - Outbox service & lease locking: `backend/app/modules/workflow/service.py:44-165`
   - Decision Invalidation: `backend/app/modules/workflow/invalidation.py:20-101`
   - Task Approvals: `backend/app/modules/tasks/workflow_models.py` & `service.py:1570-1650`
   - Margin Engine & Iterative Solver: `backend/app/modules/sales/margin_engine.py:212-325`
   - Price Elasticity Proxy: `backend/app/modules/sales/analytics_service.py:1464-1540`
   - Mercado Livre Auth & Orders: `backend/app/modules/mercado_livre/models.py` & `services.py:99-161`
