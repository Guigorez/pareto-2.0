"""Seed deterministic ADS guidance rows into a disposable parity database."""
from __future__ import annotations

import asyncio
import os
from datetime import date, datetime, time, timedelta

from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.company import Company  # noqa: F401 - register the FK target for ORM fixture inserts
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem
from app.modules.tasks.models import Task
from app.modules.workflow.models import DecisionInvalidation, OperationalCase


async def main() -> None:
    url = os.environ["DATABASE_URL"].replace("postgresql://", "postgresql+asyncpg://")
    engine = create_async_engine(url)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        session.add_all([
            Inventory(company_id=1, material_id=2001, product_name="Guidance gap", sku="SKU-GAP", quantity=50, reserved=0),
            Inventory(company_id=1, material_id=2002, product_name="Guidance safe", sku="SKU-SAFE", quantity=500, reserved=0),
            Inventory(company_id=1, material_id=2003, product_name="Guidance zero", sku="SKU-ZERO", quantity=0, reserved=0),
            Inventory(company_id=1, material_id=2004, product_name="Guidance case", sku="SKU-CASE", quantity=30, reserved=0),
            Inventory(company_id=1, material_id=2005, product_name="Guidance invalidated", sku="SKU-INVALIDATED", quantity=200, reserved=0),
            Inventory(company_id=1, material_id=2006, product_name="Guidance shared Alpha", sku="SKU-SHARED", quantity=10, reserved=0),
            Inventory(company_id=2, material_id=2001, product_name="Guidance shared Beta", sku="SKU-SHARED", quantity=900, reserved=0),
        ])
        await session.flush()
        operations = [
            ImportOperation(id=8201, company_id=1, name="Guidance gap inbound", status="embarcado",
                            date_entregue=datetime.combine(date.today() + timedelta(days=25), time.min)),
            ImportOperation(id=8202, company_id=1, name="Guidance safe inbound", status="aduana",
                            date_aduana=datetime.combine(date.today() + timedelta(days=15), time.min)),
            ImportOperation(id=8203, company_id=1, name="Guidance case inbound", status="transporte",
                            date_transporte=datetime.combine(date.today() + timedelta(days=30), time.min)),
        ]
        session.add_all(operations)
        await session.flush()
        session.add_all([
            PurchaseItem(company_id=1, product_name="Guidance gap", product_sku="SKU-GAP", ncm_code="00000000", quantity=250, operation_id=8201),
            PurchaseItem(company_id=1, product_name="Guidance safe", product_sku="SKU-SAFE", ncm_code="00000000", quantity=500, operation_id=8202),
            PurchaseItem(company_id=1, product_name="Guidance case", product_sku="SKU-CASE", ncm_code="00000000", quantity=1000, operation_id=8203),
        ])
        task = Task(id=8201, company_id=1, title="Acompanhar importação SKU-CASE", status="todo")
        session.add(task)
        await session.flush()
        session.add(OperationalCase(
            case_id="case:1:import_delay:8203", company_id=1, deduplication_hash="guidance-case-hash",
            cause_identifier="operation_id:8203:delay", category="IMPORT_DELAY", title="Guidance delayed shipment",
            status="OPEN", affected_entities=[{"canonical_sku": "SKU-CASE", "entity_id": "SKU-CASE"}], task_id=task.id,
        ))
        session.add(DecisionInvalidation(
            company_id=1, decision_type="ads_budget_allocation", sku="SKU-INVALIDATED",
            cause_case_id="case:1:import_delay:8204", invalidation_reason="Chegada adiada por atraso aduaneiro.",
        ))
        await session.commit()
    await engine.dispose()


asyncio.run(main())
