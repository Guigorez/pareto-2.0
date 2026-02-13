
from typing import Optional, List
from datetime import datetime
from sqlmodel import SQLModel, Field, Relationship

# --- Premissas / Tax Rules ---
class NcmTaxBase(SQLModel):
    ncm_code: str = Field(index=True, unique=True)
    ii_rate: float = Field(default=0.0, description="% II")
    ipi_rate: float = Field(default=0.0, description="% IPI")
    pis_rate: float = Field(default=0.0, description="% PIS")
    cofins_rate: float = Field(default=0.0, description="% COFINS")
    icms_rate: float = Field(default=0.0, description="% ICMS")
    description: Optional[str] = None

class NcmTax(NcmTaxBase, table=True):
    __tablename__ = "purchase_ncm_tax"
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
    value: float = Field(default=0.0, description="Total Siscomex Fee in BRL")

# --- Purchase Order (Container/Simulation - Runchen HC) ---
class PurchaseOrderBase(SQLModel):
    name: str = Field(description="Name of the simulation or order, e.g. Runchen HC")
    description: Optional[str] = None
    status: str = Field(default="draft", description="draft, confirmed, shipped, arrived")
    supplier: Optional[str] = Field(default=None, description="EXPORTER column")
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    
    # Currency & Exchange Rate (Premissas Dólar Compras)
    exchange_rate: float = Field(default=1.0, description="USD directly to BRL")
    
    # Totals (Calculated waterfall)
    total_products_value: float = Field(default=0.0, description="TTL FOB / PRODUCTS VALUE")
    total_freight: float = Field(default=0.0, description="Frete Marítimo")
    total_insurance: float = Field(default=0.0, description="Seguro Internacional")
    total_cif: float = Field(default=0.0, description="CUSTOM VALUE")
    total_ii: float = Field(default=0.0, description="II")
    total_ipi: float = Field(default=0.0, description="IPI")
    total_pis: float = Field(default=0.0, description="PIS")
    total_cofins: float = Field(default=0.0, description="COFINS")
    total_siscomex: float = Field(default=0.0, description="SISCOMEX")
    total_di_taxes: float = Field(default=0.0, description="DI TAXES")
    total_handling: float = Field(default=0.0, description="Despesas Aduaneras/Handling")
    total_import_cost: float = Field(default=0.0, description="TTL IMPORT COST")
    final_total_cost: float = Field(default=0.0, description="FINAL TTL COST")

class PurchaseOrder(PurchaseOrderBase, table=True):
    __tablename__ = "purchase_order"
    id: Optional[int] = Field(default=None, primary_key=True)
    
    items: List["PurchaseItem"] = Relationship(back_populates="order")

# --- Purchase Item (Product Line - Runchen HC Rows) ---
class PurchaseItemBase(SQLModel):
    # Basic Info
    product_name: str = Field(description="PRODUCT")
    photo_url: Optional[str] = Field(default=None, description="PHOTO")
    ncm_code: str = Field(description="NCM")
    description: Optional[str] = Field(default=None, description="DESCRIPTION")
    
    # Quantities & Unit Prices
    quantity: int = Field(description="QTT")
    unit_exw: float = Field(default=0.0, description="UNIT EXW")
    unit_fob: float = Field(default=0.0, description="UNIT FOB")
    quantity_per_carton: int = Field(default=1, description="QTT /CTN")
    
    # Dimensions (Carton)
    carton_quantity: int = Field(default=0, description="CTN QTT")
    carton_length: float = Field(default=0.0, description="CTN L")
    carton_width: float = Field(default=0.0, description="CTN W")
    carton_height: float = Field(default=0.0, description="CTN H")
    carton_cbm: float = Field(default=0.0, description="CTN CBM")
    carton_net_weight: float = Field(default=0.0, description="CTN N.W.")
    carton_gross_weight: float = Field(default=0.0, description="CTN G.W.")
    
    # Calculated Totals (FOB, CBM, Weight)
    total_exw: float = Field(default=0.0, description="TTL EXW")
    total_fob: float = Field(default=0.0, description="TTL FOB")
    fob_30_percent: float = Field(default=0.0, description="30% TTL FOB") # Payment terms
    fob_70_percent: float = Field(default=0.0, description="70% TTL FOB") # Payment terms
    
    total_cbm: float = Field(default=0.0, description="TTL CBM")
    cbm_percent: float = Field(default=0.0, description="% CBM /TTL") # Allocation of container volume
    
    unit_net_weight: float = Field(default=0.0, description="UNIT N.W.")
    unit_gross_weight: float = Field(default=0.0, description="UNIT G.W.")
    total_net_weight: float = Field(default=0.0, description="TTL N.W.")
    total_gross_weight: float = Field(default=0.0, description="TTL G.W.")
    net_weight_percent: float = Field(default=0.0, description="% TTL N.W.") # Allocation of container weight
    
    # Costs Structure (Waterfall) - Per Item Allocation
    freight_cost: float = Field(default=0.0, description="FREIGHT")
    freight_di: float = Field(default=0.0, description="FREIGHT DI")
    thc_cost: float = Field(default=0.0, description="THC")
    insurance_cost: float = Field(default=0.0, description="INSURANCE")
    insurance_di: float = Field(default=0.0, description="INSURANCE DI")
    customs_value: float = Field(default=0.0, description="CUSTOM VALUE") # CIF
    customs_value_percent: float = Field(default=0.0, description="% CSTM VALUE")
    
    # Taxes (Calculated based on NCM)
    ii_tax_rate: float = Field(default=0.0, description="% II")
    ii_value: float = Field(default=0.0, description="II")
    ipi_tax_rate: float = Field(default=0.0, description="% IPI")
    ipi_value: float = Field(default=0.0, description="IPI")
    pis_tax_rate: float = Field(default=0.0, description="% PIS")
    pis_value: float = Field(default=0.0, description="PIS")
    cofins_tax_rate: float = Field(default=0.0, description="% COFINS")
    cofins_value: float = Field(default=0.0, description="COFINS")
    
    siscomex_value: float = Field(default=0.0, description="SISCOMEX")
    di_taxes_value: float = Field(default=0.0, description="DI TAXES")
    icms_value: float = Field(default=0.0, description="ICMS")
    icms_rate: float = Field(default=0.0, description="% ENTER INVOICE / ICMS Rate")

    # Additional Costs
    handling_cost: float = Field(default=0.0, description="Despesas Aduaneiras / BRAZIL MAN")
    inland_cost: float = Field(default=0.0, description="INLAND COST")
    extra_cost: float = Field(default=0.0, description="EXTRA COST")
    
    # Final Costs
    total_import_cost: float = Field(default=0.0, description="TTL IMPORT COST")
    unit_import_cost: float = Field(default=0.0, description="UNIT COST IMPORT")
    final_total_cost: float = Field(default=0.0, description="FINAL TTL COST")
    unit_final_cost: float = Field(default=0.0, description="UNIT COST FINAL")
    
    # Market Analysis / Viability
    sale_price: float = Field(default=0.0, description="SALE PRICE") # VIABILITY column
    market_price_comp: float = Field(default=0.0, description="ML PRICE (COMP.)")
    margin_contribution: float = Field(default=0.0, description="MC")
    margin_net: float = Field(default=0.0, description="MC NETO")
    markup: float = Field(default=0.0, description="MARKUP")
    
    # Links
    ml_link_1: Optional[str] = Field(default=None, description="ML LINK 1")
    ml_link_2: Optional[str] = Field(default=None, description="ML LINK 2")
    ml_link_3: Optional[str] = Field(default=None, description="ML LINK 3")

    order_id: Optional[int] = Field(default=None, foreign_key="purchase_order.id")

class PurchaseItem(PurchaseItemBase, table=True):
    __tablename__ = "purchase_item"
    id: Optional[int] = Field(default=None, primary_key=True)
    
    order: Optional[PurchaseOrder] = Relationship(back_populates="items")
