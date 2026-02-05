from typing import Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.finance.models import Transaction
from app.modules.finance.schemas import TransactionCreate


class FinanceService:
    @staticmethod
    async def create_transaction(
        session: AsyncSession, data: TransactionCreate
    ) -> Transaction:
        transaction = Transaction(**data.model_dump())
        session.add(transaction)
        await session.commit()
        await session.refresh(transaction)
        return transaction

    @staticmethod
    async def get_transactions(
        session: AsyncSession, skip: int = 0, limit: int = 100
    ) -> Sequence[Transaction]:
        stmt = (
            select(Transaction)
            .order_by(Transaction.due_date.desc())
            .offset(skip)
            .limit(limit)
        )
        result = await session.execute(stmt)
        return result.scalars().all()
