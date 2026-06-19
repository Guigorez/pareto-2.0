import httpx
from typing import Dict, Any, List
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.core.config import settings
from .models import MercadoLivreOrder, MercadoLivreOrderItem
from .services import MercadoLivreService, ML_API_BASE


class MercadoLivreSyncService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.ml_service = MercadoLivreService(session=session)

    async def sync_orders_and_commissions(self, company_id: int):
        """
        Fetches orders and shipping costs from ML and saves them isolated for validation.
        """
        # 1. Get auth token
        token = await self.ml_service.get_valid_access_token(company_id)
        if not token:
            raise ValueError("Mercado Livre not authenticated for this company")
            
        user_info = await self.ml_service.get_user_info(company_id)
        seller_id = user_info["id"]

        # 2. Fetch Orders
        async with httpx.AsyncClient() as client:
            headers = {"Authorization": f"Bearer {token}"}
            
            # Buscando pedidos recentes (limit=50 para teste)
            response = await client.get(
                f"{ML_API_BASE}/orders/search?seller={seller_id}&sort=date_desc&limit=50",
                headers=headers
            )
            response.raise_for_status()
            orders_data = response.json().get("results", [])
            
            print(f"Found {len(orders_data)} orders to sync.")
            
            for ml_order in orders_data:
                order_id = ml_order.get("id")
                
                # Check if order already exists
                stmt = select(MercadoLivreOrder).where(MercadoLivreOrder.ml_order_id == order_id)
                existing = (await self.session.execute(stmt)).scalars().first()
                if existing:
                    continue # Já sincronizado, pular por enquanto
                
                # Fetch Shipping details se existir shipping_id
                seller_shipping_cost = 0.0
                buyer_shipping_cost = 0.0
                shipping_info = ml_order.get("shipping", {})
                shipping_id = shipping_info.get("id")
                
                if shipping_id:
                    ship_response = await client.get(f"{ML_API_BASE}/shipments/{shipping_id}", headers=headers)
                    if ship_response.status_code == 200:
                        ship_data = ship_response.json()
                        seller_shipping_cost = ship_data.get("base_cost", 0.0)
                        
                        if "cost" in ship_data:
                            seller_shipping_cost = ship_data["cost"]
                            
                # Create Order
                date_created_str = ml_order.get("date_created")
                if date_created_str:
                    date_created = datetime.fromisoformat(date_created_str.replace("Z", "+00:00"))
                else:
                    date_created = datetime.utcnow()
                
                new_order = MercadoLivreOrder(
                    company_id=company_id,
                    ml_order_id=order_id,
                    date_created=date_created.replace(tzinfo=None), 
                    status=ml_order.get("status", "unknown"),
                    total_amount=ml_order.get("total_amount", 0.0),
                    total_shipping_cost=seller_shipping_cost,
                    buyer_shipping_cost=buyer_shipping_cost
                )
                self.session.add(new_order)
                await self.session.flush() # Para gerar o ID
                
                # Create Order Items
                for item_data in ml_order.get("order_items", []):
                    item = item_data.get("item", {})
                    
                    new_item = MercadoLivreOrderItem(
                        order_id=new_order.id,
                        ml_item_id=item.get("id", ""),
                        title=item.get("title", ""),
                        quantity=item_data.get("quantity", 1),
                        unit_price=item_data.get("unit_price", 0.0),
                        full_unit_price=item_data.get("full_unit_price", 0.0),
                        sale_fee=item_data.get("sale_fee", 0.0)
                    )
                    self.session.add(new_item)
                    
            await self.session.commit()
            return {"status": "success", "orders_synced": len(orders_data)}
