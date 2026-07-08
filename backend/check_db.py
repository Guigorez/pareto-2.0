import asyncio
from sqlalchemy import text
from app.core.database import async_session_factory
from app.modules.auth.models import Team, TeamCompany, TeamMember
from app.core.company import Company, UserCompany

async def main():
    async with async_session_factory() as db:
        res = await db.execute(text("SELECT id, name, email FROM \"user\""))
        users = res.fetchall()
        print('Users:')
        for u in users:
            print(u)
        
        res = await db.execute(select(UserCompany.user_id, UserCompany.company_id))
        print('UserCompanies:', res.all())

        res = await db.execute(select(TeamMember.team_id, TeamMember.user_id))
        print('TeamMembers:', res.all())

        res = await db.execute(select(UserCompany.user_id, UserCompany.company_id))
        print('UserCompanies:', res.all())

if __name__ == "__main__":
    asyncio.run(main())
