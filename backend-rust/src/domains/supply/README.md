# Supply Rust slice

This module is composed as an absolute-path Axum router. The integration owner
must declare `mod domains;` and merge `domains::supply::router()` with the
application router using the shared state. The checked-in `backend-rust`
binary mounts this router with the shared pool and identity helpers.

## Implemented route surface

- Inventory listing, profile catalog/detail, profile read/update, history,
  stock movement, bulk visibility, weight batch.
- Inventory sync status and manual trigger. The trigger checks `inventory.sync`
  and allows one active job per company in each API process. The worker reads
  SQL Server and writes the inventory and daily snapshots in a PostgreSQL transaction.
  The [local HTTP test](../../../paridade/run_supply_http_parity.py) uses a fixture
  as the ERP source to exercise retries, rollback and isolation between companies.
- Product groups list/create, group item list/create/update/delete, group delete.
- Purchase order list/detail/create/update/delete and item create/update/delete.
- Import operation list/detail/create/update/delete.

These routes use company-scoped SQL. Mutating profile, movement, order, item,
group-item and operation deletion paths use PostgreSQL transactions where a
multi-row change is involved. Mutations enforce the capability keys used by the
Python routes (`inventory.update`, `inventory.manage_visibility`,
`inventory.groups_manage`, `procurement.orders_manage`,
`procurement.operations_manage`).
Team-scoped capability checks include active memberships, responsibility
grants, and valid coverage windows. Inventory query limits use the Python
contract range of 1–2000.

## Still pending migration

- ABC/XYZ and integration testing of the inventory adapter against SQL Server.
- Product profile visibility/weights ERP sync details beyond the batch update.
- Group update and group-item endpoint parity for every optional response field.
- Purchase order recalculation and the Python service's complete cost
  waterfall, variants, audit events, and keep-in-catalog deletion behavior.
- Purchase product catalog, NCM/tax/import-cost/Siscomex routes, PDF/photo
  uploads, S&OP sync, simulations, factories, labels, and reports.
- Import operation container/item subroutes, review/decision workflow,
  payment forecast, definitive costs, documents, notes/realtime, and auditing.
- Complete response parity for uncommon inventory shapes and alternate SQL
  column types; the current fixture covers a synthetic numeric-cost inventory
  row and tenant isolation.

## Validation state

`paridade/run_supply_http_parity.py` runs the Python and Rust APIs against a
disposable PostgreSQL 18 fixture with generated RS256 JWKS and loopback-only
listeners. It compares complete inventory and analytics response bodies,
including normalized `sale_items`, stock aging, opportunity cost, GMROI, limit
validation envelopes, cross-company 403 responses, and explicit outcomes for
active and inactive team identities. It does not cover the full route surface,
all capability sources, production schema/identity integration, or transactional
behavior across every mutation; production cutover is not claimed.
