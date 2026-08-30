"""Redaction helpers for data written to the audit trail and logs."""

from __future__ import annotations

import json
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Mapping
from uuid import UUID


REDACTED = "[REDACTED]"
MAX_DEPTH = 5
MAX_STRING_LENGTH = 2_000

_SENSITIVE_KEY = re.compile(
    r"(?:authorization|cookie|password|passwd|secret|token|api[_-]?key|"
    r"access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|"
    r"database[_-]?url|dsn|erp[_-]?password)",
    re.IGNORECASE,
)
_BEARER_VALUE = re.compile(r"(?i)(\bbearer\s+)[^\s,;]+")
_ASSIGNMENT_VALUE = re.compile(
    r'(?i)(\b(?:token|password|secret|api[_-]?key|authorization)\s*[:=]\s*)'
    r'''(['"]?)[^\s,;'"]+\2'''
)


def _redact_string(value: str) -> str:
    value = _BEARER_VALUE.sub(r"\1" + REDACTED, value)
    value = _ASSIGNMENT_VALUE.sub(r"\1" + REDACTED, value)
    if len(value) > MAX_STRING_LENGTH:
        return value[:MAX_STRING_LENGTH] + "…"
    return value


def sanitize_value(value: Any, *, key: str | None = None, depth: int = 0) -> Any:
    """Return a JSON-safe, bounded, recursively redacted representation."""

    if key and _SENSITIVE_KEY.search(key):
        return REDACTED
    if depth > MAX_DEPTH:
        return "[TRUNCATED]"
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, (Decimal, UUID)):
        return str(value)
    if isinstance(value, bytes):
        return f"[BYTES:{len(value)}]"
    if isinstance(value, str):
        return _redact_string(value)
    if isinstance(value, Mapping):
        return {
            str(item_key): sanitize_value(item_value, key=str(item_key), depth=depth + 1)
            for item_key, item_value in value.items()
        }
    if isinstance(value, (list, tuple, set)):
        return [sanitize_value(item, depth=depth + 1) for item in list(value)[:100]]
    return _redact_string(str(value))


def dumps_sanitized(value: Any) -> str:
    """Serialize a value after applying the audit data-safety policy."""

    return json.dumps(
        sanitize_value(value),
        ensure_ascii=False,
        separators=(",", ":"),
    )
