import asyncio
from datetime import date
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report

async def main():
    company_id = 1
    target_date = date(2026, 7, 23)
    print(f"[Test Dispatch Full] Testando disparo completo com print da tela + texto para {target_date}...")
    with Session(engine) as db:
        ok, msg = await dispatch_guilhermina_report(db, target_date, company_id, to_number="557798126238")
        print("RESULTADO DO DISPARO OFICIAL:", ok, msg)

if __name__ == "__main__":
    asyncio.run(main())
