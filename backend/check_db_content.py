import sys

from sqlmodel import Session, text

from app.core.database import engine

sys.stdout.reconfigure(encoding="utf-8")


def search_products():
    print("Searching for product names...")
    try:
        with Session(engine) as session:
            # Check DB Name
            db_name = session.execute(text("SELECT DB_NAME()")).scalar()
            print(f"Connected to Database: {db_name}")

            # Search Key Terms
            terms = ["Boxe", "Saco", "Luminária"]
            for term in terms:
                query = text(
                    f"SELECT COUNT(*) FROM dbo.MATERIAIS WITH (NOLOCK) WHERE DESCRICAO LIKE '%{term}%'"
                )
                count = session.execute(query).scalar()
                print(f"Products with '{term}': {count}")

            # List top 5 inventory items
            print("\nTop 5 Inventory Items:")
            query_top = text("""
                SELECT TOP 5 m.DESCRICAO, e.ESTOQUE 
                FROM dbo.ESTOQUE_MATERIAIS e
                JOIN dbo.MATERIAIS m ON e.MATERIAL_ID = m.CODID
                WHERE e.ESTOQUE > 0
                ORDER BY e.ESTOQUE DESC
            """)
            for row in session.execute(query_top):
                print(f"- {row.DESCRICAO}: {row.ESTOQUE}")

    except Exception as e:
        print(f"Error: {e}")


if __name__ == "__main__":
    search_products()
