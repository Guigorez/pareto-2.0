"""
Product Image Cache & Indexing
==============================
Provides utilities to index and pre-load product images by SKU and inventory material ID.
"""

from typing import Any, Dict, Optional
from sqlalchemy import select
from sqlmodel import Session

from app.modules.inventory.models import ProductProfile
from app.modules.purchase.models import PurchaseItem


def register_product_image(
    *args: Any,
    overwrite: bool = False,
    sku_to_image: Optional[Dict[str, str]] = None,
    sku_to_material_id: Optional[Dict[str, str]] = None,
    **kwargs: Any,
) -> None:
    """
    Index an image by both its SKU and its inventory material ID into sku_to_image.

    Supports both calling patterns:
    1) register_product_image(sku_to_image, product_sku, image_url, sku_to_material_id, overwrite=...)
    2) register_product_image(product_sku, image_url, overwrite=..., sku_to_image=..., sku_to_material_id=...)
    """
    if len(args) >= 3 and isinstance(args[0], dict):
        mapping = args[0]
        sku_val = args[1]
        url_val = args[2]
        mat_map = args[3] if len(args) > 3 else (sku_to_material_id or kwargs.get("sku_to_material_id"))
    elif len(args) >= 2:
        sku_val = args[0]
        url_val = args[1]
        mapping = sku_to_image or kwargs.get("sku_to_image")
        mat_map = sku_to_material_id or kwargs.get("sku_to_material_id")
    else:
        return

    if mapping is None:
        return

    sku = str(sku_val or "").strip()
    image = str(url_val or "").strip()
    if not sku or not image:
        return

    keys = [sku]
    if mat_map:
        material_id = mat_map.get(sku)
        if material_id:
            keys.append(str(material_id).strip())

    for key in keys:
        if key and (overwrite or key not in mapping):
            mapping[key] = image


def load_sku_to_image_map(
    session: Session,
    company_id: int,
    sku_to_material_id: Optional[Dict[str, str]] = None,
) -> Dict[str, str]:
    """Pre-load all product images from ProductProfile and PurchaseItem into a dict."""
    sku_to_image: Dict[str, str] = {}
    try:
        profiles = session.execute(
            select(ProductProfile.product_sku, ProductProfile.image_url).where(
                ProductProfile.company_id == company_id,
                ProductProfile.image_url.is_not(None),
            )
        ).all()
        for row in profiles:
            if row.product_sku and row.image_url:
                register_product_image(
                    sku_to_image,
                    row.product_sku,
                    row.image_url,
                    sku_to_material_id,
                    overwrite=True,
                )

        purchases = session.execute(
            select(PurchaseItem.product_sku, PurchaseItem.photo_url).where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.photo_url.is_not(None),
            )
        ).all()
        for row in purchases:
            if row.product_sku and row.photo_url:
                register_product_image(
                    sku_to_image,
                    row.product_sku,
                    row.photo_url,
                    sku_to_material_id,
                    overwrite=False,
                )
    except Exception:
        pass

    return sku_to_image
