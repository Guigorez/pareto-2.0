from app.core.database import engine
from sqlalchemy import text
import sys

def debug_conn():
    print("Testing connection...")
    try:
        with engine.connect() as conn:
            res = conn.execute(text("SELECT 1")).scalar()
            print(f"Connection Successful! Result: {res}")
    except Exception as e:
        print(f"Connection Failed: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    debug_conn()
