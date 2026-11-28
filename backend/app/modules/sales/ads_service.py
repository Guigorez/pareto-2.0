from datetime import date, datetime, timedelta
from typing import Dict, List, Optional, Tuple, Union
from collections import defaultdict

from sqlmodel import Session, select, and_
from sqlalchemy import func

from app.core.time import utcnow
from app.modules.sales.models import (
    AdSpend,
    AdsProductGroup,
    AdsProductGroupItem,
    Sale,
    SaleItem,
)
from app.modules.sales.schemas import (
    AdSpendCreate,
    AdSpendResponse,
    AdsDashboardKPIs,
    AdSpendByProduct,
    AdSpendWeeklyCreate,
    AdSpendWeeklyGrid,
    AdSpendDailyGrid,
)
from app.modules.sales.analytics_context import (
    get_inventory_indexes,
    safe_get_product_weights,
    safe_get_tax_credits,
)
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.margin_engine import (
    compute_item_economics,
    is_sale_status_valid,
    lookup_sku_metric,
    normalize_channel_for_config,
)


class AdsService:
    @staticmethod
    def _normalize_marketplace(value: Optional[str]) -> Optional[str]:
        clean_value = (value or "").strip().upper().replace(" ANIMO SHOP", "").strip()
        return normalize_channel_for_config(clean_value) if clean_value else None

    @staticmethod
    def _resolve_channel(marketplace: Optional[str], channel: Optional[str]) -> str:
        normalized_marketplace = AdsService._normalize_marketplace(marketplace)
        if normalized_marketplace:
            return normalized_marketplace
        normalized_channel = AdsService._normalize_marketplace(channel)
        return normalized_channel or "GLOBAL"

    @staticmethod
    def _estimate_ads_revenue(
        total_revenue: float,
        total_orders: int,
        orders_with_ads: int,
    ) -> float:
        if total_revenue <= 0 or total_orders <= 0 or orders_with_ads <= 0:
            return 0.0

        attributed_share = min(orders_with_ads, total_orders) / total_orders
        return round(total_revenue * attributed_share, 2)

    @staticmethod
    def _reconcile_ads_revenue(
        daily_points: List[Tuple[float, int, int]],
    ) -> Tuple[List[float], float]:
        """Compute ERP-anchored daily and spillover-reconciled period Ads revenue."""
        daily_ads_revenues: List[float] = []
        total_ads_revenue = 0.0
        total_revenue = 0.0
        total_orders = 0
        total_orders_with_ads = 0
        matched_daily_orders = 0

        for day_revenue, valid_orders, orders_with_ads in daily_points:
            day_ads_rev = AdsService._estimate_ads_revenue(
                day_revenue, valid_orders, orders_with_ads
            )
            daily_ads_revenues.append(day_ads_rev)
            total_ads_revenue += day_ads_rev
            total_revenue += day_revenue
            total_orders += valid_orders
            total_orders_with_ads += orders_with_ads
            if day_revenue > 0 and valid_orders > 0 and orders_with_ads > 0:
                matched_daily_orders += min(orders_with_ads, valid_orders)

        effective_ads_orders = min(total_orders_with_ads, total_orders)
        if (
            effective_ads_orders > matched_daily_orders
            and total_orders > matched_daily_orders
            and total_revenue > total_ads_revenue
        ):
            spillover_orders = effective_ads_orders - matched_daily_orders
            remaining_orders = total_orders - matched_daily_orders
            remaining_revenue = total_revenue - total_ads_revenue
            total_ads_revenue = round(
                total_ads_revenue + (remaining_revenue * (spillover_orders / remaining_orders)),
                2,
            )

        return daily_ads_revenues, round(total_ads_revenue, 2)

    @staticmethod
    def _normalize_sale_date(issue_date: Union[date, datetime, str]) -> date:
        if isinstance(issue_date, datetime):
            return issue_date.date()
        if isinstance(issue_date, str):
            return date.fromisoformat(issue_date[:10])
        return issue_date

    @staticmethod
    def _load_spend_product_context(session: Session, company_id: int, records: List[AdSpend]):
        spend_skus = sorted({r.product_sku.strip() for r in records if r.product_sku})
        campaign_ids = {r.ads_group_id for r in records if r.ads_category == "CAMPANHA" and r.ads_group_id}
        products_by_sku = AdsService._product_groups_by_sku(session, company_id, spend_skus, campaign_ids)
        group_ids = sorted({r.ads_group_id for r in records if r.ads_group_id is not None})
        group_context = AdsService._load_ads_group_context(session, company_id, group_ids)
        return products_by_sku, group_context

    @staticmethod
    def _resolve_record_product(
        record: AdSpend,
        products_by_sku: Dict[str, Dict],
        group_context: Dict[int, Dict],
    ):
        clean_sku = record.product_sku.strip()
        row_mkt = (
            AdsService._normalize_marketplace(record.marketplace)
            or AdsService._normalize_marketplace(record.channel)
            or "GLOBAL"
        )
        product = products_by_sku.get(clean_sku)
        effective_group_id = record.ads_group_id or (product["id"] if product else None)
        explicit_group = group_context.get(effective_group_id)
        if record.ads_category != "CAMPANHA" and explicit_group and not str(explicit_group["code"]).startswith("CAMP-"):
            product = explicit_group
        members = sorted(set(product["member_skus"])) if product and product["member_skus"] else [clean_sku]
        return clean_sku, row_mkt, product, effective_group_id, members

    @staticmethod
    def _material_id_to_sku_map(session: Session, company_id: int, skus: List[str]) -> Dict[str, str]:
        if not skus:
            return {}
        from app.modules.inventory.models import Inventory

        inv_rows = session.execute(
            select(func.trim(Inventory.sku), Inventory.material_id).where(
                Inventory.company_id == company_id,
                func.trim(Inventory.sku).in_(skus),
            )
        ).all()
        return {
            str(mat_id): inv_sku
            for inv_sku, mat_id in inv_rows
            if mat_id is not None and inv_sku
        }

    @staticmethod
    def _load_ads_group_context(
        session: Session,
        company_id: int,
        group_ids: List[int],
    ) -> Dict[int, Dict[str, Union[int, str, List[str], None]]]:
        if not group_ids:
            return {}

        groups = session.execute(
            select(AdsProductGroup).where(
                AdsProductGroup.company_id == company_id,
                AdsProductGroup.id.in_(group_ids),
            )
        ).scalars().all()
        items = session.execute(
            select(AdsProductGroupItem).where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id.in_(group_ids),
            )
        ).scalars().all()

        context: Dict[int, Dict[str, Union[int, str, List[str], bool, None]]] = {
            group.id: {
                "id": group.id,
                "name": group.name,
                "code": group.code,
                "member_skus": [],
                "primary_sku": None,
                "has_explicit_primary": False,
            }
            for group in groups
            if group.id is not None
        }

        for item in items:
            group_context = context.get(item.group_id)
            if not group_context:
                continue

            clean_sku = item.product_sku.strip()
            member_skus = group_context["member_skus"]
            if isinstance(member_skus, list) and clean_sku not in member_skus:
                member_skus.append(clean_sku)
            if item.is_primary:
                group_context["primary_sku"] = clean_sku
                group_context["has_explicit_primary"] = True
            elif not group_context["primary_sku"]:
                group_context["primary_sku"] = clean_sku

        return context

    @staticmethod
    def _resolve_group_primary_sku(
        session: Session,
        company_id: int,
        ads_group_id: Optional[int],
        fallback_sku: str,
    ) -> str:
        clean_fallback = (fallback_sku or "").strip()
        if not ads_group_id:
            return clean_fallback

        group_context = AdsService._load_ads_group_context(session, company_id, [ads_group_id]).get(ads_group_id)
        if not group_context:
            return clean_fallback

        # Se fallback_sku foi informado e o grupo não possui um primary_sku explícito (ex: grupos de campanha
        # ou agrupadores sem hierarquia pai/filho), preserva o SKU específico do item.
        if clean_fallback:
            has_explicit_primary = bool(group_context.get("has_explicit_primary"))
            if not has_explicit_primary:
                return clean_fallback

        primary_sku = group_context.get("primary_sku")
        if isinstance(primary_sku, str) and primary_sku.strip():
            return primary_sku.strip()

        member_skus = group_context.get("member_skus")
        if isinstance(member_skus, list) and member_skus:
            return str(member_skus[0]).strip()

        return clean_fallback

    @staticmethod
    def _product_groups_by_sku(
        session: Session, company_id: int, skus: List[str], campaign_ids: set[int],
    ) -> Dict[str, Dict]:
        """Resolve catalog voltage groups without treating a store campaign as a product.

        Explicit primary membership takes precedence over unstructured membership.
        Automatic CAMP-* groups are containers for campaigns, never voltage groups.
        """
        if not skus:
            return {}
        memberships = session.execute(select(AdsProductGroupItem).where(
            AdsProductGroupItem.company_id == company_id,
            func.trim(AdsProductGroupItem.product_sku).in_(skus),
        )).scalars().all()
        contexts = AdsService._load_ads_group_context(
            session, company_id, sorted({item.group_id for item in memberships}),
        )
        result = {}
        for item in sorted(memberships, key=lambda item: item.group_id):
            context = contexts.get(item.group_id)
            if not context or str(context.get("code") or "").startswith("CAMP-"):
                continue
            if item.group_id in campaign_ids and not context.get("has_explicit_primary"):
                continue
            sku = item.product_sku.strip()
            previous = result.get(sku)
            if previous is None or (
                context.get("has_explicit_primary") and not previous.get("has_explicit_primary")
            ):
                result[sku] = context
        return result

    @staticmethod
    def upsert_batch(
        session: Session,
        company_id: int,
        entries: List[AdSpendCreate],
        commit: bool = True,
        allow_import_managed: bool = False,
    ) -> List[AdSpendResponse]:
        results = []
        prepared_entries = []
        for entry in entries:
            d = entry.spend_date
            if isinstance(d, str):
                d = date.fromisoformat(d[:10])
            clean_sku = (entry.product_sku or "").strip() or AdsService._resolve_group_primary_sku(
                session, company_id, entry.ads_group_id, entry.product_sku,
            )
            channel = AdsService._resolve_channel(entry.marketplace, entry.channel)
            marketplace = AdsService._normalize_marketplace(entry.marketplace) or channel
            prepared_entries.append((entry, d, clean_sku, channel, marketplace))

        existing_map: dict[tuple[str, date, str], AdSpend] = {}
        if prepared_entries:
            unique_skus = list({sku for _, _, sku, _, _ in prepared_entries})
            unique_dates = list({d for _, d, _, _, _ in prepared_entries})
            unique_channels = list({ch for _, _, _, ch, _ in prepared_entries})
            existing_rows = session.execute(
                select(AdSpend).where(
                    and_(
                        AdSpend.company_id == company_id,
                        func.trim(AdSpend.product_sku).in_(unique_skus),
                        AdSpend.spend_date.in_(unique_dates),
                        AdSpend.channel.in_(unique_channels),
                    )
                )
            ).scalars().all()
            for row in existing_rows:
                existing_map[((row.product_sku or "").strip(), row.spend_date, row.channel)] = row

        for entry, d, clean_sku, channel, marketplace in prepared_entries:
            key = (clean_sku, d, channel)
            existing = existing_map.get(key)

            if existing:
                if existing.import_managed and not allow_import_managed:
                    metric_fields = ("spent", "revenue", "orders_with_ads", "total_orders", "impressions", "clicks", "items_sold", "add_to_cart")
                    if any(getattr(entry, field) is not None for field in metric_fields):
                        raise ValueError("Este total reúne origens de importação. Atualize o relatório da origem para preservar as demais parcelas.")
                    if entry.budget is not None:
                        existing.budget = entry.budget
                    session.add(existing)
                    results.append(existing)
                    continue
                existing.ads_group_id = entry.ads_group_id or existing.ads_group_id
                existing.channel = channel
                existing.marketplace = marketplace
                # Preserva categoria MANUAL para proteger registros manuais contra sobrescrita indevida por upload automatizado
                if existing.ads_category != "MANUAL" and entry.ads_category:
                    existing.ads_category = entry.ads_category
                existing.updated_at = utcnow()
                # Partial update: only overwrite a field when the incoming value is > 0.
                # This prevents editing one field (e.g. "Valor Gasto") from accidentally
                # zeroing out another field (e.g. "Orçamento" or "ADS").
                if entry.budget is not None:
                    existing.budget = entry.budget
                if entry.spent is not None:
                    existing.spent = entry.spent
                if entry.orders_with_ads is not None:
                    existing.orders_with_ads = entry.orders_with_ads
                if entry.total_orders is not None:
                    existing.total_orders = entry.total_orders
                if entry.impressions is not None:
                    existing.impressions = entry.impressions
                if entry.clicks is not None:
                    existing.clicks = entry.clicks
                if entry.revenue is not None:
                    existing.revenue = entry.revenue
                if entry.items_sold is not None:
                    existing.items_sold = entry.items_sold
                if entry.add_to_cart is not None:
                    existing.add_to_cart = entry.add_to_cart
                session.add(existing)
                results.append(existing)
            else:
                new_record = AdSpend(
                    company_id=company_id,
                    ads_group_id=entry.ads_group_id,
                    product_sku=clean_sku,
                    channel=channel,
                    spend_date=d,
                    budget=entry.budget if entry.budget is not None else 0.0,
                    spent=entry.spent if entry.spent is not None else 0.0,
                    orders_with_ads=entry.orders_with_ads if entry.orders_with_ads is not None else 0,
                    total_orders=entry.total_orders if entry.total_orders is not None else 0,
                    impressions=entry.impressions if entry.impressions is not None else 0,
                    clicks=entry.clicks if entry.clicks is not None else 0,
                    revenue=entry.revenue if entry.revenue is not None else 0.0,
                    items_sold=entry.items_sold if entry.items_sold is not None else 0,
                    add_to_cart=entry.add_to_cart if entry.add_to_cart is not None else 0,
                    marketplace=marketplace,
                    ads_category=entry.ads_category
                )
                session.add(new_record)
                session.flush()
                existing_map[key] = new_record
                results.append(new_record)
            
            # Apply ads cost to sales if orders_with_ads is present and > 0
            # Note: entry.spent might be 0, which is a valid update, so we use the local 'd' date
            # and the current values from the entry if they are not None.
            val_spent = entry.spent if entry.spent is not None else (existing.spent if existing else 0.0)
            val_orders = entry.orders_with_ads if entry.orders_with_ads is not None else (existing.orders_with_ads if existing else 0)

            if val_orders > 0 and val_spent >= 0:
                AdsService.apply_ads_to_sales(
                    session, company_id, clean_sku, d,
                    val_spent, val_orders,
                    ads_group_id=entry.ads_group_id,
                    channel=channel,
                )

        session.flush()
        if commit:
            session.commit()
        AnalyticsService.clear_cache()
        return [AdSpendResponse.model_validate(r) for r in results]

    @staticmethod
    def apply_ads_to_sales(
        session: Session,
        company_id: int,
        product_sku: str,
        spend_date: date,
        spent: float,
        orders_with_ads: int,
        ads_group_id: Optional[int] = None,
        channel: Optional[str] = None,
    ) -> int:
        """
        Distributes ads cost equally among orders that came from ads.
        When ads_group_id is provided, finds ALL member SKUs of the group
        and matches sales containing ANY of them (not just the primary).
        Uses Inventory mapping for material_id -> SKU translation.
        """
        if isinstance(spend_date, str):
            spend_date = date.fromisoformat(spend_date[:10])

        from app.modules.inventory.models import Inventory

        # 1. Resolve all target SKUs (group members or single SKU)
        target_skus: List[str] = []
        if ads_group_id:
            group_context = AdsService._load_ads_group_context(
                session, company_id, [ads_group_id]
            ).get(ads_group_id)
            if group_context:
                member_skus = group_context.get("member_skus", [])
                if isinstance(member_skus, list) and member_skus:
                    target_skus = [s.strip() for s in member_skus if isinstance(s, str) and s.strip()]

        if not target_skus:
            target_skus = [product_sku.strip()]

        # 2. Map each target SKU to its material_id in a single batch query
        target_mat_ids: Dict[str, Optional[str]] = {sku: None for sku in target_skus}
        if target_skus:
            inv_rows = session.execute(
                select(func.trim(Inventory.sku), Inventory.material_id).where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku).in_(target_skus),
                )
            ).all()
            for sku_val, mat_id in inv_rows:
                if sku_val and mat_id is not None:
                    target_mat_ids[sku_val] = str(mat_id)

        # Build a set of all matchable codes (SKUs + material_ids)
        all_matchable_codes = set(target_skus)
        for mat_id in target_mat_ids.values():
            if mat_id:
                all_matchable_codes.add(mat_id)

        # 3. Find Sales for this company on this specific date
        sales_query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date == spend_date,
            Sale.items_count > 0,
        )
        sales = session.execute(sales_query).scalars().all()
        target_channel = AdsService._normalize_marketplace(channel)
        if target_channel and target_channel != "GLOBAL":
            sales = [
                s
                for s in sales
                if (AdsService._normalize_marketplace(s.channel) or "GLOBAL") == target_channel
            ]

        if not sales:
            return 0

        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )
        sales_by_id = {s.id: s for s in sales if s.id is not None}

        # 4. RESET real_ads_cost for ALL sales containing ANY member SKU on this day
        # This prevents duplication if the user updates the spend values
        matching_sales = []
        for sale in sales:
            items = AnalyticsService._resolve_sale_items(sale, sale_items_map)
            has_product = any(
                str(item.get("code") or "").strip() in all_matchable_codes
                for item in items
            )
            if has_product:
                sale.real_ads_cost = 0.0
                session.add(sale)
                matching_sales.append(sale.id)

        if not matching_sales or orders_with_ads <= 0:
            return 0

        # 6. Distribute spent equally among matching sales
        cost_per_order = spent / orders_with_ads
        consolidated_at = utcnow()

        updated_count = 0
        for sale_id in matching_sales[:orders_with_ads]:
            sale = sales_by_id.get(sale_id)
            if sale:
                sale.real_ads_cost = cost_per_order
                sale.ads_consolidated_at = consolidated_at
                session.add(sale)
                updated_count += 1

        return updated_count

    @staticmethod
    def get_spend_list(
        session: Session,
        company_id: int,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        product_sku: Optional[str] = None,
        channel: Optional[str] = None,
    ) -> List[AdSpendResponse]:
        query = select(AdSpend).where(AdSpend.company_id == company_id)
        if start_date:
            query = query.where(AdSpend.spend_date >= start_date)
        if end_date:
            query = query.where(AdSpend.spend_date <= end_date)
        if product_sku:
            target = product_sku.strip()
            query = query.where(func.trim(AdSpend.product_sku) == target)
        if channel:
            query = query.where(AdSpend.channel == AdsService._resolve_channel(None, channel))

        query = query.order_by(AdSpend.spend_date.desc(), AdSpend.product_sku)
        records = session.execute(query).scalars().all()
        return [AdSpendResponse.model_validate(r) for r in records]

    @staticmethod
    def delete_spend(
        session: Session,
        company_id: int,
        spend_id: int,
        commit: bool = True,
    ) -> bool:
        record = session.get(AdSpend, spend_id)
        if not record or record.company_id != company_id:
            return False
        session.delete(record)
        session.flush()
        if commit:
            session.commit()
        AnalyticsService.clear_cache()
        return True

    @staticmethod
    def get_ads_lookup(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        sku_to_material_id: Optional[Dict[str, str]] = None,
    ) -> Dict[Tuple[str, str], float]:
        """
        Returns a dict of (key, channel) -> total_spent for the period.
        'key' is the material_id string (e.g. '419') when available, otherwise
        the clean SKU string (e.g. '5003').
        Sale.items JSON stores material_id as "code", so this allows analytics_service
        to match ads spend directly against item codes without extra translation.
        Used by analytics_service to replace global ads_percent.
        """
        from sqlalchemy import func as sa_func

        query = select(AdSpend).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        records = session.execute(query).scalars().all()

        # Reuse an inventory index when the caller already loaded it.
        sku_to_mat: Dict[str, str] = {
            str(sku).strip(): str(material_id)
            for sku, material_id in (sku_to_material_id or {}).items()
            if sku and material_id is not None
        }
        if sku_to_material_id is None:
            from app.modules.inventory.models import Inventory

            clean_skus = list({r.product_sku.strip() for r in records if r.product_sku})
            if clean_skus:
                inv_rows = session.execute(
                    select(sa_func.trim(Inventory.sku), Inventory.material_id).where(
                        Inventory.company_id == company_id,
                        sa_func.trim(Inventory.sku).in_(clean_skus)
                    )
                ).all()
                for inv_sku, mat_id in inv_rows:
                    if mat_id is not None and inv_sku:
                        sku_to_mat[inv_sku] = str(mat_id)

        lookup: Dict[Tuple[str, str], float] = defaultdict(float)
        for r in records:
            clean_sku = r.product_sku.strip()
            channel = r.channel.upper()
            # Prefer material_id as key (matches Sale.items JSON "code" field)
            mat_id = sku_to_mat.get(clean_sku)
            key = mat_id if mat_id else clean_sku
            lookup[(key, channel)] += r.spent
        return dict(lookup)

    @staticmethod
    def _allocate_sale_item_revenue(sale: Sale, item_raw: float, sale_items_raw_sum: float) -> float:
        """Allocate ERP order total_value (including buyer-paid freight) across items, matching AnalyticsService."""
        if sale_items_raw_sum > 0 and float(sale.total_value or 0.0) > 0.0:
            return AnalyticsService._allocate_order_revenue(sale, item_raw / sale_items_raw_sum)
        return item_raw

    @staticmethod
    def _compute_item_cost_no_ads(
        sale: Sale,
        item: Dict,
        total_val: float,
        raw_val: float,
        sale_total_val: float,
        channel_name: str,
        configs: Dict,
        inv_costs: Dict[str, float],
        product_weights: Dict[str, float],
        tax_credits: Dict[str, float],
        sku_to_material_id: Dict[str, str],
    ) -> float:
        """Compute total item cost excluding Ads (CMV + commission - subsidy + freight + taxes + logistics - tax credit)."""
        qty = float(item.get("quantity") or 0)
        code = str(item.get("code") or "").strip()
        cost_price = inv_costs.get(code, float(item.get("cost_price") or item.get("cost") or 0))
        revenue_ratio = (raw_val / sale_total_val) if sale_total_val > 0 else 0.0

        econ = compute_item_economics(
            item_revenue=total_val,
            quantity=qty,
            cost_price=cost_price,
            channel_name=channel_name,
            revenue_ratio=revenue_ratio,
            configs=configs,
            real_commission=item.get("real_commission"),
            real_freight=getattr(sale, "real_freight", None),
            tax_credit_unit=lookup_sku_metric(
                tax_credits, code, sku_to_material_id, default=0.0
            )
            or 0.0,
            use_raw=False,
            uf=getattr(sale, "uf", None),
            weight_kg=lookup_sku_metric(product_weights, code, sku_to_material_id),
        )
        return econ.total_cost + (
            econ.commission
            - econ.erp_subsidy
            + econ.freight
            + econ.taxes
            + econ.logistics
            - econ.tax_credit
        )

    @staticmethod
    def _safe_get_product_weights(
        session: Session, company_id: int, sku_to_material_id: Dict[str, str]
    ) -> Dict[str, float]:
        return safe_get_product_weights(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )

    @staticmethod
    def _safe_get_tax_credits(
        session: Session, company_id: int, sku_to_material_id: Dict[str, str]
    ) -> Dict[str, float]:
        return safe_get_tax_credits(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )

    @staticmethod
    def get_dashboard(
        session: Session, company_id: int, start_date: date, end_date: date
    ) -> AdsDashboardKPIs:
        # 1. Get all ad spend in period
        spend_query = select(AdSpend).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        spend_records = session.execute(spend_query).scalars().all()

        total_budget = sum(r.budget for r in spend_records)
        total_spent = sum(r.spent for r in spend_records)

        # 2. Get sales data for revenue
        configs = AnalyticsService._get_financial_configs(session, company_id)
        inv_costs, _ads_sku_to_mat = get_inventory_indexes(session, company_id)
        product_weights = AdsService._safe_get_product_weights(
            session, company_id, _ads_sku_to_mat
        )
        tax_credits = AdsService._safe_get_tax_credits(
            session, company_id, _ads_sku_to_mat
        )

        sales = session.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
            )
        ).scalars().all()

        # Aggregate: total revenue, total cost, total orders (valid sales only)
        # plus per-(sku, marketplace, date) valid maps for ERP-anchored Ads revenue.
        total_revenue = 0.0
        total_cost_no_ads = 0.0
        total_orders = set()

        has_ads_activity = any(int(r.orders_with_ads or 0) > 0 for r in spend_records)
        spend_groups: Dict[Tuple, Dict] = {}
        tracked_member_skus: List[str] = []
        mat_id_to_sku: Dict[str, str] = {}
        if has_ads_activity and sales:
            products_by_sku, group_context = AdsService._load_spend_product_context(
                session, company_id, spend_records
            )
            for r in spend_records:
                _, row_mkt, _, _, members = AdsService._resolve_record_product(
                    r, products_by_sku, group_context
                )
                s_date = AdsService._normalize_sale_date(r.spend_date)
                g_key = (tuple(members), row_mkt)
                if g_key not in spend_groups:
                    spend_groups[g_key] = defaultdict(int)
                spend_groups[g_key][s_date] += int(r.orders_with_ads or 0)
            tracked_member_skus = sorted({sku for members, _ in spend_groups for sku in members})
            mat_id_to_sku = AdsService._material_id_to_sku_map(session, company_id, tracked_member_skus)

        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )
        valid_sku_orders = defaultdict(set)
        valid_sku_revenue = defaultdict(float)

        for sale in sales:
            is_valid = is_sale_status_valid(sale.status)
            items = AnalyticsService._resolve_sale_items(sale, sale_items_map)
            raw_item_vals = [
                float(i.get("total") or 0) or (float(i.get("price") or 0) * float(i.get("quantity") or 0))
                for i in items
            ]
            sale_total_val = sum(raw_item_vals)

            if tracked_member_skus and is_valid:
                sale_mkt = AdsService._normalize_marketplace(sale.channel) or "GLOBAL"
                sale_date = AdsService._normalize_sale_date(sale.issue_date)
                for item, raw_val in zip(items, raw_item_vals):
                    code = str(item.get("code") or "").strip()
                    sku_match = code if code in tracked_member_skus else mat_id_to_sku.get(code)
                    if sku_match:
                        k = (sku_match, sale_mkt, sale_date)
                        valid_sku_orders[k].add(sale.id)
                        valid_sku_revenue[k] += AdsService._allocate_sale_item_revenue(
                            sale, raw_val, sale_total_val
                        )

            if not is_valid:
                continue

            total_orders.add(sale.id)
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"

            if not items:
                total_revenue += float(sale.total_value or 0.0)
            for item, raw_val in zip(items, raw_item_vals):
                total_val = AdsService._allocate_sale_item_revenue(sale, raw_val, sale_total_val)
                total_revenue += total_val
                total_cost_no_ads += AdsService._compute_item_cost_no_ads(
                    sale=sale,
                    item=item,
                    total_val=total_val,
                    raw_val=raw_val,
                    sale_total_val=sale_total_val,
                    channel_name=channel_name,
                    configs=configs,
                    inv_costs=inv_costs,
                    product_weights=product_weights,
                    tax_credits=tax_credits,
                    sku_to_material_id=_ads_sku_to_mat,
                )

        if spend_groups:
            shopee_reported_revenue = 0.0
            for (members, row_mkt), ads_orders_by_date in spend_groups.items():
                sale_dates = {
                    dt
                    for m_sku in members
                    for (sku_k, mkt_k, dt) in valid_sku_orders
                    if sku_k == m_sku and mkt_k == row_mkt
                }
                all_dates = sorted(set(ads_orders_by_date.keys()) | sale_dates)
                daily_points = [
                    (
                        sum(valid_sku_revenue[(m_sku, row_mkt, d)] for m_sku in members),
                        len(set().union(*(valid_sku_orders[(m_sku, row_mkt, d)] for m_sku in members))),
                        ads_orders_by_date.get(d, 0),
                    )
                    for d in all_dates
                ]
                _, period_ads_rev = AdsService._reconcile_ads_revenue(daily_points)
                shopee_reported_revenue += period_ads_rev
        else:
            shopee_reported_revenue = 0.0
        orders_count = len(total_orders)
        budget_utilization = (total_spent / total_budget * 100) if total_budget > 0 else 0

        # Bases distintas para ACOS e TACOS:
        # ACOS: custos de Ads sobre a receita atribuída pelos pedidos Ads dentro do faturamento válido do ERP.
        #       Se a receita atribuída for zero/ausente, o indicador é None (indisponível), nunca 0.0.
        # TACOS: custos de Ads sobre o faturamento total da loja (vendas gerais do ERP).
        #        Se o faturamento for zero/ausente, o indicador é None (indisponível), nunca 0.0.
        # ROAS: Receita de Ads (ancorada no ERP) dividida pelo gasto de Ads. Se não houver gasto, None.
        acos = round(total_spent / shopee_reported_revenue * 100, 1) if shopee_reported_revenue > 0 else None
        tacos = round(total_spent / total_revenue * 100, 1) if total_revenue > 0 else None
        roas = round(shopee_reported_revenue / total_spent, 2) if total_spent > 0 and shopee_reported_revenue > 0 else None
        cpa = round(total_spent / orders_count, 2) if orders_count > 0 else None
        margin_without_ads = round((total_revenue - total_cost_no_ads) / total_revenue * 100, 1) if total_revenue > 0 else None
        margin_with_ads = round((total_revenue - total_cost_no_ads - total_spent) / total_revenue * 100, 1) if total_revenue > 0 else None

        # Metadados e conciliação Planejado vs Realizado (AdsPlan)
        from app.modules.sales.models import AdsPlan
        plan_query = select(AdsPlan).where(
            AdsPlan.company_id == company_id,
            AdsPlan.period_start <= end_date,
            AdsPlan.period_end >= start_date,
            AdsPlan.status == "active"
        )
        plans = session.execute(plan_query).scalars().all()
        planned_budget = sum(p.budget_amount for p in plans) if plans else None
        budget_variance = round(total_spent - planned_budget, 2) if planned_budget is not None else None
        planned_vs_realized_percent = round((total_spent / planned_budget * 100), 1) if planned_budget and planned_budget > 0 else None

        kpi_metadata = {
            "acos_base": "Receita atribuída pelos pedidos Ads no faturamento válido do ERP" if shopee_reported_revenue > 0 else "Indisponível (sem receita de Ads atribuída no ERP para o período)",
            "tacos_base": "Receita total de vendas do período (ERP)" if total_revenue > 0 else "Indisponível (sem faturamento no período)",
            "shopee_reported_revenue": round(shopee_reported_revenue, 2),
            "total_sales_revenue": round(total_revenue, 2),
            "planned_budget": planned_budget,
            "budget_variance": budget_variance,
            "planned_vs_realized_percent": planned_vs_realized_percent,
        }

        return AdsDashboardKPIs(
            total_budget=round(total_budget, 2),
            total_spent=round(total_spent, 2),
            budget_utilization=round(budget_utilization, 1),
            roas=roas,
            tacos=tacos,
            acos=acos,
            cpa=cpa,
            margin_with_ads=margin_with_ads,
            margin_without_ads=margin_without_ads,
            shopee_reported_revenue=round(shopee_reported_revenue, 2),
            total_sales_revenue=round(total_revenue, 2),
            planned_budget=planned_budget,
            budget_variance=budget_variance,
            planned_vs_realized_percent=planned_vs_realized_percent,
            kpi_metadata=kpi_metadata,
        )

    @staticmethod
    def get_by_product(
        session: Session, company_id: int, start_date: date, end_date: date
    ) -> List[AdSpendByProduct]:
        # 1. Get ads spend aggregated by sku+channel
        spend_query = select(AdSpend).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= start_date,
            AdSpend.spend_date <= end_date,
        )
        spend_records = session.execute(spend_query).scalars().all()

        # Load inventory once: this index is needed both for translation and costs.
        inv_costs, sku_to_material_id = AnalyticsService._get_inventory_indexes(
            session, company_id
        )
        clean_skus_bp = list({r.product_sku.strip() for r in spend_records if r.product_sku})
        sku_to_mat_bp = {
            sku: sku_to_material_id[sku]
            for sku in clean_skus_bp
            if sku in sku_to_material_id
        }

        # Aggregate by clean_sku; also track the material_id for matching with sale items
        spend_agg: Dict[str, Dict] = defaultdict(lambda: {"budget": 0.0, "spent": 0.0, "mat_id": None})
        for r in spend_records:
            clean_sku = r.product_sku.strip()
            spend_agg[clean_sku]["budget"] += r.budget
            spend_agg[clean_sku]["spent"] += r.spent
            if spend_agg[clean_sku]["mat_id"] is None:
                spend_agg[clean_sku]["mat_id"] = sku_to_mat_bp.get(clean_sku)

        # 2. Get sales data
        configs = AnalyticsService._get_financial_configs(session, company_id)
        product_weights_bp = AdsService._safe_get_product_weights(
            session, company_id, sku_to_material_id
        )
        tax_credits_bp = AdsService._safe_get_tax_credits(
            session, company_id, sku_to_material_id
        )

        sales_query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        sales = session.execute(sales_query).scalars().all()
        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )

        # Aggregate revenue by sku+channel
        product_data: Dict[Tuple[str, str], Dict] = defaultdict(
            lambda: {"name": "", "revenue": 0.0, "cost": 0.0, "orders": set()}
        )

        for sale in sales:
            if not is_sale_status_valid(sale.status):
                continue

            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"

            items = AnalyticsService._resolve_sale_items(sale, sale_items_map)
            raw_item_vals = [
                float(i.get("total") or 0) or (float(i.get("price") or 0) * float(i.get("quantity") or 0))
                for i in items
            ]
            sale_total_val = sum(raw_item_vals)
            for item, raw_val in zip(items, raw_item_vals):
                code = str(item.get("code") or "").strip()
                name = (item.get("name") or "").strip()
                total_val = AdsService._allocate_sale_item_revenue(sale, raw_val, sale_total_val)
                item_total_cost = AdsService._compute_item_cost_no_ads(
                    sale=sale,
                    item=item,
                    total_val=total_val,
                    raw_val=raw_val,
                    sale_total_val=sale_total_val,
                    channel_name=channel_name,
                    configs=configs,
                    inv_costs=inv_costs,
                    product_weights=product_weights_bp,
                    tax_credits=tax_credits_bp,
                    sku_to_material_id=sku_to_material_id,
                )

                key = (code, channel_name)
                pd = product_data[key]
                if not pd["name"]:
                    pd["name"] = name
                pd["revenue"] += total_val
                pd["cost"] += item_total_cost
                pd["orders"].add(sale.id)

        product_totals_by_sku: Dict[str, Dict] = defaultdict(
            lambda: {"name": "", "revenue": 0.0, "cost": 0.0, "orders": set()}
        )
        for (product_sku, _channel), product_data_row in product_data.items():
            totals = product_totals_by_sku[product_sku]
            if not totals["name"]:
                totals["name"] = product_data_row["name"]
            totals["revenue"] += product_data_row["revenue"]
            totals["cost"] += product_data_row["cost"]
            totals["orders"].update(product_data_row["orders"])

        # 3. Build results: only products that have ad spend
        results = []
        for sku, spend_info in spend_agg.items():
            # Get data for this product across all channels for total margin context
            revenue_sum = 0.0
            cost_sum = 0.0
            order_set = set()
            p_name = sku
            # Match by clean SKU or by material_id (Sale.items JSON uses material_id as "code")
            mat_id_key = spend_info.get("mat_id")

            matching_skus = [sku]
            if mat_id_key and mat_id_key != sku:
                matching_skus.append(mat_id_key)
            for matching_sku in matching_skus:
                product_data_row = product_totals_by_sku.get(matching_sku)
                if product_data_row:
                    if not p_name or p_name == sku:
                        p_name = product_data_row["name"]
                    revenue_sum += product_data_row["revenue"]
                    cost_sum += product_data_row["cost"]
                    order_set.update(product_data_row["orders"])

            spent = spend_info["spent"]
            orders = len(order_set)

            roas = (revenue_sum / spent) if spent > 0 else 0
            acos = (spent / revenue_sum * 100) if revenue_sum > 0 else 0
            margin = ((revenue_sum - cost_sum - spent) / revenue_sum * 100) if revenue_sum > 0 else 0

            results.append(AdSpendByProduct(
                product_sku=sku,
                product_name=p_name or sku,
                channel="GLOBAL",
                total_budget=round(spend_info["budget"], 2),
                total_spent=round(spent, 2),
                revenue=round(revenue_sum, 2),
                orders_count=orders,
                roas=round(roas, 2),
                acos=round(acos, 1),
                margin_percent=round(margin, 1),
            ))

        results.sort(key=lambda x: x.total_spent, reverse=True)
        return results

    @staticmethod
    def upsert_weekly(
        session: Session,
        company_id: int,
        entry: AdSpendWeeklyCreate,
        commit: bool = True,
    ) -> List[AdSpendResponse]:
        """
        Divide weekly budget by 7 and upsert 7 daily records.
        """
        clean_sku = (entry.product_sku or "").strip() or AdsService._resolve_group_primary_sku(
            session, company_id, entry.ads_group_id, entry.product_sku,
        )
        channel = AdsService._resolve_channel(entry.marketplace, entry.channel)
        marketplace = AdsService._normalize_marketplace(entry.marketplace) or channel

        daily_orders_with_ads = entry.orders_with_ads if entry.orders_with_ads else 0
        daily_total_orders = entry.total_orders if entry.total_orders else 0
        orders_per_day = daily_orders_with_ads // 7 if daily_orders_with_ads else 0
        total_orders_per_day = daily_total_orders // 7 if daily_total_orders else 0
        
        ws_date = entry.week_start_date
        if isinstance(ws_date, str):
            ws_date = date.fromisoformat(ws_date[:10])
        we_date = ws_date + timedelta(days=6)

        existing_rows = session.execute(
            select(AdSpend).where(
                and_(
                    AdSpend.company_id == company_id,
                    func.trim(AdSpend.product_sku) == clean_sku,
                    AdSpend.channel == channel,
                    AdSpend.spend_date >= ws_date,
                    AdSpend.spend_date <= we_date,
                )
            )
        ).scalars().all()
        existing_by_date = {row.spend_date: row for row in existing_rows}

        daily_entries = []
        for i in range(7):
            current_date = ws_date + timedelta(days=i)
            existing = existing_by_date.get(current_date)

            spent = existing.spent if existing else 0.0
            budget = existing.budget if existing else 0.0
            orders_with_ads = existing.orders_with_ads if existing else orders_per_day
            total_orders = existing.total_orders if existing else total_orders_per_day
            
            daily_entries.append(AdSpendCreate(
                ads_group_id=entry.ads_group_id,
                product_sku=clean_sku,
                channel=channel,
                marketplace=marketplace,
                spend_date=current_date,
                budget=budget,
                spent=spent,
                orders_with_ads=orders_with_ads,
                total_orders=total_orders,
                ads_category=entry.ads_category
            ))

        return AdsService.upsert_batch(
            session, company_id, daily_entries, commit=commit
        )

    @staticmethod
    def get_weekly_grid(session: Session, company_id: int, week_start: date, product_sku: Optional[str] = None) -> List[AdSpendWeeklyGrid]:
        """
        Returns data for a 7-day grid starting at week_start.
        """
        week_end = week_start + timedelta(days=6)

        query = select(AdSpend).where(
            AdSpend.company_id == company_id,
            AdSpend.spend_date >= week_start,
            AdSpend.spend_date <= week_end,
        )
        records = session.execute(query).scalars().all()
        from app.modules.inventory.models import Inventory

        products_by_sku, group_context = AdsService._load_spend_product_context(
            session, company_id, records
        )

        grouped: Dict[Tuple, Dict] = {}
        for record in records:
            ads_cat = record.ads_category
            clean_sku, row_marketplace, product, effective_group_id, members = AdsService._resolve_record_product(
                record, products_by_sku, group_context
            )
            primary = str(product["primary_sku"] or clean_sku) if product else clean_sku
            # Two voltage SKUs in one campaign form one product row; unrelated
            # products in the same store campaign must remain separate.
            product_key = ("product", product["id"]) if product else ("sku", clean_sku)
            row_key = (product_key, row_marketplace)
            if row_key not in grouped:
                grouped[row_key] = {
                    "ads_group_id": product["id"] if product else effective_group_id,
                    "group_code": product["code"] if product else None,
                    "product_sku": primary,
                    "product_name": str(product["name"] or "") if product else "",
                    "marketplace": row_marketplace,
                    "ads_category": ads_cat,
                    "member_skus": members,
                    "records": [],
                }
            else:
                if grouped[row_key]["ads_category"] != ads_cat:
                    grouped[row_key]["ads_category"] = "UNIFICADO"
                if grouped[row_key]["ads_group_id"] != effective_group_id and product:
                    grouped[row_key]["ads_group_id"] = product["id"]
                grouped[row_key]["member_skus"] = sorted(
                    set(grouped[row_key]["member_skus"]) | set(members)
                )
            grouped[row_key]["records"].append(record)

        if product_sku:
            target = product_sku.strip()
            grouped = {key: row for key, row in grouped.items() if target in row["member_skus"]}

        all_member_skus = sorted(
            {
                sku
                for row in grouped.values()
                for sku in row.get("member_skus", [])
                if isinstance(sku, str) and sku.strip()
            }
        )

        mat_id_to_sku = AdsService._material_id_to_sku_map(session, company_id, all_member_skus)

        real_sales_map = defaultdict(lambda: defaultdict(set))
        from collections import Counter
        real_items_map = defaultdict(lambda: Counter())
        revenue_map = defaultdict(lambda: defaultdict(float))
        sales = session.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= week_start,
                Sale.issue_date <= week_end,
            )
        ).scalars().all()
        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )
        for sale in sales:
            try:
                is_valid = is_sale_status_valid(sale.status)
                actual_date = AdsService._normalize_sale_date(sale.issue_date)

                sale_marketplace = AdsService._normalize_marketplace(sale.channel) or "GLOBAL"
                items = AnalyticsService._resolve_sale_items(sale, sale_items_map)
                raw_item_vals = [
                    float(it.get("total") or 0)
                    or (float(it.get("price") or 0) * (float(it.get("quantity") or 0) or 1.0))
                    for it in items
                ]
                sale_items_raw_sum = sum(raw_item_vals)
                skus_in_sale = set()
                for item, raw_item_total in zip(items, raw_item_vals):
                    raw_code = item.get("code")
                    if raw_code is None:
                        continue
                    code_str = str(raw_code).strip()
                    sku_match = None
                    if code_str in all_member_skus:
                        sku_match = code_str
                    elif code_str in mat_id_to_sku:
                        sku_match = mat_id_to_sku[code_str]

                    if sku_match:
                        skus_in_sale.add(sku_match)
                        qty = float(item.get("quantity") or 0) or 1.0
                        item_total = AdsService._allocate_sale_item_revenue(
                            sale, raw_item_total, sale_items_raw_sum
                        )
                        if is_valid:
                            real_items_map[(sku_match, sale_marketplace)][actual_date] += int(qty)
                            revenue_map[(sku_match, sale_marketplace)][actual_date] += item_total

                for sale_sku in skus_in_sale:
                    if is_valid:
                        real_sales_map[(sale_sku, sale_marketplace)][actual_date].add(sale.id)
            except Exception:
                continue

        unique_skus = all_member_skus
        name_map: Dict[str, str] = {}
        if unique_skus:
            name_query = (
                select(func.trim(SaleItem.code), SaleItem.name)
                .where(
                    SaleItem.company_id == company_id,
                    func.trim(SaleItem.code).in_(unique_skus)
                )
                .order_by(SaleItem.id.desc())
            )
            name_results = session.execute(name_query).all()
            for code, name in name_results:
                if code and name and code not in name_map:
                    name_map[code] = name

            missing_skus = [s for s in unique_skus if s not in name_map]
            if missing_skus:
                inv_query = select(func.trim(Inventory.sku), Inventory.product_name).where(
                    Inventory.company_id == company_id,
                    func.trim(Inventory.sku).in_(missing_skus)
                )
                inv_results = session.execute(inv_query).all()
                for sku, name in inv_results:
                    if sku and name and sku not in name_map:
                        name_map[sku] = name

        from app.modules.sales.goals_service import GoalsService
        from app.modules.sales.period_utils import get_period_number
        import json
        
        week_end = week_start + timedelta(days=6)
        goal = GoalsService.get_goal_by_period(session, week_end.year, week_end.month, company_id)
        if not goal:
            prev_month = week_end.month - 1 if week_end.month > 1 else 12
            prev_year = week_end.year if week_end.month > 1 else week_end.year - 1
            goal = GoalsService.get_goal_by_period(session, prev_year, prev_month, company_id)
        
        goal_products = {}
        if goal and goal.id:
            products = GoalsService.get_goal_products(session, goal.id)
            for p in products:
                sku = str(p.product_code).strip()
                goal_products[sku] = {
                    "weekly_config": p.weekly_config
                }
        
        current_period = get_period_number(week_end)

        results = []
        for row in grouped.values():
            day_records = row["records"]
            primary_sku = str(row["product_sku"]).strip()
            row_marketplace = AdsService._normalize_marketplace(str(row.get("marketplace") or "")) or "GLOBAL"
            member_skus = [
                str(sku).strip()
                for sku in row.get("member_skus", [])
                if isinstance(sku, str) and sku.strip()
            ] or [primary_sku]
            days_list = []
            total_budget = 0.0
            total_spent = 0.0
            total_revenue = 0.0
            total_ads_revenue = 0.0
            total_orders_with_ads = 0
            total_orders = 0
            total_impressions = 0
            total_clicks = 0
            total_revenue_funnel = 0.0
            total_items_sold = 0
            weekly_add_to_cart = 0

            merged_days = defaultdict(lambda: {"budget": 0.0, "spent": 0.0, "orders_with_ads": 0, "total_orders": 0, "impressions": 0, "clicks": 0, "revenue": 0.0, "items_sold": 0, "add_to_cart": 0})
            for r in day_records:
                d_key = r.spend_date
                merged_days[d_key]["budget"] += r.budget
                merged_days[d_key]["spent"] += r.spent
                merged_days[d_key]["orders_with_ads"] += r.orders_with_ads
                merged_days[d_key]["total_orders"] += r.total_orders
                merged_days[d_key]["impressions"] += r.impressions
                merged_days[d_key]["clicks"] += r.clicks
                merged_days[d_key]["revenue"] += r.revenue
                merged_days[d_key]["items_sold"] += r.items_sold
                merged_days[d_key]["add_to_cart"] += (r.add_to_cart or 0)

            total_items = 0
            day_inputs = []
            for i in range(7):
                d = week_start + timedelta(days=i)
                m = merged_days.get(d, {"budget": 0.0, "spent": 0.0, "orders_with_ads": 0, "total_orders": 0, "impressions": 0, "clicks": 0, "revenue": 0.0, "items_sold": 0, "add_to_cart": 0})
                real_total = len(set().union(*(real_sales_map[(sku_member, row_marketplace)][d] for sku_member in member_skus)))
                real_total_items = sum(real_items_map[(sku_member, row_marketplace)][d] for sku_member in member_skus)
                day_revenue = sum(revenue_map[(sku_member, row_marketplace)][d] for sku_member in member_skus)
                day_inputs.append((d, m, real_total, real_total_items, day_revenue))

            # ACOS uses ERP valid revenue proportional to orders_with_ads (Option 1),
            # with weekly spillover reconciliation so Ads revenue never exceeds ERP revenue.
            daily_ads_revenues, total_ads_revenue = AdsService._reconcile_ads_revenue(
                [(day_revenue, real_total, m["orders_with_ads"]) for _, m, real_total, _, day_revenue in day_inputs]
            )

            for (d, m, real_total, real_total_items, day_revenue), day_ads_revenue in zip(day_inputs, daily_ads_revenues):
                day_acos = (m["spent"] / day_ads_revenue * 100) if day_ads_revenue > 0 else None
                day_tacos = (m["spent"] / day_revenue * 100) if day_revenue > 0 else None

                grid_day = AdSpendDailyGrid(
                    date=d,
                    budget=m["budget"],
                    spent=m["spent"],
                    orders_with_ads=m["orders_with_ads"],
                    total_orders=real_total,
                    total_items=real_total_items,
                    impressions=m["impressions"],
                    clicks=m["clicks"],
                    revenue=day_ads_revenue,
                    total_sales_revenue=day_revenue,
                    sources=[{
                        "product_sku": r.product_sku.strip(),
                        **{field: getattr(r, field) or 0 for field in (
                            "budget", "spent", "orders_with_ads", "total_orders",
                            "impressions", "clicks", "revenue", "items_sold", "add_to_cart",
                        )},
                    } for r in day_records if r.spend_date == d],
                    items_sold=m["items_sold"],
                    add_to_cart=m["add_to_cart"],
                    acos=round(day_acos, 1) if day_acos is not None else None,
                    tacos=round(day_tacos, 1) if day_tacos is not None else None,
                )
                days_list.append(grid_day)
                total_budget += grid_day.budget
                total_spent += grid_day.spent
                total_revenue += day_revenue
                total_orders_with_ads += grid_day.orders_with_ads
                total_orders += grid_day.total_orders
                total_items += grid_day.total_items
                total_impressions += grid_day.impressions
                total_clicks += grid_day.clicks
                total_items_sold += grid_day.items_sold
                weekly_add_to_cart += grid_day.add_to_cart

            total_revenue_funnel = total_ads_revenue
            weekly_acos = (total_spent / total_ads_revenue * 100) if total_ads_revenue > 0 else None
            weekly_tacos = (total_spent / total_revenue * 100) if total_revenue > 0 else None
            
            margins = []
            for m_sku in member_skus:
                gp = goal_products.get(m_sku)
                if gp and gp.get("weekly_config"):
                    try:
                        weekly_cfg = json.loads(gp["weekly_config"])
                        for cfg in weekly_cfg:
                            if cfg.get("period") == current_period:
                                margins.append(float(cfg.get("target_margin", 0.0)))
                                break
                    except Exception:
                        pass
                        
            weekly_target_margin = (sum(margins) / len(margins)) if margins else None
            
            weekly_real_margin = None
            if weekly_target_margin is not None and weekly_tacos is not None:
                weekly_real_margin = weekly_target_margin - weekly_tacos

            final_product_name = str(row["product_name"] or name_map.get(primary_sku) or primary_sku)

            results.append(AdSpendWeeklyGrid(
                ads_group_id=row["ads_group_id"],
                group_code=row["group_code"],
                member_skus=member_skus,
                product_sku=primary_sku,
                product_name=final_product_name,
                channel=row_marketplace,
                marketplace=row_marketplace,
                ads_category=row.get("ads_category", "DIARIO"),
                week_start_date=week_start,
                weekly_budget=round(total_budget, 2),
                weekly_spent=round(total_spent, 2),
                weekly_impressions=total_impressions,
                weekly_clicks=total_clicks,
                weekly_revenue=round(total_revenue_funnel, 2),
                weekly_total_sales_revenue=round(total_revenue, 2),
                weekly_items_sold=total_items_sold,
                weekly_add_to_cart=weekly_add_to_cart,
                weekly_acos=round(weekly_acos, 1) if weekly_acos is not None else None,
                weekly_tacos=round(weekly_tacos, 1) if weekly_tacos is not None else None,
                weekly_target_margin=round(weekly_target_margin, 1) if weekly_target_margin is not None else None,
                weekly_real_margin=round(weekly_real_margin, 1) if weekly_real_margin is not None else None,
                total_orders_with_ads=total_orders_with_ads,
                total_orders=total_orders,
                total_items=total_items,
                days=days_list
            ))

        results.sort(key=lambda row: ((row.product_name or "").lower(), (row.marketplace or "").lower(), row.product_sku))
        return results

    @staticmethod
    def get_weekly_grid_range(
        session: Session,
        company_id: int,
        start_date: date,
        end_date: date,
        product_sku: Optional[str] = None,
    ) -> List[AdSpendWeeklyGrid]:
        """Return all weekly grid rows that overlap an inclusive date range.

        The weekly grid has week-level calculations (goals, campaign grouping
        and daily metrics), so the existing week builder remains the source of
        truth. This method consolidates the HTTP round trips into one request
        while preserving the exact row shape used by the planner and dashboard.
        """
        if start_date > end_date:
            return []

        first_week_start = start_date - timedelta(days=start_date.weekday())
        last_week_start = end_date - timedelta(days=end_date.weekday())
        rows: List[AdSpendWeeklyGrid] = []
        current_week_start = first_week_start

        while current_week_start <= last_week_start:
            rows.extend(
                AdsService.get_weekly_grid(
                    session=session,
                    company_id=company_id,
                    week_start=current_week_start,
                    product_sku=product_sku,
                )
            )
            current_week_start += timedelta(days=7)

        return rows

    @staticmethod
    def delete_weekly(
        session: Session,
        company_id: int,
        product_sku: str,
        channel: str,
        week_start: Union[date, str],
        ads_group_id: Optional[int] = None,
        commit: bool = True,
    ) -> int:
        """
        Deletes all 7 daily records for a given SKU, channel and week.
        """
        from datetime import date as dt_date, timedelta
        
        ws_date = week_start
        if isinstance(week_start, str):
            ws_date = dt_date.fromisoformat(week_start[:10])
            
        week_end = ws_date + timedelta(days=6)
        target = product_sku.strip()
        
        conditions = [
            AdSpend.company_id == company_id,
            AdSpend.channel == AdsService._resolve_channel(None, channel),
            AdSpend.spend_date >= ws_date,
            AdSpend.spend_date <= week_end,
        ]
        if ads_group_id is not None:
            conditions.append(AdSpend.ads_group_id == ads_group_id)
            campaign = session.execute(select(AdSpend.id).where(
                *conditions, AdSpend.ads_category == "CAMPANHA",
            ).limit(1)).first()
            products = AdsService._product_groups_by_sku(
                session, company_id, [target], {ads_group_id} if campaign else set(),
            )
            product = products.get(target)
            members = product["member_skus"] if product else [target]
            conditions.append(func.trim(AdSpend.product_sku).in_(members))
        else:
            conditions.append(func.trim(AdSpend.product_sku) == target)

        query = select(AdSpend).where(and_(*conditions))
        records = session.execute(query).scalars().all()
        count = len(records)
        for r in records:
            session.delete(r)
        session.flush()
        if commit:
            session.commit()
        AnalyticsService.clear_cache()
        return count
