from app.modules.reports.xlsx.common import (
    io,
    Font,
    _apply_header_style,
    _apply_section_style,
    _set_column_width,
    _create_base_workbook,
)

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

