import asyncio
from sqlalchemy import text, select
from app.core.database import async_session_factory
from app.core.company import UserCompany, Company

async def main():
    async with async_session_factory() as db:
        # Get all users
        res = await db.execute(text("SELECT id FROM \"user\""))
        users = res.fetchall()
        
        # Get all companies
        res = await db.execute(select(Company.id))
        companies = res.scalars().all()
        
        # Get existing UserCompany links
        res = await db.execute(select(UserCompany.user_id, UserCompany.company_id))
        existing_links = set(res.all())
        
        added_count = 0
        for u in users:
            user_id = u[0]
            for company_id in companies:
                if (user_id, company_id) not in existing_links:
                    # Create new link
                    # is_default=True for the first one if we want, but let's just use default=False except maybe for novoon?
                    # we will just add them
                    new_link = UserCompany(user_id=user_id, company_id=company_id, role="admin", is_default=(company_id==2))
                    db.add(new_link)
                    added_count += 1
        
        await db.commit()
        print(f"Added {added_count} new UserCompany links.")

if __name__ == "__main__":
    asyncio.run(main())
