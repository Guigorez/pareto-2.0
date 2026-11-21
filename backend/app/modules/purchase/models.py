from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import Column, Index, JSON, Numeric, Text, UniqueConstraint
from sqlmodel import Field, Relationship, SQLModel

from app.core.time import utcnow


# --- Premissas / Tax Rules ---
class NcmTaxBase(SQLModel):
    company_id: int = Field(default=1, foreign_key="companies.id", index=True)
    ncm_code: str = Field(index=True)
    ii_rate: float = Field(default=0.0, description="% II")
    ipi_rate: float = Field(default=0.0, description="% IPI")
    pis_rate: float = Field(default=0.0, description="% PIS")
    cofins_rate: float = Field(default=0.0, description="% COFINS")
    icms_rate: float = Field(default=0.0, description="% ICMS")
    description: Optional[str] = None

class NcmTax(NcmTaxBase, table=True):
    __tablename__ = "purchase_ncm_tax"
    __table_args__ = (
        UniqueConstraint("company_id", "ncm_code", name="uq_purchase_ncm_tax_company_ncm"),
    )
    id: Optional[int] = Field(default=None, primary_key=True)

# --- Import Costs (Fixed Costs - Premissas Table) ---
class ImportCostBase(SQLModel):
    name: str = Field(unique=True, description="Item name from spreadsheet, e.g. Frete Marítimo")
    value: float = Field(default=0.0, description="Cost value or rate")
    is_percentage: bool = Field(default=False, description="Is it % or fixed BRL/USD?")
    currency: str = Field(default="BRL", description="Currency of the cost")
    description: Optional[str] = None

class ImportCost(ImportCostBase, table=True):
    __tablename__ = "purchase_import_cost"
    id: Optional[int] = Field(default=None, primary_key=True)

# --- Siscomex Fee Scale ---
class SiscomexTax(SQLModel, table=True):
    __tablename__ = "purchase_siscomex_tax"
    num_ncms: int = Field(primary_key=True, description="Number of unique NCMs in DI")
    value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Siscomex Fee in BRL")

# --- Import Operation (The Macro - "Pasta" or "Processo") ---
class ImportOperationBase(SQLModel):
    name: str = Field(description="Name of the operation, e.g. Operação Verão 2024")
    company_id: int = Field(default=1, index=True)
    description: Optional[str] = None
    invoice_number: Optional[str] = Field(default=None, description="Invoice Number")
    incoterms: str = Field(default="FOB", description="Incoterms 2020")
    container_type: Optional[str] = Field(default="40_hc", description="Type of container: 20_dry, 40_hc, lcl, etc.")
    status: str = Field(default="planning", description="planning, active, completed, archived")
    calculation_mode: str = Field(default="premissas", description="premissas or preco_definitivo")
    extra_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Custo Extra Global (BRL)")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

    # Dispatch Fields
    dispatch_company: Optional[str] = Field(default=None, description="Despacho - Empresa")
    dispatch_assessor: Optional[str] = Field(default=None, description="Despacho - Acessor")
    dispatch_port: Optional[str] = Field(default=None, description="Despacho - Porto")
    dispatch_destination: Optional[str] = Field(default=None, description="Despacho - Destino Final")

    # --- Global Premissas (Inherited by Containers) ---
    exchange_rate: float = Field(default=1.0, description="Dólar Compras / USD to BRL")
    
    # Import Costs (Global)
    freight_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Frete Marítimo Global (USD)")
    insurance_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Seguro Internacional Global")
    thc_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Capatazia / THC Global")
    siscomex_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Taxa Siscomex Global") # Can be override or calced

    # Nationalization Costs
    freight_agent_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Agente de Carga")
    merchant_marine_tax: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Marinha Mercante")
    storage_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Armazenagem")
    li_licensing_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Anuência L.I.")
    li_emission_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Taxa Emissão L.I.")
    pro_employment_fund: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Fundo pró-emprego")
    customs_broker_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Despacho Aduaneiro")
    other_customs_expenses: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Outras Despesas Aduaneiras (R$)")
    national_transport_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Transporte Nacional")

    # Other Costs
    lisa_reception_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Recebimento Lisa")
    icms_fixed_cost: float = Field(default=0.0, description="ICMS (%) - Global rate for the operation")
    inspection_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Inspeção (USD)")
    advisory_fee: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Assessoria")
    prejuizo_estimado: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Prejuízo Estimado (Premissas F31)")
    cbm_base: float = Field(default=0.0, description="CBM Base (Premissas F30 - Volume base do container para rateio CBM)")

    # Financeiro Tab
    financeiro_pct_primeiro: float = Field(default=100.0, description="Percentage of PI for First Payment")
    financeiro_pct_segundo: float = Field(default=0.0, description="Percentage of PI for Second Payment")

    # Timeline Dates
    date_planning: Optional[datetime] = Field(default=None, description="Date for Planning phase")
    date_negociacao: Optional[datetime] = Field(default=None, description="Date for Negociação phase")
    date_fabricacao: Optional[datetime] = Field(default=None, description="Date for Fabricação phase")
    date_estufagem: Optional[datetime] = Field(default=None, description="Date for Estufagem phase")
    date_embarcado: Optional[datetime] = Field(default=None, description="Date for Embarcado phase")
    date_transporte: Optional[datetime] = Field(default=None, description="Date for Transporte phase")
    date_aduana: Optional[datetime] = Field(default=None, description="Date for Aduana phase")
    date_entregue: Optional[datetime] = Field(default=None, description="Date for Entregue phase")

    # Financial Dates
    date_primeiro_pagamento: Optional[datetime] = Field(default=None, description="Date for First Payment")
    date_segundo_pagamento: Optional[datetime] = Field(default=None, description="Date for Second Payment")
    date_nacionalizacao: Optional[datetime] = Field(default=None, description="Date for Nacionalização")

    # Dynamic Cost Layout & Custom Items
    custom_costs: Optional[List[dict]] = Field(default=None, sa_column=Column(JSON), description="Dynamic cost items list")
    document_overrides: Optional[dict] = Field(default=None, sa_column=Column(JSON), description="Document & Proforma invoice overrides")

    # Formal Approval Lifecycle (Procurement Governance)
    approval_status: str = Field(default="draft", max_length=32, description="draft, in_review, approved, changes_requested")
    submitted_by: Optional[str] = Field(default=None, max_length=64, index=True)
    submitted_at: Optional[datetime] = Field(default=None)
    submission_notes: Optional[str] = Field(default=None, sa_column=Column(Text))
    reviewed_by: Optional[str] = Field(default=None, max_length=64, index=True)
    reviewed_at: Optional[datetime] = Field(default=None)
    review_decision: Optional[str] = Field(default=None, max_length=32)
    review_notes: Optional[str] = Field(default=None, sa_column=Column(Text))
    approved_total_fob: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    approved_total_cif: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    approved_total_landed_cost: Optional[float] = Field(default=None, sa_type=Numeric(14, 2, asdecimal=False))
    approved_exchange_rate: Optional[float] = Field(default=None)


class ImportOperation(ImportOperationBase, table=True):
    __tablename__ = "purchase_import_operation"
    id: Optional[int] = Field(default=None, primary_key=True)
    
    containers: List["PurchaseOrder"] = Relationship(back_populates="operation")
    items: List["PurchaseItem"] = Relationship(back_populates="operation")

# --- Purchase Container (The Micro - "Runchen HC") ---
# Renaming conceptually to Container, but keeping table PurchaseOrder for now.
class PurchaseOrderBase(SQLModel):
    name: str = Field(description="Container Name/ID, e.g. IMP-2024-X89")
    description: Optional[str] = None
    status: str = Field(default="negociacao", description="negociacao, fabricacao, estufagem, embarcado, transporte, aduana, entregue")
    supplier: Optional[str] = Field(default=None, description="Main Supplier")
    container_type: Optional[str] = Field(default="40_hc", description="Type of container: 20_dry, 40_hc, lcl, etc.")
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
    
    # Currency & Exchange Rate (Can override Operation)
    exchange_rate: float = Field(default=1.0, description="USD directly to BRL")
    
    # operation_id moved to table class to avoid metadata issues

    # Totals (Calculated waterfall)
    total_products_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL FOB")
    total_freight: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Frete")
    total_insurance: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Seguro")
    total_cif: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total CIF")
    total_ii: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total II")
    total_ipi: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total IPI")
    total_pis: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total PIS")
    total_cofins: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total COFINS")
    total_siscomex: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total SISCOMEX")
    total_di_taxes: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Taxes DI")
    total_handling: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Customs Handling")
    total_import_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Total Import Cost")
    final_total_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Final Total Cost")

class PurchaseOrder(PurchaseOrderBase, table=True):
    __tablename__ = "purchase_order"
    __table_args__ = (
        Index("ix_purchase_order_company_operation", "company_id", "operation_id"),
    )
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    operation_id: Optional[int] = Field(default=None, foreign_key="purchase_import_operation.id", index=True)
    
    operation: Optional[ImportOperation] = Relationship(back_populates="containers")
    items: List["PurchaseItem"] = Relationship(back_populates="order")

# --- Purchase Item (Product Line) ---
class PurchaseItemBase(SQLModel):
    # Basic Info
    company_id: int = Field(default=1, index=True)
    product_name: str = Field(description="PRODUCT")
    product_code: Optional[str] = Field(default=None, index=True, description="PRODUCT CODE")
    product_sku: Optional[str] = Field(default=None, index=True, description="SKU")
    photo_url: Optional[str] = Field(default=None, description="PHOTO")
    ncm_code: str = Field(description="NCM")
    description: Optional[str] = Field(default=None, description="DESCRIPTION")
    supplier: Optional[str] = Field(default=None, description="EXPORTER") # Moved from Order level to Item level per user req
    exporter: Optional[str] = Field(default=None, description="EXPORTER (Alternative Name)")
    mold_supplier: Optional[str] = Field(default=None, description="MOLD SUPPLIER")
    products_value_brl: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PRODUCTS VALUE (BRL)")
    
    # Spare Parts Logic
    is_spare_part: bool = Field(default=False, description="Is this a spare part bundle?")
    spare_parts_json: Optional[str] = Field(default=None, description="JSON string array of spare parts")
    
    # Quantities & Unit Prices
    quantity: int = Field(description="QTT")
    unit_exw: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="UNIT EXW")
    unit_fob: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="UNIT FOB")
    quantity_per_carton: int = Field(default=1, description="QTT /CTN")
    
    # Dimensions (Carton)
    carton_quantity: int = Field(default=0, description="CTN QTT")
    carton_length: float = Field(default=0.0, description="CTN L")
    carton_width: float = Field(default=0.0, description="CTN W")
    carton_height: float = Field(default=0.0, description="CTN H")
    carton_cbm: float = Field(default=0.0, description="CTN CBM")
    carton_net_weight: float = Field(default=0.0, description="CTN N.W.")
    carton_gross_weight: float = Field(default=0.0, description="CTN G.W.")
    
    # Calculated Totals (Row Totals)
    total_exw: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL EXW")
    total_fob: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL FOB")
    
    # Payment Terms (New Fields)
    fob_30_percent: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="30% TTL FOB") 
    fob_70_percent: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="70% TTL FOB")
    payment_exw: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PYMT EXW")
    payment_est: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PYMT EST")
    payment_100_usd: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PYMT 100% USD")
    total_payment: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL PYMT")
    payment_percent: float = Field(default=0.0, description="% PYMT")

    # Allocation Metrics
    total_cbm: float = Field(default=0.0, description="TTL CBM")
    cbm_percent: float = Field(default=0.0, description="% CBM /TTL")
    
    unit_net_weight: float = Field(default=0.0, description="UNIT N.W.")
    unit_gross_weight: float = Field(default=0.0, description="UNIT G.W.")
    total_net_weight: float = Field(default=0.0, description="TTL N.W.")
    total_gross_weight: float = Field(default=0.0, description="TTL G.W.")
    net_weight_percent: float = Field(default=0.0, description="% TTL N.W.")
    
    # Costs Structure (Waterfall)
    freight_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="FREIGHT")
    freight_di: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="FREIGHT DI")
    thc_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="THC")
    insurance_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="INSURANCE")
    insurance_di: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="INSURANCE DI")
    
    customs_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="CUSTOM VALUE (CIF)")
    customs_value_percent: float = Field(default=0.0, description="% CSTM VALUE")
    
    # Taxes
    ii_tax_rate: float = Field(default=0.0, description="% II")
    ii_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="II")
    ipi_tax_rate: float = Field(default=0.0, description="% IPI")
    ipi_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="IPI")
    pis_tax_rate: float = Field(default=0.0, description="% PIS")
    pis_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PIS")
    cofins_tax_rate: float = Field(default=0.0, description="% COFINS")
    cofins_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="COFINS")
    
    siscomex_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="SISCOMEX")
    di_taxes_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="DI TAXES")
    icms_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="ICMS")
    icms_rate: float = Field(default=0.0, description="% ICMS Rate")
    
    # Other Costs
    handling_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="BRAZIL MAN / Handling")
    enter_invoice: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="ENTER INVOICE") # New
    enter_invoice_percent: float = Field(default=0.0, description="% ENTER INVOICE") # New
    coaching_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="COACHING") # New

    total_import_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL IMPORT COST")
    inland_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="INLAND COST")
    fca_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="FCA COST") # New
    extra_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="EXTRA COST")
    total_extra_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="TTL EXTRA COST") # New
    real_total_import_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="REAL TTL IMPORT COST") # New

    final_total_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="FINAL TTL COST")
    unit_import_cost: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="UNIT COST IMPORT")
    unit_final_cost: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="UNIT COST FINAL")
    
    # Market Analysis / Viability
    sale_price: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="SALE PRICE")
    market_price_comp: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="ML PRICE (COMP.)")
    our_price: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="OUR PRICE") # New
    
    # Links
    ml_link_1: Optional[str] = Field(default=None, description="ML LINK 1")
    ml_link_2: Optional[str] = Field(default=None, description="ML LINK 2")
    ml_link_3: Optional[str] = Field(default=None, description="ML LINK 3")

    # Profitability Metrics (New)
    difal_venda_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="DIFAL VENDA")
    icms_venda_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="ICMS VENDA")
    pis_cofins_venda_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PIS/COFINS VENDA")
    shopee_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="C.SHOPEE")
    shopee_fixed_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="FIXO SHOPEE")
    shopee_coupon_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="CUPOM SHOPEE")
    other_sales_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="OUTROS")
    
    markup: float = Field(default=0.0, description="MARKUP")
    margin_contribution: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC")
    margin_contribution_percent: float = Field(default=0.0, description="% MC")
    
    icms_acre_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="ICMS ACRE")
    pis_cofins_acre_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PIS/COFINS ACRE")
    pis_cofins_shopee_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="PIS/COFINS Venda Shopee")
    inland_freight_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Frete Interno (Venda?)") # Duplicate?
    ipi_acre_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="IPI ACRE")
    
    margin_net: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC NETO")
    margin_net_percent: float = Field(default=0.0, description="% MC NETO")
    difal_cost: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="DIFAL")
    margin_no_difal: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC Sem Difal")
    margin_no_difal_percent: float = Field(default=0.0, description="MC % sem Difal")

    # Analytic Simulation Columns (CBM & Prejuízo - Planilha 2026)
    enter_invoice_cbm_percent: float = Field(default=0.0, description="% Nota de Entrada por CBM")
    unit_import_cost_cbm: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="Custo Unitário de Importação por CBM (R$)")
    recup_impostos_cbm: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Recuperação de Impostos no cenário CBM (R$)")
    mc_cbm_com_difal_percent: float = Field(default=0.0, description="MC % CBM Com Difal")
    mc_cbm_sem_difal_percent: float = Field(default=0.0, description="MC % CBM Sem Difal")
    mc_sem_prejuizo_percent: float = Field(default=0.0, description="MC % Sem Prejuízo")
    # Multichannel Marketplace Simulation & Metrics
    channel_metrics: Optional[Dict[str, Any]] = Field(default=None, sa_column=Column(JSON), description="Métricas de venda por canal (Shopee, ML, Amazon, Magalu, Ponderado)")

    # order_id moved to table class

    # Voltage Variant System
    voltage_mode: str = Field(default="single", description="single or dual")
    voltage: Optional[str] = Field(default=None, description="127V, 220V, BIVOLT (for single mode)")
    sku_127v: Optional[str] = Field(default=None, description="SKU 127V")
    sku_220v: Optional[str] = Field(default=None, description="SKU 220V")
    sku_bivolt: Optional[str] = Field(default=None, description="SKU BIVOLT")
    is_catalog_deleted: bool = Field(default=False, description="Whether product was deleted from catalog")

class PurchaseItem(PurchaseItemBase, table=True):
    __tablename__ = "purchase_item"
    __table_args__ = (
        Index("ix_purchase_item_company_order", "company_id", "order_id"),
        Index("ix_purchase_item_company_sku", "company_id", "product_sku"),
    )
    id: Optional[int] = Field(default=None, primary_key=True)
    order_id: Optional[int] = Field(default=None, foreign_key="purchase_order.id", index=True)
    operation_id: Optional[int] = Field(default=None, foreign_key="purchase_import_operation.id", index=True)
    
    order: Optional[PurchaseOrder] = Relationship(back_populates="items")
    operation: Optional[ImportOperation] = Relationship(back_populates="items")
    variants: List["PurchaseItemVariant"] = Relationship(back_populates="item")


# --- Purchase Item Voltage Variant ---
class PurchaseItemVariantBase(SQLModel):
    voltage: str = Field(description="127V, 220V")
    quantity: int = Field(default=0, description="Quantity for this voltage")
    fob_unit_price: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="FOB unit price (USD)")
    selling_price: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="Selling price (BRL)")
    sku: Optional[str] = Field(default=None, index=True, description="Inventory SKU for this voltage variant")

class PurchaseItemVariant(PurchaseItemVariantBase, table=True):
    __tablename__ = "purchase_item_variant"
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(foreign_key="companies.id", index=True)
    item_id: Optional[int] = Field(default=None, foreign_key="purchase_item.id", index=True)
    
    # Calculated Fields for Variant
    unit_import_cost: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="Unit Import Cost (BRL)")
    unit_final_cost: float = Field(default=0.0, sa_type=Numeric(14, 4, asdecimal=False), description="Unit Final Cost (BRL)")
    
    margin_contribution: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC")
    margin_contribution_percent: float = Field(default=0.0, description="% MC")
    margin_net: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC NETO")
    margin_net_percent: float = Field(default=0.0, description="% MC NETO")
    margin_no_difal: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description="MC sem Difal")
    margin_no_difal_percent: float = Field(default=0.0, description="% MC sem Difal")
    
    item: Optional[PurchaseItem] = Relationship(back_populates="variants")


# Update ImportOperation to have containers relationship if not already there
# Wait, ImportOperation is defined earlier. I need to make sure I don't break order.
# I will check where ImportOperation is defined.
# It was defined around line 72.
# I should update ImportOperation there.
# But I can't do two separate file edits in one ReplaceChunk if they are far apart.
# I'll first update PurchaseOrder here.


# --- Definitive Cost (Manual input of real paid values) ---
class OperationDefinitiveCost(SQLModel, table=True):
    __tablename__ = 'purchase_definitive_cost'
    id: Optional[int] = Field(default=None, primary_key=True)
    operation_id: int = Field(foreign_key="purchase_import_operation.id", unique=True)
    ii_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='II')
    ipi_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='IPI')
    pis_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='PIS')
    cofins_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='COFINS')
    siscomex_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='TAXA SISCOMEX')
    icms_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='ICMS')
    afrmm_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='AFRMM')
    armazenagem_dtc: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Armazenagem DTC')
    armazenagem_clif: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Armazenagem CLIF')
    transporte_dtc: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='TRANSPORTE DTC')
    scanner_ioa: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='SCANNER IOA')
    honorarios_despacho: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Honorarios Desp.')
    emissao_li: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='EMISSAO LI')
    taxa_li: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='TAXA LI')
    sda_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='S.D.A')
    transporte_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='TRANSPORTE')
    tarifas_bancarias: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='TARIFAS BANCARIAS')
    inmetro_name: Optional[str] = Field(default=None, description='INMETRO entity name')
    inmetro_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='INMETRO value')
    recebimento_lisa: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Recebimento Lisa')
    inspecao_qima: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Inspecao QIMA')
    produtos_pi: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Produtos PI')
    produtos_mold: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Produtos Mold')
    frete_gnh_value: float = Field(default=0.0, sa_type=Numeric(14, 2, asdecimal=False), description='Frete GNH')
    dynamic_costs: dict = Field(default_factory=dict, sa_column=Column(JSON))


# --- Operation Document (File Attachments) ---
class OperationDocument(SQLModel, table=True):
    __tablename__ = 'purchase_operation_document'
    id: Optional[int] = Field(default=None, primary_key=True)
    operation_id: int = Field(foreign_key="purchase_import_operation.id", index=True)
    doc_type: str = Field(description='ci, pl, bl')
    file_name: str = Field(description='Original file name')
    file_url: str = Field(description='URL to access file')
    uploaded_at: datetime = Field(default_factory=utcnow)

# --- Operation Notes (Comments/Mentions) ---
class OperationNote(SQLModel, table=True):
    __tablename__ = "purchase_operation_notes"
    id: Optional[int] = Field(default=None, primary_key=True)
    operation_id: int = Field(foreign_key="purchase_import_operation.id", index=True)
    author_id: str = Field(description="User ID from BetterAuth")
    author_name: str = Field(description="User display name (denormalized)")
    content: str = Field(sa_type=Text, description="Note body text")
    category: str = Field(default="geral", max_length=20, index=True)
    mentions: str = Field(default="[]", sa_type=Text, description="JSON array of mentioned user IDs")
    created_at: datetime = Field(default_factory=utcnow)
    edited_at: Optional[datetime] = Field(default=None)
    client_id: Optional[str] = Field(default=None, index=True, max_length=100, description="Client idempotency key")
    __table_args__ = (
        UniqueConstraint(
            "operation_id",
            "author_id",
            "client_id",
            name="uq_purchase_operation_notes_op_author_client",
        ),
    )

# --- Supplier / Factory ---
class SupplierFactoryBase(SQLModel):
    company_id: int = Field(default=1, index=True)
    # Geral
    name: str = Field(description="Name (Alias/General)")
    signatory_company: Optional[str] = Field(default=None, description="Signatory Company")
    authorized_signatory: Optional[str] = Field(default=None, description="Name of Authorized Signatory")
    authorized_signatory_2: Optional[str] = Field(default=None, description="Name of Authorized Signatory 2")
    
    # Despachante
    shipper_name: Optional[str] = Field(default=None, description="Shipper")
    shipper_address: Optional[str] = Field(default=None, description="ADD (Shipper Address)")
    shipper_contact: Optional[str] = Field(default=None, description="Contact")
    shipper_email: Optional[str] = Field(default=None, description="Mail")
    port_of_loading: Optional[str] = Field(default=None, description="Port of Loading")
    
    # Fábrica (Manufacturer)
    factory_name: Optional[str] = Field(default=None, description="Name (Manufacturer)")
    factory_email: Optional[str] = Field(default=None, description="Email (Manufacturer)")
    factory_address: Optional[str] = Field(default=None, description="Address (Manufacturer)")
    
    # Bancário
    beneficiary_name: Optional[str] = Field(default=None, description="Beneficiary Name")
    beneficiary_address: Optional[str] = Field(default=None, description="Beneficiary Address")
    beneficiary_account_number: Optional[str] = Field(default=None, description="Beneficiary Account Number")
    swift_code: Optional[str] = Field(default=None, description="Swift Code")
    beneficiary_bank: Optional[str] = Field(default=None, description="Beneficiary Bank")
    beneficiary_bank_address: Optional[str] = Field(default=None, description="Beneficiary Bank Address")

# --- Mold Factory ---
class MoldFactoryBase(SQLModel):
    company_id: int = Field(default=1, index=True)
    # Geral
    name: str = Field(description="Name (Alias/General)")
    logo_url: Optional[str] = Field(default=None, description="Mold Factory Logo/Selo URL")
    signatory_company: Optional[str] = Field(default=None, description="Mold Signatory Company")
    authorized_signatory: Optional[str] = Field(default=None, description="Mold Name of Authorized Signatory")
    authorized_signatory_2: Optional[str] = Field(default=None, description="Mold Name of Authorized Signatory 2")
    
    # Seller
    seller_name: Optional[str] = Field(default=None, description="Mold Seller")
    seller_address: Optional[str] = Field(default=None, description="Mold Seller Address")
    seller_phone: Optional[str] = Field(default=None, description="Mold Seller Tel/Mobile")
    port_of_loading: Optional[str] = Field(default=None, description="Port of Loading")
    
    # Bancário
    beneficiary_name: Optional[str] = Field(default=None, description="Mold Beneficiary Name")
    beneficiary_account: Optional[str] = Field(default=None, description="Mold Beneficiary Account No.")
    beneficiary_address: Optional[str] = Field(default=None, description="Mold Beneficiary Address")
    swift_code: Optional[str] = Field(default=None, description="Mold Swift Code")
    beneficiary_bank: Optional[str] = Field(default=None, description="Mold Beneficiary Bank")
    beneficiary_bank_address: Optional[str] = Field(default=None, description="Mold Beneficiary Bank's Address")
    bank_code: Optional[str] = Field(default=None, description="Mold Bank Code")
    branch_code: Optional[str] = Field(default=None, description="Mold Branch Code")

class MoldFactory(MoldFactoryBase, table=True):
    __tablename__ = "mold_factory"
    id: Optional[int] = Field(default=None, primary_key=True)

class SupplierFactory(SupplierFactoryBase, table=True):
    __tablename__ = "purchase_supplier_factory"
    id: Optional[int] = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)

# --- Reciclagem de Etiquetas (Generated Labels History) ---
class GeneratedLabel(SQLModel, table=True):
    __tablename__ = "purchase_generated_labels"
    id: Optional[int] = Field(default=None, primary_key=True)
    company_id: int = Field(default=1, index=True)
    order_id: str = Field(index=True, description="Marketplace Order ID")
    generated_date: datetime = Field(default_factory=utcnow, index=True, description="Date when the label was processed")
