"""
NLQ Assistant Service
=====================
Receives a natural language question, uses Gemini Flash to generate
a SQL SELECT query, executes it safely, then interprets the results.

All calls use the Gemini Flash Free Tier (15 req/min, 1500 req/day).
No API key billing — only requires GEMINI_API_KEY in .env
"""

import json
import re
import os
import logging
from typing import Optional

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.assistant.safety import is_safe_sql, sanitize_sql
from app.modules.assistant.prompts import (
    DB_SCHEMA,
    SQL_GENERATION_PROMPT,
    INTERPRETATION_PROMPT,
    NO_ANSWER_RESPONSE,
)

from app.core.config import settings

logger = logging.getLogger(__name__)

GEMINI_FLASH_URL = (
    "https://generativelanguage.googleapis.com/v1beta/models/"
    "gemini-2.5-flash:generateContent?key={api_key}"
)


async def _call_gemini(prompt: str) -> str:
    """Send a prompt to Gemini Flash and return the text response."""
    if not settings.GEMINI_API_KEY:
        return "GEMINI_API_KEY não configurada. Adicione ao arquivo .env"

    url = GEMINI_FLASH_URL.format(api_key=settings.GEMINI_API_KEY)
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.1,  # Low randomness for SQL generation
            "maxOutputTokens": 1024,
        },
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"].strip()
        except httpx.HTTPStatusError as e:
            logger.error(f"[Assistant] Gemini HTTP error: {e.response.status_code}")
            if e.response.status_code == 429:
                return "Limite de requisições gratuitas atingido. Tente em um minuto."
            return f"Erro na API Gemini: {e.response.status_code}"
        except Exception as e:
            logger.error(f"[Assistant] Gemini call failed: {e}")
            return f"Erro ao contatar assistente: {str(e)}"


async def ask_assistant(
    question: str,
    db: AsyncSession,
    conversation_history: Optional[list] = None,
) -> dict:
    """
    Main NLQ pipeline:
    1. Generate SQL from natural language question
    2. Validate and execute the SQL safely
    3. Interpret results in Portuguese

    Returns a dict with keys: answer, sql, data, error
    """
    # Build conversation context string
    context = ""
    if conversation_history:
        recent = conversation_history[-4:]  # Last 2 exchanges
        for msg in recent:
            role = "Usuário" if msg.get("role") == "user" else "Assistente"
            context += f"{role}: {msg.get('content', '')}\n"

    # Step 1: Generate SQL
    sql_prompt = SQL_GENERATION_PROMPT.format(
        schema=DB_SCHEMA,
        question=question,
        context=context or "Nenhuma",
    )

    raw_sql = await _call_gemini(sql_prompt)
    logger.info(f"[Assistant] Gemini raw response: {raw_sql[:300]}")

    # Handle Gemini signaling it cannot answer
    if "CANNOT_ANSWER" in raw_sql:
        return {
            "answer": NO_ANSWER_RESPONSE,
            "sql": None,
            "data": [],
            "error": None,
        }

    # Try to extract a valid SELECT from the response
    # Gemini sometimes wraps SQL in markdown or adds explanations
    cleaned = sanitize_sql(raw_sql)

    # If sanitize didn't produce a SELECT, try harder to find one
    if not cleaned.upper().startswith("SELECT"):
        # Look for SELECT anywhere in the response
        match = re.search(r'(SELECT\s.+?)(?:;|\Z)', raw_sql, re.IGNORECASE | re.DOTALL)
        if match:
            cleaned = sanitize_sql(match.group(1))

    if not cleaned.upper().startswith("SELECT"):
        logger.warning(f"[Assistant] No valid SELECT found in: {raw_sql[:200]}")
        return {
            "answer": NO_ANSWER_RESPONSE,
            "sql": None,
            "data": [],
            "error": None,
        }

    raw_sql = cleaned


    # Step 2: Sanitize and validate SQL
    sql = sanitize_sql(raw_sql)

    if not is_safe_sql(sql):
        logger.warning(f"[Assistant] Blocked unsafe SQL: {sql[:100]}")
        return {
            "answer": "Não posso executar esse tipo de operação por segurança.",
            "sql": sql,
            "data": [],
            "error": "unsafe_sql",
        }

    # Step 3: Execute the SQL
    try:
        result = await db.execute(text(sql))
        rows = result.fetchall()
        columns = list(result.keys()) if rows else []

        # Serialize rows to list of dicts
        data = [dict(zip(columns, row)) for row in rows]

        # Create preview for interpretation (limit to avoid huge prompts)
        preview_rows = data[:10]
        data_preview = json.dumps(preview_rows, ensure_ascii=False, default=str)
        
    except Exception as e:
        logger.error(f"[Assistant] SQL execution error: {e}")
        return {
            "answer": f"Erro ao executar a consulta: {str(e)}. Tente reformular a pergunta.",
            "sql": sql,
            "data": [],
            "error": str(e),
        }

    # Step 4: Interpret results
    interpretation_prompt = INTERPRETATION_PROMPT.format(
        question=question,
        sql=sql,
        row_count=len(data),
        data_preview=data_preview,
    )

    answer = await _call_gemini(interpretation_prompt)

    return {
        "answer": answer,
        "sql": sql,
        "data": data,
        "row_count": len(data),
        "columns": columns,
        "error": None,
    }
