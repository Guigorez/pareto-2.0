## 2023-10-27 - [Information Leakage in Global Error Handlers]
**Vulnerability:** Fast API exception handlers (`main.py` and `auth_middleware.py`) were directly embedding `str(exc)` in JSON responses sent to clients for `SQLAlchemyError` and general exceptions.
**Learning:** Returning unfiltered exceptions in 500 error handlers can leak sensitive infrastructure details, stack traces, database schema details, and even potentially parameter values or SQL queries.
**Prevention:** Always return generic error messages to the client (e.g. "Internal Server Error" or "Database Error") and restrict detailed stack traces/exception messages to secure backend logging.
