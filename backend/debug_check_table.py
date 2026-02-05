from sqlalchemy import text

from app.core.database import engine


def check_table():
    print("Checking if 'sales' table exists...")
    sql = "SELECT count(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'sales'"
    try:
        with engine.connect() as conn:
            exists = conn.execute(text(sql)).scalar()
            print(f"Table exists code: {exists}")
            if exists:
                print("Table EXISTS!")
            else:
                print("Table does NOT exist.")
    except Exception as e:
        print(f"Error: {e}")


if __name__ == "__main__":
    check_table()
