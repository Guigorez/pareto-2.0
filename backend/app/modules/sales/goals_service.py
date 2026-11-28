import json
from typing import Any, Dict, List, Optional, Sequence

from sqlmodel import Session, desc, select

from app.core.time import utcnow
from app.modules.sales.analytics_context import get_product_weights, safe_get_tax_credits
from app.modules.sales.margin_engine import (
    compute_item_economics,
    is_sale_status_valid,
    normalize_channel_for_config,
)
from app.modules.sales.models import GoalActivityLog, GoalProduct, SmartGoal, SOPSheet, SOPSheetProduct, SOPTarget
from app.modules.sales.schemas import SOPPreviewResponse, SOPProductPreviewItem


class GoalsService:
    @staticmethod
    def _get_goal_sale_items(sale: Any, sale_items_map: Dict[int, List[Any]]) -> List[Dict[str, Any]]:
        """Use normalized sale items when available, with legacy JSON as fallback."""
        from app.modules.sales.analytics_service import AnalyticsService

        normalized_items = sale_items_map.get(sale.id or 0, [])
        if normalized_items:
            return [
                {
                    "code": item.code,
                    "name": item.name,
                    "quantity": item.quantity,
                    "price": item.price,
                    "total": float(item.price or 0) * float(item.quantity or 0),
                    "cost_price": item.cost,
                    "real_commission": getattr(item, "real_commission", None),
                }
                for item in normalized_items
            ]

        return AnalyticsService._parse_sale_items(sale)

    @staticmethod
    def _raw_item_total(item: Dict[str, Any]) -> float:
        qty = float(item.get("quantity") or 0)
        line_total = float(item.get("total") or 0)
        if line_total > 0:
            return line_total
        price = float(item.get("unit_price") or item.get("price") or 0)
        return qty * price

    @staticmethod
    def _safe_get_tax_credits(
        session: Session, company_id: int, sku_to_material_id: Dict[str, str]
    ) -> Dict[str, float]:
        return safe_get_tax_credits(
            session, company_id, sku_to_mat_id=sku_to_material_id
        )

    @staticmethod
    def _compute_goal_item_margin(
        sale: Any,
        item: Dict[str, Any],
        raw_val: float,
        sale_total_val: float,
        channel_name: str,
        unit_cost: float,
        tax_credit_unit: float,
        weight_kg: Optional[float],
        configs: Dict[str, Any],
    ) -> tuple[float, float]:
        """Return (allocated_revenue, contribution_margin) using the unified margin engine."""
        from app.modules.sales.analytics_service import AnalyticsService

        qty = float(item.get("quantity") or 0)
        revenue_ratio = (raw_val / sale_total_val) if sale_total_val > 0 else 0.0
        if sale_total_val > 0 and float(getattr(sale, "total_value", 0) or 0) > 0:
            item_rev = AnalyticsService._allocate_order_revenue(sale, revenue_ratio)
        else:
            item_rev = raw_val

        econ = compute_item_economics(
            item_revenue=item_rev,
            quantity=qty,
            cost_price=unit_cost,
            channel_name=channel_name,
            revenue_ratio=revenue_ratio,
            configs=configs,
            real_commission=item.get("real_commission"),
            real_freight=getattr(sale, "real_freight", None),
            tax_credit_unit=tax_credit_unit,
            use_raw=False,
            uf=getattr(sale, "uf", None),
            weight_kg=weight_kg,
        )
        return econ.total_revenue, econ.profit

    @staticmethod
    def get_goal_by_period(session: Session, year: int, month: int, company_id: int) -> Optional[SmartGoal]:
        statement = select(SmartGoal).where(SmartGoal.company_id == company_id, SmartGoal.year == year, SmartGoal.month == month)
        return session.exec(statement).first()


    @staticmethod
    def get_goal_products(session: Session, goal_id: int) -> Sequence[GoalProduct]:
        statement = select(GoalProduct).where(GoalProduct.goal_id == goal_id)
        return session.exec(statement).all()

    @staticmethod
    def save_goal(
        session: Session, 
        year: int, 
        month: int, 
        company_id: int,
        products_data: List[Dict],
        status: str = "draft",
        author: str = "Matheus",
        commit: bool = True,
    ) -> SmartGoal:

        # 1. Get or Create Goal
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)
        period_str = f"{year:04d}-{month:02d}"
        
        # Keep map of old product configs to calculate delta logs
        old_products_map: Dict[str, Dict] = {}
        if goal and goal.id is not None:
            existing_products = GoalsService.get_goal_products(session, goal.id)
            for p in existing_products:
                try:
                    cfg = json.loads(p.weekly_config) if p.weekly_config else []
                except Exception:
                    cfg = []
                old_products_map[p.product_code.strip()] = {
                    "product_name": p.product_name,
                    "target_volume": p.target_volume,
                    "weekly_config": cfg
                }
                session.delete(p)

        if not goal:
            goal = SmartGoal(year=year, month=month, company_id=company_id, status=status)
            session.add(goal)
            session.flush()
            
            # Log goal creation
            log_entry = GoalActivityLog(
                company_id=company_id,
                goal_id=goal.id,
                period=period_str,
                action_type="goal_created",
                author=author,
                description=f"Meta de {period_str} criada com {len(products_data)} produtos."
            )
            session.add(log_entry)
        else:
            goal.status = status
            goal.updated_at = utcnow()
            session.add(goal)

        total_revenue = 0.0
        total_items = 0
        
        if goal.id is not None:
            for p_data in products_data:
                product_code = p_data["product_code"].strip()
                product_name = p_data.get("product_name", product_code)
                weekly_config = p_data.get("weekly_config", [])
                
                if weekly_config:
                    p_volume = sum(w.get("volume", 0) for w in weekly_config)
                else:
                    p_volume = p_data.get("target_volume", 0)
                    
                p_revenue = sum(w.get("volume", 0) * w.get("price", 0.0) for w in weekly_config)
                
                total_items += p_volume
                total_revenue += p_revenue
                
                # Check for changes and log them
                old_p = old_products_map.get(product_code)
                if old_p:
                    # Check volume change
                    if old_p["target_volume"] != p_volume:
                        session.add(GoalActivityLog(
                            company_id=company_id,
                            goal_id=goal.id,
                            period=period_str,
                            sku=product_code,
                            product_name=product_name,
                            action_type="volume_change",
                            old_value=str(old_p["target_volume"]),
                            new_value=str(p_volume),
                            author=author,
                            description=f"Meta de volume alterada de {old_p['target_volume']} para {p_volume} un."
                        ))
                    
                    # Check weekly price/margin changes
                    old_cfg = old_p.get("weekly_config", [])
                    old_cfg_map = {w.get("week") or w.get("period"): w for w in old_cfg if isinstance(w, dict)}
                    for w in weekly_config:
                        w_num = w.get("week") or w.get("period")
                        if not w_num:
                            continue
                        old_w = old_cfg_map.get(w_num)
                        if old_w:
                            old_price = old_w.get("price", 0.0)
                            new_price = w.get("price", 0.0)
                            if abs(old_price - new_price) > 0.01 and old_price > 0:
                                session.add(GoalActivityLog(
                                    company_id=company_id,
                                    goal_id=goal.id,
                                    period=period_str,
                                    sku=product_code,
                                    product_name=product_name,
                                    week_number=w_num,
                                    action_type="price_change",
                                    old_value=f"R$ {old_price:.2f}",
                                    new_value=f"R$ {new_price:.2f}",
                                    author=author,
                                    description=f"Preço no P{w_num} alterado de R$ {old_price:.2f} para R$ {new_price:.2f}."
                                ))
                
                new_p = GoalProduct(
                    goal_id=goal.id,
                    company_id=company_id,
                    product_code=product_code,
                    product_name=product_name,
                    target_volume=p_volume,
                    weekly_config=json.dumps(weekly_config)
                )
                session.add(new_p)
        
        # 3. Update Global Goal Totals
        goal.target_revenue = round(total_revenue, 2)
        goal.target_items = total_items
        session.add(goal)
        
        session.flush()
        if commit:
            session.commit()
            session.refresh(goal)
        return goal

    @staticmethod
    def delete_goal(
        session: Session,
        year: int,
        month: int,
        company_id: int,
        commit: bool = True,
    ) -> bool:
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)

        if not goal:
            return False
            
        if goal.id is not None:
            # Delete associated products first
            products = GoalsService.get_goal_products(session, goal.id)
            for p in products:
                session.delete(p)
                
            # Delete the goal itself
            session.delete(goal)
            session.flush()
            if commit:
                session.commit()
            return True
        return False

    @staticmethod
    def get_goal_context(session: Session, year: int, month: int, company_id: int) -> Dict[str, Any]:

        """Calculates previous month sales and goals context."""
        import calendar
        from datetime import date

        from app.modules.sales.analytics_service import AnalyticsService
        
        if month == 1:
            prev_year = year - 1
            prev_month = 12
        else:
            prev_year = year
            prev_month = month - 1
            
        # 1. Get previous month goal
        prev_goal = GoalsService.get_goal_by_period(session, prev_year, prev_month, company_id)

        prev_goal_products = {}
        if prev_goal and prev_goal.id is not None:
            products = GoalsService.get_goal_products(session, prev_goal.id)
            for p in products:
                prev_goal_products[str(p.product_code).strip()] = p.target_volume
                
        # 2. Get previous month sales
        _, last_day = calendar.monthrange(prev_year, prev_month)
        start_date = date(prev_year, prev_month, 1)
        end_date = date(prev_year, prev_month, last_day)
        
        sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)
        sale_items_map = AnalyticsService._get_sale_items_map(
            session, [s.id for s in sales if s.id is not None], company_id
        )

        from sqlmodel import select
        from app.modules.inventory.models import Inventory
        stmt_inventory = select(Inventory.material_id, Inventory.sku).where(Inventory.company_id == company_id)
        inventory_rows = session.exec(stmt_inventory).all()
        material_to_sku = {str(r.material_id): str(r.sku or "").strip() for r in inventory_rows}

        product_sales = {}
        for sale in sales:
            # Skip cancelled sales
            status = str(sale.status or "").strip().lower()
            if status == "cancelada":
                continue
                
            items = GoalsService._get_goal_sale_items(sale, sale_items_map)
            for item in items:
                raw_code = str(item.get("code") or item.get("sku") or "").strip()
                if not raw_code:
                    continue
                code = material_to_sku.get(raw_code, raw_code).strip()
                qty = float(item.get("quantity") or 0)
                product_sales[code] = product_sales.get(code, 0) + int(qty)
                
        # 3. Combine results
        results = []
        all_codes = set(prev_goal_products.keys()).union(set(product_sales.keys()))
        
        for code in all_codes:
            sales_qty = product_sales.get(code, 0)
            goal_qty = prev_goal_products.get(code)
            
            success_rate = None
            if goal_qty and goal_qty > 0:
                success_rate = round((sales_qty / goal_qty) * 100, 2)
                
            results.append({
                "product_code": code,
                "last_month_sales": sales_qty,
                "last_month_goal": goal_qty,
                "success_rate": success_rate
            })
            
        return {
            "year": year,
            "month": month,
            "previous_year": prev_year,
            "previous_month": prev_month,
            "products": results
        }

    @staticmethod
    def get_goal_progress(session: Session, year: int, month: int, company_id: int) -> Dict[str, Any]:

        """Calculates current month progress crossing goals with real sales."""
        import calendar
        from datetime import date, datetime

        from app.modules.sales.analytics_service import AnalyticsService
        from app.modules.sales.period_utils import (
            get_period_number,
            get_periods_for_month,
            get_period_dates,
        )
        
        # 1. Get the current month goal
        goal = GoalsService.get_goal_by_period(session, year, month, company_id)

        if not goal or goal.id is None:
            return {
                "year": year,
                "month": month,
                "goal_status": "none",
                "total_target_volume": 0,
                "total_sold_volume": 0,
                "total_target_revenue": 0.0,
                "total_actual_revenue": 0.0,
                "progress_pct": 0,
                "days_remaining": 0,
                "current_period": 0,
                "products": [],
                "period_evolution": []
            }

        products = GoalsService.get_goal_products(session, goal.id)
        goal_products = {}
        for p in products:
            p_code = str(p.product_code).strip()
            wc = json.loads(p.weekly_config) if p.weekly_config else []
            # Calculate target_revenue from weekly_config: sum(volume * price) per period
            p_target_revenue = sum(float(w.get("volume", 0)) * float(w.get("price", 0)) for w in wc)
            goal_products[p_code] = {
                "name": p.product_name,
                "product_code": p_code,
                "target_volume": p.target_volume,
                "target_revenue": round(p_target_revenue, 2),
                "sold_volume": 0,
                "actual_revenue": 0.0,
                "weekly_config": wc
            }

        target_revenue = sum(p.get("target_revenue", 0) for p in goal_products.values())
        target_volume = sum(p.get("target_volume", 0) for p in goal_products.values())
            
        # We need period evolution too
        month_periods = get_periods_for_month(year, month)
        _, last_day = calendar.monthrange(year, month)
        
        if month_periods:
            p_start, _ = get_period_dates(month_periods[0]["number"])
            _, p_end = get_period_dates(month_periods[-1]["number"])
            start_date = min(date(year, month, 1), p_start)
            end_date = max(date(year, month, last_day), p_end)
        else:
            start_date = date(year, month, 1)
            end_date = date(year, month, last_day)

        sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)
        sale_ids = [sale.id for sale in sales if sale.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)
        # Initialize periods dict mapped by period number
        evolution_dict = {
            p["number"]: {
                "period": p["number"], 
                "label": f"{p['start'][8:10]}/{p['start'][5:7]}-{p['end'][8:10]}/{p['end'][5:7]}", 
                "cumulative_sold": 0, 
                "daily_sold": 0
            } for p in month_periods
        }
        
        today = date.today()
        current_period_num = get_period_number(today)
        days_remaining = (end_date - today).days if today <= end_date else 0
        if days_remaining < 0:
            days_remaining = 0
            
        total_sold_volume = 0
        total_actual_revenue = 0.0
        total_actual_margin_brl = 0.0
        
        from sqlmodel import select
        from app.modules.inventory.models import Inventory
        # Fetch costs and mapping
        stmt_inventory = select(Inventory.material_id, Inventory.sku, Inventory.cost_price).where(Inventory.company_id == company_id)
        inventory_rows = session.exec(stmt_inventory).all()
        
        material_to_sku = {str(r.material_id): str(r.sku or "").strip() for r in inventory_rows}
        sku_to_cost = {str(r.sku or "").strip(): float(r.cost_price or 0.0) for r in inventory_rows}
        material_to_cost = {str(r.material_id): float(r.cost_price or 0.0) for r in inventory_rows}
        sku_to_material_id = {sku: mat for mat, sku in material_to_sku.items() if sku}
        product_weights = get_product_weights(session, company_id, sku_to_mat_id=sku_to_material_id)
        
        configs = AnalyticsService._get_financial_configs(session, company_id)
        tax_credits = GoalsService._safe_get_tax_credits(session, company_id, sku_to_material_id)

        for sale in sales:
            if not is_sale_status_valid(sale.status):
                continue

            sale_date = sale.issue_date.date() if isinstance(sale.issue_date, datetime) else sale.issue_date
            sale_period = get_period_number(sale_date)

            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            channel_name = raw_ch if raw_ch else "OUTROS"

            items = GoalsService._get_goal_sale_items(sale, sale_items_map)
            raw_item_vals = [GoalsService._raw_item_total(i) for i in items]
            sale_total_val = sum(raw_item_vals)
            sale_qty = 0
            for item, raw_val in zip(items, raw_item_vals):
                raw_code = str(item.get("code") or item.get("sku") or "").strip()
                code = material_to_sku.get(raw_code, raw_code).strip()
                qty = float(item.get("quantity") or 0)

                unit_cost = (
                    sku_to_cost.get(code)
                    or material_to_cost.get(raw_code)
                    or float(item.get("cost_price") or item.get("cost") or 0.0)
                )
                item_tax_credit_unit = (
                    tax_credits[code]
                    if code in tax_credits
                    else tax_credits.get(raw_code, 0.0)
                )
                item_weight = product_weights.get(code) or product_weights.get(raw_code)
                item_rev, item_margin = GoalsService._compute_goal_item_margin(
                    sale=sale,
                    item=item,
                    raw_val=raw_val,
                    sale_total_val=sale_total_val,
                    channel_name=channel_name,
                    unit_cost=unit_cost,
                    tax_credit_unit=item_tax_credit_unit,
                    weight_kg=item_weight,
                    configs=configs,
                )

                # Check if it's a goal product
                if code in goal_products:
                    goal_products[code]["sold_volume"] += int(qty)
                    goal_products[code]["actual_revenue"] += item_rev
                    if "actual_margin_brl" not in goal_products[code]:
                        goal_products[code]["actual_margin_brl"] = 0.0
                    goal_products[code]["actual_margin_brl"] += item_margin

                total_sold_volume += int(qty)
                total_actual_revenue += item_rev
                total_actual_margin_brl += item_margin

                sale_qty += int(qty)
                
            # Add to evolution
            if sale_period in evolution_dict:
                evolution_dict[sale_period]["daily_sold"] += sale_qty
                
        # Cumulative logic
        cumulative = 0
        evolution_list = []
        for p in sorted(evolution_dict.keys()):
            cumulative += evolution_dict[p]["daily_sold"]
            evolution_list.append({
                "period": evolution_dict[p]["period"],
                "label": evolution_dict[p]["label"],
                "cumulative_sold": cumulative
            })
            
        # 3. Format product list
        product_list = []
        for code, data in goal_products.items():
            progress_pct = 0
            if data["target_volume"] > 0:
                progress_pct = round((data["sold_volume"] / data["target_volume"]) * 100)
            data["progress_pct"] = progress_pct
            
            # Avoid float rounding issues
            data["actual_revenue"] = round(data["actual_revenue"], 2)
            
            # Margin per product
            prod_margin_brl = data.get("actual_margin_brl", 0.0)
            data["actual_margin_brl"] = round(prod_margin_brl, 2)
            data["actual_margin_pct"] = round((prod_margin_brl / data["actual_revenue"]) * 100, 2) if data["actual_revenue"] > 0 else 0
            
            product_list.append(data)
            
        # Sort products by progress ascending (worst performers first) to highlight what needs attention
        product_list.sort(key=lambda x: x["progress_pct"])
        
        overall_progress = 0
        if target_volume > 0:
            overall_progress = round((total_sold_volume / target_volume) * 100)
            
        total_actual_margin_pct = 0.0
        if total_actual_revenue > 0:
            total_actual_margin_pct = round((total_actual_margin_brl / total_actual_revenue) * 100, 2)
            
        return {
            "year": year,
            "month": month,
            "goal_status": goal.status,
            "total_target_volume": target_volume,
            "total_sold_volume": total_sold_volume,
            "total_target_revenue": round(target_revenue, 2),
            "total_actual_revenue": round(total_actual_revenue, 2),
            "total_actual_margin_brl": round(total_actual_margin_brl, 2),
            "total_actual_margin_pct": total_actual_margin_pct,
            "progress_pct": overall_progress,
            "days_remaining": days_remaining,
            "current_period": current_period_num,
            "products": product_list,
            "period_evolution": evolution_list
        }

    @staticmethod
    def get_all_cycles(session: Session, company_id: int) -> List[Dict]:
        from app.modules.sales.models import DailySummary
        from sqlalchemy import extract, func
        
        statement = select(SmartGoal).where(SmartGoal.company_id == company_id).order_by(desc(SmartGoal.year), desc(SmartGoal.month))
        goals = session.exec(statement).all()

        # Actually, it's simpler to just query DailySummary directly for the company
        # and group by year/month from the date.
        rev_stmt = select(
            extract('year', DailySummary.summary_date).label("y"),
            extract('month', DailySummary.summary_date).label("m"),
            func.sum(DailySummary.total_revenue)
        ).where(DailySummary.company_id == company_id).group_by("y", "m")
        
        rev_results = session.exec(rev_stmt).all()
        rev_map = {(int(r[0]), int(r[1])): float(r[2] or 0) for r in rev_results}

        results = []
        month_names = {
            1: "Janeiro", 2: "Fevereiro", 3: "Março", 4: "Abril",
            5: "Maio", 6: "Junho", 7: "Julho", 8: "Agosto",
            9: "Setembro", 10: "Outubro", 11: "Novembro", 12: "Dezembro"
        }
        
        for g in goals:
            results.append({
                "id": g.id,
                "period": f"{g.year}-{g.month:02d}",
                "month_name": month_names.get(g.month, ""),
                "year": g.year,
                "target_revenue": g.target_revenue,
                "actual_revenue": round(rev_map.get((g.year, g.month), 0.0), 2),
                "target_items": g.target_items,
                "status": g.status
            })
        return results

    @staticmethod
    def get_goal_performance_detail(session: Session, year: int, month: int, company_id: int) -> Dict[str, Any]:
        """Calculates granular performance detail per product per period."""
        import calendar
        from datetime import date
        from collections import defaultdict
        import json
        
        from app.modules.sales.analytics_service import AnalyticsService
        from app.modules.sales.period_utils import get_period_number, get_periods_for_month, get_period_dates
        from app.modules.inventory.models import Inventory

        goal = GoalsService.get_goal_by_period(session, year, month, company_id)
        if not goal or not goal.id:
            return {"year": year, "month": month, "goal_status": "none", "products": []}
            
        products = GoalsService.get_goal_products(session, goal.id)
        if not products:
            return {"year": year, "month": month, "goal_status": goal.status, "products": []}

        # 1. Financial Configs
        configs = AnalyticsService._get_financial_configs(session, company_id)
        
        # Build channel rate map
        channel_rates = {}
        for k, v in configs.items():
            if k.startswith("marketplace_") and (k.endswith("_commission") or k.endswith("_freight")):
                channel_rates[k] = float(v) / 100.0

        stmt_inventory = select(Inventory.material_id, Inventory.sku, Inventory.product_name, Inventory.cost_price).where(Inventory.company_id == company_id)
        inventory_rows = session.exec(stmt_inventory).all()
        sku_to_cost = {str(r.sku or "").strip(): float(r.cost_price or 0.0) for r in inventory_rows}
        name_to_cost = {str(r.product_name or "").strip().lower(): float(r.cost_price or 0.0) for r in inventory_rows}
        material_to_sku = {str(r.material_id): str(r.sku or "").strip() for r in inventory_rows}
        sku_to_material_id = {sku: mat for mat, sku in material_to_sku.items() if sku}
        tax_credits = GoalsService._safe_get_tax_credits(session, company_id, sku_to_material_id)
        product_weights = get_product_weights(session, company_id, sku_to_mat_id=sku_to_material_id)

        def get_cost(p_code, p_name, fallback=0.0):
            if p_code in sku_to_cost:
                return sku_to_cost[p_code]
            if p_name and p_name.lower() in name_to_cost:
                return name_to_cost[p_name.lower()]
            return fallback

        month_periods = get_periods_for_month(year, month)
        _, last_day = calendar.monthrange(year, month)
        
        if month_periods:
            p_start, _ = get_period_dates(month_periods[0]["number"])
            _, p_end = get_period_dates(month_periods[-1]["number"])
            start_date = min(date(year, month, 1), p_start)
            end_date = max(date(year, month, last_day), p_end)
        else:
            start_date = date(year, month, 1)
            end_date = date(year, month, last_day)

        sales = AnalyticsService.get_sales_by_period(session, start_date, end_date, company_id)
        sale_ids = [sale.id for sale in sales if sale.id is not None]
        sale_items_map = AnalyticsService._get_sale_items_map(session, sale_ids, company_id)

        # Structure: {(code, period): {"vol": 0, "rev": 0.0, "margin": 0.0}}
        sale_agg = defaultdict(lambda: {"vol": 0, "rev": 0.0, "margin": 0.0})
        
        for sale in sales:
            if not is_sale_status_valid(sale.status):
                continue

            items = GoalsService._get_goal_sale_items(sale, sale_items_map)
            sale_date = sale.issue_date.date() if hasattr(sale.issue_date, 'date') and callable(sale.issue_date.date) else sale.issue_date
            period_num = get_period_number(sale_date)

            raw_ch = (sale.channel or "Outros").replace(" ANIMO SHOP", "").strip().upper()
            ch_name = raw_ch if raw_ch else "OUTROS"

            raw_item_vals = [GoalsService._raw_item_total(i) for i in items]
            sale_total_val = sum(raw_item_vals)
            for item, raw_val in zip(items, raw_item_vals):
                raw_code = str(item.get("code") or item.get("sku") or "").strip()
                code = material_to_sku.get(raw_code, raw_code).strip()
                qty = float(item.get("quantity") or 0)

                if code:
                    fallback_cost = float(item.get("cost_price") or item.get("cost") or 0.0)
                    unit_cost = get_cost(code, item.get("name"), fallback=fallback_cost)
                    item_tax_credit_unit = (
                        tax_credits[code]
                        if code in tax_credits
                        else tax_credits.get(raw_code, 0.0)
                    )
                    item_weight = product_weights.get(code) or product_weights.get(raw_code)
                    item_rev, item_margin = GoalsService._compute_goal_item_margin(
                        sale=sale,
                        item=item,
                        raw_val=raw_val,
                        sale_total_val=sale_total_val,
                        channel_name=ch_name,
                        unit_cost=unit_cost,
                        tax_credit_unit=item_tax_credit_unit,
                        weight_kg=item_weight,
                        configs=configs,
                    )

                    sale_agg[(code, period_num)]["vol"] += int(qty)
                    sale_agg[(code, period_num)]["rev"] += item_rev
                    sale_agg[(code, period_num)]["margin"] += item_margin

        product_list = []
        for p in products:
            product_code = str(p.product_code).strip()
            weekly_cfg = []
            if p.weekly_config:
                try:
                    weekly_cfg = json.loads(p.weekly_config)
                except Exception:
                    pass
            
            periods_perf = []
            for cfg in weekly_cfg:
                p_num = cfg.get("period")
                if not p_num:
                    continue
                
                plan_vol = cfg.get("volume", 0)
                plan_price = cfg.get("price", 0.0)
                
                agg = sale_agg.get((product_code, p_num), {"vol": 0, "rev": 0.0, "margin": 0.0})
                real_vol = agg["vol"]
                real_rev = agg["rev"]
                real_margin = agg["margin"]
                
                real_price = None
                margin_brl = None
                margin_percent = None
                status = None
                
                if real_vol > 0:
                    real_price = real_rev / real_vol
                    margin_brl = real_margin / real_vol
                    margin_percent = round((real_margin / real_rev) * 100, 1)
                    
                if plan_vol > 0:
                    pct = (real_vol / plan_vol) * 100
                    if pct >= 100:
                        status = "success"
                    elif pct >= 70:
                        status = "warning"
                    else:
                        status = "danger"
                        
                periods_perf.append({
                    "period": p_num,
                    "plan_vol": plan_vol,
                    "plan_price": plan_price,
                    "real_vol": real_vol,
                    "real_price": round(real_price, 2) if real_price else None,
                    "margin_brl": round(margin_brl, 2) if margin_brl else None,
                    "margin_percent": margin_percent,
                    "status": status
                })
                
            product_list.append({
                "product_code": product_code,
                "product_name": p.product_name,
                "target_volume": p.target_volume,
                "periods": periods_perf
            })
            
        return {
            "year": year,
            "month": month,
            "goal_status": goal.status,
            "products": product_list
        }

    @staticmethod
    def get_activity_logs(
        session: Session,
        company_id: int,
        period: str,
        sku: Optional[str] = None,
        limit: int = 50
    ) -> List[GoalActivityLog]:
        statement = select(GoalActivityLog).where(
            GoalActivityLog.company_id == company_id,
            GoalActivityLog.period == period
        )
        if sku:
            statement = statement.where(GoalActivityLog.sku == sku)
        statement = statement.order_by(desc(GoalActivityLog.created_at)).limit(limit)
        return list(session.exec(statement).all())

    @staticmethod
    def create_activity_log(
        session: Session,
        company_id: int,
        period: str,
        sku: Optional[str] = None,
        product_name: Optional[str] = None,
        week_number: Optional[int] = None,
        action_type: str = "price_change",
        old_value: Optional[str] = None,
        new_value: Optional[str] = None,
        author: str = "Matheus",
        description: Optional[str] = None,
        commit: bool = True,
    ) -> GoalActivityLog:
        log = GoalActivityLog(
            company_id=company_id,
            period=period,
            sku=sku,
            product_name=product_name,
            week_number=week_number,
            action_type=action_type,
            old_value=old_value,
            new_value=new_value,
            author=author,
            description=description
        )
        session.add(log)
        session.flush()
        if commit:
            session.commit()
            session.refresh(log)
        return log

    @staticmethod
    def get_luneta_ai_insights(
        session: Session,
        year: int,
        month: int,
        company_id: int
    ) -> Dict[str, Any]:
        """
        Generates macro and micro AI insights for the goal cycle using performance data.
        """
        perf = GoalsService.get_goal_performance_detail(session, year, month, company_id)
        if not perf or not perf.get("products"):
            return {
                "macro": {
                    "headline": "Sem dados de metas consolidadas para este ciclo.",
                    "summary": "Configure as metas e volumes semanais para que a IA gere recomendações táticas de pricing e estoque.",
                    "health_score": 0,
                    "top_opportunities": [],
                    "alerts": []
                },
                "micro": {}
            }

        products = perf["products"]
        total_target_vol = sum(p.get("target_volume", 0) for p in products)
        total_real_vol = 0
        total_revenue = 0.0
        
        sku_insights: Dict[str, Any] = {}
        top_gainers = []
        underperformers = []

        for p in products:
            sku = p.get("product_code", "").strip()
            name = p.get("product_name", sku)
            periods = p.get("periods", [])
            
            p_target_vol = p.get("target_volume", 0)
            p_real_vol = sum(w.get("real_vol", 0) for w in periods)
            total_real_vol += p_real_vol
            
            p_revenue = sum((w.get("real_vol", 0) * (w.get("real_price") or w.get("plan_price") or 0)) for w in periods)
            total_revenue += p_revenue
            
            # Pacing calculation
            pct = (p_real_vol / p_target_vol * 100) if p_target_vol > 0 else 0
            
            # Find current/active period
            latest_period = next((w for w in reversed(periods) if w.get("real_vol", 0) > 0), periods[0] if periods else None)
            latest_price = latest_period.get("real_price") or latest_period.get("plan_price") if latest_period else None

            # Generate micro tactical recommendation
            if pct >= 110:
                rec_action = "Aumentar Margem / Subir Preço"
                rec_detail = f"Ritmo acima do planejado ({pct:.0f}% atingido). Recomendado subir preço em +3% a +5% no próximo período para capturar margem sem perder tração."
                rec_badge = "Oportunidade de Margem"
                rec_type = "positive"
                top_gainers.append({"sku": sku, "name": name, "pct": round(pct, 1)})
            elif pct >= 80:
                rec_action = "Manter Estratégia Atual"
                rec_detail = f"Desempenho em linha com a meta ({pct:.0f}% atingido). Mantenha o equilíbrio de preços nos canais principais."
                rec_badge = "No Alvo"
                rec_type = "neutral"
            elif pct >= 40:
                rec_action = "Acelerar Volume / Conceder Desconto"
                rec_detail = f"Ritmo ligeiramente abaixo do ritmo ideal ({pct:.0f}% atingido). Avalie usar margem de spend para cupons ou baixar levemente o preço no Marketplace mais elástico."
                rec_badge = "Atenção"
                rec_type = "warning"
                underperformers.append({"sku": sku, "name": name, "pct": round(pct, 1)})
            else:
                rec_action = "Revisão Tática Urgente"
                rec_detail = f"Baixa conversão ({pct:.0f}% atingido). Verifique competitividade de BuyBox, frete e considere ação promocional ou ajuste de meta no S&OP."
                rec_badge = "Risco de Meta"
                rec_type = "danger"
                underperformers.append({"sku": sku, "name": name, "pct": round(pct, 1)})

            sku_insights[sku] = {
                "sku": sku,
                "product_name": name,
                "progress_pct": round(pct, 1),
                "real_volume": p_real_vol,
                "target_volume": p_target_vol,
                "latest_price": latest_price,
                "recommendation_action": rec_action,
                "recommendation_detail": rec_detail,
                "recommendation_badge": rec_badge,
                "recommendation_type": rec_type,
            }

        global_pct = (total_real_vol / total_target_vol * 100) if total_target_vol > 0 else 0
        
        # Macro Health Score (0-100)
        health_score = min(100, max(0, int(global_pct)))

        headline = f"Desempenho Geral em {global_pct:.1f}% do Volume Planejado"
        if global_pct >= 90:
            summary = f"Excelente ritmo operacional! {len(top_gainers)} produtos estão com tração acima do alvo. O foco atual deve ser otimização de margem média e rentabilidade."
        elif global_pct >= 60:
            summary = f"Ritmo moderado. {len(underperformers)} SKUs exigem atenção tática em precificação e ativação de Ads para fechar o gap da meta mensal."
        else:
            summary = f"Ritmo abaixo do planejado. Recomendamos revisão das metas de volume ou aplicação de estímulos de preço nos canais de maior conversão."

        return {
            "macro": {
                "headline": headline,
                "summary": summary,
                "health_score": health_score,
                "global_progress_pct": round(global_pct, 1),
                "total_target_vol": total_target_vol,
                "total_real_vol": total_real_vol,
                "top_opportunities": top_gainers[:3],
                "alerts": underperformers[:3]
            },
            "micro": sku_insights
        }


    @staticmethod
    def get_sop_preview(
        session: Session,
        year: int,
        month: int,
        company_id: int,
        sheet_id: Optional[int] = None,
    ) -> SOPPreviewResponse:
        """
        Gera a prévia analítica de importação de dados do S&OP para a meta mensal (Luneta).
        Preserva o fluxo existente de importação e fornece comparação exata de volumes e impactos projetados.
        """
        # 1. Localiza a aba (SOPSheet)
        if sheet_id is not None:
            sheet = session.exec(
                select(SOPSheet).where(SOPSheet.id == sheet_id, SOPSheet.company_id == company_id)
            ).first()
        else:
            sheet = session.exec(
                select(SOPSheet).where(SOPSheet.company_id == company_id).order_by(SOPSheet.display_order)
            ).first()

        if not sheet:
            return SOPPreviewResponse(
                sheet_id=None,
                sheet_name="Nenhuma aba S&OP cadastrada",
                year=year,
                month=month,
                total_products_count=0,
                matched_skus_count=0,
                unmatched_skus_count=0,
                total_target_volume=0,
                projected_revenue=0.0,
                products=[],
            )

        # 2. Busca os produtos e metas da aba para o ano/mes especificado
        sheet_products = session.exec(
            select(SOPSheetProduct)
            .where(SOPSheetProduct.sheet_id == sheet.id)
            .order_by(SOPSheetProduct.display_order)
        ).all()

        material_ids = [sp.material_id for sp in sheet_products]

        # Carrega alvos do SOPTarget
        targets = []
        if material_ids:
            targets = session.exec(
                select(SOPTarget).where(
                    SOPTarget.company_id == company_id,
                    SOPTarget.material_id.in_(material_ids),
                    SOPTarget.year == year,
                    SOPTarget.month == month,
                )
            ).all()
        target_by_mat = {t.material_id: (getattr(t, 'target_qty', 0) or getattr(t, 'target_quantity', 0) or 0) for t in targets}

        # Carrega dados de inventario/produtos para obter SKU, nome e custo
        from app.modules.inventory.models import Inventory
        inventories = []
        if material_ids:
            inventories = session.exec(
                select(Inventory).where(
                    Inventory.company_id == company_id,
                    Inventory.material_id.in_(material_ids),
                )
            ).all()
        inv_by_mat = {inv.material_id: inv for inv in inventories}

        # 3. Carrega meta existente para comparar delta
        existing_goal = GoalsService.get_goal_by_period(session, year, month, company_id)
        current_goal_vol_by_sku: Dict[str, int] = {}
        if existing_goal and existing_goal.id:
            existing_goal_prods = GoalsService.get_goal_products(session, existing_goal.id)
            for egp in existing_goal_prods:
                sku_clean = (egp.product_code or "").strip().upper()
                current_goal_vol_by_sku[sku_clean] = egp.target_volume

        preview_products: List[SOPProductPreviewItem] = []
        total_target_vol = 0
        total_projected_rev = 0.0
        matched_count = 0
        unmatched_count = 0

        for sp in sheet_products:
            mat_id = sp.material_id
            sop_vol = int(target_by_mat.get(mat_id, 0))
            inv_item = inv_by_mat.get(mat_id)

            sku = inv_item.sku.strip() if inv_item and inv_item.sku else f"MAT-{mat_id}"
            prod_name = inv_item.product_name if inv_item and inv_item.product_name else f"Material {mat_id}"
            unit_cost = float(inv_item.cost_price or 0.0) if inv_item and inv_item.cost_price else 0.0
            estimated_price = unit_cost * 1.6 if unit_cost > 0 else 50.0

            if inv_item:
                matched_count += 1
            else:
                unmatched_count += 1

            sku_upper = sku.upper()
            current_vol = current_goal_vol_by_sku.get(sku_upper, 0)
            delta_vol = sop_vol - current_vol
            is_new = sku_upper not in current_goal_vol_by_sku

            proj_rev = round(sop_vol * estimated_price, 2)
            total_target_vol += sop_vol
            total_projected_rev += proj_rev

            preview_products.append(
                SOPProductPreviewItem(
                    material_id=mat_id,
                    sku=sku,
                    product_name=prod_name,
                    sop_target_volume=sop_vol,
                    current_goal_volume=current_vol,
                    delta_volume=delta_vol,
                    unit_cost=unit_cost,
                    projected_revenue=proj_rev,
                    is_new_in_goal=is_new,
                )
            )

        return SOPPreviewResponse(
            sheet_id=sheet.id,
            sheet_name=sheet.name,
            year=year,
            month=month,
            total_products_count=len(sheet_products),
            matched_skus_count=matched_count,
            unmatched_skus_count=unmatched_count,
            total_target_volume=total_target_vol,
            projected_revenue=round(total_projected_rev, 2),
            products=preview_products,
        )
