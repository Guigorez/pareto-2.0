from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session

from app.core.dependencies import get_tenant_db_sync
from .schemas import ShippingQuoteRequest, ShippingQuoteResponse
from .shipping_service import ShippingService

router = APIRouter()


@router.post("/calculate", response_model=ShippingQuoteResponse)
async def calculate_shipping(
    request_data: ShippingQuoteRequest,
    request: Request,
    session: Session = Depends(get_tenant_db_sync),
):
    """
    Calcula cotações de frete dos Correios (PAC e SEDEX) saindo de Itajaí/SC (88316-000).
    Aplica cubagem oficial dos Correios, limites dimensionais, taxas de valor declarado
    e identificação automática de zona de destino via CEP.
    """
    company = getattr(request.state, "company", None)
    company_id = company["id"] if isinstance(company, dict) and "id" in company else 1

    try:
        quote = await ShippingService.get_quote(
            session=session,
            company_id=company_id,
            request=request_data,
        )
        return quote
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Erro ao calcular cotação de frete: {str(exc)}",
        )
