"""Shopee IDs may identify a product with both voltage SKUs, not a single SKU."""

import csv
import io

import pytest
from sqlmodel import Session, SQLModel, create_engine, select

from app.modules.inventory.models import ProductProfile
from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.models import AdSpend, AdsProductGroup, AdsProductGroupItem


@pytest.fixture
def db():
    engine = create_engine("sqlite:///:memory:")
    SQLModel.metadata.create_all(engine, tables=[
        ProductProfile.__table__, AdsProductGroup.__table__,
        AdsProductGroupItem.__table__, AdSpend.__table__,
    ])
    with Session(engine) as session:
        yield session
    engine.dispose()


def product_group(db, group_id=1, *, company=1, primary=True, shopee_id="22598098387", code="FRYER"):
    db.add(AdsProductGroup(
        id=group_id, company_id=company, code=code, name="Air Fryer", channel="GLOBAL",
        shopee_product_id=shopee_id,
    ))
    db.add_all([
        AdsProductGroupItem(company_id=company, group_id=group_id, product_sku=f"AF-{group_id}-127V", is_primary=primary),
        AdsProductGroupItem(company_id=company, group_id=group_id, product_sku=f"AF-{group_id}-220V"),
    ])
    db.commit()


def report(kind="GMV_MAX", *, zero_spend=False, paused=False):
    # Anonymized rows retain the headers and ID from the user's Nov 11 exports.
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["GMV Max da Loja" if kind == "GMV_MAX" else "Relatório de Todos os Anúncios CPC - Shopee Brasil"])
    writer.writerow(["Período", "11/11/2026 - 11/11/2026"])
    writer.writerow(["#", "Nome do Produto" if kind == "GMV_MAX" else "Nome do Anúncio",
                     "ID do produto", "Impressões", "Cliques", "Conversões", "Conversões Diretas",
                     "Itens Vendidos", "Itens Vendidos Diretos", "GMV", "Receita direta", "Despesas", "Status"])
    writer.writerow([1, "GMV Max da Loja", "-", 1000, 50, 3, 2, 3, 2, 1200, 1000, 100, "Em Andamento"])
    writer.writerow([2, "Air Fryer 127/220V", "22598098387", 2 if zero_spend else 1000,
                     0 if zero_spend else 50, 0 if zero_spend else 3, 0 if zero_spend else 2,
                     0 if zero_spend else 3, 0 if zero_spend else 2,
                     0 if zero_spend else 1200, 0 if zero_spend else 1000, 0 if zero_spend else 100,
                     "Pausado" if paused else "Em Andamento"])
    return out.getvalue().encode("utf-8")


@pytest.mark.parametrize("kind", ["GMV_MAX", "DADOS_GERAIS"])
@pytest.mark.parametrize("primary", [True, False])
def test_preview_resolves_unique_group_with_both_voltages_without_writing(db, kind, primary):
    product_group(db, primary=primary)
    before = list(db.execute(select(AdsProductGroupItem)).scalars())
    preview = AdsUploadService.preview_shopee_file(db, 1, report(kind), "report.csv")
    assert preview["summary"]["can_import"] is True
    assert preview["summary"]["matched_rows_count"] == 1
    assert preview["summary"]["unmapped_rows_count"] == 0
    assert preview["matches"][0]["product_sku"] == "AF-1-127V"
    assert preview["matches"][0]["group_id"] == 1
    assert len(list(db.execute(select(AdsProductGroupItem)).scalars())) == len(before)
    assert list(db.execute(select(AdSpend)).scalars()) == []


def test_zero_spend_cpc_item_with_impressions_still_resolves_voltage_group(db):
    product_group(db)
    preview = AdsUploadService.preview_shopee_file(db, 1, report("DADOS_GERAIS", zero_spend=True), "report.csv")
    assert preview["summary"]["can_import"] is True
    assert preview["matches"][0]["spent"] == 0
    assert preview["matches"][0]["impressions"] == 2


@pytest.mark.parametrize("kind", ["GMV_MAX", "DADOS_GERAIS"])
def test_confirm_records_the_ad_once_and_preserves_voltage_memberships(db, monkeypatch, kind):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    result = AdsUploadService.process_shopee_file(db, 1, report(kind), filename="report.csv")
    assert result["success"] is True
    records = list(db.execute(select(AdSpend)).scalars())
    assert len(records) == 1
    assert records[0].product_sku == "AF-1-127V"
    assert records[0].spent == 100
    assert records[0].revenue == 1000
    members = list(db.execute(select(AdsProductGroupItem).where(AdsProductGroupItem.group_id == 1)).scalars())
    assert {m.product_sku for m in members} == {"AF-1-127V", "AF-1-220V"}


def test_duplicate_groups_for_one_shopee_id_stay_unmapped(db):
    product_group(db)
    product_group(db, group_id=2, code="OTHER")
    preview = AdsUploadService.preview_shopee_file(db, 1, report(), "report.csv")
    assert preview["summary"]["can_import"] is False
    assert preview["matches"] == []


def test_group_of_another_company_cannot_resolve_the_id(db):
    product_group(db, company=2)
    preview = AdsUploadService.preview_shopee_file(db, 1, report(), "report.csv")
    assert preview["matches"] == []


def test_direct_product_profile_remains_authoritative(db):
    product_group(db)
    db.add(ProductProfile(company_id=1, product_sku="EXPLICIT", shopee_product_id="22598098387"))
    db.commit()
    preview = AdsUploadService.preview_shopee_file(db, 1, report(), "report.csv")
    assert preview["matches"][0]["product_sku"] == "EXPLICIT"


def test_group_representative_prefers_explicit_primary_over_sku_order(db):
    product_group(db, primary=False)
    primary = db.execute(select(AdsProductGroupItem).where(
        AdsProductGroupItem.product_sku == "AF-1-220V",
    )).scalar_one()
    primary.is_primary = True
    db.commit()
    preview = AdsUploadService.preview_shopee_file(db, 1, report(), "report.csv")
    assert preview["matches"][0]["product_sku"] == "AF-1-220V"


def test_multiple_primary_skus_do_not_create_an_arbitrary_mapping(db):
    product_group(db)
    other_primary = db.execute(select(AdsProductGroupItem).where(
        AdsProductGroupItem.product_sku == "AF-1-220V",
    )).scalar_one()
    other_primary.is_primary = True
    db.commit()
    preview = AdsUploadService.preview_shopee_file(db, 1, report(), "report.csv")
    assert preview["summary"]["can_import"] is False
    assert preview["matches"] == []


def test_zero_spend_cpc_after_gmv_cannot_overwrite_campaign_results(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    preview = AdsUploadService.preview_shopee_file(db, 1, report("DADOS_GERAIS", zero_spend=True), "cpc.csv")
    assert preview["summary"]["matched_rows_count"] == 1
    assert preview["summary"]["unmapped_rows_count"] == 0
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["has_divergent_collision"] is True
    record = db.execute(select(AdSpend)).scalar_one()
    assert record.spent == 100
    assert record.revenue == 1000


def test_paused_zero_cpc_is_no_changes_and_confirmation_has_zero_mutations(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    record = db.execute(select(AdSpend)).scalar_one()
    before = record.model_dump()
    group_ids = [g.id for g in db.execute(select(AdsProductGroup)).scalars()]
    content = report("DADOS_GERAIS", zero_spend=True, paused=True)
    preview = AdsUploadService.preview_shopee_file(db, 1, content, "cpc.csv")
    assert preview["summary"]["has_divergent_collision"] is False
    assert preview["summary"]["no_changes"] is True
    assert preview["summary"]["ignored_rows_count"] == 1
    assert preview["summary"]["importable_rows_count"] == 0
    assert preview["summary"]["can_import"] is False
    assert preview["matches"][0]["action"] == "ignore_paused_without_activity"
    result = AdsUploadService.process_shopee_file(db, 1, content, filename="cpc.csv")
    assert result["inserted_count"] == result["updated_count"] == 0
    assert result["skipped_count"] == 1
    assert result["no_changes"] is True
    db.refresh(record)
    assert record.model_dump() == before
    assert [g.id for g in db.execute(select(AdsProductGroup)).scalars()] == group_ids


def test_paused_zero_cpc_does_not_block_new_active_product_in_same_file(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    db.add(ProductProfile(company_id=1, product_sku="MIXER", shopee_product_id="999"))
    db.commit()
    rows = list(csv.reader(io.StringIO(report("DADOS_GERAIS", zero_spend=True, paused=True).decode())))
    rows.append([3, "Mixer", "999", 100, 2, 1, 1, 1, 1, 50, 50, 10, "Em Andamento"])
    out = io.StringIO()
    csv.writer(out).writerows(rows)
    content = out.getvalue().encode()
    preview = AdsUploadService.preview_shopee_file(db, 1, content, "cpc.csv")
    assert preview["summary"]["can_import"] is True
    assert preview["summary"]["ignored_rows_count"] == 1
    assert preview["summary"]["importable_rows_count"] == 1
    result = AdsUploadService.process_shopee_file(db, 1, content, filename="cpc.csv")
    assert result["inserted_count"] == 1
    assert result["skipped_count"] == 1
    records = {r.product_sku: r for r in db.execute(select(AdSpend)).scalars()}
    assert records["AF-1-127V"].spent == 100
    assert records["AF-1-127V"].ads_category == "CAMPANHA"
    assert records["MIXER"].spent == 10


def test_paused_ad_with_general_revenue_is_still_a_real_collision(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    rows = list(csv.reader(io.StringIO(report("DADOS_GERAIS", zero_spend=True, paused=True).decode())))
    rows[-1][rows[2].index("GMV")] = "50"  # direct revenue is still zero
    out = io.StringIO()
    csv.writer(out).writerows(rows)
    preview = AdsUploadService.preview_shopee_file(db, 1, out.getvalue().encode(), "cpc.csv")
    assert preview["summary"]["has_divergent_collision"] is True
    assert preview["summary"]["can_import"] is False


def test_paused_zero_cpc_does_not_hide_unmapped_active_product(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    rows = list(csv.reader(io.StringIO(report("DADOS_GERAIS", zero_spend=True, paused=True).decode())))
    rows.append([3, "Sem vínculo", "999", 100, 2, 1, 1, 1, 1, 50, 50, 10, "Em Andamento"])
    out = io.StringIO()
    csv.writer(out).writerows(rows)
    preview = AdsUploadService.preview_shopee_file(db, 1, out.getvalue().encode(), "cpc.csv")
    assert preview["summary"]["can_import"] is False
    assert preview["summary"]["no_changes"] is False
    assert preview["summary"]["unmapped_rows_count"] == 1


def test_paused_zero_cpc_cannot_bypass_manual_record_protection(db, monkeypatch):
    product_group(db)
    monkeypatch.setattr(AdsService, "apply_ads_to_sales", lambda *args, **kwargs: 0)
    AdsUploadService.process_shopee_file(db, 1, report(), filename="gmv.csv")
    record = db.execute(select(AdSpend)).scalar_one()
    record.ads_category = "MANUAL"
    db.commit()
    preview = AdsUploadService.preview_shopee_file(db, 1, report("DADOS_GERAIS", zero_spend=True, paused=True), "cpc.csv")
    assert preview["summary"]["has_manual_collision"] is True
    assert preview["summary"]["no_changes"] is False
