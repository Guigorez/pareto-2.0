"""Tests for TikTok Ads CSV/XLSX upload, date parsing, ID mapping, and grid ACOS/TACOS."""

import io
import json
import zipfile
from datetime import date

import pytest
from sqlmodel import Session, create_engine, select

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

SAMPLE_CSV = (
    "Nome do produto,ID do produto,Impulsionamento dos criativos ativo,Custo,Pedidos de SKU,Custo por pedido,Receita bruta,ROI,Moeda\n"
    "AIR FRYER FORNO 12L NOVOON,1738256861360391805,0,40.07,1,40.07,406.34,10.14,BRL\n"
    "Mini Air Fryer 2L RA220M 800W,1737787665317463677,0,19.21,2,9.60,303.14,15.78,BRL\n"
    "Air Fryer 2.5L RA311M 1000W,1737787743105156733,0,11.25,0,0.00,0.00,0.00,BRL\n"
).encode("utf-8")


def _build_minimal_xlsx(rows: list[list[str]]) -> bytes:
    """Builds a minimal valid OpenXML XLSX workbook matching TikTok export structure."""
    buf = io.BytesIO()
    row_xml = []
    for r_idx, row in enumerate(rows, start=1):
        cells = []
        for c_idx, val in enumerate(row):
            col_letter = chr(ord("A") + c_idx)
            escaped = str(val).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            cells.append(
                f'<c r="{col_letter}{r_idx}" t="inlineStr"><is><t>{escaped}</t></is></c>'
            )
        # Note: _extract_rows_from_xlsx_bytes reads <v>, so write sharedStrings instead for exact fidelity.
        row_xml.append(cells)

    shared: list[str] = []
    shared_index: dict[str, int] = {}
    sheet_rows = []
    for r_idx, row in enumerate(rows, start=1):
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

    ss_items = "".join(
        f"<si><t>{s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')}</t></si>"
        for s in shared
    )
    ss_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"{ss_items}</sst>"
    )
    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<sheetData>{''.join(sheet_rows)}</sheetData></worksheet>"
    )

    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("xl/sharedStrings.xml", ss_xml)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)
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


def test_extract_tiktok_date_from_filename_patterns():
    assert AdsUploadService._extract_tiktok_date_from_filename(
        "Product_data_2026-11-12_-_2026-11-12_-_Campaign_1878331700154385.xlsx"
    ) == (date(2026, 11, 12), date(2026, 11, 12), False, None)

    start, end, is_multi, err = AdsUploadService._extract_tiktok_date_from_filename(
        "Product_data_2026-11-01_-_2026-11-12_-_Campaign_1878331700154385.xlsx"
    )
    assert (start, end, is_multi) == (date(2026, 11, 1), date(2026, 11, 12), True)
    assert err is not None and "múltiplos dias" in err

    # Must not mistake digits inside 1878331700154385 for YYYYMMDD
    assert AdsUploadService._extract_tiktok_date_from_filename(
        "Product_data_Campaign_1878331700154385.xlsx"
    ) == (None, None, False, None)

    assert AdsUploadService._extract_tiktok_date_from_filename(
        "tiktok_12-11-2026.csv"
    ) == (date(2026, 11, 12), date(2026, 11, 12), False, None)


def test_tiktok_channel_normalization():
    assert normalize_channel_for_config("TIK TOK") == "TIKTOK"
    assert normalize_channel_for_config("TIKTOK NOVOON") == "TIKTOK"
    assert normalize_channel_for_config("TIKTOK ANIMO SHOP") == "TIKTOK"
    assert normalize_channel_for_config("TikTok Shop") == "TIKTOK"


def test_tiktok_preview_and_confirm_maps_by_id_and_computes_acos_tacos(session: Session):
    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-12L",
            tiktok_product_id="1738256861360391805",
        )
    )
    # Also test group-level fallback mapping for Mini Air Fryer
    mini_group = AdsProductGroup(
        company_id=1,
        code="GRP-MINI-2L",
        name="Mini Air Fryer 2L",
        channel="TIKTOK",
        marketplace="TIKTOK",
        tiktok_product_id="1737787665317463677",
    )
    session.add(mini_group)
    session.flush()
    session.add(
        AdsProductGroupItem(
            company_id=1,
            group_id=mini_group.id,
            product_sku="MINI-2L-127V",
            is_primary=True,
            allocation_weight=1.0,
        )
    )
    # ERP orders for 2026-11-12 on TIKTOK NOVOON (should normalize to TIKTOK)
    session.add(
        Sale(
            company_id=1,
            erp_order_id="TT-ORD-1",
            issue_date=date(2026, 11, 12),
            total_value=406.34,
            channel="TIKTOK NOVOON",
            status="APPROVED",
            items_count=1,
            items=json.dumps([{"code": "AF-12L", "name": "Air Fryer 12L", "quantity": 1, "price": 406.34, "total": 406.34}]),
        )
    )
    session.add(
        Sale(
            company_id=1,
            erp_order_id="TT-ORD-2",
            issue_date=date(2026, 11, 12),
            total_value=200.00,
            channel="TIKTOK",
            status="APPROVED",
            items_count=1,
            items=json.dumps([{"code": "AF-12L", "name": "Air Fryer 12L", "quantity": 1, "price": 200.00, "total": 200.00}]),
        )
    )
    session.commit()

    filename = "Product_data_2026-11-12_-_2026-11-12_-_Campaign_1878331700154385.csv"
    preview = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=SAMPLE_CSV,
        filename=filename,
    )

    assert preview["summary"]["period_start"] == "2026-11-12"
    assert preview["summary"]["date_source"] == "filename"
    assert preview["summary"]["can_import"] is True
    assert preview["summary"]["matched_rows_count"] == 2
    assert preview["summary"]["unmapped_rows_count"] == 1
    assert preview["unmapped_products"][0]["tiktok_product_id"] == "1737787743105156733"

    first_match = next(m for m in preview["matches"] if m["product_sku"] == "AF-12L")
    assert first_match["spent"] == pytest.approx(40.07)
    assert first_match["gmv"] == pytest.approx(406.34)
    assert first_match["orders"] == 1
    assert first_match["platform_roas"] == pytest.approx(10.14)

    result = AdsUploadService.process_tiktok_file(
        session=session,
        company_id=1,
        content=SAMPLE_CSV,
        filename=filename,
    )
    assert result["period"] == "2026-11-12"
    assert result["inserted_count"] == 2

    spends = session.exec(select(AdSpend).where(AdSpend.channel == "TIKTOK")).all()
    assert len(spends) == 2

    grid = AdsService.get_weekly_grid(
        session=session,
        company_id=1,
        week_start=date(2026, 11, 9),
    )
    af_row = next(r for r in grid if r.product_sku == "AF-12L" and r.channel == "TIKTOK")
    assert af_row.weekly_spent == pytest.approx(40.07)
    # Option 1 (ERP-anchored): 1 / 2 * 606.34 = 303.17, while raw sheet revenue stays 406.34 in DB
    assert af_row.weekly_revenue == pytest.approx(303.17)
    assert af_row.days[3].sources[0].revenue == pytest.approx(406.34)
    assert af_row.weekly_total_sales_revenue == pytest.approx(606.34)
    assert af_row.total_orders_with_ads == 1
    assert af_row.total_orders == 2
    # ACOS = 40.07 / 303.17 * 100 ≈ 13.22% -> 13.2% ; TACOS = 40.07 / 606.34 * 100 ≈ 6.61% -> 6.6%
    assert af_row.weekly_acos == pytest.approx(13.2, abs=0.1)
    assert af_row.weekly_tacos == pytest.approx(6.6, abs=0.1)


def test_tiktok_xlsx_manual_date_override_and_update_progression(session: Session):
    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-12L",
            tiktok_product_id="1738256861360391805",
        )
    )
    session.commit()

    xlsx_bytes = _build_minimal_xlsx([
        ["Nome do produto", "ID do produto", "Impulsionamento dos criativos ativo", "Custo", "Pedidos de SKU", "Custo por pedido", "Receita bruta", "ROI", "Moeda"],
        ["AIR FRYER FORNO 12L NOVOON", "1738256861360391805", "0", "40.07", "1", "40.07", "406.34", "10.14", "BRL"],
    ])

    # File without date in filename blocks until manual date provided
    no_date_preview = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=xlsx_bytes,
        filename="tiktok_export.xlsx",
    )
    assert no_date_preview["summary"]["date_valid"] is False
    assert no_date_preview["summary"]["can_import"] is False
    assert no_date_preview["summary"]["date_source"] == "missing"

    # Manual spend_date enables preview & import
    manual_preview = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=xlsx_bytes,
        filename="tiktok_export.xlsx",
        spend_date=date(2026, 11, 12),
    )
    assert manual_preview["summary"]["date_valid"] is True
    assert manual_preview["summary"]["can_import"] is True
    assert manual_preview["summary"]["date_source"] == "manual"

    AdsUploadService.process_tiktok_file(
        session=session,
        company_id=1,
        content=xlsx_bytes,
        filename="tiktok_export.xlsx",
        spend_date=date(2026, 11, 12),
    )

    # Identical re-upload is detected as identical
    identical_preview = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=xlsx_bytes,
        filename="Product_data_2026-11-12_-_2026-11-12.xlsx",
    )
    assert identical_preview["matches"][0]["action"] == "identical"

    # Higher metrics later same day trigger valid update with before/after diff
    updated_xlsx = _build_minimal_xlsx([
        ["Nome do produto", "ID do produto", "Impulsionamento dos criativos ativo", "Custo", "Pedidos de SKU", "Custo por pedido", "Receita bruta", "ROI", "Moeda"],
        ["AIR FRYER FORNO 12L NOVOON", "1738256861360391805", "0", "65.00", "2", "32.50", "812.68", "12.50", "BRL"],
    ])
    upd_preview = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=updated_xlsx,
        filename="Product_data_2026-11-12_-_2026-11-12.xlsx",
    )
    assert upd_preview["summary"]["has_updates"] is True
    assert upd_preview["matches"][0]["action"] == "update"
    assert upd_preview["summary"]["before_after_preview"][0]["diff"]["spent"] == pytest.approx(24.93)


def test_tiktok_missing_revenue_column_fails_when_cost_positive(session: Session):
    from fastapi import HTTPException

    session.add(
        ProductProfile(
            company_id=1,
            product_sku="AF-12L",
            tiktok_product_id="1738256861360391805",
        )
    )
    session.commit()

    unmapped_rev_csv = (
        "Nome do produto,ID do produto,Custo,Pedidos de SKU,Coluna Estanha\n"
        "AIR FRYER FORNO 12L NOVOON,1738256861360391805,40.07,1,406.34\n"
    ).encode("utf-8")
    fname = "Product_data_2026-11-15_-_2026-11-15.csv"

    with pytest.raises(HTTPException) as prev_exc:
        AdsUploadService.preview_tiktok_file(
            session=session,
            company_id=1,
            content=unmapped_rev_csv,
            filename=fname,
        )
    assert prev_exc.value.status_code == 400
    assert "receita/GMV" in prev_exc.value.detail

    with pytest.raises(HTTPException) as conf_exc:
        AdsUploadService.process_tiktok_file(
            session=session,
            company_id=1,
            content=unmapped_rev_csv,
            filename=fname,
        )
    assert conf_exc.value.status_code == 400
    assert session.exec(select(AdSpend)).all() == []


def test_tiktok_alerts_zero_revenue_with_spend_against_siblings_and_whole_file(session: Session):
    session.add_all([
        ProductProfile(company_id=1, product_sku="AF-12L", tiktok_product_id="101"),
        ProductProfile(company_id=1, product_sku="AF-5L", tiktok_product_id="102"),
        # Neighbor already saved in DB for the same date/channel with revenue > 0
        AdSpend(
            company_id=1,
            product_sku="AF-5L",
            channel="TIKTOK",
            marketplace="TIKTOK",
            spend_date=date(2026, 11, 15),
            spent=30.0,
            revenue=350.0,
            orders_with_ads=2,
        ),
    ])
    session.commit()

    partial_csv = (
        "Nome do produto,ID do produto,Custo,Pedidos de SKU,Receita bruta\n"
        "AIR FRYER 12L,101,55.00,0,0.00\n"
    ).encode("utf-8")
    preview_sibling = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=partial_csv,
        filename="Product_data_2026-11-15_-_2026-11-15.csv",
    )
    assert preview_sibling["summary"]["can_import"] is True
    assert preview_sibling["summary"]["zero_revenue_with_spend_skus"] == ["AF-12L"]
    assert any("AF-12L" in n and "outros SKUs" in n for n in preview_sibling["summary"]["overlap_notes"])

    # Another day without neighbor revenue: whole-file spend > 0 and gmv == 0 still warns clearly
    preview_file = AdsUploadService.preview_tiktok_file(
        session=session,
        company_id=1,
        content=partial_csv,
        filename="Product_data_2026-11-16_-_2026-11-16.csv",
    )
    assert preview_file["summary"]["can_import"] is True
    assert any("receita e pedidos zerados" in n for n in preview_file["summary"]["overlap_notes"])


def test_tiktok_preview_token_rejects_stale_confirm_and_counts_skips(session: Session):
    from fastapi import HTTPException

    session.add_all([
        ProductProfile(company_id=1, product_sku="AF-12L", tiktok_product_id="101"),
        ProductProfile(company_id=1, product_sku="AF-5L", tiktok_product_id="102"),
    ])
    session.commit()

    content = (
        "Nome do produto,ID do produto,Custo,Pedidos de SKU,Receita bruta\n"
        "AIR FRYER 12L,101,40.07,1,406.34\n"
        "AIR FRYER 5L,102,19.21,2,303.14\n"
    ).encode("utf-8")
    filename = "Product_data_2026-11-12_-_2026-11-12.csv"

    preview = AdsUploadService.preview_tiktok_file(
        session=session, company_id=1, content=content, filename=filename
    )
    token = preview["preview_token"]
    assert token

    first = AdsUploadService.process_tiktok_file(
        session=session, company_id=1, content=content, filename=filename, expected_token=token
    )
    assert first["inserted_count"] == 2

    with pytest.raises(HTTPException) as stale:
        AdsUploadService.process_tiktok_file(
            session=session, company_id=1, content=content, filename=filename, expected_token=token
        )
    assert stale.value.status_code == 409

    fresh = AdsUploadService.preview_tiktok_file(
        session=session, company_id=1, content=content, filename=filename
    )
    assert {match["action"] for match in fresh["matches"]} == {"identical"}

    repeated = AdsUploadService.process_tiktok_file(
        session=session,
        company_id=1,
        content=content,
        filename=filename,
        expected_token=fresh["preview_token"],
    )
    assert repeated["inserted_count"] == 0
    assert repeated["updated_count"] == 0
    assert repeated["skipped_count"] == 2
