import math
import re
from typing import Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.modules.inventory.models import ProductProfile
from app.modules.purchase.models import PurchaseItem
from .schemas import (
    ShippingQuoteRequest,
    ShippingQuoteResponse,
    ShippingServiceOption,
)

ORIGIN_CEP = "88316-000"
ORIGIN_CITY = "Itajaí"
ORIGIN_UF = "SC"

# Tabela oficial de tarifas balcão Correios vigente saindo de Santa Catarina (Origem: Itajaí / 88316-000)
# Estrutura: { ZONA: { "name": str, "pac_base": float, "pac_adicional": float, "pac_days": int, "sedex_base": float, "sedex_adicional": float, "sedex_days": int } }
ZONES_CONFIG = {
    "ESTADUAL": {
        "name": "Santa Catarina (Estadual)",
        "pac_base": 21.90,
        "pac_adicional": 2.40,
        "pac_days": 4,
        "sedex_base": 27.80,
        "sedex_adicional": 3.20,
        "sedex_days": 2,
    },
    "SUL": {
        "name": "Região Sul (PR, RS)",
        "pac_base": 27.80,
        "pac_adicional": 3.10,
        "pac_days": 5,
        "sedex_base": 41.50,
        "sedex_adicional": 5.20,
        "sedex_days": 3,
    },
    "SUDESTE": {
        "name": "Região Sudeste (SP, RJ, MG, ES)",
        "pac_base": 32.50,
        "pac_adicional": 3.80,
        "pac_days": 6,
        "sedex_base": 51.90,
        "sedex_adicional": 7.50,
        "sedex_days": 3,
    },
    "CENTRO_OESTE": {
        "name": "Região Centro-Oeste (MS, GO, DF, MT)",
        "pac_base": 39.80,
        "pac_adicional": 4.90,
        "pac_days": 8,
        "sedex_base": 66.50,
        "sedex_adicional": 9.40,
        "sedex_days": 4,
    },
    "NORDESTE": {
        "name": "Região Nordeste (BA, PE, CE, RN, PB, AL, SE, PI, MA)",
        "pac_base": 48.50,
        "pac_adicional": 6.70,
        "pac_days": 10,
        "sedex_base": 86.00,
        "sedex_adicional": 12.20,
        "sedex_days": 5,
    },
    "NORTE": {
        "name": "Região Norte (AM, PA, RO, TO, AC, AP, RR)",
        "pac_base": 59.80,
        "pac_adicional": 8.80,
        "pac_days": 12,
        "sedex_base": 108.00,
        "sedex_adicional": 15.50,
        "sedex_days": 6,
    },
}

UF_TO_ZONE = {
    "SC": "ESTADUAL",
    "PR": "SUL",
    "RS": "SUL",
    "SP": "SUDESTE",
    "RJ": "SUDESTE",
    "MG": "SUDESTE",
    "ES": "SUDESTE",
    "MS": "CENTRO_OESTE",
    "GO": "CENTRO_OESTE",
    "DF": "CENTRO_OESTE",
    "MT": "CENTRO_OESTE",
    "BA": "NORDESTE",
    "PE": "NORDESTE",
    "CE": "NORDESTE",
    "RN": "NORDESTE",
    "PB": "NORDESTE",
    "AL": "NORDESTE",
    "SE": "NORDESTE",
    "PI": "NORDESTE",
    "MA": "NORDESTE",
    "PA": "NORTE",
    "AM": "NORTE",
    "RO": "NORTE",
    "TO": "NORTE",
    "AC": "NORTE",
    "AP": "NORTE",
    "RR": "NORTE",
}


def clean_cep(cep_raw: str) -> str:
    """Extrai somente os 8 dígitos numéricos do CEP."""
    cleaned = re.sub(r"\D", "", cep_raw or "")
    if len(cleaned) != 8:
        raise ValueError(f"CEP inválido: '{cep_raw}'. Deve conter 8 dígitos numéricos.")
    return cleaned


def resolve_uf_by_cep_prefix(cep_clean: str) -> Tuple[str, str]:
    """
    Resolve a UF pelo prefixo de 5 dígitos do CEP de acordo com a distribuição oficial dos Correios.
    Retorna (UF, CidadeEstimada).
    """
    prefix = int(cep_clean[:5])
    if 1000 <= prefix <= 19999:
        return "SP", "São Paulo (Região)"
    elif 20000 <= prefix <= 28999:
        return "RJ", "Rio de Janeiro (Região)"
    elif 29000 <= prefix <= 29999:
        return "ES", "Espírito Santo (Região)"
    elif 30000 <= prefix <= 39999:
        return "MG", "Minas Gerais (Região)"
    elif 40000 <= prefix <= 48999:
        return "BA", "Bahia (Região)"
    elif 49000 <= prefix <= 49999:
        return "SE", "Sergipe (Região)"
    elif 50000 <= prefix <= 56999:
        return "PE", "Pernambuco (Região)"
    elif 57000 <= prefix <= 57999:
        return "AL", "Alagoas (Região)"
    elif 58000 <= prefix <= 58999:
        return "PB", "Paraíba (Região)"
    elif 59000 <= prefix <= 59999:
        return "RN", "Rio Grande do Norte (Região)"
    elif 60000 <= prefix <= 63999:
        return "CE", "Ceará (Região)"
    elif 64000 <= prefix <= 64999:
        return "PI", "Piauí (Região)"
    elif 65000 <= prefix <= 65999:
        return "MA", "Maranhão (Região)"
    elif 66000 <= prefix <= 68899:
        return "PA", "Pará (Região)"
    elif 68900 <= prefix <= 68999:
        return "AP", "Amapá (Região)"
    elif (69000 <= prefix <= 69299) or (69400 <= prefix <= 69899):
        return "AM", "Amazonas (Região)"
    elif 69300 <= prefix <= 69389:
        return "RR", "Roraima (Região)"
    elif 69900 <= prefix <= 69999:
        return "AC", "Acre (Região)"
    elif (70000 <= prefix <= 72799) or (73000 <= prefix <= 73699):
        return "DF", "Brasília / Distrito Federal"
    elif (72800 <= prefix <= 72999) or (73700 <= prefix <= 76799):
        return "GO", "Goiás (Região)"
    elif (76800 <= prefix <= 76999) or (78900 <= prefix <= 78999):
        return "RO", "Rondônia (Região)"
    elif 77000 <= prefix <= 77999:
        return "TO", "Tocantins (Região)"
    elif 78000 <= prefix <= 78899:
        return "MT", "Mato Grosso (Região)"
    elif 79000 <= prefix <= 79999:
        return "MS", "Mato Grosso do Sul (Região)"
    elif 80000 <= prefix <= 87999:
        return "PR", "Paraná (Região)"
    elif 88000 <= prefix <= 89999:
        return "SC", "Santa Catarina (Região)"
    elif 90000 <= prefix <= 99999:
        return "RS", "Rio Grande do Sul (Região)"
    return "SP", "Desconhecido"


async def lookup_cep_online(cep_clean: str) -> Tuple[str, Optional[str]]:
    """Tenta enriquecer cidade e UF usando BrasilAPI ou ViaCEP com timeout rápido (1.5s)."""
    from app.core.http_client import get_http_client

    client = get_http_client()
    try:
        resp = await client.get(f"https://brasilapi.com.br/api/cep/v1/{cep_clean}", timeout=1.5)
        if resp.status_code == 200:
            data = resp.json()
            return str(data.get("state", "")).upper(), str(data.get("city", ""))
    except Exception:
        pass

    try:
        resp = await client.get(f"https://viacep.com.br/ws/{cep_clean}/json/", timeout=1.5)
        if resp.status_code == 200:
            data = resp.json()
            if "erro" not in data:
                return str(data.get("uf", "")).upper(), str(data.get("localidade", ""))
    except Exception:
        pass

    return resolve_uf_by_cep_prefix(cep_clean)


class ShippingService:
    @staticmethod
    def calculate_volumetric(
        length_cm: float,
        width_cm: float,
        height_cm: float,
        weight_kg: float,
        quantity: int = 1,
    ) -> Tuple[float, float, float]:
        """
        Calcula cubagem oficial dos Correios:
        - Dimensões mínimas dos Correios: 15cm x 10cm x 1cm.
        - Peso cúbico = (C x L x A) / 6000.
        - Regra dos Correios: Se peso cúbico <= 5.0kg, cobra peso real. Se > 5.0kg, cobra max(peso_real, peso_cúbico).
        Retorna: (physical_weight, cubic_weight, billed_weight)
        """
        qty = max(1, quantity)
        # Limites mínimos dos Correios
        l = max(15.0, length_cm or 15.0)
        w = max(10.0, width_cm or 10.0)
        h = max(2.0, (height_cm or 2.0) * qty)
        
        physical_weight = max(0.300, (weight_kg or 0.300) * qty)
        cubic_weight = (l * w * h) / 6000.0

        if cubic_weight <= 5.0:
            billed_weight = physical_weight
        else:
            billed_weight = max(physical_weight, cubic_weight)

        return round(physical_weight, 3), round(cubic_weight, 3), round(billed_weight, 3)

    @staticmethod
    async def get_quote(
        session: AsyncSession,
        company_id: int,
        request: ShippingQuoteRequest,
    ) -> ShippingQuoteResponse:
        dest_cep_clean = clean_cep(request.dest_cep)
        formatted_dest_cep = f"{dest_cep_clean[:5]}-{dest_cep_clean[5:]}"

        # 1. Obter peso e dimensões (ou puxar do ProductProfile)
        length_cm = request.length_cm
        width_cm = request.width_cm
        height_cm = request.height_cm
        weight_kg = request.weight_kg

        if request.product_sku and (not weight_kg or not length_cm or not width_cm or not height_cm):
            sku_clean = request.product_sku.strip()
            profile = (
                await session.execute(
                    select(ProductProfile)
                    .where(ProductProfile.company_id == company_id)
                    .where(ProductProfile.product_sku == sku_clean)
                )
            ).scalars().first()

            if profile:
                weight_kg = weight_kg or profile.weight_kg
                length_cm = length_cm or profile.length_cm
                width_cm = width_cm or profile.width_cm
                height_cm = height_cm or profile.height_cm

            # Fallback para o Catálogo oficial de Compras (PurchaseItem)
            if not weight_kg or not length_cm or not width_cm or not height_cm:
                p_item = (
                    await session.execute(
                        select(PurchaseItem)
                        .where(PurchaseItem.company_id == company_id)
                        .where(PurchaseItem.product_sku == sku_clean)
                        .order_by(PurchaseItem.id.desc())
                    )
                ).scalars().first()

                if p_item:
                    qty_ctn = max(1, p_item.quantity_per_carton or 1)
                    if not weight_kg:
                        if p_item.carton_gross_weight and p_item.carton_gross_weight > 0:
                            weight_kg = round(float(p_item.carton_gross_weight) / qty_ctn, 3)
                        elif p_item.unit_gross_weight and p_item.unit_gross_weight > 0:
                            wt_val = float(p_item.unit_gross_weight)
                            weight_kg = round(wt_val / 1000.0 if wt_val > 50 else wt_val, 3)
                    if not length_cm and p_item.carton_length and p_item.carton_length > 0:
                        length_cm = float(p_item.carton_length)
                    if not width_cm and p_item.carton_width and p_item.carton_width > 0:
                        width_cm = float(p_item.carton_width)
                    if not height_cm and p_item.carton_height and p_item.carton_height > 0:
                        height_cm = round(float(p_item.carton_height) / qty_ctn, 2)

        # Fallbacks razoáveis se ainda não definidos no produto (ex: pacote padrão 1kg, 20x15x10 cm)
        weight_kg = weight_kg if weight_kg and weight_kg > 0 else 1.0
        length_cm = length_cm if length_cm and length_cm > 0 else 20.0
        width_cm = width_cm if width_cm and width_cm > 0 else 15.0
        height_cm = height_cm if height_cm and height_cm > 0 else 10.0

        phys_wt, cub_wt, billed_wt = ShippingService.calculate_volumetric(
            length_cm=length_cm,
            width_cm=width_cm,
            height_cm=height_cm,
            weight_kg=weight_kg,
            quantity=request.quantity,
        )

        # 2. Identificar UF e Cidade de destino
        dest_uf, dest_city = await lookup_cep_online(dest_cep_clean)
        dest_uf = dest_uf or "SP"
        zone_key = UF_TO_ZONE.get(dest_uf, "SUDESTE")
        zone_info = ZONES_CONFIG[zone_key]

        # 3. Cálculo de Seguro / Valor Declarado
        declared_value = request.declared_value or 0.0
        insurance_fee = 0.0
        if declared_value > 24.50:
            insurance_fee = (declared_value - 24.50) * 0.01  # 1% de seguro dos Correios

        # 4. Cálculo tarifário de PAC e SEDEX (Faixa tarifária de peso inteiro dos Correios)
        billed_bracket = max(1, math.ceil(billed_wt))
        extra_kg = max(0, billed_bracket - 1)
        
        pac_price = zone_info["pac_base"] + (extra_kg * zone_info["pac_adicional"]) + insurance_fee
        sedex_price = zone_info["sedex_base"] + (extra_kg * zone_info["sedex_adicional"]) + insurance_fee

        pac_price = round(pac_price, 2)
        sedex_price = round(sedex_price, 2)

        options = [
            ShippingServiceOption(
                service_code="PAC",
                service_name="Correios PAC",
                price=pac_price,
                delivery_days=zone_info["pac_days"],
                is_best_price=True,
                is_fastest=False,
                description=f"Envio econômico oficial dos Correios para {dest_uf}",
            ),
            ShippingServiceOption(
                service_code="SEDEX",
                service_name="Correios SEDEX",
                price=sedex_price,
                delivery_days=zone_info["sedex_days"],
                is_best_price=False,
                is_fastest=True,
                description=f"Envio expresso prioritário dos Correios para {dest_uf}",
            ),
        ]

        return ShippingQuoteResponse(
            origin_cep=ORIGIN_CEP,
            origin_city=ORIGIN_CITY,
            origin_uf=ORIGIN_UF,
            destination_cep=formatted_dest_cep,
            destination_city=dest_city,
            destination_uf=dest_uf,
            destination_zone=zone_info["name"],
            physical_weight_kg=phys_wt,
            cubic_weight_kg=cub_wt,
            billed_weight_kg=float(billed_bracket),
            dimensions_cm={
                "length": length_cm,
                "width": width_cm,
                "height": height_cm,
            },
            quantity=request.quantity,
            options=options,
            source="tabela_oficial",
        )
