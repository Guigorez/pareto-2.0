import json
import logging
from typing import Union, Dict, Any

from app.modules.guilhermina.core.llm_client import GuilherminaLLMClient

logger = logging.getLogger(__name__)


async def call_guilhermina_llm(system_prompt: str, user_context: str) -> Union[str, Dict[str, Any]]:
    """
    Envia o contexto para a Guilhermina Megatron usando Gemini 3.7 Flash com fallback em cascata.
    Retorna sempre um objeto ou JSON string válido.
    """
    try:
        result_dict = await GuilherminaLLMClient.call_llm(
            system_prompt=system_prompt,
            user_prompt=user_context,
            temperature=0.15,
            max_tokens=8192,
            json_mode=True,
        )
        return json.dumps(result_dict, ensure_ascii=False)
    except Exception as e:
        logger.error(f"[AdsAgent] Erro na chamada da Guilhermina: {e}")
        fallback_error = {
            "status_conta": "Atencao",
            "analise_global": f"Aviso: Não foi possível completar a análise em tempo real ({str(e)}). Tente novamente em instantes.",
            "analise_individual": [],
        }
        return json.dumps(fallback_error, ensure_ascii=False)
