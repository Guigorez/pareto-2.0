"""
Script de Carga Rápida e Registro Oficial de Metas e Compras Planejadas no S&OP
================================================================================
Empresa: Novoon (company_id = 2)
Fonte: Planilha 'Fluxo de Caixa Novoon - Análise 2026 (1).xlsx'
Horizonte: 2026-01 a 2027-12 (24 meses)
"""

import os
import sys
import openpyxl
from dotenv import load_dotenv
from sqlmodel import Session, select, create_engine
from datetime import datetime, timezone

# Windows stdout encoding fix
sys.stdout.reconfigure(encoding='utf-8')

load_dotenv('backend/.env')
db_url = os.environ.get('DATABASE_URL')
if not db_url:
    raise ValueError("DATABASE_URL não configurada em backend/.env")

engine = create_engine(db_url)

COMPANY_ID = 2  # Novoon

wb = openpyxl.load_workbook('Fluxo de Caixa Novoon - Análise 2026 (1).xlsx', data_only=True)
ws_meta = wb['Meta de Vendas']
ws_vendas = wb['Vendas']
ws_est = wb['Estoque']

# Map columns to (year, month)
col_to_period = {}
for c in range(3, ws_meta.max_column + 1):
    val = ws_meta.cell(1, c).value
    if val:
        dt = str(val)[:10]
        y, m, _ = map(int, dt.split('-'))
        col_to_period[c] = (y, m)

# Product catalog mapping
AIR_FRYERS_CONFIG = [
    {"material_id": 492, "meta_row": 13, "est_row": 22, "vendas_price_row": 22, "name": "Mini Air Fryer 2L RA220M 800W - 127V", "order": 1},
    {"material_id": 493, "meta_row": 14, "est_row": 24, "vendas_price_row": 24, "name": "Mini Air Fryer 2L RA220M 800W - 220V", "order": 2},
    {"material_id": 486, "meta_row": 15, "est_row": 26, "vendas_price_row": 26, "name": "Air Fryer 2.5L RA311M 1000W - 127V", "order": 3},
    {"material_id": 487, "meta_row": 16, "est_row": 28, "vendas_price_row": 28, "name": "Air Fryer 2.5L RA311M 1000W - 220V", "order": 4},
    {"material_id": 418, "meta_row": 17, "est_row": 30, "vendas_price_row": 30, "name": "Air Fryer 4.5L Digital RA430DV - 127V", "order": 5},
    {"material_id": 419, "meta_row": 18, "est_row": 32, "vendas_price_row": 32, "name": "Air Fryer 4.5L Digital RA430DV - 220V", "order": 6},
    {"material_id": 490, "meta_row": 19, "est_row": 34, "vendas_price_row": 34, "name": "Air Fryer 4.5L Analógica RA430M 1400W - 127V", "order": 7},
    {"material_id": 491, "meta_row": 20, "est_row": 36, "vendas_price_row": 36, "name": "Air Fryer 4.5L Analógica RA430M 1400W - 220V", "order": 8},
    {"material_id": 488, "meta_row": 21, "est_row": 38, "vendas_price_row": 38, "name": "Air Fryer 8L RA861D 1800W - 127V", "order": 9},
    {"material_id": 489, "meta_row": 22, "est_row": 40, "vendas_price_row": 40, "name": "Air Fryer 8L RA861D 1800W - 220V", "order": 10},
    {"material_id": 416, "meta_row": 23, "est_row": 42, "vendas_price_row": 42, "name": "Air Fryer 12L RC008 - 127V", "order": 11},
    {"material_id": 417, "meta_row": 24, "est_row": 44, "vendas_price_row": 44, "name": "Air Fryer 12L RC008  - 220V", "order": 12},
]

MIXERS_CONFIG = [
    {"material_id": 478, "meta_row": 3, "est_row": 3, "vendas_price_row": 4, "name": "Mixer FY-7019A 250W - 127V", "order": 1},
    {"material_id": 479, "meta_row": 4, "est_row": 5, "vendas_price_row": 6, "name": "Mixer FY-7019A 400W - 220V", "order": 2},
    {"material_id": 480, "meta_row": 5, "est_row": 7, "vendas_price_row": 8, "name": "Mixer Inox FY-801C 400W - 127V", "order": 3},
    {"material_id": 481, "meta_row": 6, "est_row": 9, "vendas_price_row": 10, "name": "Mixer Inox FY-801C 600W - 220V", "order": 4},
    {"material_id": 482, "meta_row": 7, "est_row": 11, "vendas_price_row": 12, "name": "Kit Mixer FY-7019A 250W - 127V", "order": 5},
    {"material_id": 483, "meta_row": 8, "est_row": 13, "vendas_price_row": 14, "name": "Kit Mixer FY-7019A 400W - 220V", "order": 6},
    {"material_id": 484, "meta_row": 9, "est_row": 15, "vendas_price_row": 16, "name": "Kit Mixer Inox FY-801C 400W - 127V", "order": 7},
    {"material_id": 485, "meta_row": 10, "est_row": 17, "vendas_price_row": 18, "name": "Kit Mixer Inox FY-801C 600W - 220V", "order": 8},
]


def run_populate():
    with Session(engine) as session:
        from app.modules.sales.models import SOPSheet, SOPSheetProduct, SOPTarget

        print(f"=== INICIANDO CARGA S&OP PARA NOVOON (company_id={COMPANY_ID}) ===")

        # 1. Configurar Aba 'Air Fryer'
        sheet_af = session.exec(
            select(SOPSheet).where(SOPSheet.company_id == COMPANY_ID, SOPSheet.name.ilike("Air Fryer%"))
        ).first()

        if not sheet_af:
            sheet_af = SOPSheet(
                company_id=COMPANY_ID,
                name="Air Fryer",
                start_year=2026,
                start_month=1,
                end_year=2027,
                end_month=12,
                display_order=1,
            )
            session.add(sheet_af)
            session.flush()
            print(f"[OK] Criada aba 'Air Fryer' (ID: {sheet_af.id})")
        else:
            sheet_af.start_year = 2026
            sheet_af.start_month = 1
            sheet_af.end_year = 2027
            sheet_af.end_month = 12
            sheet_af.display_order = 1
            session.add(sheet_af)
            print(f"[OK] Atualizada aba 'Air Fryer' (ID: {sheet_af.id}) para periodo 2026-01 -> 2027-12")

        # 2. Configurar Aba 'Mixers'
        sheet_mix = session.exec(
            select(SOPSheet).where(SOPSheet.company_id == COMPANY_ID, SOPSheet.name.ilike("Mixer%"))
        ).first()

        if not sheet_mix:
            sheet_mix = SOPSheet(
                company_id=COMPANY_ID,
                name="Mixers",
                start_year=2026,
                start_month=1,
                end_year=2027,
                end_month=12,
                display_order=2,
            )
            session.add(sheet_mix)
            session.flush()
            print(f"[OK] Criada aba 'Mixers' (ID: {sheet_mix.id})")
        else:
            sheet_mix.start_year = 2026
            sheet_mix.start_month = 1
            sheet_mix.end_year = 2027
            sheet_mix.end_month = 12
            sheet_mix.display_order = 2
            session.add(sheet_mix)
            print(f"[OK] Atualizada aba 'Mixers' (ID: {sheet_mix.id}) para periodo 2026-01 -> 2027-12")

        # 3. Vincular Produtos as Abas (SOPSheetProduct) em lote
        existing_sp = session.exec(
            select(SOPSheetProduct).where(SOPSheetProduct.sheet_id.in_([sheet_af.id, sheet_mix.id]))
        ).all()
        sp_map = {(sp.sheet_id, sp.material_id): sp for sp in existing_sp}

        for cfg in AIR_FRYERS_CONFIG:
            mat_id = cfg["material_id"]
            if (sheet_af.id, mat_id) not in sp_map:
                sp = SOPSheetProduct(sheet_id=sheet_af.id, material_id=mat_id, display_order=cfg["order"])
                session.add(sp)
            else:
                sp_map[(sheet_af.id, mat_id)].display_order = cfg["order"]
                session.add(sp_map[(sheet_af.id, mat_id)])

        for cfg in MIXERS_CONFIG:
            mat_id = cfg["material_id"]
            if (sheet_mix.id, mat_id) not in sp_map:
                sp = SOPSheetProduct(sheet_id=sheet_mix.id, material_id=mat_id, display_order=cfg["order"])
                session.add(sp)
            else:
                sp_map[(sheet_mix.id, mat_id)].display_order = cfg["order"]
                session.add(sp_map[(sheet_mix.id, mat_id)])

        session.flush()
        print("[OK] Produtos vinculados com sucesso em SOPSheetProduct.")

        # 4. Carregar todos os alvos existentes em memoria de uma so vez (Bulk)
        all_material_ids = [c["material_id"] for c in AIR_FRYERS_CONFIG + MIXERS_CONFIG]
        existing_targets = session.exec(
            select(SOPTarget).where(
                SOPTarget.company_id == COMPANY_ID,
                SOPTarget.material_id.in_(all_material_ids),
                SOPTarget.year >= 2026,
                SOPTarget.year <= 2027
            )
        ).all()
        target_map = {(t.material_id, t.year, t.month): t for t in existing_targets}
        print(f"[INFO] {len(existing_targets)} registros SOPTarget existentes carregados na memoria.")

        all_configs = AIR_FRYERS_CONFIG + MIXERS_CONFIG
        total_upserted = 0
        total_purchases_count = 0
        total_targets_count = 0

        for cfg in all_configs:
            mat_id = cfg["material_id"]
            meta_row = cfg["meta_row"]
            est_row = cfg["est_row"]
            arrival_row = est_row + 1
            price_row = cfg["vendas_price_row"]

            for col, (y, m) in col_to_period.items():
                if y < 2026 or (y == 2027 and m > 12) or y > 2027:
                    continue

                # Target Qty
                meta_val = ws_meta.cell(meta_row, col).value
                target_qty = int(meta_val or 0) if isinstance(meta_val, (int, float)) else 0

                # Target Price
                price_val = ws_vendas.cell(price_row, col).value
                target_price = float(price_val or 0.0) if isinstance(price_val, (int, float)) else 0.0

                # Planned Purchase Qty
                arr_val = ws_est.cell(arrival_row, col).value
                planned_purchase_qty = int(arr_val or 0) if isinstance(arr_val, (int, float)) else 0

                key = (mat_id, y, m)
                now_utc = datetime.now(timezone.utc).replace(tzinfo=None)

                if key not in target_map:
                    target_obj = SOPTarget(
                        company_id=COMPANY_ID,
                        material_id=mat_id,
                        year=y,
                        month=m,
                        target_qty=target_qty,
                        target_price=target_price,
                        planned_purchase_qty=planned_purchase_qty,
                        created_at=now_utc,
                        updated_at=now_utc,
                    )
                    session.add(target_obj)
                else:
                    target_obj = target_map[key]
                    target_obj.target_qty = target_qty
                    target_obj.target_price = target_price
                    target_obj.planned_purchase_qty = planned_purchase_qty
                    target_obj.updated_at = now_utc
                    session.add(target_obj)

                total_upserted += 1
                if planned_purchase_qty > 0:
                    total_purchases_count += 1
                if target_qty > 0:
                    total_targets_count += 1

        session.commit()
        print(f"\n============================================================")
        print(f"🎉 SUCESSO! Carga finalizada com exito!")
        print(f"   • Total de registros SOPTarget gravados: {total_upserted}")
        print(f"   • Meses com metas ativas: {total_targets_count}")
        print(f"   • Chegadas/Compras de conteineres gravadas: {total_purchases_count}")
        print(f"   • Abas configuradas: 'Air Fryer' (12 SKUs) e 'Mixers' (8 SKUs)")
        print(f"============================================================")


if __name__ == "__main__":
    run_populate()
