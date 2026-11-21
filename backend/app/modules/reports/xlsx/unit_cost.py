from app.modules.reports.xlsx.common import (
    io,
    _apply_header_style,
    _apply_section_style,
    _set_column_width,
    _create_base_workbook,
)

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
