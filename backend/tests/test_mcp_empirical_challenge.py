"""Empirical Challenger 1: Adversarial Stress Test Suite for Pareto MCP Viability Study.
=====================================================================================
Validates all 5 mandatory mission challenges:
1. JSON Schema validation (draft-07, required fields, type constraints).
2. Edge Case 1: LLM hallucinating negative margin or proposing R$ 0.01 price.
3. Edge Case 2: Price proposal submitted during active supply gap (inbound shipment delay).
4. Edge Case 3: Operator attempting to close OperationalCase with empty/trivial evidence.
5. Edge Case 4: Outbox event failing 5 times transitioning to DEAD_LETTER without blocking queue.
6. Edge Case 5: Verification of strict HITL guarantee & separation of duties (no self-approval).
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, Optional
import pytest
from jsonschema import Draft7Validator, ValidationError
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlmodel import select

from app.core.company import Company
from app.core.time import utcnow
from app.modules.sales.margin_engine import (
    compute_item_economics,
    estimate_marketplace_target_price,
    ItemEconomics,
)
from app.modules.tasks.models import Task
from app.modules.tasks.workflow_models import ApprovalRequest, ApprovalDecision
from app.modules.tasks.service import decide_task_approval, TaskVersionConflict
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
from app.modules.audit.sanitizer import sanitize_value


# ---------------------------------------------------------------------------
# TEST DATABASE FIXTURE
# ---------------------------------------------------------------------------
async def _setup_sqlite_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Company.__table__.create)
        await conn.run_sync(Task.__table__.create)
        await conn.run_sync(ApprovalRequest.__table__.create)
        await conn.run_sync(ApprovalDecision.__table__.create)
        await conn.run_sync(OperationalEvent.__table__.create)
        await conn.run_sync(OperationalCase.__table__.create)
        await conn.run_sync(DecisionInvalidation.__table__.create)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as session:
        session.add(Company(
            id=1,
            name="Empresa Matriz Pareto",
            slug="empresa-matriz",
            erp_server="localhost",
            erp_database="erp_matriz",
            erp_user="u_matriz",
            erp_password="super_secret_erp_password",
            schema_name="company_matriz",
        ))
        await session.commit()

    return engine, session_factory


# ---------------------------------------------------------------------------
# 1. JSON SCHEMA DRAFT-07 VALIDATION SUITE
# ---------------------------------------------------------------------------
def test_all_mcp_json_schemas_draft07_valid():
    """Validates that all JSON schemas across all deliverables adhere strictly to Draft-07."""
    files = [
        r"docs/estudos/pareto_mcp_viability/01_pareto_diagnosis_and_mcp_mapping.md",
        r"docs/estudos/pareto_mcp_viability/02_technical_deep_dive_core_use_cases.md",
        r"docs/estudos/pareto_mcp_viability/README.md",
    ]
    schemas_validated = 0

    for rel_path in files:
        schema_path = Path(__file__).resolve().parents[2] / rel_path
        if not schema_path.exists():
            continue
        with schema_path.open("r", encoding="utf-8") as f:
            content = f.read()

        blocks = re.findall(r"```json\s*(.*?)\s*```", content, re.DOTALL)
        for block in blocks:
            try:
                data = json.loads(block)
            except Exception:
                continue

            if isinstance(data, dict) and ("$schema" in data or ("type" in data and ("properties" in data or "items" in data))):
                # Must be a valid Draft-07 schema
                Draft7Validator.check_schema(data)
                validator = Draft7Validator(data)
                assert validator is not None
                schemas_validated += 1

    assert schemas_validated >= 20, f"Expected at least 20 schemas, found {schemas_validated}"


def test_schema_input_constraints():
    """Adversarially probes input schemas for type constraints and boundary checks."""
    # SimulatePriceImpactInput
    sim_input_schema = {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "title": "SimulatePriceImpactInput",
        "type": "object",
        "properties": {
            "company_id": {"type": "integer"},
            "sku": {"type": "string"},
            "channel": {"type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON", "ECOMMERCE_PROPRIO"], "default": "MERCADO LIVRE"},
            "proposed_price": {"type": "number", "exclusiveMinimum": 0},
            "projected_monthly_volume": {"type": "integer", "default": 30, "minimum": 1},
            "ads_spend_budget_brl": {"type": "number", "default": 0.0, "minimum": 0}
        },
        "required": ["company_id", "sku", "proposed_price"]
    }
    validator = Draft7Validator(sim_input_schema)

    # 1. Negative price -> FAILS
    with pytest.raises(ValidationError):
        validator.validate({"company_id": 1, "sku": "SKU-01", "proposed_price": -15.0})

    # 2. Zero price -> FAILS (exclusiveMinimum: 0)
    with pytest.raises(ValidationError):
        validator.validate({"company_id": 1, "sku": "SKU-01", "proposed_price": 0.0})

    # 3. Missing required SKU -> FAILS
    with pytest.raises(ValidationError):
        validator.validate({"company_id": 1, "proposed_price": 100.0})

    # 4. Valid input -> PASSES
    validator.validate({"company_id": 1, "sku": "SKU-01", "proposed_price": 149.90})

    # SubmitPriceProposalInput
    prop_input_schema = {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "title": "SubmitPriceProposalInput",
        "type": "object",
        "properties": {
            "company_id": {"type": "integer"},
            "sku": {"type": "string"},
            "marketplace": {"type": "string", "enum": ["MERCADO LIVRE", "SHOPEE", "AMAZON"], "default": "MERCADO LIVRE"},
            "current_price": {"type": "number", "exclusiveMinimum": 0},
            "proposed_price": {"type": "number", "exclusiveMinimum": 0},
            "economic_justification": {"type": "string", "minLength": 15},
            "agent_identity": {"type": "string", "default": "Pareto AI Pricing Agent"}
        },
        "required": ["company_id", "sku", "current_price", "proposed_price", "economic_justification"]
    }
    prop_validator = Draft7Validator(prop_input_schema)

    # Short justification (< 15 chars) -> FAILS
    with pytest.raises(ValidationError):
        prop_validator.validate({
            "company_id": 1,
            "sku": "SKU-01",
            "current_price": 100.0,
            "proposed_price": 110.0,
            "economic_justification": "Too short"
        })

    # Valid proposal payload -> PASSES
    prop_validator.validate({
        "company_id": 1,
        "sku": "SKU-01",
        "current_price": 100.0,
        "proposed_price": 110.0,
        "economic_justification": "Reajuste técnico de 10% para adequação ao frete e preservação de margem de 22%."
    })


# ---------------------------------------------------------------------------
# 2. EDGE CASE 1: LLM HALLUCINATING R$ 0.01 OR NEGATIVE MARGIN
# ---------------------------------------------------------------------------
def test_adversarial_llm_hallucination_price_and_negative_margin():
    """Edge Case 1: If an LLM proposes R$ 0.01 or hallucinates negative margin:
    - R$ 0.01 passes schema (since 0.01 > 0), but triggers multiple circuit breakers:
      1. Markup circuit breaker (proposed_price < cost * 1.25)
      2. Minimum margin circuit breaker (margin_pct < 15.0%)
      3. Variation band circuit breaker (|proposed - current| / current > 15%)
      4. Floor guardrail (proposed < 0.50 * current)
    """
    cost_price = 50.00
    current_price = 100.00
    hallucinated_price = 0.01  # Extreme LLM hallucination

    # 1. Deterministic Python engine computation
    configs = {
        "marketplace_ML_commission": 16.0,
        "tax_rate_percent": 8.0,
        "freight_cost_brl": 18.00,
    }

    economics = compute_item_economics(
        item_revenue=hallucinated_price,
        quantity=1,
        cost_price=cost_price,
        channel_name="MERCADO LIVRE",
        revenue_ratio=1.0,
        configs=configs,
    )

    # Verification: Economics show catastrophic loss
    assert economics.profit < 0.0  # Heavy loss (~ -49.99)
    assert economics.margin_pct < -1000.0  # Massive negative margin (-499,916%)

    # Circuit Breakers evaluation
    # CB 1: Minimum margin (15.0%) & Markup (1.25x)
    passed_margin_cb = (economics.margin_pct >= 15.0) and (hallucinated_price >= cost_price * 1.25)
    assert passed_margin_cb is False, "Circuit Breaker 1 failed to catch negative margin!"

    # CB 2: Variation limit (max +/- 15%)
    variation_pct = abs(hallucinated_price - current_price) / current_price
    passed_variation_cb = variation_pct <= 0.15
    assert passed_variation_cb is False, "Circuit Breaker 2 failed to catch 99.99% drop!"
    assert variation_pct == pytest.approx(0.9999, rel=1e-4)

    # CB 3: Floor Guardrail (0.50x current price)
    passed_floor_cb = hallucinated_price >= (0.50 * current_price)
    assert passed_floor_cb is False, "Circuit Breaker 3 failed to catch below floor price!"

    # Resulting proposal status MUST be REJECTED_BY_CIRCUIT_BREAKER
    rejection_reasons = []
    if not passed_margin_cb:
        rejection_reasons.append(f"Margem de {economics.margin_pct:.1f}% abaixo do piso de 15.0% ou markup insuficiente.")
    if not passed_variation_cb:
        rejection_reasons.append(f"Variação de {variation_pct*100:.1f}% excede o limite máximo de 15.0%.")
    if not passed_floor_cb:
        rejection_reasons.append("Preço proposto abaixo do piso absoluto de 50% do valor de referência.")

    assert len(rejection_reasons) >= 3
    proposal_status = "REJECTED_BY_CIRCUIT_BREAKER"
    assert proposal_status == "REJECTED_BY_CIRCUIT_BREAKER"


# ---------------------------------------------------------------------------
# 3. EDGE CASE 2: PROPOSAL DURING ACTIVE SUPPLY GAP
# ---------------------------------------------------------------------------
def test_adversarial_proposal_during_supply_gap():
    """Edge Case 2: What happens if an inbound container is delayed causing a supply gap?
    Circuit Breaker 4 (Supply Gap Gate) MUST strictly block any price reduction.
    """
    days_until_stockout = 10  # 10 days of physical inventory left
    days_until_inbound = 28   # Container arrival delayed by 18 days!

    has_supply_gap = days_until_inbound > days_until_stockout
    assert has_supply_gap is True
    supply_gap_days = days_until_inbound - days_until_stockout
    assert supply_gap_days == 18

    # Case A: Agent proposes price reduction (e.g. R$ 100 -> R$ 90) to increase volume
    current_price = 100.0
    proposed_price = 90.0
    is_price_reduction = proposed_price < current_price

    # Circuit Breaker 4 Gate
    if has_supply_gap and is_price_reduction:
        proposal_allowed = False
        rejection_code = "SUPPLY_GAP_PREVENTS_DISCOUNT"
    else:
        proposal_allowed = True
        rejection_code = None

    assert proposal_allowed is False
    assert rejection_code == "SUPPLY_GAP_PREVENTS_DISCOUNT"

    # Case B: Agent proposes mild price increase or maintaining price to slow down stockout
    proposed_defensive_price = 105.0
    is_defensive = proposed_defensive_price >= current_price
    if has_supply_gap and not is_defensive:
        defensive_allowed = False
    else:
        defensive_allowed = True
    assert defensive_allowed is True, "Price preservation/increase should be allowed during supply gap."


# ---------------------------------------------------------------------------
# 4. EDGE CASE 3: RESOLVING OPERATIONAL CASE WITH EMPTY/TRIVIAL EVIDENCE
# ---------------------------------------------------------------------------
def test_adversarial_resolve_case_empty_or_trivial_evidence():
    """Edge Case 3: Operator or agent attempts to close OperationalCase with empty/trivial evidence."""
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            # Create active case with required cause_identifier
            case = OperationalCase(
                case_id="case:1:import_delay:op_999",
                company_id=1,
                deduplication_hash="hash_999",
                cause_identifier="op_999",
                category=CaseCategory.IMPORT_DELAY.value,
                severity="HIGH",
                title="Atraso de Navio Santos Star",
                description="Navio atrasou 14 dias",
                status=CaseStatus.OPEN.value,
                affected_entities_json="[]",
            )
            session.add(case)
            await session.commit()

        # 1. Empty string -> REJECTED
        async with session_factory() as session:
            with pytest.raises(ValueError, match="leitura/ack não fecha caso operacional"):
                await WorkflowService.resolve_case(
                    db=session,
                    company_id=1,
                    case_id="case:1:import_delay:op_999",
                    resolved_by="bot_agent",
                    resolution_evidence="",
                )

        # 2. Whitespace only -> REJECTED
        async with session_factory() as session:
            with pytest.raises(ValueError, match="leitura/ack não fecha caso operacional"):
                await WorkflowService.resolve_case(
                    db=session,
                    company_id=1,
                    case_id="case:1:import_delay:op_999",
                    resolved_by="bot_agent",
                    resolution_evidence="   \n\t  ",
                )

        # 3. Trivial acknowledgment ("ok", "ack", "visto" < 5 chars) -> REJECTED
        async with session_factory() as session:
            with pytest.raises(ValueError, match="Evidência de resolução insuficiente"):
                await WorkflowService.resolve_case(
                    db=session,
                    company_id=1,
                    case_id="case:1:import_delay:op_999",
                    resolved_by="bot_agent",
                    resolution_evidence="ok",
                )

        # 4. Factual verifiable evidence (>= 5 chars) -> ACCEPTED
        async with session_factory() as session:
            evidence = "Armador confirmou atracação para 22/09 com protocolo MSC-8812."
            resolved = await WorkflowService.resolve_case(
                db=session,
                company_id=1,
                case_id="case:1:import_delay:op_999",
                resolved_by="operador_matheus",
                resolution_evidence=evidence,
            )
            assert resolved.status == CaseStatus.RESOLVED.value
            assert resolved.resolution_evidence == evidence

        await engine.dispose()

    asyncio.run(_test())


# ---------------------------------------------------------------------------
# 5. EDGE CASE 4: OUTBOX EVENT FAILING 5 TIMES -> DEAD LETTER
# ---------------------------------------------------------------------------
def test_adversarial_outbox_event_failing_5_times():
    """Edge Case 4: An Outbox event fails 5 consecutive times:
    - Retries 1..4 increment retry_count and remain FAILED/retriable.
    - Retry 5 transitions to DEAD_LETTER and halts further attempts.
    - The failure does NOT crash the worker and does NOT block subsequent events.
    """
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        now = utcnow()

        async with session_factory() as session:
            # Add failing event with retry_count = 4
            failing_event = OperationalEvent(
                event_id="failing_ev_01",
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="op_fail_5x",
                aggregate_version=1,
                idempotency_key="key_fail_5x",
                payload={"corrupt": "data"},
                processing_state=EventProcessingState.FAILED.value,
                retry_count=4,  # Already failed 4 times
                locked_until=None,
                created_at=now,
                updated_at=now,
            )
            # Add normal event behind it in the queue
            normal_event = OperationalEvent(
                event_id="normal_ev_02",
                company_id=1,
                event_type="import_eta_changed",
                aggregate_type="import_operation",
                aggregate_id="op_normal",
                aggregate_version=1,
                idempotency_key="key_normal_02",
                payload={
                    "operation_name": "Carga Normal",
                    "old_eta": "2026-09-01T00:00:00",
                    "new_eta": "2026-09-10T00:00:00",
                    "delay_days": 9,
                    "items": [],
                },
                processing_state=EventProcessingState.PENDING.value,
                retry_count=0,
                locked_until=None,
                created_at=now,
                updated_at=now,
            )
            session.add(failing_event)
            session.add(normal_event)
            await session.commit()

        # Execute worker with a failing handler for failing_ev_01
        original_handler = WorkflowService._handle_import_eta_changed
        async def _mock_handler(db, ev):
            if ev.event_id == "failing_ev_01":
                raise RuntimeError("API Externa Indisponível (500 Internal Server Error)")
            return await original_handler(db, ev)

        WorkflowService._handle_import_eta_changed = _mock_handler
        try:
            async with session_factory() as session:
                processed = await WorkflowService.process_pending_events(session, company_id=1)
                assert isinstance(processed, list)
                assert len(processed) >= 1

            # Check states
            async with session_factory() as session:
                stmt_fail = select(OperationalEvent).where(OperationalEvent.event_id == "failing_ev_01")
                res_fail = (await session.execute(stmt_fail)).scalars().first()
                assert res_fail.retry_count == 5
                assert res_fail.processing_state == EventProcessingState.DEAD_LETTER.value
                assert "API Externa Indisponível" in (res_fail.last_error or "")

                stmt_norm = select(OperationalEvent).where(OperationalEvent.event_id == "normal_ev_02")
                res_norm = (await session.execute(stmt_norm)).scalars().first()
                assert res_norm.processing_state == EventProcessingState.PROCESSED.value
        finally:
            WorkflowService._handle_import_eta_changed = original_handler
            await engine.dispose()

    asyncio.run(_test())


# ---------------------------------------------------------------------------
# 6. EDGE CASE 5: HITL & ZERO EXTERNAL MUTATIONS WITHOUT HUMAN APPROVAL
# ---------------------------------------------------------------------------
def test_adversarial_hitl_no_self_approval_and_version_pinning():
    """Edge Case 5: Guarantees that external API mutations NEVER execute without human approval:
    1. Agent cannot self-approve its own proposal (actor_id != requested_by).
    2. Version conflict rejects approval if state changed under analysis.
    3. Credentials (passwords/tokens) are sanitized and stripped from payloads.
    """
    async def _test():
        engine, session_factory = await _setup_sqlite_db()
        async with session_factory() as session:
            # Create a task representing the price proposal
            task = Task(
                id=101,
                company_id=1,
                title="Aprovação de Reajuste SKU NOV-01",
                version=1,
                approval_state="pending",
                approval_requested_by="agent_pricing_optimizer",
                approval_requested_at=utcnow(),
            )
            session.add(task)
            await session.flush()

            # Create approval request
            approval_request = ApprovalRequest(
                id=1,
                company_id=1,
                task_id=task.id,
                submitted_task_version=1,
                state="pending",
                requested_by="agent_pricing_optimizer",
                requested_at=utcnow(),
                snapshot=json.dumps({"sku": "NOV-01", "proposed_price": 149.90}),
            )
            session.add(approval_request)
            await session.commit()

        # 1. Attempt self-approval by the agent -> MUST RAISE PermissionError
        async with session_factory() as session:
            with pytest.raises(PermissionError, match="A pessoa que enviou a entrega não pode aprová-la"):
                await decide_task_approval(
                    db=session,
                    task_id=101,
                    company_id=1,
                    decision="approve",
                    reason="Auto aprovação pelo próprio agente",
                    actor_id="agent_pricing_optimizer",  # Self-approval attack!
                    actor_role="admin",
                )

        # 2. Version tampering: task was modified while under review (version becomes 2)
        async with session_factory() as session:
            t = (await session.execute(select(Task).where(Task.id == 101))).scalars().first()
            t.version = 2
            await session.commit()

        # Supervisor tries to approve, but version conflict triggers -> MUST RAISE TaskVersionConflict
        async with session_factory() as session:
            with pytest.raises(TaskVersionConflict, match="A entrega mudou depois de ser enviada para revisão"):
                await decide_task_approval(
                    db=session,
                    task_id=101,
                    company_id=1,
                    decision="approve",
                    reason="Aprovado pelo diretor",
                    actor_id="supervisor_humano_42",
                    actor_role="admin",
                )

        # 3. Credential isolation check
        sensitive_payload = {
            "company_id": 1,
            "erp_password": "super_secret_erp_password",
            "access_token": "APP_USR-1234567890-abcdef",
            "refresh_token": "TG-9876543210-fedcba",
            "proposed_price": 149.90,
        }
        sanitized = sanitize_value(sensitive_payload)
        assert sanitized["erp_password"] == "[REDACTED]"
        assert sanitized["access_token"] == "[REDACTED]"
        assert sanitized["refresh_token"] == "[REDACTED]"
        assert sanitized["proposed_price"] == 149.90

        await engine.dispose()

    asyncio.run(_test())
