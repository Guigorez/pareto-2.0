import requests, json

# Get all orders
r = requests.get('http://localhost:8000/api/purchases/orders')
orders = r.json()
for o in orders:
    print(f"Order ID={o['id']}, Title={o.get('supplier_name','')}, Exchange={o.get('exchange_rate','')}")
    # Get items
    items = o.get('items', [])
    for it in items:
        name = it.get('product_name', '')
        if 'air fryer' in name.lower():
            print(f"  Item: {name}")
            for k in ['quantity', 'unit_fob', 'sale_price', 'unit_import_cost', 
                       'margin_contribution', 'margin_contribution_percent',
                       'margin_net', 'margin_net_percent', 
                       'margin_no_difal', 'margin_no_difal_percent',
                       'difal_cost', 'icms_acre_cost', 'pis_cofins_acre_cost',
                       'pis_cofins_shopee_cost', 'ipi_acre_cost',
                       'inland_freight_cost', 'shopee_cost',
                       'di_taxes_value', 'handling_cost', 'icms_value',
                       'thc_cost', 'coaching_cost', 'insurance_cost',
                       'freight_cost', 'total_payment', 'total_import_cost',
                       'real_total_import_cost', 'unit_import_cost']:
                v = it.get(k, 'N/A')
                if isinstance(v, float):
                    print(f"    {k}: {v:.6f}")
                else:
                    print(f"    {k}: {v}")
