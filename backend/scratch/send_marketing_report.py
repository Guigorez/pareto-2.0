import asyncio
from datetime import date
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report

async def main():
    print("[Guilhermina] Gerando análise do dia 23/07/2026 para a empresa 1 (AnimoShop Dev)...")
    with Session(engine) as s:
        success, msg = await dispatch_guilhermina_report(
            s,
            target_date=date(2026, 7, 23),
            company_id=1,
            to_number="557191320839-1543248630@g.us"  # ANIMO SHOP MARKETING
        )
        print(f"[Result] Success: {success} | Message: {msg}")

if __name__ == "__main__":
    asyncio.run(main())
