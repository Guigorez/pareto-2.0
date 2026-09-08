"""
Luneta Context Builder
======================
Builds the comprehensive context for the Luneta Agent (Pricing, Pacing, S&OP, Compras & Estoque).
All mathematics, sums, percentages, and days of coverage are PRE-CALCULATED in Python.
"""

from datetime import date
from typing import Any, Dict, List, Optional
from sqlmodel import Session, desc, select

from app.modules.sales.models import GoalActivityLog, SOPTarget
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.period_utils import get_period_number
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseOrder, PurchaseItem
from app.modules.guilhermina.context.calendar_events import get_marketplace_calendar_context


class LunetaContextBuilder:
    """
    Consolidates data from Luneta, S&OP, Purchase Pipeline, Inventory, and Marketplace Calendar.
    """

    @classmethod
    def build_context(
        cls,
        session: Session,
        year: int,
        month: int,
        company_id: int,
        target_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        ref_date = target_date or date.today()
        period_str = f"{year:04d}-{month:02d}"

        # 1. Performance and Goals from Luneta
        perf_data = GoalsService.get_goal_performance_detail(session, year, month, company_id) or {}
        products_perf = perf_data.get("products", [])

        # 2. Periods of the cycle
        periods_meta = perf_data.get("periods", [])
        current_period_num = get_period_number(ref_date) if (ref_date.year == year and ref_date.month == month) else (len(periods_meta) or 1)

        # 3. Fetch S&OP Future Demand (Month + 1, Month + 2)
        sop_map = cls._fetch_sop_targets(session, year, month, company_id)

        # 4. Fetch Purchase / Import pipeline for SKUs
        purchase_pipeline = cls._fetch_purchase_pipeline(session, company_id)

        # 5. Fetch Inventory and Coverage
        inv_map = cls._fetch_inventory(session, company_id)

        # 6. Fetch Recent Activity Logs / Price History
        logs_map = cls._fetch_recent_logs(session, period_str, company_id)

        # 7. Marketplace Promotional Calendar
        calendar_events = get_marketplace_calendar_context(ref_date, window_days=14)

        # Build SKU Level Structured Analytics
        sku_analytics: List[Dict[str, Any]] = []
        total_target_vol = 0
        total_real_vol = 0
        total_revenue = 0.0

        for p in products_perf:
            sku = str(p.get("product_code", "")).strip()
            name = p.get("product_name", sku)
            target_vol = p.get("target_volume", 0)
            periods = p.get("periods", [])

            p_real_vol = sum(w.get("real_vol", 0) for w in periods)
            p_revenue = sum((w.get("real_vol", 0) * (w.get("real_price") or w.get("plan_price") or 0)) for w in periods)

            total_target_vol += target_vol
            total_real_vol += p_real_vol
            total_revenue += p_revenue

            # Pacing
            pacing_pct = (p_real_vol / target_vol * 100) if target_vol > 0 else 0

            # Current Period Details (P_n)
            curr_w = next((w for w in periods if w.get("period") == current_period_num), periods[-1] if periods else {})
            plan_price = curr_w.get("plan_price", 0.0)
            real_price = curr_w.get("real_price") or plan_price
            price_delta_pct = ((real_price - plan_price) / plan_price * 100) if plan_price > 0 else 0.0

            # Inventory data
            inv_item = inv_map.get(sku, {})
            physical_stock = inv_item.get("quantity", 0)
            reserved_stock = inv_item.get("reserved", 0)
            available_stock = max(0, physical_stock - reserved_stock)

            # Daily sales pace & Coverage days
            days_elapsed = max(1, ref_date.day) if (ref_date.year == year and ref_date.month == month) else 30
            daily_run_rate = p_real_vol / days_elapsed
            coverage_days = round(available_stock / daily_run_rate) if daily_run_rate > 0 else 999

            # Purchase Pipeline for this SKU
            incoming_shipments = purchase_pipeline.get(sku, [])
            total_incoming_qty = sum(s.get("quantity", 0) or s.get("qty", 0) for s in incoming_shipments)

            # Supply Gap calculation (deterministic AT02 rule)
            has_supply_gap = False
            gap_days = 0
            if incoming_shipments and daily_run_rate > 0:
                for s in incoming_shipments:
                    eta_str = s.get("eta_date")
                    if eta_str:
                        try:
                            inbound_date = date.fromisoformat(eta_str)
                            days_to_inbound = (inbound_date - ref_date).days
                            if days_to_inbound > coverage_days:
                                has_supply_gap = True
                                gap_days = max(gap_days, days_to_inbound - coverage_days)
                        except Exception:
                            pass

            # S&OP targets for next months
            next_m1 = month + 1 if month < 12 else 1
            next_y1 = year if month < 12 else year + 1
            sop_future_qty = sop_map.get(sku, {}).get(f"{next_y1}-{next_m1:02d}", 0)

            # Price change logs
            sku_logs = logs_map.get(sku, [])

            sku_analytics.append({
                "sku": sku,
                "name": name,
                "target_volume": target_vol,
                "real_volume": p_real_vol,
                "pacing_pct": round(pacing_pct, 1),
                "revenue": round(p_revenue, 2),
                "current_period": f"P{current_period_num}",
                "plan_price": round(plan_price, 2),
                "real_price": round(real_price, 2),
                "price_variance_pct": round(price_delta_pct, 1),
                "stock": {
                    "physical": physical_stock,
                    "available": available_stock,
                    "daily_run_rate": round(daily_run_rate, 1),
                    "coverage_days": coverage_days,
                },
                "incoming_purchases": {
                    "total_incoming_qty": total_incoming_qty,
                    "shipments": incoming_shipments,
                    "has_incoming": total_incoming_qty > 0,
                },
                "supply_gap": {
                    "has_gap": has_supply_gap,
                    "gap_days": gap_days,
                    "guidance": (
                        f"Risco de ruptura: estoque esgota em ~{coverage_days} dias antes da reposição "
                        f"(lacuna estimada de {gap_days} dias). Moderar investimento em campanhas de topo de funil."
                        if has_supply_gap
                        else "Cobertura suficiente até a chegada do próximo lote."
                    ),
                },
                "sop_future_demand": {
                    "next_month_target": sop_future_qty,
                },
                "recent_price_logs": sku_logs[:3],
            })

        # Global macro calculations
        global_pacing = (total_real_vol / total_target_vol * 100) if total_target_vol > 0 else 0
        health_score = min(100, max(0, int(global_pacing)))

        return {
            "period": period_str,
            "reference_date": ref_date.strftime("%d/%m/%Y"),
            "current_period_number": current_period_num,
            "macro": {
                "health_score": health_score,
                "total_target_volume": total_target_vol,
                "total_real_volume": total_real_vol,
                "global_pacing_pct": round(global_pacing, 1),
                "total_revenue": round(total_revenue, 2),
                "sku_count": len(sku_analytics),
            },
            "promotional_calendar": calendar_events,
            "skus": sku_analytics,
        }

    @classmethod
    def format_text_context(cls, context_dict: Dict[str, Any]) -> str:
        """
        Converts the pre-calculated dictionary into a concise, readable textual context for the LLM.
        """
        macro = context_dict.get("macro", {})
        lines = []

        lines.append(f"=== PAINEL DE METAS & PRICING (LUNETA) — CICLO {context_dict.get('period')} ===")
        lines.append(f"Data de Referência: {context_dict.get('reference_date')} (Período P{context_dict.get('current_period_number')})")
        lines.append(f"Volume Planejado: {macro.get('total_target_volume')} un | Volume Realizado: {macro.get('total_real_volume')} un ({macro.get('global_pacing_pct')}%)")
        lines.append(f"Faturamento Realizado: R$ {macro.get('total_revenue', 0):,.2f}")
        lines.append(f"Score de Saúde do Ciclo: {macro.get('health_score')}/100\n")

        # Promotional Calendar Context
        events = context_dict.get("promotional_calendar", [])
        if events:
            lines.append("--- CALENDÁRIO PROMOCIONAL DOS MARKETPLACES (ANTI-MIOPIA) ---")
            for ev in events:
                lines.append(f"• [{ev['marketplaces']}] {ev['title']} — Data: {ev['date']} ({ev['status']})")
            lines.append("Nota: Picos e quedas de volume podem ser explicados por mega-eventos recentes ou próximos.\n")

        # SKU Analytics
        lines.append("--- ANÁLISE DETALHADA POR PRODUTO (SKU) ---")
        for s in context_dict.get("skus", []):
            sku = s["sku"]
            name = s["name"]
            pacing = s["pacing_pct"]
            plan_p = s["plan_price"]
            real_p = s["real_price"]
            var_p = s["price_variance_pct"]
            st = s["stock"]
            inc = s["incoming_purchases"]
            sop = s["sop_future_demand"]

            lines.append(f"SKU: {sku} - {name}")
            lines.append(f"  • Pacing Vendas: {s['real_volume']}/{s['target_volume']} un ({pacing}%) | Ritmo: {st['daily_run_rate']} un/dia")
            lines.append(f"  • Preço no P{s['current_period']}: Planejado R$ {plan_p:.2f} | Praticado R$ {real_p:.2f} (Variação: {var_p:+.1f}%)")
            lines.append(f"  • Estoque Físico: {st['available']} un disponíveis (Cobertura estimada: {st['coverage_days']} dias)")

            if inc["has_incoming"]:
                shipments_str = ", ".join([f"{sh['qty']} un em '{sh['operation']}' ({sh['status']})" for sh in inc["shipments"]])
                lines.append(f"  • REPOSIÇÃO A CAMINHO: Total {inc['total_incoming_qty']} un [{shipments_str}]")
            else:
                lines.append("  • REPOSIÇÃO A CAMINHO: Nenhuma compra em trânsito no módulo /compras.")

            if sop["next_month_target"] > 0:
                lines.append(f"  • S&OP Mês Seguinte: Meta planejada de {sop['next_month_target']} un.")

            logs = s.get("recent_price_logs", [])
            if logs:
                log_str = "; ".join([f"{l['action_type']}: {l['description']}" for l in logs])
                lines.append(f"  • Histórico Recente: {log_str}")

            lines.append("")

        return "\n".join(lines)

    @staticmethod
    def _fetch_sop_targets(session: Session, year: int, month: int, company_id: int) -> Dict[str, Dict[str, int]]:
        """Map of sku -> { 'YYYY-MM': target_qty }"""
        res: Dict[str, Dict[str, int]] = {}
        try:
            stmt = select(SOPTarget).where(SOPTarget.company_id == company_id)
            targets = session.exec(stmt).all()
            for t in targets:
                sku = str(t.product_sku).strip()
                if sku not in res:
                    res[sku] = {}
                key = f"{t.year:04d}-{t.month:02d}"
                res[sku][key] = t.target_qty or 0
        except Exception:
            pass
        return res

    @staticmethod
    def _fetch_purchase_pipeline(session: Session, company_id: int) -> Dict[str, List[Dict]]:
        """Map of sku -> list of incoming purchase operations with status and qty"""
        res: Dict[str, List[Dict]] = {}
        try:
            # Look up active import operations
            stmt = (
                select(PurchaseItem, PurchaseOrder, ImportOperation)
                .join(PurchaseOrder, PurchaseItem.order_id == PurchaseOrder.id)
                .join(ImportOperation, PurchaseOrder.operation_id == ImportOperation.id)
                .where(ImportOperation.company_id == company_id)
                .where(ImportOperation.status.in_(["planning", "active", "embarcado", "transporte", "aduana"]))
            )
            rows = session.exec(stmt).all()
            for item, order, op in rows:
                code_sku = str(getattr(item, "product_sku", None) or getattr(item, "product_code", None) or "").strip()
                name_sku = str(item.product_name or "").strip()
                matched_skus = {s for s in [code_sku, name_sku] if s}

                dt = op.date_entregue or op.date_aduana or op.date_transporte or op.date_embarcado
                entry = {
                    "operation": op.name,
                    "status": op.status,
                    "qty": int(item.quantity or 0),
                    "eta": dt.strftime("%d/%m/%Y") if dt else "Em trânsito",
                    "eta_date": dt.date().isoformat() if dt else None,
                }
                for s in matched_skus:
                    if s not in res:
                        res[s] = []
                    res[s].append(entry)
        except Exception:
            pass
        return res

    @staticmethod
    def _fetch_inventory(session: Session, company_id: int) -> Dict[str, Dict]:
        """Map of sku -> { quantity, reserved, cost_price }"""
        res: Dict[str, Dict] = {}
        try:
            stmt = select(Inventory).where(Inventory.company_id == company_id)
            invs = session.exec(stmt).all()
            for i in invs:
                sku = str(i.sku or "").strip()
                if not sku or sku == "N/A":
                    continue
                res[sku] = {
                    "quantity": float(i.quantity or 0),
                    "reserved": float(i.reserved or 0),
                    "cost_price": float(i.cost_price or 0),
                }
        except Exception:
            pass
        return res

    @staticmethod
    def _fetch_recent_logs(session: Session, period_str: str, company_id: int) -> Dict[str, List[Dict]]:
        """Map of sku -> list of recent logs"""
        res: Dict[str, List[Dict]] = {}
        try:
            stmt = (
                select(GoalActivityLog)
                .where(GoalActivityLog.company_id == company_id, GoalActivityLog.period == period_str)
                .order_by(desc(GoalActivityLog.created_at))
                .limit(50)
            )
            logs = session.exec(stmt).all()
            for l in logs:
                if not l.sku:
                    continue
                sku = l.sku.strip()
                if sku not in res:
                    res[sku] = []
                res[sku].append({
                    "action_type": l.action_type,
                    "description": l.description or "",
                    "author": l.author,
                    "created_at": l.created_at.strftime("%d/%m %H:%M"),
                })
        except Exception:
            pass
        return res
