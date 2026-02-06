from sqlmodel import Session, select

from app.core.database import engine
from app.modules.sales.models import Sale


def check_local():
    with Session(engine) as session:
        sale = session.exec(select(Sale).order_by(Sale.issue_date.asc())).first()
        if sale:
            print(f"Oldest Local: Order {sale.erp_order_id}, Date {sale.issue_date}")
        else:
            print("No local sales.")


if __name__ == "__main__":
    check_local()
