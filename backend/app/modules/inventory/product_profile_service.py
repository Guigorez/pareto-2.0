from typing import Dict, List, Optional

from pydantic import BaseModel
from sqlalchemy import func
from sqlmodel import Session, select

from app.core.time import utcnow
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.inventory.schemas import (
    ProductProfileCatalogItem,
    ProductProfileUpsert,
    ProductWeightBatchItem,
)
from app.modules.purchase.models import PurchaseItem
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem


class BulkVisibilityPayload(BaseModel):
    skus: List[str]
    is_hidden: bool


class ProductProfileService:
    @staticmethod
    def inventory_item_query(company_id: int, sku: str):
        exact_sku = func.trim(Inventory.sku) == sku
        query = select(Inventory).where(Inventory.company_id == company_id)
        numeric_sku = sku.lstrip("0") or "0"
        material_id = int(numeric_sku) if len(numeric_sku) <= 10 and numeric_sku.isdecimal() else None
        if material_id is not None and material_id <= 2_147_483_647:
            return query.where(exact_sku | (Inventory.material_id == material_id)).order_by(
                exact_sku.desc().nulls_last(), Inventory.material_id,
            )
        return query.where(exact_sku).order_by(Inventory.material_id)

    @staticmethod
    def list_catalog(
        session: Session,
        company_id: int,
        search: Optional[str] = None,
        limit: int = 300,
        include_hidden: bool = False,
    ) -> List[ProductProfileCatalogItem]:
        inventory_rows = session.execute(
            select(Inventory)
            .where(Inventory.company_id == company_id)
            .order_by(Inventory.product_name.asc())
        ).scalars().all()

        profiles = session.execute(
            select(ProductProfile).where(ProductProfile.company_id == company_id)
        ).scalars().all()
        groups = session.execute(
            select(AdsProductGroup).where(
                AdsProductGroup.company_id == company_id,
                AdsProductGroup.status == "active",
            )
        ).scalars().all()
        group_items = session.execute(
            select(AdsProductGroupItem).where(AdsProductGroupItem.company_id == company_id)
        ).scalars().all()

        # Fallback de dimensões e pesos do Catálogo de Compras (PurchaseItem)
        purchase_items = session.execute(
            select(PurchaseItem)
            .where(PurchaseItem.company_id == company_id)
            .where(PurchaseItem.product_sku.isnot(None))
            .order_by(PurchaseItem.id.desc())
        ).scalars().all()

        purchase_specs_by_sku: Dict[str, dict] = {}
        for p_item in purchase_items:
            sku_key = (p_item.product_sku or "").strip()
            if not sku_key or sku_key in purchase_specs_by_sku:
                continue
            qty_ctn = max(1, p_item.quantity_per_carton or 1)
            wt_kg = None
            if p_item.carton_gross_weight and p_item.carton_gross_weight > 0:
                wt_kg = round(float(p_item.carton_gross_weight) / qty_ctn, 3)
            elif p_item.unit_gross_weight and p_item.unit_gross_weight > 0:
                wt_val = float(p_item.unit_gross_weight)
                wt_kg = round(wt_val / 1000.0 if wt_val > 50 else wt_val, 3)

            l_cm = float(p_item.carton_length) if p_item.carton_length and p_item.carton_length > 0 else None
            w_cm = float(p_item.carton_width) if p_item.carton_width and p_item.carton_width > 0 else None
            h_cm = round(float(p_item.carton_height) / qty_ctn, 2) if p_item.carton_height and p_item.carton_height > 0 else None

            if wt_kg or l_cm or w_cm or h_cm:
                purchase_specs_by_sku[sku_key] = {
                    "weight_kg": wt_kg,
                    "length_cm": l_cm,
                    "width_cm": w_cm,
                    "height_cm": h_cm,
                }

        profiles_by_sku = {profile.product_sku.strip(): profile for profile in profiles}
        groups_by_id = {group.id: group for group in groups if group.id is not None}
        group_by_sku = {
            item.product_sku.strip(): groups_by_id.get(item.group_id)
            for item in group_items
            if item.product_sku
        }

        search_term = (search or "").strip().lower()
        catalog: List[ProductProfileCatalogItem] = []
        for row in inventory_rows:
            sku = (row.sku or "").strip()
            if not sku:
                continue

            profile = profiles_by_sku.get(sku)
            is_hidden = profile.is_hidden if profile else False

            # Filter hidden products unless explicitly requested
            if not include_hidden and is_hidden:
                continue

            group = group_by_sku.get(sku)
            erp_name = row.product_name.strip()
            display_name = profile.display_name if profile and profile.display_name else None

            if search_term:
                haystacks = [
                    sku.lower(),
                    str(row.material_id).lower() if row.material_id else "",
                    erp_name.lower(),
                    (display_name or "").lower(),
                    ((group.name if group else "") or "").lower(),
                ]
                if not any(search_term in value for value in haystacks if value):
                    continue

            p_spec = purchase_specs_by_sku.get(sku, {})
            eff_weight = profile.weight_kg if (profile and profile.weight_kg is not None and profile.weight_kg > 0) else p_spec.get("weight_kg")
            eff_height = profile.height_cm if (profile and profile.height_cm is not None and profile.height_cm > 0) else p_spec.get("height_cm")
            eff_width = profile.width_cm if (profile and profile.width_cm is not None and profile.width_cm > 0) else p_spec.get("width_cm")
            eff_length = profile.length_cm if (profile and profile.length_cm is not None and profile.length_cm > 0) else p_spec.get("length_cm")

            catalog.append(
                ProductProfileCatalogItem(
                    product_sku=sku,
                    erp_name=erp_name,
                    display_name=display_name,
                    image_url=profile.image_url if profile else None,
                    weight_kg=eff_weight,
                    height_cm=eff_height,
                    width_cm=eff_width,
                    length_cm=eff_length,
                    storage_cost_m2=profile.storage_cost_m2 if profile else None,
                    units_per_pallet=profile.units_per_pallet if profile else None,
                    supplier_name=profile.supplier_name if profile else None,
                    supplier_moq=profile.supplier_moq if profile else None,
                    supplier_lead_time=profile.supplier_lead_time if profile else None,
                    ncm=profile.ncm if profile else None,
                    ean=profile.ean if (profile and profile.ean) else (row.barcode if row.barcode else None),
                    qc_score=profile.qc_score if profile else None,
                    qc_problems=profile.qc_problems if profile else None,
                    notes=profile.notes if profile else None,
                    is_hidden=is_hidden,
                    is_virtual_kit=profile.is_virtual_kit if profile else False,
                    quantity=row.quantity,
                    reserved=row.reserved,
                    cost_price=profile.cost_price if profile and profile.cost_price is not None else row.cost_price,
                    shopee_product_id=profile.shopee_product_id if profile else None,
                    tiktok_product_id=profile.tiktok_product_id if profile else None,
                    ml_product_id=profile.ml_product_id if profile else None,
                    tax_credit=profile.tax_credit if profile else 0.0,
                    product_group_id=group.id if group else None,
                    product_group_name=group.name if group else None,
                    product_group_code=group.code if group else None,
                    tags=profile.tags if profile else "[]",
                )
            )

            if len(catalog) >= limit:
                break

        return catalog

    @staticmethod
    def get_product_detail(session: Session, company_id: int, product_sku: str) -> Optional[ProductProfileCatalogItem]:
        clean_sku = product_sku.strip()
        
        # 1. Search Inventory item by sku or material_id
        inv_row = session.execute(ProductProfileService.inventory_item_query(company_id, clean_sku)).scalars().first()
        
        # 2. Search ProductProfile by sku
        actual_sku = inv_row.sku.strip() if (inv_row and inv_row.sku) else clean_sku
        profile = session.execute(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku) == actual_sku,
            )
        ).scalar_one_or_none()
        
        if not inv_row and not profile:
            return None
            
        # 3. Product Group
        group_item = session.execute(
            select(AdsProductGroupItem).where(
                AdsProductGroupItem.company_id == company_id,
                func.trim(AdsProductGroupItem.product_sku) == actual_sku,
            )
        ).scalars().first()
        
        group = None
        if group_item:
            group = session.execute(
                select(AdsProductGroup).where(
                    AdsProductGroup.company_id == company_id,
                    AdsProductGroup.id == group_item.group_id,
                )
            ).scalars().first()
            
        erp_name = inv_row.product_name.strip() if inv_row else (profile.display_name or actual_sku)
        display_name = profile.display_name if profile and profile.display_name else None
        
        # Fallback de dimensões do Catálogo de Compras
        p_item = session.execute(
            select(PurchaseItem)
            .where(PurchaseItem.company_id == company_id)
            .where(PurchaseItem.product_sku == actual_sku)
            .order_by(PurchaseItem.id.desc())
        ).scalars().first()

        p_wt, p_l, p_w, p_h = None, None, None, None
        if p_item:
            qty_ctn = max(1, p_item.quantity_per_carton or 1)
            if p_item.carton_gross_weight and p_item.carton_gross_weight > 0:
                p_wt = round(float(p_item.carton_gross_weight) / qty_ctn, 3)
            elif p_item.unit_gross_weight and p_item.unit_gross_weight > 0:
                wt_val = float(p_item.unit_gross_weight)
                p_wt = round(wt_val / 1000.0 if wt_val > 50 else wt_val, 3)
            p_l = float(p_item.carton_length) if p_item.carton_length and p_item.carton_length > 0 else None
            p_w = float(p_item.carton_width) if p_item.carton_width and p_item.carton_width > 0 else None
            p_h = round(float(p_item.carton_height) / qty_ctn, 2) if p_item.carton_height and p_item.carton_height > 0 else None

        eff_weight = profile.weight_kg if (profile and profile.weight_kg is not None and profile.weight_kg > 0) else p_wt
        eff_height = profile.height_cm if (profile and profile.height_cm is not None and profile.height_cm > 0) else p_h
        eff_width = profile.width_cm if (profile and profile.width_cm is not None and profile.width_cm > 0) else p_w
        eff_length = profile.length_cm if (profile and profile.length_cm is not None and profile.length_cm > 0) else p_l

        return ProductProfileCatalogItem(
            product_sku=actual_sku,
            erp_name=erp_name,
            display_name=display_name,
            image_url=profile.image_url if profile else None,
            weight_kg=eff_weight,
            height_cm=eff_height,
            width_cm=eff_width,
            length_cm=eff_length,
            storage_cost_m2=profile.storage_cost_m2 if profile else None,
            units_per_pallet=profile.units_per_pallet if profile else None,
            supplier_name=profile.supplier_name if profile else None,
            supplier_moq=profile.supplier_moq if profile else None,
            supplier_lead_time=profile.supplier_lead_time if profile else None,
            ncm=profile.ncm if profile else None,
            ean=profile.ean if (profile and profile.ean) else (inv_row.barcode if inv_row else None),
            qc_score=profile.qc_score if profile else None,
            qc_problems=profile.qc_problems if profile else None,
            notes=profile.notes if profile else None,
            is_hidden=profile.is_hidden if profile else False,
            is_virtual_kit=profile.is_virtual_kit if profile else False,
            quantity=inv_row.quantity if inv_row else 0.0,
            reserved=inv_row.reserved if inv_row else 0.0,
            cost_price=profile.cost_price if (profile and profile.cost_price is not None) else (inv_row.cost_price if inv_row else 0.0),
            shopee_product_id=profile.shopee_product_id if profile else None,
            tiktok_product_id=profile.tiktok_product_id if profile else None,
            ml_product_id=profile.ml_product_id if profile else None,
            tax_credit=profile.tax_credit if profile else 0.0,
            product_group_id=group.id if group else None,
            product_group_name=group.name if group else None,
            product_group_code=group.code if group else None,
            tags=profile.tags if profile else "[]",
        )

    @staticmethod
    def get_profile(session: Session, company_id: int, product_sku: str) -> Optional[ProductProfile]:
        clean_sku = product_sku.strip()
        return session.execute(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku) == clean_sku,
            )
        ).scalar_one_or_none()

    @staticmethod
    def upsert_profile(
        session: Session,
        company_id: int,
        product_sku: str,
        payload: ProductProfileUpsert,
        commit: bool = True,
    ) -> ProductProfile:
        clean_sku = product_sku.strip()
        profile = ProductProfileService.get_profile(session, company_id, clean_sku)

        if not profile:
            profile = ProductProfile(company_id=company_id, product_sku=clean_sku)

        fields_set = payload.model_fields_set

        if "display_name" in fields_set:
            profile.display_name = payload.display_name.strip() if payload.display_name else None
        if "image_url" in fields_set:
            profile.image_url = payload.image_url.strip() if payload.image_url else None
        if "weight_kg" in fields_set:
            profile.weight_kg = payload.weight_kg
        if "height_cm" in fields_set:
            profile.height_cm = payload.height_cm
        if "width_cm" in fields_set:
            profile.width_cm = payload.width_cm
        if "length_cm" in fields_set:
            profile.length_cm = payload.length_cm
        if "storage_cost_m2" in fields_set:
            profile.storage_cost_m2 = payload.storage_cost_m2
        if "units_per_pallet" in fields_set:
            profile.units_per_pallet = payload.units_per_pallet
        if "supplier_name" in fields_set:
            profile.supplier_name = payload.supplier_name.strip() if payload.supplier_name else None
        if "supplier_moq" in fields_set:
            profile.supplier_moq = payload.supplier_moq
        if "supplier_lead_time" in fields_set:
            profile.supplier_lead_time = payload.supplier_lead_time
        if "ncm" in fields_set:
            profile.ncm = payload.ncm.strip() if payload.ncm else None
        if "ean" in fields_set:
            profile.ean = payload.ean.strip() if payload.ean else None
        if "qc_score" in fields_set:
            profile.qc_score = payload.qc_score
        if "qc_problems" in fields_set:
            profile.qc_problems = payload.qc_problems.strip() if payload.qc_problems else None
        if "notes" in fields_set:
            profile.notes = payload.notes.strip() if payload.notes else None
        if "cost_price" in fields_set:
            profile.cost_price = payload.cost_price
        if "tax_credit" in fields_set:
            profile.tax_credit = payload.tax_credit if payload.tax_credit is not None else 0.0
        if "shopee_product_id" in fields_set:
            profile.shopee_product_id = payload.shopee_product_id.strip() if payload.shopee_product_id else None
        if "tiktok_product_id" in fields_set:
            profile.tiktok_product_id = payload.tiktok_product_id.strip() if payload.tiktok_product_id else None
        if "ml_product_id" in fields_set:
            profile.ml_product_id = payload.ml_product_id.strip() if payload.ml_product_id else None
        if payload.is_hidden is not None:
            profile.is_hidden = payload.is_hidden
        if payload.is_virtual_kit is not None:
            profile.is_virtual_kit = payload.is_virtual_kit
        if "tags" in fields_set:
            profile.tags = payload.tags if payload.tags is not None else "[]"

        profile.updated_at = utcnow()

        # Update cost_price in Inventory table if it exists
        if "cost_price" in fields_set and payload.cost_price is not None:
            inv_item = session.execute(
                select(Inventory).where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku) == clean_sku
                )
            ).scalars().first()
            if inv_item:
                inv_item.cost_price = payload.cost_price
                session.add(inv_item)

        session.add(profile)
        flush = getattr(session, "flush", None)
        if callable(flush):
            flush()
        if commit:
            session.commit()
            session.refresh(profile)
        from app.modules.sales.analytics_service import AnalyticsService
        AnalyticsService.clear_cache()
        return profile

    @staticmethod
    def bulk_toggle_visibility(
        session: Session,
        company_id: int,
        payload: BulkVisibilityPayload,
        commit: bool = True,
    ) -> int:
        """Toggle visibility for multiple SKUs at once. Returns count of affected rows."""
        clean_skus = list(dict.fromkeys(sku.strip() for sku in payload.skus if sku.strip()))
        if not clean_skus:
            return 0

        profiles = session.execute(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku).in_(clean_skus),
            )
        ).scalars().all()
        profiles_by_sku = {
            profile.product_sku.strip(): profile
            for profile in profiles
            if profile.product_sku
        }

        updated = 0
        for sku in clean_skus:
            profile = profiles_by_sku.get(sku)
            if not profile:
                profile = ProductProfile(company_id=company_id, product_sku=sku)
            profile.is_hidden = payload.is_hidden
            profile.updated_at = utcnow()
            session.add(profile)
            updated += 1
        flush = getattr(session, "flush", None)
        if callable(flush):
            flush()
        if commit:
            session.commit()
        from app.modules.sales.analytics_service import AnalyticsService
        AnalyticsService.clear_cache()
        return updated

    @staticmethod
    def bulk_update_weights(
        session: Session,
        company_id: int,
        items: List[ProductWeightBatchItem],
        commit: bool = True,
    ) -> int:
        """Batch-update physical weight and dimensions (cm) for product profiles."""
        by_sku: Dict[str, ProductWeightBatchItem] = {}
        for item in items:
            sku = (item.product_sku or "").strip()
            if sku:
                by_sku[sku] = item
        if not by_sku:
            return 0

        existing = session.execute(
            select(ProductProfile).where(
                ProductProfile.company_id == company_id,
                func.trim(ProductProfile.product_sku).in_(list(by_sku.keys())),
            )
        ).scalars().all()
        profiles_by_sku = {
            profile.product_sku.strip(): profile
            for profile in existing
            if profile.product_sku
        }

        now = utcnow()
        updated = 0
        for sku, item in by_sku.items():
            profile = profiles_by_sku.get(sku)
            if not profile:
                profile = ProductProfile(company_id=company_id, product_sku=sku)
            profile.weight_kg = float(item.weight_kg) if item.weight_kg and item.weight_kg > 0 else None
            profile.height_cm = float(item.height_cm) if item.height_cm and item.height_cm > 0 else None
            profile.width_cm = float(item.width_cm) if item.width_cm and item.width_cm > 0 else None
            profile.length_cm = float(item.length_cm) if item.length_cm and item.length_cm > 0 else None
            profile.updated_at = now
            session.add(profile)
            updated += 1

        flush = getattr(session, "flush", None)
        if callable(flush):
            flush()
        if commit:
            session.commit()
        from app.modules.sales.analytics_service import AnalyticsService
        AnalyticsService.clear_cache()
        return updated
