
import sqlite3
import os

db_path = os.path.join('backend', 'pareto_app.db')
if not os.path.exists(db_path):
    print(f"Database not found at {db_path}")
    exit(1)

conn = sqlite3.connect(db_path)
cursor = conn.cursor()

print("Listing all users from 'users' table:")
try:
    cursor.execute("SELECT id, email, name FROM users")
    users = cursor.fetchall()
    for u in users:
        print(f"ID: {u[0]} | Email: {u[1]} | Name: {u[2]}")
    if not users:
        print("No users found in 'users' table.")
except Exception as e:
    print(f"Error querying 'users' table: {e}")

print("\nListing all users from 'user' table (if exists):")
try:
    cursor.execute("SELECT id, email, name FROM user")
    user_singular = cursor.fetchall()
    for u in user_singular:
        print(f"ID: {u[0]} | Email: {u[1]} | Name: {u[2]}")
    if not user_singular:
        print("No users found in 'user' table.")
except Exception as e:
    print(f"Table 'user' does not exist or error: {e}")

conn.close()
