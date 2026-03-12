import sqlite3
import pandas as pd

conn = sqlite3.connect('pareto_app.db')
df = pd.read_sql_query("SELECT * FROM financial_postings", conn)
print(f"Total postings: {len(df)}")
if len(df) > 0:
    print(df[['id', 'type', 'title', 'amount', 'due_date', 'status']].head())
conn.close()
