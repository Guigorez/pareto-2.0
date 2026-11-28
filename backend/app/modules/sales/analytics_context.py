"""
Analytics Context - Preloaded Data Context for Sales & Product Analytics
========================================================================
Encapsulates all reference data (financial configs, inventory costs, tax credits,
hidden SKUs, ads spend mappings, and product image URLs) loaded in a single pass
to eliminate inline imports and redundant database calls.
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from typing import Any, Dict, List, Optional, Set, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import Session

from app.modules.inventory.hidden_filter import get_hidden_material_ids
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.image_cache import load_sku_to_image_map
from app.modules.sales.margin_engine import resolve_billed_weight_kg
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem


def get_financial_configs(session: Session, company_id: int) -> Dict[str, Any]:
    """Retrieve financial configs for the company as a key-value dict."""
    from app.modules.config.models import AppConfig
    from app.modules.sales.margin_engine import FINANCIAL_CONFIG_DEFAULTS

    configs = session.execute(
        select(AppConfig).where(AppConfig.company_id == company_id)
    ).scalars().all()
    result: Dict[str, Any] = {
        **FINANCIAL_CONFIG_DEFAULTS,
        "commission_percent": 0.0,
        "ads_percent": 0.0,
        "logistics_fixed_per_order": 0.0,
        "logistics_fixed_per_item": 0.0,
        "freight_percent": 0.0,
    }
    for c in configs:
        try:
            result[c.key] = float(c.value)
        except (ValueError, TypeError):
            result[c.key] = c.value
    return result


def get_inventory_indexes(
    session: Session, company_id: int
) -> Tuple[Dict[str, float], Dict[str, str]]:
    """Load inventory once and build both costs and SKU-to-material_id mappings."""
    items = session.execute(
        select(Inventory.material_id, Inventory.sku, Inventory.cost_price).where(
            Inventory.company_id == company_id
        )
    ).all()
    costs: Dict[str, float] = {}
    sku_to_material_id: Dict[str, str] = {}
    for item in items:
        cost = float(item.cost_price or 0)
        if item.material_id:
            costs[str(item.material_id)] = cost
        if item.sku:
            sku = str(item.sku).strip()
            costs[sku] = cost
            if item.material_id:
                sku_to_material_id[sku] = str(item.material_id)
    return costs, sku_to_material_id


def get_tax_credits(
    session: Session, company_id: int, sku_to_mat_id: Optional[Dict[str, str]] = None
) -> Dict[str, float]:
    """Retrieve tax credit rates for products, keyed by SKU and material_id."""
    profiles = session.execute(
        select(ProductProfile.product_sku, ProductProfile.tax_credit).where(
            ProductProfile.company_id == company_id
        )
    ).all()
    credits_dict: Dict[str, float] = {}
    for p in profiles:
        if p.product_sku:
            sku_key = str(p.product_sku).strip()
            val = float(p.tax_credit or 0)
            credits_dict[sku_key] = val
            if sku_to_mat_id:
                mat_id = sku_to_mat_id.get(sku_key)
                if mat_id:
                    credits_dict[mat_id] = val
    return credits_dict


def get_product_weights(
    session: Session, company_id: int, sku_to_mat_id: Optional[Dict[str, str]] = None
) -> Dict[str, float]:
    """Retrieve effective ML billed weights (kg) for products, keyed by SKU and material_id."""
    profiles = session.execute(
        select(
            ProductProfile.product_sku,
            ProductProfile.weight_kg,
            ProductProfile.length_cm,
            ProductProfile.width_cm,
            ProductProfile.height_cm,
        ).where(ProductProfile.company_id == company_id)
    ).all()
    weights_dict: Dict[str, float] = {}
    for p in profiles:
        if not p.product_sku:
            continue
        billed = resolve_billed_weight_kg(
            p.weight_kg, p.length_cm, p.width_cm, p.height_cm
        )
        if billed is None or billed <= 0:
            continue
        sku_key = str(p.product_sku).strip()
        weights_dict[sku_key] = billed
        if sku_to_mat_id:
            mat_id = sku_to_mat_id.get(sku_key)
            if mat_id:
                weights_dict[mat_id] = billed
    return weights_dict


def safe_get_product_weights(
    session: Session, company_id: int, sku_to_mat_id: Optional[Dict[str, str]] = None
) -> Dict[str, float]:
    """Load product billed weights gracefully when optional tables are absent."""
    try:
        return get_product_weights(session, company_id, sku_to_mat_id=sku_to_mat_id)
    except Exception:
        return {}


def safe_get_tax_credits(
    session: Session, company_id: int, sku_to_mat_id: Optional[Dict[str, str]] = None
) -> Dict[str, float]:
    """Load per-SKU tax credits gracefully when optional tables are absent."""
    try:
        resolved_map = sku_to_mat_id
        if resolved_map is None:
            _, resolved_map = get_inventory_indexes(session, company_id)
        return get_tax_credits(session, company_id, sku_to_mat_id=resolved_map)
    except Exception:
        return {}


async def get_financial_configs_async(
    session: AsyncSession,
    company_id: int,
    default_commission_percent: float = 0.0,
    default_freight_percent: float = 0.0,
) -> Dict[str, Any]:
    """Async counterpart to get_financial_configs preserving rule JSON strings."""
    from app.modules.config.models import AppConfig
    from app.modules.sales.margin_engine import FINANCIAL_CONFIG_DEFAULTS

    configs = (
        await session.execute(select(AppConfig).where(AppConfig.company_id == company_id))
    ).scalars().all()
    result: Dict[str, Any] = {
        **FINANCIAL_CONFIG_DEFAULTS,
        "commission_percent": default_commission_percent,
        "ads_percent": 0.0,
        "logistics_fixed_per_order": 0.0,
        "logistics_fixed_per_item": 0.0,
        "freight_percent": default_freight_percent,
    }
    for c in configs:
        if c.key.endswith("_commission_rules") or c.key.endswith("_freight_rules"):
            result[c.key] = c.value
        else:
            try:
                result[c.key] = float(c.value)
            except (ValueError, TypeError):
                result[c.key] = c.value
    return result


async def get_product_weights_async(
    session: AsyncSession, company_id: int
) -> Dict[str, float]:
    """Async loader for effective ML billed weights (kg) keyed by SKU and material_id."""
    try:
        sku_to_mat_ids: Dict[str, List[str]] = {}
        inv_rows = (
            await session.execute(
                select(Inventory.sku, Inventory.material_id).where(
                    Inventory.company_id == company_id
                )
            )
        ).all()
        for inv_sku, inv_mat_id in inv_rows:
            sku_clean = str(inv_sku or "").strip()
            if sku_clean and inv_mat_id is not None:
                sku_to_mat_ids.setdefault(sku_clean, []).append(str(inv_mat_id).strip())

        pp_rows = (
            await session.execute(
                select(
                    ProductProfile.product_sku,
                    ProductProfile.weight_kg,
                    ProductProfile.length_cm,
                    ProductProfile.width_cm,
                    ProductProfile.height_cm,
                ).where(
                    ProductProfile.company_id == company_id,
                    ProductProfile.weight_kg.is_not(None),
                )
            )
        ).all()
        weights_dict: Dict[str, float] = {}
        for p_sku, w_kg, l_cm, wi_cm, h_cm in pp_rows:
            sku_clean = str(p_sku or "").strip()
            if not sku_clean:
                continue
            billed = resolve_billed_weight_kg(w_kg, l_cm, wi_cm, h_cm)
            if billed is not None and billed > 0:
                weights_dict[sku_clean] = billed
                for mat_id in sku_to_mat_ids.get(sku_clean, ()):
                    weights_dict[mat_id] = billed
        return weights_dict
    except Exception:
        return {}


@dataclass
class AnalyticsContext:
    company_id: int
    start_date: date
    end_date: date
    configs: Dict[str, Any] = field(default_factory=dict)
    inv_costs: Dict[str, float] = field(default_factory=dict)
    sku_to_material_id: Dict[str, str] = field(default_factory=dict)
    tax_credits: Dict[str, float] = field(default_factory=dict)
    product_weights: Dict[str, float] = field(default_factory=dict)
    sku_to_image: Dict[str, str] = field(default_factory=dict)
    hidden_material_ids: Set[str] = field(default_factory=set)
    ads_by_key: Dict[str, Dict[str, float]] = field(
        default_factory=lambda: defaultdict(lambda: defaultdict(float))
    )
    ads_group_map: Dict[str, Tuple[Optional[str], int]] = field(default_factory=dict)
    group_names: Dict[int, str] = field(default_factory=dict)
    ads_lookup: Dict[Tuple[str, str], float] = field(default_factory=dict)

    @classmethod
    def load(
        cls,
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        inventory_indexes: Optional[Tuple[Dict[str, float], Dict[str, str]]] = None,
    ) -> "AnalyticsContext":
        # 1. Configs
        configs = get_financial_configs(session, company_id)

        # 2. Inventory Indexes
        if inventory_indexes:
            inv_costs, sku_to_material_id = inventory_indexes
        else:
            inv_costs, sku_to_material_id = get_inventory_indexes(session, company_id)

        # 3. Tax Credits
        tax_credits = get_tax_credits(session, company_id, sku_to_mat_id=sku_to_material_id)

        # 4. Images
        sku_to_image = load_sku_to_image_map(session, company_id, sku_to_material_id=sku_to_material_id)

        # 5. Hidden IDs
        hidden_ids = get_hidden_material_ids(session, company_id)

        # 6. Ads
        from app.modules.sales.ads_service import AdsService
        ads_lookup = AdsService.get_ads_lookup(
            session,
            company_id,
            start_date,
            end_date,
            sku_to_material_id=sku_to_material_id,
        )
        ads_by_key: Dict[str, Dict[str, float]] = defaultdict(lambda: defaultdict(float))
        for (ads_key, ads_channel), spent in ads_lookup.items():
            ads_by_key[str(ads_key)][ads_channel] += spent

        # 7. Ads Groups
        _all_group_items = session.execute(
            select(AdsProductGroupItem).where(
                AdsProductGroupItem.company_id == company_id
            )
        ).scalars().all()

        _groups_by_id: Dict[int, List[Any]] = defaultdict(list)
        for gi in _all_group_items:
            _groups_by_id[gi.group_id].append(gi)

        group_names: Dict[int, str] = {}
        group_meta: Dict[int, Tuple[str, str, str]] = {}
        if _groups_by_id:
            _groups_db = session.execute(
                select(
                    AdsProductGroup.id,
                    AdsProductGroup.name,
                    AdsProductGroup.code,
                    AdsProductGroup.channel,
                    AdsProductGroup.status,
                ).where(AdsProductGroup.id.in_(list(_groups_by_id.keys())))
            ).all()
            for row in _groups_db:
                _gid = row.id if hasattr(row, "id") else row[0]
                _gname = row.name if hasattr(row, "name") else row[1]
                _gcode = str((getattr(row, "code", None) if hasattr(row, "code") else (row[2] if len(row) > 2 else None)) or "")
                _gchannel = str((getattr(row, "channel", None) if hasattr(row, "channel") else (row[3] if len(row) > 3 else None)) or "")
                _gstatus = str((getattr(row, "status", None) if hasattr(row, "status") else (row[4] if len(row) > 4 else None)) or "active")
                group_names[_gid] = _gname
                group_meta[_gid] = (_gcode, _gchannel, _gstatus)

        _inv_skus = list({gi.product_sku.strip() for gi in _all_group_items})
        _sku_to_mat: Dict[str, str] = {
            _group_sku: sku_to_material_id[_group_sku]
            for _group_sku in _inv_skus
            if _group_sku in sku_to_material_id
        }

        def _group_sort_key(gid: int) -> Tuple[int, int]:
            _, gchannel, _ = group_meta.get(gid, ("", "", "active"))
            return (0 if gchannel.upper() == "GLOBAL" else 1, gid)

        ads_group_map: Dict[str, Tuple[Optional[str], int]] = {}
        for _gid in sorted(_groups_by_id.keys(), key=_group_sort_key):
            _gcode, _, _gstatus = group_meta.get(_gid, ("", "", "active"))
            if _gstatus != "active" or _gcode.startswith("CAMP-"):
                continue
            _members = _groups_by_id[_gid]
            primary_sku = None
            for m in _members:
                if m.is_primary:
                    primary_sku = m.product_sku.strip()
                    break
            if not primary_sku and _members:
                primary_sku = _members[0].product_sku.strip()
            primary_mat = _sku_to_mat.get(primary_sku, primary_sku) if primary_sku else None
            count = len(_members)
            for m in _members:
                mat = _sku_to_mat.get(m.product_sku.strip(), m.product_sku.strip())
                ads_group_map.setdefault(mat, (primary_mat, count))

        return cls(
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            configs=configs,
            inv_costs=inv_costs,
            sku_to_material_id=sku_to_material_id,
            tax_credits=tax_credits,
            product_weights=get_product_weights(session, company_id, sku_to_material_id),
            sku_to_image=sku_to_image,
            hidden_material_ids=hidden_ids,
            ads_by_key=ads_by_key,
            ads_group_map=ads_group_map,
            group_names=group_names,
            ads_lookup=ads_lookup,
        )
