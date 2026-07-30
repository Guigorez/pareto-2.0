import sys
import os

# Add backend to path
sys.path.append(r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\backend\app\modules\purchase')

from models import PurchaseItemBase, ImportOperationBase
from math_logic import calculate_operation_math

def test_parity():
    # Setup operation matching 2026 spreadsheet premissas
    op = ImportOperationBase(
        name="Test 2026",
        exchange_rate=5.40,
        freight_value=3000.0,      # USD -> * 5.40 = 16200? Wait, why is total freight 32400 BRL in excel? Let's check!
        insurance_value=200.0,     # USD -> * 5.40 = 1080 BRL in excel
        thc_value=2000.0,          # BRL
        siscomex_value=267.0,      # BRL
        freight_agent_fee=15000.0, # BRL
        merchant_marine_tax=1500.0,# BRL manual
        storage_fee=5000.0,        # BRL
        customs_broker_fee=1600.0, # BRL
        other_customs_expenses=2000.0, # BRL
        lisa_reception_fee=0.0,    # BRL (na aba Novos produtos do Excel 2026 não foi somado nos custos extras)
        icms_fixed_cost=2.6,       # %
        advisory_fee=20000.0,      # BRL
        extra_cost=2160.0          # BRL
    )
    
    # Notice: In excel, Freight is 32400 BRL. Let's see: 32400 / 5.40 = 6000 USD freight! Or in Excel, freight USD is 6000! Let's pass freight_value=6000.0 USD.
    op.freight_value = 6000.0
    op.cbm_base = 64.05693
    op.prejuizo_estimado = 0.0
    
    item1 = PurchaseItemBase(
        product_name="Air Fryer 4l Glass",
        ncm_code="8516.60.00",
        quantity=600,
        unit_fob=23.0,
        quantity_per_carton=1,
        carton_length=37.5,
        carton_width=33.3,
        carton_height=28.5,
        carton_net_weight=8.0,
        carton_gross_weight=9.0,
        ii_tax_rate=0.18,
        ipi_tax_rate=0.078,
        pis_tax_rate=0.021,
        cofins_tax_rate=0.0965,
        sale_price=300.0
    )
    
    item2 = PurchaseItemBase(
        product_name="Air Fryer 4,5l + 4,5l",
        ncm_code="8516.60.00",
        quantity=600,
        unit_fob=33.5,
        quantity_per_carton=1,
        carton_length=50.5,
        carton_width=39.7,
        carton_height=35.5,
        carton_net_weight=7.8,
        carton_gross_weight=9.4,
        ii_tax_rate=0.18,
        ipi_tax_rate=0.078,
        pis_tax_rate=0.021,
        cofins_tax_rate=0.0965,
        sale_price=600.0
    )
    
    items = [item1, item2]
    
    calculate_operation_math(items, op, {}, 5.40)
    
    print("=== PARITY TEST RESULTS ===")
    for i, item in enumerate(items, 1):
        print(f"\n--- Item {i}: {item.product_name} ---")
        print(f"Customs Value BRL: {item.customs_value:.2f} (Excel: {'39307.90' if i==1 else '49090.10'})")
        print(f"II Value BRL:      {item.ii_value:.2f} (Excel: {'7075.42' if i==1 else '8836.22'})")
        print(f"IPI Value BRL:     {item.ipi_value:.2f} (Excel: {'3617.90' if i==1 else '4518.25'})")
        print(f"PIS Value BRL:     {item.pis_value:.2f} (Excel: {'825.47' if i==1 else '1030.89'})")
        print(f"COFINS Value BRL:  {item.cofins_value:.2f} (Excel: {'3793.21' if i==1 else '4737.19'})")
        print(f"DI Taxes BRL:      {item.di_taxes_value:.2f} (Excel: {'15312.00' if i==1 else '19122.56'})")
        print(f"Brazil Man BRL:    {item.handling_cost:.2f} (Excel: {'12844.05' if i==1 else '12522.95'})")
        print(f"Enter Invoice BRL: {item.enter_invoice:.2f} (Excel: {'67463.95' if i==1 else '80735.61'})")
        print(f"ICMS BRL:          {item.icms_value:.2f} (Excel: {'1800.89' if i==1 else '2155.16'})")
        print(f"Total Import Cost: {item.total_import_cost:.2f} (Excel: {'126830.26' if i==1 else '175467.34'})")
        print(f"Unit Cost Final:   {item.unit_final_cost:.2f} (Excel: {'349.61' if i==1 else '541.58'})")
        print(f"Markup:            {item.markup:.4f} (Excel: {'0.8581' if i==1 else '1.1079'})")
        print(f"% Enter Inv. CBM:  {item.enter_invoice_cbm_percent:.4f} (Excel: {'0.3708' if i==1 else '0.6292'})")
        print(f"Unit Imp. Cost CBM:{item.unit_import_cost_cbm:.2f} (Excel: {'0.00' if i==1 else '0.00'})")
        print(f"Recup. Imp. CBM:   {item.recup_impostos_cbm:.2f} (Excel: {'15.07' if i==1 else '22.48'})")
        print(f"MC % CBM Com Difal:{item.mc_cbm_com_difal_percent:.4f} (Excel: {'-0.0380' if i==1 else '0.1239'})")
        print(f"MC % CBM Sem Difal:{item.mc_cbm_sem_difal_percent:.4f} (Excel: {'0.1020' if i==1 else '0.2639'})")
        print(f"MC % Sem Prejuízo: {item.mc_sem_prejuizo_percent:.4f} (Excel: {'0.0489' if i==1 else '0.2904'})")

if __name__ == '__main__':
    test_parity()
