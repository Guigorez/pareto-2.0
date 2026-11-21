
from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator


# --- NCM Tax ---
class NcmTaxBase(BaseModel):
    company_id: Optional[int] = None
    ncm_code: str
    ii_rate: float = 0.0
    ipi_rate: float = 0.0
    pis_rate: float = 0.0
    cofins_rate: float = 0.0
    icms_rate: float = 0.0
    description: Optional[str] = None

class NcmTaxCreate(NcmTaxBase):
    pass

class NcmTaxUpdate(BaseModel):
    ncm_code: Optional[str] = None
    ii_rate: Optional[float] = None
    ipi_rate: Optional[float] = None
    pis_rate: Optional[float] = None
    cofins_rate: Optional[float] = None
    icms_rate: Optional[float] = None
    description: Optional[str] = None

class NcmTaxResponse(NcmTaxBase):
    id: int
    company_id: Optional[int] = None
    
    model_config = ConfigDict(from_attributes=True)

# --- Import Cost ---
class ImportCostBase(BaseModel):
    name: str
    value: float = 0.0
    is_percentage: bool = False
    currency: str = "BRL"
    description: Optional[str] = None

class ImportCostCreate(ImportCostBase):
    pass

class ImportCostUpdate(BaseModel):
    name: Optional[str] = None
    value: Optional[float] = None
    is_percentage: Optional[bool] = None
    currency: Optional[str] = None
    description: Optional[str] = None

class ImportCostResponse(ImportCostBase):
    id: int
    
    model_config = ConfigDict(from_attributes=True)

# --- Siscomex Fee Scale ---
class SiscomexTaxResponse(BaseModel):
    num_ncms: int
    value: float

    model_config = ConfigDict(from_attributes=True)

# --- Purchase Item Variant ---
class PurchaseItemVariantCreate(BaseModel):
    voltage: str  # "127V", "220V"
    quantity: int = 0
    fob_unit_price: float = 0.0
    selling_price: float = 0.0
    sku: Optional[str] = None

class PurchaseItemVariantResponse(PurchaseItemVariantCreate):
    id: int
    item_id: int
    
    unit_import_cost: float = 0.0
    unit_final_cost: float = 0.0
    margin_contribution: float = 0.0
    margin_contribution_percent: float = 0.0
    margin_net: float = 0.0
    margin_net_percent: float = 0.0
    margin_no_difal: float = 0.0
    margin_no_difal_percent: float = 0.0

    model_config = ConfigDict(from_attributes=True)

# --- Purchase Item ---
class PurchaseItemBase(BaseModel):
    # Basic Info
    product_name: str
    product_code: Optional[str] = None
    product_sku: Optional[str] = None
    photo_url: Optional[str] = None
    ncm_code: str
    description: Optional[str] = None
    supplier: Optional[str] = None
    exporter: Optional[str] = None
    mold_supplier: Optional[str] = None

    # Quantities & Unit Prices
    quantity: int
    unit_exw: float = 0.0
    unit_fob: float = 0.0
    quantity_per_carton: int = 1
    
    # Dimensions (Manual override allowed)
    carton_length: Optional[float] = 0.0
    carton_width: Optional[float] = 0.0
    carton_height: Optional[float] = 0.0
    carton_net_weight: Optional[float] = 0.0
    carton_gross_weight: Optional[float] = 0.0
    
    # Overrides / Inputs
    ii_tax_rate: float = 0.0
    ipi_tax_rate: float = 0.0
    pis_tax_rate: float = 0.0
    cofins_tax_rate: float = 0.0
    icms_rate: float = 0.0
    
    # Additional Manual Costs
    extra_cost: float = 0.0
    inland_cost: float = 0.0
    fca_cost: float = 0.0
    coaching_cost: float = 0.0 # Can be calculated or overridden

    # Voltage
    voltage_mode: str = "single"  # "single" or "dual"
    voltage: Optional[str] = None  # "127V", "220V", "BIVOLT" (for single mode)
    sku_127v: Optional[str] = None
    sku_220v: Optional[str] = None
    sku_bivolt: Optional[str] = None
    is_catalog_deleted: bool = False

    # Market Inputs
    sale_price: float = 0.0
    market_price_comp: float = 0.0
    our_price: float = 0.0
    
    # Links
    ml_link_1: Optional[str] = None
    ml_link_2: Optional[str] = None
    ml_link_3: Optional[str] = None
    
    # Sales Costs Inputs (If manual)
    difal_venda_cost: float = 0.0
    icms_venda_cost: float = 0.0
    pis_cofins_venda_cost: float = 0.0
    shopee_cost: float = 0.0
    shopee_fixed_cost: float = 0.0
    shopee_coupon_cost: float = 0.0
    other_sales_cost: float = 0.0
    icms_acre_cost: float = 0.0
    ipi_acre_cost: float = 0.0
    pis_cofins_acre_cost: float = 0.0
    difal_cost: float = 0.0
    # Multichannel Marketplace Simulation & Metrics
    channel_metrics: Optional[Dict[str, Any]] = None

    is_spare_part: bool = False
    spare_parts_json: Optional[str] = None

class PurchaseItemCreate(PurchaseItemBase):
    order_id: Optional[int] = None
    operation_id: Optional[int] = None
    variants: Optional[List[PurchaseItemVariantCreate]] = None

class PurchaseItemUpdate(BaseModel):
    order_id: Optional[int] = None  # Allow moving items between containers
    operation_id: Optional[int] = None
    variants: Optional[List[PurchaseItemVariantCreate]] = None
    product_name: Optional[str] = None
    product_code: Optional[str] = None
    product_sku: Optional[str] = None
    sync_to_catalog: Optional[bool] = False
    photo_url: Optional[str] = None
    voltage_mode: str = "single"
    voltage: Optional[str] = None
    sku_127v: Optional[str] = None
    sku_220v: Optional[str] = None
    sku_bivolt: Optional[str] = None
    ncm_code: Optional[str] = None
    supplier: Optional[str] = None
    exporter: Optional[str] = None
    description: Optional[str] = None
    mold_supplier: Optional[str] = None
    quantity: Optional[int] = None
    is_spare_part: Optional[bool] = None
    spare_parts_json: Optional[str] = None
    unit_fob: Optional[float] = None
    unit_exw: Optional[float] = None
    quantity_per_carton: Optional[int] = None
    carton_length: Optional[float] = None
    carton_width: Optional[float] = None
    carton_height: Optional[float] = None
    carton_net_weight: Optional[float] = None
    carton_gross_weight: Optional[float] = None
    sale_price: Optional[float] = None
    
    # Sales Costs
    difal_venda_cost: Optional[float] = None
    icms_venda_cost: Optional[float] = None
    pis_cofins_venda_cost: Optional[float] = None
    shopee_cost: Optional[float] = None
    shopee_coupon_cost: Optional[float] = None
    other_sales_cost: Optional[float] = None
    
    # Acre Costs
    icms_acre_cost: Optional[float] = None
    ipi_acre_cost: Optional[float] = None
    pis_cofins_acre_cost: Optional[float] = None
    difal_cost: Optional[float] = None
    inland_freight_cost: Optional[float] = None
    pis_cofins_shopee_cost: Optional[float] = None

    # Overrides and Extra Info
    market_price_comp: Optional[float] = None
    our_price: Optional[float] = None
    extra_cost: Optional[float] = None
    fca_cost: Optional[float] = None
    inland_cost: Optional[float] = None
    coaching_cost: Optional[float] = None
    
    ml_link_1: Optional[str] = None
    ml_link_2: Optional[str] = None
    ml_link_3: Optional[str] = None

class PurchaseItemResponse(PurchaseItemBase):
    id: int
    order_id: Optional[int] = None
    operation_id: Optional[int] = None
    
    # --- Calculated Fields (Output Only) ---
    
    # Totals
    total_exw: float = 0.0
    total_fob: float = 0.0
    fob_30_percent: float = 0.0
    fob_70_percent: float = 0.0
    
    total_payment: float = 0.0
    payment_percent: float = 0.0
    payment_exw: float = 0.0
    payment_est: float = 0.0
    payment_100_usd: float = 0.0
    
    # Cartons
    carton_quantity: int = 0
    carton_cbm: float = 0.0
    total_cbm: float = 0.0
    cbm_percent: float = 0.0
    
    # Weights
    unit_net_weight: float = 0.0
    unit_gross_weight: float = 0.0
    total_net_weight: float = 0.0
    total_gross_weight: float = 0.0
    net_weight_percent: float = 0.0
    
    # Cost Allocations
    freight_cost: float = 0.0
    freight_di: float = 0.0
    thc_cost: float = 0.0
    insurance_cost: float = 0.0
    insurance_di: float = 0.0
    customs_value: float = 0.0
    customs_value_percent: float = 0.0
    
    # Taxes
    ii_value: float = 0.0
    ipi_value: float = 0.0
    pis_value: float = 0.0
    cofins_value: float = 0.0
    siscomex_value: float = 0.0
    di_taxes_value: float = 0.0
    icms_value: float = 0.0 # Value calculated
    products_value_brl: float = 0.0
    
    # Other Costs
    handling_cost: float = 0.0
    enter_invoice: float = 0.0
    enter_invoice_percent: float = 0.0
    total_extra_cost: float = 0.0
    real_total_import_cost: float = 0.0
    
    # Final Costs
    total_import_cost: float = 0.0
    unit_import_cost: float = 0.0
    final_total_cost: float = 0.0
    unit_final_cost: float = 0.0
    
    # Market Analysis
    markup: float = 0.0
    margin_contribution: float = 0.0
    margin_contribution_percent: float = 0.0
    margin_net: float = 0.0
    margin_net_percent: float = 0.0
    margin_no_difal: float = 0.0
    margin_no_difal_percent: float = 0.0
    
    # Analytic Simulation Columns (CBM & Prejuízo - Planilha 2026)
    enter_invoice_cbm_percent: float = 0.0
    unit_import_cost_cbm: float = 0.0
    recup_impostos_cbm: float = 0.0
    mc_cbm_com_difal_percent: float = 0.0
    mc_cbm_sem_difal_percent: float = 0.0
    mc_sem_prejuizo_percent: float = 0.0
    
    # Missing Sales & Acre Fields
    pis_cofins_shopee_cost: float = 0.0
    inland_freight_cost: float = 0.0
    
    # Voltage Variants
    variants: List[PurchaseItemVariantResponse] = []
    
    model_config = ConfigDict(from_attributes=True)

# --- Purchase Order (Container) ---
class PurchaseOrderBase(BaseModel):
    name: str
    description: Optional[str] = None
    status: str = "draft"
    supplier: Optional[str] = None
    container_type: Optional[str] = "40_hc"
    exchange_rate: float = 1.0 # Override
    operation_id: Optional[int] = None

class PurchaseOrderCreate(PurchaseOrderBase):
    pass

class PurchaseOrderUpdate(BaseModel):
    name: Optional[str] = None
    status: Optional[str] = None
    exchange_rate: Optional[float] = None
    supplier: Optional[str] = None
    container_type: Optional[str] = None
    operation_id: Optional[int] = None

class PurchaseOrderResponse(PurchaseOrderBase):
    id: int
    created_at: datetime
    updated_at: datetime
    
    # Totals
    total_products_value: float = 0.0
    total_freight: float = 0.0
    total_insurance: float = 0.0
    total_cif: float = 0.0
    total_ii: float = 0.0
    total_ipi: float = 0.0
    total_pis: float = 0.0
    total_cofins: float = 0.0
    total_siscomex: float = 0.0
    total_di_taxes: float = 0.0
    total_handling: float = 0.0
    total_import_cost: float = 0.0
    final_total_cost: float = 0.0
    
    items: List[PurchaseItemResponse] = []
    
    model_config = ConfigDict(from_attributes=True)

# --- Operation Note ---
class DeleteDocumentResponse(BaseModel):
    status: str
    message: str

class SyncToSOPRequest(BaseModel):
    operation_ids: List[int]
    mode: str = "overwrite"

OperationNoteCategory = Literal[
    "geral",
    "logistica",
    "financeiro",
    "documentos",
    "urgente",
]


class OperationNoteCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    category: OperationNoteCategory = "geral"
    mentions: str = "[]"
    client_id: Optional[str] = Field(default=None, max_length=100)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("A mensagem não pode ficar vazia")
        return value

    @field_validator("mentions")
    @classmethod
    def validate_mentions(cls, value: str) -> str:
        import json

        try:
            mentions = json.loads(value)
        except (TypeError, json.JSONDecodeError) as exc:
            raise ValueError("Menções devem ser uma lista JSON") from exc
        if not isinstance(mentions, list) or len(mentions) > 20:
            raise ValueError("Menções devem ser uma lista com até 20 usuários")
        return json.dumps([str(user_id) for user_id in mentions])

class OperationNoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    operation_id: int
    author_id: str
    author_name: str
    author_avatar: Optional[str] = None
    content: str
    category: OperationNoteCategory = "geral"
    mentions: str
    created_at: datetime
    edited_at: Optional[datetime] = None
    client_id: Optional[str] = None

    @field_serializer("created_at", "edited_at")
    def serialize_dt(self, dt: Optional[datetime]) -> Optional[str]:
        if dt is None:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)
        return dt.isoformat().replace("+00:00", "Z")


class OperationNoteCountsResponse(BaseModel):
    total: int
    categories: dict[str, int]


class OperationChatRealtimeSession(BaseModel):
    ticket: str
    expires_in: int

# --- Import Operation ---
class ImportOperationBase(BaseModel):
    name: str
    description: Optional[str] = None
    invoice_number: Optional[str] = None
    incoterms: str = "FOB"
    status: str = "planning"
    container_type: Optional[str] = "40_hc"
    calculation_mode: str = "premissas"
    
    # Dispatch Fields
    dispatch_company: Optional[str] = None
    dispatch_assessor: Optional[str] = None
    dispatch_port: Optional[str] = None
    dispatch_destination: Optional[str] = None
    
    # Global Premissas
    exchange_rate: float = 1.0
    freight_value: float = 0.0
    insurance_value: float = 0.0
    thc_value: float = 0.0
    siscomex_value: float = 0.0
    extra_cost: float = 0.0

    # Financeiro Pagamentos
    financeiro_pct_primeiro: float = 100.0
    financeiro_pct_segundo: float = 0.0

    # Timeline Dates
    date_planning: Optional[datetime] = None
    date_negociacao: Optional[datetime] = None
    date_fabricacao: Optional[datetime] = None
    date_estufagem: Optional[datetime] = None
    date_embarcado: Optional[datetime] = None
    date_transporte: Optional[datetime] = None
    date_aduana: Optional[datetime] = None
    date_entregue: Optional[datetime] = None

    # Financial Dates
    date_primeiro_pagamento: Optional[datetime] = None
    date_segundo_pagamento: Optional[datetime] = None
    date_nacionalizacao: Optional[datetime] = None

    # Nationalization Costs
    freight_agent_fee: float = 0.0
    merchant_marine_tax: float = 0.0
    storage_fee: float = 0.0
    li_licensing_fee: float = 0.0
    li_emission_fee: float = 0.0
    pro_employment_fund: float = 0.0
    customs_broker_fee: float = 0.0
    national_transport_cost: float = 0.0

    # Other Costs
    lisa_reception_fee: float = 0.0
    icms_fixed_cost: float = 0.0
    inspection_fee: float = 0.0
    advisory_fee: float = 0.0

    # Dynamic Costs & Layout
    custom_costs: Optional[List[dict]] = None
    document_overrides: Optional[dict] = None

class ImportOperationCreate(ImportOperationBase):
    pass

class ImportOperationUpdate(ImportOperationBase):
    # Allow all optional
    name: Optional[str] = None
    container_type: Optional[str] = None
    calculation_mode: Optional[str] = None
    document_overrides: Optional[dict] = None
    dispatch_company: Optional[str] = None
    dispatch_assessor: Optional[str] = None
    dispatch_port: Optional[str] = None
    dispatch_destination: Optional[str] = None
    custom_costs: Optional[List[dict]] = None
    exchange_rate: Optional[float] = None
    freight_value: Optional[float] = None
    insurance_value: Optional[float] = None
    thc_value: Optional[float] = None
    siscomex_value: Optional[float] = None
    freight_agent_fee: Optional[float] = None
    merchant_marine_tax: Optional[float] = None
    storage_fee: Optional[float] = None
    li_licensing_fee: Optional[float] = None
    li_emission_fee: Optional[float] = None
    pro_employment_fund: Optional[float] = None
    customs_broker_fee: Optional[float] = None
    national_transport_cost: Optional[float] = None
    lisa_reception_fee: Optional[float] = None
    icms_fixed_cost: Optional[float] = None
    inspection_fee: Optional[float] = None
    advisory_fee: Optional[float] = None
    financeiro_pct_primeiro: Optional[float] = None
    financeiro_pct_segundo: Optional[float] = None

    # Timeline Dates
    date_planning: Optional[datetime] = None
    date_negociacao: Optional[datetime] = None
    date_fabricacao: Optional[datetime] = None
    date_estufagem: Optional[datetime] = None
    date_embarcado: Optional[datetime] = None
    date_transporte: Optional[datetime] = None
    date_aduana: Optional[datetime] = None
    date_entregue: Optional[datetime] = None

    # Financial Dates
    date_primeiro_pagamento: Optional[datetime] = None
    date_segundo_pagamento: Optional[datetime] = None
    date_nacionalizacao: Optional[datetime] = None

class ImportOperationResponse(ImportOperationBase):
    id: int
    created_at: datetime
    updated_at: datetime
    
    containers: List[PurchaseOrderResponse] = []
    items: List[PurchaseItemResponse] = []

    model_config = ConfigDict(from_attributes=True)

class OperationSubmitReviewRequest(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=2000, description="Observações do solicitante para a revisão.")


class OperationReviewDecisionRequest(BaseModel):
    decision: Literal["approve", "changes_requested", "reopen"] = Field(description="Decisão da supervisão.")
    notes: Optional[str] = Field(default=None, max_length=2000, description="Parecer técnico ou apontamento de ajustes necessários.")


# --- Simulation ---
class SimulationItem(PurchaseItemBase):
    id: Optional[int] = None # For tracking which item is which
    variants: Optional[List[PurchaseItemVariantCreate]] = None

class SimulationRequest(BaseModel):
    items: List[SimulationItem]
    operation_params: ImportOperationBase

class SimulationResponse(BaseModel):
    items: List[PurchaseItemResponse]
    total_fob: float = 0.0
    total_cbm: float = 0.0
    total_import_cost: float = 0.0
    final_total_cost: float = 0.0
    total_payment: float = 0.0
    total_freight: float = 0.0
    total_insurance: float = 0.0
    total_taxes: float = 0.0

# --- Supplier / Factory ---
class SupplierFactoryBase(BaseModel):
    company_id: Optional[int] = None
    # Geral
    name: str
    signatory_company: Optional[str] = None
    authorized_signatory: Optional[str] = None
    authorized_signatory_2: Optional[str] = None
    
    # Despachante
    shipper_name: Optional[str] = None
    shipper_address: Optional[str] = None
    shipper_contact: Optional[str] = None
    shipper_email: Optional[str] = None
    port_of_loading: Optional[str] = None
    
    # Fábrica (Manufacturer)
    factory_name: Optional[str] = None
    factory_email: Optional[str] = None
    factory_address: Optional[str] = None
    
    # Bancário
    beneficiary_name: Optional[str] = None
    beneficiary_address: Optional[str] = None
    beneficiary_account_number: Optional[str] = None
    swift_code: Optional[str] = None
    beneficiary_bank: Optional[str] = None
    beneficiary_bank_address: Optional[str] = None

class SupplierFactoryCreate(SupplierFactoryBase):
    pass

class SupplierFactoryUpdate(SupplierFactoryBase):
    name: Optional[str] = None

class SupplierFactoryResponse(SupplierFactoryBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

# --- Mold Factory ---
class MoldFactoryBase(BaseModel):
    company_id: Optional[int] = None
    # Geral
    name: str
    logo_url: Optional[str] = None
    signatory_company: Optional[str] = None
    authorized_signatory: Optional[str] = None
    authorized_signatory_2: Optional[str] = None
    
    # Seller
    seller_name: Optional[str] = None
    seller_address: Optional[str] = None
    seller_phone: Optional[str] = None
    port_of_loading: Optional[str] = None
    
    # Bancário
    beneficiary_name: Optional[str] = None
    beneficiary_account: Optional[str] = None
    beneficiary_address: Optional[str] = None
    swift_code: Optional[str] = None
    beneficiary_bank: Optional[str] = None
    beneficiary_bank_address: Optional[str] = None
    bank_code: Optional[str] = None
    branch_code: Optional[str] = None

class MoldFactoryCreate(MoldFactoryBase):
    pass

class MoldFactoryUpdate(MoldFactoryBase):
    name: Optional[str] = None

class MoldFactoryResponse(MoldFactoryBase):
    id: int

    model_config = ConfigDict(from_attributes=True)
