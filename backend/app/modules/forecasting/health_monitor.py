"""Proactive Inventory Health Monitor and Stockout Alert Engine.

Scans tenant inventory against rolling forward demand projections to proactively
detect imminent stockouts, overstock cash traps, and dead stock without requiring
manual user forecast execution.
"""

from __future__ import annotations

import dataclasses
from datetime import date, datetime, timedelta
from typing import Any

import numpy as np
from sqlalchemy import func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder
from app.modules.sales.models import Sale, SaleItem

from .models import ForecastAlertRecord
from .providers.mean_reversion import AdaptiveMeanReversionProvider
from .repository import load_demand_series
from .schemas import ForecastRequest


@dataclasses.dataclass(frozen=True)
class InventoryHealthScanSummary:
    """Consolidated metrics from a proactive inventory health scan."""

    company_id: int
    scanned_at: datetime
    total_skus_scanned: int
    critical_alerts: int
    warning_alerts: int
    info_alerts: int
    total_revenue_at_risk: float
    total_idle_capital_at_risk: float
    alerts: list[ForecastAlertRecord]
    stale_skus_count: int = 0

    def to_dict(self) -> dict[str, Any]:
        return {
            "company_id": self.company_id,
            "scanned_at": self.scanned_at.isoformat(),
            "total_skus_scanned": self.total_skus_scanned,
            "critical_alerts": self.critical_alerts,
            "warning_alerts": self.warning_alerts,
            "info_alerts": self.info_alerts,
            "total_revenue_at_risk": self.total_revenue_at_risk,
            "total_idle_capital_at_risk": self.total_idle_capital_at_risk,
            "alerts_count": len(self.alerts),
            "stale_skus_count": self.stale_skus_count,
        }


class InventoryHealthMonitor:
    """Proactive background auditor for stockout prevention and capital optimization."""

    def __init__(self) -> None:
        self.provider = AdaptiveMeanReversionProvider(anchor_window=12, decay_rate=0.5)

    @staticmethod
    async def _load_inbound_by_sku(
        session: AsyncSession,
        company_id: int,
    ) -> dict[str, float]:
        """Return quantities in non-terminal purchase orders for the tenant."""

        terminal_statuses = (
            "entregue",
            "completed",
            "concluida",
            "cancelada",
            "cancelled",
            "archived",
        )
        stmt = (
            select(PurchaseItem.product_sku, func.sum(PurchaseItem.quantity))
            .join(PurchaseOrder, PurchaseOrder.id == PurchaseItem.order_id)
            .join(ImportOperation, ImportOperation.id == PurchaseOrder.operation_id)
            .where(
                PurchaseItem.company_id == company_id,
                PurchaseItem.product_sku.is_not(None),
                PurchaseOrder.status.notin_(terminal_statuses),
                ImportOperation.status.notin_(terminal_statuses),
            )
            .group_by(PurchaseItem.product_sku)
        )
        rows = (await session.execute(stmt)).all()
        return {
            str(sku).strip(): max(float(quantity or 0.0), 0.0)
            for sku, quantity in rows
            if sku and float(quantity or 0.0) > 0.0
        }

    @staticmethod
    async def _load_observed_sale_prices(
        session: AsyncSession,
        company_id: int,
        *,
        since: date,
    ) -> dict[str, float]:
        """Return weighted observed unit prices, excluding terminal sales."""

        terminal_statuses = (
            "cancelado",
            "cancelada",
            "cancelled",
            "canceled",
            "devolvido",
            "refunded",
        )
        stmt = (
            select(
                SaleItem.code,
                func.sum(SaleItem.price * SaleItem.quantity),
                func.sum(SaleItem.quantity),
            )
            .join(Sale, Sale.id == SaleItem.sale_id)
            .where(
                SaleItem.company_id == company_id,
                SaleItem.code.is_not(None),
                Sale.issue_date >= since,
                Sale.status.notin_(terminal_statuses),
                SaleItem.price > 0.0,
                SaleItem.quantity > 0.0,
            )
            .group_by(SaleItem.code)
        )
        rows = (await session.execute(stmt)).all()
        prices: dict[str, float] = {}
        for sku, revenue, quantity in rows:
            if sku and quantity and float(quantity) > 0.0:
                prices[str(sku).strip()] = max(
                    float(revenue or 0.0) / float(quantity), 0.0
                )
        return prices

    async def scan_company_inventory(
        self,
        session: AsyncSession,
        company_id: int,
        *,
        default_lead_time_days: int = 84,  # 12 weeks for ocean import
        horizon_weeks: int = 12,
    ) -> InventoryHealthScanSummary:
        """Scan catalog, project demand, evaluate health rules, and persist alerts."""
        now = utcnow()
        today = date.today()
        start_date = today - timedelta(days=52 * 7)

        # 1. Load active inventory items for the company
        inv_stmt = select(Inventory).where(
            Inventory.company_id == company_id,
            Inventory.sku.is_not(None),
        )
        inv_items = (await session.execute(inv_stmt)).scalars().all()
        if not inv_items:
            return InventoryHealthScanSummary(
                company_id=company_id,
                scanned_at=now,
                total_skus_scanned=0,
                critical_alerts=0,
                warning_alerts=0,
                info_alerts=0,
                total_revenue_at_risk=0.0,
                total_idle_capital_at_risk=0.0,
                alerts=[],
            )

        inbound_by_sku = await self._load_inbound_by_sku(session, company_id)
        observed_sale_prices = await self._load_observed_sale_prices(
            session,
            company_id,
            since=today - timedelta(days=365),
        )
        # Build all demand series in one bounded repository call. The prior
        # implementation queried sales and inventory history once per SKU,
        # turning a catalog scan into an N+1 workload.
        series_by_sku = await load_demand_series(
            session,
            company_id,
            start_date=start_date,
            end_date=today,
            frequency="W",
            require_complete_snapshots=True,
        )

        # 2. Deactivate previous active alerts for this company to refresh state
        existing_alerts_stmt = select(ForecastAlertRecord).where(
            ForecastAlertRecord.company_id == company_id,
            ForecastAlertRecord.status == "active",
        )
        existing_active = (await session.execute(existing_alerts_stmt)).scalars().all()
        for old_alert in existing_active:
            old_alert.status = "resolved"
            old_alert.updated_at = now
            session.add(old_alert)

        generated_alerts: list[ForecastAlertRecord] = []
        total_rev_risk = 0.0
        total_idle_risk = 0.0
        critical_count = 0
        warning_count = 0
        info_count = 0
        stale_skus_count = 0

        for inv in inv_items:
            clean_sku = inv.sku.strip() if inv.sku else ""
            if not clean_sku:
                continue

            physical_stock = max(float(inv.quantity or 0.0), 0.0)
            reserved_stock = max(float(inv.reserved or 0.0), 0.0)
            current_stock = max(physical_stock - reserved_stock, 0.0)
            inbound_stock = inbound_by_sku.get(clean_sku, 0.0)
            cost_price = max(float(inv.cost_price or 0.0), 0.0)
            sale_price = observed_sale_prices.get(
                clean_sku,
                observed_sale_prices.get(str(inv.material_id), 0.0),
            )

            # Check snapshot recency (Gate 2: Telemetry & Snapshot Completeness)
            is_stale_snapshot = False
            synced_at = getattr(inv, "synced_at", None)
            if synced_at is not None:
                synced_dt = synced_at.replace(tzinfo=None) if hasattr(synced_at, "tzinfo") and synced_at.tzinfo else synced_at
                now_dt = now.replace(tzinfo=None) if hasattr(now, "tzinfo") and now.tzinfo else now
                if (now_dt - synced_dt).total_seconds() > (48 * 3600):
                    is_stale_snapshot = True
            else:
                is_stale_snapshot = True

            if is_stale_snapshot:
                stale_skus_count += 1

            # Resolve by canonical SKU, with material id as a defensive
            # fallback for legacy inventory rows.
            series = series_by_sku.get(clean_sku)
            if series is None and inv.material_id is not None:
                series = series_by_sku.get(str(inv.material_id))

            # Calibrate data confidence based on snapshot freshness and series history
            if is_stale_snapshot:
                data_confidence = "low"
            elif series is not None and getattr(series, "context_length", 0) >= 26 and getattr(series, "observed_ratio", 0.0) >= 0.8:
                data_confidence = "high"
            elif series is not None and getattr(series, "context_length", 0) >= 8:
                data_confidence = "medium"
            else:
                data_confidence = "low"

            stale_note = (
                " [AVISO: SNAPSHOT DEFASADO (>48h sem sync ERP). Confirmar estoque físico antes de emitir compras.]"
                if is_stale_snapshot
                else ""
            )

            # Estimate future projected demand
            if series and series.context_length >= 4 and sum(series.uncensored_values()) > 0:
                history = np.asarray(series.uncensored_values(), dtype=np.float64)
                req = ForecastRequest(
                    target=history,
                    horizon=horizon_weeks,
                    series_id=clean_sku,
                )
                forecast_res = self.provider.forecast(req)
                proj_weekly = float(np.mean(forecast_res.point_forecast))
            else:
                proj_weekly = 0.0

            daily_burn = proj_weekly / 7.0
            coverage_days = (current_stock / daily_burn) if daily_burn > 1e-4 else 999.0

            alert: ForecastAlertRecord | None = None
            revenue_at_risk = 0.0
            margin_at_risk: float | None = None
            capital_at_risk = 0.0
            price_source = (
                "observed_sale_item_weighted_365d" if sale_price > 0.0 else "unavailable"
            )
            price_note = (
                " Preço de venda observado indisponível; receita e margem não foram estimadas."
                if sale_price <= 0.0
                else ""
            )

            # --- Rule A: Out of Stock currently (Critical) ---
            if current_stock <= 0.0 and proj_weekly > 0.0:
                risk_units = default_lead_time_days * daily_burn
                revenue_at_risk = risk_units * sale_price if sale_price > 0.0 else 0.0
                margin_at_risk = (
                    risk_units * max(sale_price - cost_price, 0.0)
                    if sale_price > 0.0
                    else None
                )
                fin_impact = revenue_at_risk
                alert = ForecastAlertRecord(
                    company_id=company_id,
                    sku=clean_sku,
                    product_name=inv.product_name,
                    alert_type="out_of_stock",
                    severity="critical",
                    current_stock=0.0,
                    projected_weekly_demand=proj_weekly,
                    coverage_days=0.0,
                    lead_time_days=default_lead_time_days,
                    stockout_date=today,
                    inbound_stock=inbound_stock,
                    financial_impact=fin_impact,
                    suggested_action=(
                        f"Ruptura em andamento! Demanda semanal projetada de {proj_weekly:.0f} un. "
                        f"Há {inbound_stock:.0f} un. em pedidos abertos. Validar ETA e reposição "
                        f"emergencial para cobrir {default_lead_time_days} dias de lead time."
                        f"{price_note}{stale_note}"
                    ),
                    created_at=now,
                    updated_at=now,
                )
                critical_count += 1
                total_rev_risk += fin_impact

            # --- Rule B: Imminent Stockout before lead time arrives (Critical) ---
            elif coverage_days <= default_lead_time_days and proj_weekly > 0.0:
                gap_days = max(default_lead_time_days - coverage_days, 0.0)
                risk_units = gap_days * daily_burn
                revenue_at_risk = risk_units * sale_price if sale_price > 0.0 else 0.0
                margin_at_risk = (
                    risk_units * max(sale_price - cost_price, 0.0)
                    if sale_price > 0.0
                    else None
                )
                fin_impact = revenue_at_risk
                stk_date = today + timedelta(days=int(coverage_days))
                alert = ForecastAlertRecord(
                    company_id=company_id,
                    sku=clean_sku,
                    product_name=inv.product_name,
                    alert_type="imminent_stockout",
                    severity="critical",
                    current_stock=current_stock,
                    projected_weekly_demand=proj_weekly,
                    coverage_days=coverage_days,
                    lead_time_days=default_lead_time_days,
                    stockout_date=stk_date,
                    inbound_stock=inbound_stock,
                    financial_impact=fin_impact,
                    suggested_action=(
                        f"Estoque esgotará em ~{int(coverage_days)} dias (data estimada: {stk_date.isoformat()}), "
                        f"antes da chegada do ciclo de importação de {default_lead_time_days} dias. "
                        f"Validar {inbound_stock:.0f} un. em trânsito antes de disparar nova ordem."
                        f"{price_note}{stale_note}"
                    ),
                    created_at=now,
                    updated_at=now,
                )
                critical_count += 1
                total_rev_risk += fin_impact

            # --- Rule C: Stockout Approaching / Reorder Point Window (Warning) ---
            elif coverage_days <= (default_lead_time_days + 14) and proj_weekly > 0.0:
                risk_units = proj_weekly
                revenue_at_risk = risk_units * sale_price if sale_price > 0.0 else 0.0
                margin_at_risk = (
                    risk_units * max(sale_price - cost_price, 0.0)
                    if sale_price > 0.0
                    else None
                )
                fin_impact = revenue_at_risk
                stk_date = today + timedelta(days=int(coverage_days))
                alert = ForecastAlertRecord(
                    company_id=company_id,
                    sku=clean_sku,
                    product_name=inv.product_name,
                    alert_type="reorder_approaching",
                    severity="warning",
                    current_stock=current_stock,
                    projected_weekly_demand=proj_weekly,
                    coverage_days=coverage_days,
                    lead_time_days=default_lead_time_days,
                    stockout_date=stk_date,
                    inbound_stock=inbound_stock,
                    financial_impact=fin_impact,
                    suggested_action=(
                        f"Ponto de Pedido se aproximando ({int(coverage_days)} dias de estoque restante). "
                        f"Planejar consolidação no próximo contêiner.{price_note}{stale_note}"
                    ),
                    created_at=now,
                    updated_at=now,
                )
                warning_count += 1
                total_rev_risk += fin_impact

            # --- Rule D: Overstock / Idle Working Capital Trap (Warning) ---
            elif coverage_days > 180.0 and current_stock > 20 and daily_burn > 0.0:
                excess_units = max(current_stock - (90.0 * daily_burn), 0.0)
                capital_at_risk = excess_units * cost_price
                fin_impact = capital_at_risk
                if fin_impact >= 2000.0:
                    alert = ForecastAlertRecord(
                        company_id=company_id,
                        sku=clean_sku,
                        product_name=inv.product_name,
                        alert_type="overstock_excess",
                        severity="warning",
                        current_stock=current_stock,
                        projected_weekly_demand=proj_weekly,
                        coverage_days=coverage_days,
                        lead_time_days=default_lead_time_days,
                        inbound_stock=inbound_stock,
                        financial_impact=fin_impact,
                        suggested_action=(
                            f"Excesso de estoque com cobertura de {int(coverage_days)} dias (> 6 meses). "
                            f"Pausar compras futuras. Avaliar campanhas de aceleração para liberar R$ {fin_impact:,.2f} de capital."
                            f"{stale_note}"
                        ),
                        created_at=now,
                        updated_at=now,
                    )
                    warning_count += 1
                    total_idle_risk += fin_impact

            # --- Rule E: Dead Stock without traction (Info) ---
            elif current_stock > 0.0 and proj_weekly == 0.0:
                capital_at_risk = current_stock * cost_price
                fin_impact = capital_at_risk
                if fin_impact >= 500.0:
                    alert = ForecastAlertRecord(
                        company_id=company_id,
                        sku=clean_sku,
                        product_name=inv.product_name,
                        alert_type="dead_stock",
                        severity="info",
                        current_stock=current_stock,
                        projected_weekly_demand=0.0,
                        coverage_days=999.0,
                        lead_time_days=default_lead_time_days,
                        inbound_stock=inbound_stock,
                        financial_impact=fin_impact,
                        suggested_action=(
                            f"Estoque inativo com {current_stock:,.0f} unidades sem vendas nos últimos 12 meses. "
                            f"R$ {fin_impact:,.2f} parados em armazém. Avaliar liquidação ou devolução."
                            f"{stale_note}"
                        ),
                        created_at=now,
                        updated_at=now,
                    )
                    info_count += 1
                    total_idle_risk += fin_impact

            if alert:
                alert.revenue_at_risk = float(revenue_at_risk)
                alert.margin_at_risk = (
                    float(margin_at_risk) if margin_at_risk is not None else None
                )
                alert.capital_at_risk = float(capital_at_risk)
                alert.price_source = price_source
                alert.data_confidence = data_confidence
                session.add(alert)
                generated_alerts.append(alert)

        await session.commit()

        return InventoryHealthScanSummary(
            company_id=company_id,
            scanned_at=now,
            total_skus_scanned=len(inv_items),
            critical_alerts=critical_count,
            warning_alerts=warning_count,
            info_alerts=info_count,
            total_revenue_at_risk=total_rev_risk,
            total_idle_capital_at_risk=total_idle_risk,
            alerts=generated_alerts,
            stale_skus_count=stale_skus_count,
        )


__all__ = ["InventoryHealthMonitor", "InventoryHealthScanSummary"]
