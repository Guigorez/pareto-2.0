## 2025-02-18 - SQL Injection in Analytics Engine
**Vulnerability:** Found SQL injection vulnerability in `get_product_channel_performance` where user input (SKU) was directly interpolated into SQL strings using f-strings before being passed to `read_erp_polars`.
**Learning:** The custom `read_erp_polars` function wrapper around `pyodbc` did not originally support parameterized queries, leading developers to use dangerous string formatting.
**Prevention:** Modified `read_erp_polars` to accept an optional `params` tuple and pass it to `cursor.execute`. All future queries using this function must use `?` placeholders for user input.
