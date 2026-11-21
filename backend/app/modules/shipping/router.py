from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_tenant_db
from .schemas import ShippingQuoteRequest, ShippingQuoteResponse
from .shipping_service import ShippingService

router = APIRouter()


@router.post("/calculate", response_model=ShippingQuoteResponse)
async def calculate_shipping(
    request_data: ShippingQuoteRequest,
    request: Request,
    session: AsyncSession = Depends(get_tenant_db),
):
    """
    Calcula cotações de frete dos Correios (PAC e SEDEX) saindo de Itajaí/SC (88316-000).
    Aplica cubagem oficial dos Correios, limites dimensionais, taxas de valor declarado
    e identificação automática de zona de destino via CEP.
    """
    company = getattr(request.state, "company", None)
    if not isinstance(company, dict) or "id" not in company:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")
    company_id = company["id"]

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
