"""
Premissas GLOBAIS — valores que não mudam entre operações.
Clonado do AppConfig do Pareto 2.0.

⚠ Os custos da operação (frete, seguro, câmbio, handling) NÃO ficam aqui.
   Eles são definidos por operação, no momento do cadastro via CLI ou código.
"""

# =============================================================================
# TAXAS DE VENDA (AppConfig — globais para todas as operações)
# =============================================================================
DIFAL_RATE = 0.14
ICMS_VENDA_RATE = 0.02
PIS_COFINS_RATE = 0.0925
SHOPEE_RATE = 0.20
SHOPEE_COUPON_RATE = 0.05
INLAND_FREIGHT_RATE = 0.06
OTHER_SALES_COST = 5.62

# =============================================================================
# TABELA SISCOMEX ESCALONADA (num_ncms → valor BRL)
# =============================================================================
SISCOMEX_TABLE = {
    1: 214.50, 2: 217.45, 3: 220.40, 4: 223.35, 5: 226.30,
    6: 229.25, 7: 232.20, 8: 235.15, 9: 238.10, 10: 241.05,
}

# =============================================================================
# TABELA NCM → ALÍQUOTAS DE IMPOSTOS
# =============================================================================
NCM_TAX_TABLE: dict[str, dict[str, float]] = {
    "8516.79.90": {"ii": 0.18, "ipi": 0.10, "pis": 0.0211, "cofins": 0.0965, "icms": 0.04},
    "9405.42.00": {"ii": 0.18, "ipi": 0.15, "pis": 0.0211, "cofins": 0.0965, "icms": 0.04},
    "8414.51.90": {"ii": 0.18, "ipi": 0.05, "pis": 0.0211, "cofins": 0.0965, "icms": 0.04},
    # Adicione mais NCMs conforme necessário
}


def get_ncm_rates(ncm_code: str) -> dict[str, float]:
    """Retorna as alíquotas para um NCM. Fallback = zeros."""
    return NCM_TAX_TABLE.get(ncm_code, {"ii": 0.0, "ipi": 0.0, "pis": 0.0, "cofins": 0.0, "icms": 0.0})


def get_siscomex_fee(num_ncms: int) -> float:
    """Calcula a taxa Siscomex pelo número de NCMs únicos."""
    if num_ncms <= 0:
        return 0.0
    if num_ncms in SISCOMEX_TABLE:
        return SISCOMEX_TABLE[num_ncms]
    if num_ncms > 100:
        return 845.80 + (num_ncms - 100) * 2.95
    base = 214.50
    return base + (num_ncms - 1) * 2.95
