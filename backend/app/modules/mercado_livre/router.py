from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi.responses import RedirectResponse

from app.core.database import get_async_session
from .services import MercadoLivreService

router = APIRouter(tags=["Mercado Livre"])

@router.get("/auth/login")
def login_redirect():
    """Redirects user to Mercado Livre OAuth page."""
    # Instantiating service without session just to get URL
    service = MercadoLivreService(session=None)
    url = service.get_authorization_url()
    return RedirectResponse(url=url)


@router.get("/auth/callback")
async def auth_callback(
    code: str = Query(...),
    # Defaulting to 1 for PoC (Animoshop) if not provided
    company_id: int = Query(1), 
    db: AsyncSession = Depends(get_async_session)
):
    """Callback from Mercado Livre OAuth."""
    service = MercadoLivreService(session=db)
    try:
        auth = await service.exchange_code_for_token(code=code, company_id=company_id)
        return {"status": "success", "message": "Tokens salvos com sucesso!", "ml_user_id": auth.ml_user_id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/test-info")
async def test_info(
    company_id: int = Query(1),
    db: AsyncSession = Depends(get_async_session)
):
    """Test endpoint to fetch Mercado Livre user info to verify token works."""
    service = MercadoLivreService(session=db)
    try:
        data = await service.get_user_info(company_id=company_id)
        return {"status": "success", "data": data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/test-sales")
async def test_sales(
    company_id: int = Query(1),
    db: AsyncSession = Depends(get_async_session)
):
    """Test endpoint to fetch Mercado Livre Sales Orders."""
    service = MercadoLivreService(session=db)
    try:
        data = await service.get_sales_orders(company_id=company_id)
        return {"status": "success", "data": data}
    except Exception as e:
        if hasattr(e, "response") and e.response is not None:
            raise HTTPException(status_code=400, detail=e.response.text)
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/test-ads")
async def test_ads(
    company_id: int = Query(1),
    db: AsyncSession = Depends(get_async_session)
):
    """Test endpoint to fetch Mercado Livre Ads Campaigns."""
    service = MercadoLivreService(session=db)
    try:
        data = await service.get_product_ads_campaigns(company_id=company_id)
        return {"status": "success", "data": data}
    except Exception as e:
        if hasattr(e, "response") and e.response is not None:
            raise HTTPException(status_code=400, detail=e.response.text)
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/sync-orders")
async def sync_orders(
    company_id: int = Query(1),
    db: AsyncSession = Depends(get_async_session)
):
    """Test endpoint to trigger isolated sync of ML orders and commissions."""
    from .sync import MercadoLivreSyncService
    service = MercadoLivreSyncService(session=db)
    try:
        result = await service.sync_orders_and_commissions(company_id=company_id)
        return result
    except Exception as e:
        if hasattr(e, "response") and e.response is not None:
            raise HTTPException(status_code=400, detail=e.response.text)
        raise HTTPException(status_code=400, detail=str(e))
