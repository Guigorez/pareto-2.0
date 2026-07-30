import asyncio
from datetime import date
from sqlmodel import Session
from app.core.database import engine
from app.modules.sales.ads_agent.whatsapp_dispatch import dispatch_guilhermina_report

async def main():
    company_id = 2  # Novoon
    target_date = date(2026, 7, 29)
    print(f"[Test Novoon Print] Gerando print REAL da tela da empresa Novoon para {target_date}...")
    with Session(engine) as db:
        ok, msg = await dispatch_guilhermina_report(db, target_date, company_id)
        print("RESULTADO DISPARO NOVOON:", ok, msg)

if __name__ == "__main__":
    asyncio.run(main())
