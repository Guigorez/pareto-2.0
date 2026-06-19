import httpx
from datetime import datetime, timedelta
from typing import Optional, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from .models import MercadoLivreAuth

ML_API_BASE = "https://api.mercadolibre.com"

class MercadoLivreService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.client_id = settings.ML_CLIENT_ID
        self.client_secret = settings.ML_CLIENT_SECRET
        self.redirect_uri = settings.ML_REDIRECT_URI

    def get_authorization_url(self) -> str:
        """Returns the URL for the user to authorize the Pareto app."""
        import urllib.parse
        params = {
            "response_type": "code",
            "client_id": self.client_id,
            "redirect_uri": self.redirect_uri
        }
        query_string = urllib.parse.urlencode(params)
        return f"https://auth.mercadolivre.com.br/authorization?{query_string}"

    async def exchange_code_for_token(self, code: str, company_id: int) -> MercadoLivreAuth:
        """Exchanges the authorization code for an access and refresh token."""
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{ML_API_BASE}/oauth/token",
                headers={"accept": "application/json", "content-type": "application/x-www-form-urlencoded"},
                data={
                    "grant_type": "authorization_code",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "code": code,
                    "redirect_uri": self.redirect_uri
                }
            )
            response.raise_for_status()
            data = response.json()

        # Check if auth already exists for company
        statement = select(MercadoLivreAuth).where(MercadoLivreAuth.company_id == company_id)
        result = await self.session.execute(statement)
        auth = result.scalar_one_or_none()

        expires_at = datetime.utcnow() + timedelta(seconds=data["expires_in"])

        if auth:
            auth.access_token = data["access_token"]
            auth.refresh_token = data["refresh_token"]
            auth.ml_user_id = str(data["user_id"])
            auth.expires_at = expires_at
            auth.updated_at = datetime.utcnow()
        else:
            auth = MercadoLivreAuth(
                company_id=company_id,
                access_token=data["access_token"],
                refresh_token=data["refresh_token"],
                ml_user_id=str(data["user_id"]),
                expires_at=expires_at
            )
            self.session.add(auth)

        await self.session.commit()
        await self.session.refresh(auth)
        return auth

    async def refresh_token(self, auth: MercadoLivreAuth) -> str:
        """Refreshes the access token using the refresh token."""
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{ML_API_BASE}/oauth/token",
                headers={"accept": "application/json", "content-type": "application/x-www-form-urlencoded"},
                data={
                    "grant_type": "refresh_token",
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "refresh_token": auth.refresh_token
                }
            )
            response.raise_for_status()
            data = response.json()

        auth.access_token = data["access_token"]
        auth.refresh_token = data["refresh_token"]
        auth.expires_at = datetime.utcnow() + timedelta(seconds=data["expires_in"])
        auth.updated_at = datetime.utcnow()
        
        await self.session.commit()
        return auth.access_token

    async def get_valid_access_token(self, company_id: int) -> Optional[str]:
        """Gets a valid access token for a company, refreshing if necessary."""
        statement = select(MercadoLivreAuth).where(MercadoLivreAuth.company_id == company_id)
        result = await self.session.execute(statement)
        auth = result.scalar_one_or_none()

        if not auth:
            return None

        # Check if token is expired (adding 5 min buffer)
        if datetime.utcnow() + timedelta(minutes=5) >= auth.expires_at:
            return await self.refresh_token(auth)
        
        return auth.access_token

    async def get_user_info(self, company_id: int) -> Dict[str, Any]:
        """Test API call to get ML user info."""
        token = await self.get_valid_access_token(company_id)
        if not token:
            raise ValueError("Mercado Livre not authenticated for this company")
            
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{ML_API_BASE}/users/me",
                headers={"Authorization": f"Bearer {token}"}
            )
            response.raise_for_status()
            return response.json()

    async def get_sales_orders(self, company_id: int) -> Dict[str, Any]:
        """Fetch Recent Orders for the authenticated user."""
        token = await self.get_valid_access_token(company_id)
        if not token:
            raise ValueError("Mercado Livre not authenticated for this company")
            
        user_info = await self.get_user_info(company_id)
        seller_id = user_info["id"]

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{ML_API_BASE}/orders/search?seller={seller_id}",
                headers={"Authorization": f"Bearer {token}"}
            )
            response.raise_for_status()
            return response.json()

    async def get_product_ads_campaigns(self, company_id: int) -> Dict[str, Any]:
        """Fetch Product Ads Campaigns for the authenticated user using the correct URL."""
        token = await self.get_valid_access_token(company_id)
        if not token:
            raise ValueError("Mercado Livre not authenticated for this company")
            
        user_info = await self.get_user_info(company_id)
        advertiser_id = user_info["id"]

        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"{ML_API_BASE}/advertising/advertisers/{advertiser_id}/product_ads/campaigns",
                headers={"Authorization": f"Bearer {token}"}
            )
            response.raise_for_status()
            return response.json()
