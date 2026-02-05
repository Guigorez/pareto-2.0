from sqlmodel import Session, func, select

from app.core.database import engine
from app.modules.sales.models import Sale


def check_sales_pcount():
    print("Checking local sales count...")
    with Session(engine) as session:
        # Check count
        statement = select(func.count(Sale.id))
        count = session.exec(statement).one()
        print(f"Total Sales in Local DB: {count}")

        if count > 0:
            last = session.exec(
                select(Sale).order_by(Sale.erp_order_id.desc()).limit(1)
            ).first()
            print(
                f"Latest Sale: {last.erp_order_id} - {last.issue_date} - R$ {last.total_value}"
            )


if __name__ == "__main__":
    check_sales_pcount()
