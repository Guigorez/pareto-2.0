import sqlite3
import os

db_path = os.path.abspath(os.path.join('backend', 'pareto_app.db'))
conn = sqlite3.connect(db_path)
c = conn.cursor()

columns_to_add = [
    'date_primeiro_pagamento',
    'date_segundo_pagamento',
    'date_nacionalizacao'
]

for col in columns_to_add:
    try:
        c.execute(f"ALTER TABLE purchase_import_operation ADD COLUMN {col} DATETIME")
        print(f"Added {col}")
    except Exception as e:
        print(f"Error adding {col}: {e}")

conn.commit()
conn.close()
