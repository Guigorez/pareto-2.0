"""Tests for the consultative refund contract and adapter in Pareto 3.0 (L1-04).

Verifies all business acceptance cases from docs/PARETO_3_0_LEVA_01.md:
1. Multi-item orders.
2. Partial refunds.
3. Rejected refunds (no false financial deductions).
4. Approved pending settlement (not conflated with paid).
5. Discount already netted in marketplace payout (preventing double DRE deduction).
6. Physical return awaiting triage (no premature restock).
7. Partial physical recovery (split restocked vs scrapped).
8. Idempotency against re-importing the same event.
9. Strict multi-tenant isolation with identical order IDs.
10. Valid empty query vs unverified source evidence.
11. Mapping from existing Refund ORM model.
12. Copilot / ADS consultative context with interpretation guardrails.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from app.modules.refunds.consultative import (
    PhysicalReturnStatus,
    ProductTriageOutcome,
    RefundConsultativeAdapter,
    RefundFinancialDimension,
    RefundFinancialSettlement,
    RefundPhysicalDimension,
    RefundProvenance,
    RefundRecoveryDimension,
    RefundRequestDimension,
    RefundRequestStatus,
    RefundSignalContract,
    RefundSummary,
)
from app.modules.refunds.models import Refund


# ==============================================================================
# Caso 1: Pedido com Múltiplos Itens
# ==============================================================================

def test_caso_1_multi_item_order_segregation() -> None:
    """Mesmo pedido com dois itens distintos gera sinais separados e rastreáveis."""
    sig_item_0 = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-MULTI-01",
        canonical_sku="SKU-PANELA",
        item_index=0,
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            net_amount_retained=Decimal("120.00"),
        ),
    )

    sig_item_1 = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-MULTI-01",
        canonical_sku="SKU-TAMPA",
        item_index=1,
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            net_amount_retained=Decimal("30.00"),
        ),
    )

    assert sig_item_0.signal_id != sig_item_1.signal_id
    assert sig_item_0.canonical_sku == "SKU-PANELA"
    assert sig_item_1.canonical_sku == "SKU-TAMPA"

    summary_panela = RefundConsultativeAdapter.build_summary(
        [sig_item_0, sig_item_1], company_id=1, canonical_sku="SKU-PANELA"
    )
    assert summary_panela.total_signals_count == 1
    assert summary_panela.confirmed_settled_amount == Decimal("120.00")


# ==============================================================================
# Caso 2: Reembolso Parcial
# ==============================================================================

def test_caso_2_partial_refund() -> None:
    """Pedido de R$ 300,00 com reembolso parcial de R$ 100,00."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="mercado_livre",
        order_id="PED-PARTIAL-01",
        canonical_sku="SKU-MESA",
        request_dimension=RefundRequestDimension(
            status=RefundRequestStatus.MERCHANT_APPROVED,
            reason_code="Defeito estético leve negociado",
        ),
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            amount_deducted_gross=Decimal("100.00"),
            net_amount_retained=Decimal("100.00"),
        ),
    )

    assert sig.is_effective_financial_loss
    assert sig.financial_dimension.net_amount_retained == Decimal("100.00")


# ==============================================================================
# Caso 3: Rejeitado (Não Gera Dedução Financeira)
# ==============================================================================

def test_caso_3_rejected_refund_not_counted_as_financial_loss() -> None:
    """Reembolso rejeitado pelo lojista não entra em perdas liquidadas (F13)."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-REJ-01",
        canonical_sku="SKU-FERRO",
        request_dimension=RefundRequestDimension(
            status=RefundRequestStatus.MERCHANT_REJECTED,
            reason_code="Fora do prazo de 7 dias",
        ),
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.UNKNOWN,
            amount_deducted_gross=Decimal("250.00"),  # Valor pedido pelo comprador
            net_amount_retained=None,
        ),
    )

    assert not sig.is_effective_financial_loss

    summary = RefundConsultativeAdapter.build_summary([sig], company_id=1)
    assert summary.rejected_signals_count == 1
    assert summary.confirmed_settled_amount == Decimal("0.00")
    assert summary.gross_requested_amount == Decimal("250.00")


# ==============================================================================
# Caso 4: Autorizado Sem Pagamento (Pendente de Liquidação)
# ==============================================================================

def test_caso_4_authorized_pending_settlement() -> None:
    """Aprovado mas liquidação pendente entra em passivo, não em caixa liquidado."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="amazon",
        order_id="PED-PEND-01",
        canonical_sku="SKU-LIVRO",
        request_dimension=RefundRequestDimension(
            status=RefundRequestStatus.MERCHANT_APPROVED,
        ),
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.PENDING_SETTLEMENT,
            amount_deducted_gross=Decimal("85.00"),
            net_amount_retained=None,
        ),
    )

    summary = RefundConsultativeAdapter.build_summary([sig], company_id=1)
    assert summary.approved_signals_count == 1
    assert summary.confirmed_settled_amount == Decimal("0.00")  # Ainda não descontado
    assert summary.pending_settlement_amount == Decimal("85.00")  # Em aberto


# ==============================================================================
# Caso 5: Desconto Já Incluído no Repasse (Prevenção de Dupla Dedução na DRE)
# ==============================================================================

def test_caso_5_already_deducted_in_payout_prevents_double_deduction() -> None:
    """Sinaliza se o valor já foi debitado na liquidação bancária do marketplace."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-REPASSE-01",
        canonical_sku="SKU-CABO",
        request_dimension=RefundRequestDimension(
            status=RefundRequestStatus.MERCHANT_APPROVED,
        ),
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            amount_deducted_gross=Decimal("40.00"),
            net_amount_retained=Decimal("40.00"),
            already_deducted_in_payout=True,
        ),
    )

    summary = RefundConsultativeAdapter.build_summary([sig], company_id=1)
    assert summary.confirmed_settled_amount == Decimal("40.00")
    assert summary.already_deducted_payout_amount == Decimal("40.00")


# ==============================================================================
# Caso 6: Retorno Sem Revenda Imediata (Quarentena / Triagem)
# ==============================================================================

def test_caso_6_physical_return_awaiting_triage_not_restocked() -> None:
    """Pacote recebido no CD mas em quarentena não pode inflar o estoque vendável."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="mercado_livre",
        order_id="PED-RET-01",
        canonical_sku="SKU-SMARTWATCH",
        physical_dimension=RefundPhysicalDimension(
            return_status=PhysicalReturnStatus.RECEIVED_IN_CD,
            tracking_code="BR123456789",
        ),
        recovery_dimension=RefundRecoveryDimension(
            triage_outcome=ProductTriageOutcome.PENDING_TRIAGE,
            quantity_restocked=0,
            quantity_scrapped=0,
        ),
    )

    summary = RefundConsultativeAdapter.build_summary([sig], company_id=1)
    assert summary.units_restocked == 0
    assert summary.units_scrapped == 0


# ==============================================================================
# Caso 7: Recuperação Parcial
# ==============================================================================

def test_caso_7_partial_physical_recovery_split() -> None:
    """Lote devolvido de 10 unidades: 7 reincorporadas vendáveis e 3 sucateadas."""
    sig = RefundSignalContract(
        company_id=1,
        marketplace="mercado_livre",
        order_id="PED-LOTE-10",
        canonical_sku="SKU-COPO",
        recovery_dimension=RefundRecoveryDimension(
            triage_outcome=ProductTriageOutcome.RESTOCKED_VENDABLE,
            quantity_restocked=7,
            quantity_scrapped=3,
        ),
    )

    summary = RefundConsultativeAdapter.build_summary([sig], company_id=1)
    assert summary.units_restocked == 7
    assert summary.units_scrapped == 3


# ==============================================================================
# Caso 8: Idempotência de Sinal (Deduplicação de Reimportação)
# ==============================================================================

def test_caso_8_idempotent_signal_generation() -> None:
    """Reprocessar o mesmo evento gera rigorosamente o mesmo signal_id."""
    sig_1 = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-IDEMP-01",
        canonical_sku="SKU-FONE",
        item_index=0,
        provenance=RefundProvenance(source_table="refunds", source_record_id=42),
    )

    sig_2 = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-IDEMP-01",
        canonical_sku="SKU-FONE",
        item_index=0,
        provenance=RefundProvenance(source_table="refunds", source_record_id=42),
    )

    assert sig_1.signal_id == sig_2.signal_id
    assert sig_1.signal_id.startswith("REF-")


# ==============================================================================
# Caso 9: Isolamento Estrito de Tenants com Mesmo Order ID
# ==============================================================================

def test_caso_9_tenant_isolation_identical_order_ids() -> None:
    """Empresa 1 e Empresa 2 com o mesmo order_id não compartilham sinais ou totais."""
    sig_empresa_1 = RefundSignalContract(
        company_id=1,
        marketplace="shopee",
        order_id="PED-COMUM-99",
        canonical_sku="SKU-A",
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            net_amount_retained=Decimal("150.00"),
        ),
    )

    sig_empresa_2 = RefundSignalContract(
        company_id=2,
        marketplace="shopee",
        order_id="PED-COMUM-99",
        canonical_sku="SKU-A",
        financial_dimension=RefundFinancialDimension(
            settlement_status=RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE,
            net_amount_retained=Decimal("500.00"),
        ),
    )

    assert sig_empresa_1.signal_id != sig_empresa_2.signal_id

    # Resumo para Empresa 1 deve ver apenas 150.00
    summary_1 = RefundConsultativeAdapter.build_summary(
        [sig_empresa_1, sig_empresa_2], company_id=1
    )
    assert summary_1.total_signals_count == 1
    assert summary_1.confirmed_settled_amount == Decimal("150.00")

    # Resumo para Empresa 2 deve ver apenas 500.00
    summary_2 = RefundConsultativeAdapter.build_summary(
        [sig_empresa_1, sig_empresa_2], company_id=2
    )
    assert summary_2.total_signals_count == 1
    assert summary_2.confirmed_settled_amount == Decimal("500.00")


# ==============================================================================
# Caso 10: Consulta Vazia Válida vs Evidências Não Verificadas
# ==============================================================================

def test_caso_10_empty_valid_vs_unverified_evidence() -> None:
    """Diferencia conjunto legítimo vazio de dados com evidência parcial."""
    # Vazio válido
    summary_empty = RefundConsultativeAdapter.build_summary([], company_id=1)
    assert summary_empty.data_integrity == "EMPTY_VALID"
    assert summary_empty.confirmed_settled_amount == Decimal("0.00")

    # Parcial / Evidência não verificada
    sig_unverified = RefundSignalContract(
        company_id=1,
        marketplace="outros",
        order_id="PED-OLD",
        provenance=RefundProvenance(source_table="refunds", has_raw_status_evidence=False),
    )
    summary_partial = RefundConsultativeAdapter.build_summary([sig_unverified], company_id=1)
    assert summary_partial.data_integrity == "PARTIAL_UNVERIFIED_EVIDENCE"


# ==============================================================================
# Caso 11: Mapeamento do Modelo Real Refund
# ==============================================================================

def test_caso_11_mapping_from_legacy_refund_orm_model() -> None:
    """Converte instância real de Refund mapeando ausências sem inventar dados."""
    orm_refund = Refund(
        id=77,
        company_id=1,
        order_id="ORD-LEGACY-77",
        customer_name="Comprador Teste",
        product_name="Liquidificador",
        sku="SKU-LIQ",
        amount=199.90,
        reason="Defeito",
        status="APPROVED",
        request_date=datetime(2026, 8, 15, 10, 0, tzinfo=timezone.utc),
        updated_at=datetime(2026, 8, 16, 14, 0, tzinfo=timezone.utc),
    )

    contract = RefundConsultativeAdapter.from_refund_model(orm_refund)
    assert contract.company_id == 1
    assert contract.order_id == "ORD-LEGACY-77"
    assert contract.canonical_sku == "SKU-LIQ"
    assert contract.request_dimension.status == RefundRequestStatus.MERCHANT_APPROVED
    assert contract.financial_dimension.settlement_status == RefundFinancialSettlement.DEDUCTED_BY_MARKETPLACE
    assert contract.financial_dimension.net_amount_retained == Decimal("199.90")
    # Campos não persistidos permanecem explicitamente como desconhecidos/não verificados
    assert contract.physical_dimension.return_status == PhysicalReturnStatus.UNKNOWN
    assert contract.recovery_dimension.triage_outcome == ProductTriageOutcome.NOT_APPLICABLE
    assert not contract.provenance.has_raw_status_evidence


# ==============================================================================
# Caso 12: Contexto Consultivo para Copiloto ADS / Luneta
# ==============================================================================

def test_caso_12_copilot_ads_consultative_context() -> None:
    """Gera contexto para copiloto com guardrails de interpretação sobre a margem."""
    summary = RefundSummary(
        company_id=1,
        canonical_sku="SKU-PROMO",
        total_signals_count=3,
        requested_signals_count=1,
        approved_signals_count=2,
        rejected_signals_count=0,
        gross_requested_amount=Decimal("300.00"),
        confirmed_settled_amount=Decimal("200.00"),
        already_deducted_payout_amount=Decimal("200.00"),
        pending_settlement_amount=Decimal("100.00"),
        units_restocked=0,
        units_scrapped=0,
        data_integrity="COMPLETE",
    )

    context = RefundConsultativeAdapter.build_luneta_refund_context(summary)
    assert context["has_refund_activity"] is True
    assert context["confirmed_refund_amount_brl"] == 200.0
    assert context["pending_refund_exposure_brl"] == 100.0
    assert context["already_deducted_in_payout_brl"] == 200.0
    assert "não devem ser deduzidos novamente" in context["interpretation_restriction"]
