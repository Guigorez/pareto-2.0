from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.dependencies import get_tenant_db
from app.core.capability_guard import require_capability
from app.core.time import utcnow
from app.modules.audit.service import record_audit_event
from app.modules.rma.models import RmaTicket
from app.modules.rma.schemas import RmaTicketCreate, RmaTicketResponse, RmaTicketUpdate

router = APIRouter()

_AUDITED_TICKET_FIELDS = (
    "product_sku",
    "product_name",
    "quantity",
    "status",
    "order_id",
    "technician",
    "scheduled_date",
    "due_date",
)


def _ticket_state(ticket: RmaTicket) -> dict:
    return {field: getattr(ticket, field) for field in _AUDITED_TICKET_FIELDS}


@router.get("/tickets", response_model=List[RmaTicketResponse])
async def get_tickets(request: Request, session: AsyncSession = Depends(get_tenant_db)):
    company_id = request.state.company["id"]
    result = await session.execute(
        select(RmaTicket)
        .where(RmaTicket.company_id == company_id)
        .order_by(RmaTicket.updated_at.desc())
    )
    return result.scalars().all()


@router.post("/tickets", response_model=RmaTicketResponse)
async def create_ticket(
    ticket_in: RmaTicketCreate,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    actor = await require_capability(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]

    new_ticket = RmaTicket(
        **ticket_in.model_dump(),
        company_id=company_id,
    )

    session.add(new_ticket)
    await session.flush()
    record_audit_event(
        session,
        company_id=company_id,
        actor_type="user",
        actor_id=actor["id"],
        action="rma.ticket_created",
        entity_type="rma_ticket",
        entity_id=new_ticket.id,
        entity_label_snapshot=new_ticket.product_sku,
        changes=_ticket_state(new_ticket),
        metadata={
            "sensitive_fields_present": bool(new_ticket.customer_info or new_ticket.notes),
            "route": "rma",
        },
    )
    await session.commit()
    await session.refresh(new_ticket)
    return new_ticket


@router.put("/tickets/{ticket_id}", response_model=RmaTicketResponse)
async def update_ticket(
    ticket_id: int,
    ticket_in: RmaTicketUpdate,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    actor = await require_capability(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]

    ticket = (
        await session.execute(
            select(RmaTicket).where(RmaTicket.id == ticket_id, RmaTicket.company_id == company_id)
        )
    ).scalars().first()

    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket não encontrado")
    before = _ticket_state(ticket)
    update_data = ticket_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(ticket, key, value)

    ticket.updated_at = utcnow()

    session.add(ticket)
    record_audit_event(
        session,
        company_id=company_id,
        actor_type="user",
        actor_id=actor["id"],
        action="rma.ticket_updated",
        entity_type="rma_ticket",
        entity_id=ticket.id,
        entity_label_snapshot=ticket.product_sku,
        changes={"before": before, "after": _ticket_state(ticket)},
        metadata={
            "updated_fields": sorted(update_data),
            "route": "rma",
        },
    )
    await session.commit()
    await session.refresh(ticket)
    return ticket


@router.delete("/tickets/{ticket_id}")
async def delete_ticket(
    ticket_id: int,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    actor = await require_capability(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]

    ticket = (
        await session.execute(
            select(RmaTicket).where(RmaTicket.id == ticket_id, RmaTicket.company_id == company_id)
        )
    ).scalars().first()

    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket não encontrado")
    ticket_state = _ticket_state(ticket)
    await session.delete(ticket)
    record_audit_event(
        session,
        company_id=company_id,
        actor_type="user",
        actor_id=actor["id"],
        action="rma.ticket_deleted",
        entity_type="rma_ticket",
        entity_id=ticket_id,
        entity_label_snapshot=ticket.product_sku,
        changes=ticket_state,
        metadata={"route": "rma"},
    )
    await session.commit()
    return {"ok": True}
