import json
import re
from typing import Any


EXCLUDED_PRODUCT_RE = re.compile(r"air\s*fryer|fritadeira", re.IGNORECASE)


def is_animoshop_company(company: dict[str, Any] | None) -> bool:
    if not company:
        return False
    slug = str(company.get("slug") or "").lower().replace("-", "").replace("_", "")
    name = str(company.get("name") or "").lower()
    trading_name = str(company.get("trading_name") or "").lower()
    return slug == "animoshop" or "animo" in name or "animo" in trading_name


def is_excluded_product_name(name: str) -> bool:
    return bool(EXCLUDED_PRODUCT_RE.search(str(name or "")))


def parse_items(raw_items: Any) -> list[dict[str, Any]]:
    if raw_items is None:
        return []
    if isinstance(raw_items, list):
        return raw_items
    if isinstance(raw_items, str):
        try:
            parsed = json.loads(raw_items)
            return parsed if isinstance(parsed, list) else []
        except Exception:
            return []
    return []


def filter_items_excluding_products(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [item for item in items if not is_excluded_product_name(item.get("name", ""))]

