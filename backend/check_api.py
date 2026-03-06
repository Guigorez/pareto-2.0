import urllib.request
import json

def check():
    url = "http://localhost:8000/api/v1/finance/postings"
    # we just need a valid session. I'll get one from the db or just simulate a user session
    # Actually, we can just use the db
    import sqlite3
    conn = sqlite3.connect("pareto_app.db")
    # get a session token from session table if it exists
    cursor = conn.execute("SELECT token FROM session LIMIT 1")
    row = cursor.fetchone()
    if not row:
        print("No active session found in DB")
        return
        
    token = row[0]
    # check companies
    cursor.execute("SELECT slug FROM companies LIMIT 1")
    slug = cursor.fetchone()[0]
    
    req = urllib.request.Request(url, headers={
        'Authorization': f'Bearer {token}',
        'X-Company-Slug': slug
    })
    try:
        resp = urllib.request.urlopen(req)
        data = json.loads(resp.read().decode('utf-8'))
        if len(data) > 0:
            print(f"API SUCCESS! returned {len(data)} items")
            print("First item:", data[0])
        else:
            print("API SUCCESS but returned 0 items")
    except Exception as e:
        print("API ERROR:", e)

if __name__ == "__main__":
    check()
