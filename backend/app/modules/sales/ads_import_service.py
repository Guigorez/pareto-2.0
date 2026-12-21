"""Source reconciliation for Shopee imports.

The ledger stores BRL cents and integer counters. AdSpend is its read projection.
A filename or export timestamp is never a source identity or a deduplication key.
"""
from __future__ import annotations

import hashlib
import json
from collections import defaultdict, deque
from decimal import Decimal, ROUND_HALF_UP

from fastapi import HTTPException
from sqlalchemy import select, text
from sqlmodel import Session

from app.modules.sales.ads_service import AdsService
from app.modules.sales.ads_upload_service import AdsUploadService
from app.modules.sales.models import AdSpend, AdsImportBatch, AdsImportContribution, AdsProductGroup
from app.modules.sales.schemas import AdSpendCreate

FIELDS = ("spent", "revenue", "impressions", "clicks", "orders", "items_sold", "add_to_cart")
MONEY = {"spent", "revenue"}
LABELS = {"GMV_MAX": "GMV Max da Loja", "DADOS_GERAIS": "Anúncios individuais Shopee"}


def canonical(value) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest(value) -> str:
    return hashlib.sha256(canonical(value).encode()).hexdigest()


def metrics(value) -> dict:
    result = {}
    for field in FIELDS:
        raw = Decimal(str(value.get(field, 0)))
        if not raw.is_finite() or raw < 0 or (field not in MONEY and raw != raw.to_integral_value()):
            raise ValueError("O relatório contém valores negativos, inválidos ou contagens fracionárias.")
        result[field] = int((raw * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP)) if field in MONEY else int(raw)
    return result


def public(value) -> dict:
    return {field: value[field] / 100 if field in MONEY else value[field] for field in FIELDS}


def total(values) -> dict:
    items = list(values)
    return {field: sum(value[field] for value in items) for field in FIELDS}


def stored(record: AdSpend) -> dict:
    return metrics({field: getattr(record, "orders_with_ads" if field == "orders" else field) for field in FIELDS})


class AdsImportService:
    @staticmethod
    def _plan(session: Session, company_id: int, content: bytes, filename: str, resolution: str, distinct: bool):
        if resolution not in {"update", "merge", "replace"}:
            raise ValueError("Escolha atualizar a origem, unificar origens diferentes ou substituir os dados do dia.")
        inspection = AdsUploadService._inspect_and_classify_file(
            session, company_id, content, filename, include_zero_rows=True,
        )
        summary = inspection["summary"]
        day = inspection["target_date"]
        if not summary["date_valid"] or day is None:
            err = summary.get("date_error") or "Exporte um único dia válido."
            semantic = digest({"company": company_id, "day": str(day), "rows": []})
            return {
                "inspection": inspection, "day": day, "incoming": {}, "states": {},
                "projections": {}, "operations": [], "seeds": [], "retired_by_sku": {},
                "semantic": semantic, "token": "", "errors": [err],
                "requires_distinct": False, "rows": [], "skipped": 0,
                "contributions": {}, "conflict_type": "invalid_date",
                "cross_source_skus": [], "same_source_skus": [],
                "manual_or_unproven_skus": [], "existing_sources": [],
            }
        kind = inspection["report_type"]
        raw_by_id = defaultdict(deque)
        for row in inspection["raw_item_records"]:
            raw_by_id[row["external_id"]].append(row)
        records = session.execute(select(AdSpend).where(
            AdSpend.company_id == company_id, AdSpend.channel == "SHOPEE", AdSpend.spend_date == day,
        ).execution_options(populate_existing=True)).scalars().all()
        by_sku = {row.product_sku.strip(): row for row in records}
        contributions = session.execute(select(AdsImportContribution).where(
            AdsImportContribution.company_id == company_id,
            AdsImportContribution.channel == "SHOPEE", AdsImportContribution.spend_date == day,
        ).execution_options(populate_existing=True)).scalars().all()
        source_rows = {(row.source_key, row.external_id): row for row in contributions}
        by_projection = defaultdict(list)
        for row in contributions:
            by_projection[row.ad_spend_id].append(row)
        group_ids = {row.ads_group_id for row in records if row.ads_group_id}
        group_ids.update(row["group_id"] for row in inspection["matches"] if row["group_id"])
        groups = {g.id: g for g in session.execute(select(AdsProductGroup).where(
            AdsProductGroup.company_id == company_id, AdsProductGroup.id.in_(group_ids),
        )).scalars()} if group_ids else {}

        incoming = {}
        for match in inspection["matches"]:
            external_id = match["shopee_product_id"]
            raw = raw_by_id[external_id].popleft()
            campaign_ids = {
                str(v).strip() for k, v in raw["row_dict"].items()
                if AdsUploadService._normalize_label(k) in {"id da campanha", "campaign id", "id do anuncio", "ad id"}
                and str(v).strip() not in {"", "-"}
            }
            if len(campaign_ids) > 1:
                raise ValueError("Identificadores de campanha ambíguos. Exporte uma campanha por vez.")
            source_key = f"SHOPEE:{kind}:{next(iter(campaign_ids)) if campaign_ids else 'default'}"
            key = (source_key, external_id)
            data = metrics({**raw["metrics"], "orders": raw["metrics"]["orders"]})
            value = {"source_key": source_key, "external_id": external_id, "sku": match["product_sku"].strip(),
                     "group_id": match["group_id"], "kind": kind, "data": data, "name": match["ad_name"],
                     "paused_without_activity": AdsUploadService._is_paused_without_activity(raw)}
            if key in incoming and incoming[key] != value:
                raise ValueError("O mesmo anúncio aparece com valores diferentes no arquivo; revise as linhas duplicadas.")
            incoming[key] = value

        # The old parser classifies legacy collisions; this module evaluates the
        # actual stored sources, retaining manual/unknown-origin protection.
        errors = []
        cross_source_skus = []
        same_source_skus = []
        manual_or_unproven_skus = []
        existing_source_labels = set()
        seeds = []
        operations = []
        retired_by_sku = {}
        projections = {}
        states = {}
        requires_distinct = False
        skipped = 0
        for key, item in incoming.items():
            sku = item["sku"]
            record = by_sku.get(sku)
            current = source_rows.get(key)
            if current and current.product_sku != sku:
                errors.append(f"O vínculo do anúncio {item['external_id']} mudou. Revise o catálogo antes de importar.")
                manual_or_unproven_skus.append(sku)
                continue
            if sku not in states:
                existing_sources = by_projection.get(record.id, []) if record else []
                if record and record.import_managed:
                    if not existing_sources or total(json.loads(r.metrics_json) for r in existing_sources) != stored(record):
                        errors.append(f"Os dados de {sku} foram alterados fora das origens registradas; é necessária conciliação.")
                        manual_or_unproven_skus.append(sku)
                states[sku] = {(r.source_key, r.external_id): json.loads(r.metrics_json) for r in existing_sources}
                for r in existing_sources:
                    existing_source_labels.add(LABELS.get(r.report_type, r.report_type))
                projections[sku] = {"record": record, "group_id": item["group_id"], "before": stored(record) if record else total([])}
                if record and not record.import_managed:
                    old_kind = {"CAMPANHA": "GMV_MAX", "DIARIO": "DADOS_GERAIS"}.get(record.ads_category)
                    group = groups.get(record.ads_group_id)
                    proven = group and (
                        (old_kind == "GMV_MAX" and (
                            (group.code or "").startswith("CAMP-")
                            or (group.shopee_product_id or "").strip() == item["external_id"]
                            or group.id == item["group_id"]
                        ))
                        or (old_kind == "DADOS_GERAIS" and (
                            (group.shopee_product_id or "").strip() == item["external_id"]
                            or group.code == f"SHP-{item['external_id']}"
                            or group.id == item["group_id"]
                        ))
                    )
                    if not old_kind or not proven:
                        errors.append(f"Origem dos dados existentes de {sku} não comprovada ou manual. Preserve o registro e revise a origem.")
                        manual_or_unproven_skus.append(sku)
                    elif sum(value["sku"] == sku for value in incoming.values()) > 1:
                        errors.append(f"Há vários anúncios para {sku}, mas o histórico não separa suas origens. Concilie o histórico primeiro.")
                        manual_or_unproven_skus.append(sku)
                    else:
                        seed_key = (f"SHOPEE:{old_kind}:default", item["external_id"])
                        baseline = stored(record)
                        states[sku][seed_key] = baseline
                        existing_source_labels.add(LABELS.get(old_kind, old_kind))
                        if resolution != "replace":
                            seeds.append({**item, "source_key": seed_key[0], "kind": old_kind, "data": baseline})

            if resolution == "replace" and sku not in retired_by_sku:
                # Drop prior sources for this SKU/day so only the incoming upload remains.
                other_keys = [
                    existing_key for existing_key in list(states[sku].keys())
                    if existing_key not in incoming
                ]
                if other_keys:
                    for existing_key in other_keys:
                        states[sku].pop(existing_key, None)
                    retired_by_sku[sku] = other_keys
                else:
                    retired_by_sku[sku] = []

            old = states[sku].get(key)
            has_retired = bool(retired_by_sku.get(sku))
            if old == item["data"] and not has_retired:
                skipped += 1
                continue
            if old is None and item["data"] == total([]) and not has_retired:
                skipped += 1
                continue
            # Paused zero CPC rows add nothing to a pre-existing GMV source.
            if old is None and kind == "DADOS_GERAIS" and states[sku] and item["paused_without_activity"] and resolution != "replace":
                skipped += 1
                continue
            if old is not None and resolution == "merge":
                errors.append(f"A origem de {sku} já foi importada. Use Atualizar para substituir somente essa parcela.")
                same_source_skus.append(sku)
            elif old is None and states[sku] and resolution == "update":
                errors.append(f"O arquivo traz outra origem para {sku}. Se forem campanhas distintas, escolha Unificar.")
                cross_source_skus.append(sku)
            if old is None and states[sku] and resolution == "merge":
                requires_distinct = True
            states[sku][key] = item["data"]
            if old != item["data"]:
                operations.append({**item, "old": old})
            elif has_retired:
                operations.append({**item, "old": old})

        if requires_distinct and resolution == "merge" and not distinct:
            errors.append("Confirme que as origens são campanhas distintas, sem valores sobrepostos.")
        if not incoming:
            errors.append("Nenhum anúncio foi vinculado ao catálogo. Confira os IDs e os grupos de voltagens.")
        rows = [{"product_sku": sku, "before": public(p["before"]), "after": public(total(states[sku].values())),
                 "incoming": public(total(item["data"] for item in incoming.values() if item["sku"] == sku))}
                for sku, p in sorted(projections.items())]
        semantic = digest({"company": company_id, "day": str(day), "rows": sorted(incoming.values(), key=canonical)})
        token = digest({"semantic": semantic, "resolution": resolution, "distinct": distinct,
                        "rows": rows, "sources": sorted([
                            [r.id, r.revision, r.source_key, r.external_id, r.metrics_json] for r in contributions
                        ]), "legacy": [[r.id, r.ads_category, r.ads_group_id, r.import_managed, stored(r)] for r in records]})
        conflict_type = "none"
        if manual_or_unproven_skus:
            conflict_type = "manual_or_unproven"
        elif cross_source_skus:
            conflict_type = "cross_source"
        elif same_source_skus:
            conflict_type = "same_source_in_merge"
        elif requires_distinct and resolution == "merge" and not distinct:
            conflict_type = "distinct_confirmation_required"

        return {"inspection": inspection, "day": day, "incoming": incoming, "states": states,
                "projections": projections, "operations": operations, "seeds": seeds,
                "retired_by_sku": retired_by_sku,
                "semantic": semantic, "token": token, "errors": list(dict.fromkeys(errors)),
                "requires_distinct": requires_distinct, "rows": rows, "skipped": skipped,
                "contributions": source_rows,
                "conflict_type": conflict_type,
                "cross_source_skus": sorted(set(cross_source_skus)),
                "same_source_skus": sorted(set(same_source_skus)),
                "manual_or_unproven_skus": sorted(set(manual_or_unproven_skus)),
                "existing_sources": sorted(existing_source_labels)}

    @staticmethod
    def _response(plan, resolution):
        result = {key: plan["inspection"][key] for key in ("summary", "matches", "unmapped_products", "aggregate_rows")}
        result["success"] = True
        result["replace_policy_options"] = ["update", "merge", "replace"]
        result["summary"] = {**result["summary"], "can_import": not plan["errors"] and bool(plan["operations"]),
                             "no_changes": not plan["errors"] and not plan["operations"],
                             "has_divergent_collision": False, "divergent_collision_skus": [],
                             "has_manual_collision": False, "manual_collision_skus": [],
                             "has_ambiguous_collision": False, "has_regressive_collision": False,
                             "has_updates": False, "before_after_preview": []}
        result["reconciliation"] = {
            "resolution": resolution, "preview_token": plan["token"], "errors": plan["errors"],
            "requires_distinct_confirmation": plan["requires_distinct"],
            "conflict_type": plan["conflict_type"],
            "cross_source_skus": plan["cross_source_skus"],
            "same_source_skus": plan["same_source_skus"],
            "manual_or_unproven_skus": plan["manual_or_unproven_skus"],
            "existing_sources": plan["existing_sources"],
            "duplicate": not plan["errors"] and not plan["operations"],
            "skipped_count": plan["skipped"],
            "rows": plan["rows"],
            "sources": sorted({LABELS[item["kind"]] + (f" · {item['source_key'].split(':', 2)[2]}" if not item["source_key"].endswith(":default") else "") for item in plan["incoming"].values()}),
        }
        for match in result["matches"]:
            match["has_divergent_collision"] = match["has_manual_collision"] = False
            match["action"] = "source_reconciliation"
        return result

    @staticmethod
    def preview(session: Session, company_id: int, content: bytes, filename: str, resolution: str, distinct: bool = False):
        return AdsImportService._response(AdsImportService._plan(session, company_id, content, filename, resolution, distinct), resolution)

    @staticmethod
    def confirm(
        session: Session,
        company_id: int,
        content: bytes,
        filename: str,
        resolution: str,
        expected_token: str,
        distinct: bool = False,
        commit: bool = True,
    ):
        # Serialize a company's Shopee imports, including first inserts. The token
        # is recomputed under this transaction lock; a stale preview never writes.
        conn = session.connection()
        if conn.dialect.name == "postgresql":
            conn.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": int.from_bytes(hashlib.sha256(f"ads-import:{company_id}".encode()).digest()[:8], "big", signed=True)})
        elif conn.dialect.name == "sqlite" and not conn.connection.driver_connection.in_transaction:
            conn.exec_driver_sql("BEGIN IMMEDIATE")
        session.expire_all()
        try:
            plan = AdsImportService._plan(session, company_id, content, filename, resolution, distinct)
            if not expected_token or plan["token"] != expected_token:
                raise HTTPException(409, "Os dados ou a escolha mudaram. Gere uma nova prévia antes de confirmar.")
            if plan["errors"]:
                raise ValueError(" ".join(plan["errors"]))
            if not plan["operations"]:
                return {"success": True, "period": str(plan["day"]), "report_type": plan["inspection"]["report_type"],
                        "inserted_count": 0, "updated_count": 0, "skipped_count": plan["skipped"],
                        "no_changes": True, "replace_policy": resolution, "total_spent": 0.0, "total_gmv": 0.0,
                        "unmapped_products": plan["inspection"]["unmapped_products"], "overlap_notes": [],
                        "updated_skus": [], "inserted_skus": []}
            batch = AdsImportBatch(company_id=company_id, spend_date=plan["day"], filename=filename,
                file_sha256=hashlib.sha256(content).hexdigest(), semantic_sha256=plan["semantic"],
                resolution=resolution, distinct_sources_confirmed=distinct,
                changes_json=canonical({"sources": plan["operations"], "totals": plan["rows"]}))
            session.add(batch)
            session.flush()
            projection_ids = {}
            for sku, projection in plan["projections"].items():
                if not any(op["sku"] == sku for op in plan["operations"]):
                    continue
                data = public(total(plan["states"][sku].values()))
                kinds = {key[0].split(":")[1] for key in plan["states"][sku]}
                category = "UNIFICADO" if len(kinds) > 1 or len(plan["states"][sku]) > 1 else ("CAMPANHA" if kinds == {"GMV_MAX"} else "DIARIO")
                entry = AdSpendCreate(product_sku=sku, channel="SHOPEE", marketplace="SHOPEE", spend_date=plan["day"],
                    ads_group_id=projection["group_id"], ads_category=category, orders_with_ads=data.pop("orders"), **data)
                saved = AdsService.upsert_batch(session, company_id, [entry], commit=False, allow_import_managed=True)[0]
                record = session.get(AdSpend, saved.id)
                record.import_managed = True
                session.add(record)
                projection_ids[sku] = record.id
            for sku, retired_keys in plan["retired_by_sku"].items():
                for retired_key in retired_keys:
                    old_contrib = plan["contributions"].pop(retired_key, None)
                    if old_contrib is not None:
                        session.delete(old_contrib)
            session.flush()
            for item in plan["seeds"] + plan["operations"]:
                key = (item["source_key"], item["external_id"])
                contribution = plan["contributions"].get(key)
                if contribution is None:
                    contribution = AdsImportContribution(company_id=company_id, spend_date=plan["day"],
                        source_key=item["source_key"], external_id=item["external_id"], product_sku=item["sku"],
                        ad_spend_id=projection_ids[item["sku"]], report_type=item["kind"], metrics_json=canonical(item["data"]))
                    plan["contributions"][key] = contribution
                else:
                    contribution.revision += 1
                    contribution.metrics_json = canonical(item["data"])
                contribution.batch_id = batch.id
                session.add(contribution)
            session.flush()
            if commit:
                session.commit()
            return {"success": True, "period": str(plan["day"]), "report_type": plan["inspection"]["report_type"],
                    "inserted_count": sum(op["old"] is None for op in plan["operations"]),
                    "updated_count": sum(op["old"] is not None for op in plan["operations"]),
                    "skipped_count": plan["skipped"], "replace_policy": resolution, "batch_id": batch.id,
                    "total_spent": sum(op["data"]["spent"] for op in plan["operations"]) / 100,
                    "total_gmv": sum(op["data"]["revenue"] for op in plan["operations"]) / 100,
                    "unmapped_products": plan["inspection"]["unmapped_products"], "overlap_notes": [],
                    "updated_skus": sorted({op["sku"] for op in plan["operations"] if op["old"] is not None}),
                    "inserted_skus": sorted({op["sku"] for op in plan["operations"] if op["old"] is None})}
        except Exception:
            if commit:
                session.rollback()
            raise
