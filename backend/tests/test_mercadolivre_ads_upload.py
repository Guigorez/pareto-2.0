"""Tests for Mercado Livre Ads CSV/XLSX upload, date parsing, MLB mapping, and grid ACOS/TACOS."""

import io
import json
import zipfile
from datetime import date

import pytest
from sqlmodel import Session, create_engine, select

from app.modules.finance.marketplace.models import MarketplaceSalesUpload  # noqa: F401
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.margin_engine import normalize_channel_for_config
from app.modules.sales.models import (
    AdSpend,
    AdsPlan,
    AdsProductGroup,
    AdsProductGroupItem,
    Sale,
    SaleItem,
)

SAMPLE_ML_CSV = """\ufeff,,,,,,,,,,,
,Confira em detalhes o desempenho dos seus anúncios patrocinados,,,,,,,,,,
,,,,,,,,,,,
,Publicidade,,,,,Informações do relatório de publicidade,,,,,
,,,,,,,,,,,
,,,,,,Tipo de relatório,,,,,Relatório de anúncios
,,,,,,Data de criação,,,,,24-nov-2026
,,,,,,Período,,,,,23 novembro 2026 - 23 novembro 2026 
,,,,,,Agrupamento de dados,,,,,Mensal
,,,,,,,,,,,
     Status,,,"Os anúncios patrocinados podem ter diferentes status ao longo do tempo.

Ativo: São os anúncios patrocinados que atualmente estão em circulação.

Pausado: São os anúncios patrocinados que não estão em circulação."
"     CPC 
     (Custo por clique)",,,"É o custo médio de cada clique recebido no seu anúncio patrocinado."
"Relatório de publicidade por anúncios patrocinados gerados em 24-nov-2026 
23 novembro 2026 - 23 novembro 2026  - Agrupados por mês",,,,,,"Métricas 
(Os valores das métricas correspondem a: 23 novembro 2026 - 23 novembro 2026  - Agrupados por mês)",,,,,,,,,,,,,
Desde,Até,Campanha,Título do anúncio patrocinado,Código do anúncio,Status,Impressões,Cliques,"CPC 
(Custo por clique)","CTR
(Click Through Rate)","CVR
(Conversion rate)","Receita
(Moeda local)","Investimento
(Moeda local)","ACOS
 (Investimento / Receitas)","ROAS
(Receitas / Investimento)",Vendas diretas,Vendas indiretas,"Vendas por publicidade
(Diretas + Indiretas)","Receita por vendas diretas
(Moeda Local)",Receita por vendas indiretas
23-nov-2026,23-nov-2026,Teste Todos,"Air Fryer 4,5l Novoon 1400w Grande Capacidade Ideal Família Preto 127v",MLB6465613092,Ativo,17966,27,0.17,0.15,-,0,4.59,-,-,0,0,0,0,0
23-nov-2026,23-nov-2026,Teste Todos,Air Fryer Novoon Preta 8l Digital 1800w Grande Família Preto 220v,MLB4534204107,Desativada,0,0,-,-,-,0,0,-,-,0,0,0,0,0
23-nov-2026,23-nov-2026,Teste Todos,"Air Fryer Preta 4,5l Digital Novoon 1400w Com Visor 3 Em 1 Preto 127v",MLB5245401485,Ativo,55458,38,0.17,0.07,-,0,6.64,-,-,0,0,0,0,0
23-nov-2026,23-nov-2026,Teste Todos,Fritadeira Elétrica Air Fryer 2.5 L Novoon 1000w Preta Preto 127v,MLB7844770118,Ativo,86181,106,0.18,0.12,0.94,198.9,19.08,9.59,10.43,1,0,1,198.9,0
23-nov-2026,23-nov-2026,Teste Todos,Mini Air Fryer 2l Compacta Novoon 800w Econômica Preto 220v,MLB4524560579,Ativo,89840,146,0.19,0.16,5.48,1265.2,27.25,2.15,46.43,8,0,8,1265.2,0
23-nov-2026,23-nov-2026,Teste Todos,Mini Air Fryer 2l Compacta Novoon 800w Econômica Preto 127v,MLB4519108927,Ativo,35863,31,0.21,0.09,6.45,347.8,6.59,1.89,52.78,2,0,2,347.8,0
""".encode("utf-8")


def _build_minimal_xlsx(rows: list[list[str]], extra_sheets: list[list[list[str]]] | None = None) -> bytes:
    buf = io.BytesIO()
    shared: list[str] = []
    shared_index: dict[str, int] = {}

    def encode_sheet(sheet_data: list[list[str]]) -> str:
        sheet_rows = []
        for r_idx, row in enumerate(sheet_data, start=1):
            cells = []
            for c_idx, val in enumerate(row):
                text = str(val)
                if text not in shared_index:
                    shared_index[text] = len(shared)
                    shared.append(text)
                idx = shared_index[text]
                col_letter = chr(ord("A") + c_idx)
                cells.append(f'<c r="{col_letter}{r_idx}" t="s"><v>{idx}</v></c>')
            sheet_rows.append(f'<row r="{r_idx}">{"".join(cells)}</row>')
        return (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"<sheetData>{''.join(sheet_rows)}</sheetData></worksheet>"
        )

    all_sheets = [rows, *(extra_sheets or [])]
    sheet_xmls = [encode_sheet(s) for s in all_sheets]

    ss_items = "".join(
        f"<si><t>{s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')}</t></si>"
        for s in shared
    )
    ss_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"{ss_items}</sst>"
    )

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("xl/sharedStrings.xml", ss_xml)
        for idx, s_xml in enumerate(sheet_xmls, start=1):
            zf.writestr(f"xl/worksheets/sheet{idx}.xml", s_xml)
    return buf.getvalue()


@pytest.fixture
def session(monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    for model in (
        ProductProfile,
        Inventory,
        AdsProductGroup,
        AdsProductGroupItem,
        AdSpend,
        AdsPlan,
        Sale,
        SaleItem,
    ):
        model.__table__.create(engine)
    monkeypatch.setattr(GoalsService, "get_goal_by_period", lambda *args, **kwargs: None)
    monkeypatch.setattr(AnalyticsService, "_get_financial_configs", lambda *args: {})
    monkeypatch.setattr(AnalyticsService, "_get_inventory_costs", lambda *args: {})
    with Session(engine) as db:
        yield db
    engine.dispose()


def test_ml_channel_and_date_normalization():
    assert normalize_channel_for_config("MERCADO LIVRE") == "ML"
    assert normalize_channel_for_config("MERCADO_LIVRE") == "ML"
    assert normalize_channel_for_config("MERCADOLIVRE") == "ML"
    assert AdsUploadService._normalize_ml_product_id("mlb-6465613092") == "MLB6465613092"
    assert AdsUploadService._extract_ml_dates("23 novembro 2026 - 23 novembro 2026 ") == [
        date(2026, 11, 23),
        date(2026, 11, 23),
    ]
    assert AdsUploadService._extract_ml_dates("23-nov-2026") == [date(2026, 11, 23)]


def test_ml_preview_and_confirm_maps_by_mlb_and_computes_acos_tacos(session: Session):
    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-25L-127V",
            ml_product_id="MLB-7844770118",
        )
    )
    # Multi-MLB mapping on one SKU + group-level fallback for Mini Air Fryer
    mini_group = AdsProductGroup(
        company_id=1,
        code="GRP-MINI-2L",
        name="Mini Air Fryer 2L",
        channel="ML",
        marketplace="ML",
        ml_product_id="MLB4524560579, MLB4519108927",
    )
    session.add(mini_group)
    session.flush()
    session.add(
        AdsProductGroupItem(
            company_id=1,
            group_id=mini_group.id,
            product_sku="MINI-2L-220V",
            is_primary=True,
            allocation_weight=1.0,
        )
    )
    # ERP orders on MERCADO LIVRE (normalizes to ML) for 2026-11-23
    session.add(
        Sale(
            company_id=1,
            erp_order_id="ML-ORD-1",
            issue_date=date(2026, 11, 23),
            total_value=198.90,
            channel="MERCADO LIVRE",
            status="APPROVED",
            items_count=1,
            items=json.dumps([{"code": "AF-25L-127V", "name": "Air Fryer 2.5L", "quantity": 1, "price": 198.90, "total": 198.90}]),
        )
    )
    session.add(
        Sale(
            company_id=1,
            erp_order_id="ML-ORD-2",
            issue_date=date(2026, 11, 23),
            total_value=201.10,
            channel="MERCADO",
            status="APPROVED",
            items_count=1,
            items=json.dumps([{"code": "AF-25L-127V", "name": "Air Fryer 2.5L", "quantity": 1, "price": 201.10, "total": 201.10}]),
        )
    )
    session.commit()

    preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=SAMPLE_ML_CSV,
        filename="Informe_de_publicidade_ml.csv",
    )

    assert preview["summary"]["period_start"] == "2026-11-23"
    assert preview["summary"]["period_end"] == "2026-11-23"
    assert preview["summary"]["date_valid"] is True
    assert preview["summary"]["date_source"] == "metadata"
    assert preview["summary"]["can_import"] is True
    # 6 rows in CSV, 1 is Desativada (all zeros -> skipped), 5 active rows -> 3 mapped (1 + 2), 2 unmapped
    assert preview["summary"]["valid_data_rows"] == 5
    assert preview["summary"]["matched_rows_count"] == 3
    assert preview["summary"]["unmapped_rows_count"] == 2
    assert {u["ml_product_id"] for u in preview["unmapped_products"]} == {"MLB6465613092", "MLB5245401485"}

    af_match = next(m for m in preview["matches"] if m["ml_product_id"] == "MLB7844770118")
    assert af_match["product_sku"] == "AF-25L-127V"
    assert af_match["campaign_name"] == "Teste Todos"
    assert af_match["spent"] == pytest.approx(19.08)
    assert af_match["gmv"] == pytest.approx(198.9)
    assert af_match["orders"] == 1
    assert af_match["platform_acos"] == pytest.approx(9.59)
    assert af_match["platform_roas"] == pytest.approx(10.43)

    result = AdsUploadService.process_ml_file(
        session=session,
        company_id=1,
        content=SAMPLE_ML_CSV,
        filename="Informe_de_publicidade_ml.csv",
    )
    assert result["period"] == "2026-11-23"
    # 2 distinct SKUs written (AF-25L-127V and aggregated MINI-2L-220V)
    assert result["inserted_count"] == 2

    spends = session.exec(select(AdSpend).where(AdSpend.channel == "ML")).all()
    assert len(spends) == 2

    mini_spend = next(s for s in spends if s.product_sku == "MINI-2L-220V")
    assert mini_spend.spent == pytest.approx(27.25 + 6.59)
    assert mini_spend.revenue == pytest.approx(1265.2 + 347.8)
    assert mini_spend.orders_with_ads == 10
    assert mini_spend.impressions == 89840 + 35863
    assert mini_spend.clicks == 146 + 31

    grid = AdsService.get_weekly_grid(
        session=session,
        company_id=1,
        week_start=date(2026, 11, 23),
    )
    af_row = next(r for r in grid if r.product_sku == "AF-25L-127V" and r.channel == "ML")
    assert af_row.weekly_spent == pytest.approx(19.08)
    # ERP-anchored ACOS: 1 / 2 * (198.90 + 201.10) = 200.00, while raw ML revenue stays 198.90
    assert af_row.weekly_revenue == pytest.approx(200.00)
    assert af_row.days[0].sources[0].revenue == pytest.approx(198.90)
    assert af_row.weekly_total_sales_revenue == pytest.approx(400.00)
    assert af_row.total_orders_with_ads == 1
    assert af_row.total_orders == 2
    assert af_row.weekly_acos == pytest.approx(9.5, abs=0.1)
    assert af_row.weekly_tacos == pytest.approx(4.8, abs=0.1)


def test_ml_multiday_blocked_and_incremental_update_on_xlsx(session: Session):
    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-25L-127V",
            ml_product_id="MLB7844770118",
        )
    )
    session.commit()

    multi_day_xlsx = _build_minimal_xlsx([
        ["Período", "01 novembro 2026 - 23 novembro 2026"],
        ["Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio", "Status", "Impressões", "Cliques", "Receita\n(Moeda local)", "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)"],
        ["01-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1000", "20", "198.9", "19.08", "1"],
    ])
    multi_preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=multi_day_xlsx,
        filename="ml_multiday.xlsx",
    )
    assert multi_preview["summary"]["is_multi_day"] is True
    assert multi_preview["summary"]["date_valid"] is False
    assert multi_preview["summary"]["can_import"] is False

    with pytest.raises(ValueError, match="múltiplos dias"):
        AdsUploadService.process_ml_file(
            session=session,
            company_id=1,
            content=multi_day_xlsx,
            filename="ml_multiday.xlsx",
        )

    day1_xlsx = _build_minimal_xlsx([
        ["Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio", "Status", "Impressões", "Cliques", "Receita\n(Moeda local)", "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)"],
        ["23-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1000", "20", "198.9", "19.08", "1"],
    ])
    AdsUploadService.process_ml_file(
        session=session,
        company_id=1,
        content=day1_xlsx,
        filename="ml_day1.xlsx",
    )

    identical_preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=day1_xlsx,
        filename="ml_day1.xlsx",
    )
    assert identical_preview["matches"][0]["action"] == "identical"

    day1_updated_xlsx = _build_minimal_xlsx([
        ["Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio", "Status", "Impressões", "Cliques", "Receita\n(Moeda local)", "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)"],
        ["23-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1500", "35", "397.8", "28.50", "2"],
    ])
    upd_preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=day1_updated_xlsx,
        filename="ml_day1_v2.xlsx",
    )
    assert upd_preview["summary"]["can_import"] is True
    assert upd_preview["matches"][0]["action"] == "update"
    assert upd_preview["summary"]["before_after_preview"][0]["diff"]["spent"] == pytest.approx(9.42)


def test_ml_multisheet_xlsx_and_semicolon_csv(session: Session):
    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-25L-127V",
            ml_product_id="MLB7844770118",
        )
    )
    session.commit()

    # Tab 1 has report metadata/glossary; Tab 2 has the ads table
    multisheet_xlsx = _build_minimal_xlsx(
        rows=[
            ["Publicidade", "Informações do relatório de publicidade"],
            ["Tipo de relatório", "Relatório de anúncios"],
            ["Período", "23 novembro 2026 - 23 novembro 2026"],
        ],
        extra_sheets=[
            [
                ["Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio", "Status", "Impressões", "Cliques", "Receita\n(Moeda local)", "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)"],
                ["23-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1000", "20", "198.9", "19.08", "1"],
            ],
            [
                ["Glossário extra", "Sem dados de tabela"],
            ],
        ],
    )
    preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=multisheet_xlsx,
        filename="ml_multisheet.xlsx",
    )
    assert preview["summary"]["period_start"] == "2026-11-23"
    assert preview["summary"]["can_import"] is True
    assert preview["summary"]["matched_rows_count"] == 1
    assert preview["summary"]["aggregate_rows_count"] == 0

    semicolon_csv = (
        "Período;23 novembro 2026 - 23 novembro 2026\n"
        "Glossário;Este texto tem, muitas, vírgulas, dentro, da, descrição, do, relatório\n"
        "Desde;Até;Campanha;Título do anúncio patrocinado;Código do anúncio;Status;Impressões;Cliques;Receita (Moeda local);Investimento (Moeda local);Vendas por publicidade\n"
        "23-nov-2026;23-nov-2026;Teste;Air Fryer 2.5L;MLB7844770118;Ativo;1000;20;198.9;19.08;1\n"
    ).encode("utf-8")
    semi_preview = AdsUploadService.preview_ml_file(
        session=session,
        company_id=1,
        content=semicolon_csv,
        filename="ml_semicolon.csv",
    )
    assert semi_preview["summary"]["can_import"] is True
    assert semi_preview["matches"][0]["ml_product_id"] == "MLB7844770118"


def test_ml_voltage_group_unifies_both_voltages_onto_primary_sku(session: Session):
    grp = AdsProductGroup(
        company_id=1,
        code="AIR_FRYER_2_LITROS",
        name="Air Fryer 2 litros",
        channel="GLOBAL",
        ml_product_id="MLB4519108927, MLB4524560579",
    )
    session.add(grp)
    session.flush()
    session.add_all([
        AdsProductGroupItem(company_id=1, group_id=grp.id, product_sku="5018", is_primary=True),
        AdsProductGroupItem(company_id=1, group_id=grp.id, product_sku="5019", is_primary=False),
    ])
    session.commit()

    csv_bytes = (
        "Período,23 novembro 2026 - 23 novembro 2026\n"
        "Desde,Até,Campanha,Título do anúncio patrocinado,Código do anúncio,Status,Impressões,Cliques,Receita (Moeda local),Investimento (Moeda local),Vendas por publicidade\n"
        "23-nov-2026,23-nov-2026,Teste,Mini Air Fryer 127v,MLB4519108927,Ativo,35863,31,347.8,6.59,2\n"
        "23-nov-2026,23-nov-2026,Teste,Mini Air Fryer 220v,MLB4524560579,Ativo,89840,146,1265.2,27.25,8\n"
    ).encode("utf-8")

    result = AdsUploadService.process_ml_file(
        session=session,
        company_id=1,
        content=csv_bytes,
        filename="ml_voltages.csv",
    )
    assert result["inserted_count"] == 1
    spends = session.exec(select(AdSpend).where(AdSpend.channel == "ML")).all()
    assert len(spends) == 1
    assert spends[0].product_sku == "5018"
    assert spends[0].ads_group_id == grp.id
    assert spends[0].spent == pytest.approx(33.84)
    assert spends[0].revenue == pytest.approx(1613.0)
    assert spends[0].orders_with_ads == 10
    assert spends[0].impressions == 35863 + 89840
    assert spends[0].clicks == 31 + 146


def test_ml_preview_token_rejects_stale_confirm_and_counts_skips(session: Session):
    from fastapi import HTTPException

    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-25L-127V",
            ml_product_id="MLB7844770118",
        )
    )
    session.commit()

    day_xlsx = _build_minimal_xlsx([
        ["Desde", "Até", "Campanha", "Título do anúncio patrocinado", "Código do anúncio", "Status", "Impressões", "Cliques", "Receita\n(Moeda local)", "Investimento\n(Moeda local)", "Vendas por publicidade\n(Diretas + Indiretas)"],
        ["23-nov-2026", "23-nov-2026", "Teste", "Air Fryer 2.5L", "MLB7844770118", "Ativo", "1000", "20", "198.9", "19.08", "1"],
    ])
    filename = "ml_day_token.xlsx"

    preview = AdsUploadService.preview_ml_file(
        session=session, company_id=1, content=day_xlsx, filename=filename
    )
    token = preview["preview_token"]
    assert token

    first = AdsUploadService.process_ml_file(
        session=session, company_id=1, content=day_xlsx, filename=filename, expected_token=token
    )
    assert first["inserted_count"] == 1

    with pytest.raises(HTTPException) as stale:
        AdsUploadService.process_ml_file(
            session=session, company_id=1, content=day_xlsx, filename=filename, expected_token=token
        )
    assert stale.value.status_code == 409

    fresh = AdsUploadService.preview_ml_file(
        session=session, company_id=1, content=day_xlsx, filename=filename
    )
    assert fresh["matches"][0]["action"] == "identical"

    repeated = AdsUploadService.process_ml_file(
        session=session,
        company_id=1,
        content=day_xlsx,
        filename=filename,
        expected_token=fresh["preview_token"],
    )
    assert repeated["inserted_count"] == 0
    assert repeated["updated_count"] == 0
    assert repeated["skipped_count"] == 1
