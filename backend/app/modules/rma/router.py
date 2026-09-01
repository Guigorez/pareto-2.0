from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session, select
from datetime import datetime

from app.core.dependencies import get_tenant_db_sync
from app.core.capability_guard import require_capability_sync
from app.core.time import utcnow
from app.modules.rma.models import RmaTicket
from app.modules.rma.schemas import RmaTicketCreate, RmaTicketResponse, RmaTicketUpdate

router = APIRouter()

@router.get("/tickets", response_model=List[RmaTicketResponse])
def get_tickets(request: Request, session: Session = Depends(get_tenant_db_sync)):
    company_id = request.state.company["id"]
    tickets = session.exec(
        select(RmaTicket)
        .where(RmaTicket.company_id == company_id)
        .order_by(RmaTicket.updated_at.desc())
    ).all()
    return tickets

@router.post("/tickets", response_model=RmaTicketResponse)
def create_ticket(
    ticket_in: RmaTicketCreate, 
    request: Request, 
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    
    new_ticket = RmaTicket(
        **ticket_in.model_dump(),
        company_id=company_id
    )
    
    session.add(new_ticket)
    session.commit()
    session.refresh(new_ticket)
    return new_ticket

@router.put("/tickets/{ticket_id}", response_model=RmaTicketResponse)
def update_ticket(
    ticket_id: int, 
    ticket_in: RmaTicketUpdate, 
    request: Request, 
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    
    ticket = session.exec(
        select(RmaTicket).where(RmaTicket.id == ticket_id, RmaTicket.company_id == company_id)
    ).first()
    
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket não encontrado")
        
    update_data = ticket_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(ticket, key, value)
        
    ticket.updated_at = utcnow()
    
    session.add(ticket)
    session.commit()
    session.refresh(ticket)
    return ticket

@router.delete("/tickets/{ticket_id}")
def delete_ticket(
    ticket_id: int, 
    request: Request, 
    session: Session = Depends(get_tenant_db_sync)
):
    require_capability_sync(request, session, "rma.manage", allow_any_active_team=True)
    company_id = request.state.company["id"]
    
    ticket = session.exec(
        select(RmaTicket).where(RmaTicket.id == ticket_id, RmaTicket.company_id == company_id)
    ).first()
    
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket não encontrado")
        
    session.delete(ticket)
    session.commit()
    return {"ok": True}
