import datetime
from fastapi import APIRouter, UploadFile, File, HTTPException, Request, Depends
import pandas as pd
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.dependencies import get_tenant_db as get_async_session
from app.modules.purchase.access import require_procurement_capability
from app.core.time import utcnow
from app.modules.finance.marketplace.services import MarketplaceService
from app.modules.purchase.models import GeneratedLabel

router = APIRouter()

def _safe_str(val) -> str:
    if pd.isna(val) or val is None:
        return ""
    return str(val).strip()

def _safe_datetime(val):
    if isinstance(val, datetime.datetime):
        return val
    if val is None:
        return None
    try:
        if pd.isna(val):
            return None
    except (TypeError, ValueError):
        pass
    try:
        parsed = pd.to_datetime(val, errors="coerce")
    except (TypeError, ValueError):
        return None
    return None if pd.isna(parsed) else parsed

@router.post("/etiquetas/exportar")
async def exportar_etiquetas(request: Request, file: UploadFile = File(...), db: AsyncSession = Depends(get_async_session)):
    """
    Recebe um arquivo Excel (Shopee ou ML), extrai os IDs dos pedidos,
    consulta o SQL Server do ERP (AtonERP) e retorna um Excel com:
    Número, Origem, Data, Nome Cliente.
    """
    await require_procurement_capability(request, db, "procurement.labels_export")
    company = getattr(request.state, "company", None)
    if not company:
        raise HTTPException(status_code=401, detail="Empresa não identificada")
    company_id = company["id"]

    if not file.filename:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido")
        
    import asyncio
    file_bytes = await file.read()
    
    # Identifica marketplace e usa processador existente para ler IDs
    try:
        marketplace = await asyncio.to_thread(MarketplaceService.detect_marketplace, file_bytes, file.filename)
        from app.modules.finance.marketplace.services import _PROCESSOR_MAP
        processor_cls = _PROCESSOR_MAP.get(marketplace)
        if not processor_cls:
            raise ValueError(f"Processador para {marketplace} não encontrado.")
            
        processor = processor_cls()
        df = await asyncio.to_thread(processor.process_file, file_bytes, file.filename)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Erro ao processar planilha: {str(e)}")
        
    if df is None or df.empty:
        raise HTTPException(status_code=400, detail="Planilha vazia ou em formato incorreto.")

    # Extrai os order_ids de forma flexível e robusta
    id_col = None
    for cand in ["Id do Pedido Unificado", "order_id", "Order ID", "ID do pedido", "Order Id", "Número do Pedido", "Numero do Pedido"]:
        if cand in df.columns:
            id_col = cand
            break

    if id_col:
        raw_ids = df[id_col].dropna().astype(str).str.strip()
        order_ids = [oid.replace("LU-", "") for oid in raw_ids if oid and oid != "nan" and oid != "-" and not oid.lower().startswith("platform unique")]
    else:
        order_ids = []

    # Extrai tracking_ids se presentes na planilha (ex: TikTok / Shopee)
    tracking_col = None
    for candidate in ["Tracking ID", "tracking_id", "Tracking Id", "Rastreio", "Código de rastreamento", "Codigo de rastreamento", "Tracking number", "Package ID", "package_id"]:
        if candidate in df.columns:
            tracking_col = candidate
            break

    tracking_ids = []
    if tracking_col:
        raw_track = df[tracking_col].dropna().astype(str).str.strip()
        tracking_ids = [tid for tid in raw_track if tid and tid != "nan" and tid != "-" and not tid.lower().startswith("the order's")]

    all_order_ids = list(set(order_ids))
    if not all_order_ids and not tracking_ids:
        raise HTTPException(status_code=400, detail="Nenhum ID de pedido encontrado na planilha.")

    # Constrói lista expandida para a query SQL (incluindo ids científicos convertidos e tracking)
    search_terms = set(all_order_ids + tracking_ids)
    for oid in all_order_ids:
        if "e+" in oid.lower():
            try:
                search_terms.add(f"{float(oid):.0f}")
            except Exception:
                pass

    search_terms_list = [s for s in search_terms if s]
    if not search_terms_list:
        raise HTTPException(status_code=400, detail="Nenhum ID de pedido válido para consulta.")

    from app.core import erp_gateway
    
    format_strings = ','.join(['%s'] * len(search_terms_list))
    
    query = f"""
        SELECT 
            COALESCE(NULLIF(LTRIM(RTRIM(CAST(p.SEUPEDIDO as NVARCHAR(100)))), ''), LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100))))) as 'SEUPEDIDO',
            LTRIM(RTRIM(CAST(p.PEDIDO as VARCHAR))) as 'Número', 
            ISNULL(e.ORIGEM_NOME, CAST(p.ORIGEM as VARCHAR)) as 'Origem', 
            p.DATA as 'Data', 
            c.NOME as 'Nome Cliente',
            p.POSICAO_API as 'Mktp Envio',
            ISNULL(p.POSICAO_ETQ, 0) as 'has_etiquetas_log',
            nf.NF_DT_EMISSAO,
            nf.LOGISTICA,
            LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO as NVARCHAR(100)))) as 'COD_RASTREAMENTO'
        FROM PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
        LEFT JOIN GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
        LEFT JOIN ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
        LEFT JOIN NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
        WHERE LTRIM(RTRIM(CAST(p.SEUPEDIDO as NVARCHAR(100)))) IN ({format_strings})
           OR LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100)))) IN ({format_strings})
           OR LTRIM(RTRIM(CAST(p.COD_RASTREAMENTO as NVARCHAR(100)))) IN ({format_strings})
    """
    rows = []
    try:
        rows = await asyncio.to_thread(erp_gateway.query_rows, query, tuple(search_terms_list) * 3)
    except Exception:
        # Se falhar a consulta inicial, tenta o fallback antes de estourar erro
        pass

    # Fallback para Novoon caso os pedidos sejam de TikTok (que pertencem a Novoon) e a empresa ativa no momento seja AnimoShop
    if not rows and (marketplace == "tiktok" or any("novoon" in s.lower() for s in search_terms_list)):
        try:
            from app.core.company import Company
            stmt = select(Company).where(Company.slug == "novoon")
            res = await db.execute(stmt)
            novoon = res.scalar_one_or_none()
            if novoon and novoon.erp_database:
                novoon_creds = {
                    "server": novoon.erp_server,
                    "database": novoon.erp_database,
                    "user": novoon.erp_user,
                    "password": novoon.erp_password,
                }
                novoon_rows = await asyncio.to_thread(
                    erp_gateway.query_rows, query, tuple(search_terms_list) * 3, creds=novoon_creds
                )
                if novoon_rows:
                    rows = novoon_rows
        except Exception:
            pass

    found_ids = set()
    enriched_records = []
    for row in rows:
        new_row = dict(row)
        
        if _safe_str(new_row.get('Mktp Envio')).upper() == 'CANCELADO':
            continue
            
        # Pular se logistica não estiver com checkmark positivo (201)
        logistica_val = new_row.get('LOGISTICA')
        if logistica_val != 201:
            continue
            
        emissao = new_row.get('NF_DT_EMISSAO')
        bloco = "Sem NF"
        emissao_dt = _safe_datetime(emissao)
        if emissao_dt is not None:
            if emissao_dt.hour < 13:
                bloco = "Manhã"
            else:
                bloco = "Tarde"
        new_row.pop('NF_DT_EMISSAO', None)
        new_row['Bloco'] = bloco

        origem_str = _safe_str(new_row.get('Origem')).upper()
        if 'TIKTOK' in origem_str or 'NOVOON' in origem_str:
            new_row['Empresa'] = 'Novoon'
        else:
            new_row['Empresa'] = company.get('name', '—')
            
        sp = _safe_str(new_row.get('SEUPEDIDO'))
        cr = _safe_str(new_row.pop('COD_RASTREAMENTO', None))
        if sp:
            found_ids.add(sp)
        if cr:
            found_ids.add(cr)

        # Mantendo SEUPEDIDO no json (ignorando-o no export do Excel no front)
        if 'Data' in new_row:
            try:
                parsed_data = pd.to_datetime(new_row['Data'], errors="coerce")
            except (TypeError, ValueError):
                parsed_data = pd.NaT
            if pd.notnull(parsed_data):
                new_row['Data'] = parsed_data.strftime('%d/%m/%Y')
        enriched_records.append(new_row)
        
    # Identifica pedidos ausentes (checa se order_id, versão científica ou tracking_id correspondente foi encontrado)
    missing_ids = []
    for idx, r_df in df.iterrows():
        o_id = str(r_df.get(id_col, "")).strip().replace("LU-", "") if id_col else ""
        t_id = str(r_df.get(tracking_col, "")).strip() if tracking_col else ""
        expanded_o = ""
        if o_id and "e+" in o_id.lower():
            try:
                expanded_o = f"{float(o_id):.0f}"
            except Exception:
                pass

        matched = (
            (o_id and o_id in found_ids)
            or (expanded_o and expanded_o in found_ids)
            or (t_id and t_id in found_ids)
        )
        if not matched and o_id and o_id not in missing_ids and not o_id.lower().startswith("platform unique"):
            missing_ids.append(o_id)
    
    from collections import Counter
    order_counts = Counter(order_ids)
    duplicate_ids = [oid for oid, count in order_counts.items() if count > 1]
    
    # === SISTEMA DE RECICLAGEM ===
    today = utcnow().date()
    twenty_days_ago = utcnow() - datetime.timedelta(days=20)
    
    await db.execute(delete(GeneratedLabel).where(GeneratedLabel.generated_date < twenty_days_ago, GeneratedLabel.company_id == company_id))
    
    labels_to_check = list(set([r['SEUPEDIDO'] for r in enriched_records if r.get('SEUPEDIDO')] + all_order_ids))
    recycled_ids = []
    if labels_to_check:
        query = select(GeneratedLabel).where(
            GeneratedLabel.company_id == company_id,
            GeneratedLabel.order_id.in_(labels_to_check)
        )
        res = await db.execute(query)
        existing_labels = res.scalars().all()
        existing_map = {lbl.order_id: lbl for lbl in existing_labels}
        
        new_labels_to_insert = []
        for o_id in labels_to_check:
            if o_id in existing_map:
                lbl = existing_map[o_id]
                gen_date = lbl.generated_date.date() if isinstance(lbl.generated_date, datetime.datetime) else lbl.generated_date
                if gen_date < today:
                    recycled_ids.append(o_id)
                    lbl.generated_date = utcnow()
            else:
                new_labels_to_insert.append(GeneratedLabel(company_id=company_id, order_id=o_id, generated_date=utcnow()))
                
        if new_labels_to_insert:
            db.add_all(new_labels_to_insert)
        await db.commit()

    return {
        "total_uploaded": len(order_ids),
        "total_records": len(enriched_records),
        "missing_ids": missing_ids,
        "duplicate_ids": duplicate_ids,
        "recycled_ids": list(set(recycled_ids)),
        "records": enriched_records
    }
