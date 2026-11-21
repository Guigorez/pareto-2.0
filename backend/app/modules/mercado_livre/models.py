from datetime import datetime
from typing import Optional
from sqlalchemy import Numeric
from sqlmodel import Field, SQLModel

from app.core.time import utcnow

class MercadoLivreAuth(SQLModel, table=True):
    """
    Stores Mercado Livre OAuth tokens per company.
    """
    __tablename__ = "mercado_livre_auth"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(unique=True, index=True, foreign_key="companies.id", description="Company this integration belongs to")
    
    # ML Credentials
    ml_user_id: str = Field(description="Mercado Livre User ID")
    access_token: str = Field(description="OAuth Access Token")
    refresh_token: str = Field(description="OAuth Refresh Token")
    
    expires_at: datetime = Field(description="When the access token expires")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class MercadoLivreOrder(SQLModel, table=True):
    """
    Isolated table to store Mercado Livre Orders for validation.
    """
    __tablename__ = "mercado_livre_orders"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    
    ml_order_id: int = Field(index=True, unique=True)
    date_created: datetime
    status: str
    
    # Financial fields
    total_amount: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
    total_shipping_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False)) # Frete pago pelo seller
    buyer_shipping_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False)) # Frete pago pelo buyer
    
    # Payload raw para eventual necessidade
    raw_data: Optional[str] = Field(default=None)


class MercadoLivreOrderItem(SQLModel, table=True):
    """
    Items inside a Mercado Livre Order. Contains the sale fee (commission).
    """
    __tablename__ = "mercado_livre_order_items"

    id: Optional[int] = Field(default=None, primary_key=True)
    order_id: int = Field(foreign_key="mercado_livre_orders.id", index=True)
    
    ml_item_id: str
    title: str
    quantity: int
    unit_price: float = Field(sa_type=Numeric(14, 2, asdecimal=False))
    full_unit_price: float = Field(sa_type=Numeric(14, 2, asdecimal=False))
    
    # Commission fees
    sale_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False))
