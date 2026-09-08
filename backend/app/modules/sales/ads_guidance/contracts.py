"""Semantic contracts for ADS Guidance and Decision Signals (L1-06).
===================================================================

Provides verifiable operational guidance connecting:
1. Inventory Availability and Supply Gap projections (L1-02).
2. Demand Forecasting consultative state with GF Gate (L1-03).
3. Refund exposure and recovery metrics with GR Gate (L1-04).
4. Operational cases, tasks, and decision invalidations (L1-05).
"""

from __future__ import annotations

import dataclasses
from datetime import datetime
from enum import Enum
from typing import Any, Optional, Sequence


class AdsGuidanceState(str, Enum):
    """Estado do ciclo de orientação de ADS."""

    INVESTIGATE = "INVESTIGATE"  # Dados insuficientes, divergência ou portões GF/GR pendentes
    DECIDE = "DECIDE"  # Lacuna de abastecimento confirmada; requer decisão do operador de tráfego
    MONITOR = "MONITOR"  # Caso operacional ativo com tarefa vinculada ou estoque em nível seguro


class ActionType(str, Enum):
    """Classificação formal da ação recomendada."""

    MODERATE_BUDGET = "MODERATE_BUDGET"  # Moderar teto de investimento para conter aceleração de ruptura
    MAINTAIN = "MAINTAIN"  # Manter ritmo e monitorar cobertura
    REQUEST_REVIEW = "REQUEST_REVIEW"  # Solicitar alinhamento entre compras e tráfego
    MONITOR_CASE = "MONITOR_CASE"  # Acompanhar caso operacional já aberto e tarefa em andamento


@dataclasses.dataclass(frozen=True)
class SupplyGapDetail:
    """Detalhamento determinístico da lacuna temporal entre estoque e reposição."""

    current_stock: float
    daily_sales_rate: float
    days_until_stockout: Optional[int]
    stockout_date: Optional[str]
    next_inbound_arrival_date: Optional[str]
    days_until_inbound: Optional[int]
    supply_gap_days: int
    has_supply_gap: bool
    gap_severity: str  # "NONE", "LOW", "MEDIUM", "CRITICAL"

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


@dataclasses.dataclass(frozen=True)
class GateInfo:
    """Estado auditável de governança de dados (GF para Forecast, GR para Reembolsos)."""

    gate: str  # "GF" ou "GR"
    status: str  # "PENDING" ou "HOMOLOGATED"
    details: str

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)


@dataclasses.dataclass(frozen=True)
class AdsGuidanceSignal:
    """Contrato semântico principal da orientação de ADS (L1-06)."""

    signal_id: str  # URN (ex: "ads_guidance:1:SKU-101:geral:2026-09")
    company_id: int
    sku: str
    product_name: str
    channel: str
    period: str
    state: AdsGuidanceState
    title: str
    summary: str
    recommended_action: str
    action_type: ActionType
    supply_gap: Optional[SupplyGapDetail]
    gate_gf: GateInfo
    gate_gr: GateInfo
    linked_case_id: Optional[str] = None
    linked_task_id: Optional[int] = None
    is_invalidated: bool = False
    invalidation_reason: Optional[str] = None
    evidence: tuple[str, ...] = ()
    generated_at: Optional[datetime] = None

    def to_dict(self) -> dict[str, Any]:
        data = {
            "signal_id": self.signal_id,
            "company_id": self.company_id,
            "sku": self.sku,
            "product_name": self.product_name,
            "channel": self.channel,
            "period": self.period,
            "state": self.state.value,
            "title": self.title,
            "summary": self.summary,
            "recommended_action": self.recommended_action,
            "action_type": self.action_type.value,
            "supply_gap": self.supply_gap.to_dict() if self.supply_gap else None,
            "gate_gf": self.gate_gf.to_dict(),
            "gate_gr": self.gate_gr.to_dict(),
            "linked_case_id": self.linked_case_id,
            "linked_task_id": self.linked_task_id,
            "is_invalidated": self.is_invalidated,
            "invalidation_reason": self.invalidation_reason,
            "evidence": list(self.evidence),
            "generated_at": self.generated_at.isoformat() if self.generated_at else None,
        }
        return data