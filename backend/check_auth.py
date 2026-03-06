import sqlite3

conn = sqlite3.connect('../backend/pareto_app.db')
cursor = conn.cursor()
cursor.execute("SELECT id, email, name FROM user")
print("USERS:", cursor.fetchall())

cursor.execute("SELECT id, userId, password FROM account")
print("ACCOUNTS:", cursor.fetchall())
conn.close()
