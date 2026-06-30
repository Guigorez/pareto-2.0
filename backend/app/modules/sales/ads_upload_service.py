import csv
import io
import datetime
from typing import List, Dict, Any, Tuple
import unicodedata
from sqlalchemy.orm import Session
from fastapi import UploadFile, HTTPException

from app.modules.sales.schemas import AdSpendCreate
from app.modules.inventory.product_profile_service import ProductProfileService
from app.modules.inventory.models import ProductProfile
from app.modules.sales.ads_service import AdsService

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
    def _build_reader(text: str):
        # Pre-clean text to fix Shopee's broken exports where whole lines are wrapped in quotes
        cleaned_lines = []
        for line in text.splitlines():
            line = line.strip()
            if line.startswith('"') and line.endswith('"') and len(line) > 2:
                # Shopee sometimes wraps the whole row in quotes and doubles inner quotes
                inner = line[1:-1]
                # Only unescape if it looks like a valid CSV row inside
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
        text = AdsUploadService._decode_csv(content)
        reader = AdsUploadService._build_reader(text)
        
        # We need to find the real table header after metadata lines.
        header_row = None
        period_str = None
        rows_data = []

        for row in reader:
            if not row:
                continue

            cleaned_row = [col.strip().lstrip("\ufeff") for col in row if col is not None]
            if not cleaned_row:
                continue

            first_col_norm = AdsUploadService._normalize_label(cleaned_row[0])
            
            # Find the period from metadata block
            if first_col_norm == "periodo" and len(cleaned_row) > 1:
                period_str = cleaned_row[1].strip()

            normalized_cols = {
                AdsUploadService._normalize_label(col)
                for col in cleaned_row
                if col.strip()
            }

            # Robust header detection: check for id do produto and one of the possible name columns
            if "id do produto" in normalized_cols and ("nome do anuncio" in normalized_cols or "nome do produto" in normalized_cols):
                header_row = cleaned_row
                break
                
        if not header_row:
            raise HTTPException(status_code=400, detail="Cabeçalho da tabela não encontrado no CSV.")
        
        # Read the actual data rows
        for row in reader:
            if not row:
                continue
            cleaned = [c.strip() if isinstance(c, str) else c for c in row]
            if not cleaned or not str(cleaned[0]).strip():
                continue
            rows_data.append(dict(zip(header_row, cleaned)))

        # Extract target_date from period. Format is usually "25/06/2026 - 25/06/2026"
        target_date = datetime.date.today()
        if period_str:
            try:
                # Get the first date
                first_date_str = period_str.split("-")[0].strip()
                target_date = datetime.datetime.strptime(first_date_str, "%d/%m/%Y").date()
            except Exception:
                pass

        from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
        from app.modules.inventory.models import ProductProfile
        
        # 1. New mapping via ProductProfile
        profiles = session.query(ProductProfile).filter(
            ProductProfile.company_id == company_id,
            ProductProfile.shopee_product_id.isnot(None)
        ).all()
        
        shopee_to_sku = {}
        for p in profiles:
            if p.shopee_product_id and p.shopee_product_id.strip():
                shopee_to_sku[p.shopee_product_id.strip()] = p.product_sku

        # Find any AdsProductGroup this SKU belongs to
        skus = list(shopee_to_sku.values())
        sku_to_group = {}
        if skus:
            # Prefer primary group, but any group will do
            items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.product_sku.in_(skus)
            ).all()
            for item in items:
                if item.product_sku not in sku_to_group or item.is_primary:
                    sku_to_group[item.product_sku] = item.group_id

        # 2. Legacy mapping via AdsProductGroup
        groups = session.query(AdsProductGroup).filter(
            AdsProductGroup.company_id == company_id,
            AdsProductGroup.shopee_product_id.isnot(None)
        ).all()
        
        shopee_to_group_legacy = {}
        for g in groups:
            if g.shopee_product_id and g.shopee_product_id.strip():
                shopee_to_group_legacy[g.shopee_product_id.strip()] = g.id
        print("DEBUG shopee_to_group_legacy:", shopee_to_group_legacy)

        legacy_group_ids = list(shopee_to_group_legacy.values())
        legacy_group_to_sku = {}
        if legacy_group_ids:
            group_items = session.query(AdsProductGroupItem).filter(
                AdsProductGroupItem.group_id.in_(legacy_group_ids)
            ).all()
            for item in group_items:
                if item.group_id not in legacy_group_to_sku or item.is_primary:
                    legacy_group_to_sku[item.group_id] = item.product_sku

        ad_spends = []
        unmapped_products = []
        inserted_count = 0

        for data in rows_data:
            shopee_id = data.get("ID do produto", "").strip()
            if not shopee_id or shopee_id == "-":
                continue
                
            status_val = data.get("Status", "").strip().lower()
            if status_val and status_val != "em andamento":
                continue
                
            despesas_str = data.get("Despesas", "0").replace(",", ".")
            impressoes_str = data.get("Impressões", "0")
            cliques_str = data.get("Cliques", "0")
            itens_vendidos_str = data.get("Itens Vendidos Diretos", "0")
            add_to_cart_str = data.get("Add to Cart", "0")
            
            def safe_float(val: Any) -> float:
                if not val or val == "-": return 0.0
                s = str(val).strip().replace("R$", "").replace("%", "").strip()
                if "." in s and "," in s:
                    if s.rfind(",") > s.rfind("."):
                        # comma is decimal: 1.234,56
                        s = s.replace(".", "").replace(",", ".")
                    else:
                        # dot is decimal: 1,234.56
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

            def safe_int(v):
                return int(safe_float(v))

            try:
                despesas = safe_float(despesas_str)
                receita = 0.0  # Not extracted anymore
                impressoes = safe_int(impressoes_str)
                cliques = safe_int(cliques_str)
                itens_vendidos = safe_int(itens_vendidos_str)
                conversoes = itens_vendidos  # Map items sold to orders directly
                add_to_cart = safe_int(add_to_cart_str)
            except ValueError:
                continue
                
            if despesas == 0 and receita == 0 and conversoes == 0 and impressoes == 0:
                continue

            product_sku = None
            group_id = None
            
            # Try new mapping (ProductProfile -> AdsProductGroupItem)
            if shopee_id in shopee_to_sku:
                product_sku = shopee_to_sku[shopee_id]
                group_id = sku_to_group.get(product_sku)
                
                # Se o SKU estiver cadastrado no sistema (ProductProfile), mas NÃO estiver na mesa de ads
                # (ou seja, não tem grupo), vamos criar automaticamente o grupo e o vínculo!
                if not group_id:
                    from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
                    
                    group_name = data.get("Nome do Anúncio") or data.get("Nome do Produto") or f"Shopee ID {shopee_id}"
                    if len(group_name) > 100: group_name = group_name[:97] + "..."
                    
                    new_group = AdsProductGroup(
                        company_id=company_id,
                        code=f"SHP-{shopee_id}",
                        name=group_name,
                        channel="SHOPEE",
                        marketplace="SHOPEE",
                        shopee_product_id=shopee_id,
                        status="active"
                    )
                    session.add(new_group)
                    session.flush() # Pega o ID sem commitar a transação inteira ainda
                    
                    new_item = AdsProductGroupItem(
                        company_id=company_id,
                        group_id=new_group.id,
                        product_sku=product_sku,
                        is_primary=True,
                        allocation_weight=1.0
                    )
                    session.add(new_item)
                    session.flush()
                    
                    group_id = new_group.id
                    sku_to_group[product_sku] = group_id # Cacheia para não criar duplo se houver outra linha pro mesmo SKU
            
            # Fallback to legacy mapping (AdsProductGroup -> AdsProductGroupItem)
            if not product_sku or not group_id:
                group_id = shopee_to_group_legacy.get(shopee_id)
                print(f"DEBUG fallback shopee_id: '{shopee_id}' -> group_id: {group_id}")
                if group_id:
                    product_sku = legacy_group_to_sku.get(group_id)
                    print(f"DEBUG fallback group_id: {group_id} -> product_sku: {product_sku}")

            if not product_sku:
                unmapped_products.append({
                    "shopee_id": shopee_id,
                    "name": data.get("Nome do Anúncio") or data.get("Nome do Produto") or "Desconhecido"
                })
                continue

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
                    ads_category="DIARIO"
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
