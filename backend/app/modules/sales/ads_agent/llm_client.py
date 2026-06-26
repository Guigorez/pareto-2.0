import httpx
import logging

logger = logging.getLogger(__name__)

OPENROUTER_API_KEY = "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"
OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

# Using deepseek as requested (cheap and efficient)
DEFAULT_MODEL = "deepseek/deepseek-chat"

async def call_guilhermina_llm(system_prompt: str, user_context: str) -> str:
    """
    Envia o contexto para o OpenRouter e retorna a análise da Guilhermina.
    """
    headers = {
        "Authorization": f"Bearer {OPENROUTER_API_KEY}",
        "HTTP-Referer": "https://pareto.local", # Necessário para OpenRouter
        "X-Title": "Pareto ADS Agent",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": DEFAULT_MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_context}
        ],
        "temperature": 0.2, # Baixa temperatura pois ela é estrita e fria
        "max_tokens": 4000
    }
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(OPENROUTER_URL, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"]
    except Exception as e:
        logger.error(f"Erro ao chamar OpenRouter: {e}")
        return f"Erro de comunicação com o cérebro da Guilhermina: {str(e)}"
