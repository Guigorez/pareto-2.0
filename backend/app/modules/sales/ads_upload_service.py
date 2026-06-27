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
        sample = text[:8192]
        candidate_delimiters = [",", ";", "|", "\t"]
        sample_lines = [line for line in sample.splitlines() if line.strip()][:20]
        delimiter_scores = {
            delimiter: sum(line.count(delimiter) for line in sample_lines)
            for delimiter in candidate_delimiters
        }
        best_delimiter = max(delimiter_scores, key=delimiter_scores.get, default=",")
        delimiter = best_delimiter if delimiter_scores.get(best_delimiter, 0) > 0 else ","
        return csv.reader(io.StringIO(text), delimiter=delimiter)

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

        required_header_tokens = {
            "nome do anuncio",
            "id do produto",
        }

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

            # Robust header detection: do not rely on first column being exactly '#'
            if required_header_tokens.issubset(normalized_cols):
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
        
        # Load all product groups with shopee_product_id
        groups = session.query(AdsProductGroup).filter(
            AdsProductGroup.company_id == company_id,
            AdsProductGroup.shopee_product_id.isnot(None)
        ).all()
        
        shopee_to_group = {}
        for g in groups:
            shopee_to_group[g.shopee_product_id.strip()] = g.id

        # Load primary SKUs for these groups
        group_ids = list(shopee_to_group.values())
        primary_items = session.query(AdsProductGroupItem).filter(
            AdsProductGroupItem.ads_group_id.in_(group_ids),
            AdsProductGroupItem.is_primary == True
        ).all()
        
        group_to_primary_sku = {item.ads_group_id: item.product_sku for item in primary_items}

        ad_spends = []
        unmapped_products = []
        inserted_count = 0

        for data in rows_data:
            shopee_id = data.get("ID do produto", "").strip()
            if not shopee_id or shopee_id == "-":
                continue
                
            despesas_str = data.get("Despesas", "0").replace(",", ".")
            receita_str = data.get("Receita direta", "0").replace(",", ".")
            conversoes_str = data.get("Conversões Diretas", "0")
            impressoes_str = data.get("Impressões", "0")
            cliques_str = data.get("Cliques", "0")
            itens_vendidos_str = data.get("Itens Vendidos Diretos", "0")
            
            try:
                despesas = float(despesas_str)
                receita = float(receita_str)
                conversoes = int(conversoes_str)
                impressoes = int(impressoes_str)
                cliques = int(cliques_str)
                itens_vendidos = int(itens_vendidos_str)
            except ValueError:
                continue
                
            if despesas == 0 and receita == 0 and conversoes == 0 and impressoes == 0:
                continue

            group_id = shopee_to_group.get(shopee_id)
            if not group_id:
                unmapped_products.append({
                    "shopee_id": shopee_id,
                    "name": data.get("Nome do Anúncio", "Desconhecido")
                })
                continue
            
            product_sku = group_to_primary_sku.get(group_id)
            if not product_sku:
                # Se não tem SKU primário definido, usa o primeiro que achar, ou pula?
                # Pula por enquanto, o ideal é ter o SKU primário
                continue

            ad_spends.append(
                AdSpendCreate(
                    ads_group_id=group_id,
                    product_sku=product_sku,
                    channel="SHOPEE",
                    spend_date=target_date,
                    spent=despesas,
                    revenue=receita,
                    orders_with_ads=conversoes,
                    items_sold=itens_vendidos,
                    impressions=impressoes,
                    clicks=cliques,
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
