import sys
from unittest.mock import MagicMock

# Mock polars and connectorx before imports
sys.modules['polars'] = MagicMock()
sys.modules['connectorx'] = MagicMock()

import asyncio
import os
import openpyxl

project_root = os.getcwd()
backend_path = os.path.join(project_root, "backend")
sys.path.append(backend_path)

from app.core.database import async_session_factory
from app.modules.purchase.service import recalculate_order
from sqlalchemy.future import select
from app.modules.purchase.models import PurchaseItem, PurchaseOrder, ImportOperation

# Define columns mapping to get values from Excel ws
# 1-based index (A=1)
excel_cols = {
    "QTT": 6,          # F
    "TTL EXW": 11,     # K
    "TTL FOB": 12,     # L
    "TTL CBM": 19,     # S
    "CBM_PCT": 20,     # T
    "TTL N.W.": 25,    # Y
    "TTL G.W.": 26,    # Z
    "TTL PYMT": 31,    # AE
    "PYMT_PCT": 32,    # AF
    "FREIGHT": 33,     # AG
    "FREIGHT DI": 34,  # AH
    "INSURANCE": 36,   # AJ
    "INSURANCE DI": 37,# AK
    "CUSTOM VALUE": 38,# AL
    "II": 41,          # AO
    "IPI": 43,         # AQ
    "PIS": 45,         # AS
    "COFINS": 47,      # AU
    "SISCOMEX": 48,    # AV
    "DI TAXES": 49,    # AW
    "BRAZIL MAN": 50,  # AX
    "ENTER INVOICE": 51,# AY
    "PRODUCTS VALUE": 52,# AZ
    "ICMS": 53,        # BA
    "COACHING": 55,    # BC
    "TTL IMPORT COST": 56,# BD
    "REAL TTL IMPORT COST": 61,# BI
    "FINAL TTL COST": 62,# BJ
    "UNIT COST IMPORT": 69,# BQ
    "DIFAL VENDA": 70, # BR
    "ICMS VENDA": 71,  # BS
    "PIS/COFINS VENDA": 72,# BT
    "C.SHOPEE": 73,    # BU
    "CUPOM SHOPEE": 74,# BV
    "FIXO SHOPEE": 75, # BW
    "OUTROS": 76,      # BX
    "UNIT COST FINAL": 77,# BY
    "MARKUP": 78,      # BZ
    "MC": 79,          # CA
    "MC_PCT": 80,      # CB
    "ICMS ACRE": 81,   # CC
    "PIS/COFINS ACRE": 82,# CD
    "PIS/COF SHOPEE": 83,# CE
    "FRETE INTERNO": 84,# CF
    "IPI ACRE": 85,    # CG
    "MC NETO": 86,     # CH
    "MC NETO_PCT": 87, # CI
    "DIFAL": 88,       # CJ
    "MC Sem Difal": 89,# CK
    "MC % sem Difal": 90# CL
}

# DB Field extractors
db_extractors = {
    "QTT": lambda items: sum(i.quantity for i in items),
    "TTL EXW": lambda items: sum(i.total_exw for i in items),
    "TTL FOB": lambda items: sum(i.total_fob for i in items),
    "TTL CBM": lambda items: sum(i.total_cbm for i in items),
    "CBM_PCT": lambda items: sum(i.cbm_percent for i in items),
    "TTL N.W.": lambda items: sum(i.total_net_weight for i in items),
    "TTL G.W.": lambda items: sum(i.total_gross_weight for i in items),
    "TTL PYMT": lambda items: sum(i.total_payment for i in items),
    "PYMT_PCT": lambda items: sum(i.payment_percent for i in items),
    "FREIGHT": lambda items: sum(i.freight_cost for i in items),
    "FREIGHT DI": lambda items: sum(i.freight_di for i in items),
    "INSURANCE": lambda items: sum(i.insurance_cost for i in items),
    "INSURANCE DI": lambda items: sum(i.insurance_di for i in items),
    "CUSTOM VALUE": lambda items: sum(i.customs_value for i in items),
    "II": lambda items: sum(i.ii_value for i in items),
    "IPI": lambda items: sum(i.ipi_value for i in items),
    "PIS": lambda items: sum(i.pis_value for i in items),
    "COFINS": lambda items: sum(i.cofins_value for i in items),
    "SISCOMEX": lambda items: sum(i.siscomex_value for i in items),
    "DI TAXES": lambda items: sum(i.di_taxes_value for i in items),
    "BRAZIL MAN": lambda items: sum(i.handling_cost for i in items),
    "ENTER INVOICE": lambda items: sum(i.enter_invoice for i in items),
    "PRODUCTS VALUE": lambda items: sum(i.products_value_brl for i in items),
    "ICMS": lambda items: sum(i.icms_value for i in items),
    "COACHING": lambda items: sum(i.coaching_cost for i in items),
    "TTL IMPORT COST": lambda items: sum(i.total_import_cost for i in items),
    "REAL TTL IMPORT COST": lambda items: sum(i.real_total_import_cost for i in items),
    "FINAL TTL COST": lambda items: sum(i.final_total_cost for i in items),
    "UNIT COST IMPORT": lambda items: sum(i.real_total_import_cost for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "DIFAL VENDA": lambda items: sum(i.difal_venda_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "ICMS VENDA": lambda items: sum(i.icms_venda_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "PIS/COFINS VENDA": lambda items: sum(i.pis_cofins_venda_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "C.SHOPEE": lambda items: sum(i.shopee_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "CUPOM SHOPEE": lambda items: sum(i.shopee_coupon_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "FIXO SHOPEE": lambda items: sum((26.0 if i.sale_price >= 199 else 0.0) * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "OUTROS": lambda items: sum(i.other_sales_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "UNIT COST FINAL": lambda items: sum(i.unit_final_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MARKUP": lambda items: sum(i.sale_price * i.quantity for i in items) / sum(i.unit_final_cost * i.quantity for i in items) if sum(i.unit_final_cost * i.quantity for i in items) > 0 else 0,
    "MC": lambda items: sum(i.margin_contribution * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MC_PCT": lambda items: sum(i.margin_contribution * i.quantity for i in items) / sum(i.sale_price * i.quantity for i in items) if sum(i.sale_price * i.quantity for i in items) > 0 else 0,
    "ICMS ACRE": lambda items: sum(i.icms_acre_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "PIS/COFINS ACRE": lambda items: sum(i.pis_cofins_acre_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "PIS/COF SHOPEE": lambda items: sum(i.pis_cofins_shopee_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "FRETE INTERNO": lambda items: sum((i.inland_freight_cost * 0.0925) * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "IPI ACRE": lambda items: sum(i.ipi_acre_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MC NETO": lambda items: sum(i.margin_net * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MC NETO_PCT": lambda items: sum(i.margin_net * i.quantity for i in items) / sum(i.sale_price * i.quantity for i in items) if sum(i.sale_price * i.quantity for i in items) > 0 else 0,
    "DIFAL": lambda items: sum(i.difal_cost * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MC Sem Difal": lambda items: sum(i.margin_no_difal * i.quantity for i in items) / sum(i.quantity for i in items) if sum(i.quantity for i in items) > 0 else 0,
    "MC % sem Difal": lambda items: sum(i.margin_no_difal * i.quantity for i in items) / sum(i.sale_price * i.quantity for i in items) if sum(i.sale_price * i.quantity for i in items) > 0 else 0
}

async def main():
    # 1. Connect to Postgres and trigger recalculate for orders 12 and 16
    print("[COMPARE] Connecting to database...")
    async with async_session_factory() as session:
        print("[COMPARE] Triggering recalculation for orders 12 and 16...")
        await recalculate_order(session, 12)
        await recalculate_order(session, 16)
        
        # 2. Fetch all recalculated items under operation 7
        res_items = await session.execute(
            select(PurchaseItem).where(PurchaseItem.order_id.in_([12, 16]))
        )
        db_items = res_items.scalars().all()
        print(f"[COMPARE] Loaded {len(db_items)} items from database under operation 7")
        
        # Load Excel Sheet
        excel_path = r'Adaptações Agente\Nova Planilha de Container Novas 1 e 2.xlsx'
        wb = openpyxl.load_workbook(excel_path, data_only=True)
        ws = wb['Runchen (2)']
        
        # Group database items by product matching Excel row
        # Row mappings:
        # Row 4: Air Fryer 12L (127v)
        # Row 6: Air Fryer 3L Preto (127v)
        # Row 7: Air Fryer 3L Preto (220v)
        # Row 8: Air Fryer 8LD (220v)
        # Row 9: Air Fryer 8LD (127v)
        
        product_mappings = [
            {"row": 4, "name": "Air Fryer 12L 127v", "db_filter": lambda item: "12l" in item.product_name.lower() and "127" in item.product_name.lower()},
            {"row": 6, "name": "Air Fryer 3L Preto 127v", "db_filter": lambda item: "2,5l" in item.product_name.lower() and "127" in item.product_name.lower()},
            {"row": 7, "name": "Air Fryer 3L Preto 220v", "db_filter": lambda item: "2,5l" in item.product_name.lower() and "220" in item.product_name.lower()},
            {"row": 8, "name": "Air Fryer 8LD 220v", "db_filter": lambda item: "8l" in item.product_name.lower() and "220" in item.product_name.lower()},
            {"row": 9, "name": "Air Fryer 8LD 127v", "db_filter": lambda item: "8l" in item.product_name.lower() and "127" in item.product_name.lower()},
        ]
        
        # Print comparisons
        md = []
        md.append("# Comparativo de Fórmulas e Valores: Excel vs PostgreSQL")
        md.append("Comparação detalhada campo a campo entre a planilha `Runchen (2)` e o banco de dados do sistema.")
        md.append("")
        
        for mapping in product_mappings:
            row_idx = mapping["row"]
            p_name = mapping["name"]
            filter_fn = mapping["db_filter"]
            
            matched_items = [i for i in db_items if filter_fn(i)]
            print(f"Product: {p_name} -> matched DB items: {[i.product_name for i in matched_items]} (IDs: {[i.id for i in matched_items]})")
            
            if not matched_items:
                md.append(f"## {p_name} (Row {row_idx})")
                md.append("⚠️ Nenhum item correspondente encontrado no banco de dados.")
                md.append("")
                continue
            
            md.append(f"## {p_name} (Linha {row_idx} na planilha)")
            md.append(f"Itens do BD mapeados: {', '.join([f'{i.product_name} (ID {i.id}, Qtd {i.quantity})' for i in matched_items])}")
            md.append("")
            md.append("| Campo | Coluna Excel | Valor Planilha | Valor Sistema | Diferença | Status |")
            md.append("| :--- | :---: | :---: | :---: | :---: | :---: |")
            
            for field, col_idx in excel_cols.items():
                excel_val = ws.cell(row_idx, col_idx).value
                
                try:
                    sys_val = db_extractors[field](matched_items)
                except Exception as e:
                    sys_val = None
                
                # Compare
                status = "OK"
                diff_str = "-"
                
                if excel_val is not None and sys_val is not None:
                    try:
                        e_f = float(excel_val)
                        s_f = float(sys_val)
                        diff = s_f - e_f
                        if abs(diff) < 1e-4:
                            diff_str = "0"
                            status = "✅ OK"
                        else:
                            # If it is a percentage (e.g. fields containing PCT or percent or rate)
                            is_pct = "percent" in field.lower() or "pct" in field.lower() or "rate" in field.lower()
                            if is_pct:
                                diff_str = f"{diff * 100:+.4f}%"
                            else:
                                diff_str = f"{diff:+.4f}"
                            
                            # Let's flag status
                            if abs(diff) / max(abs(e_f), 1e-9) < 0.005: # less than 0.5% diff
                                status = "⚠️ <0.5%"
                            else:
                                status = "❌ DIVERGENTE"
                    except ValueError:
                        # Strings
                        if str(excel_val).strip().lower() == str(sys_val).strip().lower():
                            status = "✅ OK"
                        else:
                            status = "❌ DIVERGENTE"
                
                # Format output
                def fmt(v, name):
                    if v is None: return "-"
                    try:
                        fval = float(v)
                        is_pct = "percent" in name.lower() or "pct" in name.lower() or "rate" in name.lower()
                        if is_pct:
                            return f"{fval * 100:.2f}%"
                        return f"{fval:.4f}".rstrip("0").rstrip(".")
                    except:
                        return str(v)
                
                excel_letter = openpyxl.utils.get_column_letter(col_idx)
                md.append(f"| {field} | `{excel_letter}` | {fmt(excel_val, field)} | {fmt(sys_val, field)} | {diff_str} | {status} |")
                
            md.append("")
            md.append("---")
            md.append("")
            
        with open("scratch/comparison_result.md", "w", encoding="utf-8") as f:
            f.write("\n".join(md))
            
        print("[COMPARE] Done writing scratch/comparison_result.md")

if __name__ == "__main__":
    asyncio.run(main())
