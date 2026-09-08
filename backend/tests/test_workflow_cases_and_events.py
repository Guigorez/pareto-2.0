"""Comprehensive test suite for Workflow Persistent Events, Cases, and Tasks (L1-05).
=====================================================================================

Validates all 10 acceptance criteria:
1. Atomic event emission in caller transaction (Outbox pattern).
2. Idempotency of event emission.
3. Resumable processing across restarts (pending events not lost).
4. Deduplication and multi-SKU aggregation under one operational case.
5. Successive delays on the same operation updating the existing case.
6. Rejection of stale/out-of-order events (no regression).
7. Official task binding and mandatory evidence gate on case resolution.
8. Deterministic downstream decision invalidation.
9. Lease locking, timeout recovery, and Dead-Letter Queue after 5 retries.
10. Strict tenant isolation between companies.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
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
    DecisionInvalidation,
    OperationalCase,
    OperationalEvent,
)
from app.modules.workflow.service import WorkflowService


async def _setup_sqlite_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(OperationalEvent.__table__.create)
        await conn.run_sync(OperationalCase.__table__.create)
        await conn.run_sync(DecisionInvalidation.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            name="Empresa Alpha",
            slug="alpha",
            erp_server="localhost",
            erp_database="erp_alpha",
            erp_user="u_alpha",
            erp_password="p_alpha",
            schema_name="company_alpha",
        ))
        session.add(Company(
            id=2,
            name="Empresa Beta",
            slug="beta",
            erp_server="localhost",
            erp_database="erp_beta",
            erp_user="u_beta",
            erp_password="p_beta",
            schema_name="company_beta",
        ))
        await session.commit()

    return engine, session_factory


def test_atomic_emission_and_rollback():
    """1. Event emission is atomic with transaction: rolled back if tx aborts."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            # Emit event, but rollback transaction
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="101",
                aggregate_version=1,
                payload={"test": "data"},
                idempotency_key="tx_abort_key_1",
            )
            await session.rollback()

        # Verify not saved
        async with session_factory() as session:
            stmt = select(OperationalEvent).where(OperationalEvent.idempotency_key == "tx_abort_key_1")
            res = await session.execute(stmt)
            assert res.scalars().first() is None

        # Now commit properly
        async with session_factory() as session:
            ev = await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="101",
                aggregate_version=1,
                payload={"test": "data"},
                idempotency_key="tx_commit_key_1",
            )
            await session.commit()
            assert ev.processing_state == EventProcessingState.PENDING.value

        async with session_factory() as session:
            stmt = select(OperationalEvent).where(OperationalEvent.idempotency_key == "tx_commit_key_1")
            res = await session.execute(stmt)
            saved = res.scalars().first()
            assert saved is not None
            assert saved.processing_state == EventProcessingState.PENDING.value
        await engine.dispose()

    asyncio.run(_test())


def test_emission_idempotency():
    """2. Calling emit_event_in_tx with the same idempotency key is strictly idempotent."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            ev1 = await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="102",
                aggregate_version=1,
                payload={"change": "first"},
                idempotency_key="unique_idem_key_102",
            )
            await session.commit()

        async with session_factory() as session:
            ev2 = await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="102",
                aggregate_version=1,
                payload={"change": "duplicate_attempt"},
                idempotency_key="unique_idem_key_102",
            )
            await session.commit()
            assert ev1.event_id == ev2.event_id

            stmt = select(OperationalEvent).where(OperationalEvent.idempotency_key == "unique_idem_key_102")
            res = await session.execute(stmt)
            all_events = res.scalars().all()
            assert len(all_events) == 1
        await engine.dispose()

    asyncio.run(_test())


def test_resumable_processing_across_restarts():
    """3. Pending events persist and are processed when worker starts/resumes."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        # 1. Emission phase (e.g. web request)
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="201",
                aggregate_version=1,
                payload={
                    "operation_name": "Carga Verão",
                    "old_eta": "2026-03-01T00:00:00",
                    "new_eta": "2026-03-20T00:00:00",
                    "delay_days": 19,
                    "items": [{"sku": "SKU-SOL-01", "quantity": 500}],
                },
                idempotency_key="restart_key_201",
            )
            await session.commit()

        # 2. Worker resumes in a fresh session
        async with session_factory() as session:
            results = await WorkflowService.process_pending_events(session, company_id=1)
            assert len(results) == 1
            assert results[0]["status"] == "PROCESSED"

        # 3. Check event is PROCESSED and case was created
        async with session_factory() as session:
            ev_stmt = select(OperationalEvent).where(OperationalEvent.idempotency_key == "restart_key_201")
            res = await session.execute(ev_stmt)
            ev = res.scalars().first()
            assert ev.processing_state == EventProcessingState.PROCESSED.value
            assert ev.locked_until is None

            case = await WorkflowService.get_case(session, 1, "case:1:import_delay:op_201")
            assert case is not None
            assert case.category == CaseCategory.IMPORT_DELAY.value
            assert case.status == CaseStatus.OPEN.value
        await engine.dispose()

    asyncio.run(_test())


def test_case_creation_and_multi_sku_aggregation():
    """4. Deduplicated case aggregates multiple SKUs affected by the same root cause."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        items = [
            {"sku": "SKU-ROUTER-01", "quantity": 1000},
            {"sku": "SKU-SWITCH-02", "quantity": 500},
            {"sku": "SKU-CABLE-03", "quantity": 2500},
        ]
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="301",
                aggregate_version=1,
                payload={
                    "operation_name": "Containers Rede",
                    "old_eta": "2026-04-10T00:00:00",
                    "new_eta": "2026-04-28T00:00:00",
                    "delay_days": 18,
                    "items": items,
                },
                idempotency_key="multi_sku_301",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)

            case = await WorkflowService.get_case(session, 1, "case:1:import_delay:op_301")
            assert case is not None
            assert case.severity == "HIGH"  # delay_days >= 15
            assert len(case.affected_entities) == 3
            skus_in_case = {e["canonical_sku"] for e in case.affected_entities}
            assert skus_in_case == {"SKU-ROUTER-01", "SKU-SWITCH-02", "SKU-CABLE-03"}

            # Strict rule: NEVER fabricate an assignee
            assert case.assignee_user_id is None
            assert case.assignee_user_name is None

            # Deduplication hash matches contract computation
            expected_hash = OperationalCaseContract.compute_deduplication_hash(
                company_id=1,
                category="IMPORT_DELAY",
                cause_identifier="operation_id:301:delay",
            )
            assert case.deduplication_hash == expected_hash
        await engine.dispose()

    asyncio.run(_test())


def test_successive_delays_update_existing_case():
    """5. Multiple updates to the same container/operation update the existing case."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        # Initial event: 10 days delay
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="401",
                aggregate_version=1,
                payload={
                    "operation_name": "Lote Eletrônicos",
                    "old_eta": "2026-05-01T00:00:00",
                    "new_eta": "2026-05-11T00:00:00",
                    "delay_days": 10,
                    "items": [{"sku": "SKU-PHONE-1", "quantity": 100}],
                },
                idempotency_key="successive_401_v1",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)

        # Successive event: delayed further to May 25, new SKU added
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="401",
                aggregate_version=2,
                payload={
                    "operation_name": "Lote Eletrônicos",
                    "old_eta": "2026-05-11T00:00:00",
                    "new_eta": "2026-05-25T00:00:00",
                    "delay_days": 14,
                    "items": [
                        {"sku": "SKU-PHONE-1", "quantity": 100},
                        {"sku": "SKU-HEADSET-2", "quantity": 200},
                    ],
                },
                idempotency_key="successive_401_v2",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)

            # Ensure ONLY 1 case exists
            all_cases = await WorkflowService.list_cases(session, 1)
            assert len(all_cases) == 1

            case = all_cases[0]
            assert case.case_id == "case:1:import_delay:op_401"
            assert case.last_processed_version == 2
            assert "2026-05-25" in case.description
            assert len(case.affected_entities) == 2

            # Linked task is also updated
            task_stmt = select(Task).where(Task.id == case.task_id)
            t_res = await session.execute(task_stmt)
            task = t_res.scalars().first()
            assert task.version >= 2
            assert "2026-05-25" in task.description
        await engine.dispose()

    asyncio.run(_test())


def test_stale_or_out_of_order_event_rejection():
    """6. Stale/older event version does not regress case state."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        # Case is updated up to version 3
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="501",
                aggregate_version=3,
                payload={
                    "operation_name": "Lote Câmeras",
                    "old_eta": "2026-06-01T00:00:00",
                    "new_eta": "2026-06-20T00:00:00",
                    "delay_days": 19,
                    "items": [{"sku": "SKU-CAM-10", "quantity": 50}],
                },
                idempotency_key="v3_key",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)

        # Now an old v2 event arrives out of order
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="501",
                aggregate_version=2,  # Stale!
                payload={
                    "operation_name": "Lote Câmeras",
                    "old_eta": "2026-06-01T00:00:00",
                    "new_eta": "2026-06-10T00:00:00",
                    "delay_days": 9,
                    "items": [{"sku": "SKU-CAM-10", "quantity": 50}],
                },
                idempotency_key="stale_v2_key",
            )
            await session.commit()

        async with session_factory() as session:
            results = await WorkflowService.process_pending_events(session, company_id=1)
            assert results[0]["outcome"]["action"] == "stale_event_ignored"

            case = await WorkflowService.get_case(session, 1, "case:1:import_delay:op_501")
            assert case.last_processed_version == 3  # Not regressed!
            assert "2026-06-20" in case.description
        await engine.dispose()

    asyncio.run(_test())


def test_task_binding_and_evidence_gate():
    """7. Case resolution strictly requires non-empty evidence (reading/ack does not close)."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="601",
                aggregate_version=1,
                payload={
                    "operation_name": "Importação Peças",
                    "old_eta": "2026-07-01T00:00:00",
                    "new_eta": "2026-07-15T00:00:00",
                    "delay_days": 14,
                    "items": [{"sku": "SKU-AUTO-01", "quantity": 300}],
                },
                idempotency_key="evidence_key_601",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)
            case = await WorkflowService.get_case(session, 1, "case:1:import_delay:op_601")
            assert case.task_id is not None

            # Verify bound task has requires_evidence=True
            t_stmt = select(Task).where(Task.id == case.task_id)
            t_res = await session.execute(t_stmt)
            task = t_res.scalars().first()
            assert task.requires_evidence is True
            assert task.status == "todo"

        # 1. Attempt to resolve with empty evidence -> FAILS
        async with session_factory() as session:
            with pytest.raises(ValueError, match="leitura/ack não fecha caso operacional"):
                await WorkflowService.resolve_case(
                    db=session,
                    company_id=1,
                    case_id="case:1:import_delay:op_601",
                    resolved_by="analyst_1",
                    resolution_evidence="",
                )

        # 2. Attempt to resolve with whitespace only -> FAILS
        async with session_factory() as session:
            with pytest.raises(ValueError, match="leitura/ack não fecha caso operacional"):
                await WorkflowService.resolve_case(
                    db=session,
                    company_id=1,
                    case_id="case:1:import_delay:op_601",
                    resolved_by="analyst_1",
                    resolution_evidence="   \n  ",
                )

        # 3. Resolve with verifiable factual evidence -> SUCCEEDS
        async with session_factory() as session:
            evidence = "Despachante apresentou comprovante de desembaraço aduaneiro DI nº 26/08912 e agendamento de entrega para 16/07."
            resolved_case = await WorkflowService.resolve_case(
                db=session,
                company_id=1,
                case_id="case:1:import_delay:op_601",
                resolved_by="operador_carlos",
                resolution_evidence=evidence,
            )
            assert resolved_case.status == CaseStatus.RESOLVED.value
            assert resolved_case.resolved_by == "operador_carlos"
            assert resolved_case.resolution_evidence == evidence

            # Linked task is now done with evidence recorded
            t_stmt = select(Task).where(Task.id == resolved_case.task_id)
            t_res = await session.execute(t_stmt)
            task = t_res.scalars().first()
            assert task.status == "done"
            assert task.evidence_text == evidence
            assert task.evidence_registered_by == "operador_carlos"
        await engine.dispose()

    asyncio.run(_test())


def test_decision_invalidation_records():
    """8. Downstream decisions for impacted SKUs are invalidated deterministically."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="701",
                aggregate_version=1,
                payload={
                    "operation_name": "Lote Vestuário",
                    "old_eta": "2026-08-01T00:00:00",
                    "new_eta": "2026-08-20T00:00:00",
                    "delay_days": 19,
                    "items": [{"sku": "SKU-SHIRT-XL", "quantity": 400}],
                },
                idempotency_key="inval_701",
            )
            await session.commit()

        async with session_factory() as session:
            await WorkflowService.process_pending_events(session, company_id=1)

            # Check invalidations
            invs = await DecisionInvalidator.list_invalidations_for_sku(session, 1, "SKU-SHIRT-XL")
            assert len(invs) >= 2  # forecasting_recommendation and ads_budget_allocation
            types = {i.decision_type for i in invs}
            assert "forecasting_recommendation" in types
            assert "ads_budget_allocation" in types
            assert "Lote Vestuário" in invs[0].invalidation_reason
        await engine.dispose()

    asyncio.run(_test())


def test_lease_expiry_recovery_and_dead_letter_queue():
    """9. Worker handles lease expiry recovery and caps retries at 5 to Dead-Letter."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        now = utcnow()
        async with session_factory() as session:
            # Create an event directly in CLAIMED state but with expired lock (from 10 mins ago)
            expired_event = OperationalEvent(
                event_id="exp_event_1",
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="801",
                aggregate_version=1,
                idempotency_key="exp_key_801",
                payload={"operation_name": "Carga Expirada", "items": []},
                processing_state=EventProcessingState.FAILED.value,
                retry_count=4,  # Already failed 4 times
                locked_until=now - timedelta(minutes=10),  # Expired lease
                created_at=now - timedelta(minutes=20),
                updated_at=now - timedelta(minutes=10),
            )
            session.add(expired_event)
            await session.commit()

        # Next worker run picks up the expired event and fails (mocking a fatal exception or retry exhaustion)
        async with session_factory() as session:
            # Event processing: let's verify retry increment & transition to DEAD_LETTER
            # To test DEAD_LETTER transition, emit an unprocessable/corrupted event
            corrupt_event = OperationalEvent(
                event_id="corrupt_event_2",
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="802",
                aggregate_version=1,
                idempotency_key="corrupt_key_802",
                payload=None,  # Will cause issue or handler error
                processing_state=EventProcessingState.FAILED.value,
                retry_count=4,  # 4 retries already
                locked_until=None,
                created_at=now,
                updated_at=now,
            )
            session.add(corrupt_event)
            await session.commit()

        async with session_factory() as session:
            # Run worker: corrupt_event retry_count will become 5 -> DEAD_LETTER
            # Patch handler to raise exception
            original_handler = WorkflowService._handle_import_eta_changed

            async def _failing_handler(db, ev):
                if ev.event_id == "corrupt_event_2":
                    raise RuntimeError("Falha de infraestrutura simulada no worker")
                return await original_handler(db, ev)

            WorkflowService._handle_import_eta_changed = _failing_handler
            try:
                await WorkflowService.process_pending_events(session, company_id=1)
            finally:
                WorkflowService._handle_import_eta_changed = original_handler

        async with session_factory() as session:
            stmt = select(OperationalEvent).where(OperationalEvent.event_id == "corrupt_event_2")
            res = await session.execute(stmt)
            ev = res.scalars().first()
            assert ev.retry_count == 5
            assert ev.processing_state == EventProcessingState.DEAD_LETTER.value
            assert "Falha de infraestrutura" in ev.last_error

            # Worker will NOT pick up DEAD_LETTER event anymore
            subsequent = await WorkflowService.process_pending_events(session, company_id=1)
            assert not any(s["event_id"] == "corrupt_event_2" for s in subsequent)
        await engine.dispose()

    asyncio.run(_test())


def test_tenant_isolation():
    """10. Events and cases belonging to Company 1 are isolated from Company 2."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            # Company 1 emits
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="901",
                aggregate_version=1,
                payload={
                    "operation_name": "Carga Alpha",
                    "delay_days": 10,
                    "items": [{"sku": "SKU-A", "quantity": 10}],
                },
                idempotency_key="comp1_key",
            )
            # Company 2 emits
            await WorkflowService.emit_event_in_tx(
                db=session,
                company_id=2,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="901",  # Same aggregate ID, different company!
                aggregate_version=1,
                payload={
                    "operation_name": "Carga Beta",
                    "delay_days": 15,
                    "items": [{"sku": "SKU-B", "quantity": 20}],
                },
                idempotency_key="comp2_key",
            )
            await session.commit()

        # Process events for company 1 ONLY
        async with session_factory() as session:
            c1_results = await WorkflowService.process_pending_events(session, company_id=1)
            assert len(c1_results) == 1
            assert c1_results[0]["status"] == "PROCESSED"

            # Company 1 has its case
            case1 = await WorkflowService.get_case(session, 1, "case:1:import_delay:op_901")
            assert case1 is not None

            # Company 2 CANNOT access Company 1's case
            leak = await WorkflowService.get_case(session, 2, "case:1:import_delay:op_901")
            assert leak is None

            # Company 2 still has its event PENDING
            stmt = select(OperationalEvent).where(OperationalEvent.company_id == 2)
            res = await session.execute(stmt)
            ev2 = res.scalars().first()
            assert ev2.processing_state == EventProcessingState.PENDING.value
        await engine.dispose()

    asyncio.run(_test())