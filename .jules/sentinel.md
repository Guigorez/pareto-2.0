## 2024-05-24 - SQL Injection in Assistant Service

**Vulnerability:** Use of string interpolation (f-strings) inside raw SQL queries in `backend/app/modules/assistant/service.py`.

**Learning:** Although the input string (`yesterday`) was generated safely on the server using `datetime.now()`, using string interpolation in SQL queries is a bad security practice. If this code pattern is later refactored or reused with user-provided input, it will immediately lead to a critical SQL injection vulnerability.

**Prevention:** Always use parameterized queries (e.g., `:summary_date` with a parameter dictionary passed to `execute()`) when constructing SQL queries with variables, regardless of the input's source, to enforce secure coding habits and prevent future vulnerabilities.
