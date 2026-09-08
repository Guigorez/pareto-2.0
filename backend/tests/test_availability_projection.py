"""Tests for Inventory Availability & Deterministic Projection Module.

Pareto 3.0 — L1-02.
Verifies all 10 business cases from the L1-02 briefing table, tenant isolation,
SQL error handling, and Luneta adapter contracts.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta

import numpy as np
import pytest
from sqlalchemy.exc import OperationalError
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.modules.inventory.availability.contracts import (
    CoverageState,
    DemandPeriod,
    DisqualificationReason,
    InboundEntry,
    PhysicalStockPosition,
    ReadingState,
    StockLevelState,
)
from app.modules.inventory.availability.engine import (
    compute_cumulative_availability,
    project_availability,
)
from app.modules.inventory.availability.luneta_adapter import LunetaAvailabilityAdapter
from app.modules.inventory.availability.service import AvailabilityService
from app.core.company import Company
from app.modules.inventory.models import Inventory
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder


# Fixtures for SQLite in-memory test database
@pytest.fixture
def test_db_session():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    tables = [
        Company.__table__,
        Inventory.__table__,
        ImportOperation.__table__,
        PurchaseOrder.__table__,
        PurchaseItem.__table__,
    ]
    SQLModel.metadata.create_all(engine, tables=tables)
    with Session(engine) as session:
        c1 = Company(
            id=1,
            name="Empresa 1",
            slug="empresa-1",
            erp_server="localhost",
            erp_database="erp_1",
            erp_user="user",
            erp_password="pwd",
            schema_name="public",
        )
        c2 = Company(
            id=2,
            name="Empresa 2",
            slug="empresa-2",
            erp_server="localhost",
            erp_database="erp_2",
            erp_user="user",
            erp_password="pwd",
            schema_name="public",
        )
        session.add(c1)
        session.add(c2)
        session.commit()
        yield session


# ============================================================================
# CASO 1: 100 un, demanda 10/dia, reposição 500 na abertura do dia 40
# ============================================================================
def test_caso_1_deficit_before_replenishment():
    """Caso 1: Cobertura inicial atende dias 1–10; déficit de cobertura antes da entrada nos dias 11–39.

    Não afirmar cobertura contínua por soma antecipada da carga.
    """
    ref_date = date(2026, 6, 1)
    horizon_days = 45
    demand_series = [
        DemandPeriod.known(
            period_index=i,
            start_date=ref_date + timedelta(days=i),
            end_date=ref_date + timedelta(days=i),
            quantity=10.0,
        )
        for i in range(horizon_days)
    ]

    initial_stock = PhysicalStockPosition.from_quantities(
        physical=100.0,
        reserved=0.0,
        blocked=0.0,
    )

    # Inbound of 500 arriving on Day 40 (index 39)
    inbound_entry = InboundEntry(
        item_id=1,
        order_id=1,
        operation_id=1,
        operation_name="Op Verão 2026",
        sku="SKU-CASO-1",
        stage="transporte",
        ordered_quantity=500.0,
        remaining_quantity=500.0,
        milestone_date=ref_date + timedelta(days=39),
        milestone_type="PREVISAO_ENTREGA",
        is_qualified=True,
    )

    result = project_availability(
        company_id=1,
        sku="SKU-CASO-1",
        reference_date=ref_date,
        initial_stock=initial_stock,
        inbounds=[inbound_entry],
        demand_series=demand_series,
        frequency="D",
    )

    # 1. Dias 1 a 10 (índices 0 a 9) devem estar cobertos
    for i in range(10):
        t = result.trajectory[i]
        assert t.coverage_state == CoverageState.COVERED, f"Dia {i+1} deveria estar coberto"
        assert t.unmet_demand == 0.0

    assert result.trajectory[9].ending_stock == 0.0  # Fim do dia 10 estoque zera

    # 2. Dias 11 a 39 (índices 10 a 38) devem estar em déficit
    for i in range(10, 39):
        t = result.trajectory[i]
        assert t.coverage_state == CoverageState.DEFICIT, f"Dia {i+1} deveria estar em déficit"
        assert t.unmet_demand == 10.0
        assert t.ending_stock == 0.0

    # 3. Dia 40 (índice 39): chega o lote de 500
    t_day_40 = result.trajectory[39]
    assert t_day_40.inbound_quantity == 500.0
    assert t_day_40.starting_stock == 0.0
    assert t_day_40.ending_stock == 490.0  # 500 - 10
    assert t_day_40.coverage_state == CoverageState.COVERED

    # 4. Verificação dos intervalos de déficit
    assert result.deficit_intervals == ((10, 38),)
    assert result.first_stockout_date == ref_date + timedelta(days=10)


# ============================================================================
# CASO 2: 20 un na segunda, demanda 10/dia, entrada na abertura da quarta
# ============================================================================
def test_caso_2_midweek_entry_no_false_lost_demand():
    """Caso 2: 20 unidades na segunda, demanda 10/dia, entrada na abertura da quarta.

    Segunda e terça atendidas; não inventar um dia de demanda perdida na terça.
    """
    monday = date(2026, 6, 8)  # Segunda-feira
    tuesday = date(2026, 6, 9)
    wednesday = date(2026, 6, 10)

    demand_series = [
        DemandPeriod.known(0, monday, monday, 10.0),
        DemandPeriod.known(1, tuesday, tuesday, 10.0),
        DemandPeriod.known(2, wednesday, wednesday, 10.0),
    ]

    initial_stock = PhysicalStockPosition.from_quantities(
        physical=20.0,
        reserved=0.0,
        blocked=0.0,
    )

    inbound_wednesday = InboundEntry(
        item_id=2,
        order_id=2,
        operation_id=2,
        operation_name="Op Terça/Quarta",
        sku="SKU-CASO-2",
        stage="transporte",
        ordered_quantity=50.0,
        remaining_quantity=50.0,
        milestone_date=wednesday,
        milestone_type="PREVISAO_ENTREGA",
        is_qualified=True,
    )

    result = project_availability(
        company_id=1,
        sku="SKU-CASO-2",
        reference_date=monday,
        initial_stock=initial_stock,
        inbounds=[inbound_wednesday],
        demand_series=demand_series,
        frequency="D",
    )

    # Segunda: começa com 20, demanda 10, sobra 10
    assert result.trajectory[0].starting_stock == 20.0
    assert result.trajectory[0].ending_stock == 10.0
    assert result.trajectory[0].coverage_state == CoverageState.COVERED
    assert result.trajectory[0].unmet_demand == 0.0

    # Terça: começa com 10, demanda 10, sobra 0 (sem demanda perdida na terça!)
    assert result.trajectory[1].starting_stock == 10.0
    assert result.trajectory[1].ending_stock == 0.0
    assert result.trajectory[1].coverage_state == CoverageState.COVERED
    assert result.trajectory[1].unmet_demand == 0.0

    # Quarta: entrada de 50 na abertura, atende demanda 10, sobra 40
    assert result.trajectory[2].inbound_quantity == 50.0
    assert result.trajectory[2].ending_stock == 40.0
    assert result.trajectory[2].coverage_state == CoverageState.COVERED
    assert result.trajectory[2].unmet_demand == 0.0

    # Nenhum dia com déficit
    assert result.deficit_intervals == ()
    assert result.first_stockout_date is None


# ============================================================================
# CASO 3: Duas entradas em datas diferentes; alteração de data
# ============================================================================
def test_caso_3_multiple_inbounds_and_date_shift():
    """Caso 3: Duas entradas em datas diferentes; alteração de data.

    Cada entrada afeta somente o período correto; recalcular muda a trajetória.
    """
    ref_date = date(2026, 6, 1)
    demand_series = [
        DemandPeriod.known(i, ref_date + timedelta(days=i), ref_date + timedelta(days=i), 10.0)
        for i in range(30)
    ]

    initial_stock = PhysicalStockPosition.from_quantities(physical=0.0, reserved=0.0, blocked=0.0)

    # Entrada 1: dia 5 (índice 4), qtd 50
    # Entrada 2 inicial: dia 15 (índice 14), qtd 100
    inbound_1 = InboundEntry(
        item_id=1, order_id=1, operation_id=1, operation_name="Lote 1",
        sku="SKU-CASO-3", stage="transporte", ordered_quantity=50.0, remaining_quantity=50.0,
        milestone_date=ref_date + timedelta(days=4), is_qualified=True
    )
    inbound_2_original = InboundEntry(
        item_id=2, order_id=2, operation_id=2, operation_name="Lote 2",
        sku="SKU-CASO-3", stage="transporte", ordered_quantity=100.0, remaining_quantity=100.0,
        milestone_date=ref_date + timedelta(days=14), is_qualified=True
    )

    res_original = project_availability(
        company_id=1, sku="SKU-CASO-3", reference_date=ref_date,
        initial_stock=initial_stock, inbounds=[inbound_1, inbound_2_original],
        demand_series=demand_series,
    )

    # Dias 0-3 em déficit, dia 4 chega 50 (cobre até dia 8), dia 9-13 em déficit, dia 14 chega 100
    assert res_original.trajectory[4].inbound_quantity == 50.0
    assert res_original.trajectory[14].inbound_quantity == 100.0
    assert res_original.trajectory[14].coverage_state == CoverageState.COVERED

    # Agora simula atraso da Entrada 2 do dia 15 para o dia 25 (índice 24)
    inbound_2_delayed = InboundEntry(
        item_id=2, order_id=2, operation_id=2, operation_name="Lote 2",
        sku="SKU-CASO-3", stage="transporte", ordered_quantity=100.0, remaining_quantity=100.0,
        milestone_date=ref_date + timedelta(days=24), is_qualified=True
    )

    res_delayed = project_availability(
        company_id=1, sku="SKU-CASO-3", reference_date=ref_date,
        initial_stock=initial_stock, inbounds=[inbound_1, inbound_2_delayed],
        demand_series=demand_series,
    )

    # Dias 0 a 13 permanecem idênticos
    for i in range(14):
        assert res_delayed.trajectory[i].ending_stock == res_original.trajectory[i].ending_stock

    # No dia 14 (índice 14), o atraso causou déficit no resultado atrasado!
    assert res_original.trajectory[14].coverage_state == CoverageState.COVERED
    assert res_delayed.trajectory[14].coverage_state == CoverageState.DEFICIT
    assert res_delayed.trajectory[14].unmet_demand == 10.0

    # Lote 2 chega apenas no dia 25 (índice 24)
    assert res_delayed.trajectory[24].inbound_quantity == 100.0


# ============================================================================
# CASO 4: Total 1.000, recebido 400 comprovado e conciliado
# ============================================================================
def test_caso_4_reconciled_partial_receipt():
    """Caso 4: Total 1.000, recebido 400 comprovado e conciliado.

    Saldo de entrada 600; quantidade já incorporada não é contada duas vezes.
    """
    ref_date = date(2026, 6, 1)
    demand_series = [
        DemandPeriod.known(0, ref_date, ref_date, 100.0),
        DemandPeriod.known(1, ref_date + timedelta(days=1), ref_date + timedelta(days=1), 100.0),
    ]

    # Os 400 recebidos já constam no estoque físico!
    initial_stock = PhysicalStockPosition.from_quantities(
        physical=400.0,
        reserved=0.0,
        blocked=0.0,
    )

    # PO original era 1000, mas 400 já foram recebidos -> restante a caminho é 600
    inbound_entry = InboundEntry(
        item_id=4, order_id=4, operation_id=4, operation_name="PO 1000",
        sku="SKU-CASO-4", stage="transporte",
        ordered_quantity=1000.0,
        received_quantity=400.0,
        remaining_quantity=600.0,  # 1000 - 400
        milestone_date=ref_date + timedelta(days=1),
        is_qualified=True,
    )

    result = project_availability(
        company_id=1,
        sku="SKU-CASO-4",
        reference_date=ref_date,
        initial_stock=initial_stock,
        inbounds=[inbound_entry],
        demand_series=demand_series,
    )

    # Dia 0: estoque inicial é 400, demanda 100, termina com 300
    assert result.trajectory[0].starting_stock == 400.0
    assert result.trajectory[0].ending_stock == 300.0

    # Dia 1: começa com 300, chega o saldo de 600 (não 1000!), total disponível 900, demanda 100, termina 800
    assert result.trajectory[1].starting_stock == 300.0
    assert result.trajectory[1].inbound_quantity == 600.0
    assert result.trajectory[1].ending_stock == 800.0


# ============================================================================
# CASO 5: Recebido, bloqueio, estoque ou demanda desconhecidos
# ============================================================================
def test_caso_5_unknown_fields_propagate_without_zeros():
    """Caso 5: Recebido, bloqueio, estoque ou demanda desconhecidos.

    Resultado dependente indisponível; nenhum zero ou total presumido.
    """
    ref_date = date(2026, 6, 1)

    # Cenário 5A: Bloqueado desconhecido sem flag de permissão
    pos_blocked_unknown = PhysicalStockPosition.from_quantities(
        physical=100.0,
        reserved=10.0,
        blocked=None,
        allow_unverified_blocked=False,
    )
    assert pos_blocked_unknown.vendable_quantity is None
    assert pos_blocked_unknown.state == StockLevelState.PARTIAL

    demand_series = [
        DemandPeriod.known(0, ref_date, ref_date, 10.0),
    ]

    res_blocked_unknown = project_availability(
        company_id=1,
        sku="SKU-CASO-5A",
        reference_date=ref_date,
        initial_stock=pos_blocked_unknown,
        inbounds=[],
        demand_series=demand_series,
    )
    # Como o vendável é desconhecido, o ending_stock não pode ser inventado como 90!
    assert res_blocked_unknown.trajectory[0].starting_stock is None
    assert res_blocked_unknown.trajectory[0].ending_stock is None
    assert res_blocked_unknown.trajectory[0].coverage_state == CoverageState.INSUFFICIENT_DATA
    assert res_blocked_unknown.reading_state == ReadingState.PARTIAL

    # Cenário 5B: Demanda desconhecida
    pos_known = PhysicalStockPosition.from_quantities(physical=50.0, reserved=0.0, blocked=0.0)
    demand_unknown = [
        DemandPeriod.unknown(0, ref_date, ref_date),
    ]
    res_demand_unknown = project_availability(
        company_id=1,
        sku="SKU-CASO-5B",
        reference_date=ref_date,
        initial_stock=pos_known,
        inbounds=[],
        demand_series=demand_unknown,
    )
    assert res_demand_unknown.trajectory[0].demand_quantity is None
    assert res_demand_unknown.trajectory[0].ending_stock is None
    assert res_demand_unknown.trajectory[0].coverage_state == CoverageState.UNKNOWN
    assert res_demand_unknown.reading_state == ReadingState.PARTIAL


# ============================================================================
# CASO 6: Consulta vazia válida versus falha SQL
# ============================================================================
def test_caso_6_empty_valid_vs_sql_failure(test_db_session):
    """Caso 6: Consulta vazia válida versus falha SQL.

    Estados diferentes e propagados ao adapter consumidor.
    """
    ref_date = date(2026, 6, 1)

    # 1. Consulta vazia válida (SKU não possui compras cadastradas)
    inbound_state, inbounds = AvailabilityService.get_inbound_entries(
        test_db_session,
        company_id=1,
        sku="SKU-SEM-COMPRAS",
    )
    assert inbound_state == ReadingState.EMPTY_VALID
    assert inbounds == []

    # 2. Falha de Banco simulada (fechar session ou passar mock/engine quebrado)
    class BrokenSession:
        def exec(self, stmt):
            raise OperationalError("Connection reset by peer", None, None)

    err_state, err_inbounds = AvailabilityService.get_inbound_entries(
        BrokenSession(),  # type: ignore
        company_id=1,
        sku="SKU-ANY",
    )
    assert err_state == ReadingState.SOURCE_ERROR
    assert err_inbounds == []

    stock_state, stock_pos = AvailabilityService.get_stock_position(
        BrokenSession(),  # type: ignore
        company_id=1,
        sku="SKU-ANY",
    )
    assert stock_state == ReadingState.SOURCE_ERROR
    assert stock_pos.state == StockLevelState.UNKNOWN
    assert "DATABASE_ERROR" in (stock_pos.unavailability_reason or "")


# ============================================================================
# CASO 7: Sem demanda versus demanda zero
# ============================================================================
def test_caso_7_missing_demand_vs_zero_demand():
    """Caso 7: Sem demanda versus demanda zero.

    Falta de referência não é estabilidade; zero conhecido não gera perda presumida.
    """
    ref_date = date(2026, 6, 1)
    pos = PhysicalStockPosition.from_quantities(physical=50.0, reserved=0.0, blocked=0.0)

    # Demanda ZERO comprovada
    p_zero = [DemandPeriod.known(0, ref_date, ref_date, 0.0)]
    res_zero = project_availability(
        company_id=1, sku="SKU-7", reference_date=ref_date,
        initial_stock=pos, inbounds=[], demand_series=p_zero,
    )
    assert res_zero.trajectory[0].ending_stock == 50.0
    assert res_zero.trajectory[0].unmet_demand == 0.0
    assert res_zero.trajectory[0].coverage_state == CoverageState.COVERED

    # Demanda AUSENTE / DESCONHECIDA
    p_unknown = [DemandPeriod.unknown(0, ref_date, ref_date)]
    res_unk = project_availability(
        company_id=1, sku="SKU-7", reference_date=ref_date,
        initial_stock=pos, inbounds=[], demand_series=p_unknown,
    )
    assert res_unk.trajectory[0].ending_stock is None
    assert res_unk.trajectory[0].unmet_demand is None
    assert res_unk.trajectory[0].coverage_state == CoverageState.UNKNOWN


# ============================================================================
# CASO 8: Fonte só tem aduana, draft/cancelado, etapa ambígua
# ============================================================================
def test_caso_8_disqualification_reasons(test_db_session):
    """Caso 8: Fonte só tem aduana, draft/cancelado, etapa ambígua.

    Nenhuma entrada qualificada por inferência; motivo rastreável.
    """
    # Cria operação cancelada
    op_cancelled = ImportOperation(
        name="Op Cancelada",
        company_id=1,
        status="cancelled",
    )
    test_db_session.add(op_cancelled)
    test_db_session.commit()

    order_1 = PurchaseOrder(name="Cont 1", company_id=1, operation_id=op_cancelled.id)
    test_db_session.add(order_1)
    test_db_session.commit()

    item_1 = PurchaseItem(
        company_id=1, order_id=order_1.id, operation_id=op_cancelled.id,
        product_name="Prod 1", product_sku="SKU-CASO-8", quantity=100, ncm_code="1234"
    )
    test_db_session.add(item_1)

    # Cria operação só com data de aduana (Q01)
    op_aduana = ImportOperation(
        name="Op Só Aduana",
        company_id=1,
        status="aduana",
        approval_status="approved",
        date_aduana=datetime(2026, 7, 15, 12, 0, 0),
    )
    test_db_session.add(op_aduana)
    test_db_session.commit()

    order_2 = PurchaseOrder(name="Cont 2", company_id=1, operation_id=op_aduana.id)
    test_db_session.add(order_2)
    test_db_session.commit()

    item_2 = PurchaseItem(
        company_id=1, order_id=order_2.id, operation_id=op_aduana.id,
        product_name="Prod 2", product_sku="SKU-CASO-8", quantity=200, ncm_code="1234"
    )
    test_db_session.add(item_2)
    test_db_session.commit()

    state, inbounds = AvailabilityService.get_inbound_entries(
        test_db_session, company_id=1, sku="SKU-CASO-8"
    )

    assert state == ReadingState.SUCCESS
    assert len(inbounds) == 2

    # Nenhuma das duas deve estar qualificada!
    assert all(not e.is_qualified for e in inbounds)

    reasons = {e.disqualification_reason for e in inbounds}
    assert DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED in reasons
    assert DisqualificationReason.Q01_ADUANA_NOT_VENDABLE in reasons


# ============================================================================
# CASO 9: Mesmo SKU/ID em duas empresas; variantes distintas
# ============================================================================
def test_caso_9_tenant_isolation_and_variants(test_db_session):
    """Caso 9: Mesmo SKU/ID em duas empresas; variantes distintas.

    Nenhuma mistura de fontes ou quantidades.
    """
    # Estoque Empresa 1: 100 un
    inv_empresa_1 = Inventory(
        company_id=1, material_id=101, product_name="Produto Alpha",
        sku="SKU-COMPARTILHADO", quantity=100.0, reserved=0.0
    )
    # Estoque Empresa 2: 500 un do mesmo SKU
    inv_empresa_2 = Inventory(
        company_id=2, material_id=202, product_name="Produto Alpha",
        sku="SKU-COMPARTILHADO", quantity=500.0, reserved=50.0
    )
    test_db_session.add(inv_empresa_1)
    test_db_session.add(inv_empresa_2)
    test_db_session.commit()

    # Leitura Empresa 1
    _, pos_1 = AvailabilityService.get_stock_position(
        test_db_session, company_id=1, sku="SKU-COMPARTILHADO", allow_unverified_blocked=True
    )
    assert pos_1.physical_quantity == 100.0
    assert pos_1.vendable_quantity == 100.0

    # Leitura Empresa 2
    _, pos_2 = AvailabilityService.get_stock_position(
        test_db_session, company_id=2, sku="SKU-COMPARTILHADO", allow_unverified_blocked=True
    )
    assert pos_2.physical_quantity == 500.0
    assert pos_2.reserved_quantity == 50.0
    assert pos_2.vendable_quantity == 450.0

    # Variante de voltagem (127V vs 220V)
    op = ImportOperation(name="Op Volts", company_id=1, status="embarcado", approval_status="approved",
                         date_entregue=datetime(2026, 8, 1, 10, 0, 0))
    test_db_session.add(op)
    test_db_session.commit()

    order = PurchaseOrder(name="Cont Volts", company_id=1, operation_id=op.id)
    test_db_session.add(order)
    test_db_session.commit()

    item_volts = PurchaseItem(
        company_id=1, order_id=order.id, operation_id=op.id,
        product_name="Secador", product_sku="SKU-SECADOR",
        sku_127v="SKU-SECADOR-127V", sku_220v="SKU-SECADOR-220V",
        quantity=300, ncm_code="8516"
    )
    test_db_session.add(item_volts)
    test_db_session.commit()

    # Busca específica pela variante 127V
    _, inbounds_127v = AvailabilityService.get_inbound_entries(
        test_db_session, company_id=1, sku="SKU-SECADOR", variant_sku="SKU-SECADOR-127V"
    )
    assert len(inbounds_127v) == 1
    assert inbounds_127v[0].variant_sku == "SKU-SECADOR-127V"


# ============================================================================
# CASO 10: Horizonte curto e previsão semanal sem distribuição diária
# ============================================================================
def test_caso_10_short_horizon_and_weekly_granularity():
    """Caso 10: Horizonte curto e previsão semanal sem distribuição diária.

    Limite explícito; sem data diária ou cauda inventada.
    """
    ref_date = date(2026, 6, 1)

    # Horizonte semanal de 4 semanas
    weekly_demand = [
        DemandPeriod.known(0, date(2026, 6, 1), date(2026, 6, 7), 70.0),
        DemandPeriod.known(1, date(2026, 6, 8), date(2026, 6, 14), 70.0),
        DemandPeriod.known(2, date(2026, 6, 15), date(2026, 6, 21), 70.0),
        DemandPeriod.known(3, date(2026, 6, 22), date(2026, 6, 28), 70.0),
    ]

    pos = PhysicalStockPosition.from_quantities(physical=100.0, reserved=0.0, blocked=0.0)

    res = project_availability(
        company_id=1,
        sku="SKU-10",
        reference_date=ref_date,
        initial_stock=pos,
        inbounds=[],
        demand_series=weekly_demand,
        frequency="W",
    )

    # Exatamente 4 semanas calculadas, sem inventar quinta semana ou interpolação diária
    assert res.horizon_periods == 4
    assert len(res.trajectory) == 4
    assert res.frequency == "W"

    # Semana 1: 100 - 70 = 30
    assert res.trajectory[0].ending_stock == 30.0
    assert res.trajectory[0].coverage_state == CoverageState.COVERED

    # Semana 2: 30 - 70 = Déficit de 40
    assert res.trajectory[1].ending_stock == 0.0
    assert res.trajectory[1].unmet_demand == 40.0
    assert res.trajectory[1].coverage_state == CoverageState.DEFICIT
    assert res.first_stockout_date == date(2026, 6, 8)


# ============================================================================
# COMPATIBILIDADE: compute_cumulative_availability
# ============================================================================
def test_compute_cumulative_availability_function():
    """Verifies that the shared pure cumulative availability function produces identical math."""
    stock = 150.0
    inbound = [0.0, 50.0, 100.0, 0.0]
    expected = np.array([150.0, 200.0, 300.0, 300.0])

    actual = compute_cumulative_availability(stock, inbound)
    np.testing.assert_allclose(actual, expected)


# ============================================================================
# ADAPTER LUNETA: Detecção de déficit antes da chegada da compra
# ============================================================================
def test_luneta_adapter_detects_deficit_before_inbound(test_db_session):
    """Verifies that LunetaAvailabilityAdapter exposes has_deficit_before_inbound=True

    when stockout occurs before future purchase shipment arrives.
    """
    today = date.today()

    # Estoque físico: 20 un
    inv = Inventory(company_id=1, material_id=999, product_name="Widget", sku="WIDGET-01", quantity=20.0, reserved=0.0)
    test_db_session.add(inv)

    # Compra de 500 un chegando em 15 dias
    op = ImportOperation(
        name="Op Futura", company_id=1, status="embarcado", approval_status="approved",
        date_entregue=datetime.combine(today + timedelta(days=15), datetime.min.time())
    )
    test_db_session.add(op)
    test_db_session.commit()

    order = PurchaseOrder(name="Cont Futuro", company_id=1, operation_id=op.id)
    test_db_session.add(order)
    test_db_session.commit()

    item = PurchaseItem(company_id=1, order_id=order.id, operation_id=op.id, product_name="Widget", product_sku="WIDGET-01", quantity=500, ncm_code="1234")
    test_db_session.add(item)
    test_db_session.commit()

    # Ritmo de 5 un/dia: 20 un dura 4 dias. No dia 5 há ruptura. A compra chega no dia 15.
    ctx = LunetaAvailabilityAdapter.get_sku_availability_context(
        test_db_session,
        company_id=1,
        sku="WIDGET-01",
        reference_date=today,
        daily_run_rate=5.0,
        horizon_days=30,
    )

    assert ctx["metrics"]["coverage_days_accurate"] == 4
    assert ctx["metrics"]["has_deficit_before_inbound"] is True
    assert ctx["metrics"]["first_stockout_date"] == (today + timedelta(days=4)).isoformat()
    assert ctx["inbounds"]["qualified_count"] == 1
