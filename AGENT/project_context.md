# Project Context: Pareto ERP 2.0

## 1. Project Vision
**Pareto 2.0** is the "Economist's Operating System" for Novoon and Animoshop, focusing on data-driven decisions ("Moneyball"), real contribution margins, and operational efficiency. It prioritizes mathematical performance (Backend) and visual fluidity (Frontend).

## 2. Tech Stack

### 🧠 Backend
*   **Language:** Python 3.12+ (Strict Typing)
*   **Framework:** FastAPI (Async)
*   **Database:**
    *   **Local/Dev:** SQLite (`pareto_app.db` - ~18MB) via `aiosqlite`.
    *   **Architecture:** SQLModel (SQLAlchemy 2.0 + Pydantic) + Alembic for migrations.
    *   **External Data:** Integration with SQL Server (ERP) via `pyodbc`/`connectorx` and `polars` for high-performance data processing.
*   **Task Scheduling:** `APScheduler` for periodic sync jobs (e.g., ERP sync).
*   **Validation:** Pydantic v2.

### 🎨 Frontend
*   **Framework:** Next.js 16.1.6 (App Router)
*   **Language:** TypeScript 5+ (Strict)
*   **Styling:** Tailwind CSS v4 + **Shadcn/UI**.
*   **State Management:** TanStack Query (React Query) v5.
*   **Forms:** React Hook Form + Zod.
*   **Key Libraries:** `recharts` for charts, `lucide-react` for icons, `sonner` for toasts.

## 3. Architecture & Modules

The system is modular, organized by business domain.

### Backend Structure (`/backend/app`)
*   **Core:** `config.py`, `database.py`, `scheduler.py`.
*   **Modules:**
    *   `auth`: Authentication & User management.
    *   `config`: System configurations.
    *   `finance`: Ledger, Accounts Payable/Receivable.
    *   `inventory`: Stock management, syncing.
    *   `sales`: Orders, Margins, Forecasting, Smart Goals.
    *   `tasks`: Task management system (Kanban/Board).
    *   `sync`: Centralized synchronization logic.

### Frontend Structure (`/frontend/src`)
*   **App Router:**
    *   `/sales`: Dashboards, Goals, Forecasts.
    *   `/tasks`: Kanban board management.
    *   `/inventory`: Stock views.
    *   `/finance`: Financial reports.
*   **Components:**
    *   `ui/`: Reusable Shadcn components (Button, Card, etc.).
    *   `modules/`: Domain-specific components (e.g., `SalesForecastChart`, `BoardView`).

## 4. Key Workflows & Patterns
*   **Sync Engine:** Data is fetched from the external ERP (SQL Server) using Polars for speed, processed, and stored in the local SQLite database for fast application access.
*   **Back-to-Front Development:** Schema (Pydantic) -> Model (DB) -> Service (Logic) -> Router (API) -> UI types -> UI Components.
*   **Error Handling:** Global exception handlers in FastAPI + file logging (`api_error.log`).
*   **Performance:** `polars` is used for heavy data transformations (e.g., `check_erp_totals.py`, `forecasting.py`).

## 5. Recent Developments (Current Context)
*   **Smart Goals:** Implemented `SmartGoal` model with `target_items`, `target_revenue`, `status`.
*   **Forecasting:** Sales forecasting endpoints (`/forecast`) using historical data.
*   **Fixes:** Resolved persistent 500 errors by aligning DB schema with models (added missing columns).
*   **Stability:** cors configuration standardized for localhost ports (3000, 3001, 3002, 8000).

## 6. Development Environment
*   **Backend:** Runs on port `8000` (`uvicorn app.main:app --reload`).
*   **Frontend:** Runs on port `3002` (`npm run dev -- -p 3002`).
*   **Database:** Local SQLite file `backend/pareto_app.db`.
