"""
Nala LLM Client
===============
Dedicated LLM Client for Nala AI powered by Gemini 3.8 Flash via OpenRouter.
"""

from typing import Any, Dict

from app.core.config import settings
from app.core.llm_client import BaseLLMClient

NALA_OPENROUTER_MODELS = [
    "google/gemini-3.8-flash",
    "google/gemini-3.7-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
]


class NalaLLMClient(BaseLLMClient):
    """
    Dedicated client for Nala AI (Purchases & Import Operations).
    Uses Gemini 3.8 Flash with strict JSON formatting.
    """

    log_label = "NalaLLM"
    app_title = "Pareto 2.0 Nala AI"
    openrouter_models = NALA_OPENROUTER_MODELS
    missing_key_message = (
        "Nenhuma chave de API configurada para a Nala. Configure NALA_OPENROUTER_API_KEY no .env"
    )
    append_json_instruction_on_gemini = False

    @classmethod
    def _openrouter_api_key(cls) -> str:
        return settings.NALA_OPENROUTER_API_KEY or settings.OPENROUTER_API_KEY or ""

    @classmethod
    def _json_fallback_payload(cls, raw_text: str) -> Dict[str, Any]:
        return {
            "error": "json_parse_failed",
            "raw": raw_text,
            "headline": "Erro no processamento da resposta",
            "summary": "A IA Nala gerou uma resposta não compatível com o formato JSON esperado.",
        }
