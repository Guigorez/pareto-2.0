import io
import datetime
import zipfile
from unittest.mock import MagicMock, patch
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlmodel import SQLModel

from app.modules.inventory.models import ProductProfile, Inventory
from app.modules.sales.models import AdSpend, AdsPlan, AdsProductGroup, AdsProductGroupItem, Sale
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.ads_service import AdsService


def _create_synthetic_shopee_xlsx(rows: list[list[str]], single_cell_csv: bool = True) -> bytes:
    """Gera em memória um arquivo XLSX sintético compatível com os arquivos de exportação da Shopee."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
            "</Types>",
        )
        z.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>",
        )
        z.writestr(
            "xl/workbook.xml",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<sheets><sheet name="in" sheetId="1" id="rId1"/></sheets>'
            "</workbook>",
        )
        z.writestr(
            "xl/_rels/workbook.xml.rels",
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            "</Relationships>",
        )

        shared_strings: list[str] = []
        sheet_rows: list[str] = []

        for r_idx, r in enumerate(rows, 1):
            if single_cell_csv:
                import csv
                out = io.StringIO()
                csv.writer(out, delimiter=",").writerow(r)
                line_str = out.getvalue().strip()

                s_idx = len(shared_strings)
                shared_strings.append(line_str)
                sheet_rows.append(f'<row r="{r_idx}"><c t="s"><v>{s_idx}</v></c></row>')
            else:
                cell_xmls = []
                for val in r:
                    s_idx = len(shared_strings)
                    shared_strings.append(str(val))
                    cell_xmls.append(f'<c t="s"><v>{s_idx}</v></c>')
                sheet_rows.append(f'<row r="{r_idx}">{"".join(cell_xmls)}</row>')

        sst_parts = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">']
        for s in shared_strings:
            clean_s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            sst_parts.append(f"<si><t>{clean_s}</t></si>")
        sst_parts.append("</sst>")
        z.writestr("xl/sharedStrings.xml", "".join(sst_parts))

        sheet_xml = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<sheetData>{"".join(sheet_rows)}</sheetData>'
            "</worksheet>"
        )
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml)

    return buf.getvalue()


@pytest.fixture
def sqlite_db_session():
    """Cria um banco de dados SQLite sintético isolado em memória com tabelas de Ads."""
    engine = create_engine("sqlite:///:memory:", echo=False)
    # Cria tabelas relevantes
    SQLModel.metadata.create_all(engine, tables=[
        ProductProfile.__table__,
        Inventory.__table__,
        AdsProductGroup.__table__,
        AdsProductGroupItem.__table__,
        AdSpend.__table__,
        AdsPlan.__table__,
        Sale.__table__,
    ])
    Session = sessionmaker(bind=engine)
    session = Session()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


def test_xlsx_zero_dependency_extraction():
    """Valida que o extrator puro de XLSX lê corretamente linhas sem precisar de openpyxl."""
    data = [
        ["Relatório de Teste"],
        ["Período,15/10/2026 - 15/10/2026"],
        ["ID do produto", "Nome do Anúncio", "Despesas", "GMV"],
        ["101", "Produto A", "10,50", "100,00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(data, single_cell_csv=True)
    rows = AdsUploadService._extract_rows_from_xlsx_bytes(xlsx_bytes)
    assert len(rows) == 4
    assert "ID do produto" in rows[2]
    assert rows[3][0] == "101"
    assert rows[3][2] == "10,50"


def test_shopee_ads_preview_dry_run_no_database_writes():
    """Valida prévia sem escrita: confere períodos, mapeamentos, agregados e garante zero writes no banco."""
    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "101"
    p1.product_sku = "SKU-PROD-A"

    mock_query.all.side_effect = [
        [p1],  # profiles
        [],    # items
        [],    # legacy groups
        [],    # existing spends (manual collision check)
    ]

    csv_data = """Período: 15/10/2026 - 15/10/2026
#,Nome do Anúncio,Status,ID do produto,Impressões,Cliques,Despesas,GMV
1,GMV Max da Loja,Em Andamento,-,8000,200,"25,00","500,00"
2,Anúncio Produto A,Em Andamento,101,3000,80,"30,00","450,00"
3,Anúncio Não Mapeado,Em Andamento,999,1000,20,"15,00","150,00"
"""
    preview = AdsUploadService.preview_shopee_file(
        session=mock_session,
        company_id=1,
        content=csv_data.encode("utf-8"),
        filename="shopee_cpc.csv",
    )

    mock_session.add.assert_not_called()
    mock_session.commit.assert_not_called()
    mock_session.flush.assert_not_called()

    assert preview["success"] is True
    summary = preview["summary"]
    assert summary["format"] == "csv"
    assert summary["period_start"] == "2026-10-15"
    assert summary["period_end"] == "2026-10-15"
    assert summary["is_multi_day"] is False
    assert summary["matched_rows_count"] == 1
    assert summary["unmapped_rows_count"] == 1
    assert summary["aggregate_rows_count"] == 1

    assert summary["total_spent"] == 45.0
    assert summary["total_gmv"] == 600.0

    m = preview["matches"][0]
    assert m["product_sku"] == "SKU-PROD-A"
    assert m["spent"] == 30.0
    assert m["gmv"] == 450.0

    u = preview["unmapped_products"][0]
    assert u["shopee_product_id"] == "999"
    assert u["spent"] == 15.0

    agg = preview["aggregate_rows"][0]
    assert agg["name"] == "GMV Max da Loja"
    assert agg["excluded_from_spend_to_prevent_duplication"] is True
    assert preview["replace_policy_options"] == ["upsert"]


def test_overlap_prevention_gmv_max_campaign_not_doubled():
    """Valida conciliação centesimal e que a linha totalizadora de GMV Max não é duplicada com os itens."""
    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    p1 = MagicMock(spec=ProductProfile)
    p1.shopee_product_id = "5001"
    p1.product_sku = "SKU-MIXER-1"

    p2 = MagicMock(spec=ProductProfile)
    p2.shopee_product_id = "5002"
    p2.product_sku = "SKU-MIXER-2"

    mock_query.all.side_effect = [
        [p1, p2],
        [],
        [],
        [],    # existing spends (manual collision check)
    ]

    gmv_max_rows = [
        ["GMV Max da Loja"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Impressões", "Cliques", "CTR", "Conversões", "Conversões Diretas", "Despesas", "GMV"],
        ["1", "GMV Max da Loja", "-", "8230", "213", "2.59%", "6", "6", "27.13", "564.40"],
        ["2", "Mixer Novoon 250W", "5001", "2179", "68", "3.12%", "1", "1", "11.25", "74.90"],
        ["3", "Mixer Novoon 400W", "5002", "4890", "140", "2.86%", "5", "5", "15.19", "489.50"],
        ["4", "Air Fryer Sem Vendas", "5003", "1161", "5", "0.43%", "0", "0", "0.69", "0.00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(gmv_max_rows, single_cell_csv=True)

    preview = AdsUploadService.preview_shopee_file(
        session=mock_session,
        company_id=1,
        content=xlsx_bytes,
        filename="GMV_Max_Novoon.xlsx",
    )

    summary = preview["summary"]
    assert summary["report_type"] == "GMV_MAX"
    assert summary["overlap_risk_detected"] is True

    assert summary["total_spent"] == pytest.approx(27.13, rel=1e-2)
    assert summary["total_gmv"] == pytest.approx(564.40, rel=1e-2)

    assert len(summary["overlap_notes"]) >= 1
    assert "GMV Max da Loja" in summary["overlap_notes"][0]
    assert preview["aggregate_rows"][0]["excluded_from_spend_to_prevent_duplication"] is True


def test_multi_day_period_aggregate_rejection_of_synthetic_daily_split():
    """Valida que período agregado de múltiplos dias não inventa divisão diária artificial."""
    mock_session = MagicMock()
    mock_query = MagicMock()
    mock_session.query.return_value = mock_query
    mock_query.filter.return_value = mock_query

    mock_query.all.side_effect = [[], [], []]

    csv_data = """Período: 01/10/2026 - 15/10/2026
#,Nome do Anúncio,Status,ID do produto,Despesas,GMV
1,Air Fryer Multi Day,Em Andamento,2001,"150,00","1500,00"
"""
    preview = AdsUploadService.preview_shopee_file(
        session=mock_session,
        company_id=1,
        content=csv_data.encode("utf-8"),
        filename="shopee_range.csv",
    )

    summary = preview["summary"]
    assert summary["is_multi_day"] is True
    assert summary["period_start"] == "2026-10-01"
    assert summary["period_end"] == "2026-10-15"

    has_warning = any("Distribuição diária artificial não permitida" in note for note in summary["overlap_notes"])
    assert has_warning is True


def test_safe_upsert_preserves_manual_and_other_records(sqlite_db_session):
    """
    TESTE DE INTEGRAÇÃO EM SQLITE SINTÉTICO:
    Garante que:
    1) Não há deleção destrutiva (replace_period desabilitado).
    2) Registros manuais pré-existentes em outros SKUs são 100% preservados.
    3) Registros de outros canais (MERCADO_LIVRE, AMAZON) na mesma data permanecem intactos.
    4) Registros de outras empresas (multi-tenant) não sofrem vazamento.
    5) Registros de AdsPlan (planejamento) não são alterados.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    # 1. Popula Perfis
    session.add(ProductProfile(company_id=1, product_sku="SKU-SHOPEE-1", shopee_product_id="1001"))
    session.add(ProductProfile(company_id=1, product_sku="SKU-SHOPEE-2", shopee_product_id="1002"))
    session.commit()

    # 2. Cria registro manual em SKU-MANUAL no canal SHOPEE
    manual_spend = AdSpend(
        company_id=1,
        product_sku="SKU-MANUAL",
        channel="SHOPEE",
        spend_date=t_date,
        budget=100.0,
        spent=85.0,
        revenue=300.0,
        orders_with_ads=3,
        ads_category="MANUAL",
    )
    # 3. Cria registro em outro canal (MERCADO_LIVRE)
    meli_spend = AdSpend(
        company_id=1,
        product_sku="SKU-SHOPEE-1",
        channel="MERCADO_LIVRE",
        spend_date=t_date,
        budget=50.0,
        spent=45.0,
        revenue=250.0,
    )
    # 4. Cria registro em outra empresa (company_id=2)
    other_company_spend = AdSpend(
        company_id=2,
        product_sku="SKU-SHOPEE-1",
        channel="SHOPEE",
        spend_date=t_date,
        budget=200.0,
        spent=180.0,
    )
    # 5. Cria planejamento em AdsPlan
    plan = AdsPlan(
        company_id=1,
        product_sku="SKU-SHOPEE-1",
        channel="GLOBAL",
        period_type="daily",
        period_start=t_date,
        period_end=t_date,
        budget_amount=500.0,
    )
    session.add_all([manual_spend, meli_spend, other_company_spend, plan])
    session.commit()

    # Importa arquivo Shopee
    csv_data = """Período: 15/10/2026 - 15/10/2026
#,Nome do Anúncio,Status,ID do produto,Despesas,GMV,Impressões,Cliques
1,Shopee Prod 1,Em Andamento,1001,40.00,200.00,1000,50
2,Shopee Prod 2,Em Andamento,1002,60.00,400.00,2000,100
"""
    # Executa ingestão
    res = AdsUploadService.process_shopee_file(
        session=session,
        company_id=1,
        content=csv_data.encode("utf-8"),
        filename="shopee_day.csv",
        replace_policy="replace_period",  # Mesmo que cliente passe replace_period, motor executa upsert seguro
    )
    session.commit()

    assert res["success"] is True
    assert res["deleted_count"] == 0

    # Verifica que o registro manual em SKU-MANUAL CONTINUA EXISTINDO e intacto
    sp_manual = session.query(AdSpend).filter(
        AdSpend.company_id == 1,
        AdSpend.product_sku == "SKU-MANUAL",
        AdSpend.spend_date == t_date
    ).first()
    assert sp_manual is not None
    assert sp_manual.spent == 85.0
    assert sp_manual.ads_category == "MANUAL"

    # Verifica que o registro de MERCADO_LIVRE continua intacto
    sp_meli = session.query(AdSpend).filter(
        AdSpend.company_id == 1,
        AdSpend.channel == "MERCADO_LIVRE",
        AdSpend.spend_date == t_date
    ).first()
    assert sp_meli is not None
    assert sp_meli.spent == 45.0

    # Verifica que a outra empresa (company_id=2) continua intacta
    sp_c2 = session.query(AdSpend).filter(
        AdSpend.company_id == 2,
        AdSpend.spend_date == t_date
    ).first()
    assert sp_c2 is not None
    assert sp_c2.spent == 180.0

    # Verifica que o plano AdsPlan continua intacto
    plan_db = session.query(AdsPlan).filter(AdsPlan.company_id == 1).first()
    assert plan_db is not None
    assert plan_db.budget_amount == 500.0


def test_import_both_files_in_both_orders(sqlite_db_session):
    """
    TESTE DE IMPORTAÇÃO CRUZADA E REIMPORTAÇÃO EM AMBAS AS ORDENS:
    Ordem A: GMV Max primeiro, depois CPC (Dados Gerais)
    Ordem B: CPC primeiro, depois GMV Max
    Garante idempotência, conciliação e ausência de duplicação.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    # Cria perfis de SKU
    session.add(ProductProfile(company_id=1, product_sku="AF-12L", shopee_product_id="22393596245"))
    session.add(ProductProfile(company_id=1, product_sku="AF-45L", shopee_product_id="22598098387"))
    session.add(ProductProfile(company_id=1, product_sku="MIXER-250", shopee_product_id="58252255229"))
    session.add(ProductProfile(company_id=1, product_sku="MIXER-400", shopee_product_id="58252260232"))
    session.commit()

    # Cria CSV de GMV Max sintético
    gmv_rows = [
        ["GMV Max da Loja"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Impressões", "Cliques", "CTR", "Conversões", "Conversões Diretas", "Despesas", "GMV"],
        ["1", "GMV Max da Loja", "-", "8230", "213", "2.59%", "6", "6", "27.13", "564.40"],
        ["2", "Mixer 250", "58252255229", "2179", "68", "3.12%", "1", "1", "11.25", "74.90"],
        ["3", "Mixer 400", "58252260232", "4890", "140", "2.86%", "5", "5", "15.19", "489.50"],
    ]
    gmv_xlsx = _create_synthetic_shopee_xlsx(gmv_rows)

    # Cria CSV de Dados Gerais (CPC) sintético
    cpc_rows = [
        ["Relatório de Todos os Anúncios CPC - Shopee Brasil"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "Tipos de Anúncios", "ID do produto", "Criativo", "Método de Lance", "Posicionamento", "Data de Início", "Data de Encerramento", "Impressões", "Cliques", "CTR", "Adicionar ao carrinho", "Taxa de adição ao carrinho", "Conversões", "Conversões Diretas", "Taxa de Conversão", "Taxa de Conversão Direta", "Custo por Conversão", "Custo por Conversão Direta", "Itens Vendidos", "Itens Vendidos Diretos", "GMV", "Receita direta", "Despesas", "ROAS", "ROAS Direto", "ACOS", "ACOS Direto", "Impressões do Produto", "Cliques de Produtos", "CTR do Produto", "Voucher Amount", "Vouchered Sales"],
        ["1", "GMV Max da Loja", "Em Andamento", "", "-", "-", "Lance automático", "Todos", "02/06/2026", "Ilimitado", "8230", "213", "2.59%", "-", "-", "6", "6", "2.82%", "2.82%", "4.52", "4.52", "6", "6", "564.40", "564.40", "27.13", "20.80", "20.80", "4.81%", "4.81%", "-", "-", "-", "0.00", "0.00"],
        ["2", "Air Fryer 12L", "Em Andamento", "Anúncio", "22393596245", "-", "Meta", "Todos", "25/07/2025", "Ilimitado", "3660", "88", "2.40%", "7", "7.95%", "1", "1", "1.14%", "1.14%", "30.00", "30.00", "1", "1", "463.90", "463.90", "30.00", "15.46", "15.46", "6.47%", "6.47%", "-", "-", "-", "38.07", "463.90"],
        ["3", "Air Fryer 4.5L", "Em Andamento", "Anúncio", "22598098387", "-", "Meta", "Todos", "25/07/2025", "Ilimitado", "2368", "55", "2.32%", "4", "7.27%", "4", "4", "7.27%", "7.27%", "7.50", "7.50", "4", "4", "955.60", "955.60", "30.00", "31.85", "31.85", "3.14%", "3.14%", "-", "-", "-", "0.00", "0.00"],
    ]
    cpc_xlsx = _create_synthetic_shopee_xlsx(cpc_rows)

    # ORDEM A: GMV primeiro, depois CPC
    res_gmv = AdsUploadService.process_shopee_file(session, 1, gmv_xlsx, "gmv.xlsx")
    session.commit()
    assert res_gmv["inserted_count"] == 2

    res_cpc = AdsUploadService.process_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res_cpc["inserted_count"] == 2

    # Verifica total de registros em banco na data
    spends = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.spend_date == t_date).all()
    # Deve conter 4 SKUs distintos, sem linha agregada '-' gravada
    assert len(spends) == 4
    skus_in_db = {s.product_sku for s in spends}
    assert skus_in_db == {"AF-12L", "AF-45L", "MIXER-250", "MIXER-400"}

    # Total investido = 11.25 + 15.19 + 30.00 + 30.00 = 86.44
    assert sum(s.spent for s in spends) == pytest.approx(86.44, rel=1e-2)

    # REIMPORTAÇÃO (Idempotência): linhas idênticas não são "gravadas" nem "atualizadas"
    res_reimport = AdsUploadService.process_shopee_file(session, 1, gmv_xlsx, "gmv.xlsx")
    session.commit()
    assert res_reimport["inserted_count"] == 0
    assert res_reimport["updated_count"] == 0
    assert res_reimport["skipped_count"] == 2

    spends_after = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.spend_date == t_date).all()
    assert len(spends_after) == 4
    assert sum(s.spent for s in spends_after) == pytest.approx(86.44, rel=1e-2)

    # ORDEM B: CPC primeiro, depois GMV (usando company_id=2 para isolamento multi-empresa)
    session.add(ProductProfile(company_id=2, product_sku="AF-12L", shopee_product_id="22393596245"))
    session.add(ProductProfile(company_id=2, product_sku="AF-45L", shopee_product_id="22598098387"))
    session.add(ProductProfile(company_id=2, product_sku="MIXER-250", shopee_product_id="58252255229"))
    session.add(ProductProfile(company_id=2, product_sku="MIXER-400", shopee_product_id="58252260232"))
    session.commit()

    res_cpc_b = AdsUploadService.process_shopee_file(session, 2, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res_cpc_b["inserted_count"] == 2

    res_gmv_b = AdsUploadService.process_shopee_file(session, 2, gmv_xlsx, "gmv.xlsx")
    session.commit()
    assert res_gmv_b["inserted_count"] == 2

    spends_b = session.query(AdSpend).filter(AdSpend.company_id == 2, AdSpend.spend_date == t_date).all()
    assert len(spends_b) == 4
    assert {s.product_sku for s in spends_b} == {"AF-12L", "AF-45L", "MIXER-250", "MIXER-400"}
    assert sum(s.spent for s in spends_b) == pytest.approx(86.44, rel=1e-2)

    # REIMPORTAÇÃO na Ordem B
    res_reimport_cpc = AdsUploadService.process_shopee_file(session, 2, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res_reimport_cpc["inserted_count"] == 0
    assert res_reimport_cpc["updated_count"] == 0
    assert res_reimport_cpc["skipped_count"] == 2
    spends_b_after = session.query(AdSpend).filter(AdSpend.company_id == 2, AdSpend.spend_date == t_date).all()
    assert len(spends_b_after) == 4
    assert sum(s.spent for s in spends_b_after) == pytest.approx(86.44, rel=1e-2)


def test_ads_dashboard_kpis_handles_zero_denominators_as_none():
    """
    Valida get_dashboard:
    - Quando receita de ads é 0 -> acos é None, roas é None (NÃO 0.0 nem enganoso)
    - Quando faturamento de vendas é 0 -> tacos é None, margens são None
    """
    mock_session = MagicMock()
    mock_execute = MagicMock()
    mock_session.execute.return_value = mock_execute

    spend1 = MagicMock(spec=AdSpend)
    spend1.budget = 100.0
    spend1.spent = 50.0
    spend1.revenue = 0.0  # ZERO receita direta de Ads

    mock_execute.scalars.return_value.all.side_effect = [
        [spend1],  # AdSpends
        [],        # Sales (ZERO vendas no ERP)
        [],        # Plans
    ]

    with patch("app.modules.sales.analytics_service.AnalyticsService._get_financial_configs", return_value={}), \
         patch("app.modules.sales.analytics_service.AnalyticsService._get_inventory_costs", return_value={}), \
         patch("app.modules.sales.analytics_service.AnalyticsService._parse_sale_items", return_value=[]):

        kpis = AdsService.get_dashboard(
            session=mock_session,
            company_id=1,
            start_date=datetime.date(2026, 10, 1),
            end_date=datetime.date(2026, 10, 31),
        )

    assert kpis.total_spent == 50.0
    assert kpis.shopee_reported_revenue == 0.0
    assert kpis.total_sales_revenue == 0.0

    # Indicadores SEM denominador devem ser None (Indisponíveis)
    assert kpis.acos is None
    assert kpis.tacos is None
    assert kpis.roas is None
    assert kpis.cpa is None
    assert kpis.margin_with_ads is None
    assert kpis.margin_without_ads is None
    assert "Indisponível" in kpis.kpi_metadata["acos_base"]
    assert "Indisponível" in kpis.kpi_metadata["tacos_base"]


def test_process_shopee_file_blocks_missing_or_invalid_date_with_zero_writes(sqlite_db_session):
    """
    TESTE DE BLOQUEIO SEGURO DE DATAS:
    1) Data ausente -> Gravação bloqueada, levanta ValueError, ZERO escritas no banco.
    2) Formato inválido -> Gravação bloqueada, levanta ValueError, ZERO escritas no banco.
    3) Período agregado multi-dia -> Gravação bloqueada, levanta ValueError, ZERO escritas no banco.
    4) Prévia (dry-run) não quebra, explica o motivo no resumo e tem can_import=False.
    """
    session = sqlite_db_session
    session.add(ProductProfile(company_id=1, product_sku="MIXER-250", shopee_product_id="58252255229"))
    session.commit()

    # 1. Arquivo sem cabeçalho de período
    no_period_rows = [
        ["#", "Nome do Produto", "ID do produto", "Despesas", "GMV", "Impressões", "Cliques", "Conversões"],
        ["1", "Mixer 250", "58252255229", "11.25", "74.90", "2179", "68", "1"],
    ]
    no_period_xlsx = _create_synthetic_shopee_xlsx(no_period_rows)

    with pytest.raises(ValueError, match="Gravação bloqueada: Metadados de período ausentes"):
        AdsUploadService.process_shopee_file(session, 1, no_period_xlsx, "sem_periodo.xlsx")

    # Garante ZERO registros gravados
    assert session.query(AdSpend).count() == 0

    # Prévia do mesmo arquivo deve indicar can_import=False e date_valid=False sem estourar exceção
    preview_no_period = AdsUploadService.preview_shopee_file(session, 1, no_period_xlsx, "sem_periodo.xlsx")
    assert preview_no_period["summary"]["can_import"] is False
    assert preview_no_period["summary"]["date_valid"] is False
    assert "ausentes" in preview_no_period["summary"]["date_error"]
    assert session.query(AdSpend).count() == 0

    # 2. Arquivo com data em formato inválido
    bad_date_rows = [
        ["Período", "32/13/2026 a 35/13/2026"],
        ["#", "Nome do Produto", "ID do produto", "Despesas", "GMV", "Impressões", "Cliques", "Conversões"],
        ["1", "Mixer 250", "58252255229", "11.25", "74.90", "2179", "68", "1"],
    ]
    bad_date_xlsx = _create_synthetic_shopee_xlsx(bad_date_rows)

    with pytest.raises(ValueError, match="Gravação bloqueada: Formato de data inválido"):
        AdsUploadService.process_shopee_file(session, 1, bad_date_xlsx, "bad_date.xlsx")

    assert session.query(AdSpend).count() == 0

    # 3. Arquivo com período agregado de múltiplos dias (ex: 01/10/2026 a 15/10/2026)
    multiday_rows = [
        ["Período", "01/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Despesas", "GMV", "Impressões", "Cliques", "Conversões"],
        ["1", "Mixer 250", "58252255229", "11.25", "74.90", "2179", "68", "1"],
    ]
    multiday_xlsx = _create_synthetic_shopee_xlsx(multiday_rows)

    with pytest.raises(ValueError, match="Gravação bloqueada: Período agregado de múltiplos dias"):
        AdsUploadService.process_shopee_file(session, 1, multiday_xlsx, "multiday.xlsx")

    assert session.query(AdSpend).count() == 0

    preview_multiday = AdsUploadService.preview_shopee_file(session, 1, multiday_xlsx, "multiday.xlsx")
    assert preview_multiday["summary"]["can_import"] is False
    assert preview_multiday["summary"]["is_multi_day"] is True
    assert preview_multiday["summary"]["overlap_risk_detected"] is True
    assert any("múltiplos dias" in n for n in preview_multiday["summary"]["overlap_notes"])
    assert session.query(AdSpend).count() == 0


def test_upsert_exact_same_sku_preserves_manual_record_and_blocks_mutation(sqlite_db_session):
    """
    TESTE DE COLISÃO COM REGISTRO MANUAL (MESMO SKU, MESMA DATA, MESMO CANAL):
    Garante que:
    1) Se o usuário criou um registro manual com spent=120.0, revenue=850.0, budget=500.0,
       total_orders=25 e ads_category='MANUAL':
    2) Uma planilha com múltiplas linhas (uma colidente com o manual e outra sem colisão)
       é analisada pela prévia:
       - Prévia detecta 'has_manual_collision = True', can_import = False e lista o SKU colidente no resumo.
       - A linha do item colidente tem 'has_manual_collision = True'.
    3) Ao tentar executar process_shopee_file:
       - A gravação é BLOQUEADA levantando ValueError.
       - ZERO mutações são realizadas: nem o registro manual é alterado, nem o SKU sem colisão é gravado,
         nem nenhum AdsProductGroup ou AdsProductGroupItem é criado, nem nenhuma venda/custo é mutada.
       - Confirma isolamento multi-empresa e multi-canal.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    # SKU 1 (Colidente com MANUAL) e SKU 2 (Sem colisão)
    session.add(ProductProfile(company_id=1, product_sku="MIXER-250", shopee_product_id="58252255229"))
    session.add(ProductProfile(company_id=1, product_sku="AIRFRYER-4L", shopee_product_id="22393596245"))
    # Perfil em outra empresa para validar isolamento
    session.add(ProductProfile(company_id=2, product_sku="MIXER-250", shopee_product_id="58252255229"))
    session.commit()

    # Cria registro manual pré-existente com spent e revenue não-zero
    manual_record = AdSpend(
        company_id=1,
        product_sku="MIXER-250",
        channel="SHOPEE",
        spend_date=t_date,
        budget=500.0,
        spent=120.0,
        revenue=850.0,
        total_orders=25,
        orders_with_ads=8,
        impressions=4500,
        clicks=150,
        items_sold=10,
        ads_category="MANUAL",
        marketplace="SHOPEE",
    )
    # Cria uma venda no ERP para assegurar que nenhum custo de venda seja alterado
    test_sale = Sale(
        company_id=1,
        erp_order_id=99901,
        issue_date=t_date,
        total_value=850.0,
        total_cost=400.0,
        channel="SHOPEE",
        status="faturado",
        items_count=1,
    )
    session.add(manual_record)
    session.add(test_sale)
    session.commit()

    # Planilha contendo 2 produtos: MIXER-250 (colisão) e AIRFRYER-4L (sem colisão)
    shopee_rows = [
        ["GMV Max da Loja"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Impressões", "Cliques", "CTR", "Conversões", "Conversões Diretas", "Despesas", "GMV"],
        ["1", "GMV Max da Loja", "-", "8230", "213", "2.59%", "6", "6", "27.13", "564.40"],
        ["2", "Mixer 250", "58252255229", "2179", "68", "3.12%", "1", "1", "11.25", "74.90"],
        ["3", "Air Fryer 4L", "22393596245", "4890", "140", "2.86%", "5", "5", "15.19", "489.50"],
    ]
    shopee_xlsx = _create_synthetic_shopee_xlsx(shopee_rows)

    # 1. PRÉVIA
    preview = AdsUploadService.preview_shopee_file(session, 1, shopee_xlsx, "gmv.xlsx")
    assert preview["summary"]["has_manual_collision"] is True
    assert preview["summary"]["can_import"] is False
    assert "MIXER-250" in preview["summary"]["manual_collision_skus"]
    assert any("Colisão com registro manual" in n for n in preview["summary"]["overlap_notes"])

    mixer_match = [m for m in preview["matches"] if m["product_sku"] == "MIXER-250"][0]
    assert mixer_match["has_manual_collision"] is True

    af_match = [m for m in preview["matches"] if m["product_sku"] == "AIRFRYER-4L"][0]
    assert af_match["has_manual_collision"] is False

    # 2. EXECUÇÃO DE PROCESS_SHOPEE_FILE DEVE SER BLOQUEADA
    with pytest.raises(ValueError, match="Colisão detectada com registros manuais pré-existentes para os SKUs: MIXER-250"):
        AdsUploadService.process_shopee_file(session, 1, shopee_xlsx, "gmv.xlsx")

    # 3. VERIFICAÇÃO DE ZERO ESCRITA E INTEGRIDADE TOTAL
    # Garante que nenhum grupo foi criado
    assert session.query(AdsProductGroup).count() == 0
    assert session.query(AdsProductGroupItem).count() == 0

    # Garante que AIRFRYER-4L NÃO foi gravado parcialmente
    af_db = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "AIRFRYER-4L").first()
    assert af_db is None, "Nenhuma escrita parcial deve ocorrer quando há colisão!"

    # Garante que o registro MANUAL de MIXER-250 permaneceu 100% INTACTO
    rec = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-250").one()
    assert rec.budget == 500.0
    assert rec.spent == 120.0, "O spent manual de R$ 120.00 não pode ser sobrescrito!"
    assert rec.revenue == 850.0, "O revenue manual de R$ 850.00 não pode ser sobrescrito!"
    assert rec.total_orders == 25
    assert rec.orders_with_ads == 8
    assert rec.impressions == 4500
    assert rec.clicks == 150
    assert rec.items_sold == 10
    assert rec.ads_category == "MANUAL"

    # Garante que a venda no ERP permaneceu 100% intacta
    sale_db = session.query(Sale).filter(Sale.company_id == 1, Sale.erp_order_id == 99901).one()
    assert sale_db.total_cost == 400.0
    assert sale_db.total_value == 850.0

    # 4. ISOLAMENTO MULTI-EMPRESA: Company 2 importa o mesmo arquivo com sucesso
    res_company2 = AdsUploadService.process_shopee_file(session, 2, shopee_xlsx, "gmv.xlsx")
    assert res_company2["success"] is True
    assert res_company2["inserted_count"] == 1  # Apenas MIXER-250 mapeado na company 2


def test_shopee_divergent_telemetry_collision_detected_and_blocked_in_both_orders(sqlite_db_session):
    """
    TESTE DE COLISÃO ENTRE RELATÓRIOS CONCORRENTES (GMV MAX vs CPC/DADOS GERAIS):
    Cenário reportado pelo QA:
    - SKU AF-12L no mesmo dia (15/10/2026) e canal (SHOPEE).
    - GMV Max possui: Gasto R$ 15.00 e Receita R$ 150.00 (ads_category='CAMPANHA').
    - CPC (Dados Gerais) possui: Gasto R$ 35.00 e Receita R$ 450.00 (ads_category='DIARIO').

    Valida:
    1. Ordem A: GMV Max importado primeiro (15/150). CPC subsequente é detectado na prévia
       (can_import=False, has_divergent_collision=True) e BLOQUEADO na gravação com ValueError.
       Garante ZERO escritas parciais (registro permanece 15/150, 0 grupos de CPC criados).
    2. Ordem B: CPC importado primeiro (35/450). GMV Max subsequente é detectado na prévia
       (can_import=False, has_divergent_collision=True) e BLOQUEADO na gravação com ValueError.
       Garante ZERO escritas parciais (registro permanece 35/450, 0 grupos de GMV criados).
    3. Custos e dados de venda no ERP permanecem 100% intactos em ambas as ordens.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    # Configuração dos perfis de produto
    session.add(ProductProfile(company_id=1, product_sku="AF-12L", shopee_product_id="22393596245"))
    session.add(ProductProfile(company_id=2, product_sku="AF-12L", shopee_product_id="22393596245"))

    # Venda no ERP para assegurar que nenhum custo de venda seja alterado
    test_sale_1 = Sale(
        company_id=1,
        erp_order_id=88801,
        issue_date=t_date,
        total_value=500.0,
        total_cost=250.0,
        channel="SHOPEE",
        status="faturado",
        items_count=1,
    )
    session.add(test_sale_1)
    session.commit()

    # 1. Arquivo GMV Max: AF-12L tem Gasto R$ 15.00 e Receita R$ 150.00
    gmv_rows = [
        ["GMV Max da Loja"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Impressões", "Cliques", "CTR", "Conversões", "Conversões Diretas", "Despesas", "GMV"],
        ["1", "GMV Max da Loja", "-", "8000", "200", "2.50%", "5", "5", "15.00", "150.00"],
        ["2", "Air Fryer 12L", "22393596245", "8000", "200", "2.50%", "5", "5", "15.00", "150.00"],
    ]
    gmv_xlsx = _create_synthetic_shopee_xlsx(gmv_rows)

    # 2. Arquivo CPC (Dados Gerais): AF-12L tem Gasto R$ 35.00 e Receita R$ 450.00
    cpc_rows = [
        ["Relatório de Todos os Anúncios CPC - Shopee Brasil"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Air Fryer 12L", "Em Andamento", "22393596245", "4200", "110", "3", "35.00", "450.00"],
    ]
    cpc_xlsx = _create_synthetic_shopee_xlsx(cpc_rows)

    # -------------------------------------------------------------
    # ORDEM A: GMV Max importado primeiro, depois CPC tenta importar
    # -------------------------------------------------------------
    res_gmv_a = AdsUploadService.process_shopee_file(session, 1, gmv_xlsx, "gmv.xlsx")
    session.commit()
    assert res_gmv_a["success"] is True
    assert res_gmv_a["inserted_count"] == 1

    rec_a1 = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "AF-12L", AdSpend.spend_date == t_date).one()
    assert rec_a1.spent == 15.00
    assert rec_a1.revenue == 150.00
    assert rec_a1.ads_category == "CAMPANHA"

    # Prévia do CPC deve acusar colisão de telemetria concorrente e desabilitar importação
    preview_cpc_a = AdsUploadService.preview_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")
    assert preview_cpc_a["summary"]["can_import"] is False
    assert preview_cpc_a["summary"]["has_divergent_collision"] is True
    assert preview_cpc_a["summary"]["divergent_collision_skus"] == ["AF-12L"]
    assert preview_cpc_a["summary"]["overlap_risk_detected"] is True
    assert any("Colisão de telemetria concorrente detectada" in note for note in preview_cpc_a["summary"]["overlap_notes"])

    match_cpc = preview_cpc_a["matches"][0]
    assert match_cpc["product_sku"] == "AF-12L"
    assert match_cpc["has_divergent_collision"] is True

    # Tentativa de gravação do CPC deve ser bloqueada com ValueError antes de qualquer escrita
    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: AF-12L"):
        AdsUploadService.process_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")

    # Verificação pós-bloqueio na Ordem A:
    # 1) Registro permanece estritamente com dados do GMV Max (15/150)
    rec_a_after = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "AF-12L", AdSpend.spend_date == t_date).one()
    assert rec_a_after.spent == 15.00, "O gasto do GMV Max (R$ 15.00) não pode ser sobrescrito destrutivamente pelo CPC!"
    assert rec_a_after.revenue == 150.00, "A receita do GMV Max (R$ 150.00) não pode ser sobrescrita pelo CPC!"
    assert rec_a_after.ads_category == "CAMPANHA"

    # 2) Nenhum grupo de CPC criado
    cpc_groups_co1 = session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 1, AdsProductGroup.code.like("AUTO-%")).count()
    assert cpc_groups_co1 == 0, "Nenhum grupo de CPC pode ser criado em caso de colisão!"

    # 3) Custo e receita de venda no ERP intactos
    sale_co1 = session.query(Sale).filter(Sale.company_id == 1, Sale.erp_order_id == 88801).one()
    assert sale_co1.total_cost == 250.0
    assert sale_co1.total_value == 500.0

    # -------------------------------------------------------------
    # ORDEM B: CPC importado primeiro, depois GMV Max tenta importar (Company 2)
    # -------------------------------------------------------------
    res_cpc_b = AdsUploadService.process_shopee_file(session, 2, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res_cpc_b["success"] is True
    assert res_cpc_b["inserted_count"] == 1

    rec_b1 = session.query(AdSpend).filter(AdSpend.company_id == 2, AdSpend.product_sku == "AF-12L", AdSpend.spend_date == t_date).one()
    assert rec_b1.spent == 35.00
    assert rec_b1.revenue == 450.00
    assert rec_b1.ads_category == "DIARIO"

    # Prévia do GMV Max deve acusar colisão de telemetria concorrente e desabilitar importação
    preview_gmv_b = AdsUploadService.preview_shopee_file(session, 2, gmv_xlsx, "gmv.xlsx")
    assert preview_gmv_b["summary"]["can_import"] is False
    assert preview_gmv_b["summary"]["has_divergent_collision"] is True
    assert preview_gmv_b["summary"]["divergent_collision_skus"] == ["AF-12L"]
    assert preview_gmv_b["summary"]["overlap_risk_detected"] is True

    # Tentativa de gravação do GMV Max deve ser bloqueada com ValueError antes de qualquer escrita
    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: AF-12L"):
        AdsUploadService.process_shopee_file(session, 2, gmv_xlsx, "gmv.xlsx")

    # Verificação pós-bloqueio na Ordem B:
    rec_b_after = session.query(AdSpend).filter(AdSpend.company_id == 2, AdSpend.product_sku == "AF-12L", AdSpend.spend_date == t_date).one()
    assert rec_b_after.spent == 35.00, "O gasto do CPC (R$ 35.00) não pode ser sobrescrito destrutivamente pelo GMV Max!"
    assert rec_b_after.revenue == 450.00, "A receita do CPC (R$ 450.00) não pode ser sobrescrita pelo GMV Max!"
    assert rec_b_after.ads_category == "DIARIO"

    # Nenhum grupo de GMV Max criado na Company 2
    gmv_groups_co2 = session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 2, AdsProductGroup.code.like("CAMP-%")).count()
    assert gmv_groups_co2 == 0


def test_shopee_identical_reimport_preserves_idempotency_without_collision(sqlite_db_session):
    """
    TESTE DE REIMPORTAÇÃO IDÊNTICA (IDEMPOTÊNCIA E PRESERVAÇÃO MULTI-CANAL):
    Garante que reimportar exatamente o mesmo arquivo (ou dados idênticos com mesma categoria
    e mesmos valores financeiros) é permitido sem bloquear e sem duplicar linhas.
    Também garante que registros em outros canais (MERCADO_LIVRE) permanecem intactos.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="AF-12L", shopee_product_id="22393596245"))
    # Registro em outro canal (MERCADO_LIVRE) no mesmo SKU e data
    session.add(AdSpend(
        company_id=1,
        product_sku="AF-12L",
        channel="MERCADO_LIVRE",
        spend_date=t_date,
        budget=100.0,
        spent=45.0,
        ads_category="DIARIO",
    ))
    session.commit()

    cpc_rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Air Fryer 12L", "Em Andamento", "22393596245", "3000", "80", "1", "30.00", "400.00"],
    ]
    cpc_xlsx = _create_synthetic_shopee_xlsx(cpc_rows)

    # Primeira importação
    res1 = AdsUploadService.process_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res1["inserted_count"] == 1

    # Prévia de reimportação idêntica
    preview_reimport = AdsUploadService.preview_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")
    assert preview_reimport["summary"]["can_import"] is True
    assert preview_reimport["summary"]["has_divergent_collision"] is False
    assert len(preview_reimport["summary"]["divergent_collision_skus"]) == 0

    # Execução da reimportação idêntica
    res2 = AdsUploadService.process_shopee_file(session, 1, cpc_xlsx, "cpc.xlsx")
    session.commit()
    assert res2["success"] is True

    # Total de registros para AF-12L na data
    all_af = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "AF-12L", AdSpend.spend_date == t_date).all()
    assert len(all_af) == 2  # 1 SHOPEE e 1 MERCADO_LIVRE

    shp_rec = [r for r in all_af if r.channel == "SHOPEE"][0]
    assert shp_rec.spent == 30.0
    assert shp_rec.revenue == 400.00
    assert shp_rec.impressions == 3000
    assert shp_rec.clicks == 80

    ml_rec = [r for r in all_af if r.channel == "MERCADO_LIVRE"][0]
    assert ml_rec.spent == 45.0
    assert ml_rec.budget == 100.0


def test_shopee_zero_values_and_divergent_zero_collision(sqlite_db_session):
    """
    TESTE DE VALORES ZERADOS:
    1. Zeros idênticos: se um produto tem gasto 0.0 e receita 0.0 em ambos os arquivos,
       não há divergência financeira e a operação não bloqueia.
    2. Divergência de zero contra valor não-zero:
       - Se o banco já possui R$ 25.00 gastos e o arquivo informa R$ 0.00,
         isso É uma perda de telemetria destrutiva ('last-write-wins') e DEVE ser bloqueado.
       - Se o banco já possui R$ 0.00 e o arquivo informa R$ 25.00,
         isso É uma divergência de dados e DEVE ser bloqueado para evitar sobrescrita cega.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="MIXER-ZERO", shopee_product_id="11111111"))
    session.add(ProductProfile(company_id=1, product_sku="MIXER-SPEND", shopee_product_id="22222222"))
    session.commit()

    # 1. Teste de zeros idênticos
    # MIXER-ZERO com impressões > 0 mas gasto R$ 0.00 e GMV R$ 0.00
    zero_rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Zero", "Em Andamento", "11111111", "500", "0", "0", "0.00", "0.00"],
    ]
    zero_xlsx = _create_synthetic_shopee_xlsx(zero_rows)

    res_zero = AdsUploadService.process_shopee_file(session, 1, zero_xlsx, "zero.xlsx")
    session.commit()
    assert res_zero["inserted_count"] == 1

    rec_zero = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-ZERO").one()
    assert rec_zero.spent == 0.0
    assert rec_zero.revenue == 0.0

    # Reimportando zeros: permitido e idempotente
    preview_zero_reimport = AdsUploadService.preview_shopee_file(session, 1, zero_xlsx, "zero.xlsx")
    assert preview_zero_reimport["summary"]["can_import"] is True
    assert preview_zero_reimport["summary"]["has_divergent_collision"] is False

    # 2. Teste de divergência: banco tem R$ 25.00, arquivo novo informa R$ 0.00
    session.add(AdSpend(
        company_id=1,
        product_sku="MIXER-SPEND",
        channel="SHOPEE",
        spend_date=t_date,
        budget=50.0,
        spent=25.0,
        revenue=200.0,
        ads_category="DIARIO",
    ))
    session.commit()

    # Arquivo com MIXER-SPEND informando gasto 0.00 e GMV 0.00
    spend_as_zero_rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Spend", "Em Andamento", "22222222", "600", "0", "0", "0.00", "0.00"],
    ]
    spend_as_zero_xlsx = _create_synthetic_shopee_xlsx(spend_as_zero_rows)

    preview_div = AdsUploadService.preview_shopee_file(session, 1, spend_as_zero_xlsx, "spend_zero.xlsx")
    assert preview_div["summary"]["can_import"] is False
    assert preview_div["summary"]["has_divergent_collision"] is True
    assert "MIXER-SPEND" in preview_div["summary"]["divergent_collision_skus"]

    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: MIXER-SPEND"):
        AdsUploadService.process_shopee_file(session, 1, spend_as_zero_xlsx, "spend_zero.xlsx")

    # Garante que o gasto de R$ 25.00 NÃO foi apagado para R$ 0.00 (sem perda por last-write-wins)
    rec_spend = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-SPEND").one()
    assert rec_spend.spent == 25.0
    assert rec_spend.revenue == 200.0


def test_shopee_mixed_batch_atomic_block_zero_partial_writes(sqlite_db_session):
    """
    TESTE DE LOTE MISTO COM BLOQUEIO ATÔMICO TOTAL:
    Em um arquivo com múltiplos produtos:
    - SKU-NOVO: Não existe no banco (seria inserido).
    - SKU-COLLISION: Já existe com valor divergente (colisão).
    - SKU-IDENTICAL: Já existe com valor idêntico (não colide).

    Garante que:
    1. A prévia aponta especificamente o SKU colidente em 'matches' e 'summary'.
    2. A importação é 100% bloqueada com ValueError.
    3. ZERO escritas parciais:
       - SKU-NOVO NÃO é inserido no banco.
       - SKU-COLLISION permanece com seus valores originais intactos.
       - Nenhum grupo ou item de produto é persistido.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="SKU-NOVO", shopee_product_id="33333333"))
    session.add(ProductProfile(company_id=1, product_sku="SKU-COLLISION", shopee_product_id="44444444"))
    session.add(ProductProfile(company_id=1, product_sku="SKU-IDENTICAL", shopee_product_id="55555555"))

    # Registros pré-existentes
    session.add(AdSpend(
        company_id=1,
        product_sku="SKU-COLLISION",
        channel="SHOPEE",
        spend_date=t_date,
        budget=100.0,
        spent=20.0,
        revenue=200.0,
        ads_category="CAMPANHA",
    ))
    session.add(AdSpend(
        company_id=1,
        product_sku="SKU-IDENTICAL",
        channel="SHOPEE",
        spend_date=t_date,
        budget=100.0,
        spent=50.0,
        revenue=500.0,
        impressions=3000,
        clicks=100,
        orders_with_ads=5,
        ads_category="DIARIO",
    ))
    session.commit()

    # Planilha enviando os 3 produtos:
    mixed_rows = [
        ["Relatório de Todos os Anúncios CPC - Shopee Brasil"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Produto Novo", "Em Andamento", "33333333", "1000", "50", "2", "25.00", "300.00"],
        ["2", "Produto Colisão", "Em Andamento", "44444444", "2000", "80", "4", "40.00", "400.00"],
        ["3", "Produto Idêntico", "Em Andamento", "55555555", "3000", "100", "5", "50.00", "500.00"],
    ]
    mixed_xlsx = _create_synthetic_shopee_xlsx(mixed_rows)

    # 1. PRÉVIA
    preview = AdsUploadService.preview_shopee_file(session, 1, mixed_xlsx, "mixed.xlsx")
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["has_divergent_collision"] is True
    assert preview["summary"]["divergent_collision_skus"] == ["SKU-COLLISION"]

    m_novo = [m for m in preview["matches"] if m["product_sku"] == "SKU-NOVO"][0]
    assert m_novo["has_divergent_collision"] is False

    m_col = [m for m in preview["matches"] if m["product_sku"] == "SKU-COLLISION"][0]
    assert m_col["has_divergent_collision"] is True

    m_ident = [m for m in preview["matches"] if m["product_sku"] == "SKU-IDENTICAL"][0]
    assert m_ident["has_divergent_collision"] is False

    # 2. EXECUÇÃO DEVE SER BLOQUEADA
    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: SKU-COLLISION"):
        AdsUploadService.process_shopee_file(session, 1, mixed_xlsx, "mixed.xlsx")

    # 3. VERIFICAÇÃO DE ZERO ESCRITAS PARCIAIS
    # SKU-NOVO NÃO foi persistido
    assert session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "SKU-NOVO").first() is None

    # SKU-COLLISION permanece com valor original (20.00 / 200.00 / CAMPANHA)
    rec_col = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "SKU-COLLISION").one()
    assert rec_col.spent == 20.00
    assert rec_col.revenue == 200.00
    assert rec_col.ads_category == "CAMPANHA"

    # Nenhum grupo novo foi criado
    assert session.query(AdsProductGroup).count() == 0
    assert session.query(AdsProductGroupItem).count() == 0



def test_rejection_of_legacy_xls_binary_format(sqlite_db_session):
    """
    TESTE DE REJEIÇÃO DE FORMATO BINÁRIO LEGADO .XLS:
    Garante que arquivos com extensão .xls ou cabeçalho binário OLE/CFB (D0 CF 11 E0)
    sejam explicitamente rejeitados pelo backend, sem qualquer parsing nem escrita.
    """
    session = sqlite_db_session
    fake_biff_bytes = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1\x00\x00"

    with pytest.raises(ValueError, match="Formato binário legado .xls"):
        AdsUploadService.preview_shopee_file(session, 1, b"dados", "shopee_antigo.xls")

    with pytest.raises(ValueError, match="formato binário legado .xls"):
        AdsUploadService.preview_shopee_file(session, 1, fake_biff_bytes, "shopee_mascarado.xlsx")

    with pytest.raises(ValueError, match="Formato binário legado .xls"):
        AdsUploadService.process_shopee_file(session, 1, b"dados", "shopee_antigo.xls")



def test_shopee_all_metrics_comparison_prevents_silent_overwrite_on_zero_or_equal_money(sqlite_db_session):
    """
    CORRECAO DA FALHA 1 REPORTADA PELO QA:
    Garante que impressões, cliques, conversões, itens e adições ao carrinho
    sejam estritamente comparados.
    Valores financeiros iguais ou ambos zero NÃO podem permitir sobrescrita
    silenciosa de métricas divergentes.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="SKU-ZERO-MONEY", shopee_product_id="91111111"))
    session.add(ProductProfile(company_id=1, product_sku="SKU-EQUAL-MONEY", shopee_product_id="92222222"))
    session.commit()

    # 1. Caso Dinheiro Zero com Métricas Divergentes:
    # Banco possui 100 impressões e 5 cliques (gasto 0.0, gmv 0.0)
    session.add(AdSpend(
        company_id=1,
        product_sku="SKU-ZERO-MONEY",
        channel="SHOPEE",
        spend_date=t_date,
        budget=0.0,
        spent=0.0,
        revenue=0.0,
        impressions=100,
        clicks=5,
        orders_with_ads=0,
        ads_category="DIARIO",
    ))
    # 2. Caso Dinheiro Igual (R$ 15.00 / R$ 100.00) com Impressões/Cliques Divergentes:
    # Banco possui 800 impressões e 20 cliques
    session.add(AdSpend(
        company_id=1,
        product_sku="SKU-EQUAL-MONEY",
        channel="SHOPEE",
        spend_date=t_date,
        budget=50.0,
        spent=15.0,
        revenue=100.0,
        impressions=800,
        clicks=20,
        orders_with_ads=2,
        ads_category="DIARIO",
    ))
    session.commit()

    # Planilha enviando valores divergentes de funil para ambos os produtos:
    # - SKU-ZERO-MONEY: dinheiro continua zero, mas impressões=500 e cliques=25
    # - SKU-EQUAL-MONEY: dinheiro continua R$ 15.00 e R$ 100.00, mas impressões=2500 e cliques=75
    rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Anúncio Zero", "Em Andamento", "91111111", "500", "25", "0", "0.00", "0.00"],
        ["2", "Anúncio Equal", "Em Andamento", "92222222", "2500", "75", "2", "15.00", "100.00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")
    # Como os registros pré-existentes foram inseridos manualmente sem vínculo de grupo,
    # a origem não é comprovável, logo a importação DEVE ser bloqueada!
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["has_divergent_collision"] is True
    assert set(preview["summary"]["divergent_collision_skus"]) == {"SKU-ZERO-MONEY", "SKU-EQUAL-MONEY"}

    # Tentativa de gravação bloqueada com ValueError
    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs:"):
        AdsUploadService.process_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")

    # Garante que os registros no banco permaneceram 100% INTACTOS (sem sobrescrita silenciosa)
    rec_zero = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "SKU-ZERO-MONEY").one()
    assert rec_zero.impressions == 100, "Impressões pré-existentes não podem ser sobrescritas por dinheiro zero!"
    assert rec_zero.clicks == 5

    rec_eq = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "SKU-EQUAL-MONEY").one()
    assert rec_eq.impressions == 800, "Impressões pré-existentes não podem ser sobrescritas por dinheiro igual!"
    assert rec_eq.clicks == 20


def test_shopee_legitimate_update_same_report_different_hours_both_orders(sqlite_db_session):
    """
    CORRECAO DA FALHA 2 REPORTADA PELO QA:
    Atualização legítima do mesmo relatório em horários diferentes (re-exportação parcial vs final):
    1. Ordem A (Progressão Temporal Natural):
       - Usuário importa relatório parcial das 14h (gasto 12.00, gmv 80.00, impr 400, clicks 15, pedidos 1).
       - Usuário importa relatório final das 22h do mesmo dia (gasto 30.00, gmv 250.00, impr 1500, clicks 60, pedidos 3).
       - Valida: prévia antes/depois detalhada, atualização explícita autorizada (can_import=True),
         preservação de budget planejado e campos, e idempotência na re-importação das 22h.
    2. Ordem B (Prevenção de Sobrescrita Regressiva):
       - Usuário já possui dados consolidados das 22h no banco (company_id=2).
       - Tenta importar arquivo antigo/parcial das 14h (com valores inferiores).
       - Valida: detecção de sobrescrita regressiva, bloqueio seguro (can_import=False)
         e preservação integral dos dados consolidados das 22h no banco.
    """
    session = sqlite_db_session

    session.add(ProductProfile(company_id=1, product_sku="MIXER-PRO", shopee_product_id="77777777"))
    session.add(ProductProfile(company_id=2, product_sku="MIXER-PRO", shopee_product_id="77777777"))
    session.commit()

    # Relatório Parcial das 14h
    rows_14h = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Pro 14h", "Em Andamento", "77777777", "400", "15", "1", "12.00", "80.00"],
    ]
    xlsx_14h = _create_synthetic_shopee_xlsx(rows_14h)

    # Relatório Final das 22h (mesmo anúncio, mesma origem, valores consolidados maiores)
    rows_22h = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Pro 22h", "Em Andamento", "77777777", "1500", "60", "3", "30.00", "250.00"],
    ]
    xlsx_22h = _create_synthetic_shopee_xlsx(rows_22h)

    # -------------------------------------------------------------------------
    # ORDEM A: 14h primeiro, depois 22h atualiza legitimamente
    # -------------------------------------------------------------------------
    res_14h = AdsUploadService.process_shopee_file(session, 1, xlsx_14h, "shopee_14h.xlsx")
    session.commit()
    assert res_14h["inserted_count"] == 1
    assert res_14h["updated_count"] == 0

    rec_14h_db = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-PRO").one()
    assert rec_14h_db.spent == 12.00
    assert rec_14h_db.impressions == 400
    assert rec_14h_db.clicks == 15
    assert rec_14h_db.orders_with_ads == 1
    # Adiciona budget planejado para garantir que a atualização não o destrua
    rec_14h_db.budget = 150.0
    session.commit()

    # Prévia do arquivo das 22h: deve identificar atualização legítima com prévia antes/depois
    preview_22h = AdsUploadService.preview_shopee_file(session, 1, xlsx_22h, "shopee_22h.xlsx")
    summary = preview_22h["summary"]
    assert summary["can_import"] is True
    assert summary["has_divergent_collision"] is False
    assert summary["has_updates"] is True
    assert summary["updated_rows_count"] == 1
    assert "MIXER-PRO" in preview_22h["updated_skus"]

    match_item = preview_22h["matches"][0]
    assert match_item["action"] == "update"
    assert match_item["provenance_status"] == "proven_same_origin"
    assert match_item["before_metrics"]["spent"] == 12.00
    assert match_item["after_metrics"]["spent"] == 30.00
    assert match_item["diff_metrics"]["spent"] == 18.00
    assert match_item["diff_metrics"]["impressions"] == 1100
    assert match_item["diff_metrics"]["clicks"] == 45
    assert match_item["diff_metrics"]["orders"] == 2

    # Executa a atualização legítima das 22h
    res_22h = AdsUploadService.process_shopee_file(session, 1, xlsx_22h, "shopee_22h.xlsx")
    session.commit()
    assert res_22h["success"] is True
    assert res_22h["updated_count"] == 1

    # Confere dados consolidados no banco
    rec_22h_db = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-PRO").one()
    assert rec_22h_db.spent == 30.00
    assert rec_22h_db.revenue == 250.00
    assert rec_22h_db.impressions == 1500
    assert rec_22h_db.clicks == 60
    assert rec_22h_db.orders_with_ads == 3
    assert rec_22h_db.budget == 150.0, "Budget planejado deve ser preservado!"

    # IDEMPOTÊNCIA: Reimportar o arquivo das 22h novamente não deve colidir nem alterar dados
    preview_idemp = AdsUploadService.preview_shopee_file(session, 1, xlsx_22h, "shopee_22h.xlsx")
    assert preview_idemp["summary"]["can_import"] is True
    assert preview_idemp["summary"]["has_updates"] is False
    assert preview_idemp["matches"][0]["action"] == "identical"

    # -------------------------------------------------------------------------
    # ORDEM B: 22h primeiro (consolidado), depois tentativa de importar 14h (regressão)
    # -------------------------------------------------------------------------
    res_22h_co2 = AdsUploadService.process_shopee_file(session, 2, xlsx_22h, "shopee_22h.xlsx")
    session.commit()
    assert res_22h_co2["success"] is True

    # Prévia do arquivo das 14h (inferior): deve detectar sobrescrita regressiva e bloquear
    preview_14h_co2 = AdsUploadService.preview_shopee_file(session, 2, xlsx_14h, "shopee_14h.xlsx")
    assert preview_14h_co2["summary"]["can_import"] is False
    assert preview_14h_co2["summary"]["has_divergent_collision"] is True
    assert preview_14h_co2["summary"]["has_regressive_collision"] is True
    assert "MIXER-PRO" in preview_14h_co2["summary"]["regressive_collision_skus"]

    # Tentativa de gravação das 14h deve ser bloqueada
    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: MIXER-PRO"):
        AdsUploadService.process_shopee_file(session, 2, xlsx_14h, "shopee_14h.xlsx")

    # Garante que os dados consolidados das 22h na company 2 permanecem 100% INTACTOS
    rec_co2 = session.query(AdSpend).filter(AdSpend.company_id == 2, AdSpend.product_sku == "MIXER-PRO").one()
    assert rec_co2.spent == 30.00
    assert rec_co2.impressions == 1500
    assert rec_co2.clicks == 60


def test_shopee_same_category_ambiguous_origin_blocked_with_zero_mutation(sqlite_db_session):
    """
    CORRECAO DA FALHA: NÃO PRESUMIR QUE MESMA CATEGORIA É PROVA DE MESMA ORIGEM.
    Se um registro já existe com a mesma categoria ("DIARIO" ou "CAMPANHA"), mas
    não possui vínculo comprovável de grupo que ateste a mesma origem, a operação
    deve ser bloqueada para proteger contra sobrescrita silenciosa.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="MIXER-AMBIGUOUS", shopee_product_id="88888888"))
    session.commit()

    # Cria registro no banco com mesma categoria DIARIO, mas SEM grupo (ads_group_id=None)
    session.add(AdSpend(
        company_id=1,
        product_sku="MIXER-AMBIGUOUS",
        channel="SHOPEE",
        spend_date=t_date,
        budget=100.0,
        spent=20.0,
        revenue=120.0,
        impressions=600,
        clicks=25,
        orders_with_ads=2,
        ads_category="DIARIO",
        ads_group_id=None,
    ))
    session.commit()

    rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Ambíguo", "Em Andamento", "88888888", "1200", "50", "4", "40.00", "280.00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["has_divergent_collision"] is True
    assert preview["summary"]["has_ambiguous_collision"] is True
    assert "MIXER-AMBIGUOUS" in preview["summary"]["ambiguous_collision_skus"]
    assert any("Origem ambígua detectada" in note for note in preview["summary"]["overlap_notes"])

    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada para os SKUs: MIXER-AMBIGUOUS"):
        AdsUploadService.process_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")

    # Garante zero mutação no banco
    rec = session.query(AdSpend).filter(AdSpend.company_id == 1, AdSpend.product_sku == "MIXER-AMBIGUOUS").one()
    assert rec.spent == 20.0
    assert rec.impressions == 600
    assert rec.clicks == 25


def test_shopee_atomic_rollback_on_database_error(sqlite_db_session):
    """
    TESTE DE ROLLBACK ATÔMICO EM CASO DE ERRO DE EXECUÇÃO:
    Garante que falhas durante o processamento acionem session.rollback()
    sem deixar grupos órfãos ou registros parciais no banco de dados.
    """
    session = sqlite_db_session
    session.add(ProductProfile(company_id=1, product_sku="MIXER-ROLLBACK", shopee_product_id="66666666"))
    session.commit()

    rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Mixer Rollback", "Em Andamento", "66666666", "1000", "40", "2", "30.00", "200.00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(rows)

    # Simula falha de banco no AdsService.upsert_batch
    with patch.object(AdsService, "upsert_batch", side_effect=RuntimeError("Falha simulada de persistência/banco")):
        with pytest.raises(RuntimeError, match="Falha simulada de persistência/banco"):
            AdsUploadService.process_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")

    # Confere que o rollback garantiu ZERO registros e ZERO grupos persistidos
    assert session.query(AdSpend).filter(AdSpend.company_id == 1).count() == 0
    assert session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 1).count() == 0
    assert session.query(AdsProductGroupItem).filter(AdsProductGroupItem.company_id == 1).count() == 0


def test_shopee_ui_contracts_and_data_integrity(sqlite_db_session):
    """
    TESTE DE CONTRATOS DE UI E INTEGRIDADE DE TELEMETRIA:
    Valida que preview e confirm response satisfazem 100% dos contratos
    consumidos pelo frontend (ShopeeAdsImportDialog e shopee-ads-import-safety),
    incluindo detalhes antes/depois, formatação e flags de segurança.
    """
    session = sqlite_db_session
    t_date = datetime.date(2026, 10, 15)

    session.add(ProductProfile(company_id=1, product_sku="AF-12L", shopee_product_id="22393596245"))
    session.commit()

    # Cria grupo e registro inicial
    group = AdsProductGroup(
        company_id=1,
        code="SHP-22393596245",
        name="Air Fryer 12L",
        channel="SHOPEE",
        marketplace="SHOPEE",
        shopee_product_id="22393596245",
        status="active"
    )
    session.add(group)
    session.flush()

    spend = AdSpend(
        company_id=1,
        product_sku="AF-12L",
        channel="SHOPEE",
        spend_date=t_date,
        budget=100.0,
        spent=20.0,
        revenue=150.0,
        impressions=800,
        clicks=30,
        orders_with_ads=2,
        ads_category="DIARIO",
        ads_group_id=group.id,
    )
    session.add(spend)
    session.commit()

    # Re-export com métricas maiores
    rows = [
        ["Relatório CPC"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Air Fryer 12L", "Em Andamento", "22393596245", "1800", "75", "4", "45.00", "350.00"],
    ]
    xlsx_bytes = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")
    summary = preview["summary"]

    # Verificação de contratos de UI
    assert "filename" in summary
    assert "format" in summary
    assert "report_type" in summary
    assert "period_start" in summary
    assert "period_end" in summary
    assert "can_import" in summary
    assert summary["can_import"] is True
    assert "before_after_preview" in summary
    assert len(summary["before_after_preview"]) == 1

    b_a = summary["before_after_preview"][0]
    assert b_a["product_sku"] == "AF-12L"
    assert b_a["before"]["spent"] == 20.0
    assert b_a["after"]["spent"] == 45.0
    assert b_a["diff"]["spent"] == 25.0
    assert b_a["diff"]["impressions"] == 1000

    match_item = preview["matches"][0]
    assert "before_metrics" in match_item
    assert "after_metrics" in match_item
    assert "diff_metrics" in match_item
    assert match_item["action"] == "update"
    assert match_item["provenance_status"] == "proven_same_origin"

    # Confirmação de upload
    res = AdsUploadService.process_shopee_file(session, 1, xlsx_bytes, "cpc.xlsx")
    assert res["success"] is True
    assert res["updated_count"] == 1
    assert "updated_skus" in res
    assert res["updated_skus"] == ["AF-12L"]


def test_shopee_gmv_max_without_mapped_skus_cannot_confirm_or_create_empty_group(sqlite_db_session):
    session = sqlite_db_session
    rows = [
        ["GMV Max da Loja"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Produto", "ID do produto", "Impressões", "Cliques", "Despesas", "GMV"],
        ["1", "GMV Max da Loja", "-", "10", "2", "5.00", "20.00"],
        ["2", "Produto sem vínculo", "999999", "5", "1", "2.00", "8.00"],
    ]
    content = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, content, "synthetic-gmv-max.xlsx")
    assert preview["summary"]["report_type"] == "GMV_MAX"
    assert preview["summary"]["matched_rows_count"] == 0
    assert preview["summary"]["unmapped_rows_count"] == 1
    assert preview["summary"]["aggregate_rows_count"] == 1
    assert preview["summary"]["can_import"] is False

    with pytest.raises(ValueError, match="nenhum SKU do relatório está mapeado"):
        AdsUploadService.process_shopee_file(session, 1, content, "synthetic-gmv-max.xlsx")

    assert session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 1).count() == 0
    assert session.query(AdsProductGroupItem).filter(AdsProductGroupItem.company_id == 1).count() == 0
    assert session.query(AdSpend).filter(AdSpend.company_id == 1).count() == 0


def test_dados_gerais_paused_rows_preview_and_partial_confirmation(sqlite_db_session):
    session = sqlite_db_session
    session.add(ProductProfile(company_id=1, product_sku="SKU-MAPPED", shopee_product_id="101"))
    session.commit()

    rows = [
        ["Relatório de Dados Gerais"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["", "Totais", "-", "-", "300", "30", "3", "30.00", "300.00"],
        ["1", "Paused mapped synthetic item", "Pausado", "101", "100", "10", "1", "10.00", "100.00"],
        ["2", "Paused unmapped synthetic item", "Pausado", "202", "200", "20", "2", "20.00", "200.00"],
        ["3", "Zero synthetic item", "Pausado", "303", "0", "0", "0", "0.00", "0.00"],
    ]
    content = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, content, "synthetic-dados-gerais.xlsx")
    summary = preview["summary"]
    assert summary["report_type"] == "DADOS_GERAIS"
    assert summary["matched_rows_count"] == 1
    assert summary["unmapped_rows_count"] == 1
    assert summary["aggregate_rows_count"] == 1
    assert summary["valid_data_rows"] == 3
    assert len(preview["matches"]) == 1
    assert preview["matches"][0]["status"] == "Pausado"
    assert len(preview["unmapped_products"]) == 1
    assert preview["aggregate_rows"][0]["excluded_from_spend_to_prevent_duplication"] is True
    assert summary["total_spent"] == 30.0
    assert summary["total_gmv"] == 300.0
    assert summary["can_import"] is True

    result = AdsUploadService.process_shopee_file(session, 1, content, "synthetic-dados-gerais.xlsx")
    assert result["inserted_count"] == 1
    assert session.query(AdSpend).filter(AdSpend.company_id == 1).count() == 1
    saved = session.query(AdSpend).filter(AdSpend.company_id == 1).one()
    assert saved.product_sku == "SKU-MAPPED"
    assert saved.spent == 10.0
    assert session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 1).count() == 1
    assert session.query(AdsProductGroupItem).filter(AdsProductGroupItem.company_id == 1).count() == 1


def test_divergent_collision_for_paused_dados_gerais_row_blocks_all_writes(sqlite_db_session):
    session = sqlite_db_session
    session.add(ProductProfile(company_id=1, product_sku="SKU-PAUSED", shopee_product_id="101"))
    session.add(ProductProfile(company_id=1, product_sku="SKU-OTHER", shopee_product_id="202"))
    session.add(AdSpend(
        company_id=1,
        product_sku="SKU-PAUSED",
        channel="SHOPEE",
        spend_date=datetime.date(2026, 10, 15),
        spent=5.0,
        revenue=50.0,
        impressions=50,
        clicks=5,
        orders_with_ads=1,
        ads_category="CAMPANHA",
    ))
    session.commit()

    rows = [
        ["Relatório de Dados Gerais"],
        ["Período", "15/10/2026 - 15/10/2026"],
        ["#", "Nome do Anúncio", "Status", "ID do produto", "Impressões", "Cliques", "Conversões", "Despesas", "GMV"],
        ["1", "Paused colliding synthetic item", "Pausado", "101", "100", "10", "1", "10.00", "100.00"],
        ["2", "Other paused synthetic item", "Pausado", "202", "200", "20", "2", "20.00", "200.00"],
    ]
    content = _create_synthetic_shopee_xlsx(rows)

    preview = AdsUploadService.preview_shopee_file(session, 1, content, "synthetic-dados-gerais.xlsx")
    assert preview["summary"]["has_divergent_collision"] is True
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["divergent_collision_skus"] == ["SKU-PAUSED"]

    with pytest.raises(ValueError, match="Colisão de telemetria concorrente detectada"):
        AdsUploadService.process_shopee_file(session, 1, content, "synthetic-dados-gerais.xlsx")

    existing = session.query(AdSpend).filter(AdSpend.company_id == 1).all()
    assert len(existing) == 1
    assert existing[0].spent == 5.0
    assert existing[0].revenue == 50.0
    assert session.query(AdsProductGroup).filter(AdsProductGroup.company_id == 1).count() == 0
    assert session.query(AdsProductGroupItem).filter(AdsProductGroupItem.company_id == 1).count() == 0


@pytest.mark.parametrize(
    ("metric_column", "metric_value", "persisted_attribute"),
    [
        ("Cliques", "7", "clicks"),
        ("Adições ao carrinho", "4", "add_to_cart"),
    ],
)
def test_sparse_telemetry_rows_are_previewed_and_persisted(
    sqlite_db_session, metric_column, metric_value, persisted_attribute
):
    session = sqlite_db_session
    session.add(ProductProfile(company_id=1, product_sku="SKU-SPARSE", shopee_product_id="808"))
    session.commit()

    columns = [
        "ID do produto", "Nome do Anúncio", "Impressões", "Cliques",
        "Itens Vendidos Diretos", "Despesas", "GMV", "Adições ao carrinho",
    ]
    values = {
        "ID do produto": "808",
        "Nome do Anúncio": "Synthetic sparse telemetry",
        "Impressões": "0",
        "Cliques": "0",
        "Itens Vendidos Diretos": "0",
        "Despesas": "0.00",
        "GMV": "0.00",
        "Adições ao carrinho": "0",
    }
    values[metric_column] = metric_value
    content = _create_synthetic_shopee_xlsx([
        ["Período", "15/10/2026 - 15/10/2026"],
        columns,
        [values[column] for column in columns],
    ])

    preview = AdsUploadService.preview_shopee_file(session, 1, content, "synthetic-sparse.xlsx")
    assert preview["summary"]["matched_rows_count"] == 1
    assert preview["summary"]["unmapped_rows_count"] == 0
    assert len(preview["matches"]) == 1
    assert preview["matches"][0][persisted_attribute] == int(metric_value)
    assert preview["summary"]["can_import"] is True

    result = AdsUploadService.process_shopee_file(session, 1, content, "synthetic-sparse.xlsx")
    assert result["inserted_count"] == 1
    saved = session.query(AdSpend).filter(AdSpend.company_id == 1).one()
    assert getattr(saved, persisted_attribute) == int(metric_value)
