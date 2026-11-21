from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


MARKETPLACE_CHOICES = {
    "shopee": "Shopee",
    "amazon": "Amazon",
    "mercado_livre": "Mercado Livre",
    "magalu": "Magalu",
    "olist": "Olist",
    "madeira_madeira": "MadeiraMadeira",
    "site": "Site",
    "tiktok": "TikTok",
}

# Maps marketplace slug to the channel string stored in Sale.channel
MARKETPLACE_TO_CHANNEL: dict = {
    "shopee": "SHOPEE",
    "amazon": "AMAZON",
    "mercado_livre": "MERCADO LIVRE",
    "magalu": "MAGALU",
    "olist": "OLIST",
    "madeira_madeira": "MADEIRA MADEIRA",
    "site": "SITE",
    "tiktok": "TIKTOK",
}

MES_TO_INT: dict = {
    "janeiro": 1, "jan": 1,
    "fevereiro": 2, "fev": 2,
    "março": 3, "marco": 3, "mar": 3,
    "abril": 4, "abr": 4,
    "maio": 5, "mai": 5,
    "junho": 6, "jun": 6,
    "julho": 7, "jul": 7,
    "agosto": 8, "ago": 8,
    "setembro": 9, "set": 9,
    "outubro": 10, "out": 10,
    "novembro": 11, "nov": 11,
    "dezembro": 12, "dez": 12,
}


class MarketplaceSalesRecordSchema(BaseModel):
    """Schema de saida de um registro individual processado."""
    order_id: Optional[str] = None
    product_name: Optional[str] = None
    sku: Optional[str] = None
    faturamento: Decimal
    frete: Decimal
    comissoes: Decimal
    lucro_liquido: Decimal
    contagem_pedidos: int
    dia: Optional[int] = None
    mes: Optional[str] = None
    ano: Optional[int] = None
    empresa_tag: str
    marketplace: str

    model_config = ConfigDict(from_attributes=True)


class SegregationSummary(BaseModel):
    """Resumo de segregacao AnimoShop vs Novoon na AnimoShop."""
    empresa_tag: str
    total_records: int
    total_faturamento: Decimal
    total_frete: Decimal
    total_comissoes: Decimal
    total_lucro_liquido: Decimal


class MarketplaceUploadResponse(BaseModel):
    """Resposta completa apos processar uma planilha."""
    upload_id: int
    marketplace: str
    marketplace_label: str
    original_filename: str
    total_records: int
    total_faturamento: Decimal
    total_frete: Decimal
    total_comissoes: Decimal
    total_lucro_liquido: Decimal
    segregation: List[SegregationSummary]
    records: List[MarketplaceSalesRecordSchema]
    created_at: str

    model_config = ConfigDict(from_attributes=True)


class MarketplaceUploadListItem(BaseModel):
    """Item da listagem de uploads historicos."""
    upload_id: int
    marketplace: str
    marketplace_label: str
    original_filename: str
    total_records: int
    total_faturamento: Decimal
    total_frete: Decimal
    total_comissoes: Decimal
    total_lucro_liquido: Decimal
    created_at: str
    # Consolidation status
    confirmed_count: int = 0       # sales com consolidated_at IS NOT NULL neste upload
    consolidation_status: str = "none"  # "none" | "partial" | "confirmed"

    model_config = ConfigDict(from_attributes=True)


class MarketplaceSummaryItem(BaseModel):
    """Resumo agregado por marketplace para o dashboard."""
    marketplace: str
    marketplace_label: str
    total_uploads: int
    total_records: int
    total_faturamento: Decimal
    total_frete: Decimal
    total_comissoes: Decimal
    total_lucro_liquido: Decimal


# ---------------------------------------------------------------------------
# Consolidation schemas (Fase 4/5)
# ---------------------------------------------------------------------------

class ConsolidationMatchItem(BaseModel):
    """Um item (SKU) dentro de um match de pedido."""
    sale_item_id: int
    sku: Optional[str]
    product_name: Optional[str]
    quantity: float
    # Current values (estimated)
    estimated_commission: float
    # Real values (from marketplace spreadsheet)
    real_commission: float
    commission_delta: float  # real - estimated


class ConsolidationMatch(BaseModel):
    """
    Um match entre um pedido ERP (Sale) e um registro de marketplace.
    Inclui o frete real do pedido e a comissao real por item.
    """
    sale_id: int
    erp_order_id: int
    marketplace_record_id: int
    upload_id: int
    match_type: str          # "exact"
    issue_date: str          # YYYY-MM-DD
    channel: str
    # Freight
    estimated_freight: float
    real_freight: float
    freight_delta: float     # real - estimated
    # Items with commissions
    items: List[ConsolidationMatchItem]
    # Ghost sale flag — set if marketplace record is missing for this Sale
    is_ghost: bool = False


class ConsolidationUnmatchedSale(BaseModel):
    """Venda do ERP que nao encontrou match na planilha do marketplace."""
    sale_id: int
    erp_order_id: int
    issue_date: str
    channel: str
    total_value: float
    # User selects whether to mark as cancelled
    selected_for_cancellation: bool = False


class ConsolidationPreviewResponse(BaseModel):
    """Resposta do endpoint de preview de consolidacao."""
    upload_id: int
    marketplace: str
    total_records: int
    matched: List[ConsolidationMatch]
    unmatched_sales: List[ConsolidationUnmatchedSale]   # ghost sale candidates
    unmatched_records: List[MarketplaceSalesRecordSchema]  # records sem sale no ERP


class ConsolidationConfirmRequest(BaseModel):
    """
    Payload para confirmar a consolidacao.
    O usuario pode filtrar quais matches aceitar e quais vendas fantasma cancelar.
    """
    upload_id: int
    accepted_match_ids: List[int]            # sale_ids dos matches aceitos
    cancel_sale_ids: List[int] = []          # sale_ids que o usuario quer marcar como cancelados


class ConsolidationConfirmResponse(BaseModel):
    """Resultado da consolidacao confirmada."""
    sales_consolidated: int
    items_consolidated: int
    sales_cancelled: int
    errors: List[str] = []


class ConsolidationCoverageResponse(BaseModel):
    """Cobertura de consolidacao para um periodo."""
    start_date: str
    end_date: str
    total_revenue: float
    consolidated_revenue: float
    coverage_pct: float   # 0.0-100.0
    total_sales: int
    consolidated_sales: int


class GapReportItem(BaseModel):
    """Pedido no ERP que nao tem match em nenhum upload de marketplace."""
    sale_id: int
    erp_order_id: int
    marketplace_order_id: Optional[str]
    issue_date: str
    total_value: float
    channel: str
    status: str
    posicao: Optional[str] = None  # campo livre p/ status ERP


class GapReportResponse(BaseModel):
    """Resultado do gap report: pedidos sem consolidacao."""
    marketplace: str
    start_date: str
    end_date: str
    total_erp_sales: int
    consolidated_sales: int
    gap_sales: int
    items: List[GapReportItem]

