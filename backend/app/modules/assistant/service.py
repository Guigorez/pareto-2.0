"""
NLQ Assistant Service
=====================
Receives a natural language question, uses Gemini Flash to generate
a SQL SELECT query, executes it safely, then interprets the results.

All calls use the Gemini Flash Free Tier (15 req/min, 1500 req/day).
No API key billing — only requires GEMINI_API_KEY in .env
"""

import json
import logging
import re
from datetime import datetime, timedelta
from typing import Optional

import httpx
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.modules.assistant.prompts import (
    DB_SCHEMA,
    INTERPRETATION_PROMPT,
    MORNING_BRIEFING_PROMPT,
    NO_ANSWER_RESPONSE,
    SQL_GENERATION_PROMPT,
    SYSTEM_PERSONA,
)
from app.modules.assistant.safety import is_safe_sql, sanitize_sql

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
        recent = conversation_history[-8:]  # Last 4 exchanges
        for msg in recent:
            role = "Usuário" if msg.get("role") == "user" else "Assistente"
            context += f"{role}: {msg.get('content', '')}\n"

    # Step 1: Generate SQL
    sql_prompt = SQL_GENERATION_PROMPT.format(
        persona=SYSTEM_PERSONA,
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
        persona=SYSTEM_PERSONA,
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

async def generate_morning_briefing(db: AsyncSession) -> dict:
    """
    Fetches real data for yesterday's sales, current stockouts,
    and active imports, then asks Gemini to write an executive summary.
    """
    try:
        # Get sales data from yesterday
        yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
        sales_result = await db.execute(
            text("SELECT * FROM daily_summary WHERE summary_date = :summary_date"),
            {"summary_date": yesterday}
        )
        sales_row = sales_result.fetchone()
        
        if sales_row:
            cols = list(sales_result.keys())
            sales_data = dict(zip(cols, sales_row))
        else:
            sales_data = []

        # Get stockout data (products with zero or negative available stock)
        stock_result = await db.execute(text(
            "SELECT product_name, quantity, reserved FROM inventory "
            "WHERE quantity - reserved <= 0 LIMIT 10"
        ))
        stock_rows = stock_result.fetchall()
        stock_cols = list(stock_result.keys()) if stock_rows else []
        stockout_data = [dict(zip(stock_cols, row)) for row in stock_rows]

        # Get active import data
        import_result = await db.execute(text(
            "SELECT name, status, description FROM purchase_import_operation "
            "WHERE status IN ('planning', 'active') LIMIT 10"
        ))
        import_rows = import_result.fetchall()
        import_cols = list(import_result.keys()) if import_rows else []
        import_data = [dict(zip(import_cols, row)) for row in import_rows]

        prompt = MORNING_BRIEFING_PROMPT.format(
            persona=SYSTEM_PERSONA,
            sales_data=json.dumps(sales_data, ensure_ascii=False, default=str),
            stockout_data=json.dumps(stockout_data, ensure_ascii=False, default=str),
            import_data=json.dumps(import_data, ensure_ascii=False, default=str)
        )

        answer = await _call_gemini(prompt)

        sales_yesterday = float(sales_data.get("total_revenue", 0)) if sales_data else 0

        return {
            "briefing": answer,
            "metrics": {
                "sales_yesterday": sales_yesterday,
                "stockout_count": len(stockout_data),
                "active_imports": len(import_data)
            },
            "generated_at": datetime.now().isoformat()
        }
    except Exception as e:
        logger.error(f"[Assistant] Error generating morning briefing: {e}")
        return {
            "briefing": "Não consegui gerar o resumo matinal devido a um erro interno. Sigo à disposição para dúvidas.",
            "metrics": {
                "sales_yesterday": 0,
                "stockout_count": 0,
                "active_imports": 0
            },
            "generated_at": datetime.now().isoformat(),
            "error": str(e)
        }
