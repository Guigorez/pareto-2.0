import sqlite3
import csv

DB_PATH = "pareto_app.db"
CSV_PATH = "../Controle de pagamento.csv"

def analyze():
    # 1. Check max date in DB
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("SELECT MIN(due_date), MAX(due_date), COUNT(*) FROM financial_postings")
    row = cursor.fetchone()
    print(f"DB Range: {row[0]} to {row[1]} | Total rows: {row[2]}")
    conn.close()
    
    # 2. Check total rows and max date in CSV
    total_csv_rows = 0
    with open(CSV_PATH, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for r in reader:
            if r.get("Item", "").strip():
                total_csv_rows += 1
                
    print(f"CSV Total valid rows: {total_csv_rows}")

if __name__ == '__main__':
    analyze()
