"""Shared asynchronous LLM client with OpenRouter and Gemini Direct cascade."""

from __future__ import annotations

import json
import re
from typing import Any, ClassVar, Dict, Optional, Sequence

import structlog

from app.core.config import settings
from app.core.http_client import get_http_client

log = structlog.get_logger("core.llm_client")

DEFAULT_OPENROUTER_MODELS: tuple[str, ...] = (
    "google/gemini-3.8-flash",
    "google/gemini-3.7-flash",
    "google/gemini-2.5-flash",
    "openai/gpt-4o-mini",
)
DEFAULT_DIRECT_GEMINI_MODELS: tuple[str, ...] = ("gemini-2.5-flash",)


class BaseLLMClient:
    """Reusable OpenRouter + Direct Gemini client backed by the shared httpx pool."""

    log_label: ClassVar[str] = "ParetoLLM"
    app_title: ClassVar[str] = "Pareto 2.0 AI"
    openrouter_models: ClassVar[Sequence[str]] = DEFAULT_OPENROUTER_MODELS
    direct_gemini_models: ClassVar[Sequence[str]] = DEFAULT_DIRECT_GEMINI_MODELS
    missing_key_message: ClassVar[str] = (
        "Nenhuma chave de API configurada. Adicione GEMINI_API_KEY ou OPENROUTER_API_KEY no arquivo .env"
    )
    append_json_instruction_on_gemini: ClassVar[bool] = True

    @classmethod
    def _openrouter_api_key(cls) -> str:
        return settings.OPENROUTER_API_KEY or ""

    @classmethod
    def _gemini_api_key(cls) -> str:
        return settings.GEMINI_API_KEY or ""

    @classmethod
    def _json_fallback_payload(cls, raw_text: str) -> Dict[str, Any]:
        return {
            "error": "json_parse_failed",
            "raw": raw_text,
        }

    @classmethod
    async def call_llm(
        cls,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_tokens: int = 8192,
        json_mode: bool = True,
    ) -> Dict[str, Any]:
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

        log.error("llm.json_parse_failed", client=cls.log_label, raw_preview=raw_text[:500])
        return cls._json_fallback_payload(raw_text)

    @classmethod
    async def _call_raw(
        cls,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> str:
        openrouter_key = cls._openrouter_api_key()
        gemini_key = cls._gemini_api_key()
        errors: list[str] = []

        if openrouter_key:
            for model in cls.openrouter_models:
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
                except Exception as exc:
                    errors.append(f"OpenRouter {model}: {exc}")
                    log.warning("llm.openrouter_fallback", client=cls.log_label, model=model, error=str(exc))

        if gemini_key:
            for model in cls.direct_gemini_models:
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
                except Exception as exc:
                    errors.append(f"Direct {model}: {exc}")
                    log.warning("llm.gemini_direct_fallback", client=cls.log_label, model=model, error=str(exc))

        if not gemini_key and not openrouter_key:
            raise ValueError(cls.missing_key_message)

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
        if json_mode and cls.append_json_instruction_on_gemini:
            full_content += "\n\nIMPORTANTE: Responda APENAS com um objeto JSON válido, sem texto antes ou depois."

        payload = {
            "contents": [{"parts": [{"text": full_content}]}],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
                "responseMimeType": "application/json" if json_mode else "text/plain",
                "thinkingConfig": {"thinkingBudget": 1024},
            },
        }

        data = await cls._post_with_retry(url, json_payload=payload)
        candidates = data.get("candidates", [])
        if not candidates:
            raise RuntimeError(f"Gemini {model} não retornou candidatos de resposta.")
        return candidates[0]["content"]["parts"][0]["text"].strip()

    @classmethod
    async def _post_with_retry(
        cls,
        url: str,
        *,
        json_payload: Dict[str, Any],
        headers: Optional[Dict[str, str]] = None,
        max_attempts: int = 2,
    ) -> Dict[str, Any]:
        import asyncio
        import httpx

        client = get_http_client()
        last_exc: Optional[Exception] = None
        for attempt in range(max_attempts):
            try:
                resp = await client.post(url, headers=headers, json=json_payload, timeout=60.0)
                if resp.status_code in (429, 500, 502, 503, 504) and attempt + 1 < max_attempts:
                    await asyncio.sleep(0.6 * (2 ** attempt))
                    continue
                resp.raise_for_status()
                return resp.json()
            except (httpx.TimeoutException, httpx.ConnectError) as exc:
                last_exc = exc
                if attempt + 1 < max_attempts:
                    await asyncio.sleep(0.6 * (2 ** attempt))
                    continue
                raise
        raise last_exc or RuntimeError("Falha ao comunicar com provedor LLM.")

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
            "X-Title": cls.app_title,
            "Content-Type": "application/json",
        }
        payload: Dict[str, Any] = {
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

        data = await cls._post_with_retry(
            "https://openrouter.ai/api/v1/chat/completions",
            headers=headers,
            json_payload=payload,
        )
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
        """Extract and parse JSON from text, handling markdown codeblocks or thinking tags."""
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
        except Exception:
            pass

        try:
            match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
            if match:
                return json.loads(match.group(1))
        except Exception:
            pass

        return None
