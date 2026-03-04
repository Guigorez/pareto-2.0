import sqlite3
import urllib.request
import json
conn = sqlite3.connect("backend/pareto_app.db")
c = conn.cursor()
c.execute("SELECT id FROM user WHERE email = 'test2@animoshop.com.br'")
user_id = c.fetchone()[0]

c.execute("SELECT id FROM companies WHERE slug = 'animoshop'")
company = c.fetchone()
if not company:
    print("Company animoshop not found!")
else:
    company_id = company[0]
    c.execute("INSERT OR IGNORE INTO user_companies (user_id, company_id, role, is_default) VALUES (?, ?, 'Admin', 1)", (user_id, company_id))
    conn.commit()
    print("Test2 linked to AnimoShop successfully!")
