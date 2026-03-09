# Sales Module Context

## Overview
The Sales module is the core analytical engine of the platform, tracking company revenue, order volumes, customer buyer profiles, and profitability. It consolidates data from multiple sources including the central ERP system, marketplace spreadsheets (like Mercado Livre, Shopee, Amazon), and advertising spend.

## Core Domain & Logic
1. **Sales Sync (ERP):** Pulls raw sales data (`Sale` and `SaleItem`) from the ERP, tracking `issue_date`, `total_value`, `status`, and `channel` for individual orders.
2. **Analytics & Dashboard:** Pre-calculates daily summaries (`DailySummary`) for fast dashboard load times, tracking revenue, orders, average ticket sizes, and channel breakdowns.
3. **Ads & Spend:** Tracks ad budgets, actual spend, and orders driven by ads (`AdSpend`). It calculates key metrics like ACOS (Advertising Cost of Sales) and TACOS (Total Advertising Cost of Sales).
4. **Smart Goals:** Replaces hardcoded sales targets with dynamic monthly targets (`SmartGoal`, `GoalProduct`) defined at the company level.
5. **Margins & Real Costs:** Consolidates estimated costs vs. real costs from marketplace spreadsheets (`real_freight`, `real_ads_cost`, `real_commission`). This allows tracking the true profitability per sale and per channel.
6. **Buyer Profiles:** Tracks geographical and demographic data (UF, City, Gender) to analyze buyer distribution.
7. **Integrations:** Extracts data from an external ERP database via a repository layer (`erp_repository`).

## Key Models
- `Sale`, `SaleItem`: Individual transaction data and normalized line items.
- `DailySummary`: Aggregated dashboard metrics.
- `SmartGoal`, `GoalProduct`: Monthly performance targets.
- `AdSpend`: Marketing budget vs. execution tracking.
