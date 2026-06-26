import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'backend')))

from app.core.database import async_session_factory
from app.modules.sales.models import Sale
from sqlalchemy import select, func

async def main():
    async with async_session_factory() as session:
        # Distinct channels
        query = select(Sale.channel).distinct()
        res = await session.execute(query)
        channels = res.scalars().all()
        print("Distinct channels in Sale table:", channels)

if __name__ == '__main__':
    asyncio.run(main())
