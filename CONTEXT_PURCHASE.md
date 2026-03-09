# Purchase Module Context

## Overview
The Purchase module tracks the complex lifecycle of importing goods and restocking inventory. It manages import operations, tracks purchase orders linked to those operations, estimates customs taxes, and calculates final landed costs.

## Core Domain & Logic
1. **Import Operations (`ImportOperation`):** Represents a complete import cycle (e.g., bringing a container from China to Brazil). Tracks status (planning, shipped, customs, concluded) and high-level progress.
2. **Purchase Orders (`PurchaseOrder`):** Individual orders from specific suppliers that make up an `ImportOperation`. Often synonymous with a shipping container or a partial shipment.
3. **Purchase Items (`PurchaseItem`):** The individual line items (SKUs/Products) within a Purchase Order.
4. **Tax Calculations (Premissas):** Defines the fixed base rates for import taxation such as II, IPI, PIS, COFINS, and ICMS per NCM code (`NcmTax`).
5. **Import Costs:** Tracks fixed or percentage-based costs associated with the import process like Siscomex Fees (`SiscomexTax`), Sea Freight (`ImportCost`), Insurance, etc.
6. **Repurchase Suggestions:** Uses current inventory levels and historical sales velocities to suggest when to repurchase products to avoid stockouts.
7. **Operation Notes:** Collaborative notes and @mentions attached to specific import operations to keep the team updated on logistics or document issues (`OperationNote`).

## Key Models
- `ImportOperation`: The main parent import tracking entity.
- `PurchaseOrder`, `PurchaseItem`: Sub-components of the import, tracking specific suppliers and products.
- `NcmTax`, `ImportCost`, `SiscomexTax`: Complex taxation and cost models to estimate landed costs.
- `OperationNote`: For internal communication per import.
