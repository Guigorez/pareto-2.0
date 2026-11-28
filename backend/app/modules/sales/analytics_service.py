import json
import re
import unicodedata
from collections import defaultdict
from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

from sqlalchemy import inspect as sa_inspect, text
from sqlmodel import Session, select

from app.core.cache import TTLCache
from app.modules.sales.models import Sale, SaleItem
from app.modules.sales.product_filters import is_excluded_product_name
from app.modules.sales.schemas import (
    ChannelComparisonItem,
    ElasticityPoint,
    ElasticityResponse,
    ElasticitySummary,
    PeriodComparisonResponse,
    ProductComparisonItem,
    ProductPerformance,
    ProductTrendItem,
    ProductTrendPoint,
)


from app.modules.sales.margin_engine import (
    compute_item_economics as _compute_item_economics,
    is_valid_sale_status as _is_valid_sale_status,
    lookup_sku_metric as _lookup_sku_metric,
    normalize_channel_for_config as _normalize_channel_for_config,
    resolve_erp_subsidy_credit as _resolve_erp_subsidy_credit,
    resolve_freight as _resolve_freight,
    resolve_tax_rate as _resolve_tax_rate,
    resolve_taxes as _resolve_taxes,
)
from app.modules.sales.analytics_context import (
    AnalyticsContext,
    get_financial_configs,
    get_product_weights,
    safe_get_product_weights,
    safe_get_tax_credits,
)


def _normalize_search_text(text: str) -> str:
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", str(text))
    without_accents = "".join(c for c in decomposed if not unicodedata.combining(c))
    return without_accents.lower().strip()


class AnalyticsService:
    @staticmethod
    def _allocate_order_revenue(sale: Sale, item_ratio: float) -> float:
        """Allocate the ERP order total, which already includes buyer-paid freight."""
        order_total = (
            getattr(sale, "_original_total_value", None)
            if getattr(sale, "_is_product_filtered", False)
            else sale.total_value
        )
        return float(order_total or 0.0) * item_ratio

    # Cache em memória (TTL default: 5 min, customizável por entrada)
    CACHE_TTL = 300  # segundos
    CACHE_MAX_ENTRIES = 100
    _cache: TTLCache[str, Any] = TTLCache(maxsize=CACHE_MAX_ENTRIES, default_ttl=float(CACHE_TTL))

    @classmethod
    def _get_cached(cls, key: str) -> Optional[Any]:
        return cls._cache.get(key)

    @classmethod
    def clear_cache(cls):
        """Clears the analytics cache and the unified dashboard cache."""
        cls._cache.clear()
        try:
            from app.modules.sales.dashboard_service import get_dashboard_cache
            get_dashboard_cache().clear()
        except Exception:
            pass

    @classmethod
    def _set_cached(cls, key: str, data: Any, ttl: Optional[float] = None):
        cls._cache.set(key, data, ttl=ttl)

    @classmethod
    def get_dashboard_cache_key(
        cls,
        company_id: int,
        start_date: date,
        end_date: date,
        include_products: bool = True,
    ) -> str:
        return f"dashboard_v1_{company_id}_{start_date}_{end_date}_{include_products}"

    @classmethod
    def get_cached_dashboard(
        cls,
        company_id: int,
        start_date: date,
        end_date: date,
        include_products: bool = True,
    ) -> Optional[Any]:
        key = cls.get_dashboard_cache_key(company_id, start_date, end_date, include_products)
        return cls._get_cached(key)

    @classmethod
    def set_cached_dashboard(
        cls,
        company_id: int,
        start_date: date,
        end_date: date,
        data: Any,
        include_products: bool = True,
    ) -> None:
        key = cls.get_dashboard_cache_key(company_id, start_date, end_date, include_products)
        # Se for período histórico (encerrado antes de hoje), cache long de 24h
        # já que dados passados não mudam até o próximo sync.
        # Se for período aberto (hoje ou futuro), cache de 60s.
        today = date.today()
        ttl = 86400.0 if end_date < today else 60.0
        cls._set_cached(key, data, ttl=ttl)

    @staticmethod
    def _get_financial_configs(session: Session, company_id: int) -> Dict[str, Any]:
        return get_financial_configs(session, company_id)

    @staticmethod
    def _resolve_item_commission(unit_price: float, quantity: float, channel_name: str, configs: Dict[str, Any]) -> float:
        """
        Resolves commission for an item based on its unit price and specific marketplace rules.
        """
        from app.modules.sales.margin_engine import resolve_commission
        return resolve_commission(unit_price, quantity, channel_name, configs)

    @staticmethod
    def _get_inventory_costs(session: Session, company_id: int) -> Dict[str, float]:
        """
        Recupera os custos reais dos produtos da tabela de inventário (source of truth).
        """
        costs, _ = AnalyticsService._get_inventory_indexes(session, company_id)
        return costs

    @staticmethod
    def _build_inventory_indexes(
        items: List[Any],
    ) -> Tuple[Dict[str, float], Dict[str, str]]:
        """Build the cost and SKU-to-material indexes from one inventory read."""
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

    @staticmethod
    def _get_inventory_indexes(
        session: Session, company_id: int
    ) -> Tuple[Dict[str, float], Dict[str, str]]:
        """Load inventory once and build both indexes used by sales analytics."""
        items = AnalyticsService._get_inventory_items(session, company_id)
        return AnalyticsService._build_inventory_indexes(items)

    @staticmethod
    def _get_inventory_items(session: Session, company_id: int) -> List[Any]:
        """Load the minimal inventory projection needed by sales analytics."""
        from app.modules.inventory.models import Inventory

        return session.execute(
            select(Inventory.material_id, Inventory.sku, Inventory.cost_price).where(
                Inventory.company_id == company_id
            )
        ).all()

    @staticmethod
    def _get_tax_credits(
        session: Session,
        company_id: int,
        sku_to_mat_id: Optional[Dict[str, str]] = None,
    ) -> Dict[str, float]:
        """
        Recupera os créditos tributários dos produtos (source of truth do ProductProfile).
        """
        from app.modules.inventory.models import ProductProfile
        profiles = session.execute(
            select(ProductProfile.product_sku, ProductProfile.tax_credit)
            .where(ProductProfile.company_id == company_id)
        ).all()
        
        # Reuse the inventory index when the caller already loaded it.
        if sku_to_mat_id is None:
            from app.modules.inventory.models import Inventory

            inv_items = session.execute(
                select(Inventory.sku, Inventory.material_id, Inventory.cost_price)
                .where(Inventory.company_id == company_id)
            ).all()
            _, sku_to_mat_id = AnalyticsService._build_inventory_indexes(inv_items)

        credits_dict = {}
        for p in profiles:
            if p.product_sku:
                sku_key = str(p.product_sku).strip()
                val = float(p.tax_credit or 0)
                credits_dict[sku_key] = val
                # Also key by material_id if we have it in inventory
                mat_id = sku_to_mat_id.get(sku_key)
                if mat_id:
                    credits_dict[mat_id] = val
        return credits_dict

    @staticmethod
    def _estimate_marketplace_target_price(
        seed_price: float, 
        fixed_unit_costs: float, 
        freight_rate: float, 
        tax_rate: float, 
        logistics_rate: float, 
        ads_rate: float, 
        target_margin_pct: float, 
        config_ch: str, 
        configs: Dict[str, Any],
        weight_kg: Optional[float] = None,
    ) -> float:
        from app.modules.sales.margin_engine import estimate_marketplace_target_price
        return estimate_marketplace_target_price(
            seed_price=seed_price,
            fixed_unit_costs=fixed_unit_costs,
            freight_rate=freight_rate,
            tax_rate=tax_rate,
            logistics_rate=logistics_rate,
            ads_rate=ads_rate,
            target_margin_pct=target_margin_pct,
            config_ch=config_ch,
            configs=configs,
            weight_kg=weight_kg,
        )

    @staticmethod
    def _get_luneta_shopee_prices(
        session: Session, 
        company_id: int, 
        configs: Dict[str, Any] = None, 
        inv_costs: Dict[str, float] = None, 
        tax_credits: Dict[str, float] = None,
        sku_to_material_id: Dict[str, str] = None
    ) -> dict:
        """
        Returns a mapping of (product_code, period) -> price for Shopee from Luneta's active GoalProducts.
        Calculates the Shopee price based on target_margin from the frontend if configs are provided.
        """
        from app.modules.sales.models import GoalProduct, SmartGoal
        import json
        
        rows = session.execute(
            select(GoalProduct.product_code, GoalProduct.weekly_config)
            .join(SmartGoal, SmartGoal.id == GoalProduct.goal_id)
            .where(SmartGoal.company_id == company_id, SmartGoal.status == "active")
        ).all()
        
        # Safe defaults if not provided (fallback mode)
        configs = configs or {}
        inv_costs = inv_costs or {}
        tax_credits = tax_credits or {}
        sku_to_material_id = sku_to_material_id or {}
        
        tax_rate = _resolve_tax_rate(configs, channel_name="SHOPEE", include_state_difal=False)
        ads_rate = float(configs.get("ads_percent", 0.0)) / 100.0
        order_fixed = float(configs.get("logistics_fixed_per_order", 0.0))
        item_fixed = float(configs.get("logistics_fixed_per_item", 0.0))
        logistics = order_fixed + item_fixed
        freight_rate = float(configs.get("marketplace_SHOPEE_freight", configs.get("freight_percent", 0.0))) / 100.0

        shopee_prices = {}
        for row in rows:
            sku = str(row.product_code).strip()
            if not row.weekly_config or row.weekly_config == "[]":
                continue
                
            material_id = sku_to_material_id.get(sku)
                
            cost = inv_costs.get(material_id, 0.0) if material_id else 0.0
            if cost <= 0:
                cost = inv_costs.get(sku, 0.0)
                
            tax_credit = tax_credits.get(material_id, 0.0) if material_id else 0.0
            if tax_credit <= 0:
                tax_credit = tax_credits.get(sku, 0.0)
                
            fixed_costs = cost + logistics - tax_credit
            
            try:
                weekly_configs = json.loads(row.weekly_config)
                for cfg in weekly_configs:
                    period = cfg.get("period")
                    
                    if period is not None:
                        # Attempt calculation if we have target_margin and cost > 0
                        if "target_margin" in cfg and cost > 0:
                            target_margin_pct = float(cfg.get("target_margin", 20.0)) / 100.0
                            calculated_price = AnalyticsService._estimate_marketplace_target_price(
                                seed_price=cost * 1.5,
                                fixed_unit_costs=fixed_costs,
                                freight_rate=freight_rate,
                                tax_rate=tax_rate,
                                logistics_rate=0,
                                ads_rate=ads_rate,
                                target_margin_pct=target_margin_pct,
                                config_ch="SHOPEE",
                                configs=configs
                            )
                            # Index by both SKU and Material ID
                            shopee_prices[(sku, period)] = round(calculated_price, 2)
                            if material_id:
                                shopee_prices[(material_id, period)] = round(calculated_price, 2)
                        else:
                            # Legacy fallback to just `price` field (which is likely MGL)
                            price = float(cfg.get("price", 0.0))
                            if price > 0:
                                shopee_prices[(sku, period)] = price
                                if material_id:
                                    shopee_prices[(material_id, period)] = price
            except Exception:
                pass
        return shopee_prices

    @staticmethod
    def get_sales_by_period(
        session: Session, start_date: date, end_date: date, company_id: int
    ) -> List[Sale]:

        """
        Recupera vendas do período do banco local (Sincronizado).
        """
        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
            _is_valid_sale_status(),
        )

        return session.execute(query).scalars().all()

    @staticmethod
    def get_raw_sales_data(
        session: Session, start_date: date, end_date: date, company_id: int
    ) -> List[Tuple[Any, ...]]:

        """
        High-performance fetch for large datasets.
        Returns tuples (issue_date, items_json) using normalized sale_items
        when populated and falling back to Sale.items for legacy fixtures,
        excluding terminal sales statuses just like the ORM analytics queries.
        """
        statement = text(
            """
            SELECT id, issue_date, items
            FROM sales
            WHERE company_id = :company_id
              AND issue_date >= :start_date
              AND issue_date <= :end_date
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%CANCEL%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%REFUND%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%REEMBOLS%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%RETURN%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%DEVOLV%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT LIKE '%ESTORN%'
              AND UPPER(TRIM(COALESCE(status, ''))) NOT IN ('NOTFOUND', 'TO_CONFIRM')
            """
        )
        rows = session.execute(statement, {"company_id": company_id, "start_date": start_date, "end_date": end_date}).fetchall()
        if not rows:
            return []

        items_by_sale_id: Dict[int, List[Dict[str, Any]]] = {}
        try:
            conn_fn = getattr(session, "connection", None)
            conn = conn_fn() if callable(conn_fn) else None
            if conn is not None and sa_inspect(conn).has_table("sale_items"):
                sale_ids = [row[0] for row in rows]
                for i in range(0, len(sale_ids), 500):
                    chunk = sale_ids[i : i + 500]
                    item_rows = session.execute(
                        select(
                            SaleItem.sale_id,
                            SaleItem.code,
                            SaleItem.name,
                            SaleItem.quantity,
                            SaleItem.price,
                            SaleItem.cost,
                        ).where(
                            SaleItem.company_id == company_id,
                            SaleItem.sale_id.in_(chunk),
                        )
                    ).all()
                    for s_id, code, name, qty, price, cost in item_rows:
                        items_by_sale_id.setdefault(s_id, []).append(
                            {
                                "code": code,
                                "name": name,
                                "quantity": float(qty or 0),
                                "price": float(price or 0),
                                "cost": float(cost or 0),
                            }
                        )
        except Exception:
            items_by_sale_id = {}

        output: List[Tuple[Any, ...]] = []
        for s_id, issue_date, raw_items in rows:
            norm_items = items_by_sale_id.get(s_id)
            output.append((issue_date, json.dumps(norm_items) if norm_items else raw_items))
        return output


    @staticmethod
    def get_top_products_v2(
        session: Session,
        start_date: date,
        end_date: date,
        company_id: int,
        top_n: int = 10,
        exclude_air_fryer: bool = False,
        sales_data: Optional[List[Sale]] = None,
        inventory_indexes: Optional[Tuple[Dict[str, float], Dict[str, str]]] = None,
        product_search: Optional[str] = None,
        channel: Optional[str] = None,
        channels: Optional[Union[str, List[str]]] = None,
    ) -> Tuple[List[ProductPerformance], float, float, dict]:

        """
        Calcula os Top N produtos (Curva A/Pareto) baseando-se nos dados sincronizados (Sale.items).
        Agrega vendas por nome de produto e ordena por receita.
        Aplica deduções financeiras globais (impostos, taxas, marketing, fixos) para Margem Real.
        """
        # v4 invalidates entries created before image lookup also supported
        # material IDs and multiple stored image URLs.
        search_tokens = (
            _normalize_search_text(product_search).split()
            if product_search and product_search.strip()
            else None
        )

        parsed_channels: List[str] = []
        if channel and channel.strip():
            parsed_channels.extend([c.strip() for c in channel.split(",") if c.strip()])
        if channels:
            if isinstance(channels, str):
                parsed_channels.extend([c.strip() for c in channels.split(",") if c.strip()])
            elif isinstance(channels, (list, tuple, set)):
                for c in channels:
                    if isinstance(c, str):
                        parsed_channels.extend([sub_c.strip() for sub_c in c.split(",") if sub_c.strip()])
        seen_ch = set()
        deduped_ch = []
        for c in parsed_channels:
            norm = c.upper()
            if norm and norm not in seen_ch:
                seen_ch.add(norm)
                deduped_ch.append(c)

        cache_key = f"top_products_v4_{company_id}_{start_date}_{end_date}_{top_n}_{exclude_air_fryer}"
        if search_tokens:
            cache_key += f"_ps_{'_'.join(search_tokens)}"
        if deduped_ch:
            cache_key += f"_ch_{'_'.join(sorted([_normalize_search_text(c.replace(' ANIMO SHOP', '').strip()) for c in deduped_ch]))}"

        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        ctx = AnalyticsContext.load(
            session=session,
            company_id=company_id,
            start_date=start_date,
            end_date=end_date,
            inventory_indexes=inventory_indexes,
        )
        configs = ctx.configs
        inv_costs = ctx.inv_costs
        sku_to_material_id = ctx.sku_to_material_id
        tax_credits = ctx.tax_credits
        product_weights = ctx.product_weights
        sku_to_image = ctx.sku_to_image
        _hidden_ids = ctx.hidden_material_ids
        ads_by_key = ctx.ads_by_key
        _ads_group_map = ctx.ads_group_map
        _group_names = ctx.group_names
        ads_lookup = ctx.ads_lookup

        
        # 1. Fetch Sales within period
        if sales_data is None:
            query = select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
                _is_valid_sale_status(),
            )
            sales = session.execute(query).scalars().all()
            if deduped_ch:
                norm_targets = [_normalize_search_text(c.replace(" ANIMO SHOP", "").strip()) for c in deduped_ch]
                sales = [
                    s for s in sales
                    if any(nt in _normalize_search_text((s.channel or "").replace(" ANIMO SHOP", "").strip()) for nt in norm_targets)
                ]
        else:
            sales = sales_data

        # Bulk-fetch SaleItem rows for all sales (one query)
        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        # 2. Aggregate Data
        # Accumulators
        product_stats = defaultdict(lambda: {
            "name": "", "revenue": 0.0, "cost": 0.0, "quantity": 0, "orders": set(), "deductions": 0.0, "tax_credit": 0.0
        })
        
        channel_totals = defaultdict(lambda: {"revenue": 0.0, "cost": 0.0, "deductions": 0.0, "tax_credit": 0.0, "ads_total": 0.0})

        for sale in sales:
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"
            config_ch = _normalize_channel_for_config(channel_name)
            
            freight_rate = float(configs.get(f"marketplace_{config_ch}_freight", configs.get("freight_percent", 0.0))) / 100.0

            # Distribute freight proportionally across items in this sale
            sale_item_rows = sale_items_map.get(sale.id or 0, [])

            # If no sale_item rows yet, fall back to JSON parsing
            if not sale_item_rows:
                json_items = AnalyticsService._parse_sale_items(sale)
                sale_item_rows_raw = json_items
                use_raw = True
            else:
                sale_item_rows_raw = sale_item_rows  # type: ignore[assignment]
                use_raw = False

            # Compute sum of item totals for proportional freight distribution
            item_totals: List[float] = []
            
            for item in sale_item_rows_raw:
                t = 0.0
                if use_raw:
                    t = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))  # type: ignore[union-attr]
                else:
                    t = float(item.price or 0) * float(item.quantity or 0)  # type: ignore[union-attr]
                item_totals.append(t)
                
            items_revenue_sum = sum(item_totals) or 1.0

            for idx, item in enumerate(sale_item_rows_raw):
                if use_raw:
                    name = (item.get("name") or "Produto Desconhecido").strip()  # type: ignore[union-attr]
                    if exclude_air_fryer and is_excluded_product_name(name):
                        continue
                    raw_code = str(item.get("code") or "").strip()  # type: ignore[union-attr]
                    code = sku_to_material_id.get(raw_code, raw_code)
                    total = item_totals[idx]
                    qty = float(item.get("quantity") or 0)  # type: ignore[union-attr]
                    item_real_commission: Optional[float] = None
                    item_cost_fallback = float(item.get("cost_price") or item.get("cost") or 0)  # type: ignore[union-attr]
                else:
                    name = (item.name or "Produto Desconhecido").strip()  # type: ignore[union-attr]
                    if exclude_air_fryer and is_excluded_product_name(name):
                        continue
                    raw_code = str(item.code or "").strip()  # type: ignore[union-attr]
                code = sku_to_material_id.get(raw_code, raw_code)
                
                # We calculate the real total using the Sale's total_value distributed proportionally
                revenue_ratio = (item_totals[idx] / items_revenue_sum) if items_revenue_sum > 0 else 0
                total = AnalyticsService._allocate_order_revenue(sale, revenue_ratio)
                
                qty = float(item.get("quantity") or 0) if use_raw else float(item.quantity or 0)
                item_real_commission = None if use_raw else getattr(item, "real_commission", None)
                item_cost_fallback = float(item.get("cost_price") or item.get("cost") or 0) if use_raw else float(getattr(item, "cost", 0))

                key = code if code else name

                # Filter by product search tokens if provided
                if search_tokens:
                    item_search_str = f"{name} {code} {raw_code}"
                    norm_item = _normalize_search_text(item_search_str)
                    if not all(token in norm_item for token in search_tokens):
                        continue

                # Skip hidden products
                if key in _hidden_ids:
                    continue

                # Priority: Inventory Table > SaleItem.cost > JSON cost
                cost_price = inv_costs.get(code)
                if cost_price is None:
                    cost_price = item_cost_fallback
                cost_price = float(cost_price or 0.0)
                total_cost = cost_price * qty

                unit_price = total / qty if qty > 0 else 0.0
                if item_real_commission is not None:
                    commission_amount = abs(float(item_real_commission))
                    erp_subsidy_credit = 0.0
                else:
                    commission_amount = AnalyticsService._resolve_item_commission(unit_price, qty, channel_name, configs)
                    erp_subsidy_credit = _resolve_erp_subsidy_credit(total, channel_name, configs)
                
                # Freight for this item based on item total / product weight rules
                item_weight = product_weights.get(code) or product_weights.get(raw_code)
                item_freight = _resolve_freight(
                    item_total=total,
                    revenue_ratio=revenue_ratio,
                    configs=configs,
                    channel_name=channel_name,
                    real_freight=None if use_raw else getattr(sale, "real_freight", None),
                    use_raw=use_raw,
                    unit_price=unit_price,
                    quantity=qty,
                    weight_kg=item_weight,
                )

                item_taxes = _resolve_taxes(
                    total,
                    configs,
                    channel_name=channel_name,
                    uf=getattr(sale, "uf", None),
                )
                
                # Logistics cost: (fixed_per_order * proportional_revenue) + (fixed_per_item * quantity)
                order_fixed = float(configs.get("logistics_fixed_per_order", 0.0))
                item_fixed = float(configs.get("logistics_fixed_per_item", 0.0))
                logistics_cost = (order_fixed * revenue_ratio) + (item_fixed * qty)

                item_deductions = commission_amount - \
                                  erp_subsidy_credit + \
                                  item_freight + \
                                  item_taxes + \
                                  logistics_cost
                
                credit_unit = tax_credits.get(code, 0.0) if code else 0.0

                stats = product_stats[key]
                if not stats["name"]:
                    stats["name"] = name

                # Accumulate per-channel revenue for ads distribution
                ch_rev_key = f"_ch_{channel_name}"
                stats[ch_rev_key] = float(stats.get(ch_rev_key, 0.0)) + total

                stats["revenue"] = float(stats["revenue"]) + total
                stats["cost"] = float(stats["cost"]) + total_cost
                stats["deductions"] = float(stats.get("deductions", 0.0)) + item_deductions
                
                stats["tax_credit"] = float(stats.get("tax_credit", 0.0)) + (credit_unit * qty)
                
                stats["quantity"] = int(stats["quantity"]) + int(qty)
                stats["orders"].add(sale.id)

                ch_name_clean = channel_name.replace(" ANIMO SHOP", "").strip()
                channel_totals[ch_name_clean]["revenue"] += total
                channel_totals[ch_name_clean]["cost"] += total_cost
                channel_totals[ch_name_clean]["deductions"] += item_deductions
                channel_totals[ch_name_clean]["tax_credit"] += (credit_unit * qty)

        # Pre-calculate active group members per channel to distribute ads fairly
        group_channel_active_members = defaultdict(lambda: defaultdict(int))
        for k, stats in product_stats.items():
            _grp_info = _ads_group_map.get(str(k))
            if _grp_info:
                _primary_mat = str(_grp_info[0])
                for ch_key in stats.keys():
                    if ch_key.startswith("_ch_") and float(stats[ch_key]) > 0:
                        group_channel_active_members[_primary_mat][ch_key[4:]] += 1

        # 3. Convert to List and Sort
        results = []
        for key, stats in product_stats.items():
            name = stats["name"]
            revenue = float(stats["revenue"])
            cost = float(stats["cost"])
            qty = int(stats["quantity"])
            deductions = float(stats.get("deductions", 0.0))
            tax_credit_total = float(stats.get("tax_credit", 0.0))

            # Add real ads spend for this product — ONLY from channels where it had sales
            ads_total = 0.0
            # Determine which channels this product actually sold on
            _product_channels = {
                k[4:]  # strip "_ch_" prefix to get channel name
                for k in stats.keys()
                if k.startswith("_ch_") and float(stats[k]) > 0
            }
            # Check if this product belongs to an ads group
            _grp_info = _ads_group_map.get(str(key))
            if _grp_info:
                # Use primary's material_id to find spend, then divide by active member count in that channel
                _primary_mat = str(_grp_info[0])
                for channel_name in _product_channels:
                    ch_spent = ads_by_key.get(_primary_mat, {}).get(channel_name, 0.0)
                    active_members = group_channel_active_members[_primary_mat][channel_name]
                    ch_ads = ch_spent / max(active_members, 1)
                    ads_total += ch_ads
                    if search_tokens:
                        ch_clean = channel_name.replace(" ANIMO SHOP", "").strip()
                        channel_totals[ch_clean]["ads_total"] += ch_ads
            else:
                # No group: direct lookup by material_id/SKU
                lookup_key = str(key)
                for channel_name in _product_channels:
                    ch_ads = ads_by_key.get(lookup_key, {}).get(channel_name, 0.0)
                    ads_total += ch_ads
                    if search_tokens:
                        ch_clean = channel_name.replace(" ANIMO SHOP", "").strip()
                        channel_totals[ch_clean]["ads_total"] += ch_ads
            
            # Real Margin calculation: CMV + deductions + real ads spend
            real_profit = revenue - cost - deductions - ads_total + tax_credit_total
            margin_pct = (real_profit / revenue * 100) if revenue > 0 else 0.0
            tacos = (ads_total / revenue * 100) if revenue > 0 else 0.0
            # For product ranking, ACOS uses the same product-level revenue base available in the period.
            acos = (ads_total / revenue * 100) if revenue > 0 else 0.0
            
            results.append(
                {
                    "product_sku": key,
                    "product_name": name,
                    "orders_count": len(stats["orders"]),
                    "items_sold": qty,
                    "total_revenue": revenue,
                    "margin_percent": round(margin_pct, 1),
                    "acos": round(acos, 1),
                    "tacos": round(tacos, 1),
                    "image_url": sku_to_image.get(str(key).strip()) if key else None,
                    "_ads_total": ads_total,
                    "_cost": cost,
                    "_deductions": deductions,
                    "_tax_credit": tax_credit_total,
                }
            )

        # Sort by Revenue Descending
        results.sort(key=lambda x: x["total_revenue"], reverse=True)

        norm_channel_targets = (
            [_normalize_search_text(c.replace(" ANIMO SHOP", "").strip()) for c in deduped_ch]
            if deduped_ch
            else None
        )
        if search_tokens:
            total_ads = sum(r["_ads_total"] for r in results)
        else:
            total_ads = 0.0
            for (mat_id, ch_name), spent in ads_lookup.items():
                ch_name_clean = ch_name.replace(" ANIMO SHOP", "").strip()
                if norm_channel_targets and not any(
                    nt in _normalize_search_text(ch_name_clean) for nt in norm_channel_targets
                ):
                    continue
                channel_totals[ch_name_clean]["ads_total"] += spent
                total_ads += spent

        total_revenue_overall = sum(r["total_revenue"] for r in results)
        total_cost_overall = sum(r["_cost"] + r["_deductions"] - r["_tax_credit"] for r in results) + total_ads

        AnalyticsService._set_cached(cache_key, (results[:top_n], float(total_revenue_overall), float(total_cost_overall), dict(channel_totals)))
        return [ProductPerformance(**p) for p in results[:top_n]], float(total_revenue_overall), float(total_cost_overall), dict(channel_totals)


    @staticmethod
    def get_product_channel_breakdown(
        session: Session,
        sku: str,
        start_date: date,
        end_date: date,
        company_id: int,
        channel: Optional[str] = None,
        channels: Optional[Union[str, List[str]]] = None,
    ) -> List[dict]:

        configs = AnalyticsService._get_financial_configs(session, company_id)

        # Resolve target product identifiers (sku and material_id) from inventory
        from app.modules.inventory.models import Inventory
        from sqlalchemy import func as sa_func

        inventory_items = AnalyticsService._get_inventory_items(session, company_id)
        inv_costs, sku_to_material_id = AnalyticsService._build_inventory_indexes(
            inventory_items
        )
        tax_credits = AnalyticsService._get_tax_credits(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )
        product_weights = get_product_weights(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )
        
        clean_sku = sku.strip()
        is_all_products = clean_sku.upper() == "ALL"
        
        target_material_id = None
        target_sku = None
        inv_item = None
        
        if not is_all_products:
            inv_item = next(
                (
                    item
                    for item in inventory_items
                    if (
                        item.sku is not None
                        and str(item.sku).strip() == clean_sku
                    )
                    or (
                        clean_sku.isdigit()
                        and item.material_id == int(clean_sku)
                    )
                ),
                None,
            )

            target_material_id = str(inv_item.material_id) if inv_item else None
            target_sku = inv_item.sku.strip() if inv_item and inv_item.sku else None

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
            _is_valid_sale_status(),
        )

        sales = session.execute(query).scalars().all()

        parsed_channels: List[str] = []
        if channel and channel.strip():
            parsed_channels.extend([c.strip() for c in channel.split(",") if c.strip()])
        if channels:
            if isinstance(channels, str):
                parsed_channels.extend([c.strip() for c in channels.split(",") if c.strip()])
            elif isinstance(channels, (list, tuple, set)):
                for c in channels:
                    if isinstance(c, str):
                        parsed_channels.extend([sub_c.strip() for sub_c in c.split(",") if sub_c.strip()])
        seen_ch = set()
        deduped_ch = []
        for c in parsed_channels:
            norm = c.upper()
            if norm and norm not in seen_ch:
                seen_ch.add(norm)
                deduped_ch.append(c)

        active_channels = [
            c for c in deduped_ch
            if _normalize_search_text(c.replace(" ANIMO SHOP", "").strip()) not in ("todos", "all", "todos os canais")
        ]

        if active_channels:
            norm_targets = [_normalize_search_text(c.replace(" ANIMO SHOP", "").strip()) for c in active_channels]
            sales = [
                s for s in sales
                if any(nt in _normalize_search_text((s.channel or "").replace(" ANIMO SHOP", "").strip()) for nt in norm_targets)
            ]

        # Bulk-fetch SaleItem rows for all sales
        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        channel_stats: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {
                "revenue": 0.0,
                "cost": 0.0,
                "commission": 0.0,
                "erp_subsidy": 0.0,
                "freight": 0.0,
                "taxes": 0.0,
                "logistics": 0.0,
                "tax_credit": 0.0,
                "difal": 0.0,
                "quantity": 0,
                "orders": set(),
            }
        )

        # Fetch shopee prices once before the loop if needed

        for sale in sales:
            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"

            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            rows_to_iter = AnalyticsService._parse_sale_items(sale) if use_raw else sale_item_rows  # type: ignore[assignment]

            # Compute item totals for proportional freight
            item_totals_local: List[float] = []
            for item in rows_to_iter:
                if use_raw:
                    t = float(item.get("total") or 0) or (float(item.get("price") or 0) * float(item.get("quantity") or 0))  # type: ignore[union-attr]
                else:
                    t = float(item.price or 0) * float(item.quantity or 0)  # type: ignore[union-attr]
                item_totals_local.append(t)
            items_revenue_sum = sum(item_totals_local) or 1.0

            for idx, item in enumerate(rows_to_iter):
                if use_raw:
                    code = str(item.get("code") or "").strip()  # type: ignore[union-attr]
                    if not is_all_products and code != clean_sku and code != target_material_id and code != target_sku:
                        continue
                    qty = float(item.get("quantity") or 0)  # type: ignore[union-attr]
                    item_real_commission_val: Optional[float] = None
                    item_cost_fb = float(item.get("cost_price") or item.get("cost") or 0)  # type: ignore[union-attr]
                else:
                    code = str(item.code or "").strip()  # type: ignore[union-attr]
                    if not is_all_products and code != clean_sku and code != target_material_id and code != target_sku:
                        continue
                    qty = float(item.quantity or 0)  # type: ignore[union-attr]
                    item_real_commission_val = item.real_commission  # type: ignore[union-attr]
                    item_cost_fb = float(item.cost or 0)  # type: ignore[union-attr]

                revenue_ratio = item_totals_local[idx] / items_revenue_sum
                total = AnalyticsService._allocate_order_revenue(sale, revenue_ratio)

                cost_price = inv_costs.get(code)
                if cost_price is None:
                    cost_price = item_cost_fb
                total_cost = cost_price * qty

                unit_price = total / qty if qty > 0 else 0.0
                if item_real_commission_val is not None:
                    commission_amount = abs(float(item_real_commission_val))
                    erp_subsidy_credit = 0.0
                else:
                    commission_amount = AnalyticsService._resolve_item_commission(unit_price, qty, channel_name, configs)
                    erp_subsidy_credit = _resolve_erp_subsidy_credit(total, channel_name, configs)
                
                item_weight = product_weights.get(code) or product_weights.get(
                    sku_to_material_id.get(code, "")
                )
                item_freight = _resolve_freight(
                    item_total=total,
                    revenue_ratio=revenue_ratio,
                    configs=configs,
                    channel_name=channel_name,
                    real_freight=None if use_raw else getattr(sale, "real_freight", None),
                    use_raw=use_raw,
                    unit_price=unit_price,
                    quantity=qty,
                    weight_kg=item_weight,
                )
                
                item_taxes = _resolve_taxes(
                    total,
                    configs,
                    channel_name=channel_name,
                    uf=getattr(sale, "uf", None),
                )
                order_fixed = float(configs.get("logistics_fixed_per_order", 0.0))
                item_fixed = float(configs.get("logistics_fixed_per_item", 0.0))
                item_logistics = (order_fixed * revenue_ratio) + (item_fixed * qty)

                item_difal = 0.0
                sale_difal = getattr(sale, "difal_amount", 0)
                if sale_difal and float(sale_difal) > 0:
                    item_difal = float(sale_difal) * revenue_ratio

                stats = channel_stats[channel_name]
                stats["revenue"] = float(stats["revenue"]) + total
                stats["cost"] = float(stats["cost"]) + total_cost
                stats["commission"] = float(stats["commission"]) + commission_amount
                stats["erp_subsidy"] = float(stats["erp_subsidy"]) + erp_subsidy_credit
                stats["freight"] = float(stats["freight"]) + item_freight
                stats["taxes"] = float(stats["taxes"]) + item_taxes
                stats["logistics"] = float(stats["logistics"]) + item_logistics
                stats["difal"] = float(stats["difal"]) + item_difal
                
                credit_unit = tax_credits.get(code, 0.0) if code else 0.0
                stats["tax_credit"] = float(stats.get("tax_credit", 0.0)) + (credit_unit * qty)
                
                stats["quantity"] = int(stats["quantity"]) + int(qty)
                stats["orders"].add(sale.id)

                city_val = sale.city.strip() if sale.city else ""
                uf_val = sale.uf.strip() if sale.uf else ""
                if city_val and uf_val:
                    city_label = f"{city_val} - {uf_val}"
                elif city_val:
                    city_label = city_val
                elif uf_val:
                    city_label = uf_val
                else:
                    city_label = "Não Informado"
                
                if "city_sales" not in stats:
                    stats["city_sales"] = defaultdict(float)
                stats["city_sales"][city_label] += total

        from app.modules.sales.ads_service import AdsService
        from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem

        ads_lookup = AdsService.get_ads_lookup(
            session,
            company_id,
            start_date,
            end_date,
            sku_to_material_id=sku_to_material_id,
        )

        # Resolve ads key: check if this SKU belongs to an AdsProductGroup
        # If so, use the primary_sku of the group and divide spend by member count
        clean_sku = sku.strip()
        _ads_divisor = 1
        _lookup_sku = clean_sku

        # Reuse the inventory row loaded while resolving the requested product.
        # This avoids two identical inventory queries for the common no-group
        # path. A different lookup is still made when a group primary SKU wins.
        _inv_item = inv_item
        _sku_for_group_lookup = _inv_item.sku.strip() if _inv_item else clean_sku

        _group_item = session.execute(
            select(AdsProductGroupItem)
            .join(AdsProductGroup, AdsProductGroup.id == AdsProductGroupItem.group_id)
            .where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroup.company_id == company_id,
                AdsProductGroup.status == "active",
                ~AdsProductGroup.code.startswith("CAMP-"),
                sa_func.trim(AdsProductGroupItem.product_sku) == _sku_for_group_lookup,
            )
            .order_by(
                (AdsProductGroup.channel == "GLOBAL").desc(),
                AdsProductGroupItem.is_primary.desc(),
                AdsProductGroup.id.asc(),
            )
        ).scalars().first()

        if _group_item:
            _member_count = session.execute(
                select(sa_func.count(AdsProductGroupItem.id)).where(
                    AdsProductGroupItem.company_id == company_id,
                    AdsProductGroupItem.group_id == _group_item.group_id
                )
            ).scalar_one()
            _ads_divisor = max(int(_member_count), 1)

            _primary_item = session.execute(
                select(AdsProductGroupItem.product_sku).where(
                    AdsProductGroupItem.company_id == company_id,
                    AdsProductGroupItem.group_id == _group_item.group_id,
                    AdsProductGroupItem.is_primary == True
                ).order_by(AdsProductGroupItem.id.asc())
            ).scalars().first()
            if _primary_item:
                _lookup_sku = _primary_item.strip()

        if _inv_item and _lookup_sku == clean_sku:
            _mat_id_row = _inv_item.material_id
        else:
            _mat_id_row = session.execute(
                select(Inventory.material_id).where(
                    Inventory.company_id == company_id,
                    sa_func.trim(Inventory.sku) == _lookup_sku,
                ).order_by(Inventory.id.asc())
            ).scalars().first()
        _ads_key = str(_mat_id_row) if _mat_id_row is not None else _lookup_sku

        results = []
        for ch_name, stats in channel_stats.items():
            revenue = float(stats["revenue"])
            cost = float(stats["cost"])
            comm = float(stats["commission"])
            erp_subsidy = float(stats.get("erp_subsidy", 0.0))
            freight = float(stats["freight"])
            taxes = float(stats["taxes"])
            logistics = float(stats["logistics"])
            tax_credit_total = float(stats.get("tax_credit", 0.0))
            
            # Lookup via group primary's material_id, then divide by member count
            _ads_total = ads_lookup.get((_ads_key, ch_name), 0.0)
            if _ads_total == 0.0 and _ads_key != _lookup_sku:
                _ads_total = ads_lookup.get((_lookup_sku, ch_name), 0.0)
            ads_spent = _ads_total / _ads_divisor
            
            real_profit = revenue - cost - comm + erp_subsidy - freight - taxes - logistics - ads_spent + tax_credit_total
            margin_pct = (real_profit / revenue * 100) if revenue > 0 else 0.0

            city_sales_dict = stats.get("city_sales", {})
            sorted_cities = sorted(city_sales_dict.items(), key=lambda x: x[1], reverse=True)
            top_cities = [city for city, _ in sorted_cities[:5]]

            results.append({
                "channel": ch_name,
                "orders_count": len(stats["orders"]),
                "items_sold": stats["quantity"],
                "total_revenue": revenue,
                "commission_amount": round(comm, 2),
                "erp_subsidy_amount": round(erp_subsidy, 2),
                "freight_amount": round(freight, 2),
                "tax_amount": round(taxes, 2),
                "logistics_amount": round(logistics, 2),
                "ads_spend": round(ads_spent, 2),
                "tax_credit": round(tax_credit_total, 2),
                "difal": round(float(stats.get("difal", 0.0)), 2),
                "cost": round(cost, 2),
                "margin_percent": round(margin_pct, 1),
                "margin_amount": round(real_profit, 2),
                "top_cities": top_cities,
            })

        results.sort(key=lambda x: x["total_revenue"], reverse=True)
        return results

    @staticmethod
    def _parse_sale_items(sale: Sale) -> list:
        items = []
        try:
            if isinstance(sale.items, str):
                items = json.loads(sale.items)
            elif isinstance(sale.items, list):
                items = sale.items
        except Exception:
            return []
            
        if isinstance(items, dict):
            items = [items] if items else []
            
        if not isinstance(items, list):
            return []
            
        return items

    @staticmethod
    def _get_sale_items_map(
        session: Session, sale_ids: List[int], company_id: int
    ) -> Dict[int, List[SaleItem]]:
        """
        Bulk-fetches SaleItem rows for the given sale IDs.
        Returns a dict: sale_id -> [SaleItem, ...]
        Falls back gracefully to empty list when a sale has no rows yet.
        """
        if not sale_ids:
            return {}
        conn_fn = getattr(session, "connection", None)
        if not callable(conn_fn):
            return {}
        conn = conn_fn()
        if conn is None or not sa_inspect(conn).has_table("sale_items"):
            return {}
        result: Dict[int, List[SaleItem]] = defaultdict(list)
        for i in range(0, len(sale_ids), 500):
            chunk = sale_ids[i : i + 500]
            rows = session.execute(
                select(SaleItem).where(
                    SaleItem.sale_id.in_(chunk),  # type: ignore[attr-defined]
                    SaleItem.company_id == company_id,
                )
            ).scalars().all()
            for row in rows:
                result[row.sale_id].append(row)
        return result

    @staticmethod
    def _resolve_sale_items(
        sale: Sale, sale_items_map: Dict[int, List[SaleItem]]
    ) -> List[Dict[str, Any]]:
        """Return normalized SaleItem dicts when available, falling back to legacy Sale.items JSON."""
        normalized_items = sale_items_map.get(sale.id or 0, [])
        if normalized_items:
            return [
                {
                    "code": item.code,
                    "name": item.name,
                    "quantity": float(item.quantity or 0),
                    "price": float(item.price or 0),
                    "cost": float(item.cost or 0),
                    "cost_price": float(item.cost or 0),
                    "total": float(item.price or 0) * float(item.quantity or 0),
                    "real_commission": getattr(item, "real_commission", None),
                }
                for item in normalized_items
            ]
        return AnalyticsService._parse_sale_items(sale)

    @staticmethod
    def get_product_trends(
        session: Session, start_date: date, end_date: date, company_id: int, top_n: int = 8
    ) -> List[ProductTrendItem]:

        cache_key = f"product_trends_{company_id}_{start_date}_{end_date}_{top_n}"

        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        window_days = (end_date - start_date).days + 1
        previous_end = start_date - timedelta(days=1)
        previous_start = previous_end - timedelta(days=window_days - 1)

        inv_costs, sku_to_material_id = AnalyticsService._get_inventory_indexes(
            session, company_id
        )

        # Hidden products filter
        from app.modules.inventory.hidden_filter import get_hidden_material_ids
        _hidden_ids_trends = get_hidden_material_ids(session, company_id)

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= previous_start,
            Sale.issue_date <= end_date,
            _is_valid_sale_status(),
        )
        sales = session.execute(query).scalars().all()
        # Bulk-fetch SaleItem rows for all sales in the extended window
        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        # Fetch real ads spend for the period to avoid O(N^2) or multiple DB calls in the loop
        from app.modules.sales.ads_service import AdsService
        ads_lookup = AdsService.get_ads_lookup(
            session,
            company_id,
            start_date,
            end_date,
            sku_to_material_id=sku_to_material_id,
        )
        # Pre-aggregate ads by SKU/Name (matching 'name' used in trends)
        ads_by_name = defaultdict(float)
        for (sku, channel), spent in ads_lookup.items():
            # In trends, we usually identify by product name as 'name'
            # AdsService usually keys by (sku, channel)
            ads_by_name[sku] += spent

        configs = AnalyticsService._get_financial_configs(session, company_id)
        product_weights = safe_get_product_weights(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )
        tax_credits = safe_get_tax_credits(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )

        current_stats: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {
                "revenue": 0.0,
                "cost": 0.0,
                "deductions": 0.0,
                "tax_credit": 0.0,
                "items": 0,
                "orders": set(),
            }
        )
        previous_stats: Dict[str, Dict[str, Any]] = defaultdict(
            lambda: {
                "revenue": 0.0,
                "cost": 0.0,
                "deductions": 0.0,
                "tax_credit": 0.0,
                "items": 0,
                "orders": set(),
            }
        )
        current_total_revenue = 0.0
        previous_total_revenue = 0.0

        # Build the aggregates and daily series in one pass over the sales.
        date_series = [
            start_date + timedelta(days=offset)
            for offset in range((end_date - start_date).days + 1)
        ]
        daily_stats = defaultdict(
            lambda: defaultdict(lambda: {"revenue": 0.0, "items": 0})
        )
        for sale in sales:
            is_current = start_date <= sale.issue_date <= end_date
            is_previous = previous_start <= sale.issue_date <= previous_end
            if not is_current and not is_previous:
                continue

            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            rows_to_iter = (
                AnalyticsService._parse_sale_items(sale)
                if use_raw
                else sale_item_rows
            )  # type: ignore[assignment]
            raw_totals: List[float] = []
            for item in rows_to_iter:
                if use_raw:
                    rt = float(item.get("total") or 0) or (
                        float(item.get("price") or 0) * float(item.get("quantity") or 0)
                    )  # type: ignore[union-attr]
                else:
                    rt = float(item.price or 0) * float(item.quantity or 0)  # type: ignore[union-attr]
                raw_totals.append(rt)
            items_revenue_sum = sum(raw_totals) or 1.0

            for idx, item in enumerate(rows_to_iter):
                raw_total = raw_totals[idx]
                revenue_ratio = raw_total / items_revenue_sum
                total = (
                    AnalyticsService._allocate_order_revenue(sale, revenue_ratio)
                    if float(getattr(sale, "total_value", 0) or 0) > 0
                    else raw_total
                )
                if use_raw:
                    name = item.get("name") or "Produto Desconhecido"  # type: ignore[union-attr]
                    daily_total = float(item.get("total") or 0) or raw_total  # type: ignore[union-attr]
                    qty = float(item.get("quantity") or 0)  # type: ignore[union-attr]
                    code = str(item.get("code") or "").strip()  # type: ignore[union-attr]
                    item_cost_fb = float(item.get("cost_price") or item.get("cost") or 0)  # type: ignore[union-attr]
                    item_real_comm: Optional[float] = None
                else:
                    name = item.name or "Produto Desconhecido"  # type: ignore[union-attr]
                    daily_total = total
                    qty = float(item.quantity or 0)  # type: ignore[union-attr]
                    code = str(item.code or "").strip()  # type: ignore[union-attr]
                    item_cost_fb = float(item.cost or 0)  # type: ignore[union-attr]
                    item_real_comm = getattr(item, "real_commission", None)

                if is_current:
                    day_entry = daily_stats[name][sale.issue_date]
                    day_entry["revenue"] += daily_total
                    day_entry["items"] += int(qty)

                # Keep hidden products out of ranking/margin aggregates.
                if code and code in _hidden_ids_trends:
                    continue
                cost_price = inv_costs.get(code)
                if cost_price is None:
                    cost_price = item_cost_fb

                econ = _compute_item_economics(
                    item_revenue=total,
                    quantity=qty,
                    cost_price=cost_price,
                    channel_name=sale.channel or "",
                    revenue_ratio=revenue_ratio,
                    configs=configs,
                    real_commission=item_real_comm,
                    real_freight=None if use_raw else getattr(sale, "real_freight", None),
                    tax_credit_unit=_lookup_sku_metric(
                        tax_credits, code, sku_to_material_id, default=0.0
                    )
                    or 0.0,
                    use_raw=use_raw,
                    uf=getattr(sale, "uf", None),
                    weight_kg=_lookup_sku_metric(
                        product_weights, code, sku_to_material_id
                    ),
                )

                stats = current_stats if is_current else previous_stats
                stats_entry = stats[name]
                stats_entry["revenue"] = float(stats_entry["revenue"]) + econ.total_revenue
                stats_entry["cost"] = float(stats_entry["cost"]) + econ.total_cost
                stats_entry["deductions"] = float(stats_entry["deductions"]) + (
                    econ.commission
                    - econ.erp_subsidy
                    + econ.freight
                    + econ.taxes
                    + econ.logistics
                )
                stats_entry["tax_credit"] = float(stats_entry["tax_credit"]) + econ.tax_credit
                stats_entry["items"] = int(stats_entry["items"]) + int(qty)
                stats_entry["orders"].add(sale.id)
                if is_current:
                    current_total_revenue += econ.total_revenue
                else:
                    previous_total_revenue += econ.total_revenue

        ranked = sorted(
            current_stats.items(), key=lambda item: item[1]["revenue"], reverse=True
        )
        top_products = [name for name, _ in ranked[:top_n]]

        results = []
        for name in top_products:
            current = current_stats.get(
                name, {"revenue": 0.0, "cost": 0.0, "deductions": 0.0, "tax_credit": 0.0, "items": 0}
            )
            previous = previous_stats.get(name, {"revenue": 0.0, "items": 0})

            current_rev = float(current.get("revenue", 0.0))
            current_cost = float(current.get("cost", 0.0))
            current_deductions = float(current.get("deductions", 0.0))
            current_tax_credit = float(current.get("tax_credit", 0.0))
            previous_rev = float(previous.get("revenue", 0.0))
            current_share = (current_rev / current_total_revenue * 100) if current_total_revenue > 0 else 0.0
            previous_share = (previous_rev / previous_total_revenue * 100) if previous_total_revenue > 0 else 0.0

            revenue_delta = 0.0
            if previous_rev > 0:
                revenue_delta = ((current_rev - previous_rev) / previous_rev) * 100

            ads_total = ads_by_name.get(name, 0.0)
            real_profit = current_rev - current_cost - current_deductions - ads_total + current_tax_credit
            margin_pct = (real_profit / current_rev * 100) if current_rev > 0 else 0.0

            series = []
            for day in date_series:
                day_data = daily_stats[name].get(day, {"revenue": 0.0, "items": 0})
                series.append(
                    ProductTrendPoint(
                        date=day,
                        revenue=round(float(day_data.get("revenue", 0.0)), 2),
                        items=int(day_data.get("items", 0)),
                    )
                )

            results.append(
                ProductTrendItem(
                    product_name=name,
                    current_revenue=round(current_rev, 2),
                    previous_revenue=round(previous_rev, 2),
                    revenue_delta_percent=round(revenue_delta, 1),
                    current_share_percent=round(current_share, 1),
                    previous_share_percent=round(previous_share, 1),
                    share_delta_percent=round(current_share - previous_share, 1),
                    current_items=int(current.get("items", 0)),
                    previous_items=int(previous.get("items", 0)),
                    margin_percent=round(margin_pct, 1),
                    series=series,
                )
            )

        AnalyticsService._set_cached(cache_key, results)
        return results

    @staticmethod
    def get_gender_by_product_marketplace(
        session: Session,
        start_date: date,
        end_date: date,
        company_id: int,
        top_n: int = 25,
        exclude_air_fryer: bool = False,
    ) -> List[dict]:
        cache_key = f"gender_product_marketplace_{company_id}_{start_date}_{end_date}_{top_n}"
        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        sales = session.execute(query).scalars().all()

        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        product_totals: Dict[str, float] = defaultdict(float)
        grouped: Dict[Tuple[str, str], Dict[str, float]] = defaultdict(
            lambda: {
                "revenue": 0.0,
                "total_qty": 0.0,
                "male_qty": 0.0,
                "female_qty": 0.0,
                "unknown_qty": 0.0,
            }
        )

        def normalize_gender(raw_gender: Any) -> str:
            text = str(raw_gender or "").strip().upper()
            if text in ("M", "MASCULINO", "HOMEM"):
                return "male"
            if text in ("F", "FEMININO", "MULHER"):
                return "female"
            return "unknown"

        for sale in sales:
            gender_bucket = normalize_gender(sale.gender)
            channel = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip()
            channel = channel if channel else "Outros"

            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            rows_to_iter = AnalyticsService._parse_sale_items(sale) if use_raw else sale_item_rows  # type: ignore[assignment]

            for item in rows_to_iter:
                if use_raw:
                    product_name = (
                        str(item.get("name") or "Produto Desconhecido").strip()  # type: ignore[union-attr]
                    )
                    if exclude_air_fryer and is_excluded_product_name(product_name):
                        continue
                    qty = float(item.get("quantity") or 0)  # type: ignore[union-attr]
                    revenue = float(item.get("total") or 0)  # type: ignore[union-attr]
                    if revenue == 0:
                        revenue = (
                            float(item.get("price") or 0) * qty  # type: ignore[union-attr]
                        )
                else:
                    product_name = str(item.name or "Produto Desconhecido").strip()  # type: ignore[union-attr]
                    if exclude_air_fryer and is_excluded_product_name(product_name):
                        continue
                    qty = float(item.quantity or 0)  # type: ignore[union-attr]
                    revenue = float(item.price or 0) * qty  # type: ignore[union-attr]

                if qty <= 0 and revenue <= 0:
                    continue

                key = (product_name, channel)
                grouped[key]["revenue"] += revenue
                grouped[key]["total_qty"] += qty
                grouped[key][f"{gender_bucket}_qty"] += qty
                product_totals[product_name] += qty

        top_products = {
            name
            for name, _ in sorted(
                product_totals.items(),
                key=lambda item: item[1],
                reverse=True,
            )[:top_n]
        }

        results: List[dict] = []
        for (product_name, channel), values in grouped.items():
            if product_name not in top_products:
                continue
            total_qty = float(values["total_qty"] or 0.0)
            if total_qty <= 0:
                continue

            male_qty = float(values["male_qty"] or 0.0)
            female_qty = float(values["female_qty"] or 0.0)
            unknown_qty = float(values["unknown_qty"] or 0.0)

            results.append(
                {
                    "product_name": product_name,
                    "channel": channel,
                    "revenue": round(float(values["revenue"] or 0.0), 2),
                    "total_qty": round(total_qty, 2),
                    "male_qty": round(male_qty, 2),
                    "female_qty": round(female_qty, 2),
                    "unknown_qty": round(unknown_qty, 2),
                    "male_share": round((male_qty / total_qty) * 100, 2),
                    "female_share": round((female_qty / total_qty) * 100, 2),
                    "unknown_share": round((unknown_qty / total_qty) * 100, 2),
                }
            )

        results.sort(key=lambda item: item["total_qty"], reverse=True)
        AnalyticsService._set_cached(cache_key, results)
        return results

    @staticmethod
    def _normalize_text(value: str) -> str:
        raw = str(value or "").strip().lower()
        if not raw:
            return ""
        normalized = unicodedata.normalize("NFKD", raw)
        normalized = "".join(ch for ch in normalized if not unicodedata.combining(ch))
        normalized = re.sub(r"\s+", " ", normalized)
        return normalized

    @staticmethod
    def _classify_product_category(product_name: str) -> str:
        name = AnalyticsService._normalize_text(product_name)

        pet_keywords = [
            "pet",
            "cachorro",
            "gato",
            "areia",
            "sanitario",
            "coleira",
            "racao",
            "arranhador",
            "veter",
            "cao",
        ]
        home_keywords = [
            "cozinha",
            "organizador",
            "mesa",
            "luminaria",
            "casa",
            "banheiro",
            "decor",
        ]
        sports_keywords = [
            "boxe",
            "treino",
            "crossfit",
            "academia",
            "fitness",
            "esporte",
        ]
        fashion_keywords = [
            "bolsa",
            "moda",
            "camisa",
            "vestido",
            "tenis",
            "umbigo",
            "joia",
            "pulseira",
        ]

        if any(keyword in name for keyword in pet_keywords):
            return "Pet"
        if any(keyword in name for keyword in home_keywords):
            return "Casa e Cozinha"
        if any(keyword in name for keyword in sports_keywords):
            return "Esporte e Lazer"
        if any(keyword in name for keyword in fashion_keywords):
            return "Moda e Acessorios"
        return "Outros"

    @staticmethod
    def get_category_monthly_summary(
        session: Session,
        start_date: date,
        end_date: date,
        company_id: int,
        exclude_air_fryer: bool = False,
    ) -> List[dict]:
        cache_key = f"category_monthly_{company_id}_{start_date}_{end_date}"
        cached_data = AnalyticsService._get_cached(cache_key)
        if cached_data is not None:
            return cached_data

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        sales = session.execute(query).scalars().all()

        sale_ids = [s.id for s in sales if s.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)
        inv_costs = AnalyticsService._get_inventory_costs(session, company_id)

        month_names = [
            "jan",
            "fev",
            "mar",
            "abr",
            "mai",
            "jun",
            "jul",
            "ago",
            "set",
            "out",
            "nov",
            "dez",
        ]

        grouped: Dict[Tuple[str, str], Dict[str, Any]] = defaultdict(
            lambda: {"revenue": 0.0, "quantity": 0.0, "margin_brl": 0.0}
        )

        for sale in sales:
            month_key = f"{sale.issue_date.year:04d}-{sale.issue_date.month:02d}"
            month_label = f"{month_names[sale.issue_date.month - 1]}/{str(sale.issue_date.year)[-2:]}"

            sale_item_rows = sale_items_map.get(sale.id or 0, [])
            use_raw = not sale_item_rows
            rows_to_iter = AnalyticsService._parse_sale_items(sale) if use_raw else sale_item_rows  # type: ignore[assignment]

            for item in rows_to_iter:
                if use_raw:
                    product_name = str(item.get("name") or "Produto").strip()  # type: ignore[union-attr]
                    if exclude_air_fryer and is_excluded_product_name(product_name):
                        continue
                    qty = float(item.get("quantity") or 0)  # type: ignore[union-attr]
                    unit_price = float(item.get("price") or 0)  # type: ignore[union-attr]
                    total = float(item.get("total") or 0)  # type: ignore[union-attr]
                    if total == 0:
                        total = unit_price * qty
                    code = str(item.get("code") or "").strip()  # type: ignore[union-attr]
                    unit_cost = float(item.get("cost_price") or item.get("cost") or 0)  # type: ignore[union-attr]
                else:
                    product_name = str(item.name or "Produto").strip()  # type: ignore[union-attr]
                    if exclude_air_fryer and is_excluded_product_name(product_name):
                        continue
                    qty = float(item.quantity or 0)  # type: ignore[union-attr]
                    unit_price = float(item.price or 0)  # type: ignore[union-attr]
                    total = unit_price * qty
                    code = str(item.code or "").strip()  # type: ignore[union-attr]
                    unit_cost = float(item.cost or 0)  # type: ignore[union-attr]

                if qty <= 0 and total <= 0:
                    continue

                inv_cost = inv_costs.get(code)
                if inv_cost is not None and float(inv_cost) > 0:
                    unit_cost = float(inv_cost)

                category = AnalyticsService._classify_product_category(product_name)
                key = (month_key, category)
                grouped[key]["revenue"] += total
                grouped[key]["quantity"] += qty
                grouped[key]["margin_brl"] += total - (unit_cost * qty)
                grouped[key]["month_label"] = month_label

        results: List[dict] = []
        for (month_key, category), values in grouped.items():
            revenue = float(values.get("revenue", 0.0))
            margin_brl = float(values.get("margin_brl", 0.0))
            margin_percent = (margin_brl / revenue * 100) if revenue > 0 else 0.0
            results.append(
                {
                    "month_key": month_key,
                    "month_label": str(values.get("month_label", month_key)),
                    "category": category,
                    "revenue": round(revenue, 2),
                    "quantity": round(float(values.get("quantity", 0.0)), 2),
                    "margin_brl": round(margin_brl, 2),
                    "margin_percent": round(margin_percent, 2),
                }
            )

        results.sort(key=lambda row: (row["month_key"], row["category"]))
        AnalyticsService._set_cached(cache_key, results)
        return results

    @staticmethod
    def get_price_elasticity_proxy(
        session: Session, end_date: date, company_id: int, weeks: int = 8
    ) -> ElasticityResponse:

        start_date = end_date - timedelta(weeks=weeks - 1, days=end_date.weekday())

        query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date, Sale.issue_date <= end_date
        )
        sales = session.exec(query).all()


        weekly = defaultdict(lambda: {"revenue": 0.0, "orders": 0, "items": 0})
        for sale in sales:
            week_start = sale.issue_date - timedelta(days=sale.issue_date.weekday())
            weekly[week_start]["revenue"] += sale.total_value
            weekly[week_start]["orders"] += 1
            weekly[week_start]["items"] += int(sale.items_count or 0)

        series = []
        current = start_date
        while current <= end_date:
            data = weekly.get(current, {"revenue": 0.0, "orders": 0, "items": 0})
            avg_ticket = data["revenue"] / data["orders"] if data["orders"] else 0.0
            series.append(
                ElasticityPoint(
                    week_start=current,
                    revenue=round(data["revenue"], 2),
                    orders=int(data["orders"]),
                    items=int(data["items"]),
                    avg_ticket=round(avg_ticket, 2),
                )
            )
            current += timedelta(days=7)

        def pct_change(current_val: float, previous_val: float) -> float:
            if previous_val == 0:
                return 0.0
            return ((current_val - previous_val) / previous_val) * 100

        ticket_change = 0.0
        volume_change = 0.0
        if len(series) >= 2:
            ticket_change = pct_change(series[-1].avg_ticket, series[-2].avg_ticket)
            volume_change = pct_change(series[-1].items, series[-2].items)

        def correlation(values_x: List[float], values_y: List[float]) -> float:
            if len(values_x) < 2:
                return 0.0
            mean_x = sum(values_x) / len(values_x)
            mean_y = sum(values_y) / len(values_y)
            num = sum((x - mean_x) * (y - mean_y) for x, y in zip(values_x, values_y))
            den_x = sum((x - mean_x) ** 2 for x in values_x)
            den_y = sum((y - mean_y) ** 2 for y in values_y)
            if den_x == 0 or den_y == 0:
                return 0.0
            return num / (den_x ** 0.5 * den_y ** 0.5)

        ticket_series = [p.avg_ticket for p in series if p.avg_ticket > 0]
        volume_series = [p.items for p in series if p.avg_ticket > 0]
        corr = correlation(ticket_series, volume_series)

        if corr <= -0.3:
            interpretation = "Sensivel a preco"
        elif corr >= 0.3:
            interpretation = "Demanda premium"
        else:
            interpretation = "Neutro"

        return ElasticityResponse(
            series=series,
            summary=ElasticitySummary(
                ticket_change_percent=round(ticket_change, 1),
                volume_change_percent=round(volume_change, 1),
                correlation=round(corr, 2),
                interpretation=interpretation,
            ),
        )

    @staticmethod
    def get_difal_by_state(
        session: Session, company_id: int, start_date: Optional[date] = None, end_date: Optional[date] = None
    ) -> List[dict]:
        from sqlalchemy import func, desc
        query = (
            select(
                Sale.uf,
                func.sum(func.coalesce(Sale.difal_amount, 0)).label("total_difal"),
                func.count(Sale.id).label("orders_count"),
                func.sum(Sale.total_value).label("total_revenue")
            )
            .where(
                Sale.company_id == company_id,
                Sale.uf != None,
                Sale.uf != ""
            )
        )
        if start_date:
            query = query.where(Sale.issue_date >= start_date)
        if end_date:
            query = query.where(Sale.issue_date <= end_date)

        query = query.group_by(Sale.uf).order_by(desc("total_difal"))
        rows = session.execute(query).all()

        return [
            {
                "uf": str(row.uf).upper().strip(),
                "total_difal": round(float(row.total_difal or 0.0), 2),
                "orders_count": int(row.orders_count or 0),
                "total_revenue": round(float(row.total_revenue or 0.0), 2),
            }
            for row in rows
        ]

    @classmethod
    def compare_periods(
        cls,
        session: Session,
        company_id: int,
        current_sales: Sequence[Sale],
        previous_sales: Sequence[Sale],
        current_top_products: List[Dict[str, Any]],
        previous_top_products: List[Dict[str, Any]],
        current_period_meta: Optional[Dict[str, Any]] = None,
        previous_period_meta: Optional[Dict[str, Any]] = None,
    ) -> PeriodComparisonResponse:
        """
        Reconciled period comparison for channels and products.
        Correctly handles base zero (entradas/novos), churned items (saidas),
        and guarantees mathematical reconciliation between individual deltas and totals.
        """
        current_rev = round(sum(s.total_value for s in current_sales), 2)
        previous_rev = round(sum(s.total_value for s in previous_sales), 2)
        total_revenue_delta = round(current_rev - previous_rev, 2)
        total_revenue_growth_percent = (
            round((current_rev - previous_rev) / previous_rev * 100, 2)
            if previous_rev > 0
            else None
        )

        # 1. Channels Comparison
        curr_chan: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"revenue": 0.0, "orders": 0})
        for sale in current_sales:
            ch_name = (sale.channel or "OUTROS").strip().upper()
            curr_chan[ch_name]["revenue"] += sale.total_value
            curr_chan[ch_name]["orders"] += 1

        prev_chan: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"revenue": 0.0, "orders": 0})
        for sale in previous_sales:
            ch_name = (sale.channel or "OUTROS").strip().upper()
            prev_chan[ch_name]["revenue"] += sale.total_value
            prev_chan[ch_name]["orders"] += 1

        all_channels = sorted(set(curr_chan.keys()) | set(prev_chan.keys()))
        channels_comparison: List[ChannelComparisonItem] = []
        for ch in all_channels:
            c_r = round(curr_chan[ch]["revenue"], 2)
            p_r = round(prev_chan[ch]["revenue"], 2)
            c_o = curr_chan[ch]["orders"]
            p_o = prev_chan[ch]["orders"]
            r_delta = round(c_r - p_r, 2)
            o_delta = c_o - p_o
            growth_pct = round((c_r - p_r) / p_r * 100, 2) if p_r > 0 else None
            contrib_pct = (
                round(r_delta / total_revenue_delta * 100, 2)
                if total_revenue_delta != 0
                else (100.0 if r_delta > 0 else 0.0)
            )

            if p_r == 0 and c_r > 0:
                st = "entrada"
                is_n = True
                is_c = False
            elif p_r > 0 and c_r == 0:
                st = "saida"
                is_n = False
                is_c = True
            elif c_r > p_r:
                st = "crescimento"
                is_n = False
                is_c = False
            elif c_r < p_r:
                st = "queda"
                is_n = False
                is_c = False
            else:
                st = "estavel"
                is_n = False
                is_c = False

            channels_comparison.append(
                ChannelComparisonItem(
                    channel=ch,
                    current_revenue=c_r,
                    previous_revenue=p_r,
                    current_orders=c_o,
                    previous_orders=p_o,
                    revenue_delta=r_delta,
                    orders_delta=o_delta,
                    growth_percent=growth_pct,
                    contribution_percent=contrib_pct,
                    status=st,
                    is_new=is_n,
                    is_churned=is_c,
                )
            )

        channels_comparison.sort(key=lambda x: (x.current_revenue, x.previous_revenue), reverse=True)

        # 2. Products Comparison
        curr_prod: Dict[str, Dict[str, Any]] = {}
        for p in current_top_products:
            sku = str(p.get("product_sku") or p.get("code") or p.get("sku") or "").strip().upper()
            if sku:
                curr_prod[sku] = {
                    "name": p.get("product_name") or p.get("name") or sku,
                    "revenue": float(p.get("total_revenue") or p.get("revenue") or 0.0),
                    "volume": float(p.get("items_sold") or p.get("total_volume") or p.get("volume") or p.get("quantity") or 0.0),
                }

        prev_prod: Dict[str, Dict[str, Any]] = {}
        for p in previous_top_products:
            sku = str(p.get("product_sku") or p.get("code") or p.get("sku") or "").strip().upper()
            if sku:
                prev_prod[sku] = {
                    "name": p.get("product_name") or p.get("name") or sku,
                    "revenue": float(p.get("total_revenue") or p.get("revenue") or 0.0),
                    "volume": float(p.get("items_sold") or p.get("total_volume") or p.get("volume") or p.get("quantity") or 0.0),
                }

        all_skus = set(curr_prod.keys()) | set(prev_prod.keys())
        tot_curr_items_rev = sum(item["revenue"] for item in curr_prod.values())
        tot_prev_items_rev = sum(item["revenue"] for item in prev_prod.values())
        tot_items_rev_delta = round(tot_curr_items_rev - tot_prev_items_rev, 2)

        products_comparison: List[ProductComparisonItem] = []
        entries_count = 0
        exits_count = 0

        for sku in all_skus:
            c_info = curr_prod.get(sku, {"name": "", "revenue": 0.0, "volume": 0.0})
            p_info = prev_prod.get(sku, {"name": "", "revenue": 0.0, "volume": 0.0})
            p_name = c_info["name"] or p_info["name"] or sku
            c_r = round(c_info["revenue"], 2)
            p_r = round(p_info["revenue"], 2)
            c_v = round(c_info["volume"], 2)
            p_v = round(p_info["volume"], 2)
            r_delta = round(c_r - p_r, 2)
            v_delta = round(c_v - p_v, 2)
            growth_pct = round((c_r - p_r) / p_r * 100, 2) if p_r > 0 else None
            contrib_pct = (
                round(r_delta / tot_items_rev_delta * 100, 2)
                if tot_items_rev_delta != 0
                else (100.0 if r_delta > 0 else 0.0)
            )

            if p_r == 0 and c_r > 0:
                st = "entrada"
                is_n = True
                is_c = False
                entries_count += 1
            elif p_r > 0 and c_r == 0:
                st = "saida"
                is_n = False
                is_c = True
                exits_count += 1
            elif c_r > p_r:
                st = "crescimento"
                is_n = False
                is_c = False
            elif c_r < p_r:
                st = "queda"
                is_n = False
                is_c = False
            else:
                st = "estavel"
                is_n = False
                is_c = False

            products_comparison.append(
                ProductComparisonItem(
                    sku=sku,
                    name=p_name,
                    current_revenue=c_r,
                    previous_revenue=p_r,
                    current_volume=c_v,
                    previous_volume=p_v,
                    revenue_delta=r_delta,
                    volume_delta=v_delta,
                    growth_percent=growth_pct,
                    contribution_percent=contrib_pct,
                    status=st,
                    is_new=is_n,
                    is_churned=is_c,
                )
            )

        products_comparison.sort(key=lambda x: abs(x.revenue_delta), reverse=True)

        sum_chan_deltas = round(sum(ch.revenue_delta for ch in channels_comparison), 2)
        sum_prod_deltas = round(sum(pr.revenue_delta for pr in products_comparison), 2)

        reconciliation = {
            "channels_reconciled": bool(abs(sum_chan_deltas - total_revenue_delta) < 0.05),
            "products_items_reconciled": bool(abs(sum_prod_deltas - tot_items_rev_delta) < 0.05),
            "total_revenue_delta": total_revenue_delta,
            "sum_channel_deltas": sum_chan_deltas,
            "sum_product_deltas": sum_prod_deltas,
            "total_items_revenue_delta": tot_items_rev_delta,
        }

        return PeriodComparisonResponse(
            current_period=current_period_meta or {"revenue": current_rev, "orders": len(current_sales)},
            previous_period=previous_period_meta or {"revenue": previous_rev, "orders": len(previous_sales)},
            total_revenue_delta=total_revenue_delta,
            total_revenue_growth_percent=total_revenue_growth_percent,
            products_comparison=products_comparison,
            channels_comparison=channels_comparison,
            reconciliation=reconciliation,
            entries_count=entries_count,
            exits_count=exits_count,
        )
