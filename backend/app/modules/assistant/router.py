"""
Assistant Router
================
POST /api/v1/assistant/ask
"""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.assistant.service import ask_assistant, generate_morning_briefing

router = APIRouter()


class Message(BaseModel):
    role: str  # "user" or "assistant"
    content: str


class AskRequest(BaseModel):
    question: str
    history: Optional[List[Message]] = []


class AskResponse(BaseModel):
    answer: str
    sql: Optional[str] = None
    data: list = []
    row_count: int = 0
    columns: list = []
    error: Optional[str] = None


@router.post("/ask", response_model=AskResponse)
async def ask(
    body: AskRequest,
    db: AsyncSession = Depends(get_async_session),
):
    """
    Receives a natural language question and returns a data-backed answer.
    The assistant translates the question to SQL, executes it safely,
    and interprets the results in Portuguese.
    """
    if not body.question.strip():
        raise HTTPException(status_code=400, detail="Pergunta não pode ser vazia.")

    history = [msg.model_dump() for msg in (body.history or [])]

    result = await ask_assistant(
        question=body.question,
        db=db,
        conversation_history=history,
    )

    return AskResponse(**result)

@router.get("/briefing")
async def get_briefing(db: AsyncSession = Depends(get_async_session)):
    """
    Retorna o resumo matinal executivo (Morning Briefing) gerado pela IA,
    com dados sobre vendas de ontem, estoque crítico e importações.
    """
    return await generate_morning_briefing(db)

