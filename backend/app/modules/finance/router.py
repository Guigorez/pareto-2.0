from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.finance.schemas import TransactionCreate, TransactionResponse
from app.modules.finance.services import FinanceService

router = APIRouter()


@router.post(
    "/transactions",
    response_model=TransactionResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_transaction(
    transaction: TransactionCreate, db: AsyncSession = Depends(get_db)
):
    return await FinanceService.create_transaction(db, transaction)


@router.get("/transactions", response_model=List[TransactionResponse])
async def get_transactions(
    skip: int = 0, limit: int = 100, db: AsyncSession = Depends(get_db)
):
    return await FinanceService.get_transactions(db, skip, limit)
