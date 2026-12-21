"""Sales Data Hub - Consolidated SKU reference data loader.

The sales, ads, goals and inventory screens all need the same reference
catalog: inventory costs, SKU-to-material mapping, tax credits, image URLs,
hidden flags and product weights.  ``SalesDataHub`` loads that catalog in two
core queries (product_profiles + inventory) and caches the result for 60s.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from sqlalchemy import select
from sqlmodel import Session

from app.core.cache import TTLCache
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.image_cache import register_product_image
from app.modules.sales.margin_engine import resolve_billed_weight_kg


SKU_BUNDLE_TTL_SECONDS = 60.0


@dataclass(frozen=True)
class SkuReferenceBundle:
    inv_costs: Dict[str, float]
    sku_to_material_id: Dict[str, str]
    tax_credits: Dict[str, float]
    sku_to_image: Dict[str, str]
    hidden_material_ids: Set[str]
    product_weights: Dict[str, float]

    # Mapping-style access keeps the bundle ergonomic for callers/tests that
    # prefer dictionary access.
    def __getitem__(self, key: str) -> Any:
        return getattr(self, key)

    def get(self, key: str, default: Any = None) -> Any:
        return getattr(self, key, default)

    def keys(self) -> Iterable[str]:
        return (
            "inv_costs",
            "sku_to_material_id",
            "tax_credits",
            "sku_to_image",
            "hidden_material_ids",
            "product_weights",
        )

    @property
    def hidden_ids(self) -> Set[str]:
        return self.hidden_material_ids


_sku_bundle_cache: TTLCache[tuple[int], SkuReferenceBundle] = TTLCache(
    maxsize=256, default_ttl=SKU_BUNDLE_TTL_SECONDS
)


def _cache_enabled() -> bool:
    if os.getenv("PYTEST_CURRENT_TEST"):
        return False
    try:
        from app.core.config import settings

        if str(settings.ENV).strip().lower() == "test":
            return False
    except Exception:
        pass
    return True


def invalidate_company(company_id: int) -> None:
    """Drop cached reference data for one company."""
    _sku_bundle_cache.delete((int(company_id),))


def _row_value(row: Any, name: str, index: int, default: Any = None) -> Any:
    if hasattr(row, name):
        return getattr(row, name)
    try:
        return row[index]
    except Exception:
        return default


def _build_bundle(
    db: Session,
    company_id: int,
    inventory_indexes: Optional[Tuple[Dict[str, float], Dict[str, str]]] = None,
) -> SkuReferenceBundle:
    profile_rows = db.execute(
        select(
            ProductProfile.product_sku,
            ProductProfile.tax_credit,
            ProductProfile.image_url,
            ProductProfile.is_hidden,
            ProductProfile.is_virtual_kit,
            ProductProfile.weight_kg,
            ProductProfile.length_cm,
            ProductProfile.width_cm,
            ProductProfile.height_cm,
        ).where(ProductProfile.company_id == company_id)
    ).all()

    profiles: List[Dict[str, Any]] = []
    for row in profile_rows:
        raw_sku = _row_value(row, "product_sku", 0)
        if not raw_sku:
            continue
        sku = str(raw_sku).strip()
        if not sku:
            continue
        profiles.append(
            {
                "sku": sku,
                "tax_credit": _row_value(row, "tax_credit", 1, 0.0),
                "image_url": _row_value(row, "image_url", 2),
                "is_hidden": bool(_row_value(row, "is_hidden", 3, False)),
                "is_virtual_kit": bool(_row_value(row, "is_virtual_kit", 4, False)),
                "weight_kg": _row_value(row, "weight_kg", 5),
                "length_cm": _row_value(row, "length_cm", 6),
                "width_cm": _row_value(row, "width_cm", 7),
                "height_cm": _row_value(row, "height_cm", 8),
            }
        )

    hidden_skus: Set[str] = {
        profile["sku"] for profile in profiles if profile["is_hidden"]
    }
    hidden_material_ids: Set[str] = set()

    if inventory_indexes is not None:
        inv_costs, sku_to_material_id = inventory_indexes
        inv_costs = dict(inv_costs)
        sku_to_material_id = dict(sku_to_material_id)
        for sku in hidden_skus:
            mat_id = sku_to_material_id.get(sku)
            if mat_id:
                hidden_material_ids.add(str(mat_id))
    else:
        inv_costs = {}
        sku_to_material_id = {}
        inv_rows = db.execute(
            select(
                Inventory.material_id,
                Inventory.sku,
                Inventory.cost_price,
            ).where(Inventory.company_id == company_id)
        ).all()
        for row in inv_rows:
            material_id = _row_value(row, "material_id", 0)
            raw_sku = _row_value(row, "sku", 1)
            cost = float(_row_value(row, "cost_price", 2, 0.0) or 0.0)
            if material_id:
                inv_costs[str(material_id)] = cost
            if raw_sku:
                sku = str(raw_sku).strip()
                if sku:
                    inv_costs[sku] = cost
                    if material_id:
                        sku_to_material_id[sku] = str(material_id)
                        if sku in hidden_skus:
                            hidden_material_ids.add(str(material_id))

    sku_to_image: Dict[str, str] = {}
    for profile in profiles:
        if profile["image_url"]:
            register_product_image(
                sku_to_image,
                profile["sku"],
                profile["image_url"],
                sku_to_material_id,
                overwrite=True,
            )

    # Purchase photos remain a fallback when no profile image exists.
    try:
        from app.modules.purchase.models import PurchaseItem

        purchase_rows = db.execute(
            select(PurchaseItem.product_sku, PurchaseItem.photo_url).where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.photo_url.is_not(None),
            )
        ).all()
        for row in purchase_rows:
            raw_sku = _row_value(row, "product_sku", 0)
            photo_url = _row_value(row, "photo_url", 1)
            if raw_sku and photo_url:
                register_product_image(
                    sku_to_image,
                    raw_sku,
                    photo_url,
                    sku_to_material_id,
                    overwrite=False,
                )
    except Exception:
        pass

    tax_credits: Dict[str, float] = {}
    product_weights: Dict[str, float] = {}
    for profile in profiles:
        sku = profile["sku"]
        value = float(profile["tax_credit"] or 0.0)
        tax_credits[sku] = value
        mat_id = sku_to_material_id.get(sku)
        if mat_id:
            tax_credits[mat_id] = value

        billed = resolve_billed_weight_kg(
            profile["weight_kg"],
            profile["length_cm"],
            profile["width_cm"],
            profile["height_cm"],
        )
        if billed is not None and billed > 0:
            product_weights[sku] = billed
            if mat_id:
                product_weights[mat_id] = billed

    return SkuReferenceBundle(
        inv_costs=inv_costs,
        sku_to_material_id=sku_to_material_id,
        tax_credits=tax_credits,
        sku_to_image=sku_to_image,
        hidden_material_ids=hidden_material_ids,
        product_weights=product_weights,
    )


def load_sku_reference_bundle(
    db: Session,
    company_id: int,
    inventory_indexes: Optional[Tuple[Dict[str, float], Dict[str, str]]] = None,
) -> SkuReferenceBundle:
    """Load/cached SKU catalog with one product_profiles and one inventory query."""
    cache_key = (int(company_id),)
    if _cache_enabled():
        cached = _sku_bundle_cache.get(cache_key)
        if cached is not None:
            return cached

    bundle = _build_bundle(db, company_id, inventory_indexes=inventory_indexes)
    if _cache_enabled():
        _sku_bundle_cache.set(cache_key, bundle, ttl=SKU_BUNDLE_TTL_SECONDS)
    return bundle


class SalesDataHub:
    """Shared facade for consolidated SKU reference data loading and caching."""

    TTL_SECONDS = SKU_BUNDLE_TTL_SECONDS
    cache = _sku_bundle_cache

    @staticmethod
    def load_sku_reference_bundle(
        db: Session,
        company_id: int,
        inventory_indexes: Optional[Tuple[Dict[str, float], Dict[str, str]]] = None,
    ) -> SkuReferenceBundle:
        return load_sku_reference_bundle(
            db,
            company_id,
            inventory_indexes=inventory_indexes,
        )

    @staticmethod
    def invalidate_company(company_id: int) -> None:
        invalidate_company(company_id)


__all__ = [
    "SalesDataHub",
    "SkuReferenceBundle",
    "invalidate_company",
    "load_sku_reference_bundle",
]
