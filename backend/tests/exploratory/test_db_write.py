import asyncio
from sqlalchemy.ext.asyncio import create_async_engine
from sqlmodel import SQLModel, Field, create_engine, Session

class TestTable(SQLModel, table=True):
    id: int = Field(default=None, primary_key=True)
    name: str

async def test_write():
    engine = create_async_engine("sqlite+aiosqlite:///pareto_app.db")
    async with engine.begin() as conn:
        await conn.run_sync(SQLModel.metadata.create_all)
    
    print("Writing to DB...")
    from sqlalchemy.ext.asyncio import async_sessionmaker, AsyncSession
    async_session = async_sessionmaker(engine, class_=AsyncSession)
    
    async with async_session() as session:
        session.add(TestTable(name="test"))
        await session.commit()
    print("Write successful!")

if __name__ == "__main__":
    try:
        asyncio.run(test_write())
    except Exception as e:
        print(f"Error writing to DB: {e}")
