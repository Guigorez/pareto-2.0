import json
import logging
import re
from typing import Any, Dict, Optional
import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

DIRECT_GEMINI_MODELS = ["gemini-2.5-flash"]
OPENROUTER_MODELS = [
    "google/gemini-3.8-flash",
    "google/gemini-3.7-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
]


class GuilherminaLLMClient:
    """
    Unified LLM Client for Guilhermina Megatron and her specialist subagents.
    Prioritizes Gemini 3.8 Flash (OpenRouter / Direct), enforcing zero-math qualitative reasoning.
    """

    @classmethod
    async def call_llm(
        cls,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_tokens: int = 8192,
        json_mode: bool = True,
    ) -> Dict[str, Any]:
        """
        Sends the prompt to LLM and guarantees a dictionary response (if json_mode=True).
        """
        raw_text = await cls._call_raw(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=json_mode,
        )

        if not json_mode:
            return {"raw": raw_text}

        # Parse JSON
        parsed = cls._extract_json(raw_text)
        if parsed is not None:
            return parsed

        logger.error(f"[GuilherminaLLM] Failed to parse JSON. Raw output: {raw_text[:500]}")
        return {
            "error": "json_parse_failed",
            "raw": raw_text,
            "status_conta": "Atencao",
            "analise_global": "Erro ao processar a resposta da IA. O formato retornado não foi JSON válido.",
            "analise_individual": [],
        }

    @classmethod
    async def _call_raw(
        cls,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> str:
        openrouter_key = settings.OPENROUTER_API_KEY or ""
        gemini_key = settings.GEMINI_API_KEY or ""
        errors = []

        # Option 1: OpenRouter (Primary for Gemini 3.8 Flash)
        if openrouter_key:
            for model in OPENROUTER_MODELS:
                try:
                    return await cls._call_openrouter(
                        api_key=openrouter_key,
                        model=model,
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        json_mode=json_mode,
                    )
                except Exception as e:
                    errors.append(f"OpenRouter {model}: {e}")
                    logger.warning(f"[GuilherminaLLM] OpenRouter {model} failed: {e}")

        # Option 2: Direct Gemini API (Fallback)
        if gemini_key:
            for model in DIRECT_GEMINI_MODELS:
                try:
                    return await cls._call_gemini_direct(
                        api_key=gemini_key,
                        model=model,
                        system_prompt=system_prompt,
                        user_prompt=user_prompt,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        json_mode=json_mode,
                    )
                except Exception as e:
                    errors.append(f"Direct {model}: {e}")
                    logger.warning(f"[GuilherminaLLM] Direct {model} failed ({e}). Trying next fallback...")

        if not gemini_key and not openrouter_key:
            raise ValueError(
                "Nenhuma chave de API configurada. Adicione GEMINI_API_KEY ou OPENROUTER_API_KEY no arquivo .env"
            )

        raise RuntimeError(f"Falha ao comunicar com os provedores de IA: {'; '.join(errors)}")

    @classmethod
    async def _call_gemini_direct(
        cls,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> str:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        
        full_content = f"{system_prompt}\n\n---\n\n{user_prompt}"
        if json_mode:
            full_content += "\n\nIMPORTANTE: Responda APENAS com um objeto JSON válido, sem texto antes ou depois."

        payload = {
            "contents": [{"parts": [{"text": full_content}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
                "responseMimeType": "application/json" if json_mode else "text/plain",
                "thinkingConfig": {
                    "thinkingBudget": 1024
                }
            },
        }

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if not candidates:
                raise RuntimeError(f"Gemini {model} não retornou candidatos de resposta.")
            return candidates[0]["content"]["parts"][0]["text"].strip()

    @classmethod
    async def _call_openrouter(
        cls,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> str:
        headers = {
            "Authorization": f"Bearer {api_key}",
            "HTTP-Referer": "https://pareto.local",
            "X-Title": "Pareto 2.0 Guilhermina",
            "Content-Type": "application/json",
        }

        payload = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post("https://openrouter.ai/api/v1/chat/completions", headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            if "error" in data:
                raise ValueError(f"OpenRouter API error: {data['error']}")
            choices = data.get("choices")
            if not choices or not isinstance(choices, list) or len(choices) == 0:
                raise ValueError(f"OpenRouter returned empty choices: {data}")
            content = choices[0]["message"].get("content")
            if content is None:
                raise ValueError(f"OpenRouter returned message without content: {choices[0]}")
            return content.strip()

    @staticmethod
    def _extract_json(text: str) -> Optional[Dict[str, Any]]:
        """Extracts and parses JSON from text, handling markdown codeblocks or thinking tags."""
        if not text:
            return None

        # Clean markdown codeblocks
        cleaned = text.strip()
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        # Try direct parse
        try:
            return json.loads(cleaned)
        except Exception:
            pass

        # Regex find largest {...}
        try:
            match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
            if match:
                return json.loads(match.group(1))
        except Exception:
            pass

        return None
