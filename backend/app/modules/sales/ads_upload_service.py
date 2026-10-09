from __future__ import annotations

import csv
import datetime
import io
import re
import unicodedata
from typing import Any, Dict, List, Optional, Set

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.modules.sales.ads_service import AdsService
from app.modules.sales.schemas import AdSpendCreate


class AdsUploadService:
    @staticmethod
    def _normalize_label(value: str) -> str:
        normalized = unicodedata.normalize("NFKD", value or "")
        normalized = "".join(c for c in normalized if not unicodedata.combining(c))
        return normalized.strip().lower()

    @staticmethod
    def _decode_csv(content: bytes) -> str:
        for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin1"):
            try:
                return content.decode(encoding)
            except UnicodeDecodeError:
                continue
        return content.decode("latin1", errors="replace")

    @staticmethod
    def safe_float(val: Any) -> float:
        """Converte strings com formato monetário brasileiro ou americano para float."""
        if not val or val == "-":
            return 0.0
        s = str(val).strip().replace("R$", "").replace("%", "").strip()
        if not s:
            return 0.0

        if "." in s and "," in s:
            if s.rfind(",") > s.rfind("."):
                s = s.replace(".", "").replace(",", ".")
            else:
                s = s.replace(",", "")
        elif "," in s:
            parts = s.split(",")
            if len(parts[-1]) == 3 and len(parts) > 1:
                s = s.replace(",", "")
            else:
                s = s.replace(",", ".")
        elif "." in s:
            parts = s.split(".")
            if len(parts[-1]) == 3 and len(parts) > 1:
                s = s.replace(".", "")

        try:
            return float(s)
        except ValueError:
            return 0.0

    @staticmethod
    def safe_int(v: Any) -> int:
        return int(AdsUploadService.safe_float(v))

    @staticmethod
    def _build_reader(text: str):
        # Pre-clean text to fix Shopee's broken exports where whole lines are wrapped in quotes
        cleaned_lines = []
        for line in text.splitlines():
            line = line.strip()
            if line.startswith('"') and line.endswith('"') and len(line) > 2:
                inner = line[1:-1]
                if '""' in inner or ',' in inner or ';' in inner:
                    line = inner.replace('""', '"')
            cleaned_lines.append(line)
        cleaned_text = '\n'.join(cleaned_lines)

        sample = cleaned_text[:8192]
        candidate_delimiters = [",", ";", "|", "\t"]
        sample_lines = [line for line in sample.splitlines() if line.strip()][:20]
        delimiter_scores = {
            delimiter: sum(line.count(delimiter) for line in sample_lines)
            for delimiter in candidate_delimiters
        }
        best_delimiter = max(delimiter_scores, key=delimiter_scores.get, default=",")
        delimiter = best_delimiter if delimiter_scores.get(best_delimiter, 0) > 0 else ","
        return csv.reader(io.StringIO(cleaned_text), delimiter=delimiter)

    @staticmethod
    async def process_shopee_csv(
        session: Session, company_id: int, file: UploadFile
    ) -> Dict[str, Any]:
        content = await file.read()

        # 0. Fast-Path Nativo em Rust (sub-milissegundo, parsing vetorial sem GC)
        period_str = None
        rows_data: List[Dict[str, str]] = []
        is_campaign = False
        rust_ok = False

        try:
            from app.core.rust_engine import extrair_shopee_ads_csv_rust
            res_rust = extrair_shopee_ads_csv_rust(content)
            if res_rust and res_rust.get("sucesso"):
                period_str = res_rust.get("periodo")
                is_campaign = bool(res_rust.get("is_campaign", False))
                itens = res_rust.get("itens") or []
                if itens:
                    rows_data = [
                        {
                            "ID do produto": it["shopee_product_id"],
                            "Nome do Anúncio": it["nome"],
                            "Nome do Produto": it["nome"],
                            "Status": it["status"],
                            "Despesas": str(it["despesas"]),
                            "Impressões": str(it["impressoes"]),
                            "Cliques": str(it["cliques"]),
                            "Itens Vendidos Diretos": str(it["conversoes"]),
                            "Adições ao carrinho": str(it["add_to_cart"]),
                            "Adicionar ao carrinho": str(it["add_to_cart"]),
                        }
                        for it in itens
                    ]
                    rust_ok = True
        except Exception:
            rust_ok = False

        if not rust_ok:
            text = AdsUploadService._decode_csv(content)
            reader = AdsUploadService._build_reader(text)

            header_row = None

            # Localiza o cabeçalho real da tabela após blocos de metadados
            for row in reader:
                if not row:
                    continue

                cleaned_row = [col.strip().lstrip("\ufeff") for col in row if col is not None]
                if not cleaned_row:
                    continue

                first_col_norm = AdsUploadService._normalize_label(cleaned_row[0])

                # Encontra o período no bloco de metadados
                if first_col_norm == "periodo" and len(cleaned_row) > 1:
                    period_str = cleaned_row[1].strip()
                elif first_col_norm.startswith("periodo") and ":" in cleaned_row[0]:
                    period_str = cleaned_row[0].split(":", 1)[1].strip()

                normalized_cols = {
                    AdsUploadService._normalize_label(col)
                    for col in cleaned_row
                    if col.strip()
                }

                # Detecção de cabeçalho: id do produto e nome do anúncio ou nome do produto
                if "id do produto" in normalized_cols and ("nome do anuncio" in normalized_cols or "nome do produto" in normalized_cols):
                    header_row = cleaned_row
                    break

            if not header_row:
                raise HTTPException(status_code=400, detail="Cabeçalho da tabela não encontrado no CSV.")

            # Detecta tipo do CSV: Campanha possui "Nome do Produto" mas NÃO "Nome do Anúncio"
            normalized_header = {AdsUploadService._normalize_label(col) for col in header_row if col.strip()}
            is_campaign = "nome do produto" in normalized_header and "nome do anuncio" not in normalized_header

            for row in reader:
                if not row:
                    continue
                cleaned = [c.strip() if isinstance(c, str) else c for c in row]
                if not cleaned or not str(cleaned[0]).strip():
                    continue
                rows_data.append(dict(zip(header_row, cleaned)))

        # Extrai target_date do período (formato padrão: "25/06/2026 - 25/06/2026")
        target_date = datetime.date.today()
        if period_str:
            try:
                first_date_str = period_str.split("-")[0].strip()
                target_date = datetime.datetime.strptime(first_date_str, "%d/%m/%Y").date()
            except Exception:
                pass

        from app.modules.inventory.models import ProductProfile
        from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem

        # 1. Carrega mapeamentos ProductProfile -> SKU
        profiles = session.query(ProductProfile).filter(
            ProductProfile.company_id == company_id,
            ProductProfile.shopee_product_id.isnot(None)
        ).all()

        shopee_to_sku: Dict[str, str] = {}
        for p in profiles:
            if p.shopee_product_id and p.shopee_product_id.strip():
                shopee_to_sku[p.shopee_product_id.strip()] = p.product_sku

        # Carrega grupos existentes para esses SKUs
        skus = list(shopee_to_sku.values())
        sku_to_group: Dict[str, int] = {}
        if skus:
            items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.product_sku.in_(skus)
            ).all()
            for item in items:
                if item.product_sku not in sku_to_group or item.is_primary:
                    sku_to_group[item.product_sku] = item.group_id

        # 2. Mapeamento legado via AdsProductGroup
        groups = session.query(AdsProductGroup).filter(
            AdsProductGroup.company_id == company_id,
            AdsProductGroup.shopee_product_id.isnot(None)
        ).all()

        shopee_to_group_legacy: Dict[str, int] = {}
        for g in groups:
            if g.shopee_product_id and g.shopee_product_id.strip():
                shopee_to_group_legacy[g.shopee_product_id.strip()] = g.id

        legacy_group_ids = list(shopee_to_group_legacy.values())
        legacy_group_to_sku: Dict[int, str] = {}
        if legacy_group_ids:
            group_items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.group_id.in_(legacy_group_ids)
            ).all()
            for item in group_items:
                if item.group_id not in legacy_group_to_sku or item.is_primary:
                    legacy_group_to_sku[item.group_id] = item.product_sku

        # 3. Modo Campanha: criar ou reutilizar grupo único para a campanha
        campaign_group_id: Optional[int] = None
        campaign_group_items_cache: Set[str] = set()
        if is_campaign:
            campaign_name = "Campanha Shopee"
            for data in rows_data:
                row_id = data.get("ID do produto", "").strip()
                if row_id == "-" or not row_id:
                    candidate = data.get("Nome do Produto", "").strip()
                    if candidate:
                        campaign_name = candidate
                    break

            campaign_code = f"CAMP-{campaign_name[:30].strip()}"
            existing_group = session.query(AdsProductGroup).filter(
                AdsProductGroup.company_id == company_id,
                AdsProductGroup.code == campaign_code,
                AdsProductGroup.channel == "SHOPEE"
            ).first()

            if existing_group:
                campaign_group_id = existing_group.id
                existing_items = session.query(AdsProductGroupItem).filter(
                    AdsProductGroupItem.group_id == campaign_group_id
                ).all()
                campaign_group_items_cache = {item.product_sku.strip() for item in existing_items}
            else:
                new_campaign_group = AdsProductGroup(
                    company_id=company_id,
                    code=campaign_code,
                    name=campaign_name,
                    channel="SHOPEE",
                    marketplace="SHOPEE",
                    status="active"
                )
                session.add(new_campaign_group)
                session.flush()
                campaign_group_id = new_campaign_group.id

        # 4. PRÉ-RESOLUÇÃO EM LOTE PARA EVITAR N+1 FLUSHES
        # Identifica produtos que precisarão de grupos novos
        new_groups_to_create: Dict[str, AdsProductGroup] = {}
        new_group_items_to_create: List[AdsProductGroupItem] = []

        if not is_campaign:
            for data in rows_data:
                shopee_id = data.get("ID do produto", "").strip()
                if not shopee_id or shopee_id == "-":
                    continue
                if shopee_id in shopee_to_sku:
                    p_sku = shopee_to_sku[shopee_id]
                    if p_sku not in sku_to_group and p_sku not in new_groups_to_create:
                        group_name = data.get("Nome do Anúncio") or data.get("Nome do Produto") or f"Shopee ID {shopee_id}"
                        if len(group_name) > 100:
                            group_name = group_name[:97] + "..."
                        new_grp = AdsProductGroup(
                            company_id=company_id,
                            code=f"SHP-{shopee_id}",
                            name=group_name,
                            channel="SHOPEE",
                            marketplace="SHOPEE",
                            shopee_product_id=shopee_id,
                            status="active"
                        )
                        session.add(new_grp)
                        new_groups_to_create[p_sku] = new_grp

            if new_groups_to_create:
                session.flush()  # Único flush para gerar IDs de todos os novos grupos
                for p_sku, grp in new_groups_to_create.items():
                    sku_to_group[p_sku] = grp.id
                    new_item = AdsProductGroupItem(
                        company_id=company_id,
                        group_id=grp.id,
                        product_sku=p_sku,
                        is_primary=True,
                        allocation_weight=1.0
                    )
                    session.add(new_item)
                session.flush()  # Único flush para vincular os items
        else:
            # Campanha: vincula SKUs faltantes ao campaign_group_id em lote
            for data in rows_data:
                shopee_id = data.get("ID do produto", "").strip()
                if shopee_id in shopee_to_sku:
                    p_sku = shopee_to_sku[shopee_id]
                    if p_sku not in campaign_group_items_cache:
                        new_group_items_to_create.append(
                            AdsProductGroupItem(
                                company_id=company_id,
                                group_id=campaign_group_id,
                                product_sku=p_sku,
                                is_primary=False,
                                allocation_weight=1.0
                            )
                        )
                        campaign_group_items_cache.add(p_sku)
            if new_group_items_to_create:
                session.add_all(new_group_items_to_create)
                session.flush()

        # 5. Processamento dos registros de AdSpend
        ad_spends: List[AdSpendCreate] = []
        unmapped_products: List[Dict[str, str]] = []
        inserted_count = 0

        for data in rows_data:
            shopee_id = data.get("ID do produto", "").strip()
            if not shopee_id or shopee_id == "-":
                continue

            if not is_campaign:
                status_val = data.get("Status", "").strip().lower()
                if status_val and status_val != "em andamento":
                    continue

            despesas_str = data.get("Despesas", "0")
            impressoes_str = data.get("Impressões", "0")
            cliques_str = data.get("Cliques", "0")
            itens_vendidos_str = data.get("Itens Vendidos Diretos", "0")
            conversoes_str = None
            receita_str = "0"

            for k, v in data.items():
                lk = k.lower()
                if ("itens vendidos" in lk or "itens vendido" in lk) and itens_vendidos_str == "0":
                    itens_vendidos_str = str(v)
                if ("convers" in lk or "pedido" in lk) and "item" not in lk and not any(x in lk for x in ["taxa", "custo", "rate", "cost"]):
                    if conversoes_str is None or "diret" in lk:
                        conversoes_str = str(v)
                if ("receita" in lk or "gmv" in lk or "vendas" in lk) and "item" not in lk and not any(x in lk for x in ["taxa", "custo", "rate", "cost"]):
                    if receita_str == "0" or "diret" in lk:
                        receita_str = str(v)

            add_to_cart_str = "0"
            for k, v in data.items():
                lk = k.lower()
                if ("carrinho" in lk or "cart" in lk) and not any(x in lk for x in ["taxa", "custo", "rate", "cost"]):
                    add_to_cart_str = str(v)
                    if "direto" in lk or "direct" in lk:
                        break

            despesas = AdsUploadService.safe_float(despesas_str)
            receita = AdsUploadService.safe_float(receita_str)
            impressoes = AdsUploadService.safe_int(impressoes_str)
            cliques = AdsUploadService.safe_int(cliques_str)
            itens_vendidos = AdsUploadService.safe_int(itens_vendidos_str)
            conversoes = AdsUploadService.safe_int(conversoes_str) if conversoes_str is not None else itens_vendidos
            add_to_cart = AdsUploadService.safe_int(add_to_cart_str)

            if despesas == 0 and receita == 0 and conversoes == 0 and itens_vendidos == 0 and impressoes == 0:
                continue

            product_sku: Optional[str] = None
            group_id: Optional[int] = None

            if shopee_id in shopee_to_sku:
                product_sku = shopee_to_sku[shopee_id]
                group_id = campaign_group_id if is_campaign else sku_to_group.get(product_sku)

            if not product_sku or not group_id:
                group_id_legacy = shopee_to_group_legacy.get(shopee_id)
                if group_id_legacy:
                    product_sku = product_sku or legacy_group_to_sku.get(group_id_legacy)
                    group_id = campaign_group_id if is_campaign else group_id_legacy

            if not product_sku:
                unmapped_products.append({
                    "shopee_id": shopee_id,
                    "name": data.get("Nome do Anúncio") or data.get("Nome do Produto") or "Desconhecido"
                })
                continue

            row_category = "CAMPANHA" if is_campaign else "DIARIO"
            ad_spends.append(
                AdSpendCreate(
                    ads_group_id=group_id,
                    product_sku=product_sku,
                    channel="SHOPEE",
                    spend_date=target_date,
                    budget=despesas,
                    spent=despesas,
                    revenue=receita,
                    orders_with_ads=conversoes,
                    items_sold=itens_vendidos,
                    impressions=impressoes,
                    clicks=cliques,
                    add_to_cart=add_to_cart,
                    marketplace="SHOPEE",
                    ads_category=row_category
                )
            )
            inserted_count += 1

        if ad_spends:
            AdsService.upsert_batch(session, company_id, ad_spends)

        return {
            "success": True,
            "period": target_date.isoformat(),
            "inserted_count": inserted_count,
            "unmapped_products": unmapped_products
        }
