# QUESTIONS & ARCHITECTURAL REVIEW

Hello! As your code reviewer and tech lead, I have conducted a thorough review of the codebase. I've broken down my questions, concerns, and suggestions into specific areas. Please review them and provide guidance on how we should address each point.

## 🔐 Security & Authentication

1. **Authentication State (Better Auth Removal):**
   - **Observation:** In `frontend/src/app/(auth)/login/page.tsx`, there's a hardcoded redirect to `/home` with the comment that authentication was temporarily removed. Similarly, `backend/app/core/auth_middleware.py` injects a mock user (`dev@animoshop.com.br`).
   - **Question:** What is the long-term plan for authentication? Should we re-introduce `better-auth`, migrate to a different provider (e.g., Auth0, NextAuth, Clerk), or is this system moving towards an internal tool where network-level security (VPN) handles access?
2. **ERP Credentials at Rest:**
   - **Observation:** The `Company` model (`backend/app/core/company.py`) stores `erp_password` as a raw string.
   - **Question:** Since these are external database credentials, shouldn't we encrypt them at rest (e.g., using `cryptography.fernet`) or use a secure vault for tenant credentials?
3. **CORS Configuration:**
   - **Observation:** In `backend/app/main.py`, `CORSMiddleware` allows `localhost` and `127.0.0.1`.
   - **Question:** How do we handle production origins? Should we move this to a `BACKEND_CORS_ORIGINS` environment variable mapped via `pydantic-settings` to avoid modifying code for different environments?
4. **Schema Injection Vulnerability:**
   - **Observation:** In `get_tenant_db_sync` (`backend/app/core/dependencies.py`), there is a raw `f"SET search_path TO {schema_name}, public"` execution.
   - **Question:** Even if `schema_name` comes from our DB, shouldn't we sanitize and validate it using a strict regex (e.g., a whitelist helper function) to prevent any potential SQL injection if the `companies` table is compromised or modified manually?

## 🏗️ Architecture & Structure

5. **Middleware Database Operations:**
   - **Observation:** `CompanyMiddleware` queries the DB on every request to resolve the `x-company-slug`. There is a note: *"HACK: Não é ideal rodar db em middleware..."*.
   - **Question:** Should we refactor this to resolve the tenant context via a FastAPI `Depends()` dependency injected into the routes? This would prevent DB connection bottlenecks in the middleware layer.
6. **Data Migrations on Startup:**
   - **Observation:** `_migrate_sale_items_from_json()` in `backend/app/core/database.py` runs every time the API starts up to migrate JSON to the `sale_items` table.
   - **Question:** Should this be moved to an Alembic migration script? Running table scans (`COUNT(*)`) on application startup could lead to long boot times as the `sales` table grows.
7. **Legacy Synchronous Database Engine:**
   - **Observation:** There are legacy sync elements (`_sync_engine`, `get_tenant_db_sync`, `get_session()`) kept for compatibility.
   - **Question:** What is the timeline or effort required to fully deprecate and remove the synchronous database dependencies and commit 100% to the asynchronous engine?

## 🚀 Performance & Scalability

8. **Heavy Operations & Caching:**
   - **Observation:** The dashboard endpoints like `/hub` (`get_home_hub`) execute multiple `COUNT` queries directly against the DB.
   - **Question:** Should we implement an in-memory or lightweight caching layer for these dashboard aggregations (with a short TTL) to ensure fast load times during peak usage?
9. **Polars & ConnectorX for ERP Sync:**
   - **Observation:** We use Polars + ConnectorX for fetching large datasets from the ERP.
   - **Question:** If the external ERP database is slow or unreachable, how do the scheduler jobs (in `scheduler.py`) handle timeouts and retries? Do we need a circuit breaker or explicit retry policies (e.g., using `tenacity`)?
10. **Scheduler `break` Logic:**
    - **Observation:** In `backend/app/core/scheduler.py`, the `async for db in get_async_session():` loop ends with a `break` block unconditionally, inside the `try-except` after looping through all companies.
    - **Question:** While this successfully fetches the first database session yielded by the generator, the use of a loop and unconditional `break` is quite unconventional. Should we refactor this to simply acquire a session once without using an `async for` loop if only one session is needed, to make the intent clearer?

## 🐛 Potential Bugs & Issues

11. **Silent Failure in Notifications Query:**
    - **Observation:** In `backend/app/modules/home/router.py`, `unread_notifications` is set to `0` inside a blanket `except Exception:` block without logging.
    - **Question:** This masks database or schema issues. Should we log this error using `structlog` to ensure we have visibility when the notification system fails?
12. **Global Exception Handler Logging:**
    - **Observation:** `global_exception_handler` and `sqlalchemy_exception_handler` in `main.py` use `print()` and `traceback.print_exc()`.
    - **Question:** Since we use `structlog` for structured JSON logging, shouldn't these handlers use `logger.error(...)` to ensure the exceptions are properly captured by observability tools (like Sentry/Datadog)?
13. **Mocked Dashboard Data:**
    - **Observation:** In `backend/app/modules/home/router.py`, `team_data["sales_today"] = 15` is mocked.
    - **Question:** Is this mock still needed? Should I replace it with the actual query from the Sales module controller?
14. **React 19 Compatibility:**
    - **Observation:** `package.json` specifies `"react": "19.0.0"`.
    - **Question:** Have we verified that our charting (`recharts`, `@nivo/*`) and DND libraries (`@dnd-kit/core`) are fully compatible with React 19's concurrent features, or are we encountering hydration/strict-mode issues?
15. **Decimal Types for Financial Data:**
    - **Observation:** We have many monetary fields in the project (margins, sales, profitability).
    - **Question:** Are all financial/monetary fields accurately mapped as `Decimal` in Python and `Numeric(12, 2)` in PostgreSQL to prevent floating-point math errors? Should I conduct an audit of SQLModel schemas?

## 🧹 Refactoring & Technical Debt

16. **Removed Code Cleanup:**
    - **Observation:** I've noticed references to deleted modules or missing logic (like "better-auth Removido" and placeholder views).
    - **Question:** Should I perform a cleanup pass to remove commented-out code, unused schemas, and legacy compatibility stubs to reduce the repository clutter?
17. **File Organization (Frontend):**
    - **Observation:** We have a mix of domain folders (`sales`, `finance`, `inventory`) in the frontend `app` directory.
    - **Question:** Is the intention to strictly co-locate components near their routes, or should shared domain components be moved to `components/modules/*` consistently?

---
Please let me know your thoughts on each point. Once you've clarified these, I will create an execution plan to start implementing the agreed improvements!