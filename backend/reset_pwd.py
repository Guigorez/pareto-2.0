import bcrypt
import sqlite3

pwd = bcrypt.hashpw(b'123456', bcrypt.gensalt()).decode()
conn = sqlite3.connect('pareto_app.db')
c = conn.cursor()
c.execute("UPDATE account SET password=? WHERE userId=(SELECT id FROM user WHERE email='admin@animoshop.com.br')", (pwd,))
conn.commit()
print('Password reset done.')
