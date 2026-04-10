from datetime import date
from sqlmodel import Session
from app.core.database import _sync_engine as engine
from app.modules.sales.router import get_sales_dashboard
from fastapi import Request
from types import SimpleNamespace

def test():
    class DummyState:
        company = {"id": 1, "slug": "animoshop"}
    class DummyRequest:
        state = DummyState()
        
    with Session(engine) as session:
        today = date.today()
        # Test getting real data for company 1
        try:
            req = DummyRequest()
            res = get_sales_dashboard(request=req, start_date=today, end_date=today, session=session)
            print(res)
        except Exception as e:
            import traceback
            traceback.print_exc()

if __name__ == '__main__':
    test()
