## 2026-02-25 - [Information Leakage in Exception Handlers]
**Vulnerability:** Exception handlers in `backend/app/main.py` and `backend/app/core/auth_middleware.py` were returning `str(exc)` in JSON responses, exposing potential stack traces or SQL details.
**Learning:** Default or custom exception handlers that forward the exception string to the client are a common source of information leakage, especially for database errors.
**Prevention:** Always catch exceptions and return a generic error message (e.g., "Internal Server Error") to the client. Log the full exception details server-side for debugging.
