# Reports Module Context

## Overview
The Reports module acts as the document generation engine of the platform, specifically for the Purchase module. It creates standard, professional PDF documents required for international trade and internal logistics planning.

## Core Domain & Logic
1. **Report Generation Pipeline:** The module exposes a series of GET endpoints `/api/v1/reports/operations/{operation_id}/*` that fetch complex relational data (`ImportOperation`, `PurchaseOrder`, `PurchaseItem`) and pass it to a service layer for PDF generation.
2. **Operation Summary:** Generates a high-level internal summary (`pdf_summary`) of the entire import operation, its status, total costs, and expected timelines.
3. **Proforma Invoice:** Generates a formal Proforma Invoice (`pdf_proforma`) required for initial payment to suppliers and customs clearance. It details the items, quantities, unit prices, and total value.
4. **Packing List:** Generates a Packing List (`pdf_packing_list`) for the freight forwarder and customs, detailing the physical contents of the shipment (weight, volume, boxes).
5. **Unit Cost Report:** Generates a detailed breakdown of the landed cost per unit (`pdf_unit_cost`) for management, accounting for all estimated taxes, freight, and fixed costs defined in the Purchase module.

## Key Components
- `_load_operation_data()`: Centralized data loader that efficiently fetches the entire operation hierarchy (Operation -> Container/Order -> Items).
- PDF generation services (`service.py`): Logic to format and render the data into `application/pdf` format.
