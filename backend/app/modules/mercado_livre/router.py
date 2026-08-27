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
