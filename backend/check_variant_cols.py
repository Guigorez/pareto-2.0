import psycopg2
conn = psycopg2.connect('postgresql://neondb_owner:npg_Wqn8dxvUE1YS@ep-proud-truth-adtjagbl-pooler.c-2.us-east-1.aws.neon.tech/neondb?sslmode=require')
cur = conn.cursor()
cur.execute("SELECT column_name FROM information_schema.columns WHERE table_name='purchase_item_variant';")
for row in cur.fetchall():
    print(row[0])
