"""
MarketplaceService: Orquestrador principal do modulo de marketplaces.
Recebe bytes de arquivo, instancia o processador correto, aplica segregacao
AnimoShop/Novoon, persiste no PostgreSQL e retorna os schemas de resposta.
"""
import json
from datetime import date, timedelta
from decimal import Decimal
from typing import Dict, List, Optional

import pandas as pd
from sqlalchemy import delete, func, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from app.core.time import utcnow
from app.modules.sales.models import Sale, SaleItem

from .models import MarketplaceSalesRecord, MarketplaceSalesUpload
from .processors import (
    AmazonProcessor,
    MadeiraMadeiraProcessor,
    MagaluProcessor,
    MercadoLivreProcessor,
    OlistProcessor,
    ShopeeProcessor,
    SiteProcessor,
    TikTokProcessor,
)
from .processors.base import NOVOON_AIRFRYER_REGEX, NOVOON_MIXER_REGEX, NOVOON_MIXER_EXCLUSION_REGEX
from .schemas import (
    MARKETPLACE_CHOICES,
    MARKETPLACE_TO_CHANNEL,
    MES_TO_INT,
    ConsolidationConfirmRequest,
    ConsolidationConfirmResponse,
    ConsolidationCoverageResponse,
    ConsolidationMatch,
    ConsolidationMatchItem,
    ConsolidationPreviewResponse,
    ConsolidationUnmatchedSale,
    GapReportItem,
    GapReportResponse,
    MarketplaceSalesRecordSchema,
    MarketplaceSummaryItem,
    MarketplaceUploadListItem,
    MarketplaceUploadResponse,
    SegregationSummary,
)

# Slug que ativa a segregacao AnimoShop/Novoon
ANIMOSHOP_SLUG = "animoshop"

_PROCESSOR_MAP = {
    "shopee": ShopeeProcessor,
    "amazon": AmazonProcessor,
    "mercado_livre": MercadoLivreProcessor,
    "magalu": MagaluProcessor,
    "olist": OlistProcessor,
    "madeira_madeira": MadeiraMadeiraProcessor,
    "site": SiteProcessor,
    "tiktok": TikTokProcessor,
}

_CHANNEL_ALIASES: Dict[str, List[str]] = {
    "mercado_livre": [
        "ML",
        "ML ANIMO SHOP",
        "MERCADO LIVRE",
        "MERCADO LIVRE ANIMO SHOP",
    ],
    "site": [
        "SITE",
        "SITE NOVO ON",
        "SITE NOVOON",
        "TRAY",
    ],
    "tiktok": [
        "TIKTOK",
        "TIK TOK",
        "TIKTOK ANIMO SHOP",
        "TIKTOK NOVOON",
    ],
}


def _is_animoshop(company_slug: Optional[str]) -> bool:
    if not company_slug:
        return False
    return company_slug.lower().replace("-", "").replace("_", "") == ANIMOSHOP_SLUG


def _apply_segregation(df: pd.DataFrame, is_animo: bool, company_name: str) -> pd.DataFrame:
    """
    Aplica empresa_tag em cada linha do DataFrame.
    - Se nao e AnimoShop: todos recebem o nome da empresa logada (ex: "Novoon").
    - Se e AnimoShop: produtos Novoon (AirFryer/Mixer) recebem
      "Novoon na AnimoShop", os demais "AnimoShop".
    
    Logica identica ao legacy (marketplace_base_as.py save_and_segregate):
      - AirFryer -> sempre Novoon
      - Mixer/Misturador -> Novoon, EXCETO se contem "bebidas", "portátil", "portatil", "oikos"
    """
    if not is_animo:
        df["empresa_tag"] = company_name
        return df

    produto_col = "Produto" if "Produto" in df.columns else None
    if produto_col:
        produto_str = df[produto_col].astype(str)

        # AirFryer é sempre Novoon
        mask_airfryer = produto_str.str.contains(
            NOVOON_AIRFRYER_REGEX, case=False, regex=True, na=False
        )
        # Mixer/Misturador é Novoon...
        mask_mixer = produto_str.str.contains(
            NOVOON_MIXER_REGEX, case=False, regex=True, na=False
        )
        # ...EXCETO se for de bebidas/portátil/oikos (esses são AnimoShop)
        mask_exclusion = produto_str.str.contains(
            NOVOON_MIXER_EXCLUSION_REGEX, case=False, regex=True, na=False
        )
        
        mask_novoon = mask_airfryer | (mask_mixer & ~mask_exclusion)
        
        df["empresa_tag"] = "AnimoShop"
        df.loc[mask_novoon, "empresa_tag"] = "Novoon na AnimoShop"
    else:
        df["empresa_tag"] = "AnimoShop"

    return df


def _build_segregation_summary(df: pd.DataFrame) -> List[SegregationSummary]:
    """Agrega metricas por empresa_tag."""
    if "empresa_tag" not in df.columns or df.empty:
        return []

    result = []
    for tag, group in df.groupby("empresa_tag"):
        result.append(
            SegregationSummary(
                empresa_tag=str(tag),
                total_records=len(group),
                total_faturamento=Decimal(str(round(float(group["faturamento"].sum()), 2))),
                total_frete=Decimal(str(round(float(group["frete"].sum()), 2))),
                total_comissoes=Decimal(str(round(float(group["comissoes"].sum()), 2))),
                total_lucro_liquido=Decimal(str(round(float(group["lucro_liquido"].sum()), 2))),
            )
        )
    return result


def _safe_decimal(val: object) -> Decimal:
    try:
        return Decimal(str(round(float(val), 2)))  # type: ignore[arg-type]
    except Exception:
        return Decimal("0")


def _safe_int(val: object) -> int:
    try:
        v = int(val)  # type: ignore[arg-type]
        return 0 if pd.isna(val) else v  # type: ignore[arg-type]
    except Exception:
        return 0


def _safe_str(val: object) -> Optional[str]:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).strip()
    return s if s and s.lower() not in ("nan", "none", "nat") else None


_DEDUP_EMPTY_ORDER_IDS = {"", "0", "0.0"}


def _is_dedup_order_id(order_id: Optional[str]) -> bool:
    if order_id is None:
        return False
    return order_id.strip() not in _DEDUP_EMPTY_ORDER_IDS


def _record_dedup_key(
    order_id: Optional[str],
    sku: Optional[str],
    dia: Optional[int],
    mes: Optional[str],
    ano: Optional[int],
    faturamento: object,
    frete: object,
    comissoes: object,
    lucro_liquido: object,
) -> tuple:
    return (
        order_id,
        sku,
        int(dia) if dia is not None else None,
        mes,
        int(ano) if ano is not None else None,
        _safe_decimal(faturamento if faturamento is not None else 0),
        _safe_decimal(frete if frete is not None else 0),
        _safe_decimal(comissoes if comissoes is not None else 0),
        _safe_decimal(lucro_liquido if lucro_liquido is not None else 0),
    )


async def _load_existing_marketplace_keys(
    session: AsyncSession,
    company_id: int,
    marketplace: str,
    order_ids: List[str],
) -> set:
    existing_keys: set = set()
    for i in range(0, len(order_ids), 500):
        chunk = order_ids[i : i + 500]
        result = await session.execute(
            select(
                MarketplaceSalesRecord.order_id,
                MarketplaceSalesRecord.sku,
                MarketplaceSalesRecord.dia,
                MarketplaceSalesRecord.mes,
                MarketplaceSalesRecord.ano,
                MarketplaceSalesRecord.faturamento,
                MarketplaceSalesRecord.frete,
                MarketplaceSalesRecord.comissoes,
                MarketplaceSalesRecord.lucro_liquido,
            ).where(
                MarketplaceSalesRecord.company_id == company_id,
                MarketplaceSalesRecord.marketplace == marketplace,
                MarketplaceSalesRecord.order_id.in_(chunk),  # type: ignore[attr-defined]
            )
        )
        for row in result.all():
            order_id, sku, dia, mes, ano, faturamento, frete, comissoes, lucro_liquido = row
            if not _is_dedup_order_id(order_id):
                continue
            existing_keys.add(
                _record_dedup_key(
                    _safe_str(order_id),
                    _safe_str(sku),
                    dia,
                    _safe_str(mes),
                    ano,
                    faturamento,
                    frete,
                    comissoes,
                    lucro_liquido,
                )
            )
    return existing_keys


def _channel_variants_for_marketplace(marketplace: str) -> List[str]:
    base = MARKETPLACE_TO_CHANNEL.get(marketplace, marketplace.upper()).strip()
    variants = {
        base,
        base.upper(),
        base.title(),
        f"{base} ANIMO SHOP",
        f"{base.upper()} ANIMO SHOP",
        f"{base.title()} Animo Shop",
    }
    variants.update(alias.strip() for alias in _CHANNEL_ALIASES.get(marketplace, []))
    return sorted(v for v in variants if v)


class MarketplaceService:

    @staticmethod
    def detect_marketplace(file_bytes: bytes, filename: str) -> str:
        import io
        import os
        ext = os.path.splitext(filename)[1].lower()
        
        # Leitura preliminar de texto bruto nos primeiros bytes
        raw_head = ""
        for enc in ["utf-8-sig", "utf-8", "latin1", "cp1252"]:
            try:
                raw_head = file_bytes[:25000].decode(enc, errors="ignore").lower()
                if raw_head:
                    break
            except Exception:
                pass

        df = None
        if ext == ".csv":
            for enc in ["utf-8-sig", "utf-8", "latin1", "cp1252"]:
                try:
                    df = pd.read_csv(io.BytesIO(file_bytes), nrows=15, sep=None, engine="python", encoding=enc)
                    break
                except Exception:
                    continue
            if df is None:
                try:
                    df = pd.read_csv(io.BytesIO(file_bytes), nrows=15, sep=",", engine="python")
                except Exception:
                    pass
        else:
            try:
                df = pd.read_excel(io.BytesIO(file_bytes), nrows=15, engine="calamine")
            except Exception:
                try:
                    df = pd.read_excel(io.BytesIO(file_bytes), nrows=15)
                except Exception:
                    try:
                        df = pd.read_csv(io.BytesIO(file_bytes), nrows=15, sep=None, engine="python")
                    except Exception:
                        pass

        all_text = raw_head
        if df is not None:
            cols_text = " ".join([str(c) for c in df.columns]).lower()
            rows_text = ""
            for _, row in df.iterrows():
                rows_text += " " + " ".join([str(x) for x in row.values if pd.notna(x)]).lower()
            all_text = f"{all_text} {cols_text} {rows_text}"

        # TikTok Shop: "creator handle", "tiktok", "package id", "delivery option", ou extrato financeiro merchant_statement_profit_loss
        if (
            "creator handle" in all_text
            or "tiktok" in all_text
            or "tiktok" in filename.lower()
            or "merchant_statement_profit_loss" in filename.lower()
            or ("order id" in all_text and ("package id" in all_text or "creator handle" in all_text or "delivery option" in all_text or "buyer username" in all_text or "warehouse name" in all_text))
            or "saldo do tiktok shop" in all_text
            or "taxa de serviço do sfp" in all_text
            or ("a ser enviado" in all_text and "aguardando coleta" in all_text)
            or "platform unique order id" in all_text
        ):
            return "tiktok"

        if df is None and not raw_head:
            raise ValueError("Falha ao ler o cabeçalho do arquivo. Verifique se é um CSV ou Excel válido.")

        # Shopee: "id do pedido" ou "order id" e ("opção de envio" ou "status do pedido")
        if ("id do pedido" in all_text or "order id" in all_text) and ("opção de envio" in all_text or "status do pedido" in all_text):
            return "shopee"
            
        # Amazon: "order-id" ou "id do pedido", e ("sku" ou "asin")
        if ("order-id" in all_text or "id do pedido" in all_text) and ("sku" in all_text or "asin" in all_text) and "status do pedido" not in all_text:
            return "amazon"
            
        # Mercado Livre: "número da venda" ou "numero da venda" ou "n.º de venda"
        if "número da venda" in all_text or "numero da venda" in all_text or "n.º de venda" in all_text or "n.o de venda" in all_text:
            return "mercado_livre"
            
        # Magalu: "pedido", "loja", "total cliente" ou "pago pelo magalu"
        if "pago pelo magalu" in all_text:
            return "magalu"
        if "pedido" in all_text and "loja" in all_text and "total cliente" in all_text:
            return "magalu"
            
        # Olist: "pedido", "status", "valor do repasse"
        if "pedido" in all_text and "valor do repasse" in all_text:
            return "olist"
            
        # MadeiraMadeira: "código", "nome", "valor aprovado" ou "pedido site mm"
        if "madeiramadeira" in all_text or "pedido site mm" in all_text:
            return "madeira_madeira"
        if ("código" in all_text or "codigo" in all_text) and "valor aprovado" in all_text:
            return "madeira_madeira"
            
        # Fallbacks genéricos
        if "order-id" in all_text: return "amazon"
        if "número da venda" in all_text or "numero da venda" in all_text or "n.º de venda" in all_text or "n.o de venda" in all_text: return "mercado_livre"
        if "id do pedido" in all_text: return "shopee"
        if "pedido" in all_text and "loja" in all_text: return "magalu"
        if "site" in filename.lower() or "tray" in all_text or "loja virtual" in all_text or "ecommerce" in all_text or "e-commerce" in all_text:
            return "site"

        raise ValueError("Não foi possível identificar o marketplace automaticamente a partir da planilha. Verifique o formato do arquivo.")

    @staticmethod
    async def process_upload(
        session: AsyncSession,
        file_bytes: bytes,
        filename: str,
        marketplace: str,
        company_id: int,
        company_slug: Optional[str] = None,
        company_name: Optional[str] = None,
    ) -> MarketplaceUploadResponse:
        """
        Ponto de entrada principal: processa planilha e persiste resultados.
        Raises ValueError para marketplace invalido.
        Raises RuntimeError se o processamento falhar.
        """
        import asyncio

        if marketplace == "auto":
            marketplace = await asyncio.to_thread(MarketplaceService.detect_marketplace, file_bytes, filename)

        if marketplace not in _PROCESSOR_MAP:
            raise ValueError(f"Marketplace '{marketplace}' invalido. Opcoes: {list(_PROCESSOR_MAP)}")

        processor_cls = _PROCESSOR_MAP[marketplace]
        processor = processor_cls()

        try:
            df = await asyncio.to_thread(processor.process_file, file_bytes, filename)
        except Exception as exc:
            raise RuntimeError(f"Erro ao processar arquivo: {exc}") from exc

        if df is None or df.empty:
            raise RuntimeError(
                f"O arquivo '{filename}' nao possui as colunas esperadas para o marketplace '{marketplace}'. "
                f"Verifique se o formato da planilha esta correto."
            )

        # Segregacao AnimoShop
        is_animo = _is_animoshop(company_slug)
        effective_name = company_name or (company_slug or "Empresa")
        df = _apply_segregation(df, is_animo, effective_name)

        rows_dict = df.to_dict(orient="records")

        # Deduplica linhas identicas ja persistidas (ou repetidas no proprio arquivo)
        # para que re-uploads da mesma planilha nao contem os pedidos em dobro.
        candidate_keys = []
        candidate_order_ids = set()
        for row in rows_dict:
            order_id = _safe_str(
                row.get("Id do Pedido Unificado") or row.get("order_id")
            )
            key = _record_dedup_key(
                order_id,
                _safe_str(row.get("SKU")),
                _safe_int(row.get("dia")) or None,
                _safe_str(row.get("mes")),
                _safe_int(row.get("ano")) or None,
                row.get("faturamento", 0),
                row.get("frete", 0),
                row.get("comissoes", 0),
                row.get("lucro_liquido", 0),
            )
            candidate_keys.append((order_id, key))
            if _is_dedup_order_id(order_id):
                candidate_order_ids.add(order_id)

        existing_keys: set = set()
        if candidate_order_ids:
            existing_keys = await _load_existing_marketplace_keys(
                session, company_id, marketplace, sorted(candidate_order_ids)
            )

        seen_keys = set(existing_keys)
        keep_flags: List[bool] = []
        for order_id, key in candidate_keys:
            if not _is_dedup_order_id(order_id):
                keep_flags.append(True)
                continue
            if key in seen_keys:
                keep_flags.append(False)
                continue
            seen_keys.add(key)
            keep_flags.append(True)

        if not all(keep_flags):
            kept_positions = [i for i, keep in enumerate(keep_flags) if keep]
            df = df.iloc[kept_positions].reset_index(drop=True)
            rows_dict = [rows_dict[i] for i in kept_positions]

        # Resumo financeiro geral
        total_faturamento = _safe_decimal(df["faturamento"].sum() if "faturamento" in df.columns else 0)
        total_frete = _safe_decimal(df["frete"].sum() if "frete" in df.columns else 0)
        total_comissoes = _safe_decimal(df["comissoes"].sum() if "comissoes" in df.columns else 0)
        total_lucro_liquido = _safe_decimal(df["lucro_liquido"].sum() if "lucro_liquido" in df.columns else 0)
        segregation = _build_segregation_summary(df)

        # Persiste o upload
        upload = MarketplaceSalesUpload(
            company_id=company_id,
            marketplace=marketplace,
            original_filename=filename,
            total_records=len(df),
            total_faturamento=total_faturamento,
            total_frete=total_frete,
            total_comissoes=total_comissoes,
            total_lucro_liquido=total_lucro_liquido,
            segregation_summary=json.dumps(
                [s.model_dump(mode="json") for s in segregation]
            ),
            status="processed",
        )
        session.add(upload)
        await session.flush()  # garante upload.id antes de inserir records

        # Persiste cada linha de forma otimizada em lote
        records_db: List[MarketplaceSalesRecord] = []
        records_schema: List[MarketplaceSalesRecordSchema] = []

        for row in rows_dict:
            rec = MarketplaceSalesRecord(
                upload_id=upload.id,  # type: ignore[arg-type]
                company_id=company_id,
                marketplace=marketplace,
                order_id=_safe_str(row.get("Id do Pedido Unificado") or row.get("order_id")),
                product_name=_safe_str(row.get("Produto")),
                sku=_safe_str(row.get("SKU")),
                faturamento=_safe_decimal(row.get("faturamento", 0)),
                frete=_safe_decimal(row.get("frete", 0)),
                comissoes=_safe_decimal(row.get("comissoes", 0)),
                lucro_liquido=_safe_decimal(row.get("lucro_liquido", 0)),
                contagem_pedidos=_safe_int(row.get("contagem_pedidos", 1)),
                dia=_safe_int(row.get("dia")) or None,
                mes=_safe_str(row.get("mes")),
                ano=_safe_int(row.get("ano")) or None,
                empresa_tag=str(row.get("empresa_tag", "")),
            )
            records_db.append(rec)

            records_schema.append(
                MarketplaceSalesRecordSchema(
                    order_id=rec.order_id,
                    product_name=rec.product_name,
                    sku=rec.sku,
                    faturamento=rec.faturamento,
                    frete=rec.frete,
                    comissoes=rec.comissoes,
                    lucro_liquido=rec.lucro_liquido,
                    contagem_pedidos=rec.contagem_pedidos,
                    dia=rec.dia,
                    mes=rec.mes,
                    ano=rec.ano,
                    empresa_tag=rec.empresa_tag,
                    marketplace=marketplace,
                )
            )

        if records_db:
            session.add_all(records_db)

        await session.commit()
        await session.refresh(upload)

        return MarketplaceUploadResponse(
            upload_id=upload.id,  # type: ignore[arg-type]
            marketplace=marketplace,
            marketplace_label=MARKETPLACE_CHOICES.get(marketplace, marketplace),
            original_filename=filename,
            total_records=len(df),
            total_faturamento=total_faturamento,
            total_frete=total_frete,
            total_comissoes=total_comissoes,
            total_lucro_liquido=total_lucro_liquido,
            segregation=segregation,
            records=records_schema,
            created_at=upload.created_at.isoformat(),
        )

    @staticmethod
    async def list_uploads(
        session: AsyncSession,
        company_id: int,
        marketplace: Optional[str] = None,
        offset: int = 0,
        limit: int = 50,
    ) -> List[MarketplaceUploadListItem]:
        query = (
            select(MarketplaceSalesUpload)
            .where(MarketplaceSalesUpload.company_id == company_id)
            .order_by(desc(MarketplaceSalesUpload.created_at))
        )
        if marketplace:
            query = query.where(MarketplaceSalesUpload.marketplace == marketplace)

        result = await session.execute(query.offset(offset).limit(limit))
        uploads = list(result.scalars().all())

        if not uploads:
            return []

        # Calcula confirmed_count: quantas sales estao consolidadas por upload
        # SaleItem.consolidation_upload_id liga sale_item -> upload
        upload_ids = [u.id for u in uploads if u.id is not None]
        confirmed_counts: Dict[int, int] = {uid: 0 for uid in upload_ids}

        confirmed_result = await session.execute(
            select(
                SaleItem.consolidation_upload_id,
                func.count(func.distinct(SaleItem.sale_id)).label("cnt"),
            )
            .where(
                SaleItem.consolidation_upload_id.in_(upload_ids),  # type: ignore[attr-defined]
                SaleItem.company_id == company_id,
                SaleItem.consolidated_at.isnot(None),  # type: ignore[attr-defined]
            )
            .group_by(SaleItem.consolidation_upload_id)
        )
        for row in confirmed_result.all():
            if row.consolidation_upload_id is not None:
                confirmed_counts[row.consolidation_upload_id] = int(row.cnt)

        items = []
        for u in uploads:
            uid = u.id or 0
            confirmed = confirmed_counts.get(uid, 0)
            total = u.total_records or 0
            if confirmed == 0:
                status = "none"
            elif confirmed >= total:
                status = "confirmed"
            else:
                status = "partial"

            items.append(
                MarketplaceUploadListItem(
                    upload_id=uid,
                    marketplace=u.marketplace,
                    marketplace_label=MARKETPLACE_CHOICES.get(u.marketplace, u.marketplace),
                    original_filename=u.original_filename,
                    total_records=total,
                    total_faturamento=u.total_faturamento,
                    total_frete=u.total_frete,
                    total_comissoes=u.total_comissoes,
                    total_lucro_liquido=u.total_lucro_liquido,
                    created_at=u.created_at.isoformat(),
                    confirmed_count=confirmed,
                    consolidation_status=status,
                )
            )
        return items

    @staticmethod
    async def get_upload(
        session: AsyncSession,
        upload_id: int,
        company_id: int,
    ) -> Optional[MarketplaceUploadResponse]:
        result = await session.execute(
            select(MarketplaceSalesUpload).where(
                MarketplaceSalesUpload.id == upload_id,
                MarketplaceSalesUpload.company_id == company_id,
            )
        )
        upload = result.scalars().first()
        if not upload:
            return None

        # Busca os records
        recs_result = await session.execute(
            select(MarketplaceSalesRecord).where(
                MarketplaceSalesRecord.upload_id == upload_id
            )
        )
        recs = list(recs_result.scalars().all())

        records_schema = [
            MarketplaceSalesRecordSchema(
                order_id=r.order_id,
                product_name=r.product_name,
                sku=r.sku,
                faturamento=r.faturamento,
                frete=r.frete,
                comissoes=r.comissoes,
                lucro_liquido=r.lucro_liquido,
                contagem_pedidos=r.contagem_pedidos,
                dia=r.dia,
                mes=r.mes,
                ano=r.ano,
                empresa_tag=r.empresa_tag,
                marketplace=r.marketplace,
            )
            for r in recs
        ]

        # Reconstroi segregation summary do JSON salvo
        segregation: List[SegregationSummary] = []
        if upload.segregation_summary:
            try:
                raw = json.loads(upload.segregation_summary)
                segregation = [SegregationSummary(**item) for item in raw]
            except Exception:
                pass

        return MarketplaceUploadResponse(
            upload_id=upload.id,  # type: ignore[arg-type]
            marketplace=upload.marketplace,
            marketplace_label=MARKETPLACE_CHOICES.get(upload.marketplace, upload.marketplace),
            original_filename=upload.original_filename,
            total_records=upload.total_records,
            total_faturamento=upload.total_faturamento,
            total_frete=upload.total_frete,
            total_comissoes=upload.total_comissoes,
            total_lucro_liquido=upload.total_lucro_liquido,
            segregation=segregation,
            records=records_schema,
            created_at=upload.created_at.isoformat(),
        )

    @staticmethod
    async def delete_upload(
        session: AsyncSession,
        upload_id: int,
        company_id: int,
    ) -> bool:
        result = await session.execute(
            select(MarketplaceSalesUpload).where(
                MarketplaceSalesUpload.id == upload_id,
                MarketplaceSalesUpload.company_id == company_id,
            )
        )
        upload = result.scalars().first()
        if not upload:
            return False

        # Deleta records associados em lote
        await session.execute(
            delete(MarketplaceSalesRecord).where(
                MarketplaceSalesRecord.upload_id == upload_id,
                MarketplaceSalesRecord.company_id == company_id,
            )
        )

        await session.delete(upload)
        await session.commit()
        return True

    @staticmethod
    async def get_summary(
        session: AsyncSession,
        company_id: int,
        mes: Optional[str] = None,
        ano: Optional[int] = None,
    ) -> List[MarketplaceSummaryItem]:
        """
        Retorna resumo agregado por marketplace.
        Quando mes/ano fornecidos, agrega direto dos records (mais preciso por periodo).
        Sem filtro, agrega dos uploads (mais rapido).
        """
        if mes or ano:
            # Agrega dos records para filtro preciso por periodo
            query = (
                select(
                    MarketplaceSalesRecord.marketplace,
                    func.count(func.distinct(MarketplaceSalesRecord.upload_id)).label("total_uploads"),
                    func.count(MarketplaceSalesRecord.id).label("total_records"),
                    func.sum(MarketplaceSalesRecord.faturamento).label("total_faturamento"),
                    func.sum(MarketplaceSalesRecord.frete).label("total_frete"),
                    func.sum(MarketplaceSalesRecord.comissoes).label("total_comissoes"),
                    func.sum(MarketplaceSalesRecord.lucro_liquido).label("total_lucro_liquido"),
                )
                .where(MarketplaceSalesRecord.company_id == company_id)
                .group_by(MarketplaceSalesRecord.marketplace)
            )
            if mes:
                query = query.where(MarketplaceSalesRecord.mes == mes)
            if ano:
                query = query.where(MarketplaceSalesRecord.ano == ano)
        else:
            # Agrega dos uploads (sem filtro de periodo)
            query = (
                select(
                    MarketplaceSalesUpload.marketplace,
                    func.count(MarketplaceSalesUpload.id).label("total_uploads"),
                    func.sum(MarketplaceSalesUpload.total_records).label("total_records"),
                    func.sum(MarketplaceSalesUpload.total_faturamento).label("total_faturamento"),
                    func.sum(MarketplaceSalesUpload.total_frete).label("total_frete"),
                    func.sum(MarketplaceSalesUpload.total_comissoes).label("total_comissoes"),
                    func.sum(MarketplaceSalesUpload.total_lucro_liquido).label("total_lucro_liquido"),
                )
                .where(MarketplaceSalesUpload.company_id == company_id)
                .group_by(MarketplaceSalesUpload.marketplace)
            )

        result = await session.execute(query)
        rows = result.all()

        return [
            MarketplaceSummaryItem(
                marketplace=row.marketplace,
                marketplace_label=MARKETPLACE_CHOICES.get(row.marketplace, row.marketplace),
                total_uploads=int(row.total_uploads or 0),
                total_records=int(row.total_records or 0),
                total_faturamento=_safe_decimal(row.total_faturamento or 0),
                total_frete=_safe_decimal(row.total_frete or 0),
                total_comissoes=_safe_decimal(row.total_comissoes or 0),
                total_lucro_liquido=_safe_decimal(row.total_lucro_liquido or 0),
            )
            for row in rows
        ]

    # ---------------------------------------------------------------------------
    # Consolidation engine (Fase 4/5)
    # ---------------------------------------------------------------------------

    @staticmethod
    async def get_consolidation_preview(
        session: AsyncSession,
        upload_id: int,
        company_id: int,
    ) -> ConsolidationPreviewResponse:
        """
        Matches MarketplaceSalesRecord rows from an upload against local Sale/SaleItem rows.

        Matching strategy (in priority order):
        1. Exact: Sale.marketplace_order_id == MarketplaceSalesRecord.order_id  (when Phase 8 is done)
        2. Fuzzy: same channel + same month/year + SKU overlap + faturamento within ±5%

        Returns a preview with matched/unmatched sets for the user to confirm.
        """
        # Load upload metadata
        upload_result = await session.execute(
            select(MarketplaceSalesUpload).where(
                MarketplaceSalesUpload.id == upload_id,
                MarketplaceSalesUpload.company_id == company_id,
            )
        )
        upload = upload_result.scalars().first()
        if not upload:
            raise ValueError(f"Upload {upload_id} nao encontrado.")

        marketplace = upload.marketplace

        # Load all records from this upload
        recs_result = await session.execute(
            select(MarketplaceSalesRecord).where(
                MarketplaceSalesRecord.upload_id == upload_id,
                MarketplaceSalesRecord.company_id == company_id,
            )
        )
        records: List[MarketplaceSalesRecord] = list(recs_result.scalars().all())

        # Determine date range from upload records
        years = {r.ano for r in records if r.ano}
        months_str = {r.mes for r in records if r.mes}
        month_ints = {MES_TO_INT.get((m or "").lower().strip(), 0) for m in months_str} - {0}

        if not years or not month_ints:
            # Cannot determine period — return empty preview
            return ConsolidationPreviewResponse(
                upload_id=upload_id,
                marketplace=marketplace,
                total_records=len(records),
                matched=[],
                unmatched_sales=[],
                unmatched_records=[
                    MarketplaceSalesRecordSchema(
                        order_id=r.order_id, product_name=r.product_name, sku=r.sku,
                        faturamento=r.faturamento, frete=r.frete, comissoes=r.comissoes,
                        lucro_liquido=r.lucro_liquido, contagem_pedidos=r.contagem_pedidos,
                        dia=r.dia, mes=r.mes, ano=r.ano, empresa_tag=r.empresa_tag,
                        marketplace=r.marketplace,
                    )
                    for r in records
                ],
            )

        min_year = min(years)
        max_year = max(years)
        min_month = min(month_ints)
        max_month = max(month_ints)

        # Build date range spanning all months in the upload
        from datetime import date as date_cls
        import calendar
        start_date = date_cls(min_year, min_month, 1)
        last_day = calendar.monthrange(max_year, max_month)[1]
        end_date = date_cls(max_year, max_month, last_day)

        # Load Sales in date range for this channel
        channel_variants = _channel_variants_for_marketplace(marketplace)
        # Collect all order IDs from upload to bypass date filter for exact matches
        all_order_ids = {r.order_id for r in records if r.order_id}
        if marketplace == "magalu":
            all_order_ids.update({r.replace("LU-", "") for r in all_order_ids if r})

        # Load Sales primarily by marketplace_order_id (SEUPEDIDO).
        # We use a broad date range fallback (+/- 45 days) to identify ERP sales that 
        # were NOT in the spreadsheet (unmatched) for the target period.
        sales_result = await session.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                or_(
                    Sale.marketplace_order_id.in_(list(all_order_ids)),
                    and_(
                        Sale.issue_date >= start_date - timedelta(days=45),
                        Sale.issue_date <= end_date + timedelta(days=45)
                    )
                ),
                func.trim(Sale.channel).in_(channel_variants),  # type: ignore[attr-defined]
            )
        )
        sales: List[Sale] = list(sales_result.scalars().all())

        # Bulk-load SaleItems for these sales
        sale_ids = [s.id for s in sales if s.id is not None]
        items_result = await session.execute(
            select(SaleItem).where(
                SaleItem.sale_id.in_(sale_ids),  # type: ignore[attr-defined]
                SaleItem.company_id == company_id,
            )
        )
        all_sale_items: List[SaleItem] = list(items_result.scalars().all())
        items_by_sale: Dict[int, List[SaleItem]] = {}
        for si in all_sale_items:
            items_by_sale.setdefault(si.sale_id, []).append(si)

        # Load AppConfig + product weights via shared analytics_context loaders
        from app.modules.sales.analytics_context import (
            get_financial_configs_async,
            get_product_weights_async,
        )
        from app.modules.sales.margin_engine import compute_item_economics

        margin_configs = await get_financial_configs_async(
            session,
            company_id,
            default_commission_percent=17.5,
            default_freight_percent=8.0,
        )
        product_weights = await get_product_weights_async(session, company_id)


        import re
        def normalize_order_id(oid: str) -> str:
            if not oid:
                return ""
            oid = str(oid).strip()
            if oid.endswith('.0'):
                oid = oid[:-2]
            # Remove all non-alphanumeric characters to avoid format mismatches
            return re.sub(r'[^A-Za-z0-9]', '', oid).upper()

        # Index sales by marketplace_order_id for exact match
        sales_by_order: Dict[str, Sale] = {}
        for s in sales:
            if s.marketplace_order_id:
                oid = normalize_order_id(s.marketplace_order_id)
                # Keep Magalu specific logic if needed, though removing 'LU' could be done here.
                # However, removing non-alphanumeric already takes care of the '-'.
                if marketplace == "magalu":
                    oid = oid.replace("LU", "")
                if oid:
                    sales_by_order[oid] = s

        # Group records by order_id
        records_by_orderid: Dict[str, List[MarketplaceSalesRecord]] = {}
        unmatched_early: List[MarketplaceSalesRecord] = []
        for r in records:
            oid = normalize_order_id(r.order_id)
            if marketplace == "magalu":
                oid = oid.replace("LU", "")
            if oid:
                records_by_orderid.setdefault(oid, []).append(r)
            else:
                unmatched_early.append(r)

        matched_sale_ids: set = set()
        matched_record_ids: set = set()
        matched: List[ConsolidationMatch] = []
        unmatched_records: List[MarketplaceSalesRecordSchema] = []

        for r in unmatched_early:
            unmatched_records.append(
                MarketplaceSalesRecordSchema(
                    order_id="", product_name=r.product_name, sku=r.sku,
                    faturamento=r.faturamento, frete=r.frete, comissoes=r.comissoes,
                    lucro_liquido=r.lucro_liquido, contagem_pedidos=r.contagem_pedidos,
                    dia=r.dia, mes=r.mes, ano=r.ano, empresa_tag=r.empresa_tag,
                    marketplace=r.marketplace,
                )
            )

        for oid, rec_list in records_by_orderid.items():
            sale = sales_by_order.get(oid)
            
            if not sale:
                # This order ID in spreadsheet was not found in ERP
                for r in rec_list:
                    unmatched_records.append(
                        MarketplaceSalesRecordSchema(
                            order_id=r.order_id, product_name=r.product_name, sku=r.sku,
                            faturamento=r.faturamento, frete=r.frete, comissoes=r.comissoes,
                            lucro_liquido=r.lucro_liquido, contagem_pedidos=r.contagem_pedidos,
                            dia=r.dia, mes=r.mes, ano=r.ano, empresa_tag=r.empresa_tag,
                            marketplace=r.marketplace,
                        )
                    )
                continue

            # Found a match!
            sale_items = items_by_sale.get(sale.id or 0, [])
            total_val = float(sale.total_value or 0)
            use_raw_freight = sale.consolidated_at is not None

            # Aggregate totals from ALL records for this order ID in spreadsheet.
            # We treat these as negative values because they are COSTS.
            total_real_freight = -sum(float(r.frete or 0) for r in rec_list)
            total_real_commission = -sum(float(r.comissoes or 0) for r in rec_list)

            # Build match items with margin_engine estimated commission & freight
            match_items: List[ConsolidationMatchItem] = []
            raw_item_revenue = sum(
                float(si.price or 0) * float(si.quantity or 0) for si in sale_items
            )
            estimated_freight = 0.0

            if sale_items:
                for si in sale_items:
                    qty = float(si.quantity or 0)
                    item_total = float(si.price or 0) * qty
                    share = (item_total / raw_item_revenue) if raw_item_revenue > 0 else (1.0 / len(sale_items))
                    alloc_rev = (total_val * share) if total_val > 0 else item_total
                    weight_kg = product_weights.get(str(si.code or "").strip())

                    item_real_commission = total_real_commission * share
                    econ = compute_item_economics(
                        item_revenue=alloc_rev,
                        quantity=qty,
                        cost_price=0.0,
                        channel_name=sale.channel or "",
                        revenue_ratio=share,
                        configs=margin_configs,
                        real_commission=None,
                        real_freight=sale.real_freight,
                        use_raw=use_raw_freight,
                        uf=getattr(sale, "uf", None),
                        weight_kg=weight_kg,
                    )
                    item_estimated_commission = -max(0.0, econ.commission - econ.erp_subsidy)
                    estimated_freight += econ.freight

                    match_items.append(
                        ConsolidationMatchItem(
                            sale_item_id=si.id or 0,
                            sku=si.code,
                            product_name=si.name,
                            quantity=qty,
                            estimated_commission=round(item_estimated_commission, 2),
                            real_commission=round(item_real_commission, 2),
                            commission_delta=round(item_real_commission - item_estimated_commission, 2),
                        )
                    )
            else:
                econ = compute_item_economics(
                    item_revenue=total_val,
                    quantity=1.0,
                    cost_price=0.0,
                    channel_name=sale.channel or "",
                    revenue_ratio=1.0,
                    configs=margin_configs,
                    real_commission=None,
                    real_freight=sale.real_freight,
                    use_raw=use_raw_freight,
                    uf=getattr(sale, "uf", None),
                    weight_kg=None,
                )
                estimated_freight = econ.freight

            matched_sale_ids.add(sale.id)
            for r in rec_list:
                matched_record_ids.add(r.id)

            estimated_freight_cost = -estimated_freight

            matched.append(
                ConsolidationMatch(
                    sale_id=sale.id or 0,
                    erp_order_id=int(sale.erp_order_id),
                    marketplace_record_id=rec_list[0].id or 0, # Link to primary record
                    upload_id=upload_id,
                    match_type="exact",
                    issue_date=sale.issue_date.isoformat(),
                    channel=sale.channel,
                    estimated_freight=round(estimated_freight_cost, 2),
                    real_freight=round(total_real_freight, 2),
                    freight_delta=round(total_real_freight - estimated_freight_cost, 2),
                    items=match_items,
                    is_ghost=False,
                )
            )

        # Unmatched sales (ERP sales not found in spreadsheet)
        # We restrict this MUCH MORE strictly to the spreadsheet range
        ghost_start = start_date - timedelta(days=2)
        ghost_end = end_date + timedelta(days=2)

        unmatched_sales = [
            ConsolidationUnmatchedSale(
                sale_id=sale.id or 0,
                erp_order_id=int(sale.erp_order_id),
                issue_date=sale.issue_date.isoformat(),
                channel=sale.channel,
                total_value=float(sale.total_value or 0),
            )
            for sale in sales
            if sale.id not in matched_sale_ids and ghost_start <= sale.issue_date <= ghost_end
        ]



        return ConsolidationPreviewResponse(
            upload_id=upload_id,
            marketplace=marketplace,
            total_records=len(records),
            matched=matched,
            unmatched_sales=unmatched_sales,
            unmatched_records=unmatched_records,
        )

    @staticmethod
    async def confirm_consolidation(
        session: AsyncSession,
        payload: ConsolidationConfirmRequest,
        company_id: int,
    ) -> ConsolidationConfirmResponse:
        """
        Applies the consolidation: writes real_freight to Sale and real_commission to SaleItems.
        Optionally marks selected sales as cancelled (ghost sales).

        Only writes to sales/items the user explicitly accepted.
        Preserves existing real_commission values already consolidated by a prior upload.
        """

        # Re-run preview to get the match data (source of truth)
        preview = await MarketplaceService.get_consolidation_preview(
            session=session,
            upload_id=payload.upload_id,
            company_id=company_id,
        )

        accepted_ids = set(payload.accepted_match_ids)
        sales_consolidated = 0
        items_consolidated = 0
        errors: List[str] = []

        now = utcnow()

        accepted_matches = [m for m in preview.matched if m.sale_id in accepted_ids]
        accepted_sale_ids = [m.sale_id for m in accepted_matches]
        accepted_item_ids = [
            im.sale_item_id for m in accepted_matches for im in m.items
        ]
        all_sale_ids = list({*accepted_sale_ids, *payload.cancel_sale_ids})

        sales_by_id: dict[int, Sale] = {}
        for i in range(0, len(all_sale_ids), 500):
            chunk = all_sale_ids[i : i + 500]
            rows = (
                await session.execute(
                    select(Sale).where(
                        Sale.id.in_(chunk),
                        Sale.company_id == company_id,
                    )
                )
            ).scalars().all()
            for s in rows:
                sales_by_id[s.id] = s

        items_by_id: dict[int, SaleItem] = {}
        for i in range(0, len(accepted_item_ids), 500):
            chunk = accepted_item_ids[i : i + 500]
            rows = (
                await session.execute(
                    select(SaleItem).where(
                        SaleItem.id.in_(chunk),
                        SaleItem.company_id == company_id,
                    )
                )
            ).scalars().all()
            for si in rows:
                items_by_id[si.id] = si

        for match in accepted_matches:
            sale = sales_by_id.get(match.sale_id)
            if not sale:
                errors.append(f"Sale {match.sale_id} nao encontrada.")
                continue

            sale.real_freight = match.real_freight
            sale.consolidated_at = now
            session.add(sale)

            for item_match in match.items:
                si = items_by_id.get(item_match.sale_item_id)
                if not si:
                    errors.append(f"SaleItem {item_match.sale_item_id} nao encontrado.")
                    continue
                si.real_commission = item_match.real_commission
                si.consolidated_at = now
                si.consolidation_upload_id = payload.upload_id
                session.add(si)
                items_consolidated += 1

            sales_consolidated += 1

        # Mark ghost sales as cancelled
        cancelled = 0
        for sale_id in payload.cancel_sale_ids:
            sale = sales_by_id.get(sale_id)
            if not sale:
                errors.append(f"Sale {sale_id} para cancelamento nao encontrada.")
                continue
            sale.status = "Cancelado"
            session.add(sale)
            cancelled += 1

        await session.commit()

        return ConsolidationConfirmResponse(
            sales_consolidated=sales_consolidated,
            items_consolidated=items_consolidated,
            sales_cancelled=cancelled,
            errors=errors,
        )

    # ---------------------------------------------------------------------------
    # Coverage report
    # ---------------------------------------------------------------------------

    @staticmethod
    async def get_coverage(
        session: AsyncSession,
        company_id: int,
        start_date: "date",
        end_date: "date",
        marketplace: Optional[str] = None,
    ) -> "ConsolidationCoverageResponse":
        """
        Retorna a cobertura de consolidacao para o periodo:
        - total_revenue: soma de Sale.total_value no periodo
        - consolidated_revenue: soma apenas de sales com consolidated_at IS NOT NULL
        - coverage_pct: percentual consolidado
        """
        channel_filter = None
        channel_variants: Optional[List[str]] = None
        if marketplace:
            channel_key = MARKETPLACE_TO_CHANNEL.get(marketplace)
            if channel_key:
                channel_filter = channel_key
                channel_variants = _channel_variants_for_marketplace(marketplace)

        base_query = select(Sale).where(
            Sale.company_id == company_id,
            Sale.issue_date >= start_date,
            Sale.issue_date <= end_date,
        )
        if channel_filter and channel_variants:
            base_query = base_query.where(
                func.trim(Sale.channel).in_(channel_variants)  # type: ignore[attr-defined]
            )

        result = await session.execute(base_query)
        all_sales: List[Sale] = list(result.scalars().all())

        total_revenue = sum(float(s.total_value or 0) for s in all_sales)
        consolidated_revenue = sum(
            float(s.total_value or 0) for s in all_sales if s.consolidated_at is not None
        )
        total_sales = len(all_sales)
        consolidated_sales = sum(1 for s in all_sales if s.consolidated_at is not None)
        coverage_pct = (consolidated_revenue / total_revenue * 100) if total_revenue > 0 else 0.0

        return ConsolidationCoverageResponse(
            start_date=start_date.isoformat(),
            end_date=end_date.isoformat(),
            total_revenue=round(total_revenue, 2),
            consolidated_revenue=round(consolidated_revenue, 2),
            coverage_pct=round(coverage_pct, 1),
            total_sales=total_sales,
            consolidated_sales=consolidated_sales,
        )

    # ---------------------------------------------------------------------------
    # Gap report
    # ---------------------------------------------------------------------------

    @staticmethod
    async def get_gap_report(
        session: AsyncSession,
        company_id: int,
        start_date: "date",
        end_date: "date",
        marketplace: str,
    ) -> "GapReportResponse":
        """
        Retorna pedidos no ERP que NAO foram consolidados no periodo indicado.
        Util para identificar pedidos em trânsito ou ausentes na planilha.
        """
        channel_variants = _channel_variants_for_marketplace(marketplace)

        sales_result = await session.execute(
            select(Sale).where(
                Sale.company_id == company_id,
                Sale.issue_date >= start_date,
                Sale.issue_date <= end_date,
                func.trim(Sale.channel).in_(channel_variants),  # type: ignore[attr-defined]
            )
        )
        all_sales: List[Sale] = list(sales_result.scalars().all())

        gap_items: List[GapReportItem] = []
        consolidated_count = 0
        for sale in all_sales:
            if sale.consolidated_at is not None:
                consolidated_count += 1
                continue
            gap_items.append(
                GapReportItem(
                    sale_id=sale.id or 0,
                    erp_order_id=int(sale.erp_order_id),
                    marketplace_order_id=sale.marketplace_order_id,
                    issue_date=sale.issue_date.isoformat(),
                    total_value=float(sale.total_value or 0),
                    channel=sale.channel,
                    status=sale.status,
                )
            )

        # Ordena por data decrescente
        gap_items.sort(key=lambda x: x.issue_date, reverse=True)

        return GapReportResponse(
            marketplace=marketplace,
            start_date=start_date.isoformat(),
            end_date=end_date.isoformat(),
            total_erp_sales=len(all_sales),
            consolidated_sales=consolidated_count,
            gap_sales=len(gap_items),
            items=gap_items,
        )
