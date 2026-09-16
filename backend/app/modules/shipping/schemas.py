from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field


class ShippingQuoteRequest(BaseModel):
    product_sku: Optional[str] = Field(None, description="SKU do produto cadastrado")
    dest_cep: str = Field(..., description="CEP de destino (com ou sem hífen)")
    weight_kg: Optional[float] = Field(None, description="Peso bruto em kg (sobrepõe o cadastro)")
    height_cm: Optional[float] = Field(None, description="Altura em cm (sobrepõe o cadastro)")
    width_cm: Optional[float] = Field(None, description="Largura em cm (sobrepõe o cadastro)")
    length_cm: Optional[float] = Field(None, description="Comprimento em cm (sobrepõe o cadastro)")
    quantity: int = Field(1, ge=1, description="Quantidade de unidades a enviar")
    declared_value: Optional[float] = Field(0.0, ge=0, description="Valor declarado para seguro")


class ShippingServiceOption(BaseModel):
    service_code: str  # e.g. "PAC", "SEDEX"
    service_name: str  # e.g. "Correios PAC", "Correios SEDEX"
    price: float
    delivery_days: int
    is_best_price: bool = False
    is_fastest: bool = False
    description: Optional[str] = None


class ShippingQuoteResponse(BaseModel):
    origin_cep: str
    origin_city: str
    origin_uf: str
    destination_cep: str
    destination_city: Optional[str] = None
    destination_uf: str
    destination_zone: str
    
    # Detalhes físicos
    physical_weight_kg: float
    cubic_weight_kg: float
    billed_weight_kg: float
    dimensions_cm: dict
    quantity: int

    options: List[ShippingServiceOption]
    source: str = "tabela_oficial"  # "tabela_oficial" ou "gateway"
