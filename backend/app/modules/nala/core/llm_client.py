"""
Nala LLM Client
===============
Dedicated LLM Client for Nala AI powered by Gemini 3.8 Flash via OpenRouter.
"""

import json
import logging
import re
from typing import Any, Dict, Optional
import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

NALA_OPENROUTER_MODELS = [
    "google/gemini-3.8-flash",
    "google/gemini-3.7-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
]


class NalaLLMClient:
    """
    Dedicated client for Nala AI (Purchases & Import Operations).
    Uses Gemini 3.8 Flash with strict JSON formatting.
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
        Sends the procurement prompt to Gemini 3.8 Flash and returns a verified JSON dictionary.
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

        parsed = cls._extract_json(raw_text)
        if parsed is not None:
            return parsed

        logger.error(f"[NalaLLM] Failed to parse JSON. Raw output: {raw_text[:500]}")
        return {
            "error": "json_parse_failed",
            "raw": raw_text,
            "headline": "Erro no processamento da resposta",
            "summary": "A IA Nala gerou uma resposta não compatível com o formato JSON esperado.",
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
        api_key = settings.NALA_OPENROUTER_API_KEY or settings.OPENROUTER_API_KEY or ""
        if not api_key:
            # Fallback to direct Gemini key if configured
            gemini_direct_key = settings.GEMINI_API_KEY or ""
            if gemini_direct_key:
                return await cls._call_gemini_direct(
                    api_key=gemini_direct_key,
                    model="gemini-2.5-flash",
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    json_mode=json_mode,
                )
            raise ValueError("Nenhuma chave de API configurada para a Nala. Configure NALA_OPENROUTER_API_KEY no .env")

        headers = {
            "Authorization": f"Bearer {api_key}",
            "HTTP-Referer": "https://pareto.local",
            "X-Title": "Pareto 2.0 Nala AI",
            "Content-Type": "application/json",
        }

        errors = []
        for model in NALA_OPENROUTER_MODELS:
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

            try:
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
            except Exception as e:
                errors.append(f"OpenRouter {model}: {e}")
                logger.warning(f"[NalaLLM] Model {model} failed ({e}). Trying next fallback...")

        raise RuntimeError(f"[NalaLLM] Todos os modelos falharam: {'; '.join(errors)}")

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
                raise ValueError("Nenhum candidato retornado pelo Gemini")
            return candidates[0]["content"]["parts"][0]["text"].strip()

    @staticmethod
    def _extract_json(text: str) -> Optional[Dict[str, Any]]:
        """Extracts and parses JSON from text, handling codeblocks and thinking tags."""
        if not text:
            return None

        cleaned = text.strip()
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

        # Regex fallback
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass

        return None
