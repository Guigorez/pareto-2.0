# General Project Context

## Overview
This platform is a comprehensive, multi-tenant ERP and Business Intelligence (BI) hybrid designed for e-commerce and retail operations. It bridges the gap between raw, operational data (from an external ERP and marketplace spreadsheets) and actionable, strategic insights.

## Architecture
- **Backend:** Python (FastAPI, SQLModel/SQLAlchemy) utilizing a multi-tenant PostgreSQL database. It's built with a modular monolith architecture (`app/modules/`), where each domain (Sales, Finance, Inventory) is isolated but interoperable.
- **Frontend:** Next.js (React) application. It consumes the backend REST APIs and visualizes the data using modern UI components (Tailwind, Lucide, Recharts) and robust state management (React Query).
- **Authentication:** Managed by `better-auth`, handling multi-tenant user roles, permissions, and company isolation.
- **Environment:** Containerized via Docker (`docker-compose.yml`) for local development and deployment.

## Core Workflows
1. **Data Ingestion:** The system continuously synchronizes raw transaction and stock data from an external ERP database via scheduled background jobs (`sync_service`). It also allows manual uploads of marketplace financial settlement spreadsheets for granular cost reconciliation.
2. **Financial Management (Finance):** The central hub for tracking cash flow. Every transaction (payable/receivable) is categorized and mapped to a DRE (Income Statement), providing real-time profitability metrics. It handles the complex reconciliation of estimated vs. actual marketplace fees.
3. **Sales & Analytics (Sales):** The analytical engine. It pre-calculates daily dashboard summaries, tracks advertising spend (ACOS/TACOS), manages smart sales goals, and profiles buyer demographics.
4. **Supply Chain (Purchase & Inventory):** Manages the entire lifecycle of physical goods. It tracks real-time inventory levels, performs ABC/XYZ classification, suggests reorder points based on forecasting, and manages complex international import operations (including tax and freight cost estimations).
5. **Operations & Collaboration (Tasks, Home, Reports, Assistant):**
   - A unified 360-degree dashboard (`Home`) for daily tasks and urgent logistical updates.
   - A Kanban board (`Tasks`) for project management.
   - Automated PDF generation (`Reports`) for import documentation (Proforma, Packing List).
   - An AI-powered Natural Language Query interface (`Assistant`) for ad-hoc database exploration safely.

## Key Principles
- **Accuracy:** The system strives for financial accuracy by overriding estimated ERP costs with real, consolidated costs from marketplace settlements.
- **Performance:** Heavy aggregations (like daily sales summaries) are pre-calculated to ensure fast dashboard load times.
- **Actionability:** Data is not just displayed; it's used to trigger actions (e.g., repurchase suggestions, low stock alerts, ABC/XYZ reclassification).
