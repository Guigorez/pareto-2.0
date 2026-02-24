## 2026-02-24 - Exception Information Leakage
**Vulnerability:** Application was returning full exception strings (`str(exc)`) to the client in HTTP 500 responses.
**Learning:** Default exception handlers often leak internal details. Always use generic error messages for the client while logging details on the server.
**Prevention:** Override default exception handlers and middleware to catch all exceptions and return a sanitized response.
