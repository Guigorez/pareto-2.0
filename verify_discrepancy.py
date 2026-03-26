
import asyncio
import os
import sys
import sqlite3
import polars as pl
from datetime import date

# 1. Setup paths
project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import read_erp_polars
from app.core.sync_engine import _build_sales_query
from app.core.context import company_context

def get_company_local():
    db_path = os.path.join(backend_path, 'pareto_app.db')
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM companies LIMIT 1")
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def get_local_sales(company_id, target_date):
    db_path = os.path.join(backend_path, 'pareto_app.db')
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    # In SQLite, dates are often strings.
    cursor.execute("SELECT erp_order_id, issue_date, status, total_value FROM sales WHERE company_id = ?", (company_id,))
    rows = cursor.fetchall()
    conn.close()
    
    matches = []
    for r in rows:
        if target_date in str(r['issue_date']):
            matches.append(dict(r))
    return matches

async def main():
    target_date = "2026-03-25"
    print(f"\n--- DISCREPANCY ANALYSIS: {target_date} ---")

    # 1. Get Company
    company = get_company_local()
    if not company:
        print("Error: No company found.")
        return
    
    print(f"Company: {company['name']} (ID: {company['id']})")
    company_context.set(company)

    # 2. ERP Data
    q_filtered = _build_sales_query(target_date, target_date, include_cancellations=False)
    q_all = _build_sales_query(target_date, target_date, include_cancellations=True)
    
    print("Fetching from ERP...")
    erp_filtered = read_erp_polars(q_filtered)
    erp_all = read_erp_polars(q_all)
    
    print(f"ERP Approved: {len(erp_filtered)}")
    print(f"ERP All: {len(erp_all)}")

    # 3. Local Data
    local_sales = get_local_sales(company['id'], target_date)
    print(f"Local System Count: {len(local_sales)}")

    # 4. Analysis
    erp_ids_filtered = {str(x) for x in erp_filtered["erp_order_id"].to_list()} if not erp_filtered.is_empty() else set()
    local_ids = {str(x['erp_order_id']) for x in local_sales}

    print("\n--- ERP Sales Details ---")
    if not erp_filtered.is_empty():
        for row in erp_filtered.to_dicts():
            print(f"ID: {row['erp_order_id']} | Status: {row['status']} | Value: {row['total_value']} | Channel: {row['channel']}")

    print("\n--- Summary ---")
    if erp_ids_filtered == local_ids:
        print("The counts match! (IDs in both are identical)")
    else:
        missing = erp_ids_filtered - local_ids
        if missing:
            print(f"MISSING IN LOCAL (Pareto): {missing}")
        extra = local_ids - erp_ids_filtered
        if extra:
            print(f"EXTRA IN LOCAL (not in ERP approved): {extra}")

    # Check the "ghost" one (cancelled in ERP)
    erp_all_ids = {str(x) for x in erp_all["erp_order_id"].to_list()} if not erp_all.is_empty() else set()
    cancelled_ids = erp_all_ids - erp_ids_filtered
    if cancelled_ids:
        print(f"\nERP Cancelled/Filtered Orders: {cancelled_ids}")
        for oid in cancelled_ids:
            row = erp_all.filter(pl.col("erp_order_id").cast(pl.Utf8) == oid).to_dicts()[0]
            print(f"ID: {oid} | Status: {row['status']} | Value: {row['total_value']}")

if __name__ == "__main__":
    asyncio.run(main())
