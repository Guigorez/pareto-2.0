#!/usr/bin/env python3
"""
Seed script to create a demo container in 'transporte' phase.
This represents the transport phase from ship to warehouse.
"""
import sys
import os
from datetime import datetime, timezone

# Ensure backend is in path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

import asyncio
from app.core.database import async_session_factory
from app.modules.purchase.models import PurchaseOrder, ImportOperation
from sqlalchemy import select

async def seed_transporte_container():
    async with async_session_factory() as session:
        # Find an existing operation to link to
        result = await session.execute(
            select(ImportOperation).limit(1)
        )
        operation = result.scalar_one_or_none()
        
        if not operation:
            print("[ERRO] No existing ImportOperation found. Please seed operations first.")
            return
        
        # Check if transporte container already exists
        result = await session.execute(
            select(PurchaseOrder).where(PurchaseOrder.name == "CTN-TR-2024-001")
        )
        existing = result.scalar_one_or_none()
        
        if existing:
            print("[OK] Transport container already exists:", existing.name)
            return
        
        # Create transport container
        container = PurchaseOrder(
            name="CTN-TR-2024-001",
            description="Container em transporte do porto para o armazém",
            status="transporte",
            supplier="Transportadora Global Ltda",
            operation_id=operation.id,
            exchange_rate=5.15,
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
        )
        
        session.add(container)
        await session.commit()
        await session.refresh(container)
        
        print(f"[OK] Created transport container: {container.name} (ID: {container.id})")
        print(f"   Status: {container.status}")
        print(f"   Supplier: {container.supplier}")
        print(f"   Linked to operation: {operation.name}")

if __name__ == "__main__":
    asyncio.run(seed_transporte_container())
