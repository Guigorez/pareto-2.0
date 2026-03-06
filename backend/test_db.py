import sqlite3
import pprint

def test():
    conn = sqlite3.connect('pareto_app.db')
    cursor = conn.cursor()
    
    # Check companies
    cursor.execute("SELECT id, name FROM companies")
    print("Companies:", cursor.fetchall())
    
    # Check postings
    cursor.execute("SELECT COUNT(*) FROM financial_postings")
    print("Count postings:", cursor.fetchone()[0])
    
    # Check top 5 postings
    cursor.execute("SELECT id, company_id, title, due_date, status FROM financial_postings LIMIT 5")
    print("Top 5 Postings:")
    for row in cursor.fetchall():
        print(row)
        
    conn.close()

if __name__ == '__main__':
    test()
