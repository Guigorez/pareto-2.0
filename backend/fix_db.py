import psycopg2
conn = psycopg2.connect('postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require')
cur = conn.cursor()
try:
    cur.execute("ALTER TABLE purchase_item_variant ADD COLUMN margin_no_difal DOUBLE PRECISION DEFAULT 0.0;")
except Exception as e:
    print(e)
    conn.rollback()

try:
    cur.execute("ALTER TABLE purchase_item_variant ADD COLUMN margin_no_difal_percent DOUBLE PRECISION DEFAULT 0.0;")
except Exception as e:
    print(e)
    conn.rollback()

conn.commit()
print("Columns added successfully")
