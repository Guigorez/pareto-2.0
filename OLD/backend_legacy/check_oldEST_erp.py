from sqlalchemy import text
from sqlmodel import Session

from app.core.database import erp_engine


def check_erp_oldest():
    try:
        # Pega a data mínima da tabela de pedidos
        query = text("""
            SELECT MIN(DATA) as oldest_date
            FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
        """)

        with Session(erp_engine) as session:
            result = session.execute(query).mappings().first()
            if result and result["oldest_date"]:
                print(f"Oldest ERP Record: {result['oldest_date']}")

                # Agora pega os detalhes desse pedido
                detail_query = text("""
                    SELECT TOP 1 PEDIDO, DATA, STATUS, VALOR_LIQUIDO
                    FROM dbo.PEDIDO_MATERIAIS_CLIENTE WITH (NOLOCK)
                    WHERE DATA = :oldest_date
                """)
                detail = (
                    session.execute(
                        detail_query, {"oldest_date": result["oldest_date"]}
                    )
                    .mappings()
                    .first()
                )
                if detail:
                    print(
                        f"Details: Order {detail['PEDIDO']}, Status {detail['STATUS']}, Value R$ {detail['VALOR_LIQUIDO']}"
                    )
            else:
                print("No ERP records found or table inaccessible.")
    except Exception as e:
        print(f"Error querying ERP: {e}")


if __name__ == "__main__":
    check_erp_oldest()
