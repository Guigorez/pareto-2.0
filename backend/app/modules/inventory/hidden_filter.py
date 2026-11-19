"""
Central helper for hidden product filtering.

Provides a single source-of-truth set of SKUs marked as hidden,
consumed by inventory listings, analytics, ABC/XYZ, and ads services.
"""
from typing import Set

from sqlmodel import Session, select

from app.modules.inventory.models import ProductProfile


def get_hidden_skus(session: Session, company_id: int) -> Set[str]:
    """Return set of product_sku values marked as hidden."""
    rows = session.execute(
        select(ProductProfile.product_sku).where(
            ProductProfile.company_id == company_id,
            ProductProfile.is_hidden == True,  # noqa: E712
        )
    ).scalars().all()
    return {sku.strip() for sku in rows}


def get_virtual_kit_skus(session: Session, company_id: int) -> Set[str]:
    """Return set of product_sku values marked as virtual kits (no independent physical stock)."""
    rows = session.execute(
        select(ProductProfile.product_sku).where(
            ProductProfile.company_id == company_id,
            ProductProfile.is_virtual_kit == True,  # noqa: E712
        )
    ).scalars().all()
    return {sku.strip() for sku in rows if sku}


def get_non_physical_stock_skus(session: Session, company_id: int) -> Set[str]:
    """Return SKUs excluded from physical stock totals & CMV valuation (hidden or virtual kits)."""
    rows = session.execute(
        select(ProductProfile.product_sku).where(
            ProductProfile.company_id == company_id,
            (ProductProfile.is_hidden == True) | (ProductProfile.is_virtual_kit == True),  # noqa: E712
        )
    ).scalars().all()
    return {sku.strip() for sku in rows if sku}


def get_hidden_material_ids(session: Session, company_id: int) -> Set[str]:
    """
    Return set of material_id (as str) for hidden products.
    Useful for filtering Sale items where the key is material_id, not SKU.
    """
    from app.modules.inventory.models import Inventory

    hidden_skus = get_hidden_skus(session, company_id)
    if not hidden_skus:
        return set()

    rows = session.execute(
        select(Inventory.material_id).where(
            Inventory.company_id == company_id,
            Inventory.sku.in_(list(hidden_skus)),
        )
    ).scalars().all()
    return {str(mid) for mid in rows if mid is not None}
