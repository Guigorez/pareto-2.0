from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.modules.inventory.schemas import InventoryMovementCreate, ProductProfileUpsert
from app.modules.shipping.correios_schemas import CorreiosPrepostagemCreateRequest


SKU = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
TrackingCode = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z]{2}[0-9]{9}[A-Za-z]{2}$")
]
DecimalAmount = Annotated[float, Field(ge=0, le=1_000_000_000, allow_inf_nan=False)]
CorreiosStatus = Literal[
    "PREPOSTADO", "POSTADO", "PREATENDIDO", "EXPIRADO", "CANCELADO"
]
IdempotencyKey = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{16,128}$")]
PrepostagemID = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,128}$")]


class MarginScenario(BaseModel):
    model_config = ConfigDict(extra="forbid")

    marketplace: Literal[
        "GERAL", "ML", "SHOPEE", "AMAZON", "MAGALU", "SITE", "TIKTOK"
    ] = "GERAL"
    volume: int = Field(ge=1, le=10_000_000)
    sku: SKU | None = None
    unit_cost: DecimalAmount | None = None
    unit_price: (
        Annotated[float, Field(ge=0.01, le=1_000_000_000, allow_inf_nan=False)] | None
    ) = None
    target_margin_percent: Annotated[float, Field(ge=0, lt=100)] | None = None
    tax_credit_per_unit: DecimalAmount | None = None
    freight_per_unit: DecimalAmount | None = None
    ads_cost: DecimalAmount = 0
    other_costs: DecimalAmount = 0

    @model_validator(mode="after")
    def validate_scenario(self) -> Self:
        if (self.unit_price is None) == (self.target_margin_percent is None):
            raise ValueError(
                "Informe exatamente um entre unit_price e target_margin_percent."
            )
        if self.sku is None and self.unit_cost is None:
            raise ValueError("Informe sku ou unit_cost para definir o CMV.")
        return self


class ProductProfileChanges(ProductProfileUpsert):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    @model_validator(mode="after")
    def require_changes(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Informe pelo menos um campo para editar.")
        return self


class BotProductProfileUpdate(BaseModel):
    sku: SKU
    changes: ProductProfileChanges


class BotStockEntry(InventoryMovementCreate):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    sku: SKU
    unit_cost: float = Field(ge=0, lt=10_000_000_000)
    idempotency_key: IdempotencyKey


class PrepostagemInput(CorreiosPrepostagemCreateRequest):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)

    ciente_objeto_nao_proibido: Literal[True] = Field(
        description="The sender has confirmed that the contents are eligible for postal shipment."
    )


class BotPrepostagemCreate(BaseModel):
    payload: PrepostagemInput
    idempotency_key: IdempotencyKey


class BotPrepostagemCancel(BaseModel):
    prepostagem_id: PrepostagemID
    idempotency_key: IdempotencyKey
