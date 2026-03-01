## 2024-03-01 - SQL Injection in ERP Analytics Queries
**Vulnerability:** Several analytics methods in `backend/app/modules/sales/integrations/erp_repository.py` constructed raw SQL queries via f-strings and injected user-supplied parameters (like product SKUs and dates) directly into the query string before passing it to `read_erp_polars`.
**Learning:** The database interface wrapper `read_erp_polars` was not built to support parameterized execution, forcing developers to interpolate variables into the raw SQL string, creating multiple SQL injection risks when retrieving data.
**Prevention:** To prevent SQL injection when querying the ERP database via pyodbc, always use parameterized queries with `?` placeholders and pass the arguments to `read_erp_polars(query, params)` as a tuple.
