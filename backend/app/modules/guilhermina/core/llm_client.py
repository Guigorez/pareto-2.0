from typing import Any, Dict

from app.core.llm_client import BaseLLMClient

DIRECT_GEMINI_MODELS = ["gemini-2.5-flash"]
OPENROUTER_MODELS = [
    "google/gemini-3.8-flash",
    "google/gemini-3.7-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
]


class GuilherminaLLMClient(BaseLLMClient):
    """
    Unified LLM Client for Guilhermina Megatron and her specialist subagents.
    Prioritizes Gemini 3.8 Flash (OpenRouter / Direct), enforcing zero-math qualitative reasoning.
    """

    log_label = "GuilherminaLLM"
    app_title = "Pareto 2.0 Guilhermina"
    openrouter_models = OPENROUTER_MODELS
    direct_gemini_models = DIRECT_GEMINI_MODELS
    missing_key_message = (
        "Nenhuma chave de API configurada. Adicione GEMINI_API_KEY ou OPENROUTER_API_KEY no arquivo .env"
    )
    append_json_instruction_on_gemini = True

    @classmethod
    def _json_fallback_payload(cls, raw_text: str) -> Dict[str, Any]:
        return {
            "error": "json_parse_failed",
            "raw": raw_text,
            "status_conta": "Atencao",
            "analise_global": "Erro ao processar a resposta da IA. O formato retornado não foi JSON válido.",
            "analise_individual": [],
        }
