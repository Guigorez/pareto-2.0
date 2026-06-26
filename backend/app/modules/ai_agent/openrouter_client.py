import os
import httpx
from typing import Optional

def get_system_prompt() -> str:
    path = os.path.join(os.path.dirname(__file__), "../../../../ads_agent/system_prompt.py")
    try:
        import importlib.util
        spec = importlib.util.spec_from_file_location("system_prompt", path)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.get_guilhermina_prompt()
    except Exception as e:
        return f"Você é Guilhermina Megatron. Exiba os insights de forma analítica e fria."

class OpenRouterClient:
    def __init__(self, api_key: str = None):
        self.api_key = api_key or os.getenv("OPENROUTER_API_KEY")
        self.base_url = "https://openrouter.ai/api/v1"
        self.model = "deepseek/deepseek-chat"  # Modelo chinês altamente eficiente e com baixo custo

    async def generate_analysis(self, context_json: str) -> Optional[str]:
        if not self.api_key:
            return "❌ Erro: OPENROUTER_API_KEY não configurada no ambiente (.env)."
            
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "HTTP-Referer": "https://pareto2.0",
            "X-Title": "Pareto ERP",
            "Content-Type": "application/json"
        }
        
        messages = [
            {"role": "system", "content": get_system_prompt()},
            {"role": "user", "content": f"Aqui estão os dados da operação do dia anterior:\n\n{context_json}\n\nFaça a análise executiva conforme suas diretrizes."}
        ]
        
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.2
        }
        
        try:
            async with httpx.AsyncClient() as client:
                response = await client.post(f"{self.base_url}/chat/completions", headers=headers, json=payload, timeout=60.0)
                response.raise_for_status()
                data = response.json()
                return data["choices"][0]["message"]["content"]
        except Exception as e:
            return f"❌ Erro ao consultar OpenRouter: {str(e)}"
