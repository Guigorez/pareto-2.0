"""Semantic contracts for persistent domain events, operational cases, and workflow integration (L1-05).

Resolves findings and requirements:
1. Durable outbox pattern for operational events (import ETA delays, stockouts, etc.).
2. Deduplicated, recoverable operational cases linking one cause to multiple affected entities.
3. Official binding to the existing `tasks` module with evidence requirements.
4. Deterministic invalidation of stale decisions when inbound timelines change.
5. Strict tenant isolation and auditability.
"""

from __future__ import annotations

import dataclasses
from datetime import datetime
from enum import Enum
import hashlib
from typing import Any, Optional, Sequence


class CaseCategory(str, Enum):
    """Categorias formais de incidentes operacionais."""

    IMPORT_DELAY = "IMPORT_DELAY"  # Atraso em marco temporal de importação
    STOCKOUT_RISK = "STOCKOUT_RISK"  # Ruptura iminente antes da chegada de lote
    HIGH_REFUND_SURGE = "HIGH_REFUND_SURGE"  # Disparo de devoluções com impacto em margem
    ADS_OVERSPEND = "ADS_OVERSPEND"  # Investimento publicitário em item sem estoque suficiente


class CaseStatus(str, Enum):
    """Ciclo de vida de um caso operacional."""

    OPEN = "OPEN"  # Aberto e aguardando triagem
    IN_ANALYSIS = "IN_ANALYSIS"  # Em avaliação operacional
    ACTION_PROPOSED = "ACTION_PROPOSED"  # Ação proposta (ex: pausar ADS, frete aéreo)
    WAITING_EVIDENCE = "WAITING_EVIDENCE"  # Aguardando confirmação do operador ou terceiro
    RESOLVED = "RESOLVED"  # Resolvido com evidência auditável comprovada
    DISMISSED = "DISMISSED"  # Desconsiderado com justificativa formal


class EventProcessingState(str, Enum):
    """Estados de processamento no Padrão Outbox."""

    PENDING = "PENDING"  # Gravado atomicamente com a transação de negócio
    CLAIMED = "CLAIMED"  # Bloqueado por um worker via lease com timeout
    PROCESSED = "PROCESSED"  # Concluído com sucesso
    FAILED = "FAILED"  # Falha no processamento; elegível a retry
    DEAD_LETTER = "DEAD_LETTER"  # Falha definitiva após esgotar retries (máx 5)


@dataclasses.dataclass(frozen=True)
class AffectedEntity:
    """Entidade de negócio impactada por uma causa raiz comum."""

    entity_type: str  # "sku", "container", "campaign", "order"
    entity_id: str
    canonical_sku: Optional[str] = None
    impact_description: str = ""
    estimated_units_at_risk: Optional[float] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "canonical_sku": self.canonical_sku,
            "impact_description": self.impact_description,
            "estimated_units_at_risk": self.estimated_units_at_risk,
        }


@dataclasses.dataclass(frozen=True)
class OperationalCaseContract:
    """Contrato oficial de caso operacional persistente (L1-05)."""

    case_id: str  # URN (ex: "case:1:import_delay:op_104")
    company_id: int
    deduplication_hash: str  # SHA-256 (company_id + category + cause_identifier)
    cause_identifier: str  # Ex: "operation_id:104:delay"
    category: CaseCategory
    title: str
    description: str
    severity: str  # "LOW", "MEDIUM", "HIGH", "CRITICAL"
    status: CaseStatus
    affected_entities: tuple[AffectedEntity, ...]

    assignee: Optional[dict[str, Any]] = None  # None se sem dono configurado (não inventar usuário!)
    task_binding: Optional[dict[str, Any]] = None  # {task_id, task_status, task_version}
    last_processed_version: int = 1
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    resolution_evidence: Optional[str] = None

    @classmethod
    def compute_deduplication_hash(
        cls, company_id: int, category: str, cause_identifier: str
    ) -> str:
        """Gera o hash determinístico para agrupar múltiplos eventos do mesmo incidente."""
        raw = f"{company_id}:{category.upper().strip()}:{cause_identifier.strip()}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    def to_dict(self) -> dict[str, Any]:
        return {
            "case_id": self.case_id,
            "company_id": self.company_id,
            "deduplication_hash": self.deduplication_hash,
            "cause_identifier": self.cause_identifier,
            "category": self.category.value,
            "title": self.title,
            "description": self.description,
            "severity": self.severity,
            "status": self.status.value,
            "affected_entities": [e.to_dict() for e in self.affected_entities],
            "assignee": self.assignee,
            "task_binding": self.task_binding,
            "last_processed_version": self.last_processed_version,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
            "resolution_evidence": self.resolution_evidence,
        }


@dataclasses.dataclass(frozen=True)
class PersistentDomainEvent:
    """Contrato de evento persistente com Padrão Outbox transacional."""

    event_id: str  # UUID
    company_id: int
    event_type: str  # "import_eta_changed", etc.
    aggregate_type: str  # "import_operation", "purchase_order", etc.
    aggregate_id: str
    aggregate_version: int
    idempotency_key: str
    payload: dict[str, Any]
    processing_state: EventProcessingState = EventProcessingState.PENDING
    retry_count: int = 0
    locked_until: Optional[datetime] = None
    last_error: Optional[str] = None
    occurred_at: Optional[datetime] = None
    recorded_at: Optional[datetime] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "event_id": self.event_id,
            "company_id": self.company_id,
            "event_type": self.event_type,
            "aggregate_type": self.aggregate_type,
            "aggregate_id": self.aggregate_id,
            "aggregate_version": self.aggregate_version,
            "idempotency_key": self.idempotency_key,
            "payload": self.payload,
            "processing_state": self.processing_state.value,
            "retry_count": self.retry_count,
            "locked_until": self.locked_until.isoformat() if self.locked_until else None,
            "last_error": self.last_error,
            "occurred_at": self.occurred_at.isoformat() if self.occurred_at else None,
            "recorded_at": self.recorded_at.isoformat() if self.recorded_at else None,
        }
