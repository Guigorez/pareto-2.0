from sqlalchemy import text

from app.core.database import engine


def create_table_raw():
    print("Creating table 'dbo.sales' via Raw SQL (Autocommit)...")
    sql = """
        CREATE TABLE dbo.sales (
            id INT IDENTITY(1,1) PRIMARY KEY,
            erp_order_id INT NOT NULL UNIQUE,
            issue_date DATE NOT NULL,
            total_value FLOAT NOT NULL,
            channel NVARCHAR(255) NOT NULL,
            status NVARCHAR(255) NOT NULL,
            items NVARCHAR(MAX) NOT NULL,
            sync_at DATE NULL
        );
    """
    try:
        # Use simple connect() and set autocommit
        conn = engine.connect()
        conn = conn.execution_options(isolation_level="AUTOCOMMIT")
        try:
            conn.execute(text(sql))
            print("Table 'dbo.sales' created successfully.")
        except Exception as e:
            if "There is already an object named 'sales'" in str(e):
                print("Table already exists.")
            else:
                raise e
        finally:
            conn.close()
    except Exception as e:
        print(f"Error: {e}")
        import traceback

        traceback.print_exc()


if __name__ == "__main__":
    create_table_raw()
