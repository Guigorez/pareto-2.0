import asyncio
import json
import math
import sys
import openpyxl.utils

# We are in backend directory, so we can import directly
from app.core.database import async_session_factory
from app.modules.purchase.service import recalculate_order
from sqlalchemy.future import select
from app.modules.purchase.models import PurchaseItem

# Field Mapping: (Sheet Header, DB Field/Expression, is_percentage, is_text)
field_mapping = [
    ("QTT", lambda item: item.quantity, False, False),
    ("PI price", lambda item: item.unit_exw, False, False),
    ("UNIT FOB", lambda item: item.unit_fob, False, False),
    ("QTT /CTN", lambda item: item.quantity_per_carton, False, False),
    ("CTN QTT", lambda item: (item.quantity / item.quantity_per_carton if item.quantity_per_carton else 0), False, False),
    ("TTL EXW", lambda item: item.total_exw, False, False),
    ("TTL FOB", lambda item: item.total_fob, False, False),
    ("30% TTL FOB", lambda item: item.fob_30_percent, False, False),
    ("70% TTL FOB", lambda item: (item.total_fob - item.fob_30_percent), False, False),
    ("CTN L", lambda item: item.carton_length, False, False),
    ("CTN W", lambda item: item.carton_width, False, False),
    ("CTN H", lambda item: item.carton_height, False, False),
    ("CTN CBM", lambda item: ((item.carton_length * item.carton_width * item.carton_height) / 1000000 if item.carton_length and item.carton_width and item.carton_height else 0), False, False),
    ("TTL CBM", lambda item: item.total_cbm, False, False),
    ("% CBM /TTL", lambda item: item.cbm_pct, True, False),
    ("CTN N.W.", lambda item: item.carton_net_weight, False, False),
    ("CTN G.W.", lambda item: item.carton_gross_weight, False, False),
    ("UNIT N.W.", lambda item: item.unit_net_weight, False, False),
    ("UNIT G.W.", lambda item: item.unit_gross_weight, False, False),
    ("TTL N.W.", lambda item: item.total_net_weight, False, False),
    ("TTL G.W.", lambda item: item.total_gross_weight, False, False),
    ("% TTL N.W.", lambda item: item.total_net_weight_pct, True, False),
    ("PYMT EXW", lambda item: item.payment_exw, False, False),
    ("PYMT EST", lambda item: item.payment_est, False, False),
    ("PYMT 100% USD", lambda item: item.payment_100_usd, False, False),
    ("TTL PYMT", lambda item: item.total_payment, False, False),
    ("% PYMT", lambda item: item.payment_pct, True, False),
    ("FREIGHT", lambda item: item.freight_cost, False, False),
    ("FREIGHT DI", lambda item: item.freight_di, False, False),
    ("THC", lambda item: item.thc_cost, False, False),
    ("INSURANCE", lambda item: item.insurance_cost, False, False),
    ("INSURANCE DI", lambda item: item.insurance_di, False, False),
    ("CUSTOM VALUE", lambda item: item.customs_value, False, False),
    ("% CSTM VALUE", lambda item: item.customs_value_pct, True, False),
    ("% II", lambda item: item.ii_tax_rate, True, False),
    ("II", lambda item: item.ii_value, False, False),
    ("% IPI", lambda item: item.ipi_tax_rate, True, False),
    ("IPI", lambda item: item.ipi_value, False, False),
    ("% PIS", lambda item: item.pis_tax_rate, True, False),
    ("PIS", lambda item: item.pis_value, False, False),
    ("% COFINS", lambda item: item.cofins_tax_rate, True, False),
    ("COFINS", lambda item: item.cofins_value, False, False),
    ("SISCOMEX", lambda item: item.siscomex_value, False, False),
    ("DI TAXES", lambda item: item.di_taxes_value, False, False),
    ("BRAZIL MAN", lambda item: item.handling_cost, False, False),
    ("ENTER INVOICE", lambda item: item.enter_invoice, False, False),
    ("PRODUCTS VALUE", lambda item: item.products_value_brl, False, False),
    ("ICMS", lambda item: item.icms_value, False, False),
    ("% ENTER INVOICE", lambda item: item.enter_invoice_pct, True, False),
    ("COACHING", lambda item: item.coaching_cost, False, False),
    ("TTL IMPORT COST", lambda item: item.total_import_cost, False, False),
    ("INLAND COST", lambda item: item.inland_cost, False, False),
    ("FCA COST", lambda item: item.fca_cost, False, False),
    ("EXTRA COST", lambda item: item.extra_cost, False, False),
    ("TTL EXTRA COST", lambda item: item.total_extra_cost, False, False),
    ("REAL TTL IMPORT COST", lambda item: item.real_total_import_cost, False, False),
    ("FINAL TTL COST", lambda item: item.final_total_cost, False, False),
    ("SALE PRICE", lambda item: item.sale_price, False, False),
    ("OUR PRICE", lambda item: item.our_price, False, False),
    ("ML LINK 1", lambda item: item.ml_link_1, False, True),
    ("ML LINK 2", lambda item: item.ml_link_2, False, True),
    ("ML LINK 3", lambda item: item.ml_link_3, False, True),
    ("ML PRICE (COMP.)", lambda item: item.market_price_comp, False, False),
    ("UNIT COST IMPORT", lambda item: item.unit_import_cost, False, False),
    ("DIFAL VENDA", lambda item: item.difal_venda_cost, False, False),
    ("ICMS VENDA", lambda item: item.icms_venda_cost, False, False),
    ("PIS/COFINS VENDA", lambda item: item.pis_cofins_venda_cost, False, False),
    ("C.SHOPEE", lambda item: item.shopee_cost, False, False),
    ("CUPOM SHOPEE", lambda item: item.shopee_coupon_cost, False, False),
    ("FIXO SHOPEE", lambda item: (26.0 if item.sale_price >= 199 else 0.0), False, False),
    ("OUTROS", lambda item: item.other_sales_cost, False, False),
    ("UNIT COST FINAL", lambda item: item.unit_final_cost, False, False),
    ("MARKUP", lambda item: item.markup, False, False),
    ("MC", lambda item: item.margin_contribution, False, False),
    ("% MC", lambda item: item.margin_contribution_percent, True, False),
    ("ICMS ACRE", lambda item: item.icms_acre_cost, False, False),
    ("PIS/COFINS ACRE", lambda item: item.pis_cofins_acre_cost, False, False),
    ("PIS/COF SHOPEE", lambda item: item.pis_cofins_shopee_cost, False, False),
    ("FRETE INTERNO", lambda item: item.inland_freight_cost, False, False),
    ("IPI ACRE", lambda item: item.ipi_acre_cost, False, False),
    ("MC NETO", lambda item: item.margin_net, False, False),
    ("% MC NETO", lambda item: item.margin_net_percent, True, False),
    ("DIFAL", lambda item: item.difal_cost, False, False),
    ("MC Sem Difal", lambda item: item.margin_no_difal, False, False),
    ("MC % sem Difal", lambda item: item.margin_no_difal_percent, True, False)
]

# Product configurations
products_to_compare = [
    {
        "title": "Air Fryer 12L (127v)",
        "sheet_key": "Air Fryer 12L 127v",
        "db_id": 28
    },
    {
        "title": "Air Fryer 3L Preto (127v)",
        "sheet_key": "Air Fryer 3L Preto 127v",
        "db_id": 23
    },
    {
        "title": "Air Fryer 3L Preto (220v)",
        "sheet_key": "Air Fryer 3L Preto 220v",
        "db_id": 24
    },
    {
        "title": "Air Fryer 8LD (127v)",
        "sheet_key": "Air Fryer 8LD 127v",
        "db_id": 25
    },
    {
        "title": "Air Fryer 8LD (220v, Qty 859)",
        "sheet_key": "Air Fryer 8LD 220v",
        "db_id": 27
    },
    {
        "title": "Air Fryer 8LD (220v, Qty 141)",
        "sheet_key": "Air Fryer 8LD 220v",
        "db_id": 26
    }
]

def format_val(val, is_pct, is_txt):
    if val is None:
        return "-"
    if is_txt:
        return str(val)
    try:
        fval = float(val)
        if is_pct:
            return f"{fval * 100:.2f}%"
        return f"{fval:.4f}".rstrip("0").rstrip(".")
    except ValueError:
        return str(val)

async def main():
    print("[COMPARE] Loading sheet dump...")
    with open(r"C:\Users\MatheusSampaio\.gemini\antigravity\brain\64bce9cf-b415-41ed-aa90-4ccb8558d752\scratch\sheet_dump.json", "r", encoding="utf-8") as f:
        sheet_data = json.load(f)

    print("[COMPARE] Connecting to Postgres database...")
    async with async_session_factory() as session:
        db_items = []
        order_ids_to_recalc = set()
        
        for p in products_to_compare:
            result = await session.execute(select(PurchaseItem).where(PurchaseItem.id == p["db_id"]))
            item = result.scalars().first()
            if item:
                db_items.append(item)
                order_ids_to_recalc.add(item.order_id)
        
        print(f"[COMPARE] Recalculating {len(order_ids_to_recalc)} orders in DB to apply latest logic...")
        for o_id in order_ids_to_recalc:
            await recalculate_order(session, o_id)
        
        db_items_recalculated = {}
        for p in products_to_compare:
            result = await session.execute(select(PurchaseItem).where(PurchaseItem.id == p["db_id"]))
            item = result.scalars().first()
            if item:
                db_items_recalculated[p["db_id"]] = item

        print("[COMPARE] Generating side-by-side comparativo report...")
        md = []
        md.append("# Comparativo de Fórmulas e Valores: Planilha vs Sistema")
        md.append("Este documento apresenta a comparação lado a lado das fórmulas e valores calculados na planilha Excel (`Nova Planilha de Container Novas 1 e 2.xlsx`) e no sistema de precificação (Banco de Dados PostgreSQL), cobrindo as diferenças para cada campo de cada produto chave.")
        md.append("")
        
        md.append("## Resumo: Margem de Contribuição sem Difal (`MC % sem Difal`)")
        md.append("| Produto | ID BD | Valor Planilha | Valor Sistema | Diferença | Status |")
        md.append("| :--- | :---: | :---: | :---: | :---: | :---: |")
        
        for p in products_to_compare:
            db_item = db_items_recalculated.get(p["db_id"])
            sheet_key = p["sheet_key"]
            sheet_cols = {col["header"].upper(): col for col in sheet_data[sheet_key]}
            
            mc_sem_difal_col = sheet_cols.get("MC % SEM DIFAL")
            sheet_val = mc_sem_difal_col["value"] if mc_sem_difal_col else None
            sys_val = db_item.margin_no_difal_percent if db_item else None
            
            diff_str = "-"
            status = "OK"
            if sheet_val is not None and sys_val is not None:
                diff = float(sys_val) - float(sheet_val)
                if abs(diff) < 1e-4:
                    diff_str = "0"
                    status = "✅ OK"
                else:
                    diff_str = f"{diff * 100:+.2f}%"
                    status = "❌ DIVERGENTE"
            
            md.append(f"| {p['title']} | `{p['db_id']}` | {format_val(sheet_val, True, False)} | {format_val(sys_val, True, False)} | {diff_str} | {status} |")
        
        md.append("")
        md.append("---")
        md.append("")

        for p in products_to_compare:
            title = p["title"]
            sheet_key = p["sheet_key"]
            db_id = p["db_id"]
            db_item = db_items_recalculated.get(db_id)
            
            md.append(f"## {title}")
            md.append(f"ID do Banco de Dados: `{db_id}` | Chave da Planilha: `{sheet_key}`")
            md.append("")
            md.append("| Campo | Coluna Excel | Fórmula Planilha | Valor Planilha | Valor Sistema | Diferença | Status |")
            md.append("| :--- | :---: | :--- | :---: | :---: | :---: | :---: |")
            
            sheet_cols = {col["header"].upper(): col for col in sheet_data[sheet_key]}
            
            for header, db_lambda, is_pct, is_txt in field_mapping:
                sheet_col = sheet_cols.get(header.upper())
                if not sheet_col:
                    for k, v in sheet_cols.items():
                        if k.replace(" ", "").replace("_", "").replace("%", "") == header.upper().replace(" ", "").replace("_", "").replace("%", ""):
                            sheet_col = v
                            break
                
                col_letter = openpyxl.utils.get_column_letter(sheet_col["col_idx"]) if sheet_col else "?"
                formula = sheet_col["formula"] if sheet_col else ""
                s_val = sheet_col["value"] if sheet_col else None
                
                sys_val = None
                if db_item:
                    try:
                        sys_val = db_lambda(db_item)
                    except Exception as e:
                        pass
                
                diff_str = "-"
                status = "OK"
                if s_val is not None and sys_val is not None and not is_txt:
                    try:
                        diff = float(sys_val) - float(s_val)
                        if abs(diff) < 1e-4:
                            diff_str = "0"
                            status = "OK"
                        else:
                            if is_pct:
                                diff_str = f"{diff * 100:+.2f}%"
                            else:
                                diff_str = f"{diff:+.4f}".rstrip("0").rstrip(".")
                            status = "DIVERGENTE"
                    except:
                        pass
                
                form_val_str = format_val(s_val, is_pct, is_txt)
                sys_val_str = format_val(sys_val, is_pct, is_txt)
                formula_clean = formula if formula else "-"
                
                md.append(f"| {header} | `{col_letter}` | `{formula_clean}` | {form_val_str} | {sys_val_str} | {diff_str} | {status} |")
            
            md.append("")
            md.append("---")
            md.append("")

        comparativo_path = r"C:\Users\MatheusSampaio\.gemini\antigravity\brain\64bce9cf-b415-41ed-aa90-4ccb8558d752\scratch\comparativo_valores.md"
        with open(comparativo_path, "w", encoding="utf-8") as f:
            f.write("\n".join(md))
            
        comparativo_root_path = r"C:\Users\MatheusSampaio\.gemini\antigravity\brain\64bce9cf-b415-41ed-aa90-4ccb8558d752\comparativo_calculos_importacao.md"
        with open(comparativo_root_path, "w", encoding="utf-8") as f:
            f.write("\n".join(md))
            
        print(f"[COMPARE] Comparison files successfully written!")

if __name__ == "__main__":
    asyncio.run(main())
