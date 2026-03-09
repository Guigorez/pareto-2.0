from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import Column, Numeric, Text
from sqlmodel import Field, SQLModel


class MarketplaceSalesUpload(SQLModel, table=True):
    """
    Registro de cada upload de planilha de marketplace.
    Guarda metadados do processamento e o resumo financeiro.
    """
    __tablename__ = "marketplace_sales_uploads"

    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(index=True)
    marketplace: str = Field(index=True)  # shopee, amazon, mercado_livre, magalu, olist, madeira_madeira
    original_filename: str
    total_records: int = Field(default=0)
    total_faturamento: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    total_frete: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    total_comissoes: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    total_lucro_liquido: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    # JSON com contagem de registros por empresa_tag (para segregacao AnimoShop vs Novoon na AnimoShop)
    segregation_summary: Optional[str] = Field(default=None, sa_type=Text)
    status: str = Field(default="processed")  # processed | error
    error_message: Optional[str] = Field(default=None, sa_type=Text)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class MarketplaceSalesRecord(SQLModel, table=True):
    """
    Cada linha processada de uma planilha de marketplace.
    Espelha o schema padronizado do taxas-e-comissoes.
    """
    __tablename__ = "marketplace_sales_records"

    id: Optional[int] = Field(default=None, primary_key=True)
    upload_id: int = Field(index=True, foreign_key="marketplace_sales_uploads.id")
    company_id: int = Field(index=True)
    marketplace: str = Field(index=True)

    # Identificacao do pedido
    order_id: Optional[str] = Field(default=None, index=True)
    product_name: Optional[str] = Field(default=None)
    sku: Optional[str] = Field(default=None, index=True)

    # Metricas financeiras (o coração do sistema)
    faturamento: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    frete: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    comissoes: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    lucro_liquido: Decimal = Field(default=Decimal("0"), sa_column=Column(Numeric(14, 2)))
    contagem_pedidos: int = Field(default=1)

    # Dimensao temporal
    dia: Optional[int] = Field(default=None)
    mes: Optional[str] = Field(default=None, index=True)   # Ex: "Janeiro"
    ano: Optional[int] = Field(default=None, index=True)

    # Segregacao: "AnimoShop", "Novoon", "Novoon na AnimoShop"
    empresa_tag: str = Field(default="", index=True)

    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
