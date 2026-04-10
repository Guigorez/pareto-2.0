import io
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side

# Colors matching the Pareto design system
PRIMARY_COLOR = "1E293B" # slate-800
ACCENT_COLOR = "10B981"  # emerald-500
HEADER_TEXT_COLOR = "FFFFFF"
ROW_ALT_BG = "F1F5F9"    # slate-100

def _apply_header_style(cell):
    cell.font = Font(bold=True, color=HEADER_TEXT_COLOR, size=10)
    cell.fill = PatternFill(start_color=PRIMARY_COLOR, end_color=PRIMARY_COLOR, fill_type="solid")
    cell.alignment = Alignment(horizontal="center", vertical="center")

def _apply_section_style(cell):
    cell.font = Font(bold=True, color=HEADER_TEXT_COLOR, size=11)
    cell.fill = PatternFill(start_color=ACCENT_COLOR, end_color=ACCENT_COLOR, fill_type="solid")
    cell.alignment = Alignment(horizontal="left", vertical="center")

def _set_column_width(ws):
    for col in ws.columns:
        max_length = 0
        column = col[0].column_letter
        for cell in col:
            try:
                if len(str(cell.value)) > max_length:
                    max_length = len(str(cell.value))
            except:
                pass
        ws.column_dimensions[column].width = min(max_length + 2, 50)

def _create_base_workbook():
    wb = Workbook()
    ws = wb.active
    return wb, ws

def generate_operation_summary_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Resumo"

    # Header
    ws.merge_cells("A1:E1")
    cell = ws["A1"]
    cell.value = "RESUMO DE OPERAÇÃO"
    _apply_header_style(cell)
    ws.row_dimensions[1].height = 25

    # Basic Info Section
    ws.append([])
    ws.append(["DADOS DA OPERAÇÃO"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    ws.append(["Nome", operation.get("name", "-")])
    ws.append(["Status", operation.get("status", "-").upper()])
    ws.append(["Câmbio (USD/BRL)", operation.get("exchange_rate", 0)])
    ws.append(["Criado em", str(operation.get("created_at", "-"))[:10]])

    # Premises Section
    ws.append([])
    ws.append(["PREMISSAS DE CUSTO"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    ws.append(["Frete Marítimo (USD)", operation.get("freight_value", 0)])
    ws.append(["Seguro (USD)", operation.get("insurance_value", 0)])
    ws.append(["THC (BRL)", operation.get("thc_value", 0)])
    ws.append(["Siscomex (BRL)", operation.get("siscomex_value", 0)])
    ws.append(["Despachante (BRL)", operation.get("customs_broker_fee", 0)])
    ws.append(["Transporte Nacional (BRL)", operation.get("national_transport_cost", 0)])

    # Containers Table
    ws.append([])
    ws.append(["CONTÊINERES / PEDIDOS"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=5)

    headers = ["ID", "Nome", "Fornecedor", "FOB Total (BRL)", "Custo Final (BRL)"]
    ws.append(headers)
    for cell in ws[ws.max_row]:
        _apply_header_style(cell)

    for c in containers:
        ws.append([
            c.get("id", ""),
            c.get("name", ""),
            c.get("supplier", "-"),
            c.get("total_products_value", 0),
            c.get("final_total_cost", 0)
        ])

    # Totals
    total_fob = sum(c.get("total_products_value", 0) for c in containers)
    total_final = sum(c.get("final_total_cost", 0) for c in containers)
    ws.append(["TOTAL", "", "", total_fob, total_final])
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)

    _set_column_width(ws)
    
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()

def generate_proforma_invoice_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Proforma Invoice"

    ws.merge_cells("A1:F1")
    cell = ws["A1"]
    cell.value = "PROFORMA INVOICE"
    _apply_header_style(cell)
    ws.row_dimensions[1].height = 25

    ws.append(["SELLER", "", "BUYER"])
    ws.append([operation.get("supplier", "Fornecedor"), "", "Pareto Importações"])
    ws.append([])

    for container in containers:
        items = container.get("items", [])
        if not items: continue

        ws.append([f"CONTAINER: {container.get('name', '')} - Fornecedor: {container.get('supplier', '-')}"])
        _apply_section_style(ws.cell(row=ws.max_row, column=1))
        ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=6)

        headers = ["Produto", "NCM", "Qtd", "Un. EXW (USD)", "Un. FOB (USD)", "Total FOB (USD)"]
        ws.append(headers)
        for cell in ws[ws.max_row]:
            _apply_header_style(cell)

        for item in items:
            ws.append([
                item.get("product_name", ""),
                item.get("ncm_code", ""),
                item.get("quantity", 0),
                item.get("unit_exw", 0),
                item.get("unit_fob", 0),
                item.get("total_fob", 0)
            ])
        
        # Subtotal
        subtotal = sum(item.get("total_fob", 0) for item in items)
        ws.append(["Subtotal do Contêiner", "", "", "", "", subtotal])
        ws.cell(row=ws.max_row, column=6).font = Font(bold=True)
        ws.append([])

    # Grand Totals
    all_items = [item for c in containers for item in c.get("items", [])]
    grand_fob = sum(i.get("total_fob", 0) for i in all_items)
    grand_qty = sum(i.get("quantity", 0) for i in all_items)

    ws.append(["Resumo Geral"])
    _apply_section_style(ws.cell(row=ws.max_row, column=1))
    ws.append(["Total de Itens", grand_qty])
    ws.append(["Grand Total FOB (USD)", grand_fob])
    ws.append(["Câmbio (USD/BRL)", operation.get("exchange_rate", 0)])
    ws.append(["Grand Total FOB (BRL)", grand_fob * operation.get("exchange_rate", 1)])

    _set_column_width(ws)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()

def generate_packing_list_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Packing List"

    ws.merge_cells("A1:H1")
    cell = ws["A1"]
    cell.value = "PACKING LIST"
    _apply_header_style(cell)

    for container in containers:
        items = container.get("items", [])
        if not items: continue

        ws.append([f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}"])
        _apply_section_style(ws.cell(row=ws.max_row, column=1))
        ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=8)

        headers = ["Produto", "NCM", "Qtd Cartons", "LxWxH (cm)", "CBM Total", "Peso Liq. (kg)", "Peso Bruto (kg)", "% Ocup."]
        ws.append(headers)
        for cell in ws[ws.max_row]:
            _apply_header_style(cell)

        c_cbm = 0.0
        c_gross = 0.0
        for item in items:
            l, w, h = item.get("carton_length", 0), item.get("carton_width", 0), item.get("carton_height", 0)
            cbm = item.get("total_cbm", 0)
            gross = item.get("total_gross_weight", 0)
            c_cbm += cbm
            c_gross += gross
            ws.append([
                item.get("product_name", ""),
                item.get("ncm_code", ""),
                item.get("carton_quantity", 0),
                f"{l}x{w}x{h}",
                cbm,
                item.get("total_net_weight", 0),
                gross,
                f"{item.get('cbm_percent', 0):.1f}%"
            ])
        
        ws.append(["TOTAL DO CONTÊINER", "", "", "", c_cbm, "", c_gross, ""])
        ws.cell(row=ws.max_row, column=5).font = Font(bold=True)
        ws.cell(row=ws.max_row, column=7).font = Font(bold=True)
        ws.append([])

    _set_column_width(ws)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()

def generate_unit_cost_xlsx(operation: dict, containers: list[dict]) -> bytes:
    wb, ws = _create_base_workbook()
    ws.title = "Custo Unitário"

    ws.merge_cells("A1:K1")
    cell = ws["A1"]
    cell.value = "CUSTO UNITÁRIO POR PRODUTO"
    _apply_header_style(cell)

    for container in containers:
        items = container.get("items", [])
        if not items: continue

        ws.append([f"CONTAINER: {container.get('name', '')} - {container.get('supplier', '-')}"])
        _apply_section_style(ws.cell(row=ws.max_row, column=1))
        ws.merge_cells(start_row=ws.max_row, start_column=1, end_row=ws.max_row, end_column=11)

        headers = ["Produto", "Qtd", "Unit. FOB (USD)", "Unit. CIF (BRL)", "II", "IPI", "PIS", "COFINS", "Custo Imp. Unit.", "Custo Final Unit.", "Margem %"]
        ws.append(headers)
        for cell in ws[ws.max_row]:
            _apply_header_style(cell)

        for item in items:
            ws.append([
                item.get("product_name", ""),
                item.get("quantity", 0),
                item.get("unit_fob", 0),
                item.get("customs_value", 0) / max(item.get("quantity", 1), 1),
                item.get("ii_value", 0),
                item.get("ipi_value", 0),
                item.get("pis_value", 0),
                item.get("cofins_value", 0),
                item.get("unit_import_cost", 0),
                item.get("unit_final_cost", 0),
                f"{item.get('margin_contribution_percent', 0):.1f}%"
            ])
        ws.append([])

    _set_column_width(ws)
    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()
