import asyncio
import os
import sys

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), 'app')))
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app.core.database import get_async_session
from app.modules.reports.router import _load_operation_data
from app.modules.reports.xlsx_service import generate_proforma_invoice_xlsx

async def main():
    db_gen = get_async_session()
    db = await anext(db_gen)
    try:
        from sqlalchemy import text
        res = await db.execute(text("SELECT id FROM purchase_import_operation LIMIT 1"))
        op_id = res.scalar()
        if not op_id:
            print("No operations found")
            return
            
        print(f"Testing operation {op_id}")
        op, containers = await _load_operation_data(op_id, db)
        try:
            generate_proforma_invoice_xlsx(op, containers)
            print("Success!")
        except Exception as e:
            import traceback
            traceback.print_exc()
    finally:
        await db.close()

if __name__ == "__main__":
    asyncio.run(main())
