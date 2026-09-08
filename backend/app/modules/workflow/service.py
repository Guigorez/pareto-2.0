"""Workflow Service for Operational Events, Cases, and Tasks (L1-05).
===================================================================

Implements:
1. Transactional Outbox event emission (`emit_event_in_tx`).
2. Resumable, lease-locking event worker with dead-letter queue (`process_pending_events`).
3. Deduplicated operational case creation and update linking root causes to tasks.
4. Rigid evidence enforcement on case resolution (reading/ack does not close a case).
5. Downstream decision invalidation.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import logging
from typing import Any, Optional, Sequence
import uuid

from sqlalchemy import or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.time import utcnow
from app.modules.tasks.models import Task
from app.modules.workflow.contracts import (
    CaseCategory,
    CaseStatus,
    EventProcessingState,
    OperationalCaseContract,
)
from app.modules.workflow.invalidation import DecisionInvalidator
from app.modules.workflow.models import (
    OperationalCase,
    OperationalEvent,
)

logger = logging.getLogger(__name__)


class WorkflowService:
    """Service layer managing transactional domain events and operational cases."""

    @staticmethod
    async def emit_event_in_tx(
        db: AsyncSession,
        company_id: int,
        event_type: str,
        aggregate_type: str,
        aggregate_id: str,
        aggregate_version: int,
        payload: dict[str, Any],
        idempotency_key: str,
        occurred_at: Optional[datetime] = None,
    ) -> OperationalEvent:
        """Persist a domain event in the caller's transaction using the Outbox pattern.

        Guarantees that the event is committed or rolled back atomically alongside
        the domain entity modification.
        """
        # Idempotency check: if already recorded in this company, return existing
        existing_stmt = select(OperationalEvent).where(
            OperationalEvent.company_id == company_id,
            OperationalEvent.idempotency_key == idempotency_key,
        )
        existing_res = await db.execute(existing_stmt)
        existing = existing_res.scalars().first()
        if existing:
            return existing

        now = utcnow()
        event = OperationalEvent(
            event_id=str(uuid.uuid4()),
            company_id=company_id,
            event_type=event_type,
            aggregate_type=aggregate_type,
            aggregate_id=str(aggregate_id),
            aggregate_version=aggregate_version,
            idempotency_key=idempotency_key,
            payload=payload,
            processing_state=EventProcessingState.PENDING.value,
            retry_count=0,
            locked_until=None,
            last_error=None,
            occurred_at=occurred_at or now,
            created_at=now,
            updated_at=now,
        )
        db.add(event)
        await db.flush()
        return event

    @staticmethod
    async def process_pending_events(
        db: AsyncSession,
        company_id: Optional[int] = None,
        batch_size: int = 10,
        lease_seconds: int = 60,
    ) -> list[dict[str, Any]]:
        """Process unclaimed outbox events with lease locking and retry limits."""
        now = utcnow()
        lease_expiration = now + timedelta(seconds=lease_seconds)

        # 1. Fetch eligible events: PENDING or FAILED with expired lock and retries < 5
        query = (
            select(OperationalEvent)
            .where(
                OperationalEvent.processing_state.in_(
                    [EventProcessingState.PENDING.value, EventProcessingState.FAILED.value]
                ),
                or_(
                    OperationalEvent.locked_until.is_(None),
                    OperationalEvent.locked_until < now,
                ),
                OperationalEvent.retry_count < 5,
            )
            .order_by(OperationalEvent.created_at.asc())
            .limit(batch_size)
        )
        if company_id is not None:
            query = query.where(OperationalEvent.company_id == company_id)

        result = await db.execute(query)
        events = list(result.scalars().all())
        if not events:
            return []

        # 2. Claim events via lease lock
        for ev in events:
            ev.processing_state = EventProcessingState.CLAIMED.value
            ev.locked_until = lease_expiration
            ev.updated_at = now
        await db.flush()

        results: list[dict[str, Any]] = []

        # 3. Process each event deterministically
        for event in events:
            try:
                outcome = await WorkflowService._dispatch_event(db, event)
                event.processing_state = EventProcessingState.PROCESSED.value
                event.locked_until = None
                event.last_error = None
                event.updated_at = utcnow()
                results.append({"event_id": event.event_id, "status": "PROCESSED", "outcome": outcome})
            except Exception as exc:
                logger.exception("Error processing event %s: %s", event.event_id, exc)
                event.retry_count += 1
                event.last_error = str(exc)
                event.locked_until = None
                event.updated_at = utcnow()
                if event.retry_count >= 5:
                    event.processing_state = EventProcessingState.DEAD_LETTER.value
                else:
                    event.processing_state = EventProcessingState.FAILED.value
                results.append({
                    "event_id": event.event_id,
                    "status": event.processing_state,
                    "error": str(exc),
                    "retry_count": event.retry_count,
                })
            await db.flush()

        await db.commit()
        return results

    @staticmethod
    async def _dispatch_event(db: AsyncSession, event: OperationalEvent) -> dict[str, Any]:
        """Route event to the appropriate domain logic handler."""
        if event.event_type in ("import_eta_changed", "import_delay_detected"):
            return await WorkflowService._handle_import_eta_changed(db, event)
        # Extendable for future event types (refund spikes, stockouts, etc.)
        return {"action": "unhandled_event_type", "type": event.event_type}

    @staticmethod
    async def _handle_import_eta_changed(db: AsyncSession, event: OperationalEvent) -> dict[str, Any]:
        """Handle import operation or container delay: deduplicate case, link task, invalidate decisions."""
        payload = event.payload or {}
        op_id = str(event.aggregate_id)
        company_id = event.company_id
        old_eta_raw = payload.get("old_eta")
        new_eta_raw = payload.get("new_eta")
        delay_days = payload.get("delay_days", 0)
        items = payload.get("items", [])
        operation_name = payload.get("operation_name", f"Operação #{op_id}")

        cause_identifier = f"operation_id:{op_id}:delay"
        dedup_hash = OperationalCaseContract.compute_deduplication_hash(
            company_id=company_id,
            category=CaseCategory.IMPORT_DELAY.value,
            cause_identifier=cause_identifier,
        )

        # Look up existing open/active case for this root cause
        stmt = select(OperationalCase).where(
            OperationalCase.company_id == company_id,
            OperationalCase.deduplication_hash == dedup_hash,
            OperationalCase.status.in_([
                CaseStatus.OPEN.value,
                CaseStatus.IN_ANALYSIS.value,
                CaseStatus.ACTION_PROPOSED.value,
                CaseStatus.WAITING_EVIDENCE.value,
            ]),
        )
        res = await db.execute(stmt)
        existing_case = res.scalars().first()

        affected_skus = [it.get("sku") for it in items if it.get("sku")]

        now = utcnow()

        if existing_case:
            # Check version ordering: Reject stale events without regressing state
            if event.aggregate_version <= existing_case.last_processed_version:
                return {
                    "action": "stale_event_ignored",
                    "case_id": existing_case.case_id,
                    "event_version": event.aggregate_version,
                    "case_version": existing_case.last_processed_version,
                }

            # Update existing case with new delay information
            existing_case.last_processed_version = event.aggregate_version
            update_note = f"\n[Atualização {now.strftime('%d/%m/%Y %H:%M')}]: Chegada postergada para {new_eta_raw or 'N/D'}."
            existing_case.description = (existing_case.description or "") + update_note
            existing_case.updated_at = now

            # Merge any new items/SKUs into affected_entities
            existing_entities = list(existing_case.affected_entities or [])
            existing_ids = {e.get("entity_id") for e in existing_entities}
            for it in items:
                sku = it.get("sku")
                if sku and sku not in existing_ids:
                    existing_entities.append({
                        "entity_type": "sku",
                        "entity_id": sku,
                        "canonical_sku": sku,
                        "impact_description": f"Atraso em lote da importação {operation_name}",
                        "estimated_units_at_risk": it.get("quantity"),
                    })
            existing_case.affected_entities = existing_entities

            # Update linked task description if exists
            if existing_case.task_id:
                task_stmt = select(Task).where(
                    Task.id == existing_case.task_id,
                    Task.company_id == company_id,
                )
                t_res = await db.execute(task_stmt)
                task = t_res.scalars().first()
                if task:
                    task.description = (task.description or "") + update_note
                    task.version += 1
                    task.updated_at = now
                    db.add(task)

            db.add(existing_case)

            # Invalidate downstream decisions
            reason = (
                f"Atualização de atraso na importação {operation_name}: "
                f"previsão alterada de {old_eta_raw or 'N/D'} para {new_eta_raw or 'N/D'}."
            )
            await DecisionInvalidator.invalidate_for_case(
                db=db,
                company_id=company_id,
                cause_case_id=existing_case.case_id,
                affected_skus=affected_skus,
                reason=reason,
            )

            return {
                "action": "case_updated",
                "case_id": existing_case.case_id,
                "version": existing_case.last_processed_version,
            }

        # Create new OperationalCase
        case_id = f"case:{company_id}:import_delay:op_{op_id}"
        severity = "HIGH" if (delay_days and delay_days >= 15) else "MEDIUM"

        affected_entities = []
        for it in items:
            sku = it.get("sku")
            affected_entities.append({
                "entity_type": "sku",
                "entity_id": sku or f"item_{it.get('item_id', 'unknown')}",
                "canonical_sku": sku,
                "impact_description": f"Risco de ruptura devido a atraso na importação {operation_name}",
                "estimated_units_at_risk": it.get("quantity"),
            })

        desc = (
            f"Previsão de entrega da importação '{operation_name}' postergada "
            f"de {old_eta_raw or 'N/D'} para {new_eta_raw or 'N/D'} "
            f"(diferença estimada: {delay_days} dias).\n"
            f"Impacto potencial em {len(affected_entities)} produto(s)."
        )

        new_case = OperationalCase(
            case_id=case_id,
            company_id=company_id,
            deduplication_hash=dedup_hash,
            cause_identifier=cause_identifier,
            category=CaseCategory.IMPORT_DELAY.value,
            title=f"Atraso na Importação {operation_name}",
            description=desc,
            severity=severity,
            status=CaseStatus.OPEN.value,
            affected_entities=affected_entities,
            assignee_user_id=None,  # No fabricated user! Explicitly unassigned.
            assignee_user_name=None,
            task_id=None,
            last_processed_version=event.aggregate_version,
            resolution_evidence=None,
            created_at=now,
            updated_at=now,
        )

        # Create corresponding Task in the existing tasks Kanban table
        task_title = f"[Caso Operacional] Atraso na Importação {operation_name}"
        task_desc = (
            f"Caso Operacional: {case_id}\n\n"
            f"{desc}\n\n"
            f"Regra de Encerramento: A resolução deste caso exige registro de evidência factual comprobatória."
        )
        task = Task(
            company_id=company_id,
            title=task_title,
            description=task_desc,
            status="todo",
            priority="urgent" if severity == "HIGH" else "high",
            requires_evidence=True,  # Crucial requirement: cannot close without evidence
            version=1,
            created_at=now,
            updated_at=now,
        )
        db.add(task)
        await db.flush()

        new_case.task_id = task.id
        db.add(new_case)
        await db.flush()

        # Invalidate downstream decisions for affected SKUs
        reason = (
            f"Atraso registrado na importação {operation_name}: "
            f"previsão alterada de {old_eta_raw or 'N/D'} para {new_eta_raw or 'N/D'}."
        )
        await DecisionInvalidator.invalidate_for_case(
            db=db,
            company_id=company_id,
            cause_case_id=case_id,
            affected_skus=affected_skus,
            reason=reason,
        )

        return {
            "action": "case_created",
            "case_id": case_id,
            "task_id": task.id,
            "version": new_case.last_processed_version,
        }

    @staticmethod
    async def get_case(
        db: AsyncSession,
        company_id: int,
        case_id: str,
    ) -> Optional[OperationalCase]:
        """Fetch an operational case by ID ensuring strict tenant isolation."""
        stmt = select(OperationalCase).where(
            OperationalCase.company_id == company_id,
            OperationalCase.case_id == case_id,
        )
        result = await db.execute(stmt)
        return result.scalars().first()

    @staticmethod
    async def list_cases(
        db: AsyncSession,
        company_id: int,
        status: Optional[str] = None,
        category: Optional[str] = None,
        limit: int = 50,
    ) -> list[OperationalCase]:
        """List operational cases with tenant scoping and optional filters."""
        query = select(OperationalCase).where(OperationalCase.company_id == company_id)
        if status:
            query = query.where(OperationalCase.status == status)
        if category:
            query = query.where(OperationalCase.category == category)
        query = query.order_by(OperationalCase.created_at.desc()).limit(limit)

        result = await db.execute(query)
        return list(result.scalars().all())

    @staticmethod
    async def resolve_case(
        db: AsyncSession,
        company_id: int,
        case_id: str,
        resolved_by: str,
        resolution_evidence: str,
    ) -> OperationalCase:
        """Resolve an operational case with mandatory factual evidence.

        Fails if evidence is empty or whitespace: reading/ack does not close a case!
        Also synchronizes completion with the bound task.
        """
        if not resolution_evidence or not resolution_evidence.strip():
            raise ValueError(
                "Encerramento rejeitado: leitura/ack não fecha caso operacional. "
                "Resolução exige evidência factual auditável comprovando a ação corretiva."
            )
        clean_evidence = resolution_evidence.strip()
        if len(clean_evidence) < 5:
            raise ValueError("Evidência de resolução insuficiente. Detalhe as ações tomadas.")

        if not resolved_by or not resolved_by.strip():
            raise ValueError("Identificação do operador responsável é obrigatória.")

        case = await WorkflowService.get_case(db, company_id, case_id)
        if not case:
            raise ValueError(f"Caso {case_id} não encontrado para a empresa {company_id}.")

        now = utcnow()
        case.status = CaseStatus.RESOLVED.value
        case.resolved_at = now
        case.resolved_by = resolved_by.strip()
        case.resolution_evidence = clean_evidence
        case.updated_at = now
        db.add(case)

        # Synchronize linked Task completion
        if case.task_id:
            task_stmt = select(Task).where(
                Task.id == case.task_id,
                Task.company_id == company_id,
            )
            t_res = await db.execute(task_stmt)
            task = t_res.scalars().first()
            if task:
                task.status = "done"
                task.completed_at = now
                task.evidence_text = clean_evidence
                task.evidence_registered_by = resolved_by.strip()
                task.evidence_registered_at = now
                task.version += 1
                task.updated_at = now
                db.add(task)

        await db.commit()
        return case

    @staticmethod
    async def dismiss_case(
        db: AsyncSession,
        company_id: int,
        case_id: str,
        dismissed_by: str,
        dismissal_reason: str,
    ) -> OperationalCase:
        """Dismiss an operational case with mandatory formal justification."""
        if not dismissal_reason or not dismissal_reason.strip():
            raise ValueError("Desconsideração de caso exige justificativa formal auditável.")

        case = await WorkflowService.get_case(db, company_id, case_id)
        if not case:
            raise ValueError(f"Caso {case_id} não encontrado para a empresa {company_id}.")

        now = utcnow()
        case.status = CaseStatus.DISMISSED.value
        case.resolution_evidence = f"[DESCONSIDERADO por {dismissed_by}]: {dismissal_reason.strip()}"
        case.resolved_at = now
        case.resolved_by = dismissed_by
        case.updated_at = now
        db.add(case)

        if case.task_id:
            task_stmt = select(Task).where(
                Task.id == case.task_id,
                Task.company_id == company_id,
            )
            t_res = await db.execute(task_stmt)
            task = t_res.scalars().first()
            if task:
                task.status = "canceled"
                task.updated_at = now
                task.version += 1
                db.add(task)

        await db.commit()
        return case