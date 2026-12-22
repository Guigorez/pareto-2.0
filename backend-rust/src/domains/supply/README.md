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
  Retries, rollback and isolation between companies are handled by the worker.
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

Full route-surface coverage, all capability sources, production
schema/identity integration, and transactional behavior across every mutation
remain pending; production cutover is not claimed.
