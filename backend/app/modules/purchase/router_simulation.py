from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase.access import require_procurement_capability
from app.modules.purchase.schemas import SimulationRequest, SimulationResponse, PurchaseItemResponse
from app.modules.config.models import AppConfig
from app.modules.purchase.math_logic import calculate_operation_math
from app.modules.purchase.models import NcmTax

router = APIRouter()

class SimItem:
    def __init__(self, **kwargs):
        # Default all expected fields to 0 or appropriate defaults
        self.total_cbm = 0.0
        self.total_fob = 0.0
        self.carton_cbm = 0.0
        self.carton_quantity = 0
        self.total_net_weight = 0.0
        self.total_gross_weight = 0.0
        self.unit_net_weight = 0.0
        self.unit_gross_weight = 0.0
        self.customs_value = 0.0
        self.total_import_cost = 0.0
        self.final_total_cost = 0.0
        self.enter_invoice = 0.0
        self.sale_price = 0.0
        self.unit_import_cost = 0.0
        self.unit_final_cost = 0.0
        self.real_total_import_cost = 0.0
        self.total_extra_cost = 0.0
        
        for k, v in kwargs.items():
            setattr(self, k, v)

class SimOp:
    def __init__(self, **kwargs):
        for k, v in kwargs.items():
            setattr(self, k, v)

@router.post("/simulate", response_model=SimulationResponse)
async def simulate_purchase(
    request: Request,
    sim_data: SimulationRequest,
    db: AsyncSession = Depends(get_async_session)
):
    await require_procurement_capability(request, db, "procurement.simulate")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")

    # Fetch global configs
    configs_res = await db.execute(select(AppConfig))
    configs = {c.key: c.value for c in configs_res.scalars().all()}

    # Prepare OP
    op_params = sim_data.operation_params.model_dump()
    op = SimOp(**op_params)
    usd_rate = op.exchange_rate if getattr(op, "exchange_rate", 0) > 0 else 1.0

    # Prepare Items and batch-fetch NCM rates
    prepared_items = [(p_item, p_item.model_dump()) for p_item in sim_data.items]
    ncm_codes = {
        data["ncm_code"]
        for _p_item, data in prepared_items
        if data.get("ncm_code")
    }
    ncm_by_code = {}
    if ncm_codes:
        ncm_res = await db.execute(
            select(NcmTax).where(
                NcmTax.company_id == company["id"],
                NcmTax.ncm_code.in_(ncm_codes),
            )
        )
        for ncm in ncm_res.scalars().all():
            ncm_by_code.setdefault(ncm.ncm_code, ncm)

    sim_items = []
    for p_item, data in prepared_items:
        # Add necessary defaults for math logic if missing
        if "id" not in data or data["id"] is None:
            data["id"] = id(data) # fake ID for item_shares logic

        # Fetch NCM rates from the batch map if present and rates are 0
        if data.get("ncm_code"):
            ncm_tax = ncm_by_code.get(data["ncm_code"])
            if ncm_tax:
                if not data.get("ii_tax_rate"): data["ii_tax_rate"] = ncm_tax.ii_rate or 0.0
                if not data.get("ipi_tax_rate"): data["ipi_tax_rate"] = ncm_tax.ipi_rate or 0.0
                if not data.get("pis_tax_rate"): data["pis_tax_rate"] = ncm_tax.pis_rate or 0.0
                if not data.get("cofins_tax_rate"): data["cofins_tax_rate"] = ncm_tax.cofins_rate or 0.0
                if not data.get("icms_rate"): data["icms_rate"] = ncm_tax.icms_rate or 0.0

        sim_items.append(SimItem(**data))

    # Run core calculation!
    calculate_operation_math(sim_items, op, configs, usd_rate)

    # Convert back to Response schema
    response_items = []
    total_fob = 0.0
    total_cbm = 0.0
    total_import_cost = 0.0
    final_total_cost = 0.0
    total_payment = 0.0
    total_freight = 0.0
    total_insurance = 0.0
    total_taxes = 0.0

    for item in sim_items:
        # Pydantic expects specific fields, so we dict-ify the SimItem
        item_dict = item.__dict__
        item_dict["order_id"] = 0 # fake for simulation
        
        # Ensure variants is a valid list
        if not item_dict.get("variants") or not isinstance(item_dict["variants"], list):
            item_dict["variants"] = []
        
        total_fob += item_dict.get("total_fob", 0.0)
        total_cbm += item_dict.get("total_cbm", 0.0)
        total_import_cost += item_dict.get("total_import_cost", 0.0)
        final_total_cost += item_dict.get("final_total_cost", 0.0)
        total_payment += item_dict.get("total_payment", 0.0)
        total_freight += item_dict.get("freight_cost", 0.0)
        total_insurance += item_dict.get("insurance_cost", 0.0)
        total_taxes += item_dict.get("di_taxes_value", 0.0)

        response_items.append(PurchaseItemResponse(**item_dict))

    return SimulationResponse(
        items=response_items,
        total_fob=total_fob,
        total_cbm=total_cbm,
        total_import_cost=total_import_cost,
        final_total_cost=final_total_cost,
        total_payment=total_payment,
        total_freight=total_freight,
        total_insurance=total_insurance,
        total_taxes=total_taxes
    )
