# Inventory Module Context

## Overview
The Inventory module handles real-time stock levels, product tracking, and inventory valuation for the entire company. It synchronizes directly with the ERP system to provide an up-to-date snapshot of available stock, reserved items, and overall inventory value.

## Core Domain & Logic
1. **ERP Synchronization:** Pulls product details (`Inventory`) such as SKU, barcode, quantity in stock, reserved quantity, and cost price directly from the ERP's material tables (`ESTOQUE_MATERIAIS`).
2. **Historical Valuation Analysis:** Tracks total inventory quantities and values over time (`InventoryHistory`). It creates daily snapshots of the business's inventory value to observe trends and perform financial analysis.
3. **ABC/XYZ Analysis:** A core feature to classify inventory based on its importance (ABC - high to low value/revenue) and predictability of demand (XYZ - steady to erratic demand). This helps in optimizing stock levels and identifying which products require more management attention.
4. **Cost Overrides:** A system for overriding standard cost prices imported from the ERP, useful in cases of manual adjustments or localized cost calculation changes.

## Key Models
- `Inventory`: Current snapshot of products and stock details.
- `InventoryHistory`: A historical tracking log of global stock value and item counts per day.
