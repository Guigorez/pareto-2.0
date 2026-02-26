# Sentinel's Journal 🛡️

## 2025-02-27 - Information Leakage in Exception Handlers
**Vulnerability:** Exception handlers in `main.py` and `auth_middleware.py` were returning `str(exc)` in the response body for 500 errors.
**Learning:** This exposed sensitive internal details (e.g., database connection strings, query structure) to the client, which could aid attackers.
**Prevention:** Always return generic error messages (e.g., "Internal Server Error") to the client for 500 status codes. Log the full exception details server-side for debugging.
