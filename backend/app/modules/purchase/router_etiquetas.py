import datetime
from fastapi import APIRouter, UploadFile, File, HTTPException, Request, Depends
import pandas as pd
import pymssql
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
        
    file_bytes = await file.read()
    
    # Identifica marketplace e usa processador existente para ler IDs
    try:
        marketplace = MarketplaceService.detect_marketplace(file_bytes, file.filename)
        from app.modules.finance.marketplace.services import _PROCESSOR_MAP
        processor_cls = _PROCESSOR_MAP.get(marketplace)
        if not processor_cls:
            raise ValueError(f"Processador para {marketplace} não encontrado.")
            
        processor = processor_cls()
        df = processor.process_file(file_bytes, file.filename)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Erro ao processar planilha: {str(e)}")
        
    if df is None or df.empty:
        raise HTTPException(status_code=400, detail="Planilha vazia ou em formato incorreto.")

    # Extrai os order_ids
    order_ids = []
    for _, row in df.iterrows():
        oid = _safe_str(row.get("Id do Pedido Unificado") or row.get("order_id"))
        if oid:
            oid = oid.replace("LU-", "")
            order_ids.append(oid)
    
    all_order_ids = list(set(order_ids))
            
    if not all_order_ids:
        raise HTTPException(status_code=400, detail="Nenhum ID de pedido encontrado na planilha.")

    from app.core.database import _get_erp_credentials
    
    try:
        creds = _get_erp_credentials()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
        
    try:
        conn = pymssql.connect(
            server=creds["server"],
            user=creds["user"],
            password=creds["password"],
            database=creds["database"]
        )
        cursor = conn.cursor(as_dict=True)
        
        format_strings = ','.join(['%s'] * len(all_order_ids))
        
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
                nf.LOGISTICA
            FROM PEDIDO_MATERIAIS_CLIENTE p WITH (NOLOCK)
            LEFT JOIN GESTOR_CLIENTE c WITH (NOLOCK) ON p.COD_CLIENTE = c.COD_CLIENTE
            LEFT JOIN ECOM_ORIGEM e WITH (NOLOCK) ON p.ORIGEM = e.ORIGEM_ID
            LEFT JOIN NOTA_FISCAL nf WITH (NOLOCK) ON p.NF_ID = nf.NF_ID
            WHERE LTRIM(RTRIM(CAST(p.SEUPEDIDO as NVARCHAR(100)))) IN ({format_strings})
               OR LTRIM(RTRIM(CAST(p.INTEGRACAO as NVARCHAR(100)))) IN ({format_strings})
        """
        
        cursor.execute(query, tuple(all_order_ids) + tuple(all_order_ids))
        rows = cursor.fetchall()
        conn.close()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erro ao consultar ERP: {str(e)}")

    found_ids = set()
    enriched_records = []
    for row in rows:
        new_row = dict(row)
        
        if str(new_row.get('Mktp Envio', '')).strip().upper() == 'CANCELADO':
            continue
            
        # Pular se logistica não estiver com checkmark positivo (201)
        logistica_val = new_row.get('LOGISTICA')
        if logistica_val != 201:
            continue
            
        emissao = new_row.get('NF_DT_EMISSAO')
        bloco = "Sem NF"
        if pd.notnull(emissao):
            if emissao.hour < 13:
                bloco = "Manhã"
            else:
                bloco = "Tarde"
        new_row.pop('NF_DT_EMISSAO', None)
        new_row['Bloco'] = bloco
            
        found_ids.add(new_row.get('SEUPEDIDO', ''))
        # Mantendo SEUPEDIDO no json (ignorando-o no export do Excel no front)
        if 'Data' in new_row and new_row['Data']:
            new_row['Data'] = pd.to_datetime(new_row['Data']).strftime('%d/%m/%Y')
        enriched_records.append(new_row)
        
    missing_ids = set(all_order_ids) - found_ids
    
    from collections import Counter
    order_counts = Counter(order_ids)
    duplicate_ids = [oid for oid, count in order_counts.items() if count > 1]
    
    # === SISTEMA DE RECICLAGEM ===
    today = utcnow().date()
    twenty_days_ago = utcnow() - datetime.timedelta(days=20)
    
    await db.execute(delete(GeneratedLabel).where(GeneratedLabel.generated_date < twenty_days_ago, GeneratedLabel.company_id == company_id))
    
    recycled_ids = []
    if all_order_ids:
        query = select(GeneratedLabel).where(
            GeneratedLabel.company_id == company_id,
            GeneratedLabel.order_id.in_(all_order_ids)
        )
        res = await db.execute(query)
        existing_labels = res.scalars().all()
        existing_map = {lbl.order_id: lbl for lbl in existing_labels}
        
        new_labels_to_insert = []
        for o_id in all_order_ids:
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
        "missing_ids": list(missing_ids),
        "duplicate_ids": duplicate_ids,
        "recycled_ids": list(set(recycled_ids)),
        "records": enriched_records
    }
