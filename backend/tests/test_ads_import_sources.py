import csv
import io
from datetime import date

import pytest
from fastapi import HTTPException
from sqlmodel import Session, SQLModel, create_engine, select

from app.modules.finance.marketplace.models import MarketplaceSalesUpload  # noqa: F401
from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.sales.ads_import_service import AdsImportService
from app.modules.sales.ads_service import AdsService
from app.modules.sales.goals_service import GoalsService
from app.modules.sales.models import (
    AdSpend, AdsImportBatch, AdsImportContribution, AdsProductGroup, AdsProductGroupItem, Sale, SaleItem,
)
from app.modules.sales.schemas import AdSpendCreate

DAY = date(2026, 11, 15)


@pytest.fixture
def db(monkeypatch):
    engine = create_engine("sqlite:///:memory:")
    SQLModel.metadata.create_all(engine, tables=[
        ProductProfile.__table__, Inventory.__table__, Sale.__table__, SaleItem.__table__,
        AdsProductGroup.__table__, AdsProductGroupItem.__table__, AdSpend.__table__,
        AdsImportBatch.__table__, AdsImportContribution.__table__,
    ])
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    monkeypatch.setattr(GoalsService, "get_goal_by_period", lambda *args, **kwargs: None)
    with Session(engine) as session:
        for company in (1, 2):
            session.add(AdsProductGroup(id=company, company_id=company, code="FRYER", name="Air Fryer", channel="GLOBAL", shopee_product_id="1001"))
            session.add_all([
                AdsProductGroupItem(company_id=company, group_id=company, product_sku="127V", is_primary=True),
                AdsProductGroupItem(company_id=company, group_id=company, product_sku="220V"),
            ])
        session.commit()
        yield session
    engine.dispose()


def report(kind="GMV_MAX", spend=100, revenue=1000, duplicate=False):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["GMV Max da Loja" if kind == "GMV_MAX" else "Relatório de Todos os Anúncios CPC - Shopee Brasil"])
    writer.writerow(["Período", "15/11/2026 - 15/11/2026"])
    if kind == "GMV_MAX":
        writer.writerow(["Nome do Produto", "ID do produto", "Despesas", "GMV", "Impressões", "Cliques", "Conversões", "Itens Vendidos"])
        row = ["Air Fryer", "1001", spend, revenue, 100, 10, 2, 2]
    else:
        writer.writerow(["Nome do Produto", "Nome do Anúncio", "ID do produto", "Despesas", "GMV", "Impressões", "Cliques", "Conversões", "Itens Vendidos"])
        row = ["Air Fryer", "Air Fryer", "1001", spend, revenue, 100, 10, 2, 2]
    writer.writerow(row)
    if duplicate:
        writer.writerow(row)
    return out.getvalue().encode()


def apply(db, content, mode="update", distinct=False, company=1, filename="report.csv"):
    preview = AdsImportService.preview(db, company, content, filename, mode, distinct)
    assert not preview["reconciliation"]["errors"], preview["reconciliation"]
    return AdsImportService.confirm(db, company, content, filename, mode, preview["reconciliation"]["preview_token"], distinct)


def records(db, model):
    return list(db.execute(select(model)).scalars())


def test_merge_distinct_sources_and_repeated_renamed_upload_is_a_noop(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report("DADOS_GERAIS", 30, 300), "cpc.csv", "merge", True)
    assert preview["reconciliation"]["rows"][0]["before"]["spent"] == 100
    assert preview["reconciliation"]["rows"][0]["after"]["spent"] == 130
    apply(db, report("DADOS_GERAIS", 30, 300), "merge", True)
    for _ in range(3):
        result = apply(db, report("DADOS_GERAIS", 30, 300, duplicate=True), "merge", True, filename="renamed.csv")
        assert result["no_changes"]
    assert len(records(db, AdsImportBatch)) == 2
    assert len(records(db, AdsImportContribution)) == 2
    [spend] = records(db, AdSpend)
    assert spend.spent == 130
    assert spend.revenue == 1300
    assert spend.product_sku == "127V"
    assert spend.ads_group_id == 1
    assert {r.product_sku for r in records(db, AdsProductGroupItem) if r.company_id == 1} == {"127V", "220V"}


def test_update_replaces_only_one_origin_including_lower_corrections(db):
    apply(db, report())
    apply(db, report("DADOS_GERAIS", 30, 300), "merge", True)
    apply(db, report(spend=120, revenue=1100))
    assert records(db, AdSpend)[0].spent == 150
    apply(db, report(spend=10, revenue=100))
    assert records(db, AdSpend)[0].spent == 40
    assert records(db, AdSpend)[0].revenue == 400
    assert len(records(db, AdsImportContribution)) == 2


def test_same_origin_cannot_be_added_as_another_campaign(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report(spend=120), "different.csv", "merge", True)
    assert not preview["summary"]["can_import"]
    assert "Atualizar" in " ".join(preview["reconciliation"]["errors"])
    assert records(db, AdSpend)[0].spent == 100


def test_merge_requires_distinct_campaign_confirmation(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report("DADOS_GERAIS", 30, 300), "cpc.csv", "merge")
    assert not preview["summary"]["can_import"]
    assert preview["reconciliation"]["requires_distinct_confirmation"]


def test_legacy_gmv_baseline_is_preserved_when_cpc_is_added(db):
    db.add(AdsProductGroup(id=3, company_id=1, code="CAMP-GMV Max da Loja", name="GMV Max da Loja", channel="SHOPEE"))
    db.add(AdSpend(company_id=1, product_sku="127V", channel="SHOPEE", spend_date=DAY,
        ads_group_id=3, ads_category="CAMPANHA", spent=100, revenue=1000, budget=80,
        impressions=100, clicks=10, orders_with_ads=2, items_sold=2))
    db.commit()
    apply(db, report("DADOS_GERAIS", 30, 300), "merge", True)
    assert records(db, AdSpend)[0].spent == 130
    assert records(db, AdSpend)[0].budget == 80
    assert len(records(db, AdsImportContribution)) == 2
    assert apply(db, report())["no_changes"]


def test_manual_or_unknown_legacy_data_is_never_overwritten(db):
    db.add(AdSpend(company_id=1, product_sku="127V", channel="SHOPEE", spend_date=DAY,
                    ads_category="MANUAL", spent=100, revenue=1000))
    db.commit()
    preview = AdsImportService.preview(db, 1, report(), "r.csv", "update")
    assert not preview["summary"]["can_import"]
    with pytest.raises(ValueError):
        AdsImportService.confirm(db, 1, report(), "r.csv", "update", preview["reconciliation"]["preview_token"])
    assert records(db, AdSpend)[0].spent == 100
    assert not records(db, AdsImportBatch)


def test_stale_preview_is_rejected_before_any_write(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report(spend=120), "r.csv", "update")
    apply(db, report(spend=110))
    with pytest.raises(HTTPException) as exc:
        AdsImportService.confirm(db, 1, report(spend=120), "r.csv", "update", preview["reconciliation"]["preview_token"])
    assert exc.value.status_code == 409
    assert records(db, AdSpend)[0].spent == 110
    assert len(records(db, AdsImportBatch)) == 2


def test_failure_rolls_back_receipt_projection_and_contributions(db, monkeypatch):
    preview = AdsImportService.preview(db, 1, report(), "r.csv", "update")
    original = AdsService.upsert_batch
    def fail(*args, **kwargs):
        original(*args, **kwargs)
        raise RuntimeError("injected failure")
    monkeypatch.setattr(AdsService, "upsert_batch", fail)
    with pytest.raises(RuntimeError):
        AdsImportService.confirm(db, 1, report(), "r.csv", "update", preview["reconciliation"]["preview_token"])
    assert not records(db, AdSpend)
    assert not records(db, AdsImportBatch)
    assert not records(db, AdsImportContribution)


def test_company_isolation_and_no_aggregate_manual_overwrite(db):
    apply(db, report())
    apply(db, report(spend=50), company=2)
    assert {r.company_id: r.spent for r in records(db, AdSpend)} == {1: 100, 2: 50}
    with pytest.raises(ValueError, match="origens"):
        AdsService.upsert_batch(db, 1, [AdSpendCreate(product_sku="127V", channel="SHOPEE", spend_date=DAY, spent=999)])


def test_replace_mode_overwrites_other_imported_source_and_preserves_manual_guard(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report("DADOS_GERAIS", 40, 400), "cpc.csv", "update")
    assert preview["reconciliation"]["conflict_type"] == "cross_source"
    assert preview["reconciliation"]["cross_source_skus"] == ["127V"]

    result = apply(db, report("DADOS_GERAIS", 40, 400), mode="replace", filename="cpc.csv")
    assert result["replace_policy"] == "replace"
    [spend] = records(db, AdSpend)
    assert spend.spent == 40
    assert spend.revenue == 400
    assert spend.ads_category == "DIARIO"
    contribs = records(db, AdsImportContribution)
    assert len(contribs) == 1
    assert contribs[0].report_type == "DADOS_GERAIS"

    # Manual entries stay blocked even in replace mode
    db.add(AdSpend(company_id=1, product_sku="127V", channel="SHOPEE", spend_date=date(2026, 11, 16), ads_category="MANUAL", spent=80, revenue=800))
    db.commit()
    csv_16 = report().replace(b"15/11/2026", b"16/11/2026")
    manual_preview = AdsImportService.preview(db, 1, csv_16, "manual.csv", "replace")
    assert manual_preview["reconciliation"]["conflict_type"] == "manual_or_unproven"
    assert not manual_preview["summary"]["can_import"]


def test_weekly_grid_keeps_single_row_for_127v_220v_when_day_transitions_to_unificado(db):
    from datetime import timedelta

    db.add(AdsProductGroup(id=3, company_id=1, code="CAMP-GMV Max da Loja", name="GMV Max da Loja", channel="SHOPEE"))
    db.add(AdSpend(
        company_id=1, product_sku="127V", channel="SHOPEE", marketplace="SHOPEE",
        spend_date=DAY - timedelta(days=1), ads_group_id=3, ads_category="CAMPANHA",
        spent=60, revenue=600, impressions=50, clicks=5, orders_with_ads=1, items_sold=1,
    ))
    db.add(Sale(
        company_id=1, erp_order_id=99, issue_date=DAY, total_value=2000,
        channel="SHOPEE", status="APPROVED", items_count=1,
        items='[{"code": "220V", "name": "Air Fryer 220V", "quantity": 1, "price": 2000, "total": 2000}]',
    ))
    db.commit()

    apply(db, report())
    apply(db, report("DADOS_GERAIS", 30, 300), "merge", True)
    grid = AdsService.get_weekly_grid(db, 1, date(2026, 11, 9))
    assert len(grid) == 1
    row = grid[0]
    assert set(row.member_skus) == {"127V", "220V"}
    assert row.ads_category == "UNIFICADO"
    assert row.weekly_spent == 190.0
    assert row.weekly_total_sales_revenue == 2000.0
    assert row.total_orders == 1


def test_preview_exposes_skipped_lines_and_confirm_counts_them_once(db):
    apply(db, report())
    preview = AdsImportService.preview(db, 1, report(), "r.csv", "update")
    assert preview["reconciliation"]["skipped_count"] == 1
    assert preview["summary"]["no_changes"] is True

    result = apply(db, report())
    assert result["no_changes"] is True
    assert result["skipped_count"] == 1
    assert result["inserted_count"] == 0
    assert result["updated_count"] == 0


def test_confirm_reports_updates_without_inflating_inserts(db):
    apply(db, report())
    result = apply(db, report(spend=120, revenue=1100))
    assert result["inserted_count"] == 0
    assert result["updated_count"] == 1
    assert result["skipped_count"] == 0
